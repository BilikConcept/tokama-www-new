"use client";

import { useState, type FormEvent } from "react";
import styles from "./TokamaSignup.module.css";

type Props = { purpose: "newsletter" | "christmas_launch"; locale: "pl" | "en" };

export function TokamaSignup({ purpose, locale }: Props) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const english = locale === "en";
  const christmas = purpose === "christmas_launch";
  const button = christmas
    ? (english ? "Notify me at launch" : "Powiadom mnie o starcie")
    : (english ? "Join the newsletter" : "Zapisz się do newslettera");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "saving") return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setStatus("saving");
    try {
      const response = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: fields.get("email"), purpose, locale,
          consent: fields.get("consent") === "on", website: fields.get("website"),
        }),
      });
      if (!response.ok || (await response.json()).ok !== true) throw new Error("Subscription unavailable");
      form.reset();
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.email}>
        <span>{english ? "Your email address" : "Twój adres e-mail"}</span>
        <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <div hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <label className={styles.consent}>
        <input name="consent" type="checkbox" required />
        <span>{christmas
          ? (english ? "I agree to receive an email when Christmas packages launch." : "Chcę dostać e-mail, gdy ruszą pakiety świąteczne.")
          : (english ? "I agree to receive the TOKAMA newsletter by email." : "Chcę otrzymywać newsletter TOKAMA e-mailem.")}
          {" "}<a href="/polityka-prywatnosci">{english ? "Privacy policy" : "Polityka prywatności"}</a>
        </span>
      </label>
      <button disabled={status === "saving"}>{status === "saving" ? (english ? "Saving…" : "Zapisuję…") : button}</button>
      <p className={styles.status} role="status">
        {status === "saved" && (english ? "You're on the list." : "Dziękujemy, jesteś na liście.")}
        {status === "error" && (english ? "Could not sign up. Please try again later." : "Nie udało się zapisać. Spróbuj ponownie później.")}
      </p>
    </form>
  );
}
