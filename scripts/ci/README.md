# CI guardrails — human-only controls

The scripts in `scripts/ci/` and `.github/workflows/ci.yml` automate repeatable checks on pull requests and pushes to `main`. The following repository controls **cannot** be enforced by files inside the repository and must be enabled manually by the repository owner on GitHub:

1. **Branch protection on `main`:**
   - Require a pull request before merging (no direct pushes to `main`).
   - Require at least one approving review and **require review from Code Owners** (`.github/CODEOWNERS`).
   - Dismiss stale approvals when new commits are pushed.
   - Block force pushes and branch deletions.
2. **Required status checks before merging:**
   - `Guardrails & unit checks`
   - `Integration, security & concurrency tests`
   - `Production build & audit`
3. **Replace placeholder handle in `.github/CODEOWNERS`:**
   - Replace `@bhumukulraj-official` or add a secondary studio reviewer handle as agreed for M1/M3.
4. **GitHub secret scanning & push protection:**
   - Enable GitHub Secret Scanning, Push Protection, and Dependabot security alerts in repository security settings.
5. **Environments and production secrets:**
   - Keep CI database and session secrets strictly synthetic (test-only values). Production and staging credentials belong exclusively in the client's hosting secret store (`00-PLAYBOOK.md §5`).
