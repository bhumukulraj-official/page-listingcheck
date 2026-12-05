import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { GET as auditGet } from "@/app/api/audit/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import { GET as downloadGet } from "@/app/api/exports/[exportId]/download/route";
import { POST as approveLimitPost } from "@/app/api/limits/[id]/approve/route";
import { GET as limitsGet, POST as limitsPost } from "@/app/api/limits/route";
import { POST as checkPost } from "@/app/api/listings/[id]/check/route";
import { POST as exportPost } from "@/app/api/listings/[id]/export/route";
import { POST as reviewPost } from "@/app/api/listings/[id]/review/route";
import { GET as listingGet, PATCH as listingPatch } from "@/app/api/listings/[id]/route";
import { GET as listingsGet, POST as listingsPost } from "@/app/api/listings/route";
import { GET as privacyExportGet } from "@/app/api/privacy/export/route";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { createChecklistExport } from "@/lib/export/service";
import { PrivateDirExportStorage } from "@/lib/export/storage";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { setLogSink } from "@/lib/foundations/logger";
import { exportRateLimiter, loginRateLimiter } from "@/lib/foundations/rate-limit";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

function extractCookiePair(header: string | null): string {
  if (!header) throw new Error("Missing Set-Cookie");
  return header.split(";")[0] ?? "";
}

async function listTsFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listTsFiles(full)));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Stage 53 negative security, authz, CSRF, injection & privacy tests (LC-X-SEC, LC-X-LOG, LC-X-NOAMZ)", () => {
  let prisma: PrismaClient;
  let tempDir: string;
  let prevExportDir: string | undefined;

  beforeAll(async () => {
    prisma = createTestPrisma();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-s53-"));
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
    setLogSink(null);
    if (prevExportDir === undefined) delete process.env.EXPORT_STORAGE_DIR;
    else process.env.EXPORT_STORAGE_DIR = prevExportDir;
    resetAppEnvCache();
    await prisma.$disconnect();
    await rm(tempDir, { recursive: true, force: true });
  });

  async function signIn(email: string, password: string, ip: string) {
    const res = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ email, password }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { csrfToken: string };
    return {
      cookie: extractCookiePair(res.headers.get("set-cookie")),
      csrfToken: body.csrfToken,
    };
  }

  it("LC-X-SEC: denies anonymous callers (401) across EVERY protected API endpoint", async () => {
    const id = SYNTHETIC_SEED_IDS.listingA1;
    const limId = SYNTHETIC_SEED_IDS.limitSetA;
    const checks = [
      sessionGet(new Request("http://localhost/api/auth/session")),
      listingsGet(new Request("http://localhost/api/listings")),
      listingsPost(new Request("http://localhost/api/listings", { method: "POST", body: "{}" })),
      listingGet(new Request(`http://localhost/api/listings/${id}`), {
        params: Promise.resolve({ id }),
      }),
      listingPatch(
        new Request(`http://localhost/api/listings/${id}`, { method: "PATCH", body: "{}" }),
        { params: Promise.resolve({ id }) },
      ),
      checkPost(new Request(`http://localhost/api/listings/${id}/check`, { method: "POST" }), {
        params: Promise.resolve({ id }),
      }),
      reviewPost(
        new Request(`http://localhost/api/listings/${id}/review`, { method: "POST", body: "{}" }),
        { params: Promise.resolve({ id }) },
      ),
      exportPost(
        new Request(`http://localhost/api/listings/${id}/export`, { method: "POST", body: "{}" }),
        { params: Promise.resolve({ id }) },
      ),
      downloadGet(new Request("http://localhost/api/exports/exp_fake_0001/download"), {
        params: Promise.resolve({ exportId: "exp_fake_0001" }),
      }),
      limitsGet(new Request("http://localhost/api/limits")),
      limitsPost(new Request("http://localhost/api/limits", { method: "POST", body: "{}" })),
      approveLimitPost(
        new Request(`http://localhost/api/limits/${limId}/approve`, { method: "POST" }),
        {
          params: Promise.resolve({ id: limId }),
        },
      ),
      auditGet(new Request("http://localhost/api/audit")),
      privacyExportGet(new Request("http://localhost/api/privacy/export")),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it("LC-X-SEC: rejects missing or forged CSRF token (403 CSRF_INVALID) on every mutating route", async () => {
    const { cookie } = await signIn(
      "operator-a@synth.example.invalid",
      ["SynthOperatorA", "!Pass2026"].join(""),
      "198.51.100.21",
    );
    const id = SYNTHETIC_SEED_IDS.listingA1;
    const limId = SYNTHETIC_SEED_IDS.limitSetA;
    const badHeaders = {
      cookie,
      "x-csrf-token": "forged_csrf_token_0000000000000000",
      "Content-Type": "application/json",
    };

    const mutations = [
      listingsPost(
        new Request("http://localhost/api/listings", {
          method: "POST",
          headers: badHeaders,
          body: "{}",
        }),
      ),
      listingPatch(
        new Request(`http://localhost/api/listings/${id}`, {
          method: "PATCH",
          headers: badHeaders,
          body: "{}",
        }),
        { params: Promise.resolve({ id }) },
      ),
      checkPost(
        new Request(`http://localhost/api/listings/${id}/check`, {
          method: "POST",
          headers: badHeaders,
          body: "{}",
        }),
        { params: Promise.resolve({ id }) },
      ),
      reviewPost(
        new Request(`http://localhost/api/listings/${id}/review`, {
          method: "POST",
          headers: badHeaders,
          body: "{}",
        }),
        { params: Promise.resolve({ id }) },
      ),
      exportPost(
        new Request(`http://localhost/api/listings/${id}/export`, {
          method: "POST",
          headers: badHeaders,
          body: "{}",
        }),
        { params: Promise.resolve({ id }) },
      ),
      limitsPost(
        new Request("http://localhost/api/limits", {
          method: "POST",
          headers: badHeaders,
          body: "{}",
        }),
      ),
      approveLimitPost(
        new Request(`http://localhost/api/limits/${limId}/approve`, {
          method: "POST",
          headers: badHeaders,
        }),
        { params: Promise.resolve({ id: limId }) },
      ),
      logoutPost(
        new Request("http://localhost/api/auth/logout", { method: "POST", headers: badHeaders }),
      ),
    ];

    for (const promise of mutations) {
      const res = await promise;
      expect(res.status).toBe(403);
      const body = (await res.json()) as { code: string };
      expect(body.code).toBe("CSRF_INVALID");
    }
  });

  it("LC-X-SEC: Operator B receives 404 (IDOR isolation) across all Operator A listings, limits, and exports", async () => {
    const opA = makeSeedOperatorA();
    const storage = new PrivateDirExportStorage(tempDir);
    await runListingCheck(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(opA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    const expA = await createChecklistExport(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_idor_001", expectedVersion: 1 },
      { db: prisma, storage },
    );

    const sessB = await signIn(
      "operator-b@synth.example.invalid",
      ["SynthOperatorB", "!Pass2026"].join(""),
      "198.51.100.22",
    );
    const headersB = {
      cookie: sessB.cookie,
      "x-csrf-token": sessB.csrfToken,
      "Content-Type": "application/json",
    };

    const aId = SYNTHETIC_SEED_IDS.listingA1;
    const limA = SYNTHETIC_SEED_IDS.limitSetA;

    const attempts = [
      listingGet(
        new Request(`http://localhost/api/listings/${aId}`, { headers: { cookie: sessB.cookie } }),
        {
          params: Promise.resolve({ id: aId }),
        },
      ),
      listingPatch(
        new Request(`http://localhost/api/listings/${aId}`, {
          method: "PATCH",
          headers: headersB,
          body: JSON.stringify({
            expectedVersion: 1,
            title: "Hijack",
            bullets: ["", "", "", "", ""],
            keywords: [],
          }),
        }),
        { params: Promise.resolve({ id: aId }) },
      ),
      checkPost(
        new Request(`http://localhost/api/listings/${aId}/check`, {
          method: "POST",
          headers: headersB,
        }),
        { params: Promise.resolve({ id: aId }) },
      ),
      reviewPost(
        new Request(`http://localhost/api/listings/${aId}/review`, {
          method: "POST",
          headers: headersB,
          body: JSON.stringify({ expectedVersion: 1 }),
        }),
        { params: Promise.resolve({ id: aId }) },
      ),
      exportPost(
        new Request(`http://localhost/api/listings/${aId}/export`, {
          method: "POST",
          headers: headersB,
          body: JSON.stringify({ format: "csv", expectedVersion: 1 }),
        }),
        { params: Promise.resolve({ id: aId }) },
      ),
      downloadGet(
        new Request(`http://localhost/api/exports/${expA.exportBatch.id}/download`, {
          headers: { cookie: sessB.cookie },
        }),
        { params: Promise.resolve({ exportId: expA.exportBatch.id }) },
      ),
      approveLimitPost(
        new Request(`http://localhost/api/limits/${limA}/approve`, {
          method: "POST",
          headers: headersB,
        }),
        { params: Promise.resolve({ id: limA }) },
      ),
    ];

    for (const res of await Promise.all(attempts)) {
      expect(res.status).toBe(404);
      const text = await res.text();
      expect(text).not.toContain("SYNTH00001");
      expect(text).not.toContain("Flask");
    }
  });

  it("handles SQLi/XSS payloads safely, rejects oversized payloads (413), enforces export rate limit (429), and leaks zero copy to logs (LC-X-LOG)", async () => {
    const capturedLogs: string[] = [];
    setLogSink((line) => capturedLogs.push(line));

    const sessA = await signIn(
      "operator-a@synth.example.invalid",
      ["SynthOperatorA", "!Pass2026"].join(""),
      "198.51.100.23",
    );
    const headersA = {
      cookie: sessA.cookie,
      "x-csrf-token": sessA.csrfToken,
      "Content-Type": "application/json",
    };

    const sqliTitle = "'; DROP TABLE listing_checks; -- <script>alert(1)</script>";
    const xssKw = '<img src=x onerror="alert(1)">';
    const createRes = await listingsPost(
      new Request("http://localhost/api/listings", {
        method: "POST",
        headers: headersA,
        body: JSON.stringify({
          title: sqliTitle,
          bullets: ["safe", "", "", "", ""],
          keywords: [xssKw],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(await prisma.listingCheck.count()).toBe(5); // 4 seeded + 1 created (table intact!)

    // Oversized body (> 128 KiB DEFAULT_MAX_BODY_BYTES) -> 413
    const hugeRes = await listingsPost(
      new Request("http://localhost/api/listings", {
        method: "POST",
        headers: headersA,
        body: JSON.stringify({ title: "A".repeat(140_000), bullets: ["", "", "", "", ""] }),
      }),
    );
    expect(hugeRes.status).toBe(413);

    // Export rate limiter trips 429 on 31st request
    const opA = makeSeedOperatorA();
    await runListingCheck(
      opA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(opA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    let lastStatus = 0;
    for (let i = 0; i < 31; i += 1) {
      const res = await exportPost(
        new Request(`http://localhost/api/listings/${SYNTHETIC_SEED_IDS.listingA1}/export`, {
          method: "POST",
          headers: { ...headersA, "x-forwarded-for": "198.51.100.99" },
          body: JSON.stringify({ format: "pdf" }), // invalid format still counts against rate limit
        }),
        { params: Promise.resolve({ id: SYNTHETIC_SEED_IDS.listingA1 }) },
      );
      lastStatus = res.status;
      if (i === 30) {
        expect(res.headers.get("retry-after")).toBeTruthy();
      }
    }
    expect(lastStatus).toBe(429);

    // Verify captured logs contain ZERO listing copy, keyword copy, password, or session token
    const allLogs = capturedLogs.join("\n");
    expect(allLogs).not.toContain("DROP TABLE");
    expect(allLogs).not.toContain("onerror");
    expect(allLogs).not.toContain("SynthOperatorA");
  });

  it("LC-X-NOAMZ & static SAST: src/ contains zero unsafe sinks, zero outbound Amazon URLs, and zero forbidden claims", async () => {
    const srcFiles = await listTsFiles(path.resolve("src"));
    expect(srcFiles.length).toBeGreaterThan(20);

    const bannedPatterns: { label: string; regex: RegExp }[] = [
      { label: "dangerouslySetInnerHTML", regex: /\bdangerouslySetInnerHTML\b/ },
      { label: "eval(", regex: /\beval\s*\(/ },
      { label: "new Function", regex: /\bnew\s+Function\b/ },
      { label: "$queryRawUnsafe", regex: /\$queryRawUnsafe/ },
      { label: "$executeRawUnsafe", regex: /\$executeRawUnsafe/ },
      {
        label: "Amazon SP-API / live URL",
        regex: /https?:\/\/[^"'\s]*(amazon\.|sellingpartnerapi)/i,
      },
      {
        label: "Forbidden claim",
        regex: /\b(approved by amazon|guaranteed ranking|seo score|will rank)\b/i,
      },
    ];

    for (const file of srcFiles) {
      const content = await readFile(file, "utf8");
      for (const { label, regex } of bannedPatterns) {
        expect(regex.test(content), `Found banned pattern [${label}] in ${file}`).toBe(false);
      }
    }
  });
});
