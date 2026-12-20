const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

// N'accepte qu'un chemin interne : un seul « / » initial, pas de « \ » ni de « // ».
// Une URL absolue n'est acceptée que si elle partage l'origine autorisée (Auth.js
// renvoie parfois http://hôte/materiel/id) ; elle est alors ramenée à son chemin.
export function safeCallbackPath(
  value: unknown,
  fallback = "/",
  allowedOrigin?: string,
): string {
  if (typeof value !== "string" || value.length === 0) return fallback;
  if (value.includes("\\") || CONTROL_CHARS.test(value)) return fallback;

  if (value.startsWith("/")) {
    if (value.startsWith("//")) return fallback;
    return value;
  }

  if (!allowedOrigin) return fallback;
  let expected: string;
  try {
    expected = new URL(allowedOrigin).origin;
  } catch {
    return fallback;
  }

  try {
    const url = new URL(value);
    if (url.origin !== expected) return fallback;
    if (url.pathname.startsWith("//")) return fallback;
    return `${url.pathname || "/"}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
