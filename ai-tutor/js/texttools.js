// Text tools that work in the browser with no AI and no internet.
// They look at the words in a student's own material and find the important sentences and terms.
// Everything takes `pages` = an array of text, one item per page.

var TextTools = (function () {
  var STOP = {};
  ("a about above after again all also am an and any are as at be because been before being below between both but by can could did do does " +
   "doing down during each few for from further had has have having he her here hers him his how i if in into is it its just me more most my no nor " +
   "not now of off on once only or other our out over own same she should so some such than that the their theirs them then there these they this " +
   "those through to too under until up very was we were what when where which while who whom why will with would you your yours however may might " +
   "shall one two three use used using like many much every called known").split(" ").forEach(function (w) { STOP[w] = true; });

  var DEFINITION = /\b(is|are|means|refers to|called|known as|defined as|consists of|stands for)\b/i;

  function collapse(t) { return t.replace(/\s+/g, " ").trim(); }
  function wordsIn(text) { return (text.toLowerCase().match(/\p{L}[\p{L}'-]*/gu) || []); }
  function contentWords(text) { return wordsIn(text).filter(function (w) { return w.length >= 3 && !STOP[w]; }); }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function sentences(pages) {
    var out = [];
    pages.forEach(function (page, pi) {
      var parts = collapse(page).match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [];
      parts.forEach(function (s, si) {
        s = s.trim();
        var n = s.split(" ").length;
        if (n >= 6 && n <= 45 && /[a-z]/i.test(s)) out.push({ text: s, page: pi + 1, first: si === 0 });
      });
    });
    return out;
  }

  function frequencies(list) {
    var f = {};
    list.forEach(function (s) { contentWords(s.text).forEach(function (w) { f[w] = (f[w] || 0) + 1; }); });
    return f;
  }

  function scoreSentences(list) {
    var f = frequencies(list);
    return list.map(function (s) {
      var seen = {}, sum = 0, ws = contentWords(s.text);
      ws.forEach(function (w) { if (!seen[w]) { seen[w] = true; sum += f[w]; } });
      var score = ws.length ? sum / Math.sqrt(ws.length) : 0;
      if (s.first) score *= 1.1;
      return { text: s.text, page: s.page, score: score };
    });
  }

  function overlap(a, b) {
    var A = {}, n = 0, u = 0;
    contentWords(a).forEach(function (w) { A[w] = true; });
    var B = contentWords(b);
    B.forEach(function (w) { if (A[w]) n++; });
    u = Object.keys(A).length + B.length - n;
    return u ? n / u : 0;
  }

  // The most important sentences, in the order they appear in the document
  function summary(pages, count) {
    var scored = scoreSentences(sentences(pages)).sort(function (a, b) { return b.score - a.score; });
    var chosen = [];
    scored.forEach(function (s) {
      if (chosen.length >= count) return;
      if (chosen.every(function (c) { return overlap(c.text, s.text) < 0.6; })) chosen.push(s);
    });
    var order = {};
    sentences(pages).forEach(function (s, i) { order[s.text] = i; });
    return chosen.sort(function (a, b) { return order[a.text] - order[b.text]; });
  }

  // Important words and two-word phrases, with how often each appears
  function keyTerms(pages, count) {
    var uni = {}, bi = {}, cap = {}, total = {};
    pages.forEach(function (page) {
      collapse(page).split(/(?<=[.!?])\s+/).forEach(function (sentence) {
        var tokens = sentence.match(/\p{L}[\p{L}'-]*/gu) || [];
        tokens.forEach(function (tok, i) {
          var w = tok.toLowerCase();
          if (w.length < 4 || STOP[w]) return;
          uni[w] = (uni[w] || 0) + 1;
          total[w] = (total[w] || 0) + 1;
          if (i > 0 && tok[0] === tok[0].toUpperCase() && tok[0] !== tok[0].toLowerCase()) cap[w] = (cap[w] || 0) + 1;
          var next = tokens[i + 1] ? tokens[i + 1].toLowerCase() : "";
          if (next.length >= 4 && !STOP[next]) { var k = w + " " + next; bi[k] = (bi[k] || 0) + 1; }
        });
      });
    });
    var cands = [];
    Object.keys(bi).forEach(function (k) { if (bi[k] >= 2) cands.push({ term: k, count: bi[k], score: bi[k] * 2.2 }); });
    Object.keys(uni).forEach(function (w) {
      if (uni[w] >= 2) cands.push({ term: w, count: uni[w], score: uni[w] * (1 + Math.log(w.length) / 4) * (cap[w] / total[w] > 0.6 ? 1.2 : 1) });
    });
    cands.sort(function (a, b) { return b.score - a.score; });
    var out = [];
    cands.forEach(function (c) {
      if (out.length >= count) return;
      var dup = out.some(function (o) { return o.term === c.term || (o.term.indexOf(c.term) >= 0 && c.count <= o.count * 1.5) || (c.term.indexOf(o.term) >= 0 && o.count <= c.count * 1.5); });
      if (!dup) out.push({ term: c.term, count: c.count });
    });
    return out;
  }

  function hasTerm(sentence, term) {
    return new RegExp("(^|[^\\p{L}])" + escapeRe(term) + "(?=$|[^\\p{L}])", "iu").test(sentence);
  }

  // Fill-in-the-blank multiple choice questions made from the document's own sentences
  function quiz(pages, count) {
    var terms = keyTerms(pages, 60).map(function (t) { return t.term; });
    if (terms.length < 5) return [];
    var ranked = scoreSentences(sentences(pages)).sort(function (a, b) { return b.score - a.score; });
    var used = {}, out = [];
    ranked.forEach(function (s) {
      if (out.length >= count) return;
      var answer = terms.filter(function (t) { return hasTerm(s.text, t); })[0];
      if (!answer || (used[answer] || 0) >= 2) return;
      var words = answer.split(" ").length;
      var pool = terms.filter(function (t) { return t !== answer && t.split(" ").length === words && !hasTerm(s.text, t) && answer.indexOf(t) < 0 && t.indexOf(answer) < 0; });
      if (pool.length < 3) return;
      var options = shuffled(shuffled(pool).slice(0, 3).concat([answer]));
      var blank = s.text.replace(new RegExp("(^|[^\\p{L}])(" + escapeRe(answer) + ")(?=$|[^\\p{L}])", "iu"), "$1_____");
      used[answer] = (used[answer] || 0) + 1;
      out.push({ text: blank, options: options, correct: options.indexOf(answer), explanation: s.text + " (page " + s.page + ")" });
    });
    return out;
  }

  // Term on the front, the best sentence about it on the back
  function flashcards(pages, count) {
    var list = sentences(pages), out = [], used = {};
    keyTerms(pages, count * 2).forEach(function (t) {
      if (out.length >= count) return;
      var matches = list.filter(function (s) { return hasTerm(s.text, t.term) && !used[s.text]; });
      if (!matches.length) return;
      matches.sort(function (a, b) {
        var da = DEFINITION.test(a.text) ? 0 : 1, db2 = DEFINITION.test(b.text) ? 0 : 1;
        return da - db2 || a.text.length - b.text.length;
      });
      used[matches[0].text] = true;
      out.push({ front: t.term, back: matches[0].text, page: matches[0].page });
    });
    return out;
  }

  // Passages that best match a question or search words
  function search(pages, query, count) {
    var q = contentWords(query);
    if (!q.length) return [];
    var results = sentences(pages).map(function (s) {
      var ws = contentWords(s.text), hits = 0, matched = {};
      q.forEach(function (w) {
        var found = ws.some(function (x) { return x === w || (w.length >= 5 && x.length >= 5 && x.slice(0, 5) === w.slice(0, 5)); });
        if (found) { hits++; matched[w] = true; }
      });
      return { text: s.text, page: s.page, score: hits, words: Object.keys(matched) };
    }).filter(function (r) { return r.score > 0; });
    return results.sort(function (a, b) { return b.score - a.score; }).slice(0, count);
  }

  function countWords(text) { return (text.match(/\S+/g) || []).length; }

  return { summary: summary, keyTerms: keyTerms, quiz: quiz, flashcards: flashcards, search: search, countWords: countWords };
})();
