// Servicio compartido de "ADN de prenda" (lo usan la server action
// nueva-prenda y el endpoint API /api/v1/ai/explode-garment).

import { generateDNAFromImage, type VisionResult, type VisionPhotoInput } from "@/lib/vision";

export type ExplodeResult =
  | { ok: true; dna: VisionResult }
  | { ok: false; error: string };

export async function runExplodeGarment(input: {
  imageBase64?: string;
  mimeType?: string;
  photos?: VisionPhotoInput[];
  referenceCode: string;
  baseRateCop: number;
  hintName?: string;
}): Promise<ExplodeResult> {
  const photosList: VisionPhotoInput[] =
    input.photos && input.photos.length > 0
      ? input.photos
      : input.imageBase64 && input.mimeType
      ? [{ imageBase64: input.imageBase64, mimeType: input.mimeType, label: "Vista Principal" }]
      : [];

  if (photosList.length === 0) {
    return { ok: false, error: "No se proporcionó ninguna imagen válida." };
  }

  for (const p of photosList) {
    if (!p.imageBase64 || !p.mimeType?.startsWith("image/")) {
      return { ok: false, error: "Una o más imágenes tienen formato inválido." };
    }
    if (p.imageBase64.length > 7_000_000) {
      return { ok: false, error: "Una o más imágenes superan el límite de tamaño permitido." };
    }
  }

  try {
    const dna = await generateDNAFromImage({
      photos: photosList,
      imageBase64: photosList[0]?.imageBase64,
      mimeType: photosList[0]?.mimeType,
      referenceCode: input.referenceCode,
      baseRateCop: input.baseRateCop,
      hintName: input.hintName,
    });
    return { ok: true, dna };
  } catch (e: any) {
    return {
      ok: false,
      error:
        e?.message ??
        "El análisis de visión falló. Intenta de nuevo o usa la estimación local.",
    };
  }
}
