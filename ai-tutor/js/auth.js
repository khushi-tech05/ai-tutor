// Login, sign-up, starting each part of the app after login, and recording study time.
// Runs last, because it needs every other file to be loaded.

var currentUser = null;      // { id, email, role, name, phone } - who is logged in
var authRole = "student";    // which button was pressed on the home screen
var authMode = "login";      // "login" or "signup"
var activityTimer = null;

var authMsg = document.getElementById("authMsg");

// ---------- Login / sign-up screen ----------

function openAuth(role) {
  authRole = role;
  authMode = "login";
  drawAuth();
  showScreen("authScreen");
  document.getElementById("aEmail").focus();
}

function drawAuth() {
  var signup = authMode === "signup";
  document.getElementById("authTitle").textContent = (authRole === "parent" ? "Parent " : "Student ") + (signup ? "sign up" : "login");
  document.getElementById("tabLogin").classList.toggle("active", !signup);
  document.getElementById("tabSignup").classList.toggle("active", signup);
  document.getElementById("nameRow").classList.toggle("hidden", !signup);
  document.getElementById("authSubmit").textContent = signup ? "Create account" : "Log in";
  document.getElementById("aPass").autocomplete = signup ? "new-password" : "current-password";
  authMsg.textContent = "";
  authMsg.classList.remove("ok");

  var hint = document.getElementById("authHint");
  if (api.mode === "demo" && !signup) {
    hint.textContent = authRole === "parent"
      ? "Demo account: parent@example.com / demo1234"
      : "Demo account: krishna@example.com / demo1234";
  } else {
    hint.textContent = "";
  }
}

async function submitAuth() {
  var name = document.getElementById("aName").value.trim();
  var email = document.getElementById("aEmail").value.trim();
  var pass = document.getElementById("aPass").value;
  var signup = authMode === "signup";
  var button = document.getElementById("authSubmit");

  if (signup && !name) return authError("Please type your full name.");
  if (email.indexOf("@") < 1) return authError("Please type a valid email address.");
  if (pass.length < 6) return authError("The password must be at least 6 characters.");

  button.disabled = true;
  authError("");
  try {
    if (signup) {
      var r = await api.signUp(email, pass, name, authRole);
      if (r.needsConfirm) {
        authMode = "login";
        drawAuth();
        authMsg.textContent = "Account created. Please open the confirmation email we sent you, then log in here.";
        authMsg.classList.add("ok");
        return;
      }
    } else {
      await api.logIn(email, pass);
    }
    var user = await api.getSession();
    if (!user) throw new Error("Could not load your account. Please try again.");
    if (user.role !== authRole) {
      await api.logOut();
      throw new Error("This is a " + user.role + " account. Please use the " + (user.role === "parent" ? "Parent" : "Student") + " button.");
    }
    document.getElementById("aPass").value = "";
    await enterApp(user);
  } catch (e) {
    authError(e.message);
  } finally {
    button.disabled = false;
  }
}

function authError(text) {
  authMsg.classList.remove("ok");
  authMsg.textContent = text;
}

// ---------- Starting the right part of the app ----------

async function enterApp(user) {
  currentUser = user;
  if (user.role === "student") {
    student = await api.loadMyStudent();
    if (!student) throw new Error("No student record was found for this account.");
    if (!student.profileDone) {            // a brand-new student: ask for board and class first (js/profile-setup.js)
      showProfileSetup(false);
      return;
    }
    syllabusError = "";
    try { await ensureSyllabus(student.board, student.grade, false); } catch (e) { console.warn(e.message); }
    openStudentApp();
  } else {
    var children = await api.loadChildren();
    if (children.length === 0) {
      document.getElementById("linkCode").value = "";
      document.getElementById("linkMsg").textContent = "";
      showScreen("linkScreen");
      return;
    }
    await enterParent(children);
  }
}

// Opens the student area (used after login and after the profile is set up or changed)
function openStudentApp() {
  initStudentApp();
  showDashboard();
  if (!activityTimer) startActivityTracker();
}

// Every student page draws itself from `student`, so this runs after the data has loaded
function initStudentApp() {
  document.querySelectorAll(".whiteboard .note").forEach(function (n) { n.remove(); });   // notes are not saved yet
  document.getElementById("dashboard").classList.remove("focus-mode");
  document.querySelector("#dashboard .user-box").textContent = student.name;
  renderProfile();
  renderSyllabus();
  renderAttendance();
  showMenu();
  renderMaterials();
  buildChatbot();
  showGamesMenu();
}

async function logoutNow() {
  stopActivityTracker();
  try { await api.logOut(); } catch (e) {}
  currentUser = null;
  student = null;
  showHome();
}

// ---------- Recording how long the student studies ----------
// One minute is added for every minute the page is open and visible. Needs the student to be logged in.

function startActivityTracker() {
  stopActivityTracker();
  function tick() {
    if (document.hidden || !student) return;
    var today = dateKey(new Date());
    student.loginHistory[today] = (student.loginHistory[today] || 0) + 1;
    document.getElementById("streakCount").textContent = calculateStats().current;
    api.addMinutes(student.id, today, 1).catch(function (e) { console.warn("Could not save study time:", e.message); });
  }
  tick();   // counts the login itself
  activityTimer = setInterval(tick, 60000);
}

function stopActivityTracker() {
  if (activityTimer) { clearInterval(activityTimer); activityTimer = null; }
}

// Called by quizzes.js when a student submits a quiz
window.recordQuiz = function (title, items) {
  if (!currentUser || currentUser.role !== "student" || !student) return;
  api.recordQuiz(student.id, title, items).catch(function (e) { console.warn("Could not save quiz result:", e.message); });
};

// ---------- Buttons ----------

document.getElementById("parentBtn").onclick = function () { openAuth("parent"); };
document.getElementById("studentBtn").onclick = function () { openAuth("student"); };
document.getElementById("authBack").onclick = showHome;
document.getElementById("tabLogin").onclick = function () { authMode = "login"; drawAuth(); };
document.getElementById("tabSignup").onclick = function () { authMode = "signup"; drawAuth(); };
document.getElementById("authSubmit").onclick = submitAuth;
["aName", "aEmail", "aPass"].forEach(function (id) {
  document.getElementById(id).onkeydown = function (e) { if (e.key === "Enter") submitAuth(); };
});
document.getElementById("logoutBtn").onclick = logoutNow;
document.getElementById("parentLogout").onclick = logoutNow;
document.getElementById("linkLogout").onclick = logoutNow;

async function doLink(codeBox, msgBox, then) {
  var code = codeBox.value.trim();
  if (!code) { msgBox.textContent = "Please type the Student ID."; return; }
  msgBox.textContent = "";
  try {
    await api.linkChild(code);
    codeBox.value = "";
    await then();
  } catch (e) {
    msgBox.textContent = e.message;
  }
}
document.getElementById("linkBtn").onclick = function () {
  doLink(document.getElementById("linkCode"), document.getElementById("linkMsg"), function () { return enterApp(currentUser); });
};
document.getElementById("linkCode").onkeydown = function (e) { if (e.key === "Enter") document.getElementById("linkBtn").click(); };

// ---------- First thing that happens when the website opens ----------

async function boot() {
  if (api.mode === "demo") document.getElementById("demoNote").classList.remove("hidden");
  try {
    var user = await api.getSession();   // already logged in from before? go straight in
    if (user) await enterApp(user);
  } catch (e) {
    console.error(e);
    showHome();
  }
}
boot();
