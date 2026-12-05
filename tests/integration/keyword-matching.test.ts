import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { runListingCheck } from "@/lib/checks/service";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { createListing } from "@/lib/listing/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 22 F3 keyword matching service integration", () => {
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

  it("LC-F3-P: persists accurate present and missing KeywordResult rows in the same atomic CheckRun transaction", async () => {
    const operatorA = makeSeedOperatorA();
    // Seed listingA1 has keywords: stainless steel, leakproof cap, wide mouth, titanium filter (missing), 750ml
    const result = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1, idempotencyKey: "idem_f3_alpha1" },
      { db: prisma, requestId: "req_f3_alpha1" },
    );

    const byNorm = new Map(result.checkRun.keywordResults.map((row) => [row.normalizedValue, row]));
    expect(byNorm.size).toBe(5);
    expect(byNorm.get("stainless steel")).toMatchObject({
      status: "present",
      matchedField: "bullet_1",
      matchCount: 1,
    });
    expect(byNorm.get("leakproof cap")).toMatchObject({
      status: "present",
      matchedField: "title",
      matchCount: 1,
    });
    expect(byNorm.get("wide mouth")).toMatchObject({
      status: "present",
      matchedField: "bullet_2",
      matchCount: 1,
    });
    expect(byNorm.get("titanium filter")).toMatchObject({
      status: "missing",
      matchedField: null,
      matchedFields: [],
      matchCount: 0,
    });
    expect(byNorm.get("750ml")).toMatchObject({
      status: "present",
      matchedField: "title",
      matchCount: 1,
    });

    // Audit metadata records counts only — never keyword strings (LC-X-LOG)
    const audit = await prisma.auditEntry.findFirst({
      where: { businessId: operatorA.businessId, action: "listing.check" },
      orderBy: { timestamp: "desc" },
    });
    expect(audit?.metadata).toMatchObject({
      keywordCount: 5,
      presentKeywordCount: 4,
      missingKeywordCount: 1,
    });
    const serializedAudit = JSON.stringify(audit);
    expect(serializedAudit).not.toContain("titanium filter");
    expect(serializedAudit).not.toContain("stainless steel");
  });

  it("LC-F3-F: handles zero keywords and all-missing keywords cleanly without leaking keyword text", async () => {
    const operatorA = makeSeedOperatorA();
    const zeroKwDraft = await createListing(
      operatorA,
      {
        title: "Synthetic Plain Ceramic Tray",
        bullets: ["Matte glaze", "", "", "", ""],
        keywords: [],
      },
      { db: prisma },
    );
    const zeroRun = await runListingCheck(
      operatorA,
      zeroKwDraft.listing.id,
      { expectedVersion: 1 },
      { db: prisma },
    );
    expect(zeroRun.checkRun.keywordResults).toHaveLength(0);
    expect(zeroRun.checkRun.fieldResults).toHaveLength(6);

    const secretKw = "SECRET_UNMATCHED_PHRASE_991";
    const missingDraft = await createListing(
      operatorA,
      {
        title: "Synthetic High Capacity Bottle",
        bullets: ["Simple flask design", "", "", "", ""],
        keywords: ["cap", "bottles", "thermos", secretKw],
      },
      { db: prisma },
    );
    const missingRun = await runListingCheck(
      operatorA,
      missingDraft.listing.id,
      { expectedVersion: 1 },
      { db: prisma },
    );
    expect(missingRun.checkRun.keywordResults).toHaveLength(4);
    expect(missingRun.checkRun.keywordResults.every((kr) => kr.status === "missing")).toBe(true);

    const audits = await prisma.auditEntry.findMany({
      where: { businessId: operatorA.businessId },
    });
    expect(JSON.stringify(audits)).not.toContain(secretKw);
  });
});
