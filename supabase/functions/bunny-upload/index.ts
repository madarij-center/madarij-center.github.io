// bunny-upload — выдаёт одноразовую подпись для загрузки видео в Bunny Stream.
// Ключ Bunny хранится только в секретах Supabase (BUNNY_API_KEY, BUNNY_LIBRARY_ID), в браузер не попадает.
// Загружать может только админ или владелец школы (по таблице members).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function sha256(t: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const KEY = Deno.env.get("BUNNY_API_KEY") ?? "";
    const LIB = Deno.env.get("BUNNY_LIBRARY_ID") ?? "";
    if (!KEY || !LIB) return json({ error: "Нет секретов BUNNY_API_KEY / BUNNY_LIBRARY_ID" }, 500);
    const URL_ = Deno.env.get("SUPABASE_URL")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");

    // кто спрашивает: проверка из панели Supabase (service_role) или админ школы
    if (jwt !== SERVICE) {
      const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } });
      if (!u.ok) return json({ error: "Нужно войти" }, 401);
      const email = String((await u.json()).email ?? "").toLowerCase();
      const m = await fetch(`${URL_}/rest/v1/members?select=role&active=eq.true&email=eq.${encodeURIComponent(email)}`,
        { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
      const rows = m.ok ? await m.json() : [];
      if (!rows.some((r: { role: string }) => r.role === "owner" || r.role === "admin"))
        return json({ error: "Загружать видео может только админ" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "Видео").slice(0, 200);
    const c = await fetch(`https://video.bunnycdn.com/library/${LIB}/videos`, {
      method: "POST",
      headers: { AccessKey: KEY, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ title }),
    });
    if (!c.ok) return json({ error: "Bunny не принял запрос: " + c.status + " " + (await c.text()) }, 502);
    const v = await c.json();
    const expire = Math.floor(Date.now() / 1000) + 6 * 3600;
    const signature = await sha256(LIB + KEY + expire + v.guid);
    return json({ libraryId: LIB, videoId: v.guid, expire, signature,
      embed: `https://iframe.mediadelivery.net/embed/${LIB}/${v.guid}` });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
