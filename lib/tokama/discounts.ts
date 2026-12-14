export type DiscountCodeRecord = {
  id: string;
  code: string;
  discount_percent: number;
  discount_type?: "percent" | "amount" | null;
  discount_amount_cents?: number | null;
  is_active: boolean;
  valid_from: string | null;
  expires_at: string | null;
  weekdays?: number[];
  created_at?: string;
};

export function normalizeDiscountCode(value: unknown) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export function calculateDiscountCents(subtotalCents: number, discountPercent: number) {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalCents) || 0));
  const safePercent = Math.min(100, Math.max(0, Number(discountPercent) || 0));

  return Math.min(safeSubtotal, Math.round((safeSubtotal * safePercent) / 100));
}

/** Discount for a code: percentage of the subtotal or a fixed amount, never more than the subtotal. */
export function discountCentsFor(
  subtotalCents: number,
  discount: Pick<DiscountCodeRecord, "discount_type" | "discount_percent" | "discount_amount_cents"> | null | undefined
) {
  if (!discount) return 0;
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalCents) || 0));
  if (discount.discount_type === "amount") {
    return Math.min(safeSubtotal, Math.max(0, Math.round(Number(discount.discount_amount_cents) || 0)));
  }
  return calculateDiscountCents(safeSubtotal, Number(discount.discount_percent) || 0);
}

export function isDiscountCodeAvailable(
  discount: Pick<DiscountCodeRecord, "is_active" | "valid_from" | "expires_at" | "weekdays">,
  now = new Date()
) {
  if (!discount.is_active) return false;

  const nowTime = now.getTime();
  const validFromTime = discount.valid_from
    ? new Date(discount.valid_from).getTime()
    : null;
  const expiresAtTime = discount.expires_at
    ? new Date(discount.expires_at).getTime()
    : null;

  if (validFromTime !== null && Number.isFinite(validFromTime) && validFromTime > nowTime) {
    return false;
  }

  if (expiresAtTime !== null && Number.isFinite(expiresAtTime) && expiresAtTime < nowTime) {
    return false;
  }

  const isoWeekday = now.getUTCDay() || 7;
  if (discount.weekdays?.length && !discount.weekdays.includes(isoWeekday)) return false;

  return true;
}

export async function findDiscountCode(supabase: SupabaseClient, rawCode: unknown, stayDate?: string) {
  const code = normalizeDiscountCode(rawCode);

  if (!code) return null;

  const { data, error } = await supabase
    .from("tokama_discount_codes")
    .select("id, code, discount_percent, discount_type, discount_amount_cents, is_active, valid_from, expires_at, weekdays, created_at")
    .eq("code", code)
    .maybeSingle();

  if (error) throw error;
  const validationDate = stayDate ? new Date(`${stayDate}T12:00:00Z`) : new Date();
  if (!data || !isDiscountCodeAvailable(data, validationDate)) return null;

  return data as DiscountCodeRecord;
}
import type { SupabaseClient } from "@supabase/supabase-js";

/** Why a code that exists does not apply to this arrival date (shown to the guest instead of a generic error). */
export async function explainUnavailableDiscount(supabase: SupabaseClient, rawCode: unknown, stayDate?: string, locale: "pl" | "en" = "pl") {
  const code = normalizeDiscountCode(rawCode);
  if (!code) return null;
  const { data } = await supabase
    .from("tokama_discount_codes")
    .select("code, is_active, valid_from, expires_at, weekdays")
    .eq("code", code)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  const fmt = (value: string | null) => value ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pl-PL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(value)) : null;
  const from = fmt(data.valid_from), to = fmt(data.expires_at);
  const arrival = stayDate ? new Date(`${stayDate}T12:00:00Z`) : new Date();
  const days = (data.weekdays || []) as number[];
  const weekday = arrival.getUTCDay() || 7;
  if (days.length && days.length < 7 && !days.includes(weekday)) {
    const names = locale === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["pon.", "wt.", "śr.", "czw.", "pt.", "sob.", "niedz."];
    return locale === "en"
      ? `This code works for arrivals on: ${days.map((d) => names[d - 1]).join(", ")}.`
      : `Ten kod działa dla przyjazdów w dni: ${days.map((d) => names[d - 1]).join(", ")}.`;
  }
  const range = from && to ? `${from} – ${to}` : from ? (locale === "en" ? `from ${from}` : `od ${from}`) : to ? (locale === "en" ? `until ${to}` : `do ${to}`) : null;
  if (!range) return null;
  return locale === "en" ? `This code works for arrivals ${range}.` : `Ten kod działa dla przyjazdów ${range}.`;
}

