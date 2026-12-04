// Registro centralizado de videos guía Full HD (9:16) alojados en Cloudflare R2 ($0 Egress).
// Cada módulo de CoreTextil usa <VideoGuideButton guideId="..." /> leyendo desde aquí.

export type VideoGuideId =
  | "cuaderno_ia"
  | "marcacion"
  | "pac_operario"
  | "escaner_qr"
  | "tickets"
  | "nomina"
  | "simulador"
  | "visor_2d_despiece"
  | "gemelo_2d"
  | "vision_engine"
  | "costo_ficha_pdf"
  | "ordenes_qr";

export interface VideoGuideSpec {
  id: VideoGuideId;
  title: string;
  subtitle: string;
  durationLabel: string;
  videoUrl: string;
  highlights: string[];
}

const R2_BASE = "https://pub-bc980c69d5aa42afb780449299fa3e01.r2.dev/videos";

export const VIDEO_GUIDES: Record<VideoGuideId, VideoGuideSpec> = {
  cuaderno_ia: {
    id: "cuaderno_ia",
    title: "Guía: Cuaderno de Campo IA",
    subtitle: "Cómo usar tu chat personal por voz, memoria de bultos y catálogo propio",
    durationLabel: "1:00",
    videoUrl: `${R2_BASE}/onboarding_cuaderno_ia_coretextil_1080p.mp4`,
    highlights: [
      "Configura tu nombre, máquina principal y horario de almuerzo SAM",
      "Alimenta tu base personal de prendas y precios por operación en 📚 Conjuntos",
      "Registra bultos por voz o texto y envía tu reporte exacto por WhatsApp",
    ],
  },
  marcacion: {
    id: "marcacion",
    title: "Guía: Marcación Anti-Fraude y Billetera",
    subtitle: "Registra piezas con +10/+25/+50 y mira crecer tu billetera en vivo",
    durationLabel: "0:45",
    videoUrl: `${R2_BASE}/coretextil_ep17_18_marcacion_billetera_1080p.mp4`,
    highlights: [
      "Elige tu atado, selecciona la operación y marca en un toque",
      "Bloqueo automático anti-fraude si alguien intenta superar el tope del corte",
      "Historial cronológico exacto y billetera diaria en tiempo real",
    ],
  },
  pac_operario: {
    id: "pac_operario",
    title: "Guía: Pac-Operario (Aprende Jugando)",
    subtitle: "Entrenamiento interactivo en 4 niveles cortos para operarios nuevos",
    durationLabel: "0:36",
    videoUrl: `${R2_BASE}/coretextil_ep20_pac_operario_1080p.mp4`,
    highlights: [
      "4 niveles prácticos de menos de 2 minutos en el celular",
      "Aprende marcación exacta, procesos por máquina y tope de atado sin manuales",
      "Acelera la adopción de operarios nuevos desde el primer día",
    ],
  },
  escaner_qr: {
    id: "escaner_qr",
    title: "Guía: Escáner QR y Ficha Inteligente",
    subtitle: "Recibe atados en segundos y consulta su ruta de operaciones y tarifas",
    durationLabel: "0:41",
    videoUrl: `${R2_BASE}/coretextil_ep13_14_escaner_qr_1080p.mp4`,
    highlights: [
      "Escanea la etiqueta QR del atado o digita su código manual",
      "Notifica recepción oficial a la marca con talla, color y cantidad exacta",
      "Abre al instante la ficha con tarifas y pasa directo a marcar piezas",
    ],
  },
  tickets: {
    id: "tickets",
    title: "Guía: Tickets de Faltantes y Reposición",
    subtitle: "Reporta tela manchada o piezas faltantes en 10 segundos sin frenar planta",
    durationLabel: "0:39",
    videoUrl: `${R2_BASE}/coretextil_ep21_tickets_faltantes_1080p.mp4`,
    highlights: [
      "Reporta el atado exacto, motivo, unidades afectadas y nota de planta",
      "Trazabilidad clara: operario → jefe de satélite → mesa de corte de la marca",
      "Cierra el ticket al recibir la reposición para mantener inventario cuadrado",
    ],
  },
  nomina: {
    id: "nomina",
    title: "Guía: Nómina de Operarios a 1 Clic",
    subtitle: "Audita el destajo por operario y liquida el período sin sumar a mano",
    durationLabel: "0:37",
    videoUrl: `${R2_BASE}/coretextil_ep16_nomina_1_clic_1080p.mp4`,
    highlights: [
      "Consolida automáticamente piezas y tarifas por semana o quincena",
      "Expande cada operario para auditar atado por atado antes de pagar",
      "Guarda la liquidación con comprobantes listos para PDF o WhatsApp",
    ],
  },
  simulador: {
    id: "simulador",
    title: "Guía: Simulador de Rentabilidad y CFI",
    subtitle: "Semáforo Verde/Amarillo/Rojo antes de aceptar cualquier orden de corte",
    durationLabel: "0:52",
    videoUrl: `${R2_BASE}/coretextil_ep11_12_simulador_rentabilidad_1080p.mp4`,
    highlights: [
      "Calcula tu Costo Fijo Unitario (CFI) automático por prenda",
      "Detecta en rojo órdenes a pérdida antes de cortar la primera tela",
      "Ajusta la bolsa de operarios y guarda tus tarifas en un clic",
    ],
  },
  visor_2d_despiece: {
    id: "visor_2d_despiece",
    title: "Guía: Visor 2D de Despiece y Ensamble",
    subtitle: "Ruta visual interactiva paso a paso para armar cada prenda sin errores",
    durationLabel: "0:59",
    videoUrl: `${R2_BASE}/coretextil_ep02a_visor_2d_despiece_1080p.mp4`,
    highlights: [
      "Despiece visual de cada pieza, máquina y secuencia exacta de armado",
      "Ideal para entrenar operarios y evitar reprocesos en prendas nuevas",
    ],
  },
  gemelo_2d: {
    id: "gemelo_2d",
    title: "Guía: Gemelo Digital 2D en Tiempo Real",
    subtitle: "Mira el porcentaje de avance de cada costura apenas el operario marca",
    durationLabel: "0:53",
    videoUrl: `${R2_BASE}/coretextil_ep02b_gemelo_digital_2d_1080p.mp4`,
    highlights: [
      "Cada costura cambia de color en vivo al completarse en planta",
      "Detecta cuellos de botella al instante desde el celular de la marca o jefe",
    ],
  },
  vision_engine: {
    id: "vision_engine",
    title: "Guía: ADN de Prenda con IA de Visión",
    subtitle: "Sube fotos de tu prenda y genera operaciones, SAM y costos automáticamente",
    durationLabel: "0:35",
    videoUrl: `${R2_BASE}/coretextil_ep01_vision_engine_1080p.mp4`,
    highlights: [
      "Sube fotos frontales, traseras o de detalle de cualquier prenda",
      "La IA identifica piezas, secuencia de costura, máquinas y tiempos SAM",
      "Crea la ficha técnica completa en minutos en vez de horas",
    ],
  },
  costo_ficha_pdf: {
    id: "costo_ficha_pdf",
    title: "Guía: Costo por Talla y Ficha Técnica PDF",
    subtitle: "Consumo exacto de tela XS–XXL, escandallo real y exportación PDF a 1 clic",
    durationLabel: "0:38",
    videoUrl: `${R2_BASE}/coretextil_ep03_04_costo_ficha_pdf_1080p.mp4`,
    highlights: [
      "Ajusta factores de consumo por talla desde XS hasta XXL automáticamente",
      "Suma tela, insumos y mano de obra para conocer tu costo real por prenda",
      "Descarga la Ficha Técnica imprimible en PDF con un solo clic",
    ],
  },
  ordenes_qr: {
    id: "ordenes_qr",
    title: "Guía: Órdenes de Corte y Atados con QR",
    subtitle: "Crea la matriz de tallas/colores y genera etiquetas QR listas para planta",
    durationLabel: "0:36",
    videoUrl: `${R2_BASE}/coretextil_ep05_ordenes_atados_qr_1080p.mp4`,
    highlights: [
      "Asigna tu orden a un taller satélite con precio unitario acordado",
      "Define la matriz de tallas y colores para generar atados con código único",
      "Imprime las etiquetas QR listas para pegar en cada bulto de corte",
    ],
  },
};
