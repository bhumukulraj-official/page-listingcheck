import type { Prisma, PrismaClient } from "@prisma/client";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import { SYSTEM_AUDIT_BUSINESS_ID } from "../foundations/db";

export type AuditActorType = "operator" | "worker" | "anonymous" | "system";
export type AuditOutcome = "success" | "denied" | "failure";

export interface AppendAuditInput {
  businessId?: string;
  actorType: AuditActorType;
  actorId: string;
  action: string;
  resource: string;
  outcome: AuditOutcome;
  requestId?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

// Allow-list of safe scalar metadata keys so listing text or secrets can never enter AuditEntry (LC-X-LOG).
const ALLOWED_METADATA_KEYS = new Set([
  "checkRunId",
  "limitSetVersion",
  "listingVersion",
  "format",
  "exportId",
  "exportNumber",
  "byteLength",
  "errorCode",
  "status",
  "reason",
  "count",
  "fieldCount",
  "overLimitCount",
  "keywordCount",
  "presentKeywordCount",
  "missingKeywordCount",
  "deletedExports",
  "deletedListings",
  "deletedFiles",
  "dryRun",
  "countingRule",
  "previousLimitSetId",
]);

function sanitizeAuditMetadata(
  input?: Record<string, string | number | boolean | null>,
): Prisma.InputJsonValue | undefined {
  if (!input) return undefined;
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input)) {
    if (ALLOWED_METADATA_KEYS.has(key)) {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

type AuditDbClient = PrismaClient | Prisma.TransactionClient;

export async function appendAuditEntry(
  db: AuditDbClient,
  input: AppendAuditInput,
  deps?: { clock?: Clock; idSource?: IdSource },
): Promise<void> {
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const targetBusinessId = input.businessId ?? SYSTEM_AUDIT_BUSINESS_ID;

  await db.auditEntry.create({
    data: {
      id: idSource.nextId("aud"),
      businessId: targetBusinessId,
      actorType: input.actorType,
      actorId: input.actorId,
      action: input.action,
      resource: input.resource,
      outcome: input.outcome,
      requestId: input.requestId ?? null,
      metadata: sanitizeAuditMetadata(input.metadata),
      timestamp: clock.now(),
    },
  });
}

export const MAX_AUDIT_PAGE_SIZE = 50;

export async function listAuditEntries(
  db: PrismaClient,
  businessId: string,
  options?: { limit?: number; cursor?: string },
) {
  const take = Math.min(Math.max(1, options?.limit ?? 25), MAX_AUDIT_PAGE_SIZE);
  const rows = await db.auditEntry.findMany({
    where: { businessId },
    orderBy: [{ timestamp: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      actorType: true,
      actorId: true,
      action: true,
      resource: true,
      outcome: true,
      requestId: true,
      metadata: true,
      timestamp: true,
    },
  });

  const hasMore = rows.length > take;
  const entries = hasMore ? rows.slice(0, take) : rows;
  const nextCursor = hasMore ? (entries[entries.length - 1]?.id ?? null) : null;
  return { entries, nextCursor };
}
