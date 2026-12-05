import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const INVISIBLE_RANGES = [
  [0x202a, 0x202e],
  [0x2066, 0x2069],
  [0x200b, 0x200d],
  [0xfeff, 0xfeff],
];

function isForbiddenInvisible(codePoint) {
  return INVISIBLE_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

function loadAllowlist(path) {
  if (!path || !existsSync(path)) {
    return new Set();
  }
  return new Set(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#")),
  );
}

function getDefaultFiles() {
  const output = execSync("git ls-files", { encoding: "utf8" });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith(".png") && !line.endsWith(".jpg"));
}

const args = process.argv.slice(2);
let allowlistPath = "scripts/ci/invisible-allowlist.txt";
const targets = [];

for (let index = 0; index < args.length; index += 1) {
  const token = args[index];
  if (token === "--allowlist" && args[index + 1]) {
    allowlistPath = args[index + 1];
    index += 1;
  } else if (token) {
    targets.push(token);
  }
}

const files = targets.length > 0 ? targets : getDefaultFiles();
const allowlist = loadAllowlist(allowlistPath);
const findings = [];

for (const file of files) {
  if (allowlist.has(file) || !existsSync(file)) {
    continue;
  }
  const content = readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      if (cp !== undefined && isForbiddenInvisible(cp)) {
        const hex = `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
        findings.push(`${file}:${lineIndex + 1} contains forbidden invisible character ${hex}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(`check-invisible-chars: OK (${files.length} files scanned)`);
