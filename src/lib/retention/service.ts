import type { PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import {
  createDefaultExportStorage,
  PrivateDirExportStorage,
  type ExportStorage,
} from "../export/storage";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import { getPrisma, SYSTEM_AUDIT_BUSINESS_ID } from "../foundations/db";
import { getAppEnv } from "../foundations/env";
import { AppError } from "../foundations/errors";
import { requireOperator } from "../identity/authorize";
import type { ActorContext } from "../identity/types";

const MS_PER_DAY = 86_400_000;

export interface RetentionPurgeOptions {
  dryRun?: boolean;
  exportRetentionDays?: number;
  listingRetentionDays?: number;
  auditRetentionDays?: number;
  businessId?: string;
}

export interface RetentionPurgeDeps {
  db?: PrismaClient;
  storage?: ExportStorage;
  clock?: Clock;
  idSource?: IdSource;
}

export interface RetentionPurgeResult {
  dryRun: boolean;
  executedAtUtc: string;
  cutoffs: {
    exportsBeforeUtc: string;
    listingsBeforeUtc: string;
    auditsBeforeUtc: string;
    sessionsBeforeUtc: string;
  };
  deletedExports: number;
  deletedFiles: number;
  deletedListings: number;
  deletedSessions: number;
  deletedAudits: number;
  deletedOrphanTempFiles: number;
}

export interface EraseWorkspaceResult {
  dryRun: boolean;
  businessId: string;
  listingsCount: number;
  checkRunsCount: number;
  exportBatchesCount: number;
  deletedFiles: number;
  limitSetsCount: number;
  sessionsCount: number;
  operatorsPseudonymised: number;
  auditEntriesRetained: number;
}

function assertPositiveDays(label: string, value: number): void {
  if (!Number.isInteger(value) || value < 1 || value > 3650) {
    throw new AppError("VALIDATION_ERROR", `${label} must be an integer between 1 and 3650.`);
  }
}

export function assertProductionConfirmation(
  envName: string | undefined,
  dryRun: boolean,
  confirmProduction: boolean,
): void {
  if (!dryRun && envName === "production" && !confirmProduction) {
    throw new AppError(
      "FORBIDDEN",
      "Refusing destructive --apply in production without --confirm-production flag.",
    );
  }
}

/**
 * LC-X-RET: Retention purge defaulting strictly to dryRun = true.
 * Deletes expired ExportBatch rows + private files first so CheckRun RESTRICT FK never blocks listing cascade.
 */
export async function runRetentionPurge(
  options?: RetentionPurgeOptions,
  deps?: RetentionPurgeDeps,
): Promise<RetentionPurgeResult> {
  const db = deps?.db ?? getPrisma();
  const storage = deps?.storage ?? createDefaultExportStorage();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const env = getAppEnv();

  const dryRun = options?.dryRun ?? true;
  const exportDays = options?.exportRetentionDays ?? env.EXPORT_RETENTION_DAYS;
  const listingDays = options?.listingRetentionDays ?? env.LISTING_RETENTION_DAYS;
  const auditDays = options?.auditRetentionDays ?? 90;

  assertPositiveDays("exportRetentionDays", exportDays);
  assertPositiveDays("listingRetentionDays", listingDays);
  assertPositiveDays("auditRetentionDays", auditDays);

  const now = clock.now();
  const exportsCutoff = new Date(now.getTime() - exportDays * MS_PER_DAY);
  const listingsCutoff = new Date(now.getTime() - listingDays * MS_PER_DAY);
  const auditsCutoff = new Date(now.getTime() - auditDays * MS_PER_DAY);
  const sessionsCutoff = now;

  const scopeFilter = options?.businessId ? { businessId: options.businessId } : {};

  // Expired standalone export batches
  const expiredExports = await db.exportBatch.findMany({
    where: { ...scopeFilter, createdAt: { lt: exportsCutoff } },
    select: { id: true, fileKey: true },
  });

  // Expired listings (plus any remaining export batches tied to them so RESTRICT FK stays clean)
  const expiredListings = await db.listingCheck.findMany({
    where: { ...scopeFilter, updatedAt: { lt: listingsCutoff } },
    select: { id: true },
  });
  const expiredListingIds = expiredListings.map((row) => row.id);

  const listingLinkedExports =
    expiredListingIds.length > 0
      ? await db.exportBatch.findMany({
          where: {
            ...scopeFilter,
            listingCheckId: { in: expiredListingIds },
            id: { notIn: expiredExports.map((e) => e.id) },
          },
          select: { id: true, fileKey: true },
        })
      : [];

  const allExportsToDelete = [...expiredExports, ...listingLinkedExports];
  const allExportIds = allExportsToDelete.map((e) => e.id);

  const expiredSessionCount = await db.operatorSession.count({
    where: {
      ...scopeFilter,
      OR: [{ expiresAt: { lt: sessionsCutoff } }, { revokedAt: { lt: exportsCutoff } }],
    },
  });

  const expiredAuditCount = await db.auditEntry.count({
    where: {
      ...scopeFilter,
      timestamp: { lt: auditsCutoff },
    },
  });

  let deletedFiles = 0;
  let deletedOrphanTempFiles = 0;

  if (!dryRun) {
    for (const exp of allExportsToDelete) {
      if (exp.fileKey) {
        const removed = await storage.delete(exp.fileKey);
        if (removed) deletedFiles += 1;
      }
    }

    await db.$transaction(async (tx) => {
      if (allExportIds.length > 0) {
        await tx.exportBatch.deleteMany({
          where: { id: { in: allExportIds } },
        });
      }
      if (expiredListingIds.length > 0) {
        await tx.listingCheck.deleteMany({
          where: { id: { in: expiredListingIds } },
        });
      }
      await tx.operatorSession.deleteMany({
        where: {
          ...scopeFilter,
          OR: [{ expiresAt: { lt: sessionsCutoff } }, { revokedAt: { lt: exportsCutoff } }],
        },
      });
      await tx.auditEntry.deleteMany({
        where: {
          ...scopeFilter,
          timestamp: { lt: auditsCutoff },
        },
      });

      await appendAuditEntry(
        tx,
        {
          businessId: options?.businessId ?? SYSTEM_AUDIT_BUSINESS_ID,
          actorType: "system",
          actorId: "cli_retention_purge",
          action: "retention.purge",
          resource: options?.businessId ? `business:${options.businessId}` : "system:retention",
          outcome: "success",
          metadata: {
            dryRun: false,
            deletedExports: allExportIds.length,
            deletedListings: expiredListingIds.length,
            deletedFiles,
          },
        },
        { clock, idSource },
      );
    });

    if (storage instanceof PrivateDirExportStorage) {
      deletedOrphanTempFiles = await storage.purgeStaleTempFiles(60 * 60 * 1000, now.getTime());
    }
  }

  return {
    dryRun,
    executedAtUtc: now.toISOString(),
    cutoffs: {
      exportsBeforeUtc: exportsCutoff.toISOString(),
      listingsBeforeUtc: listingsCutoff.toISOString(),
      auditsBeforeUtc: auditsCutoff.toISOString(),
      sessionsBeforeUtc: sessionsCutoff.toISOString(),
    },
    deletedExports: allExportIds.length,
    deletedFiles: dryRun
      ? allExportsToDelete.filter((e) => Boolean(e.fileKey)).length
      : deletedFiles,
    deletedListings: expiredListingIds.length,
    deletedSessions: expiredSessionCount,
    deletedAudits: expiredAuditCount,
    deletedOrphanTempFiles,
  };
}

/**
 * DPDP technical erasure hook for a single operator workspace (businessId).
 * - Removes all listing copy, keywords, check runs, field/keyword results, export files & batches,
 *   limit sets, and active sessions for that businessId.
 * - Pseudonymises operator PII (email & displayName) and deactivates the account.
 * - Preserves de-identified metadata-only AuditEntry rows (which contain zero listing/PII text).
 */
export async function eraseOperatorWorkspace(
  businessId: string,
  options?: { dryRun?: boolean },
  deps?: RetentionPurgeDeps,
): Promise<EraseWorkspaceResult> {
  if (!businessId || businessId === SYSTEM_AUDIT_BUSINESS_ID) {
    throw new AppError("FORBIDDEN", "Cannot erase the system audit sentinel workspace.");
  }

  const db = deps?.db ?? getPrisma();
  const storage = deps?.storage ?? createDefaultExportStorage();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const dryRun = options?.dryRun ?? true;

  const business = await db.business.findUnique({ where: { id: businessId } });
  if (!business || business.isSystem) {
    throw new AppError("NOT_FOUND", "Operator workspace not found.");
  }

  const [
    listingsCount,
    checkRunsCount,
    exportBatches,
    limitSetsCount,
    sessionsCount,
    operators,
    auditEntriesRetained,
  ] = await Promise.all([
    db.listingCheck.count({ where: { businessId } }),
    db.checkRun.count({ where: { businessId } }),
    db.exportBatch.findMany({ where: { businessId }, select: { id: true, fileKey: true } }),
    db.limitSet.count({ where: { businessId } }),
    db.operatorSession.count({ where: { businessId } }),
    db.operator.findMany({ where: { businessId }, select: { id: true } }),
    db.auditEntry.count({ where: { businessId } }),
  ]);

  let deletedFiles = 0;

  if (!dryRun) {
    for (const batch of exportBatches) {
      if (batch.fileKey) {
        const removed = await storage.delete(batch.fileKey);
        if (removed) deletedFiles += 1;
      }
    }

    await db.$transaction(async (tx) => {
      await tx.exportBatch.deleteMany({ where: { businessId } });
      await tx.listingCheck.deleteMany({ where: { businessId } });
      await tx.limitSet.deleteMany({ where: { businessId } });
      await tx.operatorSession.deleteMany({ where: { businessId } });

      for (const op of operators) {
        await tx.operator.update({
          where: { id: op.id },
          data: {
            email: `erased-${op.id}@erased.invalid`,
            displayName: "Erased Operator",
            isActive: false,
            updatedAt: clock.now(),
          },
        });
      }

      await tx.business.update({
        where: { id: businessId },
        data: { name: `Erased Workspace (${businessId})`, updatedAt: clock.now() },
      });

      await appendAuditEntry(
        tx,
        {
          businessId: SYSTEM_AUDIT_BUSINESS_ID,
          actorType: "system",
          actorId: "cli_erase_operator",
          action: "privacy.erase",
          resource: `business:${businessId}`,
          outcome: "success",
          metadata: {
            dryRun: false,
            deletedListings: listingsCount,
            deletedExports: exportBatches.length,
            deletedFiles,
          },
        },
        { clock, idSource },
      );
    });
  }

  return {
    dryRun,
    businessId,
    listingsCount,
    checkRunsCount,
    exportBatchesCount: exportBatches.length,
    deletedFiles: dryRun ? exportBatches.filter((b) => Boolean(b.fileKey)).length : deletedFiles,
    limitSetsCount,
    sessionsCount,
    operatorsPseudonymised: operators.length,
    auditEntriesRetained,
  };
}

/**
 * DPDP access / portability hook: exports the signed-in operator's own account & workspace data.
 * Strictly omits password hashes, session token hashes, and CSRF secrets.
 */
export async function exportOperatorAccountData(
  actor: ActorContext,
  deps?: { db?: PrismaClient; clock?: Clock; idSource?: IdSource; requestId?: string },
) {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;

  const operator = await requireOperator(actor, {
    db,
    action: "privacy.access_export",
    resource: actor.kind === "operator" ? `business:${actor.businessId}` : "business:unknown",
    requestId: deps?.requestId,
    clock,
    idSource,
  });

  const [account, limitSets, listings, exportsMeta, auditEntries] = await Promise.all([
    db.operator.findFirst({
      where: { id: operator.operatorId, businessId: operator.businessId },
      select: {
        id: true,
        businessId: true,
        email: true,
        displayName: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.limitSet.findMany({
      where: { businessId: operator.businessId },
      include: { rules: { select: { field: true, limitValue: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.listingCheck.findMany({
      where: { businessId: operator.businessId },
      include: {
        keywords: { select: { value: true, normalizedValue: true, position: true } },
        checkRuns: {
          select: {
            id: true,
            listingVersion: true,
            limitSetVersion: true,
            limitSource: true,
            countingRule: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.exportBatch.findMany({
      where: { businessId: operator.businessId },
      select: {
        id: true,
        listingCheckId: true,
        checkRunId: true,
        exportNumber: true,
        limitSetVersion: true,
        format: true,
        status: true,
        checksumSha256: true,
        byteLength: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.auditEntry.findMany({
      where: { businessId: operator.businessId },
      select: {
        id: true,
        action: true,
        resource: true,
        outcome: true,
        metadata: true,
        timestamp: true,
      },
      orderBy: { timestamp: "desc" },
      take: 500,
    }),
  ]);

  await appendAuditEntry(
    db,
    {
      businessId: operator.businessId,
      actorType: "operator",
      actorId: operator.operatorId,
      action: "privacy.access_export",
      resource: `business:${operator.businessId}`,
      outcome: "success",
      requestId: deps?.requestId,
      metadata: { count: listings.length },
    },
    { clock, idSource },
  );

  return {
    schemaVersion: "1.0",
    exportedAtUtc: clock.now().toISOString(),
    notice:
      "DPDP operator data access export. Password hashes and active session tokens are intentionally excluded.",
    account,
    limitSets,
    listings,
    exportBatches: exportsMeta,
    auditEntries,
  };
}
