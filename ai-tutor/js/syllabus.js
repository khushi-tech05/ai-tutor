// Syllabus page: shows the syllabus for the student's board and class

function renderSyllabus() {
  var box = document.getElementById("syllabusContent");
  box.innerHTML = "";

  var heading = document.createElement("div");
  heading.className = "syllabus-heading";
  heading.textContent = student.board + " - Class " + student.grade;
  box.appendChild(heading);

  var syllabus = getSyllabus(student.board, student.grade);

  if (!syllabus) {
    var missing = document.createElement("p");
    missing.textContent = "The syllabus for " + student.board + " Class " + student.grade + " has not been added yet.";
    box.appendChild(missing);
    return;
  }

  var note = document.createElement("p");
  note.className = "syllabus-note";
  note.textContent = syllabus.note;
  box.appendChild(note);

  showSubjectChoice(box, syllabus);
}

// Step 1: the student picks a subject
function showSubjectChoice(box, syllabus) {
  while (box.children.length > 3) box.removeChild(box.lastChild);   // keep heading + note
  var oldDetail = document.getElementById("syllabusDetail");
  if (oldDetail) oldDetail.remove();

  var picker = document.createElement("div");
  picker.id = "syllabusDetail";

  var ask = document.createElement("p");
  ask.className = "syllabus-ask";
  ask.textContent = "Choose a subject to see its syllabus:";
  picker.appendChild(ask);

  var grid = document.createElement("div");
  grid.className = "syllabus-subjects";
  syllabus.subjects.forEach(function (subject) {
    var chapterCount = 0;
    subject.units.forEach(function (u) { chapterCount += u.chapters.length; });

    var btn = document.createElement("button");
    btn.className = "syllabus-subject-btn";
    var name = document.createElement("span");
    name.className = "syllabus-subject-name";
    name.textContent = subject.name;
    var info = document.createElement("span");
    info.className = "syllabus-subject-info";
    info.textContent = subject.units.length + " units, " + chapterCount + " chapters";
    btn.appendChild(name);
    btn.appendChild(info);
    btn.onclick = function () { showSubjectSyllabus(box, syllabus, subject); };
    grid.appendChild(btn);
  });
  picker.appendChild(grid);
  box.appendChild(picker);
}

// Step 2: the syllabus of the chosen subject
function showSubjectSyllabus(box, syllabus, subject) {
  var oldDetail = document.getElementById("syllabusDetail");
  if (oldDetail) oldDetail.remove();

  var detail = document.createElement("div");
  detail.id = "syllabusDetail";

  var back = document.createElement("button");
  back.className = "quiz-btn secondary";
  back.textContent = "\u2190 All subjects";
  back.onclick = function () { showSubjectChoice(box, syllabus); };
  detail.appendChild(back);

  // quick switch between subjects
  var tabs = document.createElement("div");
  tabs.className = "section-tabs";
  syllabus.subjects.forEach(function (s) {
    var b = document.createElement("button");
    b.className = "section-tab" + (s === subject ? " active" : "");
    b.textContent = s.name;
    b.onclick = function () { showSubjectSyllabus(box, syllabus, s); };
    tabs.appendChild(b);
  });
  detail.appendChild(tabs);

  var card = document.createElement("div");
  card.className = "subject-card";

  var title = document.createElement("h3");
  title.textContent = subject.name + " - " + student.board + " Class " + student.grade;
  card.appendChild(title);

  subject.units.forEach(function (unit) {
    var unitName = document.createElement("div");
    unitName.className = "unit-name";
    unitName.textContent = unit.name;
    card.appendChild(unitName);

    var list = document.createElement("ul");
    unit.chapters.forEach(function (chapter) {
      var li = document.createElement("li");
      li.textContent = chapter;
      list.appendChild(li);
    });
    card.appendChild(list);
  });

  detail.appendChild(card);
  box.appendChild(detail);
}
