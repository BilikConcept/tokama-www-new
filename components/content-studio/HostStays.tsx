"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { rejectionReasons, type RejectionReason } from "@/lib/tokama/emails/rejection";
import { resolveDeposit, type DepositType } from "@/lib/payments/deposit";
import styles from "./ContentStudio.host.module.css";
import { HostExternalStays } from "./HostExternalStays";

type Row = Record<string, any>;
type HostApi = (path: string, init?: RequestInit) => Promise<any>;

const money = (cents?: number) => cents == null ? "—" : new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(cents / 100);
const dateFmt = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("pl-PL", { weekday: "short", timeZone: "UTC" });
const d = (value: string) => new Date(`${value}T12:00:00Z`);
const nightsOf = (r: Row) => Math.max(1, Math.round((d(r.checkout).getTime() - d(r.checkin).getTime()) / 86_400_000));
const nightsLabel = (n: number) => `${n} ${n === 1 ? "noc" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "noce" : "nocy"}`;
const range = (r: Row) => `${dateFmt.format(d(r.checkin))} — ${dateFmt.format(d(r.checkout))}`;
const total = (r: Row) => r.host_final_amount_cents || r.total_estimated_cents;
const houses = (r: Row) => r.houses?.map((entry: Row) => entry.house?.code).filter(Boolean).join(", ") || (r.houses_count ? `${r.houses_count}` : "—");
function ago(value?: string) {
  if (!value) return "";
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min temu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} godz. temu`;
  const days = Math.round(hours / 24);
  return days === 1 ? "wczoraj" : `${days} dni temu`;
}

const statusLabel: Record<string, string> = { requested: "Czeka na decyzję", approved: "Zaakceptowany", payment_sent: "Czeka na wpłatę", paid: "Opłacony", confirmed: "Potwierdzony", cancelled: "Anulowany", rejected: "Odrzucony" };
const steps = [
  { key: "request", label: "Prośba" },
  { key: "decision", label: "Akceptacja" },
  { key: "payment", label: "Płatność" },
  { key: "stay", label: "Pobyt" },
];
function stepIndex(r: Row) {
  if (["paid", "confirmed"].includes(r.status) || r.payment_status === "paid") return 3;
  if (["approved", "payment_sent"].includes(r.status)) return 2;
  return 1;
}

type Pending = { id: string; kind: "approve" | "reject" | "cancel" | "paid" | "link" | "transfer"; reason?: RejectionReason };

/** Admin › Pobyty — decision-first layout: requests are decided right on the card, everything else is one click away. */
export function HostStays({ data, hostApi, reload, notify, preview = false }: { data: Record<string, Row[]>; hostApi: HostApi; reload: () => Promise<void>; notify: (value: string) => void; preview?: boolean }) {
  const [demo, setDemo] = useState<Row[] | null>(preview ? previewReservations() : null);
  const all = useMemo(() => demo || data.reservations || [], [demo, data.reservations]);
  const today = new Date().toISOString().slice(0, 10);

  const requested = all.filter((r) => r.status === "requested").sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const awaitingPayment = all.filter((r) => ["approved", "payment_sent"].includes(r.status) && r.payment_status !== "paid");
  const current = all.filter((r) => !["cancelled", "rejected"].includes(r.status) && r.checkin <= today && r.checkout >= today);

  const [pending, setPending] = useState<Pending | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [open, setOpen] = useState<Row | null>(null);
  const [filter, setFilter] = useState<"upcoming" | "all" | "past">("upcoming");
  const [query, setQuery] = useState("");
  const [refundPin, setRefundPin] = useState("");
  const [deposit, setDeposit] = useState<{ type: DepositType; value: string }>({ type: "full", value: "" });

  function depositFor(r: Row) {
    try { return { result: resolveDeposit({ totalCents: Number(total(r) || 0), type: deposit.type, value: deposit.value }), error: "" }; }
    catch (error) { return { result: null, error: error instanceof Error ? error.message : "Sprawdź kwotę zadatku." }; }
  }
  function startApprove(r: Row) { setDeposit({ type: "full", value: "" }); setPending({ id: r.id, kind: "approve" }); }

  const archive = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((r) => filter === "all" || (filter === "upcoming" ? r.checkout >= today && !["cancelled", "rejected"].includes(r.status) : r.checkout < today || ["cancelled", "rejected"].includes(r.status)))
      .filter((r) => !q || [r.guest_name, r.public_code, r.guest_email].some((v) => String(v || "").toLowerCase().includes(q)))
      .sort((a, b) => (filter === "past" ? b.checkin.localeCompare(a.checkin) : a.checkin.localeCompare(b.checkin)));
  }, [all, filter, query, today]);

  function approveBody(r: Row): Row {
    if (deposit.type === "full") return { payment_mode: "full" };
    const { result } = depositFor(r);
    if (!result) return { payment_mode: "custom", online_amount_cents: 0 };
    return { payment_mode: "custom", online_amount_cents: result.onlineCents, ...(result.percent ? { deposit_percent: result.percent } : {}) };
  }

  /** Full payment or a deposit (amount / percent) — shown in the approve confirmation. */
  function depositPicker(r: Row) {
    const { result, error } = depositFor(r);
    return (
      <div className={styles.stDeposit}>
        <div className={styles.segmented} role="group" aria-label="Płatność">
          {([["full", "Całość"], ["amount", "Zadatek kwotowy"], ["percent", "Zadatek %"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={deposit.type === value} onClick={() => setDeposit({ type: value, value: value === "percent" ? "30" : "" })}>{label}</button>
          ))}
        </div>
        {deposit.type !== "full" ? (
          <label className={styles.stDepositInput}>
            <input inputMode="decimal" autoFocus value={deposit.value} placeholder={deposit.type === "percent" ? "30" : "500"} aria-label={deposit.type === "percent" ? "Procent zadatku" : "Kwota zadatku"} onChange={(event) => setDeposit({ ...deposit, value: event.target.value.replace(/[^\d.,]/g, "") })} />
            <span>{deposit.type === "percent" ? "%" : "zł"}</span>
          </label>
        ) : null}
        {deposit.type !== "full" ? (
          result ? <p className={styles.stDepositSummary}>Zadatek <b>{money(result.onlineCents)}</b> · na miejscu {money(result.remainingCents)} · razem {money(total(r))}</p>
            : deposit.value ? <p className={styles.stDepositError}>{error}</p> : null
        ) : null}
      </div>
    );
  }
  const depositReady = (r: Row) => deposit.type === "full" || Boolean(depositFor(r).result);
  const approveText = (r: Row) => {
    const { result } = depositFor(r);
    return deposit.type !== "full" && result
      ? <><b>Akceptujesz pobyt.</b> {r.guest_name} dostanie e-mail z zadatkiem do wpłaty: <b>{money(result.onlineCents)}</b> (reszta {money(result.remainingCents)} na miejscu).</>
      : <><b>Akceptujesz pobyt.</b> {r.guest_name} dostanie e-mail z linkiem do płatności Przelewy24 na <b>{money(total(r))}</b>.</>;
  };

  async function run(r: Row, kind: Pending["kind"], reason?: RejectionReason) {
    const map = {
      approve: { path: "approve", body: approveBody(r), done: deposit.type === "full" ? `Zaakceptowano · ${r.guest_name} dostał(a) e-mail z linkiem do płatności.` : `Zaakceptowano · ${r.guest_name} dostał(a) e-mail z zadatkiem do wpłaty.`, status: "payment_sent" },
      reject: { path: "reject", body: { reason: reason || "other" }, done: `Odrzucono · ${r.guest_name} dostał(a) e-mail z informacją.`, status: "rejected" },
      cancel: { path: "cancel", body: {}, done: `Pobyt anulowany · gość dostał e-mail.`, status: "cancelled" },
      paid: { path: "mark-paid", body: {}, done: `Oznaczono jako opłacony · gość dostał potwierdzenie.`, status: "paid" },
      link: { path: "create-payment-link", body: { provider: "p24", channel: "email" }, done: `Link do płatności Przelewy24 wysłany ponownie.`, status: "payment_sent" },
      transfer: { path: "create-payment-link", body: { provider: "bank_transfer", channel: "email" }, done: `Dane do przelewu wysłane e-mailem.`, status: "payment_sent" },
    }[kind];
    setWorking(r.id);
    try {
      if (preview) await new Promise((resolve) => setTimeout(resolve, 700));
      else await hostApi(`reservations/${r.id}/${map.path}`, { method: "POST", body: JSON.stringify(map.body) });
      setLeaving((ids) => [...ids, r.id]);
      await new Promise((resolve) => setTimeout(resolve, 380));
      if (preview) setDemo((rows) => (rows || []).map((row) => row.id === r.id ? { ...row, status: map.status, payment_status: kind === "paid" ? "paid" : row.payment_status } : row));
      else await reload();
      setPending(null); setOpen(null); setLeaving((ids) => ids.filter((id) => id !== r.id));
      notify(preview ? `${map.done} (podgląd — nic nie wysłano)` : map.done);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Nie udało się wykonać akcji.");
    } finally {
      setWorking(null);
    }
  }

  async function refund(r: Row) {
    setWorking(r.id);
    try {
      if (!preview) await hostApi(`reservations/${r.id}/refund`, { method: "POST", body: JSON.stringify({ pin: refundPin }) });
      setRefundPin(""); setPending(null); setOpen(null);
      if (!preview) await reload();
      notify("Zwrot zlecony w Przelewy24 · gość dostał e-mail.");
    } catch (error) { notify(error instanceof Error ? error.message : "Nie udało się zlecić zwrotu."); }
    finally { setWorking(null); }
  }

  const isPending = (r: Row, kind: Pending["kind"]) => pending?.id === r.id && pending?.kind === kind;

  return (
    <div className={styles.st}>
      <section className={styles.stStats}>
        <article data-tone={requested.length ? "alert" : undefined}><span>Czeka na decyzję</span><strong>{requested.length}</strong></article>
        <article><span>Czeka na wpłatę</span><strong>{awaitingPayment.length}</strong></article>
        <article><span>Dziś w TOKAMIE</span><strong>{current.length}</strong></article>
      </section>

      {/* 1 — decisions */}
      <section className={styles.stSection}>
        <header><h2>Do decyzji</h2><p>{requested.length ? "Zaakceptuj lub odrzuć — gość od razu dostanie e-mail." : "Wszystkie prośby są obsłużone."}</p></header>
        {requested.length ? (
          <div className={styles.stCards}>
            {requested.map((r, index) => (
              <article key={r.id} className={styles.stCard} data-leaving={leaving.includes(r.id) || undefined} style={{ animationDelay: `${index * 60}ms` }}>
                <div className={styles.stCardTop}>
                  <div><strong>{r.guest_name}</strong><span>{r.public_code} · {ago(r.created_at)}</span></div>
                  {r.individual_offer_id ? <em>Oferta indywidualna</em> : r.package_name_at_booking ? <em>{r.package_name_at_booking}</em> : null}
                </div>
                <div className={styles.stDates}>
                  <div><span>{dayFmt.format(d(r.checkin))}</span><strong>{dateFmt.format(d(r.checkin))}</strong></div>
                  <i>{nightsLabel(nightsOf(r))}</i>
                  <div><span>{dayFmt.format(d(r.checkout))}</span><strong>{dateFmt.format(d(r.checkout))}</strong></div>
                </div>
                <dl className={styles.stFacts}>
                  <div><dt>Goście</dt><dd>{r.adults} dor. · {r.children || 0} dz.</dd></div>
                  <div><dt>Domki</dt><dd>{houses(r)}</dd></div>
                  <div><dt>Kwota</dt><dd>{money(total(r))}</dd></div>
                </dl>
                {r.guest_message ? <p className={styles.stMessage}>„{r.guest_message}”</p> : null}

                {isPending(r, "approve") ? (
                  <div className={styles.stConfirm}>
                    {depositPicker(r)}
                    <p>{approveText(r)}</p>
                    <div><button type="button" onClick={() => setPending(null)}>Wróć</button><button type="button" className={styles.stPrimary} disabled={working === r.id || !depositReady(r)} onClick={() => void run(r, "approve")}>{working === r.id ? "Wysyłam…" : deposit.type === "full" ? "Akceptuj i wyślij link" : "Akceptuj i wyślij zadatek"}</button></div>
                  </div>
                ) : pending?.id === r.id && pending?.kind === "reject" ? (
                  <div className={styles.stConfirm}>
                    <p><b>Dlaczego odrzucasz?</b> Powód trafi do gościa w e-mailu.</p>
                    <div className={styles.stReasons}>
                      {(Object.keys(rejectionReasons) as RejectionReason[]).map((key) => (
                        <button key={key} type="button" aria-pressed={pending?.reason === key} onClick={() => setPending({ id: r.id, kind: "reject", reason: key })}>{rejectionReasons[key].pl}</button>
                      ))}
                    </div>
                    <div><button type="button" onClick={() => setPending(null)}>Wróć</button><button type="button" className={styles.stDanger} disabled={!pending?.reason || working === r.id} onClick={() => void run(r, "reject", pending?.reason)}>{working === r.id ? "Wysyłam…" : "Odrzuć i powiadom gościa"}</button></div>
                  </div>
                ) : (
                  <div className={styles.stActions}>
                    <button type="button" className={styles.stPrimary} onClick={() => startApprove(r)}>✓ Akceptuj</button>
                    <button type="button" onClick={() => setPending({ id: r.id, kind: "reject" })}>Odrzuć</button>
                    <button type="button" className={styles.stLink} onClick={() => { setOpen(r); setPending(null); }}>Szczegóły</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : <div className={styles.stEmpty}><span>✓</span>Brak próśb do decyzji. Nowe pojawią się tutaj.</div>}
      </section>

      {/* 2 — waiting for payment */}
      {awaitingPayment.length ? (
        <section className={styles.stSection}>
          <header><h2>Czeka na wpłatę</h2><p>Zaakceptowane pobyty bez zaksięgowanej płatności.</p></header>
          <div className={styles.stRows}>
            {awaitingPayment.map((r) => (
              <div key={r.id} className={styles.stRow} data-leaving={leaving.includes(r.id) || undefined}>
                <button type="button" className={styles.stRowMain} onClick={() => setOpen(r)}><strong>{r.guest_name}</strong><span>{range(r)} · {money(total(r))}</span></button>
                {isPending(r, "paid") ? (
                  <div className={styles.stInline}><span>Wpłata dotarła? Gość dostanie potwierdzenie.</span><button type="button" onClick={() => setPending(null)}>Nie</button><button type="button" className={styles.stPrimary} disabled={working === r.id} onClick={() => void run(r, "paid")}>Tak, opłacony</button></div>
                ) : (
                  <div className={styles.stInline}>
                    <button type="button" onClick={() => void run(r, "link")} disabled={working === r.id}>Wyślij link ponownie</button>
                    <button type="button" className={styles.stPrimary} onClick={() => setPending({ id: r.id, kind: "paid" })}>Oznacz jako opłacony</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3 — today */}
      {current.length ? (
        <section className={styles.stSection}>
          <header><h2>Dziś w TOKAMIE</h2><p>Goście, którzy są teraz na miejscu.</p></header>
          <div className={styles.stRows}>
            {current.map((r) => (
              <button key={r.id} type="button" className={styles.stRow} onClick={() => setOpen(r)}>
                <span className={styles.stRowMain}><strong>{r.guest_name}</strong><span>{range(r)} · domki {houses(r)}</span></span>
                <span className={styles.stBadge}>{r.checkout === today ? "Wyjazd dziś" : r.checkin === today ? "Przyjazd dziś" : "Na miejscu"}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3b — Booking.com / AlohaCamp */}
      <HostExternalStays hostApi={hostApi as never} preview={preview} />

      {/* 4 — all stays */}
      <section className={styles.stSection}>
        <header><h2>Wszystkie pobyty</h2>
          <div className={styles.stTools}>
            <input type="search" placeholder="Szukaj: gość, numer, e-mail" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className={styles.segmented}>{(["upcoming", "past", "all"] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "upcoming" ? "Nadchodzące" : value === "past" ? "Minione" : "Wszystkie"}</button>)}</div>
          </div>
        </header>
        <div className={styles.stRows}>
          {archive.map((r) => (
            <button key={r.id} type="button" className={styles.stRow} onClick={() => setOpen(r)}>
              <span className={styles.stRowMain}><strong>{r.guest_name}</strong><span>{r.public_code} · {range(r)}</span></span>
              <span className={styles.stRowAmount}>{money(total(r))}</span>
              <span className={styles.stStatus} data-status={r.status}>{statusLabel[r.status] || r.status}</span>
            </button>
          ))}
          {!archive.length ? <div className={styles.stEmpty}>Nic nie pasuje do wyszukiwania.</div> : null}
        </div>
      </section>

      {/* detail sheet */}
      {open && typeof document !== "undefined" ? createPortal(
        <div className={`${styles.st} ${styles.stSheetOverlay}`} onMouseDown={(event) => { if (event.target === event.currentTarget) { setOpen(null); setPending(null); } }}>
          <aside className={styles.stSheet} role="dialog" aria-modal="true" aria-label={`Pobyt ${open.public_code}`}>
            <header>
              <div><span>{open.public_code}</span><h3>{open.guest_name}</h3></div>
              <button type="button" className={styles.stClose} onClick={() => { setOpen(null); setPending(null); }} aria-label="Zamknij">×</button>
            </header>
            {!["cancelled", "rejected"].includes(open.status) ? (
              <ol className={styles.stTimeline}>{steps.map((step, index) => <li key={step.key} data-state={index < stepIndex(open) ? "done" : index === stepIndex(open) ? "now" : "next"}><i>{index < stepIndex(open) ? "✓" : index + 1}</i>{step.label}</li>)}</ol>
            ) : <p className={styles.stClosed}>{statusLabel[open.status]}</p>}
            <dl className={styles.stSheetFacts}>
              <div><dt>Termin</dt><dd>{range(open)} · {nightsLabel(nightsOf(open))}</dd></div>
              <div><dt>Goście</dt><dd>{open.adults} dorosłych · {open.children || 0} dzieci</dd></div>
              <div><dt>Domki</dt><dd>{houses(open)}</dd></div>
              <div><dt>Kwota</dt><dd>{money(total(open))}</dd></div>
              <div><dt>E-mail</dt><dd><a href={`mailto:${open.guest_email}`}>{open.guest_email}</a></dd></div>
              <div><dt>Telefon</dt><dd><a href={`tel:${open.guest_phone}`}>{open.guest_phone || "—"}</a></dd></div>
              {open.package_name_at_booking ? <div><dt>Pakiet</dt><dd>{open.package_name_at_booking}</dd></div> : null}
              {open.individual_offer_id ? <div><dt>Oferta</dt><dd>{open.individual_offer?.offer_number || "Oferta indywidualna"}</dd></div> : null}
            </dl>
            {open.guest_message ? <p className={styles.stMessage}>„{open.guest_message}”</p> : null}

            <div className={styles.stSheetActions}>
              {open.status === "requested" ? <>
                <button type="button" className={styles.stPrimary} onClick={() => startApprove(open)}>✓ Akceptuj</button>
                <button type="button" onClick={() => setPending({ id: open.id, kind: "reject" })}>Odrzuć</button>
              </> : null}
              {["approved", "payment_sent"].includes(open.status) && open.payment_status !== "paid" ? <>
                <button type="button" className={styles.stPrimary} onClick={() => setPending({ id: open.id, kind: "paid" })}>Oznacz jako opłacony</button>
                <button type="button" onClick={() => void run(open, "link")}>Wyślij link P24 ponownie</button>
                <button type="button" onClick={() => void run(open, "transfer")}>Wyślij dane do przelewu</button>
              </> : null}
            </div>

            {pending?.id === open.id ? (
              <div className={styles.stConfirm}>
                {pending?.kind === "approve" ? <>{depositPicker(open)}<p>{approveText(open)}</p></> : null}
                {pending?.kind === "paid" ? <p><b>Wpłata dotarła?</b> Gość dostanie e-mail z potwierdzeniem rezerwacji.</p> : null}
                {pending?.kind === "cancel" ? <p><b>Anulować pobyt?</b> Gość dostanie e-mail o anulowaniu. Zwrot pieniędzy zlecasz osobno.</p> : null}
                {pending?.kind === "reject" ? <>
                  <p><b>Dlaczego odrzucasz?</b> Powód trafi do gościa w e-mailu.</p>
                  <div className={styles.stReasons}>{(Object.keys(rejectionReasons) as RejectionReason[]).map((key) => <button key={key} type="button" aria-pressed={pending?.reason === key} onClick={() => setPending({ id: open.id, kind: "reject", reason: key })}>{rejectionReasons[key].pl}</button>)}</div>
                </> : null}
                {pending?.kind === "transfer" || pending?.kind === "link" ? null : (
                  <div>
                    <button type="button" onClick={() => setPending(null)}>Wróć</button>
                    {pending?.kind === "approve" ? <button type="button" className={styles.stPrimary} disabled={working === open.id || !depositReady(open)} onClick={() => void run(open, "approve")}>{deposit.type === "full" ? "Akceptuj i wyślij link" : "Akceptuj i wyślij zadatek"}</button> : null}
                    {pending?.kind === "paid" ? <button type="button" className={styles.stPrimary} disabled={working === open.id} onClick={() => void run(open, "paid")}>Tak, opłacony</button> : null}
                    {pending?.kind === "cancel" ? <button type="button" className={styles.stDanger} disabled={working === open.id} onClick={() => void run(open, "cancel")}>Anuluj pobyt</button> : null}
                    {pending?.kind === "reject" ? <button type="button" className={styles.stDanger} disabled={!pending?.reason || working === open.id} onClick={() => void run(open, "reject", pending?.reason)}>Odrzuć i powiadom gościa</button> : null}
                  </div>
                )}
              </div>
            ) : null}

            {!["cancelled", "rejected", "requested"].includes(open.status) ? (
              <div className={styles.stDangerZone}>
                <span>Strefa ostrożności</span>
                <div>
                  {open.status !== "requested" ? <button type="button" onClick={() => setPending({ id: open.id, kind: "cancel" })}>Anuluj pobyt</button> : null}
                  {open.payment_status === "paid" && open.payment_method === "p24" ? (
                    <div className={styles.stRefund}>
                      <p><b>Zwrot pieniędzy przez Przelewy24</b>Zwraca pełną kwotę na tę samą metodę płatności i anuluje pobyt. Wpisz 4-cyfrowy PIN zwrotów.</p>
                      <div>
                        <input type="password" inputMode="numeric" maxLength={4} placeholder="PIN" aria-label="PIN zwrotów" value={refundPin} onChange={(event) => setRefundPin(event.target.value.replace(/\D/g, "").slice(0, 4))} />
                        <button type="button" disabled={refundPin.length !== 4 || working === open.id} onClick={() => void refund(open)}>Zwróć pieniądze</button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </aside>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

function previewReservations(): Row[] {
  const day = (offset: number) => { const date = new Date(); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); };
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const base = { guest_phone: "+48 600 100 200", houses: [{ house: { code: "TO" } }], adults: 2, children: 0 };
  return [
    { ...base, id: "p1", public_code: "TKM-2412", guest_name: "Anna Kowalska", guest_email: "anna@example.com", checkin: day(35), checkout: day(39), adults: 4, children: 2, status: "requested", created_at: hoursAgo(2), total_estimated_cents: 480000, guest_message: "Przyjedziemy z psem — czy to nie problem?", package_name_at_booking: "Święta w TOKAMA" },
    { ...base, id: "p2", public_code: "TKM-2413", guest_name: "Marek Nowak", guest_email: "marek@example.com", checkin: day(12), checkout: day(14), status: "requested", created_at: hoursAgo(26), total_estimated_cents: 190000 },
    { ...base, id: "p3", public_code: "TKM-2414", guest_name: "Julia Wiśniewska", guest_email: "julia@example.com", checkin: day(50), checkout: day(57), adults: 6, houses: [{ house: { code: "KA" } }, { house: { code: "MA" } }], status: "requested", created_at: hoursAgo(0.4), total_estimated_cents: 1260000, individual_offer_id: "o1", individual_offer: { offer_number: "OF-2026-014" } },
    { ...base, id: "p4", public_code: "TKM-2401", guest_name: "Piotr Zieliński", guest_email: "piotr@example.com", checkin: day(6), checkout: day(9), status: "payment_sent", payment_status: "sent", created_at: hoursAgo(70), total_estimated_cents: 285000, payment_method: "p24" },
    { ...base, id: "p5", public_code: "TKM-2398", guest_name: "Ewa Lewandowska", guest_email: "ewa@example.com", checkin: day(-1), checkout: day(2), status: "paid", payment_status: "paid", payment_method: "p24", created_at: hoursAgo(300), total_estimated_cents: 285000, houses: [{ house: { code: "MA" } }] },
    { ...base, id: "p6", public_code: "TKM-2396", guest_name: "Tomasz Wójcik", guest_email: "tomasz@example.com", checkin: day(0), checkout: day(3), status: "confirmed", payment_status: "paid", created_at: hoursAgo(400), total_estimated_cents: 330000, houses: [{ house: { code: "KA" } }] },
    { ...base, id: "p7", public_code: "TKM-2380", guest_name: "Katarzyna Kamińska", guest_email: "kasia@example.com", checkin: day(-20), checkout: day(-17), status: "paid", payment_status: "paid", created_at: hoursAgo(900), total_estimated_cents: 285000 },
    { ...base, id: "p8", public_code: "TKM-2377", guest_name: "Adam Krawczyk", guest_email: "adam@example.com", checkin: day(20), checkout: day(22), status: "cancelled", created_at: hoursAgo(500), total_estimated_cents: 190000 },
  ];
}
