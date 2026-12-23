import { icon } from './icons.js';
import { escapeHTML as esc } from './format.js';
import { counts, restore, encode } from './state.js';
import { example, getMeta, paramForm } from './params.js';
import { library, moduleIcon } from './library.js';
import { viewer } from './output.js';
import { builder } from './builder.js';

const $ = id => document.getElementById(id);
const $$ = selector => [...document.querySelectorAll(selector)];
const isApple = /Mac|iPad|iPhone/.test(navigator.platform);
const mobile = matchMedia('(max-width: 820px)');
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
let state, methods, languages, side, form, schema, worker, request;
let ready = false, serial = 0, toastTimer, saveTimer, engineTimer;

for (const el of $$('[data-icon]')) el.innerHTML = icon(el.dataset.icon,el.dataset.size || 18);
$('shortcut').innerHTML = (isApple ? '⌘' : 'Ctrl') + icon('corner-down-left',12);
$('counts').innerHTML = counts.map(n=>`<button data-count="${n}">${n}</button>`).join('');

function notify(msg, failed = false) {
  const toast = $('toast');
  clearTimeout(toastTimer);
  toast.innerHTML = icon(failed?'circle-alert':'circle-check',17) + esc(msg);
  toast.hidden = false;
  toastTimer = setTimeout(()=>toast.hidden=true,2600);
}

function error(msg = '') {
  $('error').hidden = !msg;
  $('error').innerHTML = msg ? icon('circle-alert') + `<span>${esc(msg)}</span>` : '';
}

async function clipboard(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    notify(msg);
  } catch {
    const box = document.createElement('textarea');
    box.className = 'clipboard';
    box.value = text;
    ($('dialog').open ? $('dialog') : document.body).append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    box.remove();
    if (ok) notify(msg);
    else {
      showDialog('Copy manually','<textarea class="manual" aria-label="Text to copy" readonly></textarea>');
      $('dialog').querySelector('textarea').value = text;
      $('dialog').querySelector('textarea').select();
    }
  }
}

function showDialog(title, html) {
  const dialog = $('dialog');
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialogTitle">${esc(title)}</h2>
    <button class="icon-btn" aria-label="Close" data-close>${icon('x')}</button></div><div class="dialog-body">${html}</div>`;
  if (!dialog.open) dialog.showModal();
}
$('dialog').onclick = e => {
  if (e.target.closest('[data-close]') || e.target === $('dialog')) $('dialog').close();
};

function signature(meta, inline = false) {
  const html = meta.signatures.map(s=>`<pre class="signature-text">${esc(s)}</pre>`).join('') +
    '<p>Optional arguments are marked with ?. Use Raw JSON args for alternative signatures.</p>';
  if (inline) {
    const el = $('editError');
    if (el.querySelector('pre')) el.innerHTML = '';
    else el.innerHTML = html;
  } else showDialog('Function signature',html);
}

function syncTheme() {
  const current = document.documentElement.dataset.theme || (themeMedia.matches?'dark':'light');
  document.documentElement.dataset.themeActive = current;
  $('theme').title = 'Switch to ' + (current === 'dark'?'light':'dark') + ' mode';
  $('theme').innerHTML = icon(current === 'dark'?'sun':'moon',19);
}
$('theme').onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.themeActive === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('fs.theme',root.dataset.theme); } catch {}
  syncTheme();
};
themeMedia.onchange = syncTheme;
syncTheme();

function drawer(open) {
  document.body.classList.toggle('drawer-open',open);
  $('scrim').hidden = !open;
  $('sidebar').inert = !open && mobile.matches;
  $('workspace').inert = open;
  document.querySelector('.topbar').inert = open;
  if (open) $('search').focus();
}
$('menu').onclick = () => drawer(true);
$('closeDrawer').onclick = $('scrim').onclick = () => {drawer(false);$('menu').focus();};
mobile.onchange = () => drawer(false);
drawer(false);
$('collapse').onclick = () => {
  const off = document.body.classList.toggle('collapsed');
  $('collapse').setAttribute('aria-label',off?'Expand sidebar':'Collapse sidebar');
};
$('skip').onclick = e => {e.preventDefault();$('workspace').focus();};

$('shortcuts').onclick = () => showDialog('Keyboard shortcuts',
  [['/','Search functions'],['↑ ↓','Move through results'],['Enter','Select a function'],[isApple?'⌘ ↵':'Ctrl ↵','Generate data'],['Esc','Clear search or close'],['?','Show shortcuts']]
    .map(([key,action])=>`<div class="key-row">${action}<kbd>${key}</kbd></div>`).join(''));
document.addEventListener('keydown', e => {
  if ($('dialog').open) return;
  if (e.key === 'Escape' && mobile.matches && !$('scrim').hidden) return $('closeDrawer').click();
  if (!state) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('generate').click(); return; }
  if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    if (mobile.matches) drawer(true);
    else {
      document.body.classList.remove('collapsed');
      $('collapse').setAttribute('aria-label','Collapse sidebar');
    }
    $('search').focus();
    $('search').select();
  } else if (e.key === '?') $('shortcuts').click();
});

function syncURL(force = false) {
  clearTimeout(saveTimer);
  try {
    if (state.mode === 'function' && form) {
      state.args = form.read(force);
      state.raw = form.raw;
    }
    if (!/^-?\d{1,15}$/.test(state.seed)) throw Error('Enter a whole number up to 15 digits for the seed.');
    const hash = encode(state);
    if (hash.length > 64000) throw Error('Configuration is too long for a link. Shorten your arguments.');
    if (location.hash !== hash) history.replaceState(null,'',location.pathname + location.search + hash);
    return true;
  } catch (err) {
    if (force) error(err.message);
    return false;
  }
}
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>syncURL(),140);
}
const output = viewer({getState:()=>state, changed:saveSoon, clipboard, notify, showDialog});

function changed(onlyMode = false) {
  error();
  if (onlyMode === true) return saveSoon();
  output.changed();
  if (request) request.stale = true;
  saveSoon();
}
$('share').onclick = () => {
  if (syncURL(true)) clipboard(location.href,'Configuration link copied');
};
$('locale').onchange = () => {
  state.locale = $('locale').value;
  $('localeText').textContent = languageName(state.locale);
  $('language').dataset.code = state.locale;
  changed();
  generate();
};
$('seed').oninput = e => {state.seed = e.target.value;changed();};
$('seed').onkeydown = e => {if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) generate();};
$('shuffle').onclick = () => {
  let next;
  do { next = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000); } while (next === state.seed);
  $('seed').value = state.seed = next;
  changed();
  generate();
};
$('counts').onclick = e => {
  if (!e.target.dataset.count) return;
  state.count = Number(e.target.dataset.count);
  drawCount();
  changed();
};
function drawCount() {
  for (const btn of $('counts').children) btn.setAttribute('aria-pressed',Number(btn.dataset.count) === state.count);
  $('bulkWarning').hidden = state.count < 1000;
}

function languageName(code) {
  return languages.get(code) + ' (' + code + ')';
}
function updateFavorite() {
  if (!$('favorite')) return;
  const starred = side.favorites.has(state.path);
  const btn = $('favorite');
  btn.classList.toggle('starred',starred);
  btn.setAttribute('aria-pressed',starred);
  btn.title = starred?'Remove from favorites':'Add to favorites';
  btn.setAttribute('aria-label',btn.title);
}

function header() {
  const dataset = state.mode === 'dataset';
  const [group,name] = state.path.split('.');
  const lead = group === 'faker'?'faker.':'faker.' + group + '.';
  const meta = getMeta(methods.get(state.path));
  const hint = meta.params.map(p=>p.name+(p.optional?'?':'')).join(', ');
  const title = dataset ? 'Dataset Builder' : `<span class="fn-prefix">${lead}</span><wbr><span class="method-name">${name}</span><span class="parens">()</span>`;
  const info = dataset ? 'Pick a function for each column or add one from the sidebar.' :
    `<button id="signatureLink" title="View full signature">${esc(name)}(${esc(hint)})<span class="return-arrow">→</span><span class="return-type">${esc(meta.returns.at(-1))}</span></button>`;
  const docs = group==='faker' && name !== 'getMetadata' ? 'simpleFaker' : group;
  $('functionHeader').innerHTML = `<div class="module-tile">${icon(dataset?'table-2':moduleIcon(group),26)}</div>
    <div class="headline"><div class="heading-line"><h1 class="${dataset?'':'mono'}">${title}</h1>
    ${dataset?'':`<button class="icon-btn" id="favorite">${icon('star',20)}</button>`}</div>
    <div class="subtitle">${info}</div></div>
    <a class="docs" aria-label="View docs" target="_blank" rel="noopener noreferrer" href="https://fakerjs.dev/api/${dataset?'':docs+'.html#'+name.toLowerCase()}">${icon('book-open',16)}<span>View docs</span>${icon('arrow-up-right',15)}</a>`;
  if (!dataset) {
    $('favorite').onclick = () => side.star(state.path);
    $('signatureLink').onclick = () => signature(meta);
    updateFavorite();
  }
  document.title = (dataset?'Dataset Builder':lead+name) + ' · Faker Studio';
}

function select(path) {
  if (mobile.matches) drawer(false);
  if (state.mode === 'dataset') {
    side.render();
    schema.add(path);
    return;
  }
  side.remember([path]);
  state.path = path;
  state.args = example(path);
  state.raw = false;
  draw(true);
  $('workspace').focus({preventScroll:true});
}

$('modes').onclick = e => {
  const mode = e.target.closest('button')?.dataset.mode;
  if (!state || !mode || state.mode === mode) return;
  if (state.mode === 'function') {
    try { state.args = form.read(false); state.raw = form.raw; }
    catch (err) { error(err.message); return; }
  }
  state.mode = mode;
  draw(true);
};

function draw(auto) {
  error();
  const dataset = state.mode === 'dataset';
  for (const btn of $('modes').children) {
    if (btn.dataset.mode===state.mode) btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  }
  $('settings').oninput = null;
  form = schema = null;
  header();
  if (dataset) schema = builder({state,groups:side.groups,methods,change:changed,showDialog,signature,notify});
  else form = paramForm($('settings'), methods.get(state.path), state.args, state.raw, changed, error, signature);
  $('locale').value = state.locale;
  $('localeText').textContent = languageName(state.locale);
  $('language').dataset.code = state.locale;
  $('seed').value = state.seed;
  $('tableName').value = state.table;
  drawCount();
  side.setActive(state.path,dataset);
  $('workspace').scrollTop = 0;
  output.clear();
  if (request) request.discard = true;
  syncURL();
  if (auto) generate(true);
}

function config() {
  if (!/^-?\d{1,15}$/.test(state.seed)) throw Error('Enter a whole number up to 15 digits for the seed.');
  const single = state.mode === 'function';
  const columns = single ? [{name:state.path.split('.')[1],path:state.path,args:form.read()}] :
    state.columns.map(c=>({...c,name:c.name.trim()}));
  const keys = columns.map(c=>c.name);
  if (keys.some(k=>!k || /[\u0000-\u001F]/.test(k))) throw Error('Every column needs a name without control characters.');
  if (new Set(keys).size !== keys.length) throw Error('Use a different name for each column.');
  return {columns,seed:Number(state.seed),locale:state.locale,count:state.count,single};
}

function busy(value) {
  $('generate').disabled = value || !ready;
  $('generate').classList.toggle('busy',value);
  $('generate').setAttribute('aria-busy',value);
}

function generate(automatic = false) {
  if (!ready) return;
  error();
  try {
    const job = config();
    syncURL();
    request = { ...job, id:++serial, automatic };
    busy(true);
    worker.postMessage(request);
    clearTimeout(engineTimer);
    engineTimer = setTimeout(() => {
      error('Generation stopped after 8 seconds. Check argument sizes or use fewer rows, then try again.');
      restart(true);
    },8000);
  } catch (err) { error(err.message); }
}
$('generate').onclick = () => generate();

function loadState() {
  let warning;
  try { state = restore(methods,languages,location.hash.slice(1) || location.search.slice(1)); }
  catch (err) {
    state = restore(methods,languages,'');
    warning = 'This link could not be restored. ' + err.message + ' Loaded the default example.';
  }
  // Do not execute arbitrary arguments supplied by a shared link on page load.
  const defaults = state.mode==='function' && JSON.stringify(state.args) === JSON.stringify(example(state.path));
  const safeSchema = state.mode==='dataset' && state.columns.every(c=>JSON.stringify(c.args)===JSON.stringify(example(c.path)));
  draw(defaults || safeSchema);
  if (warning) error(warning);
  else if (!defaults && !safeSchema) notify('Link restored. Review arguments and choose Generate.');
}
window.onhashchange = () => { if (ready) loadState(); };

function fatal(message) {
  ready = false;
  request = null;
  clearTimeout(engineTimer);
  worker?.terminate();
  busy(false);
  $('loading').hidden = true;
  $('connection').innerHTML = `<div class="banner failure">${icon('triangle-alert')}<span>Faker.js could not start. Check the local vendor files, your connection and browser permissions. ${esc(message)}</span><button class="btn small" id="retry">Retry</button></div>`;
  $('retry').onclick = () => restart();
}

function onMessage({data}) {
  if (data.type === 'fatal') return fatal(data.message);
  if (data.type === 'ready') {
    clearTimeout(engineTimer);
    ready = true;
    busy(false);
    $('loading').hidden = true;
    $('app').hidden = false;
    $('connection').innerHTML = data.fallback && !data.recovered ? `<div class="banner">${icon('info',16)}<span>CDN slow or unavailable. Using bundled Faker.js v10.6.0.</span><button class="icon-btn" aria-label="Dismiss notice">${icon('x',16)}</button></div>` : '';
    $('version').classList.add('online');
    if (data.fallback) $('connection').querySelector('button').onclick = () => $('connection').replaceChildren();
    if (state) return;
    methods = new Map(data.methods.map(m=>[m.path,m]));
    languages = new Map(data.languages.map(l=>[l.code,l.title]));
    side = library(methods,select,(_path,added) => {
      updateFavorite();
      notify(added?'Added to favorites':'Removed from favorites');
    });
    $('locale').innerHTML = [...languages.keys()].sort((a,b)=>languageName(a).localeCompare(languageName(b))).map(code =>
      `<option value="${esc(code)}">${esc(languageName(code))}</option>`).join('');
    $('locale').disabled = $('share').disabled = false;
    loadState();
  } else if (data.id === request?.id) {
    clearTimeout(engineTimer);
    const job = request;
    request = null;
    busy(false);
    if (job.discard) return;
    if (data.type==='error') return error(data.message);
    const paths = job.columns.map(c=>c.path);
    output.show({...data,keys:job.columns.map(c=>c.name),paths,single:job.single,seed:job.seed});
    if (job.stale) output.changed();
    if (!job.automatic) {
      side.remember(paths);
      notify('Generated ' + data.rows.length + (data.rows.length===1?' row':' rows'));
    }
  }
}

function restart(local = false) {
  clearTimeout(engineTimer);
  worker?.terminate();
  ready = false;
  request = null;
  busy(false);
  $('loading').hidden = false;
  $('connection').replaceChildren();
  try {
    const url = new URL('./worker.js',import.meta.url);
    if (local) url.searchParams.set('local','1');
    worker = new Worker(url, { type:'module' });
    worker.onmessage = onMessage;
    worker.onerror = e => fatal(e.message || 'Module workers are unavailable.');
    engineTimer = setTimeout(()=>fatal('Loading timed out.'),20000);
  } catch (err) { fatal(err.message); }
}
restart();
