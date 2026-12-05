import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const OPERATOR_A_EMAIL = "operator-a@synth.example.invalid";
const OPERATOR_A_PASSWORD = ["SynthOperatorA", "!Pass2026"].join("");

const VIEWPORTS = [
  { name: "mobile-375", width: 375, height: 812 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

async function assertNoSeriousAxeViolations(page: import("@playwright/test").Page, route: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    blocking,
    `Blocking axe violations on ${route}: ${JSON.stringify(
      blocking.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  expect(overflow, `Horizontal overflow (${overflow}px) on ${label}`).toBeLessThanOrEqual(1);
}

test.describe("Stage 56 WCAG 2.2 AA accessibility & responsive checks", () => {
  test("passes axe-core WCAG 2.2 AA with zero critical/serious issues and keyboard skip-link", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // /login
    await page.goto("/login");
    await assertNoSeriousAxeViolations(page, "/login");

    // Sign in
    await page.getByLabel("Operator email").fill(OPERATOR_A_EMAIL);
    await page.getByLabel("Password").fill(OPERATOR_A_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/listings$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Keyboard skip link receives focus first
    await page.goto("/listings");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Tab");
    const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    expect(activeText.toLowerCase()).toContain("skip to main");

    const routes = [
      "/listings",
      "/listings/new",
      "/listings/chk_synth_alpha_0001",
      "/limits",
      "/audit",
    ];
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await assertNoSeriousAxeViolations(page, route);
    }
  });

  test("no horizontal overflow at 375px, 768px, and 1280px across key screens", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `/login@${vp.name}`);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByLabel("Operator email").fill(OPERATOR_A_EMAIL);
    await page.getByLabel("Password").fill(OPERATOR_A_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/listings$/);

    const routes = [
      "/listings",
      "/listings/new",
      "/listings/chk_synth_alpha_0001",
      "/limits",
      "/audit",
    ];
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await assertNoHorizontalOverflow(page, `${route}@${vp.name}`);
      }
    }
  });
});
