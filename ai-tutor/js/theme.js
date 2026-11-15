// Comfort controls: colour theme (Calm / Paper / Night) and Focus mode.
// The choice is remembered in the browser; if storage is blocked the page still works.

var THEMES = ["calm", "paper", "night"];

function applyTheme(name) {
  if (THEMES.indexOf(name) === -1) name = "calm";
  document.documentElement.setAttribute("data-theme", name);
  document.querySelectorAll(".theme-btn").forEach(function (b) {
    b.classList.toggle("on", b.dataset.themeChoice === name);
  });
  try { localStorage.setItem("aiTutorTheme", name); } catch (e) {}
}

document.querySelectorAll(".theme-btn").forEach(function (b) {
  b.onclick = function () { applyTheme(b.dataset.themeChoice); };
});

var currentTheme = "calm";
try { currentTheme = localStorage.getItem("aiTutorTheme") || "calm"; } catch (e) {}
applyTheme(currentTheme);

// Focus mode hides the sidebar so only the content is left on screen
function setFocusMode(on) {
  document.getElementById("dashboard").classList.toggle("focus-mode", on);
}
document.getElementById("focusBtn").onclick = function () { setFocusMode(true); };
document.getElementById("focusExit").onclick = function () { setFocusMode(false); };
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") setFocusMode(false);
});
