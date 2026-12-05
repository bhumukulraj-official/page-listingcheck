import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const SECRET_RULES = [
  { name: "private-key-header", regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: "aws-access-key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "github-pat", regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: "slack-token", regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/ },
  { name: "generic-live-key", regex: /\bsk_live_[0-9A-Za-z]{20,}\b/ },
];

function getDefaultFiles() {
  const output = execSync("git ls-files", { encoding: "utf8" });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "package-lock.json");
}

const args = process.argv.slice(2);
const files = args.length > 0 ? args : getDefaultFiles();
const findings = [];

for (const file of files) {
  if (!existsSync(file)) {
    continue;
  }
  const content = readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    for (const rule of SECRET_RULES) {
      if (rule.regex.test(line)) {
        findings.push(`${file}:${lineIndex + 1} matches ${rule.name}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(`check-secrets: OK (${files.length} files scanned)`);
