"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATS, TEMPLATES, INK, fieldsFor, captionFor, loadImage, loadVideoFrame, loadLogo, renderSocial, type Row, type FormatKey, type TemplateKey, type ThemeKey, type SourceKind, type Fields, type Background } from "@/lib/content-studio/social-render";
import styles from "./SocialGenerator.module.css";

type MediaChoice = { url: string; kind: "image" | "video" } | null;
type Overrides = { key: string; fields?: Fields; caption?: string; template?: TemplateKey; media?: MediaChoice };

export function SocialGenerator({ data, notify }: { data: Record<string, Row[]>; notify: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<SourceKind>("package");
  const [itemId, setItemId] = useState("");
  const [format, setFormat] = useState<FormatKey>("post");
  const [theme, setTheme] = useState<ThemeKey>("dark");
  const [focusY, setFocusY] = useState(0.5);
  // Ręczne zmiany obowiązują tylko dla źródła, dla którego zostały zrobione (key).
  const [overrides, setOverrides] = useState<Overrides>({ key: "" });
  const [loaded, setLoaded] = useState<{ url: string; background: Background }>({ url: "", background: null });
  const [logos, setLogos] = useState<{ white: HTMLImageElement | null; ink: HTMLImageElement | null }>({ white: null, ink: null });
  const [rendering, setRendering] = useState(false);

  const packages = useMemo(() => [...(data.packages || [])].sort((a, b) => Number(b.status === "active") - Number(a.status === "active")), [data.packages]);
  const articles = useMemo(() => data.articles || [], [data.articles]);
  const media = useMemo(() => (data.media || []).filter(asset => asset.public_url), [data.media]);
  const options = useMemo(() => kind === "package" ? packages : kind === "article" ? articles : [], [articles, kind, packages]);
  const selected = kind === "custom" ? null : options.find(row => (row.id || row.slug) === itemId) || options[0] || null;
  const sourceKey = `${kind}:${selected ? selected.id || selected.slug : ""}`;
  const own = overrides.key === sourceKey ? overrides : { key: sourceKey };

  const fields = own.fields ?? fieldsFor(kind, selected);
  const caption = own.caption ?? captionFor(kind, selected, fields);
  const template = own.template ?? (kind === "package" && fields.price ? "price" : "editorial");
  const heroId = kind === "package" ? selected?.hero_media_id : selected?.seo?.coverMediaId || selected?.seo?.cover_media_id;
  const hero = media.find(asset => asset.id === heroId);
  const mediaUrl = own.media !== undefined ? own.media : hero ? { url: hero.public_url, kind: hero.kind as "image" | "video" } : null;
  const background = mediaUrl && loaded.url === mediaUrl.url ? loaded.background : null;

  const update = (patch: Omit<Overrides, "key">) => setOverrides(current => ({ ...(current.key === sourceKey ? current : {}), ...patch, key: sourceKey }));
  const setTemplate = (value: TemplateKey) => update({ template: value });
  const setMediaUrl = (value: MediaChoice) => update({ media: value });
  const setCaption = (value: string | undefined) => update({ caption: value });

  useEffect(() => { void Promise.all([loadLogo("#ffffff"), loadLogo(INK)]).then(([white, ink]) => setLogos({ white, ink })); }, []);

  useEffect(() => {
    if (!mediaUrl) return;
    let cancelled = false;
    const url = mediaUrl.url;
    (mediaUrl.kind === "video" ? loadVideoFrame(url) : loadImage(url))
      .then(result => { if (!cancelled) setLoaded({ url, background: result }); })
      .catch(error => { if (!cancelled) { setLoaded({ url, background: null }); notify((error as Error).message); } });
    return () => { cancelled = true; };
  }, [mediaUrl?.url, mediaUrl?.kind, notify]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!canvasRef.current) return;
    void renderSocial(canvasRef.current, { format, template, theme, fields, background, focusY, logos });
  }, [format, template, theme, fields, background, focusY, logos]);

  function chooseKind(next: SourceKind) {
    setKind(next);
    setItemId("");
  }

  function chooseItem(id: string) {
    setItemId(id);
  }

  function chooseFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) { notify("Wybierz zdjęcie albo nagranie."); return; }
    setMediaUrl({ url: URL.createObjectURL(file), kind: file.type.startsWith("video/") ? "video" : "image" });
  }

  async function exportFormat(target: FormatKey) {
    const canvas = document.createElement("canvas");
    await renderSocial(canvas, { format: target, template, theme, fields, background, focusY, logos });
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Nie udało się wygenerować pliku. Jeśli tło pochodzi spoza biblioteki TOKAMA, wgraj je z dysku.");
    const name = `tokama-${(selected?.slug || "post").replace(/[^a-z0-9-]/gi, "")}-${target}.png`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }

  async function download(all = false) {
    setRendering(true);
    try {
      for (const target of all ? (Object.keys(FORMATS) as FormatKey[]) : [format]) await exportFormat(target);
      notify(all ? "Pobrano post 4:5, post 1:1 i story." : "Grafika pobrana.");
    } catch (error) { notify((error as Error).message); }
    finally { setRendering(false); }
  }

  async function copyCaption() {
    try { await navigator.clipboard.writeText(caption); notify("Opis skopiowany do schowka."); }
    catch { notify("Nie udało się skopiować opisu."); }
  }

  const set = (key: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update({ fields: { ...fields, [key]: event.target.value } });

  return <div className={styles.wrap}>
    <section className={styles.controls}>
      <div className={styles.group}>
        <p className={styles.label}>Źródło</p>
        <div className={styles.segmented}>{([["package", "Pakiet"], ["article", "Artykuł"], ["custom", "Własny"]] as const).map(([key, label]) => <button key={key} type="button" className={kind === key ? styles.active : ""} onClick={() => chooseKind(key)}>{label}</button>)}</div>
        {kind !== "custom" ? <select value={selected ? selected.id || selected.slug : ""} onChange={event => chooseItem(event.target.value)}>
          {options.map(row => <option key={row.id || row.slug} value={row.id || row.slug}>{kind === "package" ? `${row.name}${row.status !== "active" ? " (nieaktywny)" : ""}` : row.title}</option>)}
        </select> : null}
      </div>

      <div className={styles.group}>
        <p className={styles.label}>Format</p>
        <div className={styles.formats}>{(Object.keys(FORMATS) as FormatKey[]).map(key => <button key={key} type="button" className={format === key ? styles.active : ""} onClick={() => setFormat(key)}><i className={styles[`ratio_${key}`]} /><b>{FORMATS[key].label}</b><small>{FORMATS[key].hint}</small></button>)}</div>
      </div>

      <div className={styles.row2}>
        <div className={styles.group}>
          <p className={styles.label}>Szablon</p>
          <div className={styles.segmented}>{(Object.keys(TEMPLATES) as TemplateKey[]).map(key => <button key={key} type="button" className={template === key ? styles.active : ""} onClick={() => setTemplate(key)}>{TEMPLATES[key]}</button>)}</div>
        </div>
        <div className={styles.group}>
          <p className={styles.label}>Styl</p>
          <div className={styles.segmented}>{([["dark", "Na zdjęciu"], ["light", "Jasna karta"]] as const).map(([key, label]) => <button key={key} type="button" className={theme === key ? styles.active : ""} onClick={() => setTheme(key)}>{label}</button>)}</div>
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.labelRow}><p className={styles.label}>Tło</p><input ref={fileRef} hidden type="file" accept="image/*,video/*" onChange={event => chooseFile(event.target.files?.[0])} /><button type="button" className={styles.link} onClick={() => fileRef.current?.click()}>+ Z dysku</button>{mediaUrl ? <button type="button" className={styles.link} onClick={() => setMediaUrl(null)}>Bez zdjęcia</button> : null}</div>
        <div className={styles.mediaPicker}>{media.map(asset => <button type="button" key={asset.id} className={mediaUrl?.url === asset.public_url ? styles.chosen : ""} onClick={() => setMediaUrl({ url: asset.public_url, kind: asset.kind })}>{asset.kind === "video" ? <video src={asset.public_url} muted preload="metadata" /> : <img src={asset.public_url} alt={asset.alt_text || ""} loading="lazy" />}</button>)}{!media.length ? <span className={styles.empty}>Biblioteka mediów jest pusta. Dodaj zdjęcie z dysku.</span> : null}</div>
        {mediaUrl ? <label className={styles.range}><span>Kadr w pionie</span><input type="range" min={0} max={1} step={0.01} value={focusY} onChange={event => setFocusY(Number(event.target.value))} /></label> : null}
      </div>

      <div className={styles.group}>
        <p className={styles.label}>Tekst na grafice</p>
        <div className={styles.fields}>
          <label><span>Eyebrow</span><input value={fields.eyebrow} onChange={set("eyebrow")} /></label>
          <label className={styles.wide}><span>Nagłówek</span><textarea rows={2} value={fields.headline} onChange={set("headline")} /></label>
          <label className={styles.wide}><span>Podtytuł</span><textarea rows={2} value={fields.subline} onChange={set("subline")} /></label>
          <label><span>Cena</span><input value={fields.price} placeholder="np. 2 990 zł" onChange={set("price")} /></label>
          <label><span>Cena przed (przekreślona)</span><input value={fields.priceBefore} placeholder="np. 3 990 zł" onChange={set("priceBefore")} /></label>
          <label className={styles.wide}><span>Przycisk / CTA</span><input value={fields.cta} onChange={set("cta")} /></label>
        </div>
      </div>
    </section>

    <section className={styles.previewColumn}>
      <div className={`${styles.preview} ${styles[`preview_${format}`]}`}><canvas ref={canvasRef} /></div>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={rendering} onClick={() => void download(false)}>{rendering ? "Generowanie…" : `Pobierz ${FORMATS[format].label}`}</button>
        <button type="button" disabled={rendering} onClick={() => void download(true)}>Pobierz wszystkie formaty</button>
      </div>
      <div className={styles.caption}>
        <div className={styles.labelRow}><p className={styles.label}>Opis posta</p><button type="button" className={styles.link} onClick={() => setCaption(undefined)}>Wygeneruj ponownie</button><button type="button" className={styles.link} onClick={() => void copyCaption()}>Kopiuj</button></div>
        <textarea rows={9} value={caption} onChange={event => setCaption(event.target.value)} />
      </div>
    </section>
  </div>;
}
