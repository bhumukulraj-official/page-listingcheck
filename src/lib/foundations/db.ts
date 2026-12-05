import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  listingCheckPrisma?: PrismaClient;
  listingCheckQueryCounter?: { active: boolean; count: number; queries: string[] };
};

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.listingCheckPrisma) {
    const client = new PrismaClient({
      log:
        process.env.LOG_PRISMA_QUERIES === "true"
          ? [{ emit: "event", level: "query" }]
          : [{ emit: "stdout", level: "error" }],
    });

    if (process.env.LOG_PRISMA_QUERIES === "true") {
      client.$on("query", (event) => {
        const tracker = globalForPrisma.listingCheckQueryCounter;
        if (tracker?.active) {
          tracker.count += 1;
          tracker.queries.push(event.query);
        }
      });
    }

    globalForPrisma.listingCheckPrisma = client;
  }
  return globalForPrisma.listingCheckPrisma;
}

export function startQueryCount(): { stop: () => { count: number; queries: string[] } } {
  const tracker = { active: true, count: 0, queries: [] as string[] };
  globalForPrisma.listingCheckQueryCounter = tracker;
  return {
    stop: () => {
      tracker.active = false;
      return { count: tracker.count, queries: [...tracker.queries] };
    },
  };
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.listingCheckPrisma) {
    await globalForPrisma.listingCheckPrisma.$disconnect();
    globalForPrisma.listingCheckPrisma = undefined;
  }
}

export const SYSTEM_AUDIT_BUSINESS_ID = "biz_system_audit";
