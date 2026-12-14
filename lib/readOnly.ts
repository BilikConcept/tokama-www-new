// Local "production data, preview only" mode (TOKAMA_READ_ONLY=1 / NEXT_PUBLIC_TOKAMA_READ_ONLY=1).
// When on, nothing can change the database or reach a guest: writes are refused at every layer.
export const READ_ONLY = process.env.TOKAMA_READ_ONLY === "1" || process.env.NEXT_PUBLIC_TOKAMA_READ_ONLY === "1";

export const READ_ONLY_MESSAGE = "Tryb tylko do podglądu — zapis i wysyłka są zablokowane.";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** fetch wrapper for Supabase clients: lets reads and sign-in through, refuses every write. */
export function readOnlyFetch(base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    if (!READ_ONLY) return base(input, init);
    const method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const isAuth = url.includes("/auth/v1/");
    if (!SAFE_METHODS.has(method) && !isAuth) {
      console.warn(`[read-only] blocked ${method} ${url.replace(/\?.*$/, "")}`);
      return new Response(JSON.stringify({ message: READ_ONLY_MESSAGE, code: "READ_ONLY" }), { status: 403, headers: { "content-type": "application/json" } });
    }
    return base(input, init);
  };
}
