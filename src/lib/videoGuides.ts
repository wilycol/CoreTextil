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
  | "ordenes_qr"
  | "talento"
  | "cuadrilla"
  | "negociacion"
  | "liquidacion"
  | "mi_red"
  | "reportes"
  | "acceso_sso"
  | "soporte"
  | "pwa_seguridad";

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
  talento: {
    id: "talento",
    title: "Guía: Bolsa de Empleo Textil Interna",
    subtitle: "Encuentra operarios libres por máquina, especialidad y contáctalos al instante",
    durationLabel: "0:25",
    videoUrl: `${R2_BASE}/coretextil_ep22_bolsa_talento_1080p.mp4`,
    highlights: [
      "Filtra operarios disponibles por Fileteadora, Plana o Collarín en segundos",
      "Revisa experiencia y especialidades reales antes de contactar",
      "Escribe directo por WhatsApp o invita a tu nómina en un clic",
    ],
  },
  cuadrilla: {
    id: "cuadrilla",
    title: "Guía: Mi Taller, Cuadrilla y Tickets",
    subtitle: "Controla tu capacidad instalada, destajo diario y novedades de planta en vivo",
    durationLabel: "0:24",
    videoUrl: `${R2_BASE}/coretextil_ep15_cuadrilla_mi_taller_1080p.mp4`,
    highlights: [
      "Define capacidad instalada y Costo Fijo Unitario (CFI) automático",
      "Supervisa piezas y destajo por operario sin preguntar puesto por puesto",
      "Valida tickets de faltantes o tela manchada y escálalos a la marca en un toque",
    ],
  },
  negociacion: {
    id: "negociacion",
    title: "Guía: Negociación de Órdenes Marca ↔ Satélite",
    subtitle: "Acuerda tarifa por prenda y fecha antes de cortar sin malentendidos al liquidar",
    durationLabel: "0:24",
    videoUrl: `${R2_BASE}/coretextil_ep06_negociacion_ordenes_1080p.mp4`,
    highlights: [
      "Revisa tarifa unitaria, cantidad total y valor del lote antes de aceptar",
      "Envía contrapropuesta rentable respaldada por tu Simulador CFI",
      "Sella el precio acordado y habilita los atados QR para planta",
    ],
  },
  liquidacion: {
    id: "liquidacion",
    title: "Guía: Reposición y Liquidación Segura 100%",
    subtitle: "Candado automático de ruta completa antes de cerrar el pago final del lote",
    durationLabel: "0:26",
    videoUrl: `${R2_BASE}/coretextil_ep07_08_reposicion_liquidacion_1080p.mp4`,
    highlights: [
      "Visualiza en vivo cuántas unidades tienen ruta 100% completa",
      "Controla piezas pendientes en Mesa de Reposición sin perder inventario",
      "Liquida el lote en 1 clic con comprobante contable automático",
    ],
  },
  mi_red: {
    id: "mi_red",
    title: "Guía: Ecosistema Mi Red en Tiempo Real",
    subtitle: "Conecta marcas, talleres satélite y operarios con avance vivo costura por costura",
    durationLabel: "0:24",
    videoUrl: `${R2_BASE}/coretextil_ep09_mi_red_tiempo_real_1080p.mp4`,
    highlights: [
      "Marcas: revisan avance real por taller y operación sin llamadas",
      "Satélites: controlan marcas clientes, prendas en proceso y saldo por facturar",
      "Operarios: consolidan sus talleres vinculados y billetera global",
    ],
  },
  reportes: {
    id: "reportes",
    title: "Guía: Reportes Contables y Tendencias 12 Meses",
    subtitle: "Analiza liquidaciones mensuales, picos de producción y top talleres satélite",
    durationLabel: "0:23",
    videoUrl: `${R2_BASE}/coretextil_ep10_reportes_contables_1080p.mp4`,
    highlights: [
      "Consolidado automático de los últimos 12 meses pagados y prendas liquidadas",
      "Gráfico de tendencia mensual para identificar temporadas pico",
      "Ranking de talleres satélite más cumplidores y productivos",
    ],
  },
  acceso_sso: {
    id: "acceso_sso",
    title: "Guía: Invitaciones y Acceso 1 Clic (Google SSO)",
    subtitle: "Entra en menos de 10 segundos con tu cuenta Google y trazabilidad real",
    durationLabel: "0:23",
    videoUrl: `${R2_BASE}/coretextil_ep23_invitaciones_google_sso_1080p.mp4`,
    highlights: [
      "Abre el enlace de invitación que te envían por WhatsApp",
      "Pulsa Continuar con Google sin recordar contraseñas ni llenar formularios",
      "Accede directo a tu rol con Cuaderno IA, Billetera y Escáner QR listos",
    ],
  },
  soporte: {
    id: "soporte",
    title: "Guía: Centro de Soporte Técnico Integrado",
    subtitle: "Reporta fallas, pide capacitaciones o propone mejoras sin salir de la app",
    durationLabel: "0:23",
    videoUrl: `${R2_BASE}/coretextil_ep24_soporte_integrado_1080p.mp4`,
    highlights: [
      "Clasifica tu solicitud como falla técnica, sugerencia o capacitación",
      "Envía tu ticket con el contexto automático de tu cuenta y rol",
      "Haz seguimiento en línea a cada respuesta del equipo CoreTextil",
    ],
  },
  pwa_seguridad: {
    id: "pwa_seguridad",
    title: "Guía: App PWA Instalable y Seguridad RLS",
    subtitle: "Instala CoreTextil sin Play Store y protege tus datos con aislamiento Multi-Tenant",
    durationLabel: "0:22",
    videoUrl: `${R2_BASE}/coretextil_ep25_pwa_seguridad_rls_1080p.mp4`,
    highlights: [
      "Instala CoreTextil en Android o iPhone directo desde el navegador",
      "Aislamiento estricto RLS: tus precios, fichas y billetera son privados",
      "Exporta tus reportes, PDFs y respaldos cuando lo necesites",
    ],
  },
};
