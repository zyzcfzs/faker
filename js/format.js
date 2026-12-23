export function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);
}

export function asText(v) {
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function delimited(v, separator) {
  if (v == null) return '';
  const s = asText(v);
  return s.includes(separator) || /["\r\n]/.test(s) ? '"' + s.replaceAll('"','""') + '"' : s;
}

const identifier = s => '"' + s.replaceAll('"','""') + '"';
function literal(v) {
  if (v == null) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return "'" + asText(v).replaceAll("'", "''") + "'";
}

export function serialize({rows, keys, single}, view, table) {
  if (view === 'json') {
    return JSON.stringify(single ? rows.map(r => r[keys[0]]) : rows, null, 2);
  }
  if (view === 'sql') {
    const target = table.trim() || 'mock_data';
    return 'INSERT INTO ' + identifier(target) + ' (' + keys.map(identifier).join(', ') + ') VALUES\n' +
      rows.map(row => '  (' + keys.map(k => literal(row[k])).join(', ') + ')').join(',\n') + ';';
  }
  const sep = view === 'table' ? '\t' : ',';
  const line = values => values.map(v => delimited(v, sep)).join(sep);
  return [line(keys), ...rows.map(r => line(keys.map(k => r[k])))].join('\r\n');
}

const tokenPatterns = {
  json: /"(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
  sql: /'(?:[^']|'')*'|"(?:[^"]|"")*"|\b(?:INSERT|INTO|VALUES|NULL|TRUE|FALSE)\b|-?\d+(?:\.\d+)?/g
};

export function highlight(text, format) {
  const regex = tokenPatterns[format];
  if (!regex) return escapeHTML(text);
  let html = '', pos = 0;
  for (const match of text.matchAll(regex)) {
    const token = match[0], end = match.index + token.length;
    const key = token[0] === '"' && (format === 'sql' || text.slice(end,end+1) === ':');
    const type = key ? 'key' : /^['"]/.test(token) ? 'string' : /^[-0-9]/.test(token) ? 'num' : 'keyword';
    html += escapeHTML(text.slice(pos, match.index)) + '<span class="tok-' + type + '">' + escapeHTML(token) + '</span>';
    pos = end;
  }
  return html + escapeHTML(text.slice(pos));
}
