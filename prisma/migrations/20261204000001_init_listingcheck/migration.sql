-- ListingCheck initial schema (ADR-002, ADR-003, ADR-005)
-- Reversible counterpart lives in down.sql in this folder.

CREATE TABLE "businesses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "operators" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "operators_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operators_business_id_key" UNIQUE ("business_id"),
    CONSTRAINT "operators_email_key" UNIQUE ("email"),
    CONSTRAINT "operators_id_business_id_key" UNIQUE ("id", "business_id"),
    CONSTRAINT "operators_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "operator_sessions" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "operator_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "csrf_token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "operator_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operator_sessions_token_hash_key" UNIQUE ("token_hash"),
    CONSTRAINT "operator_sessions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "operator_sessions_operator_business_fkey" FOREIGN KEY ("operator_id", "business_id") REFERENCES "operators"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "limit_sets" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "source_url" TEXT,
    "effective_date" TIMESTAMPTZ(6) NOT NULL,
    "counting_rule" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "limit_sets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "limit_sets_id_business_id_key" UNIQUE ("id", "business_id"),
    CONSTRAINT "limit_sets_business_id_version_key" UNIQUE ("business_id", "version"),
    CONSTRAINT "limit_sets_counting_rule_chk" CHECK ("counting_rule" IN ('code_points', 'utf8_bytes')),
    CONSTRAINT "limit_sets_status_chk" CHECK ("status" IN ('draft', 'approved', 'superseded')),
    CONSTRAINT "limit_sets_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "limit_rules" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "limit_set_id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "limit_value" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "limit_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "limit_rules_limit_set_id_field_key" UNIQUE ("limit_set_id", "field"),
    CONSTRAINT "limit_rules_field_chk" CHECK ("field" IN ('title', 'bullet_1', 'bullet_2', 'bullet_3', 'bullet_4', 'bullet_5')),
    CONSTRAINT "limit_rules_limit_value_chk" CHECK ("limit_value" >= 1 AND "limit_value" <= 5000),
    CONSTRAINT "limit_rules_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "limit_rules_limit_set_business_fkey" FOREIGN KEY ("limit_set_id", "business_id") REFERENCES "limit_sets"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "listing_checks" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "bullets" TEXT[] NOT NULL,
    "asin_label" TEXT,
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "limit_set_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "listing_checks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "listing_checks_id_business_id_key" UNIQUE ("id", "business_id"),
    CONSTRAINT "listing_checks_status_chk" CHECK ("status" IN ('draft', 'checked', 'reviewed', 'exported')),
    CONSTRAINT "listing_checks_five_bullets_chk" CHECK (cardinality("bullets") = 5),
    CONSTRAINT "listing_checks_version_chk" CHECK ("version" >= 1),
    CONSTRAINT "listing_checks_asin_len_chk" CHECK ("asin_label" IS NULL OR char_length("asin_label") <= 32),
    CONSTRAINT "listing_checks_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "keywords" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "listing_check_id" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "normalized_value" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "keywords_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "keywords_id_business_id_key" UNIQUE ("id", "business_id"),
    CONSTRAINT "keywords_listing_check_id_normalized_value_key" UNIQUE ("listing_check_id", "normalized_value"),
    CONSTRAINT "keywords_position_chk" CHECK ("position" >= 0 AND "position" < 100),
    CONSTRAINT "keywords_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "keywords_listing_business_fkey" FOREIGN KEY ("listing_check_id", "business_id") REFERENCES "listing_checks"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "check_runs" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "listing_check_id" TEXT NOT NULL,
    "listing_version" INTEGER NOT NULL,
    "limit_set_id" TEXT NOT NULL,
    "limit_set_version" TEXT NOT NULL,
    "limit_source" TEXT NOT NULL,
    "limit_source_url" TEXT,
    "limit_effective_date" TIMESTAMPTZ(6) NOT NULL,
    "counting_rule" TEXT NOT NULL,
    "keyword_locale" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "title_snapshot" TEXT NOT NULL,
    "bullets_snapshot" TEXT[] NOT NULL,
    "asin_label_snapshot" TEXT,
    "keywords_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "check_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "check_runs_id_business_id_key" UNIQUE ("id", "business_id"),
    CONSTRAINT "check_runs_listing_version_limit_key" UNIQUE ("listing_check_id", "listing_version", "limit_set_version"),
    CONSTRAINT "check_runs_five_bullets_chk" CHECK (cardinality("bullets_snapshot") = 5),
    CONSTRAINT "check_runs_counting_rule_chk" CHECK ("counting_rule" IN ('code_points', 'utf8_bytes')),
    CONSTRAINT "check_runs_listing_version_chk" CHECK ("listing_version" >= 1),
    CONSTRAINT "check_runs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "check_runs_listing_business_fkey" FOREIGN KEY ("listing_check_id", "business_id") REFERENCES "listing_checks"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "check_runs_limit_set_business_fkey" FOREIGN KEY ("limit_set_id", "business_id") REFERENCES "limit_sets"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "field_results" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "check_run_id" TEXT NOT NULL,
    "listing_check_id" TEXT NOT NULL,
    "limit_set_version" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "limit_value" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "field_results_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "field_results_check_run_id_field_key" UNIQUE ("check_run_id", "field"),
    CONSTRAINT "field_results_field_chk" CHECK ("field" IN ('title', 'bullet_1', 'bullet_2', 'bullet_3', 'bullet_4', 'bullet_5')),
    CONSTRAINT "field_results_count_chk" CHECK ("count" >= 0),
    CONSTRAINT "field_results_limit_value_chk" CHECK ("limit_value" >= 1),
    CONSTRAINT "field_results_status_chk" CHECK ("status" IN ('pass', 'over')),
    CONSTRAINT "field_results_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "field_results_check_run_business_fkey" FOREIGN KEY ("check_run_id", "business_id") REFERENCES "check_runs"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "field_results_listing_business_fkey" FOREIGN KEY ("listing_check_id", "business_id") REFERENCES "listing_checks"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "keyword_results" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "check_run_id" TEXT NOT NULL,
    "listing_check_id" TEXT NOT NULL,
    "keyword_id" TEXT,
    "keyword_value" TEXT NOT NULL,
    "normalized_value" TEXT NOT NULL,
    "limit_set_version" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "matched_field" TEXT,
    "matched_fields" TEXT[] NOT NULL,
    "per_field_counts" JSONB NOT NULL,
    "match_count" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "keyword_results_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "keyword_results_run_norm_limit_key" UNIQUE ("check_run_id", "normalized_value", "limit_set_version"),
    CONSTRAINT "keyword_results_status_chk" CHECK ("status" IN ('present', 'missing')),
    CONSTRAINT "keyword_results_match_count_chk" CHECK ("match_count" >= 0),
    CONSTRAINT "keyword_results_matched_field_chk" CHECK ("matched_field" IS NULL OR "matched_field" IN ('title', 'bullet_1', 'bullet_2', 'bullet_3', 'bullet_4', 'bullet_5')),
    CONSTRAINT "keyword_results_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "keyword_results_check_run_business_fkey" FOREIGN KEY ("check_run_id", "business_id") REFERENCES "check_runs"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "keyword_results_listing_business_fkey" FOREIGN KEY ("listing_check_id", "business_id") REFERENCES "listing_checks"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "keyword_results_keyword_id_fkey" FOREIGN KEY ("keyword_id") REFERENCES "keywords"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "export_batches" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "listing_check_id" TEXT NOT NULL,
    "check_run_id" TEXT NOT NULL,
    "limit_set_version" TEXT NOT NULL,
    "export_id" TEXT NOT NULL,
    "export_number" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "file_key" TEXT,
    "checksum_sha256" TEXT,
    "byte_length" INTEGER,
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "export_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "export_batches_file_key_key" UNIQUE ("file_key"),
    CONSTRAINT "export_batches_business_listing_export_id_key" UNIQUE ("business_id", "listing_check_id", "export_id"),
    CONSTRAINT "export_batches_business_export_number_key" UNIQUE ("business_id", "export_number"),
    CONSTRAINT "export_batches_format_chk" CHECK ("format" IN ('csv', 'json')),
    CONSTRAINT "export_batches_status_chk" CHECK ("status" IN ('pending', 'completed', 'failed')),
    CONSTRAINT "export_batches_byte_length_chk" CHECK ("byte_length" IS NULL OR "byte_length" >= 0),
    CONSTRAINT "export_batches_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "export_batches_listing_business_fkey" FOREIGN KEY ("listing_check_id", "business_id") REFERENCES "listing_checks"("id", "business_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "export_batches_check_run_business_fkey" FOREIGN KEY ("check_run_id", "business_id") REFERENCES "check_runs"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "audit_entries" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "actor_type" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "request_id" TEXT,
    "metadata" JSONB,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_entries_actor_type_chk" CHECK ("actor_type" IN ('operator', 'worker', 'anonymous', 'system')),
    CONSTRAINT "audit_entries_outcome_chk" CHECK ("outcome" IN ('success', 'denied', 'failure')),
    CONSTRAINT "audit_entries_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes on foreign keys and hot query paths (02-STANDARDS.md §S6)
CREATE INDEX "operators_business_id_idx" ON "operators"("business_id");
CREATE INDEX "operator_sessions_business_id_idx" ON "operator_sessions"("business_id");
CREATE INDEX "operator_sessions_operator_id_idx" ON "operator_sessions"("operator_id");
CREATE INDEX "operator_sessions_expires_at_idx" ON "operator_sessions"("expires_at");

CREATE UNIQUE INDEX "limit_sets_one_approved_per_business_idx"
    ON "limit_sets"("business_id")
    WHERE "status" = 'approved';
CREATE INDEX "limit_sets_business_status_created_idx"
    ON "limit_sets"("business_id", "status", "created_at" DESC);

CREATE INDEX "limit_rules_business_id_idx" ON "limit_rules"("business_id");
CREATE INDEX "limit_rules_limit_set_id_idx" ON "limit_rules"("limit_set_id");

CREATE INDEX "listing_checks_business_status_created_idx"
    ON "listing_checks"("business_id", "status", "created_at" DESC);
CREATE INDEX "listing_checks_business_created_idx"
    ON "listing_checks"("business_id", "created_at" DESC);

CREATE INDEX "keywords_business_id_idx" ON "keywords"("business_id");
CREATE INDEX "keywords_listing_check_position_idx" ON "keywords"("listing_check_id", "position");

CREATE INDEX "check_runs_business_id_idx" ON "check_runs"("business_id");
CREATE INDEX "check_runs_listing_created_idx" ON "check_runs"("listing_check_id", "created_at" DESC);
CREATE INDEX "check_runs_limit_set_id_idx" ON "check_runs"("limit_set_id");

CREATE INDEX "field_results_business_id_idx" ON "field_results"("business_id");
CREATE INDEX "field_results_check_run_id_idx" ON "field_results"("check_run_id");
CREATE INDEX "field_results_listing_check_id_idx" ON "field_results"("listing_check_id");

CREATE UNIQUE INDEX "keyword_results_run_keyword_limit_partial_idx"
    ON "keyword_results"("check_run_id", "keyword_id", "limit_set_version")
    WHERE "keyword_id" IS NOT NULL;
CREATE INDEX "keyword_results_business_id_idx" ON "keyword_results"("business_id");
CREATE INDEX "keyword_results_check_run_id_idx" ON "keyword_results"("check_run_id");
CREATE INDEX "keyword_results_listing_check_id_idx" ON "keyword_results"("listing_check_id");
CREATE INDEX "keyword_results_keyword_id_idx" ON "keyword_results"("keyword_id");

CREATE INDEX "export_batches_business_created_idx"
    ON "export_batches"("business_id", "created_at" DESC);
CREATE INDEX "export_batches_listing_created_idx"
    ON "export_batches"("listing_check_id", "created_at" DESC);
CREATE INDEX "export_batches_check_run_id_idx" ON "export_batches"("check_run_id");

CREATE INDEX "audit_entries_business_timestamp_idx"
    ON "audit_entries"("business_id", "timestamp" DESC);
CREATE INDEX "audit_entries_action_timestamp_idx"
    ON "audit_entries"("action", "timestamp" DESC);
