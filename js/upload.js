// Upload tab: canned sample documents plus the advisor's own files, always with advisor approval.
(function () {
  let selected = null, busy = null, error = null, pending = null;
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SOURCE = { tags: ['Read from the filing tags (exact)', 'ok'], text: ['Read from the statement tables, no AI: check the quoted rows', 'ok'], ai: ['AI extraction: check every value', 'sim'] };

  function render(p) {
    const applied = id => (p.appliedDocs || []).indexOf(id) >= 0;
    const item = d => '<button class="doc-item btn ghost' + (d.id === selected ? ' selected' : '') + '" data-doc="' + esc(d.id) + '" style="display:block;width:100%;text-align:left;margin-bottom:8px">' +
      esc(d.filename) + ' <span class="note">' + esc(d.kind) + '</span>' + (applied(d.id) ? ' <span class="pill ok">applied</span>' : (d.problems && d.problems.length ? ' <span class="pill">needs attention</span>' : '')) + '</button>';
    const mine = Extraction.UPLOADED.map(item).join('');
    const list = Extraction.DOCS.map(d => '<button class="doc-item btn ghost' + (d.id === selected ? ' selected' : '') + '" data-doc="' + d.id + '" style="display:block;width:100%;text-align:left;margin-bottom:8px">' +
      d.filename + ' <span class="note">' + d.kind + '</span>' + (applied(d.id) ? ' <span class="pill ok">applied</span>' : '') + '</button>').join('');
    const doc = Extraction.find(selected);
    const banner = (busy ? '<p class="msg">Reading ' + esc(busy) + '...</p>' : '') + (error ? '<div class="alert warn">' + esc(error) + '</div>' : '');
    const ask = pending ? '<div class="card" style="margin:0 0 12px;border-color:var(--warn)"><h2>' + esc(pending.input.name) + ' needs AI</h2><p>' + esc(pending.reason) + '</p><p class="note">I tried to read it on this computer first. Reading it with AI means the whole file is sent to Claude through the analysis server. Only continue if that is fine for this document.</p><p><button class="btn" id="send-ai">Send to AI analysis</button> <button class="btn ghost" id="cancel-ai">Do not send</button></p></div>' : '';
    let panel = '<p class="msg">Upload your own document, or pick a sample. The portal reads it and shows what it found for you to check.</p>';
    if (doc && doc.uploaded) {
      const done = applied(doc.id), blocked = doc.problems.length > 0, src = SOURCE[doc.source] || ['', 'sim'];
      const label = id => (window.TABS.find(t => t.id === id) || { label: id }).label;
      const rows = doc.evidence.map(e => '<tr' + (e.confidence === 'low' ? ' class="low"' : '') + '><td>' + esc(e.label) + '</td><td><b>' + esc(doc.fields[e.label]) + '</b></td><td class="note">' + esc(e.quote) + '</td><td>' + esc(e.confidence) + '</td></tr>').join('');
      const items = doc.changes.map(c => '<li>' + esc(c.text) + ' <button class="btn ghost" data-goto="' + c.tab + '" style="padding:2px 10px;font-size:13px">Go to ' + label(c.tab) + '</button></li>').join('');
      panel = '<h2>' + esc(doc.filename) + ' <span class="pill ' + src[1] + '">' + src[0] + '</span></h2><p class="note"><b>' + esc(doc.kind) + '.</b> ' + esc(doc.summary) + '</p>' +
        (doc.problems.length ? '<div class="alert warn"><b>Cannot be applied yet:</b><ul style="margin:4px 0 0;padding-left:18px">' + doc.problems.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
        (rows ? '<table><thead><tr><th>Field</th><th>Value</th><th>Where it came from</th><th>Confidence</th></tr></thead><tbody>' + rows + '</tbody></table>' : '') +
        (items ? '<h2 style="margin-top:14px">' + (done ? 'Updated' : 'When approved') + '</h2><ul class="changes" style="margin:0 0 12px;padding-left:18px">' + items + '</ul>' : '') +
        '<p><button class="btn" id="approve"' + (done || blocked ? ' disabled' : '') + '>' + (done ? 'Already applied' : 'Approve and update dashboard') + '</button></p>' +
        (done ? '<p class="msg">The dashboard now reflects this document.</p>' : '<p class="note">Nothing changes until you approve. The software suggests; the advisor decides.</p>');
    } else if (doc) {
      const done = applied(doc.id);
      const label = id => (window.TABS.find(t => t.id === id) || { label: id }).label;
      const items = doc.changes.map(c => '<li>' + c.text + ' <button class="btn ghost" data-goto="' + c.tab + '" style="padding:2px 10px;font-size:13px">Go to ' + label(c.tab) + '</button></li>').join('');
      const changes = '<h2 style="margin-top:14px">' + (done ? 'Updated' : 'When approved') + '</h2><ul class="changes" style="margin:0 0 12px;padding-left:18px">' + items + '</ul>';
      panel = '<h2>' + doc.filename + ' <span class="pill sim">Simulated extraction</span></h2>' +
        '<p class="note">Review the extracted fields. Nothing changes until you approve. The AI suggests; the advisor decides.</p>' +
        '<table>' + Object.keys(doc.fields).map(k => '<tr><td>' + k + '</td><td>' + doc.fields[k] + '</td></tr>').join('') + '</table>' +
        changes +
        '<p><button class="btn" id="approve"' + (done ? ' disabled' : '') + '>' + (done ? 'Already applied' : 'Approve and update dashboard') + '</button></p>' +
        (done ? '<p class="msg">The dashboard now reflects this document.</p>' : '');
    }
    const picker = '<h2>Your document</h2><p><input type="file" id="file-input" accept=".pdf,.htm,.html,.xhtml,.txt,.png,.jpg,.jpeg"></p>' +
      '<p class="note">SEC filings are read on this computer first: filing tags (exact), then statement tables. Anything it cannot read stays here until you choose to send it to AI, which goes through the local analysis server to Claude. Use fictional or test documents only in this demo.</p>' +
      (mine ? '<h2 style="margin-top:14px">Uploaded this session</h2>' + mine : '');
    return '<h1>Upload documents</h1><p class="sub">Workflow: upload, read, advisor verifies, dashboard updates. Sample documents below are simulated; your own files are really read.</p>' +
      '<div class="grid two"><div class="card">' + picker + '<h2 style="margin-top:14px">Sample documents (simulated)</h2>' + list + '</div><div class="card">' + banner + ask + panel + '</div></div>';
  }

  function finish(input, result) {
    const doc = Extraction.register(Analyze.buildDoc(result, input.name, App.state.portfolio));
    selected = doc.id; busy = null; pending = null; App.render();
  }
  function run(input, allowAI) {
    busy = input.name; error = null; App.render();
    Analyze.analyze(input, { allowAI: allowAI }).then(result => finish(input, result)).catch(err => {
      busy = null;
      if (err.needsAI) { pending = { input: input, reason: err.message }; error = null; selected = null; } else { pending = null; error = err.message; }
      App.render();
    });
  }
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'file-input' || !e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    pending = null; busy = file.name; error = null; App.render();
    Analyze.readFile(file).then(input => run(input, false)).catch(err => { busy = null; error = err.message; App.render(); });
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('#send-ai') && pending) { run(pending.input, true); return; }
    if (e.target.closest('#cancel-ai')) { pending = null; App.render(); return; }
    const d = e.target.closest('.doc-item');
    if (d) { selected = d.getAttribute('data-doc'); App.render(); return; }
    const g = e.target.closest('[data-goto]');
    if (g && window.TABS.some(t => t.id === g.getAttribute('data-goto'))) { App.go(g.getAttribute('data-goto')); return; }
    const a = e.target.closest('#approve');
    if (a && !a.disabled && selected) App.setPortfolio(Extraction.approve(App.state.portfolio, selected).portfolio);
  });

  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'upload', label: 'Upload', render: render });
})();
