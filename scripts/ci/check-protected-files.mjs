import { execSync } from "node:child_process";

const PROTECTED_EXACT = new Set([
  "AGENTS.md",
  "package-lock.json",
  "tsconfig.json",
  "eslint.config.mjs",
  ".prettierrc.json",
  ".prettierignore",
  "vitest.config.mts",
  "playwright.config.ts",
  "next.config.ts",
  "Dockerfile",
  "docker-compose.yml",
  "compose.yml",
]);

const PROTECTED_PREFIXES = [
  ".cursor/rules/",
  ".github/workflows/",
  "prisma/migrations/",
  "docs/",
  "internal-files/",
];

function isProtected(filePath) {
  const normalized = filePath.replace(/^\.\//, "");
  if (PROTECTED_EXACT.has(normalized)) {
    return true;
  }
  if (normalized.startsWith(".env") && normalized !== ".env.example") {
    return true;
  }
  return PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function getChangedFiles(baseRef) {
  const output = execSync(`git diff --name-only ${baseRef}...HEAD`, { encoding: "utf8" });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const args = process.argv.slice(2);
let baseRef = "";
const explicitFiles = [];
for (let index = 0; index < args.length; index += 1) {
  const token = args[index];
  if (token === "--base" && args[index + 1]) {
    baseRef = args[index + 1];
    index += 1;
  } else if (token) {
    explicitFiles.push(token);
  }
}

const files = explicitFiles.length > 0 ? explicitFiles : baseRef ? getChangedFiles(baseRef) : [];
const touched = files.filter(isProtected);

if (touched.length > 0 && process.env.ALLOW_PROTECTED_FILES !== "true") {
  console.error(
    `Protected files changed without CODEOWNERS approval:\n${touched.map((file) => `  - ${file}`).join("\n")}`,
  );
  process.exit(1);
}

console.log(`check-protected-files: OK (${files.length} checked, ${touched.length} protected)`);
