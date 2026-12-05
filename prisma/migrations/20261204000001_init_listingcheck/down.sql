-- Reversible teardown for 20261204000001_init_listingcheck (for disposable DB verification only)
DROP TABLE IF EXISTS "audit_entries";
DROP TABLE IF EXISTS "export_batches";
DROP TABLE IF EXISTS "keyword_results";
DROP TABLE IF EXISTS "field_results";
DROP TABLE IF EXISTS "check_runs";
DROP TABLE IF EXISTS "keywords";
DROP TABLE IF EXISTS "listing_checks";
DROP TABLE IF EXISTS "limit_rules";
DROP TABLE IF EXISTS "limit_sets";
DROP TABLE IF EXISTS "operator_sessions";
DROP TABLE IF EXISTS "operators";
DROP TABLE IF EXISTS "businesses";
