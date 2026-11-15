// Supabase Edge Function: the Study Buddy chat, powered by Google Gemini (has a free plan).
// The AI key lives ONLY here, as a secret. The browser never sees it.
//
// Secrets to set (Supabase dashboard -> Edge Functions -> Secrets):
//   GEMINI_API_KEY      free key from https://aistudio.google.com/apikey
//   GEMINI_MODEL        a Flash model name that is on Google's free plan (check ai.google.dev/pricing)
//   AI_DAILY_LIMIT      optional, AI messages per user per day (default 30)

type Msg = { role: "user" | "bot"; text: string };

export interface Deps {
  env: (name: string) => string | undefined;
  getUserId: (authHeader: string) => Promise<string | null>;
  getUsed: (userId: string, day: string) => Promise<number>;
  setUsed: (userId: string, day: string, count: number) => Promise<void>;
  fetch: typeof fetch;
  now: () => Date;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const clamp = (n: unknown, lo: number, hi: number, fallback: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
};
// Anything the browser sends is only used as plain text inside the prompt
const clean = (s: unknown, max: number) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, max);

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const apiKey = d.env("GEMINI_API_KEY");
    const model = d.env("GEMINI_MODEL");
    if (!apiKey || !model) return reply({ error: "The AI helper is not set up yet." }, 503);

    // 1. Who is asking? (the student's own login token)
    const userId = await d.getUserId(req.headers.get("Authorization") ?? "");
    if (!userId) return reply({ error: "Please log in again." }, 401);

    // 2. Read and tidy what the browser sent
    let body: { messages?: unknown; board?: unknown; grade?: unknown; syllabus?: unknown };
    try { body = await req.json(); } catch (_) { return reply({ error: "Bad request." }, 400); }
    const raw = Array.isArray(body.messages) ? body.messages : [];
    const msgs: Msg[] = raw
      .map((m: { role?: unknown; text?: unknown }) => ({ role: m?.role === "bot" ? "bot" as const : "user" as const, text: clean(m?.text, 1500).trim() }))
      .filter((m) => m.text)
      .slice(-10);
    if (msgs.length === 0 || msgs[msgs.length - 1].role !== "user") return reply({ error: "Please type a question." }, 400);
    // Gemini wants the conversation to start with the user
    while (msgs.length && msgs[0].role !== "user") msgs.shift();

    // 3. Daily limit per user, so the free quota is shared fairly
    const limit = clamp(d.env("AI_DAILY_LIMIT"), 1, 10000, 30);
    const today = d.now().toISOString().slice(0, 10);
    const used = await d.getUsed(userId, today);
    if (used >= limit) return reply({ error: `You have used all ${limit} AI messages for today. Please try again tomorrow.` }, 429);

    // 4. Ask Gemini
    const board = clean(body.board, 30), grade = clean(body.grade, 10), syllabus = clean(body.syllabus, 3500);
    const system =
      "You are Study Buddy, a friendly, knowledgeable tutor for a school student" +
      (board || grade ? ` studying ${[board, grade ? "Class " + grade : ""].filter(Boolean).join(" ")}` : "") + ". " +
      "Answer any study question the student asks, using your own full knowledge, the way a great teacher would. " +
      "Give a clear summary-style answer: start with a one or two line definition or direct answer, then the key points as short \"-\" lines, " +
      "then one simple example if it helps. Match the depth to the student's class. Keep it under about 200 words unless asked for more. " +
      "For homework or maths problems, guide step by step instead of only giving the final answer. " +
      "If the topic belongs to one of the student's syllabus chapters (listed below), mention the subject and chapter at the end. " +
      "If you are not sure about something, say so honestly. Only help with learning and school topics; for anything else, kindly steer back to studying. " +
      "Never ask for or repeat personal details such as address or phone number. " +
      "Write plain text only: no markdown, no asterisks, no # headings." +
      (syllabus ? `\n\nThe student's syllabus (for reference only, you may answer beyond it):\n${syllabus}` : "");
    const r = await d.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: msgs.map((m) => ({ role: m.role === "bot" ? "model" : "user", parts: [{ text: m.text }] })),
        generationConfig: { maxOutputTokens: 900, temperature: 0.5 },
      }),
    });
    if (r.status === 429) return reply({ error: "The AI is very busy right now. Please try again in a minute." }, 429);
    if (!r.ok) { console.error("AI error", r.status, await r.text()); return reply({ error: "The AI service is busy. Please try again in a moment." }, 502); }
    const out = await r.json();
    const text: string = (out?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
    if (!text) return reply({ error: "I could not answer that one. Try asking in a different way." }, 502);

    // 5. Count it only after a successful answer
    await d.setUsed(userId, today, used + 1);
    return reply({ text });
  } catch (e) {
    console.error(e);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
}

// ---- Real wiring (runs only on Supabase; tests call handle() with stand-ins) ----
// deno-lint-ignore no-explicit-any
const D: any = (globalThis as any).Deno;
if (D?.serve) {
  const { createClient } = await import("npm:@supabase/supabase-js@2");
  const pick = (jsonName: string, legacyName: string): string => {
    try { const o = JSON.parse(D.env.get(jsonName) ?? ""); if (o?.default) return o.default as string; } catch (_) { /* fall through */ }
    return D.env.get(legacyName) ?? "";
  };
  const url = D.env.get("SUPABASE_URL")!;
  const admin = createClient(url, pick("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"));
  D.serve((req: Request) => handle(req, {
    env: (n) => D.env.get(n),
    fetch: (...a) => fetch(...a),
    now: () => new Date(),
    getUserId: async (auth) => {
      const c = createClient(url, pick("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
      const { data: { user } } = await c.auth.getUser();
      return user?.id ?? null;
    },
    getUsed: async (uid, day) => {
      const { data } = await admin.from("ai_usage").select("count").eq("user_id", uid).eq("day", day).maybeSingle();
      return data?.count ?? 0;
    },
    setUsed: async (uid, day, count) => { await admin.from("ai_usage").upsert({ user_id: uid, day, count }); },
  }));
}
