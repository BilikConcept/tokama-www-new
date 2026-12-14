import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildPaymentConfirmedEmail } from "@/lib/tokama/emails/paymentConfirmed";

type SupabaseLike = any;


export async function sendPaidReservationConfirmation(supabase: SupabaseLike, reservationId: string) {
  const { data: claimed, error: claimError } = await supabase.rpc("claim_tokama_payment_confirmation_email", { reservation_uuid: reservationId });
  if (claimError) throw claimError;
  if (!claimed) return { sent: false, reason: "already_claimed" };

  const { data: reservation, error } = await supabase.from("tokama_reservations")
    .select("id,public_code,locale,guest_name,guest_email,checkin,checkout")
    .eq("id", reservationId).single();
  if (error || !reservation?.guest_email) throw error || new Error("Reservation email is missing.");

  const locale: "pl" | "en" = reservation.locale === "en" ? "en" : "pl";
  try {
    await sendTokamaEmail({
      to: reservation.guest_email,
      ...buildPaymentConfirmedEmail(reservation, locale),
    });
    await supabase.from("tokama_reservations").update({ payment_confirmation_email_sent_at: new Date().toISOString() }).eq("id", reservationId);
    return { sent: true };
  } catch (emailError) {
    await supabase.from("tokama_reservations").update({ payment_confirmation_email_claimed_at: null }).eq("id", reservationId);
    throw emailError;
  }
}
