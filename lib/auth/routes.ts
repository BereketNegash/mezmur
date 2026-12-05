/**
 * Which pages need a signed-in user. Anyone may browse the public song library, read public
 * songs and present them in the studio; adding songs and everything personal or church-wide
 * needs an account. Pages check again on the server — this only decides redirects.
 */
const SIGNED_IN_PREFIXES = ["/dashboard", "/settings", "/church", "/services", "/verses"];
const SONG_WRITE = /^\/songs\/(new|import)(\/|$)|^\/songs\/[^/]+\/edit(\/|$)/;

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** `rest` is the path after the locale prefix, e.g. "/songs/new". */
export function requiresSignIn(rest: string): boolean {
  return SIGNED_IN_PREFIXES.some((p) => under(rest, p)) || SONG_WRITE.test(rest);
}

/** Studio pages (no locale prefix). The quick studio is open to guests. */
export function studioRequiresSignIn(path: string): boolean {
  return !(path === "/studio/quick" || path === "/studio/quick/");
}
