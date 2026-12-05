import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import type { LimitGuidance } from "@/components/ListingForm";
import { ListingWorkspace, type SerializedListingWorkspace } from "@/components/ListingWorkspace";
import { getPrisma } from "@/lib/foundations/db";
import type { CountingRule } from "@/lib/foundations/env";
import { formatIstDisplay } from "@/lib/foundations/time";
import { getServerSessionActor } from "@/lib/identity/service";
import { findListingByIdForBusiness } from "@/lib/listing/repository";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ListingDetailPage({ params }: PageProps) {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }

  const { id } = await params;
  const db = getPrisma();
  const [listing, approved] = await Promise.all([
    findListingByIdForBusiness(db, actor.businessId, id),
    db.limitSet.findFirst({
      where: { businessId: actor.businessId, status: "approved" },
      include: { rules: true },
    }),
  ]);

  if (!listing) {
    return (
      <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
        <section className="card empty-state" aria-labelledby="missing-listing-heading">
          <h1 id="missing-listing-heading" className="page-title">
            Listing not available
          </h1>
          <p className="muted-copy">
            This listing could not be found in your workspace or you do not have access to it.
          </p>
          <Link href="/listings" className="btn btn-primary">
            Return to listings
          </Link>
        </section>
      </AppShell>
    );
  }

  const limitGuidance: LimitGuidance | null = approved
    ? {
        version: approved.version,
        source: approved.source,
        countingRule: approved.countingRule as CountingRule,
        rules: Object.fromEntries(approved.rules.map((rule) => [rule.field, rule.limitValue])),
      }
    : null;

  const bullets = [
    listing.bullets[0] ?? "",
    listing.bullets[1] ?? "",
    listing.bullets[2] ?? "",
    listing.bullets[3] ?? "",
    listing.bullets[4] ?? "",
  ] as [string, string, string, string, string];

  const serialized: SerializedListingWorkspace = {
    id: listing.id,
    title: listing.title,
    bullets,
    keywords: listing.keywords,
    asinLabel: listing.asinLabel,
    status: listing.status as SerializedListingWorkspace["status"],
    version: listing.version,
    limitSetVersion: listing.limitSetVersion,
    updatedAtDisplay: formatIstDisplay(listing.updatedAt),
    checkRuns: listing.checkRuns.map((run) => ({
      id: run.id,
      listingVersion: run.listingVersion,
      limitSetVersion: run.limitSetVersion,
      limitSource: run.limitSource,
      limitEffectiveDateIso: run.limitEffectiveDate.toISOString(),
      countingRule: run.countingRule as CountingRule,
      keywordLocale: run.keywordLocale,
      createdAtDisplay: formatIstDisplay(run.createdAt),
      fieldResults: run.fieldResults.map((fr) => ({
        id: fr.id,
        field: fr.field,
        count: fr.count,
        limitValue: fr.limitValue,
        delta: fr.count - fr.limitValue,
        status: fr.status,
      })),
      keywordResults: run.keywordResults.map((kr) => ({
        id: kr.id,
        keywordValue: kr.keywordValue,
        normalizedValue: kr.normalizedValue,
        status: kr.status,
        matchedField: kr.matchedField,
        matchedFields: kr.matchedFields,
        perFieldCounts: (kr.perFieldCounts as Record<string, number>) ?? {},
        matchCount: kr.matchCount,
      })),
    })),
    exportBatches: listing.exportBatches.map((eb) => ({
      id: eb.id,
      checkRunId: eb.checkRunId,
      limitSetVersion: eb.limitSetVersion,
      exportId: eb.exportId,
      exportNumber: eb.exportNumber,
      format: eb.format,
      status: eb.status,
      checksumSha256: eb.checksumSha256,
      byteLength: eb.byteLength,
      errorCode: eb.errorCode,
      createdAtDisplay: formatIstDisplay(eb.createdAt),
    })),
  };

  return (
    <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
      <ListingWorkspace
        csrfToken={actor.csrfToken}
        listing={serialized}
        limitGuidance={limitGuidance}
      />
    </AppShell>
  );
}
