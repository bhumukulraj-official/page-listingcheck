import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { evaluateFieldLimits } from "@/lib/counting/engine";
import {
  buildChecklist,
  serializeChecklistCsv,
  serializeChecklistJson,
} from "@/lib/export/formatter";
import { evaluateKeywords } from "@/lib/matching/engine";

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? 0;
}

describe("Stage 57 performance smoke & anti-ReDoS linear-time budget", () => {
  it("counts 12,000-char listing and matches 200 adversarial keywords in < 50ms p95", () => {
    const adversarialText = `${"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa! ".repeat(60)}stainless steel vacuum flask`;
    const bullets = Array.from(
      { length: 5 },
      (_, i) => `${"insulated bpa-free bottle ".repeat(75)}bullet${i}`,
    );
    const rules = [
      { field: "title", limitValue: 200 },
      { field: "bullet_1", limitValue: 250 },
      { field: "bullet_2", limitValue: 250 },
      { field: "bullet_3", limitValue: 250 },
      { field: "bullet_4", limitValue: 250 },
      { field: "bullet_5", limitValue: 250 },
    ];
    const keywords = Array.from({ length: 200 }, (_, i) => {
      if (i % 4 === 0) return { id: `k${i}`, value: `(${"a+".repeat(6)})+$${i}` };
      if (i % 4 === 1) return { id: `k${i}`, value: i === 1 ? "stainless steel" : `steel-${i}` };
      if (i % 4 === 2) return { id: `k${i}`, value: `keyword-${i}.*+?^[]` };
      return { id: `k${i}`, value: i === 3 ? "bpa-free bottle" : `insulated-${i}` };
    });

    // JIT warm-up so the p95 budget measures steady-state cost, not first-call compilation.
    for (let iter = 0; iter < 10; iter += 1) {
      evaluateFieldLimits({ title: adversarialText, bullets }, rules, "code_points");
      evaluateKeywords({ title: adversarialText, bullets }, keywords, "en-US");
    }

    const durationsMs: number[] = [];
    for (let iter = 0; iter < 50; iter += 1) {
      const start = performance.now();
      const fields = evaluateFieldLimits({ title: adversarialText, bullets }, rules, "code_points");
      const kws = evaluateKeywords({ title: adversarialText, bullets }, keywords, "en-US");
      const elapsed = performance.now() - start;
      durationsMs.push(elapsed);
      expect(fields).toHaveLength(6);
      expect(kws).toHaveLength(200);
    }

    const p95 = percentile(durationsMs, 95);
    expect(p95).toBeLessThan(50);

    // Export serialization budget on 200 keywords
    const fieldResults = evaluateFieldLimits(
      { title: adversarialText, bullets },
      rules,
      "code_points",
    );
    const keywordResults = evaluateKeywords({ title: adversarialText, bullets }, keywords, "en-US");
    const checklist = buildChecklist({
      exportNumber: "EXP-2026-0001",
      exportId: "perf_smoke_001",
      listingId: "chk_perf_001",
      checkRunId: "run_perf_001",
      listingVersion: 1,
      asinLabel: "SYNTH99999",
      titleSnapshot: adversarialText,
      bulletsSnapshot: bullets,
      limitSetVersion: "SYNTH-2026.1",
      limitSource: "Synthetic",
      limitSourceUrl: null,
      limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
      countingRule: "code_points",
      keywordLocale: "en-US",
      exportedAt: new Date("2026-12-04T12:00:00.000Z"),
      fieldResults,
      keywordResults,
    });

    const serDurations: number[] = [];
    for (let iter = 0; iter < 25; iter += 1) {
      const start = performance.now();
      const csv = serializeChecklistCsv(checklist);
      const json = serializeChecklistJson(checklist);
      serDurations.push(performance.now() - start);
      expect(csv.byteLength).toBeGreaterThan(5000);
      expect(json.byteLength).toBeGreaterThan(5000);
    }
    expect(percentile(serDurations, 95)).toBeLessThan(20);
  });
});
