/** Peças comuns dos PDFs: sem foto de banco de imagens e sem emoji, para o PDF parecer da consultoria. */
export function escapePdf(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function initials(name: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "DC";
  return ((parts[0][0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Foto do personal; sem foto cadastrada, as iniciais na cor da marca. */
export function trainerAvatarHtml(avatarUrl: string | undefined, name: string, color: string, size = 56): string {
  const box = `width:${size}px;height:${size}px;border-radius:50%;border:2px solid ${color};flex-shrink:0;`;
  if (avatarUrl && /^(https?:|data:image\/|file:)/.test(avatarUrl)) {
    return `<img src="${escapePdf(avatarUrl)}" alt="Foto do personal" style="${box}object-fit:cover;" />`;
  }
  return `<div aria-label="Personal" style="${box}display:flex;align-items:center;justify-content:center;background:${color};color:#fff;font-weight:900;font-size:${Math.round(size * 0.36)}px;font-family:inherit;">${escapePdf(initials(name))}</div>`;
}

export function quoteHtml(quote: string, color: string): string {
  if (!quote.trim()) return "";
  return `<div style="margin-top:24px;padding:12px 16px;border-left:3px solid ${color};background:#f8fafc;border-radius:8px;font-size:12.5px;color:#334155;font-style:italic;page-break-inside:avoid">${escapePdf(quote)}</div>`;
}
