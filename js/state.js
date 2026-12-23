import {example} from './params.js';
import {MAX_COLUMNS, MAX_ROWS} from './engine.js';

export const counts = [1, 10, 50, 100, MAX_ROWS];
export const formats = ['table','json','csv','sql'];
export const defaultPath = 'person.fullName';
export const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem('fs.' + key)) ?? fallback; }
    catch { return fallback; }
  },
  put(key, value) {
    try { localStorage.setItem('fs.' + key, JSON.stringify(value)); } catch {}
  }
};

export const initialColumns = () => [
  {name:'id',path:'string.uuid',args:[]},
  {name:'fullName',path:'person.fullName',args:[]},
  {name:'email',path:'internet.email',args:[]},
  {name:'city',path:'location.city',args:[]},
  {name:'createdAt',path:'date.past',args:[{years:2}]}
];

export function restore(methods, languages, source) {
  const q = new URLSearchParams(source);
  const path = q.get('fn') || defaultPath;
  const locale = q.get('locale') || 'en';
  const seed = q.get('seed') ?? '1234';
  const count = Number(q.get('count') ?? 10);
  const view = q.get('view') || 'table';
  const args = q.has('args') ? JSON.parse(q.get('args')) : example(path);
  const columns = q.has('columns') ? JSON.parse(q.get('columns')) : initialColumns();
  if (!methods.has(path) || !languages.has(locale) || !counts.includes(count) || !formats.includes(view)
    || !Array.isArray(args) || !/^-?\d{1,15}$/.test(seed)) throw Error('Unknown function, locale, seed, count, format or arguments.');
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_COLUMNS ||
    !columns.every(c => c && typeof c.name === 'string' && c.name.length <= 64 && methods.has(c.path) && Array.isArray(c.args))) {
    throw Error('Invalid dataset configuration.');
  }
  return { path, locale, seed, count, view, args, raw:q.get('raw') === '1', columns,
    mode:q.get('mode') === 'dataset' ? 'dataset':'function', table:(q.get('table') || 'mock_data').slice(0,64) };
}

export function encode(s) {
  const params = new URLSearchParams({locale:s.locale,seed:s.seed,count:s.count,view:s.view});
  if (s.mode === 'dataset') {
    params.set('mode','dataset');
    params.set('columns',JSON.stringify(s.columns));
  } else {
    params.set('fn',s.path);
    params.set('args',JSON.stringify(s.args));
    if (s.raw) params.set('raw','1');
  }
  if (s.table !== 'mock_data') params.set('table',s.table);
  return '#' + params.toString();
}
