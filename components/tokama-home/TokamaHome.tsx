"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { TokamaArrow } from "../tokama-site/TokamaArrow";
import styles from "./TokamaHome.module.css";
import { usePresence } from "../system/usePresence";
import { TokamaDateRangePicker } from "../tokama/booking/TokamaDateRangePicker";
import { createPortal } from "react-dom";
import { isRangeAvailable, type NightSignal } from "@/lib/tokama/rangeAvailability";


/* Interior slideshow data */
const INTERIOR_SLIDES = [
  "/images/tokama-wnetrza/0_POZIOM.jpg",
  "/images/tokama-wnetrza/1_POZIOM.jpg",
  "/images/tokama-wnetrza/2_POZIOM.jpg",
  "/images/tokama-wnetrza/3_POZIOM.jpg",
  "/images/tokama-wnetrza/4_POZIOM.jpg",
  "/images/tokama-wnetrza/5_POZIOM.jpg",
  "/images/tokama-wnetrza/6_POZIOM.jpg",
  "/images/tokama-wnetrza/7_POZIOM.jpg",
  "/images/tokama-wnetrza/8_POZIOM.jpg",
] as const;
/* End interior slideshow data */

type Locale = "pl" | "en";
export type HomePackage = {
  id: string;
  slug: string;
  name: string;
  eyebrow: string;
  shortDescription: string;
  priceCents: number | null;
  regularPriceCents?: number | null;
  currency: string;
  heroUrl: string | null;
  heroKind: "image" | "video" | null;
  heroAlt: string;
};

const isChristmasPackage = (item: HomePackage) =>
  /święt|swiet|christmas|bożego|bozego|wigili/i.test(`${item.slug} ${item.name} ${item.eyebrow}`);

export type HomeArticle = {
  slug: string;
  title: string;
  eyebrow: string;
  excerpt: string;
  coverUrl: string | null;
  coverKind: "image" | "video" | null;
  coverAlt: string;
};

const copy = {
  pl: {
    menu: "Menu",
    close: "Zamknij",
    book: "Rezerwuj",
    dates: "Daty",
    guests: "Goście",
    search: "Sprawdź",
    selectDates: "Wybierz daty",
    dateRequired: "Wybierz datę przyjazdu i wyjazdu.",
    adults: "dorośli",
    children: "dzieci",
    decrease: "Zmniejsz",
    increase: "Zwiększ",
    nav: ["Domki", "Relaks", "Eventy", "Galeria", "Kontakt"],
    contact: "Kontakt",
    previousMonth: "Poprzedni miesiąc",
    nextMonth: "Następny miesiąc",
    weekDays: ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"],
  },
  en: {
    menu: "Menu",
    close: "Close",
    book: "Book",
    dates: "Dates",
    guests: "Guests",
    search: "Search",
    selectDates: "Select dates",
    dateRequired: "Choose your check-in and check-out dates.",
    adults: "adults",
    children: "children",
    decrease: "Decrease",
    increase: "Increase",
    nav: ["Cottages", "Relax", "Events", "Gallery", "Contact"],
    contact: "Contact",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    weekDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  },
} as const;

function fromDateKey(value: string) {
  return new Date(`${value}T12:00:00`);
}

function formatDate(value: string, locale: Locale) {
  if (!value) return "";

  return new Intl.DateTimeFormat(locale === "pl" ? "pl-PL" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(fromDateKey(value));
}

function getGuestSummary(adults: number, children: number, locale: Locale) {
  if (locale === "pl") {
    return `${adults} ${adults === 1 ? "dorosły" : "dorosłych"} · ${children} ${
      children === 1 ? "dziecko" : "dzieci"
    }`;
  }

  return `${adults} ${adults === 1 ? "adult" : "adults"} · ${children} ${
    children === 1 ? "child" : "children"
  }`;
}

function OffersViewportHeight() {
  useEffect(() => {
    const header =
      Array.from(document.querySelectorAll("header")).find((element) =>
        element.querySelector('img[src*="tokama-logo"]')
      ) || document.querySelector("header");

    if (!header) return;

    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--tokama-header-height",
        `${header.getBoundingClientRect().height}px`
      );
    };

    updateHeight();

    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    window.addEventListener("resize", updateHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  return null;
}

export function TokamaHome({ locale, packages = [], latestArticle = null }: { locale: Locale; packages?: HomePackage[]; latestArticle?: HomeArticle | null }) {
  const t = copy[locale];
  const bookHref = locale === "pl" ? "/rezerwacja" : "/en/book";

  // Redesign 2026-11: dates and guests are picked in one blurred popup with the booking calendar.
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [plannerFocus, setPlannerFocus] = useState<"dates" | "guests">("dates");
  const plannerPresence = usePresence(calendarOpen, 380);
  const [nightSignals, setNightSignals] = useState<Record<string, NightSignal> | null>(null);
  const [heatRequested, setHeatRequested] = useState(false);
  const [checking, setChecking] = useState(false);
  const footerStageRef = useRef<HTMLElement | null>(null);
  const [interiorSlide, setInteriorSlide] = useState(0);
  const [packageSlide, setPackageSlide] = useState(0);
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [searchError, setSearchError] = useState("");
  const activePackage = packages[packageSlide] || packages[0];
  const christmasPackage = packages.find(isChristmasPackage) || null;
  const christmasPrice = christmasPackage?.priceCents
    ? new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { style: "currency", currency: christmasPackage.currency, maximumFractionDigits: 0 }).format(christmasPackage.priceCents / 100)
    : null;
  const formatPackagePrice = (cents: number, currency: string) => new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
  const priceBefore = (item?: HomePackage | null) => item?.priceCents && item.regularPriceCents && item.regularPriceCents > item.priceCents
    ? <><s className={styles.priceBefore} aria-label={locale === "pl" ? `Cena przed: ${formatPackagePrice(item.regularPriceCents, item.currency)}` : `Previous price: ${formatPackagePrice(item.regularPriceCents, item.currency)}`}>{formatPackagePrice(item.regularPriceCents, item.currency)}</s>{" "}</>
    : null;

  const dateSummary =
    checkin && checkout
      ? `${formatDate(checkin, locale)} — ${formatDate(checkout, locale)}`
      : checkin
        ? `${formatDate(checkin, locale)} —`
        : t.selectDates;

  function openPlanner(focus: "dates" | "guests") {
    setPlannerFocus(focus);
    setCalendarOpen(true);
    if (!heatRequested) {
      setHeatRequested(true);
      void loadHeat();
    }
  }

  async function loadHeat() {
    try {
      const response = await fetch("/api/tokama-booking/calendar-heat");
      if (!response.ok) return null;
      const data = await response.json();
      const map = Object.fromEntries(((data.signals || []) as NightSignal[]).map((signal) => [signal.date, signal]));
      setNightSignals(map);
      return map;
    } catch {
      return null;
    }
  }

  useEffect(() => {
    if (!calendarOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setCalendarOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKey); };
  }, [calendarOpen]);

  useEffect(() => {
    if (!calendarOpen || plannerFocus !== "guests") return;
    const id = window.setTimeout(() => document.getElementById("tokama-planner-guests")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 320);
    return () => window.clearTimeout(id);
  }, [calendarOpen, plannerFocus]);

  async function handleSearch(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();

    if (!checkin || !checkout) {
      setSearchError(t.dateRequired);
      openPlanner("dates");
      return;
    }

    const query = new URLSearchParams({
      checkin,
      checkout,
      adults: String(adults),
      children: String(children),
    });

    // From the popup: check the dates first; if they are free, open the booking straight on the guests step.
    if (calendarOpen) {
      setChecking(true);
      const signals = nightSignals || (await loadHeat());
      setChecking(false);
      if (isRangeAvailable(signals, checkin, checkout, 1) === false) {
        setSearchError(locale === "pl" ? "Ten termin jest już zajęty — wybierz inne daty." : "These dates are already taken — please choose others.");
        return;
      }
      if (locale === "pl") query.set("krok", "goscie");
    }

    window.location.assign(`${bookHref}?${query.toString()}`);
  }


const offerSlides =
    locale === "pl"
      ? [
          {
            tab: "Basen",
            title: <>Basen bliżej <em>natury.</em></>,
            text: "W sezonie wspólny basen jest dostępny dla gości wszystkich trzech domków.",
            action: "Sprawdź dostępność",
            video: "basen.mp4",
          },
          {
            tab: "Sauna",
            title: <>Ciepło dla <em>spokoju.</em></>,
            text: "Sauna pozwala zwolnić tempo i odpocząć po dniu spędzonym nad jeziorem.",
            action: "Sprawdź dostępność",
            video: "sauna.mp4",
          },
          {
            tab: "Jacuzzi",
            title: <>Chwile bez <em>planu.</em></>,
            text: "Jacuzzi w sezonie to przestrzeń na spokojny wieczór i czas tylko dla siebie.",
            action: "Sprawdź dostępność",
            video: "jacuzzi.mp4",
          },
        ]
      : [
          {
            tab: "Pool",
            title: <>A pool close <em>to nature.</em></>,
            text: "During the season, the shared pool is available to guests of all three cottages.",
            action: "Check availability",
            video: "basen.mp4",
          },
          {
            tab: "Sauna",
            title: <>Warmth for <em>stillness.</em></>,
            text: "The sauna lets you slow down and unwind after a day spent by the lake.",
            action: "Check availability",
            video: "sauna.mp4",
          },
          {
            tab: "Hot tub",
            title: <>Moments without <em>a plan.</em></>,
            text: "During the season, the hot tub is a place for quiet evenings and time to yourself.",
            action: "Check availability",
            video: "jacuzzi.mp4",
          },
        ];

  const [offerSlide, setOfferSlide] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setOfferSlide((current) => (current + 1) % offerSlides.length);
    }, 6000);

    return () => window.clearTimeout(timeout);
  }, [offerSlide, offerSlides.length]);
  useEffect(() => {
    if (packages.length < 2) return;
    const timeout = window.setTimeout(() => setPackageSlide(current => (current + 1) % packages.length), 6000);
    return () => window.clearTimeout(timeout);
  }, [packageSlide, packages.length]);
  // Footer scroll animation
  useEffect(() => {
    const stage = footerStageRef.current;

    if (!stage) return;

    let animationFrame = 0;

    const updateAnimation = () => {
      animationFrame = 0;

      const bounds = stage.getBoundingClientRect();
      const travelDistance = Math.max(stage.offsetHeight - window.innerHeight, 1);
      const progress = Math.min(1, Math.max(0, -bounds.top / travelDistance));
      const calendarExit = Math.min(1, Math.max(0, (progress - 0.72) / 0.18));

      stage.style.setProperty("--footer-photo-y", `${progress * 10}%`);
      stage.style.setProperty("--footer-photo-scale", `${1.08 - progress * 0.13}`);
      stage.style.setProperty("--footer-calendar-opacity", `${1 - calendarExit}`);
      stage.style.setProperty("--footer-calendar-y", `${calendarExit * -92}px`);
      stage.style.setProperty("--footer-shade-opacity", `${0.3 + progress * 0.16}`);
    };

    const requestUpdate = () => {
      if (!animationFrame) {
        animationFrame = window.requestAnimationFrame(updateAnimation);
      }
    };

    updateAnimation();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);

    return () => {
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);

      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
    };
  }, []);


  // Interior slideshow
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const timer = window.setTimeout(() => {
      setInteriorSlide((current) => (current + 1) % INTERIOR_SLIDES.length);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [interiorSlide]);


  return (
    <main className={styles.page}>
      <OffersViewportHeight />
      <section id="tokama-home-hero" className={styles.hero} data-tokama-dark-header>
        <video className={styles.video} autoPlay muted loop playsInline preload="auto">
          <source src="/desktop/main-hero-drone.mp4" type="video/mp4" />
        </video>
        <div className={styles.overlay} />
        <div className={styles.snowfall} aria-hidden="true" />

        <div className={styles.heroCopy}>
          <p>{locale === "pl" ? "Windyki · Pojezierze Iławskie" : "Windyki · Iława Lake District"}</p>
          <h1>{locale === "pl" ? "Nad jeziorem." : "By the lake."}<br /><em>{locale === "pl" ? "Blisko natury." : "Close to nature."}</em></h1>
          <span>{locale === "pl" ? "Trzy domki. Prywatna przestrzeń. Twój rytm." : "Three cottages. Private space. Your own rhythm."}</span>
        </div>
        <Link className={styles.heroBook} href={bookHref}><span>{locale === "pl" ? "Rezerwuj pobyt" : "Book your stay"}</span><TokamaArrow /></Link>
        <span className={styles.heroNote}>{locale === "pl" ? "TOKAMA — MIEJSCE, W KTÓRYM CZAS ZWALNIA" : "TOKAMA — A PLACE WHERE TIME SLOWS DOWN"}</span>
        <span className={styles.scrollMarker}><TokamaArrow direction="down" /></span>
        {christmasPackage ? (
          <Link className={styles.christmasHeroPromo} href={`/pakiety/${christmasPackage.slug}`}>
            <span className={styles.christmasHeroPromoTag}>{locale === "pl" ? "Promocja świąteczna" : "Christmas offer"}</span>
            <strong>{christmasPackage.name}</strong>
            {christmasPrice ? <span className={styles.christmasHeroPromoPrice}>{priceBefore(christmasPackage)}{christmasPrice}</span> : null}
            <span className={styles.christmasHeroPromoArrow} aria-hidden="true">→</span>
          </Link>
        ) : null}
      </section>
      <section className={styles.heroAvailability} aria-label={locale === "pl" ? "Sprawdź dostępność" : "Check availability"}>
        <form id="availability" className={styles.availabilityPanel} onSubmit={handleSearch}>
          {searchError ? <p className={styles.formError}>{searchError}</p> : null}

          <div className={styles.availabilityField}>
            <button
              type="button"
              className={styles.availabilityTrigger}
              onClick={() => openPlanner("dates")}
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
            >
              <span>{t.dates}</span>
              <strong>{dateSummary}</strong>
            </button>

          </div>

          <div className={styles.availabilityField}>
            <button
              type="button"
              className={styles.availabilityTrigger}
              onClick={() => openPlanner("guests")}
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
            >
              <span>{t.guests}</span>
              <strong>{getGuestSummary(adults, children, locale)}</strong>
            </button>

          </div>

          <button type="submit" className={styles.searchButton} aria-label={t.search}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <circle cx="10.8" cy="10.8" r="5.8" />
  <path d="m15.2 15.2 4.3 4.3" />
</svg>
            </button>
        </form>
      </section>

      {christmasPackage ? (
        <section id="swieta" className={styles.christmasSection} aria-label={christmasPackage.name} data-tokama-dark-header>
          <div className={styles.christmasPhoto}>
            <Image src={christmasPackage.heroKind === "image" && christmasPackage.heroUrl ? christmasPackage.heroUrl : "/christmas/tokama-swieta.jpg"} alt={christmasPackage.heroAlt || christmasPackage.name} fill sizes="(max-width: 760px) 100vw, 50vw" />
            <video className={styles.christmasVideo} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" poster="/christmas/tokama-zima.jpg">
              <source src="/desktop/christmas-hero.mp4" type="video/mp4" />
            </video>
            <span className={styles.christmasRibbon} aria-hidden="true">{locale === "pl" ? "Promocja świąteczna" : "Christmas offer"}</span>
          </div>
          <div className={styles.christmasContent}>
            <span className={styles.christmasOrnament} aria-hidden="true">✦</span>
            <p className={styles.christmasEyebrow}>{christmasPackage.eyebrow || "Christmas at TOKAMA"}</p>
            <p className={styles.christmasPackageName}>{christmasPackage.name}</p>
            {christmasPackage.shortDescription ? <p>{christmasPackage.shortDescription}</p> : null}
            {christmasPrice ? <p className={styles.christmasPrice}>{priceBefore(christmasPackage)}{christmasPrice}</p> : null}
            <div className={styles.christmasActions}>
              <Link className={styles.christmasButton} href={`/pakiety/${christmasPackage.slug}`}>{locale === "pl" ? "Poznaj pakiet" : "Explore package"} <TokamaArrow /></Link>
              <Link className={styles.christmasLink} href="/pakiety">{locale === "pl" ? "Wszystkie pakiety" : "All packages"} →</Link>
            </div>
          </div>
        </section>
      ) : null}

      <section className={styles.homeIntro}>
        <div className={styles.homeIntroInner}>
          <h2>
            Miejsce, w którym <em>czas zwalnia.</em>
          </h2>
          <p>
            Trzy kameralne domki nad jeziorem, sześć kilometrów od Iławy.
            Prywatna przestrzeń na poranki bez pośpiechu i wieczory bliżej natury.
          </p>
        </div>
      </section>

      <section
        className={styles.interiorSlideshow}
        aria-label={locale === "pl" ? "Galeria wnętrz domków TOKAMA" : "TOKAMA cottage interior gallery"}
      >
        {INTERIOR_SLIDES.map((image, index) => (
          <div
            key={image}
            className={
              index === interiorSlide
                ? `${styles.interiorSlide} ${styles.interiorSlideActive}`
                : styles.interiorSlide
            }
          >
            <Image
              src={image}
              alt={
                locale === "pl"
                  ? `Wnętrze domku TOKAMA — zdjęcie ${index + 1}`
                  : `TOKAMA cottage interior — image ${index + 1}`
              }
              fill
              sizes="100vw"
            />
          </div>
        ))}

        <div className={styles.interiorProgress} aria-hidden="true">
          {INTERIOR_SLIDES.map((image, index) => (
            <span
              key={image}
              className={
                index === interiorSlide
                  ? `${styles.interiorProgressItem} ${styles.interiorProgressItemActive}`
                  : styles.interiorProgressItem
              }
            />
          ))}
        </div>
      </section>

      <section id="relaks" className={styles.relaxIntro}>
        <div className={styles.relaxIntroContent}>
          <h2 className={styles.relaxIntroHeading}>
            {locale === "pl" ? (
              <>
                Strefa relaksu bliżej <em>natury.</em>
              </>
            ) : (
              <>
                A relaxation area closer to <em>nature.</em>
              </>
            )}
          </h2>

          <p className={styles.relaxIntroDescription}>
            {locale === "pl" ? (
              <>
                Wspólna strefa relaksu pozwala zwolnić po dniu nad jeziorem.
                W sezonie czekają na Ciebie basen z podgrzewaną wodą oraz
                jacuzzi na świeżym powietrzu, a w chłodniejsze miesiące sauna.
              </>
            ) : (
              <>
                Our shared relaxation area is made for slowing down after a
                day by the lake. During the season, enjoy the heated pool and
                outdoor hot tub; in cooler months, the sauna awaits.
              </>
            )}
          </p>
        </div>
      </section>






      <section id="oferty" className={styles.offers}>
        <div className={styles.offersVisual}>
          <video
            key={offerSlides[offerSlide].video}
            className={styles.offersVideo}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          >
            <source src={`/desktop/${offerSlides[offerSlide].video}`} type="video/mp4" />
          </video>
          <div className={styles.offersShade} />

          <div className={styles.offersTabs} role="tablist" aria-label={locale === "pl" ? "Strefa relaksu" : "Relaxation area"}>
            {offerSlides.map((slide, index) => {
              const isActive = index === offerSlide;

              return (
                <button
                  key={slide.tab}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={styles.offersTab}
                  onClick={() => setOfferSlide(index)}
                >
                  <span className={styles.offersTabLabel}>{slide.tab}</span>
                  <span className={styles.offersTabTrack} aria-hidden="true">
                    {isActive && <span key={offerSlide} className={styles.offersTabProgress} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div key={offerSlide} className={`${styles.offersContent} ${styles.offersSlideContent}`}>
            <h2 className={styles.offersTitle}>{offerSlides[offerSlide].title}</h2>
            <p className={styles.offersText}>{offerSlides[offerSlide].text}</p>
            <Link href={bookHref} className={styles.offersButton}>
              {offerSlides[offerSlide].action}
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.eventIntro}>
        <div className={styles.eventIntroInner}>
          <h2>
            {locale === "pl" ? (
              <>Kameralne wydarzenia z własną <em>oprawą.</em></>
            ) : (
              <>Intimate events with their own <em>setting.</em></>
            )}
          </h2>

          <p>
            {locale === "pl"
              ? "Od rodzinnych uroczystości po spotkania w mniejszym gronie — w TOKAMA łączymy przestrzeń rekreacyjno-integracyjną, noclegi i otoczenie natury w jednym miejscu."
              : "From family celebrations to smaller gatherings — TOKAMA brings together an event venue, accommodation and the calm of nature in one place."}
          </p>
        </div>
      </section>

      <section id="eventy" className={styles.eventVenue} data-tokama-dark-header>
        <video
          className={styles.eventVenueVideo}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
        >
          <source src="/desktop/sala.mp4" type="video/mp4" />
        </video>
        <div className={styles.eventVenueShade} />

        <div className={styles.eventVenueContent}>
          <h2>
            {locale === "pl" ? (
              <>Przestrzeń rekreacyjno-integracyjna blisko <em>natury.</em></>
            ) : (
              <>An event venue close <em>to nature.</em></>
            )}
          </h2>

          <p>
            {locale === "pl"
              ? "Kameralna przestrzeń dla maksymalnie 40 osób, wyposażona kuchnia, nagłośnienie i noclegi w trzech domkach. Catering dobieramy do charakteru wydarzenia."
              : "An intimate space for up to 40 guests, with an equipped kitchen, sound system and accommodation in all three cottages. Catering is tailored to your event."}
          </p>

          <a
            href="mailto:kontakt@tokama.pl?subject=Przestrze%C5%84%20rekreacyjno-integracyjna%20TOKAMA"
            className={styles.eventVenueButton}
          >
            {locale === "pl" ? "Zapytaj o termin" : "Ask about a date"}
          </a>
        </div>
      </section>

      {packages.length ? (
        <section className={`${styles.offers} ${isChristmasPackage(activePackage) ? styles.offersChristmas : ""}`} data-tokama-dark-header aria-label={locale === "pl" ? "Pakiety TOKAMA" : "TOKAMA packages"}>
          <div className={styles.offersVisual}>
            {isChristmasPackage(activePackage) ? <div className={styles.snowfall} aria-hidden="true" /> : null}
            {activePackage.heroKind === "video" && activePackage.heroUrl ? <video key={activePackage.heroUrl} className={styles.offersVideo} src={activePackage.heroUrl} autoPlay muted loop playsInline /> : null}
            {activePackage.heroKind === "image" && activePackage.heroUrl ? <Image key={activePackage.heroUrl} className={styles.offersVideo} src={activePackage.heroUrl} alt={activePackage.heroAlt || activePackage.name} fill sizes="100vw" /> : null}
            {!activePackage.heroUrl ? <Image className={styles.offersVideo} src="/images/tokama-wnetrza/0_POZIOM.jpg" alt="Wnętrze domku TOKAMA" fill sizes="100vw" /> : null}
            <div className={styles.offersShade} />
            <div className={styles.offersTabs} role="tablist">{packages.map((item,index)=>{const isActive=index===packageSlide;return <button key={item.id} type="button" role="tab" aria-selected={isActive} className={styles.offersTab} onClick={()=>setPackageSlide(index)}><span className={styles.offersTabLabel}>{item.name}</span><span className={styles.offersTabTrack} aria-hidden="true">{isActive?<span key={packageSlide} className={styles.offersTabProgress}/>:null}</span></button>;})}</div>
            <div key={packageSlide} className={`${styles.offersContent} ${styles.offersSlideContent}`}>
              <p className={styles.offersKicker}>{activePackage.eyebrow || (locale === "pl" ? "PAKIET TOKAMA" : "TOKAMA PACKAGE")}</p>
              <h2 className={styles.offersTitle}>{activePackage.name}</h2>
              {activePackage.shortDescription ? <p className={styles.offersText}>{activePackage.shortDescription}</p> : null}
              {activePackage.priceCents ? <p className={styles.packagePrice}>{priceBefore(activePackage)}{new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { style: "currency", currency: activePackage.currency, maximumFractionDigits: 0 }).format(activePackage.priceCents / 100)}</p> : null}
              <Link className={styles.offersButton} href={`/pakiety/${activePackage.slug}`}>{locale === "pl" ? "Poznaj pakiet" : "Explore package"}</Link>
              <Link className={styles.allPackagesLink} href="/pakiety">{locale === "pl" ? "Wszystkie pakiety" : "All packages"} <TokamaArrow direction="right" /></Link>
            </div>
          </div>
        </section>
      ) : null}

      {latestArticle ? (
        <section className={styles.latestStory} data-tokama-dark-header>
          <div className={styles.latestStoryMedia}>
            {latestArticle.coverKind === "video" && latestArticle.coverUrl ? (
              <video src={latestArticle.coverUrl} autoPlay muted loop playsInline />
            ) : (
              <Image
                src={latestArticle.coverUrl || "/images/tokama-wnetrza/5_POZIOM.jpg"}
                alt={latestArticle.coverAlt || latestArticle.title}
                fill
                sizes="100vw"
              />
            )}
          </div>
          <div className={styles.latestStoryShade} />
          <div className={styles.latestStoryCopy}>
            <span>{latestArticle.eyebrow || "TOKAMA JOURNAL"}</span>
            <h2>{latestArticle.title}</h2>
            <p>{latestArticle.excerpt}</p>
            <Link href={`/blog/${latestArticle.slug}`}>
              {locale === "pl" ? "Czytaj opowieść" : "Read the story"} <TokamaArrow direction="right" />
            </Link>
          </div>
        </section>
      ) : null}

    
                  





      {false ? (
            <footer className={`${styles.siteFooter} ${styles.legacyHomeFooter}`}>
        <div className={styles.footerBooking}>
          <div className={styles.footerBookingInner}>
            <h2 className={styles.footerBookingHeading}>
              {locale === "pl" ? <>Zaplanuj pobyt bliżej <em>natury.</em></> : <>Plan a stay closer to <em>nature.</em></>}
            </h2>

<form id="footer-availability" className={styles.availabilityPanel} onSubmit={handleSearch}>
          {searchError ? <p className={styles.formError}>{searchError}</p> : null}

          <div className={styles.availabilityField}>
            <button
              type="button"
              className={styles.availabilityTrigger}
              onClick={() => openPlanner("dates")}
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
            >
              <span>{t.dates}</span>
              <strong>{dateSummary}</strong>
            </button>

          </div>

          <div className={styles.availabilityField}>
            <button
              type="button"
              className={styles.availabilityTrigger}
              onClick={() => openPlanner("guests")}
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
            >
              <span>{t.guests}</span>
              <strong>{getGuestSummary(adults, children, locale)}</strong>
            </button>

          </div>

          <button type="submit" className={styles.searchButton} aria-label={t.search}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <circle cx="10.8" cy="10.8" r="5.8" />
  <path d="m15.2 15.2 4.3 4.3" />
</svg>
            </button>
        </form>
          </div>
        </div>

        <div className={styles.footerDetails}>
          <Link href={locale === "pl" ? "/" : "/en"} className={styles.footerBrand} aria-label="TOKAMA">
            <Image
              src="/tokama-logo.svg"
              alt="TOKAMA"
              width={220}
              height={60}
              className={styles.footerLogoImage}
            />
          </Link>

          <div className={styles.footerContact}>
            <a href="mailto:kontakt@tokama.pl">kontakt@tokama.pl</a>
            <a href="tel:+48604811474">+48 604 811 474</a>
            <a
              href="https://maps.app.goo.gl/nkLn5xqxD4Q2GnaR8"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Otwórz lokalizację TOKAMA w Google Maps"
            >
              Windyki 116, 14-200 Iława
            </a>
          </div>

          <div className={styles.footerLegal}>
            <Link href="/regulamin-rezerwacji">Regulamin rezerwacji</Link>
            <Link href="/polityka-prywatnosci">Polityka prywatności</Link>
            <Link href="/polityka-cookie">Polityka cookie</Link>
            <span>NIP 7441830510</span>
            <div className={styles.footerPayments} aria-label="Obsługiwane metody płatności">
              <span>Bezpieczne płatności</span>
              <div>
                <Image
                  src="https://www.przelewy24.pl/themes/przelewy24/assets/img/base/przelewy24_logo_2022.svg"
                  alt="Przelewy24"
                  width={92}
                  height={24}
                  unoptimized
                />
                <Image src="/tokama/payments/blik.svg" alt="BLIK" width={44} height={24} />
                <b>VISA</b>
                <b>Mastercard</b>
              </div>
            </div>
            <span>© {new Date().getFullYear()} TOKAMA</span>
          </div>
        </div>
      </footer>
      ) : null}


      {plannerPresence.mounted && typeof document !== "undefined" ? createPortal(
        <div
          className={styles.plannerOverlay}
          data-closing={plannerPresence.closing || undefined}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setCalendarOpen(false); }}
        >
          <div className={styles.planner} role="dialog" aria-modal="true" aria-labelledby="tokama-planner-title" data-lenis-prevent>
            <div className={styles.plannerHead}>
              <p id="tokama-planner-title" className={styles.plannerTitle}>{t.selectDates}</p>
              <button type="button" className={styles.plannerClose} onClick={() => setCalendarOpen(false)} aria-label={t.close}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className={styles.plannerBody}>
              <TokamaDateRangePicker
                locale={locale}
                checkin={checkin}
                checkout={checkout}
                minNights={2}
                dateSignals={(nightSignals || undefined) as React.ComponentProps<typeof TokamaDateRangePicker>["dateSignals"]}
                onCheckinChange={(value) => { setCheckin(value); setSearchError(""); }}
                onCheckoutChange={(value) => { setCheckout(value); setSearchError(""); }}
              />

              <div id="tokama-planner-guests" className={styles.plannerGuests} data-focus={plannerFocus === "guests" || undefined}>
                <p className={styles.plannerLabel}>{t.guests}</p>
                <div className={styles.plannerGuestRows}>
                  <div className={styles.plannerGuestRow}>
                    <span>{t.adults}</span>
                    <div>
                      <button type="button" onClick={() => setAdults((value) => Math.max(1, value - 1))} aria-label={`${t.decrease} ${t.adults}`}>−</button>
                      <strong>{adults}</strong>
                      <button type="button" onClick={() => setAdults((value) => Math.min(21, value + 1))} aria-label={`${t.increase} ${t.adults}`}>+</button>
                    </div>
                  </div>
                  <div className={styles.plannerGuestRow}>
                    <span>{t.children}</span>
                    <div>
                      <button type="button" onClick={() => setChildren((value) => Math.max(0, value - 1))} aria-label={`${t.decrease} ${t.children}`}>−</button>
                      <strong>{children}</strong>
                      <button type="button" onClick={() => setChildren((value) => Math.min(30, value + 1))} aria-label={`${t.increase} ${t.children}`}>+</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.plannerFoot}>
              <div className={styles.plannerSummary}>
                <strong>{dateSummary}</strong>
                <span>{getGuestSummary(adults, children, locale)}</span>
                {searchError ? <em className={styles.plannerError} role="alert">{searchError}</em> : null}
              </div>
              <button type="button" className={styles.plannerCta} disabled={!checkin || !checkout || checking} onClick={() => void handleSearch()}>
                {checking ? "…" : t.search} <TokamaArrow />
              </button>
            </div>
          </div>
        </div>
      , document.body) : null}
    </main>
  );
}
