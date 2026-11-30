/* Real-tool workflows.
   Replaces each supported console's shortcut form with the navigation a technician uses on a real
   Windows Server: Control Panel paths, MMC trees, right-click menus, wizards and property sheets.
   Every object is clickable, so learners can make (and recover from) real mistakes.
   Scoring is unchanged: actions are translated into the lab's existing task fields and submitted
   through the existing Apply / Validate control, so validation, evidence and points stay identical. */
(() => {
  'use strict';
  const lab = () => window.PrempehDesktopLab;
  const rt = () => lab().getRuntime();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const code = s => '<code>' + esc(s) + '</code>';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const norm = s => String(s ?? '').trim().toLowerCase();
  const desktop = () => document.getElementById('vmDesktop');
  const MODULES = {};

  /* ------------------------------------------------------------------ task bridge */
  function tasksOf(app) { return rt().current?.data?.tasks?.filter(t => t.app === app && t.type !== 'command') || []; }
  function done(id) { return !!rt().taskState[id]; }
  /* Write values into the lab's own (hidden) task form and press its Apply / Validate button. */
  function commit(task, values) {
    const win = document.querySelector(`.vm-window[data-app="${task.app}"]`);
    if (!win) return false;
    for (const [key] of task.fields) {
      const field = win.querySelector(`[data-field="${task.id}:${key}"]`);
      if (!field) continue;
      const value = values[key] ?? '';
      if (field.tagName === 'SELECT' && value && ![...field.options].some(o => o.value === value || o.textContent === value)) field.append(new Option(value, value));
      field.value = value;
      field.dispatchEvent(new Event('input', {bubbles: true}));
      field.dispatchEvent(new Event('change', {bubbles: true}));
    }
    win.querySelector(`[data-submit-task="${task.id}"]`)?.click();
    return done(task.id);
  }

  /* ------------------------------------------------------------------ Win32 widgets */
  let zTop = 30000;
  function dialog({id, title, html, width = 420, owner, icon, onClose}) {
    closeDialog(id);
    const dlg = document.createElement('section');
    dlg.className = 'rt-dlg'; dlg.dataset.rtDlg = id; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', title);
    dlg.style.width = width + 'px'; dlg.style.zIndex = ++zTop;
    dlg.innerHTML = `<header class="rt-dlg-title">${icon ? `<img src="/assets/desktop-icons/${icon}.svg" alt="">` : ''}<span>${esc(title)}</span><button type="button" class="rt-dlg-x" aria-label="Close" data-rt-close></button></header><div class="rt-dlg-body">${html}</div>`;
    const app = owner?.closest?.('[data-rt-app]')?.dataset.rtApp || owner?.closest?.('.vm-window')?.dataset.app;
    if (app) dlg.dataset.rtApp = app;
    const host = desktop() || document.body;
    host.append(dlg);
    const ref = owner?.getBoundingClientRect?.() || host.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const left = Math.max(8, Math.min(hostRect.width - width - 8, ref.left - hostRect.left + 60 + ($$('.rt-dlg', host).length - 1) * 24));
    const top = Math.max(8, Math.min(hostRect.height - dlg.offsetHeight - 50, ref.top - hostRect.top + 50 + ($$('.rt-dlg', host).length - 1) * 24));
    dlg.style.left = left + 'px'; dlg.style.top = top + 'px';
    dlg.addEventListener('pointerdown', () => { dlg.style.zIndex = ++zTop; });
    dlg.querySelector('[data-rt-close]').onclick = () => { closeDialog(id); onClose?.(); };
    drag(dlg, dlg.querySelector('.rt-dlg-title'));
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeDialog(id); onClose?.(); } });
    setTimeout(() => dlg.querySelector('input:not([disabled]):not([type=radio]):not([type=checkbox]),select,button:not([data-rt-close])')?.focus(), 0);
    return dlg;
  }
  function closeDialog(id) { $$(`.rt-dlg[data-rt-dlg="${id}"]`).forEach(d => d.remove()); }
  function drag(el, handle) {
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
      const move = ev => { el.style.left = ox + ev.clientX - sx + 'px'; el.style.top = Math.max(0, oy + ev.clientY - sy) + 'px'; };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  }
  function msgbox(title, text, {icon = 'info', owner, buttons = ['OK']} = {}) {
    return new Promise(resolve => {
      const id = 'msg-' + Date.now();
      const dlg = dialog({id, title, owner, width: 380, html: `<div class="rt-msg"><i class="rt-ico-${icon}"></i><p>${esc(text)}</p></div><footer class="rt-btns">${buttons.map((b, i) => `<button type="button" data-rt-msg="${esc(b)}" ${i ? '' : 'class="rt-default"'}>${esc(b)}</button>`).join('')}</footer>`});
      dlg.classList.add('rt-msgbox');
      $$('[data-rt-msg]', dlg).forEach(b => b.onclick = () => { closeDialog(id); resolve(b.dataset.rtMsg); });
    });
  }
  function menu(x, y, items, onPick) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'rt-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = items.map(it => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-rt-cmd="${esc(it.cmd)}" ${it.disabled ? 'disabled' : ''} ${it.sub ? 'data-rt-sub="1"' : ''}>${it.bold ? `<b>${esc(it.label)}</b>` : esc(it.label)}${it.sub ? '<span>▸</span>' : ''}</button>`).join('');
    const host = desktop() || document.body; host.append(m);
    const r = host.getBoundingClientRect();
    m.style.left = Math.min(x - r.left, r.width - m.offsetWidth - 4) + 'px';
    m.style.top = Math.min(y - r.top, r.height - m.offsetHeight - 44) + 'px';
    m.style.zIndex = ++zTop;
    $$('button', m).forEach(b => {
      const item = items.find(i => i !== '-' && i.cmd === b.dataset.rtCmd);
      b.onclick = e => {
        e.stopPropagation();
        if (item.sub) { const br = b.getBoundingClientRect(); menu(br.right - 2, br.top, item.sub, onPick); return; }
        closeMenu(); onPick(item.cmd);
      };
    });
    m.querySelector('button:not([disabled])')?.focus();
    return m;
  }
  function closeMenu() { $$('.rt-menu').forEach(m => m.remove()); }
  addEventListener('pointerdown', e => { if (!e.target.closest('.rt-menu')) closeMenu(); }, true);
  addEventListener('keydown', e => {
    const m = $('.rt-menu:last-of-type'); if (!m) return;
    if (e.key === 'Escape') { closeMenu(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const b = $$('button:not([disabled])', m); const i = b.indexOf(document.activeElement);
      b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length]?.focus(); e.preventDefault();
    }
  });
  const isIp = v => /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(v).trim());

  /* ================================================================== NETWORK CONNECTIONS
     Control Panel ▸ Network and Internet ▸ Network and Sharing Center ▸ Change adapter settings
     ▸ Ethernet0 ▸ Properties ▸ Internet Protocol Version 4 (TCP/IPv4) ▸ Properties */
  MODULES.network = (() => {
    const ADAPTER = 'Ethernet0', NIC = 'Intel(R) 82574L Gigabit Network Connection';
    const views = {
      home: {title: 'Control Panel', crumbs: ['Control Panel']},
      net: {title: 'Network and Internet', crumbs: ['Control Panel', 'Network and Internet']},
      nsc: {title: 'Network and Sharing Center', crumbs: ['Control Panel', 'Network and Internet', 'Network and Sharing Center']},
      ncpa: {title: 'Network Connections', crumbs: ['Control Panel', 'Network and Internet', 'Network Connections']}
    };
    const hostTask = () => tasksOf('network').find(t => t.fields.some(([k]) => k === 'host'));
    function state(win) {
      if (!win._rtNet) win._rtNet = {view: 'home', history: [], fwd: [], host: hostTask() ? '' : 'PC-01', cfg: {mode: 'auto', ip: '', mask: '', gateway: '', dnsMode: 'auto', dns: '', alt: ''}, staged: null, selected: false};
      return win._rtNet;
    }
    function go(win, view, push = true) {
      const s = state(win); if (push && s.view !== view) { s.history.push(s.view); s.fwd = []; }
      s.view = view; render(win);
    }
    function render(win) {
      const s = state(win), body = win.querySelector('.vm-app-body'); if (!body) return;
      let root = body.querySelector(':scope > .rt-root');
      if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-explorer'; body.prepend(root); }
      const v = views[s.view];
      const title = win.querySelector('.vm-title-left span:last-child'); if (title) title.textContent = v.title + (s.host && s.host !== 'PC-01' ? ` (${s.host})` : '');
      const crumbs = v.crumbs.map((c, i) => `<button type="button" data-rt-crumb="${i}">${esc(c)}</button>`).join('<span>›</span>');
      root.innerHTML = `<div class="rt-addr"><button type="button" class="rt-nav-back" data-rt-nav="back" aria-label="Back" ${s.history.length ? '' : 'disabled'}></button><button type="button" class="rt-nav-fwd" data-rt-nav="fwd" aria-label="Forward" ${s.fwd.length ? '' : 'disabled'}></button><button type="button" class="rt-nav-up" data-rt-nav="up" aria-label="Up one level" ${s.view === 'home' ? 'disabled' : ''}></button><div class="rt-crumbs"><i class="rt-cp-ico"></i>${crumbs}</div><input class="rt-search" placeholder="Search Control Panel" aria-label="Search Control Panel"></div><div class="rt-page">${page(s)}</div>`;
      wire(win, root);
    }
    function page(s) {
      if (!s.host) return '<div class="rt-empty">Connect to the server with Remote Desktop first.</div>';
      if (s.view === 'home') return `<h1 class="rt-cp-h">Adjust your computer’s settings</h1><div class="rt-cp-cats">${[
        ['system', 'System and Security', ['Review your computer’s status', 'Allow an app through Windows Firewall']],
        ['network', 'Network and Internet', ['View network status and tasks']],
        ['hardware', 'Hardware', ['View devices and printers', 'Add a device']],
        ['programs', 'Programs', ['Uninstall a program', 'Turn Windows features on or off']],
        ['users', 'User Accounts', ['Change account type']],
        ['appearance', 'Appearance and Personalization', []],
        ['clock', 'Clock and Region', ['Change date, time, or number formats']],
        ['ease', 'Ease of Access', ['Let Windows suggest settings', 'Optimize visual display']]
      ].map(([id, name, links]) => `<div class="rt-cp-cat"><i class="rt-cat-${id}"></i><div><button type="button" class="rt-link rt-link-h" data-rt-go="${id === 'network' ? 'net' : 'nop'}" data-rt-cat="${id}">${name}</button>${links.map(l => `<button type="button" class="rt-link" data-rt-go="${l === 'View network status and tasks' ? 'nsc' : 'nop'}">${l}</button>`).join('')}</div></div>`).join('')}</div>`;
      if (s.view === 'net') return `<div class="rt-cp-side"><button type="button" class="rt-link" data-rt-go="home">Control Panel Home</button><b>System and Security</b><b class="cur">Network and Internet</b><b>Hardware</b><b>Programs</b><b>User Accounts</b></div><div class="rt-cp-main"><div class="rt-cp-sec"><i class="rt-cat-nsc"></i><div><button type="button" class="rt-link rt-link-h" data-rt-go="nsc">Network and Sharing Center</button><button type="button" class="rt-link" data-rt-go="nsc">View network status and tasks</button><button type="button" class="rt-link" data-rt-go="nop">Connect to a network</button><button type="button" class="rt-link" data-rt-go="nop">View network computers and devices</button></div></div><div class="rt-cp-sec"><i class="rt-cat-inet"></i><div><button type="button" class="rt-link rt-link-h" data-rt-go="nop">Internet Options</button><button type="button" class="rt-link" data-rt-go="nop">Change your homepage</button><button type="button" class="rt-link" data-rt-go="nop">Manage browser add-ons</button><button type="button" class="rt-link" data-rt-go="nop">Delete browsing history and cookies</button></div></div></div>`;
      if (s.view === 'nsc') return `<div class="rt-cp-side"><button type="button" class="rt-link" data-rt-go="home">Control Panel Home</button><button type="button" class="rt-link" data-rt-go="ncpa" data-rt-cmd="adapter-settings">Change adapter settings</button><button type="button" class="rt-link" data-rt-go="nop">Change advanced sharing settings</button></div><div class="rt-cp-main"><h1 class="rt-cp-h">View your basic network information and set up connections</h1><h3 class="rt-cp-sub">View your active networks</h3><div class="rt-nsc-net"><div><b>corp.local</b><span>Domain network</span></div><dl><dt>Access type:</dt><dd>${s.applied ? 'Internet' : 'No network access'}</dd><dt>Connections:</dt><dd><i class="rt-mini-eth"></i><button type="button" class="rt-link" data-rt-status="1">${ADAPTER}</button></dd></dl></div><h3 class="rt-cp-sub">Change your networking settings</h3><div class="rt-cp-sec small"><i class="rt-cat-setup"></i><div><button type="button" class="rt-link rt-link-h" data-rt-go="nop">Set up a new connection or network</button><span>Set up a broadband, dial-up, or VPN connection; or set up a router or access point.</span></div></div><div class="rt-cp-sec small"><i class="rt-cat-trouble"></i><div><button type="button" class="rt-link rt-link-h" data-rt-go="nop">Troubleshoot problems</button><span>Diagnose and repair network problems, or get troubleshooting information.</span></div></div></div>`;
      return `<div class="rt-ncpa-bar"><button type="button" data-rt-bar="organize">Organize ▾</button>${s.selected ? '<button type="button" data-rt-bar="disable">Disable this network device</button><button type="button" data-rt-bar="diagnose">Diagnose this connection</button><button type="button" data-rt-bar="rename">Rename this connection</button><button type="button" data-rt-bar="status">View status of this connection</button><button type="button" data-rt-bar="props">Change settings of this connection</button>' : ''}</div><div class="rt-ncpa"><button type="button" class="rt-adapter ${s.selected ? 'sel' : ''}" data-rt-adapter="${ADAPTER}"><i class="rt-big-eth"></i><span><b>${ADAPTER}</b><span>${s.applied ? 'corp.local' : 'Unidentified network'}</span><span>${NIC}</span></span></button></div><div class="rt-statusline">1 item${s.selected ? ' &nbsp; 1 item selected' : ''}</div>`;
    }
    function wire(win, root) {
      const s = state(win);
      $$('[data-rt-nav]', root).forEach(b => b.onclick = () => {
        const nav = b.dataset.rtNav;
        if (nav === 'back' && s.history.length) { s.fwd.push(s.view); s.view = s.history.pop(); render(win); }
        else if (nav === 'fwd' && s.fwd.length) { s.history.push(s.view); s.view = s.fwd.pop(); render(win); }
        else if (nav === 'up') go(win, s.view === 'nsc' || s.view === 'ncpa' ? 'net' : 'home');
      });
      $$('[data-rt-crumb]', root).forEach(b => b.onclick = () => go(win, ['home', 'net', s.view === 'ncpa' ? 'ncpa' : 'nsc'][+b.dataset.rtCrumb]));
      $$('[data-rt-go]', root).forEach(b => b.onclick = () => {
        if (b.dataset.rtGo === 'nop') { msgbox(b.textContent.trim(), 'This page is not part of the current ticket. Use the Back button or the address bar to continue.', {owner: win}); return; }
        go(win, b.dataset.rtGo);
      });
      $$('[data-rt-status]', root).forEach(b => b.onclick = () => statusDialog(win));
      const adapter = $('[data-rt-adapter]', root);
      if (adapter) {
        adapter.onclick = () => { s.selected = true; render(win); };
        adapter.ondblclick = () => statusDialog(win);
        adapter.oncontextmenu = e => {
          e.preventDefault(); s.selected = true; render(win);
          menu(e.clientX, e.clientY, [{cmd: 'disable', label: 'Disable'}, {cmd: 'status', label: 'Status', bold: true}, {cmd: 'diagnose', label: 'Diagnose'}, '-', {cmd: 'bridge', label: 'Bridge Connections'}, '-', {cmd: 'shortcut', label: 'Create Shortcut'}, {cmd: 'delete', label: 'Delete', disabled: true}, {cmd: 'rename', label: 'Rename'}, '-', {cmd: 'props', label: 'Properties'}], cmd => barAction(win, cmd));
        };
        adapter.onkeydown = e => { if (e.key === 'Enter') statusDialog(win); };
      }
      root.querySelector('.rt-ncpa')?.addEventListener('click', e => { if (!e.target.closest('[data-rt-adapter]')) { s.selected = false; render(win); } });
      $$('[data-rt-bar]', root).forEach(b => b.onclick = () => barAction(win, b.dataset.rtBar));
      if (!s.host && !$('.rt-dlg[data-rt-dlg="mstsc"]')) rdpDialog(win);
    }
    function barAction(win, cmd) {
      if (cmd === 'status') statusDialog(win);
      else if (cmd === 'props') propsDialog(win);
      else if (cmd === 'diagnose') msgbox('Windows Network Diagnostics', state(win).applied ? 'Troubleshooting has completed. The troubleshooter didn’t identify the problem.' : `The default gateway is not available. "${ADAPTER}" doesn’t have a valid IP configuration.`, {owner: win, icon: state(win).applied ? 'info' : 'warn'});
      else if (cmd === 'disable') msgbox('Network Connections', 'Disabling the only network adapter would disconnect this server from the lab network. Cancelled.', {owner: win, icon: 'warn'});
      else msgbox('Network Connections', 'That action isn’t needed for this ticket.', {owner: win});
    }
    function rdpDialog(win) {
      const dlg = dialog({id: 'mstsc', title: 'Remote Desktop Connection', owner: win, width: 400, icon: 'system', html: `<div class="rt-rdp-banner"><span>Remote Desktop</span><b>Connection</b></div><div class="rt-pad"><label class="rt-row"><span>Computer:</span><input data-rt-field="rdp-host" placeholder="Example: computer.fabrikam.com"></label><p class="rt-note">User name: CORP\\Administrator</p><p class="rt-note">You will be asked for credentials when you connect.</p></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="connect">Connect</button><button type="button" data-rt-act="help">Help</button></footer>`});
      dlg.querySelector('[data-rt-act=connect]').onclick = () => {
        const host = dlg.querySelector('input').value.trim().toUpperCase().replace(/\.CORP\.LOCAL$/, '');
        if (!host) { msgbox('Remote Desktop Connection', 'Please enter a computer name.', {owner: dlg, icon: 'warn'}); return; }
        if (!['PC-01', 'DC01', 'DC02', 'FS01', 'APP-07', 'SRV-WEB01'].includes(host)) { msgbox('Remote Desktop Connection', `Remote Desktop can’t find the computer "${host}". This might mean that "${host}" does not belong to the specified network.`, {owner: dlg, icon: 'error'}); return; }
        closeDialog('mstsc'); state(win).host = host; render(win);
      };
      dlg.querySelector('input').onkeydown = e => { if (e.key === 'Enter') dlg.querySelector('[data-rt-act=connect]').click(); };
      dlg.querySelector('[data-rt-act=help]').onclick = () => msgbox('Remote Desktop Connection', 'Type the name of the server named in the ticket, then click Connect.', {owner: dlg});
    }
    function statusDialog(win) {
      const s = state(win), c = s.cfg;
      const dlg = dialog({id: 'net-status', title: `${ADAPTER} Status`, owner: win, width: 360, html: `<div class="rt-tabs"><button type="button" class="on">General</button></div><div class="rt-tabpage"><fieldset><legend>Connection</legend><dl class="rt-kv"><dt>IPv4 Connectivity:</dt><dd>${s.applied ? 'Internet' : 'No network access'}</dd><dt>IPv6 Connectivity:</dt><dd>No network access</dd><dt>Media State:</dt><dd>Enabled</dd><dt>Duration:</dt><dd>00:14:52</dd><dt>Speed:</dt><dd>1.0 Gbps</dd></dl><button type="button" data-rt-act="details">Details...</button></fieldset><fieldset><legend>Activity</legend><div class="rt-activity"><span>Sent —</span><i class="rt-mini-eth big"></i><span>— Received</span></div><dl class="rt-kv"><dt>Bytes:</dt><dd>48,213 &nbsp;|&nbsp; 51,902</dd></dl></fieldset><div class="rt-inline-btns"><button type="button" data-rt-act="props">Properties</button><button type="button" data-rt-act="disable">Disable</button><button type="button" data-rt-act="diag">Diagnose</button></div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-rt-act=details]').onclick = () => dialog({id: 'net-details', title: 'Network Connection Details', owner: dlg, width: 380, html: `<div class="rt-pad"><p>Network Connection Details:</p><table class="rt-grid"><tr><th>Property</th><th>Value</th></tr>${[['Connection-specific DN...', 'corp.local'], ['Description', NIC], ['Physical Address', '00-0C-29-4A-71-3E'], ['DHCP Enabled', c.mode === 'auto' ? 'Yes' : 'No'], ['IPv4 Address', c.mode === 'auto' ? '169.254.18.77' : c.ip], ['IPv4 Subnet Mask', c.mode === 'auto' ? '255.255.0.0' : c.mask], ['IPv4 Default Gateway', c.mode === 'auto' ? '' : c.gateway], ['IPv4 DNS Server', c.dnsMode === 'auto' ? '' : [c.dns, c.alt].filter(Boolean).join(', ')]].map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-close-btn>Close</button></footer>`}).querySelector('[data-rt-close-btn]').onclick = () => closeDialog('net-details');
      dlg.querySelector('[data-rt-act=props]').onclick = () => propsDialog(win);
      dlg.querySelector('[data-rt-act=disable]').onclick = () => barAction(win, 'disable');
      dlg.querySelector('[data-rt-act=diag]').onclick = () => barAction(win, 'diagnose');
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('net-status');
    }
    const ITEMS = [['client', 'Client for Microsoft Networks', true, 'Allows your computer to access resources on a Microsoft network.'], ['share', 'File and Printer Sharing for Microsoft Networks', true, 'Allows other computers to access resources on your computer using a Microsoft network.'], ['qos', 'QoS Packet Scheduler', true, 'Provides network traffic control, including rate-of-flow and prioritization services.'], ['ipv4', 'Internet Protocol Version 4 (TCP/IPv4)', true, 'Transmission Control Protocol/Internet Protocol. The default wide area network protocol that provides communication across diverse interconnected networks.'], ['mux', 'Microsoft Network Adapter Multiplexor Protocol', false, 'Microsoft Network Adapter Multiplexor Protocol.'], ['lldp', 'Microsoft LLDP Protocol Driver', true, 'Microsoft Link-Layer Discovery Protocol Driver.'], ['ipv6', 'Internet Protocol Version 6 (TCP/IPv6)', true, 'The latest version of the internet protocol that provides communication across diverse interconnected networks.'], ['lltdr', 'Link-Layer Topology Discovery Responder', true, 'Allows this PC to be discovered and located on the network.'], ['lltdm', 'Link-Layer Topology Discovery Mapper I/O Driver', true, 'Used to discover and locate other PCs, devices, and network infrastructure on the network.']];
    function propsDialog(win) {
      const s = state(win); s.staged = {...s.cfg}; let sel = null;
      const dlg = dialog({id: 'net-props', title: `${ADAPTER} Properties`, owner: win, width: 380, html: `<div class="rt-tabs"><button type="button" class="on">Networking</button><button type="button" data-rt-tab="sharing">Sharing</button></div><div class="rt-tabpage"><p>Connect using:</p><div class="rt-nicbox"><i class="rt-mini-eth"></i>${NIC}</div><div class="rt-right"><button type="button" data-rt-act="configure">Configure...</button></div><p>This connection uses the following items:</p><div class="rt-checklist" role="listbox">${ITEMS.map(([id, name, on]) => `<div class="rt-check-item" role="option" data-rt-item="${id}"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${esc(name)}"><i class="rt-item-ico ${id.startsWith('ipv') || id === 'lldp' || id === 'mux' ? 'proto' : id.startsWith('lltd') ? 'proto' : 'svc'}"></i><span>${esc(name)}</span></div>`).join('')}</div><div class="rt-inline-btns"><button type="button" data-rt-act="install">Install...</button><button type="button" data-rt-act="uninstall" disabled>Uninstall</button><button type="button" data-rt-act="itemprops" disabled>Properties</button></div><fieldset><legend>Description</legend><p class="rt-desc" data-rt-desc></p></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const pick = id => {
        sel = id; $$('[data-rt-item]', dlg).forEach(r => r.classList.toggle('sel', r.dataset.rtItem === id));
        dlg.querySelector('[data-rt-desc]').textContent = ITEMS.find(i => i[0] === id)[3];
        dlg.querySelector('[data-rt-act=itemprops]').disabled = !['ipv4', 'ipv6', 'qos', 'share'].includes(id);
        dlg.querySelector('[data-rt-act=uninstall]').disabled = false;
      };
      $$('[data-rt-item]', dlg).forEach(r => {
        r.onclick = e => { pick(r.dataset.rtItem); if (e.target.type === 'checkbox' && r.dataset.rtItem === 'ipv4' && !e.target.checked) { msgbox('Network Connections', 'Unbinding IPv4 would leave this server with no usable network address for the ticket. The change was not applied.', {owner: dlg, icon: 'warn'}); e.target.checked = true; } };
        r.ondblclick = () => { pick(r.dataset.rtItem); itemProps(); };
      });
      const itemProps = () => {
        if (sel === 'ipv4') ipv4Dialog(win, dlg);
        else if (sel === 'ipv6') msgbox('Internet Protocol Version 6 (TCP/IPv6) Properties', 'IPv6 settings are obtained automatically. This ticket only changes IPv4.', {owner: dlg});
        else if (sel) msgbox(ITEMS.find(i => i[0] === sel)[1], 'This component has no settings that affect the ticket.', {owner: dlg});
      };
      dlg.querySelector('[data-rt-act=itemprops]').onclick = itemProps;
      dlg.querySelector('[data-rt-act=configure]').onclick = () => msgbox(`${NIC} Properties`, 'Driver: e1i63x64.sys · Link speed: Auto Negotiation · This device is working properly.', {owner: dlg});
      dlg.querySelector('[data-rt-act=install]').onclick = () => msgbox('Select Network Feature Type', 'No additional network features are required for this ticket.', {owner: dlg});
      dlg.querySelector('[data-rt-act=uninstall]').onclick = () => msgbox('Network Connections', 'Uninstalling this component isn’t part of the ticket. Nothing was removed.', {owner: dlg, icon: 'warn'});
      dlg.querySelector('[data-rt-tab=sharing]').onclick = () => msgbox('Sharing', 'Internet Connection Sharing is disabled by Group Policy on domain servers.', {owner: dlg});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => { s.staged = null; closeDialog('net-props'); closeDialog('net-ipv4'); };
      dlg.querySelector('[data-rt-act=ok]').onclick = () => {
        if ($('.rt-dlg[data-rt-dlg="net-ipv4"]')) { msgbox(`${ADAPTER} Properties`, 'Close the Internet Protocol Version 4 (TCP/IPv4) Properties dialog first.', {owner: dlg, icon: 'warn'}); return; }
        if (s.staged) s.cfg = {...s.staged};
        s.staged = null; closeDialog('net-props'); closeDialog('net-status'); apply(win);
      };
    }
    function ipv4Dialog(win, owner) {
      const s = state(win), c = s.staged || s.cfg;
      const row = (key, label, val) => `<label class="rt-iprow"><span>${label}</span><input class="rt-ip" data-rt-field="${key}" value="${esc(val)}" inputmode="decimal" autocomplete="off" spellcheck="false"></label>`;
      const dlg = dialog({id: 'net-ipv4', title: 'Internet Protocol Version 4 (TCP/IPv4) Properties', owner, width: 410, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button" data-rt-tab="alt">Alternate Configuration</button></div><div class="rt-tabpage"><p>You can get IP settings assigned automatically if your network supports this capability. Otherwise, you need to ask your network administrator for the appropriate IP settings.</p><label class="rt-radio"><input type="radio" name="rt-ipmode" value="auto" data-rt-field="ip-auto" ${c.mode === 'auto' ? 'checked' : ''}> Obtain an IP address automatically</label><fieldset class="rt-radiogroup"><legend><label class="rt-radio"><input type="radio" name="rt-ipmode" value="static" data-rt-field="ip-static" ${c.mode === 'static' ? 'checked' : ''}> Use the following IP address:</label></legend>${row('ip', 'IP address:', c.ip)}${row('mask', 'Subnet mask:', c.mask)}${row('gateway', 'Default gateway:', c.gateway)}</fieldset><label class="rt-radio"><input type="radio" name="rt-dnsmode" value="auto" data-rt-field="dns-auto" ${c.dnsMode === 'auto' ? 'checked' : ''}> Obtain DNS server address automatically</label><fieldset class="rt-radiogroup"><legend><label class="rt-radio"><input type="radio" name="rt-dnsmode" value="static" data-rt-field="dns-static" ${c.dnsMode === 'static' ? 'checked' : ''}> Use the following DNS server addresses:</label></legend>${row('dns', 'Preferred DNS server:', c.dns)}${row('alt', 'Alternate DNS server:', c.alt)}</fieldset><label class="rt-check"><input type="checkbox"> Validate settings upon exit</label><div class="rt-right"><button type="button" data-rt-act="advanced">Advanced...</button></div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const sync = () => {
        const ipStatic = dlg.querySelector('[data-rt-field=ip-static]').checked;
        if (ipStatic) dlg.querySelector('[data-rt-field=dns-static]').checked = true;
        dlg.querySelector('[data-rt-field=dns-auto]').disabled = ipStatic;
        const dnsStatic = dlg.querySelector('[data-rt-field=dns-static]').checked;
        ['ip', 'mask', 'gateway'].forEach(k => dlg.querySelector(`[data-rt-field=${k}]`).disabled = !ipStatic);
        ['dns', 'alt'].forEach(k => dlg.querySelector(`[data-rt-field=${k}]`).disabled = !dnsStatic);
      };
      $$('input[type=radio]', dlg).forEach(r => r.onchange = sync); sync();
      // Like Windows, entering the mask box suggests the classful mask, selected so typing replaces it.
      dlg.querySelector('[data-rt-field=mask]').addEventListener('focus', e => {
        const ip = dlg.querySelector('[data-rt-field=ip]').value;
        if (isIp(ip) && !e.target.value) { const a = +ip.split('.')[0]; e.target.value = a < 128 ? '255.0.0.0' : a < 192 ? '255.255.0.0' : '255.255.255.0'; e.target.select(); }
      });
      $$('.rt-ip', dlg).forEach(i => i.addEventListener('input', () => { i.value = i.value.replace(/[^\d.]/g, ''); }));
      dlg.querySelector('[data-rt-tab=alt]').onclick = () => msgbox('Alternate Configuration', 'The alternate configuration is only used when “Obtain an IP address automatically” is selected and no DHCP server answers.', {owner: dlg});
      dlg.querySelector('[data-rt-act=advanced]').onclick = () => msgbox('Advanced TCP/IP Settings', 'IP Settings · DNS · WINS — no advanced settings are required for this ticket.', {owner: dlg});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('net-ipv4');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const v = k => dlg.querySelector(`[data-rt-field=${k}]`).value.trim();
        const next = {mode: dlg.querySelector('[data-rt-field=ip-static]').checked ? 'static' : 'auto', dnsMode: dlg.querySelector('[data-rt-field=dns-static]').checked ? 'static' : 'auto', ip: v('ip'), mask: v('mask'), gateway: v('gateway'), dns: v('dns'), alt: v('alt')};
        if (next.mode === 'static') {
          if (!isIp(next.ip)) { await msgbox('Microsoft TCP/IP', next.ip ? `${next.ip} is not a valid IP address.` : 'You must enter an IP address.', {owner: dlg, icon: 'error'}); return; }
          if (!isIp(next.mask)) { await msgbox('Microsoft TCP/IP', 'You must enter a subnet mask for the IP address you entered.', {owner: dlg, icon: 'error'}); return; }
          if (next.gateway && !isIp(next.gateway)) { await msgbox('Microsoft TCP/IP', `${next.gateway} is not a valid gateway address.`, {owner: dlg, icon: 'error'}); return; }
        }
        if (next.dnsMode === 'static' && next.dns && !isIp(next.dns)) { await msgbox('Microsoft TCP/IP', `${next.dns} is not a valid DNS server address.`, {owner: dlg, icon: 'error'}); return; }
        s.staged = next; closeDialog('net-ipv4');
      };
    }
    function apply(win) {
      const s = state(win), c = s.cfg;
      const values = {ip: c.mode === 'static' ? c.ip : '', mask: c.mode === 'static' ? c.mask : '', gateway: c.mode === 'static' ? c.gateway : '', dns: c.dnsMode === 'static' ? c.dns : '', host: s.host};
      let any = false;
      for (const t of tasksOf('network')) { if (done(t.id)) continue; any = true; if (commit(t, values)) s.applied = true; }
      if (!any) s.applied = true;
      render(win);
    }
    function plan(t) {
      const ex = t.expected, steps = [];
      const add = (text, ops) => steps.push({action: 'ui', taskId: t.id, app: 'network', text, ops});
      if (ex.host) add(`In the ${code('Remote Desktop Connection')} box, type ${code(ex.host)} in ${code('Computer')} and click ${code('Connect')}.`, [{op: 'fill', sel: '[data-rt-field="rdp-host"]', value: ex.host}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="mstsc"] [data-rt-act="connect"]'}]);
      add(`In Control Panel, click ${code('Network and Internet')}.`, [{op: 'click', sel: '.vm-window[data-app="network"] [data-rt-cat="network"]'}]);
      add(`Click ${code('Network and Sharing Center')}.`, [{op: 'click', sel: '.vm-window[data-app="network"] .rt-link-h[data-rt-go="nsc"]'}]);
      add(`In the left pane, click ${code('Change adapter settings')}.`, [{op: 'click', sel: '.vm-window[data-app="network"] [data-rt-cmd="adapter-settings"]'}]);
      add(`Right-click ${code('Ethernet0')} and choose ${code('Properties')}.`, [{op: 'rclick', sel: '[data-rt-adapter="Ethernet0"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}]);
      add(`Select ${code('Internet Protocol Version 4 (TCP/IPv4)')} and click ${code('Properties')}.`, [{op: 'click', sel: '[data-rt-item="ipv4"] span'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="net-props"] [data-rt-act="itemprops"]'}]);
      const ops = [];
      let text = '';
      if (ex.ip) {
        text += `Select ${code('Use the following IP address')} and enter:<ul><li>IP address: ${code(ex.ip)}</li>${ex.mask ? `<li>Subnet mask: ${code(ex.mask)}</li>` : ''}${ex.gateway ? `<li>Default gateway: ${code(ex.gateway)}</li>` : ''}</ul>`;
        ops.push({op: 'check', sel: '[data-rt-field="ip-static"]'}, {op: 'fill', sel: '[data-rt-field="ip"]', value: ex.ip});
        if (ex.mask) ops.push({op: 'fill', sel: '[data-rt-field="mask"]', value: ex.mask});
        if (ex.gateway) ops.push({op: 'fill', sel: '[data-rt-field="gateway"]', value: ex.gateway});
      }
      if (ex.dns) { text += `Select ${code('Use the following DNS server addresses')} and enter ${code(ex.dns)} as the ${code('Preferred DNS server')}.`; ops.push({op: 'check', sel: '[data-rt-field="dns-static"]'}, {op: 'fill', sel: '[data-rt-field="dns"]', value: ex.dns}); }
      add(text, ops);
      add(`Click ${code('OK')} to close the IPv4 Properties box, then click ${code('OK')} in ${code('Ethernet0 Properties')} to apply the settings.`, [{op: 'click', sel: '.rt-dlg[data-rt-dlg="net-ipv4"] [data-rt-act="ok"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="net-props"] [data-rt-act="ok"]'}]);
      return steps;
    }
    return {render, plan, reset: win => { delete win._rtNet; }};
  })();

  /* ================================================================== ACTIVE DIRECTORY USERS AND COMPUTERS */
  MODULES.aduc = (() => {
    const DOMAIN = 'corp.local';
    const GROUP_KEYS = ['group', 'removeFrom', 'sourceGroup', 'targetGroup', 'role'];
    const USER_KEYS = ['user', 'account', 'identity', 'username'];
    const CREATE_TASK = t => t.fields.some(([k]) => k === 'username');
    function seed() {
      const d = {ous: ['Accounting', 'Finance', 'HR', 'IT', 'Engineering', 'Sales', 'Service Accounts', 'Workstations'], containers: ['Builtin', 'Computers', 'Domain Controllers', 'ForeignSecurityPrincipals', 'Managed Service Accounts', 'Users'], objs: [], log: [], touched: new Set(), ticket: {}};
      const user = (sam, name, ou, extra = {}) => d.objs.push({type: 'user', sam, name, ou, groups: ['Domain Users'], disabled: false, mustChange: false, desc: '', ...extra});
      const group = (name, ou = 'Users', extra = {}) => d.objs.push({type: 'group', name, sam: name, ou, scope: 'Global', gtype: 'Security', groups: [], desc: '', ...extra});
      const comp = (name, ou) => d.objs.push({type: 'computer', name, sam: name + '$', ou, groups: [], localAdmins: ['Administrator', 'Domain Admins']});
      user('Administrator', 'Administrator', 'Users', {groups: ['Domain Admins', 'Domain Users', 'Enterprise Admins', 'Schema Admins'], desc: 'Built-in account for administering the computer/domain'});
      user('Guest', 'Guest', 'Users', {disabled: true, groups: ['Domain Guests'], desc: 'Built-in account for guest access to the computer/domain'});
      user('krbtgt', 'krbtgt', 'Users', {disabled: true, desc: 'Key Distribution Center Service Account'});
      user('pshah', 'Priya Shah', 'Accounting', {groups: ['Domain Users', 'Accounting']});
      user('kasante', 'Kwame Asante', 'Accounting', {groups: ['Domain Users', 'Accounting']});
      user('lortiz', 'Lina Ortiz', 'HR', {groups: ['Domain Users', 'HR']});
      user('sreid', 'Sam Reid', 'HR', {groups: ['Domain Users', 'HR']});
      user('tnguyen', 'Tran Nguyen', 'IT', {groups: ['Domain Users', 'IT-Staff']});
      user('dbrooks', 'Dana Brooks', 'Finance', {groups: ['Domain Users', 'Finance']});
      user('rokafor', 'Ruth Okafor', 'Engineering', {groups: ['Domain Users', 'Engineering']});
      ['Domain Admins', 'Domain Users', 'Domain Guests', 'Domain Computers', 'Enterprise Admins', 'Schema Admins', 'Group Policy Creator Owners', 'Protected Users', 'Accounting', 'Finance', 'HR', 'IT-Staff', 'Engineering', 'Branch-Users', 'Helpdesk-L1'].forEach(n => group(n));
      ['Administrators', 'Users', 'Guests', 'Account Operators', 'Backup Operators', 'Remote Desktop Users', 'Server Operators'].forEach(n => group(n, 'Builtin', {scope: 'Domain local', desc: 'Built-in group'}));
      comp('DC01', 'Domain Controllers'); comp('DC02', 'Domain Controllers'); comp('FS01', 'Computers'); comp('APP-07', 'Computers'); comp('PC-01', 'Workstations'); comp('PC-02', 'Workstations');
      d.objs.push({type: 'share', name: 'Finance', sam: 'Finance', ou: 'Finance', unc: '\\\\FS01\\Finance', groups: [], acl: [{who: 'Administrators', perm: 'Full Control'}, {who: 'SYSTEM', perm: 'Full Control'}, {who: 'CREATOR OWNER', perm: 'Special'}]});
      const find = n => d.objs.find(o => o.type !== 'share' && (norm(o.sam) === norm(n) || norm(o.name) === norm(n) || norm(o.sam) === norm(n) + '$'));
      // Objects named by the lab's tasks, so every ticket target exists in the directory.
      for (const t of tasksOf('aduc')) {
        const ex = t.expected || {};
        if (ex.ou && !d.ous.includes(ex.ou) && !d.containers.includes(ex.ou)) d.ous.push(ex.ou);
        for (const k of GROUP_KEYS) if (ex[k] && !find(ex[k]) && !/local administrators/i.test(ex[k])) group(ex[k], k === 'role' ? 'IT' : 'Users');
        for (const k of USER_KEYS) {
          if (!ex[k] || find(ex[k]) || (k === 'username' && CREATE_TASK(t))) continue;
          if (t.fields.some(([kk]) => kk === 'group') && ex.group === ex[k]) continue;
          const svc = /^(svc|api|deploy|maint|ops-)/i.test(ex[k]);
          user(ex[k], svc ? ex[k] : ex[k], svc ? 'Service Accounts' : 'Users', {desc: svc ? 'Service account' : ''});
        }
        if (ex.host && !find(ex.host)) comp(ex.host, 'Computers');
        if (ex.application && !find(ex.application)) d.objs.push({type: 'app', name: ex.application, sam: ex.application, ou: 'Managed Service Accounts', groups: []});
        if (ex.replacement && !find(ex.replacement)) user(ex.replacement, ex.replacement, 'Service Accounts', {desc: 'Replacement service account'});
      }
      // Incident state described by the tickets.
      const ids = tasksOf('aduc').map(t => t.id);
      const addTo = (who, g) => { const o = find(who); if (o && !o.groups.includes(g)) o.groups.push(g); };
      if (ids.includes('sysadmin10fix0')) addTo('Helpdesk-L2', 'Domain Admins');
      if (ids.includes('i5identity')) addTo('helpdesk-temp', 'Domain Admins');
      if (ids.includes('cyber9fix1')) { const c = find('APP-07'); if (c && !c.localAdmins.includes('temp-support')) c.localAdmins.push('temp-support'); }
      if (ids.includes('integrated8fix0')) { const u = find('eboateng'); if (u) u.ou = 'Users'; }
      d.find = find;
      d.get = id => { const [type, ...rest] = id.split(':'); const sam = rest.join(':'); return d.objs.find(o => o.type === type && o.sam === sam); };
      return d;
    }
    function finders(d) {
      d.find = n => d.objs.find(o => o.type !== 'share' && (norm(o.sam) === norm(n) || norm(o.name) === norm(n) || norm(o.sam) === norm(n) + '$'));
      d.get = id => { const [type, ...rest] = id.split(':'); const sam = rest.join(':'); return d.objs.find(o => o.type === type && o.sam === sam); };
      return d;
    }
    function S(win) { if (!win._rtAd) win._rtAd = {dir: seed(), sel: 'domain', selObj: null, expanded: new Set(['domain'])}; if (!win._rtAd.dir.find) finders(win._rtAd.dir); return win._rtAd; }
    const typeLabel = o => ({user: 'User', group: o.desc === 'Built-in group' ? 'Security Group - Domain Local' : 'Security Group - Global', computer: 'Computer', share: 'Shared Folder', app: 'msDS-ManagedServiceAccount'}[o.type]);
    const icon = o => 'rt-ad-' + (o.type === 'user' && o.disabled ? 'user-off' : o.type);
    function children(d, node) {
      if (node === 'domain') return [...d.containers.map(c => ({kind: 'container', name: c})), ...d.ous.map(o => ({kind: 'ou', name: o}))].sort((a, b) => a.name.localeCompare(b.name));
      const name = node.split(':')[1];
      return d.objs.filter(o => o.ou === name).sort((a, b) => a.name.localeCompare(b.name));
    }
    function render(win) {
      const st = S(win), d = st.dir, body = win.querySelector('.vm-app-body'); if (!body) return;
      let root = body.querySelector(':scope > .rt-root');
      if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-mmc3'; body.prepend(root); }
      const nodes = children(d, 'domain');
      const tree = `<div class="rt-tree" role="tree" aria-label="Console tree"><div class="rt-tn" data-rt-node="root" style="--d:0"><i class="rt-tw"></i><i class="rt-ad-aduc"></i><span>Active Directory Users and Computers [DC01.${DOMAIN}]</span></div><div class="rt-tn" data-rt-node="saved" style="--d:1"><i class="rt-tw"></i><i class="rt-ad-container"></i><span>Saved Queries</span></div><div class="rt-tn ${st.sel === 'domain' ? 'sel' : ''}" data-rt-node="domain" style="--d:1"><i class="rt-tw ${st.expanded.has('domain') ? 'open' : 'closed'}" data-rt-twisty="domain"></i><i class="rt-ad-domain"></i><span>${DOMAIN}</span></div>${st.expanded.has('domain') ? nodes.map(n => `<div class="rt-tn ${st.sel === n.kind + ':' + n.name ? 'sel' : ''}" data-rt-node="${n.kind}:${esc(n.name)}" style="--d:2" role="treeitem"><i class="rt-tw ${children(d, n.kind + ':' + n.name).length ? 'closed' : ''}"></i><i class="rt-ad-${n.kind}"></i><span>${esc(n.name)}</span></div>`).join('') : ''}</div>`;
      const items = st.sel === 'domain' ? nodes : st.sel.startsWith('ou:') || st.sel.startsWith('container:') ? children(d, st.sel) : [];
      const rows = items.map(o => o.kind ? `<tr data-rt-row="${o.kind}:${esc(o.name)}" tabindex="0"><td><i class="rt-ad-${o.kind}"></i>${esc(o.name)}</td><td>${o.kind === 'ou' ? 'Organizational Unit' : o.name === 'Builtin' ? 'builtinDomain' : 'Container'}</td><td>${o.kind === 'ou' ? '' : 'Default container for ' + esc(o.name.toLowerCase())}</td></tr>` : `<tr data-rt-row="${o.type}:${esc(o.sam)}" class="${st.selObj === o.type + ':' + o.sam ? 'sel' : ''}" tabindex="0"><td><i class="${icon(o)}"></i>${esc(o.name)}</td><td>${typeLabel(o)}</td><td>${esc(o.desc || '')}</td></tr>`).join('');
      const where = st.sel === 'domain' ? DOMAIN : st.sel.split(':')[1];
      root.innerHTML = `<div class="rt-mmc3-panes">${tree}<div class="rt-list"><table><thead><tr><th>Name</th><th>Type</th><th>Description</th></tr></thead><tbody>${rows || ''}</tbody></table>${rows ? '' : '<p class="rt-empty">There are no items to show in this view.</p>'}</div><aside class="rt-actions"><h4>Actions</h4><h5>${esc(where)}</h5><button type="button" data-rt-pane="more">More Actions <span>▸</span></button>${st.selObj ? `<h5>${esc(st.dir.get(st.selObj)?.name || '')}</h5><button type="button" data-rt-pane="objmore">More Actions <span>▸</span></button>` : ''}</aside></div>`;
      const status = win.querySelector('[data-console-status]');
      if (status && !status.dataset.rtKeep) status.dataset.rtKeep = '1';
      wire(win, root);
    }
    function wire(win, root) {
      const st = S(win), d = st.dir;
      $$('[data-rt-node]', root).forEach(n => {
        n.onclick = e => {
          const id = n.dataset.rtNode;
          if (e.target.dataset.rtTwisty) { st.expanded.has(id) ? st.expanded.delete(id) : st.expanded.add(id); render(win); return; }
          if (id === 'root' || id === 'saved') { st.sel = 'domain'; }
          else st.sel = id;
          st.selObj = null; render(win);
        };
        n.ondblclick = () => { const id = n.dataset.rtNode; if (id === 'domain') { st.expanded.has(id) ? st.expanded.delete(id) : st.expanded.add(id); render(win); } };
        n.oncontextmenu = e => { e.preventDefault(); const id = n.dataset.rtNode; if (id !== 'root' && id !== 'saved') st.sel = id; st.selObj = null; render(win); containerMenu(win, e.clientX, e.clientY, st.sel); };
      });
      $$('[data-rt-row]', root).forEach(r => {
        const id = r.dataset.rtRow, [kind, ...rest] = id.split(':'), name = rest.join(':');
        const isNode = kind === 'ou' || kind === 'container';
        r.onclick = () => { if (!isNode) { st.selObj = id; $$('[data-rt-row]', root).forEach(x => x.classList.toggle('sel', x === r)); actions(win, root); } };
        r.ondblclick = () => { if (isNode) { st.sel = id; st.selObj = null; render(win); } else properties(win, d.get(id)); };
        r.oncontextmenu = e => { e.preventDefault(); if (isNode) { containerMenu(win, e.clientX, e.clientY, id); return; } st.selObj = id; render(win); objectMenu(win, e.clientX, e.clientY, d.get(id)); };
        r.onkeydown = e => { if (e.key === 'Enter') r.ondblclick(); if (e.key === 'Delete' && !isNode) del(win, d.get(id)); };
      });
      actions(win, root);
      // MMC toolbar shortcuts on the shared theme toolbar.
      const tb = win.querySelector('.win-mmc-toolbar');
      if (tb && !tb.dataset.rtAd) {
        tb.dataset.rtAd = '1';
        tb.querySelector('.props').onclick = () => { const o = st.selObj && d.get(st.selObj); if (o) properties(win, o); };
        tb.querySelector('.up').onclick = () => { st.sel = 'domain'; st.selObj = null; render(win); };
        tb.querySelector('.refresh').onclick = () => render(win);
      }
    }
    function actions(win, root) {
      const st = S(win), d = st.dir, pane = root.querySelector('.rt-actions'); if (!pane) return;
      const where = st.sel === 'domain' ? DOMAIN : st.sel.split(':')[1], o = st.selObj && d.get(st.selObj);
      pane.innerHTML = `<h4>Actions</h4><h5>${esc(where)}</h5><button type="button" data-rt-pane="more">More Actions <span>▸</span></button>${o ? `<h5>${esc(o.name)}</h5><button type="button" data-rt-pane="objmore">More Actions <span>▸</span></button>` : ''}`;
      pane.querySelector('[data-rt-pane=more]').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); containerMenu(win, b.left - 160, b.bottom, st.sel); };
      const om = pane.querySelector('[data-rt-pane=objmore]');
      if (om) om.onclick = e => { const b = e.currentTarget.getBoundingClientRect(); objectMenu(win, b.left - 160, b.bottom, o); };
    }
    function containerMenu(win, x, y, node) {
      const isOu = node.startsWith('ou:'), isCont = node.startsWith('container:'), isDomain = node === 'domain';
      const newSub = [{cmd: 'new-computer', label: 'Computer'}, {cmd: 'new-contact', label: 'Contact'}, {cmd: 'new-group', label: 'Group'}, {cmd: 'new-inetorg', label: 'InetOrgPerson'}, {cmd: 'new-ou', label: 'Organizational Unit', disabled: isCont}, {cmd: 'new-printer', label: 'Printer'}, {cmd: 'new-user', label: 'User'}, {cmd: 'new-share', label: 'Shared Folder'}];
      menu(x, y, [{cmd: 'delegate', label: 'Delegate Control...'}, {cmd: 'move', label: 'Move...', disabled: !isOu}, {cmd: 'find', label: 'Find...'}, '-', {cmd: 'new', label: 'New', sub: newSub, disabled: node === 'container:Builtin'}, {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'find', label: 'Find...'}]}, '-', {cmd: 'view', label: 'View', sub: [{cmd: 'refresh', label: 'Refresh'}]}, {cmd: 'delete', label: 'Delete', disabled: !isOu}, {cmd: 'rename', label: 'Rename', disabled: !isOu}, {cmd: 'refresh', label: 'Refresh'}, {cmd: 'export', label: 'Export List...'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
        const where = isDomain ? 'Users' : node.split(':')[1];
        if (cmd === 'new-user') newUser(win, where);
        else if (cmd === 'new-group') newGroup(win, where);
        else if (cmd === 'new-ou') newOu(win);
        else if (cmd === 'delegate') delegate(win, isDomain ? DOMAIN : where);
        else if (cmd === 'refresh') render(win);
        else if (cmd === 'props') containerProps(win, where, node);
        else if (cmd === 'find') findDialog(win);
        else if (cmd === 'delete') msgbox('Active Directory Domain Services', `You do not have sufficient privileges to delete ${where}, or this object is protected from accidental deletion.`, {owner: win, icon: 'error'});
        else msgbox('Active Directory Users and Computers', 'That action is available on a real domain controller but isn’t needed for this ticket.', {owner: win});
      });
    }
    function objectMenu(win, x, y, o) {
      if (!o) return;
      const items = o.type === 'user' ? [{cmd: 'copy', label: 'Copy...'}, {cmd: 'addgroup', label: 'Add to a group...'}, {cmd: 'names', label: 'Name Mappings...'}, {cmd: o.disabled ? 'enable' : 'disable', label: o.disabled ? 'Enable Account' : 'Disable Account'}, {cmd: 'reset', label: 'Reset Password...'}, {cmd: 'move', label: 'Move...'}, {cmd: 'home', label: 'Open Home Page'}, {cmd: 'mail', label: 'Send Mail'}, '-', {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'reset', label: 'Reset Password...'}, {cmd: 'move', label: 'Move...'}]}, '-', {cmd: 'cut', label: 'Cut'}, {cmd: 'delete', label: 'Delete'}, {cmd: 'rename', label: 'Rename'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}]
        : o.type === 'group' ? [{cmd: 'addgroup', label: 'Add to a group...'}, {cmd: 'move', label: 'Move...'}, {cmd: 'mail', label: 'Send Mail'}, '-', {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'move', label: 'Move...'}]}, '-', {cmd: 'cut', label: 'Cut'}, {cmd: 'delete', label: 'Delete'}, {cmd: 'rename', label: 'Rename'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}]
        : o.type === 'computer' ? [{cmd: 'addgroup', label: 'Add to a group...'}, {cmd: o.disabled ? 'enable' : 'disable', label: 'Disable Account'}, {cmd: 'resetacct', label: 'Reset Account'}, {cmd: 'move', label: 'Move...'}, {cmd: 'manage', label: 'Manage'}, '-', {cmd: 'cut', label: 'Cut'}, {cmd: 'delete', label: 'Delete'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}]
        : [{cmd: 'open', label: 'Open'}, {cmd: 'explore', label: 'Explore'}, '-', {cmd: 'delete', label: 'Delete'}, {cmd: 'rename', label: 'Rename'}, '-', {cmd: 'props', label: 'Properties'}];
      menu(x, y, items, cmd => {
        if (cmd === 'props' || cmd === 'open' || cmd === 'explore') properties(win, o);
        else if (cmd === 'addgroup') selectGroups(win, 'Select Groups', names => names.forEach(g => addMember(win, o, g)), true);
        else if (cmd === 'disable' || cmd === 'enable') { o.disabled = cmd === 'disable'; touch(win, o); msgbox('Active Directory Domain Services', `Object ${o.name} has been ${o.disabled ? 'disabled' : 'enabled'}.`, {owner: win}); render(win); evaluate(win, o.sam); }
        else if (cmd === 'reset') resetPassword(win, o);
        else if (cmd === 'manage') computerManagement(win, o);
        else if (cmd === 'move') moveDialog(win, o);
        else if (cmd === 'delete') del(win, o);
        else msgbox('Active Directory Users and Computers', 'That action isn’t needed for this ticket.', {owner: win});
      });
    }
    function touch(win, o, ev) { const st = S(win); st.dir.touched.add(norm(o.sam)); st.dir.touched.add(norm(o.name)); if (ev) st.dir.log.push(ev); }
    async function del(win, o) {
      if (!o) return;
      if (['Administrator', 'krbtgt', 'Domain Admins', 'Domain Users'].includes(o.sam)) { msgbox('Active Directory Domain Services', `${o.name} is a critical system object and cannot be deleted.`, {owner: win, icon: 'error'}); return; }
      const r = await msgbox('Active Directory Domain Services', `Are you sure you want to delete the ${typeLabel(o)} named '${o.name}'?`, {owner: win, icon: 'warn', buttons: ['Yes', 'No']});
      if (r !== 'Yes') return;
      const d = S(win).dir; d.objs = d.objs.filter(x => x !== o); d.objs.forEach(x => x.groups = x.groups.filter(g => g !== o.name)); d.log.push({type: 'deleted', o}); S(win).selObj = null; render(win); evaluate(win, o.sam);
    }
    function addMember(win, member, groupName) {
      const d = S(win).dir, g = d.find(groupName);
      if (!g || g.type !== 'group') return;
      if (member.groups.includes(g.name)) { msgbox('Active Directory Domain Services', `The specified account name is already a member of the group.`, {owner: win, icon: 'warn'}); return; }
      member.groups.push(g.name); touch(win, member, {type: 'member+', who: member.sam, group: g.name}); touch(win, g);
      msgbox('Active Directory Domain Services', 'The Add to Group operation was successfully completed.', {owner: win});
      render(win); evaluate(win, member.sam);
    }
    function removeMember(win, member, groupName) {
      member.groups = member.groups.filter(g => g !== groupName); touch(win, member, {type: 'member-', who: member.sam, group: groupName});
      const g = S(win).dir.find(groupName); if (g) touch(win, g);
      evaluate(win, member.sam);
    }
    /* Select Users / Groups object picker with Check Names. */
    function selectGroups(win, title, onOk, groupsOnly) {
      const d = S(win).dir;
      const dlg = dialog({id: 'ad-pick', title, owner: win, width: 440, html: `<div class="rt-pad"><label class="rt-col">Select this object type:<div class="rt-ro"><span>${groupsOnly ? 'Groups or Built-in security principals' : 'Users, Groups, or Built-in security principals'}</span><button type="button" data-rt-act="types">Object Types...</button></div></label><label class="rt-col">From this location:<div class="rt-ro"><span>${DOMAIN}</span><button type="button" data-rt-act="loc">Locations...</button></div></label><label class="rt-col">Enter the object names to select (<u>examples</u>):<div class="rt-ro tall"><textarea data-rt-field="pick-names" rows="3" spellcheck="false"></textarea><span class="rt-col-btns"><button type="button" data-rt-act="check">Check Names</button></span></div></label><button type="button" data-rt-act="advanced">Advanced...</button></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const ta = dlg.querySelector('textarea');
      const resolve = () => {
        const names = ta.value.split(';').map(s => s.trim()).filter(Boolean), out = [];
        for (const n of names) {
          const o = d.find(n.replace(/^corp\\/i, ''));
          if (!o || (groupsOnly && o.type !== 'group')) { msgbox('Name Not Found', `An object (${groupsOnly ? 'Group or Built-in security principal' : 'User, Group, or Built-in security principal'}) with the following name cannot be found: "${n}".\n\nCheck the selected object types and location for accuracy and ensure that you typed the object name correctly, or remove this object from the selection.`, {owner: dlg, icon: 'error'}); return null; }
          out.push(o.name);
        }
        ta.value = out.join('; '); ta.classList.toggle('resolved', out.length > 0); return out;
      };
      dlg.querySelector('[data-rt-act=check]').onclick = resolve;
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { const out = resolve(); if (!out) return; if (!out.length) { closeDialog('ad-pick'); return; } closeDialog('ad-pick'); onOk(out); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-pick');
      ['types', 'loc', 'advanced'].forEach(a => dlg.querySelector(`[data-rt-act=${a}]`).onclick = () => msgbox(title, 'Type the name in the box below, then click Check Names.', {owner: dlg}));
    }
    function newUser(win, ou) {
      const d = S(win).dir; let page = 1;
      const dlg = dialog({id: 'ad-newuser', title: 'New Object - User', owner: win, width: 440, html: `<div class="rt-wiz-head"><i class="rt-ad-user big"></i><span>Create in:&nbsp; ${DOMAIN}/${esc(ou)}</span></div><div class="rt-wiz" data-page="1"><div class="rt-wp" data-wp="1"><label class="rt-row2"><span>First name:</span><input data-rt-field="first"></label><label class="rt-row2"><span>Initials:</span><input data-rt-field="initials" class="short"></label><label class="rt-row2"><span>Last name:</span><input data-rt-field="last"></label><label class="rt-row2"><span>Full name:</span><input data-rt-field="full"></label><label class="rt-col">User logon name:<span class="rt-split"><input data-rt-field="upn"><select disabled><option>@${DOMAIN}</option></select></span></label><label class="rt-col">User logon name (pre-Windows 2000):<span class="rt-split"><input value="CORP\\" disabled class="short"><input data-rt-field="sam"></span></label></div><div class="rt-wp" data-wp="2" hidden><label class="rt-row2"><span>Password:</span><input type="password" data-rt-field="pw1"></label><label class="rt-row2"><span>Confirm password:</span><input type="password" data-rt-field="pw2"></label><label class="rt-check"><input type="checkbox" data-rt-field="mustchange" checked> User must change password at next logon</label><label class="rt-check"><input type="checkbox" disabled> User cannot change password</label><label class="rt-check"><input type="checkbox" data-rt-field="never"> Password never expires</label><label class="rt-check"><input type="checkbox" data-rt-field="disabled"> Account is disabled</label></div><div class="rt-wp" data-wp="3" hidden><p>When you click Finish, the following object will be created:</p><pre class="rt-summary" data-rt-summary></pre></div></div><footer class="rt-btns"><button type="button" data-rt-act="back" disabled>&lt; Back</button><button type="button" class="rt-default" data-rt-act="next">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const f = k => dlg.querySelector(`[data-rt-field=${k}]`);
      const fill = () => { f('full').value = [f('first').value, f('initials').value && f('initials').value + '.', f('last').value].filter(Boolean).join(' '); };
      f('first').oninput = fill; f('last').oninput = fill; f('initials').oninput = fill;
      f('upn').oninput = () => { f('sam').value = f('upn').value.slice(0, 20); };
      const show = () => { $$('.rt-wp', dlg).forEach(p => p.hidden = +p.dataset.wp !== page); dlg.querySelector('[data-rt-act=back]').disabled = page === 1; dlg.querySelector('[data-rt-act=next]').textContent = page === 3 ? 'Finish' : 'Next >'; };
      dlg.querySelector('[data-rt-act=back]').onclick = () => { page--; show(); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-newuser');
      dlg.querySelector('[data-rt-act=next]').onclick = async () => {
        if (page === 1) {
          if (!f('full').value.trim()) { await msgbox('Active Directory Domain Services', 'The full name is required.', {owner: dlg, icon: 'warn'}); return; }
          if (!f('upn').value.trim()) { await msgbox('Active Directory Domain Services', 'Please enter a user logon name.', {owner: dlg, icon: 'warn'}); return; }
          if (d.find(f('sam').value)) { await msgbox('Active Directory Domain Services', `The user logon name you have chosen is already in use in this enterprise. Choose another logon name, and then try again.`, {owner: dlg, icon: 'error'}); return; }
        }
        if (page === 2) {
          if (!f('pw1').value) { await msgbox('Active Directory Domain Services', 'Enter a password. Domain policy requires a password for new user accounts.', {owner: dlg, icon: 'warn'}); return; }
          if (f('pw1').value !== f('pw2').value) { await msgbox('Active Directory Domain Services', 'The passwords do not match. Type the new password in both text boxes.', {owner: dlg, icon: 'error'}); return; }
          if (f('pw1').value.length < 8 || !/[A-Z]/.test(f('pw1').value) || !/\d/.test(f('pw1').value)) { await msgbox('Active Directory Domain Services', `Windows cannot set the password for ${f('full').value} because:\nThe password does not meet the password policy requirements. Check the minimum password length, password complexity and password history requirements.`, {owner: dlg, icon: 'error'}); return; }
          dlg.querySelector('[data-rt-summary]').textContent = `Full name: ${f('full').value}\n\nUser logon name: ${f('upn').value}@${DOMAIN}\n\n${f('mustchange').checked ? 'The user must change the password at next logon.\n' : ''}${f('disabled').checked ? 'The account is disabled.\n' : ''}`;
        }
        if (page === 3) {
          const o = {type: 'user', sam: f('sam').value.trim(), name: f('full').value.trim(), first: f('first').value.trim(), last: f('last').value.trim(), ou, groups: ['Domain Users'], disabled: f('disabled').checked, mustChange: f('mustchange').checked, desc: '', created: true};
          d.objs.push(o); touch(win, o, {type: 'created', o}); closeDialog('ad-newuser');
          S(win).sel = 'ou:' + ou; if (!d.ous.includes(ou)) S(win).sel = 'container:' + ou; S(win).selObj = 'user:' + o.sam; render(win); evaluate(win, o.sam); return;
        }
        page++; show();
      };
      show();
    }
    function newGroup(win, ou) {
      const d = S(win).dir;
      const dlg = dialog({id: 'ad-newgroup', title: 'New Object - Group', owner: win, width: 420, html: `<div class="rt-wiz-head"><i class="rt-ad-group big"></i><span>Create in:&nbsp; ${DOMAIN}/${esc(ou)}</span></div><div class="rt-pad"><label class="rt-col">Group name:<input data-rt-field="gname"></label><label class="rt-col">Group name (pre-Windows 2000):<input data-rt-field="gsam"></label><div class="rt-two"><fieldset><legend>Group scope</legend><label class="rt-radio"><input type="radio" name="gs"> Domain local</label><label class="rt-radio"><input type="radio" name="gs" checked> Global</label><label class="rt-radio"><input type="radio" name="gs"> Universal</label></fieldset><fieldset><legend>Group type</legend><label class="rt-radio"><input type="radio" name="gt" checked> Security</label><label class="rt-radio"><input type="radio" name="gt"> Distribution</label></fieldset></div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-field=gname]').oninput = e => dlg.querySelector('[data-rt-field=gsam]').value = e.target.value;
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-newgroup');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => {
        const name = dlg.querySelector('[data-rt-field=gname]').value.trim(); if (!name) return;
        if (d.find(name)) { msgbox('Active Directory Domain Services', 'The pre-Windows 2000 name you have chosen is already in use in this domain.', {owner: dlg, icon: 'error'}); return; }
        d.objs.push({type: 'group', name, sam: name, ou, scope: 'Global', gtype: 'Security', groups: [], desc: ''}); closeDialog('ad-newgroup'); render(win);
      };
    }
    function newOu(win) {
      const d = S(win).dir;
      const dlg = dialog({id: 'ad-newou', title: 'New Object - Organizational Unit', owner: win, width: 400, html: `<div class="rt-wiz-head"><i class="rt-ad-ou big"></i><span>Create in:&nbsp; ${DOMAIN}/</span></div><div class="rt-pad"><label class="rt-col">Name:<input data-rt-field="ouname"></label><label class="rt-check"><input type="checkbox" checked> Protect container from accidental deletion</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-newou');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { const n = dlg.querySelector('input').value.trim(); if (n && !d.ous.includes(n)) d.ous.push(n); closeDialog('ad-newou'); render(win); };
    }
    function moveDialog(win, o) {
      const d = S(win).dir;
      const dlg = dialog({id: 'ad-move', title: 'Move', owner: win, width: 340, html: `<div class="rt-pad"><p>Move object into container:</p><div class="rt-mini-tree">${[...d.containers, ...d.ous].sort().map(c => `<button type="button" data-rt-dest="${esc(c)}"><i class="rt-ad-${d.ous.includes(c) ? 'ou' : 'container'}"></i>${esc(c)}</button>`).join('')}</div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      let dest = null;
      $$('[data-rt-dest]', dlg).forEach(b => b.onclick = () => { dest = b.dataset.rtDest; $$('[data-rt-dest]', dlg).forEach(x => x.classList.toggle('sel', x === b)); });
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-move');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { if (dest) { o.ou = dest; touch(win, o, {type: 'moved', o, dest}); } closeDialog('ad-move'); render(win); evaluate(win, o.sam); };
    }
    function resetPassword(win, o) {
      const dlg = dialog({id: 'ad-reset', title: 'Reset Password', owner: win, width: 380, html: `<div class="rt-pad"><label class="rt-row2"><span>New password:</span><input type="password" data-rt-field="rp1"></label><label class="rt-row2"><span>Confirm password:</span><input type="password" data-rt-field="rp2"></label><label class="rt-check"><input type="checkbox" data-rt-field="rpmust"> User must change password at next logon</label><p class="rt-note">The user must logoff and then logon again for the change to take effect.</p><p>Account Lockout Status on this Domain Controller: Unlocked</p><label class="rt-check"><input type="checkbox" disabled> Unlock the user’s account</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-reset');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const a = dlg.querySelector('[data-rt-field=rp1]').value, b = dlg.querySelector('[data-rt-field=rp2]').value;
        if (a !== b) { await msgbox('Active Directory Domain Services', 'The New password and Confirm password do not match. Type the new password in both text boxes.', {owner: dlg, icon: 'error'}); return; }
        if (a.length < 8 || !/[A-Z]/.test(a) || !/\d/.test(a)) { await msgbox('Active Directory Domain Services', 'Windows cannot complete the password change because the password does not meet the password policy requirements.', {owner: dlg, icon: 'error'}); return; }
        o.mustChange = dlg.querySelector('[data-rt-field=rpmust]').checked; o.pwReset = true;
        touch(win, o, {type: 'reset', o}); closeDialog('ad-reset');
        await msgbox('Active Directory Domain Services', `The password for ${o.name} has been changed.`, {owner: win});
        evaluate(win, o.sam);
      };
    }
    function findDialog(win) {
      const d = S(win).dir;
      const dlg = dialog({id: 'ad-find', title: 'Find Users, Contacts, and Groups', owner: win, width: 460, html: `<div class="rt-pad"><label class="rt-row2"><span>Find:</span><select><option>Users, Contacts, and Groups</option></select></label><label class="rt-row2"><span>Name:</span><input data-rt-field="findname"></label><div class="rt-right"><button type="button" data-rt-act="go">Find Now</button></div><table class="rt-grid" data-rt-results><tr><th>Name</th><th>Type</th><th>Description</th></tr></table></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-rt-act=go]').onclick = () => {
        const q = norm(dlg.querySelector('input').value);
        dlg.querySelector('[data-rt-results]').innerHTML = '<tr><th>Name</th><th>Type</th><th>Description</th></tr>' + d.objs.filter(o => o.type !== 'share' && (norm(o.name).includes(q) || norm(o.sam).includes(q))).map(o => `<tr data-rt-found="${esc(o.sam)}"><td><i class="${icon(o)}"></i>${esc(o.name)}</td><td>${typeLabel(o)}</td><td>${esc(o.desc || '')}</td></tr>`).join('');
        $$('[data-rt-found]', dlg).forEach(r => { r.ondblclick = () => properties(win, d.find(r.dataset.rtFound)); r.oncontextmenu = e => { e.preventDefault(); objectMenu(win, e.clientX, e.clientY, d.find(r.dataset.rtFound)); }; });
      };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('ad-find');
    }
    function containerProps(win, name, node) {
      const t = fallbackTaskFor(name);
      const dlg = dialog({id: 'ad-cprops', title: `${name} Properties`, owner: win, width: 400, html: `<div class="rt-tabs"><button type="button" class="on" data-rt-tab="general">General</button><button type="button" data-rt-tab="managed">Managed By</button>${t ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div><div class="rt-tabpage" data-rt-page="general"><div class="rt-hdr"><i class="rt-ad-${node.startsWith('ou') ? 'ou' : 'container'} big"></i><b>${esc(name)}</b></div><label class="rt-row2"><span>Description:</span><input></label><label class="rt-row2"><span>Street:</span><textarea rows="2"></textarea></label><label class="rt-row2"><span>City:</span><input></label></div>${t ? ticketPage(t, name) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      tabs(dlg); wireTicket(dlg, t, name, win);
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-cprops');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { dlg.querySelector('[data-rt-act=apply]').click(); closeDialog('ad-cprops'); };
    }
    function tabs(dlg) {
      $$('[data-rt-tab]', dlg).forEach(b => b.onclick = () => {
        $$('[data-rt-tab]', dlg).forEach(x => x.classList.toggle('on', x === b));
        $$('[data-rt-page]', dlg).forEach(p => p.hidden = p.dataset.rtPage !== b.dataset.rtTab);
      });
      $$('[data-rt-page]', dlg).forEach((p, i) => p.hidden = i > 0);
    }
    /* Ticket-specific settings that ADUC itself would record through an extension tab. */
    function fallbackTaskFor(name) {
      return tasksOf('aduc').find(t => !CONCRETE_IDS(t) && !done(t.id) && Object.entries(t.expected || {}).some(([k, v]) => norm(v) === norm(name) && t.fields.find(f => f[0] === k)?.[0] === anchorKey(t)));
    }
    function anchorKey(t) { return ['identity', 'user', 'account', 'role', 'application', 'sourceGroup', 'group', 'ou'].find(k => t.fields.some(([f]) => f === k)); }
    function ticketPage(t, name) {
      const ak = anchorKey(t);
      return `<div class="rt-tabpage" data-rt-page="ticket"><p>Security response for <b>${esc(name)}</b> (${esc(t.title)}).</p>${t.fields.filter(([k]) => k !== ak).map(([k, label, type, opts]) => `<label class="rt-row2"><span>${esc(label.replace(/^\w/, c => c.toUpperCase()))}:</span>${type === 'select' ? `<select data-rt-tf="${k}"><option value=""></option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : `<input data-rt-tf="${k}">`}</label>`).join('')}</div>`;
    }
    function wireTicket(dlg, t, name, win) {
      const apply = dlg.querySelector('[data-rt-act=apply]');
      apply.onclick = () => {
        if (!t || !dlg.querySelector('[data-rt-page=ticket]')) return;
        const values = {[anchorKey(t)]: name};
        $$('[data-rt-tf]', dlg).forEach(i => values[i.dataset.rtTf] = i.value.trim());
        if (Object.values(values).some(v => !v)) return;
        commit(t, values); render(win);
      };
    }
    function properties(win, o) {
      if (!o) return;
      const d = S(win).dir;
      if (o.type === 'share') return shareProps(win, o);
      const t = fallbackTaskFor(o.name) || fallbackTaskFor(o.sam);
      const tabsList = o.type === 'user' ? ['General', 'Address', 'Account', 'Profile', 'Telephones', 'Organization', 'Member Of', 'Dial-in', 'Sessions'] : o.type === 'group' ? ['General', 'Members', 'Member Of', 'Managed By'] : ['General', 'Operating System', 'Member Of', 'Delegation', 'Location', 'Managed By'];
      const id = 'ad-props';
      const dlg = dialog({id, title: `${o.name} Properties`, owner: win, width: 430, html: `<div class="rt-tabs wrap">${tabsList.map((x, i) => `<button type="button" data-rt-tab="${x.toLowerCase().replace(/\W/g, '')}" class="${i ? '' : 'on'}">${x}</button>`).join('')}${t ? '<button type="button" data-rt-tab="ticket">Security Response</button>' : ''}</div>
        <div class="rt-tabpage" data-rt-page="general"><div class="rt-hdr"><i class="${icon(o)} big"></i><b>${esc(o.name)}</b></div>${o.type === 'user' ? `<label class="rt-row2"><span>First name:</span><input value="${esc(o.first || o.name.split(' ')[0])}"></label><label class="rt-row2"><span>Last name:</span><input value="${esc(o.last || o.name.split(' ').slice(1).join(' '))}"></label><label class="rt-row2"><span>Display name:</span><input value="${esc(o.name)}"></label><label class="rt-row2"><span>Description:</span><input value="${esc(o.desc || '')}"></label><label class="rt-row2"><span>Office:</span><input></label><label class="rt-row2"><span>E-mail:</span><input value="${esc(o.sam)}@${DOMAIN}"></label>` : `<label class="rt-row2"><span>Group name (pre-Windows 2000):</span><input value="${esc(o.sam)}" disabled></label><label class="rt-row2"><span>Description:</span><input value="${esc(o.desc || '')}"></label><div class="rt-two"><fieldset><legend>Group scope</legend><label class="rt-radio"><input type="radio" disabled ${o.scope === 'Domain local' ? 'checked' : ''}> Domain local</label><label class="rt-radio"><input type="radio" disabled ${o.scope === 'Global' ? 'checked' : ''}> Global</label><label class="rt-radio"><input type="radio" disabled> Universal</label></fieldset><fieldset><legend>Group type</legend><label class="rt-radio"><input type="radio" checked disabled> Security</label><label class="rt-radio"><input type="radio" disabled> Distribution</label></fieldset></div>`}</div>
        ${o.type === 'user' ? `<div class="rt-tabpage" data-rt-page="account"><label class="rt-col">User logon name:<span class="rt-split"><input value="${esc(o.sam)}" disabled><select disabled><option>@${DOMAIN}</option></select></span></label><button type="button" data-rt-act="hours">Logon Hours...</button> <button type="button" data-rt-act="logonto">Log On To...</button><label class="rt-col">Account options:<div class="rt-checklist short"><label class="rt-check"><input type="checkbox" data-rt-acct="mustChange" ${o.mustChange ? 'checked' : ''}> User must change password at next logon</label><label class="rt-check"><input type="checkbox"> User cannot change password</label><label class="rt-check"><input type="checkbox"> Password never expires</label><label class="rt-check"><input type="checkbox"> Store password using reversible encryption</label><label class="rt-check"><input type="checkbox" data-rt-acct="disabled" ${o.disabled ? 'checked' : ''}> Account is disabled</label><label class="rt-check"><input type="checkbox"> Smart card is required for interactive logon</label></div></label><fieldset><legend>Account expires</legend><label class="rt-radio"><input type="radio" name="exp" checked> Never</label><label class="rt-radio"><input type="radio" name="exp"> End of: <input type="date" disabled></label></fieldset></div>` : ''}
        ${o.type === 'group' ? `<div class="rt-tabpage" data-rt-page="members"><p>Members:</p><table class="rt-grid rt-pick" data-rt-members><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr></table><div class="rt-inline-btns"><button type="button" data-rt-act="madd">Add...</button><button type="button" data-rt-act="mremove">Remove</button></div></div>` : ''}
        <div class="rt-tabpage" data-rt-page="memberof"><p>Member of:</p><table class="rt-grid rt-pick" data-rt-memberof><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr></table><div class="rt-inline-btns"><button type="button" data-rt-act="add">Add...</button><button type="button" data-rt-act="remove">Remove</button></div><p class="rt-note">Primary group: Domain Users</p></div>
        ${tabsList.filter(x => !['General', 'Account', 'Members', 'Member Of'].includes(x)).map(x => `<div class="rt-tabpage" data-rt-page="${x.toLowerCase().replace(/\W/g, '')}"><p class="rt-note">No settings on this tab are needed for the ticket.</p></div>`).join('')}
        ${t ? ticketPage(t, o.name) : ''}
        <footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      tabs(dlg);
      const pending = {add: [], remove: [], madd: [], mremove: []};
      let pick = null, mpick = null;
      const folderOf = n => { const x = d.find(n); return x ? `${DOMAIN}/${x.ou}` : DOMAIN; };
      const drawMemberOf = () => {
        const list = [...o.groups.filter(g => !pending.remove.includes(g)), ...pending.add];
        dlg.querySelector('[data-rt-memberof]').innerHTML = '<tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr>' + list.map(g => `<tr data-rt-mo="${esc(g)}" class="${pick === g ? 'sel' : ''}"><td><i class="rt-ad-group"></i>${esc(g)}</td><td>${esc(folderOf(g))}</td></tr>`).join('');
        $$('[data-rt-mo]', dlg).forEach(r => r.onclick = () => { pick = r.dataset.rtMo; drawMemberOf(); });
      };
      const membersOf = () => d.objs.filter(x => (x.groups || []).includes(o.name));
      const drawMembers = () => {
        const t2 = dlg.querySelector('[data-rt-members]'); if (!t2) return;
        const list = [...membersOf().filter(x => !pending.mremove.includes(x.sam)).map(x => x.sam), ...pending.madd];
        t2.innerHTML = '<tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr>' + list.map(s => { const x = d.find(s); return `<tr data-rt-mem="${esc(s)}" class="${mpick === s ? 'sel' : ''}"><td><i class="${x ? icon(x) : 'rt-ad-user'}"></i>${esc(x?.name || s)}</td><td>${esc(folderOf(s))}</td></tr>`; }).join('');
        $$('[data-rt-mem]', dlg).forEach(r => r.onclick = () => { mpick = r.dataset.rtMem; drawMembers(); });
      };
      drawMemberOf(); drawMembers();
      dlg.querySelector('[data-rt-act=add]').onclick = () => selectGroups(win, 'Select Groups', names => { names.forEach(g => { if (!o.groups.includes(g) && !pending.add.includes(g)) pending.add.push(g); pending.remove = pending.remove.filter(x => x !== g); }); drawMemberOf(); }, true);
      dlg.querySelector('[data-rt-act=remove]').onclick = async () => {
        if (!pick) return;
        if (pick === 'Domain Users') { msgbox('Active Directory Domain Services', 'The primary group cannot be removed. Set another group as primary if you want to remove this one.', {owner: dlg, icon: 'error'}); return; }
        const r = await msgbox('Remove user from group', `Do you want to remove ${o.name} from the selected group(s)?`, {owner: dlg, icon: 'warn', buttons: ['Yes', 'No']});
        if (r !== 'Yes') return;
        if (pending.add.includes(pick)) pending.add = pending.add.filter(x => x !== pick); else pending.remove.push(pick);
        pick = null; drawMemberOf();
      };
      const madd = dlg.querySelector('[data-rt-act=madd]');
      if (madd) {
        madd.onclick = () => selectGroups(win, 'Select Users, Contacts, Computers, Service Accounts, or Groups', names => { names.forEach(n => { const x = d.find(n); if (x && !x.groups.includes(o.name) && !pending.madd.includes(x.sam)) pending.madd.push(x.sam); }); drawMembers(); }, false);
        dlg.querySelector('[data-rt-act=mremove]').onclick = async () => {
          if (!mpick) return;
          const r = await msgbox('Active Directory Domain Services', 'Do you want to remove the selected member(s) from the group?', {owner: dlg, icon: 'warn', buttons: ['Yes', 'No']});
          if (r !== 'Yes') return;
          if (pending.madd.includes(mpick)) pending.madd = pending.madd.filter(x => x !== mpick); else pending.mremove.push(mpick);
          mpick = null; drawMembers();
        };
      }
      ['hours', 'logonto'].forEach(a => { const b = dlg.querySelector(`[data-rt-act=${a}]`); if (b) b.onclick = () => msgbox(b.textContent.replace('...', ''), 'Logon is permitted at all times from all computers.', {owner: dlg}); });
      const applyAll = () => {
        let changed = false;
        pending.add.forEach(g => { o.groups.push(g); touch(win, o, {type: 'member+', who: o.sam, group: g}); touch(win, d.find(g) || {sam: g, name: g}); changed = true; });
        pending.remove.forEach(g => { removeMember(win, o, g); changed = true; });
        pending.madd.forEach(s => { const x = d.find(s); if (x) { x.groups.push(o.name); touch(win, x, {type: 'member+', who: x.sam, group: o.name}); touch(win, o); changed = true; } });
        pending.mremove.forEach(s => { const x = d.find(s); if (x) { removeMember(win, x, o.name); touch(win, o); changed = true; } });
        pending.add = []; pending.remove = []; pending.madd = []; pending.mremove = [];
        $$('[data-rt-acct]', dlg).forEach(c => { const k = c.dataset.rtAcct; if (o[k] !== c.checked) { o[k] = c.checked; touch(win, o, {type: k, o}); changed = true; } });
        drawMemberOf(); drawMembers();
        if (changed) { render(win); evaluate(win, o.sam); }
      };
      wireTicket(dlg, t, o.name, win);
      const ticketApply = dlg.querySelector('[data-rt-act=apply]').onclick;
      dlg.querySelector('[data-rt-act=apply]').onclick = () => { applyAll(); ticketApply(); };
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { applyAll(); ticketApply(); closeDialog(id); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog(id);
    }
    function shareProps(win, o) {
      const d = S(win).dir; let edit = o.acl.map(a => ({...a})); let sel = null;
      const PERMS = ['Full control', 'Modify', 'Read & execute', 'List folder contents', 'Read', 'Write'];
      const dlg = dialog({id: 'ad-share', title: `${o.name} Properties`, owner: win, width: 400, html: `<div class="rt-tabs"><button type="button" data-rt-tab="general" class="on">General</button><button type="button" data-rt-tab="security">Security</button><button type="button" data-rt-tab="sharing">Sharing</button></div><div class="rt-tabpage" data-rt-page="general"><div class="rt-hdr"><i class="rt-ad-share big"></i><b>${esc(o.name)}</b></div><label class="rt-row2"><span>UNC name:</span><input value="${esc(o.unc)}" disabled></label></div><div class="rt-tabpage" data-rt-page="security"><p>Object name: &nbsp;D:\\Shares\\${esc(o.name)}</p><p>Group or user names:</p><table class="rt-grid rt-pick" data-rt-acl></table><p class="rt-note">To change permissions, click Edit.</p><div class="rt-right"><button type="button" data-rt-act="edit">Edit...</button></div></div><div class="rt-tabpage" data-rt-page="sharing"><p>${esc(o.unc)} — Shared</p></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      tabs(dlg);
      const drawAcl = () => { dlg.querySelector('[data-rt-acl]').innerHTML = '<tr><th>Name</th><th>Permission</th></tr>' + o.acl.map(a => `<tr><td><i class="rt-ad-group"></i>${esc(a.who)}</td><td>${esc(a.perm)}</td></tr>`).join(''); };
      drawAcl();
      dlg.querySelector('[data-rt-act=edit]').onclick = () => {
        edit = o.acl.map(a => ({...a})); sel = null;
        const pd = dialog({id: 'ad-perms', title: `Permissions for ${o.name}`, owner: dlg, width: 380, html: `<div class="rt-tabs"><button type="button" class="on">Security</button></div><div class="rt-tabpage"><p>Group or user names:</p><table class="rt-grid rt-pick" data-rt-pl></table><div class="rt-inline-btns rt-right"><button type="button" data-rt-act="padd">Add...</button><button type="button" data-rt-act="premove">Remove</button></div><p data-rt-ptitle>Permissions</p><table class="rt-grid rt-perm"><tr><th></th><th>Allow</th><th>Deny</th></tr>${PERMS.map((p, i) => `<tr><td>${p}</td><td><input type="checkbox" data-rt-allow="${i}" aria-label="Allow ${p}"></td><td><input type="checkbox" data-rt-deny="${i}" aria-label="Deny ${p}"></td></tr>`).join('')}</table></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="pok">OK</button><button type="button" data-rt-act="pcancel">Cancel</button><button type="button" data-rt-act="papply">Apply</button></footer>`});
        const level = a => a ? PERMS.findIndex(p => norm(p) === norm(a.perm === 'Read' ? 'Read' : a.perm)) : -1;
        const draw = () => {
          pd.querySelector('[data-rt-pl]').innerHTML = edit.map(a => `<tr data-rt-ace="${esc(a.who)}" class="${sel === a.who ? 'sel' : ''}"><td><i class="rt-ad-group"></i>${esc(a.who)}</td></tr>`).join('');
          $$('[data-rt-ace]', pd).forEach(r => r.onclick = () => { sel = r.dataset.rtAce; draw(); });
          const a = edit.find(x => x.who === sel), lv = level(a);
          pd.querySelector('[data-rt-ptitle]').textContent = 'Permissions for ' + (sel || '');
          $$('[data-rt-allow]', pd).forEach(c => { const i = +c.dataset.rtAllow; c.disabled = !a; c.checked = !!a && lv >= 0 && (lv === 0 || (lv === 1 && i >= 1) || (lv === 2 && [2, 3, 4].includes(i)) || (lv === 3 && [3, 4].includes(i)) || (lv === 4 && i === 4) || (lv === 5 && i === 5)); });
          $$('[data-rt-deny]', pd).forEach(c => c.disabled = !a);
        };
        $$('[data-rt-allow]', pd).forEach(c => c.onchange = () => {
          const a = edit.find(x => x.who === sel); if (!a) return;
          const i = +c.dataset.rtAllow;
          a.perm = c.checked ? ['Full Control', 'Modify', 'Read & execute', 'List folder contents', 'Read', 'Write'][i] : i === 0 ? 'Modify' : i === 1 ? 'Read & execute' : 'Read';
          if (!c.checked && i >= 4) a.perm = 'Special';
          draw();
        });
        draw();
        pd.querySelector('[data-rt-act=padd]').onclick = () => selectGroups(win, 'Select Users, Computers, Service Accounts, or Groups', names => { names.forEach(n => { if (!edit.some(a => a.who === n)) edit.push({who: n, perm: 'Read & execute'}); sel = n; }); draw(); }, false);
        pd.querySelector('[data-rt-act=premove]').onclick = () => { if (['Administrators', 'SYSTEM'].includes(sel)) { msgbox('Windows Security', 'You can’t remove Administrators or SYSTEM from this folder’s permissions in this lab.', {owner: pd, icon: 'warn'}); return; } edit = edit.filter(a => a.who !== sel); sel = null; draw(); };
        const save = () => { o.acl = edit.map(a => ({...a})); touch(win, o, {type: 'acl', o}); drawAcl(); evaluate(win, o.sam); };
        pd.querySelector('[data-rt-act=papply]').onclick = save;
        pd.querySelector('[data-rt-act=pok]').onclick = () => { save(); closeDialog('ad-perms'); };
        pd.querySelector('[data-rt-act=pcancel]').onclick = () => closeDialog('ad-perms');
      };
      dlg.querySelector('[data-rt-act=ok]').onclick = () => closeDialog('ad-share');
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-share');
    }
    function computerManagement(win, c) {
      let sel = null;
      const dlg = dialog({id: 'ad-compmgmt', title: `Computer Management (${c.name})`, owner: win, width: 520, icon: 'admin', html: `<div class="rt-cm"><div class="rt-mini-tree"><b>Computer Management (${esc(c.name)})</b><span>System Tools</span><span class="d2">Task Scheduler</span><span class="d2">Event Viewer</span><span class="d2">Shared Folders</span><span class="d2">Local Users and Groups</span><span class="d3">Users</span><span class="d3 sel">Groups</span><span>Storage</span><span>Services and Applications</span></div><div><table class="rt-grid"><tr><th>Name</th><th>Description</th></tr>${[['Administrators', 'Administrators have complete and unrestricted access to the computer/domain'], ['Backup Operators', 'Backup Operators can override security restrictions for the sole purpose of backing up or restoring files'], ['Remote Desktop Users', 'Members in this group are granted the right to logon remotely'], ['Users', 'Users are prevented from making accidental or intentional system-wide changes']].map(([n, dsc]) => `<tr data-rt-lg="${n}"><td><i class="rt-ad-group"></i>${n}</td><td>${dsc}</td></tr>`).join('')}</table></div></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('ad-compmgmt');
      $$('[data-rt-lg]', dlg).forEach(r => r.ondblclick = () => {
        if (r.dataset.rtLg !== 'Administrators') { msgbox(r.dataset.rtLg + ' Properties', 'No members need to change in this group for the ticket.', {owner: dlg}); return; }
        let staged = [...c.localAdmins];
        const ad = dialog({id: 'ad-localadm', title: 'Administrators Properties', owner: dlg, width: 380, html: `<div class="rt-tabs"><button type="button" class="on">General</button></div><div class="rt-tabpage"><div class="rt-hdr"><i class="rt-ad-group big"></i><b>Administrators</b></div><p>Members:</p><table class="rt-grid rt-pick" data-rt-la></table><div class="rt-inline-btns"><button type="button" data-rt-act="laadd">Add...</button><button type="button" data-rt-act="laremove">Remove</button></div><p class="rt-note">Changes to a user’s group membership are not effective until the next time the user logs on.</p></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
        const draw = () => { ad.querySelector('[data-rt-la]').innerHTML = staged.map(m => `<tr data-rt-lam="${esc(m)}" class="${sel === m ? 'sel' : ''}"><td><i class="rt-ad-${/admins/i.test(m) ? 'group' : 'user'}"></i>${m === 'Administrator' ? esc(c.name) + '\\Administrator' : 'CORP\\' + esc(m)}</td></tr>`).join(''); $$('[data-rt-lam]', ad).forEach(x => x.onclick = () => { sel = x.dataset.rtLam; draw(); }); };
        draw();
        ad.querySelector('[data-rt-act=laremove]').onclick = () => { if (!sel) return; if (sel === 'Administrator') { msgbox('Local Users and Groups', 'The built-in Administrator account cannot be removed from the Administrators group.', {owner: ad, icon: 'error'}); return; } staged = staged.filter(x => x !== sel); sel = null; draw(); };
        ad.querySelector('[data-rt-act=laadd]').onclick = () => selectGroups(win, 'Select Users, Computers, Service Accounts, or Groups', names => { names.forEach(n => { const x = S(win).dir.find(n); if (x && !staged.includes(x.sam)) staged.push(x.sam); }); draw(); }, false);
        const save = () => { const removed = c.localAdmins.filter(x => !staged.includes(x)); c.localAdmins = [...staged]; removed.forEach(m => { const u = S(win).dir.find(m); if (u) touch(win, u, {type: 'localadmin-', o: u, host: c.name}); }); touch(win, c); evaluate(win, c.name); };
        ad.querySelector('[data-rt-act=apply]').onclick = save;
        ad.querySelector('[data-rt-act=ok]').onclick = () => { save(); closeDialog('ad-localadm'); };
        ad.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-localadm');
      });
      $$('.rt-mini-tree span', dlg).forEach(s => s.onclick = () => { if (!s.classList.contains('sel')) msgbox('Computer Management', 'Open Local Users and Groups ▸ Groups for this ticket.', {owner: dlg}); });
    }
    const DELEGATE_TASKS = ['Create, delete, and manage user accounts', 'Reset user passwords and force password change at next logon', 'Read all user information', 'Create, delete and manage groups', 'Modify the membership of a group', 'Manage Group Policy links', 'Generate Resultant Set of Policy (Planning)', 'Generate Resultant Set of Policy (Logging)', 'Create, delete, and manage inetOrgPerson accounts'];
    function delegate(win, ou) {
      let page = 1, who = [], picked = new Set();
      const dlg = dialog({id: 'ad-deleg', title: 'Delegation of Control Wizard', owner: win, width: 470, html: `<div class="rt-wiz" data-rt-wiz></div><footer class="rt-btns"><button type="button" data-rt-act="back">&lt; Back</button><button type="button" class="rt-default" data-rt-act="next">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="help">Help</button></footer>`});
      const draw = () => {
        const w = dlg.querySelector('[data-rt-wiz]');
        if (page === 1) w.innerHTML = `<div class="rt-wiz-welcome"><b>Welcome to the Delegation of Control Wizard</b><p>This wizard helps you delegate control of Active Directory objects. You can grant users permission to manage users, groups, computers, organizational units, and other objects stored in Active Directory Domain Services.</p><p>To continue, click Next.</p></div>`;
        if (page === 2) { w.innerHTML = `<div class="rt-wiz-top"><b>Users or Groups</b><span>Select one or more users or groups to whom you want to delegate control.</span></div><div class="rt-pad"><p>Selected users and groups:</p><table class="rt-grid rt-pick" data-rt-dw>${who.map(n => `<tr><td><i class="rt-ad-group"></i>${esc(n)} (CORP\\${esc(n)})</td></tr>`).join('')}</table><div class="rt-inline-btns"><button type="button" data-rt-act="dadd">Add...</button><button type="button" data-rt-act="dremove">Remove</button></div></div>`;
          w.querySelector('[data-rt-act=dadd]').onclick = () => selectGroups(win, 'Select Users, Computers, or Groups', names => { names.forEach(n => { if (!who.includes(n)) who.push(n); }); draw(); }, false);
          w.querySelector('[data-rt-act=dremove]').onclick = () => { who.pop(); draw(); }; }
        if (page === 3) { w.innerHTML = `<div class="rt-wiz-top"><b>Tasks to Delegate</b><span>You can select common tasks or customize your own.</span></div><div class="rt-pad"><label class="rt-radio"><input type="radio" checked name="dt"> Delegate the following common tasks:</label><div class="rt-checklist">${DELEGATE_TASKS.map((x, i) => `<label class="rt-check"><input type="checkbox" data-rt-dtask="${i}" ${picked.has(i) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div><label class="rt-radio"><input type="radio" name="dt" disabled> Create a custom task to delegate</label></div>`;
          $$('[data-rt-dtask]', w).forEach(c => c.onchange = () => c.checked ? picked.add(+c.dataset.rtDtask) : picked.delete(+c.dataset.rtDtask)); }
        if (page === 4) w.innerHTML = `<div class="rt-wiz-welcome"><b>Completing the Delegation of Control Wizard</b><p>You have successfully completed the Delegation of Control wizard.</p><p>You chose to delegate control of objects in the following Active Directory folder:</p><pre class="rt-summary">${DOMAIN}/${esc(ou)}</pre><p>The groups, users, or computers to which you have given control are:</p><pre class="rt-summary">${who.map(esc).join('\n')}</pre><p>They have the following permissions:</p><pre class="rt-summary">${[...picked].map(i => esc(DELEGATE_TASKS[i])).join('\n')}</pre></div>`;
        dlg.querySelector('[data-rt-act=back]').disabled = page === 1;
        dlg.querySelector('[data-rt-act=next]').textContent = page === 4 ? 'Finish' : 'Next >';
      };
      dlg.querySelector('[data-rt-act=back]').onclick = () => { page--; draw(); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ad-deleg');
      dlg.querySelector('[data-rt-act=help]').onclick = () => msgbox('Delegation of Control Wizard', 'Grant only the permissions the ticket approves (least privilege).', {owner: dlg});
      dlg.querySelector('[data-rt-act=next]').onclick = async () => {
        if (page === 2 && !who.length) { await msgbox('Delegation of Control Wizard', 'You must select at least one user or group to continue.', {owner: dlg, icon: 'warn'}); return; }
        if (page === 3 && !picked.size) { await msgbox('Delegation of Control Wizard', 'You must select at least one task to continue.', {owner: dlg, icon: 'warn'}); return; }
        if (page === 4) { const d = S(win).dir; who.forEach(n => { const g = d.find(n); if (g) touch(win, g); }); d.log.push({type: 'delegate', ou, who: [...who], tasks: [...picked].map(i => DELEGATE_TASKS[i])}); closeDialog('ad-deleg'); evaluate(win, who[0]); return; }
        page++; draw();
      };
      draw();
    }

    /* ---- translate directory state into each task's fields ---- */
    const inAdmins = (d, n) => !!d.find(n)?.groups.includes('Domain Admins');
    const created = d => d.objs.filter(o => o.created);
    function values(t, d) {
      const ex = t.expected, rel = ex.user || ex.account || ex.identity;
      const u = rel && d.find(rel);
      switch (true) {
        case CREATE_TASK(t): {
          const n = created(d).find(o => norm(o.sam) === norm(ex.username)) || created(d).slice(-1)[0];
          if (!n) return null;
          const out = {username: n.sam, display: n.name, ou: n.ou};
          if ('group' in ex) { const g = n.groups.find(g => g !== 'Domain Users'); if (!g) return null; out.group = g; }
          return out;
        }
        case t.id === 's1group': { const n = created(d).slice(-1)[0]; const g = n?.groups.find(g => g !== 'Domain Users'); return g ? {group: g} : null; }
        case t.id === 'integrated8fix0': { const g = u?.groups.find(g => !['Domain Users', 'Domain Admins'].includes(g)); return g ? {user: u.sam, group: g, administrator: inAdmins(d, u.sam) ? 'Yes' : 'No'} : null; }
        case t.id === 'sysadmin10fix0': { const ev = d.log.filter(e => e.type === 'member-').slice(-1)[0]; return ev ? {group: d.find(ev.who)?.name || ev.who, removeFrom: ev.group} : null; }
        case t.id === 'sysadmin10fix1': { const ev = d.log.filter(e => e.type === 'delegate').slice(-1)[0]; if (!ev) return null; const rights = ev.tasks.length === 1 && /reset user passwords/i.test(ev.tasks[0]) ? ex.rights : ev.tasks.join(', '); return {group: ev.who.join(', '), ou: ev.ou, rights}; }
        case t.id === 'iridentity' || t.id === 'cyber7fix1': { if (!u) return null; const key = t.id === 'iridentity' ? 'action' : 'response'; const ok = u.pwReset && u.mustChange; return {[t.id === 'iridentity' ? 'user' : 'user']: u.sam, [key]: ok ? ex[key] : u.pwReset ? 'Reset password only' : 'No change'}; }
        case t.id === 'cyber9fix1': { const ev = d.log.filter(e => e.type === 'localadmin-').slice(-1)[0]; return ev ? {host: ev.host, account: ev.o.sam, removeFrom: 'Local Administrators'} : null; }
        case t.id === 'i1access': { const s = d.objs.find(o => o.type === 'share'); const ace = s?.acl.find(a => !['Administrators', 'SYSTEM', 'CREATOR OWNER'].includes(a.who)); if (!ace) return null; const p = /full/i.test(ace.perm) ? 'Full Control' : /modify/i.test(ace.perm) ? 'Modify' : 'Read'; return {group: ace.who, permission: p}; }
        case t.id === 'i5identity': { if (!u) return null; const ok = u.disabled && !inAdmins(d, u.sam); return {account: u.sam, action: ok ? ex.action : 'Leave unchanged'}; }
        case t.id === 'opsidentity' || t.id === 'integrated10fix1': { if (!u) return null; const v = u.disabled && u.pwReset ? 'Disable and revoke sessions' : u.disabled ? 'Disable only' : 'Leave enabled'; return {account: u.sam, action: v}; }
      }
      return null;
    }
    const attempts = new WeakMap();
    function evaluate(win, touchedName) {
      const d = S(win).dir, last = attempts.get(win) || {}; attempts.set(win, last);
      for (const t of tasksOf('aduc')) {
        if (done(t.id) || !CONCRETE_IDS(t)) continue;
        const names = Object.values(t.expected || {}).map(norm);
        const related = CREATE_TASK(t) || t.id === 's1group' ? created(d).length > 0 : names.some(n => d.touched.has(n)) || (t.id === 'sysadmin10fix0' || t.id === 'sysadmin10fix1' || t.id === 'cyber9fix1') && d.log.length > 0;
        if (!related) continue;
        const v = values(t, d); if (!v) continue;
        const sig = JSON.stringify(v); if (last[t.id] === sig) continue; last[t.id] = sig;
        commit(t, v);
      }
    }
    const CONCRETE_IDS = t => CREATE_TASK(t) || ['s1group', 'sysadmin10fix0', 'sysadmin10fix1', 'iridentity', 'cyber7fix1', 'cyber9fix1', 'i1access', 'i5identity', 'opsidentity', 'integrated8fix0', 'integrated10fix1'].includes(t.id);

    /* ---- guided steps (also used by Show Me) ---- */
    function plan(t) {
      const ex = t.expected, steps = [];
      const add = (text, ops) => steps.push({action: 'ui', taskId: t.id, app: 'aduc', text, ops});
      const W = '.vm-window[data-app="aduc"]';
      const node = (kind, n) => `${W} [data-rt-node="${kind}:${n}"]`;
      const row = (kind, n) => `${W} [data-rt-row="${kind}:${n}"]`;
      const where = n => ['Builtin', 'Computers', 'Domain Controllers', 'ForeignSecurityPrincipals', 'Managed Service Accounts', 'Users'].includes(n) ? 'container' : 'ou';
      const pick = (title, name) => [{op: 'fill', sel: '.rt-dlg[data-rt-dlg="ad-pick"] [data-rt-field="pick-names"]', value: name}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-pick"] [data-rt-act="check"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-pick"] [data-rt-act="ok"]'}];
      const ok = [{op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'}];
      if (CREATE_TASK(t)) {
        const ou = ex.ou || 'Users';
        const [first, ...rest] = (ex.display || ex.username).split(' ');
        add(`In the console tree, expand ${code('corp.local')}, then right-click the ${code(ou)} ${where(ou) === 'ou' ? 'OU' : 'container'} and choose ${code('New')} ▸ ${code('User')}.`, [{op: 'rclick', sel: node(where(ou), ou)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new-user"]'}]);
        add(`Enter ${code('First name')} ${code(first)}${rest.length ? ` and ${code('Last name')} ${code(rest.join(' '))}` : ''}. Check that ${code('Full name')} shows ${code(ex.display || ex.username)}. Type ${code(ex.username)} as the ${code('User logon name')} and click ${code('Next')}.`, [{op: 'fill', sel: '[data-rt-field="first"]', value: first}, {op: 'fill', sel: '[data-rt-field="last"]', value: rest.join(' ')}, {op: 'fill', sel: '[data-rt-field="upn"]', value: ex.username}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-newuser"] [data-rt-act="next"]'}]);
        add(`Type a temporary password that meets policy (for example ${code('Welcome2026!')}) in both boxes. Leave ${code('User must change password at next logon')} checked. Click ${code('Next')}, review the summary and click ${code('Finish')}.`, [{op: 'fill', sel: '[data-rt-field="pw1"]', value: 'Welcome2026!'}, {op: 'fill', sel: '[data-rt-field="pw2"]', value: 'Welcome2026!'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-newuser"] [data-rt-act="next"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-newuser"] [data-rt-act="next"]'}]);
        if (ex.group) add(`Right-click the new user ${code(ex.display || ex.username)} and choose ${code('Add to a group...')}. Type ${code(ex.group)}, click ${code('Check Names')}, then ${code('OK')} and ${code('OK')} again.`, [{op: 'rclick', sel: row('user', ex.username)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="addgroup"]'}, ...pick('', ex.group), ...ok]);
      } else if (t.id === 's1group') {
        const sam = (rt().current.data.tasks.find(x => CREATE_TASK(x))?.expected || {}).username || 'jlee';
        const ou = (rt().current.data.tasks.find(x => CREATE_TASK(x))?.expected || {}).ou || 'Users';
        add(`Click the ${code(ou)} OU, right-click the user you created and choose ${code('Add to a group...')}.`, [{op: 'click', sel: node(where(ou), ou)}, {op: 'rclick', sel: row('user', sam)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="addgroup"]'}]);
        add(`Type ${code(ex.group)} in the box, click ${code('Check Names')} (the name gets underlined), then click ${code('OK')}. Click ${code('OK')} on the confirmation.`, [...pick('', ex.group), ...ok]);
      } else if (t.id === 'integrated8fix0') {
        add(`Click the ${code('Users')} container, right-click ${code(ex.user)} and choose ${code('Add to a group...')}.`, [{op: 'click', sel: node('container', 'Users')}, {op: 'rclick', sel: row('user', ex.user)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="addgroup"]'}]);
        add(`Type ${code(ex.group)}, click ${code('Check Names')} and ${code('OK')}. Do not add the user to ${code('Domain Admins')}.`, [...pick('', ex.group), ...ok]);
      } else if (t.id === 'sysadmin10fix0') {
        add(`Click the ${code('Users')} container and double-click the ${code(ex.removeFrom)} group.`, [{op: 'click', sel: node('container', 'Users')}, {op: 'dblclick', sel: row('group', ex.removeFrom)}]);
        add(`Open the ${code('Members')} tab, select ${code(ex.group)}, click ${code('Remove')} and confirm with ${code('Yes')}. Click ${code('OK')}.`, [{op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-tab="members"]'}, {op: 'click', sel: `[data-rt-mem="${ex.group}"]`}, {op: 'click', sel: '[data-rt-act="mremove"]'}, {op: 'click', sel: '.rt-msgbox [data-rt-msg="Yes"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-act="ok"]'}]);
      } else if (t.id === 'sysadmin10fix1') {
        add(`Right-click the ${code(ex.ou)} OU and choose ${code('Delegate Control...')}. Click ${code('Next')}.`, [{op: 'rclick', sel: node('ou', ex.ou)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="delegate"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-deleg"] [data-rt-act="next"]'}]);
        add(`Click ${code('Add...')}, type ${code(ex.group)}, click ${code('Check Names')} and ${code('OK')}. Click ${code('Next')}.`, [{op: 'click', sel: '[data-rt-act="dadd"]'}, ...pick('', ex.group), {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-deleg"] [data-rt-act="next"]'}]);
        add(`Check only ${code('Reset user passwords and force password change at next logon')}. Click ${code('Next')}, then ${code('Finish')}.`, [{op: 'check', sel: '[data-rt-dtask="1"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-deleg"] [data-rt-act="next"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-deleg"] [data-rt-act="next"]'}]);
      } else if (t.id === 'iridentity' || t.id === 'cyber7fix1') {
        const sam = ex.user;
        add(`Right-click the domain ${code('corp.local')} and choose ${code('Find...')}. Type ${code(sam)} and click ${code('Find Now')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="domain"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="find"]'}, {op: 'fill', sel: '[data-rt-field="findname"]', value: sam}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-find"] [data-rt-act="go"]'}]);
        add(`Right-click ${code(sam)} in the results and choose ${code('Reset Password...')}. Enter a new password twice, check ${code('User must change password at next logon')} and click ${code('OK')}. Resetting the password invalidates the stolen sessions.`, [{op: 'rclick', sel: `[data-rt-found="${sam}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="reset"]'}, {op: 'fill', sel: '[data-rt-field="rp1"]', value: 'Reset2026!Secure'}, {op: 'fill', sel: '[data-rt-field="rp2"]', value: 'Reset2026!Secure'}, {op: 'check', sel: '[data-rt-field="rpmust"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-reset"] [data-rt-act="ok"]'}, ...ok, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-find"] [data-rt-act="close"]'}]);
      } else if (t.id === 'cyber9fix1') {
        add(`Click the ${code('Computers')} container, right-click ${code(ex.host)} and choose ${code('Manage')}.`, [{op: 'click', sel: node('container', 'Computers')}, {op: 'rclick', sel: row('computer', ex.host + '$')}, {op: 'click', sel: '.rt-menu [data-rt-cmd="manage"]'}]);
        add(`Under ${code('Local Users and Groups')} ▸ ${code('Groups')}, double-click ${code('Administrators')}. Select ${code('CORP\\' + ex.account)}, click ${code('Remove')} and then ${code('OK')}.`, [{op: 'dblclick', sel: '[data-rt-lg="Administrators"]'}, {op: 'click', sel: `[data-rt-lam="${ex.account}"]`}, {op: 'click', sel: '[data-rt-act="laremove"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-localadm"] [data-rt-act="ok"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-compmgmt"] [data-rt-act="close"]'}]);
      } else if (t.id === 'i1access') {
        add(`Click the ${code('Finance')} OU, right-click the ${code('Finance')} shared folder and choose ${code('Properties')}. Open the ${code('Security')} tab and click ${code('Edit...')}.`, [{op: 'click', sel: node('ou', 'Finance')}, {op: 'rclick', sel: row('share', 'Finance')}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-share"] [data-rt-tab="security"]'}, {op: 'click', sel: '[data-rt-act="edit"]'}]);
        add(`Click ${code('Add...')}, type ${code(ex.group)}, click ${code('Check Names')} and ${code('OK')}.`, [{op: 'click', sel: '[data-rt-act="padd"]'}, ...pick('', ex.group)]);
        add(`With ${code(ex.group)} selected, check ${code('Allow')} for ${code(ex.permission)} (not Full control). Click ${code('OK')} twice.`, [{op: 'click', sel: `[data-rt-ace="${ex.group}"]`}, {op: 'check', sel: `[data-rt-allow="${['Full Control', 'Modify'].indexOf(ex.permission) < 0 ? 4 : ['Full Control', 'Modify'].indexOf(ex.permission)}"]`}, {op: 'click', sel: '[data-rt-act="pok"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-share"] [data-rt-act="ok"]'}]);
      } else if (t.id === 'i5identity') {
        add(`Click the ${code('Users')} container, right-click ${code(ex.account)} and choose ${code('Properties')}. On the ${code('Member Of')} tab select ${code('Domain Admins')}, click ${code('Remove')} and confirm ${code('Yes')}.`, [{op: 'click', sel: node('container', 'Users')}, {op: 'rclick', sel: row('user', ex.account)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-tab="memberof"]'}, {op: 'click', sel: '[data-rt-mo="Domain Admins"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-act="remove"]'}, {op: 'click', sel: '.rt-msgbox [data-rt-msg="Yes"]'}]);
        add(`On the ${code('Account')} tab, check ${code('Account is disabled')}. Click ${code('OK')}.`, [{op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-tab="account"]'}, {op: 'check', sel: '[data-rt-acct="disabled"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-act="ok"]'}]);
      } else if (t.id === 'opsidentity' || t.id === 'integrated10fix1') {
        add(`Click the ${code('Service Accounts')} OU, right-click ${code(ex.account)} and choose ${code('Reset Password...')}. Enter a new password twice and click ${code('OK')}. This invalidates sessions that used the old credential.`, [{op: 'click', sel: node('ou', 'Service Accounts')}, {op: 'rclick', sel: row('user', ex.account)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="reset"]'}, {op: 'fill', sel: '[data-rt-field="rp1"]', value: 'Retired2026!Key'}, {op: 'fill', sel: '[data-rt-field="rp2"]', value: 'Retired2026!Key'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-reset"] [data-rt-act="ok"]'}, ...ok]);
        add(`Right-click ${code(ex.account)} again and choose ${code('Disable Account')}. Click ${code('OK')}.`, [{op: 'rclick', sel: row('user', ex.account)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="disable"]'}, ...ok]);
      } else {
        // Ticket action recorded on the target object's Security Response / Ticket Action tab.
        const ak = anchorKey(t), name = ex[ak];
        const findOps = [{op: 'rclick', sel: `${W} [data-rt-node="domain"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="find"]'}, {op: 'fill', sel: '[data-rt-field="findname"]', value: name}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-find"] [data-rt-act="go"]'}];
        if (ak === 'ou') {
          add(`Right-click the ${code(name)} OU and choose ${code('Properties')}. Open the ${code('Ticket Action')} tab.`, [{op: 'rclick', sel: node(where(name), name)}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-cprops"] [data-rt-tab="ticket"]'}]);
        } else {
          add(`Right-click ${code('corp.local')}, choose ${code('Find...')}, search for ${code(name)} and double-click it in the results. Open the ${code('Security Response')} tab.`, [...findOps, {op: 'dblclick', sel: `[data-rt-found="${name}"]`}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-props"] [data-rt-tab="ticket"]'}]);
        }
        const rest = t.fields.filter(([k]) => k !== ak);
        add(`Set:<ul>${rest.map(([k, label, type]) => `<li>${esc(label)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('OK')}.`, [...rest.map(([k, , type]) => ({op: type === 'select' ? 'select' : 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: `.rt-dlg[data-rt-dlg="${ak === 'ou' ? 'ad-cprops' : 'ad-props'}"] [data-rt-act="ok"]`}, ...(ak === 'ou' ? [] : [{op: 'click', sel: '.rt-dlg[data-rt-dlg="ad-find"] [data-rt-act="close"]'}])]);
      }
      return steps;
    }
    return {render, plan, reset: win => { delete win._rtAd; }};
  })();

  /* ------------------------------------------------------------------ mounting */
  function mount(win) {
    const app = win.dataset.app, mod = MODULES[app];
    if (!mod) return;
    win.classList.add(mod.cli ? 'rt-cli' : 'rt-real');
    if (!win.querySelector('.rt-root')) mod.render(win);
    // Keep the older console handlers (row "Record properties", etc.) out of the real tool.
    const root = win.querySelector('.rt-root');
    if (root && !root.dataset.rtIsolated) { root.dataset.rtIsolated = '1'; ['contextmenu', 'dblclick'].forEach(t => root.addEventListener(t, e => e.stopPropagation())); }
  }
  function sweep() {
    const lab = rt().current;
    $$('#vmDesktop .vm-window').forEach(w => {
      if (!MODULES[w.dataset.app]) return;
      // A console left open from another lab (or an earlier attempt) starts fresh for this lab.
      if (w._rtLab && w._rtLab !== lab) { Object.keys(w).filter(k => k.startsWith('_rt')).forEach(k => delete w[k]); w.querySelector('.rt-root')?.remove(); }
      w._rtLab = lab;
      if (!w.querySelector('.rt-root')) mount(w);
    });
    // Dialogs belong to their console: close them when it closes or a new lab starts.
    $$('.rt-dlg[data-rt-app]').forEach(d => { if (!document.querySelector(`#vmDesktop .vm-window[data-app="${d.dataset.rtApp}"]`)) d.remove(); });
  }
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; sweep(); }); }).observe(document.documentElement, {childList: true, subtree: true});

  /* Save / resume: serialise each real console's working state with the saved attempt. */
  const hooks = {};
  const replacer = (k, v) => v instanceof Set ? {__set: [...v]} : typeof v === 'function' ? undefined : v;
  const reviver = (k, v) => v && typeof v === 'object' && Array.isArray(v.__set) ? new Set(v.__set) : k === 'time' && typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v) : v;
  function capture() {
    const out = {windows: {}, hooks: {}};
    $$('#vmDesktop .vm-window[data-app]').forEach(w => {
      if (!MODULES[w.dataset.app]) return;
      const state = {}; Object.keys(w).filter(k => k.startsWith('_rt') && k !== '_rtLab').forEach(k => { state[k] = w[k]; });
      if (Object.keys(state).length) out.windows[w.dataset.app] = JSON.parse(JSON.stringify(state, replacer));
    });
    for (const [name, h] of Object.entries(hooks)) { try { out.hooks[name] = JSON.parse(JSON.stringify(h.capture(), replacer)); } catch {} }
    return out;
  }
  function restore(saved) {
    if (!saved) return;
    const revive = v => JSON.parse(JSON.stringify(v), reviver);
    for (const [app, state] of Object.entries(saved.windows || {})) {
      if (!document.querySelector(`#vmDesktop .vm-window[data-app="${app}"]`)) window.PrempehDesktopLab.openApp(app);
      const w = document.querySelector(`#vmDesktop .vm-window[data-app="${app}"]`); if (!w) continue;
      Object.assign(w, revive(state)); w._rtLab = rt().current;
      w.querySelector('.rt-root')?.remove(); mount(w);
    }
    for (const [name, v] of Object.entries(saved.hooks || {})) hooks[name]?.restore(revive(v));
  }
  window.PrempehRealTools = {
    handles: app => !!MODULES[app],
    plan: t => MODULES[t.app]?.plan?.(t) || null,
    commit,
    register: (app, mod) => { MODULES[app] = mod; sweep(); },
    capture, restore, stateHook: (name, h) => { hooks[name] = h; },
    ui: {dialog, closeDialog, msgbox, menu, closeMenu, esc, code, $, $$, norm, commit, tasksOf, done, isIp}
  };
})();
