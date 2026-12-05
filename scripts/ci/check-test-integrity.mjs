import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const FORBIDDEN_PATTERNS = [
  { name: "skip", regex: /\b(?:it|test|describe)\.skip\s*\(/g },
  { name: "only", regex: /\b(?:it|test|describe)\.only\s*\(/g },
  { name: "todo", regex: /\b(?:it|test|describe)\.todo\s*\(/g },
  { name: "xit/xdescribe/xtest", regex: /\b(?:xit|xdescribe|xtest|fit|fdescribe)\s*\(/g },
  { name: "xfail", regex: /\bxfail\s*\(/g },
];

const TEST_CALL_REGEX = /\b(?:it|test)\s*\(/g;
const ASSERTION_REGEX = /\bexpect\s*\(/g;

function getDefaultTestFiles() {
  const output = execSync(
    "git ls-files 'tests/**/*.test.ts' 'tests/**/*.test.tsx' 'tests/**/*.spec.ts'",
    {
      encoding: "utf8",
    },
  );
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const args = process.argv.slice(2);
let baselinePath = "";
const targets = [];

for (let index = 0; index < args.length; index += 1) {
  const token = args[index];
  if (token === "--baseline" && args[index + 1]) {
    baselinePath = args[index + 1];
    index += 1;
  } else if (token) {
    targets.push(token);
  }
}

const files = targets.length > 0 ? targets : getDefaultTestFiles();
const findings = [];
let totalTests = 0;
let totalAssertions = 0;

for (const file of files) {
  if (!existsSync(file)) {
    continue;
  }
  const content = readFileSync(file, "utf8");
  for (const rule of FORBIDDEN_PATTERNS) {
    const matches = content.match(rule.regex);
    if (matches && matches.length > 0) {
      findings.push(
        `${file}: forbidden test modifier (${rule.name}) found ${matches.length} time(s)`,
      );
    }
  }
  totalTests += (content.match(TEST_CALL_REGEX) ?? []).length;
  totalAssertions += (content.match(ASSERTION_REGEX) ?? []).length;
}

if (baselinePath && existsSync(baselinePath)) {
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  if (typeof baseline.testCount === "number" && totalTests < baseline.testCount) {
    findings.push(`test count shrank: ${totalTests} < baseline ${baseline.testCount}`);
  }
  if (typeof baseline.assertionCount === "number" && totalAssertions < baseline.assertionCount) {
    findings.push(
      `assertion count shrank: ${totalAssertions} < baseline ${baseline.assertionCount}`,
    );
  }
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(
  `check-test-integrity: OK (${files.length} files, ${totalTests} tests, ${totalAssertions} assertions)`,
);
