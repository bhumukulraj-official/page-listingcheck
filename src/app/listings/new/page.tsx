import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ListingForm, type LimitGuidance } from "@/components/ListingForm";
import { getPrisma } from "@/lib/foundations/db";
import type { CountingRule } from "@/lib/foundations/env";
import { getServerSessionActor } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }

  const db = getPrisma();
  const approved = await db.limitSet.findFirst({
    where: { businessId: actor.businessId, status: "approved" },
    include: { rules: true },
  });

  const limitGuidance: LimitGuidance | null = approved
    ? {
        version: approved.version,
        source: approved.source,
        countingRule: approved.countingRule as CountingRule,
        rules: Object.fromEntries(approved.rules.map((rule) => [rule.field, rule.limitValue])),
      }
    : null;

  return (
    <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link href="/listings" className="inline-link">
              Listings
            </Link>{" "}
            / New draft
          </p>
          <h1 className="page-title">Paste listing draft</h1>
          <p className="muted-copy">
            Save a title, five bullet slots, keyword list, and optional ASIN label. Check and export
            actions appear after the draft is saved.
          </p>
        </div>
      </div>

      <section className="card">
        <ListingForm mode="create" csrfToken={actor.csrfToken} limitGuidance={limitGuidance} />
      </section>
    </AppShell>
  );
}
