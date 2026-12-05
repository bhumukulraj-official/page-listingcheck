import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { listAuditEntries } from "@/lib/audit/repository";
import { getPrisma } from "@/lib/foundations/db";
import { formatIstDisplay } from "@/lib/foundations/time";
import { getServerSessionActor } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }

  const { entries } = await listAuditEntries(getPrisma(), actor.businessId, { limit: 50 });

  return (
    <AppShell displayName={actor.displayName} csrfToken={actor.csrfToken}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Audit log</h1>
          <p className="muted-copy">
            Append-only operator activity record. Contains IDs, versions, counts, and outcomes only
            — never listing copy, keywords, or ASIN text.
          </p>
        </div>
      </div>

      <section className="card table-card" aria-label="Workspace audit entries">
        {entries.length === 0 ? (
          <div className="empty-state">
            <p className="muted-copy">No audit events recorded yet.</p>
          </div>
        ) : (
          <table className="data-table responsive-table">
            <thead>
              <tr>
                <th scope="col">Time (IST)</th>
                <th scope="col">Action</th>
                <th scope="col">Resource</th>
                <th scope="col">Actor</th>
                <th scope="col">Outcome</th>
                <th scope="col">Metadata</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td data-label="Time (IST)" className="cell-num">
                    {formatIstDisplay(entry.timestamp)}
                  </td>
                  <td data-label="Action">
                    <code>{entry.action}</code>
                  </td>
                  <td data-label="Resource">
                    <code>{entry.resource}</code>
                  </td>
                  <td data-label="Actor">
                    {entry.actorType} (<code>{entry.actorId}</code>)
                  </td>
                  <td data-label="Outcome">
                    <span
                      className={`badge ${entry.outcome === "success" ? "badge-ok" : "badge-over"}`}
                    >
                      {entry.outcome}
                    </span>
                  </td>
                  <td data-label="Metadata" className="muted-meta">
                    {entry.metadata ? <code>{JSON.stringify(entry.metadata)}</code> : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AppShell>
  );
}
