/* Simulated Windows machines. PrempehDesktop.open({root, device: {id, role, room, power}, network, power, tasks, onClose}).
   network() returns the rack snapshot and is only read. tasks is [{label, run}]: jobs that belong to the building, shown as shortcuts.
   Everything draws in a shadow root, so page styles and these screens cannot affect each other.
   Accounts live in directory.js and everything else in systems.js, shared by every machine in this browser. */
(() => {
  'use strict';
  const training = window.Commission?.active;
  const prefix = training ? 'prempeh.training.' : 'prempeh.enterprise.';
  const D = window.PrempehDirectory, S = window.PrempehSystems, KEY = prefix + 'directory.v1', SYSTEMS = prefix + 'systems.v1', SHEET = new URL('desktop.css', document.currentScript.src).href, ASSETS = new URL('../../assets/', document.currentScript.src).href, PERSONAL = prefix + 'personal.v1';
  const fresh = d => training ? Commission.prepare(S.create(d)) : S.create(d);
  const SVG = 'http://www.w3.org/2000/svg';

  /* ---------- saved state ---------- */
  let dir = null, sys = null, reading = null, last = []; const watchers = new Set();
  function load(key, valid, create) { try { const saved = JSON.parse(localStorage.getItem(key)); if (key === SYSTEMS && saved?.machines) S.upgrade(saved); // Older saves know fewer machines.
  if (saved && valid(saved)) return key === KEY ? D.expand(saved) : saved; } catch { /* start fresh */ } return create(); }
  /** Let the event logs notice what changed in the lab or in the building. Skipped while everything is as it was. */
  function notice(next, people) {
    const E = window.PrempehEvents; if (!E || !reading) return next; const snapshot = reading(), key = JSON.stringify(snapshot); if (last[0] === next && last[1] === people && last[2] === key) return next;
    const out = E.observe(next, people, snapshot); last = [out, people, key]; return out;
  }
  /** `quiet` saves without redrawing every window. It is for changes that come from time passing. */
  function commit(nextSys, nextDir = dir, quiet = false) {
    nextSys = notice(nextSys, nextDir); const moved = nextDir !== dir, changed = nextSys !== sys; dir = nextDir; sys = nextSys;
    try { if (moved) localStorage.setItem(KEY, JSON.stringify(dir)); if (changed) localStorage.setItem(SYSTEMS, JSON.stringify(sys)); } catch { /* lasts for this visit only */ } if (!quiet && (moved || changed)) watchers.forEach(f => f());
  }
  function reset() { dir = sys = null; try { localStorage.removeItem(KEY); localStorage.removeItem(SYSTEMS); localStorage.removeItem(PERSONAL); } catch { /* nothing was saved */ } const d = D.create(); commit(fresh(d), d); }

  /** What one person keeps on one machine: {wallpaper, notes}. It is separate from the lab's own state and never affects it. */
  function personal(key, change) {
    let all = {}; try { all = JSON.parse(localStorage.getItem(PERSONAL)) ?? {}; } catch { /* start fresh */ }
    if (change) { all[key] = {...all[key], ...change}; try { localStorage.setItem(PERSONAL, JSON.stringify(all)); } catch { /* lasts for this visit only */ } } return all[key] ?? {};
  }
  const WALLPAPERS = [['server', 'Server blue'], ['alpine-lake', 'Alpine lake'], ['forest-canopy', 'Forest canopy'], ['mountain-peaks', 'Mountain peaks'], ['sunlit-valley', 'Sunlit valley'], ['tropical-beach', 'Tropical beach']];
  const wallpaper = (id, thumb = false) => `${ASSETS}wallpapers/${id === 'server' || !WALLPAPERS.some(w => w[0] === id) ? 'server-default.svg' : `${id}${thumb ? '-thumb' : ''}.webp`}`;

  /* ---------- building blocks ---------- */
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else if (k in el && !['list', 'role', 'form'].includes(k)) el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(k => k != null && k !== false)); return el;
  }
  // Small drawn icons: [fill, path] layers on a 16 x 16 grid.
  const ICONS = {
    user: [['#3b78c2', 'M2 15c0-4 2.500-6 6-6s6 2 6 6z'], ['#e8b48c', 'M8 1.500a3.300 3.300 0 1 1 0 6.600a3.300 3.300 0 0 1 0-6.600z']],
    group: [['#5a8f3c', 'M6 15c0-3.500 2-5 4.500-5s4.500 1.500 4.500 5z'], ['#e8b48c', 'M10.500 4a2.500 2.500 0 1 1 0 5a2.500 2.500 0 0 1 0-5z'], ['#3b78c2', 'M1 14c0-3.500 2-5 4.500-5s4.500 1.500 4.500 5z'], ['#f0c4a0', 'M5.500 2.500a2.800 2.800 0 1 1 0 5.600a2.800 2.800 0 0 1 0-5.600z']],
    computer: [['#5b6b7c', 'M1 2h14v9H1z'], ['#5fb2ee', 'M2.200 3.200h11.600v6.600H2.200z'], ['#8796a5', 'M6 11h4v2h2v1.200H4V13h2z']],
    container: [['#d9a62e', 'M1 3h5l1.500 1.500H15V13H1z'], ['#f7d774', 'M1 6h14v7.500H1z']],
    ou: [['#d9a62e', 'M1 3h5l1.500 1.500H15V13H1z'], ['#f7d774', 'M1 6h14v7.500H1z'], ['#2f6fb5', 'M7 7.500h6.500v5H7z'], ['#fff', 'M8 8.500h4.500v1H8zM8 10.300h4.500v1H8z']],
    domain: [['#6b7c8d', 'M5 1h6v6H5z'], ['#a9bccd', 'M6 2h4v1H6zM6 4h4v1H6z'], ['#3b78c2', 'M1 9h5v6H1zM10 9h5v6h-5z'], ['#6b7c8d', 'M7.500 7h1v3H6V9h4v1H7.500z']],
    aduc: [['#d8dee5', 'M2 1h12v14H2z'], ['#3b78c2', 'M4 12.500c0-2.500 1.500-3.800 4-3.800s4 1.300 4 3.800z'], ['#e8b48c', 'M8 3.500a2.400 2.400 0 1 1 0 4.800a2.400 2.400 0 0 1 0-4.800z']],
    server: [['#44566a', 'M2 1h12v14H2z'], ['#91a6ba', 'M3.500 2.500h9v3h-9zM3.500 6.500h9v3h-9zM3.500 10.500h9v3h-9z'], ['#59d98e', 'M4.200 3.500h1.200v1H4.200zM4.200 7.500h1.200v1H4.200zM4.200 11.500h1.200v1H4.200z']],
    cmd: [['#17191c', 'M1 2h14v12H1z'], ['#c9ced4', 'M1 2h14v2H1z'], ['#f2f2f2', 'M3 6l3 2.300L3 10.600V9.200l1.300-.9L3 7.400zM7 10h4v1H7z']],
    bin: [['#cfe3f2', 'M3 4h10l-1 11H4z'], ['#8fb6d3', 'M2.500 2.500h11v1.700h-11zM6 6h1v7H6zM9 6h1v7H9z']],
    home: [['#fff', 'M8 1l6 3.500v7L8 15l-6-3.500v-7zM8 2.700L3.500 5.300v5.400L8 13.300l4.500-2.600V5.300zM8 5l2.700 1.500v3L8 11 5.300 9.500v-3z']],
    exit: [['#fff', 'M2 2h7v2H4v8h5v2H2zM10 4.500L14.500 8 10 11.500V9H6V7h4z']], lan: [['#fff', 'M1 2h14v9H9v2h3v1.300H4V13h3v-2H1zM2.300 3.300v6.400h11.400V3.300z']], lanoff: [['#fff', 'M1 2h14v4h-1.300V3.300H2.300v6.400H8V11H1zM4 13h4v1.300H4z'], ['#ff8f85', 'M9.500 8l2.500 2.500L14.500 8l1 1L13 11.500l2.500 2.500-1 1-2.500-2.500L9.500 15l-1-1 2.500-2.500L8.500 9z']],
    back: [['#2a6fb8', 'M9.500 3L4 8l5.500 5V9.700H13V6.300H9.500z']], next: [['#2a6fb8', 'M6.500 3L12 8l-5.500 5V9.700H3V6.300h3.500z']], up: [['#d9a62e', 'M1 5h5l1.500 1.500H15V14H1z'], ['#2f8f46', 'M8 1l3.500 4H9.200v4H6.800V5H4.500z']], refresh: [['#2f8f46', 'M8 2.500a5.500 5.500 0 1 0 5.500 5.500h-2A3.500 3.500 0 1 1 8 4.500V7l4-3.500L8 0z']], find: [['#6b7c8d', 'M6.500 1.500a5 5 0 1 1 0 10a5 5 0 0 1 0-10zm0 1.800a3.200 3.200 0 1 0 0 6.400a3.200 3.200 0 0 0 0-6.400zM10 9l5 5-1.500 1.500-5-5z']], props: [['#fff', 'M3 1h10v14H3z'], ['#6b7c8d', 'M3 1h10v14H3zM4 2v12h8V2zM5 4h6v1H5zM5 7h6v1H5zM5 10h4v1H5z']], error: [['#c42b1c', 'M8 1a7 7 0 1 1 0 14a7 7 0 0 1 0-14z'], ['#fff', 'M5.500 4.500l2.500 2.500 2.500-2.500 1 1L9 8l2.500 2.500-1 1L8 9l-2.500 2.500-1-1L7 8 4.500 5.500z']], info: [['#0f6cbd', 'M8 1a7 7 0 1 1 0 14a7 7 0 0 1 0-14z'], ['#fff', 'M7.200 4h1.600v1.600H7.200zM7.200 6.800h1.600V12H7.200z']], warn: [['#f7c325', 'M8 1l7.500 14H.5z'], ['#222', 'M7.200 5.500h1.600V10H7.200zM7.200 11.300h1.600v1.600H7.200z']], gear: [['#6b7c8d', 'M6.800 1h2.400l.4 2 1.600.7 1.700-1.200 1.700 1.700-1.200 1.700.7 1.600 2 .4v2.400l-2 .4-.7 1.600 1.200 1.700-1.700 1.700-1.700-1.200-1.600.7-.4 2H6.800l-.4-2-1.600-.7-1.700 1.200-1.700-1.700 1.200-1.700-.7-1.600-2-.4V7.900l2-.4.7-1.600-1.200-1.700 1.700-1.700 1.700 1.200 1.600-.7zM8 6a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z']], monitor: [['#44566a', 'M1 2h14v10H1zM5 13h6v1.500H5z'], ['#0d2233', 'M2 3h12v8H2z'], ['#59d98e', 'M2.500 7.500h2.500l1.200-3 2 5 1.300-3 .6 1h3.400v1h-4l-.9-1-1.500 3.500-2-4.800-.6 2.300H2.500z']], cloud: [['#4b9be0', 'M4 13a3.300 3.300 0 0 1-.3-6.500A4.500 4.500 0 0 1 12.300 6 3.500 3.500 0 0 1 12 13z']], task: [['#f2b632', 'M2 3h12v11H2z'], ['#fff', 'M3 5h10v8H3z'], ['#2f8f46', 'M4.500 9l1.300-1.300 1.700 1.700 3.200-3.400L12 7.300 7.500 12z']],
    signal: [['#2a6fb8', 'M1 11h2.500v4H1zM5 8h2.500v7H5zM9 5h2.500v10H9zM13 1.500h2.500V15H13z']], battery: [['#44566a', 'M1 4h12v8H1zM13.500 6.300H15v3.400h-1.500z'], ['#fff', 'M2.300 5.300h9.400v5.400H2.300z'], ['#2f8f46', 'M3 6h6v4H3z']],
    printer: [['#6b7c8d', 'M4 1h8v4H4z'], ['#44566a', 'M1 5h14v7H1z'], ['#fff', 'M5 2h6v3H5zM4 9h8v6H4z'], ['#6b7c8d', 'M5.200 10.500h5.600v.9H5.200zM5.200 12.500h5.600v.9H5.200z'], ['#59d98e', 'M12 6.300h1.600v1.200H12z']],
    search: [['#fff', 'M9.500 1a5.500 5.500 0 1 1-3.300 9.900L2 15l-1-1 4.100-4.200A5.500 5.500 0 0 1 9.500 1zm0 1.400a4.100 4.100 0 1 0 0 8.200a4.100 4.100 0 0 0 0-8.200z']],
    person: [['#dfe7ef', 'M1 16c0-5 3-7 7-7s7 2 7 7z'], ['#dfe7ef', 'M8 1a3.700 3.700 0 1 1 0 7.400A3.700 3.700 0 0 1 8 1z']]
  };
  function icon(name, size = 16, off = false) {
    const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('aria-hidden', 'true');
    const put = (fill, d) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('fill', fill); p.setAttribute('fill-rule', 'evenodd'); svg.append(p); };
    (ICONS[name] || ICONS.props).forEach(([f, d]) => put(f, d)); if (off) { put('#fff', 'M7 8h9v8H7z'); put('#333', 'M10.700 9h1.600v3.500h1.900L11.500 15.500 8.800 12.500h1.900z'); } return svg;
  }

  /* Programs use the site's own desktop pictures. Anything without one falls back to the drawn icon above. */
  const PICTURES = {manager: 'server', aduc: 'aduc', files: 'explorer', browser: 'edge', adapter: 'network', cmd: 'cmd', services: 'services', dns: 'dns', dhcp: 'dhcp', policy: 'gpmc', disks: 'disks', hyperv: 'hyperv', backup: 'backup', cloud: 'cloudconsole', monitoring: 'operations', help: 'connection', desk: 'helpdesk', printers: 'printer', printmgmt: 'printer', events: 'event', firewall: 'firewall', router: 'router', wifi: 'wireless', ups: 'ups', notepad: 'notepad', calc: 'calc', tasks: 'taskmgr', settings: 'control', system: 'system', bin: 'recycle', job: 'projects'};
  const picture = (app, fallback, size) => { const name = PICTURES[String(app).startsWith('note-') ? 'notepad' : /^(cmd|vm)-/.test(app) ? 'cmd' : app]; return name ? h('img', {src: `${ASSETS}desktop-icons/${name}.svg`, width: size, height: size, alt: ''}) : icon(fallback, size); };

  function open({root, device, network, power = device.power, tasks: jobs = [], onClose = () => {}}) {
    const net = () => { try { return network?.() ?? null; } catch { return null; } };
    reading = net; { const d = load(KEY, D.valid, D.create), s = load(SYSTEMS, S.valid, () => fresh(d)); dir = d; sys = s; } if (!Object.hasOwn(sys.machines, device.id)) throw new Error(`PrempehDesktop does not know a machine named ${device.id}.`);
    { const now = net(); commit(S.enroll(Object.keys(sys.machines).reduce((all, id) => S.boot(all, id, now), sys), now)); } // Every machine that is on asks for an address, not only this one.
    if (training && power && device.id === 'DC-01' && sys.deployment.stage !== 'online') {
      root.closest('dialog')?.classList.add('at-computer', 'at-setup');
      return window.openCommissioning({root, h, net, state: () => sys, directory: () => dir, commit, onClose});
    }
    const server = device.role !== 'workstation', dc = device.role === 'domain-controller', host = h('div', {class: 'prempeh-desktop'}), shadow = host.attachShadow({mode: 'open'});
    host.style.cssText = 'display:block;width:min(1240px,calc(96vw - 46px));max-width:100%;height:min(760px,calc(100dvh - 150px));min-height:min(360px,70dvh)';
    const room = root.closest('dialog'); // On the page a computer fills the window, as its own screen would.
    if (room) { room.classList.add('at-computer'); room.classList.remove('at-setup'); host.style.cssText = 'display:block;width:100%;height:100%'; }
    const link = h('link', {rel: 'stylesheet', href: SHEET}), screen = h('div', {class: 'screen', role: 'application', 'aria-label': `${device.id} screen`}); screen.style.visibility = 'hidden';
    link.onload = link.onerror = () => { screen.style.visibility = ''; screen.querySelector('[data-focus]')?.focus(); };
    shadow.append(link, screen); root.replaceChildren(host);
    let account = null, token = null, windows = [], depth = 10, menu = null, alive = true, onChange = () => {};
    const timer = setInterval(() => { if (!host.isConnected) return stop(); shadow.querySelectorAll('[data-clock]').forEach(tick); reading = net; commit(window.PrempehPrinting?.advance(sys, net()) ?? sys, dir, true); windows.forEach(w => w.live?.()); drawTray(); }, 1000);
    const small = () => screen.clientWidth < 640;
    function stop() { if (!alive) return; alive = false; clearInterval(timer); watchers.delete(changed); }
    function changed() { if (alive) onChange(); }
    watchers.add(changed);
    const leave = () => { stop(); host.remove(); onClose(); }, leaveQuietly = () => { stop(); host.remove(); };
    function tick(el) { const now = new Date(), t = now.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}), d = now.toLocaleDateString([], el.dataset.clock === 'long' ? {weekday: 'long', month: 'long', day: 'numeric'} : {year: 'numeric', month: 'numeric', day: 'numeric'}); if (el.dataset.now !== t + d) { el.dataset.now = t + d; el.replaceChildren(h('b', {}, t), h('span', {}, d)); } }
    const clock = kind => { const el = h('div', {class: `clock ${kind}`, 'data-clock': kind}); tick(el); return el; };

    /* ---------- lock and sign-in ---------- */
    function lock() {
      closeMenu(); windows = []; account = token = null; onChange = () => {};
      const go = () => signIn(), pane = h('button', {class: 'lock', 'data-focus': true, 'aria-label': 'Unlock', onclick: go, onkeydown: e => { if (e.key.length === 1) { e.preventDefault(); go(); } }}, clock('long'), h('i', {}, server ? 'Press Ctrl+Alt+Delete to unlock. Here, click or press any key.' : 'Click or press any key to sign in'));
      screen.replaceChildren(pane); pane.focus();
    }
    function signIn(note = '', logon = dc ? D.TRAINING.admin.logon : '') {
      const outside = !sys.machines[device.id].joined, hint = outside ? S.LOCAL : server || ['ADMIN', 'IT-MGR', 'NOC-01', 'NOC-02'].includes(device.id) ? D.TRAINING.admin : D.TRAINING.staff, name = h('input', {id: 'logon', value: logon, placeholder: 'User name', 'aria-label': 'User name', autocomplete: 'off', autocapitalize: 'off', spellcheck: false}), pass = h('input', {id: 'pass', type: 'password', placeholder: 'Password', 'aria-label': 'Password', autocomplete: 'off'}), msg = h('p', {class: 'msg', role: 'alert'}, note);
      const form = h('form', {class: 'signin', onsubmit: e => {
        e.preventDefault(); const r = S.signIn(sys, dir, device.id, name.value, pass.value, dc ? 'domain-controller' : device.role, net()); commit(window.PrempehEvents?.signedIn(r.sys, device.id, name.value, r) ?? r.sys, r.dir);
        if (r.code === 'must-change') return changePassword(r.user, pass.value); if (!r.ok) { msg.textContent = r.message; pass.value = ''; pass.focus(); return; } token = r.token; welcome(r.user);
      }}, h('div', {class: 'avatar'}, icon('person', 74)), name, h('div', {class: 'pass'}, pass, h('button', {'aria-label': 'Sign in'}, '→')), msg, h('small', {}, `Sign in to: ${outside ? `this computer (${device.id})` : D.DOMAIN.netbios}`), h('small', {class: 'hint'}, `Training account: ${hint.logon} / ${hint.password}.${outside || dc ? '' : ` This computer only: .\\${S.LOCAL.logon} / ${S.LOCAL.password}.`} Never type a real password.`));
      screen.replaceChildren(h('div', {class: 'lock blur'}, form, h('button', {class: 'leave', onclick: leave}, 'Step away'))); (name.value ? pass : name).focus();
    }
    function changePassword(user, old) {
      const f = (id, label) => h('input', {id, type: 'password', placeholder: label, 'aria-label': label, autocomplete: 'off'}), a = f('new1', 'New password'), b = f('new2', 'Confirm password'), msg = h('p', {class: 'msg', role: 'alert'}, 'The user’s password must be changed before signing in.');
      screen.replaceChildren(h('div', {class: 'lock blur'}, h('form', {class: 'signin', onsubmit: e => {
        e.preventDefault(); try { if (a.value !== b.value) throw Error('The passwords you typed do not match. Try again.'); if (a.value === old) throw Error('The new password must be different from the old one.'); if (!S.domainUp(sys, device.id, net())) throw Error('The domain isn’t available, so the password can’t be changed now.'); const r = S.enter(sys, D.setPassword(dir, user.id, a.value), device.id, user.id); commit(window.PrempehEvents?.signedIn(r.sys, device.id, user.logon, {ok: true, user}) ?? r.sys, r.dir); token = r.token; welcome(r.user); } catch (err) { msg.textContent = err.message; }
      }}, h('div', {class: 'avatar'}, icon('person', 74)), h('h2', {}, user.name), a, b, msg, h('div', {class: 'row'}, h('button', {}, 'OK'), h('button', {type: 'button', onclick: () => signIn('', user.logon)}, 'Cancel')), h('small', {class: 'hint'}, 'Make one up. Never type a real password.')))); a.focus();
    }
    function welcome(user) { screen.replaceChildren(h('div', {class: 'lock blur'}, h('div', {class: 'signin'}, h('div', {class: 'avatar'}, icon('person', 74)), h('h2', {}, user.name), h('div', {class: 'spin'}), h('p', {}, 'Welcome')))); setTimeout(() => { if (alive && host.isConnected) desktop(user); }, 900); }

    /* ---------- desktop and windows ---------- */
    let area, tasks, tray, APPS = {}; const allApps = () => ({manager: {title: 'Server Manager', icon: 'server', run: serverManager, on: server}, aduc: {title: 'Active Directory Users and Computers', icon: 'aduc', run: aduc, on: dc}, ...window.PrempehApps(kit)});
    const job = t => { leaveQuietly(); t.run(); };
    const mineKey = () => `${device.id}/${account.logon}`, mySettings = change => { const p = personal(mineKey(), change); if (change && 'wallpaper' in change) paint(); return p; }, paint = () => { area.style.backgroundImage = `url("${wallpaper(mySettings().wallpaper)}")`; };
    const launch = id => { closeMenu(); const w = windows.find(x => x.app === id); if (w) return focus(w); APPS[id].run(); };
    function desktop(user) {
      account = user; APPS = allApps(); area = h('div', {class: 'area'}); tasks = h('div', {class: 'tasks'}); const mine = Object.entries(APPS).filter(([, a]) => a.on), start = h('button', {class: 'start', 'aria-label': 'Start', 'aria-haspopup': 'menu', onclick: e => { e.stopPropagation(); if (menu?.classList.contains('startmenu')) return closeMenu(); startMenu(mine); }}, icon('home', 18));
      const shortcut = (name, art, run) => h('button', {class: 'shortcut', ondblclick: run, onkeydown: e => { if (e.key === 'Enter') run(); }, onclick: e => { if (small()) run(); else e.currentTarget.focus(); }}, art, h('span', {}, name));
      area.append(h('div', {class: 'icons'}, shortcut('Recycle Bin', picture('bin', 'bin', 40), () => alertBox('Recycle Bin', 'The Recycle Bin is empty.', 'info')), jobs.map(t => shortcut(t.label, picture('job', 'task', 40), () => job(t))), mine.filter(([id, a]) => id !== 'manager' && !a.extra).map(([id, a]) => shortcut(a.title, picture(id, a.icon, 40), () => launch(id)))), h('div', {class: 'mark'}, h('b', {}, device.id), h('span', {}, `${dc ? 'Domain controller' : server ? 'Server' : 'Workstation'} · training simulation`)));
      area.addEventListener('contextmenu', e => { if (e.target.closest('.window, .shortcut')) return; popup([['Refresh', () => onChange()], null, ['Open Command Prompt', () => launch('cmd')], ['Task Manager', () => launch('tasks')], null, ['Personalize', () => launch('settings')]], e.clientX, e.clientY); });
      const tool = (label, name, open) => h('button', {class: 'start', title: label, 'aria-label': label, 'aria-haspopup': 'menu', onclick: e => { e.stopPropagation(); const again = menu?.dataset.from === label; closeMenu(); if (!again) { open(); menu.dataset.from = label; } }}, icon(name, 16));
      tray = h('button', {class: 'tray', 'aria-haspopup': 'menu', onclick: e => { e.stopPropagation(); networkPanel(e.currentTarget); }}); paint(); drawTray();
      screen.replaceChildren(area, h('div', {class: 'taskbar'}, start, tool('Search programs', 'search', () => startMenu(mine)), tasks, tray, h('button', {class: 'when', 'aria-label': 'Calendar', 'aria-haspopup': 'menu', onclick: e => { e.stopPropagation(); calendar(e.currentTarget); }}, clock('short')), h('button', {class: 'peek', title: 'Show desktop', 'aria-label': 'Show desktop', onclick: showDesktop}))); onChange = () => windows.forEach(w => w.refresh?.()); drawTasks(); if (server) serverManager();
    }
    /** Minimize everything, or bring back what the last press minimized. */
    let hidden = [];
    function showDesktop() { const open = windows.filter(w => !w.owner && !w.el.hidden); if (open.length) { hidden = open; open.forEach(w => { w.el.hidden = true; windows.filter(x => x.owner === w).forEach(x => { x.el.hidden = true; }); }); drawTasks(); } else { const back = hidden.filter(w => windows.includes(w)); hidden = []; back.forEach(w => { windows.filter(x => x.owner === w).forEach(x => { x.el.hidden = false; }); focus(w); }); } }
    /** The network symbol tells the truth about this machine's cable and address. */
    function linkState() { const nic = sys.machines[device.id].nic, a = S.present(sys, device.id, net()), at = S.segment(sys, device.id, net()); return {a, good: Boolean(nic.enabled && a && !a.auto && at.name), text: !nic.enabled ? 'Disabled' : !a ? 'Network cable unplugged' : a.auto || !at.name ? 'Connected, no network access' : 'Connected'}; }
    function drawTray() { if (!tray || !account) return; const {good, text} = linkState(), label = `Network: ${text}`; if (tray.title === label) return; tray.title = label; tray.setAttribute('aria-label', label); tray.replaceChildren(icon(good ? 'lan' : 'lanoff', 16)); }
    const above = (el, from) => { openMenu(el, 0, null); const s = screen.getBoundingClientRect(), r = from.getBoundingClientRect(); el.style.left = Math.max(0, Math.min(r.right - s.left - el.offsetWidth, s.width - el.offsetWidth)) + 'px'; };
    function networkPanel(from) { const {a, text} = linkState(); above(h('div', {class: 'startmenu flyout', role: 'menu', 'aria-label': 'Network'}, h('strong', {}, 'Ethernet'), h('p', {}, text), a && h('p', {}, `Address: ${a.ip}`), h('button', {role: 'menuitem', onclick: () => launch('adapter')}, picture('adapter', 'computer', 22), 'Open Network Connections')), from); }
    function calendar(from) {
      const now = new Date(), first = new Date(now.getFullYear(), now.getMonth(), 1).getDay(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), day = n => new Date(2023, 0, 1 + n).toLocaleDateString([], {weekday: 'short'}).slice(0, 2);
      above(h('div', {class: 'startmenu flyout', role: 'menu', tabindex: -1, 'aria-label': 'Calendar'}, h('strong', {}, now.toLocaleDateString([], {weekday: 'long', month: 'long', day: 'numeric'})), h('p', {}, now.toLocaleDateString([], {month: 'long', year: 'numeric'})), h('div', {class: 'days'}, [0, 1, 2, 3, 4, 5, 6].map(n => h('b', {}, day(n))), Array.from({length: first}, () => h('span')), Array.from({length: days}, (_, n) => h('span', {class: n + 1 === now.getDate() ? 'today' : ''}, String(n + 1))))), from); menu.focus();
    }
    function startMenu(mine) {
      const TILES = server ? ['manager', 'aduc', 'dns', 'files', 'cmd', 'services', 'events', 'tasks', 'settings'] : ['files', 'browser', 'desk', 'printers', 'cmd', 'adapter', 'notepad', 'calc', 'settings'], find = h('input', {type: 'search', placeholder: 'Type to find a program', 'aria-label': 'Find a program', autocomplete: 'off', spellcheck: false}), none = h('p', {hidden: true, role: 'status'}, 'No programs found.');
      const entry = (label, art, run) => h('button', {role: 'menuitem', onclick: run}, art, label), sorted = [...mine].sort((x, y) => x[1].title.localeCompare(y[1].title));
      const list = h('div', {class: 'apps'}, jobs.map(t => entry(t.label, picture('job', 'task', 24), () => job(t))), sorted.map(([id, a]) => entry(a.title, picture(id, a.icon, 24), () => launch(id))), none);
      find.oninput = () => { const q = find.value.trim().toLowerCase(), rows = [...list.querySelectorAll('button')]; rows.forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); }); none.hidden = rows.some(b => !b.hidden); };
      find.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button:not([hidden])')?.click(); } };
      const foot = (label, name, run) => h('button', {role: 'menuitem', title: label, onclick: run}, icon(name, 18), h('span', {}, label));
      const tiles = h('div', {class: 'tiles', 'aria-hidden': 'true'}, h('strong', {}, server ? 'Server tools' : 'Everyday programs'), h('div', {}, TILES.filter(id => APPS[id]?.on).map(id => h('button', {tabindex: -1, onclick: () => launch(id)}, picture(id, APPS[id].icon, 32), h('span', {}, APPS[id].title))))); // The list beside it holds the same programs for the keyboard and screen readers.
      openMenu(h('div', {class: 'startmenu full', role: 'menu', 'aria-label': 'Start menu'}, h('div', {class: 'foot'}, foot('Sign out', 'person', lock), foot('Step away from this computer', 'exit', leave)), h('div', {class: 'left'}, h('strong', {}, account.name), find, list), tiles), 0, null); if (!small()) find.focus();
    }
    function closeMenu() { menu?.remove(); menu = null; }
    function openMenu(el, x, y) {
      closeMenu(); menu = el; screen.append(el); const s = screen.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (y === null) { el.style.left = '0px'; el.style.bottom = '44px'; } else { el.style.left = Math.max(0, Math.min(x - s.left, s.width - r.width - 4)) + 'px'; el.style.top = Math.max(0, Math.min(y - s.top, s.height - r.height - 4)) + 'px'; }
      const all = () => [...el.querySelectorAll('button:not(:disabled):not([hidden]):not([tabindex="-1"])')]; all()[0]?.focus();
      el.onkeydown = e => { const items = all(), i = items.indexOf(shadow.activeElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i < 0 ? e.key === 'ArrowDown' ? 0 : items.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); } };
    }
    /** items: [label, action, disabled] or null for a line. */
    const popup = (items, x, y) => openMenu(h('div', {class: 'menu', role: 'menu'}, items.map(i => i ? h('button', {role: 'menuitem', disabled: Boolean(i[2]), onclick: () => { closeMenu(); i[1](); }}, i[0]) : h('hr'))), x, y);
    const menuButton = (label, items) => h('button', {class: 'menubtn', 'aria-haspopup': 'menu', onclick: e => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); popup(items(), r.left, r.bottom); }}, label);
    screen.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target) && !e.target.closest('[aria-haspopup]')) closeMenu(); });
    screen.addEventListener('contextmenu', e => e.preventDefault());
    screen.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const top = windows.filter(w => w.dialog).at(-1); if (menu || account) { e.preventDefault(); e.stopPropagation(); } if (menu) closeMenu(); else top?.close(); });

    function focus(w) { w.el.hidden = false; if (w.owner) w.owner.el.style.zIndex = ++depth; w.el.style.zIndex = ++depth; windows.forEach(x => x.el.classList.toggle('active', x === w)); const child = windows.findLast(x => x.owner === w); if (child) return focus(child); drawTasks(); if (!w.el.contains(shadow.activeElement)) w.el.focus(); }
    function drawTasks() { tasks.replaceChildren(...windows.filter(w => !w.owner).map(w => h('button', {class: w.el.hidden ? '' : 'open', title: w.title, 'aria-label': w.title, onclick: () => { if (!w.el.hidden && w.el.classList.contains('active')) { w.el.hidden = true; drawTasks(); } else focus(w); }}, picture(w.app, w.icon, 22), h('span', {}, w.title)))); }
    function windowed({app, title, icon: ic, width = 760, height = 480, body, dialog = false, max = false, owner = null, refresh, live = null}) {
      const head = h('div', {class: 'title'}, app ? picture(app, ic, 16) : icon(ic, 16), h('span', {}, title)), el = h('div', {class: `window ${dialog ? 'dialog' : ''} ${max ? 'max' : ''}`, tabindex: -1, role: 'dialog', 'aria-label': title}, head, h('div', {class: 'body'}, body)), w = {app, title, icon: ic, el, dialog, owner, refresh, live};
      w.close = () => { windows.filter(x => x.owner === w).forEach(x => x.close()); el.remove(); windows = windows.filter(x => x !== w); if (owner && windows.includes(owner)) { owner.el.inert = false; focus(owner); } else { drawTasks(); const last = windows.filter(x => !x.el.hidden).at(-1); if (last) focus(last); } };
      const cap = (label, text, run, cls = '') => h('button', {class: `cap ${cls}`, 'aria-label': label, onclick: e => { e.stopPropagation(); run(); }}, text);
      head.append(...(dialog ? [] : [cap('Minimize', '–', () => { el.hidden = true; drawTasks(); }), cap('Maximize', '□', () => el.classList.toggle('max'), 'maxbtn')]), cap('Close', '×', w.close, 'x'));
      /** Dropping a window on an edge, or Alt and an arrow key, fits it to the top or to half of the screen. */
      function snap(to) { if (to === 'down') return el.classList.remove('max'); el.classList.toggle('max', to === 'up'); if (to !== 'up') Object.assign(el.style, {left: to === 'left' ? '0px' : '50%', top: '0px', width: '50%', height: '100%'}); }
      el.addEventListener('keydown', e => { const to = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'}[e.key]; if (!e.altKey || !to || dialog || small()) return; e.preventDefault(); snap(to); });
      head.addEventListener('dblclick', () => !dialog && el.classList.toggle('max'));
      head.addEventListener('pointerdown', e => {
        if (e.target.closest('button') || small() && !dialog || el.classList.contains('max')) return; const x = e.clientX - el.offsetLeft, y = e.clientY - el.offsetTop; head.setPointerCapture(e.pointerId);
        const drag = m => { el.style.left = Math.max(60 - el.offsetWidth, Math.min(area.clientWidth - 60, m.clientX - x)) + 'px'; el.style.top = Math.max(0, Math.min(area.clientHeight - 32, m.clientY - y)) + 'px'; }, done = m => { head.removeEventListener('pointermove', drag); if (dialog || m.type !== 'pointerup') return; const r = area.getBoundingClientRect(); if (m.clientY <= r.top + 2) snap('up'); else if (m.clientX <= r.left + 2) snap('left'); else if (m.clientX >= r.right - 3) snap('right'); };
        head.addEventListener('pointermove', drag); head.addEventListener('pointerup', done, {once: true}); head.addEventListener('pointercancel', done, {once: true});
      });
      el.addEventListener('pointerdown', () => { if (!el.classList.contains('active')) focus(w); });
      area.append(el); el.style.width = Math.min(width, area.clientWidth - (dialog ? 12 : 0)) + 'px'; if (height) el.style.height = Math.min(height, area.clientHeight) + 'px';
      const n = windows.filter(x => !x.owner).length * 22; el.style.left = Math.max(0, Math.min((area.clientWidth - el.offsetWidth) / 2 + (dialog ? 0 : n - 20), area.clientWidth - el.offsetWidth)) + 'px'; el.style.top = Math.max(0, Math.min((area.clientHeight - el.offsetHeight) / 2 + (dialog ? 0 : n - 20), area.clientHeight - el.offsetHeight)) + 'px';
      windows.push(w); if (owner) owner.el.inert = true; focus(w); (el.querySelector('[data-focus]') || el).focus({preventScroll: true});
      if (dialog) new ResizeObserver(() => { el.style.top = Math.max(0, Math.min(el.offsetTop, area.clientHeight - el.offsetHeight)) + 'px'; }).observe(el); return w;
    }
    const buttons = (...list) => h('div', {class: 'actions'}, list);
    function alertBox(title, text, kind = 'error', owner = null, yes = null) {
      let w; const ok = h('button', {class: 'primary', 'data-focus': true, onclick: () => { w.close(); yes?.(); }}, yes ? 'Yes' : 'OK');
      w = windowed({title, icon: kind === 'warn' ? 'warn' : kind === 'info' ? 'info' : 'error', width: 420, height: 0, dialog: true, owner, body: h('div', {class: 'alert'}, h('div', {class: 'text'}, icon(kind, 32), h('p', {}, text)), buttons(ok, yes && h('button', {onclick: () => w.close()}, 'No')))}); return w;
    }
    /** Make a change to the directory or the systems. On refusal, show the reason and return false. */
    function attempt(owner, change, title = 'Active Directory Domain Services') {
      try { const r = change(), next = r.state ?? r.sys ?? r; if (next.objects) commit(sys, next); else commit(next, r.dir ?? dir); return r.id || true; }
      catch (err) { if (!(err instanceof D.DirectoryError || err instanceof S.SystemError)) throw err; alertBox(title, err.message, 'error', owner); return false; }
    }

    /* ---------- Server Manager ---------- */
    function serverManager() {
      let page = 'dash', shown = '', checked = null, w; const nav = h('nav', {class: 'smnav'}), main = h('div', {class: 'smmain'}), crumb = h('span', {}), PAGES = {dash: 'Dashboard', local: 'Local Server', all: 'All Servers', ...(dc ? {adds: 'AD DS', dns: 'DNS'} : {}), files: 'File and Storage Services'};
      const go = id => { page = id; draw(); }, soon = ['Windows PowerShell'];
      const tools = () => [...Object.entries(APPS).filter(([id, a]) => a.on && id !== 'manager' && !a.extra).map(([id, a]) => [a.title, () => launch(id)]), null, ...soon.map(t => [`${t} (not in this lab yet)`, () => {}, true])];
      const roles = dc ? ['adds', 'dns', 'files', 'local', 'all'] : ['files', 'local', 'all'];
      const table = (cols, rows) => h('div', {class: 'gridwrap'}, h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c))))))), ip = S.address(sys, device.id, net())?.ip ?? 'Not connected', running = name => name ? sys.machines[device.id].services[name] !== false : Object.entries(sys.machines[device.id].services).every(([n, on]) => on || S.later(sys, device.id, n)), SERVICE = {adds: 'Active Directory', dns: 'DNS', files: 'File Sharing'};
      const waiting = () => Object.keys(sys.machines[device.id].services).find(n => S.later(sys, device.id, n));
      const mark = (state, text) => h('span', {class: `state ${state}`}, text), WORD = {ok: 'Passed', warn: 'Warning', bad: 'Failed', skip: 'Not tested'}, service = name => table(['Service', 'Status'], [[name, running(name) ? mark('ok', 'Running') : mark('bad', 'Stopped')]]);
      /** The last check stays on screen until the next one, as a report would. Running it changes nothing. */
      function health(area) {
        const now = S.domainHealth(sys, dir, net()), rows = checked?.list.filter(x => x.area === area), bad = rows?.filter(x => x.state === 'bad').length, warn = rows?.filter(x => x.state === 'warn').length;
        return [h('p', {class: 'dim', role: 'status'}, !checked ? 'Not checked yet. The check only reads, and changes nothing.' : `${bad ? `${bad} failed` : warn ? 'No failures, with a warning' : 'All passed'}. Checked at ${checked.time}.${JSON.stringify(now) === JSON.stringify(checked.list) ? '' : ' Something has changed since then. Check again.'}`), ...(rows ? [table(['Check', 'Result', 'Details'], rows.map(x => [x.name, mark(x.state, WORD[x.state]), x.detail]))] : []),
          h('div', {class: 'actions left'}, h('button', {class: 'check', onclick: () => { checked = {list: S.domainHealth(sys, dir, net()), time: new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit', second: '2-digit'})}; draw(); main.querySelector('.check')?.focus(); }}, checked ? 'Check again' : 'Check domain health'))];
      }
      const findSelf = () => { launch('aduc'); windows.find(x => x.app === 'aduc').show(D.list(dir).find(o => o.type === 'computer' && o.name === device.id).id); };
      function draw() {
        crumb.textContent = PAGES[page]; nav.replaceChildren(...Object.entries(PAGES).map(([id, n]) => h('button', {class: id === page ? 'on' : '', 'aria-current': id === page ? 'page' : null, onclick: () => go(id)}, n)));
        const box = (title, ...x) => h('section', {class: 'tile'}, h('h3', {}, title), ...x), step = (n, t, run) => h('li', {}, h('b', {}, n), run ? h('button', {class: 'link', onclick: run}, t) : h('span', {}, t));
        const content = {
          dash: () => [h('h2', {}, 'Welcome to Server Manager'), h('div', {class: 'quick'}, h('div', {class: 'orange'}, 'Quick start'), h('ol', {}, step(1, 'Configure this local server', () => go('local')), step(2, 'Add roles and features'), step(3, 'Add other servers to manage'), step(4, 'Create a server group'), step(5, 'Connect this server to cloud services'))), h('h2', {}, 'Roles and server groups'), h('p', {class: 'dim'}, `Roles: ${roles.length - 2}  |  Server groups: 1  |  Servers total: 1`), h('div', {class: 'roles'}, roles.map(r => h('button', {class: 'role', onclick: () => go(r)}, h('b', {}, PAGES[r], h('i', {}, '1')), h('span', {class: 'ok'}, 'Manageability'), h('span', {}, 'Events'), h('span', {class: running(SERVICE[r]) ? '' : 'stopped'}, !running(SERVICE[r]) ? 'Services: stopped' : !SERVICE[r] && waiting() ? `Services: ${waiting()} starts in Lab 3` : 'Services'), h('span', {}, 'Performance'))))],
          local: () => [h('h2', {}, `Properties for ${device.id}`), box('System', table(['Setting', 'Value'], [['Computer name', device.id], ['Domain', D.DOMAIN.dns], ['Windows Defender Firewall', 'Domain: On'], ['Remote management', 'Enabled'], ['Remote Desktop', 'Disabled'], ['Ethernet', `${ip}, IPv6 enabled`], ['Operating system', 'Windows Server (training simulation)']])), box('Services', table(['Service', 'Status'], Object.entries(sys.machines[device.id].services).map(([n, on]) => [n, on ? mark('ok', 'Running') : S.later(sys, device.id, n) ? 'Not started yet' : mark('bad', 'Stopped')])), waiting() && h('p', {class: 'dim'}, `${waiting()} is off on purpose. Lab 3 starts it, when the first employee’s computer needs an address.`))],
          all: () => [h('h2', {}, 'Servers'), table(['Server name', 'IPv4 address', 'Manageability'], [[device.id, ip, 'Online']])],
          adds: () => [h('h2', {}, 'Active Directory Domain Services'), table(['Server name', 'IPv4 address', 'Manageability'], [[device.id, ip, 'Online']]), box('Domain', table(['Setting', 'Value'], [['Domain', D.DOMAIN.dns], ['NetBIOS name', D.DOMAIN.netbios], ['Domain controller', D.canonical(dir, D.list(dir).find(o => o.type === 'computer' && o.name === device.id).id)]]), h('button', {class: 'link', onclick: findSelf}, `Show ${device.id} in Active Directory Users and Computers`)), box('Services', service(SERVICE.adds)), box('Health check', ...health('ad')),
            box('Next step', h('p', {}, 'Manage accounts from Tools, Active Directory Users and Computers.'), h('button', {class: 'link', onclick: () => launch('aduc')}, 'Open Active Directory Users and Computers'))],
          dns: () => [h('h2', {}, 'DNS'), table(['Server name', 'IPv4 address', 'Manageability'], [[device.id, ip, 'Online']]), box('Zone', table(['Zone', 'Records', 'Forwarding'], [[D.DOMAIN.dns, String(sys.dns.records.length), sys.dns.forwarder ? 'On' : 'Off']]), h('button', {class: 'link', onclick: () => launch('dns')}, 'Open DNS Manager')), box('Services', service(SERVICE.dns)), box('Health check', ...health('dns'))],
          files: () => [h('h2', {}, 'File and Storage Services'), table(['Server name', 'IPv4 address', 'Manageability'], [[device.id, ip, 'Online']]), ...(APPS.disks.on ? [h('button', {class: 'link', onclick: () => launch('files')}, 'Open the shared folders on D:'), h('button', {class: 'link', onclick: () => launch('disks')}, 'Open Disk Management')] : [])]
        }; main.replaceChildren(...content[page]()); if (page !== shown) main.scrollTop = 0; shown = page;
      }
      draw(); w = windowed({app: 'manager', max: true, refresh: draw, title: 'Server Manager', icon: 'server', width: 1060, height: 620, body: h('div', {class: 'sm'}, h('div', {class: 'smtop'}, h('div', {class: 'crumb'}, h('b', {}, 'Server Manager'), ' ▸ ', crumb), h('div', {class: 'smmenu'}, menuButton('Manage', () => [['Add Roles and Features (not in this lab yet)', () => {}, true], ['Server Manager Properties (not in this lab yet)', () => {}, true]]), menuButton('Tools', tools), menuButton('View', () => [['Refresh', draw]]), menuButton('Help', () => [['About this simulation', () => alertBox('About', 'A training simulation by PrempehTech. It is not a real server and is not connected to Microsoft.', 'info', w)]]))), h('div', {class: 'smbody'}, nav, main))});
    }

    /* ---------- Active Directory Users and Computers ---------- */
    const TYPE = {user: 'User', group: 'Security Group', computer: 'Computer', ou: 'Organizational Unit', container: 'Container', domain: 'Domain'};
    const kindOf = o => o.type === 'group' ? `${o.kind} Group - ${o.scope}` : o.name === 'Builtin' && o.type === 'container' ? 'builtinDomain' : TYPE[o.type];
    function aduc() {
      const top = D.list(dir).find(o => o.type === 'domain').id; let at = top, picked = null, back = [], ahead = [], w, lastTap = {id: null, t: 0}; const openNodes = new Set([top, ...D.list(dir).filter(o => o.name === 'Headquarters').map(o => o.id)]);
      const tree = h('div', {class: 'tree', role: 'tree', 'aria-label': 'Domain folders'}), rows = h('div', {class: 'list'}), bar = h('div', {class: 'toolbar'}), status = h('div', {class: 'status'});
      const goTo = (id, keep = true) => { if (id === at) { draw(); return; } if (keep) { back.push(at); ahead = []; } at = id; picked = null; for (let p = D.get(dir, id).parent; p; p = D.get(dir, p).parent) openNodes.add(p); draw(); };
      const exists = id => Object.hasOwn(dir.objects, id);
      function activate(o) { if (D.isContainer(o)) goTo(o.id); else properties(o.id, w); }
      const newItems = parent => { const p = D.get(dir, parent); return [['New User…', () => newUser(parent, w)], ['New Group…', () => newGroup(parent, w)], ['New Organizational Unit…', () => newOu(parent, w), p.type === 'container']]; };
      function actions(o) {
        const out = []; if (D.isContainer(o)) out.push(...newItems(o.id), null);
        if (o.type === 'user') out.push(['Add to a group…', () => addToGroup(o.id, w)], [o.enabled ? 'Disable Account' : 'Enable Account', () => { if (attempt(w, () => D.update(dir, o.id, {enabled: !o.enabled}))) alertBox('Active Directory Domain Services', `Object ${o.name} has been ${o.enabled ? 'disabled' : 'enabled'}.`, 'info', w); }], ['Reset Password…', () => resetPassword(o.id, w)], null);
        if (o.type !== 'domain' && o.type !== 'container') out.push(['Move…', () => moveTo(o.id, w), o.builtin], ['Delete', () => alertBox('Active Directory Domain Services', `Are you sure you want to delete the ${TYPE[o.type]} named ‘${o.name}’?`, 'warn', w, () => attempt(w, () => D.remove(dir, o.id))), o.builtin], null);
        out.push(['Refresh', draw]); if (!['domain', 'container'].includes(o.type)) out.push(['Properties', () => properties(o.id, w)]); return out;
      }
      const target = () => D.get(dir, picked || at);
      function menuFor(el, o) { // Right-click, long press, or the keyboard menu key.
        let hold; const show = (x, y) => popup(actions(D.get(dir, o.id)), x, y);
        el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); clearTimeout(hold); lastTap = {id: null, t: 0}; el.click(); lastTap = {id: null, t: 0}; const r = el.getBoundingClientRect(); show(e.clientX || r.left + 30, e.clientY || r.bottom); });
        el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { const {clientX: x, clientY: y} = e; hold = setTimeout(() => { picked = o.id === at ? null : o.id; show(x, y); }, 550); } }); for (const n of ['pointerup', 'pointercancel', 'pointermove']) el.addEventListener(n, () => clearTimeout(hold));
      }
      function node(o, level) {
        const kids = D.children(dir, o.id).filter(D.isContainer).sort((a, b) => a.name.localeCompare(b.name)), isOpen = openNodes.has(o.id);
        const line = h('div', {class: `node ${o.id === at ? 'on' : ''}`, role: 'treeitem', 'aria-level': level + 1, 'aria-selected': String(o.id === at), 'aria-expanded': kids.length ? String(isOpen) : null, tabindex: o.id === at ? 0 : -1, 'data-id': o.id, onclick: () => goTo(o.id), onkeydown: e => {
          const all = [...tree.querySelectorAll('.node')], i = all.indexOf(e.currentTarget), to = {ArrowDown: all[i + 1], ArrowUp: all[i - 1]}[e.key]; if (to) { e.preventDefault(); goTo(to.dataset.id); tree.querySelector('.on')?.focus(); } if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); openNodes[e.key === 'ArrowRight' ? 'add' : 'delete'](o.id); drawTree(); tree.querySelector('.on')?.focus(); }
        }}, h('span', {class: 'twist', onclick: e => { e.stopPropagation(); if (kids.length) { isOpen ? openNodes.delete(o.id) : openNodes.add(o.id); drawTree(); } }}, kids.length ? (isOpen ? '⌄' : '›') : ''), icon(o.type), h('span', {}, o.name));
        line.style.paddingInlineStart = 4 + level * 16 + 'px'; menuFor(line, o); return [line, ...(isOpen ? kids.flatMap(k => node(k, level + 1)) : [])];
      }
      const drawTree = () => tree.replaceChildren(h('div', {class: 'node root'}, icon('aduc'), h('span', {}, `Active Directory Users and Computers [${device.id}]`)), ...node(D.get(dir, top), 1));
      function draw() {
        if (!exists(at)) at = top; if (picked && !exists(picked)) picked = null; back = back.filter(exists); ahead = ahead.filter(exists); drawTree();
        const items = D.children(dir, at).sort((a, b) => a.name.localeCompare(b.name));
        rows.replaceChildren(h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, ['Name', 'Type', 'Description'].map(c => h('th', {}, c)))), h('tbody', {}, items.map(o => {
          const tr = h('tr', {tabindex: 0, class: o.id === picked ? 'on' : '', 'data-id': o.id, 'aria-selected': String(o.id === picked), onclick: () => { const now = Date.now(), twice = lastTap.id === o.id && now - lastTap.t < 500; lastTap = {id: o.id, t: now}; picked = o.id; rows.querySelectorAll('tr').forEach(r => { r.classList.toggle('on', r.dataset.id === picked); }); drawBar(); if (twice) { lastTap.id = null; activate(D.get(dir, o.id)); } }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); activate(o); } if (e.key === 'ArrowDown') tr.nextElementSibling?.focus(); if (e.key === 'ArrowUp') tr.previousElementSibling?.focus(); if (e.key === 'Delete' && !o.builtin) actions(o).find(i => i?.[0] === 'Delete')?.[1](); }}, h('td', {}, h('span', {class: 'cell'}, icon(o.type, 16, o.type === 'user' && !o.enabled), o.name)), h('td', {}, kindOf(o)), h('td', {}, o.description || '')); menuFor(tr, o); return tr;
        }))), items.length ? '' : h('p', {class: 'empty'}, 'There are no items to show in this view.'));
        status.textContent = `${items.length} object${items.length === 1 ? '' : 's'}`; drawBar();
      }
      function drawBar() {
        const b = (label, ic, run, off) => h('button', {title: label, 'aria-label': label, disabled: Boolean(off), onclick: run}, icon(ic, 18)), up = D.get(dir, at).parent;
        bar.replaceChildren(b('Back', 'back', () => { ahead.push(at); goTo(back.pop(), false); }, !back.length), b('Forward', 'next', () => { back.push(at); goTo(ahead.pop(), false); }, !ahead.length), b('Up one level', 'up', () => goTo(up), !up), h('i'), b('Properties', 'props', () => properties(picked, w), !picked || !['user', 'group', 'computer', 'ou'].includes(D.get(dir, picked).type)), b('Refresh', 'refresh', draw), h('i'), b('Create a new user in this folder', 'user', () => newUser(at, w)), b('Create a new group in this folder', 'group', () => newGroup(at, w)), b('Create a new organizational unit in this folder', 'ou', () => newOu(at, w), D.get(dir, at).type === 'container'), b('Find', 'find', () => findBox(w, id => { goTo(D.get(dir, id).parent); picked = id; draw(); })));
      }
      draw(); w = windowed({app: 'aduc', title: 'Active Directory Users and Computers', icon: 'aduc', width: 940, height: 540, refresh: draw, body: h('div', {class: 'mmc'}, h('div', {class: 'menubar'}, menuButton('File', () => [['Exit', () => w.close()]]), menuButton('Action', () => actions(target())), menuButton('View', () => [['Refresh', draw]]), menuButton('Help', () => [['How to use this console', () => alertBox('Help', 'Choose a folder on the left. Right-click or press and hold an item for actions, or select it and use the Action menu. Double-click an account for its properties.', 'info', w)]])), bar, h('div', {class: 'split'}, tree, rows), status)}); w.show = id => { goTo(D.get(dir, id).parent); picked = id; draw(); };
    }

    /* ---------- directory dialogs ---------- */
    let serial = 0;
    const field = (label, input) => { input.id ||= `f${++serial}`; return h('div', {class: 'field'}, h('label', {htmlFor: input.id}, label), input); };
    const textbox = (value = '', extra = {}) => h('input', {type: 'text', value, autocomplete: 'off', spellcheck: false, ...extra}), secret = () => textbox('', {type: 'password'}), tick2 = (label, checked = false, extra = {}) => { const box = h('input', {type: 'checkbox', checked, ...extra}); return {box, el: h('label', {class: 'check'}, box, label)}; };
    function dialog(title, ic, width, owner, body) { return windowed({title, icon: ic, width, height: 0, dialog: true, owner, body}); }
    const where = parent => h('p', {class: 'where'}, icon('ou', 26), `Create in: ${D.canonical(dir, parent)}`);
    function newUser(parent, owner) {
      const first = textbox('', {'data-focus': true}), last = textbox(), full = textbox(), logon = textbox('', {autocapitalize: 'off'}), old = h('output', {}, `${D.DOMAIN.netbios}\\`), p1 = secret(), p2 = secret(), must = tick2('User must change password at next logon', true), off = tick2('Account is disabled'), body = h('div', {class: 'form'}); let typed = false, w;
      full.oninput = () => { typed = true; }; first.oninput = last.oninput = () => { if (!typed) full.value = `${first.value} ${last.value}`.trim(); }; logon.oninput = () => { old.textContent = `${D.DOMAIN.netbios}\\${logon.value}`; };
      const cancel = () => h('button', {onclick: () => w.close()}, 'Cancel');
      const step1 = () => { body.replaceChildren(where(parent), field('First name:', first), field('Last name:', last), field('Full name:', full), h('div', {class: 'field'}, h('label', {htmlFor: logon.id ||= 'newlogon'}, 'User logon name:'), h('div', {class: 'join'}, logon, h('span', {}, `@${D.DOMAIN.dns}`))), field('User logon name (pre-Windows 2000):', old), buttons(h('button', {class: 'primary', onclick: () => {
        // Check the names now, as the real wizard does, by trying the change with a password that is known to be acceptable.
        try { D.addUser(dir, parent, {first: first.value, last: last.value, name: full.value, logon: logon.value, password: 'Zz9-check-only'}); step2(); } catch (err) { alertBox('Active Directory Domain Services', err.message, 'error', w); }
      }}, 'Next >'), cancel())); first.focus(); };
      const step2 = () => { body.replaceChildren(where(parent), field('Password:', p1), field('Confirm password:', p2), must.el, off.el, h('p', {class: 'dim'}, 'Make one up. Never type a real password.'), buttons(h('button', {onclick: step1}, '< Back'), h('button', {class: 'primary', onclick: () => { if (p1.value !== p2.value) return alertBox('Active Directory Domain Services', 'The passwords do not match.', 'error', w); step3(); }}, 'Next >'), cancel())); p1.focus(); };
      const step3 = () => { const finish = h('button', {class: 'primary', onclick: () => { if (attempt(w, () => D.addUser(dir, parent, {first: first.value, last: last.value, name: full.value, logon: logon.value, password: p1.value, mustChange: must.box.checked, disabled: off.box.checked}))) w.close(); }}, 'Finish'); body.replaceChildren(where(parent), h('p', {}, 'When you click Finish, the following object will be created:'), h('pre', {class: 'summary'}, [`Full name: ${full.value}`, `User logon name: ${logon.value}@${D.DOMAIN.dns}`, ...(must.box.checked ? ['The user must change the password at next logon.'] : []), ...(off.box.checked ? ['The account is disabled.'] : [])].join('\n')), buttons(h('button', {onclick: step2}, '< Back'), finish, cancel())); finish.focus(); };
      step1(); w = dialog('New Object - User', 'user', 450, owner, body);
    }
    function newOu(parent, owner) { const name = textbox('', {'data-focus': true}); let w; const ok = () => { if (attempt(w, () => D.addOu(dir, parent, name.value))) w.close(); }; name.onkeydown = e => { if (e.key === 'Enter') ok(); }; w = dialog('New Object - Organizational Unit', 'ou', 430, owner, h('div', {class: 'form'}, where(parent), field('Name:', name), buttons(h('button', {class: 'primary', onclick: ok}, 'OK'), h('button', {onclick: () => w.close()}, 'Cancel')))); }
    function newGroup(parent, owner) {
      const name = textbox('', {'data-focus': true}), radios = (legend, id, options, chosen) => h('fieldset', {}, h('legend', {}, legend), options.map(o => h('label', {class: 'check'}, h('input', {type: 'radio', name: id, value: o, checked: o === chosen}), o))); let w; const scope = radios('Group scope', 'scope', ['Domain local', 'Global', 'Universal'], 'Global'), kind = radios('Group type', 'kind', ['Security', 'Distribution'], 'Security');
      w = dialog('New Object - Group', 'group', 450, owner, h('div', {class: 'form'}, where(parent), field('Group name:', name), h('div', {class: 'two'}, scope, kind), buttons(h('button', {class: 'primary', onclick: () => { if (attempt(w, () => D.addGroup(dir, parent, name.value, scope.querySelector(':checked').value, kind.querySelector(':checked').value))) w.close(); }}, 'OK'), h('button', {onclick: () => w.close()}, 'Cancel'))));
    }
    function resetPassword(id, owner) {
      const u = D.get(dir, id), a = secret(), b = secret(), must = tick2('User must change password at next logon', true), un = tick2('Unlock the user’s account', u.locked); a.dataset.focus = ''; let w;
      w = dialog('Reset Password', 'user', 430, owner, h('div', {class: 'form'}, field('New password:', a), field('Confirm password:', b), must.el, un.el, h('p', {class: 'dim'}, `Account lockout status on this domain controller: ${u.locked ? 'Locked out' : 'Unlocked'}. Make up a password; never type a real one.`), buttons(h('button', {class: 'primary', onclick: () => { if (a.value !== b.value) return alertBox('Active Directory Domain Services', 'The passwords do not match.', 'error', w); if (attempt(w, () => D.setPassword(dir, id, a.value, {mustChange: must.box.checked, unlock: un.box.checked}))) { w.close(); alertBox('Active Directory Domain Services', `The password for ${u.name} has been changed.`, 'info', owner); } }}, 'OK'), h('button', {onclick: () => w.close()}, 'Cancel'))));
    }
    function choose(title, label, items, owner, done) {
      const select = h('select', {size: 9, 'data-focus': true}, items.map(o => h('option', {value: o.id}, o.label))); let w; const ok = () => { if (select.value) { const v = select.value; w.close(); done(v); } }; select.ondblclick = ok; const go = h('button', {class: 'primary', disabled: true, onclick: ok}, 'OK'); select.onchange = () => { go.disabled = !select.value; };
      w = dialog(title, 'ou', 440, owner, h('div', {class: 'form'}, h('div', {class: 'stack'}, h('label', {htmlFor: select.id = `f${++serial}`}, label), select), buttons(go, h('button', {onclick: () => w.close()}, 'Cancel'))));
    }
    const folders = () => D.list(dir).filter(D.isContainer).map(o => ({id: o.id, label: D.canonical(dir, o.id)})).sort((a, b) => a.label.localeCompare(b.label));
    const moveTo = (id, owner) => choose('Move', 'Move object into container:', folders().filter(f => f.id !== D.get(dir, id).parent && f.id !== id), owner, to => attempt(owner, () => D.move(dir, id, to)));
    const addToGroup = (id, owner, then) => choose('Select Groups', 'Select a group:', D.list(dir).filter(o => o.type === 'group' && !o.members.includes(id)).map(o => ({id: o.id, label: o.name})).sort((a, b) => a.label.localeCompare(b.label)), owner, g => { if (then) return then(g); if (attempt(owner, () => D.setMember(dir, g, id, true))) alertBox('Active Directory Domain Services', 'The Add to Group operation was successfully completed.', 'info', owner); });
    function findBox(owner, done) {
      const q = textbox('', {'data-focus': true}), out = h('div', {class: 'found'}); let w; const search = () => { const t = q.value.trim().toLowerCase(), hits = t ? D.list(dir).filter(o => ['user', 'group', 'computer'].includes(o.type) && (o.name.toLowerCase().includes(t) || o.logon?.toLowerCase().includes(t))) : []; out.replaceChildren(...hits.map(o => h('button', {class: 'hit', onclick: () => { w.close(); done(o.id); }}, icon(o.type), `${o.name}  (${D.canonical(dir, o.parent)})`)), ...(t && !hits.length ? [h('p', {class: 'dim'}, 'No items match the current search.')] : [])); }; q.oninput = search;
      w = dialog('Find Users, Contacts, and Groups', 'find', 480, owner, h('div', {class: 'form'}, field('Name:', q), out, buttons(h('button', {onclick: () => w.close()}, 'Close'))));
    }

    function properties(id, owner) {
      const o = D.get(dir, id); let w, members = null; const draft = {}, tabs = h('div', {class: 'tabs', role: 'tablist'}), pane = h('div', {class: 'pane', role: 'tabpanel'}); let unlockIt = false;
      const bind = (key, extra = {}) => textbox(draft[key] ?? o[key] ?? '', {...extra, oninput: e => { draft[key] = e.target.value; applyBtn.disabled = false; }}), heading = () => h('div', {class: 'heading'}, icon(o.type, 34, o.type === 'user' && !o.enabled), h('b', {}, o.name)), touch = () => { applyBtn.disabled = false; };
      const groupIds = () => members ?? D.groupsOf(dir, id).map(g => g.id);
      function pickList(label, ids, addText, onAdd, onRemove) {
        const select = h('select', {size: 7, id: `f${++serial}`}, ids.map(x => h('option', {value: x}, `${D.get(dir, x).name}   (${D.canonical(dir, D.get(dir, x).parent)})`)));
        return h('div', {class: 'stack'}, h('label', {htmlFor: select.id}, label), select, h('div', {class: 'actions left'}, h('button', {onclick: onAdd}, addText), h('button', {onclick: () => { if (select.value) onRemove(select.value); }}, 'Remove')));
      }
      const PANES = {
        user: {
          General: () => [heading(), field('First name:', bind('first')), field('Last name:', bind('last')), field('Description:', bind('description')), field('Office:', bind('office')), field('Telephone number:', bind('phone')), field('E-mail:', bind('email'))],
          Account: () => { const must = tick2('User must change password at next logon', draft.mustChange ?? o.mustChange, {onchange: e => { draft.mustChange = e.target.checked; touch(); }}), off = tick2('Account is disabled', !(draft.enabled ?? o.enabled), {onchange: e => { draft.enabled = !e.target.checked; touch(); }}), un = tick2(o.locked ? 'Unlock account. This account is currently locked out.' : 'Unlock account', unlockIt, {disabled: !o.locked, onchange: e => { unlockIt = e.target.checked; touch(); }}); return [field('User logon name:', h('output', {}, `${o.logon}@${D.DOMAIN.dns}`)), field('Pre-Windows 2000:', h('output', {}, `${D.DOMAIN.netbios}\\${o.logon}`)), un.el, h('fieldset', {}, h('legend', {}, 'Account options'), must.el, off.el)]; },
          Organization: () => [field('Job title:', bind('title')), field('Department:', bind('department')), field('Company:', bind('company'))],
          'Member Of': () => [pickList('Member of:', groupIds(), 'Add…', () => addToGroup(id, w, g => { members = [...new Set([...groupIds(), g])]; touch(); show('Member Of'); }), g => { members = groupIds().filter(x => x !== g); touch(); show('Member Of'); })]
        },
        group: {General: () => [heading(), field('Description:', bind('description')), field('Group scope:', h('output', {}, o.scope)), field('Group type:', h('output', {}, o.kind))], Members: () => [pickList('Members:', members ?? o.members, 'Add…', () => choose('Select Users, Computers, or Groups', 'Select an object:', D.list(dir).filter(x => ['user', 'group', 'computer'].includes(x.type) && x.id !== id && !(members ?? D.get(dir, id).members).includes(x.id)).map(x => ({id: x.id, label: x.name})).sort((a, b) => a.label.localeCompare(b.label)), w, m => { members = [...(members ?? o.members), m]; touch(); show('Members'); }), m => { members = (members ?? o.members).filter(x => x !== m); touch(); show('Members'); })]},
        computer: {General: () => [heading(), field('DNS name:', h('output', {}, `${o.name.toLowerCase()}.${D.DOMAIN.dns}`)), field('Role:', h('output', {}, o.role)), field('Description:', bind('description'))], 'Operating System': () => [field('Name:', h('output', {}, o.os))]},
        ou: {General: () => [heading(), field('Description:', bind('description'))]}
      };
      PANES[o.type].Object = () => [field('Canonical name:', h('output', {}, D.canonical(dir, id))), field('Distinguished name:', h('output', {}, D.distinguished(dir, id)))];
      const names = Object.keys(PANES[o.type]);
      function show(name) { tabs.replaceChildren(...names.map(n => h('button', {role: 'tab', 'aria-selected': String(n === name), class: n === name ? 'on' : '', onclick: () => show(n)}, n))); pane.replaceChildren(...PANES[o.type][name]()); }
      function apply() {
        const ok = attempt(w, () => { // One change: either everything on every tab is saved, or nothing is.
          let next = Object.keys(draft).length ? D.update(dir, id, draft) : dir; if (unlockIt) next = D.unlock(next, id);
          if (members && o.type === 'user') { const had = D.groupsOf(dir, id).map(g => g.id); for (const g of members.filter(x => !had.includes(x))) next = D.setMember(next, g, id, true); for (const g of had.filter(x => !members.includes(x))) next = D.setMember(next, g, id, false); }
          if (members && o.type === 'group') { const had = D.get(dir, id).members; for (const m of members.filter(x => !had.includes(x))) next = D.setMember(next, id, m, true); for (const m of had.filter(x => !members.includes(x))) next = D.setMember(next, id, m, false); } return next;
        }); if (ok) { Object.assign(o, D.get(dir, id)); for (const k of Object.keys(draft)) delete draft[k]; members = null; unlockIt = false; applyBtn.disabled = true; } return ok;
      }
      const applyBtn = h('button', {disabled: true, onclick: apply}, 'Apply'); show(names[0]);
      w = dialog(`${o.name} Properties`, o.type, 460, owner, h('div', {class: 'form props'}, tabs, pane, buttons(h('button', {class: 'primary', 'data-focus': true, onclick: () => { if (applyBtn.disabled || apply()) w.close(); }}, 'OK'), h('button', {onclick: () => w.close()}, 'Cancel'), applyBtn)));
    }

    const kit = Object.freeze({h, icon, device, server, windowed, dialog, alertBox, act: (owner, change, title = 'Windows') => attempt(owner, change, title), commit, field, textbox, check: tick2, secret, buttons, popup, menuButton, choose, net, sys: () => sys, dir: () => dir, token: () => token, user: () => account, active: () => shadow.activeElement, top: () => windows.find(w => w.el.classList.contains('active')) ?? null, windows: () => windows.filter(w => !w.owner), personal: mySettings, WALLPAPERS, wallpaper});

    if (power === false) screen.replaceChildren(h('div', {class: 'dark'}, h('p', {}, `${device.id} has no power.`), h('button', {'data-focus': true, onclick: leave}, 'Step away'))); else lock();
    return Object.freeze({close: leaveQuietly});
  }
  function zoneOnline(zone, snapshot) {
    const current = sys ?? load(SYSTEMS, S.valid, () => fresh());
    return S.zoneOnline(current, zone, snapshot);
  }
  /** Load the saved lab when no screen has done it yet, and give machines that were just plugged in an address. */
  function wake(snapshot) {
    if (!sys) { dir = load(KEY, D.valid, D.create); sys = load(SYSTEMS, S.valid, () => fresh(dir)); } if (!snapshot) return;
    reading = () => snapshot; commit(S.enroll(Object.keys(sys.machines).reduce((all, id) => { if (!S.address(all, id, snapshot)?.auto) return all; const r = S.renew(all, id, snapshot); return r.ok ? r.sys : all; }, sys), snapshot), dir, true);
  }
  /** The building may call this after a change to power or cabling, so the event logs carry the time it happened. */
  const observe = snapshot => wake(snapshot);
  /** The domain controller’s health for the building to read: {ok, checks}. See PrempehSystems.domainHealth. */
  const domainHealth = snapshot => { wake(snapshot); const checks = S.domainHealth(sys, dir, snapshot); return {ok: !checks.some(c => c.state === 'bad'), checks}; };
  /** What a printer's own panel shows: {pages, state, message, waiting}. Also lets waiting documents print while no screen is open. */
  function printer(id, snapshot = null) {
    wake(snapshot); commit(window.PrempehPrinting.advance(sys, snapshot), dir, true); return window.PrempehPrinting.panel(sys, snapshot, id);
  }
  function trainingState() {
    if (!training) return null;
    wake();
    return {sys, dir};
  }
  function completeAssignment(id) {
    if (!training || !['domain','identity','client'].includes(id)) return;
    const mark = id === 'domain' ? 'verified' : id;
    commit({...sys, deployment: {...sys.deployment, [mark]: true}});
  }
  window.PrempehDesktop = Object.freeze({open, reset, zoneOnline, printer, observe, domainHealth, trainingState, completeAssignment});
})();
