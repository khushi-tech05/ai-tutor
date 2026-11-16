# AI Tutor

Plain HTML / CSS / JavaScript. Open `index.html` to run it (or serve the folder with any static host).

## Two modes
- **Demo mode** (default): `js/config.js` has empty Supabase keys. Accounts, files and data are saved only in the browser.
  Demo logins: parent@example.com / demo1234 and krishna@example.com / demo1234.
- **Supabase mode**: paste your Project URL and publishable key into `js/config.js`.

## Setting up Supabase (run in this order, each ONCE, in SQL Editor)
1. `supabase/schema.sql` - accounts, children, study time, quiz results
2. `supabase/002_materials.sql` - Study Materials (table, file storage, security)
3. `supabase/003_profile_syllabus.sql` - first-time profile (board + class) and saved syllabi

## Settings
Everything you may want to change (upload size, limits, summary lengths, compression levels, AI on/off)
is in `APP_CONFIG` at the bottom of `js/config.js`. If you change `maxUploadMB`, also change the
bucket limit in Supabase (Storage -> materials -> edit bucket).

## AI setup (optional - Summary, AI quiz and Ask AI)
The AI key must never be in the website files. It lives in a Supabase Edge Function:
`supabase/functions/ai-study/index.ts`. Set its secrets `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`
(and optionally `AI_DAILY_LIMIT`, `AI_MAX_CHARS`), deploy it, then set `aiEnabled: true` in `js/config.js`.
Without it, the Quick tools (no AI) still work.

## Study Buddy chat with free AI (optional)
Function: `supabase/functions/ai-chat/index.ts` (uses Google Gemini's free plan).
1. Get a free key at https://aistudio.google.com/apikey (no card needed).
2. Supabase -> Edge Functions -> Deploy a new function -> name it exactly `ai-chat` -> paste the file -> Deploy.
3. Edge Functions -> Secrets: add `GEMINI_API_KEY` (your key) and `GEMINI_MODEL` (a Flash model on Google's free plan, see ai.google.dev/pricing). Optional: `AI_DAILY_LIMIT` (default 30).
4. In `js/config.js` set `aiChatEnabled: true`.
If the AI fails or the daily limit is reached, the chat falls back to searching the question bank.

## First-time profile and syllabus (board + class 1 to 12)
A new student is asked for their **board** (typed freely) and **class** (1 to 12) the first time they log in.
The app then finds the syllabus: built-in data -> a copy saved by an earlier student -> found online by the `ai-syllabus` function
(Gemini with Google Search). Each board + class is searched only once and saved in the `syllabi` table.
Setup: run `supabase/003_profile_syllabus.sql`, deploy `supabase/functions/ai-syllabus/index.ts` as a function named exactly `ai-syllabus`
(it uses the same secrets as `ai-chat`; optional secret `AI_SYLLABUS_DAILY_CAP`, default 40 new syllabi per day for everyone).
Syllabi found by AI are labelled as such and should be checked against the board's official website.
Ready-made quizzes only exist for CBSE Class 10 (`js/quiz-data*.js`); other classes get the Syllabus page, Study Buddy chat and Materials.

## Where things are
- `js/api.js` - the only file that talks to a database or storage (Supabase or demo)
- `js/auth.js` - login, sign-up, starting the app, recording study time
- `js/materials.js`, `js/texttools.js` - Study Materials page and its no-AI text tools
- `js/vendor/` - PDF libraries (pdf.js and pdf-lib), loaded only when a PDF tool is used
- `js/parent.js` - parent portal
