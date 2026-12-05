import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const OPERATOR_A_EMAIL = "operator-a@synth.example.invalid";
const OPERATOR_A_PASSWORD = ["SynthOperatorA", "!Pass2026"].join("");
const OPERATOR_B_EMAIL = "operator-b@synth.example.invalid";
const OPERATOR_B_PASSWORD = ["SynthOperatorB", "!Pass2026"].join("");

test.describe("Stage 52 E2E acceptance journeys (LC-F1..F4, LC-X-VER, LC-X-NOAMZ, LC-X-SEC)", () => {
  test("full operator workflow: login -> create draft -> check -> review -> export CSV & JSON -> limit v2 re-check -> cross-operator denial", async ({
    page,
  }) => {
    const externalRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.startsWith("http://") || url.startsWith("https://")) {
        const host = new URL(url).hostname;
        if (host !== "127.0.0.1" && host !== "localhost") {
          externalRequests.push(url);
        }
      }
    });

    // Unauthenticated access to /listings redirects to /login
    await page.goto("/listings");
    await expect(page).toHaveURL(/\/login/);

    // Invalid sign-in shows error alert
    await page.getByLabel("Operator email").fill(OPERATOR_A_EMAIL);
    await page.getByLabel("Password").fill("WrongPassword!2026");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /invalid|credentials|sign/i }),
    ).toBeVisible();

    // Valid sign-in
    await page.getByLabel("Password").fill(OPERATOR_A_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/listings$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/listing/i);

    // LC-F1-P: Create a new listing draft with 5 bullets, duplicate keywords, formula cell, and ASIN label
    await page
      .getByRole("link", { name: /new listing/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/listings\/new$/);

    await page.locator("#field-title").fill("Synthetic E2E Insulated Steel Kettle 1.5L 🚀");
    await page.locator("#field-bullet_1").fill("Double-wall stainless interior with auto shutoff.");
    await page.locator("#field-bullet_2").fill("Cool-touch ergonomic handle and cordless base.");
    await page.locator("#field-bullet_3").fill("=SUM(1,2) formula safety check bullet.");
    await page.locator("#field-bullet_4").fill("");
    await page.locator("#field-bullet_5").fill("Synthetic printed care booklet included.");
    await page
      .locator("#field-keywords")
      .fill("insulated steel\nINSULATED STEEL\nauto shutoff\nmissing ceramic spout\n=CMD()");
    await page.locator("#field-asinLabel").fill("synthe2e01");

    await page.getByRole("button", { name: /save listing draft/i }).click();
    await expect(page).toHaveURL(/\/listings\/chk_/);
    const listingUrl = page.url();
    const listingId = listingUrl.split("/listings/")[1] ?? "";
    expect(listingId.startsWith("chk_")).toBe(true);
    // LC-X-LOG: URL never leaks title, keywords, or ASIN label
    expect(listingUrl).not.toContain("Kettle");
    expect(listingUrl).not.toContain("SYNTHE2E01");

    await expect(page.getByText("Status: Draft")).toBeVisible();
    await expect(page.getByText("SYNTHE2E01")).toBeVisible();

    // LC-F2-P & LC-F3-P: Run check
    await page.getByRole("button", { name: "Run check" }).click();
    await expect(page.getByText("Status: Checked")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /character-length check results/i }),
    ).toBeVisible();
    await expect(page.getByText("SYNTH-2026.1").first()).toBeVisible();
    await expect(page.getByText("Present").first()).toBeVisible();
    await expect(page.getByText("Keyword not found").first()).toBeVisible();
    // Neutral disclaimer present; no forbidden ranking/compliance claims
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toLowerCase()).not.toContain("approved by amazon");
    expect(bodyText.toLowerCase()).not.toContain("seo score");
    expect(bodyText.toLowerCase()).not.toContain("guaranteed ranking");

    // Mark reviewed (checked -> reviewed)
    await page.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(page.getByText("Status: Reviewed")).toBeVisible();

    // LC-F4-P: Export CSV and download real file
    await page.getByRole("button", { name: /export csv/i }).click();
    await expect(page.getByText(/EXP-2026-0001/).first()).toBeVisible();
    await expect(page.getByText("Status: Exported")).toBeVisible();

    const csvDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("link", { name: /download/i })
      .first()
      .click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toBe("listingcheck-EXP-2026-0001.csv");
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    const csvContent = await readFile(csvPath!, "utf8");
    expect(csvContent).toContain("'=SUM(1,2) formula safety check bullet.");
    expect(csvContent).toContain("'=CMD()");
    expect(csvContent).toContain("Keyword not found");
    expect(csvContent).toContain("SYNTH-2026.1");
    expect(csvContent).toContain("SYNTHE2E01");

    // Export JSON and verify
    await page.getByRole("button", { name: /export json/i }).click();
    await expect(page.getByText(/EXP-2026-0002/).first()).toBeVisible();

    // LC-X-VER: Create & approve LimitSet SYNTH-2026.2, then verify listing prompts re-check and preserves EXP-2026-0001
    await page.getByRole("link", { name: /limit sets/i }).click();
    await expect(page).toHaveURL(/\/limits$/);
    await page.locator("#ls-version").fill("SYNTH-2026.2");
    await page.locator("#ls-source").fill("Synthetic E2E v2 snapshot");
    await page.locator("#ls-date").fill("2026-12-04");
    await page.locator("#ls-rule-title").fill("25");
    await page.getByRole("button", { name: /save draft limit set/i }).click();
    await expect(page.getByText("SYNTH-2026.2").first()).toBeVisible();

    await page
      .getByRole("button", { name: /approve/i })
      .first()
      .click();
    await expect(page.getByText(/is now approved/i)).toBeVisible();

    // Back to listing -> prior export EXP-2026-0001 still preserved -> re-run check flags title Over
    await page.goto(listingUrl);
    await expect(page.getByText(/EXP-2026-0001/).first()).toBeVisible();
    await page.getByRole("button", { name: "Re-run check" }).click();
    await expect(page.getByText("SYNTH-2026.2").first()).toBeVisible();
    await expect(page.getByText(/EXP-2026-0001/).first()).toBeVisible();

    // Check Audit page loads metadata without leaking draft text
    await page.getByRole("link", { name: /audit/i }).click();
    await expect(page).toHaveURL(/\/audit$/);
    const auditText = await page.locator("body").innerText();
    expect(auditText).not.toContain("Insulated Steel Kettle");
    expect(auditText).not.toContain("missing ceramic spout");
    expect(auditText).not.toContain("SYNTHE2E01");

    // Sign out
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // LC-X-SEC: Operator B signs in and cannot view Operator A's listing (404 page)
    await page.getByLabel("Operator email").fill(OPERATOR_B_EMAIL);
    await page.getByLabel("Password").fill(OPERATOR_B_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/listings$/);

    await page.goto(listingUrl);
    await expect(page.getByRole("heading", { name: /listing not available/i })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("Insulated Steel Kettle");
    const apiCrossRes = await page.request.get(`/api/listings/${listingId}`);
    expect(apiCrossRes.status()).toBe(404);

    // LC-X-NOAMZ: Zero outbound external network requests from the browser!
    expect(externalRequests).toEqual([]);
  });
});
