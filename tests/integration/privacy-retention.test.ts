import { execFile } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { createChecklistExport } from "@/lib/export/service";
import { PrivateDirExportStorage, resolveSafeStoragePath } from "@/lib/export/storage";
import { SYSTEM_AUDIT_BUSINESS_ID } from "@/lib/foundations/db";
import { resetAppEnvCache } from "@/lib/foundations/env";
import {
  assertProductionConfirmation,
  eraseOperatorWorkspace,
  exportOperatorAccountData,
  runRetentionPurge,
} from "@/lib/retention/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { assertOperationDenied, makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

const execFileAsync = promisify(execFile);

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

describe("Stage 39 DPDP privacy hooks & retention purge (LC-X-RET)", () => {
  let prisma: PrismaClient;
  let tempDir: string;
  let storage: PrivateDirExportStorage;

  beforeAll(async () => {
    prisma = createTestPrisma();
    resetAppEnvCache();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-s39-"));
    storage = new PrivateDirExportStorage(tempDir);
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await rm(tempDir, { recursive: true, force: true });
  });

  it("LC-X-RET: retention purge dry-run touches nothing; apply deletes only expired exports, files, listings, and audits while preserving fresh rows", async () => {
    const operatorA = makeSeedOperatorA();
    const oldDate = new Date("2026-01-01T00:00:00.000Z");
    const freshDate = new Date("2026-12-03T00:00:00.000Z");
    const now = new Date("2026-12-04T12:00:00.000Z");

    // Listing A1 -> old export + old listing
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma, clock: { now: () => oldDate } },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, {
      db: prisma,
      clock: { now: () => oldDate },
    });
    const oldExp = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_old_exp_001", expectedVersion: 1 },
      { db: prisma, storage, clock: { now: () => oldDate } },
    );
    await prisma.$executeRaw`UPDATE listing_checks SET updated_at = ${oldDate} WHERE id = ${SYNTHETIC_SEED_IDS.listingA1}`;

    // Listing A2 -> fresh export + fresh listing
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA2,
      { expectedVersion: 1 },
      { db: prisma, clock: { now: () => freshDate } },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA2, 1, {
      db: prisma,
      clock: { now: () => freshDate },
    });
    const freshExp = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA2,
      { format: "json", exportId: "idem_fresh_exp_001", expectedVersion: 1 },
      { db: prisma, storage, clock: { now: () => freshDate } },
    );

    const oldRow = await prisma.exportBatch.findUniqueOrThrow({
      where: { id: oldExp.exportBatch.id },
    });
    const freshRow = await prisma.exportBatch.findUniqueOrThrow({
      where: { id: freshExp.exportBatch.id },
    });
    const oldFilePath = resolveSafeStoragePath(tempDir, oldRow.fileKey!);
    const freshFilePath = resolveSafeStoragePath(tempDir, freshRow.fileKey!);

    // Dry-run reports 1 expired export & 1 expired listing but deletes NOTHING
    const dryReport = await runRetentionPurge(
      { dryRun: true, exportRetentionDays: 7, listingRetentionDays: 30, auditRetentionDays: 90 },
      { db: prisma, storage, clock: { now: () => now } },
    );
    expect(dryReport.dryRun).toBe(true);
    expect(dryReport.deletedExports).toBe(1);
    expect(dryReport.deletedListings).toBe(1);
    expect(await fileExists(oldFilePath)).toBe(true);
    expect(await prisma.exportBatch.count()).toBe(2);

    // Apply deletes old export, old file, and old listing; keeps fresh export, fresh file, and fresh listing
    const applyReport = await runRetentionPurge(
      { dryRun: false, exportRetentionDays: 7, listingRetentionDays: 30, auditRetentionDays: 90 },
      { db: prisma, storage, clock: { now: () => now } },
    );
    expect(applyReport.dryRun).toBe(false);
    expect(applyReport.deletedExports).toBe(1);
    expect(applyReport.deletedFiles).toBe(1);
    expect(applyReport.deletedListings).toBe(1);
    expect(await fileExists(oldFilePath)).toBe(false);
    expect(await fileExists(freshFilePath)).toBe(true);
    expect(
      await prisma.exportBatch.findUnique({ where: { id: freshExp.exportBatch.id } }),
    ).not.toBeNull();
    expect(
      await prisma.listingCheck.findUnique({ where: { id: SYNTHETIC_SEED_IDS.listingA1 } }),
    ).toBeNull();
    expect(
      await prisma.listingCheck.findUnique({ where: { id: SYNTHETIC_SEED_IDS.listingA2 } }),
    ).not.toBeNull();

    const purgeAudit = await prisma.auditEntry.findFirst({
      where: { action: "retention.purge" },
      orderBy: { timestamp: "desc" },
    });
    expect(purgeAudit).not.toBeNull();
    expect(purgeAudit?.metadata).toMatchObject({
      dryRun: false,
      deletedExports: 1,
      deletedListings: 1,
      deletedFiles: 1,
    });
  });

  it("LC-X-RET: eraseOperatorWorkspace deletes Operator A data & files, pseudonymises PII, preserves Operator B, and blocks system sentinel", async () => {
    await expect(
      eraseOperatorWorkspace(SYSTEM_AUDIT_BUSINESS_ID, { dryRun: false }, { db: prisma, storage }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });

    const operatorA = makeSeedOperatorA();
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    const exp = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_erase_001", expectedVersion: 1 },
      { db: prisma, storage },
    );
    const expRow = await prisma.exportBatch.findUniqueOrThrow({
      where: { id: exp.exportBatch.id },
    });
    const expPath = resolveSafeStoragePath(tempDir, expRow.fileKey!);

    const dry = await eraseOperatorWorkspace(
      SYNTHETIC_SEED_IDS.businessA,
      { dryRun: true },
      { db: prisma, storage },
    );
    expect(dry.listingsCount).toBe(3);
    expect(dry.exportBatchesCount).toBe(1);
    expect(await fileExists(expPath)).toBe(true);

    const applied = await eraseOperatorWorkspace(
      SYNTHETIC_SEED_IDS.businessA,
      { dryRun: false },
      { db: prisma, storage },
    );
    expect(applied.deletedFiles).toBe(1);
    expect(applied.operatorsPseudonymised).toBe(1);
    expect(await fileExists(expPath)).toBe(false);
    expect(
      await prisma.listingCheck.count({ where: { businessId: SYNTHETIC_SEED_IDS.businessA } }),
    ).toBe(0);

    const erasedOp = await prisma.operator.findUniqueOrThrow({
      where: { id: SYNTHETIC_SEED_IDS.operatorA },
    });
    expect(erasedOp.isActive).toBe(false);
    expect(erasedOp.email).toMatch(/^erased-.*@erased\.invalid$/);
    expect(erasedOp.displayName).toBe("Erased Operator");

    // Operator B is completely untouched!
    expect(
      await prisma.listingCheck.count({ where: { businessId: SYNTHETIC_SEED_IDS.businessB } }),
    ).toBe(1);
  });

  it("blocks destructive --apply in production without --confirm-production (guard & CLI)", async () => {
    expect(() => assertProductionConfirmation("production", false, false)).toThrow(
      /--confirm-production/,
    );
    expect(() => assertProductionConfirmation("production", true, false)).not.toThrow();
    expect(() => assertProductionConfirmation("production", false, true)).not.toThrow();

    await expect(
      execFileAsync("npx", ["tsx", "scripts/retention-purge.ts", "--apply"], {
        env: { ...process.env, APP_ENV: "production", NODE_ENV: "production" },
      }),
    ).rejects.toThrow();
  });

  it("DPDP access export omits passwordHash & session tokens and denies anonymous/worker actors", async () => {
    const operatorA = makeSeedOperatorA();
    const dump = await exportOperatorAccountData(operatorA, { db: prisma });
    const serialized = JSON.stringify(dump);
    expect(dump.account?.email).toBe("operator-a@synth.example.invalid");
    expect(dump.listings).toHaveLength(3);
    expect(serialized).not.toContain("passwordHash");
    expect(serialized).not.toContain("$argon2id$");
    expect(serialized).not.toContain("tokenHash");

    await assertOperationDenied({
      db: prisma,
      label: "privacy.access_export",
      expectAction: "privacy.access_export",
      checkCrossBusiness: false,
      runAs: (actor) => exportOperatorAccountData(actor, { db: prisma }),
    });
  });
});
