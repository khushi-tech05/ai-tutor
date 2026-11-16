// Turns a failed Edge Function call into a readable message (works for JSON errors, plain text and gateway errors)
async function functionErrorMessage(err) {
  var msg = (err && err.message) || "Something went wrong.";
  try {
    var res = err.context;
    var text = await res.text();
    try {
      var j = JSON.parse(text);
      msg = j.error || j.message || j.msg || text || msg;
      if (j.detail && APP_CONFIG.aiShowDetails !== false) msg += " (" + j.detail + ")";
    } catch (e) { msg = text || msg; }
    if (res.status && APP_CONFIG.aiShowDetails !== false) msg += " [code " + res.status + "]";
  } catch (e) { /* keep the default message */ }
  return msg;
}

// The ONLY file that talks to a database.
// The rest of the app calls api.something(); this file decides whether that goes to
//   - Supabase (when js/config.js has a URL and key), or
//   - a demo store inside the browser (so the app also works with no setup).
// Both versions behave the same, so you can test everything in demo mode first.
//
// Student object used everywhere in the app:
// { id, name, studentId (the code a parent uses to link), email, board, grade, className, joined, subjects, about, loginHistory }
// loginHistory = { "2026-11-06": minutes, ... }

var api = (function () {
  var live = !!(SUPABASE_URL && SUPABASE_KEY && window.supabase);
  return live ? supabaseApi() : demoApi();

  // ---------- shared helpers ----------
  function prettyDate(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  }
  function makeStudent(r, days) {
    return {
      id: r.id, name: r.name, studentId: r.code, email: r.email || "", board: r.board, grade: r.grade,
      className: "Class " + r.grade + (r.section ? " - Section " + r.section : ""),
      joined: prettyDate(r.joined), subjects: r.subjects || [], about: r.about || "", loginHistory: days,
      profileDone: r.profileDone !== false    // false = a new student who has not chosen board and class yet
    };
  }
  function dayKey(n) { var d = new Date(); d.setDate(d.getDate() - n); return dateKey(d); }

  // =====================================================================
  // SUPABASE version
  // =====================================================================
  function supabaseApi() {
    var db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    function fail(error) { if (error) throw new Error(error.message || "Something went wrong."); }

    async function studentFromRow(row) {
      var since = dayKey(366);
      var res = await db.from("daily_activity").select("day,minutes").eq("student_id", row.id).gte("day", since);
      fail(res.error);
      var days = {};
      res.data.forEach(function (d) { days[d.day] = d.minutes; });
      return makeStudent({
        id: row.id, name: row.full_name, code: row.student_code, email: row.email, board: row.board,
        grade: row.grade, section: row.section, joined: row.joined, subjects: row.subjects, about: row.about,
        profileDone: row.profile_done
      }, days);
    }

    return {
      mode: "supabase",

      getSession: async function () {
        var s = await db.auth.getSession();
        if (!s.data.session) return null;
        var uid = s.data.session.user.id;
        var p = await db.from("profiles").select("*").eq("id", uid).maybeSingle();
        if (p.error) throw new Error("Profile error: " + p.error.message);
        if (!p.data) throw new Error("No profile row found for this login.");
        return { id: uid, email: s.data.session.user.email, role: p.data.role, name: p.data.full_name, phone: p.data.phone || "" };
      },
      signUp: async function (email, password, name, role) {
        var r = await db.auth.signUp({ email: email, password: password, options: { data: { full_name: name, role: role } } });
        fail(r.error);
        return { needsConfirm: !r.data.session };   // true when "Confirm email" is switched on in Supabase
      },
      logIn: async function (email, password) {
        var r = await db.auth.signInWithPassword({ email: email, password: password });
        fail(r.error);
      },
      logOut: async function () { await db.auth.signOut(); },

      loadMyStudent: async function () {
        var uid = (await db.auth.getSession()).data.session.user.id;
        var r = await db.from("students").select("*").eq("user_id", uid).maybeSingle();
        fail(r.error);
        return r.data ? studentFromRow(r.data) : null;
      },
      loadChildren: async function () {
        var uid = (await db.auth.getSession()).data.session.user.id;
        var r = await db.from("students").select("*").eq("parent_id", uid).order("joined");
        fail(r.error);
        return Promise.all(r.data.map(studentFromRow));
      },
      linkChild: async function (code) {
        var r = await db.rpc("link_child", { code: code.trim() });
        fail(r.error);
      },

      // ----- First-time profile and syllabus -----
      saveProfile: async function (board, grade) {
        var r = await db.rpc("set_my_profile", { p_board: board, p_grade: grade });
        fail(r.error);
      },
      saveSubjects: async function (subjects) {
        var r = await db.rpc("set_my_subjects", { p_subjects: subjects });
        fail(r.error);
      },
      // A syllabus that an earlier student already caused to be found and saved (or null)
      loadSyllabusSaved: async function (board, grade) {
        var r = await db.from("syllabi").select("data,sources,source_kind").eq("board_key", boardKey(board)).eq("grade", grade).maybeSingle();
        fail(r.error);
        return r.data ? { syllabus: r.data.data, sources: r.data.sources || [], kind: r.data.source_kind } : null;
      },
      // Asks the Edge Function "ai-syllabus" to find the syllabus online (it saves the result for the next student)
      findSyllabus: async function (board, grade) {
        var r;
        for (var attempt = 0; attempt < 2; attempt++) {
          r = await db.functions.invoke(APP_CONFIG.aiSyllabusFunctionName || "ai-syllabus", { body: { board: board, grade: grade } });
          if (!(r.error && /Failed to send a request/i.test(r.error.message || ""))) break;
          await new Promise(function (done) { setTimeout(done, 1500); });
        }
        if (r.error) {
          if (/Failed to send a request/i.test(r.error.message || "")) throw new Error("Could not reach the server. Check your internet connection and try again.");
          throw new Error(await functionErrorMessage(r.error));
        }
        return { syllabus: r.data.syllabus, sources: r.data.sources || [], kind: r.data.kind };
      },

      addMinutes: async function (studentId, day, minutes) {
        var r = await db.rpc("add_minutes", { p_student: studentId, p_day: day, p_minutes: minutes });
        fail(r.error);
      },
      recordQuiz: async function (studentId, title, items) {
        var a = await db.from("quiz_attempts").insert({ student_id: studentId, title: title }).select("id").single();
        fail(a.error);
        var rows = items.map(function (i) {
          return { attempt_id: a.data.id, subject: i.subject, chapter: i.chapter, correct: i.got, total: i.count };
        });
        var r = await db.from("quiz_attempt_items").insert(rows);
        fail(r.error);
      },
      // ----- Study materials -----
      listMaterials: async function (studentId) {
        var r = await db.from("materials")
          .select("id,title,subject,file_name,file_path,mime,size_bytes,pages,word_count,created_at")
          .eq("student_id", studentId).order("created_at", { ascending: false });
        fail(r.error);
        return r.data.map(function (m) {
          return { id: m.id, title: m.title, subject: m.subject, fileName: m.file_name, mime: m.mime, size: m.size_bytes,
                   pages: m.pages, words: m.word_count, createdAt: m.created_at, hasFile: !!m.file_path };
        });
      },
      saveMaterial: async function (studentId, m) {
        var uid = (await db.auth.getSession()).data.session.user.id;
        var ext = (m.fileName.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
        var path = uid + "/" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)) + "." + ext;
        var up = await db.storage.from("materials").upload(path, m.file, { contentType: m.mime || "application/octet-stream" });
        fail(up.error);
        var r = await db.from("materials").insert({
          student_id: studentId, title: m.title, subject: m.subject, file_name: m.fileName, file_path: path,
          mime: m.mime, size_bytes: m.file.size, pages: m.pages, word_count: m.words, content_text: m.text
        }).select("id").single();
        if (r.error) { await db.storage.from("materials").remove([path]); fail(r.error); }
        return r.data.id;
      },
      getMaterialText: async function (id) {
        var r = await db.from("materials").select("content_text").eq("id", id).maybeSingle();
        fail(r.error);
        if (!r.data) throw new Error("Material not found.");
        return r.data.content_text;
      },
      getMaterialFile: async function (id) {
        var r = await db.from("materials").select("file_path").eq("id", id).maybeSingle();
        fail(r.error);
        if (!r.data || !r.data.file_path) return null;
        var f = await db.storage.from("materials").download(r.data.file_path);
        fail(f.error);
        return f.data;
      },
      deleteMaterial: async function (id) {
        var r = await db.from("materials").select("file_path").eq("id", id).maybeSingle();
        fail(r.error);
        var d = await db.from("materials").delete().eq("id", id);
        fail(d.error);
        if (r.data && r.data.file_path) await db.storage.from("materials").remove([r.data.file_path]);
      },
      // AI tasks run on the server (Supabase Edge Function) so the AI key is never in the browser.
      aiTask: async function (materialId, task, options) {
        var r = await db.functions.invoke(APP_CONFIG.aiFunctionName, { body: { materialId: materialId, task: task, options: options || {} } });
        if (r.error) throw new Error(await functionErrorMessage(r.error));
        return r.data;
      },

      // Study Buddy chat (Edge Function "ai-chat"). messages = [{role: "user"|"bot", text}]
      aiChat: async function (messages, info) {
        var r;
        // "Failed to send a request" is a short network hiccup, so try once more before giving up
        for (var attempt = 0; attempt < 2; attempt++) {
          r = await db.functions.invoke(APP_CONFIG.aiChatFunctionName, { body: { messages: messages, board: info.board, grade: info.grade, syllabus: info.syllabus } });
          if (!(r.error && /Failed to send a request/i.test(r.error.message || ""))) break;
          await new Promise(function (done) { setTimeout(done, 1500); });
        }
        if (r.error) {
          if (/Failed to send a request/i.test(r.error.message || "")) throw new Error("Could not reach the AI. Check your internet connection and try again.");
          throw new Error(await functionErrorMessage(r.error));
        }
        return r.data.text;
      },

      loadQuizHistory: async function (studentId) {
        var r = await db.from("quiz_attempts")
          .select("id,title,taken_at,quiz_attempt_items(subject,chapter,correct,total)")
          .eq("student_id", studentId).order("taken_at", { ascending: false }).limit(200);
        fail(r.error);
        return r.data.map(function (q) {
          return {
            id: q.id, title: q.title, date: dateKey(new Date(q.taken_at)),
            items: q.quiz_attempt_items.map(function (i) { return { subject: i.subject, chapter: i.chapter, got: i.correct, count: i.total }; })
          };
        });
      }
    };
  }

  // =====================================================================
  // DEMO version (browser only - passwords here are NOT secure, demo only)
  // =====================================================================
  function demoApi() {
    var DB_KEY = "aiTutorDemoDB", SESSION_KEY = "aiTutorDemoSession";
    var mem = null, sessionId = null;
    var SUBJECTS = ["Mathematics", "Science", "English", "Social Science"];

    function seed() {
      return {
        users: [
          { id: "u-parent", email: "parent@example.com", password: "demo1234", role: "parent", name: "Suresh Kumar", phone: "+91 98765 43210" },
          { id: "u-krishna", email: "krishna@example.com", password: "demo1234", role: "student", name: "Krishna", phone: "" }
        ],
        students: [{
          id: "s-krishna", userId: "u-krishna", parentId: "u-parent", code: "DEMO0042", name: "Krishna", email: "krishna@example.com",
          board: "CBSE", grade: 10, section: "A", subjects: SUBJECTS, joined: "2026-06-12", sample: true, days: {},
          about: "Likes solving puzzles and wants to get better at maths."
        }],
        attempts: []
      };
    }
    function data() {
      if (!mem) {
        try { var s = localStorage.getItem(DB_KEY); if (s) mem = JSON.parse(s); } catch (e) {}
        if (!mem) mem = seed();
      }
      return mem;
    }
    function save() { try { localStorage.setItem(DB_KEY, JSON.stringify(mem)); } catch (e) {} }
    function setSession(id) {
      sessionId = id;
      try { if (id) localStorage.setItem(SESSION_KEY, id); else localStorage.removeItem(SESSION_KEY); } catch (e) {}
    }
    function me() {
      var id = sessionId;
      if (!id) { try { id = localStorage.getItem(SESSION_KEY); } catch (e) {} }
      var u = data().users.filter(function (x) { return x.id === id; })[0];
      sessionId = u ? u.id : null;
      return u || null;
    }
    function need() { var u = me(); if (!u) throw new Error("Please log in again."); return u; }
    function newCode() {
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", c = "";
      for (var i = 0; i < 8; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
      return c;
    }
    function toStudent(s) {
      var days = s.sample ? buildSampleLoginHistory() : {};   // sample history is regenerated so it never gets old
      Object.keys(s.days).forEach(function (k) { days[k] = (days[k] || 0) + s.days[k]; });
      return makeStudent(s, days);
    }
    // Sample quiz results for the demo student
    function sampleAttempts() {
      var rand = seededRandom(7), out = [];
      var level = { "Mathematics": 0.58, "Science": 0.74, "English": 0.86, "Social Science": 0.7 };
      var subs = Object.keys(questionBank);
      for (var i = 0; i < 16; i++) {
        var s = subs[i % subs.length], chs = Object.keys(questionBank[s]);
        var ch = chs[Math.floor(rand() * chs.length)], got = 0;
        for (var k = 0; k < 15; k++) if (rand() < (level[s] || 0.7)) got++;
        out.push({ id: "sample-" + i, date: dayKey(1 + i * 2), title: s + " - " + ch, items: [{ subject: s, chapter: ch, got: got, count: 15 }] });
      }
      return out;
    }

    // Small IndexedDB helper for the demo (files are too big for localStorage)
    function idb(op, arg) {
      return new Promise(function (resolve, reject) {
        var open = indexedDB.open("aiTutorDemoFiles", 1);
        open.onupgradeneeded = function () { open.result.createObjectStore("materials", { keyPath: "id" }); };
        open.onerror = function () { reject(new Error("Could not open browser storage.")); };
        open.onsuccess = function () {
          var store = open.result.transaction("materials", op === "getAll" || op === "get" ? "readonly" : "readwrite").objectStore("materials");
          var req = op === "getAll" ? store.getAll() : op === "get" ? store.get(arg) : op === "put" ? store.put(arg) : store.delete(arg);
          req.onsuccess = function () { resolve(req.result); };
          req.onerror = function () { reject(new Error("Browser storage failed (it may be full).")); };
        };
      });
    }
    function ownStudent(studentId) {
      var u = need();
      var s = data().students.filter(function (x) { return x.id === studentId && x.userId === u.id; })[0];
      if (!s) throw new Error("Not allowed.");
      return s;
    }
    async function ownMaterial(id) {
      var m = await idb("get", id);
      if (!m) throw new Error("Material not found.");
      ownStudent(m.studentId);
      return m;
    }

    return {
      mode: "demo",

      getSession: async function () {
        var u = me();
        return u ? { id: u.id, email: u.email, role: u.role, name: u.name, phone: u.phone || "" } : null;
      },
      signUp: async function (email, password, name, role) {
        email = email.toLowerCase();
        var d = data();
        if (d.users.some(function (u) { return u.email === email; })) throw new Error("An account with this email already exists. Please log in.");
        var u = { id: "u-" + Date.now(), email: email, password: password, role: role, name: name, phone: "" };
        d.users.push(u);
        if (role === "student") {
          d.students.push({ id: "s-" + Date.now(), userId: u.id, parentId: null, code: newCode(), name: name, email: email,
            board: "CBSE", grade: 10, section: "A", subjects: SUBJECTS, about: "", joined: dateKey(new Date()), days: {}, profileDone: false });
        }
        save(); setSession(u.id);
        return { needsConfirm: false };
      },
      logIn: async function (email, password) {
        email = email.toLowerCase();
        var u = data().users.filter(function (x) { return x.email === email && x.password === password; })[0];
        if (!u) throw new Error("Incorrect email or password.");
        setSession(u.id);
      },
      logOut: async function () { setSession(null); },

      loadMyStudent: async function () {
        var u = need();
        var s = data().students.filter(function (x) { return x.userId === u.id; })[0];
        return s ? toStudent(s) : null;
      },
      loadChildren: async function () {
        var u = need();
        return data().students.filter(function (x) { return x.parentId === u.id; }).map(toStudent);
      },
      linkChild: async function (code) {
        var u = need();
        if (u.role !== "parent") throw new Error("Only parent accounts can link a child.");
        var c = code.trim().toUpperCase();
        var s = data().students.filter(function (x) { return x.code === c && !x.parentId; })[0];
        if (!s) throw new Error("Invalid or already-linked code.");
        s.parentId = u.id; save();
      },

      saveProfile: async function (board, grade) {
        var u = need();
        var s = data().students.filter(function (x) { return x.userId === u.id; })[0];
        if (!s) throw new Error("No student record was found for this account.");
        s.board = board; s.grade = grade; s.profileDone = true; save();
      },
      saveSubjects: async function (subjects) {
        var u = need();
        var s = data().students.filter(function (x) { return x.userId === u.id; })[0];
        if (s) { s.subjects = subjects; save(); }
      },
      loadSyllabusSaved: async function () { return null; },
      findSyllabus: async function () {
        throw new Error("Finding a syllabus online needs the real database, so it does not work in demo mode. (CBSE Class 10 is built in.)");
      },

      addMinutes: async function (studentId, day, minutes) {
        var u = need();
        var s = data().students.filter(function (x) { return x.id === studentId && x.userId === u.id; })[0];
        if (!s) throw new Error("Not allowed.");
        s.days[day] = (s.days[day] || 0) + minutes; save();
      },
      recordQuiz: async function (studentId, title, items) {
        var u = need();
        var s = data().students.filter(function (x) { return x.id === studentId && x.userId === u.id; })[0];
        if (!s) throw new Error("Not allowed.");
        data().attempts.push({ id: "a-" + Date.now(), studentId: studentId, title: title, date: dateKey(new Date()), items: items });
        save();
      },
      // ----- Study materials (demo: saved in this browser with IndexedDB) -----
      listMaterials: async function (studentId) {
        ownStudent(studentId);
        var all = await idb("getAll");
        return all.filter(function (m) { return m.studentId === studentId; })
          .sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; })
          .map(function (m) {
            return { id: m.id, title: m.title, subject: m.subject, fileName: m.fileName, mime: m.mime, size: m.size,
                     pages: m.pages, words: m.words, createdAt: m.createdAt, hasFile: !!m.file };
          });
      },
      saveMaterial: async function (studentId, m) {
        ownStudent(studentId);
        var id = "m-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
        await idb("put", { id: id, studentId: studentId, title: m.title, subject: m.subject, fileName: m.fileName, mime: m.mime,
          size: m.file.size, pages: m.pages, words: m.words, text: m.text, file: m.file, createdAt: new Date().toISOString() });
        return id;
      },
      getMaterialText: async function (id) { return (await ownMaterial(id)).text; },
      getMaterialFile: async function (id) { return (await ownMaterial(id)).file || null; },
      deleteMaterial: async function (id) { await ownMaterial(id); await idb("delete", id); },
      aiTask: async function () {
        throw new Error("AI features are not available in demo mode. Connect Supabase and the AI function first.");
      },

      loadQuizHistory: async function (studentId) {
        var u = need();
        var s = data().students.filter(function (x) { return x.id === studentId && (x.userId === u.id || x.parentId === u.id); })[0];
        if (!s) throw new Error("Not allowed.");
        var mine = data().attempts.filter(function (a) { return a.studentId === studentId; });
        return (s.sample ? sampleAttempts() : []).concat(mine);
      }
    };
  }
})();
