"use client";

/**
 * Admin notification centre (redesign 2026-11, same as mmhairshop): bell in the admin top bar.
 * Opening it = everything is read; items newer than the previous visit stay highlighted.
 * "Seen" lives in this browser (localStorage). Clicking a notification opens the right tab.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import styles from "./HostNotifications.module.css";

type Item = { id: string; created_at: string; kind: string; title: string; body: string; href: string | null; todo: boolean };

const ICON: Record<string, string> = {
  request: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h3",
  paid: "M3 6h18v12H3zM3 10h18M7 15h3",
  cancelled: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6",
  order: "M5 8h14l-1.5 12h-11zM9 8V6a3 3 0 0 1 6 0v2",
  arrival: "M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6",
  system: "M4 6h16v12H4zM4 7l8 6 8-6",
};
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const BELL = "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0";
const SEEN_KEY = "tokama-admin-notifications-seen";

function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "teraz";
  if (s < 3600) return `${Math.round(s / 60)} min temu`;
  const d = new Date(iso), today = new Date();
  const hm = d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `dziś ${hm}`;
  const y = new Date(today); y.setDate(today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `wczoraj ${hm}`;
  return d.toLocaleDateString("pl-PL", { day: "numeric", month: "short" }) + ` ${hm}`;
}
function readSeen() { try { return localStorage.getItem(SEEN_KEY); } catch { return null; } }

export function HostNotifications({ token }: { token: string }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  const [prevSeen, setPrevSeen] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "todo">("all");
  const [toast, setToast] = useState<Item | null>(null);
  const [mounted, setMounted] = useState(false);
  const newest = useRef<string | null>(null);
  const first = useRef(true);

  useEffect(() => { const id = requestAnimationFrame(() => { setMounted(true); setLastSeen(readSeen()); }); return () => cancelAnimationFrame(id); }, []);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch("/api/tokama-host/notifications", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) return;
      const list: Item[] = j.items || [];
      if (!first.current && list[0] && newest.current && list[0].created_at > newest.current) {
        setToast(list[0]);
        window.setTimeout(() => setToast((x) => (x?.id === list[0].id ? null : x)), 5200);
      }
      first.current = false;
      newest.current = list[0]?.created_at || newest.current;
      setItems(list);
    } catch { /* offline — try again later */ }
  }, [token]);

  useEffect(() => {
    const kick = window.setTimeout(() => void load(), 0);
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => { window.clearTimeout(kick); window.clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [load]);

  function toggle(next: boolean) {
    if (next) {
      setPrevSeen(lastSeen);
      const now = new Date().toISOString();
      setLastSeen(now);
      try { localStorage.setItem(SEEN_KEY, now); } catch { /* private mode */ }
      setToast(null);
    }
    setOpen(next);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function openItem(n: Item) { setOpen(false); if (n.href) router.push(n.href); }

  const unread = open ? 0 : items.filter((n) => !lastSeen || n.created_at > lastSeen).length;
  const todos = items.filter((n) => n.todo).length;
  const shown = items.filter((n) => filter === "all" || n.todo);

  return <>
    <button type="button" className={styles.bell} data-on={open || undefined} data-ring={unread > 0 || undefined} onClick={() => toggle(!open)} aria-label={unread ? `Powiadomienia, ${unread} nowych` : "Powiadomienia"} aria-expanded={open}>
      <Svg d={BELL} />
      {unread > 0 && <em key={unread}>{unread > 99 ? "99+" : unread}</em>}
    </button>

    {mounted && createPortal(<>
      {toast && !open && <button type="button" className={styles.toast} key={toast.id} onClick={() => { setToast(null); toggle(true); }}>
        <span className={styles.icon} data-kind={toast.kind}><Svg d={ICON[toast.kind] || ICON.system} /></span>
        <span><b>{toast.title}</b><small>{toast.body}</small></span>
      </button>}

      {open && <div className={styles.wrap} onClick={() => toggle(false)}>
        <aside className={styles.panel} onClick={(e) => e.stopPropagation()} aria-label="Centrum powiadomień">
          <header>
            <div><b>Powiadomienia</b><small>Wszystko, co dzieje się w TOKAMIE</small></div>
            <button type="button" onClick={() => toggle(false)} aria-label="Zamknij">×</button>
          </header>
          <div className={styles.filter}>
            <button type="button" data-on={filter === "all" || undefined} onClick={() => setFilter("all")}>Wszystkie</button>
            <button type="button" data-on={filter === "todo" || undefined} onClick={() => setFilter("todo")}>Do zrobienia {todos > 0 && <em>{todos}</em>}</button>
          </div>
          <div className={styles.list}>
            {shown.map((n, i) => <button type="button" key={n.id} className={styles.item} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }} data-new={!prevSeen || n.created_at > prevSeen || undefined} onClick={() => openItem(n)}>
              <span className={styles.icon} data-kind={n.kind}><Svg d={ICON[n.kind] || ICON.system} /></span>
              <span className={styles.text}><b>{n.title}</b>{n.body && <small>{n.body}</small>}<time>{ago(n.created_at)}{n.todo ? " · czeka na Ciebie" : ""}</time></span>
              {(!prevSeen || n.created_at > prevSeen) && <i />}
            </button>)}
            {!shown.length && <div className={styles.empty}><Svg d={BELL} /><b>{filter === "todo" ? "Nic nie czeka na Ciebie" : "Brak powiadomień"}</b><small>Tu trafia wszystko: nowe prośby o rezerwację, płatności, anulowania, zamówienia z Karty Pobytu, przyjazdy i zapisy do newslettera.</small></div>}
          </div>
        </aside>
      </div>}
    </>, document.body)}
  </>;
}
