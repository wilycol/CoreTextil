import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import InviteButton from "./InviteButton";
import SetupReminderBanner from "./SetupReminderBanner";

type Card = {
  href: string;
  title: string;
  text: string;
};

const BRAND_CARDS: Card[] = [
  {
    href: "/dashboard/asistente",
    title: "🤖 Asistente IA de Producción",
    text: "Pregunta por texto o voz cómo van tus cortes, atados, cuellos de botella en talleres satélite y liquidaciones en vivo.",
  },
  {
    href: "/dashboard/nueva-prenda",
    title: "ADN de prenda",
    text: "Crea prendas con despiece, ruta de máquinas, tiempos SAM y tarifas sugeridas (con foto y IA).",
  },
  {
    href: "/dashboard/prendas",
    title: "Fichas técnicas",
    text: "Catálogo de prendas con ficha imprimible: despiece, ruta de máquinas y costos para anexar al corte.",
  },
  {
    href: "/dashboard/reportes",
    title: "Reportes contables",
    text: "Últimos 12 meses: pagado por corte, órdenes liquidadas y tickets resueltos, mes a mes.",
  },
  {
    href: "/dashboard/ordenes",
    title: "Órdenes de corte",
    text: "Emite órdenes con matriz de tendido, atados unívocos y códigos QR para imprimir.",
  },
  {
    href: "/dashboard/corte",
    title: "✂️ Mesa de Corte (Gate 0)",
    text: "Confirma cortes, imprime tarjetones Multi-QR por componente (Camisa/Pantalón) y libera atados a planta.",
  },
  {
    href: "/dashboard/tickets",
    title: "Mesa de reposición",
    text: "Atiende tickets de faltantes de tus satélites y despacha reposiciones.",
  },
  {
    href: "/dashboard/red",
    title: "Mi red de talleres",
    text: "Visualiza, invita y administra los talleres satélite vinculados a tu marca.",
  },
  {
    href: "/dashboard/soporte",
    title: "💬 Ayuda & Soporte",
    text: "Reporta fallas, sugiere nuevas funciones y recibe asistencia técnica directa.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta",
    text: "Respalda tus datos, cambia tu tipo de rol o gestiona tu cuenta.",
  },
];

const FACTORY_CARDS: Card[] = [
  {
    href: "/dashboard/asistente",
    title: "🤖 Asistente IA de Producción",
    text: "Pregunta en vivo por tus cortes activos, rendimiento de cada operario hoy, cuellos de botella y nómina.",
  },
  {
    href: "/dashboard/nueva-prenda",
    title: "✨ ADN de prenda con IA",
    text: "Diseño y despiece inteligente: sube foto o boceto y genera secuencia de ensamble, SAM y tarifas.",
  },
  {
    href: "/dashboard/prendas",
    title: "📋 Fichas técnicas",
    text: "Catálogo maestro de prendas, ruta de máquinas, costos de insumos y ficha imprimible para corte.",
  },
  {
    href: "/dashboard/ordenes",
    title: "✂️ Órdenes de corte y Atados",
    text: "Emite matrices de tendido, asigna a tu planta interna y genera etiquetas QR para cada bulto.",
  },
  {
    href: "/dashboard/corte",
    title: "✂️ Estación Mesa de Corte (Gate 0)",
    text: "Confirma cortes físicos, registra mermas y desbloquea los atados QR para tu cuadrilla de costura.",
  },
  {
    href: "/dashboard/operario",
    title: "📖 Cuaderno Digital & Planta",
    text: "Supervisa en vivo las piezas marcadas por tu cuadrilla de costura y autoriza correcciones.",
  },
  {
    href: "/dashboard/escanear",
    title: "📱 Escanear atado (QR)",
    text: "Recepción de bultos en planta apuntando con la cámara para pasar los lotes a «En ensamble».",
  },
  {
    href: "/dashboard/nomina",
    title: "💵 Nómina de operarios",
    text: "Liquidación semanal o quincenal a 1 clic: piezas elaboradas y destajo exacto por costurero.",
  },
  {
    href: "/dashboard/red",
    title: "👥 Cuadrilla y Talleres",
    text: "Administra los operarios de tu planta y vincula satélites externos para temporadas de alta demanda.",
  },
  {
    href: "/dashboard/satelite",
    title: "⚙️ Costos y Maquinaria",
    text: "Configura tus máquinas disponibles, costos fijos mensuales y simula el rendimiento de tu planta.",
  },
  {
    href: "/dashboard/reportes",
    title: "📊 Reportes contables",
    text: "Consolidado de producción, piezas terminadas, liquidaciones y balance de costos de los últimos 12 meses.",
  },
  {
    href: "/dashboard/tickets",
    title: "🧷 Mesa de reposición & Novedades",
    text: "Control inmediato de piezas faltantes o tela dañada entre la mesa de corte y la línea de costura.",
  },
  {
    href: "/dashboard/soporte",
    title: "💬 Ayuda & Soporte",
    text: "Reporta fallas, sugiere nuevas funciones y recibe asistencia técnica directa.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta",
    text: "Respalda tus datos, cambia tu tipo de rol o gestiona tu cuenta.",
  },
];

const SATELLITE_CARDS: Card[] = [
  {
    href: "/dashboard/asistente",
    title: "🤖 Asistente IA del Taller",
    text: "Pregunta por texto o voz cuánto lleva producido y ganado cada operario hoy, avance de cortes, cuellos de botella y nómina.",
  },
  {
    href: "/dashboard/nueva-prenda",
    title: "✨ Ingreso de Lote con IA",
    text: "Toma foto a una prenda de muestra de un cliente externo y obtén su despiece y tiempos SAM (2 análisis/semana).",
  },
  {
    href: "/dashboard/operario",
    title: "📖 Cuaderno Digital",
    text: "Tu billetera del día, el historial de anotaciones y las solicitudes de corrección de tu equipo. Primera herramienta del taller.",
  },
  {
    href: "/dashboard/escanear",
    title: "📱 Escanear atado (QR)",
    text: "Apunta la cámara a la etiqueta impresa para recibir el bulto y pasar el lote a «En ensamble».",
  },
  {
    href: "/dashboard/red",
    title: "Mi red",
    text: "Marcas afiliadas, órdenes activas en tu taller y cuadrilla de operarios a destajo.",
  },
  {
    href: "/dashboard/satelite",
    title: "Mi taller",
    text: "Registra tus costos fijos, calcula tu CFI y simula la rentabilidad de un corte antes de aceptarlo.",
  },
  {
    href: "/dashboard/talento",
    title: "Bolsa de Operarios",
    text: "Busca costureros libres por especialidad o máquina y contáctalos para tu taller.",
  },
  {
    href: "/dashboard/tickets",
    title: "Tickets de faltantes",
    text: "Valida los reportes de tus operarios y aprueba reposiciones hacia la marca.",
  },
  {
    href: "/dashboard/nomina",
    title: "Nómina de operarios",
    text: "Liquidación semanal o quincenal a un clic: piezas y destajo de cada operario, guardada como comprobante.",
  },
  {
    href: "/dashboard/soporte",
    title: "💬 Ayuda & Soporte",
    text: "Reporta fallas, sugiere nuevas funciones y recibe asistencia técnica directa.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta",
    text: "Respalda tus datos, cambia tu tipo de rol o gestiona tu cuenta.",
  },
];

const OPERATOR_CARDS: Card[] = [
  {
    href: "/dashboard/nueva-prenda",
    title: "✨ Despiece de Prenda con IA",
    text: "Toma foto a la prenda y descubre su secuencia de operaciones y tiempos estándar (2 análisis/semana).",
  },
  {
    href: "/dashboard/operario",
    title: "📖 Cuaderno Digital",
    text: "Tu billetera del día y todas tus anotaciones de destajo: corrige, elimina y envía tu cuenta de cobro a 1 clic.",
  },
  {
    href: "/dashboard/operario/juego",
    title: "🎮 Aprende jugando",
    text: "Pac-Operario: 4 niveles rápidos donde aprendes a marcar tu producción real y te ganas tu certificado.",
  },
  {
    href: "/dashboard/escanear",
    title: "📱 Escanear atado (QR)",
    text: "Recibe el bulto apuntando a su etiqueta y empieza a marcar de inmediato.",
  },
  {
    href: "/dashboard/red",
    title: "Mi red de talleres",
    text: "Talleres satélites donde trabajas a destajo, historial por taller y billetera acumulada.",
  },
  {
    href: "/dashboard/operario/perfil",
    title: "Mi Perfil Técnico",
    text: "Configura tus especialidades, años de experiencia y máquinas que dominas.",
  },
  {
    href: "/dashboard/soporte",
    title: "💬 Ayuda & Soporte",
    text: "Reporta fallas, sugiere nuevas funciones y recibe asistencia técnica directa.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta",
    text: "Respalda tus datos, cambia tu tipo de rol o gestiona tu cuenta.",
  },
];

const CUTTER_CARDS: Card[] = [
  {
    href: "/dashboard/corte",
    title: "✂️ Estación Mesa de Corte (Gate 0)",
    text: "Cola de órdenes por cortar, matriz talla × color × componente, tarjetones Multi-QR y confirmación de corte.",
  },
  {
    href: "/dashboard/prendas",
    title: "📋 Fichas Técnicas & Nomenclatura",
    text: "Consulta el ADN de prenda, despiece de piezas y especificaciones exactas antes de tender la tela.",
  },
  {
    href: "/dashboard/tickets",
    title: "🧷 Mesa de Reposición (Faltantes)",
    text: "Atiende solicitudes de piezas faltantes o tela dañada reportadas desde costura.",
  },
  {
    href: "/dashboard/soporte",
    title: "💬 Ayuda & Soporte",
    text: "Reporta fallas, sugiere nuevas funciones y recibe asistencia técnica directa.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta",
    text: "Gestiona tu perfil de Mesa de Corte.",
  },
];

const SUPERADMIN_CARDS: Card[] = [
  {
    href: "/dashboard/asistente",
    title: "🤖 Asistente IA de Producción (Global)",
    text: "Consulta en lenguaje natural cortes activos, avance de talleres satélite y producción por operario en toda la plataforma.",
  },
  {
    href: "/dashboard/nueva-prenda",
    title: "✨ ADN de prenda con IA (Vision Engine)",
    text: "Sube foto o boceto y genera despiece inteligente, secuencia de ensamble por máquina, SAM y tarifas.",
  },
  {
    href: "/dashboard/operario",
    title: "📖 Cuaderno Digital (vista equipo)",
    text: "Vista omnipresente del cuaderno: anotaciones de todo el equipo, solicitudes de corrección y marcación de atados sin restricción de taller.",
  },
  {
    href: "/dashboard/escanear",
    title: "📱 Escanear atado (QR)",
    text: "Escáner disponible también para administración: recibir bultos o validar códigos de atado del piloto.",
  },
  {
    href: "/dashboard/soporte",
    title: "👑 Mesa de Control SuperAdmin",
    text: "Administra tickets de soporte, responde sugerencias, revisa capturas de pantalla y analiza feedback del piloto.",
  },
  {
    href: "/dashboard/reportes",
    title: "📊 Consola de Reportes Contables Globales",
    text: "Inspecciona el consolidado de liquidaciones, prendas entregadas y métricas financieras de la plataforma.",
  },
  {
    href: "/dashboard/guias/vision-engine",
    title: "👁️ Guía Vision Engine V2 (Fotos IA)",
    text: "Genera las 5 fotos calibradas px → cm con el fotógrafo IA industrial de CoreTextil.",
  },
  {
    href: "/dashboard/prendas",
    title: "📋 Fichas Técnicas Globales",
    text: "Acceso al catálogo maestro de prendas, despieces, rutas de máquinas y tiempos SAM.",
  },
  {
    href: "/dashboard/ordenes",
    title: "✂️ Órdenes de Corte y Atados",
    text: "Supervisa las órdenes emitidas, atados con códigos QR y matriz de tendido.",
  },
  {
    href: "/dashboard/corte",
    title: "✂️ Estación Mesa de Corte (Gate 0)",
    text: "Supervisa cortes pendientes, tarjetones Multi-QR por componente y liberación hacia planta.",
  },
  {
    href: "/dashboard/satelite",
    title: "🏭 Simulador CFI y Costos Satélites",
    text: "Calculadora de costos fijos por hora máquina y simulación de punto de equilibrio.",
  },
  {
    href: "/dashboard/talento",
    title: "🧵 Bolsa de Operarios y Maquila",
    text: "Explora la red de operarios libres por máquina, especialidad y disponibilidad en Cúcuta/LATAM.",
  },
  {
    href: "/dashboard/perfil",
    title: "⚙️ Ajustes de Cuenta SuperAdmin",
    text: "Exportación de datos en JSON, reinicio de rol y configuración administrativa.",
  },
];

export default async function DashboardPage() {
  const { profile } = await getSession();
  const supabase = await createClient();

  let cards: Card[];
  let linkInfo = "";
  let avatarUrl: string | null = (profile as any)?.avatar_url || null;
  let bannerConfig: { isConfigured: boolean; missingMessage: string; actionUrl: string; actionText: string } | null = null;

  if (profile.role === "cutter") {
    cards = CUTTER_CARDS;
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name, logo_url")
      .eq("id", profile.tenant_id)
      .maybeSingle();
    linkInfo = tenant?.name
      ? `✂️ Estación Mesa de Corte · ${tenant.name}`
      : "✂️ Estación Mesa de Corte";
    if (tenant?.logo_url) avatarUrl = tenant.logo_url;
  } else if (profile.role === "brand_admin" || profile.role === "designer") {
    cards = BRAND_CARDS;
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name, logo_url, nit_rut")
      .eq("id", profile.tenant_id)
      .maybeSingle();

    if (tenant) {
      linkInfo = `🏢 Marca: ${tenant.name}`;
      if (tenant.logo_url) avatarUrl = tenant.logo_url;
      if (!tenant.logo_url || !tenant.nit_rut) {
        bannerConfig = {
          isConfigured: false,
          missingMessage: "Tu marca aún no tiene registrado su NIT ni su logo corporativo. Complétalo para personalizar tus fichas técnicas.",
          actionUrl: "/dashboard/marca",
          actionText: "Configurar Mi Marca",
        };
      }
    }
  } else if (profile.role === "factory_admin") {
    cards = FACTORY_CARDS;
    const [{ data: tenant }, { data: costProfile }] = await Promise.all([
      supabase
        .from("tenants")
        .select("name, logo_url, nit_rut")
        .eq("id", profile.tenant_id)
        .maybeSingle(),
      supabase
        .from("satellite_cost_profiles")
        .select("commercial_name, logo_url")
        .eq("satellite_user_id", profile.id)
        .maybeSingle(),
    ]);

    const factoryName = tenant?.name || "Mi Fábrica Textil";
    const plantName = costProfile?.commercial_name || "Planta de Confección Interna";
    linkInfo = `🏭 Fábrica: ${factoryName} | 🧵 Taller de Planta: ${plantName}`;
    if (tenant?.logo_url) avatarUrl = tenant.logo_url;
    else if (costProfile?.logo_url) avatarUrl = costProfile.logo_url;
  } else if (profile.role === "satellite_owner") {
    cards = SATELLITE_CARDS;

    // Obtener nombre comercial del taller y logo desde satellite_cost_profiles
    const { data: costProfile } = await supabase
      .from("satellite_cost_profiles")
      .select("commercial_name, logo_url")
      .eq("satellite_user_id", profile.id)
      .maybeSingle();

    const workshopName = costProfile?.commercial_name || "Mi Taller Satélite";
    if (costProfile?.logo_url) avatarUrl = costProfile.logo_url;

    if (!costProfile?.commercial_name) {
      bannerConfig = {
        isConfigured: false,
        missingMessage: "Tu taller satélite aún no tiene registrado su Nombre Comercial, maquinaria ni costos fijos. Complétalos para recibir órdenes de corte.",
        actionUrl: "/dashboard/satelite",
        actionText: "Configurar Mi Taller",
      };
    }

    // Obtener marcas vinculadas
    const { data: links } = await supabase
      .from("satellite_links")
      .select("tenants(name)")
      .eq("satellite_user_id", profile.id);

    if (links && links.length > 0) {
      const names = links.map((l: any) => l.tenants?.name).filter(Boolean).join(", ");
      linkInfo = `🏭 Taller: ${workshopName} | 🤝 Vinculado a Marcas: ${names}`;
    } else {
      linkInfo = `🏭 Taller: ${workshopName} (Independiente)`;
    }
  } else if (profile.role === "operator") {
    cards = OPERATOR_CARDS;
    if (profile.satellite_owner_id) {
      const [{ data: boss }, { data: workshopCost }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", profile.satellite_owner_id)
          .maybeSingle(),
        supabase
          .from("satellite_cost_profiles")
          .select("commercial_name")
          .eq("satellite_user_id", profile.satellite_owner_id)
          .maybeSingle(),
      ]);

      const workshopName = workshopCost?.commercial_name || (boss?.full_name ? `Taller de ${boss.full_name}` : "Desconocido");
      linkInfo = `🏭 Trabajando para el taller satélite: ${workshopName}`;
    } else {
      linkInfo = "💼 Operario Independiente";
    }
  } else if (profile.role === "superadmin") {
    cards = SUPERADMIN_CARDS;
    linkInfo = "👑 Cuenta de Administración Principal (SuperAdmin)";
  } else {
    redirect("/onboarding");
  }

  return (
    <div>
      {bannerConfig && (
        <SetupReminderBanner
          role={profile.role}
          isConfigured={bannerConfig.isConfigured}
          missingMessage={bannerConfig.missingMessage}
          actionUrl={bannerConfig.actionUrl}
          actionText={bannerConfig.actionText}
        />
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={profile.full_name}
              className="h-14 w-14 rounded-full border-2 border-cyan-500/50 object-cover shadow-lg shadow-cyan-500/10"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 border-2 border-slate-700 text-xl font-bold text-cyan-400">
              {profile.full_name.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Hola, {profile.full_name}</h1>
            <p className="mt-0.5 text-slate-400 text-sm">
              {profile.role === "operator"
                ? "Tu taller y tus ganancias, siempre a la mano."
                : "El estado de tu producción textil en un solo lugar."}
            </p>
            {linkInfo && (
              <p className="mt-2 text-xs font-semibold text-cyan-300 bg-cyan-950/60 inline-block px-3 py-1 rounded-md border border-cyan-500/30 shadow-sm">
                {linkInfo}
              </p>
            )}
          </div>
        </div>
        {profile.role !== "operator" && <InviteButton role={profile.role} />}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-cyan-500 hover:bg-slate-900 shadow-md hover:shadow-cyan-500/5"
          >
            <h2 className="font-semibold text-cyan-300">{c.title}</h2>
            <p className="mt-2 text-sm text-slate-400">{c.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
