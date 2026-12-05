import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 14 PostgreSQL schema constraints", () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("LC-F1-F: rejects a 6th bullet slot and fewer than 5 bullet slots at DB level", async () => {
    await expect(
      prisma.listingCheck.create({
        data: {
          id: "chk_six_bullets",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          title: "Synthetic Title",
          bullets: ["1", "2", "3", "4", "5", "6"],
          status: "draft",
          limitSetVersion: "SYNTH-2026.1",
        },
      }),
    ).rejects.toThrow(/listing_checks_five_bullets_chk/);

    await expect(
      prisma.listingCheck.create({
        data: {
          id: "chk_four_bullets",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          title: "Synthetic Title",
          bullets: ["1", "2", "3", "4"],
          status: "draft",
          limitSetVersion: "SYNTH-2026.1",
        },
      }),
    ).rejects.toThrow(/listing_checks_five_bullets_chk/);
  });

  it("LC-X-ST: rejects an invalid listing status value at DB level", async () => {
    await expect(
      prisma.listingCheck.create({
        data: {
          id: "chk_bad_status",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          title: "Synthetic Title",
          bullets: ["1", "2", "3", "4", "5"],
          status: "published_to_amazon",
          limitSetVersion: "SYNTH-2026.1",
        },
      }),
    ).rejects.toThrow(/listing_checks_status_chk/);
  });

  it("LC-X-VER: rejects a second simultaneously approved limit set for the same business", async () => {
    await expect(
      prisma.limitSet.create({
        data: {
          id: "lset_second_approved",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          version: "SYNTH-2026.2",
          source: "Synthetic source",
          effectiveDate: new Date("2026-12-04T00:00:00.000Z"),
          countingRule: "code_points",
          status: "approved",
        },
      }),
    ).rejects.toThrow(/limit_sets_one_approved_per_business_idx|Unique constraint/);
  });

  it("LC-X-SEC: rejects cross-business foreign-key mismatch on CheckRun (own listing + foreign limitSet)", async () => {
    await expect(
      prisma.checkRun.create({
        data: {
          id: "run_cross_biz",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
          listingVersion: 1,
          limitSetId: SYNTHETIC_SEED_IDS.limitSetB,
          limitSetVersion: "SYNTH-2026.1",
          limitSource: "Synthetic",
          limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
          countingRule: "code_points",
          keywordLocale: "en-US",
          titleSnapshot: "Synthetic Title",
          bulletsSnapshot: ["1", "2", "3", "4", "5"],
          keywordsSnapshot: [],
        },
      }),
    ).rejects.toThrow(/check_runs_limit_set_business_fkey|Foreign key constraint/);
  });

  it("LC-X-IDEM: rejects duplicate KeywordResult per checkRun + normalized keyword + limit version", async () => {
    const run = await prisma.checkRun.create({
      data: {
        id: "run_dup_kw",
        businessId: SYNTHETIC_SEED_IDS.businessA,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        listingVersion: 1,
        limitSetId: SYNTHETIC_SEED_IDS.limitSetA,
        limitSetVersion: "SYNTH-2026.1",
        limitSource: "Synthetic",
        limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
        countingRule: "code_points",
        keywordLocale: "en-US",
        titleSnapshot: "Synthetic Title",
        bulletsSnapshot: ["1", "2", "3", "4", "5"],
        keywordsSnapshot: ["steel"],
      },
    });

    await prisma.keywordResult.create({
      data: {
        id: "kwr_1",
        businessId: SYNTHETIC_SEED_IDS.businessA,
        checkRunId: run.id,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        keywordValue: "steel",
        normalizedValue: "steel",
        limitSetVersion: "SYNTH-2026.1",
        status: "present",
        matchedField: "title",
        matchedFields: ["title"],
        perFieldCounts: { title: 1 },
        matchCount: 1,
      },
    });

    await expect(
      prisma.keywordResult.create({
        data: {
          id: "kwr_2",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          checkRunId: run.id,
          listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
          keywordValue: "STEEL",
          normalizedValue: "steel",
          limitSetVersion: "SYNTH-2026.1",
          status: "present",
          matchedField: "title",
          matchedFields: ["title"],
          perFieldCounts: { title: 1 },
          matchCount: 1,
        },
      }),
    ).rejects.toThrow(/Unique constraint/);
  });

  it("LC-F4-P: rejects duplicate exportNumber per business and duplicate exportId per listing", async () => {
    const run = await prisma.checkRun.create({
      data: {
        id: "run_dup_exp",
        businessId: SYNTHETIC_SEED_IDS.businessA,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        listingVersion: 1,
        limitSetId: SYNTHETIC_SEED_IDS.limitSetA,
        limitSetVersion: "SYNTH-2026.1",
        limitSource: "Synthetic",
        limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
        countingRule: "code_points",
        keywordLocale: "en-US",
        titleSnapshot: "Synthetic Title",
        bulletsSnapshot: ["1", "2", "3", "4", "5"],
        keywordsSnapshot: [],
      },
    });

    await prisma.exportBatch.create({
      data: {
        id: "exp_1",
        businessId: SYNTHETIC_SEED_IDS.businessA,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        checkRunId: run.id,
        limitSetVersion: "SYNTH-2026.1",
        exportId: "idem_key_0001",
        exportNumber: "EXP-20261204-0001",
        format: "csv",
        status: "completed",
        fileKey: "exports/test/exp_1.csv",
        byteLength: 42,
      },
    });

    await expect(
      prisma.exportBatch.create({
        data: {
          id: "exp_2",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
          checkRunId: run.id,
          limitSetVersion: "SYNTH-2026.1",
          exportId: "idem_key_0002",
          exportNumber: "EXP-20261204-0001",
          format: "csv",
          status: "completed",
        },
      }),
    ).rejects.toThrow(/Unique constraint/);

    await expect(
      prisma.exportBatch.create({
        data: {
          id: "exp_3",
          businessId: SYNTHETIC_SEED_IDS.businessA,
          listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
          checkRunId: run.id,
          limitSetVersion: "SYNTH-2026.1",
          exportId: "idem_key_0001",
          exportNumber: "EXP-20261204-0002",
          format: "csv",
          status: "completed",
        },
      }),
    ).rejects.toThrow(/Unique constraint/);
  });

  it("LC-X-RET: refuses to run synthetic seed when APP_ENV is production", async () => {
    const previous = process.env.APP_ENV;
    process.env.APP_ENV = "production";
    try {
      const { seedSyntheticData } = await import("../../prisma/seed");
      await expect(seedSyntheticData(prisma)).rejects.toThrow(/Refusing to execute synthetic seed/);
    } finally {
      process.env.APP_ENV = previous;
    }
  });
});
