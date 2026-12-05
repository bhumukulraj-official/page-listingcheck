import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { AppError } from "@/lib/foundations/errors";
import { resetAppEnvCache } from "@/lib/foundations/env";
import {
  createListing,
  getListingDetail,
  listListings,
  updateListing,
} from "@/lib/listing/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { assertOperationDenied, makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 20 F1 listing intake service integration", () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
    resetAppEnvCache();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("LC-F1-P: operator saves a valid title, five bullets, keywords, and optional ASIN label with limit version and audit IDs only", async () => {
    const operatorA = makeSeedOperatorA();
    const secretMarker = "UNIQUE_MARKER_F1_CREATE_NEVER_IN_AUDIT";
    const result = await createListing(
      operatorA,
      {
        title: `Synthetic Kettle ${secretMarker}`,
        bullets: ["Bullet one", "Bullet two", "", "Bullet four", "Bullet five"],
        keywords: ["Electric Kettle", "electric   kettle", "boil dry"],
        asinLabel: "synth90001",
      },
      { db: prisma, requestId: "req_f1_create" },
    );

    expect(result.listing.status).toBe("draft");
    expect(result.listing.version).toBe(1);
    expect(result.listing.limitSetVersion).toBe("SYNTH-2026.1");
    expect(result.listing.asinLabel).toBe("SYNTH90001");
    expect(result.listing.bullets).toHaveLength(5);
    expect(result.listing.keywords).toHaveLength(2);
    expect(result.duplicateKeywordsMerged).toBe(1);

    const audit = await prisma.auditEntry.findFirst({
      where: { businessId: operatorA.businessId, action: "listing.create" },
      orderBy: { timestamp: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit?.resource).toBe(`listing:${result.listing.id}`);
    expect(JSON.stringify(audit)).not.toContain(secretMarker);
  });

  it("LC-F1-F: invalid input writes nothing, never truncates, and stale update returns 409", async () => {
    const operatorA = makeSeedOperatorA();
    const beforeCount = await prisma.listingCheck.count({
      where: { businessId: operatorA.businessId },
    });

    await expect(
      createListing(
        operatorA,
        {
          title: "x".repeat(501),
          bullets: ["1", "2", "3", "4"],
          keywords: ["ok"],
          asinLabel: "INVALID!",
        },
        { db: prisma },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 422 });

    const afterCount = await prisma.listingCheck.count({
      where: { businessId: operatorA.businessId },
    });
    expect(afterCount).toBe(beforeCount);

    await expect(
      updateListing(
        operatorA,
        SYNTHETIC_SEED_IDS.listingA1,
        99,
        {
          title: "Updated synthetic title",
          bullets: ["1", "2", "3", "4", "5"],
          keywords: [],
          asinLabel: null,
        },
        { db: prisma },
      ),
    ).rejects.toMatchObject({ code: "STALE_VERSION", statusCode: 409 });
  });

  it("LC-F1-P / DG-05: editing a checked listing returns it to draft, increments version, and preserves prior CheckRun and KeywordResult", async () => {
    const operatorA = makeSeedOperatorA();

    // Seed a prior CheckRun + KeywordResult directly so we prove F1 edit leaves it intact.
    await prisma.listingCheck.update({
      where: { id: SYNTHETIC_SEED_IDS.listingA1 },
      data: { status: "checked" },
    });
    const priorRun = await prisma.checkRun.create({
      data: {
        id: "run_prior_f1",
        businessId: operatorA.businessId,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        listingVersion: 1,
        limitSetId: SYNTHETIC_SEED_IDS.limitSetA,
        limitSetVersion: "SYNTH-2026.1",
        limitSource: "Synthetic",
        limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
        countingRule: "code_points",
        keywordLocale: "en-US",
        titleSnapshot: "Original snapshot title",
        bulletsSnapshot: ["1", "2", "3", "4", "5"],
        keywordsSnapshot: ["stainless steel"],
      },
    });
    const existingKw = await prisma.keyword.findFirstOrThrow({
      where: { listingCheckId: SYNTHETIC_SEED_IDS.listingA1 },
    });
    await prisma.keywordResult.create({
      data: {
        id: "kwr_prior_f1",
        businessId: operatorA.businessId,
        checkRunId: priorRun.id,
        listingCheckId: SYNTHETIC_SEED_IDS.listingA1,
        keywordId: existingKw.id,
        keywordValue: existingKw.value,
        normalizedValue: existingKw.normalizedValue,
        limitSetVersion: "SYNTH-2026.1",
        status: "present",
        matchedField: "bullet_1",
        matchedFields: ["bullet_1"],
        perFieldCounts: { bullet_1: 1 },
        matchCount: 1,
      },
    });

    const updated = await updateListing(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      1,
      {
        title: "Revised synthetic title v2",
        bullets: ["New 1", "New 2", "New 3", "New 4", "New 5"],
        keywords: ["brand new keyword"],
        asinLabel: "SYNTH00009",
      },
      { db: prisma },
    );

    expect(updated.requiresRecheck).toBe(true);
    expect(updated.listing.status).toBe("draft");
    expect(updated.listing.version).toBe(2);
    expect(updated.listing.checkRuns).toHaveLength(1);
    expect(updated.listing.checkRuns[0]?.titleSnapshot).toBe("Original snapshot title");
    expect(updated.listing.checkRuns[0]?.keywordResults).toHaveLength(1);
    expect(updated.listing.checkRuns[0]?.keywordResults[0]?.keywordValue).toBe(existingKw.value);
  });

  it("LC-F1-F: enforces pagination cap and denies anonymous, worker, and cross-operator access", async () => {
    const operatorA = makeSeedOperatorA();
    const page = await listListings(operatorA, { limit: 999 }, { db: prisma });
    expect(page.listings.length).toBeLessThanOrEqual(50);
    expect(page.listings.every((row) => row.id !== SYNTHETIC_SEED_IDS.listingB1)).toBe(true);

    await assertOperationDenied({
      db: prisma,
      label: "listing.create",
      expectAction: "listing.create",
      checkCrossBusiness: false,
      runAs: (actor) =>
        createListing(
          actor,
          {
            title: "Blocked",
            bullets: ["1", "2", "3", "4", "5"],
            keywords: [],
          },
          { db: prisma },
        ),
    });

    await assertOperationDenied({
      db: prisma,
      label: "listing.update",
      expectAction: "listing.update",
      runAs: (actor) =>
        updateListing(
          actor,
          SYNTHETIC_SEED_IDS.listingA1,
          1,
          {
            title: "Blocked edit",
            bullets: ["1", "2", "3", "4", "5"],
            keywords: [],
          },
          { db: prisma },
        ),
    });

    await assertOperationDenied({
      db: prisma,
      label: "listing.read (cross-biz & anon)",
      expectAction: "listing.read",
      checkWorker: false,
      runAs: (actor) => getListingDetail(actor, SYNTHETIC_SEED_IDS.listingA1, { db: prisma }),
    });

    await expect(
      listListings(operatorA, { status: "bogus" }, { db: prisma }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
