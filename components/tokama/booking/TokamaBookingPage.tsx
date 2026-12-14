"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { usePresence } from "@/components/system/usePresence";
import { isRangeAvailable } from "@/lib/tokama/rangeAvailability";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  calculateDynamicStayPrice,
  formatMoney,
  getHousesNeeded,
  getNights,
  type BookingSettings,
} from "@/lib/tokama/pricing";
import {
  calculateDiscountCents,
  normalizeDiscountCode,
} from "@/lib/tokama/discounts";
import {
  TOKAMA_PRIVACY_PATH,
  TOKAMA_PRIVACY_VERSION,
  TOKAMA_TERMS_PATH,
  TOKAMA_TERMS_VERSION,
} from "@/lib/tokama/legal";
import { TokamaDateRangePicker } from "./TokamaDateRangePicker";
import { validatePackageStay } from "@/lib/tokama/packageAvailability";
import { trackOnce, trackTokamaEvent } from "@/lib/tokama/analytics";
import styles from "./TokamaBookingPage.module.css";

type Locale = "pl" | "en";
type BookingPackage = {
  slug: string;
  name: string;
  eyebrow: string;
  headline: string;
  short_description: string;
  package_price_cents: number | null;
  currency: string;
  min_nights: number;
  max_guests: number | null;
  booking_note: string;
  weekdays: number[];
  valid_from: string | null;
  valid_to: string | null;
};
type BookingIndividualOffer = { id:string; offer_number:string; checkin:string; checkout:string; guests:number; currency:string; accepted_variant_id:string; variants:{id:string;label:string;total_cents:number}[] };

const content = {
  pl: {
    kicker: "Rezerwacja",
    title: (
      <>
        Zaplanuj swój <em>pobyt</em>.
      </>
    ),
    intro:
      "Wybierz termin, liczbę gości i dodatki. Zobaczysz wyliczoną cenę pobytu, a po wysłaniu prośby host potwierdzi dostępność i wyśle link do płatności.",
    dates: "Termin",
    guests: "Goście",
    details: "Dane gościa",
    checkin: "Przyjazd",
    checkout: "Wyjazd",
    adults: "Dorośli",
    children: "Dzieci",
    name: "Imię i nazwisko",
    email: "Email",
    phone: "Telefon",
    message: "Wiadomość opcjonalna",
    messagePlaceholder: "Napisz, jeśli chcesz dodać coś do rezerwacji.",
    addons: "Opcje dodatkowe",
    summary: "Twój pobyt",
    houses: "Domki",
    nights: "Noce",
    stay: "Pobyt",
    extras: "Dodatki",
    total: "Razem",
    minimumStay: "Minimalna liczba dób",
    submit: "Wyślij prośbę o rezerwację — z obowiązkiem zapłaty",
    success: "Prośba została wysłana. Host potwierdzi rezerwację i wyśle link do płatności.",
    error: "Nie udało się wysłać prośby. Sprawdź dane i spróbuj ponownie.",
    paymentInfo: "Płatność wykonasz dopiero po akceptacji terminu przez hosta.",
    onsiteExtras:
      "Śniadanie, piknik, sushi i inne opcje dodatkowe zamówisz wygodnie już podczas pobytu.",
    processRequest: "Prośba",
    processApproval: "Akceptacja hosta",
    processPayment: "Płatność",
    decrease: "Zmniejsz",
    increase: "Zwiększ",
    perStay: "za pobyt",
    perNight: "za noc",
    perHouse: "za domek / pobyt",
    perPersonNight: "za osobę / noc",
    discountCode: "Kod rabatowy",
    discountPlaceholder: "Wpisz kod",
    applyDiscount: "Zastosuj",
    applyingDiscount: "Sprawdzam...",
    discountApplied: "Kod został zastosowany",
    invalidDiscount: "Kod jest nieprawidłowy, nieaktywny lub wygasł.",
    discount: "Rabat",
    filmCaption: "TOKAMA · NAD JEZIOREM",
  },
  en: {
    kicker: "Booking",
    title: (
      <>
        Plan your <em>stay</em>.
      </>
    ),
    intro:
      "Choose your dates, number of guests and extras. You will see the calculated stay price, and after sending the request, the host will confirm availability and send a payment link.",
    dates: "Dates",
    guests: "Guests",
    details: "Guest details",
    checkin: "Check-in",
    checkout: "Check-out",
    adults: "Adults",
    children: "Children",
    name: "Full name",
    email: "Email",
    phone: "Phone",
    message: "Optional message",
    messagePlaceholder: "Add anything you would like us to know about your stay.",
    addons: "Additional options",
    summary: "Your stay",
    houses: "Houses",
    nights: "Nights",
    stay: "Stay",
    extras: "Extras",
    total: "Total",
    minimumStay: "Minimum stay",
    submit: "Send booking request — with obligation to pay",
    success: "Your request has been sent. The host will confirm it and send a payment link.",
    error: "Could not send the request. Please check the details and try again.",
    paymentInfo: "Payment is due only after the host accepts your dates.",
    onsiteExtras:
      "Breakfast, picnic baskets, sushi and other extras can be ordered during your stay.",
    processRequest: "Request",
    processApproval: "Host approval",
    processPayment: "Transfer details",
    decrease: "Decrease",
    increase: "Increase",
    perStay: "per stay",
    perNight: "per night",
    perHouse: "per house / stay",
    perPersonNight: "per person / night",
    discountCode: "Discount code",
    discountPlaceholder: "Enter code",
    applyDiscount: "Apply",
    applyingDiscount: "Checking...",
    discountApplied: "Discount code applied",
    invalidDiscount: "The code is invalid, inactive or expired.",
    discount: "Discount",
    filmCaption: "TOKAMA · BY THE LAKE",
  },
};

const fallbackSettings: BookingSettings = {
  currency: "PLN",
  base_price_per_house_per_night_cents: 120000,
  min_nights: 2,
  max_adults_per_house: 7,
  houses_total: 3,
  is_booking_open: true,
};

function clampNumber(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}


function getFiniteNumber(value: unknown, fallback: number) {
  const nextValue = Number(value);

  return Number.isFinite(nextValue) ? nextValue : fallback;
}

const PHONE_COUNTRY_CODES = [
  { code: "+48", label: "Poland", flag: "PL" },
  { code: "+49", label: "Germany", flag: "DE" },
  { code: "+44", label: "United Kingdom", flag: "UK" },
  { code: "+31", label: "Netherlands", flag: "NL" },
  { code: "+33", label: "France", flag: "FR" },
  { code: "+34", label: "Spain", flag: "ES" },
  { code: "+39", label: "Italy", flag: "IT" },
  { code: "+47", label: "Norway", flag: "NO" },
  { code: "+46", label: "Sweden", flag: "SE" },
  { code: "+45", label: "Denmark", flag: "DK" },
  { code: "+354", label: "Iceland", flag: "IS" },
  { code: "+1", label: "United States / Canada", flag: "US" },
];

function normalizePhone(countryCode: string, phone: string) {
  const cleanCountryCode = countryCode.replace(/[^+0-9]/g, "");
  const cleanPhone = phone.replace(/[^0-9]/g, "");

  if (!cleanPhone) return "";

  return `${cleanCountryCode}${cleanPhone}`;
}


function formatDate(value: string) {
  if (!value) return "—";

  const [year, month, day] = value.split("-");

  if (!year || !month || !day) return value;

  return `${day}.${month}.${year}`;
}

function packageWeekdaysLabel(days: number[] | null | undefined, locale: Locale) {
  const list = (days || []).filter((day) => day >= 1 && day <= 7).sort((a, b) => a - b);
  const short = locale === "pl" ? ["pn", "wt", "śr", "cz", "pt", "sb", "nd"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  if (!list.length || list.length === 7) return locale === "pl" ? "przyjazd każdego dnia" : "arrival any day";
  const contiguous = list.every((day, index) => index === 0 || day === list[index - 1] + 1);
  const label = contiguous && list.length > 2 ? `${short[list[0] - 1]}–${short[list[list.length - 1] - 1]}` : list.map((day) => short[day - 1]).join(", ");
  return (locale === "pl" ? "przyjazd: " : "arrival: ") + label;
}

function polishNightLabel(nights: number) {
  if (nights === 1) return "noc";
  if (nights >= 2 && nights <= 4) return "noce";
  return "nocy";
}

export function TokamaBookingPage({ locale = "pl" }: { locale?: Locale }) {
  const params = useSearchParams();
  const t = content[locale];
  const packageSlug = params.get("package") || "";
  const individualOfferToken = params.get("individual_offer") || "";

  const [settings, setSettings] = useState<BookingSettings>(fallbackSettings);
  const [dateSignals, setDateSignals] = useState<Record<string, { level: "calm" | "popular" | "hot"; available_houses: number; price_cents: number }>>({});
  const [selectedPackage, setSelectedPackage] = useState<BookingPackage | null>(null);
  const [individualOffer, setIndividualOffer] = useState<BookingIndividualOffer | null>(null);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const [availabilitySuggestions, setAvailabilitySuggestions] = useState<
    { checkin: string; checkout: string }[]
  >([]);
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [bookingDataReady, setBookingDataReady] = useState(false);
  const availabilityPresence = usePresence(availabilityModalOpen, 340);
  const [submittedReservationCode, setSubmittedReservationCode] = useState<string | null>(null);

  const [checkin, setCheckin] = useState(params.get("checkin") || "");
  const [checkout, setCheckout] = useState(params.get("checkout") || "");
  const [adults, setAdults] = useState(
    clampNumber(Number(params.get("adults") || 2), 1, 21)
  );
  const [children, setChildren] = useState(
    clampNumber(Number(params.get("children") || 0), 0, 30)
  );

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+48");
  const [guestMessage, setGuestMessage] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [discountStatus, setDiscountStatus] = useState<
    "idle" | "loading" | "applied" | "error"
  >("idle");
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string;
    discountType: "percent" | "amount";
    discountPercent: number;
    discountAmountCents: number;
  } | null>(null);

  useEffect(() => {
    trackOnce("view_booking", `${locale}-${individualOfferToken || packageSlug || "standard"}`, {
      booking_type: individualOfferToken ? "individual_offer" : packageSlug ? "package" : "standard",
      package_slug: packageSlug || undefined,
    });
  }, [individualOfferToken, locale, packageSlug]);

  useEffect(() => {
    if (!checkin || !checkout) return;
    trackOnce("select_dates", `${checkin}-${checkout}-${individualOfferToken || packageSlug}`, {
      checkin,
      checkout,
      booking_type: individualOfferToken ? "individual_offer" : packageSlug ? "package" : "standard",
    });
  }, [checkin, checkout, individualOfferToken, packageSlug]);

  useEffect(() => {
    async function loadBookingData() {
      const [settingsResponse, packageResponse, heatResponse] = await Promise.all([
        fetch("/api/tokama-booking/settings"),
        packageSlug ? fetch(`/api/tokama-booking/package?slug=${encodeURIComponent(packageSlug)}`) : Promise.resolve(null),
        fetch("/api/tokama-booking/calendar-heat"),
      ]);
      const settingsData = await settingsResponse.json();
      setSettings(settingsData.settings);
      if (packageResponse?.ok) {
        const packageData = await packageResponse.json();
        setSelectedPackage(packageData.package || null);
      }
      if (heatResponse.ok) {
        const heatData = await heatResponse.json();
        setDateSignals(Object.fromEntries((heatData.signals || []).map((signal: { date: string; level: "calm" | "popular" | "hot"; available_houses: number; price_cents: number }) => [signal.date, signal])));
      }
      setBookingDataReady(true);
    }

    void loadBookingData().catch(() => setBookingDataReady(true));
  }, [packageSlug]);

  useEffect(() => {
    if (!individualOfferToken) return;
    fetch(`/api/tokama-offers/${individualOfferToken}`).then(async response => {
      const body=await response.json(); if(!response.ok || !body.offer?.accepted_variant_id) throw new Error(body.message || "Oferta nie została zaakceptowana.");
      setIndividualOffer(body.offer); setCheckin(body.offer.checkin); setCheckout(body.offer.checkout); setAdults(Math.max(1,Number(body.offer.guests||1))); setChildren(0);
    }).catch(error=>{setSubmitStatus("error");setSubmitErrorMessage(error.message);});
  },[individualOfferToken]);

  const nights = useMemo(() => getNights(checkin, checkout), [checkin, checkout]);
  const housesNeeded = useMemo(
    () => getHousesNeeded(adults, settings.max_adults_per_house),
    [adults, settings.max_adults_per_house]
  );
  const stayPrice = useMemo(() => {
    const acceptedVariant=individualOffer?.variants?.find(item=>item.id===individualOffer.accepted_variant_id);
    if(acceptedVariant) return Number(acceptedVariant.total_cents||0);
    const packagePrice = Number(selectedPackage?.package_price_cents || 0);
    return packagePrice > 0
      ? packagePrice * housesNeeded
      : calculateDynamicStayPrice({
          checkin,
          checkout,
          housesCount: housesNeeded,
          basePriceCents: settings.base_price_per_house_per_night_cents,
          rules: settings.pricing_rules,
        }).totalCents;
  }, [checkin, checkout, housesNeeded, settings.base_price_per_house_per_night_cents, settings.pricing_rules, selectedPackage?.package_price_cents, individualOffer]);

  const discountCents = useMemo(
    () =>
      appliedDiscount?.discountType === "amount"
        ? Math.min(stayPrice, appliedDiscount.discountAmountCents)
        : calculateDiscountCents(stayPrice, appliedDiscount?.discountPercent || 0),
    [stayPrice, appliedDiscount]
  );
  const total = Math.max(0, stayPrice - discountCents);
  const effectiveMinNights = Math.max(settings.min_nights, selectedPackage?.min_nights || 1);
  const isBelowMinNights = nights > 0 && nights < effectiveMinNights;
  const packageDurationMismatch = Boolean(
    selectedPackage && nights > 0 && nights !== selectedPackage.min_nights
  );
  const packageDateMismatch = Boolean(
    selectedPackage && checkin && checkout && !validatePackageStay(checkin, checkout, selectedPackage)
  );
  // Package guest cap from the admin editor ("Maksymalna liczba gości").
  const packageGuestLimit = selectedPackage?.max_guests && selectedPackage.max_guests > 0 ? selectedPackage.max_guests : null;
  const overPackageGuests = Boolean(packageGuestLimit && adults + children > packageGuestLimit);
  const tooManyGuests = housesNeeded > settings.houses_total || overPackageGuests;
  const maxAdults = settings.houses_total * settings.max_adults_per_house;

  function decreaseAdults() {
    setAdults((value) => {
      const currentValue = getFiniteNumber(value, 1);
      const limit = getFiniteNumber(maxAdults, 21);

      return clampNumber(currentValue - 1, 1, limit);
    });
  }

  function increaseAdults() {
    setAdults((value) => {
      const currentValue = getFiniteNumber(value, 1);
      const limit = getFiniteNumber(maxAdults, 21);

      if (packageGuestLimit && currentValue + 1 + children > packageGuestLimit) return currentValue;
      return clampNumber(currentValue + 1, 1, limit);
    });
  }

  function decreaseChildren() {
    setChildren((value) => {
      const currentValue = getFiniteNumber(value, 0);

      return clampNumber(currentValue - 1, 0, 30);
    });
  }

  function increaseChildren() {
    setChildren((value) => {
      const currentValue = getFiniteNumber(value, 0);

      if (packageGuestLimit && adults + currentValue + 1 > packageGuestLimit) return currentValue;
      return clampNumber(currentValue + 1, 0, 30);
    });
  }

  const safeAdults = Number.isFinite(adults) ? adults : 1;
  const safeChildren = Number.isFinite(children) ? children : 0;

  // Redesign 2026-11: the form is shown one step at a time so it fits one screen.
  // Every block stays rendered (same copy, same fields); inactive steps are only hidden.
  const [step, setStep] = useState(0);
  const [acceptedFlash, setAcceptedFlash] = useState<{ step: number; key: number } | null>(null);
  const [leavingStep, setLeavingStep] = useState<number | null>(null);
  const flashCounter = useRef(0);
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");
  const stepTitles = [t.dates, t.guests, t.details, locale === "pl" ? "Warunki rezerwacji" : "Booking conditions"];
  const stepNav = {
    back: locale === "pl" ? "Wstecz" : "Back",
    next: locale === "pl" ? "Dalej" : "Next",
    of: locale === "pl" ? "z" : "of",
    step: locale === "pl" ? "Krok" : "Step",
    accepted: locale === "pl" ? "Zaakceptowano" : "Accepted",
  };
  const canLeaveDates = Boolean(checkin && checkout) && !isBelowMinNights && !packageDateMismatch && !packageDurationMismatch;
  function goToStep(target: number, from?: HTMLElement | null) {
    if (target > step && from) {
      const fields = Array.from(from.closest("[data-booking-step]")?.querySelectorAll<HTMLInputElement>("input, select, textarea") || []);
      for (const field of fields) if (!field.reportValidity()) return;
    }
    if (target > step) {
      flashCounter.current += 1;
      const key = flashCounter.current;
      setAcceptedFlash({ step, key });
      window.setTimeout(() => setAcceptedFlash((current) => (current?.key === key ? null : current)), 1800);
    }
    const next = Math.max(0, Math.min(stepTitles.length - 1, target));
    if (next === step || leavingStep !== null) return;
    setStepDirection(next > step ? "forward" : "back");
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setStep(next); return; }
    setLeavingStep(step);
    window.setTimeout(() => { setLeavingStep(null); setStep(next); }, 290);
  }
  // Coming from the home-page planner (?krok=goscie): once availability is known and the dates are free,
  // open straight on the "Goście" step.
  const wantsGuestsStep = params.get("krok") === "goscie";
  const autoAdvanced = useRef(false);
  useEffect(() => {
    if (!wantsGuestsStep || autoAdvanced.current || !bookingDataReady || step !== 0) return;
    if (!canLeaveDates || individualOffer) return;
    if (isRangeAvailable(dateSignals, checkin, checkout, housesNeeded) === false) { autoAdvanced.current = true; return; }
    const id = window.setTimeout(() => {
      autoAdvanced.current = true;
      setStepDirection("forward");
      setStep(1);
      const key = (flashCounter.current += 1);
      setAcceptedFlash({ step: 0, key });
      window.setTimeout(() => setAcceptedFlash((current) => (current?.key === key ? null : current)), 1800);
    }, 0);
    return () => window.clearTimeout(id);
  }, [wantsGuestsStep, bookingDataReady, step, canLeaveDates, individualOffer, dateSignals, checkin, checkout, housesNeeded]);

  const stepClass = (index: number) => `${styles.step} ${step === index ? styles.stepActive : ""} ${leavingStep === index ? styles.stepLeaving : ""} ${index < step ? styles.stepDone : ""}`;
  const stepFooter = (index: number, nextDisabled = false) => (
    <div className={styles.stepFooter}>
      {index > 0 ? (
        <button type="button" className={styles.stepBack} onClick={() => goToStep(index - 1)}>← {stepNav.back}</button>
      ) : <span />}
      {index < stepTitles.length - 1 ? (
        <button type="button" className={styles.stepNext} disabled={nextDisabled} onClick={(event) => goToStep(index + 1, event.currentTarget)}>{stepNav.next} →</button>
      ) : null}
    </div>
  );

  async function handleApplyDiscount() {
    const normalizedCode = normalizeDiscountCode(discountCode);

    setDiscountCode(normalizedCode);
    setDiscountError(null);

    if (!normalizedCode) {
      setAppliedDiscount(null);
      setDiscountStatus("error");
      setDiscountError(t.invalidDiscount);
      return;
    }

    setDiscountStatus("loading");

    try {
      const response = await fetch("/api/tokama-booking/discount-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalizedCode, checkin, locale }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || result?.ok !== true || !result?.discount) {
        setAppliedDiscount(null);
        setDiscountStatus("error");
        setDiscountError(result?.message || t.invalidDiscount);
        return;
      }

      setDiscountCode(result.discount.code);
      setAppliedDiscount({
        code: result.discount.code,
        discountType: result.discount.discountType === "amount" ? "amount" : "percent",
        discountPercent: Number(result.discount.discountPercent || 0),
        discountAmountCents: Number(result.discount.discountAmountCents || 0),
      });
      setDiscountStatus("applied");
    } catch {
      setAppliedDiscount(null);
      setDiscountStatus("error");
      setDiscountError(t.invalidDiscount);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!termsAccepted || !privacyAcknowledged) {
      setSubmitStatus("error");
      setSubmitErrorMessage(
        locale === "pl"
          ? "Zaakceptuj Regulamin rezerwacji i potwierdź zapoznanie się z Polityką prywatności."
          : "Accept the booking terms and confirm that you have read the privacy notice."
      );
      return;
    }

    if (packageDurationMismatch) {
      setSubmitStatus("error");
      setSubmitErrorMessage(
        locale === "pl"
          ? `Ten pakiet obejmuje dokładnie ${selectedPackage?.min_nights} ${polishNightLabel(selectedPackage?.min_nights || 0)}. Jeśli chcesz przedłużyć pobyt, skontaktuj się z hostem.`
          : `This package is available for exactly ${selectedPackage?.min_nights} nights. To extend your stay, please contact the host.`
      );
      return;
    }

    if (packageDateMismatch) {
      setSubmitStatus("error");
      setSubmitErrorMessage(locale === "pl" ? "Ten pakiet nie jest dostępny w wybranym terminie lub dniu przyjazdu." : "This package is not available for the selected dates or arrival day.");
      return;
    }

    setSubmitStatus("loading");
    trackTokamaEvent("begin_booking", {
      value: total / 100,
      currency: selectedPackage?.currency || individualOffer?.currency || "PLN",
      nights,
      guests: safeAdults + safeChildren,
      booking_type: individualOffer ? "individual_offer" : selectedPackage ? "package" : "standard",
    });
    setSubmitErrorMessage(null);
    setAvailabilitySuggestions([]);
    setAvailabilityModalOpen(false);

    const payload = {
      locale,
      checkin,
      checkout,
      adults: safeAdults,
      children: safeChildren,
      guest_name: guestName,
      guest_email: guestEmail,
      guest_phone: normalizePhone(phoneCountryCode, guestPhone),
      guest_message: guestMessage,
      discount_code: appliedDiscount?.code || undefined,
      package_slug: selectedPackage?.slug || undefined,
      individual_offer_token: individualOfferToken || undefined,
      terms_accepted: termsAccepted,
      terms_version: TOKAMA_TERMS_VERSION,
      privacy_acknowledged: privacyAcknowledged,
      privacy_version: TOKAMA_PRIVACY_VERSION,
      addons: [],
    };

    const response = await fetch("/api/tokama-booking/request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json().catch(() => null);

    if (!response.ok || result?.ok !== true) {
      const suggestions = Array.isArray(result?.suggestions)
        ? result.suggestions
        : [];

      setSubmitErrorMessage(result?.message || t.error);
      setSubmitStatus("error");

      if (result?.code === "NO_AVAILABLE_HOUSES" && suggestions.length) {
        setAvailabilitySuggestions(suggestions);
        setAvailabilityModalOpen(true);
      }

      return;
    }

    setSubmitErrorMessage(null);
    setAvailabilitySuggestions([]);
    setAvailabilityModalOpen(false);
    setSubmittedReservationCode(result?.reservation?.public_code || null);
    trackTokamaEvent("booking_request_submitted", {
      reservation_id: result?.reservation?.public_code || undefined,
      value: total / 100,
      currency: selectedPackage?.currency || individualOffer?.currency || "PLN",
      booking_type: individualOffer ? "individual_offer" : selectedPackage ? "package" : "standard",
    });
    setSubmitStatus("success");
  }

  if (submitStatus === "success") {
    const isEnglish = locale === "en";

    return (
      <main className={styles.page}>
        <section className={styles.successScreen}>
          <div className={styles.successCard}>
            <div className={styles.successMarkWrap} aria-hidden="true">
              <div className={styles.successMark}>
                <span />
              </div>
            </div>

            <p className={styles.successKicker}>
              {isEnglish ? "Request sent" : "Prośba wysłana"}
            </p>

            <h1 className={styles.successTitle}>
              {isEnglish
                ? "Your reservation request has been sent."
                : "Twoja prośba o rezerwację została wysłana."}
            </h1>

            {submittedReservationCode ? (
              <div className={styles.successReservationCode}>
                <span>{isEnglish ? "Reservation number" : "Numer rezerwacji"}</span>
                <strong>{submittedReservationCode}</strong>
              </div>
            ) : null}

            <p className={styles.successText}>
              {isEnglish
                ? "The host will verify availability and contact you with the next step. Payment is not required yet."
                : "Host zweryfikuje dostępność i skontaktuje się z Tobą z kolejnym krokiem. Płatność nie jest jeszcze wymagana."}
            </p>

            <div className={styles.successActions}>
              <a
                href={isEnglish ? "/en" : "/"}
                className={styles.successPrimary}
              >
                {isEnglish ? "Back to homepage" : "Wróć do strony głównej"}
              </a>

              <a
                href={isEnglish ? "/en/book" : "/rezerwacja"}
                className={styles.successSecondary}
              >
                {isEnglish ? "Make another reservation" : "Zrób kolejną rezerwację"}
              </a>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (submitStatus === "loading") {
    return <main className={styles.page}><section className={styles.sendingIntro} role="status" aria-live="polite">
      <div className={styles.sendingIntroFilm} aria-hidden="true"><video src="/desktop/main-hero.mp4" autoPlay muted loop playsInline preload="auto" /></div>
      <div className={styles.sendingIntroVeil} aria-hidden="true" />
      <div className={styles.sendingIntroCenter}>
        <span className={styles.sendingIntroLogo} aria-hidden="true" />
        <span className={styles.sendingIntroLine} aria-hidden="true"><i /></span>
        <p className={styles.sendingIntroKicker}>{locale === "en" ? "TOKAMA · BOOKING" : "TOKAMA · REZERWACJA"}</p>
        <h1 className={styles.sendingIntroTitle}><span><b>{locale === "en" ? "We are sending your request." : "Wysyłamy Twoją prośbę."}</b></span></h1>
        <p className={styles.sendingIntroText}>{locale === "en" ? "Please wait a moment — we are securing the selected dates." : "Jeszcze moment — zabezpieczamy wybrany termin."}</p>
      </div>
    </section></main>;
  }

  return (
    <main className={styles.page}>
      <section className={styles.bookingHero}>
        <div className={styles.editorial}>
          <p className={styles.kicker}>{t.kicker}</p>
          <h1>{t.title}</h1>
          <p className={styles.intro}>{t.intro}</p>
          {selectedPackage ? (
            <div className={styles.packageNotice} data-package-card>
              <span>{selectedPackage.eyebrow || "PAKIET TOKAMA"}</span>
              <strong>{selectedPackage.name}</strong>
              <ul className={styles.packageFacts}>
                <li>{selectedPackage.min_nights} {locale === "pl" ? polishNightLabel(selectedPackage.min_nights) : selectedPackage.min_nights === 1 ? "night" : "nights"}</li>
                <li>{packageWeekdaysLabel(selectedPackage.weekdays, locale)}</li>
                {selectedPackage.valid_from || selectedPackage.valid_to ? <li>{selectedPackage.valid_from ? formatDate(selectedPackage.valid_from) : "…"} — {selectedPackage.valid_to ? formatDate(selectedPackage.valid_to) : "…"}</li> : null}
                {selectedPackage.max_guests ? <li>{locale === "pl" ? `do ${selectedPackage.max_guests} ${selectedPackage.max_guests === 1 ? "osoby" : "osób"}` : `up to ${selectedPackage.max_guests} guests`}</li> : null}
                {selectedPackage.package_price_cents ? <li data-price>{formatMoney(selectedPackage.package_price_cents, selectedPackage.currency || "PLN")}</li> : null}
              </ul>
              {selectedPackage.booking_note || selectedPackage.short_description ? (
                <details className={styles.packageTerms}>
                  <summary>{locale === "pl" ? "Warunki pakietu" : "Package terms"}</summary>
                  <ul className={styles.packageTermList}>{(selectedPackage.booking_note || selectedPackage.short_description).split(/\n+/).map((line) => line.replace(/^[\s•\-–—*·]+/, "").trim()).filter(Boolean).map((line, index) => <li key={index}>{line}</li>)}</ul>
                </details>
              ) : null}
            </div>
          ) : null}

          <div className={styles.bookingFilm}>
            <video autoPlay muted loop playsInline preload="metadata">
              <source src="/desktop/main-hero.mp4" type="video/mp4" />
            </video>
            <div className={styles.bookingFilmShade} />
            <span>{t.filmCaption}</span>
          </div>

          <dl className={styles.stepSummary} aria-live="polite">
            <div>
              <dt>{t.dates}</dt>
              <dd>{checkin ? `${formatDate(checkin)}${checkout ? ` — ${formatDate(checkout)}` : ""}` : "—"}</dd>
            </div>
            <div>
              <dt>{t.guests}</dt>
              <dd>{t.adults}: {safeAdults} · {t.children}: {safeChildren}</dd>
            </div>
            <div className={styles.stepSummaryTotal}>
              <dt>{t.summary}</dt>
              <dd>{nights && !packageDurationMismatch ? formatMoney(total, settings.currency) : "—"}</dd>
            </div>
          </dl>

          <div className={styles.process}>
            <span>01 / {t.processRequest}</span>
            <span>02 / {t.processApproval}</span>
            <span>03 / {t.processPayment}</span>
          </div>
        </div>

        <form className={styles.bookingPanel} onSubmit={handleSubmit} data-step={step} data-direction={stepDirection}>
          <div className={styles.stepper} aria-label={`${stepNav.step} ${step + 1} ${stepNav.of} ${stepTitles.length}`}>
            <ol>
              {stepTitles.map((title, index) => (
                <li key={title} className={index === step ? styles.stepperActive : index < step ? styles.stepperDone : ""}>
                  <button type="button" onClick={() => index < step && goToStep(index)} disabled={index > step} aria-current={index === step ? "step" : undefined}>
                    <i aria-hidden={index < step ? "true" : undefined}>{index < step ? "✓" : index + 1}</i><span>{title}</span>{index < step ? <em className={styles.stepperAccepted}>{stepNav.accepted}</em> : null}
                  </button>
                </li>
              ))}
            </ol>
            <small>{stepNav.step} {step + 1} {stepNav.of} {stepTitles.length}</small>
            {acceptedFlash ? (
              <span key={acceptedFlash.key} className={styles.acceptedToast} role="status">
                <b aria-hidden="true">✓</b> {stepTitles[acceptedFlash.step]} · {stepNav.accepted}
              </span>
            ) : null}
          </div>

          <div className={stepClass(0)} data-booking-step="0">
          <div className={styles.panelSection}>
            <p className={styles.sectionLabel}>{t.dates}</p>

            {individualOffer ? <div className={styles.packageNotice}><span>TERMIN OFERTY {individualOffer.offer_number}</span><strong>{formatDate(individualOffer.checkin)} — {formatDate(individualOffer.checkout)}</strong><p>Termin jest przypisany do zaakceptowanej oferty i nie może zostać zmieniony.</p></div> : <TokamaDateRangePicker
              locale={locale}
              checkin={checkin}
              checkout={checkout}
              minNights={effectiveMinNights}
              exactNights={selectedPackage?.min_nights}
              availableWeekdays={selectedPackage?.weekdays}
              validFrom={selectedPackage?.valid_from}
              validTo={selectedPackage?.valid_to}
              onCheckinChange={setCheckin}
              onCheckoutChange={setCheckout}
              dateSignals={dateSignals}
            />}
          </div>
          {stepFooter(0, !canLeaveDates)}
          </div>

          <div className={stepClass(1)} data-booking-step="1">
          <div className={styles.panelSection}>
            <p className={styles.sectionLabel}>{t.guests}</p>

            <div className={styles.counterGrid}>
              <div className={styles.counterCard}>
                <input type="hidden" name="adults" value={String(safeAdults)} />
                <span>{t.adults}</span>

                <div className={styles.counterControl}>
                  <button type="button" onClick={decreaseAdults} aria-label={`${t.decrease} ${t.adults}`}>
                    −
                  </button>
                  <strong key={`a${safeAdults}`} className={styles.countValue}>{safeAdults}</strong>
                  <button type="button" onClick={increaseAdults} aria-label={`${t.increase} ${t.adults}`}>
                    +
                  </button>
                </div>
              </div>

              <div className={styles.counterCard}>
                <input type="hidden" name="children" value={String(safeChildren)} />
                <span>{t.children}</span>

                <div className={styles.counterControl}>
                  <button type="button" onClick={decreaseChildren} aria-label={`${t.decrease} ${t.children}`}>
                    −
                  </button>
                  <strong key={`c${safeChildren}`} className={styles.countValue}>{safeChildren}</strong>
                  <button type="button" onClick={increaseChildren} aria-label={`${t.increase} ${t.children}`}>
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className={styles.priceCard}>
            <p className={styles.priceLabel}>{t.summary}</p>

            <strong key={`t${total}-${packageDurationMismatch}`} className={styles.totalPrice}>
              {packageDurationMismatch ? "—" : formatMoney(total, settings.currency)}
            </strong>

            <div className={styles.pricePills}>
              <span>
                {t.nights}: <b>{nights || "—"}</b>
              </span>
              <span>
                {t.houses}: <b>{Number.isFinite(Number(housesNeeded)) ? Number(housesNeeded) : 1}</b>
              </span>
              <span>
                {t.stay}:{" "}
                <b>
                  {packageDurationMismatch
                    ? "—"
                    : formatMoney(Number.isFinite(Number(stayPrice)) ? Number(stayPrice) : 0, settings.currency)}
                </b>
              </span>
              {appliedDiscount ? (
                <span>
                  {t.discount}: <b>-{formatMoney(discountCents, settings.currency)}</b>
                </span>
              ) : null}
            </div>

            <div className={styles.discountBox}>
              <label className={styles.discountLabel} htmlFor="discount-code">
                {t.discountCode}
              </label>
              <div className={styles.discountRow}>
                <input
                  id="discount-code"
                  className={styles.discountInput}
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  maxLength={32}
                  placeholder={t.discountPlaceholder}
                  value={discountCode}
                  onChange={(event) => {
                    setDiscountCode(event.target.value.toUpperCase());
                    setAppliedDiscount(null);
                    setDiscountStatus("idle");
                    setDiscountError(null);
                  }}
                />
                <button
                  type="button"
                  className={styles.discountButton}
                  onClick={handleApplyDiscount}
                  disabled={discountStatus === "loading"}
                >
                  {discountStatus === "loading"
                    ? t.applyingDiscount
                    : t.applyDiscount}
                </button>
              </div>
              {discountStatus === "applied" && appliedDiscount ? (
                <p className={styles.discountFeedback}>
                  {t.discountApplied}: <b>{appliedDiscount.code}</b> (−{appliedDiscount.discountType === "amount" ? formatMoney(appliedDiscount.discountAmountCents, settings.currency) : `${appliedDiscount.discountPercent}%`})
                </p>
              ) : null}
              {discountStatus === "error" ? (
                <p className={`${styles.discountFeedback} ${styles.discountFeedbackError}`}>
                  {discountError || t.invalidDiscount}
                </p>
              ) : null}
            </div>

            <p className={styles.paymentInfo}>{t.paymentInfo}</p>
            <p className={styles.onsiteExtrasNotice}>{t.onsiteExtras}</p>

            {isBelowMinNights && (
              <p className={styles.warning}>
                {locale === "pl"
                  ? `Minimalna długość pobytu to ${effectiveMinNights} noce.`
                  : `Minimum stay is ${effectiveMinNights} nights.`}
              </p>
            )}

            {packageDurationMismatch && selectedPackage ? (
              <p className={styles.warning}>
                {locale === "pl" ? (
                  <>
                    Ten pakiet obejmuje dokładnie {selectedPackage.min_nights}{" "}
                    {polishNightLabel(selectedPackage.min_nights)}. Jeśli chcesz przedłużyć pobyt,
                    skontaktuj się z hostem: <a href="tel:+48604811474">+48 604 811 474</a> lub{" "}
                    <a href="mailto:kontakt@tokama.pl">kontakt@tokama.pl</a>.
                  </>
                ) : (
                  <>
                    This package is available for exactly {selectedPackage.min_nights} nights. To extend
                    your stay, contact the host at <a href="tel:+48604811474">+48 604 811 474</a> or{" "}
                    <a href="mailto:kontakt@tokama.pl">kontakt@tokama.pl</a>.
                  </>
                )}
              </p>
            ) : null}

            {packageDateMismatch ? <p className={styles.warning}>{locale === "pl" ? "Wybierz aktywny dzień przyjazdu mieszczący się w terminie obowiązywania pakietu." : "Choose an available arrival day within the package validity period."}</p> : null}

            {overPackageGuests ? <p className={styles.warning}>{locale === "pl" ? `Ten pakiet jest dla maksymalnie ${packageGuestLimit} ${packageGuestLimit === 1 ? "osoby" : "osób"}.` : `This package is for up to ${packageGuestLimit} guests.`}</p> : null}
            {tooManyGuests && !overPackageGuests && (
              <p className={styles.warning}>
                {locale === "pl"
                  ? "Wybrana liczba dorosłych przekracza dostępność domków."
                  : "The selected number of adults exceeds house availability."}
              </p>
            )}
          </div>
          {stepFooter(1, !canLeaveDates || tooManyGuests)}
          </div>

          <div className={stepClass(2)} data-booking-step="2">
          <div className={styles.panelSection}>
            <p className={styles.sectionLabel}>{t.details}</p>

            <div className={styles.guestFields}>
              <label className={styles.softField}>
                <span>{t.name}</span>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  required
                  value={guestName}
                  onChange={(event) => setGuestName(event.target.value)}
                />
              </label>

              <div className={styles.fieldsTwo}>
                <label className={styles.softField}>
                  <span>{t.email}</span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={guestEmail}
                    onChange={(event) => setGuestEmail(event.target.value)}
                  />
                </label>

                <label className={styles.softField}>
                  <span>{t.phone}</span>
                  <div className={styles.phoneField}>
              <select
                className={styles.phoneCodeSelect}
                value={phoneCountryCode}
                onChange={(event) => setPhoneCountryCode(event.target.value)}
                aria-label={locale === "en" ? "Country code" : "Numer kierunkowy"}
              >
                {PHONE_COUNTRY_CODES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.flag} {item.code}
                  </option>
                ))}
              </select>

              <input
                type="tel"
                name="guest_phone"
                value={guestPhone}
                onChange={(event) => setGuestPhone(event.target.value)}
                placeholder={locale === "en" ? "Phone number" : "Numer telefonu"}
                required
              />
            </div>
</label>
              </div>

              <label className={styles.softField}>
                <span>{t.message}</span>
                <textarea
                  name="message"
                  placeholder={t.messagePlaceholder}
                  value={guestMessage}
                  onChange={(event) => setGuestMessage(event.target.value)}
                />
              </label>
            </div>
          </div>
          {stepFooter(2)}
          </div>

          <div className={stepClass(3)} data-booking-step="3">
          <div className={styles.legalPanel}>
            <div className={styles.legalHeading}>
              <span>{locale === "pl" ? "Przed wysłaniem" : "Before sending"}</span>
              <strong>{locale === "pl" ? "Warunki rezerwacji" : "Booking conditions"}</strong>
            </div>

            <label className={styles.legalConsent}>
              <input
                type="checkbox"
                required
                checked={termsAccepted}
                onChange={(event) => setTermsAccepted(event.target.checked)}
              />
              <span>
                {locale === "pl" ? (
                  <>
                    Akceptuję <Link href={TOKAMA_TERMS_PATH}>Regulamin rezerwacji</Link>,
                    w tym zasady płatności i anulowania. Przyjmuję do wiadomości, że pobyt jest usługą
                    zakwaterowania w oznaczonym terminie i nie przysługuje mi ustawowe 14-dniowe prawo
                    odstąpienia.
                  </>
                ) : (
                  <>
                    I accept the <Link href={TOKAMA_TERMS_PATH}>booking terms</Link>,
                    including payment and cancellation rules. I understand that a fixed-date accommodation
                    service is not covered by the statutory 14-day withdrawal right.
                  </>
                )}
              </span>
            </label>

            <label className={styles.legalConsent}>
              <input
                type="checkbox"
                required
                checked={privacyAcknowledged}
                onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
              />
              <span>
                {locale === "pl" ? (
                  <>Potwierdzam zapoznanie się z <Link href={TOKAMA_PRIVACY_PATH}>Polityką prywatności</Link>.</>
                ) : (
                  <>I confirm that I have read the <Link href={TOKAMA_PRIVACY_PATH}>privacy notice</Link>.</>
                )}
              </span>
            </label>

            <p className={styles.legalNotice}>
              {locale === "pl"
                ? "Wysłanie prośby oznacza obowiązek zapłaty dopiero po zaakceptowaniu terminu przez hosta. Na tym etapie środki nie są pobierane — otrzymasz ostateczną kwotę i bezpieczny link do płatności."
                : "Sending the request creates an obligation to pay only after the host accepts your dates. No funds are collected now — you will receive the final amount and a secure payment link."}
            </p>
          </div>

          <button
            type="submit"
            className={styles.submit}
            disabled={
              !checkin ||
              !checkout ||
              isBelowMinNights ||
              packageDurationMismatch ||
              packageDateMismatch ||
              tooManyGuests ||
              !termsAccepted ||
              !privacyAcknowledged
            }
          >
            {t.submit}
          </button>

          {(submitStatus as string) === "success" && <p className={styles.success}>{t.success}</p>}
          <div className={styles.bankTransferBanner}>
            <a
              className={styles.p24OfficialBanner}
              href="https://www.przelewy24.pl/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={locale === "en" ? "Przelewy24 official website" : "Oficjalna strona Przelewy24"}
            >
              <span className={styles.p24LogoWrap}>
                <Image
                  src="https://www.przelewy24.pl/themes/przelewy24/assets/img/base/przelewy24_logo_2022.svg"
                  alt="Przelewy24"
                  width={192}
                  height={67}
                  unoptimized
                />
              </span>
              <span className={styles.p24OfficialCopy}>
                <small>{locale === "en" ? "ONLINE PAYMENT OPERATOR" : "OPERATOR PŁATNOŚCI ONLINE"}</small>
                <strong>{locale === "en" ? "Secure payment handled by Przelewy24" : "Płatność bezpiecznie obsługiwana przez Przelewy24"}</strong>
              </span>
              <b aria-hidden="true">↗</b>
            </a>
            <div className={styles.bankTransferHeading}>
              <span>{locale === "en" ? "Payment after approval" : "Płatność po akceptacji"}</span>
              <strong>{locale === "en" ? "Secure payment with Przelewy24" : "Bezpieczna płatność Przelewy24"}</strong>
              <p>
                {locale === "en"
                  ? "The host will first confirm your dates and final amount. You will then receive a secure Przelewy24 payment link."
                  : "Host najpierw potwierdzi termin i ostateczną kwotę. Następnie otrzymasz bezpieczny link do płatności Przelewy24."}
              </p>
            </div>
            <div className={styles.paymentMethods} aria-label={locale === "en" ? "Available payment methods" : "Dostępne metody płatności"}>
              <span>BLIK</span>
              <span>{locale === "en" ? "Fast transfer" : "Szybki przelew"}</span>
              <span>{locale === "en" ? "Payment card" : "Karta płatnicza"}</span>
              <span>Apple Pay / Google Pay</span>
            </div>
            <small>
              {locale === "en"
                ? "No funds are collected when you send this booking request."
                : "Wysłanie prośby o rezerwację nie powoduje pobrania środków."}
            </small>
          </div>

          {submitStatus === "error" && (
            <p className={styles.warning}>{submitErrorMessage || t.error}</p>
          )}
          {stepFooter(3)}
          </div>
        </form>
      </section>

      {availabilityPresence.mounted ? (
        <div className={styles.availabilityOverlay} role="dialog" aria-modal="true" data-closing={availabilityPresence.closing || undefined}>
          <div className={styles.availabilityModal}>
            <button
              type="button"
              className={styles.availabilityClose}
              onClick={() => setAvailabilityModalOpen(false)}
              aria-label="Close"
            >
              ×
            </button>

            <p className={styles.availabilityKicker}>
              {locale === "en" ? "Availability" : "Dostępność"}
            </p>

            <h2>
              {locale === "en"
                ? "This date is no longer available."
                : "Ten termin nie jest już dostępny."}
            </h2>

            <p>
              {locale === "en"
                ? "Choose one of the nearest available dates below."
                : "Wybierz jeden z najbliższych dostępnych terminów poniżej."}
            </p>

            <div className={styles.availabilityDates}>
              {availabilitySuggestions.map((suggestion) => (
                <button
                  key={`${suggestion.checkin}-${suggestion.checkout}`}
                  type="button"
                  className={styles.availabilityDate}
                  onClick={() => {
                    setCheckin(suggestion.checkin);
                    setCheckout(suggestion.checkout);
                    setAvailabilityModalOpen(false);
                    setSubmitStatus("idle");
                    setSubmitErrorMessage(null);
                  }}
                >
                  <span>
                    {formatDate(suggestion.checkin)} — {formatDate(suggestion.checkout)}
                  </span>
                  <strong>{locale === "en" ? "Choose" : "Wybierz"}</strong>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
