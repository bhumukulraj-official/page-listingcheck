// Synthetic seed for local development, staging previews, and cross-operator tests.
// Refuses to run in production environments (14-data-model.md).
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";

export const SYSTEM_AUDIT_BUSINESS_ID = "biz_system_audit";

const SYNTHETIC_RULE_LIMITS: ReadonlyArray<{ field: string; limitValue: number }> = [
  { field: "title", limitValue: 120 },
  { field: "bullet_1", limitValue: 200 },
  { field: "bullet_2", limitValue: 200 },
  { field: "bullet_3", limitValue: 200 },
  { field: "bullet_4", limitValue: 200 },
  { field: "bullet_5", limitValue: 200 },
];

export const SYNTHETIC_SEED_IDS = {
  systemBusiness: SYSTEM_AUDIT_BUSINESS_ID,
  businessA: "biz_synth_alpha_0001",
  businessB: "biz_synth_bravo_0002",
  operatorA: "opr_synth_alpha_0001",
  operatorB: "opr_synth_bravo_0002",
  operatorAEmail: "operator-a@synth.example.invalid",
  operatorBEmail: "operator-b@synth.example.invalid",
  operatorAPassword: "SynthOperatorA!Pass2026",
  operatorBPassword: "SynthOperatorB!Pass2026",
  limitSetA: "lset_synth_alpha_v1",
  limitSetB: "lset_synth_bravo_v1",
  listingA1: "chk_synth_alpha_0001",
  listingA2: "chk_synth_alpha_0002",
  listingA3: "chk_synth_alpha_0003",
  listingB1: "chk_synth_bravo_0001",
} as const;

function assertNonProduction(): void {
  const nodeEnv = (process.env.NODE_ENV ?? "").toLowerCase();
  const appEnv = (process.env.APP_ENV ?? "").toLowerCase();
  if (nodeEnv === "production" && appEnv === "production") {
    throw new Error("Refusing to execute synthetic seed when NODE_ENV/APP_ENV is production.");
  }
  if (appEnv === "production" || appEnv === "prod") {
    throw new Error("Refusing to execute synthetic seed in production APP_ENV.");
  }
}

export async function seedSyntheticData(prisma: PrismaClient): Promise<void> {
  assertNonProduction();

  const effectiveDate = new Date("2026-12-01T00:00:00.000Z");
  const hashOptions = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    raw: false,
  } as const;
  const passwordHashA = await argon2.hash(SYNTHETIC_SEED_IDS.operatorAPassword, hashOptions);
  const passwordHashB = await argon2.hash(SYNTHETIC_SEED_IDS.operatorBPassword, hashOptions);

  await prisma.business.upsert({
    where: { id: SYSTEM_AUDIT_BUSINESS_ID },
    update: {},
    create: {
      id: SYSTEM_AUDIT_BUSINESS_ID,
      name: "System Anonymous Audit Scope",
      isSystem: true,
    },
  });

  for (const tenant of [
    {
      bizId: SYNTHETIC_SEED_IDS.businessA,
      bizName: "Synthetic Agency Alpha (Test Only)",
      opId: SYNTHETIC_SEED_IDS.operatorA,
      email: SYNTHETIC_SEED_IDS.operatorAEmail,
      displayName: "Synthetic Operator Alpha",
      passwordHash: passwordHashA,
      limitSetId: SYNTHETIC_SEED_IDS.limitSetA,
      rulePrefix: "lrule_alpha",
    },
    {
      bizId: SYNTHETIC_SEED_IDS.businessB,
      bizName: "Synthetic Agency Bravo (Test Only)",
      opId: SYNTHETIC_SEED_IDS.operatorB,
      email: SYNTHETIC_SEED_IDS.operatorBEmail,
      displayName: "Synthetic Operator Bravo",
      passwordHash: passwordHashB,
      limitSetId: SYNTHETIC_SEED_IDS.limitSetB,
      rulePrefix: "lrule_bravo",
    },
  ]) {
    await prisma.business.upsert({
      where: { id: tenant.bizId },
      update: { name: tenant.bizName },
      create: { id: tenant.bizId, name: tenant.bizName, isSystem: false },
    });

    await prisma.operator.upsert({
      where: { id: tenant.opId },
      update: {
        email: tenant.email,
        displayName: tenant.displayName,
        passwordHash: tenant.passwordHash,
        isActive: true,
      },
      create: {
        id: tenant.opId,
        businessId: tenant.bizId,
        email: tenant.email,
        displayName: tenant.displayName,
        passwordHash: tenant.passwordHash,
        isActive: true,
      },
    });

    await prisma.limitSet.upsert({
      where: { id: tenant.limitSetId },
      update: {},
      create: {
        id: tenant.limitSetId,
        businessId: tenant.bizId,
        version: "SYNTH-2026.1",
        source: "SYNTHETIC PLACEHOLDER — replace with client-approved Seller Central snapshot",
        sourceUrl: "https://sellercentral.example.invalid/help/synthetic-limits-v1",
        effectiveDate,
        countingRule: "code_points",
        status: "approved",
        approvedBy: tenant.opId,
        approvedAt: effectiveDate,
      },
    });

    for (const rule of SYNTHETIC_RULE_LIMITS) {
      await prisma.limitRule.upsert({
        where: {
          limitSetId_field: {
            limitSetId: tenant.limitSetId,
            field: rule.field,
          },
        },
        update: {},
        create: {
          id: `${tenant.rulePrefix}_${rule.field}`,
          businessId: tenant.bizId,
          limitSetId: tenant.limitSetId,
          field: rule.field,
          limitValue: rule.limitValue,
        },
      });
    }
  }

  const alphaListings = [
    {
      id: SYNTHETIC_SEED_IDS.listingA1,
      title: "Synthetic Insulated Steel Flask 750ml with Leakproof Cap for Daily Desk Use",
      bullets: [
        "Double-wall stainless steel body keeps cold water cool during long commutes.",
        "Wide mouth opening fits standard ice cubes and makes hand washing simple.",
        "Matte powder-coated grip resists surface scratches inside gym bags.",
        "Threaded silicone gasket lid helps prevent drips when carried upright.",
        "Includes one synthetic flask and printed care card in recyclable box.",
      ],
      asinLabel: "SYNTH00001",
      keywords: ["stainless steel", "leakproof cap", "wide mouth", "titanium filter", "750ml"],
    },
    {
      id: SYNTHETIC_SEED_IDS.listingA2,
      title:
        "Synthetic Extra Long Sample Title Designed Specifically To Exceed The One Hundred Twenty Code Point Synthetic Limit Snapshot For Testing Over Limit Status",
      bullets: [
        "Compact folding aluminum stand lifts laptops for desk posture comfort.",
        "Six tilt positions lock cleanly with non-slip silicone pads.",
        "",
        "Packs flat inside a woven carrying pouch weighing 240 grams.",
        "Fits synthetic notebook models between 11 and 15 inches.",
      ],
      asinLabel: "SYNTH00002",
      keywords: ["aluminum stand", "silicone pads", "usb hub"],
    },
    {
      id: SYNTHETIC_SEED_IDS.listingA3,
      title: "Synthetic Woven Cotton Desk Mat 80x40cm Slate Grey",
      bullets: [
        "Stitched border resists fraying along keyboard edges.",
        "Smooth fabric surface tracks optical mouse sensors evenly.",
        "Natural cork backing stays flat on wood tables.",
        "Wipes clean with a damp cloth after coffee spills.",
        "Ships rolled in a plain cardboard sleeve.",
      ],
      asinLabel: null,
      keywords: ["cotton desk mat", "cork backing", "optical mouse"],
    },
  ];

  for (const entry of alphaListings) {
    await prisma.listingCheck.upsert({
      where: { id: entry.id },
      update: {},
      create: {
        id: entry.id,
        businessId: SYNTHETIC_SEED_IDS.businessA,
        title: entry.title,
        bullets: entry.bullets,
        asinLabel: entry.asinLabel,
        status: "draft",
        version: 1,
        limitSetVersion: "SYNTH-2026.1",
      },
    });

    for (let position = 0; position < entry.keywords.length; position += 1) {
      const value = entry.keywords[position];
      if (value === undefined) continue;
      const normalizedValue = value
        .normalize("NFC")
        .replace(/\s+/g, " ")
        .trim()
        .toLocaleLowerCase("en-US");
      await prisma.keyword.upsert({
        where: {
          listingCheckId_normalizedValue: {
            listingCheckId: entry.id,
            normalizedValue,
          },
        },
        update: {},
        create: {
          id: `kw_${entry.id}_${position}`,
          businessId: SYNTHETIC_SEED_IDS.businessA,
          listingCheckId: entry.id,
          value,
          normalizedValue,
          position,
        },
      });
    }
  }

  await prisma.listingCheck.upsert({
    where: { id: SYNTHETIC_SEED_IDS.listingB1 },
    update: {},
    create: {
      id: SYNTHETIC_SEED_IDS.listingB1,
      businessId: SYNTHETIC_SEED_IDS.businessB,
      title: "Synthetic Bravo Private Ceramic Mug 350ml",
      bullets: [
        "Stoneware wall keeps warm tea pleasant to hold.",
        "Dishwasher safe matte glaze finish.",
        "Rounded handle fits three fingers comfortably.",
        "Stackable foot ring saves shelf space.",
        "Packed in moulded paper tray.",
      ],
      asinLabel: "BRAVO00001",
      status: "draft",
      version: 1,
      limitSetVersion: "SYNTH-2026.1",
    },
  });
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedSyntheticData(prisma)
    .then(async () => {
      console.log("Synthetic seed completed (Businesses A, B, and system audit scope).");
      await prisma.$disconnect();
    })
    .catch(async (error: unknown) => {
      console.error(error instanceof Error ? error.message : "Seed failed");
      await prisma.$disconnect();
      process.exit(1);
    });
}
