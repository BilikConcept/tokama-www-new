/* eslint-disable @typescript-eslint/no-explicit-any */
// Generator grafik social media TOKAMA (posty 4:5, 1:1 i stories 9:16) rysowany na <canvas>.

export type Row = Record<string, any>;
export type FormatKey = "post" | "square" | "story";
export type TemplateKey = "editorial" | "price" | "minimal";
export type ThemeKey = "dark" | "light";
export type SourceKind = "package" | "article" | "custom";

export const FORMATS: Record<FormatKey, { label: string; hint: string; width: number; height: number }> = {
  post: { label: "Post 4:5", hint: "Instagram / Facebook feed", width: 1080, height: 1350 },
  square: { label: "Post 1:1", hint: "Kwadrat", width: 1080, height: 1080 },
  story: { label: "Story 9:16", hint: "Instagram / Facebook stories, reels cover", width: 1080, height: 1920 },
};

export const TEMPLATES: Record<TemplateKey, string> = { editorial: "Editorial", price: "Cena", minimal: "Minimal" };
export const INK = "#20211e";
export const SAND = "#f1eee7";
export const SERIF = "Georgia, 'Times New Roman', serif";
export const SANS = "Arial, Helvetica, sans-serif";
export const HASHTAGS = "#tokama #domkinadjeziorem #pojezierzeilawskie #ilawa #jeziorak #windyki #weekendnadjeziorem #slowtravel";

export type Fields = { eyebrow: string; headline: string; subline: string; price: string; priceBefore: string; cta: string };

export function money(cents?: number | null, currency = "PLN") {
  if (!cents) return "";
  return new Intl.NumberFormat("pl-PL", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

export function formatDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" }).format(new Date(`${value}T12:00:00Z`));
}

export function packagePeriod(item: Row) {
  if (item.valid_from && item.valid_to) return `${formatDate(item.valid_from)} — ${formatDate(item.valid_to)}`;
  if (item.valid_from) return `od ${formatDate(item.valid_from)}`;
  if (item.valid_to) return `do ${formatDate(item.valid_to)}`;
  return "";
}

export function fieldsFor(kind: SourceKind, item: Row | null): Fields {
  if (kind === "package" && item) {
    const now = Number(item.package_price_cents || 0);
    const before = Number(item.regular_price_cents || 0);
    return {
      eyebrow: (item.eyebrow || "PAKIET TOKAMA").toUpperCase(),
      headline: item.name || "",
      subline: [packagePeriod(item), item.min_nights ? `min. ${item.min_nights} ${item.min_nights === 1 ? "noc" : "noce"}` : ""].filter(Boolean).join(" · "),
      price: money(now, item.currency),
      priceBefore: before > now ? money(before, item.currency) : "",
      cta: "Rezerwacja: tokama.pl",
    };
  }
  if (kind === "article" && item) {
    return { eyebrow: (item.eyebrow || "TOKAMA JOURNAL").toUpperCase(), headline: item.title || "", subline: item.excerpt || "", price: "", priceBefore: "", cta: "Nowy artykuł · link w bio" };
  }
  return { eyebrow: "TOKAMA", headline: "Zatrzymaj się bliżej natury.", subline: "Domki nad jeziorem Łabędź · Windyki koło Iławy", price: "", priceBefore: "", cta: "tokama.pl" };
}

export function captionFor(kind: SourceKind, item: Row | null, fields: Fields) {
  if (kind === "package" && item) {
    const priceLine = fields.price ? `Cena pakietu: ${fields.price}${fields.priceBefore ? ` (cena przed: ${fields.priceBefore})` : ""}.` : "";
    return [
      fields.headline,
      item.short_description || item.headline || "",
      [priceLine, fields.subline ? `Termin: ${fields.subline}.` : ""].filter(Boolean).join("\n"),
      `Szczegóły i rezerwacja: tokama.pl/pakiety/${item.slug}`,
      HASHTAGS,
    ].filter(Boolean).join("\n\n");
  }
  if (kind === "article" && item) {
    return [fields.headline, item.excerpt || "", `Cały artykuł: tokama.pl/blog/${item.slug}`, HASHTAGS].filter(Boolean).join("\n\n");
  }
  return [fields.headline, fields.subline, "Rezerwacja: tokama.pl", HASHTAGS].filter(Boolean).join("\n\n");
}

export type Background = { source: CanvasImageSource; width: number; height: number } | null;

export function loadImage(url: string): Promise<Background> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("Nie udało się wczytać zdjęcia."));
    image.src = url;
  });
}

export function loadVideoFrame(url: string): Promise<Background> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 2) / 2); };
    video.onseeked = () => resolve({ source: video, width: video.videoWidth, height: video.videoHeight });
    video.onerror = () => reject(new Error("Nie udało się wczytać klatki z nagrania."));
    video.src = url;
  });
}

export async function loadLogo(color: string): Promise<HTMLImageElement | null> {
  try {
    const svg = await fetch("/tokama-logo.svg").then(response => response.text());
    const tinted = svg.replace(/#0a0200/gi, color);
    const url = URL.createObjectURL(new Blob([tinted], { type: "image/svg+xml" }));
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(); image.src = url; });
    return image;
  } catch { return null; }
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

export function fitText(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, maxWidth: number, maxLines: number, start: number, min: number) {
  let size = start;
  let lines: string[] = [];
  while (size >= min) {
    ctx.font = font(size);
    lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) break;
    size -= 4;
  }
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s,.;:]+$/, "")}…`; }
  return { size, lines };
}

export function letterSpaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "center" = "left") {
  const chars = [...text];
  const total = chars.reduce((sum, char) => sum + ctx.measureText(char).width + spacing, -spacing);
  let cursor = align === "center" ? x - total / 2 : x;
  const previous = ctx.textAlign;
  ctx.textAlign = "left";
  for (const char of chars) { ctx.fillText(char, cursor, y); cursor += ctx.measureText(char).width + spacing; }
  ctx.textAlign = previous;
}

export function drawCover(ctx: CanvasRenderingContext2D, background: Background, width: number, height: number, focusY: number) {
  if (!background) return;
  const scale = Math.max(width / background.width, height / background.height);
  const drawWidth = background.width * scale;
  const drawHeight = background.height * scale;
  const x = (width - drawWidth) / 2;
  const y = (height - drawHeight) * focusY;
  ctx.drawImage(background.source, x, y, drawWidth, drawHeight);
}

export function drawPrice(ctx: CanvasRenderingContext2D, fields: Fields, x: number, y: number, size: number, color: string, align: "left" | "center") {
  if (!fields.price) return y;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  if (fields.priceBefore) {
    ctx.font = `400 ${Math.round(size * 0.46)}px ${SANS}`;
    ctx.globalAlpha = 0.72;
    const label = `Cena przed: ${fields.priceBefore}`;
    ctx.fillText(label, x, y);
    const labelWidth = ctx.measureText(label).width;
    const priceWidth = ctx.measureText(fields.priceBefore).width;
    const lineEnd = align === "center" ? x + labelWidth / 2 : x + labelWidth;
    ctx.fillRect(lineEnd - priceWidth, y - size * 0.15, priceWidth, Math.max(2, size * 0.035));
    ctx.globalAlpha = 1;
    y += size * 1.05;
  }
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillText(fields.price, x, y);
  return y + size * 0.5;
}

export function drawCta(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, pill: string, label: string, align: "left" | "center") {
  if (!text) return y;
  ctx.font = `700 26px ${SANS}`;
  const padding = 34;
  const caps = text.toUpperCase();
  const spacing = 3;
  const textWidth = [...caps].reduce((sum, char) => sum + ctx.measureText(char).width + spacing, -spacing);
  const width = textWidth + padding * 2;
  const height = 74;
  const left = align === "center" ? x - width / 2 : x;
  ctx.fillStyle = pill;
  ctx.beginPath();
  ctx.roundRect(left, y, width, height, height / 2);
  ctx.fill();
  ctx.fillStyle = label;
  ctx.textBaseline = "middle";
  letterSpaced(ctx, caps, left + padding, y + height / 2 + 1, spacing);
  ctx.textBaseline = "alphabetic";
  return y + height;
}

export type RenderOptions = { format: FormatKey; template: TemplateKey; theme: ThemeKey; fields: Fields; background: Background; focusY: number; logos: { white: HTMLImageElement | null; ink: HTMLImageElement | null } };

export async function renderSocial(canvas: HTMLCanvasElement, options: RenderOptions) {
  const { format, template, theme, fields, background, focusY, logos } = options;
  const { width, height } = FORMATS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const story = format === "story";
  const square = format === "square";
  const margin = 84;
  const safeTop = story ? 230 : 90;
  const safeBottom = story ? 300 : 96;
  const contentWidth = width - margin * 2;
  const onPhoto = Boolean(background);
  const lightCard = theme === "light";
  const textColor = lightCard ? INK : "#ffffff";
  const centered = template !== "editorial";
  const align: "left" | "center" = centered ? "center" : "left";
  const anchorX = centered ? width / 2 : margin;

  ctx.fillStyle = lightCard ? SAND : INK;
  ctx.fillRect(0, 0, width, height);
  drawCover(ctx, background, width, height, focusY);

  if (onPhoto && !lightCard) {
    const top = ctx.createLinearGradient(0, 0, 0, height * 0.32);
    top.addColorStop(0, "rgba(0,0,0,.42)");
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, width, height * 0.32);
    const bottom = ctx.createLinearGradient(0, height * 0.35, 0, height);
    bottom.addColorStop(0, "rgba(0,0,0,0)");
    bottom.addColorStop(1, template === "minimal" ? "rgba(0,0,0,.5)" : "rgba(0,0,0,.8)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, height * 0.35, width, height * 0.65);
    if (template !== "editorial") { ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(0, 0, width, height); }
  } else if (onPhoto && lightCard) {
    const top = ctx.createLinearGradient(0, 0, 0, height * 0.3);
    top.addColorStop(0, "rgba(0,0,0,.35)");
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, width, height * 0.3);
  }

  const logo = lightCard && !onPhoto ? logos.ink : logos.white;
  let logoBottom = safeTop;
  if (logo) {
    const logoWidth = template === "minimal" && !(lightCard && onPhoto) ? 360 : 250;
    const logoHeight = logoWidth * ((logo.naturalHeight / logo.naturalWidth) || 33.4 / 135.32);
    ctx.drawImage(logo, centered ? (width - logoWidth) / 2 : margin, safeTop - 20, logoWidth, logoHeight);
    logoBottom = safeTop - 20 + logoHeight;
  }

  // Copy block: measured first (paint=false), then painted where it fits.
  function drawCopy(top: number, paint: boolean) {
    const c = (value: string) => paint ? value : "rgba(0,0,0,0)";
    let y = top;
    ctx!.textAlign = align;
    if (fields.eyebrow) {
      ctx!.font = `700 24px ${SANS}`;
      ctx!.fillStyle = c(textColor);
      ctx!.globalAlpha = 0.86;
      letterSpaced(ctx!, fields.eyebrow, anchorX, y + 24, 6, align);
      ctx!.globalAlpha = 1;
      y += 24 + 34;
    }
    if (template === "price" && fields.price) {
      const size = story ? 150 : square ? 116 : 130;
      y = drawPrice(ctx!, fields, anchorX, y + size * 0.9, size, c(textColor), align) + 10;
    }
    const headlineStart = template === "price" ? (story ? 88 : square ? 64 : 74) : template === "minimal" ? (story ? 92 : square ? 70 : 80) : (story ? 104 : square ? 80 : 96);
    const headline = fitText(ctx!, fields.headline, value => `400 ${value}px ${SERIF}`, contentWidth, template === "price" ? 3 : 4, headlineStart, 44);
    ctx!.fillStyle = c(textColor);
    ctx!.textAlign = align;
    for (const line of headline.lines) { y += headline.size * 1.04; ctx!.fillText(line, anchorX, y); }
    if (fields.subline) {
      y += 14;
      const sub = fitText(ctx!, fields.subline, value => `400 ${value}px ${SANS}`, contentWidth, template === "minimal" ? 2 : 3, 32, 24);
      ctx!.globalAlpha = 0.86;
      ctx!.fillStyle = c(textColor);
      for (const line of sub.lines) { y += sub.size * 1.4; ctx!.fillText(line, anchorX, y); }
      ctx!.globalAlpha = 1;
    }
    if (template === "editorial" && fields.price) {
      const size = story ? 92 : square ? 70 : 78;
      y = drawPrice(ctx!, fields, anchorX, y + size * (fields.priceBefore ? 0.9 : 1.2), size, c(textColor), align) - size * 0.5;
    }
    if (fields.cta) y = drawCta(ctx!, fields.cta, anchorX, y + 44, c(lightCard ? INK : "#ffffff"), c(lightCard ? "#ffffff" : INK), align);
    return y;
  }

  const copyHeight = drawCopy(0, false);
  const available = { top: logoBottom + 80, bottom: height - safeBottom };

  if (lightCard && onPhoto) {
    const pad = 64;
    const cardTop = Math.max(available.top, height - safeBottom - copyHeight - pad * 2 + (story ? 40 : 20));
    ctx.fillStyle = SAND;
    ctx.beginPath();
    ctx.roundRect(margin - 34, cardTop, contentWidth + 68, copyHeight + pad * 2, 38);
    ctx.fill();
    drawCopy(cardTop + pad, true);
    return;
  }
  if (template === "editorial") {
    drawCopy(Math.max(available.top, available.bottom - copyHeight), true);
    return;
  }
  const middle = template === "minimal" ? available.top + (available.bottom - available.top) * 0.55 : (available.top + available.bottom) / 2;
  drawCopy(Math.max(available.top, Math.min(available.bottom - copyHeight, middle - copyHeight / 2)), true);
}

