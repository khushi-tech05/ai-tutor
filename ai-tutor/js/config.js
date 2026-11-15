// Supabase settings. Leave both empty to run in DEMO mode (data saved only in this browser).
// To use the real database, paste your Project URL and your PUBLISHABLE key here (see README.md).
// NEVER paste the secret / service_role key in this file - everyone who visits your website can read it.
var SUPABASE_URL = "https://sdznoqvzzknfdzfukpfk.supabase.co";
var SUPABASE_KEY = "sb_publishable_4u-2-15IV2lXukpYgW1p4w_xq_Jdn5t";

// ---------------------------------------------------------------------
// App settings. Change numbers here instead of editing the code.
// ---------------------------------------------------------------------
var APP_CONFIG = {
  // Study materials
  maxUploadMB: 25,                      // keep equal to the file size limit of the Supabase "materials" bucket
  maxMaterialsPerStudent: 30,
  maxStoredTextChars: 400000,           // text kept for search / summaries / quizzes (about 80,000 words)
  allowedExtensions: ["pdf", "txt", "md"],
  readingWordsPerMinute: 200,

  // Options shown to the student
  summaryLengths: { "Short": 4, "Medium": 8, "Detailed": 14 },   // number of sentences
  quizSizes: [5, 10, 15],
  flashcardSizes: [10, 20, 30],
  keyTermCount: 15,

  // PDF compression choices. scale = sharpness (1 = screen size), quality = JPEG quality (0 to 1).
  // "resave" keeps text and only tidies the file, so the saving is usually small.
  compressPresets: [
    { id: "light",    label: "Light",    hint: "Keeps text selectable. Smallest change in size.", mode: "resave" },
    { id: "balanced", label: "Balanced", hint: "Good for reading on screen. Pages become pictures.", mode: "render", scale: 1.5, quality: 0.6 },
    { id: "strong",   label: "Strong",   hint: "Smallest file. Pages become lower-quality pictures.", mode: "render", scale: 1.0, quality: 0.45 }
  ],

  // AI features (summary, quiz, questions). They need the Edge Function from supabase/functions/ai-study.
  // Leave false until you have deployed it (see README.md, "AI setup").
  aiEnabled: false,
  aiFunctionName: "ai-study",
  aiQuizSizes: [5, 10],

  // Study Buddy chat with AI (needs the Edge Function from supabase/functions/ai-chat). Leave false until deployed.
  aiChatEnabled: true,
  aiChatFunctionName: "ai-chat"
};
