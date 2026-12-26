/* Draws the page. Every number comes from model.js; this file only lays it out.
   No external request, no innerHTML from data: text goes in through textContent. */
(function () {
  "use strict";

  var LEVELS = ["bund", "kanton", "stadt"];
  var LEVEL_NAME = { bund: "Confederation", kanton: "Canton of Zurich", stadt: "City of Zurich" };
  var LEVEL_SHORT = { bund: "Bund", kanton: "Kanton", stadt: "Stadt" };
  var SOCIAL_NAME = { ahv_iv_eo: "AHV / IV / EO", alv: "ALV (unemployment insurance)",
                      nbu: "NBU (non-occupational accident)", bvg: "BVG (occupational pension)" };
  var NOT_MODELLED = { commuting: "commuting costs", meals: "meals away from home",
                       further_education: "further education", pillar_3a: "pillar 3a contributions",
                       donations: "donations", debt_interest: "debt interest", childcare: "childcare" };
  var SVG = "http://www.w3.org/2000/svg";
  var CHF = new Intl.NumberFormat("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var CHF0 = new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 });
  var PCT = new Intl.NumberFormat("en", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

  /* A Parole's word in data.json, how the page says it, and the mark its slot shows. */
  var PAROLE = { ja: "Yes", nein: "No", frei: "Free vote", keine: "None given" };
  var MARK = { ja: "✓", nein: "✕", frei: "○", keine: "–", a: "A", b: "B" };
  var DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  var model, data, result, view = "stadt", shown = 0;
  /* What the person types: a gross salary, or the tax on their bill to each level. A typed
     amount stays in this page's memory: nothing stores it or sends it anywhere. */
  var fromBill = false, CAP_CHF = 100000000;
  /* The drill-down: the codes clicked into from the areas down, and the table rows opened
     below that, keyed by their path. */
  var path = [], opened = {};

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) {
    var e = document.createElement(tag), k;
    for (k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVG, tag), k;
    for (k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function chf(rappen) { return "CHF " + CHF.format(rappen / 100); }
  function chf0(francs) { return "CHF " + CHF0.format(francs); }
  function colour(level) { return "var(--level-" + level + ")"; }
  /* Charts are drawn at the width they are shown at, so their text stays 12 px on every screen. */
  function widthOf(box) {
    var cs = window.getComputedStyle(box);
    var w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(Math.floor(w) || 720, 240);
  }
  function canvas(box, h, title) {
    var w = widthOf(box), s = svg("svg", { width: w, height: h, viewBox: "0 0 " + w + " " + h, role: "img" });
    s.appendChild(svg("title", {}, title));
    return s;
  }

  /* ── the hover layer ── */
  function tip(node, text) {
    /* Pointer events, so a tap on a phone shows the same figure a hover does; the table below each
       chart carries every figure too, for a keyboard. */
    function show(ev) {
      var t = $("tip");
      t.textContent = text; t.hidden = false;
      t.style.left = Math.max(8, Math.min(ev.clientX + 14, window.innerWidth - 290)) + "px";
      t.style.top = (ev.clientY + 14) + "px";
    }
    node.addEventListener("pointermove", show);
    node.addEventListener("pointerdown", show);
    node.addEventListener("pointerleave", function () { $("tip").hidden = true; });
  }

  /* A horizontal bar, 4 px rounded at its data end, anchored at x. */
  function bar(g, x, y, w, h, fill, text) {
    if (w <= 0) return;
    var r = svg("rect", { x: x, y: y, width: Math.max(w, 1), height: h, rx: Math.min(4, w / 2), fill: fill });
    g.appendChild(r);
    if (text) tip(r, text);
  }

  /* ── the tiles and the three-level bar ── */
  /* In bill mode no salary exists, so a text that says "income tax" or "at your income" says "tax". */
  function says(text) {
    return fromBill ? text.replace(/Income tax/g, "Tax").replace(/income tax/g, "tax")
      .replace(/At your income/g, "At your tax").replace(/at your income/g, "at your tax") : text;
  }

  function drawTax() {
    var t = result.tax, tiles = clear($("tiles"));
    function tile(k, v) {
      var d = el("div", { "class": "tile" });
      d.appendChild(el("div", { "class": "k" }, k)); d.appendChild(el("div", { "class": "v" }, v));
      tiles.appendChild(d);
    }
    tile(says("Income tax, 2026"), chf(t.total));
    LEVELS.forEach(function (l) { tile(LEVEL_NAME[l], chf(t[l])); });
    if (result.taxable) {
      var gross = result.taxable.gross;
      tile("Of your gross salary", gross > 0 ? PCT.format(t.total / 100 / gross) : "—");
    }

    var box = clear($("levels")), W = widthOf(box), s = canvas(box, 56, says("Your income tax by level"));
    var x = 0, total = t.total || 1;
    LEVELS.forEach(function (l) {
      var w = t[l] / total * W;
      bar(s, x, 0, Math.max(w - 2, 0), 28, colour(l), LEVEL_NAME[l] + ": " + chf(t[l]) + " (" + PCT.format(t[l] / total) + ")");
      if (w > 90) s.appendChild(svg("text", { x: x + 4, y: 46 }, LEVEL_SHORT[l] + " " + PCT.format(t[l] / total)));
      x += w;
    });
    box.appendChild(s);
    var legend = el("div", { "class": "legend" });
    LEVELS.forEach(function (l) {
      var sp = el("span", {}, LEVEL_NAME[l] + " — " + chf(t[l]));
      sp.style.setProperty("--swatch", colour(l));
      legend.appendChild(sp);
    });
    box.appendChild(legend);
  }

  /* ── what it pays for ── */
  function drawSwitch() {
    var box = clear($("level-switch"));
    ["stadt", "kanton", "bund", "all"].forEach(function (v) {
      var b = el("button", { "aria-pressed": String(v === view), type: "button" },
                 v === "all" ? "All three" : LEVEL_NAME[v]);
      b.addEventListener("click", function () { view = v; path = []; opened = {}; drawSwitch(); drawAreas(); });
      box.appendChild(b);
    });
  }

  function viewLevels() { return view === "all" ? LEVELS : [view]; }

  /* One level's rows below `p`, a list of codes from the areas down; none where `p` leads nowhere. */
  function nodesAt(level, p) {
    var list = result.spending[level], i, k, hit;
    for (i = 0; i < p.length; i++) {
      hit = null;
      for (k = 0; k < list.length; k++) if (list[k].code === p[i]) hit = list[k];
      if (!hit) return [];
      list = hit.sub || [];
    }
    return list;
  }

  /* The rows below `p`, merged across the levels shown by code. Safe at every depth because a code
     means the same thing wherever it appears: an HRM2 function code is national, a canton row that
     is no HRM2 function carries a letter (11b, 27a — data/spending/kanton/2026.yaml says so), and a
     type is `<row>:<type>`. A plain code given to anything else would merge unrelated rows here.
     The merged row: {code, name, kind, rp: {level:
     rappen}, total, self, more}. `more` — it has children and carries some of your tax. Biggest
     first, the areas that fund themselves last. */
  function rowsAt(p) {
    var byCode = {}, order = [];
    viewLevels().forEach(function (l) {
      nodesAt(l, p).forEach(function (s) {
        if (!byCode[s.code]) {
          byCode[s.code] = { code: s.code, name: s.name, kind: s.kind, rp: {}, total: 0, self: true, more: false };
          order.push(s.code);
        }
        var r = byCode[s.code];
        r.rp[l] = s.rappen; r.total += s.rappen; r.self = r.self && s.funds_itself;
        r.more = r.more || (s.sub.length > 0 && s.rappen > 0);
        if (l === "stadt") r.name = s.name;
      });
    });
    var list = order.map(function (c) { return byCode[c]; });
    return list.filter(function (r) { return !r.self; }).sort(function (a, b) { return b.total - a.total; })
      .concat(list.filter(function (r) { return r.self; }));
  }

  /* A row as the table names it: a type or a `rest` row has no code worth printing. */
  function label(r) { return r.kind === "type" || r.code.indexOf("-rest") > 0 ? r.name : r.code + " " + r.name; }

  /* The bar under the pointer is redrawn away, so its figure goes with it. */
  function drill(p) { path = p; $("tip").hidden = true; drawAreas(); $("h-spend").scrollIntoView({ block: "nearest" }); }

  /* The trail back up: every step a button but the one you are on. */
  function drawCrumbs() {
    var box = clear($("crumbs")), at = [];
    function step(text, p) {
      if (p.length === path.length) { box.appendChild(el("span", { "class": "crumb here", "aria-current": "location" }, text)); return; }
      var b = el("button", { type: "button", "class": "crumb" }, text);
      b.addEventListener("click", function () { drill(p); });
      box.appendChild(b);
    }
    step("All areas", []);
    path.forEach(function (code) {
      var r = rowsAt(at).filter(function (x) { return x.code === code; })[0];
      at = at.concat([code]);
      box.appendChild(el("span", { "class": "sep", "aria-hidden": "true" }, "›"));
      step(label(r), at);
    });
  }

  function drawAreas() {
    var levels = viewLevels();
    var basis = clear($("basis"));
    levels.forEach(function (l) {
      var s = data.spending[l];
      basis.appendChild(el("span", {}, LEVEL_NAME[l] + ": " + s.basis_label +
        (s.basis === "accounts" ? " — applied to the 2026 tax, so it assumes 2026 is spent in the 2025 proportions. " : ". ")));
    });

    var list = rowsAt(path);
    if (!list.length && path.length) { path = []; list = rowsAt(path); }
    drawCrumbs();
    $("by-type").hidden = !list.some(function (r) { return r.kind === "type"; });

    var paid = list.filter(function (r) { return !r.self; });
    var maxRp = Math.max.apply(null, paid.map(function (r) { return r.total; }).concat([1]));
    var ROW = 40, box = clear($("areas")), W = widthOf(box);
    var s = canvas(box, list.length * ROW + 4, "Your tax by area");
    list.forEach(function (r, i) {
      var y = i * ROW, x = 0, g = svg("g", { "class": r.more ? "row more" : "row" });
      if (r.more) {
        /* The whole row is the target, a keyboard reaches it too, and the bars keep their figures. */
        g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
        g.setAttribute("aria-label", r.name + ", " + chf(r.total) + ": show what it is made of");
        g.appendChild(svg("rect", { x: 0, y: y, width: W, height: ROW - 2, "class": "hit" }));
        g.addEventListener("click", function () { drill(path.concat([r.code])); });
        g.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); drill(path.concat([r.code])); }
        });
      }
      var name = r.name + (r.more ? " ›" : "");
      var room = Math.floor((W - 110) / 6.6), text = name.length > room ? name.slice(0, room - 1) + "…" : name;
      var t = svg("text", { x: 0, y: y + 13 }, text);
      if (text !== name) t.appendChild(svg("title", {}, r.name));
      g.appendChild(t);
      g.appendChild(svg("text", { x: W, y: y + 13, "text-anchor": "end", "class": r.self ? "muted" : "" },
                        r.self ? "funds itself" : chf(r.total)));
      g.appendChild(svg("rect", { x: 0, y: y + 19, width: W, height: 12, rx: 4, "class": "track" }));
      levels.forEach(function (l) {
        var w = (r.rp[l] || 0) / maxRp * W;
        bar(g, x, y + 19, Math.max(w - (levels.length > 1 ? 2 : 0), 0), 12, colour(l),
            r.name + " — " + LEVEL_NAME[l] + ": " + chf(r.rp[l] || 0));
        x += w;
      });
      s.appendChild(g);
    });
    box.appendChild(s);
    if (levels.length > 1) {
      var legend = el("div", { "class": "legend" });
      LEVELS.forEach(function (l) { var sp = el("span", {}, LEVEL_NAME[l]); sp.style.setProperty("--swatch", colour(l)); legend.appendChild(sp); });
      box.appendChild(legend);
    }
    drawAreaTable(levels);
  }

  /* The table holds the chart's rows, and each opens in place onto its children, as deep as they go. */
  function drawAreaTable(levels) {
    var t = clear($("area-table")), head = el("tr");
    var total = levels.reduce(function (a, l) { return a + result.tax[l]; }, 0) || 1;
    head.appendChild(el("th", {}, path.length ? "Part" : "Area"));
    if (levels.length > 1) levels.forEach(function (l) { head.appendChild(el("th", { "class": "chf" }, LEVEL_SHORT[l])); });
    head.appendChild(el("th", { "class": "chf" }, levels.length > 1 ? "Total" : "Your tax"));
    head.appendChild(el("th", { "class": "n" }, "Share"));
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var body = el("tbody");
    function rows(p, depth) {
      rowsAt(p).forEach(function (r) {
        var here = p.concat([r.code]), key = here.join("/"), open = !!opened[key] && r.more;
        var tr = el("tr", depth ? { "class": "sub" } : {}), first = el("td");
        if (depth) first.style.paddingLeft = (12 + 20 * depth) + "px";   /* any depth, not only three */
        if (r.more) {
          var btn = el("button", { "class": "expand", type: "button", "aria-expanded": String(open),
                                   "aria-label": (open ? "Hide" : "Show") + " what " + r.name + " is made of" }, open ? "▾" : "▸");
          btn.addEventListener("click", function () { opened[key] = !open; drawAreaTable(levels); });
          first.appendChild(btn);
        }
        first.appendChild(document.createTextNode(label(r)));
        tr.appendChild(first);
        if (levels.length > 1) levels.forEach(function (l) { tr.appendChild(el("td", { "class": "chf" }, chf(r.rp[l] || 0))); });
        tr.appendChild(el("td", { "class": "chf" + (r.self ? " self" : "") }, r.self ? "funds itself" : chf(r.total)));
        tr.appendChild(el("td", { "class": "n" }, r.self ? "—" : PCT.format(r.total / total)));
        body.appendChild(tr);
        if (open) rows(here, depth + 1);
      });
    }
    rows(path, 0);
    t.appendChild(body);
  }

  /* ── the ballot ── */
  function ballotDate(b) { return DATE.format(new Date(b.date + "T00:00:00Z")); }

  /* Today's date where the page is read (the reader's local date, not Zürich's), as YYYY-MM-DD:
     what tells a vote held from one to come. */
  function today() {
    var d = new Date();
    function two(x) { return (x < 10 ? "0" : "") + x; }
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  }
  function state(b) { return window.ZRH_MODEL.ballotState(b, today()); }
  /* What a voting day's button adds to its date, by window.ZRH_MODEL.ballotState. */
  var STATE_SAYS = { upcoming: " · upcoming", unrecorded: " · voted, result not yet recorded",
                     "partly recorded": " · voted, some results not yet recorded", recorded: "" };

  /* One button per voting day, latest first; the latest, whether held or still to come, is
     shown when the page opens. */
  function drawBallotSwitch() {
    var box = clear($("ballot-switch"));
    data.ballots.forEach(function (b, i) {
      var btn = el("button", { "aria-pressed": String(i === shown), type: "button" },
                   ballotDate(b) + STATE_SAYS[state(b)]);
      btn.addEventListener("click", function () { shown = i; drawBallotSwitch(); drawBallot(); });
      box.appendChild(btn);
    });
  }

  function drawBallot() {
    var b = data.ballots[shown], when = "The ballot of " + ballotDate(b);
    $("h-ballot").textContent = says(when + ", at your income");
    var t = clear($("ballot")), head = el("tr");
    t.setAttribute("aria-label", when);
    ["Level", "Proposal", "Result", "Type", "At your income", "Basis", "Parolen", "Source"].forEach(function (h, i) {
      var th = el("th", { "class": i === 4 ? "chf" : i === 6 ? "parolen" : "" }, says(h));
      if (i === 6) th.appendChild(logoStrip());
      head.appendChild(th);
    });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var body = el("tbody"), held = state(b) !== "upcoming";
    b.proposals.forEach(function (p, i) {
      var c = result.ballots[shown][i], tr = el("tr");
      tr.appendChild(el("td", { "class": "level" }, LEVEL_SHORT[p.level]));
      var what = el("td", { "class": "wrap" });
      what.appendChild(el("b", {}, p.title)); what.appendChild(el("br"));
      what.appendChild(document.createTextNode(p.summary));
      if (p.note) { what.appendChild(el("br")); what.appendChild(el("span", { "class": "self" }, p.note)); }
      tr.appendChild(what);
      var res = p.accepted === null
        ? el("td", { "class": "self" }, held ? "Voted " + ballotDate(b) + " · result not yet recorded" : "Not yet voted")
        : el("td", { "class": p.accepted ? "result-yes" : "result-no" }, (p.accepted ? "Accepted" : "Rejected") + ", " + p.yes_pct + " % yes");
      tr.appendChild(res);
      tr.appendChild(el("td", { "class": "kind" + (p.kind ? "" : " self") }, p.kind || "—"));
      /* A stepped cost is one line per year shown, and its basis repeats beside each line. */
      var lines = c.rappen === null ? [["no figure", ""]]
        : c.years.length ? c.years.map(function (y) { return [(y.onward ? "from " : "") + y.year + ": " + chf(y.rappen), "a year"]; })
        : [[chf(c.rappen), c.per_year ? "a year" : "once"]];
      [0, 1].forEach(function (k) {
        var td = el("td", { "class": (k === 0 ? "chf" : "basis") + (c.rappen === null ? " self" : "") });
        lines.forEach(function (l, j) { if (j) td.appendChild(el("br")); td.appendChild(document.createTextNode(l[k])); });
        tr.appendChild(td);
      });
      tr.appendChild(parolenCell(p.parolen));
      var src = el("td", { "class": "wrap" }), s = b.sources[p.source];
      var a = el("a", { href: s.url, rel: "noopener noreferrer" }, s.title + (p.where ? ", " + p.where : ""));
      src.appendChild(a);
      if (p.quote) { src.appendChild(el("br")); src.appendChild(el("span", { "class": "self" }, "“" + p.quote + "”")); }
      /* The Parolen's own source, and any note on them, sit with the other sources. */
      if (p.parolen) {
        var ps = b.sources[p.parolen.source], pl = el("p", { "class": "parolen-source" });
        pl.appendChild(el("a", { href: ps.url, rel: "noopener noreferrer", title: ps.title }, "Source of the Parolen"));
        if (p.parolen.note) { pl.appendChild(el("br")); pl.appendChild(el("span", { "class": "self" }, p.parolen.note)); }
        src.appendChild(pl);
      }
      tr.appendChild(src);
      body.appendChild(tr);
    });
    t.appendChild(body);
  }

  /* The parties' Parolen as a fixed grid: one slot per party in data.parties' order on
     every row, so a party is always in the same place, its logo once in the column's header. A slot
     shows its party's mark, or nothing while that Parole is not known; hover or tap names it.
     Deliberately no tab stop per slot, unlike an earlier design's focusable logos: the mark is on
     the page rather than behind a hover, nine stops per proposal would bury the page's own
     controls, and a screen reader reads each slot's aria-label and each logo's name in browse
     mode. */
  function logoStrip() {
    var strip = el("div", { "class": "strip logos" });
    data.parties.forEach(function (p) {
      var slot = el("span", { "class": "slot" });
      var img = el("img", { src: p.logo, alt: p.name + " (" + p.key + ")", "class": "logo" });
      tip(img, p.name + " (" + p.key + ")");
      slot.appendChild(img);
      strip.appendChild(slot);
    });
    return strip;
  }

  function parolenCell(par) {
    var td = el("td", { "class": "parolen" });
    /* On a phone the header is hidden, so each card carries the logos itself. */
    var head = logoStrip(); head.className += " card-only"; td.appendChild(head);
    if (!par) { td.appendChild(el("span", { "class": "self" }, "not yet known")); return td; }
    var given = {};
    par.parties.forEach(function (pp) { given[pp[0]] = pp[1]; });
    (par.questions.length ? par.questions : [""]).forEach(function (q, qi) {
      var label = q === "Stichfrage" ? "Stichfrage: A " + par.questions[0] + ", B " + par.questions[1] : q;
      if (q) td.appendChild(el("div", { "class": "q" }, label));
      var strip = el("div", { "class": "strip" });
      data.parties.forEach(function (p) {
        var w = given[p.key] ? given[p.key][qi] : null;
        var slot = el("span", { "class": "slot" + (w ? " mark-" + w : "") }, w ? MARK[w] : "");
        var says = !w ? "not yet known" : w === "a" ? "prefers " + par.questions[0]
          : w === "b" ? "prefers " + par.questions[1] : PAROLE[w];
        var label2 = p.name + " (" + p.key + "): " + (q ? label + ", " : "") + says;
        slot.setAttribute("aria-label", label2); slot.setAttribute("role", "img");
        tip(slot, label2);
        strip.appendChild(slot);
      });
      td.appendChild(strip);
    });
    return td;
  }

  /* ── gross to taxable ── */
  function drawDeductions() {
    var tx = result.taxable, t = clear($("deductions")), head = el("tr");
    $("deductions-section").hidden = !tx;
    if (!tx) return;
    ["", "Federal", "Cantonal and city"].forEach(function (h, i) { head.appendChild(el("th", { "class": i ? "chf" : "" }, h)); });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var body = el("tbody");
    function row(label, b, k, strong) {
      var tr = el("tr"), l = el("td", {}, label);
      if (strong) l.className = "strong";
      tr.appendChild(l);
      tr.appendChild(el("td", { "class": "chf" }, b)); tr.appendChild(el("td", { "class": "chf" }, k));
      body.appendChild(tr);
    }
    row("Gross salary", chf0(tx.gross), chf0(tx.gross), true);
    tx.social.forEach(function (s) { row("− " + SOCIAL_NAME[s.name], chf0(s.chf), chf0(s.chf)); });
    row("Net salary", chf0(tx.net), chf0(tx.net), true);
    row("− Professional expenses, flat rate", chf0(tx.deductions[0].bund), chf0(tx.deductions[0].kanton));
    row("− Insurance premiums and savings interest", chf0(tx.deductions[1].bund), chf0(tx.deductions[1].kanton));
    row("Taxable income", chf0(tx.bund), chf0(tx.kanton), true);
    t.appendChild(body);
  }

  /* ── the fixed parts ── */
  /* The salary model's assumptions, or in bill mode what the page takes as typed. */
  function drawAssumptions() {
    var d = data.deductions, list = clear($("assumption-list"));
    var split = "Each level's split by area: " + LEVELS.map(function (l) { return LEVEL_NAME[l] + " — " + data.spending[l].basis_label; }).join("; ") + ".";
    (fromBill ? [
      "The tax per level is the amount you typed, taken as it stands: the page does not check it against a salary, a household, a municipality or church tax.",
      split
    ] : [
      "A single person with no children, employed for the whole of 2026, living in the city of Zurich, not a member of a church (so no church tax), with no other income and no wealth (so no wealth tax).",
      "Social contributions at the 2026 rates: AHV/IV/EO " + d.ahv_iv_eo_bp / 100 + " %, ALV " + d.alv_bp / 100 + " % up to " + chf0(d.alv_ceiling) + ".",
      "Non-occupational accident insurance (NBU) has no official rate — every insurer sets its own — so the federal tax calculator's assumption is used: " + d.nbu_bp / 100 + " % up to " + chf0(d.nbu_ceiling) + ".",
      "Occupational pension (BVG) at the legal minimum for age " + d.default_age + ": the age band's savings credit on the coordinated salary, half paid by the employee. Many pension funds take more, which lowers the tax a little.",
      "Professional expenses at the flat rate, and the insurance-premium deduction at its maximum for a single person.",
      "Not modelled, because each needs receipts or circumstances: " + d.not_modelled.map(function (k) { return NOT_MODELLED[k] || k; }).join(", ") + ".",
      split
    ]).forEach(function (s) { list.appendChild(el("li", {}, s)); });
  }

  function drawStatic() {
    drawAssumptions();
    var d = data.deductions, seen = {}, src = clear($("sources"));
    function add(s) { if (seen[s.url]) return; seen[s.url] = true; var li = el("li"); li.appendChild(el("a", { href: s.url, rel: "noopener noreferrer" }, s.title)); src.appendChild(li); }
    data.tariffs.sources.forEach(add); d.sources.forEach(add);
    LEVELS.forEach(function (l) { data.spending[l].sources.forEach(add); });
    data.ballots.forEach(function (b) { Object.keys(b.sources).sort().forEach(function (k) { add(b.sources[k]); }); });
    data.parties.forEach(function (p) { add({ title: "Logo of " + p.name + ", Wikimedia Commons, " + p.licence, url: p.url }); });
  }

  /* A typed tax, in Rappen, capped as the salary is. */
  function typed(id) { return Math.min(window.ZRH_MODEL.rappenFromChf($(id).value), CAP_CHF * 100); }

  function update() {
    if (fromBill) {
      result = model.computeFromTax({ bund: typed("tax-bund"), kanton: typed("tax-kanton"), stadt: typed("tax-stadt") });
    } else {
      var v = parseInt($("gross").value, 10);
      if (!(v >= 0)) v = 0;
      result = model.compute(Math.min(v, CAP_CHF));
    }
    drawTax(); drawAreas(); drawBallot(); drawDeductions();
  }

  /* The switch between the two inputs, in the same pattern as the level switch. */
  var TITLES = {};
  function setMode(bill) {
    fromBill = bill;
    $("from-salary").setAttribute("aria-pressed", String(!bill));
    $("from-bill").setAttribute("aria-pressed", String(bill));
    $("salary-input").hidden = bill;
    $("bill-input").hidden = !bill;
    ["h-title", "h-tax"].forEach(function (id) {
      if (!(id in TITLES)) TITLES[id] = $(id).textContent;
      $(id).textContent = says(TITLES[id]);
    });
    if (!("page" in TITLES)) TITLES.page = document.title;
    document.title = says(TITLES.page);
    drawAssumptions(); update();
  }

  function start(d) {
    data = d; model = new window.ZRH_MODEL.Model(d);
    drawSwitch(); drawBallotSwitch(); drawStatic();
    $("gross").addEventListener("input", update);
    ["tax-bund", "tax-kanton", "tax-stadt"].forEach(function (id) { $(id).addEventListener("input", update); });
    $("from-salary").addEventListener("click", function () { setMode(false); });
    $("from-bill").addEventListener("click", function () { setMode(true); });
    var pending = null;
    window.addEventListener("resize", function () {
      clearTimeout(pending);
      pending = setTimeout(function () { drawTax(); drawAreas(); }, 100);
    });
    window.addEventListener("scroll", function () { $("tip").hidden = true; }, { passive: true });
    update();
  }

  /* A load that fails, or a first draw that throws, says so rather than leaving the headings
     alone. A later redraw (typing, a resize, a click) is outside this chain and shows nothing. */
  function failed() {
    var box = $("load-error");
    box.textContent = "This page could not load its data. Reload the page to try again; if it was " +
      "opened as a file, it has to be served over HTTP instead.";
    box.hidden = false;
  }

  document.addEventListener("DOMContentLoaded", function () {
    fetch("data.json").then(function (r) {
      if (!r.ok) throw new Error("data.json: HTTP " + r.status);
      return r.json();
    }).then(start).catch(failed);
  });
})();
