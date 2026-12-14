import { NextResponse } from "next/server";
import { requireHostApi } from "@/lib/tokama/hostApi";
import { emailCatalog } from "@/lib/tokama/emails/catalog";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";

export const runtime = "nodejs";

// Sends a test copy of one template (with sample data) to the given address — admin "Maile" tab.
export async function POST(request: Request) {
  const auth = await requireHostApi(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const to = String(body?.to || "").trim();
  const item = emailCatalog.find((entry) => entry.id === body?.id);
  if (!item) return NextResponse.json({ ok: false, message: "Nie znaleziono szablonu." }, { status: 404 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return NextResponse.json({ ok: false, message: "Podaj poprawny adres e-mail." }, { status: 400 });
  const locale = body?.locale === "en" && item.bilingual ? "en" : "pl";
  const mail = item.build(locale);
  try {
    await sendTokamaEmail({ to, subject: `[TEST] ${mail.subject}`, html: mail.html });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Nie udało się wysłać maila." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, message: `Wysłano testową kopię na ${to}.` });
}
