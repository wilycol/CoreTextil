"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { VIDEO_GUIDES, type VideoGuideId } from "@/lib/videoGuides";

interface VideoGuideButtonProps {
  guideId: VideoGuideId;
  label?: string;
  variant?: "pill" | "compact";
  className?: string;
}

/**
 * Botón reutilizable "🎬 Ver guía" que abre un reproductor vertical 9:16 limpio
 * alojado en Cloudflare R2 ($0 Egress, 0 KB descargados hasta que el usuario abre el modal).
 */
export default function VideoGuideButton({
  guideId,
  label,
  variant = "pill",
  className = "",
}: VideoGuideButtonProps) {
  const [open, setOpen] = useState(false);
  const guide = VIDEO_GUIDES[guideId];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!guide) return null;

  const buttonText = label ?? `🎬 Ver guía (${guide.durationLabel})`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === "compact"
            ? `inline-flex items-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-950/60 px-2.5 py-1.5 text-xs font-extrabold text-indigo-200 transition hover:border-indigo-400 hover:bg-indigo-900/70 ${className}`
            : `inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-950/60 px-3 py-1.5 text-xs font-extrabold text-indigo-200 shadow-sm transition hover:border-indigo-400 hover:bg-indigo-900/70 ${className}`
        }
        title={guide.subtitle}
      >
        {buttonText}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={guide.title}
          >
            <div
              className="flex max-h-[94vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-indigo-500/40 bg-slate-950 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-indigo-300">
                      🎬 Video Guía · {guide.durationLabel}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-extrabold text-slate-100">{guide.title}</h3>
                  <p className="text-[11px] text-slate-400">{guide.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label="Cerrar video guía"
                >
                  ✕
                </button>
              </div>

              {/* Video 9:16 */}
              <div className="flex-1 overflow-y-auto bg-black">
                <div className="mx-auto w-full max-w-[300px] py-2">
                  <video
                    src={guide.videoUrl}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    className="aspect-[9/16] w-full rounded-xl border border-slate-800 bg-slate-950 shadow-lg"
                  />
                </div>

                {/* Resumen rápido */}
                {guide.highlights.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800 bg-slate-900/80 px-4 py-3 text-[11px] text-slate-300">
                    <p className="font-bold uppercase tracking-wider text-cyan-300 text-[10px]">
                      Qué aprenderás en esta guía:
                    </p>
                    {guide.highlights.map((h, i) => (
                      <p key={i} className="leading-snug">
                        • {h}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-slate-800 bg-slate-900/90 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-black text-white hover:bg-emerald-500"
                >
                  ✅ ¡Entendido, volver a trabajar!
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
