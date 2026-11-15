// Games page: small games for a study break.
//   Tic-Tac-Toe, Typing Test, Crossword, Memory Game, Jumbled Words, Reaction Test
// Uses helpers from quizzes.js (el, shuffle).

var gamesBox = document.getElementById("gamesContent");
var gameTimer = null;       // the running timer of the current game (if any)

var GAME_LIST = [
  { id: "ttt", name: "Tic-Tac-Toe", about: "Play the computer on Easy, Medium or Impossible. Keep score across rounds.", start: gameTicTacToe },
  { id: "typing", name: "Typing Test", about: "Type the words as fast and as accurately as you can in 30 seconds.", start: gameTyping },
  { id: "crossword", name: "Crossword", about: "A fresh general-knowledge crossword every time you play.", start: gameCrossword },
  { id: "memory", name: "Memory Game", about: "Flip the cards and find all the matching pairs in the fewest moves.", start: gameMemory },
  { id: "jumbled", name: "Jumbled Words", about: "Unscramble the letters. Easy, Medium and Hard levels with a clue for every word.", start: gameJumbled },
  { id: "reaction", name: "Reaction Test", about: "Press Enter (or click) the moment the box turns green.", start: gameReaction }
];

// ---------- Helpers ----------

var gameKeyHandler = null;  // keyboard handler of the current game (if any)

function stopGameTimer() {
  if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
  if (gameKeyHandler) { document.removeEventListener("keydown", gameKeyHandler); gameKeyHandler = null; }
}

// Runs a repeating timer that also stops itself if the student leaves the Games page
function startGameTimer(fn, ms) {
  stopGameTimer();
  gameTimer = setInterval(function () {
    if (document.getElementById("gamesView").classList.contains("hidden")) return stopGameTimer();
    fn();
  }, ms);
}

// Opens a game screen with a title and a Back button; returns the area to draw in
function openGame(game) {
  stopGameTimer();
  gamesBox.innerHTML = "";
  var top = el("div", "game-top");
  var back = el("button", "quiz-btn secondary", "← All games");
  back.onclick = showGamesMenu;
  top.appendChild(back);
  top.appendChild(el("span", "game-title", game.name));
  gamesBox.appendChild(top);
  var area = el("div", "subject-card game-area");
  gamesBox.appendChild(area);
  return area;
}

function endButtons(area, game) {
  var row = el("div", "game-end-buttons");
  var again = el("button", "quiz-btn", "Play again");
  again.onclick = function () { game.start(game); };
  var menu = el("button", "quiz-btn secondary", "All games");
  menu.onclick = showGamesMenu;
  row.appendChild(again);
  row.appendChild(menu);
  area.appendChild(row);
}

function gameById(id) { return GAME_LIST.filter(function (g) { return g.id === id; })[0]; }

// ---------- Menu ----------

function showGamesMenu() {
  stopGameTimer();
  gamesBox.innerHTML = "";
  var grid = el("div", "game-grid");
  GAME_LIST.forEach(function (g) {
    var card = el("button", "game-card");
    card.appendChild(el("span", "game-card-name", g.name));
    card.appendChild(el("span", "game-card-about", g.about));
    card.onclick = function () { g.start(g); };
    grid.appendChild(card);
  });
  gamesBox.appendChild(grid);
}

// ---------- Tic-Tac-Toe (three difficulty levels, like the popular Google version) ----------

var TTT_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
var tttLevel = "medium";                       // "easy", "medium" or "impossible"
var tttTotals = { you: 0, ties: 0, computer: 0 };   // scoreboard for this session

function tttWinningLine(b) {
  for (var i = 0; i < TTT_LINES.length; i++) {
    var l = TTT_LINES[i];
    if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return l;
  }
  return null;
}

function tttWinner(b) {
  var line = tttWinningLine(b);
  if (line) return b[line[0]];
  return b.indexOf("") === -1 ? "draw" : null;
}

// Perfect play (used only on "Impossible"): the computer wins as fast as it can and never loses.
function tttScore(b, turn, me, you, depth) {
  var w = tttWinner(b);
  if (w === me) return 10 - depth;
  if (w === you) return depth - 10;
  if (w === "draw") return 0;
  var best = turn === me ? -100 : 100;
  for (var i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = turn;
    var score = tttScore(b, turn === me ? you : me, me, you, depth + 1);
    b[i] = "";
    best = turn === me ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

function tttFreeCells(b) {
  var free = [];
  for (var i = 0; i < 9; i++) if (!b[i]) free.push(i);
  return free;
}

// A move that completes three in a row for `who`, or -1
function tttFinishingMove(b, who) {
  var free = tttFreeCells(b);
  for (var k = 0; k < free.length; k++) {
    b[free[k]] = who;
    var w = tttWinningLine(b);
    b[free[k]] = "";
    if (w) return free[k];
  }
  return -1;
}

function tttRandom(list) { return list[Math.floor(Math.random() * list.length)]; }

function tttComputerMove(b, me, you, level) {
  var free = tttFreeCells(b);

  if (level === "easy") {
    // plays almost randomly, only grabs a win when it happens to see one 1 time in 3
    var win = tttFinishingMove(b, me);
    if (win !== -1 && Math.random() < 0.33) return win;
    return tttRandom(free);
  }

  if (level === "medium") {
    // wins when it can and blocks the student's win, but otherwise plays casually
    var winNow = tttFinishingMove(b, me);
    if (winNow !== -1) return winNow;
    var block = tttFinishingMove(b, you);
    if (block !== -1 && Math.random() < 0.85) return block;     // sometimes misses a block
    if (!b[4] && Math.random() < 0.5) return 4;
    return tttRandom(free);
  }

  // impossible
  var bestScore = -100, bestMoves = [];
  free.forEach(function (i) {
    b[i] = me;
    var sc = tttScore(b, you, me, you, 1);
    b[i] = "";
    if (sc > bestScore) { bestScore = sc; bestMoves = [i]; } else if (sc === bestScore) bestMoves.push(i);
  });
  return tttRandom(bestMoves);
}

function gameTicTacToe(game) {
  var area = openGame(game);
  area.appendChild(el("p", null, "Pick a difficulty, then pick your side. X always goes first."));

  var levels = [["easy", "Easy"], ["medium", "Medium"], ["impossible", "Impossible"]];
  var levelRow = el("div", "typing-modes");
  levels.forEach(function (l) {
    var b = el("button", "section-tab" + (l[0] === tttLevel ? " active" : ""), l[1]);
    b.onclick = function () {
      tttLevel = l[0];
      levelRow.querySelectorAll("button").forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
    };
    levelRow.appendChild(b);
  });
  area.appendChild(levelRow);

  var choose = el("div", "game-end-buttons");
  var asX = el("button", "quiz-btn", "Play as X (I go first)");
  var asO = el("button", "quiz-btn secondary", "Play as O (computer goes first)");
  asX.onclick = function () { playTicTacToe(game, "X"); };
  asO.onclick = function () { playTicTacToe(game, "O"); };
  choose.appendChild(asX);
  choose.appendChild(asO);
  area.appendChild(choose);
}

function playTicTacToe(game, you) {
  var area = openGame(game);
  var me = you === "X" ? "O" : "X";       // the computer
  var board = ["", "", "", "", "", "", "", "", ""];
  var over = false;
  var round = {};                         // lets us ignore a late computer move after Restart/Quit

  var levelName = { easy: "Easy", medium: "Medium", impossible: "Impossible" }[tttLevel];
  var score = el("div", "ttt-score");
  area.appendChild(score);
  var status = el("div", "game-bar");
  area.appendChild(status);
  var grid = el("div", "ttt-grid");
  area.appendChild(grid);
  var cells = [];

  var buttons = el("div", "game-end-buttons");
  var restart = el("button", "quiz-btn", "Restart");
  restart.onclick = function () { playTicTacToe(game, you); };
  var quit = el("button", "quiz-btn secondary", "Quit");
  quit.onclick = showGamesMenu;
  buttons.appendChild(restart);
  buttons.appendChild(quit);
  area.appendChild(buttons);

  function drawScore() {
    score.textContent = "Level: " + levelName + "     You (" + you + "): " + tttTotals.you +
      "     Ties: " + tttTotals.ties + "     Computer (" + me + "): " + tttTotals.computer;
  }

  function draw(line) {
    cells.forEach(function (c, i) {
      c.textContent = board[i];
      c.disabled = over || !!board[i];
      c.classList.toggle("x", board[i] === "X");
      c.classList.toggle("o", board[i] === "O");
      c.classList.toggle("win", !!line && line.indexOf(i) !== -1);
    });
  }

  function check() {
    var w = tttWinner(board);
    if (!w) return false;
    over = true;
    if (w === you) { tttTotals.you++; status.textContent = "You win! 🎉"; }
    else if (w === me) { tttTotals.computer++; status.textContent = "The computer wins this round."; }
    else { tttTotals.ties++; status.textContent = "It's a tie!"; }
    draw(tttWinningLine(board));
    drawScore();
    restart.textContent = "Play again";
    return true;
  }

  function computerTurn() {
    status.textContent = "Computer is thinking...";
    setTimeout(function () {
      if (over || round.cancelled || document.getElementById("gamesView").classList.contains("hidden")) return;
      board[tttComputerMove(board, me, you, tttLevel)] = me;
      draw();
      if (!check()) status.textContent = "Your turn (" + you + ")";
    }, 450);
  }

  for (var i = 0; i < 9; i++) {
    (function (i) {
      var c = el("button", "ttt-cell");
      c.onclick = function () {
        if (over || board[i] || status.textContent.indexOf("thinking") !== -1) return;
        board[i] = you;
        draw();
        if (check()) return;
        computerTurn();
      };
      cells.push(c);
      grid.appendChild(c);
    })(i);
  }

  // cancel any pending computer move when the board is replaced
  restart.addEventListener("click", function () { round.cancelled = true; });
  quit.addEventListener("click", function () { round.cancelled = true; });

  drawScore();
  draw();
  if (you === "O") computerTurn(); else status.textContent = "Your turn (X)";
}

// ---------- Typing Test ----------

var TYPING_WORDS = ("the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is was are were been has had did said each tell does set three " +
  "want air play small end put home read hand port large spell add even land here must big high such follow act why ask men change went light kind off need house picture try again animal point mother world near build self earth father head stand own page should country found answer school grow study still learn plant cover food sun four between state keep eye never last let thought city tree cross farm hard start might story saw far sea draw left late run while press close night real life few north open seem together next white children begin got walk example ease paper group always music those both mark often letter until mile river car feet care second book carry took science eat room friend began idea fish mountain stop once base hear horse cut sure watch color face wood main enough plain girl usual young ready above ever red list though feel talk bird soon body dog family direct pose leave song measure door product black short numeral class wind question happen complete ship area half rock order fire south problem piece told knew pass since top whole king space heard best hour better true during hundred five remember step early hold west ground interest reach fast verb sing listen six table travel less morning ten simple several vowel toward war lay against pattern slow center love person money serve appear road map rain rule govern pull cold notice voice unit power town fine certain fly fall lead cry dark machine note wait plan figure star box noun field rest correct able pound done beauty drive stood contain front teach week final gave green oh quick develop ocean warm free minute strong special mind behind clear tail produce fact street inch multiply nothing course stay wheel full force blue object decide surface deep moon island foot system busy test record boat common gold possible plane stead dry wonder laugh thousand ago ran check game shape equate hot miss brought heat snow tire bring yes distant fill east paint language among").split(" ");

function gameTyping(game) {
  var area = openGame(game);
  var duration = 30;

  area.appendChild(el("p", null, "You have 30 seconds. Just start typing - space moves to the next word and Backspace fixes mistakes."));

  var stats = el("div", "typing-stats");
  area.appendChild(stats);
  var box = el("div", "typing-box");
  area.appendChild(box);
  var words = el("div", "typing-words");
  box.appendChild(words);
  var input = document.createElement("input");     // invisible: only used to catch the keys
  input.className = "typing-input";
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  box.appendChild(input);
  var hint = el("div", "typing-hint", "Click the box and start typing...");
  area.appendChild(hint);
  var result = el("div", null);
  area.appendChild(result);

  var list, typed, current, startedAt, left, keys, goodKeys, finished, spans;

  function reset() {
    stopGameTimer();
    list = shuffle(TYPING_WORDS).slice(0, 200);
    typed = [""];
    current = 0;
    startedAt = 0;
    left = duration;
    keys = 0;
    goodKeys = 0;
    finished = false;
    result.innerHTML = "";
    box.classList.remove("done");
    render();
    drawStats();
    input.value = "";
    input.focus();
    hint.style.display = "";
  }

  function correctChars() {
    var n = 0;
    for (var w = 0; w <= current && w < list.length; w++) {
      var t = typed[w] || "";
      for (var c = 0; c < t.length; c++) if (t.charAt(c) === list[w].charAt(c)) n++;
      if (w < current && t === list[w]) n++;          // the space after a correct word
    }
    return n;
  }

  function currentWpm() {
    if (!startedAt) return 0;
    var minutes = Math.max((Date.now() - startedAt) / 60000, 1 / 20);
    return Math.round(correctChars() / 5 / minutes);
  }

  function drawStats() {
    stats.textContent = "\u23F1 " + left + "s    WPM: " + (finished ? currentWpm() : currentWpm());
  }

  function render() {
    words.innerHTML = "";
    spans = [];
    list.forEach(function (word, w) {
      var wordEl = el("span", "tw");
      var t = typed[w] || "";
      for (var c = 0; c < word.length; c++) {
        var ch = el("span", "tc", word.charAt(c));
        if (c < t.length) ch.className += t.charAt(c) === word.charAt(c) ? " ok" : " bad";
        if (w === current && c === t.length) ch.className += " caret";
        wordEl.appendChild(ch);
      }
      for (var e = word.length; e < t.length; e++) wordEl.appendChild(el("span", "tc bad extra", t.charAt(e)));
      if (w === current && t.length >= word.length) wordEl.lastChild.className += " caret-after";
      if (w < current && t !== word) wordEl.className += " wrong-word";
      words.appendChild(wordEl);
      words.appendChild(document.createTextNode(" "));
      spans.push(wordEl);
    });
    // keep the current word on the second visible line
    var top = spans[current].offsetTop - 38;
    words.scrollTop = top > 0 ? top : 0;
  }

  function finish() {
    finished = true;
    stopGameTimer();
    var minutes = duration / 60;
    var wpm = Math.round(correctChars() / 5 / minutes);
    var acc = keys ? Math.round(goodKeys * 100 / keys) : 0;
    box.classList.add("done");
    input.blur();
    result.innerHTML = "";
    result.appendChild(el("h3", null, "Time's up!"));
    var big = el("div", "typing-result");
    big.appendChild(el("div", null, wpm + " WPM"));
    big.appendChild(el("div", null, acc + "% accuracy"));
    result.appendChild(big);
    result.appendChild(el("p", null, "Correct characters: " + correctChars() + "   Keystrokes: " + keys));
    endButtons(result, game);
    drawStats();
  }

  function begin() {
    startedAt = Date.now();
    hint.style.display = "none";
    startGameTimer(function () {
      left = duration - Math.floor((Date.now() - startedAt) / 1000);
      if (left <= 0) { left = 0; finish(); } else drawStats();
    }, 250);
  }

  input.onkeydown = function (e) {
    if (finished || e.ctrlKey || e.metaKey || e.altKey) return;
    var key = e.key;
    if (key === "Tab" || key === "Enter") return;
    if (key === "Backspace") {
      e.preventDefault();
      if (typed[current].length > 0) typed[current] = typed[current].slice(0, -1);
      render();
      return;
    }
    if (key.length !== 1) return;
    e.preventDefault();
    if (!startedAt) begin();
    if (key === " ") {
      if (typed[current] === "") return;
      keys++;
      if (typed[current] === list[current]) goodKeys++;
      current++;
      typed[current] = "";
    } else {
      keys++;
      if (key === list[current].charAt(typed[current].length)) goodKeys++;
      if (typed[current].length < list[current].length + 8) typed[current] += key;
    }
    render();
    drawStats();
  };
  box.onclick = function () { if (!finished) input.focus(); };

  reset();
}

// ---------- Crossword ----------
// A new puzzle is built each time from this list of word + clue pairs (general knowledge, just for fun).

var CROSSWORD_WORDS = [
  ["ELEPHANT", "Largest animal that walks on land"], ["PENGUIN", "Flightless bird that lives in Antarctica"],
  ["GIRAFFE", "Tallest animal on Earth"], ["DOLPHIN", "Clever sea mammal that clicks and whistles"],
  ["KANGAROO", "Australian animal that hops"], ["TIGER", "Big striped jungle cat"],
  ["RIVER", "Flowing body of water that ends in the sea"], ["MOUNTAIN", "Everest is the highest one"],
  ["OCEAN", "Pacific or Atlantic"], ["DESERT", "Sahara is the biggest hot one"],
  ["PLANET", "Mars, Venus or Earth"], ["ROCKET", "Vehicle that carries astronauts to space"],
  ["GALAXY", "The Milky Way is one"], ["COMET", "Icy visitor with a glowing tail"],
  ["SUNRISE", "When the sun comes up in the morning"], ["GUITAR", "Six-stringed instrument"],
  ["PIANO", "Instrument with black and white keys"], ["DRUMS", "Hit with sticks in a band"],
  ["CRICKET", "Sport played with a bat, ball and wickets"], ["CHESS", "Board game with kings, queens and pawns"],
  ["PUZZLE", "Something you solve for fun"], ["BICYCLE", "Two-wheeled ride that you pedal"],
  ["TRAIN", "Runs on tracks and stops at stations"], ["AIRPLANE", "Flies passengers across the sky"],
  ["CASTLE", "Where a king or queen might live"], ["PIRATE", "Sailor who hunts for treasure"],
  ["DRAGON", "Mythical creature that breathes fire"], ["GARDEN", "Place where flowers and vegetables grow"],
  ["BANANA", "Yellow fruit that monkeys love"], ["MANGO", "The 'king of fruits' in India"],
  ["PIZZA", "Italian dish topped with cheese"], ["CHOCOLATE", "Sweet treat made from cocoa"],
  ["RAINBOW", "Seven colours in the sky after rain"], ["THUNDER", "Loud sound that follows lightning"],
  ["SUNFLOWER", "Tall yellow flower that follows the sun"], ["BUTTERFLY", "Insect that starts life as a caterpillar"],
  ["LIBRARY", "Place where you borrow books"], ["CAMERA", "Used to take photographs"],
  ["PILLOW", "Soft thing you rest your head on"], ["ISLAND", "Land surrounded by water"],
  ["VOLCANO", "Mountain that erupts with lava"], ["MAGNET", "Pulls iron towards it"],
  ["ROBOT", "Machine that follows instructions"], ["PARROT", "Colourful bird that can copy speech"],
  ["TREASURE", "What pirates bury on an island"], ["BALLOON", "Floats when filled with helium"],
  ["LANTERN", "Light you can carry, lit during Diwali"], ["JUNGLE", "Thick, hot forest full of wildlife"],
  ["ASTRONAUT", "Person who travels into space"], ["DINOSAUR", "Giant reptile that lived millions of years ago"],
  ["TELESCOPE", "Used to look at faraway stars"], ["SANDWICH", "Filling between two slices of bread"],
  ["FIREWORKS", "Colourful bursts in the night sky on Diwali"], ["SCOOTER", "Two-wheeler you ride standing or sitting"]
];

// Tries to lay the words out so that they cross each other. Returns the placed words.
function buildCrossword(entries) {
  var cells, dirs, placed;

  function key(r, c) { return r + "," + c; }

  function canPlace(word, r, c, dir) {
    var dr = dir === 0 ? 0 : 1, dc = dir === 0 ? 1 : 0, crossings = 0;
    if (cells[key(r - dr, c - dc)] || cells[key(r + dr * word.length, c + dc * word.length)]) return false;
    for (var i = 0; i < word.length; i++) {
      var rr = r + dr * i, cc = c + dc * i, here = cells[key(rr, cc)];
      if (here) {
        if (here !== word.charAt(i) || dirs[key(rr, cc)][dir]) return false;
        crossings++;
      } else if (cells[key(rr + dc, cc + dr)] || cells[key(rr - dc, cc - dr)]) {
        return false;      // would touch a neighbouring word sideways
      }
    }
    return crossings > 0;
  }

  function place(entry, r, c, dir) {
    var dr = dir === 0 ? 0 : 1, dc = dir === 0 ? 1 : 0;
    for (var i = 0; i < entry[0].length; i++) {
      var k = key(r + dr * i, c + dc * i);
      cells[k] = entry[0].charAt(i);
      dirs[k] = dirs[k] || {};
      dirs[k][dir] = true;
    }
    placed.push({ word: entry[0], clue: entry[1], r: r, c: c, dir: dir });
  }

  var best = [], bestQuality = -1;
  for (var attempt = 0; attempt < 300; attempt++) {
    cells = {}; dirs = {}; placed = [];
    var order = shuffle(entries);
    order.sort(function (a, b) { return b[0].length - a[0].length + (Math.random() - 0.5) * 3; });
    place(order[0], 0, 0, 0);
    order.slice(1).forEach(function (entry) {
      var options = [];
      placed.slice().forEach(function (p) {
        for (var i = 0; i < p.word.length; i++) {
          for (var j = 0; j < entry[0].length; j++) {
            if (p.word.charAt(i) !== entry[0].charAt(j)) continue;
            var dir = 1 - p.dir;
            var r = p.dir === 0 ? p.r - j : p.r + i;
            var c = p.dir === 0 ? p.c + i : p.c - j;
            if (canPlace(entry[0], r, c, dir)) options.push([r, c, dir]);
          }
        }
      });
      if (options.length) {
        var o = options[Math.floor(Math.random() * options.length)];
        place(entry, o[0], o[1], o[2]);
      }
    });
    var minR = 99, maxR = -99, minC = 99, maxC = -99;
    placed.forEach(function (p) {
      var endR = p.dir === 1 ? p.r + p.word.length - 1 : p.r, endC = p.dir === 0 ? p.c + p.word.length - 1 : p.c;
      minR = Math.min(minR, p.r); maxR = Math.max(maxR, endR); minC = Math.min(minC, p.c); maxC = Math.max(maxC, endC);
    });
    var area = (maxR - minR + 1) * (maxC - minC + 1);
    var fits = maxR - minR < 13 && maxC - minC < 13;
    var quality = placed.length * 1000 - area;       // more words first, then a tighter grid
    if (fits && placed.length >= 5 && quality > bestQuality) {
      bestQuality = quality;
      best = placed.map(function (p) { return { word: p.word, clue: p.clue, r: p.r - minR, c: p.c - minC, dir: p.dir }; });
    }
  }
  return best;
}

function gameCrossword(game) {
  var area = openGame(game);
  var words = [];
  while (words.length < 6) words = buildCrossword(shuffle(CROSSWORD_WORDS).slice(0, 12));

  // grid size and the letter of each cell
  var rows = 0, cols = 0, solution = {};
  words.forEach(function (w) {
    for (var i = 0; i < w.word.length; i++) {
      var r = w.r + (w.dir === 1 ? i : 0), c = w.c + (w.dir === 0 ? i : 0);
      solution[r + "," + c] = w.word.charAt(i);
      rows = Math.max(rows, r + 1);
      cols = Math.max(cols, c + 1);
    }
  });

  // numbers: reading order over the cells where a word starts
  var numberAt = {}, next = 1;
  for (var r = 0; r < rows; r++) {
    for (var c = 0; c < cols; c++) {
      var starts = words.filter(function (w) { return w.r === r && w.c === c; });
      if (starts.length) { numberAt[r + "," + c] = next; starts.forEach(function (w) { w.number = next; }); next++; }
    }
  }

  area.appendChild(el("p", null, "Click a square and type. Click the same square again (or press Space) to switch between across and down. Use the arrow keys to move."));

  var layout = el("div", "cw-layout");
  area.appendChild(layout);
  var gridBox = el("div", "cw-grid");
  gridBox.style.gridTemplateColumns = "repeat(" + cols + ", 38px)";
  layout.appendChild(gridBox);

  var inputs = {};          // "r,c" -> input element
  var active = { r: -1, c: -1, dir: 0 };

  for (var rr = 0; rr < rows; rr++) {
    for (var cc = 0; cc < cols; cc++) {
      (function (r, c) {
        var k = r + "," + c;
        if (!solution[k]) { gridBox.appendChild(el("div", "cw-block")); return; }
        var cell = el("div", "cw-cell");
        if (numberAt[k]) cell.appendChild(el("span", "cw-num", String(numberAt[k])));
        var input = document.createElement("input");
        input.maxLength = 1;
        input.autocomplete = "off";
        input.spellcheck = false;
        input.dataset.key = k;
        input.onfocus = function () { setActive(r, c, active.r === r && active.c === c ? active.dir : null); };
        input.onmousedown = function () {
          if (document.activeElement === input) { active.dir = 1 - active.dir; highlight(); }
        };
        input.onkeydown = function (e) { keyPressed(e, r, c); };
        input.oninput = function () { input.value = input.value.toUpperCase().replace(/[^A-Z]/g, ""); };
        cell.appendChild(input);
        gridBox.appendChild(cell);
        inputs[k] = input;
      })(rr, cc);
    }
  }

  // clue lists
  var clues = el("div", "cw-clues");
  layout.appendChild(clues);
  [["Across", 0], ["Down", 1]].forEach(function (d) {
    clues.appendChild(el("h4", null, d[0]));
    words.filter(function (w) { return w.dir === d[1]; })
      .sort(function (a, b) { return a.number - b.number; })
      .forEach(function (w) {
        var line = el("div", "cw-clue", w.number + ". " + w.clue + " (" + w.word.length + ")");
        line.onclick = function () { active.dir = w.dir; inputs[w.r + "," + w.c].focus(); setActive(w.r, w.c, w.dir); };
        w.clueEl = line;
        clues.appendChild(line);
      });
  });

  function wordAt(r, c, dir) {
    return words.filter(function (w) {
      var len = w.word.length;
      return w.dir === dir && (dir === 0 ? (w.r === r && c >= w.c && c < w.c + len) : (w.c === c && r >= w.r && r < w.r + len));
    })[0];
  }

  function setActive(r, c, dir) {
    active.r = r; active.c = c;
    if (dir === null || dir === undefined) active.dir = active.dir;
    else active.dir = dir;
    if (!wordAt(r, c, active.dir)) active.dir = 1 - active.dir;
    highlight();
  }

  function highlight() {
    Object.keys(inputs).forEach(function (k) { inputs[k].parentNode.classList.remove("cw-active", "cw-current"); });
    words.forEach(function (w) { w.clueEl.classList.remove("cw-clue-on"); });
    var w = wordAt(active.r, active.c, active.dir);
    if (!w) return;
    for (var i = 0; i < w.word.length; i++) {
      var k = (w.r + (w.dir === 1 ? i : 0)) + "," + (w.c + (w.dir === 0 ? i : 0));
      inputs[k].parentNode.classList.add("cw-active");
    }
    inputs[active.r + "," + active.c].parentNode.classList.add("cw-current");
    w.clueEl.classList.add("cw-clue-on");
  }

  function move(r, c, dr, dc) {
    var nr = r + dr, nc = c + dc;
    while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      if (inputs[nr + "," + nc]) { inputs[nr + "," + nc].focus(); return true; }
      nr += dr; nc += dc;
    }
    return false;
  }

  function keyPressed(e, r, c) {
    var input = inputs[r + "," + c];
    var step = active.dir === 0 ? [0, 1] : [1, 0];
    if (e.key === "ArrowRight") { e.preventDefault(); move(r, c, 0, 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); move(r, c, 0, -1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(r, c, 1, 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(r, c, -1, 0); }
    else if (e.key === " ") { e.preventDefault(); active.dir = 1 - active.dir; setActive(r, c, active.dir); }
    else if (e.key === "Backspace") {
      e.preventDefault();
      input.parentNode.classList.remove("cw-wrong");
      if (input.value) input.value = "";
      else move(r, c, -step[0], -step[1]);
    } else if (/^[a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      input.value = e.key.toUpperCase();
      input.parentNode.classList.remove("cw-wrong");
      move(r, c, step[0], step[1]);
      checkSolved(false);
    }
  }

  var message = el("div", "quiz-message cw-message");
  var tools = el("div", "game-end-buttons");
  function tool(label, secondary, fn) {
    var b = el("button", "quiz-btn" + (secondary ? " secondary" : ""), label);
    b.onclick = fn;
    tools.appendChild(b);
  }

  function checkSolved(showMessage) {
    var wrong = 0, empty = 0;
    Object.keys(inputs).forEach(function (k) {
      var v = inputs[k].value;
      if (!v) empty++; else if (v !== solution[k]) wrong++;
    });
    if (wrong === 0 && empty === 0) {
      message.textContent = "🎉 Solved! Well done!";
      message.className = "quiz-message cw-message cw-solved";
      return true;
    }
    if (showMessage) {
      message.className = "quiz-message cw-message";
      message.textContent = wrong ? wrong + " letter" + (wrong > 1 ? "s are" : " is") + " wrong (shown in red)." + (empty ? " " + empty + " still empty." : "") :
        "No mistakes so far! " + empty + " square" + (empty > 1 ? "s" : "") + " still empty.";
    }
    return false;
  }

  tool("Check", false, function () {
    Object.keys(inputs).forEach(function (k) {
      var v = inputs[k].value;
      inputs[k].parentNode.classList.toggle("cw-wrong", !!v && v !== solution[k]);
    });
    checkSolved(true);
  });
  tool("Reveal letter", true, function () {
    var k = active.r + "," + active.c;
    if (inputs[k]) { inputs[k].value = solution[k]; inputs[k].parentNode.classList.remove("cw-wrong"); checkSolved(false); }
  });
  tool("Reveal word", true, function () {
    // reveals the word that is highlighted (and whose clue is highlighted), wherever the cursor is in it
    var w = wordAt(active.r, active.c, active.dir);
    if (!w) { message.className = "quiz-message cw-message"; message.textContent = "Click a square first, then press Reveal word."; return; }
    for (var i = 0; i < w.word.length; i++) {
      var k = (w.r + (w.dir === 1 ? i : 0)) + "," + (w.c + (w.dir === 0 ? i : 0));
      inputs[k].value = solution[k];
      inputs[k].parentNode.classList.remove("cw-wrong");
    }
    message.className = "quiz-message cw-message";
    message.textContent = "Revealed: " + w.word + " (" + w.number + (w.dir === 0 ? " Across" : " Down") + ")";
    checkSolved(false);
  });
  tool("Reveal all", true, function () {
    Object.keys(inputs).forEach(function (k) { inputs[k].value = solution[k]; inputs[k].parentNode.classList.remove("cw-wrong"); });
    message.className = "quiz-message cw-message";
    message.textContent = "Here is the full solution. Try a new puzzle!";
  });
  tool("New puzzle", false, function () { gameCrossword(game); });
  tool("Quit", true, showGamesMenu);
  area.appendChild(tools);
  area.appendChild(message);

  var firstWord = words.slice().sort(function (a, b) { return a.number - b.number; })[0];
  inputs[firstWord.r + "," + firstWord.c].focus();
}

// ---------- Memory Game ----------

var MEMORY_SYMBOLS = ["🐶", "🐱", "🦊", "🐼", "🦁", "🐸", "🐵", "🦄", "🐢", "🐙", "🦋", "🐳", "🍎", "🍕", "⚽", "🚀"];
var memoryBest = {};      // best (fewest) moves per level, this session

function gameMemory(game) {
  var area = openGame(game);
  area.appendChild(el("p", null, "Flip two cards at a time and find all the matching pairs. Fewer moves is better! Pick a level:"));
  var row = el("div", "game-end-buttons");
  [["Easy (6 pairs)", 6, 4], ["Medium (8 pairs)", 8, 4], ["Hard (12 pairs)", 12, 6]].forEach(function (lv) {
    var b = el("button", "quiz-btn" + (lv[1] === 6 ? "" : " secondary"), lv[0]);
    b.onclick = function () { playMemory(game, lv[1], lv[2], lv[0].split(" ")[0]); };
    row.appendChild(b);
  });
  area.appendChild(row);
}

function playMemory(game, pairs, columns, levelName) {
  var area = openGame(game);
  var symbols = shuffle(MEMORY_SYMBOLS).slice(0, pairs);
  var deck = shuffle(symbols.concat(symbols));
  var state = { first: null, lock: false, moves: 0, found: 0, seconds: 0, started: false };

  var bar = el("div", "game-bar");
  var movesText = el("span", null), timeText = el("span", null);
  bar.appendChild(movesText);
  bar.appendChild(timeText);
  area.appendChild(bar);

  var grid = el("div", "mem-grid");
  grid.style.gridTemplateColumns = "repeat(" + columns + ", 70px)";
  area.appendChild(grid);
  var message = el("div", "quiz-message cw-message");
  area.appendChild(message);

  var buttons = el("div", "game-end-buttons");
  var restart = el("button", "quiz-btn", "Restart");
  restart.onclick = function () { playMemory(game, pairs, columns, levelName); };
  var change = el("button", "quiz-btn secondary", "Change level");
  change.onclick = function () { gameMemory(game); };
  var quit = el("button", "quiz-btn secondary", "Quit");
  quit.onclick = showGamesMenu;
  buttons.appendChild(restart);
  buttons.appendChild(change);
  buttons.appendChild(quit);
  area.appendChild(buttons);

  function draw() {
    movesText.textContent = "Moves: " + state.moves + "   Pairs: " + state.found + " / " + pairs;
    timeText.textContent = "⏱ " + state.seconds + "s" + (memoryBest[levelName] ? "   Best: " + memoryBest[levelName] + " moves" : "");
  }
  draw();

  deck.forEach(function (symbol) {
    var card = el("button", "mem-card", "");
    card.onclick = function () {
      if (state.lock || card.classList.contains("flipped") || card.classList.contains("matched")) return;
      if (!state.started) {
        state.started = true;
        startGameTimer(function () { state.seconds++; draw(); }, 1000);
      }
      card.classList.add("flipped");
      card.textContent = symbol;
      if (!state.first) { state.first = card; return; }

      state.moves++;
      var a = state.first, b = card;
      state.first = null;
      if (a.textContent === b.textContent) {
        a.classList.add("matched");
        b.classList.add("matched");
        state.found++;
        if (state.found === pairs) {
          stopGameTimer();
          if (!memoryBest[levelName] || state.moves < memoryBest[levelName]) memoryBest[levelName] = state.moves;
          message.className = "quiz-message cw-message cw-solved";
          message.textContent = "🎉 You found all pairs in " + state.moves + " moves and " + state.seconds + " seconds!";
          restart.textContent = "Play again";
        }
      } else {
        state.lock = true;
        setTimeout(function () {
          a.classList.remove("flipped"); a.textContent = "";
          b.classList.remove("flipped"); b.textContent = "";
          state.lock = false;
        }, 800);
      }
      draw();
    };
    grid.appendChild(card);
  });
}

// ---------- Jumbled Words (three levels, like newspaper "Jumble" and Wordscapes-style apps) ----------
// Easy:   short words (4-5 letters), no timer, the first letter is shown for free.
// Medium: 6-7 letter words, 60 seconds per word, points for finishing fast.
// Hard:   8-9 letter words, 45 seconds per word, 3 tries, the clue stays hidden until you ask for it.

var JUMBLE_LEVELS = {
  easy:   { name: "Easy",   min: 4, max: 5, seconds: 0,  tries: 0, base: 10, freeLetter: true,  hideClue: false, about: "4-5 letter words. No timer, and the first letter is given." },
  medium: { name: "Medium", min: 6, max: 7, seconds: 60, tries: 0, base: 15, freeLetter: false, hideClue: false, about: "6-7 letter words. 60 seconds per word - answer fast for bonus points." },
  hard:   { name: "Hard",   min: 8, max: 9, seconds: 45, tries: 3, base: 20, freeLetter: false, hideClue: true,  about: "8-9 letter words. 45 seconds, only 3 tries, and the clue is hidden until you ask." }
};
var jumbleBest = {};      // best score per level, this session

function jumbleWord(word) {
  var letters = word.split("");
  for (var tries = 0; tries < 20; tries++) {
    var mixed = shuffle(letters).join("");
    if (mixed !== word) return mixed;
  }
  return letters.reverse().join("");
}

function gameJumbled(game) {
  var area = openGame(game);
  area.appendChild(el("p", null, "Unscramble the letters to make the word. Pick a level:"));
  var grid = el("div", "game-grid");
  ["easy", "medium", "hard"].forEach(function (id) {
    var lv = JUMBLE_LEVELS[id];
    var card = el("button", "game-card");
    card.appendChild(el("span", "game-card-name", lv.name));
    card.appendChild(el("span", "game-card-about", lv.about));
    if (jumbleBest[id]) card.appendChild(el("span", "game-card-about", "Best score: " + jumbleBest[id]));
    card.onclick = function () { playJumbled(game, id); };
    grid.appendChild(card);
  });
  area.appendChild(grid);
}

function playJumbled(game, levelId) {
  var area = openGame(game);
  var lv = JUMBLE_LEVELS[levelId];
  var pool = CROSSWORD_WORDS.filter(function (w) { return w[0].length >= lv.min && w[0].length <= lv.max; });
  var rounds = shuffle(pool).slice(0, 8);      // [word, clue]
  var state = { i: 0, score: 0, solved: 0 };
  var body = el("div", null);
  area.appendChild(body);

  function finish() {
    stopGameTimer();
    if (!jumbleBest[levelId] || state.score > jumbleBest[levelId]) jumbleBest[levelId] = state.score;
    body.innerHTML = "";
    body.appendChild(el("h3", null, "Finished! (" + lv.name + ")"));
    body.appendChild(el("div", "typing-result", state.score + " points"));
    body.appendChild(el("p", null, "You solved " + state.solved + " of " + rounds.length + " words. Best on " + lv.name + " this session: " + jumbleBest[levelId] + " points."));
    var again = el("button", "quiz-btn", "Play " + lv.name + " again");
    again.onclick = function () { playJumbled(game, levelId); };
    var change = el("button", "quiz-btn secondary", "Change level");
    change.onclick = function () { gameJumbled(game); };
    var menu = el("button", "quiz-btn secondary", "All games");
    menu.onclick = showGamesMenu;
    var row = el("div", "game-end-buttons");
    row.appendChild(again); row.appendChild(change); row.appendChild(menu);
    body.appendChild(row);
  }

  function show() {
    stopGameTimer();
    body.innerHTML = "";
    if (state.i >= rounds.length) return finish();

    var word = rounds[state.i][0], clue = rounds[state.i][1];
    var mixed = jumbleWord(word);
    var round = { hints: 0, wrong: 0, left: lv.seconds, over: false, clueShown: !lv.hideClue };

    var bar = el("div", "game-bar");
    var progress = el("span", null), timeText = el("span", null);
    bar.appendChild(progress);
    bar.appendChild(timeText);
    body.appendChild(bar);

    var clueBox = el("div", "quiz-question");
    body.appendChild(clueBox);
    var tiles = el("div", "jumble-tiles");
    body.appendChild(tiles);
    body.appendChild(el("div", "quiz-progress", word.length + " letters"));

    var row = el("div", "chat-form");
    var input = document.createElement("input");
    input.className = "chat-input";
    input.placeholder = "Type the word";
    input.autocomplete = "off";
    var check = el("button", "quiz-btn", "Check");
    check.type = "button";
    row.appendChild(input);
    row.appendChild(check);
    body.appendChild(row);

    var msg = el("div", "quiz-message");
    body.appendChild(msg);

    var tools = el("div", "game-end-buttons");
    var reshuffle = el("button", "quiz-btn secondary", "Shuffle letters");
    var hint = el("button", "quiz-btn secondary", "Hint (reveal a letter)");
    var showClue = el("button", "quiz-btn secondary", "Show clue (half points)");
    var skip = el("button", "quiz-btn secondary", "Skip");
    var quit = el("button", "quiz-btn secondary", "Quit");
    [reshuffle, hint].forEach(function (b) { tools.appendChild(b); });
    if (lv.hideClue) tools.appendChild(showClue);
    tools.appendChild(skip);
    tools.appendChild(quit);
    body.appendChild(tools);

    function drawTop() {
      progress.textContent = "Word " + (state.i + 1) + " of " + rounds.length + "   Score: " + state.score;
      timeText.textContent = lv.seconds ? "⏱ " + round.left + "s" : "";
    }
    function drawClue() {
      clueBox.textContent = round.clueShown ? "Clue: " + clue : "Clue hidden - find the word from the letters, or press \"Show clue\".";
    }
    function drawTiles() {
      tiles.innerHTML = "";
      mixed.split("").forEach(function (ch) { tiles.appendChild(el("span", "jumble-tile", ch)); });
      var shown = (lv.freeLetter ? 1 : 0) + round.hints;
      if (shown > 0) msg.textContent = "Starts with: " + word.slice(0, shown) + (shown < word.length ? "..." : "");
    }
    function setDisabled() {
      [reshuffle, hint, showClue, skip, check, input].forEach(function (b) { b.disabled = true; });
    }

    function next(delay) {
      round.over = true;
      stopGameTimer();
      setDisabled();
      setTimeout(function () { state.i++; show(); }, delay);
    }

    function solved() {
      var base = lv.base;
      for (var k = 0; k < round.hints + (round.clueShownLate ? 1 : 0); k++) base = Math.ceil(base / 2);
      var bonus = lv.seconds ? Math.max(round.left, 0) : 0;
      var points = base + bonus;
      state.score += points;
      state.solved++;
      msg.className = "quiz-message cw-solved";
      msg.textContent = "Correct! +" + points + " points";
      drawTop();
      next(900);
    }

    function failed(why) {
      msg.className = "quiz-message";
      msg.textContent = why + " The word was " + word + ".";
      next(1600);
    }

    function submit() {
      if (round.over) return;
      var guess = input.value.trim().toUpperCase();
      if (!guess) { msg.className = "quiz-message"; msg.textContent = "Type your answer first."; return; }
      if (guess === word) return solved();
      round.wrong++;
      input.select();
      if (lv.tries && round.wrong >= lv.tries) return failed("Out of tries.");
      msg.className = "quiz-message";
      msg.textContent = "Not yet - try again!" + (lv.tries ? " (" + (lv.tries - round.wrong) + " tries left)" : "");
    }

    check.onclick = submit;
    input.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } };
    reshuffle.onclick = function () { mixed = jumbleWord(word); drawTiles(); input.focus(); };
    hint.onclick = function () {
      if (round.hints + (lv.freeLetter ? 1 : 0) >= word.length - 1) return;
      round.hints++;
      msg.className = "quiz-message";
      drawTiles();
      input.focus();
    };
    showClue.onclick = function () {
      if (round.clueShown) return;
      round.clueShown = true;
      round.clueShownLate = true;
      drawClue();
      showClue.disabled = true;
      input.focus();
    };
    skip.onclick = function () { if (!round.over) failed("Skipped."); };
    quit.onclick = function () { stopGameTimer(); showGamesMenu(); };

    drawTop();
    drawClue();
    drawTiles();
    if (lv.seconds) {
      startGameTimer(function () {
        if (round.over) return;
        round.left--;
        if (round.left <= 0) { round.left = 0; drawTop(); failed("Time's up!"); }
        else drawTop();
      }, 1000);
    }
    input.focus();
  }
  show();
}

// ---------- Reaction Test ----------

var bestReaction = null;

function gameReaction(game) {
  var area = openGame(game);
  var info = el("div", "game-bar", "Press Enter (or Space, or click the box) to start. When it turns green, press again as fast as you can!");
  area.appendChild(info);
  var box = el("div", "reaction-box wait", "Press Enter to start");
  box.setAttribute("role", "button");
  box.tabIndex = 0;
  area.appendChild(box);
  var best = el("div", "quiz-progress", bestReaction ? "Best this session: " + bestReaction + " ms" : "");
  area.appendChild(best);

  var phase = "idle", startTime = 0, timeout = null;

  function press() {
    if (phase === "idle") {
      phase = "waiting";
      box.className = "reaction-box wait";
      box.textContent = "Wait for green...";
      timeout = setTimeout(function () {
        phase = "go";
        box.className = "reaction-box go";
        box.textContent = "PRESS NOW!";
        startTime = performance.now();
      }, 1500 + Math.random() * 2500);
    } else if (phase === "waiting") {
      clearTimeout(timeout);
      phase = "idle";
      box.className = "reaction-box early";
      box.textContent = "Too early! Press Enter to try again";
    } else if (phase === "go") {
      var ms = Math.round(performance.now() - startTime);
      phase = "idle";
      if (bestReaction === null || ms < bestReaction) bestReaction = ms;
      box.className = "reaction-box wait";
      box.textContent = ms + " ms - press Enter to try again";
      best.textContent = "Best this session: " + bestReaction + " ms";
    }
  }

  box.onclick = press;
  // Enter or Space works too (stopGameTimer removes this when the student leaves the game)
  gameKeyHandler = function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      press();
    }
  };
  document.addEventListener("keydown", gameKeyHandler);
  box.focus();
}
