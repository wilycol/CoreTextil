// Catálogo de colecciones externas (ej. ABBIE) y tarifas históricas verificadas
// del operario. Se inyecta junto con los modelos reales de Supabase (garments +
// garment_operations) en el contexto del Cuaderno de Campo IA.

export interface AbbieCollectionItem {
  name: string;
  launchDate: string; // YYYY-MM-DD o fecha de lanzamiento en taller
  referenceCode?: string;
  garmentPieces?: string; // ej. "Pantalón + Blusa", "Conjunto", "Enterizo"
  fabricHints?: string;
  notes?: string;
}

export interface AbbieHistoricalTariff {
  collectionName: string; // Nombre de la colección/conjunto o "General"
  operationName: string; // ej. "Filetear pretina", "Unir tiros", "Cerrar costados"
  machine: string; // ej. "Fileteadora"
  rateCop: number; // Tarifa real pagada en COP
  lastSeenDate?: string; // Última fecha registrada en historial
  source?: "abbie_history" | "coretextil_db";
}

export interface DbGarmentCatalogEntry {
  referenceCode: string;
  name: string;
  createdAt?: string;
  operations: Array<{
    operationName: string;
    machineType: string;
    baseRateCop: number;
  }>;
}

// Listas listas para poblarse con los datos reales extraídos del historial de ABBIE
// (no se inventan tarifas ni colecciones no verificadas).
export const ABBIE_COLLECTIONS: AbbieCollectionItem[] = [];

export const ABBIE_HISTORICAL_TARIFFS: AbbieHistoricalTariff[] = [];

export function formatCatalogContextForPrompt(params: {
  dbGarments: DbGarmentCatalogEntry[];
  abbieCollections?: AbbieCollectionItem[];
  abbieTariffs?: AbbieHistoricalTariff[];
}): string {
  const collections = params.abbieCollections ?? ABBIE_COLLECTIONS;
  const tariffs = params.abbieTariffs ?? ABBIE_HISTORICAL_TARIFFS;
  const dbGarments = params.dbGarments ?? [];

  if (dbGarments.length === 0 && collections.length === 0 && tariffs.length === 0) {
    return "CATÁLOGO DE COLECCIONES Y TARIFAS HISTÓRICAS:\n- Aún no hay colecciones ni tarifas históricas cargadas para este operario. Si el operario no menciona la tarifa, déjala en null (NO inventes precios).";
  }

  const lines: string[] = ["CATÁLOGO DE COLECCIONES, MODELOS Y TARIFAS DE REFERENCIA VERIFICADAS:"];

  if (collections.length > 0) {
    lines.push("1) Colecciones ABBIE registradas:");
    for (const c of collections.slice(0, 80)) {
      const parts = [
        c.name,
        c.launchDate ? `lanzamiento ${c.launchDate}` : "",
        c.garmentPieces ? `prendas: ${c.garmentPieces}` : "",
        c.fabricHints ? `tela: ${c.fabricHints}` : "",
      ].filter(Boolean);
      lines.push(`   - ${parts.join(" · ")}`);
    }
  }

  if (tariffs.length > 0) {
    lines.push("2) Tarifas históricas verificadas por operación (Historial ABBIE):");
    for (const t of tariffs.slice(0, 120)) {
      lines.push(
        `   - [${t.collectionName}] ${t.operationName} (${t.machine}): $${t.rateCop} COP${
          t.lastSeenDate ? ` (ref. ${t.lastSeenDate})` : ""
        }`
      );
    }
  }

  if (dbGarments.length > 0) {
    lines.push("3) Modelos y operaciones registradas en CoreTextil:");
    for (const g of dbGarments.slice(0, 40)) {
      const opsText =
        g.operations.length > 0
          ? g.operations
              .slice(0, 15)
              .map((o) => `${o.operationName} (${o.machineType}): $${Math.round(o.baseRateCop)} COP`)
              .join("; ")
          : "sin operaciones cargadas";
      lines.push(`   - ${g.name} [${g.referenceCode}] → ${opsText}`);
    }
  }

  return lines.join("\n");
}
