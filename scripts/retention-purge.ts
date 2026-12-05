import { getPrisma } from "../src/lib/foundations/db";
import { assertProductionConfirmation, runRetentionPurge } from "../src/lib/retention/service";

function parseArgs(argv: string[]) {
  let apply = false;
  let confirmProduction = false;
  let businessId: string | undefined;
  let exportDays: number | undefined;
  let listingDays: number | undefined;
  let auditDays: number | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      apply = false;
    } else if (arg === "--confirm-production") {
      confirmProduction = true;
    } else if (arg === "--business-id" && argv[i + 1]) {
      businessId = argv[++i];
    } else if (arg === "--export-days" && argv[i + 1]) {
      exportDays = Number.parseInt(argv[++i]!, 10);
    } else if (arg === "--listing-days" && argv[i + 1]) {
      listingDays = Number.parseInt(argv[++i]!, 10);
    } else if (arg === "--audit-days" && argv[i + 1]) {
      auditDays = Number.parseInt(argv[++i]!, 10);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npx tsx scripts/retention-purge.ts [--dry-run | --apply] [--confirm-production] [--business-id <id>] [--export-days N] [--listing-days N] [--audit-days N]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  return { apply, confirmProduction, businessId, exportDays, listingDays, auditDays };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = !args.apply;
  const envName = process.env.APP_ENV ?? process.env.NODE_ENV;
  assertProductionConfirmation(envName, dryRun, args.confirmProduction);

  const db = getPrisma();
  try {
    const result = await runRetentionPurge(
      {
        dryRun,
        businessId: args.businessId,
        exportRetentionDays: args.exportDays,
        listingRetentionDays: args.listingDays,
        auditRetentionDays: args.auditDays,
      },
      { db },
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Retention purge failed.");
  process.exit(1);
});
