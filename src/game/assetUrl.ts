/**
 * Resolves public/ static asset paths to full URLs that work on root domains,
 * custom domains, AND subpath hosts such as GitHub Pages (/vice-coast/).
 * Producing absolute URLs also ensures Web Workers (e.g., Draco WASM decoder)
 * resolve assets reliably without failing on relative blob: worker origins.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  const rawBase = import.meta.env.BASE_URL || './';
  if (typeof window !== 'undefined') {
    try {
      const baseUrl = new URL(rawBase, window.location.href);
      return new URL(clean, baseUrl).href;
    } catch {
      // Fall through to relative string
    }
  }
  const normBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normBase}${clean}`;
}
