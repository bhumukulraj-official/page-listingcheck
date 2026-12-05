import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LimitSetsManager, type SerializedLimitSet } from "@/components/LimitSetsManager";
import { getPrisma } from "@/lib/foundations/db";
import type { CountingRule } from "@/lib/foundations/env";
import { formatIstDisplay } from "@/lib/foundations/time";
import { getServerSessionActor } from "@/lib/identity/service";
import { listLimitSets } from "@/lib/limits/service";

export const dynamic = "force-dynamic";

export default async function LimitsPage() {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }

  const { limitSets } = await listLimitSets(actor, { db: getPrisma() });
  const serialized: SerializedLimitSet[] = limitSets.map((item) => ({
    id: item.id,
    version: item.version,
    source: item.source,
    sourceUrl: item.sourceUrl,
    effectiveDateIso: item.effectiveDate.toISOString(),
    countingRule: item.countingRule as CountingRule,
    status: item.status,
    approvedAtDisplay: item.approvedAt ? formatIstDisplay(item.approvedAt) : null,
    createdAtDisplay: formatIstDisplay(item.createdAt),
    rules: item.rules.map((rule) => ({ field: rule.field, limitValue: rule.limitValue })),
  }));

  return (
    <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Limit sets</h1>
          <p className="muted-copy">
            Manage versioned, client-approved character limits used by deterministic pre-upload
            checks.
          </p>
        </div>
      </div>

      <LimitSetsManager csrfToken={actor.csrfToken} initialLimitSets={serialized} />
    </AppShell>
  );
}
