import { lookup, type LookupAddress } from "node:dns";
import { Agent, fetch } from "undici";
import {
  checkImageContentType,
  checkRemoteUrl,
  isPublicAddress,
  REMOTE_IMAGE_LIMITS,
  RemoteImageError,
} from "../remote-image-guard";

class PrivateAddressError extends Error {}

/**
 * Résolution DNS filtrée, branchée sur la connexion elle-même : l'adresse contrôlée est celle à laquelle
 * on se connecte réellement (pas de fenêtre entre vérification et connexion, donc pas de DNS rebinding).
 */
function guardedLookup(
  hostname: string,
  options: { all?: boolean; family?: number },
  callback: (error: Error | null, address: string | LookupAddress[], family?: number) => void,
) {
  lookup(hostname, { all: true, family: options.family }, (error, addresses) => {
    if (error) return callback(error, []);
    if (addresses.length === 0 || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(new PrivateAddressError(hostname), []);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

const agent = new Agent({ connect: { lookup: guardedLookup as never } });

/** Récupère une image distante pour l'utilisateur, avec les garde-fous SSRF et les limites du proxy. */
export async function fetchRemoteImage(rawUrl: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  let url = checkRemoteUrl(rawUrl);
  const signal = AbortSignal.timeout(REMOTE_IMAGE_LIMITS.timeoutMs);

  for (let hop = 0; ; hop++) {
    let response;
    try {
      response = await fetch(url, {
        dispatcher: agent,
        redirect: "manual",
        signal,
        headers: { accept: "image/*", "user-agent": "ColorSquirrel/1.0 (+image proxy)" },
      });
    } catch (error) {
      throw toRemoteError(error);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop >= REMOTE_IMAGE_LIMITS.maxRedirects) {
        throw new RemoteImageError("Trop de redirections.", 502);
      }
      // Chaque étape de redirection repasse par les mêmes contrôles.
      url = checkRemoteUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) {
      throw new RemoteImageError(`Le site a répondu ${response.status}.`, 502);
    }

    const contentType = checkImageContentType(response.headers.get("content-type"));
    const declared = Number(response.headers.get("content-length"));
    if (declared > REMOTE_IMAGE_LIMITS.maxBytes) throw tooLarge();
    return { bytes: await readCapped(response.body as ReadableStream<Uint8Array> | null, signal), contentType };
  }
}

async function readCapped(body: ReadableStream<Uint8Array> | null, signal: AbortSignal): Promise<Uint8Array> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > REMOTE_IMAGE_LIMITS.maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } catch (error) {
    throw signal.aborted ? toRemoteError(signal.reason) : toRemoteError(error);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

const tooLarge = () => new RemoteImageError("Image trop lourde (15 Mo maximum).", 413);

function toRemoteError(error: unknown): RemoteImageError {
  if (error instanceof RemoteImageError) return error;
  const chain: unknown[] = [];
  for (let e: unknown = error; e && chain.length < 5; e = (e as { cause?: unknown }).cause) chain.push(e);
  if (chain.some((e) => e instanceof PrivateAddressError)) {
    return new RemoteImageError("Cette adresse pointe vers un réseau privé.", 400);
  }
  if (chain.some((e) => e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))) {
    return new RemoteImageError("Le site met trop de temps à répondre.", 504);
  }
  if (chain.some((e) => (e as { code?: string }).code === "ENOTFOUND")) {
    return new RemoteImageError("Ce site est introuvable.", 502);
  }
  return new RemoteImageError("Impossible de récupérer l'image.", 502);
}
