import { Prisma, type PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import { evaluateFieldLimits } from "../counting/engine";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import {
  expectedVersionSchema,
  idempotencyKeySchema,
  opaqueIdSchema,
} from "../foundations/concurrency";
import { getPrisma } from "../foundations/db";
import { getAppEnv, type CountingRule } from "../foundations/env";
import { AppError } from "../foundations/errors";
import {
  denyCrossBusinessOrMissing,
  requireOperator,
  requireOperatorOrWorker,
} from "../identity/authorize";
import { createWorkerActor, type ActorContext } from "../identity/types";
import { getActiveApprovedLimitSet } from "../limits/service";
import { findListingByIdForBusiness } from "../listing/repository";
import { evaluateKeywords } from "../matching/engine";

export interface CheckServiceDeps {
  db?: PrismaClient;
  clock?: Clock;
  idSource?: IdSource;
  requestId?: string;
}

export interface RunCheckOptions {
  expectedVersion?: unknown;
  idempotencyKey?: string | null;
}

/**
 * Valid lifecycle transitions per STATE-MACHINES / SPEC-LOCK:
 * - draft -> checked (runListingCheck)
 * - checked -> checked (re-check against new approved snapshot or explicit re-run)
 * - reviewed -> checked (re-check)
 * - exported -> checked (re-check; preserves prior exports & runs)
 * - checked -> reviewed (markListingReviewed)
 * - reviewed -> exported (F4 export)
 * - exported -> exported (F4 repeat export)
 * - any -> draft (F1 updateListing)
 */
export const ALLOWED_REVIEW_FROM = new Set(["checked"]);

export async function runListingCheck(
  actor: ActorContext,
  listingId: string,
  options?: RunCheckOptions,
  deps?: CheckServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const safeId = opaqueIdSchema.safeParse(listingId);
  const resource = safeId.success ? `listing:${safeId.data}` : "listing:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "listing.check",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  let normalizedIdempotencyKey: string | null = null;
  if (
    options?.idempotencyKey !== undefined &&
    options.idempotencyKey !== null &&
    options.idempotencyKey.trim() !== ""
  ) {
    const parsedKey = idempotencyKeySchema.safeParse(options.idempotencyKey.trim());
    if (!parsedKey.success) {
      throw new AppError("VALIDATION_ERROR", "Idempotency-Key header is invalid.", {
        fields: [
          {
            field: "idempotencyKey",
            code: "INVALID_KEY",
            message: "Idempotency-Key must be 8–128 visible ASCII characters.",
          },
        ],
      });
    }
    normalizedIdempotencyKey = parsedKey.data;
  }

  let parsedExpectedVersion: number | undefined;
  if (options?.expectedVersion !== undefined) {
    const parsed = expectedVersionSchema.safeParse(options.expectedVersion);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "expectedVersion must be a positive integer.");
    }
    parsedExpectedVersion = parsed.data;
  }

  // Idempotent replay lookup before mutating anything (LC-X-IDEM).
  if (normalizedIdempotencyKey) {
    const existingRun = await db.checkRun.findFirst({
      where: {
        businessId: operator.businessId,
        listingCheckId: safeId.data,
        idempotencyKey: normalizedIdempotencyKey,
      },
      include: {
        fieldResults: { orderBy: { field: "asc" } },
        keywordResults: { orderBy: { normalizedValue: "asc" } },
      },
    });
    if (existingRun) {
      const listing = await findListingByIdForBusiness(db, operator.businessId, safeId.data);
      return { checkRun: existingRun, listing, replayed: true };
    }
  }

  const listing = await db.listingCheck.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
    include: {
      keywords: { orderBy: { position: "asc" } },
    },
  });

  if (!listing) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "listing.check",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  if (parsedExpectedVersion !== undefined && listing.version !== parsedExpectedVersion) {
    throw new AppError(
      "STALE_VERSION",
      "This listing changed before the check started. Reload the latest version and retry.",
      { retryable: true },
    );
  }

  // Create internal synchronous WorkerActor restricted to read, count, match (DG-04).
  const checkRunId = idSource.nextId("run");
  const worker = createWorkerActor(operator.businessId, `wrk_${checkRunId}`);

  await requireOperatorOrWorker(worker, "count", {
    db,
    action: "listing.check.count",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  await requireOperatorOrWorker(worker, "match", {
    db,
    action: "listing.check.match",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const approvedLimitSet = await getActiveApprovedLimitSet(worker, {
    db,
    clock,
    idSource,
    requestId: deps?.requestId,
  });

  // Natural ADR-005 idempotency: same (listing, listingVersion, limitSetVersion) returns existing CheckRun.
  const existingSnapshotRun = await db.checkRun.findFirst({
    where: {
      businessId: operator.businessId,
      listingCheckId: listing.id,
      listingVersion: listing.version,
      limitSetVersion: approvedLimitSet.version,
    },
    include: {
      fieldResults: { orderBy: { field: "asc" } },
      keywordResults: { orderBy: { normalizedValue: "asc" } },
    },
  });
  if (existingSnapshotRun) {
    const refreshed = await findListingByIdForBusiness(db, operator.businessId, listing.id);
    return { checkRun: existingSnapshotRun, listing: refreshed, replayed: true };
  }

  const env = getAppEnv();
  const countingRule = approvedLimitSet.countingRule as CountingRule;
  const fieldEvaluations = evaluateFieldLimits(
    { title: listing.title, bullets: listing.bullets },
    approvedLimitSet.rules,
    countingRule,
  );
  const keywordEvaluations = evaluateKeywords(
    { title: listing.title, bullets: listing.bullets },
    listing.keywords.map((kw) => ({
      id: kw.id,
      value: kw.value,
      normalizedValue: kw.normalizedValue,
    })),
    env.KEYWORD_LOCALE,
  );
  const now = clock.now();

  try {
    const checkRun = await db.$transaction(async (tx) => {
      // Compare-and-set version guard ensures concurrent edit cannot produce mismatched snapshot.
      const statusUpdate = await tx.listingCheck.updateMany({
        where: {
          id: listing.id,
          businessId: operator.businessId,
          version: listing.version,
        },
        data: {
          status: "checked",
          limitSetVersion: approvedLimitSet.version,
          updatedAt: now,
        },
      });
      if (statusUpdate.count === 0) {
        throw new AppError(
          "STALE_VERSION",
          "This listing changed concurrently. Reload and re-run the check.",
          { retryable: true },
        );
      }

      await tx.checkRun.create({
        data: {
          id: checkRunId,
          businessId: operator.businessId,
          listingCheckId: listing.id,
          listingVersion: listing.version,
          limitSetId: approvedLimitSet.id,
          limitSetVersion: approvedLimitSet.version,
          limitSource: approvedLimitSet.source,
          limitSourceUrl: approvedLimitSet.sourceUrl,
          limitEffectiveDate: approvedLimitSet.effectiveDate,
          countingRule,
          keywordLocale: env.KEYWORD_LOCALE,
          idempotencyKey: normalizedIdempotencyKey,
          titleSnapshot: listing.title,
          bulletsSnapshot: [...listing.bullets],
          asinLabelSnapshot: listing.asinLabel,
          keywordsSnapshot: listing.keywords.map((kw) => kw.value),
          createdAt: now,
        },
      });

      await tx.fieldResult.createMany({
        data: fieldEvaluations.map((ev) => ({
          id: idSource.nextId("fres"),
          businessId: operator.businessId,
          checkRunId,
          listingCheckId: listing.id,
          field: ev.field,
          count: ev.count,
          limitValue: ev.limitValue,
          limitSetVersion: approvedLimitSet.version,
          status: ev.status,
          createdAt: now,
        })),
      });

      if (keywordEvaluations.length > 0) {
        await tx.keywordResult.createMany({
          data: keywordEvaluations.map((kw) => ({
            id: idSource.nextId("kwr"),
            businessId: operator.businessId,
            checkRunId,
            listingCheckId: listing.id,
            keywordId: kw.keywordId,
            keywordValue: kw.keywordValue,
            normalizedValue: kw.normalizedValue,
            limitSetVersion: approvedLimitSet.version,
            status: kw.status,
            matchedField: kw.matchedField,
            matchedFields: kw.matchedFields,
            perFieldCounts: kw.perFieldCounts,
            matchCount: kw.matchCount,
            createdAt: now,
          })),
        });
      }

      const createdRun = await tx.checkRun.findUniqueOrThrow({
        where: { id: checkRunId },
        include: {
          fieldResults: { orderBy: { field: "asc" } },
          keywordResults: { orderBy: { normalizedValue: "asc" } },
        },
      });

      const overLimitCount = fieldEvaluations.filter((ev) => ev.status === "over").length;
      const presentKeywordCount = keywordEvaluations.filter((kw) => kw.status === "present").length;
      const missingKeywordCount = keywordEvaluations.length - presentKeywordCount;
      await appendAuditEntry(
        tx,
        {
          businessId: operator.businessId,
          actorType: "operator",
          actorId: operator.operatorId,
          action: "listing.check",
          resource: `listing:${listing.id}`,
          outcome: "success",
          requestId: deps?.requestId,
          metadata: {
            checkRunId: createdRun.id,
            listingVersion: listing.version,
            limitSetVersion: approvedLimitSet.version,
            overLimitCount,
            keywordCount: keywordEvaluations.length,
            presentKeywordCount,
            missingKeywordCount,
          },
        },
        { clock, idSource },
      );

      return createdRun;
    });

    const refreshed = await findListingByIdForBusiness(db, operator.businessId, listing.id);
    return { checkRun, listing: refreshed, replayed: false };
  } catch (error) {
    // Handle concurrent duplicate Idempotency-Key or natural snapshot key race gracefully.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existingRun = await db.checkRun.findFirst({
        where: {
          businessId: operator.businessId,
          listingCheckId: safeId.data,
          ...(normalizedIdempotencyKey
            ? {
                OR: [
                  { idempotencyKey: normalizedIdempotencyKey },
                  {
                    listingVersion: listing.version,
                    limitSetVersion: approvedLimitSet.version,
                  },
                ],
              }
            : {
                listingVersion: listing.version,
                limitSetVersion: approvedLimitSet.version,
              }),
        },
        include: {
          fieldResults: { orderBy: { field: "asc" } },
          keywordResults: { orderBy: { normalizedValue: "asc" } },
        },
      });
      if (existingRun) {
        const refreshed = await findListingByIdForBusiness(db, operator.businessId, safeId.data);
        return { checkRun: existingRun, listing: refreshed, replayed: true };
      }
    }
    throw error;
  }
}

export async function markListingReviewed(
  actor: ActorContext,
  listingId: string,
  expectedVersion: unknown,
  deps?: CheckServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const safeId = opaqueIdSchema.safeParse(listingId);
  const resource = safeId.success ? `listing:${safeId.data}` : "listing:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "listing.review",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  const parsedVersion = expectedVersionSchema.safeParse(expectedVersion);
  if (!parsedVersion.success) {
    throw new AppError("VALIDATION_ERROR", "A valid expectedVersion integer is required.");
  }

  const existing = await db.listingCheck.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
    select: { id: true, status: true, version: true, limitSetVersion: true },
  });

  if (!existing) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "listing.review",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  if (existing.version !== parsedVersion.data) {
    throw new AppError(
      "STALE_VERSION",
      "This listing was modified elsewhere. Reload before marking reviewed.",
      { retryable: true },
    );
  }

  if (!ALLOWED_REVIEW_FROM.has(existing.status)) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      existing.status === "draft"
        ? "Run a check on this draft before marking it reviewed."
        : `Listing is already ${existing.status}; cannot transition to reviewed from ${existing.status}.`,
    );
  }

  const latestRun = await db.checkRun.findFirst({
    where: { businessId: operator.businessId, listingCheckId: existing.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, listingVersion: true, limitSetVersion: true },
  });
  if (!latestRun || latestRun.listingVersion !== existing.version) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      "No current check run exists for this listing version. Run a check first.",
    );
  }

  const now = clock.now();
  await db.$transaction(async (tx) => {
    const updated = await tx.listingCheck.updateMany({
      where: {
        id: existing.id,
        businessId: operator.businessId,
        version: parsedVersion.data,
        status: "checked",
      },
      data: { status: "reviewed", updatedAt: now },
    });
    if (updated.count === 0) {
      throw new AppError("STALE_VERSION", "Listing status changed concurrently.", {
        retryable: true,
      });
    }

    await appendAuditEntry(
      tx,
      {
        businessId: operator.businessId,
        actorType: "operator",
        actorId: operator.operatorId,
        action: "listing.review",
        resource: `listing:${existing.id}`,
        outcome: "success",
        requestId: deps?.requestId,
        metadata: {
          checkRunId: latestRun.id,
          limitSetVersion: latestRun.limitSetVersion,
          status: "reviewed",
        },
      },
      { clock, idSource },
    );
  });

  const refreshed = await findListingByIdForBusiness(db, operator.businessId, existing.id);
  return { listing: refreshed };
}
