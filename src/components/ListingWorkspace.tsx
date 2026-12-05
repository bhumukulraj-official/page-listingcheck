"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  FIELD_LABELS,
  formatLimitDisclaimer,
  LISTING_FIELDS,
  type ListingFieldKey,
} from "@/lib/counting/engine";
import type { CountingRule } from "@/lib/foundations/env";
import { KEYWORD_STATUS_LABELS } from "@/lib/matching/engine";
import { ListingForm, type LimitGuidance } from "./ListingForm";

export interface SerializedFieldResult {
  id: string;
  field: string;
  count: number;
  limitValue: number;
  delta: number;
  status: string;
}

export interface SerializedKeywordResult {
  id: string;
  keywordValue: string;
  normalizedValue: string;
  status: string;
  matchedField: string | null;
  matchedFields: string[];
  perFieldCounts: Record<string, number>;
  matchCount: number;
}

export interface SerializedCheckRun {
  id: string;
  listingVersion: number;
  limitSetVersion: string;
  limitSource: string;
  limitEffectiveDateIso: string;
  countingRule: CountingRule;
  keywordLocale: string;
  createdAtDisplay: string;
  fieldResults: SerializedFieldResult[];
  keywordResults: SerializedKeywordResult[];
}

export interface SerializedExportBatch {
  id: string;
  checkRunId: string;
  limitSetVersion: string;
  exportId: string;
  exportNumber: string;
  format: string;
  status: string;
  checksumSha256: string | null;
  byteLength: number | null;
  errorCode: string | null;
  createdAtDisplay: string;
}

export interface SerializedListingWorkspace {
  id: string;
  title: string;
  bullets: [string, string, string, string, string];
  keywords: { id: string; value: string; normalizedValue: string }[];
  asinLabel: string | null;
  status: "draft" | "checked" | "reviewed" | "exported";
  version: number;
  limitSetVersion: string;
  updatedAtDisplay: string;
  checkRuns: SerializedCheckRun[];
  exportBatches: SerializedExportBatch[];
}

interface ListingWorkspaceProps {
  csrfToken: string;
  listing: SerializedListingWorkspace;
  limitGuidance: LimitGuidance | null;
  enableKeywordPanel?: boolean;
  enableExportPanel?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  checked: "Checked",
  reviewed: "Reviewed",
  exported: "Exported",
};

function generateClientIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function ListingWorkspace({ csrfToken, listing, limitGuidance }: ListingWorkspaceProps) {
  const router = useRouter();
  const [selectedRunId, setSelectedRunId] = useState<string>(listing.checkRuns[0]?.id ?? "");
  const [busyAction, setBusyAction] = useState<
    "check" | "review" | "export-csv" | "export-json" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [showEditor, setShowEditor] = useState<boolean>(listing.status === "draft");
  const [keywordFilter, setKeywordFilter] = useState<"all" | "present" | "missing">("all");

  const activeRun =
    listing.checkRuns.find((run) => run.id === selectedRunId) ?? listing.checkRuns[0] ?? null;
  const latestRun = listing.checkRuns[0] ?? null;

  const isStaleAgainstApproved = Boolean(
    latestRun && limitGuidance && latestRun.limitSetVersion !== limitGuidance.version,
  );
  const isStaleAgainstDraft = Boolean(latestRun && latestRun.listingVersion !== listing.version);

  async function handleRunCheck() {
    if (busyAction) return;
    setBusyAction("check");
    setStatusMessage(null);
    const idempotencyKey = generateClientIdempotencyKey("chkrun");

    try {
      const response = await fetch(`/api/listings/${listing.id}/check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ expectedVersion: listing.version }),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        checkRun?: { id: string; limitSetVersion: string };
      } | null;

      if (!response.ok) {
        setStatusMessage({
          kind: "error",
          text: body?.message ?? "Could not run check. Please review configuration and retry.",
        });
        setBusyAction(null);
        return;
      }

      if (body?.checkRun?.id) {
        setSelectedRunId(body.checkRun.id);
      }
      setShowEditor(false);
      setStatusMessage({
        kind: "success",
        text: `Check completed against limit set ${body?.checkRun?.limitSetVersion ?? ""}.`,
      });
      setBusyAction(null);
      router.refresh();
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Network error while running check. No partial results were saved; retry safely.",
      });
      setBusyAction(null);
    }
  }

  async function handleMarkReviewed() {
    if (busyAction) return;
    setBusyAction("review");
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/listings/${listing.id}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({ expectedVersion: listing.version }),
      });

      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setStatusMessage({
          kind: "error",
          text: body?.message ?? "Could not mark listing as reviewed.",
        });
        setBusyAction(null);
        return;
      }

      setStatusMessage({
        kind: "success",
        text: "Listing marked as Reviewed. Checklist is ready for export.",
      });
      setBusyAction(null);
      router.refresh();
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Network error while marking reviewed. Please retry.",
      });
      setBusyAction(null);
    }
  }

  async function handleExport(format: "csv" | "json") {
    if (busyAction) return;
    setBusyAction(format === "csv" ? "export-csv" : "export-json");
    setStatusMessage(null);
    const idempotencyKey = generateClientIdempotencyKey(`exp_${format}`);
    try {
      const response = await fetch(`/api/listings/${listing.id}/export`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          format,
          expectedVersion: listing.version,
          ...(activeRun ? { checkRunId: activeRun.id } : {}),
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        exportBatch?: { id: string; exportNumber: string; format: string };
      } | null;

      if (!response.ok) {
        setStatusMessage({
          kind: "error",
          text:
            body?.message ??
            "Checklist export failed. Your checked listing was not altered; please retry.",
        });
        setBusyAction(null);
        router.refresh();
        return;
      }

      setStatusMessage({
        kind: "success",
        text: `Export ${body?.exportBatch?.exportNumber ?? ""} (${format.toUpperCase()}) generated. Download it from the table below.`,
      });
      setBusyAction(null);
      router.refresh();
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Network error during export. Your listing was not modified; retry safely.",
      });
      setBusyAction(null);
    }
  }

  const canExport = listing.status === "reviewed" || listing.status === "exported";
  const orderedFieldResults = activeRun
    ? LISTING_FIELDS.map((fieldKey) =>
        activeRun.fieldResults.find((res) => res.field === fieldKey),
      ).filter((item): item is SerializedFieldResult => Boolean(item))
    : [];

  const overCount = orderedFieldResults.filter((item) => item.status === "over").length;
  const okCount = orderedFieldResults.filter((item) => item.status === "pass").length;
  const allKeywords = activeRun?.keywordResults ?? [];
  const presentKeywordsCount = allKeywords.filter((kw) => kw.status === "present").length;
  const missingKeywordsCount = allKeywords.length - presentKeywordsCount;
  const visibleKeywords =
    keywordFilter === "all" ? allKeywords : allKeywords.filter((kw) => kw.status === keywordFilter);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link href="/listings" className="inline-link">
              Listings
            </Link>{" "}
            / <code>{listing.id}</code>
          </p>
          <h1 className="page-title">{listing.title}</h1>
          <p className="muted-meta" style={{ marginTop: 6 }}>
            Version {listing.version}
            {listing.asinLabel ? (
              <>
                {" "}
                · ASIN label (not looked up): <code>{listing.asinLabel}</code>
              </>
            ) : null}{" "}
            · Updated {listing.updatedAtDisplay}
          </p>
        </div>

        <div className="action-row">
          <span className={`badge badge-${listing.status}`}>
            Status: {STATUS_LABELS[listing.status] ?? listing.status}
          </span>
        </div>
      </div>

      {statusMessage ? (
        <div
          role={statusMessage.kind === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`alert alert-${statusMessage.kind}`}
        >
          <p className="alert-title">{statusMessage.text}</p>
        </div>
      ) : null}

      {!limitGuidance ? (
        <div className="alert alert-warning" role="status">
          <p className="alert-title">Configuration blocker: no approved limit set</p>
          <p>
            Checking is blocked until an approved limit set exists.{" "}
            <Link href="/limits" className="inline-link">
              Open Limit sets
            </Link>{" "}
            to add or approve one.
          </p>
        </div>
      ) : null}

      {isStaleAgainstApproved && limitGuidance && latestRun ? (
        <div className="alert alert-warning" role="status">
          <p className="alert-title">Re-check required — new approved limit set active</p>
          <p>
            The latest check run used snapshot <code>{latestRun.limitSetVersion}</code>, while the
            current approved snapshot is <code>{limitGuidance.version}</code>. Prior results are
            preserved below; run a new check to evaluate against the active snapshot.
          </p>
        </div>
      ) : null}

      {isStaleAgainstDraft && latestRun ? (
        <div className="alert alert-info" role="status">
          <p className="alert-title">Draft edited since last check</p>
          <p>
            Current draft is version {listing.version}. Showing preserved historical run for version{" "}
            {latestRun.listingVersion} until you run a new check.
          </p>
        </div>
      ) : null}

      <section className="card" aria-label="Checklist actions">
        <div className="action-row" style={{ justifyContent: "space-between" }}>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunCheck}
              disabled={!limitGuidance || busyAction !== null}
            >
              {busyAction === "check"
                ? "Running check..."
                : latestRun
                  ? "Re-run check"
                  : "Run check"}
            </button>

            {listing.status === "checked" && !isStaleAgainstDraft ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleMarkReviewed}
                disabled={busyAction !== null}
              >
                {busyAction === "review" ? "Saving..." : "Mark reviewed"}
              </button>
            ) : null}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowEditor((prev) => !prev)}
              aria-expanded={showEditor}
            >
              {showEditor ? "Hide draft editor" : "Edit listing copy"}
            </button>
          </div>

          {limitGuidance ? (
            <span className="muted-meta">
              Active snapshot: <code>{limitGuidance.version}</code>
            </span>
          ) : null}
        </div>
      </section>

      {activeRun ? (
        <section className="card stack-md" aria-labelledby="length-results-heading">
          <div className="page-header">
            <div>
              <h2 id="length-results-heading" className="section-title">
                Character-length check results
              </h2>
              <p className="muted-meta" style={{ margin: 0 }}>
                Run <code>{activeRun.id}</code> · Listing v{activeRun.listingVersion} · Snapshot{" "}
                <code>{activeRun.limitSetVersion}</code> (
                {activeRun.countingRule === "utf8_bytes" ? "UTF-8 bytes" : "Unicode code points"}) ·{" "}
                {activeRun.createdAtDisplay}
              </p>
            </div>

            {listing.checkRuns.length > 1 ? (
              <div className="field" style={{ minWidth: 220 }}>
                <label htmlFor="run-selector" className="sr-only">
                  Select historical check run
                </label>
                <select
                  id="run-selector"
                  className="select"
                  value={activeRun.id}
                  onChange={(e) => setSelectedRunId(e.target.value)}
                >
                  {listing.checkRuns.map((run, idx) => (
                    <option key={run.id} value={run.id}>
                      {idx === 0 ? "Latest: " : ""}v{run.listingVersion} · {run.limitSetVersion} (
                      {run.createdAtDisplay})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="grid-3">
            <div className="summary-tile">
              <p className="summary-tile-label">Fields within limit</p>
              <p className="summary-tile-value">{okCount} / 6</p>
            </div>
            <div className="summary-tile">
              <p className="summary-tile-label">Fields over limit</p>
              <p className="summary-tile-value">{overCount}</p>
            </div>
            <div className="summary-tile">
              <p className="summary-tile-label">Keywords tracked</p>
              <p className="summary-tile-value">{listing.keywords.length}</p>
            </div>
          </div>

          <div
            className="table-card"
            style={{ border: "1px solid var(--border)", borderRadius: 6 }}
          >
            <table className="data-table responsive-table">
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Count</th>
                  <th scope="col">Limit</th>
                  <th scope="col">Delta</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {orderedFieldResults.map((row) => {
                  const label = FIELD_LABELS[row.field as ListingFieldKey] ?? row.field;
                  const deltaText = row.delta > 0 ? `+${row.delta}` : String(row.delta);
                  return (
                    <tr key={row.id}>
                      <td data-label="Field">
                        <strong>{label}</strong>
                      </td>
                      <td data-label="Count" className="cell-num">
                        {row.count}
                      </td>
                      <td data-label="Limit" className="cell-num">
                        {row.limitValue}
                      </td>
                      <td data-label="Delta" className="cell-num">
                        {deltaText}
                      </td>
                      <td data-label="Status">
                        {row.status === "pass" ? (
                          <span className="badge badge-ok">OK — within limit</span>
                        ) : (
                          <span className="badge badge-over">Over limit by +{row.delta}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="disclaimer-box">
            {formatLimitDisclaimer({
              version: activeRun.limitSetVersion,
              source: activeRun.limitSource,
              effectiveDateIso: activeRun.limitEffectiveDateIso,
              countingRule: activeRun.countingRule,
            })}
          </p>
        </section>
      ) : (
        <section className="card empty-state" aria-label="No check run yet">
          <h2>Not checked yet</h2>
          <p className="muted-copy">
            Click <strong>Run check</strong> above to measure title and bullet lengths and run
            literal keyword checks against the approved limit snapshot.
          </p>
        </section>
      )}

      {activeRun ? (
        <section className="card stack-md" aria-labelledby="keyword-results-heading">
          <div className="page-header">
            <div>
              <h2 id="keyword-results-heading" className="section-title">
                Keyword presence results
              </h2>
              <p className="muted-meta" style={{ margin: 0 }}>
                {presentKeywordsCount} {KEYWORD_STATUS_LABELS.present.toLowerCase()} ·{" "}
                {missingKeywordsCount} {KEYWORD_STATUS_LABELS.missing.toLowerCase()} · locale{" "}
                <code>{activeRun.keywordLocale}</code>
              </p>
            </div>

            {allKeywords.length > 0 ? (
              <div className="filter-group" role="group" aria-label="Filter keywords by status">
                <button
                  type="button"
                  className="filter-btn"
                  aria-pressed={keywordFilter === "all"}
                  onClick={() => setKeywordFilter("all")}
                >
                  All ({allKeywords.length})
                </button>
                <button
                  type="button"
                  className="filter-btn"
                  aria-pressed={keywordFilter === "present"}
                  onClick={() => setKeywordFilter("present")}
                >
                  Present ({presentKeywordsCount})
                </button>
                <button
                  type="button"
                  className="filter-btn"
                  aria-pressed={keywordFilter === "missing"}
                  onClick={() => setKeywordFilter("missing")}
                >
                  Keyword not found ({missingKeywordsCount})
                </button>
              </div>
            ) : null}
          </div>

          {allKeywords.length === 0 ? (
            <div className="empty-state" style={{ padding: "20px 12px" }}>
              <p className="muted-copy">
                No keywords were entered for this check run. Edit the draft copy to add target
                keywords if needed.
              </p>
            </div>
          ) : visibleKeywords.length === 0 ? (
            <div className="empty-state" style={{ padding: "20px 12px" }}>
              <p className="muted-copy">No keywords match the selected filter.</p>
            </div>
          ) : (
            <div
              className="table-card"
              style={{ border: "1px solid var(--border)", borderRadius: 6 }}
            >
              <table className="data-table responsive-table">
                <thead>
                  <tr>
                    <th scope="col">Keyword</th>
                    <th scope="col">Status</th>
                    <th scope="col">Primary field</th>
                    <th scope="col">Matched fields &amp; counts</th>
                    <th scope="col">Total matches</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleKeywords.map((kw) => {
                    const isPresent = kw.status === "present";
                    const primaryLabel = kw.matchedField
                      ? (FIELD_LABELS[kw.matchedField as ListingFieldKey] ?? kw.matchedField)
                      : "—";
                    const breakdown =
                      kw.matchedFields.length > 0
                        ? kw.matchedFields
                            .map((f) => {
                              const label = FIELD_LABELS[f as ListingFieldKey] ?? f;
                              const count = kw.perFieldCounts[f] ?? 0;
                              return `${label} (${count})`;
                            })
                            .join(", ")
                        : "—";
                    return (
                      <tr key={kw.id}>
                        <td data-label="Keyword" className="cell-title">
                          <strong>{kw.keywordValue}</strong>
                        </td>
                        <td data-label="Status">
                          <span
                            className={`badge ${isPresent ? "badge-present" : "badge-missing"}`}
                          >
                            {isPresent
                              ? KEYWORD_STATUS_LABELS.present
                              : KEYWORD_STATUS_LABELS.missing}
                          </span>
                        </td>
                        <td data-label="Primary field">{primaryLabel}</td>
                        <td data-label="Matched fields & counts">{breakdown}</td>
                        <td data-label="Total matches" className="cell-num">
                          {kw.matchCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="disclaimer-box">
            Literal case-insensitive whole-phrase matching only (NFC normalised, whitespace
            collapsed). No stemming, plurals, synonyms, translation, or search-ranking prediction is
            performed.
          </p>
        </section>
      ) : null}

      <section className="card stack-md" aria-labelledby="exports-heading">
        <div className="page-header">
          <div>
            <h2 id="exports-heading" className="section-title">
              Checklist exports (CSV &amp; JSON)
            </h2>
            <p className="muted-meta" style={{ margin: 0 }}>
              Synchronous, formula-escaped exports stored in private server storage. Nothing is ever
              uploaded or published to Amazon. PDF export is out of scope.
            </p>
          </div>

          {canExport ? (
            <div className="action-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleExport("csv")}
                disabled={busyAction !== null}
              >
                {busyAction === "export-csv" ? "Exporting CSV..." : "Export CSV"}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExport("json")}
                disabled={busyAction !== null}
              >
                {busyAction === "export-json" ? "Exporting JSON..." : "Export JSON"}
              </button>
            </div>
          ) : null}
        </div>

        {!canExport ? (
          <p className="muted-copy" style={{ margin: 0 }}>
            {listing.status === "draft"
              ? "No completed check exists for this draft version yet. Run a check and mark the listing Reviewed to unlock exports."
              : "Click Mark reviewed above to confirm you reviewed the check results and unlock CSV/JSON export."}
          </p>
        ) : null}

        {listing.exportBatches.length === 0 ? (
          <div className="empty-state" style={{ padding: "18px 12px" }}>
            <p className="muted-copy">No exports generated for this listing yet.</p>
          </div>
        ) : (
          <div
            className="table-card"
            style={{ border: "1px solid var(--border)", borderRadius: 6 }}
          >
            <table className="data-table responsive-table">
              <thead>
                <tr>
                  <th scope="col">Export number</th>
                  <th scope="col">Format</th>
                  <th scope="col">Snapshot version</th>
                  <th scope="col">Status</th>
                  <th scope="col">SHA-256 (prefix)</th>
                  <th scope="col">Created (IST)</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {listing.exportBatches.map((batch) => (
                  <tr key={batch.id}>
                    <td data-label="Export number">
                      <code>{batch.exportNumber}</code>
                    </td>
                    <td data-label="Format">{batch.format.toUpperCase()}</td>
                    <td data-label="Snapshot version">
                      <code>{batch.limitSetVersion}</code>
                    </td>
                    <td data-label="Status">
                      <span
                        className={`badge ${
                          batch.status === "completed"
                            ? "badge-ok"
                            : batch.status === "failed"
                              ? "badge-failed"
                              : "badge-info"
                        }`}
                      >
                        {batch.status === "completed"
                          ? "Completed"
                          : batch.status === "failed"
                            ? "Failed (retryable)"
                            : "Pending"}
                      </span>
                    </td>
                    <td data-label="SHA-256 (prefix)" className="cell-num">
                      {batch.checksumSha256 ? (
                        <code title={batch.checksumSha256}>
                          {batch.checksumSha256.slice(0, 12)}…
                        </code>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label="Created (IST)" className="cell-num">
                      {batch.createdAtDisplay}
                    </td>
                    <td data-label="Action">
                      {batch.status === "completed" ? (
                        <a
                          href={`/api/exports/${batch.id}/download`}
                          className="btn btn-secondary btn-sm"
                        >
                          Download
                        </a>
                      ) : batch.status === "failed" && canExport ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleExport(batch.format === "json" ? "json" : "csv")}
                          disabled={busyAction !== null}
                        >
                          Retry
                        </button>
                      ) : (
                        <span className="muted-meta">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showEditor ? (
        <section className="card" aria-labelledby="edit-draft-heading">
          <h2 id="edit-draft-heading" className="section-title">
            Listing draft copy
          </h2>
          <ListingForm
            mode="edit"
            csrfToken={csrfToken}
            listingId={listing.id}
            expectedVersion={listing.version}
            limitGuidance={limitGuidance}
            isPreviouslyChecked={listing.status !== "draft"}
            initialValues={{
              title: listing.title,
              bullets: listing.bullets,
              keywordsText: listing.keywords.map((kw) => kw.value).join("\n"),
              asinLabel: listing.asinLabel ?? "",
            }}
            onSaved={({ requiresRecheck }) => {
              setStatusMessage({
                kind: "info",
                text: requiresRecheck
                  ? "Draft updated. Status reset to Draft — run check again to verify the updated copy."
                  : "Draft saved.",
              });
              router.refresh();
            }}
          />
        </section>
      ) : null}
    </div>
  );
}
