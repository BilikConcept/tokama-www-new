"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "./ContentStudio.host.module.css";

type Admin = { id: string; email: string; createdAt: string; lastSignInAt: string | null };
const dateFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });

/** Settings → "Administratorzy": who can sign in to the panel, add or remove access. */
export function HostAdmins({ token, preview }: { token: string; preview: boolean }) {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "error"; text?: string }>({ kind: "idle" });

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`/api/tokama-host/admins${path}`, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" } });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) throw new Error(payload?.message || "Coś poszło nie tak.");
    return payload;
  }, [token]);

  const load = useCallback(async () => {
    const payload = await api("");
    setAdmins(payload.admins || []);
    setMe(payload.me || null);
  }, [api]);

  useEffect(() => {
    if (preview || !token) return;
    let active = true;
    api("").then((payload) => { if (active) { setAdmins(payload.admins || []); setMe(payload.me || null); } })
      .catch((error) => { if (active) setStatus({ kind: "error", text: error instanceof Error ? error.message : String(error) }); });
    return () => { active = false; };
  }, [api, preview, token]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) { setStatus({ kind: "ok", text: "Podgląd — nic nie zostało zapisane." }); return; }
    setStatus({ kind: "busy" });
    try {
      await api("", { method: "POST", body: JSON.stringify({ email, password }) });
      setStatus({ kind: "ok", text: `Dodano ${email}. Przekaż tej osobie adres tokama.pl/admin i hasło startowe.` });
      setEmail(""); setPassword("");
      await load();
    } catch (error) { setStatus({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
  }

  async function remove(id: string) {
    setStatus({ kind: "busy" });
    try {
      await api(`?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setConfirmId(null);
      setStatus({ kind: "ok", text: "Dostęp został usunięty." });
      await load();
    } catch (error) { setStatus({ kind: "error", text: error instanceof Error ? error.message : String(error) }); }
  }

  return (
    <section className={styles.reportPanel} aria-labelledby="admins-heading">
      <p className={styles.eyebrow}>DOSTĘP DO PANELU</p>
      <h2 id="admins-heading">Administratorzy</h2>
      <p className={styles.description}>Każdy administrator ma pełny dostęp do panelu: pobyty, płatności, pakiety, rabaty i ustawienia. Dodawaj tylko zaufane osoby.</p>

      <ul className={styles.adminList}>
        {admins.map((admin) => (
          <li key={admin.id}>
            <span className={styles.adminAvatar} aria-hidden="true">{(admin.email[0] || "?").toUpperCase()}</span>
            <div>
              <strong>{admin.email}{admin.id === me ? <em> · Ty</em> : null}</strong>
              <small>{admin.lastSignInAt ? `Ostatnie logowanie ${dateFormat.format(new Date(admin.lastSignInAt))}` : "Jeszcze się nie logował(a)"}</small>
            </div>
            {admin.id === me ? null : confirmId === admin.id ? (
              <span className={styles.adminConfirm}>
                <button type="button" className={styles.adminDanger} onClick={() => remove(admin.id)} disabled={status.kind === "busy"}>Usuń dostęp</button>
                <button type="button" className={styles.mailSecondary} onClick={() => setConfirmId(null)}>Anuluj</button>
              </span>
            ) : (
              <button type="button" className={styles.mailSecondary} onClick={() => setConfirmId(admin.id)}>Usuń</button>
            )}
          </li>
        ))}
        {!admins.length && status.kind !== "error" ? <li className={styles.adminEmpty}>Wczytywanie…</li> : null}
      </ul>

      <form className={styles.adminForm} onSubmit={add}>
        <label><span>E-mail nowego administratora</span><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="imie@tokama.pl" autoComplete="off" /></label>
        <label><span>Hasło startowe (min. 10 znaków)</span><input required type="password" minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></label>
        <button type="submit" className={styles.primary} disabled={status.kind === "busy"}>Dodaj administratora</button>
      </form>

      <p className={styles.mailStatus} data-kind={status.kind} role="status">{status.kind === "busy" ? "Zapisuję…" : status.text || ""}</p>
    </section>
  );
}
