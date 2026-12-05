# Isolated Backup & Restore Drill Record — ListingCheck

**Date executed:** 2026-12-04T17:53:43Z (`2026-12-04 23:23:43 IST`)  
**Git commit:** `862d20a`  
**PostgreSQL version:** `17.12`  
**Source DB:** `listingcheck_staging` (left completely intact throughout drill)  
**Isolated restore DB:** `listingcheck_restore_drill` (created fresh, verified, then dropped after recording evidence)  
**Total backup + restore + parity verification time (measured RTO):** **`516 ms`**

---

## 1. Backup Artifacts Produced (Synthetic Staging Data Only)

| Artifact | Command | Size (bytes) | SHA-256 |
|---|---|---:|---|
| Database dump | `pg_dump --format=custom --no-owner --no-privileges` | `53,254` | `3b35a67670a00d24404a5a4be387058b5209338a597572bf14c96c254f5b4e6b` |
| Private export files | `tar -czf exports.tar.gz -C /tmp/lc-staging-exports .` | `1,194` | (verified via restored CSV SHA-256 below) |

---

## 2. Isolated Restore Command
```bash
createdb -O listingcheck listingcheck_restore_drill
pg_restore --no-owner --no-privileges --exit-on-error \
  --dbname="postgresql://listingcheck:[REDACTED]@127.0.0.1:5432/listingcheck_restore_drill" \
  /tmp/lc-backup-drill/listingcheck_staging.dump
tar -xzf /tmp/lc-backup-drill/exports.tar.gz -C /tmp/lc-restore-exports
```
- `pg_restore` exit code: **`0`** (zero warnings/errors).

---

## 3. Row-Count Parity Verification (`diff -u` = empty / `EXACT_MATCH`)

| Table | `listingcheck_staging` | `listingcheck_restore_drill` | Match? |
|---|---:|---:|---|
| `audit_entries` | 8 | 8 | Exact |
| `businesses` | 3 | 3 | Exact |
| `check_runs` | 1 | 1 | Exact |
| `export_batches` | 1 | 1 | Exact |
| `field_results` | 6 | 6 | Exact |
| `keyword_results` | 3 | 3 | Exact |
| `keywords` | 14 | 14 | Exact |
| `limit_rules` | 12 | 12 | Exact |
| `limit_sets` | 2 | 2 | Exact |
| `listing_checks` | 5 | 5 | Exact |
| `operators` | 2 | 2 | Exact |

---

## 4. Exported File Integrity Parity
- Representative export batch: `exp_e14b4c16d984fa1c389b985f` (`EXP-2026-0001`)
- DB-recorded `checksum_sha256`: `bd27a561ab2608f5e84dcb764d43df41975385ab61ed9a210a052b4a94ccfb45`
- Restored archive file `sha256sum`: `bd27a561ab2608f5e84dcb764d43df41975385ab61ed9a210a052b4a94ccfb45`
- **Byte-for-byte parity:** **YES (`EXACT_MATCH`)**

---

## 5. Cleanup & Next Scheduled Drill
- Temporary DB `listingcheck_restore_drill` dropped (`DROP DATABASE`).
- Scratch `/tmp/lc-backup-drill` and `/tmp/lc-restore-exports` removed.
- **Note for production:** Repeat this exact isolated restore drill once on the external HTTPS production/staging host after provisioning and quarterly thereafter (or before any destructive schema migration).
