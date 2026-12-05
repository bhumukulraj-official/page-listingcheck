// Golden-example domain service (Stage 20 — F1 listing intake).
// Later features (F2, F3, F4) follow this exact actor-context, scoping, validation, and audit pattern.
import type { PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import { expectedVersionSchema, opaqueIdSchema } from "../foundations/concurrency";
import { getPrisma } from "../foundations/db";
import { getAppEnv, type CountingRule } from "../foundations/env";
import { AppError } from "../foundations/errors";
import {
  denyCrossBusinessOrMissing,
  requireOperator,
  requireOperatorOrWorker,
} from "../identity/authorize";
import type { ActorContext } from "../identity/types";
import {
  findListingByIdForBusiness,
  insertListingWithKeywords,
  listListingsForBusiness,
  updateListingWithVersionGuard,
  type ListingStatus,
} from "./repository";
import { validateListingInput, type ListingValidationOptions } from "./schemas";

export interface ServiceDeps {
  db?: PrismaClient;
  clock?: Clock;
  idSource?: IdSource;
  requestId?: string;
  validationOverrides?: Pick<
    ListingValidationOptions,
    "titleMax" | "bulletMax" | "keywordMaxCount" | "keywordMaxLength"
  >;
}

const VALID_STATUSES = new Set<ListingStatus>(["draft", "checked", "reviewed", "exported"]);

async function resolveLimitSetForIntake(
  db: PrismaClient,
  businessId: string,
  requestedVersion?: string,
): Promise<{ version: string; countingRule: CountingRule }> {
  if (requestedVersion) {
    const found = await db.limitSet.findFirst({
      where: { businessId, version: requestedVersion },
      select: { version: true, countingRule: true },
    });
    if (!found) {
      throw new AppError(
        "VALIDATION_ERROR",
        "The requested limit-set version was not found for your workspace.",
        {
          fields: [
            {
              field: "limitSetVersion",
              code: "LIMIT_SET_NOT_FOUND",
              message: "Select an existing limit-set version from your workspace.",
            },
          ],
        },
      );
    }
    return {
      version: found.version,
      countingRule: found.countingRule as CountingRule,
    };
  }

  const approved = await db.limitSet.findFirst({
    where: { businessId, status: "approved" },
    select: { version: true, countingRule: true },
  });
  if (!approved) {
    const env = getAppEnv();
    return {
      version: env.LIMIT_SET_VERSION,
      countingRule: env.LIMIT_COUNTING_MODE,
    };
  }

  return {
    version: approved.version,
    countingRule: approved.countingRule as CountingRule,
  };
}

export async function createListing(actor: ActorContext, rawInput: unknown, deps?: ServiceDeps) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const operator = await requireOperator(actor, {
    db,
    action: "listing.create",
    resource: "listing:new",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const env = getAppEnv();
  const requestedVersion =
    typeof rawInput === "object" &&
    rawInput !== null &&
    "limitSetVersion" in rawInput &&
    typeof (rawInput as { limitSetVersion?: unknown }).limitSetVersion === "string"
      ? (rawInput as { limitSetVersion: string }).limitSetVersion.trim() || undefined
      : undefined;

  const limitMeta = await resolveLimitSetForIntake(db, operator.businessId, requestedVersion);

  const outcome = validateListingInput(rawInput, {
    countingRule: limitMeta.countingRule,
    keywordLocale: env.KEYWORD_LOCALE,
    asinPattern: env.ASIN_LABEL_PATTERN,
    ...deps?.validationOverrides,
  });
  if (!outcome.ok) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Listing draft was not saved. Fix the highlighted fields and retry.",
      { fields: outcome.fields },
    );
  }

  const listingId = idSource.nextId("chk");
  const now = clock.now();

  const created = await db.$transaction(async (tx) => {
    const record = await insertListingWithKeywords(tx, {
      listingId,
      businessId: operator.businessId,
      limitSetVersion: limitMeta.version,
      input: outcome.value,
      idSource,
      now,
    });

    await appendAuditEntry(
      tx,
      {
        businessId: operator.businessId,
        actorType: "operator",
        actorId: operator.operatorId,
        action: "listing.create",
        resource: `listing:${listingId}`,
        outcome: "success",
        requestId: deps?.requestId,
        metadata: {
          limitSetVersion: limitMeta.version,
          keywordCount: outcome.value.keywords.length,
        },
      },
      { clock, idSource },
    );

    return record;
  });

  if (!created) {
    throw new AppError("INTERNAL_ERROR", "Listing could not be loaded after save.");
  }

  return {
    listing: created,
    duplicateKeywordsMerged: outcome.value.duplicateKeywordsMerged,
  };
}

export async function updateListing(
  actor: ActorContext,
  listingId: string,
  expectedVersion: unknown,
  rawInput: unknown,
  deps?: ServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const safeId = opaqueIdSchema.safeParse(listingId);
  const resource = safeId.success ? `listing:${safeId.data}` : "listing:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "listing.update",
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
    throw new AppError("VALIDATION_ERROR", "A valid expectedVersion integer is required.", {
      fields: [
        {
          field: "expectedVersion",
          code: "INVALID_VERSION",
          message: "Reload the listing and retry saving.",
        },
      ],
    });
  }

  const existing = await db.listingCheck.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
    select: { id: true, version: true, status: true, limitSetVersion: true },
  });
  if (!existing) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "listing.update",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  if (existing.version !== parsedVersion.data) {
    throw new AppError(
      "STALE_VERSION",
      "This listing was updated elsewhere. Reload the latest version and retry.",
      { retryable: true },
    );
  }

  const env = getAppEnv();
  const requestedVersion =
    typeof rawInput === "object" &&
    rawInput !== null &&
    "limitSetVersion" in rawInput &&
    typeof (rawInput as { limitSetVersion?: unknown }).limitSetVersion === "string"
      ? (rawInput as { limitSetVersion: string }).limitSetVersion.trim() || undefined
      : undefined;

  const limitMeta = await resolveLimitSetForIntake(
    db,
    operator.businessId,
    requestedVersion ?? existing.limitSetVersion,
  );

  const outcome = validateListingInput(rawInput, {
    countingRule: limitMeta.countingRule,
    keywordLocale: env.KEYWORD_LOCALE,
    asinPattern: env.ASIN_LABEL_PATTERN,
    ...deps?.validationOverrides,
  });
  if (!outcome.ok) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Changes were not saved. Fix the highlighted fields and retry.",
      { fields: outcome.fields },
    );
  }

  const now = clock.now();
  const updatedRecord = await db.$transaction(async (tx) => {
    const applied = await updateListingWithVersionGuard(tx, {
      listingId: existing.id,
      businessId: operator.businessId,
      expectedVersion: parsedVersion.data,
      limitSetVersion: limitMeta.version,
      input: outcome.value,
      idSource,
      now,
    });

    if (!applied) {
      throw new AppError(
        "STALE_VERSION",
        "This listing was updated concurrently. Reload the latest version and retry.",
        { retryable: true },
      );
    }

    await appendAuditEntry(
      tx,
      {
        businessId: operator.businessId,
        actorType: "operator",
        actorId: operator.operatorId,
        action: "listing.update",
        resource: `listing:${existing.id}`,
        outcome: "success",
        requestId: deps?.requestId,
        metadata: {
          listingVersion: existing.version + 1,
          limitSetVersion: limitMeta.version,
          keywordCount: outcome.value.keywords.length,
          status: "draft",
        },
      },
      { clock, idSource },
    );

    return findListingByIdForBusiness(tx, operator.businessId, existing.id);
  });

  if (!updatedRecord) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  return {
    listing: updatedRecord,
    duplicateKeywordsMerged: outcome.value.duplicateKeywordsMerged,
    requiresRecheck: existing.status !== "draft",
  };
}

export async function getListingDetail(actor: ActorContext, listingId: string, deps?: ServiceDeps) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const safeId = opaqueIdSchema.safeParse(listingId);
  const resource = safeId.success ? `listing:${safeId.data}` : "listing:invalid";

  const authorized = await requireOperatorOrWorker(actor, "read", {
    db,
    action: "listing.read",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  const listing = await findListingByIdForBusiness(db, authorized.businessId, safeId.data);
  if (!listing) {
    return await denyCrossBusinessOrMissing(authorized, {
      db,
      action: "listing.read",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  return listing;
}

export async function listListings(
  actor: ActorContext,
  options?: { status?: string; limit?: number; cursor?: string },
  deps?: ServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const operator = await requireOperator(actor, {
    db,
    action: "listing.list",
    resource: "listing:collection",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  let statusFilter: ListingStatus | undefined;
  if (options?.status && options.status.trim().length > 0) {
    const candidate = options.status.trim() as ListingStatus;
    if (!VALID_STATUSES.has(candidate)) {
      throw new AppError("VALIDATION_ERROR", "Invalid listing status filter.", {
        fields: [
          {
            field: "status",
            code: "INVALID_ENUM",
            message: "Use draft, checked, reviewed, or exported.",
          },
        ],
      });
    }
    statusFilter = candidate;
  }

  return listListingsForBusiness(db, operator.businessId, {
    status: statusFilter,
    limit: options?.limit,
    cursor: options?.cursor,
  });
}
