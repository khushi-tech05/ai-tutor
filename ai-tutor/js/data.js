// Sample data. Later this will come from the server / database.

// Same pseudo-random numbers every time, so the sample looks the same on every load
function seededRandom(seed) {
  return function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

// "2026-11-06" style key for a date (local time)
function dateKey(d) {
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

// { "2026-11-06": 95, ... }  ->  minutes spent logged in on each day
function buildSampleLoginHistory() {
  var rand = seededRandom(42);
  var history = {};
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  for (var i = 0; i < 365; i++) { // keeps 1 year of records
    var d = new Date(today);
    d.setDate(today.getDate() - i);

    // Logged in every day for the last 80 days, then now and then before that
    var loggedIn = i < 80 || (i > 80 && rand() < 0.6);
    if (loggedIn) {
      history[dateKey(d)] = 15 + Math.floor(rand() * 165); // 15 to 179 minutes
    }
  }
  return history;
}

// The student currently being shown. It is filled in after login (see js/auth.js and js/api.js).
var student = null;
