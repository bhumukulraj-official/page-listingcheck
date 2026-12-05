import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/listings",
}));

import { ListingForm } from "@/components/ListingForm";
import { ListingWorkspace, type SerializedListingWorkspace } from "@/components/ListingWorkspace";
import { LoginForm } from "@/components/LoginForm";
import NotFoundPage from "@/app/not-found";
import RootLoading from "@/app/loading";

const BASE_LISTING: SerializedListingWorkspace = {
  id: "chk_ui_001",
  title: "Synthetic Water Bottle 750ml",
  bullets: ["Bullet one", "Bullet two", "", "Bullet four", "Bullet five"],
  keywords: [
    { id: "kw_1", value: "water bottle", normalizedValue: "water bottle" },
    { id: "kw_2", value: "titanium", normalizedValue: "titanium" },
  ],
  asinLabel: "SYNTH00001",
  status: "draft",
  version: 1,
  limitSetVersion: "SYNTH-2026.1",
  updatedAtDisplay: "2026-12-04 15:00 IST",
  checkRuns: [],
  exportBatches: [],
};

const FORBIDDEN_CLAIMS =
  /\b(approved by amazon|guaranteed ranking|seo score|amazon certified|will rank)\b/i;

describe("Stage 38 UI states, copy fidelity, and semantic accessibility", () => {
  it("LoginForm renders labelled inputs, paste hint, and zero public signup links", () => {
    const html = renderToStaticMarkup(<LoginForm />);
    expect(html).toContain('for="operator-email"');
    expect(html).toContain('for="operator-password"');
    expect(html).toContain("Paste and password managers are enabled");
    expect(html.toLowerCase()).not.toContain("sign up");
    expect(html.toLowerCase()).not.toContain("create account");
  });

  it("ListingForm renders title, exact 5 labelled bullet slots, keywords, and optional ASIN label", () => {
    const html = renderToStaticMarkup(
      <ListingForm mode="create" csrfToken="csrf_test" limitGuidance={null} />,
    );
    expect(html).toContain('for="field-title"');
    for (let i = 1; i <= 5; i += 1) {
      expect(html).toContain(`for="field-bullet_${i}"`);
    }
    expect(html).not.toContain("field-bullet_6");
    expect(html).toContain('for="field-keywords"');
    expect(html).toContain('for="field-asinLabel"');
    expect(html).toContain("never looked up against Amazon");
    expect(html).not.toMatch(FORBIDDEN_CLAIMS);
  });

  it("ListingWorkspace shows config blocker when no approved LimitSet exists and hides export buttons on draft", () => {
    const html = renderToStaticMarkup(
      <ListingWorkspace csrfToken="csrf_test" listing={BASE_LISTING} limitGuidance={null} />,
    );
    expect(html).toContain("Configuration blocker: no approved limit set");
    expect(html).toContain("Not checked yet");
    expect(html).not.toContain("Export CSV");
    expect(html).not.toContain("Export JSON");
    expect(html).toContain("No exports generated for this listing yet");
  });

  it("ListingWorkspace renders 'Keyword not found', over-limit text, re-check banner, export history, and safe disclaimer", () => {
    const checkedListing: SerializedListingWorkspace = {
      ...BASE_LISTING,
      status: "reviewed",
      checkRuns: [
        {
          id: "run_ui_1",
          listingVersion: 1,
          limitSetVersion: "SYNTH-2026.1",
          limitSource: "Synthetic Client Spec",
          limitEffectiveDateIso: "2026-12-01T00:00:00.000Z",
          countingRule: "code_points",
          keywordLocale: "en-US",
          createdAtDisplay: "2026-12-04 15:05 IST",
          fieldResults: [
            { id: "f1", field: "title", count: 130, limitValue: 120, delta: 10, status: "over" },
            {
              id: "f2",
              field: "bullet_1",
              count: 10,
              limitValue: 200,
              delta: -190,
              status: "pass",
            },
            {
              id: "f3",
              field: "bullet_2",
              count: 10,
              limitValue: 200,
              delta: -190,
              status: "pass",
            },
            { id: "f4", field: "bullet_3", count: 0, limitValue: 200, delta: -200, status: "pass" },
            {
              id: "f5",
              field: "bullet_4",
              count: 11,
              limitValue: 200,
              delta: -189,
              status: "pass",
            },
            {
              id: "f6",
              field: "bullet_5",
              count: 11,
              limitValue: 200,
              delta: -189,
              status: "pass",
            },
          ],
          keywordResults: [
            {
              id: "k1",
              keywordValue: "water bottle",
              normalizedValue: "water bottle",
              status: "present",
              matchedField: "title",
              matchedFields: ["title"],
              perFieldCounts: { title: 1 },
              matchCount: 1,
            },
            {
              id: "k2",
              keywordValue: "titanium",
              normalizedValue: "titanium",
              status: "missing",
              matchedField: null,
              matchedFields: [],
              perFieldCounts: {},
              matchCount: 0,
            },
          ],
        },
      ],
      exportBatches: [
        {
          id: "exp_ui_fail",
          checkRunId: "run_ui_1",
          limitSetVersion: "SYNTH-2026.1",
          exportId: "idem_1",
          exportNumber: "EXP-2026-0001",
          format: "csv",
          status: "failed",
          checksumSha256: null,
          byteLength: null,
          errorCode: "STORAGE_WRITE_FAILED",
          createdAtDisplay: "2026-12-04 15:06 IST",
        },
      ],
    };

    const html = renderToStaticMarkup(
      <ListingWorkspace
        csrfToken="csrf_test"
        listing={checkedListing}
        limitGuidance={{
          version: "SYNTH-2026.2",
          source: "Newer Synthetic Snapshot",
          countingRule: "code_points",
          rules: {
            title: 120,
            bullet_1: 200,
            bullet_2: 200,
            bullet_3: 200,
            bullet_4: 200,
            bullet_5: 200,
          },
        }}
      />,
    );

    expect(html).toContain("Re-check required");
    expect(html).toContain("Over limit by +10");
    expect(html).toContain("OK — within limit");
    expect(html).toContain("Keyword not found");
    expect(html).toContain("Export CSV");
    expect(html).toContain("Export JSON");
    expect(html).toContain("Failed (retryable)");
    expect(html).toContain("Retry");
    expect(html).toContain("does not verify Amazon compliance");
    expect(html).not.toMatch(FORBIDDEN_CLAIMS);
  });

  it("renders accessible loading and 404 states with landmarks", () => {
    const loadingHtml = renderToStaticMarkup(<RootLoading />);
    expect(loadingHtml).toContain('aria-busy="true"');
    expect(loadingHtml).toContain('role="status"');

    const notFoundHtml = renderToStaticMarkup(<NotFoundPage />);
    expect(notFoundHtml).toContain("<main");
    expect(notFoundHtml).toContain("Page not found");
  });
});
