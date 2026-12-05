const SUBJECT_REGEX =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: [a-z0-9].*$/;
const MAX_LENGTH = 72;

const subject = (process.argv[2] ?? process.env.PR_TITLE ?? "").trim().split(/\r?\n/)[0] ?? "";

if (subject.length === 0) {
  console.error("check-commit-msg: empty commit/PR subject");
  process.exit(1);
}

if (subject.length > MAX_LENGTH) {
  console.error(`check-commit-msg: subject exceeds ${MAX_LENGTH} characters (${subject.length})`);
  process.exit(1);
}

if (!SUBJECT_REGEX.test(subject)) {
  console.error(
    `check-commit-msg: "${subject}" does not match Conventional Commits 1.0.0 (e.g. feat(listing): add intake validation)`,
  );
  process.exit(1);
}

console.log(`check-commit-msg: OK ("${subject}")`);
