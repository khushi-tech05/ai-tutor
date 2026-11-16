// Profile page: fills in the student's details

function renderProfile() {
  var box = document.getElementById("profileContent");
  box.innerHTML = "";

  var card = document.createElement("div");
  card.className = "profile-card";

  var avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = student.name.charAt(0);
  card.appendChild(avatar);

  var name = document.createElement("h3");
  name.textContent = student.name;
  card.appendChild(name);

  var rows = [
    ["Role", "Student"],
    ["Student ID", student.studentId],
    ["Email", student.email],
    ["Board", student.board],
    ["Class", student.className],
    ["Joined", student.joined],
    ["Subjects", student.subjects.join(", ")],
    ["About", student.about]
  ];

  rows.forEach(function (r) {
    var row = document.createElement("div");
    row.className = "profile-row";

    var label = document.createElement("span");
    label.className = "profile-label";
    label.textContent = r[0];

    var value = document.createElement("span");
    value.textContent = r[1];

    row.appendChild(label);
    row.appendChild(value);
    card.appendChild(row);
  });

  box.appendChild(card);

  var hint = document.createElement("p");
  hint.className = "stat-label";
  hint.textContent = "Your parent needs your Student ID to link your account to theirs.";
  box.appendChild(hint);

  var change = document.createElement("button");
  change.className = "quiz-btn secondary";
  change.textContent = "Change board or class";
  change.onclick = function () { showProfileSetup(true); };
  box.appendChild(change);
}
