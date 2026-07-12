/**
 * Turn a pasted share link into an embeddable player URL.
 *
 * Google Drive: https://drive.google.com/file/d/<id>/view?usp=sharing
 *   (or ...open?id=<id>) → .../file/d/<id>/preview — the video must be
 *   shared as "Anyone with the link can view".
 * YouTube: watch/short/youtu.be links → youtube.com/embed/<id>.
 * Anything else: null (the UI falls back to an open-in-new-tab link).
 */
export function videoEmbedUrl(url: string): string | null {
  const drive =
    url.match(/drive\.google\.com\/file\/d\/([\w-]+)/) ??
    url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([\w-]+)/);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;

  const yt =
    url.match(/youtu\.be\/([\w-]{6,})/) ??
    url.match(/youtube\.com\/watch\?[^#]*\bv=([\w-]{6,})/) ??
    url.match(/youtube\.com\/shorts\/([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;

  return null;
}
