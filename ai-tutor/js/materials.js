// Study Materials: upload PDFs / text files, then summarise, make quizzes and flashcards,
// search inside, compress, or extract pages. All settings come from APP_CONFIG (js/config.js).
// Saving goes through api.js, so it works in demo mode and with Supabase.
// IMPORTANT: material text is user content, so it is only ever shown with textContent (never innerHTML).

var matBox = document.getElementById("materialsContent");
var mat = { list: [], current: null, pages: [], file: null, pending: null };
var loadedScripts = {};

// ---------- Loading the PDF libraries only when needed ----------

function loadScript(src) {
  if (loadedScripts[src]) return loadedScripts[src];
  loadedScripts[src] = new Promise(function (resolve, reject) {
    var s = document.createElement("script");
    if (window.__vendorData && window.__vendorData[src]) {          // single-file preview build
      s.text = atob(window.__vendorData[src]);
      document.head.appendChild(s);
      return resolve();
    }
    s.src = src;
    s.onload = resolve;
    s.onerror = function () { delete loadedScripts[src]; reject(new Error("Could not load a PDF tool. Check your internet connection and try again.")); };
    document.head.appendChild(s);
  });
  return loadedScripts[src];
}

async function ensurePdfJs() {
  await loadScript("js/vendor/pdf.min.js");
  // Opened by double-clicking the file (or the single-file preview): the worker must run on the main thread
  if (location.protocol === "file:" || window.__vendorData) await loadScript("js/vendor/pdf.worker.min.js");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js";
}
async function ensurePdfLib() { await loadScript("js/vendor/pdf-lib.min.js"); }

// ---------- Small helpers ----------

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(0) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}
function fmtDate(iso) { return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
function extOf(name) { return (name.split(".").pop() || "").toLowerCase(); }
function isPdf(m) { return extOf(m.fileName || "") === "pdf"; }
function aiOn() { return APP_CONFIG.aiEnabled && api.mode === "supabase"; }

function note(kind) { var d = el("div", "quiz-message" + (kind === "ok" ? " ok" : "")); return d; }
function say(box, text, kind) { box.className = "quiz-message" + (kind === "ok" ? " ok" : ""); box.textContent = text; }

function selectOf(options, labelFn) {
  var s = document.createElement("select");
  s.className = "mat-select";
  options.forEach(function (o) { var op = document.createElement("option"); op.value = o; op.textContent = labelFn ? labelFn(o) : o; s.appendChild(op); });
  return s;
}

function download(blobOrBytes, name, type) {
  var blob = blobOrBytes instanceof Blob ? blobOrBytes : new Blob([blobOrBytes], { type: type });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
}

// Shows text with search words highlighted (safe: uses text nodes, not HTML)
function highlighted(text, words) {
  var span = el("span");
  if (!words || !words.length) { span.textContent = text; return span; }
  var re = new RegExp("(" + words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "ig");
  text.split(re).forEach(function (part, i) {
    if (i % 2 === 1) { var m = el("mark", null, part); span.appendChild(m); } else span.appendChild(document.createTextNode(part));
  });
  return span;
}

// ---------- Library page ----------

async function renderMaterials() {
  mat.current = null;
  matBox.innerHTML = "";
  matBox.appendChild(buildUploadCard());
  var listCard = el("div", "subject-card");
  matBox.appendChild(listCard);
  listCard.appendChild(el("p", "stat-label", "Loading your materials..."));
  try {
    mat.list = await api.listMaterials(student.id);
  } catch (e) {
    listCard.innerHTML = "";
    listCard.appendChild(el("p", "quiz-message", "Could not load your materials: " + e.message));
    return;
  }
  drawList(listCard);
}

function buildUploadCard() {
  var card = el("div", "subject-card");
  card.appendChild(el("h3", null, "Add study material"));
  card.appendChild(el("p", "stat-label",
    "PDF, TXT or MD files up to " + APP_CONFIG.maxUploadMB + " MB. Files are private to your account."));

  var zone = el("label", "dropzone");
  var zoneText = el("span", null, "Drop a file here, or click to choose one");
  var input = document.createElement("input");
  input.type = "file";
  input.accept = APP_CONFIG.allowedExtensions.map(function (e) { return "." + e; }).join(",");
  zone.appendChild(zoneText); zone.appendChild(input);
  card.appendChild(zone);

  var form = el("div", "mat-form hidden");
  var title = document.createElement("input");
  title.type = "text"; title.className = "mat-input"; title.placeholder = "Title"; title.maxLength = 200;
  var subjects = (student.subjects || []).concat(["Other"]);
  var subject = selectOf(subjects);
  var add = el("button", "quiz-btn", "Add to my materials");
  form.appendChild(title); form.appendChild(subject); form.appendChild(add);
  card.appendChild(form);
  var status = note();
  card.appendChild(status);

  function choose(file) {
    if (!file) return;
    var ext = extOf(file.name);
    if (APP_CONFIG.allowedExtensions.indexOf(ext) < 0) return say(status, "That file type is not supported. Please use: " + APP_CONFIG.allowedExtensions.join(", ").toUpperCase() + ".");
    if (file.size > APP_CONFIG.maxUploadMB * 1048576) return say(status, "That file is " + fmtSize(file.size) + ". The limit is " + APP_CONFIG.maxUploadMB + " MB. Try compressing it first.");
    mat.pending = file;
    zoneText.textContent = file.name + " (" + fmtSize(file.size) + ")";
    title.value = file.name.replace(/\.[^.]+$/, "");
    form.classList.remove("hidden");
    say(status, "");
  }
  input.onchange = function () { choose(input.files[0]); };
  zone.ondragover = function (e) { e.preventDefault(); zone.classList.add("over"); };
  zone.ondragleave = function () { zone.classList.remove("over"); };
  zone.ondrop = function (e) { e.preventDefault(); zone.classList.remove("over"); choose(e.dataTransfer.files[0]); };

  add.onclick = async function () {
    if (!mat.pending) return;
    if (mat.list.length >= APP_CONFIG.maxMaterialsPerStudent) return say(status, "You have reached the limit of " + APP_CONFIG.maxMaterialsPerStudent + " materials. Delete one to add another.");
    var name = title.value.trim();
    if (!name) return say(status, "Please type a title.");
    add.disabled = true;
    try {
      var info = await readAndSave(mat.pending, name, subject.value, function (t) { say(status, t, "ok"); });
      mat.pending = null;
      await renderMaterials();
      var s2 = matBox.querySelector(".quiz-message");
      if (s2) say(s2, info.scanned ? "Added. This file has little or no selectable text (it may be a scan), so summary, quiz and search will not work. Compress and Extract pages will." : "Added \"" + name + "\".", info.scanned ? "" : "ok");
    } catch (e) {
      say(status, e.message);
    } finally {
      add.disabled = false;
    }
  };
  return card;
}

// Reads the text out of the file, then saves everything through api.js
async function readAndSave(file, title, subject, progress) {
  var pages = [], ext = extOf(file.name);
  if (ext === "pdf") {
    progress("Opening PDF...");
    await ensurePdfJs();
    var doc;
    try { doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
    catch (e) { throw new Error("This PDF could not be opened. It may be damaged or password-protected."); }
    for (var i = 1; i <= doc.numPages; i++) {
      progress("Reading page " + i + " of " + doc.numPages + "...");
      var content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map(function (it) { return it.str + (it.hasEOL ? "\n" : " "); }).join("").replace(/[ \t]+/g, " "));
    }
  } else {
    pages = [await file.text()];
  }
  var text = pages.join("\f");
  if (text.length > APP_CONFIG.maxStoredTextChars) text = text.slice(0, APP_CONFIG.maxStoredTextChars);
  var words = TextTools.countWords(text);
  progress("Saving...");
  await api.saveMaterial(student.id, {
    title: title, subject: subject, file: file, fileName: file.name, mime: file.type || "", pages: pages.length, words: words, text: text
  });
  return { scanned: words < pages.length * 20 };
}

function drawList(card) {
  card.innerHTML = "";
  card.appendChild(el("h3", null, "My materials (" + mat.list.length + " of " + APP_CONFIG.maxMaterialsPerStudent + ")"));
  if (!mat.list.length) {
    card.appendChild(el("p", "stat-label", "Nothing here yet. Add your first file above."));
    return;
  }
  mat.list.forEach(function (m) {
    var row = el("div", "mat-row");
    var info = el("div", "mat-info");
    info.appendChild(el("div", "mat-title", m.title));
    var meta = el("div", "stat-label", [m.subject, m.pages + (m.pages === 1 ? " page" : " pages"), m.words + " words", fmtSize(m.size), fmtDate(m.createdAt)].join(" - "));
    info.appendChild(meta);
    row.appendChild(info);
    var open = el("button", "quiz-btn small", "Open");
    open.onclick = function () { openMaterial(m); };
    var del = el("button", "quiz-btn small secondary", "Delete");
    del.onclick = async function () {
      if (!confirm("Delete \"" + m.title + "\"? This cannot be undone.")) return;
      del.disabled = true;
      try { await api.deleteMaterial(m.id); await renderMaterials(); } catch (e) { alert(e.message); del.disabled = false; }
    };
    row.appendChild(open); row.appendChild(del);
    card.appendChild(row);
  });
}

// ---------- One material ----------

async function openMaterial(m) {
  matBox.innerHTML = "";
  matBox.appendChild(el("p", "stat-label", "Opening..."));
  try {
    var text = await api.getMaterialText(m.id);
    mat.current = m; mat.pages = text.split("\f"); mat.file = undefined;
  } catch (e) {
    matBox.innerHTML = "";
    matBox.appendChild(el("p", "quiz-message", "Could not open this material: " + e.message));
    var back = el("button", "quiz-btn secondary", "Back"); back.onclick = renderMaterials; matBox.appendChild(back);
    return;
  }
  drawMaterial();
}

function drawMaterial() {
  var m = mat.current;
  matBox.innerHTML = "";
  var top = el("div", "ptop");
  var back = el("button", "quiz-btn secondary", "Back to my materials");
  back.onclick = renderMaterials;
  top.appendChild(back);
  matBox.appendChild(top);

  var head = el("div", "subject-card");
  head.appendChild(el("h3", null, m.title));
  var minutes = Math.max(1, Math.round(m.words / APP_CONFIG.readingWordsPerMinute));
  head.appendChild(el("p", "stat-label", [m.subject, m.pages + (m.pages === 1 ? " page" : " pages"), m.words + " words", "about " + minutes + " min read"].join(" - ")));
  matBox.appendChild(head);

  var tabs = el("div", "section-tabs");
  var panel = el("div");
  var defs = [["summary", "Summary", tabSummary], ["terms", "Key terms", tabTerms], ["flash", "Flashcards", tabFlash],
              ["quiz", "Quiz", tabQuiz], ["search", "Search & ask", tabSearch], ["tools", "PDF & files", tabTools]];
  defs.forEach(function (d) {
    var b = el("button", "section-tab", d[1]);
    b.onclick = function () {
      Array.prototype.forEach.call(tabs.children, function (x) { x.classList.toggle("active", x === b); });
      panel.innerHTML = "";
      var card = el("div", "subject-card");
      panel.appendChild(card);
      d[2](card);
    };
    tabs.appendChild(b);
  });
  matBox.appendChild(tabs);
  matBox.appendChild(panel);
  tabs.firstChild.click();
}

function needText(card) {
  if (mat.current.words >= mat.current.pages * 20) return false;
  card.appendChild(el("p", "quiz-message", "This file has almost no selectable text (it may be a scan). This tool needs text. Try the PDF & files tab."));
  return true;
}

function aiNote(card) {
  if (aiOn()) return;
  card.appendChild(el("p", "stat-label",
    APP_CONFIG.aiEnabled ? "AI versions are not available in demo mode." : "AI versions of these tools are switched off for now."));
}

// ----- Summary -----
function tabSummary(card) {
  card.appendChild(el("h3", null, "Summary"));
  if (needText(card)) return;
  var bar = el("div", "mat-form");
  var length = selectOf(Object.keys(APP_CONFIG.summaryLengths));
  var quick = el("button", "quiz-btn", "Quick summary");
  bar.appendChild(length); bar.appendChild(quick);
  var ai = null;
  if (aiOn()) { ai = el("button", "quiz-btn secondary", "AI summary"); bar.appendChild(ai); }
  card.appendChild(bar);
  card.appendChild(el("p", "stat-label", "Quick summary picks the most important sentences from your file. It works instantly and needs no AI."));
  aiNote(card);
  var out = el("div"), msg = note();
  card.appendChild(msg); card.appendChild(out);

  function listen(text) {
    var row = el("div", "mat-form");
    var copy = el("button", "quiz-btn small secondary", "Copy");
    copy.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(text); };
    row.appendChild(copy);
    if ("speechSynthesis" in window) {
      var play = el("button", "quiz-btn small secondary", "Read aloud");
      var playing = false;
      play.onclick = function () {
        if (playing) { speechSynthesis.cancel(); playing = false; play.textContent = "Read aloud"; return; }
        var u = new SpeechSynthesisUtterance(text);
        u.onend = function () { playing = false; play.textContent = "Read aloud"; };
        playing = true; play.textContent = "Stop"; speechSynthesis.speak(u);
      };
      row.appendChild(play);
    }
    out.appendChild(row);
  }

  quick.onclick = function () {
    out.innerHTML = ""; say(msg, "");
    var items = TextTools.summary(mat.pages, APP_CONFIG.summaryLengths[length.value]);
    if (!items.length) return say(msg, "Not enough text to summarise.");
    var ul = el("ul");
    items.forEach(function (s) { var li = el("li", null, s.text + " "); li.appendChild(el("span", "page-tag", "p." + s.page)); ul.appendChild(li); });
    out.appendChild(ul);
    listen(items.map(function (s) { return s.text; }).join(" "));
  };
  if (ai) ai.onclick = async function () {
    out.innerHTML = ""; say(msg, "Asking AI...", "ok"); ai.disabled = true;
    try {
      var r = await api.aiTask(mat.current.id, "summary", { length: length.value.toLowerCase() });
      say(msg, "");
      aiText(out, r.text);
      listen(r.text);
    } catch (e) { say(msg, e.message); } finally { ai.disabled = false; }
  };
}

// Shows AI text line by line (bullets stay as lines). Plain text only.
function aiText(box, text) {
  var wrap = el("div", "ai-text");
  String(text).split("\n").forEach(function (line) { if (line.trim()) wrap.appendChild(el("p", null, line.replace(/^[#*\s]+/, function (m) { return m.indexOf("-") >= 0 ? m : ""; }))); });
  box.appendChild(wrap);
}

// ----- Key terms -----
function tabTerms(card) {
  card.appendChild(el("h3", null, "Key terms"));
  if (needText(card)) return;
  var terms = TextTools.keyTerms(mat.pages, APP_CONFIG.keyTermCount);
  if (!terms.length) return card.appendChild(el("p", "stat-label", "Not enough text to find key terms."));
  card.appendChild(el("p", "stat-label", "Words and phrases that appear most often. The number shows how many times."));
  var wrap = el("div", "chips");
  terms.forEach(function (t) {
    var c = el("button", "chip", t.term + " (" + t.count + ")");
    c.title = "Find this in the document";
    c.onclick = function () { mat.searchPrefill = t.term; document.querySelectorAll("#materialsContent .section-tab")[4].click(); };
    wrap.appendChild(c);
  });
  card.appendChild(wrap);
}

// ----- Flashcards -----
function tabFlash(card) {
  card.appendChild(el("h3", null, "Flashcards"));
  if (needText(card)) return;
  var bar = el("div", "mat-form");
  var size = selectOf(APP_CONFIG.flashcardSizes, function (n) { return n + " cards"; });
  var go = el("button", "quiz-btn", "Make flashcards");
  bar.appendChild(size); bar.appendChild(go);
  card.appendChild(bar);
  card.appendChild(el("p", "stat-label", "Each card shows a key term. Tap it to see the sentence from your file that explains it."));
  var area = el("div"), msg = note();
  card.appendChild(msg); card.appendChild(area);
  go.onclick = function () {
    var cards = TextTools.flashcards(mat.pages, parseInt(size.value, 10));
    area.innerHTML = "";
    if (!cards.length) return say(msg, "Not enough text to make flashcards.");
    say(msg, "");
    cards = cards.slice();
    var i = 0, flipped = false;
    var face = el("button", "flashcard"), count = el("div", "stat-label");
    function show() {
      face.innerHTML = "";
      var c = cards[i];
      face.appendChild(el("div", flipped ? "fc-back" : "fc-front", flipped ? c.back : c.front));
      if (flipped) face.appendChild(el("div", "page-tag", "p." + c.page));
      count.textContent = "Card " + (i + 1) + " of " + cards.length + (flipped ? "" : " - tap the card to flip");
    }
    face.onclick = function () { flipped = !flipped; show(); };
    var nav = el("div", "mat-form");
    var prev = el("button", "quiz-btn secondary", "Previous"), next = el("button", "quiz-btn secondary", "Next"), shuf = el("button", "quiz-btn secondary", "Shuffle");
    prev.onclick = function () { i = (i - 1 + cards.length) % cards.length; flipped = false; show(); };
    next.onclick = function () { i = (i + 1) % cards.length; flipped = false; show(); };
    shuf.onclick = function () { cards.sort(function () { return Math.random() - 0.5; }); i = 0; flipped = false; show(); };
    nav.appendChild(prev); nav.appendChild(next); nav.appendChild(shuf);
    area.appendChild(face); area.appendChild(count); area.appendChild(nav);
    show();
  };
}

// ----- Quiz -----
function tabQuiz(card) {
  card.appendChild(el("h3", null, "Quiz"));
  if (needText(card)) return;
  var bar = el("div", "mat-form");
  var size = selectOf(APP_CONFIG.quizSizes, function (n) { return n + " questions"; });
  var quick = el("button", "quiz-btn", "Quick quiz");
  bar.appendChild(size); bar.appendChild(quick);
  var ai = null, aiSize = null;
  if (aiOn()) {
    aiSize = selectOf(APP_CONFIG.aiQuizSizes, function (n) { return n + " AI questions"; });
    ai = el("button", "quiz-btn secondary", "AI quiz");
    bar.appendChild(aiSize); bar.appendChild(ai);
  }
  card.appendChild(bar);
  card.appendChild(el("p", "stat-label", "Quick quiz turns sentences from your file into fill-in-the-blank questions. They are simple by design. Your parent can see your score in their portal."));
  aiNote(card);
  var area = el("div"), msg = note();
  card.appendChild(msg); card.appendChild(area);

  quick.onclick = function () {
    var qs = TextTools.quiz(mat.pages, parseInt(size.value, 10));
    if (qs.length < 3) return say(msg, "This file does not have enough repeated key terms to make a good quiz. Try a longer file" + (aiOn() ? " or the AI quiz." : "."));
    say(msg, qs.length < parseInt(size.value, 10) ? "Only " + qs.length + " good questions could be made from this file." : "", "ok");
    runQuiz(area, qs);
  };
  if (ai) ai.onclick = async function () {
    say(msg, "Asking AI to write your quiz...", "ok"); ai.disabled = true;
    try {
      var r = await api.aiTask(mat.current.id, "quiz", { count: parseInt(aiSize.value, 10) });
      var qs = (r.questions || []).filter(function (q) {
        return q && typeof q.text === "string" && Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 6 && q.correct >= 0 && q.correct < q.options.length;
      });
      if (qs.length < 1) throw new Error("The AI did not return a usable quiz. Please try again.");
      say(msg, "");
      runQuiz(area, qs);
    } catch (e) { say(msg, e.message); } finally { ai.disabled = false; }
  };
}

// Plays a list of {text, options[], correct, explanation} one question at a time
function runQuiz(area, questions) {
  area.innerHTML = "";
  var i = 0, score = 0, wrong = [];
  var box = el("div", "mat-quiz");
  area.appendChild(box);
  function ask() {
    box.innerHTML = "";
    var q = questions[i], answered = false;
    box.appendChild(el("div", "quiz-progress", "Question " + (i + 1) + " of " + questions.length));
    box.appendChild(el("div", "quiz-question", q.text));
    var fb = el("div", "mat-feedback");
    var next = el("button", "quiz-btn hidden", i + 1 < questions.length ? "Next question" : "See result");
    q.options.forEach(function (opt, idx) {
      var b = el("button", "quiz-option", opt);
      b.onclick = function () {
        if (answered) return;
        answered = true;
        var ok = idx === q.correct;
        if (ok) score++; else wrong.push(q);
        b.classList.add(ok ? "opt-correct" : "opt-wrong");
        if (!ok) box.querySelectorAll(".quiz-option")[q.correct].classList.add("opt-correct");
        fb.textContent = (ok ? "Correct. " : "Not quite. ") + (q.explanation || "");
        next.classList.remove("hidden");
      };
      box.appendChild(b);
    });
    box.appendChild(fb); box.appendChild(next);
    next.onclick = function () { i++; if (i < questions.length) ask(); else finish(); };
  }
  function finish() {
    box.innerHTML = "";
    box.appendChild(el("div", "quiz-score", score + " / " + questions.length));
    box.appendChild(el("p", null, score === questions.length ? "Perfect score!" : "Review the ones you missed below."));
    wrong.forEach(function (q) {
      var r = el("div", "review-item wrong");
      r.appendChild(el("div", null, q.text));
      r.appendChild(el("div", "stat-label", "Answer: " + q.options[q.correct] + (q.explanation ? " - " + q.explanation : "")));
      box.appendChild(r);
    });
    var again = el("button", "quiz-btn secondary", "Close");
    again.onclick = function () { area.innerHTML = ""; };
    box.appendChild(again);
    if (window.recordQuiz) {
      recordQuiz("Material quiz - " + mat.current.title, [{ subject: mat.current.subject, chapter: mat.current.title, got: score, count: questions.length }]);
    }
  }
  ask();
}

// ----- Search & ask -----
function tabSearch(card) {
  card.appendChild(el("h3", null, "Search & ask"));
  if (needText(card)) return;
  var bar = el("div", "mat-form");
  var input = document.createElement("input");
  input.type = "text"; input.className = "mat-input"; input.placeholder = "Type a question or some words...";
  var find = el("button", "quiz-btn", "Find in document");
  bar.appendChild(input); bar.appendChild(find);
  var ask = null;
  if (aiOn()) { ask = el("button", "quiz-btn secondary", "Ask AI"); bar.appendChild(ask); }
  card.appendChild(bar);
  aiNote(card);
  var msg = note(), out = el("div");
  card.appendChild(msg); card.appendChild(out);

  function go() {
    out.innerHTML = ""; say(msg, "");
    var hits = TextTools.search(mat.pages, input.value, 6);
    if (!hits.length) return say(msg, "No matching passages found. Try different words.");
    hits.forEach(function (h) {
      var p = el("div", "passage");
      p.appendChild(highlighted(h.text + " ", h.words));
      p.appendChild(el("span", "page-tag", "p." + h.page));
      out.appendChild(p);
    });
  }
  find.onclick = go;
  input.onkeydown = function (e) { if (e.key === "Enter") go(); };
  if (ask) ask.onclick = async function () {
    if (!input.value.trim()) return say(msg, "Please type a question first.");
    out.innerHTML = ""; say(msg, "Asking AI...", "ok"); ask.disabled = true;
    try { var r = await api.aiTask(mat.current.id, "ask", { question: input.value.trim() }); say(msg, ""); aiText(out, r.text); }
    catch (e) { say(msg, e.message); } finally { ask.disabled = false; }
  };
  if (mat.searchPrefill) { input.value = mat.searchPrefill; mat.searchPrefill = ""; go(); }
}

// ----- PDF & files -----
async function originalFile(card, msg) {
  if (mat.file !== undefined && mat.file) return mat.file;
  say(msg, "Getting your file...", "ok");
  try { mat.file = await api.getMaterialFile(mat.current.id); } catch (e) { say(msg, e.message); return null; }
  say(msg, "");
  if (!mat.file) say(msg, "The original file is not available.");
  return mat.file;
}

function tabTools(card) {
  var m = mat.current;
  card.appendChild(el("h3", null, "PDF & files"));
  var msg = note();

  // Downloads
  var dl = el("div", "mat-form");
  var txt = el("button", "quiz-btn secondary", "Download text (.txt)");
  txt.onclick = function () {
    var body = mat.pages.map(function (p, i) { return "--- Page " + (i + 1) + " ---\n" + p.trim(); }).join("\n\n");
    download(new Blob([body], { type: "text/plain" }), m.title.replace(/[^\w.-]+/g, "_") + ".txt");
  };
  var orig = el("button", "quiz-btn secondary", "Download original");
  orig.onclick = async function () { var f = await originalFile(card, msg); if (f) download(f, m.fileName); };
  dl.appendChild(txt); dl.appendChild(orig);
  card.appendChild(dl);

  if (!isPdf(m)) { card.appendChild(msg); return card.appendChild(el("p", "stat-label", "Compress and Extract pages are for PDF files.")); }

  // Compress
  card.appendChild(el("h4", "tool-head", "Compress PDF"));
  card.appendChild(el("p", "stat-label", "Make the file smaller so it is easier to share or upload."));
  var presetBox = el("div", "presets"), chosen = APP_CONFIG.compressPresets[Math.min(1, APP_CONFIG.compressPresets.length - 1)].id;
  APP_CONFIG.compressPresets.forEach(function (p) {
    var lab = el("label", "preset");
    var r = document.createElement("input"); r.type = "radio"; r.name = "preset"; r.checked = p.id === chosen;
    r.onchange = function () { chosen = p.id; };
    var t = el("span"); t.appendChild(el("strong", null, p.label)); t.appendChild(el("div", "stat-label", p.hint));
    lab.appendChild(r); lab.appendChild(t); presetBox.appendChild(lab);
  });
  card.appendChild(presetBox);
  var go = el("button", "quiz-btn", "Compress");
  var result = el("div");
  card.appendChild(go); card.appendChild(result);
  go.onclick = async function () {
    var f = await originalFile(card, msg); if (!f) return;
    var preset = APP_CONFIG.compressPresets.filter(function (p) { return p.id === chosen; })[0];
    go.disabled = true; result.innerHTML = "";
    try {
      var bytes = await compressPdf(f, preset, function (t) { say(msg, t, "ok"); });
      say(msg, "");
      var box = el("div", "compress-result");
      var saved = Math.round((1 - bytes.length / f.size) * 100);
      if (bytes.length >= f.size) {
        box.appendChild(el("p", null, "This file is already as small as this setting can make it (" + fmtSize(f.size) + "). Try a stronger setting."));
      } else {
        box.appendChild(el("p", null, fmtSize(f.size) + " to " + fmtSize(bytes.length) + " (" + saved + "% smaller)"));
        var save = el("button", "quiz-btn", "Download compressed PDF");
        save.onclick = function () { download(bytes, m.title.replace(/[^\w.-]+/g, "_") + "-compressed.pdf", "application/pdf"); };
        box.appendChild(save);
        if (preset.mode === "render") box.appendChild(el("p", "stat-label", "In this version the pages are pictures, so you cannot select the text."));
      }
      result.appendChild(box);
    } catch (e) { say(msg, e.message); } finally { go.disabled = false; }
  };

  // Extract pages
  card.appendChild(el("h4", "tool-head", "Extract pages"));
  card.appendChild(el("p", "stat-label", "Make a new PDF with only some pages. This file has " + m.pages + " pages. Example: 1-3, 5, 8-10"));
  var bar = el("div", "mat-form");
  var range = document.createElement("input"); range.type = "text"; range.className = "mat-input"; range.placeholder = "1-3, 5";
  var ex = el("button", "quiz-btn", "Extract");
  bar.appendChild(range); bar.appendChild(ex);
  card.appendChild(bar);
  ex.onclick = async function () {
    var list = parseRange(range.value, m.pages);
    if (!list) return say(msg, "Please type page numbers between 1 and " + m.pages + ", like 1-3, 5.");
    var f = await originalFile(card, msg); if (!f) return;
    ex.disabled = true;
    try {
      say(msg, "Working...", "ok");
      await ensurePdfLib();
      var src = await PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
      var out = await PDFLib.PDFDocument.create();
      (await out.copyPages(src, list.map(function (n) { return n - 1; }))).forEach(function (p) { out.addPage(p); });
      download(await out.save(), m.title.replace(/[^\w.-]+/g, "_") + "-pages.pdf", "application/pdf");
      say(msg, "Done. " + list.length + " page" + (list.length === 1 ? "" : "s") + " extracted.", "ok");
    } catch (e) { say(msg, "Could not extract pages: " + e.message); } finally { ex.disabled = false; }
  };
  card.appendChild(msg);
}

function parseRange(text, max) {
  var out = [], seen = {};
  var parts = text.split(",").map(function (p) { return p.trim(); }).filter(Boolean);
  if (!parts.length) return null;
  for (var k = 0; k < parts.length; k++) {
    var m = parts[k].match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    var a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
    if (a < 1 || b > max || a > b) return null;
    for (var n = a; n <= b; n++) if (!seen[n]) { seen[n] = true; out.push(n); }
  }
  return out;
}

async function compressPdf(file, preset, progress) {
  await ensurePdfLib();
  var data = new Uint8Array(await file.arrayBuffer());
  if (preset.mode === "resave") {
    progress("Tidying the file...");
    var src = await PDFLib.PDFDocument.load(data, { ignoreEncryption: true });
    return await src.save({ useObjectStreams: true });
  }
  await ensurePdfJs();
  var doc = await pdfjsLib.getDocument({ data: data.slice() }).promise;
  var out = await PDFLib.PDFDocument.create();
  for (var i = 1; i <= doc.numPages; i++) {
    progress("Compressing page " + i + " of " + doc.numPages + "...");
    var page = await doc.getPage(i);
    var base = page.getViewport({ scale: 1 });
    var scale = Math.min(preset.scale, 3000 / Math.max(base.width, base.height));   // keep pictures a sensible size
    var vp = page.getViewport({ scale: scale });
    var canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", preset.quality); });
    var img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
    canvas.width = canvas.height = 0;
  }
  return await out.save();
}
