// Attendance page (LeetCode style): stats + a year of login activity

function formatMinutes(total) {
  var h = Math.floor(total / 60);
  var m = total % 60;
  if (h === 0) return m + "m";
  return h + "h " + m + "m";
}

// Colour level of a day: 0 = not logged in, 1 (little time) ... 4 (lots of time)
function levelFor(minutes) {
  if (!minutes) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

function getToday() {
  var t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}

function daysAgo(n) {
  var d = getToday();
  d.setDate(d.getDate() - n);
  return d;
}

function calculateStats() {
  var history = student.loginHistory;
  var totalDays = 0;
  var totalMinutes = 0;
  var longest = 0;
  var run = 0;

  // Walk from oldest day to today
  for (var i = 364; i >= 0; i--) {
    var minutes = history[dateKey(daysAgo(i))];
    if (minutes) {
      totalDays++;
      totalMinutes += minutes;
      run++;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
  }

  // Current streak: days in a row ending today (or yesterday if not logged in yet today)
  var current = 0;
  var start = history[dateKey(daysAgo(0))] ? 0 : 1;
  while (history[dateKey(daysAgo(start + current))]) current++;

  return { totalDays: totalDays, totalMinutes: totalMinutes, current: current, longest: longest };
}

function makeStat(label, value) {
  var box = document.createElement("div");
  box.className = "stat";
  var v = document.createElement("div");
  v.className = "stat-value";
  v.textContent = value;
  var l = document.createElement("div");
  l.className = "stat-label";
  l.textContent = label;
  box.appendChild(v);
  box.appendChild(l);
  return box;
}

function makeHeatmap() {
  var wrap = document.createElement("div");
  wrap.className = "heatmap-wrap";

  var title = document.createElement("div");
  title.className = "heatmap-title";
  title.textContent = "Logins in the last year";
  wrap.appendChild(title);

  // Start on the Sunday of the week that contains the day 364 days ago
  var first = daysAgo(364);
  first.setDate(first.getDate() - first.getDay());
  var today = getToday();
  var weeks = Math.ceil(((today - first) / 86400000 + 1) / 7);

  var months = document.createElement("div");
  months.className = "heatmap-months";
  months.style.gridTemplateColumns = "repeat(" + weeks + ", 14px)";

  var grid = document.createElement("div");
  grid.className = "heatmap";
  grid.style.gridTemplateColumns = "repeat(" + weeks + ", 14px)";

  var lastMonth = -1;
  for (var w = 0; w < weeks; w++) {
    var weekStart = new Date(first);
    weekStart.setDate(first.getDate() + w * 7);

    if (weekStart.getMonth() !== lastMonth) {
      var label = document.createElement("span");
      label.textContent = weekStart.toLocaleDateString("en-IN", { month: "short" });
      label.style.gridColumn = (w + 1) + " / span 3";
      months.appendChild(label);
      lastMonth = weekStart.getMonth();
    }

    for (var d = 0; d < 7; d++) {
      var day = new Date(first);
      day.setDate(first.getDate() + w * 7 + d);

      var cell = document.createElement("div");
      cell.className = "cell";

      if (day > today || day < daysAgo(364)) {
        cell.classList.add("empty");
      } else {
        var minutes = student.loginHistory[dateKey(day)] || 0;
        cell.classList.add("level" + levelFor(minutes));
        var dayText = day.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
        cell.title = dayText + ": " + (minutes ? formatMinutes(minutes) : "not logged in");
      }
      grid.appendChild(cell);
    }
  }

  var scroll = document.createElement("div");
  scroll.className = "heatmap-scroll";
  scroll.appendChild(months);
  scroll.appendChild(grid);
  wrap.appendChild(scroll);

  var legend = document.createElement("div");
  legend.className = "legend";
  legend.appendChild(document.createTextNode("Less "));
  for (var l = 0; l <= 4; l++) {
    var sw = document.createElement("div");
    sw.className = "cell level" + l;
    legend.appendChild(sw);
  }
  legend.appendChild(document.createTextNode(" More"));
  wrap.appendChild(legend);

  return wrap;
}

// ---------- Month picker (past 12 months) ----------

var MONTHS_KEPT = 12;

function monthOptions() {
  var list = [];
  var now = new Date();
  for (var k = 0; k < MONTHS_KEPT; k++) {
    var d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    var value = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    var text = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    list.push({ value: value, text: text });
  }
  return list;
}

// Numbers for one month, e.g. year = 2026, month = 10 (0 = January)
function monthStats(year, month) {
  var today = getToday();
  var daysInMonth = new Date(year, month + 1, 0).getDate();
  var daysCounted = 0;   // days of this month that have already happened
  var loggedDays = 0;
  var totalMinutes = 0;

  for (var day = 1; day <= daysInMonth; day++) {
    var date = new Date(year, month, day);
    if (date > today) break;
    daysCounted++;
    var minutes = student.loginHistory[dateKey(date)];
    if (minutes) {
      loggedDays++;
      totalMinutes += minutes;
    }
  }
  return { daysCounted: daysCounted, loggedDays: loggedDays, totalMinutes: totalMinutes };
}

// One month drawn as green squares, same style as the year grid but bigger
function makeMonthGrid(year, month) {
  var today = getToday();
  var firstWeekday = new Date(year, month, 1).getDay(); // 0 = Sunday
  var daysInMonth = new Date(year, month + 1, 0).getDate();
  var weeks = Math.ceil((firstWeekday + daysInMonth) / 7);

  var wrap = document.createElement("div");
  wrap.className = "month-wrap";

  var labels = document.createElement("div");
  labels.className = "month-labels";
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(function (n) {
    var l = document.createElement("div");
    l.textContent = n;
    labels.appendChild(l);
  });
  wrap.appendChild(labels);

  var grid = document.createElement("div");
  grid.className = "month-grid";
  grid.style.gridTemplateColumns = "repeat(" + weeks + ", 30px)";

  for (var day = 1; day <= daysInMonth; day++) {
    var date = new Date(year, month, day);
    var pos = firstWeekday + day - 1;

    var cell = document.createElement("div");
    cell.className = "cell cell-lg";
    cell.style.gridColumn = Math.floor(pos / 7) + 1;
    cell.style.gridRow = (pos % 7) + 1;
    cell.textContent = day;

    var dayText = date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    if (date > today) {
      cell.classList.add("empty-day");
      cell.title = dayText;
    } else {
      var minutes = student.loginHistory[dateKey(date)] || 0;
      cell.classList.add("level" + levelFor(minutes));
      cell.title = dayText + ": " + (minutes ? formatMinutes(minutes) : "not logged in");
    }
    grid.appendChild(cell);
  }

  wrap.appendChild(grid);
  return wrap;
}

// Table of every day in the month with the time spent that day
function makeMonthTable(year, month) {
  var today = getToday();
  var daysInMonth = new Date(year, month + 1, 0).getDate();

  var table = document.createElement("table");
  table.className = "day-table";

  var head = table.insertRow();
  ["Date", "Logged in", "Time spent"].forEach(function (t) {
    var th = document.createElement("th");
    th.textContent = t;
    head.appendChild(th);
  });

  for (var day = 1; day <= daysInMonth; day++) {
    var date = new Date(year, month, day);
    if (date > today) break;
    var minutes = student.loginHistory[dateKey(date)];

    var row = table.insertRow();
    row.insertCell().textContent = date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    row.insertCell().textContent = minutes ? "Yes" : "No";
    row.insertCell().textContent = minutes ? formatMinutes(minutes) : "-";
  }
  return table;
}

function makeMonthSection() {
  var section = document.createElement("div");
  section.className = "month-section";

  var title = document.createElement("div");
  title.className = "heatmap-title";
  title.textContent = "Attendance by month";
  section.appendChild(title);

  var picker = document.createElement("div");
  picker.className = "month-picker";
  var label = document.createElement("label");
  label.textContent = "Select month: ";
  var select = document.createElement("select");
  monthOptions().forEach(function (m) {
    var o = document.createElement("option");
    o.value = m.value;
    o.textContent = m.text;
    select.appendChild(o);
  });
  label.appendChild(select);
  picker.appendChild(label);
  section.appendChild(picker);

  var body = document.createElement("div");
  section.appendChild(body);

  function draw() {
    var year = parseInt(select.value.split("-")[0], 10);
    var month = parseInt(select.value.split("-")[1], 10) - 1;
    var st = monthStats(year, month);

    body.innerHTML = "";
    var summary = document.createElement("div");
    summary.className = "month-summary";
    summary.textContent = st.loggedDays + " of " + st.daysCounted + " days logged in  |  " +
      formatMinutes(st.totalMinutes) + " total";
    body.appendChild(summary);
    body.appendChild(makeMonthGrid(year, month));
    body.appendChild(makeMonthTable(year, month));
  }
  select.onchange = draw;
  draw();

  return section;
}

function renderAttendance() {
  var stats = calculateStats();
  var box = document.getElementById("attendanceContent");
  box.innerHTML = "";

  var row = document.createElement("div");
  row.className = "stats";
  row.appendChild(makeStat("Days logged in", stats.totalDays));
  row.appendChild(makeStat("Total time", formatMinutes(stats.totalMinutes)));
  row.appendChild(makeStat("Current streak", stats.current + " days"));
  row.appendChild(makeStat("Longest streak", stats.longest + " days"));
  box.appendChild(row);

  box.appendChild(makeHeatmap());
  box.appendChild(makeMonthSection());

  // Keep the Streak box on the dashboard in sync
  document.getElementById("streakCount").textContent = stats.current;
}
