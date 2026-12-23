import {icon} from './icons.js';
import {escapeHTML as esc, asText, serialize, highlight} from './format.js';

const $ = id => document.getElementById(id);
const PAGE_SIZE = 50;
const PREVIEW_LIMIT = 48000;

function initials(name) {
  const parts = name.trim().split(/\s+/).filter(p => !/^(Mr|Ms|Mrs|Dr|Miss|Jr|III|II|DDS|MD|PhD|Sr)\.?$/i.test(p));
  return (parts.length > 1 ? [parts[0],parts.at(-1)] : parts).map(p=>[...p][0]).join('').toUpperCase();
}

export function viewer({getState, changed, clipboard, notify, showDialog}) {
  let data = null, page = 0, dirty = false;
  const host = $('result');
  const actions = [$('copy'),$('download'),$('clear')];
  function renderTable() {
    const {rows, keys, paths} = data;
    const start = page * PAGE_SIZE;
    const pages = Math.ceil(rows.length/PAGE_SIZE);
    const headers = keys.map((k,i) => {
      const sample = rows[0][k];
      const symbol = typeof sample === 'number' ? 'hash' : typeof sample === 'boolean' ? 'binary' :
        typeof sample === 'object' ? 'braces' : paths[i].startsWith('date.') ? 'calendar-days' : 'type';
      return `<th scope="col" title="${esc(paths[i])}">${icon(symbol,15)}${esc(k)}</th>`;
    }).join('');
    const body = rows.slice(start, start + PAGE_SIZE).map((r,i)=>{
      const rowNo = start+i;
      const cells = keys.map((k,c)=>{
        const text = asText(r[k]);
        const avatar = paths[c] === 'person.fullName' && typeof r[k] === 'string'
          ? `<span class="avatar a${rowNo%6}" aria-hidden="true">${esc(initials(text))}</span>` : '';
        const preview = text.length > 150 ? text.slice(0,147)+'…' : text;
        return `<td><button class="cell" data-cell="${rowNo},${c}" title="View full value">${avatar}<bdi>${esc(preview)}</bdi></button></td>`;
      }).join('');
      return `<tr><th scope="row" class="row-no">${rowNo+1}</th>${cells}
        <td class="end-cell"><button class="icon-btn row-copy" title="Copy row" aria-label="Copy row ${rowNo+1}" data-row="${rowNo}">${icon('copy',15)}</button></td></tr>`;
    }).join('');
    host.innerHTML = `<div class="scroll-table" tabindex="0" role="region" aria-label="Table preview"><table>
      <thead><tr><th class="row-no" scope="col">#</th>${headers}<th class="end-cell" scope="col"><span class="sr">Actions</span></th></tr></thead>
      <tbody>${body}</tbody></table></div>` + (pages>1 ? `<div class="pagination">
      ${start+1}–${Math.min(rows.length,start+PAGE_SIZE)} of ${rows.length}
      <button class="icon-btn" data-step="-1" aria-label="Previous page" ${page===0?'disabled':''}>${icon('chevron-left')}</button>
      <button class="icon-btn" data-step="1" aria-label="Next page" ${page===pages-1?'disabled':''}>${icon('chevron-right')}</button></div>` : '');
  }
  function renderCode() {
    const {view,table} = getState();
    const text = serialize(data,view,table);
    const preview = text.slice(0,PREVIEW_LIMIT);
    const lines = preview.split('\n').length;
    const numbers = Array.from({length:lines},(_,i)=>i+1).join('\n');
    host.innerHTML = (text.length > PREVIEW_LIMIT ? '<div class="notice">Preview shortened. Copy or download for the full output.</div>' : '') +
      `<div class="code-view" tabindex="0"><pre class="numbers" aria-hidden="true">${numbers}</pre><pre><code>${highlight(preview,view)}</code></pre></div>`;
  }
  function render() {
    const s = getState();
    const count = data?.rows.length || 0;
    $('badge').textContent = count ? count + (count===1?' row':' rows') + (dirty?' · previous run':'') : '';
    $('badge').classList.toggle('stale',dirty);
    $('elapsed').innerHTML = count ? icon('clock-3',13) + data.ms.toFixed(1) + ' ms' : '';
    $('sqlBar').hidden = s.view !== 'sql';
    for (const btn of $('views').children) btn.setAttribute('aria-pressed',btn.dataset.view===s.view);
    actions.forEach(b=>b.disabled=!count);
    $('download').title = 'Download ' + (s.view === 'table'?'CSV':s.view.toUpperCase());
    $('copy').title = s.view === 'table'?'Copy tab-separated rows':'Copy '+s.view.toUpperCase();
    if (!count) host.innerHTML = `<div class="empty">${icon('table-2',26)}<span>Generate data to preview it here.</span></div>`;
    else if (s.view === 'table') renderTable();
    else renderCode();
  }
  host.onclick = e => {
    const btn = e.target.closest('button');
    if (!btn || !data) return;
    const {step,row,cell} = btn.dataset;
    if (step) {
      page += Number(step);
      renderTable();
      host.querySelector('.scroll-table').focus();
    }
    if (row !== undefined) {
      const obj = data.rows[Number(row)];
      clipboard(data.single ? asText(obj[data.keys[0]]) : JSON.stringify(obj,null,2),'Row copied');
    }
    if (cell) {
      const [r,c] = cell.split(',').map(Number);
      const value = data.rows[r][data.keys[c]];
      const text = typeof value === 'string' ? value : JSON.stringify(value,null,2);
      showDialog(data.keys[c] + ' · row ' + (r+1),
        `<pre class="full-value" dir="auto">${esc(text)}</pre><button class="btn" id="copyValue">${icon('copy',16)}Copy value</button>`);
      $('copyValue').onclick = () => clipboard(text,'Value copied');
    }
  };
  $('views').onclick = e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    getState().view = btn.dataset.view;
    render();
    changed();
  };
  $('tableName').oninput = e => {
    getState().table = e.target.value;
    if (data) renderCode();
    changed();
  };
  $('copy').onclick = () => {
    const s = getState();
    if (data) clipboard(serialize(data,s.view,s.table),'Output copied');
  };
  $('download').onclick = () => {
    if (!data) return;
    const s = getState();
    const ext = s.view === 'table' ? 'csv' : s.view;
    const mime = {csv:'text/csv',json:'application/json',sql:'application/sql'}[ext];
    const blob = new Blob([serialize(data,ext,s.table)],{type:mime+';charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (data.single?data.paths[0]:'dataset')+'-'+data.seed+'.'+ext;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify('Download started');
  };
  function clear() {
    data = null;
    dirty = false;
    page = 0;
    render();
  }
  $('clear').onclick = () => { clear(); notify('Output cleared'); };
  return {render, clear, changed() {
    if (data && !dirty) {
      dirty = true;
      $('badge').textContent += ' · previous run';
      $('badge').classList.add('stale');
    }
  }, show(result) {
    data = result;
    page = 0;
    dirty = false;
    render();
    $('announcement').textContent = 'Generated ' + data.rows.length + ' rows.';
  }};
}
