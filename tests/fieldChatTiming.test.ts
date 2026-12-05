import { describe, it, expect } from "vitest";
import {
  buildDefaultProfileForUser,
  buildExactFinancialLedger,
  computeDaySummary,
  computeOperationTiming,
  DEFAULT_OPERATOR_PROFILE,
  DEFAULT_TIME_ZONE,
  formatColombiaFullDate,
  formatFullDateEs,
  getLocalDateStr,
  getLocalTimeLabel,
  getPreviousDateStr,
  isValidTimeZone,
  resolveEffectiveTimeZone,
  sanitizeDateStr,
  sanitizeInheritedLegacyProfile,
} from "@/lib/fieldChatTypes";
import {
  ABBIE_COLLECTIONS,
  ABBIE_HISTORICAL_TARIFFS,
  ABBIE_MODEL_RECIPES,
  formatCatalogContextForPrompt,
  formatRecipesSummaryText,
  mergeModelRecipes,
} from "@/lib/abbieCatalog";

describe("Field Notebook IA — Timing, Lunch SAM, Exact Ledger & ABBIE Recipes", () => {
  it("computes exact duration, SAM (min/ud), and units/hour from start->end timestamps", () => {
    // Caso real de planta: 14:26 -> 15:49 (83 min, fuera del almuerzo) para 26 pretinas
    const t = computeOperationTiming(
      "2026-12-01T14:26:00-05:00",
      "2026-12-01T15:49:00-05:00",
      26,
      DEFAULT_OPERATOR_PROFILE
    );
    expect(t.durationMinutes).toBe(83);
    expect(t.minutesPerUnit).toBe(3.19);
    expect(t.unitsPerHour).toBe(18.8);
    expect(t.lunchDeductedMinutes).toBe(0);
  });

  it("automatically deducts lunch break (12:00-13:30) when sewing crosses midday", () => {
    // 11:30 -> 14:00 = 150 min reloj - 90 min almuerzo = 60 min reales para 24 uds = 2.5 min/ud
    const t = computeOperationTiming(
      "2026-12-02T11:30:00-05:00",
      "2026-12-02T14:00:00-05:00",
      24,
      { lunchStart: "12:00", lunchEnd: "13:30" }
    );
    expect(t.lunchDeductedMinutes).toBe(90);
    expect(t.durationMinutes).toBe(60);
    expect(t.minutesPerUnit).toBe(2.5);
    expect(t.unitsPerHour).toBe(24);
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

  it("computes yesterday date, validates YYYY-MM-DD strictly, and formats exact Spanish weekday", () => {
    expect(getPreviousDateStr("2026-12-01")).toBe("2026-11-30");
    expect(sanitizeDateStr("2026-11-30", "2026-12-01")).toBe("2026-11-30");
    expect(sanitizeDateStr("ayer", "2026-12-01")).toBe("2026-12-01");
    expect(formatColombiaFullDate("2026-12-05")).toBe("sábado, 5 de diciembre de 2026");
    expect(formatColombiaFullDate("2026-12-04")).toBe("viernes, 4 de diciembre de 2026");
    expect(formatColombiaFullDate("2026-12-06")).toBe("domingo, 6 de diciembre de 2026");
  });

  it("calculates exact Antonella ($84.500) + Meilin ($55.200) = $139.700 ledger with zero drift", () => {
    const antonella = ABBIE_MODEL_RECIPES.find((r) => r.modelKey === "ANTONELLA")!;
    const meilin = ABBIE_MODEL_RECIPES.find((r) => r.modelKey === "MEILIN")!;

    expect(antonella.operations.reduce((a, o) => a + o.rateCop, 0)).toBe(3250);
    expect(meilin.operations.reduce((a, o) => a + o.rateCop, 0)).toBe(2300);
    // Garantizar cero cruce entre Meilin y Antonella
    expect(meilin.operations.some((o) => o.operationName.includes("FALSOS"))).toBe(false);
    expect(antonella.operations.some((o) => o.operationName === "POSTURA DE PRETINA")).toBe(false);

    const ops = [
      ...antonella.operations.map((o, idx) => ({
        id: `a_${idx}`,
        lotId: "l_ant",
        lotName: "ANTONELLA CREPE 20 NOV",
        processName: o.operationName,
        machine: "Fileteadora",
        units: 26,
        rateCop: o.rateCop,
        totalCop: o.rateCop * 26,
        date: "2026-12-01",
        timeLabel: "16:00",
      })),
      ...meilin.operations.map((o, idx) => ({
        id: `m_${idx}`,
        lotId: "l_mei",
        lotName: "MEILIN 26 NOV",
        processName: o.operationName,
        machine: "Fileteadora",
        units: 24,
        rateCop: o.rateCop,
        totalCop: o.rateCop * 24,
        date: "2026-12-01",
        timeLabel: "16:00",
      })),
    ];

    const ledger = buildExactFinancialLedger(ops);
    expect(ledger.grandTotalCop).toBe(139700);
    expect(ledger.byDate[0].totalCop).toBe(139700);
    expect(ledger.byDate[0].byLot.find((x) => x.lotName.includes("ANTONELLA"))?.subtotalCop).toBe(84500);
    expect(ledger.byDate[0].byLot.find((x) => x.lotName.includes("MEILIN"))?.subtotalCop).toBe(55200);
  });

  it("separates today vs yesterday totals and includes customRecipes in AI prompt context", () => {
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
        ],
      },
      "2026-12-01"
    );

    expect(summaryToday.totalEarnedCop).toBe(14300);
    expect(ABBIE_COLLECTIONS.length).toBeGreaterThanOrEqual(100);
    expect(ABBIE_HISTORICAL_TARIFFS.length).toBe(19);
    expect(ABBIE_MODEL_RECIPES.length).toBe(9);

    const block = formatCatalogContextForPrompt({
      dbGarments: [],
      customRecipes: [
        {
          modelKey: "PAULINA",
          displayName: "PAULINA BENGALINGA 1 DIC",
          fabric: "Bengalina",
          machine: "Fileteadora",
          verifiedSource: "user_custom",
          operations: [{ operationName: "FILETE PANTALON PAULINA", part: "pantalón", rateCop: 1100 }],
        },
      ],
    });
    expect(block).toContain("PAULINA BENGALINGA 1 DIC");
    expect(block).toContain("TOTAL CONJUNTO: $3250/ud");
    expect(block).toContain("TOTAL CONJUNTO: $2300/ud");
  });

  it("merges built-in ABBIE set prices with personal custom recipes and ranks descending", () => {
    const baseMerged = mergeModelRecipes();
    expect(baseMerged[0].modelKey).toBe("ANTONELLA");
    expect(baseMerged[0].totalSetCop).toBe(3250);
    expect(baseMerged[0].partTotals).toEqual([
      { part: "blusa", subtotalCop: 1450, opCount: 3 },
      { part: "pantalón", subtotalCop: 1800, opCount: 2 },
    ]);
    expect(baseMerged.find((r) => r.modelKey === "FRANCIA")?.totalSetCop).toBe(3100);
    expect(baseMerged.find((r) => r.modelKey === "MAYA")?.totalSetCop).toBe(1500);

    // Personal override on ALLEGRA + brand-new PAULINA
    const withPersonal = mergeModelRecipes([
      {
        modelKey: "ALLEGRA",
        displayName: "ALLEGRA COMPLETO PERSONAL",
        fabric: "Burda",
        machine: "Fileteadora",
        verifiedSource: "user_custom",
        operations: [
          { operationName: "FILETE CAMISA", part: "camisa", rateCop: 1000 },
          { operationName: "FILETE PANTALON", part: "pantalón", rateCop: 1300 },
        ],
      },
      {
        modelKey: "PAULINA",
        displayName: "PAULINA BENGALINA",
        fabric: "Bengalina",
        machine: "Fileteadora",
        verifiedSource: "user_custom",
        operations: [
          { operationName: "BLUSA PAULINA", part: "blusa", rateCop: 1500 },
          { operationName: "PANTALON PAULINA", part: "pantalón", rateCop: 2000 },
        ],
      },
    ]);

    expect(withPersonal[0].modelKey).toBe("PAULINA");
    expect(withPersonal[0].totalSetCop).toBe(3500);
    expect(withPersonal.find((r) => r.modelKey === "ALLEGRA")?.totalSetCop).toBe(2300);

    const summaryTxt = formatRecipesSummaryText(
      [
        {
          modelKey: "PAULINA",
          displayName: "PAULINA BENGALINA",
          fabric: "Bengalina",
          machine: "Fileteadora",
          verifiedSource: "user_custom",
          operations: [{ operationName: "CONJUNTO PAULINA", part: "conjunto", rateCop: 3500 }],
        },
      ],
      "Fileteadora"
    );
    expect(summaryTxt).toContain("PAULINA BENGALINA");
    expect(summaryTxt).toContain("MAYA");
  });

  it("isolates individual operator identity and excludes ABBIE catalog for non-ABBIE users", () => {
    // 1. Neutral defaults never leak Wily/Beatriz
    expect(DEFAULT_OPERATOR_PROFILE.operatorName).toBe("Operario");
    expect(DEFAULT_OPERATOR_PROFILE.assistantName).toBe("CoreTextil IA");

    const andreinaProfile = buildDefaultProfileForUser("Andreína Pérez");
    expect(andreinaProfile.operatorName).toBe("Andreína");
    expect(andreinaProfile.assistantName).toBe("CoreTextil IA");

    // 2. Auto-heals another user's session that inherited old hardcoded Wily/Beatriz defaults
    const healed = sanitizeInheritedLegacyProfile({
      profile: {
        operatorName: "Wily",
        assistantName: "Beatriz",
        morningStart: "07:30",
        lunchStart: "12:00",
        lunchEnd: "13:30",
        afternoonEnd: "18:00",
      },
      accountFullName: "Andreína Pérez",
      allowLegacyOwnerDefaults: false,
      hasUserOperations: false,
    });
    expect(healed.operatorName).toBe("Andreína");
    expect(healed.assistantName).toBe("CoreTextil IA");
    expect(healed.morningStart).toBe("08:00");
    expect(healed.afternoonEnd).toBe("17:00");

    // 3. Preserves Wily's personal profile intact when superadmin / owner
    const ownerKept = sanitizeInheritedLegacyProfile({
      profile: {
        operatorName: "Wily",
        assistantName: "Beatriz",
        morningStart: "07:30",
        lunchStart: "12:00",
        lunchEnd: "13:30",
        afternoonEnd: "18:00",
      },
      accountFullName: "Wily",
      allowLegacyOwnerDefaults: true,
      hasUserOperations: true,
    });
    expect(ownerKept.operatorName).toBe("Wily");
    expect(ownerKept.assistantName).toBe("Beatriz");
    expect(ownerKept.morningStart).toBe("07:30");

    // 4. Non-ABBIE users get zero ABBIE models/collections in prompt or recipe list
    const privatePrompt = formatCatalogContextForPrompt({
      dbGarments: [],
      customRecipes: [],
      includeAbbieCatalog: false,
    });
    expect(privatePrompt).not.toContain("ABBIE");
    expect(privatePrompt).not.toContain("ANTONELLA");
    expect(privatePrompt).not.toContain("MEILIN");
    expect(mergeModelRecipes([], [])).toHaveLength(0);
  });

  it("resolves exact local date, Spanish weekday, and HH:mm across LATAM timezones (Colombia, Venezuela, Uruguay, México)", () => {
    // Instante UTC crítico de cambio de medianoche: 2026-12-06T03:30:00Z
    // - Uruguay (UTC-3):   2026-12-06 00:30 (domingo)
    // - Venezuela (UTC-4): 2026-12-05 23:30 (sábado)
    // - Colombia (UTC-5):  2026-12-05 22:30 (sábado)
    // - México (UTC-6):    2026-12-05 21:30 (sábado)
    const utcInstant = new Date("2026-12-06T03:30:00.000Z");

    const uyDate = getLocalDateStr(utcInstant, "America/Montevideo");
    expect(uyDate).toBe("2026-12-06");
    expect(getLocalTimeLabel(utcInstant, "America/Montevideo")).toBe("00:30");
    expect(formatFullDateEs(uyDate)).toBe("domingo, 6 de diciembre de 2026");

    const veDate = getLocalDateStr(utcInstant, "America/Caracas");
    expect(veDate).toBe("2026-12-05");
    expect(getLocalTimeLabel(utcInstant, "America/Caracas")).toBe("23:30");
    expect(formatFullDateEs(veDate)).toBe("sábado, 5 de diciembre de 2026");

    const coDate = getLocalDateStr(utcInstant, "America/Bogota");
    expect(coDate).toBe("2026-12-05");
    expect(getLocalTimeLabel(utcInstant, "America/Bogota")).toBe("22:30");
    expect(formatFullDateEs(coDate)).toBe("sábado, 5 de diciembre de 2026");

    const mxDate = getLocalDateStr(utcInstant, "America/Mexico_City");
    expect(mxDate).toBe("2026-12-05");
    expect(getLocalTimeLabel(utcInstant, "America/Mexico_City")).toBe("21:30");
  });

  it("deducts lunch accurately in Uruguay and Venezuela timezones and enforces 3-layer TZ priority", () => {
    // Uruguay (UTC-3): 11:30 -> 14:00 local = 150 min - 90 min almuerzo (12:00-13:30) = 60 min netos
    const uyTiming = computeOperationTiming(
      "2026-12-05T11:30:00-03:00",
      "2026-12-05T14:00:00-03:00",
      24,
      { lunchStart: "12:00", lunchEnd: "13:30", timeZone: "America/Montevideo" }
    );
    expect(uyTiming.lunchDeductedMinutes).toBe(90);
    expect(uyTiming.durationMinutes).toBe(60);
    expect(uyTiming.minutesPerUnit).toBe(2.5);

    // Venezuela (UTC-4): 11:30 -> 14:00 local = 150 min - 60 min almuerzo (12:00-13:00) = 90 min netos
    const veTiming = computeOperationTiming(
      "2026-12-05T11:30:00-04:00",
      "2026-12-05T14:00:00-04:00",
      30,
      { lunchStart: "12:00", lunchEnd: "13:00", timeZone: "America/Caracas" }
    );
    expect(veTiming.lunchDeductedMinutes).toBe(60);
    expect(veTiming.durationMinutes).toBe(90);
    expect(veTiming.minutesPerUnit).toBe(3);

    // Validación y prioridad de zona: perfil manual > dispositivo > fallback Colombia
    expect(isValidTimeZone("America/Montevideo")).toBe(true);
    expect(isValidTimeZone("America/Caracas")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);

    expect(resolveEffectiveTimeZone("America/Montevideo", "America/Caracas")).toBe("America/Montevideo");
    expect(resolveEffectiveTimeZone(undefined, "America/Caracas")).toBe("America/Caracas");
    expect(resolveEffectiveTimeZone("Invalid/Zone", "Also/Invalid")).toBe(DEFAULT_TIME_ZONE);

    // sanitizeInheritedLegacyProfile preserva zona horaria válida y descarta inválida
    const keptTz = sanitizeInheritedLegacyProfile({
      profile: { operatorName: "Sofía", assistantName: "CoreTextil IA", timeZone: "America/Montevideo" },
      accountFullName: "Sofía Techera",
    });
    expect(keptTz.timeZone).toBe("America/Montevideo");

    const badTz = sanitizeInheritedLegacyProfile({
      profile: { operatorName: "Sofía", assistantName: "CoreTextil IA", timeZone: "Not/A_Zone" },
      accountFullName: "Sofía Techera",
    });
    expect(badTz.timeZone).toBeUndefined();
  });
});
