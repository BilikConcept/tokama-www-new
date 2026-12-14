"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./TokamaIntro.module.css";

/**
 * Entry intro (redesign 2026-11, same idea as mmhairshop.com): film, logo, a line, the tagline, then the page.
 * Shown once per browser session on public pages. The boot script hides it before paint for bots,
 * reduced-motion users, repeat views and app-like routes. The words are added only after mount, so the
 * server HTML that search engines read gets no extra text (only a decorative, aria-hidden layer).
 */
export const TOKAMA_INTRO_KEY = "tk-intro-seen";
const SKIP = "^/(admin|rezerwacja|platnosc|oferta|api|pobyt|kanzan|en/booking)";
export const tokamaIntroBootScript = `try{var s=sessionStorage.getItem("${TOKAMA_INTRO_KEY}");var r=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;if(s||r||new RegExp("${SKIP}").test(location.pathname)||/bot|crawl|spider|lighthouse|slurp|preview/i.test(navigator.userAgent)){document.documentElement.setAttribute("data-tk-intro","off")}else{document.documentElement.setAttribute("data-tk-intro","on")}}catch(e){document.documentElement.setAttribute("data-tk-intro","off")}`;

const DURATION = 3400;

export function TokamaIntro() {
  const [state, setState] = useState<"playing" | "leaving" | "gone">("playing");
  const [words, setWords] = useState(false);
  const timers = useRef<number[]>([]);

  const finish = useCallback(() => {
    setState((current) => (current === "playing" ? "leaving" : current));
    timers.current.push(window.setTimeout(() => setState("gone"), 1100));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-tk-intro") !== "on") {
      const id = window.requestAnimationFrame(() => setState("gone"));
      return () => window.cancelAnimationFrame(id);
    }
    const wordsId = window.requestAnimationFrame(() => setWords(true));
    try { sessionStorage.setItem(TOKAMA_INTRO_KEY, "1"); } catch { /* private mode */ }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    timers.current.push(window.setTimeout(finish, DURATION));
    const onKey = () => finish();
    window.addEventListener("keydown", onKey);
    const list = timers.current;
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      window.cancelAnimationFrame(wordsId);
      list.forEach((id) => window.clearTimeout(id));
    };
  }, [finish]);

  useEffect(() => {
    if (state === "gone") {
      document.documentElement.setAttribute("data-tk-intro", "done");
      document.body.style.overflow = "";
    }
  }, [state]);

  if (state === "gone") return null;

  return (
    <div className={styles.intro} data-tk-intro-layer="" data-state={state} aria-hidden="true" role="presentation" onClick={finish}>
      <div className={styles.film}>
        <video src="/desktop/main-hero-drone.mp4" autoPlay muted loop playsInline preload="auto" />
      </div>
      <div className={styles.veil} />
      <div className={styles.center}>
        <span className={styles.logo} />
        <span className={styles.line}><i /></span>
        {words ? (
          <>
            <span className={styles.eyebrow}>Windyki · Pojezierze Iławskie</span>
            <span className={styles.title}>
              <span><b>Nad jeziorem.</b></span>
              <span><b>Blisko natury.</b></span>
            </span>
          </>
        ) : null}
      </div>
      {words ? <span className={styles.foot}>Trzy domki. Prywatna przestrzeń. Twój rytm.</span> : null}
    </div>
  );
}
