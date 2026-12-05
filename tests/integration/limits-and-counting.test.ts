import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { approveLimitSet, createLimitSet, listLimitSets } from "@/lib/limits/service";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { assertOperationDenied, makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 21 F2 limits & length check integration", () => {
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

  it("LC-F2-P: runs check against approved snapshot, saves 6 FieldResult rows, and flags over-limit listing", async () => {
    const operatorA = makeSeedOperatorA();
    const okRun = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1, idempotencyKey: "idem_f2_a1_001" },
      { db: prisma, requestId: "req_f2_ok" },
    );

    expect(okRun.replayed).toBe(false);
    expect(okRun.checkRun.limitSetVersion).toBe("SYNTH-2026.1");
    expect(okRun.checkRun.fieldResults).toHaveLength(6);
    expect(okRun.checkRun.fieldResults.every((fr) => fr.status === "pass")).toBe(true);
    expect(okRun.listing?.status).toBe("checked");

    // listingA2 is seeded with an over-limit title (154 > 120) and an empty bullet_3 (0).
    const overRun = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA2,
      { expectedVersion: 1, idempotencyKey: "idem_f2_a2_001" },
      { db: prisma },
    );
    const titleRes = overRun.checkRun.fieldResults.find((fr) => fr.field === "title");
    const bullet3Res = overRun.checkRun.fieldResults.find((fr) => fr.field === "bullet_3");
    expect(titleRes?.status).toBe("over");
    expect(titleRes?.count).toBe(154);
    expect(titleRes?.limitValue).toBe(120);
    expect(bullet3Res?.status).toBe("pass");
    expect(bullet3Res?.count).toBe(0);
  });

  it("LC-F2-F: refuses check with CONFIG_INCOMPLETE when no approved LimitSet exists and leaves listing draft", async () => {
    const operatorA = makeSeedOperatorA();
    await prisma.limitSet.update({
      where: { id: SYNTHETIC_SEED_IDS.limitSetA },
      data: { status: "superseded" },
    });

    await expect(
      runListingCheck(operatorA, SYNTHETIC_SEED_IDS.listingA1, {}, { db: prisma }),
    ).rejects.toMatchObject({ code: "CONFIG_INCOMPLETE", statusCode: 422 });

    const listing = await prisma.listingCheck.findUniqueOrThrow({
      where: { id: SYNTHETIC_SEED_IDS.listingA1 },
    });
    expect(listing.status).toBe("draft");
    expect(await prisma.checkRun.count({ where: { listingCheckId: listing.id } })).toBe(0);
  });

  it("LC-X-IDEM: repeating POST check with the same Idempotency-Key replays the original CheckRun without duplicates", async () => {
    const operatorA = makeSeedOperatorA();
    const first = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1, idempotencyKey: "idem_repeat_key_123" },
      { db: prisma },
    );
    const second = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1, idempotencyKey: "idem_repeat_key_123" },
      { db: prisma },
    );

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.checkRun.id).toBe(first.checkRun.id);
    expect(
      await prisma.checkRun.count({ where: { listingCheckId: SYNTHETIC_SEED_IDS.listingA1 } }),
    ).toBe(1);
  });

  it("LC-X-VER: approving a new LimitSet version archives prior version and preserves prior CheckRun intact", async () => {
    const operatorA = makeSeedOperatorA();
    const runV1 = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    expect(runV1.checkRun.limitSetVersion).toBe("SYNTH-2026.1");

    const draft = await createLimitSet(
      operatorA,
      {
        version: "SYNTH-2026.2",
        source: "Synthetic Tightened Snapshot v2",
        sourceUrl: "https://example.invalid/synth-v2",
        effectiveDate: "2026-12-04",
        countingRule: "utf8_bytes",
        rules: {
          title: 25, // tighter than listingA1 title
          bullet_1: 150,
          bullet_2: 150,
          bullet_3: 150,
          bullet_4: 150,
          bullet_5: 150,
        },
      },
      { db: prisma },
    );
    expect(draft.limitSet.status).toBe("draft");

    const approved = await approveLimitSet(operatorA, draft.limitSet.id, { db: prisma });
    expect(approved.limitSet.status).toBe("approved");
    expect(approved.priorArchivedVersion).toBe("SYNTH-2026.1");

    // Prior CheckRun is completely unchanged!
    const preservedV1 = await prisma.checkRun.findUniqueOrThrow({
      where: { id: runV1.checkRun.id },
      include: { fieldResults: true },
    });
    expect(preservedV1.limitSetVersion).toBe("SYNTH-2026.1");
    expect(preservedV1.fieldResults.find((fr) => fr.field === "title")?.status).toBe("pass");

    // Re-running check creates a NEW CheckRun against SYNTH-2026.2 (title now over 25 bytes).
    const runV2 = await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    expect(runV2.checkRun.id).not.toBe(runV1.checkRun.id);
    expect(runV2.checkRun.limitSetVersion).toBe("SYNTH-2026.2");
    expect(runV2.checkRun.fieldResults.find((fr) => fr.field === "title")?.status).toBe("over");
  });

  it("LC-X-ST & authz: blocks draft->reviewed skip and denies anon/worker/cross-operator on limits and checks", async () => {
    const operatorA = makeSeedOperatorA();
    await expect(
      markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma }),
    ).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION", statusCode: 409 });

    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    const reviewed = await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, {
      db: prisma,
    });
    expect(reviewed.listing?.status).toBe("reviewed");

    await assertOperationDenied({
      db: prisma,
      label: "limit_set.list",
      expectAction: "limit_set.list",
      checkCrossBusiness: false,
      runAs: (actor) => listLimitSets(actor, { db: prisma }),
    });

    await assertOperationDenied({
      db: prisma,
      label: "limit_set.approve",
      expectAction: "limit_set.approve",
      runAs: (actor) => approveLimitSet(actor, SYNTHETIC_SEED_IDS.limitSetA, { db: prisma }),
    });

    await assertOperationDenied({
      db: prisma,
      label: "listing.check",
      expectAction: "listing.check",
      runAs: (actor) => runListingCheck(actor, SYNTHETIC_SEED_IDS.listingA1, {}, { db: prisma }),
    });

    await assertOperationDenied({
      db: prisma,
      label: "listing.review",
      expectAction: "listing.review",
      runAs: (actor) => markListingReviewed(actor, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma }),
    });
  });
});
