import { metadata } from './metadata.js';
import { escapeHTML as esc } from './format.js';
import { icon } from './icons.js';

// Small, runnable starting values for methods with mandatory arguments.
const choices = ['red', 'green', 'blue'];
const range = {from:'2025-01-01', to:'2025-12-31'};
const examples = {
  'date.between':[range], 'date.betweens':[range],
  'helpers.shuffle':[choices], 'helpers.uniqueArray':[choices, 2],
  'helpers.fromRegExp':['[A-Z]{3}[0-9]{2}'],
  'helpers.mustache':['Hello, {{name}}!', {name:'Alex'}],
  'helpers.maybe':[{$faker:'person.firstName'}],
  'helpers.multiple':[{$faker:'person.firstName'}, {count:3}],
  'helpers.objectKey':[{a:1,b:2}], 'helpers.objectValue':[{a:1,b:2}],
  'helpers.objectEntry':[{a:1,b:2}], 'helpers.enumValue':[{LOW:1,HIGH:2}],
  'helpers.arrayElement':[choices], 'helpers.arrayElements':[choices],
  'helpers.weightedArrayElement':[[{weight:2,value:'red'},{weight:1,value:'blue'}]],
  'helpers.rangeToNumber':[{min:1,max:10}],
  'helpers.fake':['{{person.firstName}} {{person.lastName}}'],
  'string.fromCharacters':['ABC123',8],
  'faker.seed':[1234], 'faker.setDefaultRefDate':['2026-01-01T00:00:00Z']
};
export const example = path => structuredClone(examples[path] ?? []);

export function getMeta(method) {
  if (metadata[method.path]) return metadata[method.path];
  const params = Array.from({length:Math.max(method.arity,method.names.length)}, (_,i) => ({
    name: method.names[i] || 'arg' + (i+1), optional:i >= method.arity, type:'JSON'
  }));
  return {params, returns:['unknown'], signatures:[method.path + '(' + params.map(p=>p.name).join(', ') + ')']};
}

function kind(f) {
  if (f.values || f.type === 'boolean') return 'select';
  if (f.type === 'number') return 'number';
  if (f.type === 'RegExp') return 'regex';
  if (f.type.startsWith('string') || f.type.includes('Date') || f.name === 'exclude') return 'text';
  if (f.type.startsWith('bigint')) return 'bigint';
  if (f.type === 'NumberOrRange' || f.type.startsWith('number | {')) return 'range';
  if (['interfaceSchema','interfaceType'].includes(f.name)) return 'text';
  return 'json';
}

function fieldHTML(f, val, idx) {
  const type = kind(f);
  const values = f.values || [true,false];
  let hint = f.default?.replace(/^['"]|['"]$/g,'');
  if (!hint || hint.includes('faker.') || hint.length > 27) hint = '';
  if (f.type.includes('Date')) hint = f.optional ? '2026-01-01 (UTC)' : 'YYYY-MM-DD';
  if (f.name === 'provider') hint = 'example.com';
  if (type === 'json') hint = f.type === 'Distributor' ? '{"$exponential":{}}' : 'JSON value';
  if (type === 'range' && !hint) hint = 'Number or {"min":1,"max":5}';
  if (type === 'regex') hint = '[a-zA-Z]';
  const attrs = `data-index="${idx}" aria-label="${esc(f.name)}" ${!f.optional ? 'required' : ''}`;
  let control = '';
  if (type === 'select') {
    control = `<span class="select-wrap"><select ${attrs}>
      <option value="">${f.name === 'sex' ? 'Any' : f.optional ? 'Default' + (hint ? ' ('+esc(hint)+')' : '') : 'Select…'}</option>
      ${values.map(v=>`<option value="${esc(JSON.stringify(v))}" ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('')}
    </select>${icon('chevron-down',16)}</span>`;
  } else {
    const value = val === undefined ? '' : type === 'regex' ? val?.$regex ?? '' : ['json','range'].includes(type) ? JSON.stringify(val) : String(val);
    control = `<input ${attrs} type="${type === 'number' ? 'number' : 'text'}" ${type === 'number' ? 'step="any"' : ''}
      value="${esc(value)}" placeholder="${esc(hint || (f.optional ? 'Random' : 'Required'))}" spellcheck="false" autocomplete="off">`;
  }
  return `<label class="field" title="${esc(f.type)}">
    <span class="field-title"><span>${esc(f.name)}${f.optional?'':'<b> *</b>'}</span>${f.optional?'<small>optional</small>':''}</span>
    ${control}</label>`;
}

function fieldValue(f, input, strict) {
  const text = input.value;
  if (input.validity.badInput) throw Error(f.name + ' needs a number.');
  if (text === '') {
    if (strict && !f.optional) throw Error('Enter a value for ' + f.name + '.');
    return undefined;
  }
  switch (kind(f)) {
    case 'number': return input.valueAsNumber;
    case 'bigint':
      if (!/^-?\d+$/.test(text)) throw Error(f.name + ' needs an integer.');
      return text;
    case 'regex': return {$regex:text};
    case 'text': return text;
    default:
      try { return JSON.parse(text); }
      catch { throw Error('Enter valid JSON for ' + f.name + '.'); }
  }
}

export function parseArgs(text) {
  let args;
  try { args = JSON.parse(text); }
  catch (e) { throw Error('Invalid JSON arguments. ' + e.message); }
  if (!Array.isArray(args)) throw Error('Use an array of positional arguments, such as [{"min":1,"max":9}].');
  return args;
}

export function paramForm(container, method, initial, raw, changed, onError, onSignature) {
  const meta = getMeta(method);
  const flat = meta.params.flatMap(p => p.fields || [p]);
  let rawMode = raw;
  function read(strict = true) {
    if (rawMode) return parseArgs(container.querySelector('textarea').value);
    const inputs = [...container.querySelectorAll('[data-index]')];
    let idx = 0;
    const args = meta.params.map(param => {
      if (!param.fields) return fieldValue(param,inputs[idx++],strict);
      const obj = {};
      for (const f of param.fields) {
        const value = fieldValue(f,inputs[idx++],strict);
        if (value !== undefined) obj[f.name] = value;
      }
      return Object.keys(obj).length || !param.optional ? obj : undefined;
    });
    while (args.length && args.at(-1) === undefined) args.pop();
    return args.map(a => a === undefined ? {$undefined:true} : a);
  }
  function draw(args) {
    const values = meta.params.flatMap((p,i) => p.fields ? p.fields.map(f => args[i]?.[f.name]) : [args[i]]);
    let content;
    if (rawMode) {
      content = `<label class="raw"><span>Positional arguments <small>JSON array</small></span>
        <textarea spellcheck="false" aria-label="Raw JSON arguments" rows="4">${esc(JSON.stringify(args,null,2))}</textarea></label>
        <p class="raw-help">Use [] for no arguments. A callback can be written as <code>{"$faker":"person.firstName"}</code>.</p>`;
    } else if (flat.length) {
      content = `<div class="fields ${flat.length === 4 && flat[3].name.length > 16 ? 'wide-last' : ''}" style="--cols:${Math.min(flat.length,flat.length===4?4:3)}">
        ${flat.map((f,i) => fieldHTML(f,values[i],i)).join('')}</div>`;
    } else content = '<p class="no-args">This function takes no arguments.</p>';

    container.innerHTML = `<div class="form-content">
      <div class="config-head">
        <h2 id="${container.id === 'settings'?'settingsHeading':'paramHeading'}">${icon('sliders-horizontal',18)}Parameters</h2>
        <button class="icon-btn signature" title="View function signature" aria-label="View function signature">${icon('code-xml',17)}</button>
        <button class="toggle" role="switch" aria-checked="${rawMode}">Raw JSON args <span></span></button>
      </div>${content}</div>`;
    container.querySelector('.signature').onclick = () => onSignature(meta);
    container.querySelector('.toggle').onclick = () => {
      let args;
      try { args = read(false); }
      catch (err) { onError(err.message); return; }
      rawMode = !rawMode;
      try {
        draw(args);
        if (!rawMode && !equivalent(read(false),args)) throw Error('Unrepresentable argument');
        changed(true);
      } catch {
        rawMode = true;
        draw(args);
        onError('This overload uses raw JSON. Edit the array directly, or replace it with [] to return to the form.');
      }
      container.querySelector('.toggle').focus();
    };
    container.oninput = () => changed();
  }
  try {
    draw(initial);
    if (!rawMode && !equivalent(read(false),initial)) { rawMode = true; draw(initial); }
  } catch { rawMode = true; draw(initial); }
  return {read, get raw() { return rawMode; }};
}

function equivalent(a,b) {
  const sorted = v => !v || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(sorted) :
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])]));
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}
