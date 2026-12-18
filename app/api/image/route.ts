import { RemoteImageError } from "@/lib/remote-image-guard";
import { fetchRemoteImage } from "@/lib/server/fetch-remote-image";

/**
 * Proxy d'images : récupère côté serveur une image donnée par URL, pour que le navigateur puisse lire
 * ses pixels (une image d'un autre site sans en-tête CORS rendrait le canvas illisible).
 * Ne stocke rien. Garde-fous dans `lib/server/fetch-remote-image.ts`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url");
  if (!url) return Response.json({ error: "Paramètre url manquant." }, { status: 400 });

  try {
    const { bytes, contentType } = await fetchRemoteImage(url);
    return new Response(bytes as Uint8Array<ArrayBuffer>, {
      headers: {
        "content-type": contentType,
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    const e = error instanceof RemoteImageError ? error : new RemoteImageError("Impossible de récupérer l'image.", 502);
    return Response.json({ error: e.message }, { status: e.status });
  }
}
