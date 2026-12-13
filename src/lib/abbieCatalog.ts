// Catálogo real de colecciones ABBIE y tarifas históricas verificadas de
// MAQUINA FILETEADORA (extraído en modo lectura del historial de WILLY 19N — actualizado el 2026-12-12).
// Se inyecta junto con los modelos reales de Supabase (garments + garment_operations)
// en el contexto del Cuaderno de Campo IA.

export interface AbbieCollectionItem {
  abbieId?: number;
  name: string;
  launchDate: string; // YYYY-MM-DD (fecha de creación/lanzamiento en ABBIE)
  status?: string;
  referenceCode?: string;
  garmentPieces?: string;
  fabricHints?: string;
  notes?: string;
}

export interface AbbieHistoricalTariff {
  collectionName: string;
  operationName: string;
  machine: string;
  rateCop: number;
  fabric?: string;
  lastSeenDate?: string;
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

export const ABBIE_WORKSHOP_PROCESSES = [
  "CORTADOR",
  "AYUDANTES DE CORTE",
  "MAQUINA FILETEADORA",
  "MAQUINA PLANA",
  "MAQUINA MULTIAGUJA",
  "MAQUINA DOBLE AGUJA",
  "MAQUINA COLLARIN",
  "TERMINACION",
  "REVISION",
] as const;

// 109 colecciones activas/abiertas + 20 recientes cerradas de ABBIE (total: 129)
export const ABBIE_COLLECTIONS: AbbieCollectionItem[] = [
  {
    "abbieId": 312,
    "name": "FRANCIA CREPE 12 DIC",
    "launchDate": "2026-12-12",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 311,
    "name": "IVANA CREPE 12 DIC",
    "launchDate": "2026-12-12",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 310,
    "name": "NATHALIA ADIDAS BURDA 10 DIC",
    "launchDate": "2026-12-12",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 309,
    "name": "PANTALON SOLO 9 DIC",
    "launchDate": "2026-12-12",
    "status": "borrador",
    "garmentPieces": "Pantalón campana básico",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 308,
    "name": "ALLEGRA 8 DIC",
    "launchDate": "2026-12-12",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 307,
    "name": "NAPOLEON 4 DIC",
    "launchDate": "2026-12-04",
    "status": "borrador",
    "fabricHints": "Bengalina"
  },
  {
    "abbieId": 306,
    "name": "PAULINA BENGALINGA 1 DIC",
    "launchDate": "2026-12-01",
    "status": "borrador",
    "fabricHints": "Bengalina"
  },
  {
    "abbieId": 305,
    "name": "MEILIN 26 NOV",
    "launchDate": "2026-11-27",
    "status": "borrador"
  },
  {
    "abbieId": 304,
    "name": "FRANCIA #1 (25NOV) Y #2 (28NOV)",
    "launchDate": "2026-11-27",
    "status": "borrador"
  },
  {
    "abbieId": 303,
    "name": "ivanna 24 nov",
    "launchDate": "2026-11-26",
    "status": "borrador"
  },
  {
    "abbieId": 302,
    "name": "MAYA UNICA RETAZOS",
    "launchDate": "2026-11-21",
    "status": "borrador"
  },
  {
    "abbieId": 301,
    "name": "NAPOLEON 21 NOVIEMBRE",
    "launchDate": "2026-11-21",
    "status": "borrador"
  },
  {
    "abbieId": 300,
    "name": "ANTONELLA CREPE 20 NOV",
    "launchDate": "2026-11-21",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 299,
    "name": "NATHALIA BURDA ADIDAS",
    "launchDate": "2026-11-21",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 298,
    "name": "FRANCIA 17 NOV",
    "launchDate": "2026-11-21",
    "status": "borrador"
  },
  {
    "abbieId": 297,
    "name": "Lupe 14 nov",
    "launchDate": "2026-11-17",
    "status": "borrador"
  },
  {
    "abbieId": 296,
    "name": "Olivia bengalina 12 nov",
    "launchDate": "2026-11-17",
    "status": "borrador",
    "fabricHints": "Bengalina"
  },
  {
    "abbieId": 295,
    "name": "MEILIN 10 NOV",
    "launchDate": "2026-11-13",
    "status": "en producción"
  },
  {
    "abbieId": 294,
    "name": "IVANA 11 NOVIEMBRE",
    "launchDate": "2026-11-13",
    "status": "borrador"
  },
  {
    "abbieId": 293,
    "name": "MAYA PLUS 9 NOVIEMBRE",
    "launchDate": "2026-11-13",
    "status": "borrador"
  },
  {
    "abbieId": 292,
    "name": "MAYA 9 NOVIEMBRE",
    "launchDate": "2026-11-13",
    "status": "borrador"
  },
  {
    "abbieId": 291,
    "name": "napoleon 6 nov",
    "launchDate": "2026-11-07",
    "status": "borrador"
  },
  {
    "abbieId": 290,
    "name": "ALLEGRA 5 NOVIEMBRE",
    "launchDate": "2026-11-07",
    "status": "borrador"
  },
  {
    "abbieId": 289,
    "name": "ADHELA 4 NOVIEMBRE",
    "launchDate": "2026-11-06",
    "status": "borrador"
  },
  {
    "abbieId": 288,
    "name": "ana 3 noviembre",
    "launchDate": "2026-11-06",
    "status": "borrador"
  },
  {
    "abbieId": 287,
    "name": "SHORT ADIDAS VALERY TALLA PLUS",
    "launchDate": "2026-10-30",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 286,
    "name": "PENELOPE 30 OCTUBRE",
    "launchDate": "2026-10-30",
    "status": "borrador"
  },
  {
    "abbieId": 285,
    "name": "SHORT ADIDAS VALERY TALLA UNICA",
    "launchDate": "2026-10-30",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 284,
    "name": "NOHELIA 28 OCTUBRE",
    "launchDate": "2026-10-30",
    "status": "borrador"
  },
  {
    "abbieId": 283,
    "name": "ADIDAS VALENTINA 26 OCTUBRE",
    "launchDate": "2026-10-30",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 282,
    "name": "IVANNA CREPE 26 OCT",
    "launchDate": "2026-10-30",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 281,
    "name": "lupe 22 oct",
    "launchDate": "2026-10-24",
    "status": "borrador"
  },
  {
    "abbieId": 280,
    "name": "melina plus 21 oct",
    "launchDate": "2026-10-24",
    "status": "borrador"
  },
  {
    "abbieId": 279,
    "name": "belinda unica 20 oct",
    "launchDate": "2026-10-24",
    "status": "borrador"
  },
  {
    "abbieId": 278,
    "name": "ALLEGRA ADIDAS 19 OCT",
    "launchDate": "2026-10-21",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 277,
    "name": "LUNA 17 OCT",
    "launchDate": "2026-10-17",
    "status": "borrador"
  },
  {
    "abbieId": 276,
    "name": "JUANA BENGALINA 16 OCT",
    "launchDate": "2026-10-16",
    "status": "borrador",
    "fabricHints": "Bengalina"
  },
  {
    "abbieId": 275,
    "name": "BELINDA PLUS 15 OCT",
    "launchDate": "2026-10-16",
    "status": "borrador"
  },
  {
    "abbieId": 274,
    "name": "ADHELA CREPE 13 OCT",
    "launchDate": "2026-10-16",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 273,
    "name": "sami 12 octubre",
    "launchDate": "2026-10-14",
    "status": "borrador"
  },
  {
    "abbieId": 272,
    "name": "maya plus 10 octubre",
    "launchDate": "2026-10-10",
    "status": "borrador"
  },
  {
    "abbieId": 271,
    "name": "ADIDAS VALETINA 9 OCT",
    "launchDate": "2026-10-09",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 270,
    "name": "ABRIL PLUS  8 OCT",
    "launchDate": "2026-10-09",
    "status": "borrador"
  },
  {
    "abbieId": 269,
    "name": "IVANA CREPE 8 OCT",
    "launchDate": "2026-10-09",
    "status": "borrador",
    "fabricHints": "Crepé"
  },
  {
    "abbieId": 268,
    "name": "ANA BURDA MANGA RANGLAN 7 OCTUBRE",
    "launchDate": "2026-10-07",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 267,
    "name": "nohelia  6 octubre",
    "launchDate": "2026-10-07",
    "status": "borrador"
  },
  {
    "abbieId": 266,
    "name": "melina plus 5 octubre",
    "launchDate": "2026-10-07",
    "status": "borrador"
  },
  {
    "abbieId": 265,
    "name": "luna 03 octubre",
    "launchDate": "2026-10-03",
    "status": "borrador"
  },
  {
    "abbieId": 264,
    "name": "penelope 01 octubre",
    "launchDate": "2026-10-03",
    "status": "borrador"
  },
  {
    "abbieId": 263,
    "name": "lupe 29 septiembre",
    "launchDate": "2026-10-03",
    "status": "borrador"
  },
  {
    "abbieId": 262,
    "name": "juana 29 septiembre",
    "launchDate": "2026-10-03",
    "status": "borrador"
  },
  {
    "abbieId": 261,
    "name": "MARGARITA EXTRAS",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 260,
    "name": "ABRIL PLUS 26 SEPTIEMBRE",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 259,
    "name": "SOLO JOGGER TUBO",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 258,
    "name": "PANTALON SOLO BASICO",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 257,
    "name": "abril UNICA 23 SEP",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 256,
    "name": "VESTIDO DEPORTIVO SALOME",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 255,
    "name": "DEPORTIVO  (EMILIA)",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 254,
    "name": "DEPORTIVO ALO (THALIA)",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 253,
    "name": "MAYA PLUS 23 SEPTIEMBRE",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 252,
    "name": "MAYA UNICA 22 SEPTIEMBRE",
    "launchDate": "2026-09-26",
    "status": "borrador"
  },
  {
    "abbieId": 251,
    "name": "BELINDA UNICA 19 SEPTIEMBRE",
    "launchDate": "2026-09-19",
    "status": "borrador"
  },
  {
    "abbieId": 250,
    "name": "set adidas valentina 18 septiembre",
    "launchDate": "2026-09-19",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 249,
    "name": "belinda PLUS 17 septiembre",
    "launchDate": "2026-09-19",
    "status": "borrador"
  },
  {
    "abbieId": 248,
    "name": "greta deportivo ( M - L ) 17 septiembre",
    "launchDate": "2026-09-19",
    "status": "borrador"
  },
  {
    "abbieId": 247,
    "name": "greta deportivo ( s - m ) 17 septiembre",
    "launchDate": "2026-09-19",
    "status": "borrador"
  },
  {
    "abbieId": 246,
    "name": "sami 16 septiembre",
    "launchDate": "2026-09-19",
    "status": "borrador"
  },
  {
    "abbieId": 245,
    "name": "renata 15 septiembre",
    "launchDate": "2026-09-16",
    "status": "borrador"
  },
  {
    "abbieId": 244,
    "name": "SAIRA ( TALLA M-L)",
    "launchDate": "2026-09-16",
    "status": "borrador"
  },
  {
    "abbieId": 243,
    "name": "SAIRA ( TALLA S-M)",
    "launchDate": "2026-09-16",
    "status": "borrador"
  },
  {
    "abbieId": 242,
    "name": "pantalones 12 septiembre",
    "launchDate": "2026-09-12",
    "status": "borrador"
  },
  {
    "abbieId": 241,
    "name": "MELINA PLUS",
    "launchDate": "2026-09-12",
    "status": "borrador"
  },
  {
    "abbieId": 240,
    "name": "penelope 10 septiembre",
    "launchDate": "2026-09-12",
    "status": "borrador"
  },
  {
    "abbieId": 239,
    "name": "body escote trasero circular 09 septiembre",
    "launchDate": "2026-09-10",
    "status": "borrador"
  },
  {
    "abbieId": 238,
    "name": "body manga larga 09  septiembre",
    "launchDate": "2026-09-10",
    "status": "borrador"
  },
  {
    "abbieId": 237,
    "name": "body escote 09 septiembre",
    "launchDate": "2026-09-10",
    "status": "borrador"
  },
  {
    "abbieId": 236,
    "name": "body sisa doble sesgo",
    "launchDate": "2026-09-10",
    "status": "borrador"
  },
  {
    "abbieId": 234,
    "name": "belinda PLUS 08 septiembre",
    "launchDate": "2026-09-10",
    "status": "borrador"
  },
  {
    "abbieId": 233,
    "name": "cabana 05 septiembre",
    "launchDate": "2026-09-07",
    "status": "borrador"
  },
  {
    "abbieId": 232,
    "name": "maya talla PLUS 05 septiembre",
    "launchDate": "2026-09-05",
    "status": "borrador"
  },
  {
    "abbieId": 231,
    "name": "maya talla única  05 septiembre",
    "launchDate": "2026-09-05",
    "status": "borrador"
  },
  {
    "abbieId": 230,
    "name": "rihana 02 septiembre",
    "launchDate": "2026-09-05",
    "status": "borrador"
  },
  {
    "abbieId": 229,
    "name": "ivana 01 septiembre",
    "launchDate": "2026-09-03",
    "status": "borrador"
  },
  {
    "abbieId": 228,
    "name": "lupe 01 septiembre",
    "launchDate": "2026-09-01",
    "status": "borrador"
  },
  {
    "abbieId": 227,
    "name": "abril talla plus 29 agosto",
    "launchDate": "2026-08-29",
    "status": "borrador"
  },
  {
    "abbieId": 226,
    "name": "martina 28 agosto",
    "launchDate": "2026-08-29",
    "status": "borrador"
  },
  {
    "abbieId": 225,
    "name": "ana 27 agosto",
    "launchDate": "2026-08-28",
    "status": "borrador"
  },
  {
    "abbieId": 224,
    "name": "maya 26 agosto",
    "launchDate": "2026-08-27",
    "status": "borrador"
  },
  {
    "abbieId": 223,
    "name": "belinda talla unica 26 agosto",
    "launchDate": "2026-08-26",
    "status": "borrador"
  },
  {
    "abbieId": 222,
    "name": "maya 25 agosto",
    "launchDate": "2026-08-26",
    "status": "borrador"
  },
  {
    "abbieId": 221,
    "name": "noelia 25 agosto",
    "launchDate": "2026-08-25",
    "status": "borrador"
  },
  {
    "abbieId": 220,
    "name": "debora 24 agosto",
    "launchDate": "2026-08-25",
    "status": "borrador"
  },
  {
    "abbieId": 219,
    "name": "adidas ambar 22 agosto (completo)",
    "launchDate": "2026-08-22",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 218,
    "name": "adidas ambar 22 agosto (combinado)",
    "launchDate": "2026-08-22",
    "status": "borrador",
    "fabricHints": "Burda"
  },
  {
    "abbieId": 216,
    "name": "cony 21 agosto",
    "launchDate": "2026-08-22",
    "status": "borrador"
  },
  {
    "abbieId": 215,
    "name": "serena 20 agosto",
    "launchDate": "2026-08-20",
    "status": "borrador"
  },
  {
    "abbieId": 214,
    "name": "Mafer plus 19 agosto",
    "launchDate": "2026-08-19",
    "status": "borrador"
  },
  {
    "abbieId": 213,
    "name": "zoe plus 18 agosto",
    "launchDate": "2026-08-19",
    "status": "borrador"
  },
  {
    "abbieId": 212,
    "name": "maya PLUS 17 agosto",
    "launchDate": "2026-08-19",
    "status": "borrador"
  },
  {
    "abbieId": 211,
    "name": "milly 15 agosto",
    "launchDate": "2026-08-18",
    "status": "borrador"
  },
  {
    "abbieId": 210,
    "name": "SAMI 14 AGOSTO",
    "launchDate": "2026-08-15",
    "status": "borrador"
  },
  {
    "abbieId": 209,
    "name": "LUPE 13 AGOSTO",
    "launchDate": "2026-08-15",
    "status": "borrador"
  },
  {
    "abbieId": 208,
    "name": "belinda talla unica  11 agosto",
    "launchDate": "2026-08-13",
    "status": "borrador"
  },
  {
    "abbieId": 207,
    "name": "aranza 10 agosto",
    "launchDate": "2026-08-12",
    "status": "borrador"
  },
  {
    "abbieId": 206,
    "name": "cinthia PLUS 08 agosto",
    "launchDate": "2026-08-08",
    "status": "borrador"
  },
  {
    "abbieId": 205,
    "name": "leidy 06 agosto",
    "launchDate": "2026-08-07",
    "status": "borrador"
  },
  {
    "abbieId": 204,
    "name": "abril 05 agosto",
    "launchDate": "2026-08-07",
    "status": "borrador"
  },
  {
    "abbieId": 203,
    "name": "abril PLUS 04 agosto",
    "launchDate": "2026-08-06",
    "status": "borrador"
  },
  {
    "abbieId": 202,
    "name": "natalia 04 agosto",
    "launchDate": "2026-08-06",
    "status": "borrador"
  },
  {
    "abbieId": 201,
    "name": "noelia 02 julio",
    "launchDate": "2026-08-03",
    "status": "cerrado"
  },
  {
    "abbieId": 200,
    "name": "belinda PLUS 01 agosto",
    "launchDate": "2026-08-01",
    "status": "cerrado"
  },
  {
    "abbieId": 199,
    "name": "zoe 31 julio",
    "launchDate": "2026-08-01",
    "status": "cerrado"
  },
  {
    "abbieId": 198,
    "name": "vicky 29 julio",
    "launchDate": "2026-07-30",
    "status": "cerrado"
  },
  {
    "abbieId": 197,
    "name": "ambar 29 julio",
    "launchDate": "2026-07-30",
    "status": "cerrado"
  },
  {
    "abbieId": 196,
    "name": "maya 28 julio",
    "launchDate": "2026-07-28",
    "status": "cerrado"
  },
  {
    "abbieId": 195,
    "name": "penelope 28 julio",
    "launchDate": "2026-07-28",
    "status": "cerrado"
  },
  {
    "abbieId": 194,
    "name": "lupe 25 julio",
    "launchDate": "2026-07-28",
    "status": "cerrado"
  },
  {
    "abbieId": 193,
    "name": "tania 25 julio",
    "launchDate": "2026-07-25",
    "status": "cerrado"
  },
  {
    "abbieId": 192,
    "name": "ivana 24 julio",
    "launchDate": "2026-07-25",
    "status": "cerrado"
  },
  {
    "abbieId": 191,
    "name": "zoe plus 23 julio",
    "launchDate": "2026-07-24",
    "status": "cerrado"
  },
  {
    "abbieId": 190,
    "name": "mia 22 julio",
    "launchDate": "2026-07-23",
    "status": "cerrado"
  },
  {
    "abbieId": 189,
    "name": "aranza 22 julio",
    "launchDate": "2026-07-22",
    "status": "cerrado"
  },
  {
    "abbieId": 188,
    "name": "mafer plus 20 julio",
    "launchDate": "2026-07-22",
    "status": "cerrado"
  },
  {
    "abbieId": 187,
    "name": "luana conjunto galleta 18 julio",
    "launchDate": "2026-07-18",
    "status": "cerrado",
    "fabricHints": "Galleta"
  },
  {
    "abbieId": 186,
    "name": "melany short 18 julio",
    "launchDate": "2026-07-18",
    "status": "cerrado"
  },
  {
    "abbieId": 185,
    "name": "karina short / camisa 17 julio",
    "launchDate": "2026-07-17",
    "status": "cerrado"
  },
  {
    "abbieId": 184,
    "name": "cleo 16 julio",
    "launchDate": "2026-07-17",
    "status": "cerrado"
  },
  {
    "abbieId": 183,
    "name": "zoe 16 julio",
    "launchDate": "2026-07-17",
    "status": "cerrado"
  },
  {
    "abbieId": 182,
    "name": "leidy 13 julio",
    "launchDate": "2026-07-17",
    "status": "cerrado"
  }
];

// 19 tarifas verificadas de MAQUINA FILETEADORA extraídas del Historial ABBIE (37 registros reales)
export const ABBIE_HISTORICAL_TARIFFS: AbbieHistoricalTariff[] = [
  {
    "collectionName": "MAYA 9 NOVIEMBRE (Enterizo cierre)",
    "operationName": "FILETE DE ENTERIZO COMPLETO",
    "machine": "Fileteadora",
    "rateCop": 1500,
    "fabric": "Algodón",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "IVANA 11 NOVIEMBRE",
    "operationName": "filete de camisa crepe con interlon y bordes",
    "machine": "Fileteadora",
    "rateCop": 1300,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "FRANCIA 17 NOV",
    "operationName": "filete de pantalón crepe con pretina combinada",
    "machine": "Fileteadora",
    "rateCop": 1250,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "IVANA / LUPE CREPE",
    "operationName": "FILETE DE PANTALON CREPE",
    "machine": "Fileteadora",
    "rateCop": 1200,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "NAPOLEON 21 NOVIEMBRE",
    "operationName": "CHALECO CON UNION DELANTERO Y BORDES (SIZA, INF, FRONTAL)",
    "machine": "Fileteadora",
    "rateCop": 1100,
    "fabric": "Bengalina",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "NAPOLEON BENGALINA / NATHALIA BURDA ADIDAS",
    "operationName": "FILETE DE PANTALON CON POSTURA DE BOLSILLO",
    "machine": "Fileteadora",
    "rateCop": 1000,
    "fabric": "Bengalina / Burda",
    "lastSeenDate": "2026-11-27",
    "source": "abbie_history"
  },
  {
    "collectionName": "NATHALIA BURDA ADIDAS",
    "operationName": "FILETE DE CAMISA RANGLAN CON CUELLO",
    "machine": "Fileteadora",
    "rateCop": 900,
    "fabric": "Burda",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "FRANCIA 17 NOV",
    "operationName": "BLUSA CREPE SIN MANGA, CON BORDES Y UNION DELANTERA",
    "machine": "Fileteadora",
    "rateCop": 800,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "MEILIN / ALLEGRA ADIDAS",
    "operationName": "FILETE DE CAMISA CON CUELLO",
    "machine": "Fileteadora",
    "rateCop": 700,
    "fabric": "Burda",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "ANTONELLA CREPE 20 NOV",
    "operationName": "CREPE FILETE DE CAMISA SIN MANGA Y CON INTERLON",
    "machine": "Fileteadora",
    "rateCop": 600,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "FRANCIA / NAPOLEON BENGALINA",
    "operationName": "PRETINA COMBINADA CON DOBLE DELANTERO",
    "machine": "Fileteadora",
    "rateCop": 550,
    "fabric": "Crepé / Bengalina",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "ANTONELLA CREPE / LUPE CREPE / FRANCIA",
    "operationName": "POSTURA DE FALSOS MANGA CON BORDE",
    "machine": "Fileteadora",
    "rateCop": 500,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "LUPE CREPE CUELLO V",
    "operationName": "filete de camisa sin cuello y sin mangas, con borde de falso",
    "machine": "Fileteadora",
    "rateCop": 500,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "ANTONELLA CREPE / IVANA",
    "operationName": "POSTURA DE CUELLO CAMISERO",
    "machine": "Fileteadora",
    "rateCop": 350,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "NATHALIA / IVANA / LUPE / MEILIN",
    "operationName": "POSTURA DE PRETINA",
    "machine": "Fileteadora",
    "rateCop": 300,
    "fabric": "Burda / Crepé",
    "lastSeenDate": "2026-11-28",
    "source": "abbie_history"
  },
  {
    "collectionName": "NATHALIA BURDA ADIDAS / ALLEGRA ADIDAS",
    "operationName": "POSTURA DE PUÑOS A MANGAS",
    "machine": "Fileteadora",
    "rateCop": 300,
    "fabric": "Burda",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "LUPE CREPE / MEILIN",
    "operationName": "CAUCHO DE CAMISA INFERIOR",
    "machine": "Fileteadora",
    "rateCop": 300,
    "fabric": "Crepé / Burda",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "MEILIN 10 NOV",
    "operationName": "FILETE DE RIBETEX4",
    "machine": "Fileteadora",
    "rateCop": 250,
    "fabric": "Burda",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "LUPE CREPE CUELLO V",
    "operationName": "montar sesgo a pretina",
    "machine": "Fileteadora",
    "rateCop": 200,
    "fabric": "Crepé",
    "lastSeenDate": "2026-11-21",
    "source": "abbie_history"
  },
  {
    "collectionName": "PAULINA BENGALINA 1 DIC",
    "operationName": "CHALECO PAULINA",
    "machine": "Fileteadora",
    "rateCop": 1600,
    "fabric": "Bengalina",
    "lastSeenDate": "2026-12-12",
    "source": "abbie_history"
  },
  {
    "collectionName": "ALLEGRA 8 DIC",
    "operationName": "PERILLA",
    "machine": "Fileteadora",
    "rateCop": 200,
    "fabric": "Burda",
    "lastSeenDate": "2026-12-12",
    "source": "abbie_history"
  }
];

export interface ModelRecipeOperation {
  operationName: string;
  part: string; // ej. "pantalón" | "blusa" | "chaqueta" | "chaleco" | "enterizo" | "conjunto"
  rateCop: number;
  machine?: string;
}

export interface AbbieModelRecipe {
  modelKey: string;       // ej. "ANTONELLA"
  displayName: string;    // ej. "ANTONELLA CREPE 20 NOV"
  fabric: string;
  machine: string;
  verifiedSource: "abbie_official" | "abbie_history" | "user_custom";
  operations: ModelRecipeOperation[];
  notes?: string;
}

// Recetas CERRADAS y verificadas de MAQUINA FILETEADORA por conjunto/modelo (ABBIE oficial + Historial WILLY 19N).
// Cada receta separa las operaciones por prenda ("pantalón", "blusa", "chaqueta", etc.) para calcular
// exactamente el ponderado cuando el operario dice "pantalón completo", "blusa completa" o "conjunto completo".
export const ABBIE_MODEL_RECIPES: AbbieModelRecipe[] = [
  {
    modelKey: "ANTONELLA",
    displayName: "ANTONELLA CREPE 20 NOV",
    fabric: "Crepé",
    machine: "Fileteadora",
    verifiedSource: "abbie_official",
    operations: [
      { operationName: "CREPE FILETE DE CAMISA SIN MANGA Y CON INTERLON", part: "blusa", rateCop: 600 },
      { operationName: "POSTURA DE CUELLO CAMISERO", part: "blusa", rateCop: 350 },
      { operationName: "POSTURA DE FALSOS MANGA CON BORDE", part: "blusa", rateCop: 500 },
      { operationName: "filete de pantalón crepe con pretina combinada", part: "pantalón", rateCop: 1250 },
      { operationName: "PRETINA COMBINADA CON DOBLE DELANTERO", part: "pantalón", rateCop: 550 },
    ],
    notes: "Blusa completa = $1.450/ud (3 ops). Pantalón completo = $1.800/ud (2 ops). Conjunto completo = $3.250/ud (5 ops). NO usa POSTURA DE PRETINA de $300.",
  },
  {
    modelKey: "MEILIN",
    displayName: "MEILIN 26 NOV",
    fabric: "Burda",
    machine: "Fileteadora",
    verifiedSource: "abbie_official",
    operations: [
      { operationName: "FILETE DE CAMISA CON CUELLO", part: "chaqueta", rateCop: 700 },
      { operationName: "CAUCHO DE CAMISA INFERIOR", part: "chaqueta", rateCop: 300 },
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
    ],
    notes: "Chaqueta/camisa completa = $1.000/ud (2 ops; en lotes anteriores como MEILIN 10 NOV a veces incluye FILETE DE RIBETEX4 $250 si el operario lo confirma). Pantalón completo = $1.300/ud (2 ops). Conjunto completo = $2.300/ud (4 ops). NO lleva POSTURA DE FALSOS MANGA CON BORDE.",
  },
  {
    modelKey: "IVANA",
    displayName: "IVANA / IVANNA CREPE (12 DIC / 24 NOV)",
    fabric: "Crepé",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "filete de camisa crepe con interlon y bordes", part: "blusa", rateCop: 1300 },
      { operationName: "POSTURA DE CUELLO CAMISERO", part: "blusa", rateCop: 350 },
      { operationName: "FILETE DE PANTALON CREPE", part: "pantalón", rateCop: 1200 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
    ],
    notes: "Blusa = $1.650/ud (2 ops). Pantalón = $1.500/ud (2 ops). Conjunto = $3.150/ud (4 ops).",
  },
  {
    modelKey: "FRANCIA",
    displayName: "FRANCIA CREPE (12 DIC / 25 NOV / 17 NOV)",
    fabric: "Crepé",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "BLUSA CREPE SIN MANGA, CON BORDES Y UNION DELANTERA", part: "blusa", rateCop: 800 },
      { operationName: "POSTURA DE FALSOS MANGA CON BORDE", part: "blusa", rateCop: 500 },
      { operationName: "filete de pantalón crepe con pretina combinada", part: "pantalón", rateCop: 1250 },
      { operationName: "PRETINA COMBINADA CON DOBLE DELANTERO", part: "pantalón", rateCop: 550 },
    ],
    notes: "Blusa = $1.300/ud (2 ops). Pantalón = $1.800/ud (2 ops). Conjunto = $3.100/ud (4 ops).",
  },
  {
    modelKey: "NAPOLEON",
    displayName: "NAPOLEON BENGALINA (21 NOV / 6 NOV)",
    fabric: "Bengalina",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "CHALECO CON UNION DELANTERO Y BORDES (SIZA, INF, FRONTAL)", part: "chaleco", rateCop: 1100 },
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "PRETINA COMBINADA CON DOBLE DELANTERO", part: "pantalón", rateCop: 550 },
    ],
    notes: "Chaleco = $1.100/ud (1 op). Pantalón = $1.550/ud (2 ops). Conjunto = $2.650/ud (3 ops).",
  },
  {
    modelKey: "NATHALIA",
    displayName: "NATHALIA BURDA ADIDAS",
    fabric: "Burda",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "FILETE DE CAMISA RANGLAN CON CUELLO", part: "camisa", rateCop: 900 },
      { operationName: "POSTURA DE PUÑOS A MANGAS", part: "camisa", rateCop: 300 },
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
    ],
    notes: "Camisa = $1.200/ud (2 ops). Pantalón = $1.300/ud (2 ops). Conjunto = $2.500/ud (4 ops).",
  },
  {
    modelKey: "LUPE",
    displayName: "LUPE CREPE CUELLO V (14 NOV)",
    fabric: "Crepé",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "filete de camisa sin cuello y sin mangas, con borde de falso", part: "blusa", rateCop: 500 },
      { operationName: "POSTURA DE FALSOS MANGA CON BORDE", part: "blusa", rateCop: 500 },
      { operationName: "CAUCHO DE CAMISA INFERIOR", part: "blusa", rateCop: 300 },
      { operationName: "FILETE DE PANTALON CREPE", part: "pantalón", rateCop: 1200 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
      { operationName: "montar sesgo a pretina", part: "pantalón", rateCop: 200 },
    ],
    notes: "Blusa = $1.300/ud (3 ops). Pantalón = $1.700/ud (3 ops). Conjunto = $3.000/ud (6 ops).",
  },
  {
    modelKey: "PAULINA",
    displayName: "PAULINA BENGALINA (1 DIC)",
    fabric: "Bengalina",
    machine: "Fileteadora",
    verifiedSource: "abbie_official",
    operations: [
      { operationName: "CHALECO PAULINA", part: "chaleco", rateCop: 1600 },
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "PRETINA COMBINADA CON DOBLE DELANTERO", part: "pantalón", rateCop: 550 },
    ],
    notes: "Chaleco Paulina = $1.600/ud (1 op). Pantalón = $1.550/ud (2 ops). Conjunto completo = $3.150/ud (3 ops — verificado 12 dic 2026).",
  },
  {
    modelKey: "ALLEGRA",
    displayName: "ALLEGRA ADIDAS (8 DIC / 5 NOV)",
    fabric: "Burda",
    machine: "Fileteadora",
    verifiedSource: "abbie_official",
    operations: [
      { operationName: "FILETE DE CAMISA CON CUELLO", part: "camisa", rateCop: 700 },
      { operationName: "POSTURA DE PUÑOS A MANGAS", part: "camisa", rateCop: 300 },
      { operationName: "PERILLA", part: "camisa", rateCop: 200 },
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
    ],
    notes: "Camisa = $1.200/ud (3 ops: filete $700 + puños $300 + perilla $200). Pantalón = $1.300/ud (2 ops). Conjunto completo = $2.500/ud (5 ops — verificado 12 dic 2026).",
  },
  {
    modelKey: "PANTALON_SOLO",
    displayName: "PANTALON SOLO 9 DIC (Pantalón campana básico)",
    fabric: "Burda",
    machine: "Fileteadora",
    verifiedSource: "abbie_official",
    operations: [
      { operationName: "FILETE DE PANTALON CON POSTURA DE BOLSILLO", part: "pantalón", rateCop: 1000 },
      { operationName: "POSTURA DE PRETINA", part: "pantalón", rateCop: 300 },
    ],
    notes: "Pantalón campana básico solo = $1.300/ud completo (2 ops: filete $1.000 + pretina $300 — verificado 12 dic 2026).",
  },
  {
    modelKey: "MAYA",
    displayName: "MAYA (9 NOV — Enterizo cierre)",
    fabric: "Algodón",
    machine: "Fileteadora",
    verifiedSource: "abbie_history",
    operations: [
      { operationName: "FILETE DE ENTERIZO COMPLETO", part: "enterizo", rateCop: 1500 },
    ],
    notes: "Enterizo completo = $1.500/ud (1 op).",
  },
];

export interface ModelPartSubtotal {
  part: string;
  subtotalCop: number;
  opCount: number;
}

export interface EnrichedModelRecipe extends AbbieModelRecipe {
  totalSetCop: number;
  partTotals: ModelPartSubtotal[];
}

/**
 * Fusiona las recetas personalizadas del operario (experiencia personal en taller)
 * con las recetas verificadas de ABBIE. Si el operario edita o actualiza un modelo
 * existente (mismo modelKey), prevalece su versión personal.
 * Calcula totales exactos por prenda y por conjunto en código puro (0% error aritmético).
 */
export function mergeModelRecipes(
  customRecipes: AbbieModelRecipe[] = [],
  baseRecipes: AbbieModelRecipe[] = ABBIE_MODEL_RECIPES
): EnrichedModelRecipe[] {
  const byKey = new Map<string, AbbieModelRecipe>();

  for (const r of baseRecipes) {
    const key = r.modelKey.trim().toUpperCase();
    if (key) byKey.set(key, r);
  }
  for (const r of customRecipes) {
    const key = (r.modelKey || r.displayName || "").trim().toUpperCase();
    if (key && Array.isArray(r.operations) && r.operations.length > 0) {
      byKey.set(key, { ...r, modelKey: key });
    }
  }

  const enriched: EnrichedModelRecipe[] = Array.from(byKey.values()).map((r) => {
    const partMap = new Map<string, ModelPartSubtotal>();
    let totalSetCop = 0;

    for (const op of r.operations) {
      const rate = Math.max(0, Math.round(Number(op.rateCop) || 0));
      totalSetCop += rate;
      const partKey = (op.part || "conjunto").trim().toLowerCase();
      const prev = partMap.get(partKey);
      if (prev) {
        prev.subtotalCop += rate;
        prev.opCount += 1;
      } else {
        partMap.set(partKey, { part: partKey, subtotalCop: rate, opCount: 1 });
      }
    }

    return {
      ...r,
      totalSetCop,
      partTotals: Array.from(partMap.values()),
    };
  });

  enriched.sort((a, b) => b.totalSetCop - a.totalSetCop || a.displayName.localeCompare(b.displayName));
  return enriched;
}

export function formatRecipesSummaryText(
  customRecipes: AbbieModelRecipe[] = [],
  machineLabel = "Fileteadora",
  includeAbbieCatalog = true
): string {
  const merged = mergeModelRecipes(
    customRecipes,
    includeAbbieCatalog ? ABBIE_MODEL_RECIPES : []
  );
  if (merged.length === 0) {
    return `📚 *PRECIOS POR CONJUNTO — ${machineLabel.toUpperCase()}*\nAún no tienes conjuntos guardados en tu tarifario personal. Puedes agregarlos desde el botón *📚 Conjuntos* o dictármelos por el chat para guardarlos.`;
  }
  const lines: string[] = [
    `📚 *PRECIOS TOTALES POR CONJUNTO — ${machineLabel.toUpperCase()}*`,
    includeAbbieCatalog
      ? `(Base verificada ABBIE + experiencia personal)`
      : `(Tu tarifario personal de taller)`,
    "",
  ];
  merged.forEach((r, idx) => {
    const partsTxt = r.partTotals
      .map((p) => `${p.part.charAt(0).toUpperCase() + p.part.slice(1)} $${p.subtotalCop.toLocaleString("es-CO")}`)
      .join(" + ");
    const tag = r.verifiedSource === "user_custom" ? " ⭐ Personal" : "";
    lines.push(
      `${idx + 1}. *${r.displayName}* (${r.fabric})${tag} → *$${r.totalSetCop.toLocaleString("es-CO")} COP/ud* (${partsTxt})`
    );
  });
  return lines.join("\n");
}

export function formatCatalogContextForPrompt(params: {
  dbGarments: DbGarmentCatalogEntry[];
  abbieCollections?: AbbieCollectionItem[];
  abbieTariffs?: AbbieHistoricalTariff[];
  customRecipes?: AbbieModelRecipe[];
  includeAbbieCatalog?: boolean;
}): string {
  const includeAbbie = params.includeAbbieCatalog ?? true;
  const collections = includeAbbie ? (params.abbieCollections ?? ABBIE_COLLECTIONS) : [];
  const tariffs = includeAbbie ? (params.abbieTariffs ?? ABBIE_HISTORICAL_TARIFFS) : [];
  const dbGarments = params.dbGarments ?? [];
  const customRecipes = params.customRecipes ?? [];

  const allRecipes = mergeModelRecipes(
    customRecipes,
    includeAbbie ? ABBIE_MODEL_RECIPES : []
  );

  const lines: string[] = [
    includeAbbie
      ? "CATÁLOGO OFICIAL DE RECETAS POR CONJUNTO ABBIE Y TARIFAS VERIFICADAS:"
      : "TARIFARIO PERSONAL Y CATÁLOGO DE MODELOS DEL OPERARIO:",
    "REGLA ESTRICTA DE RECETAS: NUNCA mezcles operaciones de un modelo en otro ni inventes tarifas. Cuando el operario pida los precios por conjunto o diga 'pantalón completo', 'blusa completa', 'chaqueta completa' o 'conjunto completo' de un modelo que tenga receta aquí abajo, cita EXACTAMENTE las cifras ya sumadas aquí (CERO aritmética mental). Si llega un conjunto NUEVO sin receta abajo, pídele las operaciones y precios reales de su taller y guárdalas con SAVE_CUSTOM_RECIPE para recordarlo siempre.",
  ];

  if (allRecipes.length > 0) {
    lines.push(
      includeAbbie
        ? "\n1) RECETAS CERRADAS POR CONJUNTO (RANKING POR PRECIO TOTAL EN FILETEADORA — BASE + EXPERIENCIA PERSONAL):"
        : "\n1) RECETAS PERSONALES GUARDADAS POR EL OPERARIO (RANKING POR PRECIO TOTAL):"
    );
    for (const r of allRecipes) {
      const partsStr = r.partTotals
        .map((p) => `${p.part}: $${p.subtotalCop.toLocaleString("es-CO")}`)
        .join(" + ");
      const opsStr = r.operations
        .map((o) => `[${o.part}] ${o.operationName} ($${o.rateCop})`)
        .join(" + ");
      lines.push(
        `   * ${r.displayName} (${r.fabric} · ${r.verifiedSource}) → TOTAL CONJUNTO: $${r.totalSetCop}/ud (${partsStr}) | ${opsStr}${r.notes ? ` | ${r.notes}` : ""}`
      );
    }
  } else {
    lines.push(
      "\n1) RECETAS PERSONALES GUARDADAS POR EL OPERARIO:\n   (Aún no ha guardado recetas personalizadas. Cuando el operario te dicte las operaciones y tarifas de un modelo o conjunto de su taller, guárdalas con SAVE_CUSTOM_RECIPE.)"
    );
  }

  if (tariffs.length > 0) {
    lines.push("\n2) Catálogo de tarifas sueltas de referencia (para conjuntos nuevos no listados arriba):");
    lines.push(
      "   " +
        tariffs
          .map((t) => `${t.operationName}: $${t.rateCop}`)
          .join(" | ")
    );
  }

  if (collections.length > 0) {
    lines.push("\n3) Colecciones recientes de ABBIE (más nuevas primero — las que no tienen receta arriba son 'conjunto nuevo por definir'):");
    const compactList = collections
      .slice(0, 60)
      .map((c) => `${c.name} (${c.launchDate}${c.fabricHints ? `, ${c.fabricHints}` : ""})`)
      .join(" | ");
    lines.push(`   ${compactList}`);
  }

  if (dbGarments.length > 0) {
    lines.push("\n4) Modelos y operaciones registradas en CoreTextil DB:");
    for (const g of dbGarments.slice(0, 20)) {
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
