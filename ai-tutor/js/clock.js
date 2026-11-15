// Live date and time shown in the calendar box

function updateClock() {
  var now = new Date();
  document.getElementById("monthText").textContent =
    now.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  document.getElementById("dayText").textContent = now.getDate();
  document.getElementById("weekdayText").textContent =
    now.toLocaleDateString("en-IN", { weekday: "long" });
  document.getElementById("timeText").textContent =
    now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

updateClock();
setInterval(updateClock, 1000);
