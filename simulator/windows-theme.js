/* Windows Server-style chrome for the Enterprise Desktop.
   Adds purely visual pieces (MMC toolbars, Server Manager header, tray icons, Start tiles)
   and groups each console's existing command controls into one toolbar row.
   It only moves or decorates existing elements; lab state, validation and scoring are untouched. */
(() => {
  'use strict';
  const MMC_APPS = new Set(['aduc','dns','dhcp','gpmc','services','firewall','server','event','siem','endpoint','basics']);
  const TILE_APPS = ['Project Center','Admin Center','Operations Center','Server Console','Network Studio','Operations Terminal','Task Manager','Settings','File Explorer'];
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };

  function decorateWindow(win) {
    if (!win.matches('.vm-window')) return;
    const app = win.dataset.app || '';
    const menubar = win.querySelector(':scope > .vm-menubar');

    // One command bar row instead of three stacked rows.
    const parts = [':scope > .console-location', ':scope > .console-task-nav', ':scope > .lab-tools']
      .map(s => win.querySelector(s)).filter(Boolean);
    if (parts.length) {
      let bar = win.querySelector(':scope > .win-cmdbar');
      if (!bar) { bar = el('div', 'win-cmdbar'); parts[0].before(bar); }
      parts.forEach(p => bar.append(p));
    }

    if (MMC_APPS.has(app) && menubar && !win.querySelector(':scope > .win-mmc-toolbar')) {
      const tb = el('div', 'win-mmc-toolbar', '<i class="back off"></i><i class="fwd off"></i><b></b><i class="up"></i><i class="tree"></i><b></b><i class="props" title="Properties"></i><i class="refresh" title="Refresh"></i><i class="export"></i><b></b><i class="help" title="Help"></i>');
      tb.setAttribute('aria-hidden', 'true');
      // Toolbar shortcuts reuse the console's own buttons.
      tb.querySelector('.refresh').onclick = () => [...win.querySelectorAll('.console-location button')].find(b => /refresh/i.test(b.textContent))?.click();
      tb.querySelector('.props').onclick = () => win.querySelector('.lab-tools button')?.click();
      tb.querySelector('.help').onclick = () => win.querySelector('.vm-menubar details:last-of-type .console-menu button')?.click();
      menubar.after(tb);
    }

    if (app === 'server' && !win.querySelector('.win-srvmgr-head')) {
      const head = el('div', 'win-srvmgr-head', '<span class="nav"></span><span class="nav f"></span><h2>Server Manager<b>▸</b>Local Server</h2><nav><span>Manage</span><span>Tools</span><span>View</span><span>Help</span></nav>');
      head.setAttribute('aria-hidden', 'true');
      (win.querySelector(':scope > .win-mmc-toolbar') || menubar || win.querySelector('.vm-titlebar')).after(head);
    }
  }

  function decorateTaskbar() {
    const start = document.getElementById('vmStart');
    if (start && !start.nextElementSibling?.classList.contains('win-search-btn')) {
      const search = el('button', 'win-taskbar-btn win-search-btn');
      search.type = 'button'; search.title = 'Search'; search.setAttribute('aria-label', 'Search apps');
      search.onclick = () => {
        const menu = document.getElementById('vmStartMenu');
        if (menu?.classList.contains('hidden')) start.click();
        setTimeout(() => menu?.querySelector('input')?.focus(), 30);
      };
      start.after(search);
    }
    const tray = document.getElementById('workspaceTray');
    if (tray && !tray.querySelector('.win-tray-icon')) {
      ['up', 'net', 'vol'].forEach((name, i) => {
        const icon = el('span', `win-tray-icon win-tray-${name}`);
        icon.setAttribute('aria-hidden', 'true'); icon.style.order = String(5 + i);
        icon.title = {up: 'Show hidden icons', net: 'Network: LAB-NET — Internet access', vol: 'Speakers: 50%'}[name];
        tray.append(icon);
      });
    }
  }

  function decorateStartMenu(menu) {
    if (!menu) return;
    menu.querySelectorAll('.workspace-start-foot button').forEach(b => { if (!b.dataset.tip) b.dataset.tip = b.textContent.trim(); });
    if (!menu.querySelector('.win-start-rail-top')) {
      const rail = el('div', 'win-start-rail-top', '<span class="menu"></span>');
      rail.setAttribute('aria-hidden', 'true'); menu.prepend(rail);
    }
    const apps = [...menu.querySelectorAll('.workspace-start-apps button')];
    if (!apps.length || menu.querySelector('.win-start-tiles')) return;
    const tiles = el('div', 'win-start-tiles', '<h4>Windows Server</h4><div></div>');
    tiles.setAttribute('aria-label', 'Pinned tiles');
    TILE_APPS.forEach(name => {
      const source = apps.find(b => b.textContent.trim() === name);
      if (!source) return;
      const tile = el('button', 'win-start-tile');
      tile.type = 'button'; tile.tabIndex = -1;
      tile.innerHTML = `${source.querySelector('img')?.outerHTML || ''}<span></span>`;
      tile.querySelector('span').textContent = name;
      // Open through the real Start entry so the app launches exactly as before.
      tile.onclick = () => [...menu.querySelectorAll('.workspace-start-apps button')].find(b => b.textContent.trim() === name)?.click();
      tiles.lastElementChild.append(tile);
    });
    menu.append(tiles);
  }

  function sweep() {
    document.querySelectorAll('#vmDesktop .vm-window').forEach(decorateWindow);
    decorateTaskbar();
    decorateStartMenu(document.getElementById('vmStartMenu'));
  }

  let queued = false;
  const schedule = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; sweep(); }); };

  function boot() {
    // The desktop markup is rebuilt when a lab opens, so watch the whole page.
    new MutationObserver(schedule).observe(document.body, {childList: true, subtree: true});
    sweep();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
