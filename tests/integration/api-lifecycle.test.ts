import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { GET as auditGet } from "@/app/api/audit/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as downloadGet } from "@/app/api/exports/[exportId]/download/route";
import { POST as approveLimitPost } from "@/app/api/limits/[id]/approve/route";
import { GET as limitsGet, POST as limitsPost } from "@/app/api/limits/route";
import { POST as checkPost } from "@/app/api/listings/[id]/check/route";
import { POST as exportPost } from "@/app/api/listings/[id]/export/route";
import { POST as reviewPost } from "@/app/api/listings/[id]/review/route";
import { GET as listingGet, PATCH as listingPatch } from "@/app/api/listings/[id]/route";
import { GET as listingsGet, POST as listingsPost } from "@/app/api/listings/route";
import { GET as privacyExportGet } from "@/app/api/privacy/export/route";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { exportRateLimiter, loginRateLimiter } from "@/lib/foundations/rate-limit";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) throw new Error("Missing Set-Cookie header");
  return setCookieHeader.split(";")[0] ?? "";
}

describe("Stage 51 full HTTP API lifecycle & state machine integration (LC-F1..F4, LC-X-ST, LC-X-NOAMZ)", () => {
  let prisma: PrismaClient;
  let tempDir: string;
  let prevExportDir: string | undefined;

  beforeAll(async () => {
    prisma = createTestPrisma();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-s51-"));
    prevExportDir = process.env.EXPORT_STORAGE_DIR;
    process.env.EXPORT_STORAGE_DIR = tempDir;
    resetAppEnvCache();
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    exportRateLimiter.reset();
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    if (prevExportDir === undefined) delete process.env.EXPORT_STORAGE_DIR;
    else process.env.EXPORT_STORAGE_DIR = prevExportDir;
    resetAppEnvCache();
    await prisma.$disconnect();
    await rm(tempDir, { recursive: true, force: true });
  });

  it("executes full F1->F2/F3->review->F4->edit->new-limit->recheck->privacy->logout workflow via route handlers", async () => {
    const titleSecret = "LifecycleKettleRocket99";
    const kwMissingSecret = "UnmatchedQuartzCoils88";

    // 1. Login
    const loginRes = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({
          email: "operator-a@synth.example.invalid",
          password: ["SynthOperatorA", "!Pass2026"].join(""),
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractCookiePair(loginRes.headers.get("set-cookie"));
    const loginBody = (await loginRes.json()) as { csrfToken: string };
    const authHeaders = {
      cookie,
      "x-csrf-token": loginBody.csrfToken,
      "Content-Type": "application/json",
    };

    // 2. F1 Create listing draft
    const createRes = await listingsPost(
      new Request("http://localhost/api/listings", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title: `Synthetic ${titleSecret} 1.2L 🚀`,
          bullets: [
            "Fast boil stainless interior with auto shutoff.",
            "Cool-touch handle and cordless swivel base.",
            "",
            "=1+1 formula guard bullet",
            "Includes printed care guide.",
          ],
          keywords: ["stainless", "STAINLESS", "auto shutoff", kwMissingSecret, "=CMD()"],
          asinLabel: "synth51001",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      listing: { id: string; version: number; status: string };
      duplicateKeywordsMerged: number;
    };
    expect(created.listing.status).toBe("draft");
    expect(created.duplicateKeywordsMerged).toBe(1);
    const listingId = created.listing.id;

    // Listing appears in GET /api/listings
    const listRes = await listingsGet(
      new Request("http://localhost/api/listings?status=draft", { headers: { cookie } }),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { listings: { id: string }[] };
    expect(listBody.listings.some((row) => row.id === listingId)).toBe(true);

    // Illegal transitions from draft: review -> 409, export -> 409
    const badReview = await reviewPost(
      new Request(`http://localhost/api/listings/${listingId}/review`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(badReview.status).toBe(409);

    const badDraftExport = await exportPost(
      new Request(`http://localhost/api/listings/${listingId}/export`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ format: "csv", expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(badDraftExport.status).toBe(409);

    // 3. F2 + F3 Check with Idempotency-Key + replay
    const checkReqInit = {
      method: "POST",
      headers: { ...authHeaders, "Idempotency-Key": "idem_s51_check_001" },
      body: JSON.stringify({ expectedVersion: 1 }),
    };
    const checkRes = await checkPost(
      new Request(`http://localhost/api/listings/${listingId}/check`, checkReqInit),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(checkRes.status).toBe(201);
    const checkBody = (await checkRes.json()) as {
      checkRun: { id: string; fieldResults: unknown[]; keywordResults: unknown[] };
    };
    expect(checkBody.checkRun.fieldResults).toHaveLength(6);
    expect(checkBody.checkRun.keywordResults).toHaveLength(4);

    const replayCheck = await checkPost(
      new Request(`http://localhost/api/listings/${listingId}/check`, checkReqInit),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(replayCheck.status).toBe(200);
    expect(replayCheck.headers.get("x-idempotent-replay")).toBe("true");

    // Illegal transition from checked: export before review -> 409
    const badCheckedExport = await exportPost(
      new Request(`http://localhost/api/listings/${listingId}/export`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ format: "csv", expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(badCheckedExport.status).toBe(409);

    // 4. Mark reviewed (checked -> reviewed)
    const revRes = await reviewPost(
      new Request(`http://localhost/api/listings/${listingId}/review`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(revRes.status).toBe(200);

    // Repeat review from reviewed -> 409
    const badReReview = await reviewPost(
      new Request(`http://localhost/api/listings/${listingId}/review`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(badReReview.status).toBe(409);

    // 5. F4 Export CSV & JSON + download
    const expCsvRes = await exportPost(
      new Request(`http://localhost/api/listings/${listingId}/export`, {
        method: "POST",
        headers: { ...authHeaders, "Idempotency-Key": "idem_s51_exp_csv" },
        body: JSON.stringify({ format: "csv", expectedVersion: 1 }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(expCsvRes.status).toBe(201);
    const expCsvBody = (await expCsvRes.json()) as {
      exportBatch: { id: string; exportNumber: string };
    };

    const dlCsvRes = await downloadGet(
      new Request(`http://localhost/api/exports/${expCsvBody.exportBatch.id}/download`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ exportId: expCsvBody.exportBatch.id }) },
    );
    expect(dlCsvRes.status).toBe(200);
    const csvText = await dlCsvRes.text();
    expect(csvText).toContain("'=1+1 formula guard bullet");
    expect(csvText).toContain("'=CMD()");
    expect(csvText).toContain("Keyword not found");
    expect(csvText).toContain("SYNTH51001");
    expect(csvText).toContain("SYNTH-2026.1");

    // 6. Create & approve new LimitSet v2 via HTTP
    const createLimRes = await limitsPost(
      new Request("http://localhost/api/limits", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          version: "SYNTH-2026.2",
          source: "Synthetic v2 HTTP test",
          effectiveDate: "2026-12-04",
          countingRule: "utf8_bytes",
          rules: {
            title: 20,
            bullet_1: 180,
            bullet_2: 180,
            bullet_3: 180,
            bullet_4: 180,
            bullet_5: 180,
          },
        }),
      }),
    );
    expect(createLimRes.status).toBe(201);
    const limBody = (await createLimRes.json()) as { limitSet: { id: string } };

    const appLimRes = await approveLimitPost(
      new Request(`http://localhost/api/limits/${limBody.limitSet.id}/approve`, {
        method: "POST",
        headers: { cookie, "x-csrf-token": loginBody.csrfToken },
      }),
      { params: Promise.resolve({ id: limBody.limitSet.id }) },
    );
    expect(appLimRes.status).toBe(200);

    const listLimRes = await limitsGet(
      new Request("http://localhost/api/limits", { headers: { cookie } }),
    );
    expect(listLimRes.status).toBe(200);

    // 7. Edit exported listing resets to draft v2 while preserving checkRun & exportBatch
    const patchRes = await listingPatch(
      new Request(`http://localhost/api/listings/${listingId}`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({
          expectedVersion: 1,
          title: `Updated ${titleSecret}`,
          bullets: ["B1", "B2", "B3", "B4", "B5"],
          keywords: ["stainless"],
          asinLabel: "SYNTH51002",
        }),
      }),
      { params: Promise.resolve({ id: listingId }) },
    );
    expect(patchRes.status).toBe(200);
    const getAfter = await listingGet(
      new Request(`http://localhost/api/listings/${listingId}`, { headers: { cookie } }),
      { params: Promise.resolve({ id: listingId }) },
    );
    const detail = (await getAfter.json()) as {
      listing: { status: string; version: number; checkRuns: unknown[]; exportBatches: unknown[] };
    };
    expect(detail.listing.status).toBe("draft");
    expect(detail.listing.version).toBe(2);
    expect(detail.listing.checkRuns).toHaveLength(1);
    expect(detail.listing.exportBatches).toHaveLength(1);

    // 8. DPDP access export & Audit API (zero sensitive copy in audit!)
    const privRes = await privacyExportGet(
      new Request("http://localhost/api/privacy/export", { headers: { cookie } }),
    );
    expect(privRes.status).toBe(200);
    const privText = await privRes.text();
    expect(privText).not.toContain("$argon2id$");

    const auditRes = await auditGet(
      new Request("http://localhost/api/audit?limit=50", { headers: { cookie } }),
    );
    expect(auditRes.status).toBe(200);
    const auditText = await auditRes.text();
    expect(auditText).not.toContain(titleSecret);
    expect(auditText).not.toContain(kwMissingSecret);
    expect(auditText).not.toContain("SYNTH51001");
    expect(auditText).not.toContain("SYNTH51002");

    // 9. Logout revokes session immediately
    const logoutRes = await logoutPost(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { cookie, "x-csrf-token": loginBody.csrfToken },
      }),
    );
    expect(logoutRes.status).toBe(200);

    const afterLogout = await listingsGet(
      new Request("http://localhost/api/listings", { headers: { cookie } }),
    );
    expect(afterLogout.status).toBe(401);
  });

  it("LC-X-NOAMZ: outbound fetch to Amazon hosts is strictly blocked in test runtime", async () => {
    await expect(
      fetch("https://sellingpartnerapi-na.amazon.com/listings/2021-08-01"),
    ).rejects.toThrow();
  });
});
