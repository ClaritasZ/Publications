/* ClaritasZ Research Notes.
 *
 * The notes live in research-notes/ of the public repository ClaritasZ/Publications.
 * This script reads the register research-notes/index.json at the moment a visitor
 * opens the page, so a new note needs no Netlify build. The register is a derived
 * overview; each note's own JSON file next to its PDF is the immutable record.
 *
 * The PDF is shown in the browser's own PDF viewer (text selection, links and
 * accessibility included). No PDF library is loaded. The download and open
 * links are always visible, also when showing the PDF fails.
 *
 * When GitHub cannot be reached the page says so and shows nothing else.
 */
(function () {
  "use strict";

  var RAW = "https://raw.githubusercontent.com/ClaritasZ/Publications/main/research-notes/";
  var REGISTER = RAW + "index.json";
  var CACHE_KEY = "claritasz-research-notes-v2";
  var CACHE_MS = 5 * 60 * 1000;
  var ID = /^RN-\d{4}-\d{2}-\d{2}$/;

  var TEXT = {
    nl: {
      unavailable: "Brongegevens momenteel niet beschikbaar.",
      empty: "Er zijn nog geen research notes gepubliceerd.",
      notFound: "Deze research note bestaat niet.",
      download: "PDF downloaden",
      open: "PDF openen",
      loading: "Laden…"
    },
    en: {
      unavailable: "Source data currently unavailable.",
      empty: "No research notes have been published yet.",
      notFound: "This research note does not exist.",
      download: "Download PDF",
      open: "Open PDF",
      loading: "Loading…"
    }
  };

  /* Pure functions, also used by the test harness. */

  function validNote(m) {
    if (!m || typeof m !== "object" || !ID.test(m.note_id)) return null;
    var prefix = "ClaritasZ_" + m.note_id + "_";
    var ok = m.date === m.note_id.slice(3) &&
      typeof m.title === "string" && m.title.trim() &&
      typeof m.file === "string" && m.file.indexOf(prefix) === 0 &&
      /^[A-Za-z0-9_-]+\.pdf$/.test(m.file) &&
      typeof m.description_en === "string" &&
      typeof m.description_nl === "string";
    if (!ok) return null;
    return {
      id: m.note_id,
      date: m.date,
      title: m.title.trim(),
      description: { en: m.description_en, nl: m.description_nl },
      file: m.file
    };
  }

  function parseRegister(data) {
    if (!data || !Array.isArray(data.notes)) throw new Error("register");
    var seen = {};
    return data.notes.map(validNote).filter(function (n) {
      if (!n || seen[n.id]) return false;
      seen[n.id] = true;
      return true;
    }).sort(function (a, b) { return a.id < b.id ? 1 : -1; });
  }

  /* Fetching. */

  function readCache() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (c && Date.now() - c.at < CACHE_MS) return c.notes;
    } catch (e) { /* storage unavailable */ }
    return null;
  }

  function writeCache(notes) {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), notes: notes })); }
    catch (e) { /* storage unavailable */ }
  }

  function loadNotes() {
    var cached = readCache();
    if (cached) return Promise.resolve(cached);
    return fetch(REGISTER, { cache: "no-cache" })
      .then(function (r) {
        if (r.status === 404) return { notes: [] };   /* nothing published yet */
        if (!r.ok) throw new Error("register " + r.status);
        return r.json();
      })
      .then(function (data) {
        var notes = parseRegister(data);
        writeCache(notes);
        return notes;
      });
  }

  /* Rendering. */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function message(target, text) {
    target.textContent = "";
    target.appendChild(el("p", "note-message", text));
  }

  function renderList(target, lang) {
    var t = TEXT[lang] || TEXT.en;
    loadNotes().then(function (notes) {
      if (!notes.length) return message(target, t.empty);
      var box = el("div", "tiles");
      notes.forEach(function (n) {
        var a = el("a", "tile");
        a.href = "/research-notes/" + n.id;
        a.appendChild(el("h3", "", n.title));
        if (n.description[lang]) a.appendChild(el("p", "", n.description[lang]));
        a.appendChild(el("p", "where", "PDF · " + n.id + " · EN"));
        box.appendChild(a);
      });
      target.textContent = "";
      target.appendChild(box);
    }).catch(function () { message(target, t.unavailable); });
  }

  function noteIdFromLocation() {
    var m = /\/research-notes\/(RN-\d{4}-\d{2}-\d{2})\/?$/.exec(location.pathname);
    if (m) return m[1];
    var q = new URLSearchParams(location.search).get("id");
    return q && ID.test(q) ? q : null;
  }

  function isIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function renderViewer(target, lang) {
    var t = TEXT[lang] || TEXT.en;
    var id = noteIdFromLocation();
    var head = document.getElementById("note-head");
    if (!id) return message(target, t.notFound);
    loadNotes().then(function (notes) {
      var n = notes.filter(function (x) { return x.id === id; })[0];
      if (!n) return message(target, t.notFound);
      document.title = "ClaritasZ · " + n.title;
      if (head) {
        head.querySelector("h1").textContent = n.title;
        head.querySelector(".note-meta").textContent = n.id + " · " + n.date;
      }
      showNote(target, n, t);
    }).catch(function () { message(target, t.unavailable); });
  }

  function showNote(target, n, t) {
    var source = RAW + encodeURIComponent(n.file);

    /* The links come first and stay, whatever happens to the display. */
    var bar = el("p", "note-actions");
    var dl = el("a", "", t.download);
    dl.href = source;
    dl.download = n.file;
    var open = el("a", "", t.open);
    open.href = source;
    open.target = "_blank";
    open.rel = "noopener";
    bar.appendChild(dl);
    bar.appendChild(document.createTextNode(" · "));
    bar.appendChild(open);
    var stage = el("div", "note-stage");
    stage.appendChild(el("p", "note-message", t.loading));
    target.textContent = "";
    target.appendChild(bar);
    target.appendChild(stage);

    fetch(source)
      .then(function (r) { if (!r.ok) throw new Error("pdf " + r.status); return r.blob(); })
      .then(function (blob) {
        var url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        dl.href = url;              /* same-origin blob, so the file name is kept */
        open.href = url;
        stage.textContent = "";
        if (isIOS()) return;        /* Safari on iOS shows embedded PDFs poorly; the links suffice */
        var frame = el("iframe", "note-frame");
        frame.src = url;
        frame.title = n.title;
        stage.appendChild(frame);
      })
      .catch(function () { message(stage, t.unavailable); });
  }

  /* Entry point: elements with data-research-notes="list" or "viewer". */

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var lang = document.documentElement.lang === "nl" ? "nl" : "en";
      var list = document.querySelector('[data-research-notes="list"]');
      var viewer = document.querySelector('[data-research-notes="viewer"]');
      if (list) renderList(list, lang);
      if (viewer) renderViewer(viewer, lang);
    });
  }

  if (typeof module !== "undefined") {
    module.exports = { validNote: validNote, parseRegister: parseRegister };
  }
})();
