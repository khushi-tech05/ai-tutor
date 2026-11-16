// First-time profile (board + class) and getting the right syllabus for it.
//
// What happens when a new student logs in for the first time:
//   1. They type their board and choose a class from 1 to 12.
//   2. We save that, then look for the syllabus:
//        built-in data  ->  a copy saved on the server by an earlier student  ->  found online by the "ai-syllabus" function
//   3. The student's subjects are set from that syllabus, and the app opens.
// js/auth.js decides when to show this screen. The Profile page has a "Change board or class" button that opens it again.

var setupEditing = false;       // true when a student is changing an existing board/class
var syllabusError = "";         // why the last syllabus search failed (shown on the Syllabus page)

var pBoard = document.getElementById("pBoard");
var pGrade = document.getElementById("pGrade");
var pMsg = document.getElementById("pMsg");
var pSubmit = document.getElementById("pSubmit");

function boardIsValid(board) {
  return board.length >= 2 && board.length <= 40 && /^[A-Za-z0-9 .,&()\/-]+$/.test(board);
}

// Gets a syllabus into memory so getSyllabus() can find it.
// find = true also lets us search online when nobody has saved it yet (this can take up to a minute).
async function ensureSyllabus(board, grade, find) {
  var have = getSyllabus(board, grade);
  if (have) return have;

  var saved = null;
  try {
    saved = await api.loadSyllabusSaved(board, grade);
  } catch (e) {
    console.warn("Could not read saved syllabi:", e.message);   // e.g. 003_profile_syllabus.sql has not been run yet
  }
  if (!saved && find) saved = await api.findSyllabus(board, grade);
  if (!saved || !saved.syllabus) return null;

  saved.syllabus.sources = saved.sources || [];
  saved.syllabus.kind = saved.kind || "ai";       // "web" = found with a web search, "ai" = from the AI's own knowledge
  addSyllabus(board, grade, saved.syllabus);
  return saved.syllabus;
}

// Makes the student's subject list match the syllabus (so Materials etc. offer the right subjects)
async function syncSubjects(syllabus) {
  var names = syllabus.subjects.map(function (s) { return s.name; });
  if (names.join("|") === (student.subjects || []).join("|")) return;
  await api.saveSubjects(names);
  student = await api.loadMyStudent();
}

function showProfileSetup(editing) {
  setupEditing = !!editing;
  document.getElementById("pTitle").textContent = editing ? "Change board or class" : "Set up your profile";
  document.getElementById("pSub").textContent = editing
    ? "Your syllabus and subjects will change to match."
    : "Tell us your board and class. We will find your syllabus and set up the app for you.";
  pBoard.value = editing && student ? student.board : "";
  pGrade.value = editing && student ? String(student.grade) : "";
  pMsg.textContent = "";
  pMsg.classList.remove("ok");
  pSubmit.textContent = editing ? "Save" : "Continue";
  pSubmit.disabled = false;
  document.getElementById("pCancel").classList.toggle("hidden", !editing);
  document.getElementById("pLogout").classList.toggle("hidden", !!editing);
  showScreen("profileScreen");
  pBoard.focus();
}

function setupMessage(text, good) {
  pMsg.textContent = text;
  pMsg.classList.toggle("ok", !!good);
}

async function submitProfileSetup() {
  var board = pBoard.value.replace(/\s+/g, " ").trim();
  var grade = parseInt(pGrade.value, 10);
  if (!boardIsValid(board)) return setupMessage("Please type your board, for example CBSE or ICSE (letters and numbers only).");
  if (!(grade >= 1 && grade <= 12)) return setupMessage("Please choose your class, from 1 to 12.");

  pSubmit.disabled = true;
  setupMessage("Saving...", true);
  try {
    await api.saveProfile(board, grade);
    student = await api.loadMyStudent();

    syllabusError = "";
    if (!getSyllabus(student.board, student.grade)) {
      setupMessage("Finding your " + student.board + " Class " + student.grade + " syllabus. The first time this can take up to a minute...", true);
    }
    try {
      var syllabus = await ensureSyllabus(student.board, student.grade, true);
      if (syllabus) await syncSubjects(syllabus);
    } catch (e) {
      syllabusError = e.message;       // not fatal: the student still gets in and can try again from the Syllabus page
    }
    openStudentApp();
  } catch (e) {
    setupMessage(e.message);
  } finally {
    pSubmit.disabled = false;
  }
}

pSubmit.onclick = submitProfileSetup;
pBoard.onkeydown = function (e) { if (e.key === "Enter") submitProfileSetup(); };
document.getElementById("pCancel").onclick = function () { showDashboard(); };
document.getElementById("pLogout").onclick = function () { logoutNow(); };
