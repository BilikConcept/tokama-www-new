"use client";

import { useEffect, useState } from "react";
import styles from "./ContentStudio.host.module.css";

type Stay = { id: string; provider: string; house: string; checkin: string; checkout: string; summary: string | null };
type Feed = { today: string; stays: Stay[]; providers: string[]; lastSynced: string | null };
type HostApi = (path: string, init?: RequestInit) => Promise<Feed & { ok: boolean }>;

const providerName = (value: string) => (value === "alohacamp" ? "AlohaCamp" : "Booking.com");
const dateFmt = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("pl-PL", { weekday: "short", timeZone: "UTC" });
const syncFmt = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });
const d = (iso: string) => new Date(`${iso}T12:00:00Z`);
const nights = (a: string, b: string) => Math.max(1, Math.round((d(b).getTime() - d(a).getTime()) / 86_400_000));
const nightsLabel = (n: number) => `${n} ${n === 1 ? "noc" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "noce" : "nocy"}`;

/** Pobyty → stays booked on Booking.com / AlohaCamp (from the synced calendars). */
export function HostExternalStays({ hostApi, preview }: { hostApi: HostApi; preview: boolean }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (preview) return;
    let active = true;
    hostApi("external-stays").then((payload) => { if (active) setFeed(payload); }).catch((err) => { if (active) setError(err instanceof Error ? err.message : String(err)); });
    return () => { active = false; };
  }, [hostApi, preview]);

  if (preview) return null;
  const stays = feed?.stays || [];
  const now = feed?.today || "";
  return (
    <section className={styles.stSection}>
      <header>
        <h2>Booking.com i AlohaCamp</h2>
        <p>{feed?.lastSynced ? `Rezerwacje z kalendarzy zewnętrznych · zsynchronizowano ${syncFmt.format(new Date(feed.lastSynced))}` : "Rezerwacje z kalendarzy zewnętrznych."}</p>
      </header>
      {error ? <p className={styles.exEmpty}>{error}</p> : !feed ? <p className={styles.exEmpty}>Wczytywanie…</p> : stays.length ? (
        <ul className={styles.exList}>
          {stays.map((s, i) => {
            const here = s.checkin <= now && s.checkout > now;
            return (
              <li key={s.id} style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }} data-now={here || undefined}>
                <span className={styles.exBadge} data-provider={s.provider}>{providerName(s.provider)}</span>
                <strong>{s.house}</strong>
                <span className={styles.exDates}>{dayFmt.format(d(s.checkin))} {dateFmt.format(d(s.checkin))} → {dayFmt.format(d(s.checkout))} {dateFmt.format(d(s.checkout))}</span>
                <em>{here ? "Teraz w TOKAMIE" : nightsLabel(nights(s.checkin, s.checkout))}</em>
              </li>
            );
          })}
        </ul>
      ) : <p className={styles.exEmpty}>Brak nadchodzących rezerwacji z Booking.com i AlohaCamp.</p>}
      {feed && !feed.providers.includes("alohacamp") ? <p className={styles.exHint}>AlohaCamp nie jest jeszcze podłączony — dodasz go w zakładce Kalendarze (link iCal z panelu AlohaCamp).</p> : null}
    </section>
  );
}
