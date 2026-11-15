// Chatbot page: a study helper for the student.
// It works from the syllabus and question bank that are already in the app:
//   - Quiz me: asks questions one at a time and gives instant feedback
//   - Revise: shows key facts (question + answer) chapter by chapter
//   - Ask a doubt: searches the question bank for what you typed
//   - Syllabus: lists the chapters of a subject
// Everything the bot says goes through handleText(), so later it can be replaced by a call
// to a real AI on the Node server (the server should keep the API key, never the browser).

var chatBox = document.getElementById("chatbotContent");
var chatLog, chatInput;
var chatState = { quiz: null, revise: null, history: [] };

var QUIZ_LENGTH = 10;
var REVISE_PAGE = 5;
var STOP_WORDS = ["the", "and", "what", "which", "who", "whom", "whose", "why", "how", "when", "where", "was", "were",
  "are", "is", "did", "does", "for", "with", "from", "that", "this", "these", "those", "his", "her", "their", "about",
  "tell", "explain", "mean", "meaning", "give", "show", "can", "you", "please", "into", "has", "have", "had", "its", "not"];

// ---------- Drawing messages ----------

// Shows AI answers with headings, bold words and bullet points (built from safe text nodes, never raw HTML)
function addInline(parent, line) {
  line.split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
    if (/^\*\*[^*]+\*\*$/.test(part)) {
      var b = document.createElement("strong");
      b.textContent = part.slice(2, -2);
      parent.appendChild(b);
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  });
}

function renderRich(bubble, text) {
  text.split("\n").forEach(function (line) {
    var div = document.createElement("div");
    var h = line.match(/^#{1,6}\s+(.*)$/);
    var li = line.match(/^\s*[-*•]\s+(.*)$/);
    if (h) {
      div.style.fontWeight = "650"; div.style.marginTop = "10px";
      addInline(div, h[1]);
    } else if (li) {
      div.style.paddingLeft = "14px"; div.style.textIndent = "-12px";
      div.appendChild(document.createTextNode("• "));
      addInline(div, li[1]);
    } else if (!line.trim()) {
      div.style.height = "8px";
    } else {
      addInline(div, line);
    }
    bubble.appendChild(div);
  });
}

function addMessage(who, text, buttons, rich) {
  var row = el("div", "chat-row " + who);
  var bubble = el("div", "chat-bubble");
  if (rich) {
    bubble.style.maxWidth = "92%";
    renderRich(bubble, text);
  } else {
    text.split("\n").forEach(function (line, i) {
      if (i > 0) bubble.appendChild(document.createElement("br"));
      bubble.appendChild(document.createTextNode(line));
    });
  }
  if (buttons && buttons.length) {
    var group = el("div", "chat-buttons");
    buttons.forEach(function (b) {
      var btn = el("button", "chat-choice", b.label);
      btn.onclick = function () {
        // buttons in older messages stop working so the chat stays in order
        group.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        btn.classList.add("picked");
        if (b.say !== false) addMessage("user", b.label);
        b.action();
      };
      group.appendChild(btn);
    });
    bubble.appendChild(group);
  }
  row.appendChild(bubble);
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function bot(text, buttons, rich) { addMessage("bot", text, buttons, rich); }

// ---------- Menus ----------

function mainMenu(intro) {
  chatState.quiz = null;
  chatState.revise = null;
  bot(intro || "What would you like to do?", [
    { label: "Quiz me", action: function () { pickSubject("quiz"); } },
    { label: "Revise a chapter", action: function () { pickSubject("revise"); } },
    { label: "Show syllabus", action: function () { pickSubject("syllabus"); } },
    { label: "Ask a doubt", action: function () {
      bot("Type your doubt in the box below, for example: \"Who wrote The Proposal?\" or \"what is the HCF of two numbers\". " +
        (chatAiOn() ? "I will explain it for you." : "I will look for it in your question bank."));
    } }
  ]);
}

function pickSubject(purpose) {
  var buttons = subjectNames().map(function (s) {
    return { label: s, action: function () { afterSubject(purpose, s); } };
  });
  bot("Which subject?", buttons);
}

function afterSubject(purpose, subject) {
  if (purpose === "syllabus") return showSyllabus(subject);
  var buttons = chaptersOf(subject).map(function (pick) {
    return { label: pick.chapter, action: function () { startPurpose(purpose, subject, [pick]); } };
  });
  if (purpose === "quiz") {
    buttons.unshift({ label: "Whole subject (mixed)", action: function () { startPurpose(purpose, subject, chaptersOf(subject)); } });
  }
  bot("Which chapter of " + subject + "?", buttons);
}

function startPurpose(purpose, subject, picks) {
  var label = picks.length === 1 ? picks[0].chapter : subject;
  if (purpose === "quiz") startChatQuiz(label, picks);
  else startRevise(label, picks);
}

function showSyllabus(subject) {
  var syllabus = getSyllabus(student.board, student.grade);
  var data = syllabus && syllabus.subjects.filter(function (s) { return s.name === subject; })[0];
  if (!data) { bot("I could not find the syllabus for " + subject + "."); return mainMenu(); }
  var lines = [subject + " - " + student.board + " Class " + student.grade];
  data.units.forEach(function (u) {
    lines.push("");
    lines.push(u.name);
    u.chapters.forEach(function (c) { lines.push("  • " + c); });
  });
  bot(lines.join("\n"), [
    { label: "Quiz me on " + subject, say: false, action: function () { afterSubject("quiz", subject); } },
    { label: "Revise " + subject, say: false, action: function () { afterSubject("revise", subject); } },
    { label: "Main menu", say: false, action: function () { mainMenu(); } }
  ]);
}

// ---------- Quiz me ----------

function startChatQuiz(label, picks) {
  var items = collectQuestions(picks).slice(0, QUIZ_LENGTH);
  chatState.revise = null;
  chatState.quiz = { label: label, picks: picks, items: items, index: 0, score: 0, missed: [], open: false };
  bot("Let's go! " + items.length + " questions on " + label + ". Click an option or type A, B, C or D.");
  askNext();
}

function askNext() {
  var quiz = chatState.quiz;
  if (quiz.index >= quiz.items.length) return finishChatQuiz();
  var q = quiz.items[quiz.index];
  var letters = ["A", "B", "C", "D", "E"];
  var text = "Question " + (quiz.index + 1) + " of " + quiz.items.length + "\n" + q.text;
  var buttons = q.options.map(function (opt, i) {
    return { label: letters[i] + ". " + opt, say: false, action: function () { answerChatQuiz(i); } };
  });
  quiz.open = true;
  bot(text, buttons);
}

function answerChatQuiz(i) {
  var quiz = chatState.quiz;
  if (!quiz || !quiz.open) return;
  quiz.open = false;
  var q = quiz.items[quiz.index];
  var chosen = q.options[i];
  var reply;
  if (chosen === q.correct) {
    quiz.score++;
    reply = "Correct!";
  } else {
    quiz.missed.push(q);
    reply = "Not quite. The correct answer is: " + q.correct;
  }
  quiz.index++;
  var last = quiz.index >= quiz.items.length;
  bot(reply, [
    { label: last ? "See my score" : "Next question", say: false, action: askNext },
    { label: "Stop quiz", say: false, action: finishChatQuiz }
  ]);
}

function finishChatQuiz() {
  var quiz = chatState.quiz;
  if (!quiz) return;
  var done = quiz.index;
  chatState.quiz = null;
  if (done === 0) return mainMenu("Quiz stopped. What next?");
  var pct = Math.round(quiz.score * 100 / done);
  var msg = "You scored " + quiz.score + " out of " + done + " (" + pct + "%) on " + quiz.label + ".\n";
  msg += pct >= 80 ? "Great work!" : pct >= 50 ? "Good effort - a little more revision will help." : "Keep going - revising the chapter first will help.";
  if (quiz.missed.length) {
    msg += "\n\nQuestions to review:";
    quiz.missed.forEach(function (q) { msg += "\n• " + q.text + "\n   Answer: " + q.correct; });
  }
  bot(msg, [
    { label: "Another quiz on " + quiz.label, say: false, action: function () { startChatQuiz(quiz.label, quiz.picks); } },
    { label: "Revise this", say: false, action: function () { startRevise(quiz.label, quiz.picks); } },
    { label: "Main menu", say: false, action: function () { mainMenu(); } }
  ]);
}

// ---------- Revise ----------

function startRevise(label, picks) {
  var items = [];
  picks.forEach(function (p) {
    questionBank[p.subject][p.chapter].forEach(function (item) { items.push({ q: item[0], a: item[1] }); });
  });
  chatState.quiz = null;
  chatState.revise = { label: label, picks: picks, items: items, pos: 0 };
  bot("Revising " + label + ". Each point below is a question with its answer - read it, cover the answer and test yourself.");
  showRevisePage();
}

function showRevisePage() {
  var r = chatState.revise;
  var page = r.items.slice(r.pos, r.pos + REVISE_PAGE);
  var lines = [];
  page.forEach(function (it, i) { lines.push((r.pos + i + 1) + ". " + it.q + "\n    → " + it.a); });
  r.pos += page.length;
  var buttons = [];
  if (r.pos < r.items.length) {
    buttons.push({ label: "Show " + Math.min(REVISE_PAGE, r.items.length - r.pos) + " more (" + (r.items.length - r.pos) + " left)", say: false, action: showRevisePage });
  }
  buttons.push({ label: "Quiz me on this", say: false, action: function () { startChatQuiz(r.label, r.picks); } });
  buttons.push({ label: "Main menu", say: false, action: function () { mainMenu(); } });
  if (r.pos >= r.items.length) lines.push("\nThat is everything for " + r.label + "!");
  bot(lines.join("\n"), buttons);
}

// ---------- Ask a doubt (search the question bank) ----------

function words(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) {
    return w.length >= 3 && STOP_WORDS.indexOf(w) === -1;
  });
}

function searchBank(text) {
  var terms = words(text);
  if (terms.length === 0) return [];
  var results = [];
  subjectNames().forEach(function (subject) {
    chaptersOf(subject).forEach(function (pick) {
      questionBank[subject][pick.chapter].forEach(function (item) {
        var haystack = " " + words(item[0] + " " + item[1]).join(" ") + " ";
        var score = 0;
        terms.forEach(function (t) { if (haystack.indexOf(" " + t) !== -1) score++; });
        if (score > 0 && score >= Math.min(2, terms.length)) {
          results.push({ score: score, subject: subject, chapter: pick.chapter, q: item[0], a: item[1] });
        }
      });
    });
  });
  results.sort(function (a, b) { return b.score - a.score; });
  return results.slice(0, 3);
}

function chatAiOn() { return APP_CONFIG.aiChatEnabled && api.mode === "supabase"; }

// Remember the last few messages so the AI can follow the conversation
function remember(role, text) {
  chatState.history.push({ role: role, text: text });
  if (chatState.history.length > 10) chatState.history.shift();
}

// The AI is told to use plain text, but remove stray markdown marks just in case
function tidyAiText(t) {
  return t.replace(/\*\*/g, "").replace(/^#{1,6}\s*/gm, "").replace(/^\s*\*\s+/gm, "- ");
}

// The student's own syllabus as short text, so the AI knows what they study (built from the app's syllabus data, nothing typed in by hand)
function syllabusText() {
  var data = getSyllabus(student.board, student.grade);
  if (!data) return "";
  return data.subjects.map(function (s) {
    var chapters = [];
    s.units.forEach(function (u) { chapters = chapters.concat(u.chapters); });
    return s.name + ": " + chapters.join("; ");
  }).join("\n");
}

// With AI on, only clear commands open the menus. Everything else (even a bare chapter name) goes to the AI.
function isMenuCommand(lower) {
  return /^(quiz|revise|revision|syllabus|show syllabus|show the syllabus|chapters|test me)\b/.test(lower) || /\b(quiz me|test me)\b/.test(lower);
}

var aiBusy = false;
async function askAi(text) {
  if (aiBusy) return bot("Please wait, I am still answering your last question.");
  aiBusy = true;
  remember("user", text);
  var wait = addThinking();
  try {
    var answer = (await api.aiChat(chatState.history.slice(), { board: student.board, grade: student.grade, syllabus: syllabusText() }));
    wait.remove();
    remember("bot", answer);
    bot(answer, [
      { label: "Quiz me on this", say: false, action: function () { pickSubject("quiz"); } },
      { label: "Main menu", say: false, action: function () { mainMenu(); } }
    ], true);
  } catch (e) {
    wait.remove();
    chatState.history.pop();
    bot(e.message + "\n\nHere is what I can find in your question bank instead:");
    answerDoubt(text, true);
  } finally {
    aiBusy = false;
  }
}

function addThinking() {
  var row = el("div", "chat-row bot");
  row.appendChild(el("div", "chat-bubble", "Thinking..."));
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

function answerDoubt(text, noAi) {
  if (chatAiOn() && !noAi) return askAi(text);
  var found = searchBank(text);
  if (found.length === 0) {
    bot("I could not find that in your question bank. Try other keywords (for example the chapter or a name), " +
      "or pick a chapter and revise it.", [
      { label: "Revise a chapter", say: false, action: function () { pickSubject("revise"); } },
      { label: "Main menu", say: false, action: function () { mainMenu(); } }
    ]);
    return;
  }
  var lines = ["Here is what I found:"];
  found.forEach(function (f) {
    lines.push("");
    lines.push(f.q);
    lines.push("→ " + f.a);
    lines.push("(" + f.subject + " - " + f.chapter + ")");
  });
  bot(lines.join("\n"), [
    { label: "Revise " + found[0].chapter, say: false, action: function () { startRevise(found[0].chapter, [{ subject: found[0].subject, chapter: found[0].chapter }]); } },
    { label: "Quiz me on " + found[0].chapter, say: false, action: function () { startChatQuiz(found[0].chapter, [{ subject: found[0].subject, chapter: found[0].chapter }]); } }
  ]);
}

// ---------- Understanding typed text ----------

var SUBJECT_ALIASES = { maths: "Mathematics", math: "Mathematics", mathematics: "Mathematics", science: "Science",
  english: "English", sst: "Social Science", social: "Social Science", "social science": "Social Science" };

function findSubject(lower) {
  var keys = Object.keys(SUBJECT_ALIASES).sort(function (a, b) { return b.length - a.length; });
  for (var i = 0; i < keys.length; i++) {
    if (new RegExp("\\b" + keys[i] + "\\b").test(lower) && questionBank[SUBJECT_ALIASES[keys[i]]]) return SUBJECT_ALIASES[keys[i]];
  }
  return null;
}

function findChapter(lower) {
  var best = null;
  subjectNames().forEach(function (s) {
    chaptersOf(s).forEach(function (pick) {
      var name = pick.chapter.toLowerCase();
      if (lower.indexOf(name) !== -1 && (!best || name.length > best.chapter.length)) best = pick;
    });
  });
  return best;
}

// The one place that decides how the bot answers. Swap this for a server call later.
function handleText(text) {
  var lower = text.toLowerCase().trim();

  // answering a quiz question by typing a letter or number
  var quiz = chatState.quiz;
  if (quiz && quiz.open) {
    var m = lower.match(/^([a-e]|[1-5])[.)]?$/);
    if (m) {
      var i = isNaN(m[1]) ? m[1].charCodeAt(0) - 97 : parseInt(m[1], 10) - 1;
      if (i < quiz.items[quiz.index].options.length) return answerChatQuiz(i);
    }
    if (/^(stop|quit|exit)/.test(lower)) return finishChatQuiz();
    bot("Please click an option or type A, B, C or D. (Type \"stop\" to end the quiz.)");
    return;
  }

  if (/^(hi|hello|hey|hii|namaste)\b/.test(lower)) return mainMenu("Hello " + student.name + "! How can I help you study today?");
  if (/^(menu|help|start|main menu)$/.test(lower)) return mainMenu();
  if (/^(thanks|thank you|ok thanks)/.test(lower)) return bot("You're welcome! Keep learning — you're doing great.");

  if (chatAiOn() && !isMenuCommand(lower)) return askAi(text);

  var wantsQuiz = /\b(quiz|test me|test)\b/.test(lower);
  var wantsRevise = /\b(revise|revision|notes|study|learn)\b/.test(lower);
  var wantsSyllabus = /\b(syllabus|chapters|topics)\b/.test(lower);
  var chapter = findChapter(lower);
  var subject = chapter ? chapter.subject : findSubject(lower);

  if (wantsQuiz || wantsRevise || wantsSyllabus) {
    var purpose = wantsQuiz ? "quiz" : wantsRevise ? "revise" : "syllabus";
    if (chapter && purpose !== "syllabus") return startPurpose(purpose, chapter.subject, [chapter]);
    if (subject) return afterSubject(purpose, subject);
    return pickSubject(purpose);
  }
  var extra = chapter ? words(lower).filter(function (w) { return words(chapter.chapter).indexOf(w) === -1; }) : [];
  if (chapter && extra.length === 0) {
    return bot("Do you want to revise or take a quiz on " + chapter.chapter + "?", [
      { label: "Revise it", action: function () { startRevise(chapter.chapter, [chapter]); } },
      { label: "Quiz me", action: function () { startChatQuiz(chapter.chapter, [chapter]); } }
    ]);
  }
  answerDoubt(text);
}

// ---------- Building the page ----------

function buildChatbot() {
  chatBox.innerHTML = "";
  var card = el("div", "subject-card chat-card");

  var top = el("div", "chat-top");
  top.appendChild(el("span", "chat-title", "Study Buddy"));
  var clear = el("button", "quiz-btn secondary", "Clear chat");
  clear.onclick = function () { chatLog.innerHTML = ""; chatState = { quiz: null, revise: null, history: [] }; welcome(); };
  top.appendChild(clear);
  card.appendChild(top);

  chatLog = el("div", "chat-log");
  card.appendChild(chatLog);

  var form = el("div", "chat-form");
  chatInput = document.createElement("input");
  chatInput.type = "text";
  chatInput.placeholder = "Ask a doubt, or type \"quiz me on Triangles\"...";
  chatInput.className = "chat-input";
  var send = el("button", "quiz-btn", "Send");
  send.type = "button";
  form.appendChild(chatInput);
  form.appendChild(send);
  function sendMessage() {
    var text = chatInput.value.trim();
    if (!text) return;// Chatbot page: a study helper for the student.
// It works from the syllabus and question bank that are already in the app:
//   - Quiz me: asks questions one at a time and gives instant feedback
//   - Revise: shows key facts (question + answer) chapter by chapter
//   - Ask a doubt: searches the question bank for what you typed
//   - Syllabus: lists the chapters of a subject
// Everything the bot says goes through handleText(), so later it can be replaced by a call
// to a real AI on the Node server (the server should keep the API key, never the browser).

var chatBox = document.getElementById("chatbotContent");
var chatLog, chatInput;
var chatState = { quiz: null, revise: null, history: [] };

var QUIZ_LENGTH = 10;
var REVISE_PAGE = 5;
var STOP_WORDS = ["the", "and", "what", "which", "who", "whom", "whose", "why", "how", "when", "where", "was", "were",
  "are", "is", "did", "does", "for", "with", "from", "that", "this", "these", "those", "his", "her", "their", "about",
  "tell", "explain", "mean", "meaning", "give", "show", "can", "you", "please", "into", "has", "have", "had", "its", "not"];

// ---------- Drawing messages ----------

// Shows AI answers with headings, bold words and bullet points (built from safe text nodes, never raw HTML)
function addInline(parent, line) {
  line.split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
    if (/^\*\*[^*]+\*\*$/.test(part)) {
      var b = document.createElement("strong");
      b.textContent = part.slice(2, -2);
      parent.appendChild(b);
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  });
}

function renderRich(bubble, text) {
  text.split("\n").forEach(function (line) {
    var div = document.createElement("div");
    var h = line.match(/^#{1,6}\s+(.*)$/);
    var li = line.match(/^\s*[-*•]\s+(.*)$/);
    if (h) {
      div.style.fontWeight = "650"; div.style.marginTop = "10px";
      addInline(div, h[1]);
    } else if (li) {
      div.style.paddingLeft = "14px"; div.style.textIndent = "-12px";
      div.appendChild(document.createTextNode("• "));
      addInline(div, li[1]);
    } else if (!line.trim()) {
      div.style.height = "8px";
    } else {
      addInline(div, line);
    }
    bubble.appendChild(div);
  });
}

function addMessage(who, text, buttons, rich) {
  var row = el("div", "chat-row " + who);
  var bubble = el("div", "chat-bubble");
  if (rich) {
    bubble.style.maxWidth = "92%";
    renderRich(bubble, text);
  } else {
    text.split("\n").forEach(function (line, i) {
      if (i > 0) bubble.appendChild(document.createElement("br"));
      bubble.appendChild(document.createTextNode(line));
    });
  }
  if (buttons && buttons.length) {
    var group = el("div", "chat-buttons");
    buttons.forEach(function (b) {
      var btn = el("button", "chat-choice", b.label);
      btn.onclick = function () {
        // buttons in older messages stop working so the chat stays in order
        group.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        btn.classList.add("picked");
        if (b.say !== false) addMessage("user", b.label);
        b.action();
      };
      group.appendChild(btn);
    });
    bubble.appendChild(group);
  }
  row.appendChild(bubble);
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function bot(text, buttons, rich) { addMessage("bot", text, buttons, rich); }

// ---------- Menus ----------

function mainMenu(intro) {
  chatState.quiz = null;
  chatState.revise = null;
  bot(intro || "What would you like to do?", [
    { label: "Quiz me", action: function () { pickSubject("quiz"); } },
    { label: "Revise a chapter", action: function () { pickSubject("revise"); } },
    { label: "Show syllabus", action: function () { pickSubject("syllabus"); } },
    { label: "Ask a doubt", action: function () {
      bot("Type your doubt in the box below, for example: \"Who wrote The Proposal?\" or \"what is the HCF of two numbers\". " +
        (chatAiOn() ? "I will explain it for you." : "I will look for it in your question bank."));
    } }
  ]);
}

function pickSubject(purpose) {
  var buttons = subjectNames().map(function (s) {
    return { label: s, action: function () { afterSubject(purpose, s); } };
  });
  bot("Which subject?", buttons);
}

function afterSubject(purpose, subject) {
  if (purpose === "syllabus") return showSyllabus(subject);
  var buttons = chaptersOf(subject).map(function (pick) {
    return { label: pick.chapter, action: function () { startPurpose(purpose, subject, [pick]); } };
  });
  if (purpose === "quiz") {
    buttons.unshift({ label: "Whole subject (mixed)", action: function () { startPurpose(purpose, subject, chaptersOf(subject)); } });
  }
  bot("Which chapter of " + subject + "?", buttons);
}

function startPurpose(purpose, subject, picks) {
  var label = picks.length === 1 ? picks[0].chapter : subject;
  if (purpose === "quiz") startChatQuiz(label, picks);
  else startRevise(label, picks);
}

function showSyllabus(subject) {
  var syllabus = getSyllabus(student.board, student.grade);
  var data = syllabus && syllabus.subjects.filter(function (s) { return s.name === subject; })[0];
  if (!data) { bot("I could not find the syllabus for " + subject + "."); return mainMenu(); }
  var lines = [subject + " - " + student.board + " Class " + student.grade];
  data.units.forEach(function (u) {
    lines.push("");
    lines.push(u.name);
    u.chapters.forEach(function (c) { lines.push("  • " + c); });
  });
  bot(lines.join("\n"), [
    { label: "Quiz me on " + subject, say: false, action: function () { afterSubject("quiz", subject); } },
    { label: "Revise " + subject, say: false, action: function () { afterSubject("revise", subject); } },
    { label: "Main menu", say: false, action: function () { mainMenu(); } }
  ]);
}

// ---------- Quiz me ----------

function startChatQuiz(label, picks) {
  var items = collectQuestions(picks).slice(0, QUIZ_LENGTH);
  chatState.revise = null;
  chatState.quiz = { label: label, picks: picks, items: items, index: 0, score: 0, missed: [], open: false };
  bot("Let's go! " + items.length + " questions on " + label + ". Click an option or type A, B, C or D.");
  askNext();
}

function askNext() {
  var quiz = chatState.quiz;
  if (quiz.index >= quiz.items.length) return finishChatQuiz();
  var q = quiz.items[quiz.index];
  var letters = ["A", "B", "C", "D", "E"];
  var text = "Question " + (quiz.index + 1) + " of " + quiz.items.length + "\n" + q.text;
  var buttons = q.options.map(function (opt, i) {
    return { label: letters[i] + ". " + opt, say: false, action: function () { answerChatQuiz(i); } };
  });
  quiz.open = true;
  bot(text, buttons);
}

function answerChatQuiz(i) {
  var quiz = chatState.quiz;
  if (!quiz || !quiz.open) return;
  quiz.open = false;
  var q = quiz.items[quiz.index];
  var chosen = q.options[i];
  var reply;
  if (chosen === q.correct) {
    quiz.score++;
    reply = "Correct!";
  } else {
    quiz.missed.push(q);
    reply = "Not quite. The correct answer is: " + q.correct;
  }
  quiz.index++;
  var last = quiz.index >= quiz.items.length;
  bot(reply, [
    { label: last ? "See my score" : "Next question", say: false, action: askNext },
    { label: "Stop quiz", say: false, action: finishChatQuiz }
  ]);
}

function finishChatQuiz() {
  var quiz = chatState.quiz;
  if (!quiz) return;
  var done = quiz.index;
  chatState.quiz = null;
  if (done === 0) return mainMenu("Quiz stopped. What next?");
  var pct = Math.round(quiz.score * 100 / done);
  var msg = "You scored " + quiz.score + " out of " + done + " (" + pct + "%) on " + quiz.label + ".\n";
  msg += pct >= 80 ? "Great work!" : pct >= 50 ? "Good effort - a little more revision will help." : "Keep going - revising the chapter first will help.";
  if (quiz.missed.length) {
    msg += "\n\nQuestions to review:";
    quiz.missed.forEach(function (q) { msg += "\n• " + q.text + "\n   Answer: " + q.correct; });
  }
  bot(msg, [
    { label: "Another quiz on " + quiz.label, say: false, action: function () { startChatQuiz(quiz.label, quiz.picks); } },
    { label: "Revise this", say: false, action: function () { startRevise(quiz.label, quiz.picks); } },
    { label: "Main menu", say: false, action: function () { mainMenu(); } }
  ]);
}

// ---------- Revise ----------

function startRevise(label, picks) {
  var items = [];
  picks.forEach(function (p) {
    questionBank[p.subject][p.chapter].forEach(function (item) { items.push({ q: item[0], a: item[1] }); });
  });
  chatState.quiz = null;
  chatState.revise = { label: label, picks: picks, items: items, pos: 0 };
  bot("Revising " + label + ". Each point below is a question with its answer - read it, cover the answer and test yourself.");
  showRevisePage();
}

function showRevisePage() {
  var r = chatState.revise;
  var page = r.items.slice(r.pos, r.pos + REVISE_PAGE);
  var lines = [];
  page.forEach(function (it, i) { lines.push((r.pos + i + 1) + ". " + it.q + "\n    → " + it.a); });
  r.pos += page.length;
  var buttons = [];
  if (r.pos < r.items.length) {
    buttons.push({ label: "Show " + Math.min(REVISE_PAGE, r.items.length - r.pos) + " more (" + (r.items.length - r.pos) + " left)", say: false, action: showRevisePage });
  }
  buttons.push({ label: "Quiz me on this", say: false, action: function () { startChatQuiz(r.label, r.picks); } });
  buttons.push({ label: "Main menu", say: false, action: function () { mainMenu(); } });
  if (r.pos >= r.items.length) lines.push("\nThat is everything for " + r.label + "!");
  bot(lines.join("\n"), buttons);
}

// ---------- Ask a doubt (search the question bank) ----------

function words(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) {
    return w.length >= 3 && STOP_WORDS.indexOf(w) === -1;
  });
}

function searchBank(text) {
  var terms = words(text);
  if (terms.length === 0) return [];
  var results = [];
  subjectNames().forEach(function (subject) {
    chaptersOf(subject).forEach(function (pick) {
      questionBank[subject][pick.chapter].forEach(function (item) {
        var haystack = " " + words(item[0] + " " + item[1]).join(" ") + " ";
        var score = 0;
        terms.forEach(function (t) { if (haystack.indexOf(" " + t) !== -1) score++; });
        if (score > 0 && score >= Math.min(2, terms.length)) {
          results.push({ score: score, subject: subject, chapter: pick.chapter, q: item[0], a: item[1] });
        }
      });
    });
  });
  results.sort(function (a, b) { return b.score - a.score; });
  return results.slice(0, 3);
}

function chatAiOn() { return APP_CONFIG.aiChatEnabled && api.mode === "supabase"; }

// Remember the last few messages so the AI can follow the conversation
function remember(role, text) {
  chatState.history.push({ role: role, text: text });
  if (chatState.history.length > 10) chatState.history.shift();
}

// The AI is told to use plain text, but remove stray markdown marks just in case
function tidyAiText(t) {
  return t.replace(/\*\*/g, "").replace(/^#{1,6}\s*/gm, "").replace(/^\s*\*\s+/gm, "- ");
}

// The student's own syllabus as short text, so the AI knows what they study (built from the app's syllabus data, nothing typed in by hand)
function syllabusText() {
  var data = getSyllabus(student.board, student.grade);
  if (!data) return "";
  return data.subjects.map(function (s) {
    var chapters = [];
    s.units.forEach(function (u) { chapters = chapters.concat(u.chapters); });
    return s.name + ": " + chapters.join("; ");
  }).join("\n");
}

// With AI on, only clear commands open the menus. Everything else (even a bare chapter name) goes to the AI.
function isMenuCommand(lower) {
  return /^(quiz|revise|revision|syllabus|show syllabus|show the syllabus|chapters|test me)\b/.test(lower) || /\b(quiz me|test me)\b/.test(lower);
}

var aiBusy = false;
async function askAi(text) {
  if (aiBusy) return bot("Please wait, I am still answering your last question.");
  aiBusy = true;
  remember("user", text);
  var wait = addThinking();
  try {
    var answer = (await api.aiChat(chatState.history.slice(), { board: student.board, grade: student.grade, syllabus: syllabusText() }));
    wait.remove();
    remember("bot", answer);
    bot(answer, [
      { label: "Quiz me on this", say: false, action: function () { pickSubject("quiz"); } },
      { label: "Main menu", say: false, action: function () { mainMenu(); } }
    ], true);
  } catch (e) {
    wait.remove();
    chatState.history.pop();
    bot(e.message + "\n\nHere is what I can find in your question bank instead:");
    answerDoubt(text, true);
  } finally {
    aiBusy = false;
  }
}

function addThinking() {
  var row = el("div", "chat-row bot");
  row.appendChild(el("div", "chat-bubble", "Thinking..."));
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

function answerDoubt(text, noAi) {
  if (chatAiOn() && !noAi) return askAi(text);
  var found = searchBank(text);
  if (found.length === 0) {
    bot("I could not find that in your question bank. Try other keywords (for example the chapter or a name), " +
      "or pick a chapter and revise it.", [
      { label: "Revise a chapter", say: false, action: function () { pickSubject("revise"); } },
      { label: "Main menu", say: false, action: function () { mainMenu(); } }
    ]);
    return;
  }
  var lines = ["Here is what I found:"];
  found.forEach(function (f) {
    lines.push("");
    lines.push(f.q);
    lines.push("→ " + f.a);
    lines.push("(" + f.subject + " - " + f.chapter + ")");
  });
  bot(lines.join("\n"), [
    { label: "Revise " + found[0].chapter, say: false, action: function () { startRevise(found[0].chapter, [{ subject: found[0].subject, chapter: found[0].chapter }]); } },
    { label: "Quiz me on " + found[0].chapter, say: false, action: function () { startChatQuiz(found[0].chapter, [{ subject: found[0].subject, chapter: found[0].chapter }]); } }
  ]);
}

// ---------- Understanding typed text ----------

var SUBJECT_ALIASES = { maths: "Mathematics", math: "Mathematics", mathematics: "Mathematics", science: "Science",
  english: "English", sst: "Social Science", social: "Social Science", "social science": "Social Science" };

function findSubject(lower) {
  var keys = Object.keys(SUBJECT_ALIASES).sort(function (a, b) { return b.length - a.length; });
  for (var i = 0; i < keys.length; i++) {
    if (new RegExp("\\b" + keys[i] + "\\b").test(lower) && questionBank[SUBJECT_ALIASES[keys[i]]]) return SUBJECT_ALIASES[keys[i]];
  }
  return null;
}

function findChapter(lower) {
  var best = null;
  subjectNames().forEach(function (s) {
    chaptersOf(s).forEach(function (pick) {
      var name = pick.chapter.toLowerCase();
      if (lower.indexOf(name) !== -1 && (!best || name.length > best.chapter.length)) best = pick;
    });
  });
  return best;
}

// The one place that decides how the bot answers. Swap this for a server call later.
function handleText(text) {
  var lower = text.toLowerCase().trim();

  // answering a quiz question by typing a letter or number
  var quiz = chatState.quiz;
  if (quiz && quiz.open) {
    var m = lower.match(/^([a-e]|[1-5])[.)]?$/);
    if (m) {
      var i = isNaN(m[1]) ? m[1].charCodeAt(0) - 97 : parseInt(m[1], 10) - 1;
      if (i < quiz.items[quiz.index].options.length) return answerChatQuiz(i);
    }
    if (/^(stop|quit|exit)/.test(lower)) return finishChatQuiz();
    bot("Please click an option or type A, B, C or D. (Type \"stop\" to end the quiz.)");
    return;
  }

  if (/^(hi|hello|hey|hii|namaste)\b/.test(lower)) return mainMenu("Hello " + student.name + "! How can I help you study today?");
  if (/^(menu|help|start|main menu)$/.test(lower)) return mainMenu();
  if (/^(thanks|thank you|ok thanks)/.test(lower)) return bot("You're welcome! Keep learning — you're doing great.");

  if (chatAiOn() && !isMenuCommand(lower)) return askAi(text);

  var wantsQuiz = /\b(quiz|test me|test)\b/.test(lower);
  var wantsRevise = /\b(revise|revision|notes|study|learn)\b/.test(lower);
  var wantsSyllabus = /\b(syllabus|chapters|topics)\b/.test(lower);
  var chapter = findChapter(lower);
  var subject = chapter ? chapter.subject : findSubject(lower);

  if (wantsQuiz || wantsRevise || wantsSyllabus) {
    var purpose = wantsQuiz ? "quiz" : wantsRevise ? "revise" : "syllabus";
    if (chapter && purpose !== "syllabus") return startPurpose(purpose, chapter.subject, [chapter]);
    if (subject) return afterSubject(purpose, subject);
    return pickSubject(purpose);
  }
  var extra = chapter ? words(lower).filter(function (w) { return words(chapter.chapter).indexOf(w) === -1; }) : [];
  if (chapter && extra.length === 0) {
    return bot("Do you want to revise or take a quiz on " + chapter.chapter + "?", [
      { label: "Revise it", action: function () { startRevise(chapter.chapter, [chapter]); } },
      { label: "Quiz me", action: function () { startChatQuiz(chapter.chapter, [chapter]); } }
    ]);
  }
  answerDoubt(text);
}

// ---------- Building the page ----------

function buildChatbot() {
  chatBox.innerHTML = "";
  var card = el("div", "subject-card chat-card");

  var top = el("div", "chat-top");
  top.appendChild(el("span", "chat-title", "Study Buddy"));
  var clear = el("button", "quiz-btn secondary", "Clear chat");
  clear.onclick = function () { chatLog.innerHTML = ""; chatState = { quiz: null, revise: null, history: [] }; welcome(); };
  top.appendChild(clear);
  card.appendChild(top);

  chatLog = el("div", "chat-log");
  card.appendChild(chatLog);

  var form = el("div", "chat-form");
  chatInput = document.createElement("input");
  chatInput.type = "text";
  chatInput.placeholder = "Ask a doubt, or type \"quiz me on Triangles\"...";
  chatInput.className = "chat-input";
  var send = el("button", "quiz-btn", "Send");
  send.type = "button";
  form.appendChild(chatInput);
  form.appendChild(send);
  function sendMessage() {
    var text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = "";
    addMessage("user", text);
    handleText(text);
  }
  send.onclick = sendMessage;
  chatInput.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); sendMessage(); } };
  card.appendChild(form);

  card.appendChild(el("div", "chat-note",
    (chatAiOn() ? "Study Buddy uses AI and can answer most study questions, but it can make mistakes. Always check important answers with your teacher or textbook."
      : "This helper answers from your syllabus and question bank. It is not a full AI yet, so always check important answers with your teacher or textbook.")));
  chatBox.appendChild(card);
  welcome();
}

function welcome() {
  mainMenu("Hi " + student.name + "! I'm your study buddy for " + student.board + " Class " + student.grade +
    ". I can quiz you, help you revise chapters, show your syllabus, or answer any doubt - just type it.");
}

    chatInput.value = "";
    addMessage("user", text);
    handleText(text);
  }
  send.onclick = sendMessage;
  chatInput.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); sendMessage(); } };
  card.appendChild(form);

  card.appendChild(el("div", "chat-note",
    (chatAiOn() ? "Study Buddy uses AI and can answer most study questions, but it can make mistakes. Always check important answers with your teacher or textbook."
      : "This helper answers from your syllabus and question bank. It is not a full AI yet, so always check important answers with your teacher or textbook.")));
  chatBox.appendChild(card);
  welcome();
}

function welcome() {
  mainMenu("Hi " + student.name + "! I'm your study buddy for " + student.board + " Class " + student.grade +
    ". I can quiz you, help you revise chapters, show your syllabus, or answer any doubt - just type it.");
}
