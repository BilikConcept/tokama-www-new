// Wysyła testowy mail „zadatek do wpłaty” na podany adres.
// Użycie:  node scripts/send-test-deposit-email.mjs adres@email.pl
// Podgląd bez wysyłki:  node scripts/send-test-deposit-email.mjs --dry-run
import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const root = pathToFileURL(process.cwd() + "/").href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const path = specifier.slice(2);
      return next(root + (/\.\w+$/.test(path) ? path : `${path}.ts`), context);
    }
    return next(specifier, context);
  },
});

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const to = args.find(arg => arg.includes("@"));
if (!dryRun && !to) {
  console.error("Podaj adres: node scripts/send-test-deposit-email.mjs adres@email.pl");
  process.exit(1);
}

const { buildDepositEmail } = await import("../lib/payments/paymentEmail.ts");
const email = buildDepositEmail({
  locale: "pl",
  guestName: "Anna Kowalska",
  publicCode: "TOK-TEST",
  checkin: "2027-01-15",
  checkout: "2027-01-18",
  depositAmount: "897 zł",
  totalAmount: "2990 zł",
  remainingAmount: "2093 zł",
  percent: 30,
  paymentPageUrl: "https://tokama.pl/platnosc/TOK-TEST",
});
const subject = `[TEST] ${email.subject}`;

if (dryRun) {
  writeFileSync("test-deposit-email.html", email.html);
  console.log(`Zapisano podgląd: test-deposit-email.html (${subject})`);
  process.exit(0);
}

try { process.loadEnvFile(".env.local"); } catch { console.error("Nie znaleziono pliku .env.local w folderze projektu."); process.exit(1); }
const { sendTokamaEmail } = await import("../lib/tokamaNotifications.ts");
await sendTokamaEmail({ to, subject, html: email.html });
console.log(`Wysłano testowy mail na ${to}`);
