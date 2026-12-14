"use client";

import { FormEvent, useEffect, useState } from "react";
import styles from "./ContentStudio.host.module.css";

type Subscriber = { email: string; locale: string; subscribed_at: string };
type List = { data: Subscriber[]; total: number };
const dateFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });

export function HostNewsletter({ token, preview }: { token: string; preview: boolean }) {
  const [purpose, setPurpose] = useState<"newsletter" | "christmas_launch">("newsletter");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; list?: List; error?: string }>();
  const key = [purpose, page, retry].join(":");

  useEffect(() => {
    if (preview || !token) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ purpose, page: String(page) });
    async function load() {
      try {
        const response = await fetch("/api/tokama-content/subscriptions?" + params, {
          headers: { Authorization: "Bearer " + token },
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.message || "Nie udało się wczytać zapisów.");
        if (!controller.signal.aborted) setResult({ key, list: payload });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "Nie udało się wczytać zapisów." });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, page, preview, purpose, token]);

  const current = result?.key === key ? result : undefined;
  const list = preview ? { total: 1, data: [{
    email: purpose === "newsletter" ? "newsletter@example.com" : "swieta@example.com",
    locale: "pl",
    subscribed_at: "2026-11-09T10:00:00+01:00",
  }] } : current?.list;

  return (
    <section className={styles.reportPanel} aria-labelledby="subscribers-heading">
      <p className={styles.eyebrow}>KOMUNIKACJA TOKAMA</p>
      <h2 id="subscribers-heading">Lista zapisów.</h2>
      <div className={styles.reportToolbar}>
        <p>{list ? `${list.total} zapisów` : "Wybierz listę zapisów"}</p>
        <div>
          <label>Lista <select value={purpose} onChange={event => {
            setPurpose(event.target.value === "christmas_launch" ? "christmas_launch" : "newsletter");
            setPage(1);
          }}>
            <option value="newsletter">Newsletter</option>
            <option value="christmas_launch">Start pakietów świątecznych</option>
          </select></label>
          {!preview && <button type="button" onClick={() => setRetry(value => value + 1)}>Odśwież</button>}
        </div>
      </div>
      {current?.error && <p role="alert">{current.error}</p>}
      {!list && !current?.error && <p role="status">Wczytywanie zapisów…</p>}
      {list && (list.data.length ? (
        <div className={styles.dashboardTable}>
          <table>
            <thead><tr><th scope="col">E-mail</th><th scope="col">Język</th><th scope="col">Data zapisu</th></tr></thead>
            <tbody>{list.data.map(row => <tr key={row.email}>
              <td>{row.email}</td><td>{row.locale.toUpperCase()}</td><td>{dateFormat.format(new Date(row.subscribed_at))}</td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p className={styles.dashboardEmpty}>Brak zapisów do wyświetlenia na tej stronie.</p>)}
      {list && (page > 1 || list.total > 25) && <div className={styles.reportToolbar}>
        <p>Strona {page} z {Math.max(1, Math.ceil(list.total / 25))}</p>
        <div>
          <button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Poprzednia</button>
          <button type="button" disabled={page * 25 >= list.total} onClick={() => setPage(value => value + 1)}>Następna</button>
        </div>
      </div>}
    </section>
  );
}

type MailForm = { enabled: boolean; host: string; port: number; secure: boolean; user: string; fromName: string; password: string };

export function HostMailSettings({ token, preview }: { token: string; preview: boolean }) {
  const [form, setForm] = useState<MailForm>({ enabled: false, host: "", port: 465, secure: true, user: "booking@tokama.pl", fromName: "Rezerwacje | TOKAMA", password: "" });
  const [passwordSet, setPasswordSet] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "error"; text?: string }>({ kind: "idle" });

  useEffect(() => {
    if (preview || !token) return;
    const controller = new AbortController();
    fetch("/api/tokama-host/settings/mail", { headers: { Authorization: "Bearer " + token }, signal: controller.signal, cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        if (!payload?.ok) throw new Error(payload?.message || "Nie udało się wczytać ustawień poczty.");
        const s = payload.settings;
        setForm({ enabled: s.enabled, host: s.host, port: s.port, secure: s.secure, user: s.user, fromName: s.fromName, password: "" });
        setPasswordSet(s.passwordSet);
        setVerifiedAt(s.verifiedAt);
      })
      .catch((error) => { if (!controller.signal.aborted) setStatus({ kind: "error", text: error instanceof Error ? error.message : String(error) }); });
    return () => controller.abort();
  }, [preview, token]);

  const set = <K extends keyof MailForm>(key: K, value: MailForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  async function call(path: string, body: unknown) {
    if (preview) { setStatus({ kind: "ok", text: "Podgląd — w trybie podglądu nic nie jest zapisywane." }); return null; }
    setStatus({ kind: "busy" });
    const response = await fetch(path, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) { setStatus({ kind: "error", text: payload?.message || "Coś poszło nie tak." }); return null; }
    return payload;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = await call("/api/tokama-host/settings/mail", form);
    if (payload) {
      if (form.password) { setPasswordSet(true); setVerifiedAt(null); }
      set("password", "");
      setStatus({ kind: "ok", text: "Zapisano ustawienia skrzynki." });
    }
  }

  async function sendTest() {
    const payload = await call("/api/tokama-host/settings/mail/test", { to: testTo });
    if (payload) { setVerifiedAt(new Date().toISOString()); setStatus({ kind: "ok", text: payload.message }); }
  }

  return (
    <section className={styles.reportPanel} aria-labelledby="booking-mail-heading">
      <p className={styles.eyebrow}>POCZTA REZERWACJI</p>
      <h2 id="booking-mail-heading">booking@tokama.pl</h2>
      <p className={styles.description}>Zaloguj skrzynkę booking@tokama.pl z serwera MyDevil — z niej wychodzą wszystkie maile do gości (potwierdzenia, linki do płatności, karta pobytu, kod do bramy). Serwer poczty znajdziesz w panelu MyDevil w zakładce „Poczta” (np. mail9.mydevil.net). Hasło jest szyfrowane i nie da się go później odczytać — można je tylko zmienić. Gdy skrzynka jest wyłączona albo niedostępna, maile wyjdą przez Resend.</p>

      <form className={styles.mailForm} onSubmit={save}>
        <label className={styles.mailSwitch}>
          <input type="checkbox" checked={form.enabled} onChange={(event) => set("enabled", event.target.checked)} />
          <span>Wysyłaj maile do gości z tej skrzynki</span>
        </label>
        <div className={styles.mailGrid}>
          <label><span>Serwer poczty MyDevil</span><input required placeholder="np. mail9.mydevil.net" pattern="[A-Za-z0-9-]+\.mydevil\.net" title="Serwer poczty MyDevil, np. mail9.mydevil.net" value={form.host} onChange={(event) => set("host", event.target.value.trim().toLowerCase())} autoComplete="off" /></label>
          <label><span>Port</span><input required type="number" min={1} max={65535} value={form.port} onChange={(event) => set("port", Number(event.target.value))} /></label>
          <label><span>Login (adres skrzynki)</span><input required type="email" pattern=".+@tokama\.pl" title="Adres w domenie tokama.pl" value={form.user} onChange={(event) => set("user", event.target.value)} autoComplete="username" /></label>
          <label><span>Hasło {passwordSet ? "· zapisane" : ""}</span><input type="password" placeholder={passwordSet ? "•••••••• (zostaw puste, aby nie zmieniać)" : "Hasło do skrzynki"} value={form.password} onChange={(event) => set("password", event.target.value)} autoComplete="new-password" required={!passwordSet} /></label>
          <label><span>Nazwa nadawcy</span><input value={form.fromName} onChange={(event) => set("fromName", event.target.value)} /></label>
          <label className={styles.mailSwitch}><input type="checkbox" checked={form.secure} onChange={(event) => { set("secure", event.target.checked); set("port", event.target.checked ? 465 : 587); }} /><span>SSL/TLS na porcie 465 (zalecane w MyDevil); wyłącz dla STARTTLS na 587</span></label>
        </div>
        <div className={styles.mailActions}>
          <button type="submit" className={styles.primary} disabled={status.kind === "busy"}>Zapisz skrzynkę</button>
          <a className={styles.mailLink} href="https://poczta.mydevil.net/" target="_blank" rel="noopener noreferrer">Otwórz pocztę w przeglądarce <span aria-hidden="true">↗</span></a>
        </div>
      </form>

      <div className={styles.mailTest}>
        <label><span>Wyślij wiadomość testową na</span><input type="email" placeholder="twoj@adres.pl" value={testTo} onChange={(event) => setTestTo(event.target.value)} /></label>
        <button type="button" className={styles.mailSecondary} onClick={sendTest} disabled={status.kind === "busy" || !testTo}>Wyślij test</button>
      </div>

      <p className={styles.mailStatus} data-kind={status.kind} role="status">
        {status.kind === "busy" ? "Łączę ze skrzynką…" : status.text || (verifiedAt ? `✓ Połączenie sprawdzone ${dateFormat.format(new Date(verifiedAt))}` : passwordSet ? "Skrzynka zapisana — wyślij test, aby sprawdzić logowanie." : "")}
      </p>
    </section>
  );
}
