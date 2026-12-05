// One-off operator provisioning CLI (ADR-003, DG-03).
// Reads password strictly from TTY prompt or stdin — NEVER from CLI arguments.
import { createInterface } from "node:readline";
import { PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../src/lib/audit/repository";
import { cryptoIdSource } from "../src/lib/foundations/clock";
import { hashPassword } from "../src/lib/identity/password";

function rejectArgvPassword(argv: string[]): void {
  for (const arg of argv) {
    if (arg === "--password" || arg.startsWith("--password=") || arg === "-p") {
      throw new Error(
        "Security policy: passing passwords via command-line arguments is forbidden. Supply via interactive prompt or stdin.",
      );
    }
  }
}

function readFlag(argv: string[], flag: string): string | undefined {
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === flag && argv[index + 1]) {
      return argv[index + 1];
    }
    if (token?.startsWith(`${flag}=`)) {
      return token.slice(flag.length + 1);
    }
  }
  return undefined;
}

async function readPasswordFromStdin(): Promise<string> {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return Buffer.concat(chunks)
      .toString("utf8")
      .replace(/\r?\n$/, "");
  }

  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    rl.question("Enter operator password (min 12 chars): ", (answer) => {
      rl.close();
      resolve(answer.replace(/\r?\n$/, ""));
    });
  });
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  rejectArgvPassword(argv);

  const command = argv[0];
  const email = readFlag(argv, "--email")?.trim().toLowerCase();

  if (!command || !email || !["create", "reset-password", "deactivate"].includes(command)) {
    console.error(
      "Usage:\n" +
        "  tsx scripts/create-operator.ts create --email <email> --name <displayName> --business <businessName>\n" +
        "  tsx scripts/create-operator.ts reset-password --email <email>\n" +
        "  tsx scripts/create-operator.ts deactivate --email <email>\n" +
        "Supply password via stdin or interactive prompt (never CLI flags).",
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    if (command === "create") {
      const displayName = readFlag(argv, "--name")?.trim() ?? "Operator";
      const businessName = readFlag(argv, "--business")?.trim() ?? "Agency Workspace";
      const password = await readPasswordFromStdin();
      const passwordHash = await hashPassword(password);

      const businessId = cryptoIdSource.nextId("biz");
      const operatorId = cryptoIdSource.nextId("opr");

      await prisma.$transaction(async (tx) => {
        await tx.business.create({
          data: { id: businessId, name: businessName, isSystem: false },
        });
        await tx.operator.create({
          data: {
            id: operatorId,
            businessId,
            email,
            displayName,
            passwordHash,
            isActive: true,
          },
        });
        await appendAuditEntry(tx, {
          businessId,
          actorType: "system",
          actorId: "cli:create-operator",
          action: "operator.create",
          resource: `operator:${operatorId}`,
          outcome: "success",
        });
      });

      console.log(JSON.stringify({ status: "created", operatorId, businessId }));
      return;
    }

    const existing = await prisma.operator.findUnique({
      where: { email },
      select: { id: true, businessId: true },
    });
    if (!existing) {
      throw new Error("Operator account not found for the given email.");
    }

    if (command === "reset-password") {
      const password = await readPasswordFromStdin();
      const passwordHash = await hashPassword(password);
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.operator.update({
          where: { id: existing.id },
          data: { passwordHash, isActive: true },
        });
        await tx.operatorSession.updateMany({
          where: { operatorId: existing.id, revokedAt: null },
          data: { revokedAt: now },
        });
        await appendAuditEntry(tx, {
          businessId: existing.businessId,
          actorType: "system",
          actorId: "cli:create-operator",
          action: "operator.reset_password",
          resource: `operator:${existing.id}`,
          outcome: "success",
        });
      });
      console.log(JSON.stringify({ status: "password_reset", operatorId: existing.id }));
      return;
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.operator.update({
        where: { id: existing.id },
        data: { isActive: false },
      });
      await tx.operatorSession.updateMany({
        where: { operatorId: existing.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await appendAuditEntry(tx, {
        businessId: existing.businessId,
        actorType: "system",
        actorId: "cli:create-operator",
        action: "operator.deactivate",
        resource: `operator:${existing.id}`,
        outcome: "success",
      });
    });
    console.log(JSON.stringify({ status: "deactivated", operatorId: existing.id }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Operator CLI error");
  process.exit(1);
});
