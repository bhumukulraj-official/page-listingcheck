import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { createChecklistExport } from "@/lib/export/service";
import { PrivateDirExportStorage, type ExportStorage } from "@/lib/export/storage";
import { AppError } from "@/lib/foundations/errors";
import { approveLimitSet, createLimitSet } from "@/lib/limits/service";
import { updateListing } from "@/lib/listing/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 54 concurrency, idempotency & resilience (LC-X-CON)", () => {
  let prisma: PrismaClient;
  let tempDir: string;
  let storage: PrivateDirExportStorage;

  beforeAll(async () => {
    prisma = createTestPrisma();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-s54-"));
    storage = new PrivateDirExportStorage(tempDir);
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await rm(tempDir, { recursive: true, force: true });
  });

  it("LC-X-CON: 5 simultaneous check runs on same (listingVersion, limitSetVersion) produce strictly 1 CheckRun", async () => {
    const opA = makeSeedOperatorA();
    const settled = await Promise.allSettled(
      Array.from({ length: 5 }, (_, idx) =>
        runListingCheck(
          opA,
          SYNTHETIC_SEED_IDS.listingA1,
          { idempotencyKey: `race_check_${idx}`, expectedVersion: 1 },
          { db: prisma },
        ),
      ),
    );
    const fulfilled = settled.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    for (const rej of settled.filter((r) => r.status === "rejected")) {
      expect((rej as PromiseRejectedResult).reason).toBeInstanceOf(AppError);
      expect(((rej as PromiseRejectedResult).reason as AppError).statusCode).toBe(409);
    }

    const runs = await prisma.checkRun.findMany({
      where: { listingCheckId: SYNTHETIC_SEED_IDS.listingA1 },
    });
    expect(runs).toHaveLength(1);
  });

  it("LC-X-CON: simultaneous exports with SAME exportId produce strictly 1 ExportBatch (never 500) and replay identically", async () => {
    const opA = makeSeedOperatorA();
    await runListingCheck(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(opA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });

    const settled = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        createChecklistExport(
          opA,
          SYNTHETIC_SEED_IDS.listingA1,
          { format: "csv", exportId: "idem_same_export_race", expectedVersion: 1 },
          { db: prisma, storage },
        ),
      ),
    );
    const ok = settled.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof createChecklistExport>>> =>
        r.status === "fulfilled",
    );
    const rejected = settled.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok.length).toBeGreaterThanOrEqual(1);
    for (const rej of rejected) {
      expect(rej.reason).toBeInstanceOf(AppError);
      expect((rej.reason as AppError).code).toBe("CONFLICT");
    }

    const uniqueIds = new Set(ok.map((r) => r.value.exportBatch.id));
    expect(uniqueIds.size).toBe(1);
    expect(await prisma.exportBatch.count()).toBe(1);

    const replay = await createChecklistExport(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_same_export_race", expectedVersion: 1 },
      { db: prisma, storage },
    );
    expect(replay.replayed).toBe(true);
    expect(replay.exportBatch.checksumSha256).toBe(ok[0]!.value.exportBatch.checksumSha256);
  });

  it("LC-X-CON: 5 simultaneous exports with DISTINCT exportIds allocate gap-free unique EXP-YYYY-NNNN numbers via advisory lock", async () => {
    const opA = makeSeedOperatorA();
    const fixedClock = { now: () => new Date("2026-12-04T12:00:00.000Z") };
    await runListingCheck(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma, clock: fixedClock },
    );
    await markListingReviewed(opA, SYNTHETIC_SEED_IDS.listingA1, 1, {
      db: prisma,
      clock: fixedClock,
    });

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createChecklistExport(
          opA,
          SYNTHETIC_SEED_IDS.listingA1,
          {
            format: i % 2 === 0 ? "csv" : "json",
            exportId: `idem_distinct_${i}`,
            expectedVersion: 1,
          },
          { db: prisma, storage, clock: fixedClock },
        ),
      ),
    );
    const numbers = results.map((r) => r.exportBatch.exportNumber).sort();
    expect(numbers).toEqual([
      "EXP-2026-0001",
      "EXP-2026-0002",
      "EXP-2026-0003",
      "EXP-2026-0004",
      "EXP-2026-0005",
    ]);
  });

  it("LC-X-CON: concurrent optimistic-lock PATCH edits on version 1 yield exactly 1 success (v2) and 1 409 CONFLICT", async () => {
    const opA = makeSeedOperatorA();
    const settled = await Promise.allSettled([
      updateListing(
        opA,
        SYNTHETIC_SEED_IDS.listingA1,
        1,
        { title: "Winner Edit A", bullets: ["a", "", "", "", ""], keywords: [] },
        { db: prisma },
      ),
      updateListing(
        opA,
        SYNTHETIC_SEED_IDS.listingA1,
        1,
        { title: "Contender Edit B", bullets: ["b", "", "", "", ""], keywords: [] },
        { db: prisma },
      ),
    ]);

    const ok = settled.filter((r) => r.status === "fulfilled");
    const err = settled.filter((r) => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(err).toHaveLength(1);
    const errObj = (err[0] as PromiseRejectedResult).reason as AppError;
    expect(errObj.code).toBe("STALE_VERSION");
    expect(errObj.statusCode).toBe(409);

    const row = await prisma.listingCheck.findUniqueOrThrow({
      where: { id: SYNTHETIC_SEED_IDS.listingA1 },
    });
    expect(row.version).toBe(2);
  });

  it("LC-X-CON: concurrent LimitSet approvals maintain partial unique invariant (strictly 1 approved per business)", async () => {
    const opA = makeSeedOperatorA();
    const d1 = await createLimitSet(
      opA,
      {
        version: "SYNTH-RACE-1",
        source: "Race 1",
        effectiveDate: "2026-12-04",
        countingRule: "code_points",
        rules: {
          title: 110,
          bullet_1: 180,
          bullet_2: 180,
          bullet_3: 180,
          bullet_4: 180,
          bullet_5: 180,
        },
      },
      { db: prisma },
    );
    const d2 = await createLimitSet(
      opA,
      {
        version: "SYNTH-RACE-2",
        source: "Race 2",
        effectiveDate: "2026-12-04",
        countingRule: "code_points",
        rules: {
          title: 130,
          bullet_1: 190,
          bullet_2: 190,
          bullet_3: 190,
          bullet_4: 190,
          bullet_5: 190,
        },
      },
      { db: prisma },
    );

    const results = await Promise.allSettled([
      approveLimitSet(opA, d1.limitSet.id, { db: prisma }),
      approveLimitSet(opA, d2.limitSet.id, { db: prisma }),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);

    const approved = await prisma.limitSet.findMany({
      where: { businessId: SYNTHETIC_SEED_IDS.businessA, status: "approved" },
    });
    expect(approved).toHaveLength(1);
  });

  it("LC-X-CON / LC-F4-F: simulated storage failure marks ExportBatch failed, leaves listing reviewed, and retry succeeds", async () => {
    const opA = makeSeedOperatorA();
    await runListingCheck(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(opA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });

    const failingStorage: ExportStorage = {
      async write() {
        throw new Error("Simulated ENOSPC disk failure");
      },
      async read() {
        throw new Error("Unimplemented");
      },
      async delete() {
        return false;
      },
    };

    await expect(
      createChecklistExport(
        opA,
        SYNTHETIC_SEED_IDS.listingA1,
        { format: "csv", exportId: "idem_retry_after_enospc", expectedVersion: 1 },
        { db: prisma, storage: failingStorage },
      ),
    ).rejects.toThrow();

    const failedBatches = await prisma.exportBatch.findMany();
    expect(failedBatches).toHaveLength(1);
    expect(failedBatches[0]?.status).toBe("failed");
    expect(failedBatches[0]?.errorCode).toBe("STORAGE_WRITE_FAILED");
    expect(failedBatches[0]?.fileKey).toBeNull();

    const listingAfterFail = await prisma.listingCheck.findUniqueOrThrow({
      where: { id: SYNTHETIC_SEED_IDS.listingA1 },
    });
    expect(listingAfterFail.status).toBe("reviewed");

    const retry = await createChecklistExport(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_retry_after_enospc_2", expectedVersion: 1 },
      { db: prisma, storage },
    );
    expect(retry.replayed).toBe(false);
    expect(retry.exportBatch.status).toBe("completed");
    expect(await prisma.exportBatch.count({ where: { status: "completed" } })).toBe(1);
  });
});
