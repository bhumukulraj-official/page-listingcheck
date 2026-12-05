import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { createChecklistExport, downloadChecklistExport } from "@/lib/export/service";
import { PrivateDirExportStorage, type ExportStorage } from "@/lib/export/storage";
import type { Clock } from "@/lib/foundations/clock";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { approveLimitSet, createLimitSet } from "@/lib/limits/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { assertOperationDenied, makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 23 F4 checklist export service integration", () => {
  let prisma: PrismaClient;
  let tempStorageDir: string;
  let storage: PrivateDirExportStorage;

  beforeAll(async () => {
    prisma = createTestPrisma();
    resetAppEnvCache();
    tempStorageDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-f4-"));
    storage = new PrivateDirExportStorage(tempStorageDir);
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await rm(tempStorageDir, { recursive: true, force: true });
  });

  async function prepareReviewedListingA1() {
    const operatorA = makeSeedOperatorA();
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    return operatorA;
  }

  it("LC-F4-P & LC-X-IDEM: exports CSV and JSON from reviewed listing, assigns sequential numbers, replays same exportId without duplicating, and downloads with SHA-256 check", async () => {
    const operatorA = await prepareReviewedListingA1();
    const clock: Clock = { now: () => new Date("2026-12-04T10:00:00.000Z") };

    const first = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_exp_csv_001", expectedVersion: 1 },
      { db: prisma, storage, clock, requestId: "req_exp_1" },
    );
    expect(first.replayed).toBe(false);
    expect(first.exportBatch.status).toBe("completed");
    expect(first.exportBatch.exportNumber).toBe("EXP-2026-0001");
    expect(first.listing?.status).toBe("exported");

    // Idempotent replay
    const replay = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_exp_csv_001", expectedVersion: 1 },
      { db: prisma, storage, clock },
    );
    expect(replay.replayed).toBe(true);
    expect(replay.exportBatch.id).toBe(first.exportBatch.id);

    // Second format export (re-export from exported state) gets EXP-2026-0002
    const second = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "json", exportId: "idem_exp_json_002", expectedVersion: 1 },
      { db: prisma, storage, clock },
    );
    expect(second.exportBatch.exportNumber).toBe("EXP-2026-0002");

    // Download verifies SHA-256 and contains disclaimer + keyword statuses
    const downloadedCsv = await downloadChecklistExport(operatorA, first.exportBatch.id, {
      db: prisma,
      storage,
      clock,
    });
    expect(downloadedCsv.filename).toBe("listingcheck-EXP-2026-0001.csv");
    const csvText = downloadedCsv.bytes.toString("utf8");
    expect(csvText).toContain("SYNTH-2026.1");
    expect(csvText).toContain("Keyword not found");
    expect(csvText).toContain("Present");
    expect(csvText).toContain("SYNTH00001");

    const downloadedJson = await downloadChecklistExport(operatorA, second.exportBatch.id, {
      db: prisma,
      storage,
      clock,
    });
    const parsedJson = JSON.parse(downloadedJson.bytes.toString("utf8"));
    expect(parsedJson.exportNumber).toBe("EXP-2026-0002");
    expect(parsedJson.summary).toMatchObject({
      fieldsTotal: 6,
      fieldsPass: 6,
      fieldsOver: 0,
      keywordsTotal: 5,
      keywordsPresent: 4,
      keywordsMissing: 1,
    });
  });

  it("LC-X-ST & LC-F4-F: rejects PDF format (422) and rejects exporting draft or checked listings (409)", async () => {
    const operatorA = makeSeedOperatorA();

    // Draft -> 409
    await expect(
      createChecklistExport(
        operatorA,
        SYNTHETIC_SEED_IDS.listingA1,
        { format: "csv", exportId: "idem_draft_001" },
        { db: prisma, storage },
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION", statusCode: 409 });

    // Checked (not yet reviewed) -> 409
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await expect(
      createChecklistExport(
        operatorA,
        SYNTHETIC_SEED_IDS.listingA1,
        { format: "csv", exportId: "idem_checked_001" },
        { db: prisma, storage },
      ),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION", statusCode: 409 });

    // Unsupported format (pdf) -> 422
    await expect(
      createChecklistExport(
        operatorA,
        SYNTHETIC_SEED_IDS.listingA1,
        { format: "pdf", exportId: "idem_pdf_001" },
        { db: prisma, storage },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 422 });
  });

  it("LC-F4-F: forced storage failure records failed ExportBatch, leaves listing in reviewed state, and allows retry", async () => {
    const operatorA = await prepareReviewedListingA1();
    const failingStorage: ExportStorage = {
      async write() {
        throw new Error("Simulated disk full ENOSPC");
      },
      async read() {
        throw new Error("unimplemented");
      },
      async delete() {
        return false;
      },
    };

    await expect(
      createChecklistExport(
        operatorA,
        SYNTHETIC_SEED_IDS.listingA1,
        { format: "csv", exportId: "idem_fail_001", expectedVersion: 1 },
        { db: prisma, storage: failingStorage },
      ),
    ).rejects.toMatchObject({ code: "EXPORT_FAILED", statusCode: 500 });

    const listingAfterFail = await prisma.listingCheck.findUniqueOrThrow({
      where: { id: SYNTHETIC_SEED_IDS.listingA1 },
    });
    expect(listingAfterFail.status).toBe("reviewed");

    const failedBatch = await prisma.exportBatch.findFirstOrThrow({
      where: { listingCheckId: SYNTHETIC_SEED_IDS.listingA1, exportId: "idem_fail_001" },
    });
    expect(failedBatch.status).toBe("failed");
    expect(failedBatch.errorCode).toBe("STORAGE_WRITE_FAILED");

    // Retrying with a new exportId succeeds cleanly!
    const retry = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_retry_002", expectedVersion: 1 },
      { db: prisma, storage },
    );
    expect(retry.exportBatch.status).toBe("completed");
    expect(retry.listing?.status).toBe("exported");
  });

  it("LC-X-VER & authz: new approved LimitSet leaves prior export untouched; denies anon, worker, and operator B", async () => {
    const operatorA = await prepareReviewedListingA1();
    const exp = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "json", exportId: "idem_ver_001", expectedVersion: 1 },
      { db: prisma, storage },
    );

    const draftV2 = await createLimitSet(
      operatorA,
      {
        version: "SYNTH-2026.2",
        source: "Synthetic v2",
        effectiveDate: "2026-12-04",
        countingRule: "code_points",
        rules: { title: 50, bullet_1: 50, bullet_2: 50, bullet_3: 50, bullet_4: 50, bullet_5: 50 },
      },
      { db: prisma },
    );
    await approveLimitSet(operatorA, draftV2.limitSet.id, { db: prisma });

    // Prior export still downloads cleanly with original SYNTH-2026.1 checksum & content.
    const priorDownload = await downloadChecklistExport(operatorA, exp.exportBatch.id, {
      db: prisma,
      storage,
    });
    const parsed = JSON.parse(priorDownload.bytes.toString("utf8"));
    expect(parsed.limitSet.version).toBe("SYNTH-2026.1");

    await assertOperationDenied({
      db: prisma,
      label: "export.create",
      expectAction: "export.create",
      runAs: (actor) =>
        createChecklistExport(
          actor,
          SYNTHETIC_SEED_IDS.listingA1,
          { format: "csv", exportId: "idem_denied_001" },
          { db: prisma, storage },
        ),
    });

    await assertOperationDenied({
      db: prisma,
      label: "export.download",
      expectAction: "export.download",
      runAs: (actor) => downloadChecklistExport(actor, exp.exportBatch.id, { db: prisma, storage }),
    });
  });
});
