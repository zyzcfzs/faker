import { discover, getLocales, run } from './engine.js';

const CDN = 'https://esm.sh/@faker-js/faker@10.6.0/es2022/faker.bundle.mjs';
const recovered = location.search === '?local=1';
let lib, locales, allowed;

async function start() {
  let fallback = false;
  let timer;
  try {
    if (navigator.onLine === false || recovered) throw Error('Offline');
    lib = await Promise.race([
      import(CDN),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timeout')), 3500); })
    ]);
    if (!lib.faker || !lib.allFakers) throw Error('Incomplete CDN response');
  } catch {
    fallback = true;
    lib = await import('../vendor/faker/index.js');
  } finally { clearTimeout(timer); }
  locales = getLocales(lib);
  const methods = discover(lib.faker);
  allowed = new Set(methods.map(m => m.path));
  const languages = Array.from(locales, ([code, f]) => ({ code, title: f.getMetadata?.()?.title ?? code }));
  postMessage({type:'ready', fallback, recovered, methods, languages});
}

self.onmessage = ({data}) => {
  const startTime = performance.now();
  try {
    const faker = locales.get(data.locale);
    if (!faker) throw Error('This locale is unavailable.');
    const rows = run(lib, faker, allowed, data);
    postMessage({type:'result', id:data.id, rows, ms:performance.now() - startTime});
  } catch (error) {
    postMessage({type:'error', id:data.id, message:error.message});
  }
};
start().catch(error => postMessage({type:'fatal', message:error.message}));
