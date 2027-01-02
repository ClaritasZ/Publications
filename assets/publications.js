/* ClaritasZ publications: Research Notes, Papers and Essays.
 *
 * Interfaceafspraak Publicaties 00.005.
 *
 * Every kind has a register in the public repository ClaritasZ/Publications:
 *   research-notes/index.json   { "notes":  [ ... ] }
 *   papers/index.json           { "papers": [ ... ] }
 *   essays/index.json           { "essays": [ ... ] }
 * The browser reads them when a visitor opens a page, so a new publication
 * needs no Netlify build and no change to this code. It reads them through
 * /bron/, which netlify.toml forwards to the repository, so the page itself
 * never shows where the files live.
 *
 * A register item is one manifestation (one PDF in one language) of a work.
 * Manifestations of the same work share a work_id. The site shows works: per
 * work the manifestation in the language of the page if there is one,
 * otherwise another. A work counts once. Its date is the date of its first
 * published manifestation. Items without work_id are works on their own;
 * items without lang are English.
 *
 * Topics are English keys. topic-translations.json gives the Dutch labels; a
 * missing translation shows the English key. If topics.json exists, it is the
 * controlled list of topics. Case and spacing never make two topics different.
 *
 * display.json decides what the overview shows: the order of the sections, per
 * kind the number of days, the maximum and the minimum, and which publications
 * are pinned to the overview or moved to the archive. A missing file or an
 * invalid value means the default in DISPLAY below. The archive and the
 * publication pages never look at it: every publication keeps its address.
 *
 * The overview and the archive read every register. A publication page reads
 * only the register of its own kind. When GitHub cannot be reached the page
 * says so and shows nothing else.
 */
(function () {
  "use strict";

  var RAW = "/bron/";
  var CACHE_KEY = "claritasz-publications-v3";
  var CACHE_MS = 5 * 60 * 1000;
  var TOPIC_LIMIT = 16;      /* works shown for one topic */
  var NOTE_ID = /^RN-(\d{4}-\d{2}-\d{2})(?:-(NL|EN))?$/;
  var WORK_ID = /^W-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z-[0-9BCDFGHJKLMNPQRSTVWXZ]{6}$/;
  var DATE = /^\d{4}-\d{2}-\d{2}$/;
  var FILE = /^[A-Za-z0-9_-]+\.pdf$/;
  var LANGS = ["nl", "en"];

  /* Used when display.json is missing or a value in it is invalid. days counts
     today: 16 is today and the 15 calendar days before it. null is no limit. */
  var DISPLAY = {
    order: ["papers", "essays", "prompts", "research-notes"],
    notes:  { days: 16,   max: null, min: 0 },
    papers: { days: null, max: null, min: 0 },
    essays: { days: null, max: null, min: 0 }
  };

  var KINDS = {
    notes:  { dir: "research-notes", key: "notes", heading: "Research Notes" },
    papers: { dir: "papers", key: "papers", heading: "Papers" },
    essays: { dir: "essays", key: "essays", heading: "Essays" }
  };

  var TEXT = {
    nl: {
      unavailable: "Brongegevens momenteel niet beschikbaar.",
      notFound: "Deze publicatie bestaat niet.",
      noneRecent: function (kind, days) {
        return "Geen " + this.plural[kind] + (days === 1 ? " vandaag." : " in de afgelopen " + days + " dagen.");
      },
      none: "Nog niets gepubliceerd.",
      download: "PDF downloaden", loading: "Laden…",
      topic: "Onderwerp", all: "Alle onderwerpen",
      shown: function (s, t) { return s + " van " + t + " getoond · " + (t - s) + " meer in het archief"; },
      older: function (kind) { return (kind === "notes" ? "Oudere " : "Meer ") + this.plural[kind] + " in het archief"; },
      plural: { notes: "research notes", papers: "papers", essays: "essays" },
      kind: { notes: "Research Note", papers: "Paper", essays: "Essay" },
      version: { nl: "Nederlandse versie", en: "English version" },
      months: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus",
               "september", "oktober", "november", "december"]
    },
    en: {
      unavailable: "Source data currently unavailable.",
      notFound: "This publication does not exist.",
      noneRecent: function (kind, days) {
        return "No " + this.plural[kind] + (days === 1 ? " today." : " in the last " + days + " days.");
      },
      none: "Nothing published yet.",
      download: "Download PDF", loading: "Loading…",
      topic: "Topic", all: "All topics",
      shown: function (s, t) { return s + " of " + t + " shown · " + (t - s) + " more in the archive"; },
      older: function (kind) { return (kind === "notes" ? "Older " : "More ") + this.plural[kind] + " in the archive"; },
      plural: { notes: "research notes", papers: "papers", essays: "essays" },
      kind: { notes: "Research Note", papers: "Paper", essays: "Essay" },
      version: { nl: "Nederlandse versie", en: "English version" },
      months: ["January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]
    }
  };

  /* ---------- Pure functions, also used by the test harness ---------- */

  function topicKey(s) {
    return String(s).trim().replace(/\s+/g, " ").toLowerCase();
  }

  function clean(s) {
    return String(s).trim().replace(/\s+/g, " ");
  }

  function validWorkId(w) {
    var m = WORK_ID.exec(w);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] &&
      d.getUTCHours() === +m[4] && d.getUTCMinutes() === +m[5] && d.getUTCSeconds() === +m[6];
  }

  /* One register item, one manifestation. Invalid items return null. */
  function validItem(kind, m) {
    if (!m || typeof m !== "object") return null;
    if (!DATE.test(m.date) || typeof m.title !== "string" || !m.title.trim()) return null;
    if (typeof m.file !== "string" || !FILE.test(m.file)) return null;
    if (typeof m.description_en !== "string" || typeof m.description_nl !== "string") return null;
    var lang = m.lang === undefined ? "en" : m.lang;
    if (LANGS.indexOf(lang) === -1) return null;
    if (m.work_id !== undefined && !validWorkId(m.work_id)) return null;
    if (kind === "notes") {
      var n = NOTE_ID.exec(m.note_id);
      if (!n) return null;
      if (n[2] && n[2].toLowerCase() !== lang) return null;      /* suffix matches lang */
      if (!n[2] && m.date !== n[1]) return null;                 /* base id: date matches */
      if (m.file.indexOf("ClaritasZ_" + m.note_id + "_") !== 0) return null;
    }
    var topics = Array.isArray(m.topics) ? m.topics.filter(function (t) {
      return typeof t === "string" && t.trim();
    }) : [];
    var id = kind === "notes" ? m.note_id : m.file.slice(0, -4);
    return {
      kind: kind, id: id, lang: lang, date: m.date, title: m.title.trim(), file: m.file,
      work: m.work_id || (kind + ":" + id),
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
      if (!x || seen["id:" + x.id] || seen[x.work + "|" + x.lang]) return false;
      seen["id:" + x.id] = seen[x.work + "|" + x.lang] = true;
      return true;
    });
  }

  /* Map every item's topics to canonical keys. vocabulary: array or null. */
  function applyTopics(items, vocabulary) {
    var canon = {};
    if (vocabulary) vocabulary.forEach(function (v) { canon[topicKey(v)] = clean(v); });
    items.forEach(function (it) {
      var seen = {};
      it.topics = it.topics.map(function (t) {
        var k = topicKey(t);
        if (!canon[k]) {
          if (vocabulary) return null;          /* not on the controlled list */
          canon[k] = clean(t);                  /* first spelling wins */
        }
        if (seen[k]) return null;
        seen[k] = true;
        return canon[k];
      }).filter(Boolean);
    });
    return items;
  }

  /* Group manifestations into works. */
  function groupWorks(items) {
    var works = {};
    var order = [];
    items.forEach(function (it) {
      var w = works[it.work];
      if (!w) {
        w = works[it.work] = { id: it.work, kind: it.kind, date: it.date, topics: [], versions: {} };
        order.push(it.work);
      }
      if (it.kind !== w.kind || w.versions[it.lang]) return;   /* inconsistent: keep the first */
      w.versions[it.lang] = it;
      if (it.date < w.date) w.date = it.date;                 /* first published manifestation */
      it.topics.forEach(function (t) {
        if (w.topics.map(topicKey).indexOf(topicKey(t)) === -1) w.topics.push(t);
      });
    });
    return order.map(function (k) { return works[k]; });
  }

  function pick(work, lang) {
    return work.versions[lang] || work.versions[lang === "nl" ? "en" : "nl"];
  }

  function newestFirst(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  }

  function label(topic, lang, translations) {
    if (lang !== "nl" || !translations) return topic;
    var k = topicKey(topic);
    for (var key in translations) {
      if (topicKey(key) === k && typeof translations[key] === "string" && translations[key].trim()) {
        return clean(translations[key]);
      }
    }
    return topic;
  }

  function topicCounts(works) {
    var counts = {};
    works.forEach(function (w) {
      w.topics.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    return Object.keys(counts).map(function (t) { return { topic: t, count: counts[t] }; });
  }

  /* A topic in an address may be the English key or a Dutch label. */
  function resolveTopic(param, works, translations) {
    if (!param) return null;
    var k = topicKey(param);
    var keys = topicCounts(works).map(function (c) { return c.topic; });
    for (var i = 0; i < keys.length; i++) {
      if (topicKey(keys[i]) === k || topicKey(label(keys[i], "nl", translations)) === k) return keys[i];
    }
    return clean(param);
  }

  function menuEntries(works, lang, translations) {
    return topicCounts(works).map(function (c) {
      return { topic: c.topic, count: c.count, label: label(c.topic, lang, translations) };
    }).sort(function (a, b) {
      return a.label.localeCompare(b.label, lang, { sensitivity: "base" });
    });
  }

  function byTopic(works, topic) {
    var k = topicKey(topic);
    return works.filter(function (w) {
      return w.topics.some(function (t) { return topicKey(t) === k; });
    }).sort(newestFirst);
  }

  /* Date of today in Amsterdam, and the first day of the recent window. */
  function amsterdamToday(now) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(now || new Date());
  }

  function windowStart(today, days) {
    var d = new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - (days - 1));
    return d.toISOString().slice(0, 10);
  }

  /* display.json, checked value by value against DISPLAY. */
  function displaySettings(data) {
    var given = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    function number(value, least, otherwise) {
      if (value === null && otherwise !== 0) return null;
      return typeof value === "number" && value % 1 === 0 && value >= least && value <= 36500 ? value : otherwise;
    }
    function addresses(value) {
      return Array.isArray(value) ? value.filter(function (x) { return typeof x === "string"; }) : [];
    }
    var order = [];
    (Array.isArray(given.order) ? given.order : []).concat(DISPLAY.order).forEach(function (name) {
      if (DISPLAY.order.indexOf(name) !== -1 && order.indexOf(name) === -1) order.push(name);
    });
    var settings = { order: order, pin: addresses(given.pin), archive: addresses(given.archive) };
    Object.keys(KINDS).forEach(function (kind) {
      var g = given[KINDS[kind].dir];
      if (!g || typeof g !== "object") g = {};
      settings[kind] = {
        days: number(g.days, 1, DISPLAY[kind].days),
        max: number(g.max, 0, DISPLAY[kind].max),
        min: number(g.min, 0, DISPLAY[kind].min)
      };
    });
    return settings;
  }

  /* Is one of the versions of this work in the list? "papers/the-value-journey" */
  function listed(work, addresses) {
    return Object.keys(work.versions).some(function (lang) {
      return addresses.indexOf(work.versions[lang].href.slice(1)) !== -1;
    });
  }

  /* What the overview shows of one kind, newest first, and whether the archive
     holds more. archive wins over pin, pin over min, min over days and max. */
  function selectWorks(works, kind, settings, today) {
    var s = settings[kind];
    var all = works.filter(function (w) {
      return w.kind === kind && (kind !== "notes" || w.date <= today);
    }).sort(newestFirst);
    var open = all.filter(function (w) { return !listed(w, settings.archive); });
    var from = s.days === null ? "" : windowStart(today, s.days);
    var count = open.filter(function (w) { return w.date >= from; }).length;
    if (s.max !== null) count = Math.min(count, s.max);
    count = Math.max(count, s.min);
    var shown = open.filter(function (w, i) { return i < count || listed(w, settings.pin); });
    return { shown: shown, more: shown.length < all.length };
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

  /* Optional files: missing or unreadable means "not there". */
  function loadExtras() {
    var vocab = getJSON("topics.json", null).then(vocabularyOf).catch(function () { return null; });
    var tr = getJSON("topic-translations.json", null).then(function (d) {
      return d && d.nl && typeof d.nl === "object" ? d.nl : null;
    }).catch(function () { return null; });
    var display = getJSON("display.json", null).catch(function () { return null; });
    return Promise.all([vocab, tr, display]);
  }

  /* Overview and archive: every register. */
  function loadAll() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (c && Date.now() - c.at < CACHE_MS) return Promise.resolve(c.data);
    } catch (e) { /* storage unavailable */ }
    return Promise.all([Promise.all(Object.keys(KINDS).map(loadKind)), loadExtras()]).then(function (res) {
      var items = applyTopics([].concat.apply([], res[0]), res[1][0]);
      var data = { items: items, translations: res[1][1], display: res[1][2] };
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: data })); }
      catch (e) { /* storage unavailable */ }
      return data;
    });
  }

  /* Viewer: only the register of its own kind, so a link to a Research Note keeps
     working when the Papers or Essays register cannot be reached. */
  function loadOne(kind) {
    return Promise.all([loadKind(kind), loadExtras()]).then(function (res) {
      return { items: applyTopics(res[0], res[1][0]), translations: res[1][1] };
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

  function tiles(works, lang, t, translations) {
    var box = el("div", "tiles");
    works.forEach(function (w) {
      var it = pick(w, lang);
      var a = el("a", "tile");
      a.href = it.href;
      if (it.lang !== lang) a.setAttribute("hreflang", it.lang);
      a.appendChild(el("h3", "", it.title));
      if (it.description[lang]) a.appendChild(el("p", "", it.description[lang]));
      var parts = [t.kind[w.kind], w.kind === "notes" ? it.id : w.date];
      if (it.lang !== lang) parts.push(it.lang.toUpperCase());
      if (w.topics.length) parts.push(w.topics.map(function (x) { return label(x, lang, translations); }).join(", "));
      a.appendChild(el("p", "where", parts.join(" · ")));
      box.appendChild(a);
    });
    return box;
  }

  function topicMenu(target, works, lang, t, translations, active, base) {
    var entries = menuEntries(works, lang, translations);
    target.textContent = "";
    if (!entries.length) return;
    var id = "topic-menu";
    var lab = el("label", "topic-label", t.topic);
    lab.setAttribute("for", id);
    var select = el("select", "topic-menu");
    select.id = id;
    var all = el("option", "", t.all);
    all.value = "";
    select.appendChild(all);
    entries.forEach(function (e) {
      var o = el("option", "", e.label + " (" + e.count + ")");
      o.value = e.topic;
      if (active && topicKey(active) === topicKey(e.topic)) o.selected = true;
      select.appendChild(o);
    });
    select.addEventListener("change", function () {
      location.href = base + (select.value ? "?topic=" + encodeURIComponent(select.value) : "");
    });
    target.appendChild(lab);
    target.appendChild(select);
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

  /* One kind on the overview, or null when there is nothing to say about it. */
  function kindSection(kind, works, settings, today, lang, t, translations) {
    var days = settings[kind].days;
    var choice = selectWorks(works, kind, settings, today);
    var body = el("div");
    if (choice.shown.length) body.appendChild(tiles(choice.shown, lang, t, translations));
    else if (settings[kind].max === 0) return null;            /* switched off */
    else if (days !== null && (choice.more || kind === "notes")) {
      body.appendChild(el("p", "note-message", t.noneRecent(kind, days)));
    }
    else if (kind === "notes") body.appendChild(el("p", "note-message", t.none));
    else return null;
    if (choice.more) {
      var p = el("p", "more");
      var link = el("a", "", t.older(kind));
      link.href = "/" + lang + "/archive/";
      p.appendChild(link);
      body.appendChild(p);
    }
    return section(KINDS[kind].heading, body, KINDS[kind].dir);
  }

  /* /nl/ and /en/: topic menu, then either the topic results or the overview. */
  function renderOverview(root, lang) {
    var t = TEXT[lang];
    var param = new URLSearchParams(location.search).get("topic");
    var bar = root.querySelector("[data-topics]");
    var main = root.querySelector("[data-overview]");
    var prompts = root.querySelector("#prompts");                /* built by build.py */
    loadAll().then(function (data) {
      var tr = data.translations;
      var works = groupWorks(data.items);
      var topic = resolveTopic(param, works, tr);
      topicMenu(bar, works, lang, t, tr, topic, "/" + lang + "/");
      main.textContent = "";
      if (topic) {
        var hits = byTopic(works, topic);
        var body = el("div");
        if (!hits.length) { body.appendChild(el("p", "note-message", t.none)); }
        else {
          var shown = hits.slice(0, TOPIC_LIMIT);
          body.appendChild(tiles(shown, lang, t, tr));
          if (hits.length > shown.length) {
            var more = el("p", "more");
            var a = el("a", "", t.shown(shown.length, hits.length));
            a.href = "/" + lang + "/archive/?topic=" + encodeURIComponent(topic);
            more.appendChild(a);
            body.appendChild(more);
          }
        }
        main.appendChild(section(label(topic, lang, tr) + " (" + hits.length + ")", body, "topic"));
        return;
      }
      var today = amsterdamToday();
      var settings = displaySettings(data.display);
      settings.order.forEach(function (name) {
        if (name === "prompts") { if (prompts) main.appendChild(prompts); return; }
        var kind = name === "research-notes" ? "notes" : name;
        var s = kindSection(kind, works, settings, today, lang, t, tr);
        if (s) main.appendChild(s);
      });
    }).catch(function () {
      bar.textContent = "";
      message(main, t.unavailable);
    });
  }

  /* /nl/archive/ and /en/archive/: every work, by month, optionally one topic. */
  function renderArchive(root, lang) {
    var t = TEXT[lang];
    var param = new URLSearchParams(location.search).get("topic");
    var bar = root.querySelector("[data-topics]");
    var main = root.querySelector("[data-overview]");
    loadAll().then(function (data) {
      var tr = data.translations;
      var works = groupWorks(data.items);
      var topic = resolveTopic(param, works, tr);
      topicMenu(bar, works, lang, t, tr, topic, "/" + lang + "/archive/");
      var list = topic ? byTopic(works, topic) : works.slice().sort(newestFirst);
      main.textContent = "";
      if (!list.length) return message(main, t.none);
      var months = {};
      var order = [];
      list.forEach(function (w) {
        var m = w.date.slice(0, 7);
        if (!months[m]) { months[m] = []; order.push(m); }
        months[m].push(w);
      });
      order.forEach(function (m) {
        var name = t.months[parseInt(m.slice(5), 10) - 1] + " " + m.slice(0, 4);
        main.appendChild(section(name, tiles(months[m], lang, t, tr)));
      });
    }).catch(function () { bar.textContent = ""; message(main, t.unavailable); });
  }

  /* Viewer: /research-notes/RN-..., /papers/<name>, /essays/<name>. */
  function locate() {
    var m = /^\/(research-notes|papers|essays)\/([A-Za-z0-9_-]+?)(?:\.pdf)?\/?$/.exec(location.pathname);
    if (!m) return null;
    return { kind: m[1] === "research-notes" ? "notes" : m[1], id: m[2] };
  }

  /* The PDF is drawn into the page with pdf.js, page by page, so it reads the
   * same on a desktop, an iPhone, an Android phone and in the LinkedIn
   * browser. When pdf.js cannot be loaded the page falls back to an iframe,
   * which only desktop browsers show. */
  var PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  var pdfjsReady = null;

  function loadPdfjs() {
    if (pdfjsReady) return pdfjsReady;
    pdfjsReady = new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      var s = document.createElement("script");
      s.src = PDFJS + "pdf.min.js";
      s.onload = function () {
        if (!window.pdfjsLib) return reject(new Error("pdf.js"));
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
        resolve(window.pdfjsLib);
      };
      s.onerror = function () { reject(new Error("pdf.js")); };
      document.head.appendChild(s);
    });
    return pdfjsReady;
  }

  function drawPages(stage, bytes, title) {
    return loadPdfjs().then(function (lib) {
      return lib.getDocument({ data: bytes }).promise;
    }).then(function (doc) {
      var box = el("div", "note-pages");
      box.setAttribute("aria-label", title);
      stage.textContent = "";
      stage.appendChild(box);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var n = 0;
      function next() {
        n += 1;
        if (n > doc.numPages) return null;
        return doc.getPage(n).then(function (pg) {
          var width = box.clientWidth || 800;
          var base = pg.getViewport({ scale: 1 });
          var view = pg.getViewport({ scale: (width / base.width) * ratio });
          var canvas = el("canvas", "note-page");
          canvas.width = Math.floor(view.width);
          canvas.height = Math.floor(view.height);
          box.appendChild(canvas);
          return pg.render({ canvasContext: canvas.getContext("2d"), viewport: view }).promise;
        }).then(next);
      }
      return next();
    });
  }

  function renderViewer(target) {
    var where = locate();
    var head = document.getElementById("note-head");
    if (!where) return message(target, TEXT.en.notFound);
    loadOne(where.kind).then(function (data) {
      var it = data.items.filter(function (x) { return x.id === where.id; })[0];
      if (!it) return message(target, TEXT.en.notFound);
      var lang = it.lang;
      var t = TEXT[lang];
      var work = groupWorks(data.items).filter(function (w) { return w.id === it.work; })[0];
      document.documentElement.lang = lang;
      document.title = "ClaritasZ · " + it.title;
      if (head) {
        head.querySelector("h1").textContent = it.title;
        var crumb = head.querySelector(".crumb a");
        if (crumb) {
          crumb.textContent = lang === "nl" ? "Publicaties" : "Publications";
          crumb.href = "/" + lang + "/";
        }
        var parts = [t.kind[it.kind]];
        if (it.kind === "notes") parts.push(it.id);
        parts.push(it.date);
        if (work.topics.length) parts.push(work.topics.map(function (x) { return label(x, lang, data.translations); }).join(", "));
        head.querySelector(".note-meta").textContent = parts.join(" · ");
      }
      showPdf(target, it, t, work);
    }).catch(function () { message(target, TEXT.en.unavailable); });
  }

  function showPdf(target, it, t, work) {
    var bar = el("p", "note-actions");
    var dl = el("a", "", t.download);
    dl.download = it.file;
    bar.appendChild(dl);
    LANGS.forEach(function (l) {
      var other = work.versions[l];
      if (!other || other === it) return;
      var a = el("a", "", t.version[l]);
      a.href = other.href;
      a.hreflang = l;
      a.lang = l;
      bar.appendChild(document.createTextNode(" · "));
      bar.appendChild(a);
    });
    var stage = el("div", "note-stage");
    stage.appendChild(el("p", "note-message", t.loading));
    target.textContent = "";
    target.appendChild(bar);
    target.appendChild(stage);
    fetch(it.source)
      .then(function (r) { if (!r.ok) throw new Error("pdf " + r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        var url = URL.createObjectURL(new Blob([buf], { type: "application/pdf" }));
        dl.href = url;
        return drawPages(stage, new Uint8Array(buf.slice(0)), it.title).catch(function () {
          stage.textContent = "";
          var frame = el("iframe", "note-frame");
          frame.src = url;
          frame.title = it.title;
          stage.appendChild(frame);
        });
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
      if (kind === "viewer") renderViewer(page.querySelector("[data-viewer]"));
    });
  }

  if (typeof module !== "undefined") {
    module.exports = {
      validItem: validItem, validWorkId: validWorkId, parseRegister: parseRegister,
      applyTopics: applyTopics, groupWorks: groupWorks, pick: pick, label: label,
      resolveTopic: resolveTopic, topicCounts: topicCounts, menuEntries: menuEntries,
      byTopic: byTopic, windowStart: windowStart,
      displaySettings: displaySettings, selectWorks: selectWorks,
      amsterdamToday: amsterdamToday, topicKey: topicKey
    };
  }
})();
