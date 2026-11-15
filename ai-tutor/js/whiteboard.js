// Whiteboard: sticky notes you can write on, drag, pin and delete

var whiteboard = document.querySelector(".whiteboard");
var noteCount = 0;
var topZ = 1;

function createNote() {
  var note = document.createElement("div");
  note.className = "note";

  var header = document.createElement("div");
  header.className = "note-header";

  var pin = document.createElement("button");
  pin.className = "note-pin";
  pin.textContent = "📌";
  pin.title = "Pin / unpin";
  header.appendChild(pin);

  var close = document.createElement("button");
  close.className = "note-close";
  close.textContent = "×";
  close.title = "Delete note";
  header.appendChild(close);

  var text = document.createElement("textarea");
  text.placeholder = "Write here...";

  note.appendChild(header);
  note.appendChild(text);
  whiteboard.appendChild(note);
  note.style.zIndex = ++topZ; // new note shows above all others

  // Start position: staggered so new notes don't sit exactly on top of each other
  var offset = (noteCount % 6) * 25;
  noteCount++;
  note.style.left = (20 + offset) + "px";
  note.style.top = (50 + offset) + "px";

  // Pin: fixes / releases the position
  pin.onclick = function () {
    note.classList.toggle("pinned");
  };

  // Cross: deletes the note
  close.onclick = function () {
    note.remove();
  };

  // Drag using the top bar, only inside the whiteboard
  var dragging = false;
  var startX, startY, startLeft, startTop;

  header.onpointerdown = function (e) {
    if (note.classList.contains("pinned") || e.target === pin || e.target === close) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = note.offsetLeft;
    startTop = note.offsetTop;
    header.setPointerCapture(e.pointerId);
    note.style.zIndex = ++topZ; // bring to front
  };

  header.onpointermove = function (e) {
    if (!dragging) return;
    var left = startLeft + (e.clientX - startX);
    var top = startTop + (e.clientY - startY);

    // Keep the note inside the whiteboard
    var maxLeft = whiteboard.clientWidth - note.offsetWidth;
    var maxTop = whiteboard.clientHeight - note.offsetHeight;
    note.style.left = Math.max(0, Math.min(left, maxLeft)) + "px";
    note.style.top = Math.max(0, Math.min(top, maxTop)) + "px";
  };

  header.onpointerup = function () { dragging = false; };

  text.focus();
}

document.getElementById("newNote").onclick = createNote;
