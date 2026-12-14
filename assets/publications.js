/* ClaritasZ publications: Research Notes, Papers and Essays.
 *
 * Every kind has a register in the public repository ClaritasZ/Publications:
 *   research-notes/index.json   { "notes":  [ ... ] }
 *   papers/index.json           { "papers": [ ... ] }
 *   essays/index.json           { "essays": [ ... ] }
 * The browser reads them when a visitor opens a page, so a new publication
 * needs no Netlify build and no change to this code.
 *
 * Topics come from the registers. If topics.json exists in the repository, it
 * is the controlled list: only topics on it are shown, spelled as it spells
 * them. Without topics.json every topic is accepted. Case and spacing never
 * make two topics different.
 *
 * The overview and the archive read every register. A publication page reads
 * only the register of its own kind.
 *
 * When GitHub cannot be reached the page says so and shows nothing else.
 */
(function () {
  "use strict";

  var RAW = "https://raw.githubusercontent.com/ClaritasZ/Publications/main/";
  var CACHE_KEY = "claritasz-publications-v1";
  var CACHE_MS = 5 * 60 * 1000;
  var RECENT_DAYS = 16;      /* today and the 15 calendar days before it */
  var TOPIC_LIMIT = 16;      /* results shown for one topic */
  var NOTE_ID = /^RN-\d{4}-\d{2}-\d{2}$/;
  var DATE = /^\d{4}-\d{2}-\d{2}$/;
  var FILE = /^[A-Za-z0-9_-]+\.pdf$/;

  var KINDS = {
    notes:  { dir: "research-notes", key: "notes" },
    papers: { dir: "papers", key: "papers" },
    essays: { dir: "essays", key: "essays" }
  };

  var TEXT = {
    nl: {
      unavailable: "Brongegevens momenteel niet beschikbaar.",
      notFound: "Deze publicatie bestaat niet.",
      noneRecent: "Geen research notes in de afgelopen 16 dagen.",
      none: "Nog niets gepubliceerd.",
      download: "PDF downloaden", open: "PDF openen", loading: "Laden…",
      topics: "Onderwerpen", all: "Alles",
      shown: function (s, t) { return s + " van " + t + " getoond · " + (t - s) + " meer in het archief"; },
      archive: "Archief", older: "Oudere research notes in het archief",
      kind: { notes: "Research Note", papers: "Paper", essays: "Essay" },
      months: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus",
               "september", "oktober", "november", "december"]
    },
    en: {
      unavailable: "Source data currently unavailable.",
      notFound: "This publication does not exist.",
      noneRecent: "No research notes in the last 16 days.",
      none: "Nothing published yet.",
      download: "Download PDF", open: "Open PDF", loading: "Loading…",
      topics: "Topics", all: "All",
      shown: function (s, t) { return s + " of " + t + " shown · " + (t - s) + " more in the archive"; },
      archive: "Archive", older: "Older research notes in the archive",
      kind: { notes: "Research Note", papers: "Paper", essays: "Essay" },
      months: ["January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]
    }
  };

  /* ---------- Pure functions, also used by the test harness ---------- */

  function topicKey(s) {
    return String(s).trim().replace(/\s+/g, " ").toLowerCase();
  }

  function slugOf(file) { return file.slice(0, -4); }

  function validItem(kind, m) {
    if (!m || typeof m !== "object") return null;
    if (!DATE.test(m.date) || typeof m.title !== "string" || !m.title.trim()) return null;
    if (typeof m.file !== "string" || !FILE.test(m.file)) return null;
    if (typeof m.description_en !== "string" || typeof m.description_nl !== "string") return null;
    if (kind === "notes") {
      if (!NOTE_ID.test(m.note_id) || m.date !== m.note_id.slice(3)) return null;
      if (m.file.indexOf("ClaritasZ_" + m.note_id + "_") !== 0) return null;
    }
    var topics = Array.isArray(m.topics) ? m.topics.filter(function (t) {
      return typeof t === "string" && t.trim();
    }) : [];
    var id = kind === "notes" ? m.note_id : slugOf(m.file);
    return {
      kind: kind, id: id, date: m.date, title: m.title.trim(), file: m.file,
      description: { en: m.description_en, nl: m.description_nl },
      topics: topics,
      href: "/" + KINDS[kind].dir + "/" + id,
      source: RAW + KINDS[kind].dir + "/" + encodeURIComponent(m.file)
    };
  }

  function parseRegister(kind, data) {
    var list = data && data[KINDS[kind].key];
    if (!Array.isArray(list)) throw new Error("register " + kind);
    var seen = {};
    return list.map(function (m) { return validItem(kind, m); }).filter(function (x) {
      if (!x || seen[x.id]) return false;
      seen[x.id] = true;
      return true;
    });
  }

  /* Map every item's topics to canonical labels. vocabulary: array or null. */
  function applyTopics(items, vocabulary) {
    var canon = {};
    if (vocabulary) vocabulary.forEach(function (v) { canon[topicKey(v)] = String(v).trim().replace(/\s+/g, " "); });
    items.forEach(function (it) {
      var seen = {};
      it.topics = it.topics.map(function (t) {
        var k = topicKey(t);
        if (!canon[k]) {
          if (vocabulary) return null;                          /* not on the controlled list */
          canon[k] = String(t).trim().replace(/\s+/g, " ");     /* first spelling wins */
        }
        if (seen[k]) return null;
        seen[k] = true;
        return canon[k];
      }).filter(Boolean);
    });
    return items;
  }

  function newestFirst(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  }

  function topicCounts(items) {
    var counts = {};
    items.forEach(function (it) {
      it.topics.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    return Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || (a < b ? -1 : 1);
    }).map(function (t) { return { topic: t, count: counts[t] }; });
  }

  function byTopic(items, topic) {
    var k = topicKey(topic);
    return items.filter(function (it) {
      return it.topics.some(function (t) { return topicKey(t) === k; });
    }).sort(newestFirst);
  }

  /* Date of today in Amsterdam, and the first day of the recent window. */
  function amsterdamToday(now) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(now || new Date());
  }

  function windowStart(today) {
    var d = new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - (RECENT_DAYS - 1));
    return d.toISOString().slice(0, 10);
  }

  function recentNotes(items, today) {
    var from = windowStart(today);
    return items.filter(function (it) {
      return it.kind === "notes" && it.date >= from && it.date <= today;
    }).sort(newestFirst);
  }

  /* ---------- Fetching ---------- */

  function getJSON(path, missing) {
    return fetch(RAW + path, { cache: "no-cache" }).then(function (r) {
      if (r.status === 404) return missing;
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.json();
    });
  }

  function emptyOf(kind) {
    var empty = {};
    empty[KINDS[kind].key] = [];
    return empty;
  }

  function loadKind(kind) {
    return getJSON(KINDS[kind].dir + "/index.json", emptyOf(kind)).then(function (d) { return parseRegister(kind, d); });
  }

  function vocabularyOf(data) {
    if (data && !Array.isArray(data.topics)) throw new Error("topics.json");
    return data ? data.topics : null;
  }

  /* Overview and archive: every register, and topics.json when it exists. */
  function loadAll() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (c && Date.now() - c.at < CACHE_MS) return Promise.resolve(c.items);
    } catch (e) { /* storage unavailable */ }
    return Promise.all(Object.keys(KINDS).map(loadKind).concat([getJSON("topics.json", null)])).then(function (res) {
      var vocabulary = vocabularyOf(res.pop());
      var items = applyTopics([].concat.apply([], res), vocabulary);
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), items: items })); }
      catch (e) { /* storage unavailable */ }
      return items;
    });
  }

  /* Viewer: only the register of its own kind, so a link to a Research Note keeps
     working when the Papers or Essays register cannot be reached. topics.json is
     optional here: if it cannot be read, the topics are shown as registered. */
  function loadOne(kind) {
    var vocab = getJSON("topics.json", null).then(vocabularyOf).catch(function () { return null; });
    return Promise.all([loadKind(kind), vocab]).then(function (res) {
      return applyTopics(res[0], res[1]);
    });
  }

  /* ---------- Rendering ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== "") n.textContent = text;
    return n;
  }

  function message(target, text) {
    target.textContent = "";
    target.appendChild(el("p", "note-message", text));
  }

  function tiles(items, lang, t) {
    var box = el("div", "tiles");
    items.forEach(function (it) {
      var a = el("a", "tile");
      a.href = it.href;
      a.appendChild(el("h3", "", it.title));
      if (it.description[lang]) a.appendChild(el("p", "", it.description[lang]));
      var where = t.kind[it.kind] + " · " + (it.kind === "notes" ? it.id : it.date) +
        (it.topics.length ? " · " + it.topics.join(", ") : "");
      a.appendChild(el("p", "where", where));
      box.appendChild(a);
    });
    return box;
  }

  function topicBar(target, items, lang, t, active, base) {
    var counts = topicCounts(items);
    if (!counts.length) { target.textContent = ""; return; }
    var nav = el("nav", "topics");
    nav.setAttribute("aria-label", t.topics);
    var all = el("a", "topic" + (active ? "" : " active"), t.all);
    all.href = base;
    nav.appendChild(all);
    counts.forEach(function (c) {
      var a = el("a", "topic" + (active && topicKey(active) === topicKey(c.topic) ? " active" : ""),
        c.topic + " (" + c.count + ")");
      a.href = base + "?topic=" + encodeURIComponent(c.topic);
      nav.appendChild(a);
    });
    target.textContent = "";
    target.appendChild(nav);
  }

  function section(heading, body, anchor) {
    var s = el("section", "section");
    if (anchor) s.id = anchor;
    var w = el("div", "wrap");
    w.appendChild(el("h2", "", heading));
    w.appendChild(body);
    s.appendChild(w);
    return s;
  }

  /* /nl/ and /en/: topic bar, then either the topic results or the overview. */
  function renderOverview(root, lang) {
    var t = TEXT[lang];
    var topic = new URLSearchParams(location.search).get("topic");
    var bar = root.querySelector("[data-topics]");
    var main = root.querySelector("[data-overview]");
    var notesBox = root.querySelector("[data-notes]") || main;   /* below AI prompts */
    loadAll().then(function (items) {
      topicBar(bar, items, lang, t, topic, "/" + lang + "/");
      main.textContent = "";
      if (notesBox !== main) notesBox.textContent = "";
      if (topic) {
        var hits = byTopic(items, topic);
        var label = hits.length ? hits[0].topics.filter(function (x) { return topicKey(x) === topicKey(topic); })[0] : topic;
        var body = el("div");
        if (!hits.length) { body.appendChild(el("p", "note-message", t.none)); }
        else {
          var shown = hits.slice(0, TOPIC_LIMIT);
          body.appendChild(tiles(shown, lang, t));
          if (hits.length > shown.length) {
            var more = el("p", "more");
            var a = el("a", "", t.shown(shown.length, hits.length));
            a.href = "/" + lang + "/archive/?topic=" + encodeURIComponent(label);
            more.appendChild(a);
            body.appendChild(more);
          }
        }
        main.appendChild(section(label + " (" + hits.length + ")", body, "topic"));
        return;
      }
      var today = amsterdamToday();
      var recent = recentNotes(items, today);
      var notes = el("div");
      notes.appendChild(recent.length ? tiles(recent, lang, t) : el("p", "note-message", t.noneRecent));
      if (items.some(function (it) { return it.kind === "notes" && it.date < windowStart(today); })) {
        var p = el("p", "more");
        var a = el("a", "", t.older);
        a.href = "/" + lang + "/archive/";
        p.appendChild(a);
        notes.appendChild(p);
      }
      [["papers", "Papers"], ["essays", "Essays"]].forEach(function (k) {
        var list = items.filter(function (it) { return it.kind === k[0]; }).sort(newestFirst);
        if (list.length) main.appendChild(section(k[1], tiles(list, lang, t), k[0]));
      });
      notesBox.appendChild(section("Research Notes", notes, "research-notes"));
    }).catch(function () { bar.textContent = ""; message(main, t.unavailable); });
  }

  /* /nl/archive/ and /en/archive/: everything, by month, optionally one topic. */
  function renderArchive(root, lang) {
    var t = TEXT[lang];
    var topic = new URLSearchParams(location.search).get("topic");
    var bar = root.querySelector("[data-topics]");
    var main = root.querySelector("[data-overview]");
    loadAll().then(function (items) {
      topicBar(bar, items, lang, t, topic, "/" + lang + "/archive/");
      var list = (topic ? byTopic(items, topic) : items.slice().sort(newestFirst));
      main.textContent = "";
      if (!list.length) return message(main, t.none);
      var months = {};
      var order = [];
      list.forEach(function (it) {
        var m = it.date.slice(0, 7);
        if (!months[m]) { months[m] = []; order.push(m); }
        months[m].push(it);
      });
      order.forEach(function (m) {
        var name = t.months[parseInt(m.slice(5), 10) - 1] + " " + m.slice(0, 4);
        main.appendChild(section(name, tiles(months[m], lang, t)));
      });
    }).catch(function () { bar.textContent = ""; message(main, t.unavailable); });
  }

  /* Viewer: /research-notes/RN-..., /papers/<name>, /essays/<name>. */
  function locate() {
    var m = /^\/(research-notes|papers|essays)\/([A-Za-z0-9_-]+?)(?:\.pdf)?\/?$/.exec(location.pathname);
    if (!m) return null;
    var kind = m[1] === "research-notes" ? "notes" : m[1];
    return { kind: kind, id: m[2] };
  }

  function isIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function renderViewer(target, lang) {
    var t = TEXT[lang];
    var where = locate();
    var head = document.getElementById("note-head");
    if (!where) return message(target, t.notFound);
    loadOne(where.kind).then(function (items) {
      var it = items.filter(function (x) { return x.kind === where.kind && x.id === where.id; })[0];
      if (!it) return message(target, t.notFound);
      document.title = "ClaritasZ · " + it.title;
      if (head) {
        head.querySelector("h1").textContent = it.title;
        head.querySelector(".note-meta").textContent = t.kind[it.kind] + " · " +
          (it.kind === "notes" ? it.id + " · " : "") + it.date +
          (it.topics.length ? " · " + it.topics.join(", ") : "");
      }
      showPdf(target, it, t);
    }).catch(function () { message(target, t.unavailable); });
  }

  function showPdf(target, it, t) {
    var bar = el("p", "note-actions");
    var dl = el("a", "", t.download);
    dl.href = it.source;
    dl.download = it.file;
    var open = el("a", "", t.open);
    open.href = it.source;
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
    fetch(it.source)
      .then(function (r) { if (!r.ok) throw new Error("pdf " + r.status); return r.blob(); })
      .then(function (blob) {
        var url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        dl.href = url;
        open.href = url;
        stage.textContent = "";
        if (isIOS()) return;
        var frame = el("iframe", "note-frame");
        frame.src = url;
        frame.title = it.title;
        stage.appendChild(frame);
      })
      .catch(function () { message(stage, t.unavailable); });
  }

  /* ---------- Entry point ---------- */

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var lang = document.documentElement.lang === "nl" ? "nl" : "en";
      var page = document.querySelector("[data-page]");
      if (!page) return;
      var kind = page.getAttribute("data-page");
      if (kind === "overview") renderOverview(page, lang);
      if (kind === "archive") renderArchive(page, lang);
      if (kind === "viewer") renderViewer(page.querySelector("[data-viewer]"), lang);
    });
  }

  if (typeof module !== "undefined") {
    module.exports = {
      validItem: validItem, parseRegister: parseRegister, applyTopics: applyTopics,
      topicCounts: topicCounts, byTopic: byTopic, recentNotes: recentNotes,
      windowStart: windowStart, amsterdamToday: amsterdamToday, topicKey: topicKey
    };
  }
})();
