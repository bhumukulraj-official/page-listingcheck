import { getPrisma } from "../src/lib/foundations/db";
import { assertProductionConfirmation, eraseOperatorWorkspace } from "../src/lib/retention/service";

function parseArgs(argv: string[]) {
  let apply = false;
  let confirmProduction = false;
  let businessId = "";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      apply = false;
    } else if (arg === "--confirm-production") {
      confirmProduction = true;
    } else if (arg === "--business-id" && argv[i + 1]) {
      businessId = argv[++i]!;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npx tsx scripts/erase-operator.ts --business-id <id> [--dry-run | --apply] [--confirm-production]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  if (!businessId) {
    console.error("Missing required --business-id <id>.");
    process.exit(2);
  }

  return { apply, confirmProduction, businessId };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = !args.apply;
  const envName = process.env.APP_ENV ?? process.env.NODE_ENV;
  assertProductionConfirmation(envName, dryRun, args.confirmProduction);

  const db = getPrisma();
  try {
    const result = await eraseOperatorWorkspace(args.businessId, { dryRun }, { db });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Operator erasure failed.");
  process.exit(1);
});
