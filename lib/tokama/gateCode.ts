import type { SupabaseClient } from "@supabase/supabase-js";

/** Fallback when the settings row has no code yet (value used until the iOS app, 2026-11). */
export const TOKAMA_GLOBAL_GATE_CODE = "1515";

/** Main gate + pedestrian wicket codes, editable in the iOS app (tokama_booking_settings). */
export async function getTokamaGateCodes(supabase: SupabaseClient) {
  const { data } = await supabase.from("tokama_booking_settings").select("*").limit(1).maybeSingle();
  // Precedence: code saved in the iOS app (gate_codes_updated_at set) → Vercel env TOKAMA_GATE_CODE /
  // TOKAMA_WICKET_CODE → value in the settings row → legacy 1515.
  const editedInApp = Boolean(data?.gate_codes_updated_at);
  const envGate = String(process.env.TOKAMA_GATE_CODE || "").trim();
  const envWicket = String(process.env.TOKAMA_WICKET_CODE || "").trim();
  const dbGate = String(data?.gate_code || "").trim();
  const dbWicket = String(data?.wicket_code || "").trim();
  const gate = (editedInApp ? dbGate : envGate || dbGate) || TOKAMA_GLOBAL_GATE_CODE;
  const wicket = (editedInApp ? dbWicket : envWicket || dbWicket) || null;
  return { gate, wicket, updatedAt: (data?.gate_codes_updated_at as string | null) || null, settingsId: (data?.id as string | null) || null };
}

export async function ensureTokamaGateCode(input: {
  supabase: SupabaseClient;
  reservationId: string;
  currentGateCode?: string | null;
}) {
  const { gate } = await getTokamaGateCodes(input.supabase);
  const existingCode = String(input.currentGateCode || "").trim();
  if (existingCode === gate) {
    return gate;
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await input.supabase
    .from("tokama_reservations")
    .update({ gate_code: gate, updated_at: now })
    .eq("id", input.reservationId)
    .select("gate_code")
    .single();

  if (updateError) throw updateError;
  if (updated?.gate_code !== gate) {
    throw new Error("Nie udało się przygotować kodu do bramy.");
  }

  return gate;
}
