import { icon } from './icons.js';
import { store } from './state.js';
import { escapeHTML as esc } from './format.js';

const symbols = {
  person:'user-round', internet:'globe', location:'map-pin', commerce:'shopping-bag',
  company:'building-2', date:'calendar-days', finance:'landmark', number:'hash',
  string:'case-sensitive', datatype:'binary', lorem:'align-left', phone:'phone',
  airline:'plane',animal:'paw-print',book:'book-open',color:'palette',database:'database',
  food:'utensils',git:'git-branch',hacker:'code-xml',helpers:'wrench',image:'image',
  music:'music',science:'flask-conical',system:'folder',vehicle:'car',word:'type',faker:'box'
};
export const moduleIcon = name => symbols[name] || 'box';
export const upper = str => str[0].toUpperCase() + str.slice(1);
const groupOf = path => path.split('.')[0];

export function library(methods, select, favoriteChanged) {
  const tree = document.getElementById('tree');
  const search = document.getElementById('search');
  const groups = new Map();
  for (const path of methods.keys()) {
    const name = groupOf(path);
    if (!groups.has(name)) groups.set(name,[]);
    groups.get(name).push(path);
  }
  const order = [...new Set([...Object.keys(symbols),...groups.keys()])].filter(g=>groups.has(g));
  const expanded = new Set();
  const showAll = new Set();
  const saved = name => {
    const list = store.get(name,[]);
    return Array.isArray(list) ? list.filter(p=>methods.has(p)) : [];
  };
  const favorites = new Set(saved('favorites'));
  let recent = saved('recent');
  let active, query = '', isBuilder = false;
  function star(path) {
    if (favorites.has(path)) favorites.delete(path); else favorites.add(path);
    store.put('favorites',[...favorites]);
    render();
    favoriteChanged(path,favorites.has(path));
  }
  function row(path, full = false) {
    const name = full ? path : path.split('.')[1];
    const selected = !isBuilder && path === active;
    const starred = favorites.has(path);
    return `<div class="leaf ${selected?'selected':''} ${full?'long':''}">
      <button data-path="${esc(path)}" title="${isBuilder?'Add column from ':''}${esc(path)}" ${selected?'aria-current="true"':''}>
        ${isBuilder ? icon('plus',14) : '<span class="fn-symbol" aria-hidden="true">ƒ</span>'}<span>${esc(name)}</span>
      </button>
      <button class="fav ${starred?'starred':''}" data-star="${esc(path)}" aria-label="${starred?'Unfavorite':'Favorite'} ${esc(path)}" aria-pressed="${starred}">${icon('star',14)}</button>
    </div>`;
  }
  function special(id, title, sym, list, hint) {
    const open = expanded.has(id);
    return `<button class="group quick" data-group="${id}" aria-expanded="${open}">${icon(sym,18)}${title}
      <span class="count">${list.length || ''}</span>${icon('chevron-right',15,'arrow')}</button>` +
      (open ? list.length ? list.map(p=>row(p,true)).join('') : `<p class="tip">${hint}</p>` : '');
  }
  function render() {
    if (query) {
      const keys = [...methods.keys()].filter(k=>k.toLowerCase().includes(query));
      tree.innerHTML = `<div class="section-label">${keys.length} result${keys.length===1?'':'s'}</div>` +
        (keys.map(k=>row(k,true)).join('') || '<p class="tip">No matches. Try a module or method name.</p>');
      return;
    }
    tree.innerHTML =
      special('favorites','Favorites','star',[...favorites],'Star a function to keep it here.') +
      special('recent','Recent','history',recent,'Your recently used functions appear here.') +
      `<div class="section-label modules">Modules <button id="fold" class="icon-btn" title="Collapse all modules" aria-label="Collapse all modules">${icon('chevrons-down-up',16)}</button></div>` +
      order.map(group=>{
        const paths = groups.get(group);
        const open = expanded.has(group);
        const visible = showAll.has(group) || paths.length <= 8 ? paths : paths.slice(0,6);
        return `<button class="group module" data-group="${group}" aria-expanded="${open}">
          ${icon(moduleIcon(group),18)}${upper(group)}<span class="count">${paths.length}</span>${icon('chevron-right',15,'arrow')}</button>` +
          (open ? `<div class="branch">${visible.map(p=>row(p)).join('')}
            ${paths.length > 8 ? `<button class="more" data-more="${group}">${icon(showAll.has(group)?'chevron-up':'chevron-down',14)}${showAll.has(group)?'Show fewer':'Show '+(paths.length-6)+' more'}</button>` : ''}</div>` : '');
      }).join('');
  }
  function focusMatch(attr, value) {
    [...tree.querySelectorAll('['+attr+']')].find(el=>el.getAttribute(attr)===value)?.focus({preventScroll:true});
  }
  tree.onclick = e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const {group, path, star:favorite, more} = btn.dataset;
    if (path) {
      search.value = query = '';
      select(path);
    } else if (favorite) {
      star(favorite);
      focusMatch('data-star',favorite);
    } else if (btn.id === 'fold') {
      expanded.clear();
      render();
      tree.querySelector('#fold').focus();
    } else if (group || more) {
      const key = group || more;
      const list = group ? expanded : showAll;
      if (list.has(key)) list.delete(key); else list.add(key);
      render();
      focusMatch(group?'data-group':'data-more',key);
    }
  };
  search.disabled = false;
  search.oninput = () => {
    query = search.value.trim().toLowerCase().replace(/^faker\./,'').replace(/\(\)$/,'');
    tree.scrollTop = 0;
    render();
  };
  function navigate(e) {
    if (e.key === 'Escape' && search.value) {
      e.preventDefault();
      e.stopPropagation();
      search.value = '';
      search.oninput();
      search.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [search, ...tree.querySelectorAll('[data-path], [data-group], [data-more]')];
      const next = items.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
      items[(next + items.length) % items.length].focus();
    } else if (e.key === 'Enter' && e.target === search) {
      tree.querySelector('[data-path]')?.click();
    }
  }
  search.onkeydown = tree.onkeydown = navigate;
  return {groups, favorites, star, render,
    setActive(path,builder) {
      active = path;
      isBuilder = builder;
      const group = groupOf(path);
      if (!builder) {
        expanded.add(group);
        if (groups.get(group).indexOf(path) >= 6) showAll.add(group);
      }
      render();
      if (!builder && !query) tree.querySelector('.branch .selected')?.scrollIntoView({block:'nearest'});
    },
    remember(paths) {
      recent = [...new Set([...paths,...recent])].slice(0,12);
      store.put('recent',recent);
      render();
    }
  };
}
