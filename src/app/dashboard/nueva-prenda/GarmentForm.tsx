"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { inferGarmentDNA, type GarmentDNA } from "@/lib/ai";
import { formatCop } from "@/lib/cop";
import { createGarment, analyzeGarmentWithAI } from "./actions";
import type { AIQuotaStatus } from "@/lib/services/aiQuota";

type Preview = {
  source: "local" | "gemini" | "fallback";
  note: string | null;
  dna: GarmentDNA;
};

const MAX_DIM = 1280; // Redimensionado en el navegador antes de enviar

function fileToResizedBase64(
  file: File,
  maxDim: number
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve({
          base64: canvas.toDataURL(mimeType, 0.85).split(",")[1],
          mimeType,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// Guía fotográfica visual con placeholders prefabricados de alta resolución (Universal para Superior e Inferior)
const PHOTO_GUIDE_STEPS = [
  {
    step: 1,
    title: "Foto 1: Vista Frontal Extendida",
    desc: "Extiende la prenda plana en un mesón. Si es superior (camisa/franela/chaqueta), ubica las mangas a 45°. Si es inferior (pantalón/short/falda), abre las botas y aplana la pretina.",
    tip: "📏 Coloca la cinta métrica a un costado para activar la Escala Industrial 1:1.",
    icon: "👕",
    image: "/photo_guides/guide_step_1.jpg",
  },
  {
    step: 2,
    title: "Foto 2: Vista Trasera / Reverso Estructural",
    desc: "Voltea la prenda por detrás. En superior: escanea espalda completa, canesú o pinzas. En inferior: escanea tiro posterior, cotilla, pretina trasera y bolsillos de parche/ojal.",
    tip: "Mantén la prenda extendida sin arrugas ni pliegues para registrar uniones y pinzas.",
    icon: "🔄",
    image: "/photo_guides/guide_step_2.jpg",
  },
  {
    step: 3,
    title: "Foto 3: Uniones Estructurales (Sisas / Entrepierna / Costados)",
    desc: "Acercamiento a las uniones maestras. En superior: unión de sisa y manga para ver la curva del molde. En inferior: unión de tiro, entrepierna y costados laterales de bota.",
    tip: "Buena iluminación evita sombras engañosas en la costura de ensamble.",
    icon: "🔍",
    image: "/photo_guides/guide_step_3.jpg",
  },
  {
    step: 4,
    title: "Foto 4: Ajuste y Cierres (Cuello / Rib / Perilla / Pretina / Jota)",
    desc: "Foto cercana al sistema de ajuste superior o cierre. En superior: escote redondo, rib, perilla polo con botones o cremallera. En inferior: pretina, pasadores, cremallera frontal o jota de cierre.",
    tip: "Permite clasificar si requiere sesgar, encauchar, perillar o montar pretina/cierre.",
    icon: "👔",
    image: "/photo_guides/guide_step_4.jpg",
  },
  {
    step: 5,
    title: "Foto 5: Costura Interna, Bolsillos y Acabados",
    desc: "Voltea un dobladillo o costura interna por el revés para identificar la puntada exacta (Overlock vs Collarín), o enfoca detalles de bolsillos, forros, vivos y presillas.",
    tip: "La IA detectará automáticamente si es Fileteadora 504 (Overlock), Collarín 406 o Plana 301.",
    icon: "🪡",
    image: "/photo_guides/guide_step_5.jpg",
  },
];

// Definición técnica de las 5 perspectivas industriales universales (Camisa, Pantalón, Short, etc.)
const GARMENT_PHOTO_SLOTS = [
  {
    step: 1,
    key: "frente",
    title: "Foto 1: Frente",
    subtitle: "Vista Frontal Extendida",
    icon: "👕",
    tip: "Superior: mangas a 45° • Inferior: botas extendidas",
  },
  {
    step: 2,
    key: "espalda",
    title: "Foto 2: Espalda",
    subtitle: "Trasera / Reverso Estructural",
    icon: "🔄",
    tip: "Espalda con canesú o tiro posterior con bolsillos",
  },
  {
    step: 3,
    key: "uniones",
    title: "Foto 3: Uniones",
    subtitle: "Sisas / Mangas / Entrepierna / Costados",
    icon: "🔍",
    tip: "Unión de sisa a manga o tiro y entrepierna",
  },
  {
    step: 4,
    key: "cierres_cuello",
    title: "Foto 4: Cierres / Pretina",
    subtitle: "Cuello / Rib / Perilla / Pretina / Jota",
    icon: "👔",
    tip: "Rib, perilla polo, o pretina con jota y cierre",
  },
  {
    step: 5,
    key: "costura_detalles",
    title: "Foto 5: Costura / Detalles",
    subtitle: "Revés de Puntada / Bolsillos / Acabados",
    icon: "🪡",
    tip: "Macro de puntada interna (filete/collarín) o bolsillo",
  },
];

export default function GarmentForm({
  initialQuota,
}: {
  initialQuota?: AIQuotaStatus;
}) {
  const [quota, setQuota] = useState<AIQuotaStatus | undefined>(initialQuota);
  const [name, setName] = useState("");
  const [referenceCode, setReferenceCode] = useState(
    () => `REF-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  );
  const [baseRate, setBaseRate] = useState("4000");
  const [activeGuideStep, setActiveGuideStep] = useState<number>(1);
  const [showPhotoGuide, setShowPhotoGuide] = useState<boolean>(true);
  const [gpuStatus, setGpuStatus] = useState<"idle" | "booting" | "online">("idle");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [pending, startTransition] = useTransition();

  // Almacena la foto asignada a cada slot exacto (1 a 5)
  const [photoSlots, setPhotoSlots] = useState<
    Record<number, { base64: string; mimeType: string; url: string } | null>
  >({
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  });

  const [activeSlotTarget, setActiveSlotTarget] = useState<number>(1);
  const cameraSlotInputRef = useRef<HTMLInputElement | null>(null);
  const fileSlotInputRef = useRef<HTMLInputElement | null>(null);

  const filledSlots = GARMENT_PHOTO_SLOTS.filter(
    (s) => photoSlots[s.step] !== null
  );
  const totalFilled = filledSlots.length;

  const triggerCameraForSlot = (stepNumber: number) => {
    setActiveSlotTarget(stepNumber);
    setActiveGuideStep(stepNumber);
    if (cameraSlotInputRef.current) {
      cameraSlotInputRef.current.value = "";
      cameraSlotInputRef.current.click();
    }
  };

  const triggerGalleryForSlot = (stepNumber: number) => {
    setActiveSlotTarget(stepNumber);
    setActiveGuideStep(stepNumber);
    if (fileSlotInputRef.current) {
      fileSlotInputRef.current.value = "";
      fileSlotInputRef.current.click();
    }
  };

  const handleSlotFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    try {
      const resized = await fileToResizedBase64(file, MAX_DIM);
      setPhotoSlots((prev) => ({
        ...prev,
        [activeSlotTarget]: {
          ...resized,
          url: `data:${resized.mimeType};base64,${resized.base64}`,
        },
      }));
      setPreview(null);
      setError(null);

      // Sugerir el siguiente slot no completado
      const nextEmpty = GARMENT_PHOTO_SLOTS.find(
        (s) => s.step > activeSlotTarget && photoSlots[s.step] === null
      );
      if (nextEmpty) {
        setActiveGuideStep(nextEmpty.step);
      }
    } catch (err: any) {
      setError(err?.message ?? "Error procesando la imagen.");
    } finally {
      if (cameraSlotInputRef.current) cameraSlotInputRef.current.value = "";
      if (fileSlotInputRef.current) fileSlotInputRef.current.value = "";
    }
  };

  const removePhotoFromSlot = (stepNumber: number) => {
    setPhotoSlots((prev) => ({
      ...prev,
      [stepNumber]: null,
    }));
    setPreview(null);
  };

  const clearAllSlots = () => {
    setPhotoSlots({ 1: null, 2: null, 3: null, 4: null, 5: null });
    setPreview(null);
  };

  // Historial simulado de escaneos guardados en borrador
  const [scanHistory] = useState([
    {
      id: "scan-1",
      name: "Franela Básica Cuello Redondo",
      ref: "REF-FRAN-01",
      date: "Hoy 08:30 AM",
      partsCount: 5,
      samMinutes: 22.4,
      status: "Borrador IA",
    },
    {
      id: "scan-2",
      name: "Chaqueta Sport Impermeable",
      ref: "REF-CHQ-09",
      date: "Ayer 04:15 PM",
      partsCount: 8,
      samMinutes: 38.0,
      status: "En Inspección",
    },
  ]);

  function buildLocalPreview() {
    return inferGarmentDNA({
      name,
      referenceCode: referenceCode.trim().toUpperCase(),
      baseRateCop: Number(baseRate) || 2500,
    });
  }

  function generatePreview() {
    if (!name.trim() || !referenceCode.trim()) {
      setError("Escribe el nombre y la referencia de la prenda.");
      return;
    }
    setError(null);
    setPreview({ source: "local", note: null, dna: buildLocalPreview() });
  }

  async function analyzeWithAI() {
    if (!name.trim() || !referenceCode.trim()) {
      setError("Escribe el nombre y la referencia de la prenda.");
      return;
    }

    const uploadedPhotos = GARMENT_PHOTO_SLOTS.filter(
      (s) => photoSlots[s.step] !== null
    ).map((s) => {
      const p = photoSlots[s.step]!;
      return {
        imageBase64: p.base64,
        mimeType: p.mimeType,
        label: `${s.title}: ${s.subtitle}`,
      };
    });

    if (uploadedPhotos.length === 0) {
      setError("Debes subir al menos la Foto 1 (Vista Frontal) para iniciar el análisis con IA.");
      return;
    }

    if (quota && !quota.allowed) {
      setError(
        quota.reason ||
        "Has alcanzado tu cuota semanal de 2 análisis con IA. Se renueva el lunes a las 00:00 o adquiere el plan Pro para análisis ilimitados."
      );
      return;
    }

    setError(null);
    setAnalyzing(true);
    setGpuStatus("online");

    try {
      const res = await analyzeGarmentWithAI({
        photos: uploadedPhotos,
        imageBase64: uploadedPhotos[0].imageBase64,
        mimeType: uploadedPhotos[0].mimeType,
        referenceCode: referenceCode.trim().toUpperCase(),
        baseRateCop: Number(baseRate) || 4000,
        hintName: name.trim(),
      });

      if (!res.ok) {
        setError(res.error);
        setAnalyzing(false);
        return;
      }

      setPreview({
        source: "gemini",
        note: null,
        dna: {
          parts: res.dna.parts,
          operations: res.dna.operations,
          totalSamMinutes: res.dna.totalSamMinutes,
          suggestedRetailPrice: res.dna.suggestedRetailPrice,
          materials: res.dna.materials,
          materialsCostCop: res.dna.materialsCostCop,
        },
      });

      if (quota && res.remaining !== "unlimited") {
        setQuota({
          ...quota,
          used: quota.used + 1,
          remaining: res.remaining,
          allowed: res.remaining > 0,
        });
      }

      setAnalyzing(false);
    } catch (err: any) {
      setError(err.message ?? "Error conectando con el Vision Engine de Google Gemini.");
      setAnalyzing(false);
    }
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const dnaPayload = preview
        ? {
          name: name.trim(),
          totalSamMinutes: preview.dna.totalSamMinutes,
          suggestedRetailPrice: preview.dna.suggestedRetailPrice,
          parts: preview.dna.parts,
          operations: preview.dna.operations,
          materials: preview.dna.materials,
        }
        : null;

      const res = await createGarment({
        name: name.trim(),
        referenceCode: referenceCode.trim().toUpperCase(),
        baseRateCop: Number(baseRate) || 4000,
        dna: dnaPayload,
      });
      if (!res.ok) setError(res.error ?? "Error inesperado");
    });
  }

  const machineLabel: Record<string, string> = {
    plana: "Plana",
    fileteadora: "Fileteadora",
    collarin: "Collarín",
  };

  return (
    <div className="space-y-6">
      {/* Campos de Nombre, Referencia y Destajo */}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          <span className="mb-1 block text-slate-400">Nombre de la prenda</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej: Franela Básica Cuello Redondo"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-400">Referencia</span>
          <input
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
            placeholder="Ej: BML-01"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-400">Destajo total (COP)</span>
          <input
            value={baseRate}
            onChange={(e) => setBaseRate(e.target.value)}
            inputMode="numeric"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
          />
        </label>
      </div>

      {/* GUÍA INTERACTIVA DE TOMA FOTOGRÁFICA CON PLACEHOLDERS VISUALES HD */}
      <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">📸</span>
            <div>
              <h2 className="text-sm font-bold text-white">
                Guía Visual de Fotografía para Inspección IA (Piloto Marcas & Diseñadores)
              </h2>
              <p className="text-xs text-slate-400">
                Sigue estos ejemplos de referencia para obtener 100% de precisión en el despiece de tu prenda.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/guias/vision-engine"
              target="_blank"
              className="rounded-lg bg-cyan-600/30 border border-cyan-500/40 px-3 py-1 text-xs font-bold text-cyan-300 hover:bg-cyan-600/50 transition flex items-center gap-1.5"
            >
              <span>✨ Generar fotos con ChatGPT</span>
            </Link>
            <button
              onClick={() => setShowPhotoGuide(!showPhotoGuide)}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold"
            >
              {showPhotoGuide ? "Ocultar guía ▲" : "Ver guía visual ▼"}
            </button>
          </div>
        </div>

        {showPhotoGuide && (
          <div className="mt-4">
            {/* Pestañas de selección de paso */}
            <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
              {PHOTO_GUIDE_STEPS.map((s) => (
                <button
                  key={s.step}
                  onClick={() => setActiveGuideStep(s.step)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${activeGuideStep === s.step
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-md shadow-cyan-500/10"
                    : "bg-slate-800/60 text-slate-400 hover:text-white"
                    }`}
                >
                  <span>{s.icon}</span>
                  <span>{s.title.split(":")[0]}</span>
                </button>
              ))}
            </div>

            {/* Contenido con Placeholder Visual HD */}
            {PHOTO_GUIDE_STEPS.filter((s) => s.step === activeGuideStep).map((s) => (
              <div key={s.step} className="mt-4 grid gap-5 sm:grid-cols-12 items-center rounded-xl border border-slate-800 bg-slate-950 p-4 animate-in fade-in">
                {/* Imagen Placeholder HD */}
                <div className="sm:col-span-5 relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900 aspect-video sm:aspect-square flex items-center justify-center group">
                  <img
                    src={s.image}
                    alt={s.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 left-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-slate-800">
                    Ejemplo Visual #{s.step}
                  </span>
                </div>

                {/* Explicación y Tip Técnico */}
                <div className="sm:col-span-7 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{s.icon}</span>
                    <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">{s.title}</h3>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{s.desc}</p>
                  <p className="text-xs font-semibold text-emerald-400 bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-500/30 inline-block">
                    {s.tip}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Zona de Carga de Fotos Guiada por Perspectivas (1 a 5 slots) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-200">
                Fotos de la prenda (Secuencia Técnica de 1 a 5 perspectivas)
              </h2>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${totalFilled === 5
                ? "bg-emerald-950/80 text-emerald-400 border-emerald-800/60"
                : totalFilled > 0
                  ? "bg-cyan-950/80 text-cyan-400 border-cyan-800/60"
                  : "bg-slate-800 text-slate-400 border-slate-700"
                }`}>
                {totalFilled}/5 perspectivas cargadas
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Sube las fotos una a una según la perspectiva indicada. Puedes reemplazar o eliminar cualquier foto individualmente sin afectar las demás.
            </p>
          </div>

          {totalFilled > 0 && (
            <button
              type="button"
              onClick={clearAllSlots}
              className="text-xs text-rose-400 hover:text-rose-300 font-medium px-2 py-1 transition"
            >
              Vaciar todas las fotos
            </button>
          )}
        </div>

        {/* Inputs ocultos para Cámara y Galería */}
        <input
          ref={cameraSlotInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleSlotFile(e.target.files)}
        />
        <input
          ref={fileSlotInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleSlotFile(e.target.files)}
        />

        {/* Grid de las 5 Casillas (Slots) */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {GARMENT_PHOTO_SLOTS.map((slot) => {
            const currentPhoto = photoSlots[slot.step];
            const isGuideActive = activeGuideStep === slot.step;

            return (
              <div
                key={slot.step}
                onClick={() => setActiveGuideStep(slot.step)}
                className={`relative flex flex-col justify-between rounded-xl border p-3 transition-all cursor-pointer ${currentPhoto
                  ? "border-cyan-500/60 bg-slate-950 shadow-md shadow-cyan-950/30"
                  : isGuideActive
                    ? "border-dashed border-cyan-400/80 bg-cyan-950/20"
                    : "border-dashed border-slate-700/80 bg-slate-900/30 hover:border-slate-600"
                  }`}
              >
                {/* Cabecera del Slot */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">{slot.icon}</span>
                    <span className="text-xs font-bold text-slate-200">
                      {slot.title}
                    </span>
                  </div>
                  {currentPhoto ? (
                    <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400 border border-emerald-800">
                      ✓ Lista
                    </span>
                  ) : (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400">
                      Paso {slot.step}
                    </span>
                  )}
                </div>

                {/* Vista Previa o Contenedor de Captura */}
                {currentPhoto ? (
                  <div className="mt-2.5 flex flex-col items-center">
                    <div className="relative group w-full aspect-square max-h-36 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                      <img
                        src={currentPhoto.url}
                        alt={slot.title}
                        className="h-full w-full object-cover"
                      />
                      {/* Botón flotante para eliminar foto de este slot */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removePhotoFromSlot(slot.step);
                        }}
                        title="Eliminar esta foto"
                        className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow-md hover:bg-rose-500 active:scale-90 transition"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Botones para Reemplazar */}
                    <div className="mt-2 flex w-full gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerCameraForSlot(slot.step);
                        }}
                        className="flex-1 rounded-md border border-cyan-500/40 bg-cyan-950/40 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-900/60 transition"
                      >
                        📷 Repetir
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerGalleryForSlot(slot.step);
                        }}
                        className="flex-1 rounded-md border border-slate-700 bg-slate-800/60 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 transition"
                      >
                        🖼️ Cambiar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-col items-center justify-center py-4 text-center">
                    <p className="text-[11px] font-semibold text-slate-300 leading-tight">
                      {slot.subtitle}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {slot.tip}
                    </p>

                    <div className="mt-3 flex w-full flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerCameraForSlot(slot.step);
                        }}
                        className="w-full flex items-center justify-center gap-1 rounded-lg border border-cyan-500/50 bg-cyan-950/50 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/70 transition shadow-sm"
                      >
                        <span>📷</span> Tomar foto
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerGalleryForSlot(slot.step);
                        }}
                        className="w-full flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 transition"
                      >
                        <span>🖼️</span> Galería
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Alerta de Cuota y Botón de Análisis */}
        <div className="mt-5 flex flex-col gap-3">
          {quota && !quota.allowed && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <p className="font-semibold">⚠️ Cuota gratuita semanal alcanzada ({quota.limit}/{quota.limit})</p>
              <p className="mt-0.5 text-slate-300">
                Has utilizado tus 2 análisis con IA de esta semana. Tu cuota se renueva automáticamente cada lunes a las 00:00.
              </p>
            </div>
          )}

          <button
            onClick={analyzeWithAI}
            disabled={analyzing || totalFilled === 0 || (quota ? !quota.allowed : false)}
            className="rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/20 transition hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {analyzing
              ? `✨ Vision Engine: Analizando ${totalFilled} perspectiva(s) con Gemini IA (despiece + máquinas + SAM)...`
              : totalFilled === 0
                ? "📸 Sube al menos la Foto 1 (Frente) para iniciar el análisis con IA"
                : quota && !quota.allowed
                  ? "🔒 Cuota semanal alcanzada (2/2) — Renueva el lunes"
                  : `✨ Analizar con Vision Engine IA (${totalFilled} de 5 perspectivas cargadas)`}
          </button>
        </div>
      </div>

      {/* HISTORIAL DE ESCANEOS Y BORRADORES DE DISEÑADOR */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>📜</span> Historial de Escaneos y Borradores de Diseños
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Revisa tus inspecciones previas y prototipos analizados sin enviar a corte todavía.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono">{scanHistory.length} escaneos guardados</span>
        </div>

        <div className="mt-3 space-y-2">
          {scanHistory.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3 hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-xs text-white">{s.name}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-cyan-400">
                    {s.ref}
                  </span>
                  <span className="rounded bg-amber-500/20 text-amber-300 px-2 py-0.5 text-[10px] font-bold border border-amber-500/30">
                    {s.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {s.date} • {s.partsCount} Piezas identificadas • {s.samMinutes} min SAM
                </p>
              </div>

              <button
                onClick={() => {
                  setName(s.name);
                  setReferenceCode(s.ref);
                }}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800"
              >
                Cargar en Formulario →
              </button>
            </div>
          ))}
        </div>
      </div>

      <button
        onClick={generatePreview}
        className="rounded-lg border border-cyan-600 px-4 py-2 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-950"
      >
        Generar ADN (estimación local, sin foto)
      </button>

      {error && <p className="text-sm text-red-400 font-semibold bg-red-950/40 p-3 rounded-xl border border-red-500/30">{error}</p>}

      {preview && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {preview.source === "gemini" && (
              <span className="rounded-full bg-indigo-950 px-3 py-1 text-xs font-semibold text-indigo-300">
                ✨ Analizado con IA de visión
              </span>
            )}
            {preview.source === "fallback" && (
              <span className="rounded-full bg-amber-950 px-3 py-1 text-xs font-semibold text-amber-300">
                Estimación local (IA no configurada)
              </span>
            )}
            <span>
              Tiempo total:{" "}
              <b className="text-cyan-300">{preview.dna.totalSamMinutes} min</b>
            </span>
            <span>
              Destajo/pje sugerido:{" "}
              <b className="text-cyan-300">
                {formatCop(preview.dna.suggestedRetailPrice)}
              </b>
            </span>
          </div>
          {preview.note && (
            <p className="rounded-lg bg-amber-950/50 px-3 py-2 text-xs text-amber-300">
              {preview.note}
            </p>
          )}

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-300">
              Despiece
            </h3>
            <ul className="space-y-1 text-sm text-slate-400">
              {preview.dna.parts.map((p) => (
                <li key={p.part_code}>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-300">
                    {p.part_code}
                  </code>{" "}
                  {p.name} · {p.material_type}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-300">
              Ruta de máquinas y destajo
            </h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-1">Paso</th>
                  <th>Operación</th>
                  <th>Máquina</th>
                  <th className="text-right">SAM (min)</th>
                  <th className="text-right">Tarifa</th>
                </tr>
              </thead>
              <tbody className="text-slate-300">
                {preview.dna.operations.map((o) => (
                  <tr key={o.step_order} className="border-t border-slate-800">
                    <td className="py-1">{o.step_order}</td>
                    <td>{o.operation_name}</td>
                    <td>{machineLabel[o.machine_type]}</td>
                    <td className="text-right">{o.sam_minutes}</td>
                    <td className="text-right">{formatCop(o.base_rate_cop)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            onClick={submit}
            disabled={pending}
            className="w-full rounded-lg bg-cyan-600 px-4 py-3 font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50 shadow-lg shadow-cyan-600/20"
          >
            {pending ? "Guardando…" : "Guardar prenda y crear orden de corte"}
          </button>
        </div>
      )}
    </div>
  );
}
