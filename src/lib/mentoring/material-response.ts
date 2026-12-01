import { canPreviewMaterial, type ParticipantMaterial } from "./participants";

export const materialHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };

export function materialResponse(metadata: ParticipantMaterial, bytes: Buffer, download: boolean) {
  const inline = !download && canPreviewMaterial(metadata.mime);
  const encoded = encodeURIComponent(metadata.name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...materialHeaders,
      "Content-Type": inline ? metadata.mime : "application/octet-stream",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
