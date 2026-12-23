// Optional maintenance checks. No npm install or browser setup required.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../vendor/faker/index.js';
import {discover, getLocales, normalize, run, REFERENCE_DATE} from '../js/engine.js';
import {example} from '../js/params.js';
import {metadata} from '../js/metadata.js';
import {encode, restore, initialColumns} from '../js/state.js';
import {serialize, highlight} from '../js/format.js';

const methods = new Map(discover(lib.faker).map(m=>[m.path,m]));
const locales = getLocales(lib);
const allowed = new Set(methods.keys());
function generate(columns, count=3, locale='en') {
  return run(lib,locales.get(locale),allowed,{columns,count,seed:1234});
}
function invoke(path,args=example(path),count=3,locale='en') {
  return generate([{path,name:'value',args}],count,locale).map(r=>r.value);
}

test('runtime discovery is independent of parameter hints and includes inherited methods', () => {
  class NewModule { custom(str, n) { return str.repeat(n); } }
  const module = new NewModule();
  module.more = () => true;
  const instance = {demo:module, seed() {}};
  const found = discover(instance);
  assert.deepEqual(found.map(m=>m.path).sort(),['demo.custom','demo.more','faker.seed']);
  assert.equal(found.find(m=>m.path==='demo.custom').arity,2);
  for (const path of methods.keys()) assert.ok(metadata[path],path);
  assert.equal(methods.size,266);
  assert.equal(locales.size,77);
});

test('every discovered method has a runnable and repeatable example', () => {
  for (const path of methods.keys()) {
    assert.deepEqual(invoke(path),invoke(path),path);
  }
});

test('locales, callbacks, int overloads, BigInt and relative dates', () => {
  for (const code of ['en','de','ja','es','fr','pt_BR','zh_CN']) {
    const rows = invoke('person.fullName',[],5,code);
    assert.deepEqual(rows,invoke('person.fullName',[],5,code));
    assert.ok(rows.every(row=>row.length));
  }
  assert.ok(invoke('number.int',[4]).every(v=>v<=4));
  const limit = '123456789012345678901234567890';
  assert.equal(invoke('number.bigInt',[{min:{$bigint:limit},max:limit}])[0],limit);
  assert.deepEqual(invoke('helpers.multiple',[{$faker:'number.int',args:[{min:4,max:4}]},{count:3}],1),[[4,4,4]]);
  assert.equal(invoke('faker.defaultRefDate')[0],REFERENCE_DATE);
  assert.ok(invoke('date.past').every(v=>v<REFERENCE_DATE && v.endsWith('Z')));
});

test('schema and link round trips preserve generation order, limits, and options', () => {
  const conf = restore(methods,locales,'mode=dataset&count=1000&seed=0&view=sql&table=users');
  const restored = restore(methods,locales,encode(conf).slice(1));
  assert.deepEqual(restored,conf);
  assert.deepEqual(generate(restored.columns,1000),generate(initialColumns(),1000));
  assert.throws(()=>generate(initialColumns(),1001),/1,000/);
  assert.throws(()=>invoke('person.constructor'),/Unknown/);
  assert.throws(()=>invoke('number.int',[{min:10,max:4}]),/Row 1/);
  assert.throws(()=>restore(methods,locales,'count=100000'));
  assert.throws(()=>restore(methods,locales,'fn=missing.fn'));
});

test('safe text rendering and common export edge cases', () => {
  const cyclic = {a:42n, b:undefined, c:new Date('2022-03-04T12:34:56Z')};
  cyclic.self = cyclic;
  assert.deepEqual(normalize(cyclic), {a:'42',b:null,c:'2022-03-04T12:34:56.000Z',self:'[Circular]'});
  const rows = [{value:"O'Neil, \"Alex\"\nNext", active:true, score:null}];
  const result = {rows,keys:Object.keys(rows[0]),single:false};
  assert.equal(serialize(result,'csv'),'value,active,score\r\n"O\'Neil, ""Alex""\nNext",true,');
  assert.deepEqual(JSON.parse(serialize(result,'json')), rows);
  assert.equal(serialize(result,'sql','my"table'),
    'INSERT INTO "my""table" ("value", "active", "score") VALUES\n  (\'O\'\'Neil, "Alex"\nNext\', TRUE, NULL);');
  assert.ok(!highlight('["<img>"]','json').includes('<img>'));
});
