import { escapeHTML as esc } from './format.js';
import { icon } from './icons.js';
import { example, paramForm } from './params.js';
import { MAX_COLUMNS } from './engine.js';
import { upper } from './library.js';

const $ = id => document.getElementById(id);

export function builder({state, groups, methods, change, showDialog, signature, notify}) {
  const root = $('settings');
  function add(path) {
    if (state.columns.length >= MAX_COLUMNS) return notify('A dataset can have up to 50 columns.',true);
    const name = path.split('.')[1];
    let unique = name;
    for(let n = 2; state.columns.some(c=>c.name===unique); n++) unique = name+n;
    state.columns.push({name:unique,path,args:example(path)});
    change();
    render();
    const last = root.querySelector('.column-row:last-child input');
    last.focus();
    last.select();
  }

  function edit(i) {
    const col = state.columns[i];
    showDialog('Arguments for ' + col.path,`<div id="editForm"></div>
      <div id="editError" role="alert"></div><div class="dialog-actions"><button class="btn" data-close>Cancel</button>
      <button class="btn primary" id="saveArgs">Save arguments</button></div>`);
    const fail = msg => $('editError').textContent = msg;
    const form = paramForm($('editForm'),methods.get(col.path),col.args,false,
      ()=>fail(''),fail, meta => signature(meta,true));
    $('saveArgs').onclick = () => {
      try {
        col.args = form.read();
        $('dialog').close();
        render();
        change();
        root.querySelectorAll('[data-act="edit"]')[i]?.focus();
      } catch (err) { fail(err.message); }
    };
  }

  function render() {
    const columns = state.columns;
    const options = [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([group,paths])=>
      `<optgroup label="${upper(group)}">${[...paths].sort().map(p=>`<option value="${p}">${p}</option>`).join('')}</optgroup>`).join('');
    root.innerHTML = `<div class="form-content schema">
      <div class="config-head"><h2 id="settingsHeading">${icon('columns-3')}Columns <span class="muted">${columns.length}</span></h2>
        <button class="btn small" id="addCol">${icon('plus',15)}Add column</button></div>
      <div class="column-labels"><span>Column name</span><span>Faker function</span><span>Arguments</span></div>
      <div class="column-list">${columns.map((c,i)=>`<div class="column-row" data-idx="${i}">
        <input type="text" maxlength="64" placeholder="Column name" aria-label="Column ${i+1} name" value="${esc(c.name)}" spellcheck="false">
        <div class="select-wrap"><select aria-label="Column ${i+1} function">${options}</select>${icon('chevron-down',15)}</div>
        <button data-act="edit" class="btn edit-args ${c.args.length?'has-args':''}" aria-label="Edit arguments for column ${i+1}" title="${esc(JSON.stringify(c.args))}">${icon('braces',15)}${c.args.length ? 'Edit ('+c.args.length+')' : 'Edit'}</button>
        <div class="move">
          <button data-act="up" class="icon-btn" title="Move up" aria-label="Move column ${i+1} up" ${i===0?'disabled':''}>${icon('arrow-up',15)}</button>
          <button data-act="down" class="icon-btn" title="Move down" aria-label="Move column ${i+1} down" ${i===columns.length-1?'disabled':''}>${icon('arrow-down',15)}</button>
          <button data-act="delete" class="icon-btn danger" title="Remove column" aria-label="Remove column ${i+1}" ${columns.length===1?'disabled':''}>${icon('trash-2',15)}</button>
        </div></div>`).join('')}</div></div>`;
    root.querySelectorAll('.column-row').forEach((row,i)=>{
      row.querySelector('input').oninput = e => {
        columns[i].name = e.target.value;
        change();
      };
      const select = row.querySelector('select');
      select.value = columns[i].path;
      select.onchange = () => {
        columns[i].path = select.value;
        columns[i].args = example(select.value);
        change();
        render();
        root.querySelectorAll('.column-row select')[i].focus();
      };
      row.onclick = e => {
        const act = e.target.closest('button')?.dataset.act;
        if (!act) return;
        if (act === 'edit') return edit(i);
        const next = i + (act==='up'?-1:1);
        if (act === 'delete') columns.splice(i,1);
        else [columns[i],columns[next]] = [columns[next],columns[i]];
        change();
        render();
        root.querySelectorAll('.column-row input')[Math.min(act==='delete'?i:next,columns.length-1)].focus();
      };
    });
    $('addCol').onclick = () => add(state.path);
  }
  render();
  return {add};
}
