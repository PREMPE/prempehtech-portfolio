/* Desktop folders: keep the desktop like a real Windows Server desktop. Only This PC, Recycle Bin,
   Control Panel and Project Center stay on the desktop; every other shortcut lives in a named folder
   (Administrative Tools, Network Tools, Security Tools, ...) or in Control Panel, opened by double-click. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const FOLDERS = ['Administrative Tools', 'Network Tools', 'Security Tools', 'Cloud Tools', 'Windows Tools', 'Operations', 'Lab Workspace'];
  const APP = {server: 'Administrative Tools', aduc: 'Administrative Tools', dns: 'Administrative Tools', dhcp: 'Administrative Tools', gpmc: 'Administrative Tools', services: 'Administrative Tools', event: 'Administrative Tools',
    network: 'Control Panel', firewall: 'Control Panel', router: 'Network Tools', switch: 'Network Tools', siem: 'Security Tools', endpoint: 'Security Tools', basics: 'Security Tools',
    cloudconsole: 'Cloud Tools', cloudshell: 'Cloud Tools', cmd: 'Windows Tools', powershell: 'Windows Tools'};
  const WS = {operations: 'Operations', netstudio: 'Network Tools', serverops: 'Operations', opsterm: 'Operations', admin: 'Administrative Tools', edge: 'Operations',
    explorer: 'keep', notepad: 'Windows Tools', taskmgr: 'Windows Tools', calc: 'Windows Tools', system: 'Windows Tools', control: 'Control Panel', recycle: 'keep', projects: 'keep'};
  const EN = {thispc: 'keep', computer: 'Administrative Tools', edge: 'Windows Tools'};
  const FOLDER_SVG = '<svg viewBox="0 0 48 40" width="40" height="34" aria-hidden="true"><path d="M2 6a3 3 0 0 1 3-3h13l4 5h21a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#e0a526"/><path d="M2 13h44v22a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#f8c94a"/></svg>';
  const CP_SVG = '<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true"><rect x="3" y="6" width="42" height="32" rx="3" fill="#2b6cb0"/><rect x="7" y="10" width="34" height="24" fill="#cfe6ff"/><circle cx="17" cy="22" r="6" fill="#2b6cb0"/><rect x="26" y="16" width="11" height="3" fill="#2b6cb0"/><rect x="26" y="22" width="11" height="3" fill="#2b6cb0"/><rect x="26" y="28" width="7" height="3" fill="#2b6cb0"/><rect x="18" y="40" width="12" height="4" fill="#4a5568"/></svg>';
  const label = el => (el.querySelector('span:last-child')?.textContent || el.textContent || '').trim();
  function place(el) {
    if (el.dataset.app) return APP[el.dataset.app] || 'Lab Workspace';
    if (el.dataset.workspaceApp) return WS[el.dataset.workspaceApp] || 'Operations';
    if (el.dataset.enterpriseApp) return EN[el.dataset.enterpriseApp] || 'dup';
    return 'Lab Workspace';
  }
  let busy = false;
  function organize() {
    const box = $('#vmDesktopIcons'); if (!box || busy) return;
    const fw = $('#vmDesktop .vm-folder-window'); if (fw && !fw.hidden && fw._lab && fw._lab !== lab()) { giveBack(fw); fw.hidden = true; }
    busy = true;
    try {
      let store = $(':scope > .vm-folder-store', box);
      if (!store) { store = document.createElement('div'); store.className = 'vm-folder-store'; store.hidden = true; box.append(store); }
      const seen = new Set($$('.vm-desktop-icon', store).map(label)), kept = new Set();
      for (const el of $$(':scope > .vm-desktop-icon:not(.vm-folder-icon)', box)) {
        let where = place(el);
        if (where === 'keep' && el.dataset.workspaceApp === 'explorer') { const t = el.querySelector('span:last-child'); if (t && t.textContent !== 'This PC') t.textContent = 'This PC'; el.title = 'This PC (File Explorer)'; }
        if (where === 'keep') { if (kept.has(label(el)) || seen.has(label(el))) where = 'dup'; else { kept.add(label(el)); continue; } }
        if (where !== 'dup' && seen.has(label(el))) where = 'dup';
        el.dataset.folder = where; seen.add(label(el)); store.append(el);
      }
      const ORDER = ['This PC', 'Recycle Bin', 'Project Center'];
      const keepers = $$(':scope > .vm-desktop-icon:not(.vm-folder-icon)', box).sort((a, b) => ORDER.indexOf(label(a)) - ORDER.indexOf(label(b)));
      keepers.forEach((k, i) => { const want = i ? keepers[i - 1] : null; if (want ? k.previousElementSibling !== want : box.firstElementChild !== k) (want ? want.after(k) : box.prepend(k)); });
      // Folder and Control Panel shortcuts, after the system icons.
      const wanted = ['Control Panel', ...FOLDERS.filter(f => $$(`.vm-desktop-icon[data-folder="${f}"]`, store).length)];
      $$(':scope > .vm-folder-icon', box).forEach(f => { if (!wanted.includes(f.dataset.openFolder)) f.remove(); });
      let anchor = $$(':scope > .vm-desktop-icon:not(.vm-folder-icon)', box).at(-1);
      for (const name of wanted) {
        let f = $(`:scope > .vm-folder-icon[data-open-folder="${name}"]`, box);
        if (!f) { f = document.createElement('button'); f.type = 'button'; f.className = 'vm-desktop-icon vm-folder-icon'; f.dataset.openFolder = name; f.innerHTML = `<span class="vm-icon-glyph vm-folder-glyph">${name === 'Control Panel' ? CP_SVG : FOLDER_SVG}</span><span>${esc(name)}</span>`; f.addEventListener('dblclick', () => open(name)); f.addEventListener('keydown', e => { if (e.key === 'Enter') open(name); }); }
        if (anchor) { if (anchor.nextElementSibling !== f) anchor.after(f); } else if (box.firstElementChild !== f) box.prepend(f);
        anchor = f;
      }
      if (box.lastElementChild !== store) box.append(store); // keep the hidden store last
    } finally { busy = false; }
  }
  const lab = () => window.PrempehDesktopLab?.getRuntime?.().current;
  // Put the real shortcuts back on the (hidden) desktop store; drop them if the lab changed meanwhile.
  function giveBack(w) {
    const items = w._items || []; w._items = [];
    const store = $('#vmDesktopIcons > .vm-folder-store');
    items.forEach(el => { el.classList.remove('vm-folder-item'); if (store && w._lab === lab()) store.append(el); else el.remove(); });
  }
  function launch(el) { if (el.dataset.enterpriseApp) el.dispatchEvent(new MouseEvent('dblclick', {bubbles: true})); else el.click(); }
  function open(name) {
    const box = $('#vmDesktopIcons'), desk = $('#vmDesktop'); if (!box || !desk) return;
    let w = $('.vm-folder-window', desk);
    if (w) giveBack(w);
    if (!w) { w = document.createElement('section'); w.className = 'vm-folder-window'; w.setAttribute('role', 'dialog'); desk.append(w); }
    w.setAttribute('aria-label', name); w.dataset.folderWindow = name;
    const items = $$(`.vm-folder-store .vm-desktop-icon[data-folder="${name}"]`, box);
    const crumb = name === 'Control Panel' ? 'Control Panel ▸ All Control Panel Items' : `This PC ▸ Desktop ▸ ${name}`;
    let body;
    if (name === 'Control Panel') {
      const by = id => items.find(x => x.dataset.app === id || x.dataset.workspaceApp === id);
      const cats = [
        ['System and Security', [['Windows Defender Firewall', by('firewall')], ['Administrative Tools', 'folder:Administrative Tools'], ['System', $$('.vm-folder-store .vm-desktop-icon', box).find(x => x.dataset.workspaceApp === 'system')]]],
        ['Network and Internet', [['Network and Sharing Center', by('network')], ['Change adapter settings', by('network')]]],
        ['Appearance and Personalization', [['Personalization (desktop background)', by('control')], ['Display', by('control')]]],
        ['Programs', [['Programs and Features', null]]], ['User Accounts', [['User Accounts', null]]]];
      body = `<div class="vm-cp">${cats.map(([h, links], i) => `<div class="vm-cp-cat"><span class="vm-cp-ico vm-cp-${i}"></span><div><h3>${h}</h3>${links.map(([l, t], j) => t ? `<button type="button" class="vm-cp-link" data-cp="${i}-${j}">${esc(l)}</button>` : `<span class="vm-cp-off">${esc(l)}</span>`).join('')}</div></div>`).join('')}</div>`;
      w._cp = Object.fromEntries(cats.flatMap(([, links], i) => links.map(([, t], j) => [`${i}-${j}`, t])));
    } else body = `<div class="vm-folder-grid">${items.length ? '' : '<p class="vm-folder-empty">This folder is empty.</p>'}</div>`;
    w.innerHTML = `<div class="vm-titlebar vm-folder-title"><div class="vm-title-left"><span class="vm-folder-mini">${name === 'Control Panel' ? CP_SVG : FOLDER_SVG}</span> ${esc(name)}</div><div class="vm-window-controls"><button type="button" class="vm-min" aria-label="Minimize">—</button><button type="button" class="vm-max" aria-label="Maximize">□</button><button type="button" class="vm-close" data-folder-close aria-label="Close">×</button></div></div>
      <div class="vm-folder-ribbon"><span>File</span><span>Home</span><span>Share</span><span>View</span></div>
      <div class="vm-folder-bar"><button type="button" aria-label="Back">←</button><button type="button" aria-label="Forward">→</button><button type="button" aria-label="Up" data-folder-up>↑</button><span class="vm-folder-path">${esc(crumb)}</span><input placeholder="Search ${esc(name)}" aria-label="Search folder"></div>
      <div class="vm-folder-main"><nav class="vm-folder-nav"><b>Quick access</b><button type="button" data-folder-nav="Desktop">Desktop</button>${FOLDERS.filter(f => $$(`.vm-folder-store .vm-desktop-icon[data-folder="${f}"]`, box).length).map(f => `<button type="button" data-folder-nav="${esc(f)}" class="${f === name ? 'on' : ''}">${esc(f)}</button>`).join('')}<button type="button" data-folder-nav="Control Panel" class="${name === 'Control Panel' ? 'on' : ''}">Control Panel</button></nav><div class="vm-folder-content">${body}</div></div>
      <div class="vm-folder-status">${name === 'Control Panel' ? 'Control Panel' : `${items.length} item${items.length === 1 ? '' : 's'}`}</div>`;
    w.hidden = false; w.classList.remove('vm-folder-min'); w.style.zIndex = String(nextZ());
    const grid = $('.vm-folder-grid', w);
    if (grid) { items.forEach(el => { el.classList.add('vm-folder-item'); if (el.dataset.enterpriseApp && !el._fk) { el._fk = true; el.addEventListener('keydown', e => { if (e.key === 'Enter') launch(el); }); } grid.append(el); }); w._items = items; w._lab = lab(); if (!grid._wired) { grid._wired = true; const go = e => { if (e.target.closest('.vm-desktop-icon')) setTimeout(() => { giveBack(w); w.hidden = true; }, 260); }; grid.addEventListener('click', go); grid.addEventListener('dblclick', go); } }
    $$('[data-cp]', w).forEach(b => b.addEventListener('click', () => { const t = w._cp[b.dataset.cp]; if (typeof t === 'string') open(t.slice(7)); else if (t) launch(t); }));
    $$('[data-folder-nav]:not([data-folder-nav="Desktop"])', w).forEach(b => b.addEventListener('click', () => open(b.dataset.folderNav)));
    const shut = () => { giveBack(w); w.hidden = true; };
    $('[data-folder-up]', w).onclick = shut; $('[data-folder-close]', w).onclick = shut; $('.vm-min', w).onclick = shut;
    $$('[data-folder-nav="Desktop"]', w).forEach(b => b.onclick = shut);
    $('.vm-max', w).onclick = () => w.classList.toggle('vm-folder-maxed');
    const search = $('.vm-folder-bar input', w); search.oninput = () => $$('.vm-folder-grid > *', w).forEach(b => { b.hidden = search.value && !b.textContent.toLowerCase().includes(search.value.toLowerCase()); });
    drag(w);
  }
  // Keep the folder window below windows opened afterwards (they raise themselves above it).
  const nextZ = () => Math.max(20, ...$$('#vmDesktop .vm-window').map(x => +getComputedStyle(x).zIndex || 0)) + 1;
  function drag(w) {
    const bar = $('.vm-folder-title', w);
    bar.onpointerdown = e => { if (e.target.closest('button')) return; const r = w.getBoundingClientRect(), d = w.parentElement.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = ev => { w.style.left = Math.max(0, ev.clientX - d.left - dx) + 'px'; w.style.top = Math.max(0, ev.clientY - d.top - dy) + 'px'; };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); };
  }
  window.PrempehDesktopFolders = {open, organize, folderOf: id => APP[id] || null};
  let queued = false;
  new MutationObserver(() => { if (queued || busy) return; queued = true; queueMicrotask(() => { queued = false; organize(); }); }).observe(document.documentElement, {childList: true, subtree: true});
  document.addEventListener('DOMContentLoaded', organize);
})();
