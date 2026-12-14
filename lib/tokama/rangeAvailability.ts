export type NightSignal = { date: string; available_houses: number; level?: string; price_cents?: number };

/** Every night from check-in (inclusive) to check-out (exclusive). */
export function nightsBetween(checkin: string, checkout: string) {
  const out: string[] = [];
  const day = new Date(`${checkin}T12:00:00Z`);
  const end = new Date(`${checkout}T12:00:00Z`);
  while (day < end && out.length < 400) {
    out.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

/**
 * true  — every night has at least `housesNeeded` free houses;
 * false — at least one night is too full;
 * null  — no availability data to judge by (the booking request is still validated on the server).
 */
export function isRangeAvailable(signals: Record<string, { available_houses: number }> | null | undefined, checkin: string, checkout: string, housesNeeded = 1) {
  if (!signals || !checkin || !checkout || checkout <= checkin) return null;
  const nights = nightsBetween(checkin, checkout);
  let known = 0;
  for (const night of nights) {
    const signal = signals[night];
    if (!signal) continue;
    known += 1;
    if (Number(signal.available_houses) < housesNeeded) return false;
  }
  return known ? true : null;
}
