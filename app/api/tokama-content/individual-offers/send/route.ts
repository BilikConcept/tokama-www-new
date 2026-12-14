import { NextResponse } from "next/server";
import { Resend } from "resend";
import { bookingEmailFrom, bookingReplyTo } from "@/lib/tokamaNotifications";
import { requireContentAdmin } from "@/lib/content-studio/auth";
import { buildIndividualOfferEmail } from "@/lib/tokama/emails/individualOffer";
import { getAvailableHouseIdsForOffer } from "@/lib/tokama/offerHolds";



export async function POST(request: Request) {
  const auth = await requireContentAdmin(request);
  if (!auth.ok) return auth.response;
  const { id, recipient } = await request.json();
  const { data: offer, error } = await auth.supabase.from("tokama_individual_offers").select("*").eq("id", id).maybeSingle();
  if (error || !offer) return NextResponse.json({ message: "Nie znaleziono oferty." }, { status: 404 });
  if (offer.reservation_id || offer.status === "accepted") return NextResponse.json({ message: "Zaakceptowanej oferty nie można wysłać ponownie." }, { status: 409 });
  const target = String(recipient || offer.client_email || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(target)) return NextResponse.json({ message: "Podaj poprawny adres e-mail klienta." }, { status: 400 });
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ message: "Wysyłka e-mail nie jest skonfigurowana." }, { status: 503 });

  const variants = Array.isArray(offer.variants) ? offer.variants : [];
  if (!variants.length) return NextResponse.json({ message: "Dodaj co najmniej jeden wariant oferty." }, { status: 400 });
  if (!offer.checkin || !offer.checkout || offer.checkout <= offer.checkin) return NextResponse.json({ message: "Ustaw poprawny termin oferty." }, { status: 400 });
  const [{ data: settings, error: settingsError }, { count: housesTotal, error: housesCountError }] = await Promise.all([
    auth.supabase.from("tokama_booking_settings").select("max_adults_per_house").limit(1).maybeSingle(),
    auth.supabase.from("tokama_houses").select("id", { count: "exact", head: true }),
  ]);
  if (settingsError || housesCountError || !settings) return NextResponse.json({ message: settingsError?.message || housesCountError?.message || "Nie udało się odczytać ustawień rezerwacji." }, { status: 500 });
  const maxGuestsPerHouse = Math.max(1, Number(settings?.max_adults_per_house || 7));
  const housesNeeded = Math.ceil(Math.max(1, Number(offer.guests || 1)) / maxGuestsPerHouse);
  if (housesNeeded > Number(housesTotal || 0)) return NextResponse.json({ message: `Ta oferta wymaga ${housesNeeded} domków, a dostępne są maksymalnie ${housesTotal || 0}.` }, { status: 400 });
  let heldHouseIds: string[];
  try {
    heldHouseIds = await getAvailableHouseIdsForOffer({ supabase: auth.supabase, checkin: offer.checkin, checkout: offer.checkout, housesNeeded, excludeOfferId: offer.id });
  } catch (availabilityError) {
    return NextResponse.json({ message: availabilityError instanceof Error ? availabilityError.message : "Nie udało się sprawdzić dostępności." }, { status: 500 });
  }
  if (heldHouseIds.length < housesNeeded) return NextResponse.json({ message: `Oferta dla ${Number(offer.guests || 1)} gości wymaga ${housesNeeded} ${housesNeeded === 1 ? "domku" : "domków"}, a w całym terminie dostępne są ${heldHouseIds.length}. Sprawdź zajętość każdego domku — wystarczy jedna noc blokady, aby oferta nie mogła objąć całego pobytu.` }, { status: 409 });
  const holdExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { error: holdError } = await auth.supabase.from("tokama_individual_offers").update({ held_house_ids: heldHouseIds, hold_expires_at: holdExpiresAt, updated_at: new Date().toISOString() }).eq("id", offer.id);
  if (holdError) return NextResponse.json({ message: holdError.message }, { status: 500 });
  const built = buildIndividualOfferEmail(offer);
  const html = built.html;
  const resend = new Resend(process.env.RESEND_API_KEY);
  const sent = await resend.emails.send({ from: bookingEmailFrom(), to: target, replyTo: bookingReplyTo, subject: built.subject, html });
  if (sent.error) {
    await auth.supabase.from("tokama_individual_offers").update({ held_house_ids: [], hold_expires_at: null }).eq("id", offer.id);
    return NextResponse.json({ message: sent.error.message }, { status: 502 });
  }
  const sentAt = new Date().toISOString();
  await auth.supabase.from("tokama_individual_offers").update({ status: "sent", sent_at: sentAt, last_sent_to: target, hold_expires_at: holdExpiresAt, held_house_ids: heldHouseIds, updated_by: auth.user.id, updated_at: sentAt }).eq("id", id);
  return NextResponse.json({ ok: true, sent_at: sentAt, recipient: target, hold_expires_at: holdExpiresAt });
}
