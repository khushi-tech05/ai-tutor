// Switching between whole screens: home, login, link-child, student dashboard, parent portal

var homeScreen = document.getElementById("home");
var dashboardScreen = document.getElementById("dashboard");
var SCREENS = ["home", "authScreen", "profileScreen", "linkScreen", "dashboard", "parentApp"];

function showScreen(id) {
  SCREENS.forEach(function (s) {
    document.getElementById(s).classList.toggle("hidden", s !== id);
  });
}

function showHome() { showScreen("home"); }

function showDashboard() {
  showView("dashboard");
  showScreen("dashboard");
}
