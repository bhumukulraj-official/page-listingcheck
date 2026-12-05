import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getPrisma } from "@/lib/foundations/db";
import { formatIstDisplay } from "@/lib/foundations/time";
import { getServerSessionActor } from "@/lib/identity/service";
import { listListingsForBusiness, type ListingStatus } from "@/lib/listing/repository";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  checked: "Checked",
  reviewed: "Reviewed",
  exported: "Exported",
};

const VALID_STATUS_FILTERS: readonly ListingStatus[] = ["draft", "checked", "reviewed", "exported"];

interface ListingsPageProps {
  searchParams: Promise<{ status?: string }>;
}

export default async function ListingsPage({ searchParams }: ListingsPageProps) {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }

  const params = await searchParams;
  const activeStatus: ListingStatus | undefined =
    params.status && (VALID_STATUS_FILTERS as readonly string[]).includes(params.status)
      ? (params.status as ListingStatus)
      : undefined;

  const db = getPrisma();
  const [{ listings }, approvedLimit] = await Promise.all([
    listListingsForBusiness(db, actor.businessId, { status: activeStatus, limit: 30 }),
    db.limitSet.findFirst({
      where: { businessId: actor.businessId, status: "approved" },
      select: { version: true, source: true, countingRule: true, effectiveDate: true },
    }),
  ]);

  return (
    <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Listing checks</h1>
          <p className="muted-copy">
            Paste an Amazon title, five bullets, and keywords to run deterministic length and
            literal keyword checks. Copy is never rewritten.
          </p>
        </div>
        <Link href="/listings/new" className="btn btn-primary">
          New listing check
        </Link>
      </div>

      {!approvedLimit ? (
        <section className="alert alert-warning" aria-label="Configuration blocker">
          <p className="alert-title">Configuration blocker: no approved limit set</p>
          <p>
            You can paste and save drafts, but checks cannot run until you create and approve a
            stored limit set.{" "}
            <Link href="/limits" className="inline-link">
              Configure limit sets
            </Link>
            .
          </p>
        </section>
      ) : (
        <section className="snapshot-bar" aria-label="Active limit snapshot">
          <span>
            Active snapshot: <strong>{approvedLimit.version}</strong> (
            {approvedLimit.countingRule === "utf8_bytes" ? "UTF-8 bytes" : "Unicode code points"})
          </span>
          <span className="muted-meta">{approvedLimit.source}</span>
          <Link href="/limits" className="inline-link">
            Manage versions
          </Link>
        </section>
      )}

      <nav aria-label="Filter listings by status" className="filter-group">
        <Link
          href="/listings"
          className={!activeStatus ? "filter-btn filter-btn-active" : "filter-btn"}
          style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
          aria-current={!activeStatus ? "page" : undefined}
        >
          All
        </Link>
        {VALID_STATUS_FILTERS.map((st) => (
          <Link
            key={st}
            href={`/listings?status=${st}`}
            className={activeStatus === st ? "filter-btn filter-btn-active" : "filter-btn"}
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
            aria-current={activeStatus === st ? "page" : undefined}
          >
            {STATUS_LABELS[st]}
          </Link>
        ))}
      </nav>

      {listings.length === 0 ? (
        <section className="card empty-state" aria-labelledby="empty-listings-heading">
          <h2 id="empty-listings-heading">
            {activeStatus
              ? `No ${STATUS_LABELS[activeStatus]?.toLowerCase()} listings`
              : "No listing checks saved yet"}
          </h2>
          <p className="muted-copy">
            {activeStatus
              ? "No saved listings are currently in this status. Switch back to All or create a new draft."
              : "Paste a title, five bullet slots, and a keyword list to create your first draft. Check and export actions unlock once a draft is saved."}
          </p>
          {activeStatus ? (
            <Link href="/listings" className="btn btn-secondary">
              Show all listings
            </Link>
          ) : (
            <Link href="/listings/new" className="btn btn-primary">
              Paste your first listing
            </Link>
          )}
        </section>
      ) : (
        <section className="card table-card" aria-label="Saved listings">
          <table className="data-table responsive-table">
            <thead>
              <tr>
                <th scope="col">Listing title</th>
                <th scope="col">ASIN label</th>
                <th scope="col">Status</th>
                <th scope="col">Snapshot version</th>
                <th scope="col">Keywords</th>
                <th scope="col">Exports</th>
                <th scope="col">Updated (IST)</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {listings.map((listing) => {
                const latestRun = listing.checkRuns[0];
                const needsRecheck =
                  listing.status !== "draft" &&
                  Boolean(
                    approvedLimit &&
                    latestRun &&
                    latestRun.limitSetVersion !== approvedLimit.version,
                  );
                return (
                  <tr key={listing.id}>
                    <td data-label="Listing title" className="cell-title">
                      <Link href={`/listings/${listing.id}`} className="row-link">
                        {listing.title}
                      </Link>
                      {needsRecheck ? (
                        <span className="badge badge-warning badge-inline">Re-check required</span>
                      ) : null}
                    </td>
                    <td data-label="ASIN label">
                      {listing.asinLabel ? <code>{listing.asinLabel}</code> : "—"}
                    </td>
                    <td data-label="Status">
                      <span className={`badge badge-${listing.status}`}>
                        {STATUS_LABELS[listing.status] ?? listing.status}
                      </span>
                    </td>
                    <td data-label="Snapshot version">
                      <code>{latestRun?.limitSetVersion ?? listing.limitSetVersion}</code>
                    </td>
                    <td data-label="Keywords">{listing._count.keywords}</td>
                    <td data-label="Exports">{listing._count.exportBatches}</td>
                    <td data-label="Updated (IST)">{formatIstDisplay(listing.updatedAt)}</td>
                    <td data-label="Action">
                      <Link href={`/listings/${listing.id}`} className="btn btn-secondary btn-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </AppShell>
  );
}
