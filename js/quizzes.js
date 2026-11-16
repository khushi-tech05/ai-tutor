// Quizzes page: By Subject, Full Course, Choose Yourself
// Quizzes that cover more than one subject are split into a section per subject,
// so the student can jump between subjects while answering.

var quizBox = document.getElementById("quizzesContent");
var quizTab = "subject";   // which option is open: "subject", "full" or "custom"
var quizState = null;      // the quiz being taken right now (null = showing the menu)

var FULL_COURSE_OPTIONS = [25, 50, 75, 100];   // questions taken from EACH subject
var FULL_COURSE_DEFAULT = 75;
var SUBJECT_QUIZ_QUESTIONS = 50;               // "full subject" quiz length
var CUSTOM_OPTIONS = [20, 50, 75, 100, 200, 300];
var CUSTOM_MIN = 10;
var CUSTOM_MAX = 500;

// ---------- Helpers ----------

function shuffle(list) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function el(tag, className, text) {
  var e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// The built-in question bank is for CBSE Class 10 only. Students of other boards and classes get no
// ready-made quizzes (yet), instead of being shown the wrong questions.
function bankAvailable() {
  return !!student && boardKey(student.board) === "cbse" && Number(student.grade) === 10;
}

function subjectNames() {
  return bankAvailable() ? Object.keys(questionBank) : [];
}

function chaptersOf(subject) {
  if (!bankAvailable() || !questionBank[subject]) return [];
  return Object.keys(questionBank[subject]).map(function (c) {
    return { subject: subject, chapter: c };
  });
}

function questionCount(picks) {
  var n = 0;
  picks.forEach(function (p) { n += questionBank[p.subject][p.chapter].length; });
  return n;
}

// Turns chosen chapters into a shuffled list of questions (options shuffled too)
function collectQuestions(picks) {
  var out = [];
  picks.forEach(function (p) {
    questionBank[p.subject][p.chapter].forEach(function (item) {
      out.push({
        subject: p.subject,
        chapter: p.chapter,
        text: item[0],
        correct: item[1],
        options: shuffle(item.slice(1))
      });
    });
  });
  return shuffle(out);
}

// Puts questions in subject order (Mathematics, Science, ...) so each subject is one block
function groupBySubject(questions) {
  var out = [];
  subjectNames().forEach(function (s) {
    questions.forEach(function (q) { if (q.subject === s) out.push(q); });
  });
  return out;
}

// config: { counts: {Subject: n} } for an exact number from each subject, { total: n } for n questions overall, { perSubject: n } for n from each subject,
// or {} for every question in the chosen chapters
function buildQuestions(picks, config) {
  var all = collectQuestions(picks);

  if (config.counts) {
    var chosen = [];
    subjectNames().forEach(function (s) {
      var mine = all.filter(function (q) { return q.subject === s; });
      chosen = chosen.concat(mine.slice(0, config.counts[s] || 0));
    });
    return groupBySubject(chosen);
  }
  if (config.perSubject) {
    var kept = [];
    subjectNames().forEach(function (s) {
      var mine = all.filter(function (q) { return q.subject === s; });
      kept = kept.concat(mine.slice(0, config.perSubject));
    });
    return groupBySubject(kept);
  }
  if (config.total && config.total < all.length) {
    all = all.slice(0, config.total);
  }
  return groupBySubject(all);
}

function startQuiz(title, picks, config) {
  var questions = buildQuestions(picks, config);

  // one section per subject: where it starts and ends in the question list
  var sections = [];
  questions.forEach(function (q, i) {
    var last = sections[sections.length - 1];
    if (last && last.subject === q.subject) last.end = i;
    else sections.push({ subject: q.subject, start: i, end: i });
  });

  quizState = {
    title: title,
    picks: picks,
    config: config,
    questions: questions,
    sections: sections,
    index: 0,
    marked: [],          // true for each question marked for review
    answers: [],         // the option picked for each question (undefined = not answered)
    warned: false        // shown the "unanswered questions" warning once
  };
  showQuestion();
}

// ---------- Menu ----------

function showMenu() {
  quizState = null;
  quizBox.innerHTML = "";

  if (!bankAvailable()) {
    quizBox.appendChild(el("p", "syllabus-note",
      "Ready-made quizzes are only available for CBSE Class 10 for now. Your app is set up for " + student.board + " Class " + student.grade +
      ", so you can read your syllabus on the Syllabus page and ask the Chatbot to explain any chapter."));
    return;
  }

  var tabs = el("div", "quiz-tabs");
  [["subject", "By Subject"], ["full", "Full Course"], ["custom", "Choose Yourself"]].forEach(function (t) {
    var b = el("button", "quiz-tab", t[1]);
    if (quizTab === t[0]) b.classList.add("active");
    b.onclick = function () { quizTab = t[0]; showMenu(); };
    tabs.appendChild(b);
  });
  quizBox.appendChild(tabs);

  if (quizTab === "subject") showSubjectTab();
  else if (quizTab === "full") showFullTab();
  else showCustomTab();
}

function showSubjectTab() {
  quizBox.appendChild(el("p", "syllabus-note",
    "Each chapter quiz uses all the questions of that chapter - bigger and harder chapters have more questions (never fewer than 15)."));

  subjectNames().forEach(function (subject) {
    var card = el("div", "subject-card");

    var head = el("div", "quiz-subject-head");
    head.appendChild(el("h3", null, subject));
    var count = Math.min(SUBJECT_QUIZ_QUESTIONS, questionCount(chaptersOf(subject)));
    var all = el("button", "quiz-btn", "Full " + subject + " quiz (" + count + " questions)");
    all.onclick = function () {
      startQuiz(subject + " - Full Subject Quiz", chaptersOf(subject), { total: SUBJECT_QUIZ_QUESTIONS });
    };
    head.appendChild(all);
    card.appendChild(head);

    chaptersOf(subject).forEach(function (pick) {
      var row = el("div", "chapter-row");
      var n = questionBank[subject][pick.chapter].length;
      row.appendChild(el("span", null, pick.chapter + " (" + n + " questions)"));
      var start = el("button", "quiz-btn small", "Start");
      start.onclick = function () {
        startQuiz(subject + " - " + pick.chapter, [pick], {});
      };
      row.appendChild(start);
      card.appendChild(row);
    });

    quizBox.appendChild(card);
  });
}

function allPicks() {
  var list = [];
  subjectNames().forEach(function (s) { list = list.concat(chaptersOf(s)); });
  return list;
}

function showFullTab() {
  var card = el("div", "subject-card");
  card.appendChild(el("h3", null, "Full Course Quiz"));
  card.appendChild(el("p", null,
    "A quiz on the whole course. Choose how many questions you want from EACH subject. " +
    "The quiz has a section for every subject, so you can move between them freely."));

  var row = el("div", "custom-options");
  var label = el("label", null, "Questions from each subject: ");
  var select = document.createElement("select");
  FULL_COURSE_OPTIONS.forEach(function (n) {
    var o = document.createElement("option");
    o.value = n;
    o.textContent = n;
    select.appendChild(o);
  });
  select.value = FULL_COURSE_DEFAULT;
  label.appendChild(select);
  row.appendChild(label);

  var total = el("span", "quiz-total");
  function updateTotal() {
    var n = parseInt(select.value, 10);
    total.textContent = "= " + (n * subjectNames().length) + " questions in total (" + subjectNames().length + " subjects)";
  }
  select.onchange = updateTotal;
  updateTotal();
  row.appendChild(total);
  card.appendChild(row);

  var go = el("button", "quiz-btn", "Start Full Course Quiz");
  go.style.marginTop = "14px";
  go.onclick = function () {
    startQuiz("Full Course Quiz", allPicks(), { perSubject: parseInt(select.value, 10) });
  };
  card.appendChild(go);

  quizBox.appendChild(card);
}

function showCustomTab() {
  var card = el("div", "subject-card");
  card.appendChild(el("h3", null, "Create your own quiz"));
  card.appendChild(el("p", null, "Tick the subjects or chapters you want to be quizzed on."));

  var chapterBoxes = [];   // every chapter checkbox, with the pick it stands for

  subjectNames().forEach(function (subject) {
    var block = el("div", "custom-subject");

    var subjectLabel = el("label", "custom-subject-label");
    var subjectBox = document.createElement("input");
    subjectBox.type = "checkbox";
    subjectLabel.appendChild(subjectBox);
    subjectLabel.appendChild(document.createTextNode(" " + subject + " (whole subject)"));
    block.appendChild(subjectLabel);

    var myBoxes = [];
    chaptersOf(subject).forEach(function (pick) {
      var label = el("label", "custom-chapter-label");
      var box = document.createElement("input");
      box.type = "checkbox";
      label.appendChild(box);
      label.appendChild(document.createTextNode(" " + pick.chapter));
      block.appendChild(label);

      box.onchange = function () {
        subjectBox.checked = myBoxes.every(function (b) { return b.checked; });
      };
      myBoxes.push(box);
      chapterBoxes.push({ box: box, pick: pick });
    });

    subjectBox.onchange = function () {
      myBoxes.forEach(function (b) { b.checked = subjectBox.checked; });
    };

    card.appendChild(block);
  });

  var options = el("div", "custom-options");
  var message = el("span", "quiz-message");
  var countLabel = el("label", null, "Number of questions: ");
  var select = document.createElement("select");
  CUSTOM_OPTIONS.forEach(function (n) {
    var o = document.createElement("option");
    o.value = n;
    o.textContent = n;
    select.appendChild(o);
  });
  var typeOwn = document.createElement("option");
  typeOwn.value = "own";
  typeOwn.textContent = "Type my own number";
  select.appendChild(typeOwn);
  select.value = 20;
  countLabel.appendChild(select);
  options.appendChild(countLabel);

  var ownBox = document.createElement("input");
  ownBox.type = "number";
  ownBox.min = CUSTOM_MIN;
  ownBox.max = CUSTOM_MAX;
  ownBox.placeholder = CUSTOM_MIN + " - " + CUSTOM_MAX;
  ownBox.className = "own-count hidden";
  options.appendChild(ownBox);
  select.onchange = function () {
    ownBox.classList.toggle("hidden", select.value !== "own");
    message.textContent = "";
  };

  var create = el("button", "quiz-btn", "Create quiz");

  // ----- how many questions from each subject (only when 2+ subjects are chosen) -----
  var split = el("div", "split-panel hidden");
  var splitInputs = {};      // subject -> number input
  var splitAvail = {};       // subject -> questions available in the chosen chapters
  var splitTarget = 0;
  var splitStatus = el("div", "split-status");

  function currentWanted() {
    if (select.value === "own") {
      var t = ownBox.value.trim(), n = Number(t);
      if (t === "" || !isFinite(n) || Math.floor(n) !== n || n < CUSTOM_MIN || n > CUSTOM_MAX) return null;
      return n;
    }
    return parseInt(select.value, 10);
  }

  function currentPicks() {
    return chapterBoxes.filter(function (c) { return c.box.checked; }).map(function (c) { return c.pick; });
  }

  function updateSplitStatus() {
    var sum = 0;
    Object.keys(splitInputs).forEach(function (k) { sum += parseInt(splitInputs[k].value, 10) || 0; });
    splitStatus.textContent = "Assigned " + sum + " of " + splitTarget + " questions";
    splitStatus.className = "split-status" + (sum === splitTarget ? " split-ok" : " split-bad");
  }

  // Spreads the total over the subjects as evenly as their question counts allow
  function evenSplit(subjects, target) {
    var result = {}, left = target;
    subjects.forEach(function (s) { result[s] = 0; });
    var open = subjects.slice();
    while (left > 0 && open.length > 0) {
      var share = Math.max(1, Math.floor(left / open.length));
      var next = [];
      for (var i = 0; i < open.length && left > 0; i++) {
        var s = open[i];
        var add = Math.min(share, splitAvail[s] - result[s], left);
        result[s] += add;
        left -= add;
        if (result[s] < splitAvail[s]) next.push(s);
      }
      open = next;
    }
    return result;
  }

  function refreshSplit() {
    var picks = currentPicks(), wanted = currentWanted();
    splitAvail = {};
    picks.forEach(function (p) {
      splitAvail[p.subject] = (splitAvail[p.subject] || 0) + questionBank[p.subject][p.chapter].length;
    });
    var subjects = subjectNames().filter(function (s) { return splitAvail[s]; });
    split.innerHTML = "";
    splitInputs = {};
    if (subjects.length < 2 || wanted === null) {
      split.classList.add("hidden");
      return;
    }
    var totalAvail = 0;
    subjects.forEach(function (s) { totalAvail += splitAvail[s]; });
    splitTarget = Math.min(wanted, totalAvail);
    var start = evenSplit(subjects, splitTarget);

    split.classList.remove("hidden");
    split.appendChild(el("strong", null, "Questions from each subject"));
    split.appendChild(el("div", "split-help", "Change the numbers if you want more of one subject. They must add up to " + splitTarget + "."));
    subjects.forEach(function (s) {
      var row = el("label", "split-row");
      row.appendChild(el("span", "split-name", s + " (up to " + splitAvail[s] + ")"));
      var input = document.createElement("input");
      input.type = "number";
      input.min = 0;
      input.max = splitAvail[s];
      input.value = start[s];
      input.oninput = updateSplitStatus;
      row.appendChild(input);
      splitInputs[s] = input;
      split.appendChild(row);
    });
    split.appendChild(splitStatus);
    updateSplitStatus();
  }

  card.addEventListener("change", function (e) {
    if (split.contains(e.target)) return;
    refreshSplit();
  });
  ownBox.addEventListener("input", refreshSplit);

  create.onclick = function () {
    var picks = chapterBoxes.filter(function (c) { return c.box.checked; }).map(function (c) { return c.pick; });
    if (picks.length === 0) {
      message.textContent = "Please choose at least one chapter or subject.";
      return;
    }
    var wanted;
    if (select.value === "own") {
      var text = ownBox.value.trim();
      wanted = Number(text);
      if (text === "" || !isFinite(wanted) || Math.floor(wanted) !== wanted || wanted < CUSTOM_MIN || wanted > CUSTOM_MAX) {
        message.textContent = "Please type a whole number from " + CUSTOM_MIN + " to " + CUSTOM_MAX + ".";
        return;
      }
    } else {
      wanted = parseInt(select.value, 10);
    }
    var available = collectQuestions(picks).length;
    if (wanted > available && !create.confirmShort) {
      message.textContent = "Your selection only has " + available + " questions. Click Create quiz again to start with " + available + ", or pick more chapters.";
      create.confirmShort = true;
      return;
    }
    create.confirmShort = false;

    // several subjects: use the numbers the student typed for each one
    if (Object.keys(splitInputs).length > 1) {
      var counts = {}, sum = 0, problem = "";
      Object.keys(splitInputs).forEach(function (sub) {
        var raw = splitInputs[sub].value.trim(), n = Number(raw);
        if (raw === "" || !isFinite(n) || Math.floor(n) !== n || n < 0) {
          problem = "Please type a whole number (0 or more) for " + sub + ".";
        } else if (n > splitAvail[sub]) {
          problem = sub + " only has " + splitAvail[sub] + " questions in your selection.";
        }
        counts[sub] = n;
        sum += n;
      });
      if (!problem && sum !== splitTarget) {
        problem = "The subject numbers add up to " + sum + ", but they must add up to " + splitTarget + ".";
      }
      if (problem) {
        message.textContent = problem;
        return;
      }
      startQuiz("My Custom Quiz", picks, { counts: counts });
      return;
    }
    startQuiz("My Custom Quiz", picks, { total: wanted });
  };
  options.appendChild(create);
  options.appendChild(message);
  card.appendChild(split);
  card.appendChild(options);

  quizBox.appendChild(card);
}

// ---------- Taking the quiz ----------

function answeredIn(quiz, from, to) {
  var n = 0;
  for (var i = from; i <= to; i++) if (quiz.answers[i] !== undefined) n++;
  return n;
}

function currentSection(quiz) {
  return quiz.sections.filter(function (s) {
    return quiz.index >= s.start && quiz.index <= s.end;
  })[0];
}

function goTo(index) {
  quizState.index = index;
  quizState.warned = false;
  showQuestion();
}

function showQuestion() {
  var quiz = quizState;
  var q = quiz.questions[quiz.index];
  var section = currentSection(quiz);
  var total = quiz.questions.length;
  var answeredTotal = answeredIn(quiz, 0, total - 1);
  quizBox.innerHTML = "";

  var card = el("div", "subject-card quiz-card");
  card.appendChild(el("div", "quiz-title", quiz.title));
  card.appendChild(el("div", "quiz-progress", "Answered " + answeredTotal + " of " + total + " questions"));

  // Subject sections (only when the quiz has more than one subject)
  if (quiz.sections.length > 1) {
    var tabs = el("div", "section-tabs");
    quiz.sections.forEach(function (s) {
      var count = s.end - s.start + 1;
      var done = answeredIn(quiz, s.start, s.end);
      var b = el("button", "section-tab", s.subject + " (" + done + "/" + count + ")");
      if (s === section) b.classList.add("active");
      b.onclick = function () {
        // go to the first unanswered question of that subject (or its first question)
        var target = s.start;
        for (var i = s.start; i <= s.end; i++) {
          if (quiz.answers[i] === undefined) { target = i; break; }
        }
        goTo(target);
      };
      tabs.appendChild(b);
    });
    card.appendChild(tabs);
  }

  // Question numbers of the current section
  var palette = el("div", "palette");
  for (var i = section.start; i <= section.end; i++) {
    (function (i) {
      var b = el("button", "pal-btn", String(i - section.start + 1));
      if (quiz.answers[i] !== undefined) b.classList.add("answered");
      if (quiz.marked[i]) b.classList.add("marked");
      if (i === quiz.index) b.classList.add("current");
      b.onclick = function () { goTo(i); };
      palette.appendChild(b);
    })(i);
  }
  card.appendChild(palette);

  // Marked-for-review summary: jump to the next marked question (any subject)
  var markedList = [];
  for (var m = 0; m < total; m++) if (quiz.marked[m]) markedList.push(m);
  var markedBar = el("div", "marked-bar");
  markedBar.appendChild(el("span", null, "\u2691 Marked for review: " + markedList.length));
  if (markedList.length > 0) {
    var nextMarked = el("button", "quiz-btn secondary", "Go to next marked question");
    nextMarked.onclick = function () {
      var target = markedList.filter(function (n) { return n > quiz.index; })[0];
      if (target === undefined) target = markedList[0];
      goTo(target);
    };
    markedBar.appendChild(nextMarked);
  }
  card.appendChild(markedBar);

  card.appendChild(el("div", "quiz-progress",
    "Question " + (quiz.index - section.start + 1) + " of " + (section.end - section.start + 1)));
  card.appendChild(el("div", "quiz-question", q.text));

  q.options.forEach(function (opt) {
    var b = el("button", "quiz-option", opt);
    if (quiz.answers[quiz.index] === opt) b.classList.add("selected");
    b.onclick = function () {
      quiz.answers[quiz.index] = opt;
      quiz.warned = false;
      showQuestion();
    };
    card.appendChild(b);
  });

  var markBtn = el("button", "quiz-btn mark-btn" + (quiz.marked[quiz.index] ? " is-marked" : ""),
    quiz.marked[quiz.index] ? "\u2691 Marked for review (click to remove)" : "\u2690 Mark for review");
  markBtn.onclick = function () {
    quiz.marked[quiz.index] = !quiz.marked[quiz.index];
    showQuestion();
  };
  card.appendChild(markBtn);

  var nav = el("div", "quiz-nav");

  var left = el("div", "nav-group");
  var quit = el("button", "quiz-btn secondary", "Quit quiz");
  quit.onclick = showMenu;
  left.appendChild(quit);
  nav.appendChild(left);

  var right = el("div", "nav-group");
  var prev = el("button", "quiz-btn secondary", "Previous");
  prev.disabled = quiz.index === 0;
  prev.onclick = function () { goTo(quiz.index - 1); };
  var next = el("button", "quiz-btn secondary", "Next");
  next.disabled = quiz.index === total - 1;
  next.onclick = function () { goTo(quiz.index + 1); };
  var submit = el("button", "quiz-btn", "Submit quiz");
  submit.onclick = function () {
    var left = total - answeredTotal;
    if ((left > 0 || markedList.length > 0) && !quiz.warned) {
      quiz.warned = true;
      showQuestion();
      return;
    }
    showResult();
  };
  right.appendChild(prev);
  right.appendChild(next);
  right.appendChild(submit);
  nav.appendChild(right);
  card.appendChild(nav);

  var warning = el("div", "quiz-message");
  if (quiz.warned) {
    var left2 = total - answeredTotal;
    var parts = [];
    if (left2 > 0) parts.push(left2 + " unanswered question" + (left2 > 1 ? "s" : ""));
    if (markedList.length > 0) parts.push(markedList.length + " marked for review");
    warning.textContent = "You still have " + parts.join(" and ") + ". Click Submit quiz again to finish anyway.";
  }
  card.appendChild(warning);

  quizBox.appendChild(card);
}

function showResult() {
  var quiz = quizState;
  var total = quiz.questions.length;
  var score = 0;
  quiz.questions.forEach(function (q, i) {
    if (quiz.answers[i] === q.correct) score++;
  });

  // Save the result per chapter so the Parent portal can show it
  if (window.recordQuiz) {
    var byChapter = {};
    quiz.questions.forEach(function (q, i) {
      var k = q.subject + "|" + q.chapter;
      if (!byChapter[k]) byChapter[k] = { subject: q.subject, chapter: q.chapter, got: 0, count: 0 };
      byChapter[k].count++;
      if (quiz.answers[i] === q.correct) byChapter[k].got++;
    });
    recordQuiz(quiz.title, Object.keys(byChapter).map(function (k) { return byChapter[k]; }));
  }

  quizBox.innerHTML = "";
  var card = el("div", "subject-card quiz-card");
  card.appendChild(el("div", "quiz-title", quiz.title + " - Result"));
  card.appendChild(el("div", "quiz-score", score + " / " + total));
  card.appendChild(el("div", "quiz-progress", Math.round((score / total) * 100) + "% correct"));

  // Score for each subject
  if (quiz.sections.length > 1) {
    var table = el("table", "day-table");
    var head = table.insertRow();
    ["Subject", "Score", "Percentage"].forEach(function (t) {
      var th = document.createElement("th");
      th.textContent = t;
      head.appendChild(th);
    });
    quiz.sections.forEach(function (s) {
      var got = 0;
      for (var i = s.start; i <= s.end; i++) if (quiz.answers[i] === quiz.questions[i].correct) got++;
      var count = s.end - s.start + 1;
      var row = table.insertRow();
      row.insertCell().textContent = s.subject;
      row.insertCell().textContent = got + " / " + count;
      row.insertCell().textContent = Math.round((got / count) * 100) + "%";
    });
    card.appendChild(table);
  }

  // Filter for the review
  var filter = el("div", "quiz-tabs");
  filter.style.marginTop = "16px";
  var review = el("div");
  var showOnlyWrong = false;

  function drawReview() {
    review.innerHTML = "";
    quiz.sections.forEach(function (s) {
      var shown = 0;
      var block = el("div");
      if (quiz.sections.length > 1) block.appendChild(el("h3", "review-subject", s.subject));
      for (var i = s.start; i <= s.end; i++) {
        var q = quiz.questions[i];
        var picked = quiz.answers[i];
        var right = picked === q.correct;
        if (showOnlyWrong && right) continue;
        shown++;
        var item = el("div", "review-item " + (right ? "right" : "wrong"));
        item.appendChild(el("div", "review-q", (i - s.start + 1) + ". " + q.text));
        item.appendChild(el("div", null, "Your answer: " + (picked === undefined ? "Not answered" : picked) +
          (right ? "  (correct)" : "  (wrong)")));
        if (!right) item.appendChild(el("div", "review-correct", "Correct answer: " + q.correct));
        block.appendChild(item);
      }
      if (shown > 0) review.appendChild(block);
    });
    if (!review.firstChild) review.appendChild(el("p", null, "Nothing to show - every answer was correct!"));
  }

  [["All questions", false], ["Wrong or unanswered only", true]].forEach(function (f) {
    var b = el("button", "quiz-tab", f[0]);
    if (f[1] === showOnlyWrong) b.classList.add("active");
    b.onclick = function () {
      showOnlyWrong = f[1];
      Array.prototype.forEach.call(filter.children, function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      drawReview();
    };
    filter.appendChild(b);
  });
  card.appendChild(filter);
  card.appendChild(review);
  drawReview();

  var nav = el("div", "quiz-nav");
  var back = el("button", "quiz-btn secondary", "Back to quizzes");
  back.onclick = showMenu;
  var again = el("button", "quiz-btn", "Try again");
  again.onclick = function () { startQuiz(quiz.title, quiz.picks, quiz.config); };
  nav.appendChild(back);
  nav.appendChild(again);
  card.appendChild(nav);

  quizBox.appendChild(card);
}
