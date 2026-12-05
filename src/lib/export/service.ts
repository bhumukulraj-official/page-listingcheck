import { Prisma, type PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import {
  expectedVersionSchema,
  idempotencyKeySchema,
  opaqueIdSchema,
} from "../foundations/concurrency";
import { getPrisma } from "../foundations/db";
import type { CountingRule } from "../foundations/env";
import { AppError } from "../foundations/errors";
import { logger } from "../foundations/logger";
import { denyCrossBusinessOrMissing, requireOperator } from "../identity/authorize";
import type { ActorContext } from "../identity/types";
import { findListingByIdForBusiness } from "../listing/repository";
import {
  APPROVED_EXPORT_FORMATS,
  buildChecklist,
  computeSha256Hex,
  getExportContentType,
  getSafeDownloadFilename,
  serializeChecklistCsv,
  serializeChecklistJson,
  type ExportFormat,
} from "./formatter";
import { buildOpaqueFileKey, createDefaultExportStorage, type ExportStorage } from "./storage";

export interface ExportServiceDeps {
  db?: PrismaClient;
  clock?: Clock;
  idSource?: IdSource;
  storage?: ExportStorage;
  requestId?: string;
}

export interface CreateExportOptions {
  format: unknown;
  exportId?: string | null;
  expectedVersion?: unknown;
  checkRunId?: string | null;
}

// Strict state rule (23-feature-F4.md): draft and checked listings cannot be exported;
// operator must mark listing reviewed first. Re-export of already-exported listing is allowed.
const EXPORTABLE_STATUSES = new Set(["reviewed", "exported"]);

async function allocateNextExportNumber(
  tx: Prisma.TransactionClient,
  businessId: string,
  yearUtc: number,
): Promise<string> {
  const lockKey = `listingcheck:export_seq:${businessId}:${yearUtc}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

  const prefix = `EXP-${yearUtc}-`;
  const latest = await tx.exportBatch.findFirst({
    where: {
      businessId,
      exportNumber: { startsWith: prefix },
    },
    orderBy: { exportNumber: "desc" },
    select: { exportNumber: true },
  });

  let nextSeq = 1;
  if (latest) {
    const suffix = latest.exportNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

export async function createChecklistExport(
  actor: ActorContext,
  listingId: string,
  options: CreateExportOptions,
  deps?: ExportServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const storage = deps?.storage ?? createDefaultExportStorage();

  const safeId = opaqueIdSchema.safeParse(listingId);
  const resource = safeId.success ? `listing:${safeId.data}` : "listing:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "export.create",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  if (
    typeof options.format !== "string" ||
    !(APPROVED_EXPORT_FORMATS as readonly string[]).includes(options.format)
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Unsupported export format. Approved formats are csv and json (PDF is excluded).",
      {
        fields: [
          {
            field: "format",
            code: "INVALID_FORMAT",
            message: "Choose csv or json.",
          },
        ],
      },
    );
  }
  const format = options.format as ExportFormat;

  let exportId: string;
  if (
    options.exportId !== undefined &&
    options.exportId !== null &&
    options.exportId.trim() !== ""
  ) {
    const parsedKey = idempotencyKeySchema.safeParse(options.exportId.trim());
    if (!parsedKey.success) {
      throw new AppError("VALIDATION_ERROR", "Export idempotency key is invalid.", {
        fields: [
          {
            field: "exportId",
            code: "INVALID_KEY",
            message: "Idempotency-Key must be 8–128 visible ASCII characters.",
          },
        ],
      });
    }
    exportId = parsedKey.data;
  } else {
    exportId = idSource.nextId("expkey");
  }

  let parsedExpectedVersion: number | undefined;
  if (options.expectedVersion !== undefined) {
    const parsed = expectedVersionSchema.safeParse(options.expectedVersion);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "expectedVersion must be a positive integer.");
    }
    parsedExpectedVersion = parsed.data;
  }

  // Idempotent replay lookup by (businessId, listingCheckId, exportId).
  const existingBatch = await db.exportBatch.findFirst({
    where: {
      businessId: operator.businessId,
      listingCheckId: safeId.data,
      exportId,
    },
    select: {
      id: true,
      checkRunId: true,
      limitSetVersion: true,
      exportId: true,
      exportNumber: true,
      format: true,
      status: true,
      checksumSha256: true,
      byteLength: true,
      errorCode: true,
      createdAt: true,
    },
  });
  if (existingBatch && existingBatch.status === "completed") {
    const listing = await findListingByIdForBusiness(db, operator.businessId, safeId.data);
    return { exportBatch: existingBatch, listing, replayed: true };
  }
  if (existingBatch && existingBatch.status === "failed") {
    throw new AppError(
      "CONFLICT",
      "A previous export attempt with this export ID failed. Retry with a new export ID.",
      { retryable: true },
    );
  }

  const listing = await db.listingCheck.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
    select: { id: true, status: true, version: true },
  });
  if (!listing) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "export.create",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  if (parsedExpectedVersion !== undefined && listing.version !== parsedExpectedVersion) {
    throw new AppError(
      "STALE_VERSION",
      "This listing was edited elsewhere. Reload and retry export.",
      { retryable: true },
    );
  }

  if (!EXPORTABLE_STATUSES.has(listing.status)) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      listing.status === "draft"
        ? "Run a check and mark this listing as reviewed before exporting."
        : "Mark this checked listing as reviewed before exporting.",
    );
  }

  const targetRun = await db.checkRun.findFirst({
    where: {
      businessId: operator.businessId,
      listingCheckId: listing.id,
      ...(options.checkRunId ? { id: options.checkRunId } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      fieldResults: { orderBy: { field: "asc" } },
      keywordResults: { orderBy: { normalizedValue: "asc" } },
    },
  });

  if (!targetRun) {
    throw new AppError(
      "ILLEGAL_TRANSITION",
      "No completed check run exists for this listing. Run a check before exporting.",
    );
  }

  const now = clock.now();
  const batchId = idSource.nextId("exp");

  let pendingBatch: { id: string; exportNumber: string };
  try {
    pendingBatch = await db.$transaction(async (tx) => {
      const exportNumber = await allocateNextExportNumber(
        tx,
        operator.businessId,
        now.getUTCFullYear(),
      );
      const created = await tx.exportBatch.create({
        data: {
          id: batchId,
          businessId: operator.businessId,
          listingCheckId: listing.id,
          checkRunId: targetRun.id,
          limitSetVersion: targetRun.limitSetVersion,
          exportId,
          exportNumber,
          format,
          status: "pending",
          createdAt: now,
        },
        select: { id: true, exportNumber: true },
      });
      return created;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replayed = await db.exportBatch.findFirst({
        where: {
          businessId: operator.businessId,
          listingCheckId: listing.id,
          exportId,
          status: "completed",
        },
        select: {
          id: true,
          checkRunId: true,
          limitSetVersion: true,
          exportId: true,
          exportNumber: true,
          format: true,
          status: true,
          checksumSha256: true,
          byteLength: true,
          errorCode: true,
          createdAt: true,
        },
      });
      if (replayed) {
        const refreshed = await findListingByIdForBusiness(db, operator.businessId, listing.id);
        return { exportBatch: replayed, listing: refreshed, replayed: true };
      }
      throw new AppError(
        "CONFLICT",
        "An export with this exportId is already in progress or failed. Retry with a fresh exportId.",
      );
    }
    throw error;
  }

  const checklist = buildChecklist({
    exportNumber: pendingBatch.exportNumber,
    exportId,
    listingId: listing.id,
    checkRunId: targetRun.id,
    listingVersion: targetRun.listingVersion,
    asinLabel: targetRun.asinLabelSnapshot,
    titleSnapshot: targetRun.titleSnapshot,
    bulletsSnapshot: targetRun.bulletsSnapshot,
    limitSetVersion: targetRun.limitSetVersion,
    limitSource: targetRun.limitSource,
    limitSourceUrl: targetRun.limitSourceUrl,
    limitEffectiveDate: targetRun.limitEffectiveDate,
    countingRule: targetRun.countingRule as CountingRule,
    keywordLocale: targetRun.keywordLocale,
    exportedAt: now,
    fieldResults: targetRun.fieldResults,
    keywordResults: targetRun.keywordResults.map((kr) => ({
      keywordValue: kr.keywordValue,
      normalizedValue: kr.normalizedValue,
      status: kr.status,
      matchedField: kr.matchedField,
      matchedFields: kr.matchedFields,
      perFieldCounts: (kr.perFieldCounts as Record<string, number>) ?? {},
      matchCount: kr.matchCount,
    })),
  });

  const fileKey = buildOpaqueFileKey(operator.businessId, pendingBatch.id, format);

  try {
    const bytes =
      format === "csv" ? serializeChecklistCsv(checklist) : serializeChecklistJson(checklist);
    const checksumSha256 = computeSha256Hex(bytes);

    await storage.write(fileKey, bytes);

    const completed = await db.$transaction(async (tx) => {
      const updatedBatch = await tx.exportBatch.update({
        where: { id: pendingBatch.id },
        data: {
          status: "completed",
          fileKey,
          checksumSha256,
          byteLength: bytes.byteLength,
          updatedAt: clock.now(),
        },
        select: {
          id: true,
          checkRunId: true,
          limitSetVersion: true,
          exportId: true,
          exportNumber: true,
          format: true,
          status: true,
          checksumSha256: true,
          byteLength: true,
          errorCode: true,
          createdAt: true,
        },
      });

      // Only transition listing to exported after the artifact is safely written.
      await tx.listingCheck.updateMany({
        where: {
          id: listing.id,
          businessId: operator.businessId,
          version: listing.version,
          status: { in: ["reviewed", "exported"] },
        },
        data: { status: "exported", updatedAt: clock.now() },
      });

      await appendAuditEntry(
        tx,
        {
          businessId: operator.businessId,
          actorType: "operator",
          actorId: operator.operatorId,
          action: "export.create",
          resource: `export:${updatedBatch.id}`,
          outcome: "success",
          requestId: deps?.requestId,
          metadata: {
            checkRunId: targetRun.id,
            limitSetVersion: targetRun.limitSetVersion,
            exportNumber: updatedBatch.exportNumber,
            format,
            byteLength: bytes.byteLength,
          },
        },
        { clock, idSource },
      );

      return updatedBatch;
    });

    const refreshed = await findListingByIdForBusiness(db, operator.businessId, listing.id);
    return { exportBatch: completed, listing: refreshed, replayed: false };
  } catch (error) {
    // LC-F4-F: leave listing in reviewed (or prior status), record retryable failed ExportBatch + audit.
    await storage.delete(fileKey).catch(() => undefined);
    await db
      .$transaction(async (tx) => {
        await tx.exportBatch.update({
          where: { id: pendingBatch.id },
          data: {
            status: "failed",
            fileKey: null,
            errorCode: "STORAGE_WRITE_FAILED",
            updatedAt: clock.now(),
          },
        });
        await appendAuditEntry(
          tx,
          {
            businessId: operator.businessId,
            actorType: "operator",
            actorId: operator.operatorId,
            action: "export.create",
            resource: `export:${pendingBatch.id}`,
            outcome: "failure",
            requestId: deps?.requestId,
            metadata: {
              checkRunId: targetRun.id,
              limitSetVersion: targetRun.limitSetVersion,
              exportNumber: pendingBatch.exportNumber,
              format,
              errorCode: "STORAGE_WRITE_FAILED",
            },
          },
          { clock, idSource },
        );
      })
      .catch(() => undefined);

    logger.error("export.storage.write_failed", {
      requestId: deps?.requestId,
      businessId: operator.businessId,
      errorCode: "STORAGE_WRITE_FAILED",
      meta: {
        exportBatchId: pendingBatch.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    });

    throw new AppError(
      "EXPORT_FAILED",
      "Checklist export failed while saving the file. Your checked listing was not changed; please retry.",
      { retryable: true },
    );
  }
}

export async function downloadChecklistExport(
  actor: ActorContext,
  exportBatchId: string,
  deps?: ExportServiceDeps,
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const storage = deps?.storage ?? createDefaultExportStorage();

  const safeId = opaqueIdSchema.safeParse(exportBatchId);
  const resource = safeId.success ? `export:${safeId.data}` : "export:invalid";

  const operator = await requireOperator(actor, {
    db,
    action: "export.download",
    resource,
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  if (!safeId.success) {
    throw new AppError("NOT_FOUND", "Requested resource is not available.");
  }

  const batch = await db.exportBatch.findFirst({
    where: { id: safeId.data, businessId: operator.businessId },
  });

  if (!batch) {
    return await denyCrossBusinessOrMissing(operator, {
      db,
      action: "export.download",
      resource,
      requestId: deps?.requestId,
      clock,
      idSource,
    });
  }

  if (batch.status !== "completed" || !batch.fileKey || !batch.checksumSha256) {
    throw new AppError("NOT_FOUND", "Export file is not available for download.");
  }

  const bytes = await storage.read(batch.fileKey);
  const actualSha = computeSha256Hex(bytes);
  if (actualSha !== batch.checksumSha256) {
    logger.error("export.integrity.checksum_mismatch", {
      requestId: deps?.requestId,
      businessId: operator.businessId,
      errorCode: "EXPORT_FAILED",
      meta: { exportBatchId: batch.id },
    });
    throw new AppError(
      "EXPORT_FAILED",
      "Stored export failed integrity verification. Generate a new export.",
      { retryable: true },
    );
  }

  const format = batch.format as ExportFormat;
  await appendAuditEntry(
    db,
    {
      businessId: operator.businessId,
      actorType: "operator",
      actorId: operator.operatorId,
      action: "export.download",
      resource: `export:${batch.id}`,
      outcome: "success",
      requestId: deps?.requestId,
      metadata: {
        exportNumber: batch.exportNumber,
        format,
        limitSetVersion: batch.limitSetVersion,
        byteLength: bytes.byteLength,
      },
    },
    { clock, idSource },
  );

  return {
    bytes,
    contentType: getExportContentType(format),
    filename: getSafeDownloadFilename(batch.exportNumber, format),
    checksumSha256: batch.checksumSha256,
    exportNumber: batch.exportNumber,
  };
}
