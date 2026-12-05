import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

function runScript(scriptPath: string, args: string[], env?: Record<string, string>) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

describe("Stage 13 CI guardrail scripts", () => {
  it("invisible-char scan fails on bidi override and zero-width characters, passes on clean or allow-listed files", () => {
    const dir = mkdtempSync(join(tmpdir(), "lc-ci-invis-"));
    try {
      const cleanFile = join(dir, "clean.ts");
      const dirtyFile = join(dir, "dirty.ts");
      const allowedFile = join(dir, "allowed.ts");
      const allowlist = join(dir, "allowlist.txt");

      writeFileSync(cleanFile, 'export const label = "Within limit";\n', "utf8");
      // Programmatically emit U+200B and U+202E so this test file itself stays free of invisible chars.
      writeFileSync(dirtyFile, `export const bad = "a${"\u200B"}b${"\u202E"}c";\n`, "utf8");
      writeFileSync(allowedFile, `export const fixture = "a${"\u200D"}b";\n`, "utf8");
      writeFileSync(allowlist, `${allowedFile}\n`, "utf8");

      const passRun = runScript("scripts/ci/check-invisible-chars.mjs", [
        "--allowlist",
        allowlist,
        cleanFile,
        allowedFile,
      ]);
      expect(passRun.status).toBe(0);

      const failRun = runScript("scripts/ci/check-invisible-chars.mjs", [
        "--allowlist",
        allowlist,
        dirtyFile,
      ]);
      expect(failRun.status).toBe(1);
      expect(failRun.stderr + failRun.stdout).toContain("U+200B");
      expect(failRun.stderr + failRun.stdout).toContain("U+202E");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("test-integrity scan rejects .skip, .only, xit, xdescribe, and shrinking assertion counts", () => {
    const dir = mkdtempSync(join(tmpdir(), "lc-ci-tests-"));
    try {
      const goodFile = join(dir, "good.test.ts");
      const skipFile = join(dir, "skip.test.ts");
      const onlyFile = join(dir, "only.test.ts");
      const baselineFile = join(dir, "baseline.json");

      writeFileSync(
        goodFile,
        'it("LC-F1-P: passes", () => { expect(1).toBe(1); expect(2).toBe(2); });\n',
        "utf8",
      );
      writeFileSync(skipFile, `it.${"skip"}("bad", () => { expect(1).toBe(1); });\n`, "utf8");
      writeFileSync(onlyFile, `describe.${"only"}("bad", () => { expect(1).toBe(1); });\n`, "utf8");
      writeFileSync(baselineFile, JSON.stringify({ testCount: 5, assertionCount: 10 }), "utf8");

      expect(runScript("scripts/ci/check-test-integrity.mjs", [goodFile]).status).toBe(0);
      expect(runScript("scripts/ci/check-test-integrity.mjs", [skipFile]).status).toBe(1);
      expect(runScript("scripts/ci/check-test-integrity.mjs", [onlyFile]).status).toBe(1);
      expect(
        runScript("scripts/ci/check-test-integrity.mjs", ["--baseline", baselineFile, goodFile])
          .status,
      ).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("protected-file check fails when protected paths appear unless explicitly acknowledged", () => {
    const clean = runScript("scripts/ci/check-protected-files.mjs", ["src/lib/listing/service.ts"]);
    expect(clean.status).toBe(0);

    const flagged = runScript("scripts/ci/check-protected-files.mjs", [
      "AGENTS.md",
      "docs/product/SCOPE.md",
    ]);
    expect(flagged.status).toBe(1);
    expect(flagged.stdout + flagged.stderr).toContain("AGENTS.md");
    expect(flagged.stdout + flagged.stderr).toContain("docs/product/SCOPE.md");
  });

  it("secret scan flags high-risk key patterns and passes on synthetic placeholder env files", () => {
    const dir = mkdtempSync(join(tmpdir(), "lc-ci-sec-"));
    try {
      const safeFile = join(dir, "safe.ts");
      const leakFile = join(dir, "leak.ts");

      writeFileSync(safeFile, 'export const demo = "placeholder_value";\n', "utf8");
      // Split token markers so this test itself does not match a literal key header.
      writeFileSync(
        leakFile,
        `const key = "-----BEGIN " + "PRIVATE KEY-----";\nconst raw = "${"-----BEGIN RSA"} PRIVATE KEY-----";\n`,
        "utf8",
      );

      expect(runScript("scripts/ci/check-secrets.mjs", [safeFile]).status).toBe(0);
      expect(runScript("scripts/ci/check-secrets.mjs", [leakFile]).status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("commit-msg check validates Conventional Commits 1.0.0 subjects", () => {
    expect(
      runScript("scripts/ci/check-commit-msg.mjs", ["feat(listing): add intake validation"]).status,
    ).toBe(0);
    expect(
      runScript("scripts/ci/check-commit-msg.mjs", ["docs: record test evidence"]).status,
    ).toBe(0);
    expect(runScript("scripts/ci/check-commit-msg.mjs", ["Updated some files"]).status).toBe(1);
    expect(runScript("scripts/ci/check-commit-msg.mjs", ["feat: " + "x".repeat(80)]).status).toBe(
      1,
    );
  });
});
