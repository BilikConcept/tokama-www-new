"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { TokamaArrow } from "./TokamaArrow";
import styles from "./TokamaSiteHeader.module.css";

type Locale = "pl" | "en";
export function TokamaSiteHeader({ locale, transparentOnHero = false }: { locale: Locale; transparentOnHero?: boolean }) {
  const pl = locale === "pl";
  const [isHero, setIsHero] = useState(transparentOnHero);
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousOverflow = useRef("");
  const homeHref = pl ? "/" : "/en";
  const bookHref = pl ? "/rezerwacja" : "/en/book";
  const packagesHref = "/pakiety";
  const christmasHref = "/pakiety/s";
  const nav = [
    { label: pl ? "Pakiety" : "Packages", href: packagesHref },
    { label: pl ? "Pakiety świąteczne" : "Christmas packages", href: christmasHref },
    { label: pl ? "Domki" : "Cottages", href: pl ? "/domki" : "/en/cottages" },
    { label: pl ? "Relaks" : "Relax", href: pl ? "/relaks" : "/en/relax" },
    { label: pl ? "Eventy" : "Events", href: pl ? "/eventy" : "/en/events" },
    { label: "Journal", href: "/blog" },
    { label: pl ? "Kontakt" : "Contact", href: pl ? "/kontakt" : "/en/contact" },
  ];
  useEffect(() => {
    if (!transparentOnHero) return;
    const updateTheme = () => {
      const headerBottom = toggleRef.current?.closest("header")?.getBoundingClientRect().bottom || 0;
      setIsHero(Array.from(document.querySelectorAll("[data-tokama-dark-header]")).some(section => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= headerBottom && bounds.bottom > headerBottom;
      }));
    };
    updateTheme();
    window.addEventListener("scroll", updateTheme, { passive: true });
    window.addEventListener("resize", updateTheme);
    return () => { window.removeEventListener("scroll", updateTheme); window.removeEventListener("resize", updateTheme); };
  }, [transparentOnHero]);
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (dialogRef.current?.open) document.body.style.overflow = previousOverflow.current;
  }, []);
  function openMenu() {
    if (dialogRef.current?.open) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setClosing(false);
    previousOverflow.current = document.body.style.overflow;
    dialogRef.current?.showModal();
    document.body.style.overflow = "hidden";
  }
  function closeMenu() {
    if (!dialogRef.current?.open || closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { dialogRef.current.close(); return; }
    setClosing(true);
    closeTimer.current = setTimeout(() => dialogRef.current?.close(), 420);
  }
  function finishClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    document.body.style.overflow = previousOverflow.current;
    setClosing(false);
    toggleRef.current?.focus();
  }
  return <>
    <header className={[styles.header, transparentOnHero ? styles.homeHeader : "", transparentOnHero && isHero ? styles.headerHero : ""].filter(Boolean).join(" ")}>
      {transparentOnHero && (
        <Link className={styles.christmasBar} href="/pakiety/s">
          <span className={styles.christmasStar} aria-hidden="true">✦</span>
          <span>Christmas at TOKAMA</span>
          <span className={styles.christmasTeaser}>{pl ? "Pakiet świąteczny już dostępny" : "Christmas package now available"}</span>
          <TokamaArrow />
        </Link>
      )}
      <div className={styles.leftGroup}>
        <button ref={toggleRef} type="button" className={styles.menuToggle} onClick={openMenu} aria-label={pl ? "Otwórz menu" : "Open menu"} aria-haspopup="dialog" aria-controls="tokama-menu"><span className={styles.menuLines} aria-hidden="true" /><span className={styles.menuLabel}>{pl ? "Odkrywaj" : "Explore"}</span></button>
        <span className={styles.place}>Windyki · {pl ? "Polska" : "Poland"}</span>
      </div>
      <Link href={homeHref} className={styles.logo} aria-label="TOKAMA"><Image src="/tokama-logo.svg" alt="TOKAMA Windyki" width={194} height={48} priority /></Link>
      <div className={styles.rightGroup}><Link href={packagesHref} className={styles.packages}>{pl ? "Pakiety" : "Packages"}</Link><Link href={bookHref} className={styles.book}><span>{pl ? "Rezerwuj pobyt" : "Book your stay"}</span><TokamaArrow /></Link></div>
    </header>
    <dialog style={{ backdropFilter: "blur(22px) saturate(.7)", WebkitBackdropFilter: "blur(22px) saturate(.7)" }} ref={dialogRef} id="tokama-menu" className={[styles.menu, closing ? styles.closing : ""].filter(Boolean).join(" ")} aria-labelledby="tokama-menu-title" data-lenis-prevent onCancel={event => { event.preventDefault(); closeMenu(); }} onClose={finishClose}>
      <div className={styles.menuTop}><Image src="/tokama-logo.svg" alt="TOKAMA" width={150} height={37} /><button type="button" className={styles.close} onClick={closeMenu}>{pl ? "Zamknij" : "Close"}<span aria-hidden="true">×</span></button></div>
      <div className={styles.menuGrid}><div><p id="tokama-menu-title" className={styles.eyebrow}>{pl ? "Odkrywaj TOKAMĘ" : "Explore TOKAMA"}</p><nav className={styles.menuNav} aria-label="TOKAMA">{nav.map((item, index) => <Link key={item.href} href={item.href} onClick={closeMenu}>{item.label}<span>{String(index + 1).padStart(2, "0")}</span></Link>)}</nav></div>
        <aside><p className={styles.eyebrow}>{pl ? "Nad jeziorem. Blisko natury." : "By the lake. Close to nature."}</p><p className={styles.menuPoem}>{pl ? <>Twoje miejsce<br /> na chwilę<br /> <em>oddechu.</em></> : <>Your place<br /> for a moment<br /> <em>of calm.</em></>}</p><Link className={styles.menuBook} href={bookHref} onClick={closeMenu}>{pl ? "Zaplanuj pobyt" : "Plan your stay"}<TokamaArrow /></Link><div className={styles.menuDetails}><a href="mailto:kontakt@tokama.pl">kontakt@tokama.pl</a><a href="tel:+48604811474">+48 604 811 474</a><Link href={pl ? "/en" : "/"} onClick={closeMenu}>{pl ? "English version" : "Wersja polska"} <TokamaArrow /></Link></div></aside>
      </div>
      <footer className={styles.menuFooter}><span>WINDYKI 116 · {pl ? "POJEZIERZE IŁAWSKIE" : "IŁAWA LAKE DISTRICT"}</span><div><a href="https://www.instagram.com/tokama_windyki/" target="_blank" rel="noopener noreferrer">Instagram <TokamaArrow /></a><a href="https://www.facebook.com/tokama.domki/" target="_blank" rel="noopener noreferrer">Facebook <TokamaArrow /></a></div></footer>
      <nav className={styles.menuExtra} aria-label={pl ? "Informacje" : "Information"}><Link href="/atrakcje" onClick={closeMenu}>{pl ? "Atrakcje w okolicy" : "Nearby attractions"}</Link><Link href="/jezioro-labedz" onClick={closeMenu}>{pl ? "Jezioro Łabędź" : "Lake Łabędź"}</Link><Link href="/jezioro-jeziorak" onClick={closeMenu}>{pl ? "Jezioro Jeziorak" : "Lake Jeziorak"}</Link><Link href="/polityka-prywatnosci" onClick={closeMenu}>{pl ? "Polityka prywatności" : "Privacy policy"}</Link><Link href="/polityka-cookie" onClick={closeMenu}>{pl ? "Polityka cookie" : "Cookie policy"}</Link></nav>
    </dialog>
  </>;
}
