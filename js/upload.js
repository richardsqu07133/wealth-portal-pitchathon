// Upload tab: simulated extraction with advisor approval.
(function () {
  let selected = null;

  function render(p) {
    const applied = id => (p.appliedDocs || []).indexOf(id) >= 0;
    const list = Extraction.DOCS.map(d => '<button class="doc-item btn ghost' + (d.id === selected ? ' selected' : '') + '" data-doc="' + d.id + '" style="display:block;width:100%;text-align:left;margin-bottom:8px">' +
      d.filename + ' <span class="note">' + d.kind + '</span>' + (applied(d.id) ? ' <span class="pill ok">applied</span>' : '') + '</button>').join('');
    const doc = Extraction.DOCS.find(d => d.id === selected);
    let panel = '<p class="msg">Pick a sample document. The portal reads it and shows what it found for you to check.</p>';
    if (doc) {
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
    return '<h1>Upload documents</h1><p class="sub">Workflow: upload, extract, advisor verifies, dashboard updates. Extraction here is a simulation; real AI extraction is a later phase.</p>' +
      '<div class="grid two"><div class="card"><h2>Sample documents</h2>' + list + '</div><div class="card">' + panel + '</div></div>';
  }

  document.addEventListener('click', function (e) {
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
