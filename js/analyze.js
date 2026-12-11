// Document analysis. SEC filings with inline XBRL tags are read in the browser (exact, offline).
// Everything else is sent to the local analysis server, which asks Claude. The advisor approves either way.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ixbrl.js'), require('./doctypes.js'), require('./statements.js'));
  else root.Analyze = factory(root.Ixbrl, root.DocTypes, root.Statements);
})(typeof self !== 'undefined' ? self : this, function (Ixbrl, DocTypes, Statements) {
  const DEFAULT_URL = 'http://127.0.0.1:8787/analyze';
  const MAX_BYTES = 10 * 1024 * 1024;
  const NO_SERVER = 'The analysis server is not running. Start it with "node server/analyze.js" (it needs an ANTHROPIC_API_KEY), or upload an SEC filing (.htm) which is read offline without a server.';

  // input: { name, mime, text } or { name, mime, base64 }. Resolves to { source, type, summary, fields }.
  // Local readers always go first (filing tags, then statement tables). The file is only sent to the AI when
  // opts.allowAI is true, so the caller has to ask the advisor first. Otherwise the error has needsAI set.
  async function analyze(input, opts) {
    opts = opts || {};
    let reason = '';
    if (input.text && Ixbrl.detect(input.text)) {
      const r = Ixbrl.summary(input.text);
      return { source: 'tags', type: 'sec_filing', summary: r.summary, fields: r.fields };
    }
    if (input.text) {
      const s = Statements.summary(input.text);
      if (s && s.fields.length) return { source: 'text', type: 'sec_filing', summary: s.summary, fields: s.fields };
      if (s) reason = s.reason;
    }
    if (!opts.allowAI) {
      const e = new Error(reason ? 'This looks like a filing, but ' + reason.charAt(0).toLowerCase() + reason.slice(1) : 'This document cannot be read without AI.');
      e.needsAI = true; throw e;
    }
    const doFetch = opts.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!doFetch) throw new Error(NO_SERVER);
    let res;
    try {
      res = await doFetch(opts.url || (typeof window !== 'undefined' && window.ANALYZE_URL) || DEFAULT_URL, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: input.name, mime: input.mime, text: input.text, base64: input.base64 })
      });
    } catch (e) { throw new Error(NO_SERVER); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'The analysis server returned an error (' + res.status + ').');
    return { source: 'ai', type: data.type, summary: data.summary || '', fields: data.fields || [] };
  }

  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

  // Turns a result into a document the Upload tab can show and approve. Anything doubtful blocks approval.
  function buildDoc(result, filename, portfolio) {
    const t = DocTypes.TYPES[result.type];
    const base = { filename: filename, uploaded: true, source: result.source, summary: result.summary, type: result.type, evidence: [], fields: {}, changes: [], problems: [] };
    if (!t) {
      base.id = 'up-' + hash(filename + '|unknown');
      base.kind = 'Not recognized';
      base.problems = ['I could not tell what kind of document this is, so nothing can be applied.'];
      base.apply = function () { return null; };
      return base;
    }
    const n = DocTypes.normalize(result.type, result.fields);
    base.kind = t.label; base.evidence = n.evidence; base.problems = n.problems.slice();
    t.fields.forEach(d => { if (d.key in n.values) base.fields[d.label] = DocTypes.display(d, n.values[d.key]); });
    base.id = 'up-' + hash(filename + '|' + result.type + '|' + JSON.stringify(n.values));
    if (!n.problems.length) {
      const pl = DocTypes.plan(result.type, n.values, portfolio);
      base.problems = base.problems.concat(pl.problems); base.changes = pl.changes;
    }
    base.apply = function (p) { return DocTypes.apply(result.type, n.values, p); };
    return base;
  }

  // Browser only: reads a File into { name, mime, text } or { name, mime, base64 }.
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (file.size > MAX_BYTES) return reject(new Error('The file is too large (limit 10 MB).'));
      const isText = /\.(html?|xhtml|xml|txt|csv|md)$/i.test(file.name) || /^text\//.test(file.type);
      const mime = /\.html?$|\.xhtml$/i.test(file.name) ? 'text/html' : /\.xml$/i.test(file.name) ? 'application/xml' : isText ? 'text/plain' : (file.type || 'application/octet-stream');
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('The file could not be read.'));
      if (isText) { fr.onload = () => resolve({ name: file.name, mime: mime, text: String(fr.result) }); fr.readAsText(file); }
      else { fr.onload = () => resolve({ name: file.name, mime: mime, base64: String(fr.result).split(',')[1] || '' }); fr.readAsDataURL(file); }
    });
  }

  return { analyze: analyze, buildDoc: buildDoc, readFile: readFile, NO_SERVER: NO_SERVER };
});
