import { mkdtemp, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { GET as downloadRouteGet } from "@/app/api/exports/[exportId]/download/route";
import { markListingReviewed, runListingCheck } from "@/lib/checks/service";
import { createChecklistExport, downloadChecklistExport } from "@/lib/export/service";
import {
  buildOpaqueFileKey,
  isValidExportFileKey,
  PrivateDirExportStorage,
  resolveSafeStoragePath,
} from "@/lib/export/storage";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { loginOperator } from "@/lib/identity/service";
import { SESSION_COOKIE_NAME } from "@/lib/identity/session";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { makeSeedOperatorA } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb } from "../setup/test-db";

describe("Stage 33 private export storage & safe HTTP delivery (DG-09 / LC-X-SEC)", () => {
  let prisma: PrismaClient;
  let tempDir: string;
  let prevExportDir: string | undefined;

  beforeAll(async () => {
    prisma = createTestPrisma();
    tempDir = await mkdtemp(path.join(os.tmpdir(), "listingcheck-s33-"));
    prevExportDir = process.env.EXPORT_STORAGE_DIR;
    process.env.EXPORT_STORAGE_DIR = tempDir;
    resetAppEnvCache();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    if (prevExportDir === undefined) {
      delete process.env.EXPORT_STORAGE_DIR;
    } else {
      process.env.EXPORT_STORAGE_DIR = prevExportDir;
    }
    resetAppEnvCache();
    await prisma.$disconnect();
    await rm(tempDir, { recursive: true, force: true });
  });

  it("rejects traversal keys, unapproved extensions, null bytes, and public/ root directories", () => {
    const unsafeKeys = [
      "../secret.csv",
      "biz_1/../../etc/passwd.csv",
      "biz_1/export.pdf",
      "biz_1/export.html",
      "biz_1/export.csv\u0000.txt",
      "biz_1\\export.csv",
      "/abs/path.csv",
      "onlyone.csv",
      "biz_1/with spaces.csv",
    ];
    for (const bad of unsafeKeys) {
      expect(isValidExportFileKey(bad), `Key ${bad} should be rejected`).toBe(false);
      expect(() => resolveSafeStoragePath(tempDir, bad)).toThrow();
    }

    expect(() =>
      resolveSafeStoragePath(path.join(tempDir, "public", "exports"), "biz_1234/exp_123456.csv"),
    ).toThrow(/public/i);
  });

  it("writes with 0700 dir / 0600 file permissions, rejects symlinks, and cleans up stale .tmp files", async () => {
    const storage = new PrivateDirExportStorage(tempDir);
    const key = buildOpaqueFileKey("biz_alpha_01", "exp_batch_0001", "csv");
    await storage.write(key, Buffer.from("a,b\r\n1,2\r\n", "utf8"));

    const rootMode = (await stat(tempDir)).mode & 0o777;
    const subDir = path.join(tempDir, "biz_alpha_01");
    const subMode = (await stat(subDir)).mode & 0o777;
    const filePath = path.join(subDir, "exp_batch_0001.csv");
    const fileMode = (await stat(filePath)).mode & 0o777;

    expect(rootMode).toBe(0o700);
    expect(subMode).toBe(0o700);
    expect(fileMode).toBe(0o600);

    // No leftover .tmp files after atomic rename
    const files = await readdir(subDir);
    expect(files).toEqual(["exp_batch_0001.csv"]);

    // Symlink inside tenant dir is rejected on read
    const outsideFile = path.join(os.tmpdir(), `lc-outside-${Date.now()}.txt`);
    await writeFile(outsideFile, "outside-secret");
    const linkPath = path.join(subDir, "exp_symlink_99.csv");
    await symlink(outsideFile, linkPath);
    try {
      await expect(storage.read("biz_alpha_01/exp_symlink_99.csv")).rejects.toMatchObject({
        code: "FORBIDDEN",
        statusCode: 403,
      });
    } finally {
      await rm(linkPath, { force: true });
      await rm(outsideFile, { force: true });
    }

    // Orphan temp file cleanup
    const orphanTmp = path.join(subDir, "exp_orphan.csv.tmp-deadbeef");
    await writeFile(orphanTmp, "partial", { mode: 0o600 });
    const removed = await storage.purgeStaleTempFiles(0, Date.now() + 1000);
    expect(removed).toBe(1);
    expect(await readdir(subDir)).toEqual(["exp_batch_0001.csv"]);
  });

  it("detects tampered export file via SHA-256 checksum verification", async () => {
    const operatorA = makeSeedOperatorA();
    const storage = new PrivateDirExportStorage(tempDir);
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    const created = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "json", exportId: "idem_tamper_001", expectedVersion: 1 },
      { db: prisma, storage },
    );

    const row = await prisma.exportBatch.findUniqueOrThrow({
      where: { id: created.exportBatch.id },
    });
    const fullPath = resolveSafeStoragePath(tempDir, row.fileKey!);
    await writeFile(fullPath, '{"tampered":true}\n', { mode: 0o600 });

    await expect(
      downloadChecklistExport(operatorA, created.exportBatch.id, { db: prisma, storage }),
    ).rejects.toMatchObject({ code: "EXPORT_FAILED", statusCode: 500 });
  });

  it("streams attachment with nosniff, private no-store, opaque filename, and blocks anon (401) & cross-operator (404)", async () => {
    const operatorA = makeSeedOperatorA();
    const storage = new PrivateDirExportStorage(tempDir);
    await runListingCheck(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { expectedVersion: 1 },
      { db: prisma },
    );
    await markListingReviewed(operatorA, SYNTHETIC_SEED_IDS.listingA1, 1, { db: prisma });
    const created = await createChecklistExport(
      operatorA,
      SYNTHETIC_SEED_IDS.listingA1,
      { format: "csv", exportId: "idem_http_dl_001", expectedVersion: 1 },
      { db: prisma, storage },
    );

    // Anonymous -> 401
    const anonRes = await downloadRouteGet(
      new Request(`http://localhost/api/exports/${created.exportBatch.id}/download`),
      { params: Promise.resolve({ exportId: created.exportBatch.id }) },
    );
    expect(anonRes.status).toBe(401);

    // Operator B -> 404
    const sessionB = await loginOperator(
      {
        email: "operator-b@synth.example.invalid",
        password: ["SynthOperatorB", "!Pass2026"].join(""),
      },
      { db: prisma },
    );
    const crossRes = await downloadRouteGet(
      new Request(`http://localhost/api/exports/${created.exportBatch.id}/download`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionB.sealedCookie}` },
      }),
      { params: Promise.resolve({ exportId: created.exportBatch.id }) },
    );
    expect(crossRes.status).toBe(404);

    // Operator A -> 200 with strict attachment & security headers and zero listing copy in headers
    const sessionA = await loginOperator(
      {
        email: "operator-a@synth.example.invalid",
        password: ["SynthOperatorA", "!Pass2026"].join(""),
      },
      { db: prisma },
    );
    const okRes = await downloadRouteGet(
      new Request(`http://localhost/api/exports/${created.exportBatch.id}/download`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionA.sealedCookie}` },
      }),
      { params: Promise.resolve({ exportId: created.exportBatch.id }) },
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(okRes.headers.get("content-disposition")).toBe(
      `attachment; filename="listingcheck-${created.exportBatch.exportNumber}.csv"`,
    );
    expect(okRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(okRes.headers.get("cache-control")).toBe("private, no-store");
    expect(okRes.headers.get("x-export-sha256")).toBe(created.exportBatch.checksumSha256);
    expect(okRes.headers.get("content-disposition")).not.toContain("Flask");
    expect(okRes.headers.get("content-disposition")).not.toContain("SYNTH00001");
  });
});
