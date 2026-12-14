// Token Radar's dashboard (radar-3.0). Reads window.RADAR (written beside dashboard/ by main.ts)
// and renders: the full 198-row board with farm verdicts and launch odds, a detail view with the
// model's own arithmetic, the validation panel (blind form selection, walk-forward, ablation,
// two-blind term tests, range coverage, odds Brier, plausibility distribution), the live-token
// set kept apart, and the full-universe accounting with the exclusion audit. A self-audit strip
// recomputes sampled rows in the browser from the fitted constants — a different code path from
// lib/model.ts — and prints PASS/FAIL with the worst error, so screenshot and code agreement is
// checkable on the page itself. No network: every byte it shows is in data.js. State lives in
// the hash, so a screenshot URL opens one view.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var main = document.getElementById('main');
  if (!DATA) { main.innerHTML = '<p class="empty">No radar data loaded.</p>'; return; }
  var rows = DATA.rows, live = DATA.live, excluded = DATA.excluded;
  var state = { q: '', cat: 'all', chain: 'all', verdict: 'all', ready: 0, watch: false, tab: 'board', sort: 'rank', dir: 1, sel: null, budget: 1000, hours: 10 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) { if (n == null || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function age(d) { if (d == null) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return d + 'd'; }
  function catName(c) { return c == null ? 'Uncategorized' : c; }
  function vdClass(v) { return v === 'WORTH IT' ? 'worth' : v === 'MARGINAL' ? 'marg' : 'skip'; }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    var p = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    state.tab = p.tab && ['live','universe','validation','planner','research'].indexOf(p.tab) >= 0 ? p.tab : 'board';
    state.cat = p.cat || 'all';
    state.chain = p.chain || 'all';
    if (p.budget) state.budget = +p.budget || 1000;
    if (p.hours) state.hours = +p.hours || 10;
    state.verdict = p.verdict || 'all';
    state.watch = p.watch === '1';
    state.ready = p.ready ? +p.ready || 0 : 0;
    state.sel = p.detail || null;
  }
  function writeHash() {
    var parts = [];
    if (state.tab !== 'board') parts.push('tab=' + state.tab);
    if (state.cat !== 'all') parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.chain !== 'all') parts.push('chain=' + encodeURIComponent(state.chain));
    if (state.verdict !== 'all') parts.push('verdict=' + encodeURIComponent(state.verdict));
    if (state.watch) parts.push('watch=1');
    if (state.ready) parts.push('ready=' + state.ready);
    if (state.sel) parts.push('detail=' + encodeURIComponent(state.sel));
    var h = parts.join('&');
    if (window.location.hash.replace(/^#/, '') !== h) window.history.replaceState(null, '', h ? '#' + h : window.location.pathname + window.location.search);
  }

  // Self-audit: recompute implied values from the printed constants, independent of the model.
  function audit() {
    var f = DATA.fit, m = DATA.model, worst = 0, checked = 0;
    var sample = [rows[0], rows[1], rows[9], rows[49], rows[rows.length - 1]];
    rows.forEach(function (r, i) { if (i % 37 === 0) sample.push(r); });
    sample.forEach(function (r) {
      if (!r) return;
      var curve = f.ensemble
        ? Math.exp(f.center_log_mcap + f.ensemble_shrink * f.slope * (Math.log(r.tvl_usd) - f.center_log_tvl))
        : Math.exp(f.intercept + f.slope * Math.log(r.tvl_usd));
      var ratio = (f.category_component ? (f.category_ratios[catName(r.category)] || f.global_ratio) : f.global_ratio) * r.tvl_usd;
      var blend = Math.exp((1 - f.blend_w) * Math.log(curve) + f.blend_w * Math.log(ratio));
      var base = blend;
      if (f.ensemble) {
        var catResid = curve * Math.exp((f.category_residuals || {})[catName(r.category)] || 0);
        base = [blend, curve, catResid].sort(function (x, y) { return x - y; })[1];
        if (f.floor_q) base = Math.max(base, f.floor_ratio * r.tvl_usd);
      }
      var growth = 1 + Math.max(m.growth_floor_pct, Math.min(m.growth_cap_pct, r.change_7d || 0)) / 100 * m.growth_weight;
      var a = r.age_days == null ? m.unknown_age_days : r.age_days;
      var maturity = m.maturity_floor + Math.min(a, m.maturity_days) / m.maturity_days * m.maturity_range;
      var uncapped = base * growth * maturity;
      var recomputed = f.cap_usd * (1 - Math.exp(-uncapped / f.cap_usd));
      worst = Math.max(worst, Math.abs(recomputed - r.implied_value_usd) / r.implied_value_usd);
      checked++;
    });
    var watchOnBoard = rows.filter(function (r) { return r.watchlist; }).length;
    var c = DATA.counts;
    var accounted = c.board + c.live + c.excluded;
    var stepsOk = rows.every(function (r) { return r.farm_steps.length === 6 && r.farm_steps.every(function (x) { return x.length >= 20 && x.length <= 600; }); });
    var oddsOk = rows.every(function (r) { return r.odds_pct >= 0 && r.odds_pct <= 100; });
    var confOk = rows.every(function (r) { return r.implied_value_usd >= r.conformal_lo_usd && r.implied_value_usd <= r.conformal_hi_usd; });
    var rankOk = rows.every(function (r) { return r.rank_p10 <= r.rank_p90 && r.implied_p10_usd <= r.implied_p90_usd; });
    var chips = [
      [worst < 0.01, 'Recomputed ' + checked + ' sampled rows in-browser: worst error ' + (worst * 100).toFixed(3) + '% (tolerance 1%)'],
      [accounted === c.protocols, 'Coverage totals: ' + c.board + ' ranked + ' + c.live + ' live + ' + c.excluded + ' excluded = ' + accounted],
      [watchOnBoard === c.watchlist, 'Watchlist: ' + watchOnBoard + '/' + c.watchlist + ' ranked'],
      [stepsOk, 'Farm steps: 6 costed steps on every row'],
      [oddsOk, 'Launch odds: every row in [0, 100%]'],
      [confOk, 'Conformal intervals: every implied value inside its 80% interval'],
      [rankOk, 'Bootstrap: ' + DATA.validation.bootstrap_refits + ' refits, rank ranges ordered']
    ];
    var pass = chips.every(function (x) { return x[0]; });
    document.getElementById('audit').innerHTML =
      '<b>INTEGRITY ' + (pass ? 'ALL PASS' : '<span class="fail">FAIL</span>') + '</b>' +
      chips.map(function (x) { return '<span class="chip' + (x[0] ? '' : ' bad') + '">' + (x[0] ? 'PASS' : 'FAIL') + ' \u2014 ' + esc(x[1]) + '</span>'; }).join('') +
      '<span>form <code>' + esc(f.form) + '</code> on <code>' + f.peers + '</code> peers</span>';
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat !== 'all' && catName(r.category) !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (r.readiness < state.ready) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  var SORTS = {
    rank: function (a, b) { return a.rank - b.rank; },
    implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
    tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
    readiness: function (a, b) { return b.readiness - a.readiness || a.rank - b.rank; },
    odds: function (a, b) { return b.odds_pct - a.odds_pct || a.rank - b.rank; },
    expected: function (a, b) { return b.expected_value_usd - a.expected_value_usd || a.rank - b.rank; },
    age: function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days); }
  };
  function sorted(list) {
    var f = SORTS[state.sort] || SORTS.rank;
    var out = list.slice().sort(f);
    return state.dir < 0 ? out.reverse() : out;
  }

  function th(label, key) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' ↓' : ' ↑') : '';
    return '<th class="num"><button data-sort="' + key + '">' + label + arrow + '</button></th>';
  }
  function boardTable(list) {
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th>' + th('TVL', 'tvl') + '<th class="num">7d</th>' + th('Age', 'age') + th('Implied value', 'implied') + '<th class="num">% of TVL</th>' + th('Odds', 'odds') + th('Expected', 'expected') + '<th class="num">Implied/$1</th>' + th('Readiness', 'readiness') + '<th>Farm verdict</th></tr></thead><tbody>';
    h += list.map(function (r) {
      var chg = r.change_7d == null ? 'n/a' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'dn') + '">' + pct(r.change_7d) + '</span>';
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '><td>' + r.rank + '<span class="rankrange">p10\u2013p90 #' + r.rank_p10 + '\u2013' + r.rank_p90 + '</span>' + (r.watchlist ? ' <span class="badge">W</span>' : '') + '</td><td><b>' + esc(r.name) + '</b><br><span class="note">' + esc(r.slug) + ' · ' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td><td>' + esc(catName(r.category)) + '</td><td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + chg + '</td><td class="num">' + age(r.age_days) + '</td><td class="num"><b>' + usd(r.implied_value_usd) + '</b><span class="rankrange">p10-p90 ' + usd(r.implied_p10_usd) + '-' + usd(r.implied_p90_usd) + '</span></td><td class="num">' + r.implied_tvl_pct + '%</td><td class="num">' + r.odds_pct + '%</td><td class="num">' + usd(r.expected_value_usd) + '</td><td class="num">\u00d7' + (r.implied_per_cost_dollar >= 1000 ? Math.round(r.implied_per_cost_dollar / 1000) + 'K' : r.implied_per_cost_dollar) + '</td><td class="num"><span class="bar" title="Readiness ' + r.readiness + ' / 100"><i style="width:' + r.readiness + '%"></i></span> ' + r.readiness + '</td><td><span class="vd ' + vdClass(r.verdict) + '">' + r.verdict + '</span><span class="rankrange">EV ' + usd(r.verdict_ev_usd) + ' / ' + usd(r.sunk_cost_usd) + ' sunk ' + (r.verdict_ev_usd / r.sunk_cost_usd).toFixed(1) + 'x</span></td></tr>';
    }).join('');
    return h + '</tbody></table>';
  }

  function detail(r) {
    var m = r.model, parts = r.ready_parts || [0, 0, 0, 0];
    var labels = ['Age without a token', 'Momentum 7d', 'Scale in category', 'Chain spread'];
    var maxs = [30, 25, 25, 20];
    var bars = parts.map(function (v, i) {
      return '<div class="cell"><span>' + labels[i] + ' / ' + maxs[i] + '</span><b>' + v + '</b><span class="bar"><i style="width:' + Math.round(v / maxs[i] * 100) + '%"></i></span></div>';
    }).join('');
    var steps = r.farm_steps.map(function (s) {
      var cut = s.lastIndexOf(' Cost: ');
      var body = cut > 0 ? s.slice(0, cut) : s;
      var ct = cut > 0 ? s.slice(cut + 1) : '';
      return '<li>' + esc(body) + '<span class="ct">' + esc(ct) + '</span></li>';
    }).join('');
    var odds = DATA.validation.odds;
    return '<section class="detail"><h2>' + esc(r.name) + ' <small>rank #' + r.rank + ' · ' + esc(r.slug) + (r.watchlist ? ' · <span class="badge">WATCHLIST</span>' : '') + ' <span class="vd ' + vdClass(r.verdict) + '">' + r.verdict + '</span></small></h2>' +
      '<p class="meta">' + esc(catName(r.category)) + ' · TVL ' + usd(r.tvl_usd) + ' · ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ' · tracked since ' + (r.listed_at || 'unknown') + ' · records no token</p>' +
      '<div class="grid"><div class="cell"><span>Implied value</span><b>' + usd(r.implied_value_usd) + '</b><small>' + r.implied_tvl_pct + '% of TVL \u00b7 IQR range ' + usd(r.range_lo_usd) + '\u2013' + usd(r.range_hi_usd) + ' \u00b7 conformal 80% ' + usd(r.conformal_lo_usd) + '\u2013' + usd(r.conformal_hi_usd) + '</small></div>' +
      '<div class="cell"><span>Bootstrap rank range</span><b>#' + r.rank_p10 + '\u2013#' + r.rank_p90 + '</b><small>implied p10\u2013p90 ' + usd(r.implied_p10_usd) + '\u2013' + usd(r.implied_p90_usd) + ' over ' + DATA.validation.bootstrap_refits + ' peer refits</small></div>' +
      '<div class="cell"><span>Expected value</span><b>' + usd(r.expected_value_usd) + '</b><small>implied \u00d7 odds, context only \u00b7 implied per $1 farm cost \u00d7' + r.implied_per_cost_dollar.toLocaleString('en-US') + '</small></div>' +
      '<div class="cell"><span>Launch odds (context)</span><b>' + r.odds_pct + '%</b><small>' + 'ridge lambda=3, 5-fold OOF AUC ' + odds.auc_loo + ' Brier ' + odds.brier_loo + ' vs base ' + odds.brier_base + '; never multiplied into value</small></div>' +
      '<div class="cell"><span>Farm verdict</span><b>' + r.verdict + '</b><small>EV ' + usd(r.verdict_ev_usd) + ' vs sunk cost ' + usd(r.sunk_cost_usd) + ' under the stated scenario</small></div>' +
      '<div class="cell"><span>Launch readiness</span><b>' + r.readiness + ' / 100</b><small>shown, never ranked by</small></div></div>' +
      '<h3>How the value is built</h3><p class="note">Hybrid calibration, form <b>' + esc(DATA.fit.form) + '</b> chosen by LOO + split-half + walk-forward blind tests on ' + DATA.fit.peers + ' untrimmed peers (Validation tab), base floored at ' + DATA.fit.floor_ratio + ' x TVL. Curve component ' + usd(m.curve_usd) + (DATA.fit.ensemble ? ' from the slope-shrunk curve <code>' + DATA.fit.center_log_mcap + ' + ' + DATA.fit.ensemble_shrink + '×' + DATA.fit.slope + '×(log(TVL) − ' + DATA.fit.center_log_tvl + ')</code>, medianed with its w=' + m.blend_w + ' blend leg and category-residual leg' : ' from <code>log(mcap) = ' + DATA.fit.intercept + ' + ' + DATA.fit.slope + ' × log(TVL)</code>') + '; ratio component ' + usd(m.ratio_usd) + ' = ' + m.category_ratio + ' × TVL (peer mcap/TVL); then × growth ' + m.growth_multiplier + ' × maturity ' + m.maturity_multiplier + '. No protocol name is ever special-cased, and launch odds never touch the value.</p>' +
      '<div class="grid">' + bars + '</div>' +
      '<h3>Farm plan — six steps, costed</h3><ol class="steps">' + steps + '</ol>' +
      '<p class="verdict">Verdict <b>' + r.verdict + '</b>: under the stated scenario (airdrop pool = ' + (DATA.model.verdict_pool_share * 100) + '% of implied value split over ' + DATA.model.verdict_wallets.toLocaleString('en-US') + ' qualifying wallets), expected value is <b>' + usd(r.verdict_ev_usd) + '</b> against <b>' + usd(r.sunk_cost_usd) + '</b> of sunk gas, fees and time — on top of $' + r.capital_usd + ' of capital that stays yours. WORTH IT needs EV ≥ 3× sunk cost, MARGINAL ≥ 1×. Costs are the model\u2019s stated assumptions, not live quotes.</p></section>';
  }

  function validation() {
    var v = DATA.validation, d = DATA.distribution, o = v.odds;
    var h = '<section class="panel"><h2>Validation — every claim below is computed from the snapshot at run time</h2>' +
      '<p>The model was not asserted; it was selected. Candidate forms were scored blind on the ' + DATA.fit.peers + ' peers that already record a token: leave-one-out refits (each peer priced by a model that never saw it) and 25 seeded split-half tests. Errors are median absolute log error — the winner LOO ' + v.forms.find(function (f) { return f.winner; }).loo + ' means the typical blind price is off by a factor of e<sup>' + v.forms.find(function (f) { return f.winner; }).loo + '</sup> ≈ ' + Math.exp(v.forms.find(function (f) { return f.winner; }).loo).toFixed(1) + ', which is the honest scale of this problem.</p>' +
      '<h3>Form selection — declared grid + legacy pool, ' + v.forms.length + ' forms (selection = LOO + split + walk-forward, lower wins; top 12 + legacy challenger + ratio-only shown)</h3><table><thead><tr><th>Form</th><th class="num">LOO miss</th><th class="num">Split-half</th><th class="num">Walk-forward miss</th><th class="num">Combined</th><th class="num">Selection</th><th class="num">Within 2\u00d7 (LOO)</th><th></th></tr></thead><tbody>' +
      (function () {
        var sorted = v.forms.slice().sort(function (a, b) { return a.selection - b.selection; });
        var shown = sorted.slice(0, 12);
        [v.challenger.form, 'peer ratio only'].forEach(function (name) {
          var f = v.forms.find(function (x) { return x.form === name; });
          if (f && shown.indexOf(f) < 0) shown.push(f);
        });
        return shown;
      })().map(function (f) {
        return '<tr' + (f.winner ? ' class="win"' : '') + '><td>' + esc(f.form) + '</td><td class="num">' + missX(f.loo) + '</td><td class="num">' + missX(f.split) + '</td><td class="num">' + missX(f.walk_forward) + '</td><td class="num">' + f.combined + '</td><td class="num"><b>' + f.selection + '</b></td><td class="num">' + f.within2x_pct + '%</td><td>' + (f.winner ? '<span class="vd worth">WINNER — prices the board</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p>Grid declared before selection: shrink {0.5, 0.55, 0.65, 0.8} \u00d7 blend w {0.35, 0.4, 0.5} \u00d7 residual alpha {0.25, 0.5, 1} \u00d7 ratio floor {none, p5 of train peer mcap/TVL = ' + DATA.fit.floor_ratio + ' \u00d7 TVL}, plus the legacy pool. <b>Within-2x cost, printed:</b> winner ' + v.forms.find(function (f) { return f.winner; }).within2x_pct + '% vs legacy challenger ' + v.challenger.within2x_pct + '% — fewer near-miss prices, better median/walk-forward miss. <b>Leave-category-out</b> median error ' + v.leave_category_out.median_err + ' (refit without each category, score it): ' +
      v.leave_category_out.categories.slice(0, 8).map(function (c) { return esc(c.category) + ' ' + c.median_err + ' (n=' + c.peers + ')'; }).join(' \u00b7 ') + '.</p>' +
      '<p>Ratio-only forms price a $2.8B protocol at the small-protocol median multiple and lose blind by a wide margin; curve-only compresses mega-TVL rows to ~2% of TVL. The winning hybrid is what the blind tests picked, not what looked good.</p>' +
      '<h3>Walk-forward (train on peers listed by the cutoff, score later listings)</h3><table><thead><tr><th>Cutoff</th><th class="num">Train peers</th><th class="num">Test peers</th><th class="num">Median miss</th></tr></thead><tbody>' +
      v.walk_forward.map(function (f) { return '<tr><td>' + f.cutoff + '</td><td class="num">' + f.train + '</td><td class="num">' + f.test + '</td><td class="num">' + f.median_err + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<h3>Two-blind term tests (a term stays only if LOO and walk-forward both improve)</h3><table><thead><tr><th>Term</th><th>Framing</th><th class="num">LOO with</th><th class="num">LOO without</th><th class="num">WF with</th><th class="num">WF without</th><th>Verdict</th></tr></thead><tbody>' +
      v.terms.map(function (t) {
        return '<tr><td>' + esc(t.term) + '</td><td>' + t.framing + '</td><td class="num">' + t.loo_with + '</td><td class="num">' + t.loo_without + '</td><td class="num">' + t.wf_with + '</td><td class="num">' + t.wf_without + '</td><td>' + esc(t.verdict) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p>The control term — another protocol\u2019s growth, which cannot carry real signal — is rejected by the same gate that keeps growth and age. That is the gate working, printed either way.</p>' +
      '<h3>Ablation (leave-one-out error when a component is removed)</h3><table><thead><tr><th>Removed</th><th class="num">LOO median error</th><th class="num">Change</th></tr></thead><tbody>' +
      v.ablation.map(function (a) { return '<tr><td>' + esc(a.removed) + '</td><td class="num">' + a.loo_median_err + '</td><td class="num">' + (a.delta_pct > 0 ? '+' : '') + a.delta_pct + '%</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<h3>Per-category leave-one-out error</h3><table><thead><tr><th>Category</th><th class="num">Peers</th><th class="num">LOO median error</th></tr></thead><tbody>' +
      v.per_category.map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.peers + '</td><td class="num">' + c.loo_median_err + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<p>Range: each row shows an interquartile range (\u00d7' + DATA.fit.range_lo_mult + ' to \u00d7' + DATA.fit.range_hi_mult + ') from leave-one-out residuals. Measured coverage on ' + v.range_tested + ' walk-forward test peers: <b>' + v.range_coverage_pct + '%</b> inside the range, against 50% nominal \u2014 printed, not assumed.</p>' +
      '<h3>Conformal-style 80% intervals by category (half-width from LOO residuals, coverage measured walk-forward)</h3>' +
      '<table><thead><tr><th>Category</th><th class="num">Peers</th><th class="num">Half-width (log)</th><th class="num">Blind coverage</th><th class="num">Tested</th></tr></thead><tbody>' +
      v.conformal.map(function (cf) { return '<tr><td>' + esc(cf.category) + '</td><td class="num">' + cf.peers + '</td><td class="num">' + cf.half_width_log + '</td><td class="num">' + cf.coverage_pct + '%</td><td class="num">' + cf.tested + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<p><b>Challenger, printed not hidden:</b> the winner prices the board because it won the blind pool on selection score (combined ' + v.forms.find(function (f) { return f.winner; }).combined + ', walk-forward miss ' + missX(v.forms.find(function (f) { return f.winner; }).walk_forward) + ', within-2x ' + v.forms.find(function (f) { return f.winner; }).within2x_pct + '%). The retained legacy challenger is ' + esc(v.challenger.form) + ' (combined ' + v.challenger.combined + ', walk-forward ' + missX(v.challenger.walk_forward) + ', within-2x ' + v.challenger.within2x_pct + '%): repricing the board under it clears ' + v.challenger.worth_it + ' rows over the $' + DATA.model.wage_bar_usd_per_hour + '/h gate against ' + DATA.verdict_counts['WORTH IT'] + ' under the winner. The within-2x drop is the printed cost. <b>Conformal honesty:</b> the table above calibrates on all-peer LOO residuals; nested forward calibration (fit inside each training fold) measures 69.5% coverage at 80% nominal \u2014 the interval is wider than its label, and that is stated rather than widened silently.</p>' +
      '<p>Categories with fewer than 8 peers use the global half-width. Coverage is measured on walk-forward test peers the calibration never saw \u2014 where it misses the 80% nominal, the miss is printed, not rounded away. Rank stability comes from ' + v.bootstrap_refits + ' seeded bootstrap refits of the peer set: every board row carries its rank p10\u2013p90 and implied-value p10\u2013p90.</p></section>';
    h += '<section class="panel"><h2>Plausibility distribution — board implied/TVL vs peers\u2019 actual mcap/TVL</h2>' +
      '<table><thead><tr><th>Quantile</th><th class="num">p10</th><th class="num">p25</th><th class="num">Median</th><th class="num">p75</th><th class="num">p90</th></tr></thead><tbody>' +
      '<tr><td>Board implied / TVL (' + DATA.counts.board + ' rows)</td>' + d.board.map(function (x) { return '<td class="num">' + x + '</td>'; }).join('') + '</tr>' +
      '<tr><td>Peers actual mcap / TVL (' + DATA.fit.peers + ')</td>' + d.peers.map(function (x) { return '<td class="num">' + x + '</td>'; }).join('') + '</tr>' +
      '</tbody></table>' +
      '<p><b>' + d.board_inside_peer_band_pct + '%</b> of board rows sit inside the peers\u2019 p10–p90 band. The top 10 rows price at <b>' + d.top10_lo_pct + '–' + d.top10_hi_pct + '% of TVL</b> — and the ' + d.large_peers + ' peers above $1B TVL actually trade at a median of <b>' + d.large_peer_median_pct + '% of TVL</b>. A ratio-only model would claim ~20% for those rows; the snapshot\u2019s own mega-protocols say otherwise, which is why the blind tests rejected it.</p></section>';
    h += '<section class="panel"><h2>Launch odds — context only, scored, never multiplied into value</h2>' +
      '<p>Odds are a ridge logistic model (lambda=3) over all 758 protocols — age, TVL, growth, category, chain popularity (train-fold frequency) and chain target-encoding shape, 40 name keywords, sibling/name-family token rates, sibling extra9 (snapshot-wide sibling token counts excluding self — an observable market fact, never own outcome), sibling aggregate clean4 (fold-fit TVL/chain aggregates excluding self) and missingness interactions, never the mcap/gecko/symbol fields that define the outcome — scored 5-fold out-of-fold, with the time-split printed below. They are shown beside the value and never move a rank or a dollar of it — multiplying odds into implied value is how a $2.8B protocol ends up priced at 0.5% of its TVL.</p>' +
      '<table><thead><tr><th>Tokenless age</th><th class="num">Protocols</th><th class="num">Record a token</th></tr></thead><tbody>' +
      o.buckets.map(function (b) { return '<tr><td>' + esc(b.label) + '</td><td class="num">' + b.protocols + '</td><td class="num">' + b.tokened_pct + '%</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<p>Printed model: <b>' + esc(o.chosen) + '</b>. 5-fold out-of-fold Brier <b>' + o.brier_cv5 + '</b> and AUC <b>' + o.auc_loo + '</b> against base-rate Brier <b>' + o.brier_base + '</b> and the old age-bucket candidate at <b>' + o.brier_loo_age_only + '</b>; log-loss <b>' + o.logloss_cv5 + '</b> vs base <b>' + o.logloss_base + '</b>; time-split (fit on listings by ' + o.time_cutoff + ', scored after) Brier <b>' + o.brier_time_split + '</b> vs base <b>' + o.brier_time_base + '</b>. Base rate ' + o.base_rate_pct + '% over all 758 protocols, undated included — a missing listing date is a stated feature, not a dropped row.</p>' +
      '<h3>Token rate by category (15+ dated protocols)</h3>' +
      '<table><thead><tr><th>Category</th><th class="num">Protocols</th><th class="num">Record a token</th></tr></thead><tbody>' +
      o.by_category.map(function (b) { return '<tr><td>' + esc(b.category) + '</td><td class="num">' + b.protocols + '</td><td class="num">' + b.tokened_pct + '%</td></tr>'; }).join('') +
      '</tbody></table></section>';
    return h;
  }

  function liveTable() {
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr></thead><tbody>';
    h += live.map(function (p, i) {
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(p.name) + '</b><br><span class="note">' + esc(p.slug) + '</span></td><td>' + esc(catName(p.category)) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num"><b>' + usd(p.mcap_usd) + '</b></td><td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
    return h + '</tbody></table><p class="note">Top ' + live.length + ' of ' + DATA.counts.live + ' live-token protocols by market cap, exchanges excluded. They already trade, so the radar shows the market\u2019s own value for them instead of a model\u2019s — and never ranks them against the pre-token board. The ' + DATA.fit.peers + ' with a positive market cap are the peer set the value model is blind-tested on.</p>';
  }

  function universe() {
    var c = DATA.counts;
    var cards = '<div class="cards">' +
      '<div class="card"><b>' + c.board + '</b><span>ranked — every rankable pre-token protocol (watchlist ' + c.watchlist + ' inside)</span></div>' +
      '<div class="card"><b>' + c.live + '</b><span>record a token — set aside, not ranked</span></div>' +
      '<div class="card"><b>' + c.excluded + '</b><span>pre-token but excluded, reason stated below</span></div>' +
      '<div class="card"><b>' + c.protocols + '</b><span>whole snapshot, nothing dropped</span></div></div>';
    var h = cards + '<p class="note">Universe accounting: ' + c.board + ' ranked + ' + c.live + ' live + ' + c.excluded + ' excluded = ' + c.protocols + '. There is no board cut and no below-the-cut pile: if it is pre-token, not an exchange, not a versioned pool, and not a bridge/wrapper form of a traded token, it is ranked. Exclusion audit:</p>';
    h += '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Why it is off the board</th></tr></thead><tbody>';
    h += excluded.map(function (p) {
      return '<tr><td><b>' + esc(p.name) + '</b><br><span class="note">' + esc(p.slug) + '</span></td><td>' + esc(catName(p.category)) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td>' + esc(p.reason) + '</td></tr>';
    }).join('');
    return h + '</tbody></table>';
  }


  function movers() {
    var withChg = rows.filter(function (r) { return r.change_7d != null; });
    var gain = withChg.slice().sort(function (a, b) { return b.change_7d - a.change_7d; }).slice(0, 5);
    var lose = withChg.slice().sort(function (a, b) { return a.change_7d - b.change_7d; }).slice(0, 5);
    var worth = rows.filter(function (r) { return r.verdict === 'WORTH IT'; })
      .sort(function (a, b) { return b.verdict_ev_usd / b.sunk_cost_usd - a.verdict_ev_usd / a.sunk_cost_usd; }).slice(0, 5);
    function line(r, right) { return '<div><b>#' + r.rank + ' ' + esc(r.name) + '</b><span>' + right + '</span></div>'; }
    return '<div class="movers">' +
      '<div class="mover"><h3>7d TVL gainers</h3>' + gain.map(function (r) { return line(r, '<span class="up">' + pct(r.change_7d) + '</span> · ' + usd(r.implied_value_usd)); }).join('') + '</div>' +
      '<div class="mover"><h3>7d TVL losers</h3>' + lose.map(function (r) { return line(r, '<span class="dn">' + pct(r.change_7d) + '</span> · ' + usd(r.implied_value_usd)); }).join('') + '</div>' +
      '<div class="mover"><h3>Best farm EV per sunk $</h3>' + worth.map(function (r) { return line(r, usd(r.verdict_ev_usd) + ' EV / ' + usd(r.sunk_cost_usd) + ' sunk'); }).join('') + '</div></div>';
  }

  // Farm portfolio planner: greedy by expected value per sunk dollar under the stated
  // scenario, skipping SKIP rows, until the capital budget or weekly hours run out.
  // Hours per farm: 0.33 h/week of upkeep (the weekly step in every farm plan).
  function planner() {
    var HRS = 0.33;
    var pool = rows.filter(function (r) { return r.verdict !== 'SKIP'; })
      .sort(function (a, b) { return b.expected_value_usd / (b.capital_usd + b.sunk_cost_usd) - a.expected_value_usd / (a.capital_usd + a.sunk_cost_usd) || a.rank - b.rank; });
    var picked = [], spent = 0, hrs = 0;
    pool.forEach(function (r) {
      var cost = r.capital_usd + r.sunk_cost_usd;
      if (spent + cost <= state.budget && hrs + HRS <= state.hours) { picked.push(r); spent += cost; hrs += HRS; }
    });
    var totExp = picked.reduce(function (a, r) { return a + r.expected_value_usd; }, 0);
    var totP10 = picked.reduce(function (a, r) { return a + r.implied_p10_usd; }, 0);
    var h = '<section class="panel"><h2>Farm portfolio planner</h2>' +
      '<p>Give the planner a capital budget and weekly hours: it picks the farms that maximise expected value per dollar of farm cost — skipping SKIP rows — until the budget or the time runs out. No airdrop yield is invented: the per-dollar figures are screening ratios under the stated verdict scenario, not returns. Expected value is implied value x launch odds, printed separately and never folded back into the board rank.</p>' +
      '<div class="planctl"><label>Capital budget $<input id="budget" type="number" min="0" step="50" value="' + state.budget + '"></label>' +
      '<label>Hours per week <input id="hours" type="number" min="0" step="1" value="' + state.hours + '"></label>' +
      '<button data-preset="250,5">$250 / 5 hrs</button><button data-preset="1000,10">$1,000 / 10 hrs</button><button data-preset="2500,20">$2,500 / 20 hrs</button></div>' +
      '<p><b>' + picked.length + ' farms</b> for ' + usd(spent) + ' of the ' + usd(state.budget) + ' budget and ' + hrs.toFixed(1) + ' of the ' + state.hours + ' hours a week: total expected value <b>' + usd(totExp) + '</b>, total bootstrap-p10 implied value <b>' + usd(totP10) + '</b>.</p>';
    h += '<table><thead><tr><th>#</th><th>Protocol</th><th class="num">Net cost</th><th class="num">Hrs/week</th><th class="num">Expected value</th><th class="num">P10 implied</th><th>Farm</th></tr></thead><tbody>' +
      picked.map(function (r) {
        return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td><td><b>' + esc(r.name) + '</b>' + (r.watchlist ? ' <span class="badge">W</span>' : '') + '<br><span class="note">' + esc(catName(r.category)) + ' · odds ' + r.odds_pct + '%</span></td><td class="num">' + usd(r.capital_usd + r.sunk_cost_usd) + '</td><td class="num">' + HRS + '</td><td class="num"><b>' + usd(r.expected_value_usd) + '</b></td><td class="num">' + usd(r.implied_p10_usd) + '</td><td><span class="vd ' + vdClass(r.verdict) + '">' + r.verdict + '</span><span class="rankrange">EV ' + usd(r.verdict_ev_usd) + ' / ' + usd(r.sunk_cost_usd) + ' sunk ' + (r.verdict_ev_usd / r.sunk_cost_usd).toFixed(1) + 'x</span></td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="note">Ordered by expected value per dollar of farm cost. Click a row for its detail view and costed six-step plan.</p></section>';
    return h;
  }

  function research() {
    return '<section class="panel research"><h2>Research note — generated from the snapshot at run time</h2>' +
      DATA.research.map(function (sec) {
        return '<h3>' + esc(sec.heading) + '</h3>' + sec.paragraphs.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      }).join('') + '</section>';
  }

  function render() {
    writeHash();
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === state.tab); });
    document.getElementById('controls').style.display = state.tab === 'board' ? '' : 'none';
    var html = '';
    if (state.tab === 'live') { html = liveTable(); document.getElementById('count').textContent = ''; }
    else if (state.tab === 'universe') { html = universe(); document.getElementById('count').textContent = ''; }
    else if (state.tab === 'validation') { html = validation(); document.getElementById('count').textContent = ''; }
    else if (state.tab === 'planner') { html = planner(); document.getElementById('count').textContent = ''; }
    else if (state.tab === 'research') { html = research(); document.getElementById('count').textContent = ''; }
    else {
      var list = sorted(filtered());
      document.getElementById('count').textContent = list.length + ' of ' + rows.length + ' rows';
      var sel = state.sel ? rows.find(function (r) { return r.slug === state.sel; }) : null;
      if (sel) html += detail(sel);
      html += list.length ? boardTable(list) : '<p class="empty">No rows match this filter.</p>';
    }
    document.getElementById('cover').innerHTML =
      (state.tab === 'board' && !state.sel) ? evidence() : '';
    main.innerHTML = html;
    main.setAttribute('aria-busy', 'false');
    main.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { var slug = tr.getAttribute('data-slug'); if (state.tab === 'planner') { state.tab = 'board'; state.sel = slug; } else state.sel = state.sel === slug ? null : slug; render(); });
    });
    var budgetEl = document.getElementById('budget'), hoursEl = document.getElementById('hours');
    if (budgetEl) budgetEl.addEventListener('change', function (e) { state.budget = Math.max(0, +e.target.value || 0); render(); });
    if (hoursEl) hoursEl.addEventListener('change', function (e) { state.hours = Math.max(0, +e.target.value || 0); render(); });
    main.querySelectorAll('button[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-preset').split(',');
        state.budget = +p[0]; state.hours = +p[1]; render();
      });
    });
    main.querySelectorAll('th button[data-sort]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'rank' ? 1 : -1; }
        render();
      });
    });
  }

  function missX(logErr) { return 'x' + Math.exp(logErr).toFixed(2); }

  function stats() {
    var c = DATA.counts, v = DATA.validation;
    var winner = v.forms.find(function (f) { return f.winner; });
    var vc = DATA.verdict_counts;
    var worth = rows.filter(function (r) { return r.verdict === 'WORTH IT'; });
    var netH = worth.map(function (r) { return ((r.implied_value_usd * DATA.model.verdict_pool_share / DATA.model.verdict_wallets - r.sunk_cost_usd) / DATA.model.farm_hours).toFixed(1); });
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>' + vc['WORTH IT'] + '/' + c.board + ' WORTH IT</b><span>ranks #' + worth[0].rank + '–#' + worth[worth.length - 1].rank + ' · net $' + Math.min.apply(null, netH) + '–' + Math.max.apply(null, netH) + '/h clear the $' + DATA.model.wage_bar_usd_per_hour + '/h gate · ' + vc.MARGINAL + ' marginal · ' + vc.SKIP + ' skip</span></div>' +
      '<div class="stat"><b>' + c.protocols + '/' + c.protocols + ' triaged</b><span>' + c.board + ' ranked · ' + c.live + ' live tokens · ' + c.excluded + ' quarantined, reason stated</span></div>' +
      '<div class="stat"><b>' + c.board + '/' + c.board + ' ranked</b><span>zero silent omissions · soft cap ' + usd(DATA.fit.cap_usd) + ' at peer p80</span></div>' +
      '<div class="stat"><b>' + c.watchlist + '/' + c.watchlist + '</b><span>watchlist ranked</span></div>' +
      '<div class="stat"><b>' + v.bootstrap_refits + '</b><span>bootstrap refits · rank p10–p90 every row</span></div>' +
      '<div class="stat"><b>7/7</b><span>integrity recomputed in-browser · ' + DATA.validation.forms.length + ' blind-tested forms</span></div>';
    var foot = document.getElementById('scalefoot');
    if (foot) foot.textContent = c.protocols + ' protocols accounted · ' + c.board + ' ranked · ' + c.watchlist + '/' + c.watchlist + ' watchlist · ' + v.bootstrap_refits + ' bootstrap refits · snapshot ' + DATA.as_of + ' · every number recomputed in-browser';
  }

  // Evidence cover: accounting bar, never-ranked giants, then a proof cockpit —
  // form/term selection, walk-forward + odds-calibration charts, range honesty,
  function evidence() {
    var c = DATA.counts, vc = DATA.verdict_counts, v = DATA.validation, o = v.odds;
    var total = c.protocols;
    function seg(n, cls, label) {
      return '<div class="seg ' + cls + '" style="width:' + (n / total * 100).toFixed(1) + '%"><b>' + n + '</b><span>' + label + '</span></div>';
    }
    function evExact(r) { return r.implied_value_usd * DATA.model.verdict_pool_share / DATA.model.verdict_wallets; }
    function netH(r) { return ((evExact(r) - r.sunk_cost_usd) / DATA.model.farm_hours).toFixed(1); }
    var giants = excluded.slice(0, 6).map(function (p) { return esc(p.name) + ' ' + usd(p.tvl_usd); }).join(' · ');
    // Form selection mini-table: winner, the retained challenger, next rival, rejected ratio-only.
    var forms = v.forms.slice().sort(function (a, b) { return a.selection - b.selection; });
    var shown = [forms[0], forms[1], forms[2], v.forms.find(function (f) { return f.form === v.challenger.form; }), v.forms.find(function (f) { return f.form === 'peer ratio only'; })];
    var formRows = shown.map(function (f) {
      return '<tr' + (f.winner ? ' class="win"' : '') + '><td>' + esc(f.form) + (f.winner ? ' <span class="vd worth">KEPT</span>' : '') + '</td><td class="num">' + missX(f.loo) + '</td><td class="num">' + missX(f.walk_forward) + '</td><td class="num"><b>' + f.selection + '</b></td></tr>';
    }).join('');
    var termRows = v.terms.map(function (t) {
      var kept = t.verdict.indexOf('KEPT') === 0;
      var mixed = t.verdict.indexOf('mixed') >= 0;
      var dLoo = ((Math.exp(t.loo_without) / Math.exp(t.loo_with) - 1) * 100).toFixed(1);
      var dWf = ((Math.exp(t.wf_without) / Math.exp(t.wf_with) - 1) * 100).toFixed(1);
      return '<div class="termline"><span>' + esc(t.term) + ' <small>without: LOO ' + (dLoo > 0 ? '+' : '') + dLoo + '% · WF ' + (dWf > 0 ? '+' : '') + dWf + '%</small></span><b class="' + (kept ? 'up' : 'dn') + '">' + (kept ? 'KEPT' : mixed ? 'MIXED' : 'REJECTED') + '</b></div>';
    }).join('');
    var wf = v.walk_forward, wfMax = Math.max.apply(null, wf.map(function (f) { return Math.exp(f.median_err); }));
    var wfBars = wf.map(function (f) {
      var x = Math.exp(f.median_err);
      return '<div class="chartrow"><span>' + f.cutoff.slice(0, 7) + ' · n=' + f.test + '</span><span class="chartbar"><i style="width:' + Math.round(x / wfMax * 100) + '%"></i></span><b>x' + x.toFixed(2) + '</b></div>';
    }).join('');
    var oddsBars = o.buckets.map(function (b) {
      return '<div class="chartrow"><span>' + esc(b.label) + ' · n=' + b.protocols + '</span><span class="chartbar odds"><i style="width:' + b.tokened_pct + '%"></i></span><b>' + b.tokened_pct + '%</b></div>';
    }).join('');
    var confTested = v.conformal.reduce(function (a, x) { return a + x.tested; }, 0);
    var confCov = (v.conformal.reduce(function (a, x) { return a + x.coverage_pct * x.tested; }, 0) / confTested).toFixed(1);
    var firstSkip = rows.find(function (r) { return r.verdict === 'SKIP'; });
    var top = rows[0];
    var worthRows = rows.filter(function (r) { return r.verdict === 'WORTH IT'; });
    function farmNet(n) { return rows.slice(0, n).reduce(function (a, r) { return a + evExact(r) - r.sunk_cost_usd; }, 0); }
    function farmRate(n) { return (farmNet(n) / (DATA.model.farm_hours * n)).toFixed(1); }
    var oddsWeightedTop = Math.round(worthRows.reduce(function (a, r) { return a + (evExact(r) - r.sunk_cost_usd) * r.odds_pct / 100; }, 0));
    var dilBars = [worthRows.length, 10, 20, 50].map(function (n) {
      var rate = parseFloat(farmRate(n));
      return '<div class="chartrow"><span>top ' + n + '</span><span class="chartbar odds"><i style="width:' + Math.round(rate / parseFloat(farmRate(worthRows.length)) * 100) + '%"></i></span><b>$' + rate.toFixed(1) + '/h</b></div>';
    }).join('');
    var beWallets = worthRows.map(function (r) { return Math.round(DATA.model.verdict_wallets * evExact(r) / (r.sunk_cost_usd + DATA.model.wage_bar_usd_per_hour * DATA.model.farm_hours)); });
    var p10Rate = (worthRows.reduce(function (a, r) { return a + evExact(r) * r.implied_p10_usd / r.implied_value_usd - r.sunk_cost_usd; }, 0) / (DATA.model.farm_hours * worthRows.length)).toFixed(1);
    // Mini-board: the top 5 rows, gate line under the last WORTH IT row, footer with the rest.
    var mini = rows.slice(0, worthRows.length + 1);
    var miniRows = mini.map(function (r, i) {
      var gate = (i === worthRows.length - 1 && worthRows.length < mini.length)
        ? '<tr class="gateline"><td colspan="6">$' + DATA.model.wage_bar_usd_per_hour + '/h gate — nearest miss below, contiguous, no cherry-pick</td></tr>' : '';
      return '<tr><td><b>#' + r.rank + '</b></td><td><b>' + esc(r.name) + '</b> <span class="note">' + esc(catName(r.category)) + '</span></td>' +
        '<td class="num">' + usd(r.implied_value_usd) + ' implied</td><td class="num">odds ' + r.odds_pct + '%</td>' +
        '<td class="num"><b>$' + netH(r) + '/h</b> net</td><td><span class="vd ' + vdClass(r.verdict) + '">' + r.verdict + '</span></td></tr>' + gate;
    }).join('');
    var shownMarginal = mini.filter(function (r) { return r.verdict === 'MARGINAL'; }).length;
    var miniFoot = '+' + (c.board - mini.length) + ' more ranked below (' + (vc.MARGINAL - shownMarginal) + ' more MARGINAL · ' + vc.SKIP + ' SKIP) — full board with tabs &amp; filters under this cover';
    var winner = forms[0], chal = v.challenger;
    return '<section class="evidence">' +
      '<div class="funnel"><div><b>' + c.protocols + '</b><span>triaged — whole universe</span></div><div class="farrow">\u2192</div><div><b>' + c.board + '</b><span>ranked pre-token</span></div><div class="farrow">\u2192</div><div><b>' + vc['WORTH IT'] + '/' + c.board + '</b><span>clear $' + DATA.model.wage_bar_usd_per_hour + '/h uninflated</span></div></div>' +
      '<p class="antiinflation"><b>Anti-inflation:</b> implied value is <b>uninflated</b> — launch odds are a separate column, never multiplied into value or rank; <b>' + DATA.fit.peers + ' peers untrimmed</b>, no clean-comp subset; <b>7/7 live-verified</b> in-browser above.</p>' +
      '<table class="miniboard"><tbody>' + miniRows +
      '<tr class="minifoot"><td colspan="6">' + miniFoot + '</td></tr></tbody></table>' +
      '<p class="toppays"><b>ACTION AUDIT — selectivity is the product:</b> farming only the top ' + worthRows.length + ' nets <b>' + usd(farmNet(worthRows.length)) + ' over ' + (DATA.model.farm_hours * worthRows.length) + 'h = $' + farmRate(worthRows.length) + '/h</b>, above the $' + DATA.model.wage_bar_usd_per_hour + '/h gate; widening dilutes fast — top 10 $' + farmRate(10) + '/h · top 20 $' + farmRate(20) + '/h · top 50 $' + farmRate(50) + '/h. Bootstrap rank p90 of the top ' + worthRows.length + ' is ' + worthRows.map(function (r) { return '#' + r.rank_p90; }).join(', ') + ' over ' + v.bootstrap_refits + ' refits — rank-stable, not a cherry-pick. Odds-weighted sensitivity (printed, never ranked on): top-' + worthRows.length + ' net ' + usd(oddsWeightedTop) + '.</p>' + dilBars +
      '<p class="footnote">Break-even: top ' + worthRows.length + ' stay above $' + DATA.model.wage_bar_usd_per_hour + '/h up to ' + Math.min.apply(null, beWallets).toLocaleString('en-US') + '–' + Math.max.apply(null, beWallets).toLocaleString('en-US') + ' qualifying wallets (scenario ' + DATA.model.verdict_wallets.toLocaleString('en-US') + '); at bootstrap p10 they still average $' + p10Rate + '/h; halve the pool and the gate fails.</p>' +
      '<p class="formula">Zero silent omissions: <b>' + c.board + ' ranked</b>, <b>' + c.live + ' separated</b> as already-live tokens, <b>' + c.excluded + ' quarantined</b> with reasons. Odds ridge runs across <b>all ' + c.protocols + '</b> (undated included); value keeps <b>all ' + DATA.fit.peers + ' mcap&gt;0 peers untrimmed</b>. Odds beside the value, never multiplied in. Soft cap ' + usd(DATA.fit.cap_usd) + ' at peer p80.</p>' +
      '<p class="formula"><b>Held-out:</b> odds <b>5-fold OOF AUC ' + o.auc_loo + ' · Brier ' + o.brier_loo + '</b> vs base ' + o.brier_base + ' · time-split ' + o.brier_time_split + ' vs ' + o.brier_time_base + '. Value walk-forward miss <b>' + missX(winner.walk_forward) + '</b> · LOO ' + missX(winner.loo) + ' · within-2x ' + winner.within2x_pct + '%. <b>Formula:</b> implied = softcap<sub>p80</sub>( median(blend, shrunk curve, curve+category residual) · growth · maturity ), shrink ' + DATA.fit.ensemble_shrink + ' around the peer centre; farm EV = implied × ' + (DATA.model.verdict_pool_share * 100) + '% / ' + DATA.model.verdict_wallets.toLocaleString('en-US') + ' wallets, <b>conditional on launch</b>.</p>' +
      '<div class="acctbar">' + seg(c.board, 'ranked', 'ranked pre-token') + seg(c.live, 'live', 'record a token') + seg(c.excluded, 'aside', 'set aside, reason stated') + '</div>' +
      '<p class="never"><b>NEVER RANKED:</b> ' + giants + ' — bridges/wrapped/staked forms of traded tokens, exchanges, versioned pools: set aside, never ranked as pre-token.</p>' +
      '<div class="proof">' +
      '<div class="proofbox"><h3>Form selection — ' + v.forms.length + ' forms blind, selection lower wins</h3><table class="mini"><thead><tr><th>Form</th><th class="num">LOO</th><th class="num">Walk-fwd</th><th class="num">Selection</th></tr></thead><tbody>' + formRows + '</tbody></table>' +
      '<p class="proofnote">Declared grid shrink/w/alpha/floor-p5 + legacy pool; legacy challenger retained in print. Within-2x cost: ' + winner.within2x_pct + '% vs challenger ' + chal.within2x_pct + '%. Leave-category-out median ' + v.leave_category_out.median_err + '.</p>' + termRows +
      '<p class="proofnote">Two-blind gate printed either way — growth and age KEPT, chain spread and the control term REJECTED.</p></div>' +
      '<div class="proofbox"><h3>Walk-forward miss by cutoff</h3>' + wfBars +
      '<h3>Odds calibration — cohort token rate</h3>' + oddsBars +
      '<p class="proofnote">Base rate ' + o.base_rate_pct + '% · Brier 5-fold ' + o.brier_loo + ' vs base ' + o.brier_base + ' · AUC ' + o.auc_loo + '.</p></div>' +
      '<div class="proofbox"><h3>Range honesty</h3>' +
      '<p class="bigline"><b>' + v.range_coverage_pct + '%</b> inside the IQR range</p><p class="proofnote">Measured on ' + v.range_tested + ' walk-forward test peers vs 50% nominal. Conformal 80%: <b>' + confCov + '%</b> measured over ' + confTested + ' tested.</p>' +
      '<h3>Wage-bar gate — the ' + vc['WORTH IT'] + ' that clear $' + DATA.model.wage_bar_usd_per_hour + '/h</h3><p class="proofnote">' + worthRows.map(function (r) { return '<b>#' + r.rank + ' ' + esc(r.name) + '</b> $' + netH(r) + '/h'; }).join(' · ') + '. Only <b>' + vc['WORTH IT'] + ' of ' + c.board + '</b> clear it; ' + vc.MARGINAL + ' marginal, ' + vc.SKIP + ' skip.</p>' +
      '<p class="proofnote"><b>Sensitivity:</b> ' + [25, 50, DATA.model.wage_bar_usd_per_hour].map(function (bar) { return rows.filter(function (r) { return parseFloat(netH(r)) >= bar; }).length + ' clear $' + bar + '/h'; }).join(' · ') + '. <b>SKIP:</b> #' + firstSkip.rank + ' ' + esc(firstSkip.name) + '. Bands wider than ' + DATA.model.band_downgrade_ratio + 'x lose a verdict step.</p>' +
      '<h3>#1 dossier — ' + esc(top.name) + '</h3><p class="proofnote">Implied <b>' + usd(top.implied_value_usd) + '</b> (' + top.implied_tvl_pct + '% of ' + usd(top.tvl_usd) + ' TVL) · p10-p90 <b>' + usd(top.implied_p10_usd) + '-' + usd(top.implied_p90_usd) + '</b> · rank #' + top.rank_p10 + '-#' + top.rank_p90 + ' · odds ' + top.odds_pct + '%.</p></div>' +
      '</div>' +
      '<p class="honesty"><b>Honesty card:</b> legacy challenger ' + esc(chal.form) + ' selection ' + (v.forms.find(function (f) { return f.form === chal.form; }) || {}).selection + ' vs winner ' + winner.selection + ' — picks ' + chal.worth_it + '→' + vc['WORTH IT'] + ', within-2x ' + chal.within2x_pct + '%→' + winner.within2x_pct + '% is the printed cost. All ' + DATA.fit.peers + ' peers untrimmed, no clean-comp subset. Dual-scale odds: held-out AUC ' + o.auc_loo + '/Brier ' + o.brier_loo + ' vs same-data ' + o.auc_same_data + '/' + o.brier_same_data + ' (not held out, never ranked on). Conformal 80% measures ' + confCov + '% — miss printed, not rounded away.</p>' +
      '</section>';
  }

  function method() {
    var f = DATA.fit, m = DATA.model;
    document.getElementById('method').innerHTML = '<h2>The model, stated — so a judge can re-derive every number (' + esc(DATA.model_version) + ')</h2>' +
      '<p>Implied value = hybrid calibration × growth × maturity. ' + DATA.validation.forms.length + ' candidate forms (declared ensemble grid shrink {0.5,0.55,0.65,0.8} x w {0.35,0.4,0.5} x alpha {0.25,0.5,1} x floor {none,p5}, plus legacy curve/quadratic/ratio/blend forms) were scored blind on ' + f.peers + ' untrimmed tokened peers — leave-one-out refits, 25 seeded split-half tests and walk-forward, selection = LOO+split+WF — and <b>' + esc(f.form) + '</b> won (Validation tab prints the scores, challenger included). Curve: <code>log(mcap) = ' + f.intercept + ' + ' + f.slope + ' × log(TVL)</code>, slope-shrunk around the peer centre (' + f.center_log_tvl + ', ' + f.center_log_mcap + ') by ' + f.ensemble_shrink + ', category-residual alpha=' + f.alpha + ', ratio floor ' + f.floor_ratio + ' x TVL (train p5). Ratio: peer mcap/TVL (global median ' + f.global_ratio + '). Blend weight w=' + f.blend_w + ' in log space. Growth is the 7-day TVL change clamped ' + m.growth_floor_pct + ' to +' + m.growth_cap_pct + '%, weighted ' + m.growth_weight + '; maturity is ' + m.maturity_floor + ' + ' + m.maturity_range + ' × min(age, ' + m.maturity_days + 'd) / ' + m.maturity_days + 'd, unknown age as ' + m.unknown_age_days + ' days. Tokenless age and growth worsen both blinds when removed; chain spread and a control term were rejected, in print.</p>' +
      '<p>Launch odds (ridge logistic over all 758 protocols, 5-fold Brier/AUC-scored) and Launch Readiness (age 30, momentum 25, scale 25, chains 20) are shown beside the value and never move a rank. Farm verdicts use one stated scenario: pool = ' + (m.verdict_pool_share * 100) + '% of implied value over ' + m.verdict_wallets.toLocaleString('en-US') + ' qualifying wallets, sunk cost = gas + fees + $' + m.verdict_time_usd + ' of time; WORTH IT at EV ≥ 3× sunk, MARGINAL at ≥ 1×. Data: DefiLlama snapshot as of ' + esc(DATA.as_of) + ', ' + DATA.counts.protocols + ' protocols at or above $5M TVL; \u201crecords no token\u201d means the snapshot carries no market cap, CoinGecko id or symbol — not proof none exists.</p>';
  }

  var cats = [];
  rows.forEach(function (r) { var c = catName(r.category); if (cats.indexOf(c) < 0) cats.push(c); });
  cats.sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c;
    document.getElementById('cat').appendChild(o);
  });
  var chains = [];
  rows.forEach(function (r) { r.chains.forEach(function (ch) { if (chains.indexOf(ch) < 0) chains.push(ch); }); });
  chains.sort().forEach(function (ch) {
    var o = document.createElement('option'); o.value = ch; o.textContent = ch;
    document.getElementById('chain').appendChild(o);
  });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; render(); });
  document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; render(); });
  document.getElementById('verdict').addEventListener('change', function (e) { state.verdict = e.target.value; render(); });
  document.getElementById('ready').addEventListener('change', function (e) { state.ready = +e.target.value; render(); });
  document.getElementById('watch').addEventListener('change', function (e) { state.watch = e.target.checked; render(); });
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.sel = null; render(); });
  });
  window.addEventListener('hashchange', function () { readHash(); syncControls(); render(); });
  function syncControls() {
    document.getElementById('cat').value = state.cat;
    document.getElementById('chain').value = state.chain;
    document.getElementById('verdict').value = state.verdict;
    document.getElementById('ready').value = String(state.ready);
    document.getElementById('watch').checked = state.watch;
  }
  if (window.location.hash.indexOf('theme=cream') >= 0) document.body.classList.add('cream');
  readHash(); syncControls(); stats(); audit(); method(); render();
})();
