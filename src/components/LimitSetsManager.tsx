"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FIELD_LABELS, LISTING_FIELDS, type ListingFieldKey } from "@/lib/counting/engine";
import type { CountingRule } from "@/lib/foundations/env";
import type { FieldErrorDetail } from "@/lib/foundations/errors";

export interface SerializedLimitSet {
  id: string;
  version: string;
  source: string;
  sourceUrl: string | null;
  effectiveDateIso: string;
  countingRule: CountingRule;
  status: string;
  approvedAtDisplay: string | null;
  createdAtDisplay: string;
  rules: { field: string; limitValue: number }[];
}

interface LimitSetsManagerProps {
  csrfToken: string;
  initialLimitSets: SerializedLimitSet[];
}

const DEFAULT_RULES: Record<ListingFieldKey, string> = {
  title: "120",
  bullet_1: "200",
  bullet_2: "200",
  bullet_3: "200",
  bullet_4: "200",
  bullet_5: "200",
};

export function LimitSetsManager({ csrfToken, initialLimitSets }: LimitSetsManagerProps) {
  const router = useRouter();
  const [version, setVersion] = useState("");
  const [source, setSource] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("2026-12-04");
  const [countingRule, setCountingRule] = useState<CountingRule>("code_points");
  const [rules, setRules] = useState<Record<ListingFieldKey, string>>(DEFAULT_RULES);
  const [submitting, setSubmitting] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrorDetail[]>([]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setFieldErrors([]);

    try {
      const numericRules = Object.fromEntries(
        LISTING_FIELDS.map((field) => [field, Number.parseInt(rules[field], 10)]),
      );
      const response = await fetch("/api/limits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          version,
          source,
          sourceUrl: sourceUrl.trim() || null,
          effectiveDate,
          countingRule,
          rules: numericRules,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        details?: { fields?: FieldErrorDetail[] };
      } | null;

      if (!response.ok) {
        setFeedback({ kind: "error", text: body?.message ?? "Could not save draft limit set." });
        setFieldErrors(body?.details?.fields ?? []);
        setSubmitting(false);
        return;
      }

      setVersion("");
      setSource("");
      setSourceUrl("");
      setFeedback({
        kind: "success",
        text: "Draft limit set saved. Review values and click Approve to make it active.",
      });
      setSubmitting(false);
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Network error while saving limit set." });
      setSubmitting(false);
    }
  }

  async function handleApprove(limitSetId: string, versionLabel: string) {
    setApprovingId(limitSetId);
    setFeedback(null);
    try {
      const response = await fetch(`/api/limits/${limitSetId}/approve`, {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string;
        priorArchivedVersion?: string | null;
      } | null;
      if (!response.ok) {
        setFeedback({ kind: "error", text: body?.message ?? "Approval failed." });
        setApprovingId(null);
        return;
      }
      const archivedNote = body?.priorArchivedVersion
        ? ` Previous active version ${body.priorArchivedVersion} is now superseded. Existing check runs keep their original version and are marked for re-check.`
        : "";
      setFeedback({
        kind: "success",
        text: `Limit set ${versionLabel} is now approved.${archivedNote}`,
      });
      setApprovingId(null);
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Network error while approving limit set." });
      setApprovingId(null);
    }
  }

  const approvedSet = initialLimitSets.find((l) => l.status === "approved");

  return (
    <div className="stack-lg">
      {feedback ? (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`alert alert-${feedback.kind}`}
        >
          <p className="alert-title">{feedback.text}</p>
          {fieldErrors.length > 0 ? (
            <ul className="error-list">
              {fieldErrors.map((err, idx) => (
                <li key={`${err.field}-${idx}`}>{err.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="disclaimer-box" role="note">
        <strong>Snapshot policy:</strong> Limit sets are manually entered from client-approved
        category documentation. ListingCheck never fetches live Amazon pages or Seller Central APIs,
        and stored values do not guarantee Amazon acceptance or compliance.
      </div>

      {!approvedSet ? (
        <div className="alert alert-warning" role="status">
          <p className="alert-title">No approved limit set active</p>
          <p>
            Approve a draft limit set below to enable character-length and keyword checks on saved
            listings.
          </p>
        </div>
      ) : null}

      <section className="card table-card" aria-labelledby="stored-limits-heading">
        <div style={{ padding: "18px 20px 10px" }}>
          <h2 id="stored-limits-heading" className="section-title">
            Stored limit-set versions ({initialLimitSets.length})
          </h2>
          <p className="muted-meta" style={{ margin: 0 }}>
            Existing versions are immutable once saved so every past check run and export preserves
            its exact rules.
          </p>
        </div>

        {initialLimitSets.length === 0 ? (
          <div className="empty-state">
            <p className="muted-copy">No limit sets saved yet. Add a draft version below.</p>
          </div>
        ) : (
          <table className="data-table responsive-table">
            <thead>
              <tr>
                <th scope="col">Version</th>
                <th scope="col">Status</th>
                <th scope="col">Counting rule</th>
                <th scope="col">Effective date</th>
                <th scope="col">Limits (T / B1–B5)</th>
                <th scope="col">Source citation</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {initialLimitSets.map((item) => {
                const ruleMap = new Map(item.rules.map((r) => [r.field, r.limitValue]));
                return (
                  <tr key={item.id}>
                    <td data-label="Version">
                      <code>{item.version}</code>
                    </td>
                    <td data-label="Status">
                      <span className={`badge badge-${item.status}`}>{item.status}</span>
                    </td>
                    <td data-label="Counting rule">
                      {item.countingRule === "utf8_bytes" ? "UTF-8 bytes" : "Code points"}
                    </td>
                    <td data-label="Effective date">{item.effectiveDateIso.slice(0, 10)}</td>
                    <td data-label="Limits" className="cell-num">
                      {LISTING_FIELDS.map((field) => ruleMap.get(field) ?? "—").join(" / ")}
                    </td>
                    <td data-label="Source citation" className="cell-title">
                      <span>{item.source}</span>
                      {item.sourceUrl ? (
                        <div className="muted-meta" style={{ wordBreak: "break-all" }}>
                          Ref URL (not fetched): <code>{item.sourceUrl}</code>
                        </div>
                      ) : null}
                    </td>
                    <td data-label="Action">
                      {item.status === "approved" ? (
                        <span className="muted-meta">Active</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={approvingId === item.id}
                          onClick={() => handleApprove(item.id, item.version)}
                        >
                          {approvingId === item.id ? "Approving..." : "Approve version"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" aria-labelledby="new-limit-heading">
        <h2 id="new-limit-heading" className="section-title">
          Create new draft limit set
        </h2>
        <p className="muted-copy" style={{ marginBottom: 16 }}>
          Enter exact client-approved field limits. Newly created versions start as{" "}
          <strong>Draft</strong> until you approve them.
        </p>

        <form onSubmit={handleCreate} className="stack-md" noValidate>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="ls-version" className="field-label">
                Version label
              </label>
              <input
                id="ls-version"
                className="input"
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="e.g. SYNTH-2026.2"
                required
                disabled={submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="ls-date" className="field-label">
                Effective date (YYYY-MM-DD)
              </label>
              <input
                id="ls-date"
                className="input"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="ls-source" className="field-label">
                Source citation
              </label>
              <input
                id="ls-source"
                className="input"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Client-approved spec sheet reference"
                required
                disabled={submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="ls-rule" className="field-label">
                Counting rule (LC-01)
              </label>
              <select
                id="ls-rule"
                className="select"
                value={countingRule}
                onChange={(e) => setCountingRule(e.target.value as CountingRule)}
                disabled={submitting}
              >
                <option value="code_points">Unicode code points (after NFC)</option>
                <option value="utf8_bytes">UTF-8 bytes (after NFC)</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="ls-url" className="field-label">
              Optional reference URL (https:// — display only, never fetched)
            </label>
            <input
              id="ls-url"
              className="input"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://example.invalid/client-approved-spec"
              disabled={submitting}
            />
          </div>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Field limits (positive integers)</legend>
            <div className="grid-3" style={{ marginTop: 8 }}>
              {LISTING_FIELDS.map((field) => (
                <div key={field} className="field">
                  <label htmlFor={`ls-rule-${field}`} className="field-label">
                    {FIELD_LABELS[field]}
                  </label>
                  <input
                    id={`ls-rule-${field}`}
                    className="input"
                    type="number"
                    min={1}
                    max={5000}
                    step={1}
                    value={rules[field]}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        [field]: e.target.value,
                      }))
                    }
                    required
                    disabled={submitting}
                  />
                </div>
              ))}
            </div>
          </fieldset>

          <div className="action-row">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving draft..." : "Save draft limit set"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
