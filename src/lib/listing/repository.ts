import type { Prisma, PrismaClient } from "@prisma/client";
import type { IdSource } from "../foundations/clock";
import type { ValidatedListingInput } from "./schemas";

export const MAX_LISTINGS_PAGE_SIZE = 50;

export type ListingStatus = "draft" | "checked" | "reviewed" | "exported";

export async function findListingByIdForBusiness(
  db: PrismaClient | Prisma.TransactionClient,
  businessId: string,
  listingId: string,
) {
  return db.listingCheck.findFirst({
    where: { id: listingId, businessId },
    include: {
      keywords: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          value: true,
          normalizedValue: true,
          position: true,
        },
      },
      checkRuns: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 10,
        include: {
          fieldResults: {
            orderBy: { field: "asc" },
          },
          keywordResults: {
            orderBy: { normalizedValue: "asc" },
          },
        },
      },
      exportBatches: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 25,
        select: {
          id: true,
          checkRunId: true,
          limitSetVersion: true,
          exportId: true,
          exportNumber: true,
          format: true,
          status: true,
          checksumSha256: true,
          byteLength: true,
          errorCode: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function listListingsForBusiness(
  db: PrismaClient,
  businessId: string,
  options?: { status?: ListingStatus; limit?: number; cursor?: string },
) {
  const take = Math.min(Math.max(1, options?.limit ?? 20), MAX_LISTINGS_PAGE_SIZE);
  const rows = await db.listingCheck.findMany({
    where: {
      businessId,
      ...(options?.status ? { status: options.status } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      title: true,
      asinLabel: true,
      status: true,
      version: true,
      limitSetVersion: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          keywords: true,
          checkRuns: true,
          exportBatches: true,
        },
      },
      checkRuns: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: {
          id: true,
          listingVersion: true,
          limitSetVersion: true,
          createdAt: true,
        },
      },
    },
  });

  const hasMore = rows.length > take;
  const listings = hasMore ? rows.slice(0, take) : rows;
  const nextCursor = hasMore ? (listings[listings.length - 1]?.id ?? null) : null;
  return { listings, nextCursor };
}

export async function insertListingWithKeywords(
  tx: Prisma.TransactionClient,
  params: {
    listingId: string;
    businessId: string;
    limitSetVersion: string;
    input: ValidatedListingInput;
    idSource: IdSource;
    now: Date;
  },
) {
  const created = await tx.listingCheck.create({
    data: {
      id: params.listingId,
      businessId: params.businessId,
      title: params.input.title,
      bullets: [...params.input.bullets],
      asinLabel: params.input.asinLabel,
      status: "draft",
      version: 1,
      limitSetVersion: params.limitSetVersion,
      createdAt: params.now,
    },
  });

  if (params.input.keywords.length > 0) {
    await tx.keyword.createMany({
      data: params.input.keywords.map((kw) => ({
        id: params.idSource.nextId("kw"),
        businessId: params.businessId,
        listingCheckId: created.id,
        value: kw.value,
        normalizedValue: kw.normalizedValue,
        position: kw.position,
        createdAt: params.now,
      })),
    });
  }

  return findListingByIdForBusiness(tx, params.businessId, created.id);
}

/**
 * DG-05: Compare-and-set edit increments version and resets status to "draft".
 * Existing CheckRun, FieldResult, KeywordResult (keywordId SET NULL), and ExportBatch rows remain untouched.
 */
export async function updateListingWithVersionGuard(
  tx: Prisma.TransactionClient,
  params: {
    listingId: string;
    businessId: string;
    expectedVersion: number;
    limitSetVersion: string;
    input: ValidatedListingInput;
    idSource: IdSource;
    now: Date;
  },
): Promise<boolean> {
  const updated = await tx.listingCheck.updateMany({
    where: {
      id: params.listingId,
      businessId: params.businessId,
      version: params.expectedVersion,
    },
    data: {
      title: params.input.title,
      bullets: [...params.input.bullets],
      asinLabel: params.input.asinLabel,
      status: "draft",
      version: { increment: 1 },
      limitSetVersion: params.limitSetVersion,
      updatedAt: params.now,
    },
  });

  if (updated.count === 0) {
    return false;
  }

  await tx.keyword.deleteMany({
    where: {
      listingCheckId: params.listingId,
      businessId: params.businessId,
    },
  });

  if (params.input.keywords.length > 0) {
    await tx.keyword.createMany({
      data: params.input.keywords.map((kw) => ({
        id: params.idSource.nextId("kw"),
        businessId: params.businessId,
        listingCheckId: params.listingId,
        value: kw.value,
        normalizedValue: kw.normalizedValue,
        position: kw.position,
        createdAt: params.now,
      })),
    });
  }

  return true;
}
