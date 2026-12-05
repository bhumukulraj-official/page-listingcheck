import { Prisma, type PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import { LISTING_FIELDS, type ListingFieldKey } from "../counting/engine";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import { opaqueIdSchema } from "../foundations/concurrency";
import { getPrisma } from "../foundations/db";
import type { CountingRule } from "../foundations/env";
import { AppError, type FieldErrorDetail } from "../foundations/errors";
import { containsNullByte } from "../foundations/validation";
import {
  denyCrossBusinessOrMissing,
  requireOperator,
  requireOperatorOrWorker,
} from "../identity/authorize";
import type { ActorContext } from "../identity/types";
import { VERSION_LABEL_REGEX } from "../listing/schemas";

export const MAX_LIMIT_VALUE = 5000;

export interface LimitServiceDeps {
  db?: PrismaClient;
  clock?: Clock;
  idSource?: IdSource;
  requestId?: string;
}

export interface ValidatedLimitSetInput {
  version: string;
  source: string;
  sourceUrl: string | null;
  effectiveDate: Date;
  countingRule: CountingRule;
  rules: Record<ListingFieldKey, number>;
}

export function validateLimitSetInput(
  raw: unknown,
): { ok: true; value: ValidatedLimitSetInput } | { ok: false; fields: FieldErrorDetail[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      fields: [
        { field: "input", code: "INVALID_TYPE", message: "Limit set payload must be an object." },
      ],
    };
  }

  const record = raw as Record<string, unknown>;
  const errors: FieldErrorDetail[] = [];

  let version = "";
  if (typeof record.version !== "string" || !VERSION_LABEL_REGEX.test(record.version.trim())) {
    errors.push({
      field: "version",
      code: "INVALID_VERSION",
      message:
        "Version must be 1–32 letters, numbers, dots, hyphens, or underscores (e.g. SYNTH-2026.2).",
    });
  } else {
    version = record.version.trim();
  }

  let source = "";
  if (
    typeof record.source !== "string" ||
    containsNullByte(record.source) ||
    record.source.trim().length < 3 ||
    record.source.trim().length > 240
  ) {
    errors.push({
      field: "source",
      code: "INVALID_SOURCE",
      message: "Provide a source citation between 3 and 240 characters.",
    });
  } else {
    source = record.source.trim();
  }

  // Display-only URL — never fetched automatically. Strictly allow https: only.
  let sourceUrl: string | null = null;
  if (record.sourceUrl !== undefined && record.sourceUrl !== null && record.sourceUrl !== "") {
    if (typeof record.sourceUrl !== "string" || containsNullByte(record.sourceUrl)) {
      errors.push({
        field: "sourceUrl",
        code: "INVALID_URL",
        message: "Source URL must be text.",
      });
    } else {
      const trimmed = record.sourceUrl.trim();
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "https:") {
          errors.push({
            field: "sourceUrl",
            code: "INVALID_URL",
            message:
              "Source URL must start with https:// (stored for reference only, never fetched).",
          });
        } else if (trimmed.length > 500) {
          errors.push({
            field: "sourceUrl",
            code: "INVALID_URL",
            message: "Source URL must be at most 500 characters.",
          });
        } else {
          sourceUrl = trimmed;
        }
      } catch {
        errors.push({
          field: "sourceUrl",
          code: "INVALID_URL",
          message: "Enter a valid https:// URL or leave blank.",
        });
      }
    }
  }

  let effectiveDate = new Date(0);
  if (
    typeof record.effectiveDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}/.test(record.effectiveDate.trim())
  ) {
    errors.push({
      field: "effectiveDate",
      code: "INVALID_DATE",
      message: "Provide an ISO effective date (YYYY-MM-DD).",
    });
  } else {
    const parsed = new Date(
      record.effectiveDate.trim().length === 10
        ? `${record.effectiveDate.trim()}T00:00:00.000Z`
        : record.effectiveDate.trim(),
    );
    if (Number.isNaN(parsed.getTime())) {
      errors.push({
        field: "effectiveDate",
        code: "INVALID_DATE",
        message: "Effective date is not a valid calendar date.",
      });
    } else {
      effectiveDate = parsed;
    }
  }

  let countingRule: CountingRule = "code_points";
  if (record.countingRule === "code_points" || record.countingRule === "utf8_bytes") {
    countingRule = record.countingRule;
  } else {
    errors.push({
      field: "countingRule",
      code: "INVALID_ENUM",
      message: "Counting rule must be code_points or utf8_bytes.",
    });
  }

  const parsedRules: Partial<Record<ListingFieldKey, number>> = {};
  if (typeof record.rules !== "object" || record.rules === null || Array.isArray(record.rules)) {
    errors.push({
      field: "rules",
      code: "INVALID_TYPE",
      message: "Provide positive integer limits for title and bullet_1 through bullet_5.",
    });
  } else {
    const ruleObj = record.rules as Record<string, unknown>;
    for (const field of LISTING_FIELDS) {
      const rawVal = ruleObj[field];
      const num = typeof rawVal === "number" ? rawVal : Number(rawVal);
      if (!Number.isInteger(num) || num < 1 || num > MAX_LIMIT_VALUE) {
        errors.push({
          field: `rules.${field}`,
          code: "INVALID_LIMIT_VALUE",
          message: `${field} limit must be an integer between 1 and ${MAX_LIMIT_VALUE}.`,
        });
      } else {
        parsedRules[field] = num;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, fields: errors };
  }

  return {
    ok: true,
    value: {
      version,
      source,
      sourceUrl,
      effectiveDate,
      countingRule,
      rules: parsedRules as Record<ListingFieldKey, number>,
    },
  };
}

export async function listLimitSets(actor: ActorContext, deps?: LimitServiceDeps) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const operator = await requireOperator(actor, {
    db,
    action: "limit_set.list",
    resource: "limit_set:collection",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const limitSets = await db.limitSet.findMany({
    where: { businessId: operator.businessId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    include: {
      rules: { orderBy: { field: "asc" } },
    },
  });

  return { limitSets };
}

export async function getActiveApprovedLimitSet(actor: ActorContext, deps?: LimitServiceDeps) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const authorized = await requireOperatorOrWorker(actor, "read", {
    db,
    action: "limit_set.read",
    resource: "limit_set:approved",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const approved = await db.limitSet.findFirst({
    where: { businessId: authorized.businessId, status: "approved" },
    include: { rules: { orderBy: { field: "asc" } } },
  });

  if (!approved) {
    throw new AppError(
      "CONFIG_INCOMPLETE",
      "No approved limit set is configured. Create and approve a client-approved limit set before running checks.",
    );
  }

  const ruleSet = new Set(approved.rules.filter((r) => r.limitValue > 0).map((r) => r.field));
  const missing = LISTING_FIELDS.filter((field) => !ruleSet.has(field));
  if (missing.length > 0) {
    throw new AppError(
      "CONFIG_INCOMPLETE",
      `Approved limit set ${approved.version} is missing rules for: ${missing.join(", ")}.`,
    );
  }

  return approved;
}

export async function createLimitSet(
  actor: ActorContext,
  rawInput: unknown,
  deps?: LimitServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const operator = await requireOperator(actor, {
    db,
    action: "limit_set.create",
    resource: "limit_set:new",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const validated = validateLimitSetInput(rawInput);
  if (!validated.ok) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Limit set draft was not saved. Fix the highlighted fields and retry.",
      { fields: validated.fields },
    );
  }

  const limitSetId = idSource.nextId("lset");
  const now = clock.now();

  try {
    const created = await db.$transaction(async (tx) => {
      await tx.limitSet.create({
        data: {
          id: limitSetId,
          businessId: operator.businessId,
          version: validated.value.version,
          source: validated.value.source,
          sourceUrl: validated.value.sourceUrl,
          effectiveDate: validated.value.effectiveDate,
          countingRule: validated.value.countingRule,
          status: "draft",
          createdAt: now,
        },
      });

      await tx.limitRule.createMany({
        data: LISTING_FIELDS.map((field) => ({
          id: idSource.nextId("lrule"),
          businessId: operator.businessId,
          limitSetId,
          field,
          limitValue: validated.value.rules[field],
        })),
      });

      const lset = await tx.limitSet.findUniqueOrThrow({
        where: { id: limitSetId },
        include: { rules: { orderBy: { field: "asc" } } },
      });

      await appendAuditEntry(
        tx,
        {
          businessId: operator.businessId,
          actorType: "operator",
          actorId: operator.operatorId,
          action: "limit_set.create",
          resource: `limit_set:${lset.id}`,
          outcome: "success",
          requestId: deps?.requestId,
          metadata: {
            limitSetVersion: lset.version,
            status: "draft",
          },
        },
        { clock, idSource },
      );

      return lset;
    });

    return { limitSet: created };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(
        "CONFLICT",
        `Limit set version ${validated.value.version} already exists in this workspace.`,
        {
          fields: [
            {
              field: "version",
              code: "DUPLICATE_VERSION",
              message: "Choose a distinct version label (existing versions are immutable).",
            },
          ],
        },
      );
    }
    throw error;
  }
}

export async function approveLimitSet(
  actor: ActorContext,
  limitSetId: string,
  deps?: LimitServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const safeId = opaqueIdSchema.safeParse(limitSetId);
  const resource = safeId.success ? `limit_set:${safeId.data}` : "limit_set:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "limit_set.approve",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  const target = await db.limitSet.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
    include: { rules: { orderBy: { field: "asc" } } },
  });

  if (!target) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "limit_set.approve",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  const ruleSet = new Set(target.rules.filter((r) => r.limitValue > 0).map((r) => r.field));
  const missing = LISTING_FIELDS.filter((field) => !ruleSet.has(field));
  if (missing.length > 0) {
    throw new AppError(
      "CONFIG_INCOMPLETE",
      `Cannot approve limit set ${target.version}; missing rules for: ${missing.join(", ")}.`,
    );
  }

  if (target.status === "approved") {
    return { limitSet: target, priorArchivedVersion: null };
  }

  const now = clock.now();
  const result = await db.$transaction(async (tx) => {
    const priorApproved = await tx.limitSet.findFirst({
      where: {
        businessId: operator.businessId,
        status: "approved",
        id: { not: target.id },
      },
      select: { id: true, version: true },
    });

    if (priorApproved) {
      await tx.limitSet.update({
        where: { id: priorApproved.id },
        data: { status: "superseded" },
      });
    }

    const updated = await tx.limitSet.update({
      where: { id: target.id },
      data: { status: "approved", approvedBy: operator.operatorId, approvedAt: now },
      include: { rules: { orderBy: { field: "asc" } } },
    });

    await appendAuditEntry(
      tx,
      {
        businessId: operator.businessId,
        actorType: "operator",
        actorId: operator.operatorId,
        action: "limit_set.approve",
        resource: `limit_set:${updated.id}`,
        outcome: "success",
        requestId: deps?.requestId,
        metadata: {
          limitSetVersion: updated.version,
          status: "approved",
        },
      },
      { clock, idSource },
    );

    return {
      limitSet: updated,
      priorArchivedVersion: priorApproved?.version ?? null,
    };
  });

  return result;
}
