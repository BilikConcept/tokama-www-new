"use client";

import { useState } from "react";
import styles from "./ContentStudio.host.module.css";

export type AnalyticsReservation = { created_at?: string; status?: string; payment_status?: string };

const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" });
const dateLabel = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", day: "numeric", month: "short" });
const dayMs = 86_400_000;

function dayNumber(value: Date) {
  return Date.parse(dateKey.format(value) + "T00:00:00Z") / dayMs;
}

function showDay(day: number) {
  return dateLabel.format(new Date(day * dayMs));
}

export function HostAnalytics({ reservations, loading, unavailable }: {
  reservations: AnalyticsReservation[];
  loading?: boolean;
  unavailable?: boolean;
}) {
  const [period, setPeriod] = useState(30);
  const end = dayNumber(new Date());
  const start = end - period + 1;
  const span = period === 7 ? 1 : period === 30 ? 5 : 15;
  const buckets = Array.from({ length: Math.ceil(period / span) }, (_, index) => ({
    start: start + index * span,
    end: Math.min(end, start + (index + 1) * span - 1),
    count: 0,
    paid: 0,
  }));
  let cancelled = 0;
  for (const reservation of reservations) {
    if (!reservation.created_at) continue;
    const created = new Date(reservation.created_at);
    if (!Number.isFinite(created.getTime())) continue;
    const day = dayNumber(created);
    if (day < start || day > end) continue;
    const bucket = buckets[Math.floor((day - start) / span)];
    bucket.count++;
    if (reservation.status === "cancelled" || reservation.status === "rejected") cancelled++;
    if (reservation.payment_status === "paid") bucket.paid++;
  }
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const paid = buckets.reduce((sum, bucket) => sum + bucket.paid, 0);
  const max = Math.max(1, ...buckets.map(bucket => bucket.count));

  function exportCsv() {
    const iso = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10);
    const rows = ["Od;Do;Rezerwacje;Opłacone", ...buckets.map(bucket => [iso(bucket.start), iso(bucket.end), bucket.count, bucket.paid].join(";"))];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tokama-rezerwacje-" + iso(end) + ".csv";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading || unavailable) return <p className={styles.dashboardEmpty} role="status">{loading ? "Wczytywanie rezerwacji…" : "Nie udało się pobrać danych do raportu. Odśwież panel, aby spróbować ponownie."}</p>;

  return (
    <div className={styles.dashboard}>
      <div className={styles.reportToolbar}>
        <p>{showDay(start)} – {showDay(end)} · według daty utworzenia rezerwacji</p>
        <div>
          <label>Okres <select value={period} onChange={event => setPeriod(Number(event.target.value))}>
            <option value={7}>Ostatnie 7 dni</option>
            <option value={30}>Ostatnie 30 dni</option>
            <option value={90}>Ostatnie 90 dni</option>
          </select></label>
          <button type="button" onClick={exportCsv}>Pobierz CSV <span aria-hidden="true">↓</span></button>
        </div>
      </div>
      <dl className={styles.reportMetrics}>
        <div><dt>Nowe rezerwacje</dt><dd>{total}</dd></div>
        <div><dt>Aktualnie opłacone</dt><dd>{paid}</dd></div>
        <div><dt>Anulowane lub odrzucone</dt><dd>{cancelled}</dd></div>
        <div><dt>Udział opłaconych</dt><dd>{total ? Math.round(paid * 100 / total) + "%" : "—"}</dd></div>
      </dl>
      <section className={styles.reportPanel} aria-labelledby="booking-trend">
        <p className={styles.eyebrow}>RUCH REZERWACYJNY</p>
        <h2 id="booking-trend">Rezerwacje w czasie.</h2>
        {total ? <ol className={styles.reportChart}>
          {buckets.map(bucket => (
            <li key={bucket.start}>
              <span>{showDay(bucket.start)}{bucket.end !== bucket.start ? " – " + showDay(bucket.end) : ""}</span>
              <span className={styles.reportTrack} aria-hidden="true"><span style={{ width: (bucket.count / max * 100) + "%" }} /></span>
              <strong>{bucket.count}</strong>
            </li>
          ))}
        </ol> : <p className={styles.dashboardEmpty}>Brak rezerwacji utworzonych w tym okresie.</p>}
      </section>
    </div>
  );
}
