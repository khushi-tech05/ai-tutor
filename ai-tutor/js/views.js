// Switching between pages inside the dashboard (Dashboard, Profile, Attendance...)

var viewLinks = document.querySelectorAll(".menu [data-view]");

function showView(name) {
  document.querySelectorAll(".view").forEach(function (v) {
    v.classList.add("hidden");
  });
  document.getElementById(name + "View").classList.remove("hidden");

  if (name === "attendance" && window.student) renderAttendance();

  viewLinks.forEach(function (link) {
    link.classList.toggle("active", link.dataset.view === name);
  });
}

viewLinks.forEach(function (link) {
  link.onclick = function () { showView(link.dataset.view); };
});
