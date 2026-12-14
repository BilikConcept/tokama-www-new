"use client";

import { FormEvent, useMemo, useState, useSyncExternalStore } from "react";
import { emailCatalog, type EmailLocale } from "@/lib/tokama/emails/catalog";
import { EMAIL_ORIGIN } from "@/lib/tokama/emails/layout";
import styles from "./ContentStudio.host.module.css";

const noopSubscribe = () => () => {};

const groups = [
  { key: "guest", label: "do gościa" },
  { key: "host", label: "do hosta" },
] as const;

/** Admin › Maile — same layout as the mmhairshop panel: list on the left, live preview + test send on the right. */
export function HostEmailTemplates({ token, preview }: { token: string; preview: boolean }) {
  const [selected, setSelected] = useState(emailCatalog[0].id);
  const [locale, setLocale] = useState<EmailLocale>("pl");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const current = emailCatalog.find((item) => item.id === selected) || emailCatalog[0];
  const mail = useMemo(() => current.build(current.bilingual ? locale : "pl"), [current, locale]);
  // Preview only: load images from the site you are on, so new e-mail assets show before they are deployed.
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => EMAIL_ORIGIN);
  const previewHtml = mail.html.split(EMAIL_ORIGIN).join(origin);
  const bilingualCount = emailCatalog.filter((item) => item.bilingual).length;
  const newCount = emailCatalog.filter((item) => item.isNew).length;

  async function sendTest(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    if (preview) { setNotice({ ok: true, text: "Podgląd — w trybie podglądu nic nie jest wysyłane." }); return; }
    setSending(true);
    try {
      const response = await fetch("/api/tokama-host/email-templates/test", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected, to, locale }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.message || "Nie udało się wysłać maila.");
      setNotice({ ok: true, text: payload.message });
    } catch (error) {
      setNotice({ ok: false, text: error instanceof Error ? error.message : "Nie udało się wysłać maila." });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={styles.emails} aria-labelledby="emails-heading">
      <header className={styles.emailsHeader}>
        <div>
          <span className={styles.emailsEyebrow}>maile</span>
          <h2 id="emails-heading">Maile do gości.</h2>
          <p>Podgląd każdej wiadomości, którą wysyła TOKAMA. Wybierz szablon i wyślij testową kopię na dowolny adres.</p>
        </div>
        <div className={styles.emailsMetrics}>
          <span><strong>{emailCatalog.length}</strong>szablonów</span>
          <span><strong>{newCount}</strong>nowych</span>
          <span><strong>{bilingualCount}</strong>w dwóch językach</span>
        </div>
      </header>

      <div className={styles.emailsLayout}>
        <nav className={styles.emailsList} aria-label="Szablony maili">
          {groups.map((group) => (
            <section key={group.key}>
              <h3>{group.label}</h3>
              {emailCatalog.filter((item) => item.recipient === group.key).map((item) => (
                <button key={item.id} type="button" data-active={item.id === selected} onClick={() => { setSelected(item.id); setNotice(null); }}>
                  <span>{item.title}</span>
                  {item.isNew ? <i data-new>{item.automatic === false ? "do podłączenia" : "nowy"}</i> : item.bilingual ? <i>PL · EN</i> : null}
                </button>
              ))}
            </section>
          ))}
        </nav>

        <section className={styles.emailsViewer}>
          <div className={styles.emailsMeta}>
            <div>
              <span className={styles.emailsMuted}>temat</span>
              <strong>{mail.subject}</strong>
            </div>
            <div className={styles.emailsToggles}>
              {current.bilingual ? (
                <div className={styles.emailsDevices} role="group" aria-label="Język">
                  {(["pl", "en"] as const).map((value) => (
                    <button key={value} type="button" data-active={locale === value} onClick={() => setLocale(value)}>{value.toUpperCase()}</button>
                  ))}
                </div>
              ) : null}
              <div className={styles.emailsDevices} role="group" aria-label="Widok">
                <button type="button" data-active={device === "desktop"} onClick={() => setDevice("desktop")}>Komputer</button>
                <button type="button" data-active={device === "mobile"} onClick={() => setDevice("mobile")}>Telefon</button>
              </div>
            </div>
            <p className={styles.emailsTrigger}><span>Kiedy się wysyła:</span> {current.trigger} <span className={styles.emailsFrom}>Nadawca: {current.from}</span></p>
          </div>

          <div className={styles.emailsFrame} data-device={device}>
            <iframe key={current.id + locale} title={`Podgląd: ${current.title}`} srcDoc={previewHtml} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" />
          </div>

          <form className={styles.emailsTest} onSubmit={sendTest}>
            <label>
              <span>Wyślij testowy mail na adres</span>
              <input type="email" required value={to} onChange={(event) => setTo(event.target.value)} placeholder="np. twoj@adres.pl" />
            </label>
            <button type="submit" disabled={sending || !to}>{sending ? "Wysyłanie…" : "Wyślij test →"}</button>
            {notice ? <p className={styles.emailsNotice} data-ok={notice.ok} role="status">{notice.text}</p> : null}
          </form>
        </section>
      </div>
    </section>
  );
}
