// Supabase Edge Function: the Study Buddy chat, powered by Google Gemini (has a free plan).
// The AI key lives ONLY here, as a secret. The browser never sees it.
//
// Secrets to set (Supabase dashboard -> Edge Functions -> Secrets):
//   GEMINI_API_KEY      free key from https://aistudio.google.com/apikey
//   GEMINI_MODEL        a Flash model name that is on Google's free plan (check ai.google.dev/pricing)
//   GEMINI_FALLBACK_MODEL  optional, a second free model tried when the first is overloaded
//   AI_DAILY_LIMIT      optional, AI messages per user per day (default 30)

type Msg = { role: "user" | "bot"; text: string };

export interface Deps {
  env: (name: string) => string | undefined;
  getUserId: (authHeader: string) => Promise<string | null>;
  getUsed: (userId: string, day: string) => Promise<number>;
  setUsed: (userId: string, day: string, count: number) => Promise<void>;
  fetch: typeof fetch;
  now: () => Date;
  sleep?: (ms: number) => Promise<void>;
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
    // Secrets are tidied: spaces, quotes and a leading "models/" are removed (common copy-paste slips)
    const tidy = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
    const apiKey = tidy(d.env("GEMINI_API_KEY"));
    const model = tidy(d.env("GEMINI_MODEL")).replace(/^models\//, "");
    if (!apiKey || !model) return reply({ error: "The AI helper is not set up yet." }, 503);

    // 1. Who is asking? (the student's own login token)
    const userId = await d.getUserId(req.headers.get("Authorization") ?? "");
    if (!userId) return reply({ error: "Please log in again." }, 401);

    // 2. Read and tidy what the browser sent
    let body: { messages?: unknown; board?: unknown; grade?: unknown; syllabus?: unknown };
    try { body = await req.json(); } catch (_) { return reply({ error: "Bad request." }, 400); }
    const raw = Array.isArray(body.messages) ? body.messages : [];
    const msgs: Msg[] = raw
      .map((m: { role?: unknown; text?: unknown }) => ({ role: m?.role === "bot" ? "bot" as const : "user" as const, text: clean(m?.text, m?.role === "bot" ? 3500 : 1500).trim() }))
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
      (board || grade ? ` (${[board, grade ? "Class " + grade : ""].filter(Boolean).join(" ")})` : "") + ". " +
      "ANSWER ONLY WHAT IS ASKED, like ChatGPT would, with no extra material. Read the question and decide which of these it is:\n" +
      "1) A normal question (for example 'what is X', 'define X', 'difference between A and B', 'why does ...'): answer directly in about 40 to 120 words. " +
      "Put the answer in the first sentence, then add only the few points needed to understand it (a short formula or one tiny example only if it truly helps). " +
      "Do NOT add uses or applications, history, tips, a recap, headings, or a follow-up question unless the student asked for them.\n" +
      "2) The student asks for 'brief', 'short', 'in short', 'quick', 'one line' or a 'summary': answer in 1 to 3 sentences.\n" +
      "3) The student asks for 'detail', 'in detail', 'explain fully', 'whole concept', 'everything about', 'step by step' or 'elaborate': give a thorough lesson of about 500 to 900 words. " +
      "Use short headings written as '## Heading'. Cover: what it is in plain words, the key ideas and formulas step by step, a worked example with real numbers, " +
      "where it is used in real life, common mistakes, and a short recap. Start from the basics and define every new term.\n" +
      "4) A maths or homework problem: solve it step by step so the student can learn the method.\n" +
      "5) A follow-up such as 'why?', 'give an example' or 'explain more': answer only that, using the earlier conversation.\n" +
      "Use words and examples that suit the student's class: very simple words for young children, more detail for older students. " +
      "FORMAT: you may use **bold** for key terms, '- ' bullet points and '1.' numbered lists. Use '## ' headings only in detailed lessons. " +
      "Do not use tables, LaTeX or code blocks. Write maths in plain text, for example: sin θ = opposite / hypotenuse, x², √25 = 5. " +
      "If you are not sure about something, say so honestly. Only help with learning and school topics; for anything else, kindly steer back to studying. " +
      "Never ask for or repeat personal details such as address or phone number." +
      (syllabus ? `\n\nThe student's syllabus (background only; you may answer beyond it, and you do not need to mention it unless it helps):\n${syllabus}` : "");
    // The answer-length ceiling follows what was asked, so short questions can never use up many tokens
    const lastQ = msgs[msgs.length - 1].text.toLowerCase();
    const wantsDetail = /\b(in detail|detailed|in depth|in-depth|explain fully|fully explain|whole concept|everything about|all about|step by step|step-by-step|elaborate|thorough|full explanation|complete explanation)\b/.test(lastQ);
    const wantsBrief = /\b(brief|briefly|short|in short|one line|one-line|quick|quickly|summary|summarise|summarize|tl;?dr)\b/.test(lastQ);
    const maxTokens = wantsDetail ? 3000 : wantsBrief ? 300 : 900;
    const fallback = tidy(d.env("GEMINI_FALLBACK_MODEL")).replace(/^models\//, "");
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: msgs.map((m) => ({ role: m.role === "bot" ? "model" : "user", parts: [{ text: m.text }] })),
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.5 },
    });
    const sleep = d.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
    // Hard time limits, so the chat always answers (or says "busy") long before the platform's 150 second cut-off
    const attemptMs = clamp(d.env("AI_ATTEMPT_TIMEOUT_MS"), 100, 60000, 35000);
    const deadline = Date.now() + clamp(d.env("AI_TOTAL_TIMEOUT_MS"), 500, 130000, 110000);
    const RETRYABLE = [500, 502, 503, 504];

    // One try: returns the status and body text, or null when Google did not answer in time
    const tryOnce = async (m: string): Promise<{ status: number; body: string } | null> => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Math.min(attemptMs, Math.max(1000, deadline - Date.now())));
      try {
        const res = await d.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
          body: payload,
          signal: ctrl.signal,
        });
        return { status: res.status, body: await res.text() }; // the timer also covers reading the answer
      } catch (e) {
        console.error("AI request failed or timed out", m, String(e));
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    // Google's free models are sometimes overloaded or slow. Try twice, then the backup model.
    let last: { status: number; body: string } | null = null;
    const models = [model, ...(fallback && fallback !== model ? [fallback] : [])];
    outer:
    for (const m of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (Date.now() >= deadline - 2000) break outer;
        if (attempt > 0) await sleep(1500);
        last = await tryOnce(m);
        if (last && last.status >= 200 && last.status < 300) break outer;
        if (last && !RETRYABLE.includes(last.status)) break outer; // a real problem (key, model, quota): retrying will not help
        console.error("AI busy, retrying", m, last?.status ?? "timeout");
      }
    }
    if (!last) return reply({ error: "The AI is very busy right now. Please try again in a minute.", detail: "Gemini did not answer in time" }, 503);
    if (last.status === 429) { console.error("AI rate limit", last.body); return reply({ error: "The AI is very busy right now. Please try again in a minute." }, 429); }
    if (last.status < 200 || last.status >= 300) {
      console.error("AI error", last.status, last.body);
      let detail = "";
      try { detail = String(JSON.parse(last.body)?.error?.message ?? "").slice(0, 200); } catch (_) { detail = last.body.slice(0, 120); }
      if (RETRYABLE.includes(last.status)) return reply({ error: "The AI is very busy right now. Please try again in a minute.", detail: `Gemini ${last.status}: ${detail}` }, 503);
      // 400/403 usually means a wrong key, 404 a wrong model name (the detail says which)
      return reply({ error: "The AI service could not answer.", detail: `Gemini ${last.status}: ${detail}` }, 502);
    }
    let out;
    try { out = JSON.parse(last.body); } catch (_) { return reply({ error: "The AI sent a reply I could not read. Please try again." }, 502); }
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
