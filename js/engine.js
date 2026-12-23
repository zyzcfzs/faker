// Never walk into the locale data or a module's reference back to its parent.
function properties(value) {
  const names = new Set();
  for (let p = value; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const key of Object.getOwnPropertyNames(p)) {
      if (key !== 'constructor') names.add(key);
    }
  }
  return [...names];
}

function read(obj, key) {
  try { return obj[key]; } catch { return undefined; }
}

export function discover(instance) {
  const entries = [];
  const register = (group, name, fn) => {
    const path = group + '.' + name;
    const args = Function.prototype.toString.call(fn).match(/^[^(]*\(([^)]*)\)/)?.[1];
    const names = args?.split(',').map(p => p.split('=')[0].trim()) || [];
    entries.push({ path, arity: fn.length, names });
  };
  for (const group of properties(instance)) {
    const module = read(instance, group);
    if (typeof module === 'function') register('faker', group, module);
    else if (module && typeof module === 'object') {
      for (const name of properties(module)) {
        const fn = read(module, name);
        if (typeof fn === 'function') register(group, name, fn);
      }
    }
  }
  return entries;
}

export function getLocales(lib) {
  const locales = new Map(Object.entries(lib.allFakers ?? {}));
  for (const [key, value] of Object.entries(lib)) {
    if (!key.startsWith('faker') || typeof value?.seed !== 'function') continue;
    const code = value.getMetadata?.()?.code || (key === 'faker' ? 'en' : key.slice(5));
    if (code && !locales.has(code)) locales.set(code, value);
  }
  for (const [code, def] of Object.entries(lib.allLocales ?? {})) {
    if (!locales.has(code) && lib.Faker) {
      locales.set(code, new lib.Faker({locale: [def, lib.en, lib.base].filter(Boolean)}));
    }
  }
  return locales;
}

export const REFERENCE_DATE = '2026-01-01T00:00:00.000Z';
export const MAX_ROWS = 1000;
export const MAX_COLUMNS = 50;

// Avoid JSON.stringify's Date#toJSON side effects, loss of BigInt precision,
// and failures on circular references. Keep ordinary JSON values unchanged.
export function normalize(value, parents = new Set()) {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(+value) ? 'Invalid Date' : value.toISOString();
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'function') return '[Function]';
  if (typeof value !== 'object') return typeof value === 'boolean' ? value : String(value);
  if (parents.has(value)) return '[Circular]';
  parents.add(value);
  let result;
  if (Array.isArray(value)) result = value.map(v => normalize(v, parents));
  else if (value instanceof RegExp) result = String(value);
  else result = Object.fromEntries(Object.entries(value).map(([k,v]) => [k, normalize(v, parents)]));
  parents.delete(value);
  return result;
}

export function run(lib, faker, allowed, {seed, count, columns}) {
  if (!Number.isSafeInteger(seed)) throw Error('Use a whole number for the seed.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_ROWS) throw Error('Choose 1–1,000 rows.');
  if (!columns.length || columns.length > MAX_COLUMNS) throw Error('Choose 1–50 columns.');
  faker.seed(seed);
  faker.setDefaultRefDate(new Date(REFERENCE_DATE));
  const call = (path, args) => {
    if (!allowed.has(path)) throw Error('Unknown Faker function: ' + path);
    const [group, method] = path.split('.');
    const context = group === 'faker' ? faker : faker[group];
    return context[method](...args);
  };

  // Data-only extensions for values that JSON has no literal for. Never eval code.
  function revive(value, depth = 0) {
    if (depth > 30) throw Error('Arguments are nested too deeply.');
    if (Array.isArray(value)) return value.map(v => revive(v, depth + 1));
    if (!value || typeof value !== 'object') return value;
    const keys = Object.keys(value);
    if (keys.length === 1) {
      switch (keys[0]) {
        case '$literal': return structuredClone(value.$literal);
        case '$undefined': return undefined;
        case '$bigint': return BigInt(value.$bigint);
        case '$date': return new Date(value.$date);
        case '$regex': return new RegExp(value.$regex);
        case '$faker': return () => call(value.$faker, []);
        case '$exponential': return lib.exponentialDistributor(value.$exponential);
      }
    }
    if (keys.length === 2) {
      if (Object.hasOwn(value,'$regex') && Object.hasOwn(value,'flags')) return new RegExp(value.$regex, value.flags);
      if (Object.hasOwn(value,'$faker') && Array.isArray(value.args)) {
        return () => call(value.$faker, revive(value.args, depth + 1));
      }
    }
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, revive(v, depth + 1)]));
  }

  const rows = [];
  let chars = 0;
  for (let i = 0; i < count; i++) {
    const row = Object.create(null);
    for (const col of columns) {
      try {
        // Fresh arguments give mutating helpers the same starting input for each row.
        const result = normalize(call(col.path, revive(col.args)));
        chars += JSON.stringify(result).length + col.name.length;
        if (chars > 5000000) throw Error('Output exceeds 5 million characters. Reduce the row count or argument sizes.');
        row[col.name] = result;
      } catch (err) {
        throw Error('Row ' + (i+1) + ' · ' + col.name + ' (' + col.path + ') — ' + (err.message || String(err)));
      }
    }
    rows.push(row);
  }
  return rows;
}
