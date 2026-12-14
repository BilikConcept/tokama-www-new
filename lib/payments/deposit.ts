export type DepositType = "full" | "amount" | "percent";

export type DepositResult = {
  type: DepositType;
  onlineCents: number;
  remainingCents: number;
  percent: number | null;
};

/**
 * Calculates how much the guest pays online now (deposit) and how much is left
 * for later. Amounts are rounded to whole złoty, like every price shown in TOKAMA.
 */
export function resolveDeposit(input: { totalCents: number; type: DepositType; value?: number | string | null }): DepositResult {
  const totalCents = Number(input.totalCents);
  if (!Number.isInteger(totalCents) || totalCents < 100) throw new Error("Brak kwoty pobytu — ustaw cenę przed wysłaniem płatności.");

  if (input.type === "full") return { type: "full", onlineCents: totalCents, remainingCents: 0, percent: null };

  const raw = Number(String(input.value ?? "").replace(",", ".").replace(/\s/g, ""));
  if (!Number.isFinite(raw) || raw <= 0) throw new Error(input.type === "percent" ? "Podaj procent zadatku." : "Podaj kwotę zadatku.");

  let onlineCents: number;
  let percent: number | null = null;
  if (input.type === "percent") {
    if (raw > 100) throw new Error("Zadatek nie może przekraczać 100%.");
    percent = Math.round(raw * 100) / 100;
    onlineCents = Math.round((totalCents * raw) / 100 / 100) * 100;
  } else if (input.type === "amount") {
    onlineCents = Math.round(raw) * 100;
  } else {
    throw new Error("Nieznany rodzaj zadatku.");
  }

  if (onlineCents < 100) throw new Error("Zadatek musi wynosić co najmniej 1 zł.");
  if (onlineCents > totalCents) throw new Error("Zadatek nie może być wyższy niż wartość pobytu.");

  return { type: input.type, onlineCents, remainingCents: totalCents - onlineCents, percent };
}
