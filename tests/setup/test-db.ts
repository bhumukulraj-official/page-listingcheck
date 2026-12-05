import { PrismaClient } from "@prisma/client";
import { seedSyntheticData } from "../../prisma/seed";

export const TEST_DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://listingcheck:local_dev_only_not_for_prod@127.0.0.1:5432/listingcheck_test";

export function configureTestEnv(overrides?: Record<string, string>): void {
  const defaults: Record<string, string> = {
    APP_ENV: "test",
    APP_ORIGIN: "http://127.0.0.1:3000",
    DATABASE_URL: TEST_DATABASE_URL,
    SESSION_SECRET: "test_synthetic_session_secret_at_least_32_characters_long_0001",
    LIMIT_SET_VERSION: "SYNTH-2026.1",
    LIMIT_SOURCE_URL: "https://sellercentral.example.invalid/help/synthetic-limits-v1",
    LIMIT_COUNTING_MODE: "code_points",
    LIMIT_LOCALE: "en-US",
    KEYWORD_MATCH_MODE: "literal_case_insensitive",
    KEYWORD_LOCALE: "en-US",
    KEYWORD_DUPLICATE_RULE: "merge",
    ASIN_LABEL_MODE: "label_only",
    ASIN_LABEL_PATTERN: "^[A-Z0-9]{10}$",
    EXPORT_FORMAT: "csv,json",
    EXPORT_FIELDS:
      "field,label,text,count,limitValue,delta,status,keyword,normalizedKeyword,matchedFields,matchCount",
    EXPORT_STORAGE_DIR: "/tmp/listingcheck-test-exports",
    EXPORT_RETENTION_DAYS: "30",
    LISTING_RETENTION_DAYS: "90",
    BACKUP_RETENTION_DAYS: "7",
    LOG_LEVEL: "error",
    ALLOW_PREVIEW_IFRAME: "false",
  };
  for (const [key, value] of Object.entries({ ...defaults, ...overrides })) {
    process.env[key] = value;
  }
}

export function createTestPrisma(): PrismaClient {
  configureTestEnv();
  return new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL } },
  });
}

export async function resetAndSeedTestDb(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      audit_entries,
      export_batches,
      keyword_results,
      field_results,
      check_runs,
      keywords,
      listing_checks,
      limit_rules,
      limit_sets,
      operator_sessions,
      operators,
      businesses
    RESTART IDENTITY CASCADE;
  `);
  await seedSyntheticData(prisma);
}
