/* The page's arithmetic: the browser twin of the Python package `zrh_tax_analysis`.

   ONE MODEL, TWO IMPLEMENTATIONS. Python is the reference; this file reproduces it step for step,
   and tests/test_model_js.py holds the two to the same answer, to the Rappen, on every call.

   EXACT ARITHMETIC. Every amount is an integer — francs or Rappen — and every rate arrives from
   data.json already in basis points, so nothing here ever rounds a binary fraction. The products
   are BigInt, because a tax in Rappen times a budget in francs runs past 2^53; what is returned
   is a Number again, every Rappen value being far below it.

   NO DOM. It reads only the object data.json holds, or a string a person typed, and works the same
   under Node's `require` and as `window.ZRH_MODEL` in the page. */
(function (root) {
  "use strict";

  var B = BigInt;
  var ZERO = B(0);

  function n(v) { return Number(v); }
  function max(a, b) { return a > b ? a : b; }
  function min(a, b) { return a < b ? a : b; }
  /* a ÷ b to the nearest integer, halves up, for a ≥ 0 */
  function halfUp(a, b) { return (B(2) * a + b) / (B(2) * b); }
  /* to 5 Rappen, halves up */
  function round05(rp) { return halfUp(rp, B(5)) * B(5); }

  function Model(data) {
    this.d = data;
  }

  /* ── tax.py ─────────────────────────────────────────────────────────── */

  /* Direkte Bundessteuer, Rappen: the income floored to 100, the tax floored to 5 Rappen, nothing
     under CHF 25 (tax.bund_tax). */
  Model.prototype.bundTax = function (taxableChf) {
    var t = this.d.tariffs, x = B(taxableChf) / B(100) * B(100), tax, i, row = null;
    if (x <= ZERO) return 0;
    if (x >= B(t.bund_top[0])) {
      tax = x * B(t.bund_top[1]) / B(100);
    } else {
      for (i = 0; i < t.bund.length; i++) if (B(t.bund[i][0]) <= x) row = t.bund[i];
      if (row === null) return 0;
      tax = B(row[1]) + (x - B(row[0])) / B(100) * B(row[2]);
    }
    tax = tax / B(5) * B(5);
    return tax < B(2500) ? 0 : n(tax);
  };

  /* The einfache Staatssteuer, francs: the rate truncated to three decimals times the floored
     income (tax.simple_tax). */
  Model.prototype.simpleTax = function (taxableChf) {
    var brackets = this.d.tariffs.kanton, x = B(taxableChf) / B(100) * B(100), rest = x, p = ZERO, i, w, take;
    if (x <= ZERO) return 0;
    for (i = 0; i < brackets.length && rest > ZERO; i++) {
      w = brackets[i][0];
      take = w === null ? rest : min(rest, B(w));
      p += take * B(brackets[i][1]) / B(10000);   /* take is a multiple of 100, so exact */
      rest -= take;
    }
    var rateMilli = p * B(100000) / x;             /* the rate in thousandths of a percent, truncated */
    return n(rateMilli * x / B(100000));
  };

  Model.prototype.kantonTax = function (simple) {
    return n(round05(B(simple) * B(this.d.tariffs.steuerfuss_kanton)));
  };

  Model.prototype.stadtTax = function (simple) {
    var t = this.d.tariffs;
    return n(round05(B(simple) * B(t.steuerfuss_gemeinde)) + B(t.personal_tax_rp));
  };

  /* Rappen per level, from the federal and the cantonal taxable income (tax.income_tax). */
  Model.prototype.incomeTax = function (taxableBund, taxableKanton) {
    var simple = this.simpleTax(taxableKanton);
    var out = { bund: this.bundTax(taxableBund), kanton: this.kantonTax(simple), stadt: this.stadtTax(simple) };
    out.total = out.bund + out.kanton + out.stadt;
    return out;
  };

  /* ── deductions.py ─────────────────────────────────────────────────── */

  Model.prototype.bvgCredit = function (age) {
    var c = this.d.deductions.bvg_credits, credit = 0, i;
    for (i = 0; i < c.length; i++) if (age >= c[i][0]) credit = c[i][1];
    return credit;   /* basis points */
  };

  /* The employee's BVG contribution at the legal minimum, francs (deductions.bvg_contribution with
     no extra-mandatory part: the page never carries the ESTV's). */
  Model.prototype.bvgContribution = function (grossChf, age) {
    var r = this.d.deductions, g = B(grossChf);
    if (g < B(r.bvg_threshold)) return 0;
    var coordinated = max(min(g, B(r.bvg_upper)) - B(r.bvg_coordination), B(r.bvg_min_coordinated));
    return n(halfUp(coordinated * B(this.bvgCredit(age)) * B(r.bvg_employee_share_bp), B(100000000)));
  };

  Model.prototype.socialContributions = function (grossChf, age) {
    var r = this.d.deductions, g = B(grossChf);
    return [
      { name: "ahv_iv_eo", chf: n(halfUp(g * B(r.ahv_iv_eo_bp), B(10000))) },
      { name: "alv", chf: n(halfUp(min(g, B(r.alv_ceiling)) * B(r.alv_bp), B(10000))) },
      { name: "nbu", chf: n(halfUp(min(g, B(r.nbu_ceiling)) * B(r.nbu_bp), B(10000))) },
      { name: "bvg", chf: this.bvgContribution(grossChf, age) }
    ];
  };

  /* Gross salary (whole francs) to the federal and cantonal taxable income (deductions.taxable). */
  Model.prototype.taxable = function (grossChf, age) {
    var r = this.d.deductions;
    var gross = Math.max(0, Math.floor(grossChf));
    var social = this.socialContributions(gross, age === undefined ? r.default_age : age);
    var net = gross, i;
    for (i = 0; i < social.length; i++) net -= social[i].chf;
    var three = n(B(Math.max(net, 0)) * B(r.professional_bp) / B(10000));
    var prof = {
      name: "professional",
      bund: Math.min(Math.max(three, r.professional_min[0]), r.professional_max[0]),
      kanton: Math.min(Math.max(three, r.professional_min[1]), r.professional_max[1])
    };
    var ins = social[3].chf > 0 ? r.insurance_with_bvg : r.insurance_without_bvg;
    var insurance = { name: "insurance", bund: ins[0], kanton: ins[1] };
    return {
      gross: gross, social: social, net: net, deductions: [prof, insurance],
      bund: Math.max(net - prof.bund - insurance.bund, 0),
      kanton: Math.max(net - prof.kanton - insurance.kanton, 0)
    };
  };

  /* ── spending.py ───────────────────────────────────────────────────── */

  function net(a) { return B(a.expenditure) - (B(a.revenue) - B(a.tax_revenue)); }

  function withRest(area, rounding) {
    if (!area.sub || !area.sub.length) return [];
    var e = B(area.expenditure), r = B(area.revenue), t = B(area.tax_revenue), i;
    for (i = 0; i < area.sub.length; i++) {
      e -= B(area.sub[i].expenditure); r -= B(area.sub[i].revenue); t -= B(area.sub[i].tax_revenue);
    }
    var abs = function (v) { return v < ZERO ? -v : v; };
    var gap = max(max(abs(e), abs(r)), abs(t));
    if (gap <= B(rounding)) return area.sub.slice();
    return area.sub.concat([{ code: area.code + "-rest", name: "Übrige", expenditure: n(e), revenue: n(r),
                              tax_revenue: n(t) }]);
  }

  /* `rappen` over the nets: each positive net its floored part, the leftover to the largest. */
  function allocate(rappen, nets) {
    var total = ZERO, i, parts = [], sum = ZERO, big = 0;
    for (i = 0; i < nets.length; i++) if (nets[i] > ZERO) total += nets[i];
    if (rappen === ZERO || total === ZERO) return nets.map(function () { return ZERO; });
    for (i = 0; i < nets.length; i++) {
      parts.push(nets[i] > ZERO ? rappen * nets[i] / total : ZERO);
      sum += parts[i];
      if (nets[i] > nets[big]) big = i;
    }
    parts[big] += rappen - sum;
    return parts;
  }

  /* `rappen` over the area's types with positive expenditure, in proportion to it (spending._by_type). */
  function byType(rappen, area, names) {
    var spent = (area.types || []).filter(function (t) { return t[1] > 0; }), total = 0;
    spent.forEach(function (t) { total += t[1]; });
    var parts = allocate(rappen, spent.map(function (t) { return B(t[1]); }));
    return spent.map(function (t, k) {
      return { code: area.code + ":" + t[0], name: names[t[0]], rappen: n(parts[k]), share: t[1] / total,
               funds_itself: false, kind: "type", sub: [] };
    });
  }

  function shares(rappen, areas, rounding, names) {
    var nets = areas.map(net), total = ZERO, i;
    for (i = 0; i < nets.length; i++) if (nets[i] > ZERO) total += nets[i];
    var parts = allocate(rappen, nets);
    return areas.map(function (a, k) {
      return {
        code: a.code, name: a.name, rappen: n(parts[k]),
        share: nets[k] > ZERO && total > ZERO ? n(nets[k]) / n(total) : 0,
        funds_itself: nets[k] <= ZERO, kind: "function",
        sub: a.sub && a.sub.length ? shares(parts[k], withRest(a, rounding), rounding, names) : byType(parts[k], a, names)
      };
    });
  }

  /* A person's tax to one level, in Rappen, split by area, and each row by its children to the
     last function and its types (spending.split). */
  Model.prototype.split = function (level, taxRappen) {
    var s = this.d.spending[level], names = {};
    s.types.forEach(function (t) { names[t.code] = t.name; });
    return shares(B(taxRappen), s.areas, s.sub_rounding, names);
  };

  /* ── ballot.py ─────────────────────────────────────────────────────── */

  var SHOWN_YEARS = 3;

  /* Each proposal's part for a person paying taxRappen[level], in Rappen, or null, and a stepped
     cost's lines: the SHOWN_YEARS years before its last step, then that step onward (ballot.costs). */
  Model.prototype.costs = function (taxRappen, ballot) {
    var sp = this.d.spending;
    return ballot.proposals.map(function (p) {
      function part(amount) {
        return n(B(amount) * B(taxRappen[p.level]) / B(sp[p.level].tax_revenue_2026));
      }
      var amount = p.once !== null ? p.once : p.per_year, years = [], st = p.steps;
      if (st.length) {
        var last = st[st.length - 1];
        for (var y = Math.max(st[0][0], last[0] - SHOWN_YEARS); y < last[0]; y++) {
          var inForce = st.filter(function (s) { return s[0] <= y; });
          years.push({ year: y, onward: false, rappen: part(inForce[inForce.length - 1][1]) });
        }
        years.push({ year: last[0], onward: true, rappen: part(last[1]) });
      }
      return { rappen: amount === null ? null : part(amount), per_year: p.per_year !== null, years: years };
    });
  };

  /* ── the whole page from what is typed ──────────────────────────────── */

  /* The page's result from a tax per level, however it was found: the split and the ballots read
     only the tax (spending.split, ballot.costs). */
  function priced(model, taxable, tax) {
    var spending = {};
    ["bund", "kanton", "stadt"].forEach(function (level) { spending[level] = model.split(level, tax[level]); });
    var all = model.d.ballots, ballots = all.map(function (b) { return model.costs(tax, b); });
    return { taxable: taxable, tax: tax, spending: spending, ballots: ballots };
  }

  Model.prototype.compute = function (grossChf) {
    var t = this.taxable(grossChf);
    return priced(this, t, this.incomeTax(t.bund, t.kanton));
  };

  /* The same result from the tax a person types in, {bund, kanton, stadt} in integer Rappen: no
     salary, so `taxable` is null. */
  Model.prototype.computeFromTax = function (taxRappen) {
    var tax = { bund: taxRappen.bund, kanton: taxRappen.kanton, stadt: taxRappen.stadt };
    tax.total = tax.bund + tax.kanton + tax.stadt;
    return priced(this, null, tax);
  };

  /* What a person types — francs, up to two decimals, or a number input's `1e5` — to integer Rappen,
     read from its digits so no binary fraction is ever multiplied. A third decimal rounds,
     halves up; empty, negative or unparseable text is 0, and anything past 2^53 Rappen is 2^53 − 1,
     for the page to cap. */
  function rappenFromChf(text) {
    var m = /^\+?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(String(text === undefined || text === null ? "" : text).trim());
    if (!m) return 0;
    var cents = m[2] || "", digits = (m[1] + cents).replace(/^0+/, "");
    if (digits === "") return 0;
    var shift = 2 - cents.length + (m[3] ? Number(m[3]) : 0), mantissa = B(digits), cap = B(Number.MAX_SAFE_INTEGER), value;
    if (shift >= 0) {
      if (digits.length + shift > 16) return n(cap);
      value = mantissa * B("1" + "0".repeat(shift));
    } else {
      value = -shift > digits.length + 1 ? ZERO : halfUp(mantissa, B("1" + "0".repeat(-shift)));
    }
    return n(min(value, cap));
  }

  /* Where a voting day stands on `today`, an ISO date (YYYY-MM-DD): "upcoming" while it is still
     to come, then "recorded" once every proposal carries its result, "partly recorded" while some
     do, and "unrecorded" while none does. The date decides whether the vote is held, never the
     absence of a result: a result not yet entered is not a vote not yet held. On the day itself
     the vote counts as held. Page logic with no Python twin, because only the page has a today;
     it takes today as an argument so a test can fix it. */
  function ballotState(ballot, today) {
    if (ballot.date > today) return "upcoming";
    var known = ballot.proposals.filter(function (p) { return p.accepted !== null; }).length;
    return known === ballot.proposals.length ? "recorded" : known ? "partly recorded" : "unrecorded";
  }

  var api = { Model: Model, rappenFromChf: rappenFromChf, ballotState: ballotState };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZRH_MODEL = api;
})(this);
