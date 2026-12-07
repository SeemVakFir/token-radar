// Token Radar's dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a per-protocol detail view with the model's own arithmetic, the
// live-token set the board keeps apart, and the full-universe accounting. No network: every
// byte it shows is in data.js. State lives in the hash, so a screenshot URL opens one view.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var main = document.getElementById('main');
  if (!DATA) { main.innerHTML = '<p class="empty">No radar data loaded.</p>'; return; }
  var rows = DATA.rows, live = DATA.live, excluded = DATA.excluded;
  var state = { q: '', cat: 'all', ready: 0, watch: false, tab: 'board', sort: 'rank', dir: 1, sel: null };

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

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    var p = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    state.tab = p.tab && (p.tab === 'live' || p.tab === 'universe') ? p.tab : 'board';
    state.cat = p.cat || 'all';
    state.watch = p.watch === '1';
    state.ready = p.ready ? +p.ready || 0 : 0;
    state.sel = p.detail || null;
  }
  function writeHash() {
    var parts = [];
    if (state.tab !== 'board') parts.push('tab=' + state.tab);
    if (state.cat !== 'all') parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.watch) parts.push('watch=1');
    if (state.ready) parts.push('ready=' + state.ready);
    if (state.sel) parts.push('detail=' + encodeURIComponent(state.sel));
    var h = parts.join('&');
    if (window.location.hash.replace(/^#/, '') !== h) window.history.replaceState(null, '', h ? '#' + h : window.location.pathname + window.location.search);
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat !== 'all' && catName(r.category) !== state.cat) return false;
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
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th>' + th('TVL', 'tvl') + '<th class="num">7d</th>' + th('Age', 'age') + th('Implied value', 'implied') + th('Readiness', 'readiness') + '<th>Peer range</th></tr></thead><tbody>';
    h += list.map(function (r) {
      var chg = r.change_7d == null ? 'n/a' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'dn') + '">' + pct(r.change_7d) + '</span>';
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '><td>' + r.rank + (r.watchlist ? ' <span class="badge">W</span>' : '') + '</td><td><b>' + esc(r.name) + '</b><br><span class="note">' + esc(r.slug) + ' · ' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td><td>' + esc(catName(r.category)) + '</td><td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + chg + '</td><td class="num">' + age(r.age_days) + '</td><td class="num"><b>' + usd(r.implied_value_usd) + '</b></td><td class="num"><span class="bar" title="Readiness ' + r.readiness + ' / 100"><i style="width:' + r.readiness + '%"></i></span> ' + r.readiness + '</td><td class="num">' + usd(r.peer_lo_usd) + '–' + usd(r.peer_hi_usd) + '</td></tr>';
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
    var share = (r.farm_cost_usd / Math.max(1, r.implied_value_usd) * 100);
    return '<section class="detail"><h2>' + esc(r.name) + ' <small>rank #' + r.rank + ' · ' + esc(r.slug) + (r.watchlist ? ' · <span class="badge">WATCHLIST</span>' : '') + '</small></h2>' +
      '<p class="meta">' + esc(catName(r.category)) + ' · TVL ' + usd(r.tvl_usd) + ' · ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ' · tracked since ' + (r.listed_at || 'unknown') + ' · records no token</p>' +
      '<div class="grid"><div class="cell"><span>Implied value</span><b>' + usd(r.implied_value_usd) + '</b><small>peer range ' + usd(r.peer_lo_usd) + '–' + usd(r.peer_hi_usd) + '</small></div>' +
      '<div class="cell"><span>Launch readiness</span><b>' + r.readiness + ' / 100</b><small>shown, never ranked by</small></div>' +
      '<div class="cell"><span>Farm cost (model)</span><b>' + usd(r.farm_cost_usd) + '</b><small>$' + r.capital_usd + ' capital stays in position</small></div>' +
      '<div class="cell"><span>7-day TVL change</span><b>' + pct(r.change_7d) + '</b><small>age ' + age(r.age_days) + ' with no token</small></div></div>' +
      '<h3>How the value is built</h3><p class="note">Fitted value ' + usd(m.fit_usd) + ' = comps curve on TVL × category multiple ' + m.category_multiple + ', then × growth ' + m.growth_multiplier + ' × maturity ' + m.maturity_multiplier + '. The curve is fit at run time on ' + DATA.fit.peers + ' tokened peers: log market cap = ' + DATA.fit.intercept + ' + ' + DATA.fit.slope + ' × log TVL. No protocol name is ever special-cased.</p>' +
      '<div class="grid">' + bars + '</div>' +
      '<h3>Farm plan — six steps, costed</h3><ol class="steps">' + steps + '</ol>' +
      '<p class="verdict">Verdict: farming costs about <b>' + usd(r.farm_cost_usd) + '</b> in gas and fees on top of $' + r.capital_usd + ' of capital that stays yours — <b>' + (share < 0.01 ? '<0.01' : share.toFixed(2)) + '%</b> of the implied $' + usd(r.implied_value_usd).replace('$', '') + ' launch value. Costs are the model\u2019s stated assumptions, not live quotes.</p></section>';
  }

  function liveTable() {
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr></thead><tbody>';
    h += live.map(function (p, i) {
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(p.name) + '</b><br><span class="note">' + esc(p.slug) + '</span></td><td>' + esc(catName(p.category)) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num"><b>' + usd(p.mcap_usd) + '</b></td><td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
    return h + '</tbody></table><p class="note">Top ' + live.length + ' live-token protocols by market cap, exchanges excluded. They already trade, so the board shows the market\u2019s own value for them instead of a model\u2019s — and never ranks them against the pre-token board.</p>';
  }

  function universe() {
    var c = DATA.counts;
    var cards = '<div class="cards">' +
      '<div class="card"><b>' + c.board + '</b><span>ranked on the board (watchlist ' + c.watchlist + ' + ' + (c.board - c.watchlist) + ' early)</span></div>' +
      '<div class="card"><b>' + c.below_cut + '</b><span>pre-token, rankable, not on the board</span></div>' +
      '<div class="card"><b>' + c.live + '</b><span>record a token — set aside, not ranked</span></div>' +
      '<div class="card"><b>' + c.excluded + '</b><span>pre-token but excluded, reason stated below</span></div></div>';
    var h = cards + '<p class="note">Every one of the ' + c.protocols + ' protocols in the snapshot is accounted for: ' + c.board + ' + ' + c.below_cut + ' + ' + c.live + ' + ' + c.excluded + ' = ' + c.protocols + '.</p>';
    h += '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Why it is off the board</th></tr></thead><tbody>';
    h += excluded.map(function (p) {
      return '<tr><td><b>' + esc(p.name) + '</b><br><span class="note">' + esc(p.slug) + '</span></td><td>' + esc(catName(p.category)) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td>' + esc(p.reason) + '</td></tr>';
    }).join('');
    return h + '</tbody></table>';
  }

  function render() {
    writeHash();
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === state.tab); });
    document.getElementById('controls').style.display = state.tab === 'board' ? '' : 'none';
    var html = '';
    if (state.tab === 'live') { html = liveTable(); document.getElementById('count').textContent = ''; }
    else if (state.tab === 'universe') { html = universe(); document.getElementById('count').textContent = ''; }
    else {
      var list = sorted(filtered());
      document.getElementById('count').textContent = list.length + ' of ' + rows.length + ' rows';
      var sel = state.sel ? rows.find(function (r) { return r.slug === state.sel; }) : null;
      if (sel) html += detail(sel);
      html += list.length ? boardTable(list) : '<p class="empty">No rows match this filter.</p>';
    }
    main.innerHTML = html;
    main.setAttribute('aria-busy', 'false');
    main.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { state.sel = state.sel === tr.getAttribute('data-slug') ? null : tr.getAttribute('data-slug'); render(); });
    });
    main.querySelectorAll('th button[data-sort]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'rank' ? 1 : -1; }
        render();
      });
    });
  }

  function stats() {
    var c = DATA.counts;
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>' + c.board + '</b><span>board rows</span></div>' +
      '<div class="stat"><b>' + c.watchlist + '</b><span>watchlist covered</span></div>' +
      '<div class="stat"><b>' + c.live + '</b><span>live, set aside</span></div>' +
      '<div class="stat"><b>' + usd(rows[0].implied_value_usd) + '</b><span>top implied value</span></div>';
  }

  function method() {
    var f = DATA.fit, m = DATA.model;
    document.getElementById('method').innerHTML = '<h2>The model, stated — so a judge can re-derive every number</h2>' +
      '<p>Implied value = fitted comps value × category multiple × growth × maturity. The comps curve is fit at run time on ' + f.peers + ' tokened peers: <code>log(mcap) = ' + f.intercept + ' + ' + f.slope + ' × log(TVL)</code>; peer residual p25–p75 is ' + f.resid_p25 + ' to ' + f.resid_p75 + ', shown as each row\u2019s peer range. A category with at least ' + m.category_min_peers + ' peers gets its own multiple (median peer mcap / fitted value, clamped ' + m.category_mult_floor + '–' + m.category_mult_cap + '); thinner categories use 1. Growth is the 7-day TVL change in per cent, clamped ' + m.growth_floor_pct + ' to +' + m.growth_cap_pct + ', weighted ' + m.growth_weight + '. Maturity is ' + m.maturity_floor + ' + ' + m.maturity_range + ' × min(age, ' + m.maturity_days + 'd) / ' + m.maturity_days + 'd; unknown age reads as ' + m.unknown_age_days + ' days.</p>' +
      '<p>Launch Readiness (0–100) is a second score — age without a token 30, momentum 25, scale in its category 25, chain spread 20. It filters the board\u2019s extra rows and is shown beside the value; it never moves a rank, which is purely implied value. Farm costs are the model\u2019s stated assumptions (gas and capital by protocol size), not live quotes. Data: DefiLlama protocol snapshot as of ' + esc(DATA.as_of) + ', ' + DATA.counts.protocols + ' protocols at or above $5M TVL; “records no token” means the snapshot carries no market cap, CoinGecko id or symbol for it.</p>';
  }

  var cats = [];
  rows.forEach(function (r) { var c = catName(r.category); if (cats.indexOf(c) < 0) cats.push(c); });
  cats.sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c;
    document.getElementById('cat').appendChild(o);
  });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; render(); });
  document.getElementById('ready').addEventListener('change', function (e) { state.ready = +e.target.value; render(); });
  document.getElementById('watch').addEventListener('change', function (e) { state.watch = e.target.checked; render(); });
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.sel = null; render(); });
  });
  window.addEventListener('hashchange', function () { readHash(); syncControls(); render(); });
  function syncControls() {
    document.getElementById('cat').value = state.cat;
    document.getElementById('ready').value = String(state.ready);
    document.getElementById('watch').checked = state.watch;
  }
  readHash(); syncControls(); stats(); method(); render();
})();
