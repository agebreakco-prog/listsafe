/* ListSafe web UI. All checks run locally in the browser (listsafe-engine.js). */
(function () {
  'use strict';
  var LS = window.ListSafe;
  var $ = function (id) { return document.getElementById(id); };
  var COUNTRIES = ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL', 'CZ', 'SE', 'DK', 'FI', 'EE', 'LV', 'LT', 'IE', 'PT', 'RO', 'BG', 'GR', 'HU', 'SK', 'SI', 'HR', 'LU', 'GB'];
  var SEV = { fail: 'Fails', missing: 'Missing', check: 'Check', info: 'Info' };
  var selected = { DE: 1, FR: 1 };
  var lastBatch = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---- country chips
  function renderChips() {
    $('countries').innerHTML = COUNTRIES.map(function (c) {
      return '<span class="chip" role="button" tabindex="0" aria-pressed="' + (!!selected[c]) + '" data-c="' + c + '">' + c + '</span>';
    }).join('');
  }
  $('countries').addEventListener('click', function (e) {
    var c = e.target.getAttribute('data-c'); if (!c) return;
    if (selected[c]) delete selected[c]; else selected[c] = 1;
    renderChips();
  });
  $('countries').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } });
  function chosen() { return Object.keys(selected); }

  // ---- tabs
  function tab(which) {
    $('tab-one').setAttribute('aria-selected', which === 'one'); $('tab-csv').setAttribute('aria-selected', which === 'csv');
    $('pane-one').hidden = which !== 'one'; $('pane-csv').hidden = which !== 'csv';
  }
  $('tab-one').onclick = function () { tab('one'); };
  $('tab-csv').onclick = function () { tab('csv'); };

  // ---- rendering
  function summary(counts) {
    return '<div class="summary">' + ['fail', 'missing', 'check', 'info'].map(function (s) {
      return '<span class="pill s-' + s + '">' + counts[s] + ' ' + SEV[s] + '</span>';
    }).join('') + '</div>';
  }
  function findingHTML(f) {
    return '<div class="finding ' + f.severity + '"><h3><span class="badge s-' + f.severity + '">' + SEV[f.severity] + '</span>' + esc(f.title) +
      ' <span class="rid">' + f.id + '</span></h3><p>' + esc(f.explain) + '</p><p class="fix"><b>Fix:</b> ' + esc(f.fix) + '</p>' +
      '<div class="cites">Source: ' + f.cites.map(function (c) {
        return '<a href="' + esc(c.url) + '" target="_blank" rel="noopener" title="' + esc(c.title) + '">' + esc(c.short) + ', ' + esc(c.pin) + '</a>';
      }).join('') + '</div></div>';
  }
  function draftHTML(d) {
    var txt = d.block.join('\n');
    var langs = Object.keys(d.warnings);
    langs.forEach(function (l) { txt += (txt ? '\n\n' : '') + '[' + l.toUpperCase() + '] ' + d.warnings[l].join(' '); });
    if (!txt) return '';
    return '<h3 style="font-size:15px;margin:16px 0 4px">Draft text to add (review before use)</h3><pre id="draft">' + esc(txt) + '</pre>' +
      '<button class="btn" id="copydraft">Copy draft</button>';
  }
  function evidenceHTML(ev) {
    var keys = Object.keys(ev).filter(function (k) { return ['productId', 'contact', 'manufacturerLabel', 'respLabel', 'warningWord', 'ageWarning'].indexOf(k) < 0; });
    if (!keys.length) return '<p class="muted" style="font-size:13px">No product features detected.</p>';
    return '<div class="ev" title="What ListSafe read from the text">' + keys.map(function (k) { return '<span><b>' + esc(k) + '</b>: ' + esc(ev[k]) + '</span>'; }).join('') + '</div>';
  }
  function renderOne(res) {
    var scored = res.findings.filter(function (f) { return f.severity !== 'info'; });
    var info = res.findings.filter(function (f) { return f.severity === 'info'; });
    var html = '<h2 style="margin:0 0 6px;font-size:17px">' + esc(res.listing.title || '(untitled)') + '</h2>' +
      '<div class="muted" style="font-size:13px;margin-bottom:8px">Target: ' + esc(res.listing.countries.join(', ')) + '</div>' +
      summary(res.counts) + '<div class="muted" style="font-size:12.5px">Detected features</div>' + evidenceHTML(res.evidence) +
      (scored.length ? scored.map(findingHTML).join('') : '<p style="color:var(--ok);font-weight:600">No gaps found for these rules. Off-listing duties may still apply.</p>') +
      (info.length ? '<details style="margin-top:8px"><summary>' + info.length + ' context notes</summary>' + info.map(findingHTML).join('') + '</details>' : '') +
      draftHTML(res.draft);
    $('out').innerHTML = html;
    var b = $('copydraft');
    if (b) b.onclick = function () { try { navigator.clipboard.writeText($('draft').textContent); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Copy failed'; } };
  }
  function runOne() {
    var res = LS.check({ title: $('title').value, description: $('desc').value, countries: chosen(), manufacturerInEU: $('mfr').value });
    renderOne(res);
  }
  $('run').onclick = runOne;

  // ---- examples
  var EX = window.LS_EXAMPLES || [];
  $('example').innerHTML += EX.map(function (e, i) { return '<option value="' + i + '">' + esc(e.label) + '</option>'; }).join('');
  $('example').onchange = function () {
    var e = EX[this.value]; if (!e) return;
    $('title').value = e.title; $('desc').value = e.description; $('mfr').value = e.manufacturerInEU || 'unknown';
    selected = {}; String(e.countries).split(/[ ,]+/).forEach(function (c) { if (c) selected[c] = 1; }); renderChips();
    runOne();
  };

  // ---- CSV batch
  function runCSV() {
    var rows = LS.parseCSV($('csv').value);
    if (!rows.length) { $('out').innerHTML = '<div class="empty">No rows found. The first line must be a header.</div>'; return; }
    lastBatch = rows.map(function (r) { if (!r.countries) r.countries = chosen(); return { row: r, res: LS.check(r) }; });
    var tot = { fail: 0, missing: 0, check: 0, info: 0 };
    lastBatch.forEach(function (b) { for (var k in tot) tot[k] += b.res.counts[k]; });
    $('out').innerHTML = '<h2 style="margin:0 0 6px;font-size:17px">' + lastBatch.length + ' listings checked</h2>' + summary(tot) +
      '<div class="overflow"><table><thead><tr><th>SKU</th><th>Title</th><th>Fails</th><th>Missing</th><th>Check</th></tr></thead><tbody>' +
      lastBatch.map(function (b, i) {
        return '<tr data-i="' + i + '"><td>' + esc(b.row.id) + '</td><td>' + esc(b.row.title) + '</td><td>' + b.res.counts.fail + '</td><td>' + b.res.counts.missing + '</td><td>' + b.res.counts.check + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="muted" style="font-size:13px">Click a row to open its findings.</p><div id="detail"></div>';
    $('export').disabled = false;
    $('out').querySelector('tbody').onclick = function (e) {
      var tr = e.target.closest('tr'); if (!tr) return;
      var b = lastBatch[+tr.getAttribute('data-i')];
      $('detail').innerHTML = '<hr style="border:0;border-top:1px solid var(--line)">' + b.res.findings.filter(function (f) { return f.severity !== 'info'; }).map(findingHTML).join('');
      $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
  $('runcsv').onclick = runCSV;
  $('loadsamples').onclick = function () { $('csv').value = window.LS_SAMPLE_CSV || ''; runCSV(); };
  $('file').onchange = function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader(); rd.onload = function () { $('csv').value = rd.result; runCSV(); }; rd.readAsText(f);
  };
  $('export').onclick = function () {
    if (!lastBatch) return;
    var q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; };
    var out = ['sku,title,severity,rule,finding,fix,sources'];
    lastBatch.forEach(function (b) {
      b.res.findings.forEach(function (f) {
        out.push([b.row.id, b.row.title, f.severity, f.id, f.title, f.fix, f.cites.map(function (c) { return c.short + ' ' + c.pin + ' <' + c.url + '>'; }).join('; ')].map(q).join(','));
      });
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/csv' }));
    a.download = 'listsafe-results.csv'; a.click();
  };

  // ---- footer: sources + evaluation
  $('corpus').textContent = LS.CORPUS_DATE;
  var srcKeys = Object.keys(LS.SOURCES);
  $('nsrc').textContent = srcKeys.length;
  $('srcs').innerHTML = srcKeys.map(function (k) { var s = LS.SOURCES[k]; return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a></li>'; }).join('');
  var R = window.LS_RESULTS;
  if (R) {
    var p = function (x) { return (100 * x).toFixed(1) + '%'; };
    $('kpis').innerHTML = [
      ['Held-out recall (blind run)', p(R.heldoutBlind.recall)], ['Held-out precision (blind run)', p(R.heldoutBlind.precision)],
      ['Labelled obligations', (R.dev.tp + R.dev.fn + R.heldout.tp + R.heldout.fn)], ['Listings tested', R.dev.n + R.heldout.n], ['Uncited claims', R.uncited]
    ].map(function (k) { return '<div class="kpi"><b>' + k[1] + '</b><span class="muted">' + k[0] + '</span></div>'; }).join('');
    $('evalbox').hidden = false;
  }
  var repo = document.querySelector('meta[name=ls-repo]');
  if (repo) $('resultslink').href = repo.content + '/blob/main/tests/RESULTS.md'; else $('resultslink').removeAttribute('href');

  renderChips();
  // deep links: #ex=<n> loads example n, #csv loads the sample CSV (used by the demo video)
  var h = location.hash.slice(1);
  if (/^ex=\d+$/.test(h)) { $('example').value = h.split('=')[1]; $('example').onchange(); }
  else if (h === 'csv') { tab('csv'); $('loadsamples').onclick(); }
})();
