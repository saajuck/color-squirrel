import ipaddr from "ipaddr.js";

/** Limites du proxy d'images distantes. */
export const REMOTE_IMAGE_LIMITS = {
  maxBytes: 15 * 1024 * 1024,
  timeoutMs: 10_000,
  maxRedirects: 5,
} as const;

export class RemoteImageError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Seules les adresses publiques routables sont autorisées (classe « unicast » d'ipaddr.js) :
 * tout le reste — privé, loopback, link-local (dont 169.254.169.254, les métadonnées cloud),
 * CGNAT, multicast, réservé, IPv4 encapsulée dans IPv6… — est refusé.
 */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  return ipaddr.process(address).range() === "unicast";
}

/** Vérifie une URL fournie par l'utilisateur avant toute requête (et à chaque redirection). */
export function checkRemoteUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new RemoteImageError("Adresse invalide.", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new RemoteImageError("Seules les adresses http et https sont acceptées.", 400);
  }
  if (url.username || url.password) {
    throw new RemoteImageError("Les adresses avec identifiants ne sont pas acceptées.", 400);
  }
  // Une IP écrite en clair ne passe pas par la résolution DNS : on la contrôle ici.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(host) && !isPublicAddress(host)) {
    throw new RemoteImageError("Cette adresse pointe vers un réseau privé.", 400);
  }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new RemoteImageError("Cette adresse pointe vers un réseau privé.", 400);
  }
  return url;
}

export function checkImageContentType(contentType: string | null): string {
  const type = contentType?.split(";")[0].trim().toLowerCase() ?? "";
  // SVG exclu : c'est un document qui peut contenir du script, pas une image matricielle.
  if (!type.startsWith("image/") || type === "image/svg+xml") {
    throw new RemoteImageError("Cette adresse ne renvoie pas une image.", 415);
  }
  return type;
}
