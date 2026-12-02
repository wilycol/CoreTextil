import { describe, it, expect } from "vitest";
import {
  computeDaySummary,
  computeOperationTiming,
  getPreviousDateStr,
  sanitizeDateStr,
} from "@/lib/fieldChatTypes";
import {
  ABBIE_COLLECTIONS,
  ABBIE_HISTORICAL_TARIFFS,
  formatCatalogContextForPrompt,
} from "@/lib/abbieCatalog";

describe("Field Notebook IA — Timing, Retroactive Dates & ABBIE Catalog", () => {
  it("computes exact duration, SAM (min/ud), and units/hour from start->end timestamps", () => {
    // Caso real de planta hoy: 14:26 -> 15:49 (83 min) para 26 pretinas
    const t = computeOperationTiming(
      "2026-12-01T14:26:00-05:00",
      "2026-12-01T15:49:00-05:00",
      26
    );
    expect(t.durationMinutes).toBe(83);
    expect(t.minutesPerUnit).toBe(3.19);
    expect(t.unitsPerHour).toBe(18.8);
  });

  it("ignores invalid or stale (>16h) timers cleanly", () => {
    const stale = computeOperationTiming(
      "2026-11-30T08:00:00-05:00",
      "2026-12-01T14:00:00-05:00",
      24
    );
    expect(stale.durationMinutes).toBeNull();
    expect(stale.minutesPerUnit).toBeNull();
  });

  it("computes yesterday date and validates YYYY-MM-DD strictly", () => {
    expect(getPreviousDateStr("2026-12-01")).toBe("2026-11-30");
    expect(sanitizeDateStr("2026-11-30", "2026-12-01")).toBe("2026-11-30");
    expect(sanitizeDateStr("ayer", "2026-12-01")).toBe("2026-12-01");
  });

  it("separates today vs yesterday totals and aggregates tracked minutes accurately", () => {
    const summaryToday = computeDaySummary(
      {
        lots: [],
        novelties: [],
        operations: [
          {
            id: "op1",
            lotId: "l1",
            lotName: "ANTONELLA CREPE 20 NOV",
            processName: "PRETINA COMBINADA CON DOBLE DELANTERO",
            machine: "Fileteadora",
            units: 26,
            rateCop: 550,
            totalCop: 14300,
            date: "2026-12-01",
            timeLabel: "15:49",
            durationMinutes: 83,
            minutesPerUnit: 3.19,
          },
          {
            id: "op2",
            lotId: "l1",
            lotName: "ANTONELLA CREPE 20 NOV",
            processName: "CREPE FILETE DE CAMISA SIN MANGA Y CON INTERLON",
            machine: "Fileteadora",
            units: 26,
            rateCop: 600,
            totalCop: 15600,
            date: "2026-11-30",
            timeLabel: "17:00",
          },
        ],
      },
      "2026-12-01"
    );

    expect(summaryToday.totalEarnedCop).toBe(14300);
    expect(summaryToday.dayOps).toHaveLength(1);
    expect(summaryToday.totalTrackedMinutes).toBe(83);
    expect(summaryToday.avgMinutesPerUnit).toBe(3.19);
    expect(summaryToday.availableDates).toEqual(["2026-12-01", "2026-11-30"]);
  });

  it("includes verified ABBIE collections and 19 fileteadora tariffs in AI prompt context", () => {
    expect(ABBIE_COLLECTIONS.length).toBeGreaterThanOrEqual(100);
    expect(ABBIE_HISTORICAL_TARIFFS.length).toBe(19);
    const block = formatCatalogContextForPrompt({ dbGarments: [] });
    expect(block).toContain("POSTURA DE PRETINA: $300 COP");
    expect(block).toContain("ANTONELLA CREPE 20 NOV");
    expect(block).toContain("MEILIN 26 NOV");
  });
});
