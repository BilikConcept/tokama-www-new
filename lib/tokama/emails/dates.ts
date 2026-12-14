export function longDate(value: string, locale: "pl" | "en" = "pl") {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`));
}
export function stayRange(checkin: string, checkout: string, locale: "pl" | "en" = "pl") {
  return `${longDate(checkin, locale)} — ${longDate(checkout, locale)}`;
}
