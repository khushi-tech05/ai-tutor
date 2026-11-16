// Parent portal: overview, student details, progress, activity, account.
// Data comes from api.js (the parent's linked children and their quiz results).
// Uses helpers from other files: el (quizzes.js), calculateStats, makeStat, makeHeatmap,
// makeMonthSection, formatMinutes, daysAgo (attendance.js), dateKey (data.js).

var DAILY_GOAL = 60;   // minutes of study per day
var parentChildren = [];   // every child linked to this parent
var parentQuizzes = [];    // quiz results of the child being shown
var parentTab = "overview";
var parentMain = document.getElementById("parentMain");

// ---------- Quiz history (loaded from the database in enterParent) ----------

function quizHistory() {
  return parentQuizzes.slice().sort(function (x, y) { return x.date < y.date ? 1 : -1; });
}

function quizTotals(entry) {
  var got = 0, count = 0;
  entry.items.forEach(function (i) { got += i.got; count += i.count; });
  return { got: got, count: count, pct: count ? Math.round(got * 100 / count) : 0 };
}

function subjectStats() {
  var map = {};
  quizHistory().forEach(function (e) {
    e.items.forEach(function (i) {
      map[i.subject] = map[i.subject] || { subject: i.subject, got: 0, count: 0 };
      map[i.subject].got += i.got; map[i.subject].count += i.count;
    });
  });
  return Object.keys(map).map(function (k) { map[k].pct = Math.round(map[k].got * 100 / map[k].count); return map[k]; });
}

function chapterStats() {
  var map = {};
  quizHistory().forEach(function (e) {
    e.items.forEach(function (i) {
      var k = i.subject + "|" + i.chapter;
      map[k] = map[k] || { subject: i.subject, chapter: i.chapter, got: 0, count: 0 };
      map[k].got += i.got; map[k].count += i.count;
    });
  });
  return Object.keys(map).map(function (k) { map[k].pct = Math.round(map[k].got * 100 / map[k].count); return map[k]; })
    .filter(function (c) { return c.count >= 5; });
}

function averageScore() {
  var got = 0, count = 0;
  subjectStats().forEach(function (s) { got += s.got; count += s.count; });
  return count ? Math.round(got * 100 / count) : 0;
}

// ---------- Small building blocks ----------

function minutesOn(daysBack) { return student.loginHistory[dateKey(daysAgo(daysBack))] || 0; }

function weekMinutes() {
  var t = 0;
  for (var i = 0; i < 7; i++) t += minutesOn(i);
  return t;
}

function progressBar(pct) {
  var track = el("div", "pbar-track");
  var fill = el("div", "pbar-fill" + (pct >= 75 ? " good" : pct < 60 ? " low" : ""));
  fill.style.width = Math.min(100, pct) + "%";
  track.appendChild(fill);
  return track;
}

function card(title) {
  var c = el("div", "subject-card pcard");
  if (title) c.appendChild(el("h3", null, title));
  return c;
}

function statRow(list) {
  var row = el("div", "stats");
  list.forEach(function (s) { row.appendChild(makeStat(s[0], s[1])); });
  return row;
}

function weekChart() {
  var goal = DAILY_GOAL, mins = [], max = goal;
  for (var i = 6; i >= 0; i--) { mins.push(minutesOn(i)); max = Math.max(max, minutesOn(i)); }
  var wrap = el("div", "pbars");
  mins.forEach(function (m, idx) {
    var d = daysAgo(6 - idx);
    var col = el("div", "pbar-col");
    col.appendChild(el("div", "pbar-val", m ? formatMinutes(m) : "-"));
    var area = el("div", "pbar-area");
    var bar = el("div", "pbar" + (m >= goal ? " good" : ""));
    bar.style.height = Math.round(m / max * 100) + "%";
    bar.title = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + ": " + (m ? formatMinutes(m) : "not logged in");
    area.appendChild(bar);
    col.appendChild(area);
    col.appendChild(el("div", "pbar-day", d.toLocaleDateString("en-IN", { weekday: "short" })));
    wrap.appendChild(col);
  });
  return wrap;
}

function parentAlerts() {
  var out = [], st = calculateStats(), today = minutesOn(0);
  if (!today) out.push(["warn", student.name + " has not logged in yet today."]);
  else if (today < DAILY_GOAL) out.push(["info", "Today: " + formatMinutes(today) + " studied of the " + formatMinutes(DAILY_GOAL) + " goal."]);
  else out.push(["good", "Daily study goal reached today - well done!"]);
  if (st.current >= 7) out.push(["good", student.name + " is on a " + st.current + "-day study streak."]);
  subjectStats().forEach(function (s) {
    if (s.pct < 60) out.push(["warn", s.subject + " average is " + s.pct + "%. A little extra practice would help."]);
  });
  if (weekMinutes() < DAILY_GOAL * 4) out.push(["info", "Study time this week is lower than usual."]);
  return out;
}

// ---------- Tabs ----------

function tabOverview() {
  var st = calculateStats(), box = el("div");
  box.appendChild(el("h2", null, "Welcome, " + (currentUser.name || "there").split(" ")[0]));

  var who = card();
  who.classList.add("child-head");
  who.appendChild(el("div", "avatar", student.name.charAt(0)));
  var info = el("div");
  info.appendChild(el("div", "child-name", student.name));
  info.appendChild(el("div", "stat-label", student.board + " - " + student.className + " - ID " + student.studentId));
  who.appendChild(info);
  box.appendChild(who);

  box.appendChild(statRow([
    ["Current streak", st.current + " days"],
    ["Studied this week", formatMinutes(weekMinutes())],
    ["Average quiz score", averageScore() + "%"],
    ["Quizzes (last 30 days)", quizHistory().filter(function (e) { return e.date >= dateKey(daysAgo(30)); }).length]
  ]));

  var goal = DAILY_GOAL, today = minutesOn(0);
  var g = card("Today’s study goal");
  g.appendChild(el("p", "stat-label", formatMinutes(today) + " of " + formatMinutes(goal)));
  g.appendChild(progressBar(Math.round(today * 100 / goal)));
  box.appendChild(g);

  var w = card("Last 7 days");
  w.appendChild(weekChart());
  box.appendChild(w);

  var a = card("Things to know");
  parentAlerts().forEach(function (x) { a.appendChild(el("div", "alert " + x[0], x[1])); });
  box.appendChild(a);
  return box;
}

function tabProgress() {
  var box = el("div");
  var top = el("div", "ptop");
  top.appendChild(el("h2", null, "Progress"));
  var print = el("button", "quiz-btn secondary no-print", "Print / save weekly report");
  print.onclick = function () { window.print(); };
  top.appendChild(print);
  box.appendChild(top);

  var subj = card("Subjects");
  if (subjectStats().length === 0) subj.appendChild(el("p", "stat-label", student.name + " has not taken any quizzes yet. Results will appear here after the first quiz."));
  subjectStats().forEach(function (s) {
    var row = el("div", "subj-row");
    row.appendChild(el("span", "subj-name", s.subject));
    row.appendChild(progressBar(s.pct));
    row.appendChild(el("span", "subj-pct", s.pct + "%"));
    subj.appendChild(row);
  });
  box.appendChild(subj);

  var chapters = chapterStats().sort(function (a, b) { return a.pct - b.pct; });
  var weak = chapters.filter(function (c) { return c.pct < 70; }).slice(0, 5);
  var strong = chapters.slice().reverse().filter(function (c) { return c.pct >= 80; }).slice(0, 5);
  var two = el("div", "two-col");
  [["Needs attention", weak, "Nothing to worry about yet."], ["Doing great", strong, "Strong chapters will show here."]].forEach(function (g) {
    var c = card(g[0]);
    if (!g[1].length) c.appendChild(el("p", "stat-label", g[2]));
    g[1].forEach(function (x) { c.appendChild(el("div", "chapter-row", x.chapter + " (" + x.subject + ") - " + x.pct + "%")); });
    two.appendChild(c);
  });
  box.appendChild(two);

  var recent = card("Recent quizzes");
  var table = el("table", "day-table");
  var head = table.insertRow();
  ["Date", "Quiz", "Score"].forEach(function (t) { var th = document.createElement("th"); th.textContent = t; head.appendChild(th); });
  quizHistory().slice(0, 10).forEach(function (e) {
    var t = quizTotals(e), r = table.insertRow();
    r.insertCell().textContent = new Date(e.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    r.insertCell().textContent = e.title;
    r.insertCell().textContent = t.got + "/" + t.count + " (" + t.pct + "%)";
  });
  recent.appendChild(table);
  recent.appendChild(el("p", "stat-label", "Quizzes your child takes in the Student area appear here automatically."));
  box.appendChild(recent);
  return box;
}

function tabActivity() {
  var st = calculateStats(), box = el("div");
  box.appendChild(el("h2", null, "Activity"));
  box.appendChild(statRow([
    ["Days logged in (1 year)", st.totalDays],
    ["Total study time", formatMinutes(st.totalMinutes)],
    ["Current streak", st.current + " days"],
    ["Longest streak", st.longest + " days"]
  ]));
  var w = card("This week");
  w.appendChild(weekChart());
  box.appendChild(w);
  box.appendChild(makeHeatmap());
  box.appendChild(makeMonthSection());
  return box;
}

function infoRows(card, rows) {
  rows.forEach(function (r) {
    var row = el("div", "profile-row");
    row.appendChild(el("span", "profile-label", r[0]));
    row.appendChild(el("span", null, r[1]));
    card.appendChild(row);
  });
}

function tabStudent() {
  var box = el("div");
  box.appendChild(el("h2", null, "Student"));

  var me = card("Student details");
  me.classList.add("student-card");
  var head = el("div", "child-head");
  head.appendChild(el("div", "avatar", student.name.charAt(0)));
  var info = el("div");
  info.appendChild(el("div", "child-name", student.name));
  info.appendChild(el("div", "stat-label", student.className));
  head.appendChild(info);
  me.appendChild(head);
  infoRows(me, [
    ["Student ID", student.studentId],
    ["Email", student.email],
    ["Board", student.board],
    ["Class", student.className],
    ["Joined", student.joined],
    ["Subjects", student.subjects.join(", ")],
    ["About", student.about]
  ]);
  box.appendChild(me);

  var syl = card("Syllabus - " + student.board + " Class " + student.grade);
  var data = getSyllabus(student.board, student.grade);
  if (!data) {
    syl.appendChild(el("p", null, "The syllabus for this class has not been added yet."));
  } else {
    syl.appendChild(el("p", "stat-label", data.note));
    var tabs = el("div", "section-tabs");
    var body = el("div");
    function show(subject) {
      Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle("active", b.textContent === subject.name); });
      body.innerHTML = "";
      subject.units.forEach(function (u) {
        body.appendChild(el("div", "unit-name", u.name));
        var ul = el("ul");
        u.chapters.forEach(function (c) { ul.appendChild(el("li", null, c)); });
        body.appendChild(ul);
      });
    }
    data.subjects.forEach(function (s) {
      var b = el("button", "section-tab", s.name);
      b.onclick = function () { show(s); };
      tabs.appendChild(b);
    });
    syl.appendChild(tabs);
    syl.appendChild(body);
    show(data.subjects[0]);
  }
  box.appendChild(syl);
  return box;
}

function tabAccount() {
  var box = el("div");
  box.appendChild(el("h2", null, "Account"));

  var me = card("Parent details");
  infoRows(me, [["Name", currentUser.name || "-"], ["Email", currentUser.email], ["Phone", currentUser.phone || "Not added"]]);
  box.appendChild(me);

  var kids = card("Linked children");
  infoRows(kids, parentChildren.map(function (c) { return [c.name, "Student ID " + c.studentId]; }));
  box.appendChild(kids);

  var link = card("Link another child");
  link.appendChild(el("p", "stat-label", "Ask your child to share the Student ID shown on their Profile page."));
  var input = document.createElement("input");
  input.type = "text"; input.placeholder = "Student ID"; input.className = "link-input";
  var msg = el("div", "quiz-message");
  var btn = el("button", "quiz-btn", "Link child");
  btn.onclick = function () {
    doLink(input, msg, async function () {
      var kids2 = await api.loadChildren();
      await enterParent(kids2, student.id);
      parentTab = "account";
      renderParent();
    });
  };
  link.appendChild(input); link.appendChild(btn); link.appendChild(msg);
  box.appendChild(link);
  return box;
}

// ---------- Showing things ----------

var TABS = { overview: tabOverview, student: tabStudent, progress: tabProgress, activity: tabActivity, account: tabAccount };

function renderParent() {
  parentMain.innerHTML = "";
  var page = el("div", "parent-page");
  page.appendChild(TABS[parentTab]());
  parentMain.appendChild(page);
  parentMain.scrollTop = 0;
  document.querySelectorAll("#parentMenu [data-ptab]").forEach(function (m) {
    m.classList.toggle("active", m.dataset.ptab === parentTab);
  });
}

document.querySelectorAll("#parentMenu [data-ptab]").forEach(function (m) {
  m.onclick = function () { parentTab = m.dataset.ptab; renderParent(); };
});

// Called after login (and when the parent switches child)
async function enterParent(children, selectedId) {
  // each child may have a different board and class, so load their saved syllabi first
  await Promise.all(children.map(function (c) {
    return ensureSyllabus(c.board, c.grade, false).catch(function (e) { console.warn(e.message); });
  }));
  parentChildren = children;
  var child = children.filter(function (c) { return c.id === selectedId; })[0] || children[0];
  student = child;
  parentQuizzes = await api.loadQuizHistory(child.id);

  var select = document.getElementById("childSelect");
  select.innerHTML = "";
  children.forEach(function (c) {
    var o = document.createElement("option");
    o.value = c.id; o.textContent = c.name;
    select.appendChild(o);
  });
  select.value = child.id;
  select.classList.toggle("hidden", children.length < 2);

  document.getElementById("parentUserBox").textContent = currentUser.name || "Parent";
  parentTab = "overview";
  showScreen("parentApp");
  renderParent();
}

document.getElementById("childSelect").onchange = function () {
  enterParent(parentChildren, this.value).catch(function (e) { console.error(e); });
};
