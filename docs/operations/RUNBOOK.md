# Operational Runbook — ListingCheck

**Last updated:** 2026-12-04  
**Scope:** Single-operator ListingCheck pilot (Next.js 16.5.0 + PostgreSQL 17 + private `EXPORT_STORAGE_DIR`).  
**External integrations:** None. No Amazon SP-API credentials exist or are supported.

---

## 1. Architecture & Runtime Footprint
- **Web/API process:** Node.js `20.19+` (`<21`), `npx next start -H 0.0.0.0 -p 3000` (single instance recommended; in-memory sliding-window rate limiters reset on restart).
- **Database:** PostgreSQL 17 (12 `business_id`-scoped tables, composite foreign keys, advisory transaction lock for `EXP-YYYY-NNNN`).
- **Private export storage:** Local directory `EXPORT_STORAGE_DIR` (`0700` dir, `0600` files), strictly outside `public/`.

---

## 2. Pre-Start Environment Check
Before booting production or staging, verify all required variables pass Zod validation (zero secret values are printed on failure):

```bash
npx tsx -e "import { getAppEnv } from './src/lib/foundations/env'; getAppEnv(); console.log('ENV_OK');"
```

Required production guards:
- `APP_ENV=production`
- `ALLOW_PREVIEW_IFRAME=false` (code also enforces `frame-ancestors 'none'`, `X-Frame-Options: DENY`, and `Secure` cookies whenever `APP_ENV=production`)
- `SESSION_SECRET` ≥ 32 cryptographically random characters
- `EXPORT_STORAGE_DIR` writable only by the app OS user (`chmod 0700`), never inside `public/`
- Reverse proxy overwriting `X-Forwarded-For` so login/export rate limiters cannot be spoofed by client headers

---

## 3. Deploy & Migration Procedure
```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
# Restart systemd / container service
curl -fsS http://127.0.0.1:3000/api/health/live
curl -fsS http://127.0.0.1:3000/api/health/ready
```

### Rollback Procedure
- **Application-only rollback:** Re-deploy the previous built artifact/commit and restart the Node process.
- **Schema rollback (only after verifying zero data loss & taking a fresh `pg_dump`):** Every migration folder contains a paired `down.sql` (`prisma/migrations/20261204000001_init_listingcheck/down.sql`). Test rollback on an isolated copy first — never run destructive SQL directly on production without a verified backup.

---

## 4. Operator Account Administration (CLI Only — No Public Signup)
Passwords are read **only** from TTY or stdin (`--password` / `-p` flags are rejected):

```bash
# Create operator (reads password from stdin or interactive prompt)
npm run operator:manage -- create \
  --business-name "Client Brand Name" \
  --email "operator@client-domain.example" \
  --display-name "Primary Operator"

# Reset password (revokes active sessions)
npm run operator:manage -- reset-password --email "operator@client-domain.example"

# Deactivate operator (revokes active sessions immediately)
npm run operator:manage -- deactivate --email "operator@client-domain.example"
```

---

## 5. Limit-Set Updates (`LC-01`)
1. Operator signs in and opens `/limits`.
2. Creates a new **draft** version (`version`, `source`, `effectiveDate`, `countingRule`, optional `https:` display-only `sourceUrl`, integer rules `1..5000`).
3. Reviews values against the client-approved category spec sheet.
4. Clicks **Approve** — prior approved version becomes `superseded`, existing `CheckRun` and `ExportBatch` snapshots remain immutable and untouched, and existing listings show a re-check banner.

---

## 6. Backup & Restore Procedure
### Scheduled Backup (DB + Export Files Together)
```bash
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_DIR="/var/backups/listingcheck/${STAMP}"
mkdir -m 0700 -p "$BACKUP_DIR"

pg_dump --format=custom --no-owner --no-privileges \
  --file="${BACKUP_DIR}/db.dump" "$DATABASE_URL"
tar -czf "${BACKUP_DIR}/exports.tar.gz" -C "$EXPORT_STORAGE_DIR" .
sha256sum "${BACKUP_DIR}/db.dump" "${BACKUP_DIR}/exports.tar.gz" > "${BACKUP_DIR}/SHA256SUMS"
# Encrypt backup directory before copying off-host; prune backups older than BACKUP_RETENTION_DAYS (default 7).
```

### Restore to Isolated Database (Never Overwrite Live DB First)
```bash
sha256sum -c SHA256SUMS
createdb -O listingcheck listingcheck_restore_verify
pg_restore --no-owner --no-privileges --exit-on-error \
  --dbname="postgresql://listingcheck:***@127.0.0.1:5432/listingcheck_restore_verify" db.dump
mkdir -m 0700 -p /var/tmp/restore-exports
tar -xzf exports.tar.gz -C /var/tmp/restore-exports
```
Verify row counts and SHA-256 checksums of recent `export_batches` against restored files before switching traffic.

---

## 7. Retention Purge & DPDP Data-Principal Requests (`LC-X-RET`)
Both scripts default strictly to `--dry-run`. Applying in `production` requires `--confirm-production`:

```bash
# Preview expired rows & files (zero writes)
npm run privacy:purge -- --dry-run

# Apply retention purge in production
npm run privacy:purge -- --apply --confirm-production

# Preview workspace erasure
npm run privacy:erase -- --business-id <biz_id> --dry-run

# Apply workspace erasure (deletes copy, files, runs, limit sets, sessions; pseudonymises email/name; preserves metadata-only audit log)
npm run privacy:erase -- --business-id <biz_id> --apply --confirm-production
```

For operator **access / portability**, the signed-in operator downloads `GET /api/privacy/export` (excludes `passwordHash`, `tokenHash`, `csrfToken`).

---

## 8. Common Failure Modes & Incident Response

| Symptom | Cause | Action |
|---|---|---|
| `GET /api/health/ready` returns `503` | PostgreSQL unreachable or query > 3s timeout | Inspect PostgreSQL service logs, disk space, connection limit, and `DATABASE_URL`. |
| `POST /api/auth/login` returns `429` | Brute-force rate limiter triggered | Check reverse-proxy `X-Forwarded-For` header and audit log for failed logins; wait for `Retry-After` window. |
| `POST /api/auth/login` returns `500` right after deploy | Missing required env var (e.g., `LIMIT_SOURCE_URL` or short `SESSION_SECRET`) | Run pre-start env check in Section 2, add missing variable, restart server. |
| Export download fails with `EXPORT_FAILED` & `export.integrity.checksum_mismatch` | File in `EXPORT_STORAGE_DIR` was modified or corrupted on disk | Do not serve the file. Restore the exact `file_key` from the latest verified backup or have the operator generate a new export batch. |
| Export returns `STORAGE_WRITE_FAILED` | Disk full or wrong directory permissions on `EXPORT_STORAGE_DIR` | Listing remains safely in `reviewed`. Check `df -h` and `ls -ld "$EXPORT_STORAGE_DIR"`, resolve disk/perms, retry export. |
| Suspected `SESSION_SECRET` compromise | Secret exposed | Immediately rotate `SESSION_SECRET`, revoke all rows in `operator_sessions` (`UPDATE operator_sessions SET revoked_at = NOW()`), restart app, and review `audit_entries`. |
