"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { countField } from "@/lib/counting/engine";
import type { CountingRule } from "@/lib/foundations/env";
import type { FieldErrorDetail } from "@/lib/foundations/errors";
import { DEFAULT_INTAKE_BOUNDS, splitKeywordTextarea } from "@/lib/listing/schemas";

export interface LimitGuidance {
  version: string;
  source: string;
  countingRule: CountingRule;
  rules: Record<string, number>;
}

interface ListingFormProps {
  mode: "create" | "edit";
  csrfToken: string;
  listingId?: string;
  expectedVersion?: number;
  initialValues?: {
    title: string;
    bullets: [string, string, string, string, string];
    keywordsText: string;
    asinLabel: string;
  };
  limitGuidance: LimitGuidance | null;
  isPreviouslyChecked?: boolean;
  onSaved?: (payload: { listingId: string; requiresRecheck: boolean }) => void;
}

function getFieldError(errors: FieldErrorDetail[], field: string): FieldErrorDetail | undefined {
  return errors.find((entry) => entry.field === field);
}

export function ListingForm({
  mode,
  csrfToken,
  listingId,
  expectedVersion,
  initialValues,
  limitGuidance,
  isPreviouslyChecked = false,
  onSaved,
}: ListingFormProps) {
  const router = useRouter();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [bullets, setBullets] = useState<[string, string, string, string, string]>(
    initialValues?.bullets ?? ["", "", "", "", ""],
  );
  const [keywordsText, setKeywordsText] = useState(initialValues?.keywordsText ?? "");
  const [asinLabel, setAsinLabel] = useState(initialValues?.asinLabel ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrorDetail[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const countingRule: CountingRule = limitGuidance?.countingRule ?? "code_points";
  const unitLabel = countingRule === "utf8_bytes" ? "bytes" : "chars";

  function updateBullet(index: number, value: string) {
    setBullets((current) => {
      const next = [...current] as [string, string, string, string, string];
      next[index] = value;
      return next;
    });
  }

  function focusErrorSummary() {
    requestAnimationFrame(() => {
      errorSummaryRef.current?.focus();
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors([]);
    setFormError(null);
    setSubmitting(true);

    const keywords = splitKeywordTextarea(keywordsText);
    const payload = {
      title,
      bullets,
      keywords,
      asinLabel: asinLabel.trim().length > 0 ? asinLabel : null,
      ...(limitGuidance ? { limitSetVersion: limitGuidance.version } : {}),
      ...(mode === "edit" ? { expectedVersion } : {}),
    };

    try {
      const endpoint = mode === "create" ? "/api/listings" : `/api/listings/${listingId}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        details?: { fields?: FieldErrorDetail[] };
        listing?: { id: string };
        requiresRecheck?: boolean;
      } | null;

      if (!response.ok) {
        setFormError(body?.message ?? "Listing draft could not be saved. Review the errors below.");
        setFieldErrors(body?.details?.fields ?? []);
        setSubmitting(false);
        focusErrorSummary();
        return;
      }

      const savedId = body?.listing?.id ?? listingId ?? "";
      setSubmitting(false);

      if (onSaved) {
        onSaved({ listingId: savedId, requiresRecheck: Boolean(body?.requiresRecheck) });
      } else if (savedId) {
        router.push(`/listings/${savedId}`);
        router.refresh();
      }
    } catch {
      setFormError("Network error while saving draft. Nothing was lost; please retry.");
      setSubmitting(false);
      focusErrorSummary();
    }
  }

  const titleCount = countField(title, countingRule);
  const titleTarget = limitGuidance?.rules.title;
  const keywordPreviewCount = splitKeywordTextarea(keywordsText).length;

  const titleError = getFieldError(fieldErrors, "title");
  const bulletsError = getFieldError(fieldErrors, "bullets");
  const keywordsError = getFieldError(fieldErrors, "keywords");
  const asinError = getFieldError(fieldErrors, "asinLabel");

  return (
    <form onSubmit={handleSubmit} noValidate className="stack-lg">
      {isPreviouslyChecked ? (
        <div className="alert alert-info" role="note">
          Saving edits resets this listing to <strong>Draft</strong> and requires a re-check. All
          prior check runs and exports remain preserved.
        </div>
      ) : null}

      {formError ? (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          aria-labelledby="form-error-heading"
          className="alert alert-error error-summary"
        >
          <p id="form-error-heading" className="alert-title">
            {formError}
          </p>
          {fieldErrors.length > 0 ? (
            <ul className="error-list">
              {fieldErrors.map((err, idx) => (
                <li key={`${err.field}-${idx}`}>
                  <a href={`#field-${err.field}`}>{err.message}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="field">
        <div className="field-label-row">
          <label htmlFor="field-title" className="field-label">
            Title <span className="required-mark">(required)</span>
          </label>
          <span className="count-hint" aria-live="off">
            {titleCount} {unitLabel}
            {titleTarget !== undefined ? ` · target limit ${titleTarget}` : ""} (max intake{" "}
            {DEFAULT_INTAKE_BOUNDS.titleMax})
          </span>
        </div>
        <textarea
          id="field-title"
          name="title"
          rows={2}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={titleError ? "true" : undefined}
          aria-describedby={titleError ? "err-title hint-title" : "hint-title"}
          className={titleError ? "textarea input-invalid" : "textarea"}
          placeholder="Paste the Amazon product title (input is never truncated silently)"
          disabled={submitting}
        />
        <p id="hint-title" className="field-hint">
          Live count is guidance only (
          {countingRule === "utf8_bytes" ? "UTF-8 bytes" : "Unicode code points"} after NFC).
          {titleTarget !== undefined && titleCount > titleTarget
            ? ` Over target snapshot limit by ${titleCount - titleTarget} ${unitLabel}.`
            : ""}
        </p>
        {titleError ? (
          <p id="err-title" className="field-error" role="alert">
            {titleError.message}
          </p>
        ) : null}
      </div>

      <fieldset className="fieldset stack-md">
        <legend className="fieldset-legend">Five bullet points (exact 5 slots)</legend>
        <p className="field-hint">
          All five slots are preserved. Leave unused bullet slots blank (empty bullets count as 0).
        </p>
        {bulletsError ? (
          <p id="err-bullets" className="field-error" role="alert">
            {bulletsError.message}
          </p>
        ) : null}

        {bullets.map((bulletValue, index) => {
          const fieldKey = `bullet_${index + 1}`;
          const bulletErr = getFieldError(fieldErrors, fieldKey);
          const count = countField(bulletValue, countingRule);
          const target = limitGuidance?.rules[fieldKey];
          return (
            <div key={fieldKey} className="field">
              <div className="field-label-row">
                <label htmlFor={`field-${fieldKey}`} className="field-label">
                  Bullet {index + 1}
                </label>
                <span className="count-hint" aria-live="off">
                  {count} {unitLabel}
                  {target !== undefined ? ` · target limit ${target}` : ""} (max intake{" "}
                  {DEFAULT_INTAKE_BOUNDS.bulletMax})
                </span>
              </div>
              <textarea
                id={`field-${fieldKey}`}
                name={fieldKey}
                rows={2}
                value={bulletValue}
                onChange={(event) => updateBullet(index, event.target.value)}
                aria-invalid={bulletErr ? "true" : undefined}
                aria-describedby={bulletErr ? `err-${fieldKey}` : undefined}
                className={bulletErr ? "textarea input-invalid" : "textarea"}
                placeholder={`Paste Bullet ${index + 1} copy (optional)`}
                disabled={submitting}
              />
              {bulletErr ? (
                <p id={`err-${fieldKey}`} className="field-error" role="alert">
                  {bulletErr.message}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>

      <div className="field">
        <div className="field-label-row">
          <label htmlFor="field-keywords" className="field-label">
            Keywords (one per line or comma-separated)
          </label>
          <span className="count-hint" aria-live="off">
            {keywordPreviewCount} entered (max {DEFAULT_INTAKE_BOUNDS.keywordMaxCount})
          </span>
        </div>
        <textarea
          id="field-keywords"
          name="keywords"
          rows={5}
          value={keywordsText}
          onChange={(event) => setKeywordsText(event.target.value)}
          aria-invalid={keywordsError ? "true" : undefined}
          aria-describedby={keywordsError ? "err-keywords hint-keywords" : "hint-keywords"}
          className={keywordsError ? "textarea input-invalid" : "textarea"}
          placeholder={"stainless steel\nleakproof cap\nwide mouth"}
          disabled={submitting}
        />
        <p id="hint-keywords" className="field-hint">
          Literal case-insensitive matching only (no stemming, synonyms, or translation). Duplicate
          keywords are merged after normalisation.
        </p>
        {keywordsError ? (
          <p id="err-keywords" className="field-error" role="alert">
            {keywordsError.message}
          </p>
        ) : null}
      </div>

      <div className="field field-narrow">
        <label htmlFor="field-asinLabel" className="field-label">
          Optional ASIN label (label only)
        </label>
        <input
          id="field-asinLabel"
          name="asinLabel"
          type="text"
          value={asinLabel}
          onChange={(event) => setAsinLabel(event.target.value)}
          aria-invalid={asinError ? "true" : undefined}
          aria-describedby={asinError ? "err-asin hint-asin" : "hint-asin"}
          className={asinError ? "input input-invalid" : "input"}
          placeholder="SYNTH00001"
          disabled={submitting}
        />
        <p id="hint-asin" className="field-hint">
          10 uppercase letters or digits. Stored strictly as a text reference label — never looked
          up against Amazon.
        </p>
        {asinError ? (
          <p id="err-asin" className="field-error" role="alert">
            {asinError.message}
          </p>
        ) : null}
      </div>

      <div className="action-row">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting
            ? "Saving draft..."
            : mode === "create"
              ? "Save listing draft"
              : "Save changes as draft"}
        </button>
        {limitGuidance ? (
          <span className="muted-meta">
            Limit snapshot version: <code>{limitGuidance.version}</code>
          </span>
        ) : (
          <span className="muted-meta">No approved limit set configured yet.</span>
        )}
      </div>
    </form>
  );
}
