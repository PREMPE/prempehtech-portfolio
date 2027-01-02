/* The everyday programs every Windows machine has: Notepad, Calculator, Task Manager, System Information and Settings.
   apps.js calls PrempehEverydayApps(kit) for each open screen. Notes and the background are kept per person and machine, in this browser only.
   None of this changes the lab, except that Task Manager can close a window. `extra` keeps a program in Start and off the desktop. */
(() => {
  'use strict';
  window.PrempehEverydayApps = kit => {
    const {h, windowed, device, time} = kit, S = window.PrempehSystems, D = window.PrempehDirectory, id = device.id;
    const table = (cols, rows) => h('div', {class: 'gridwrap'}, h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c)))))));

    function notepad() {
      const said = h('span', {role: 'status'}), area = h('textarea', {'aria-label': 'Notes', spellcheck: false, 'data-focus': true, placeholder: 'Notes for this computer. They stay in this browser.'}); area.value = kit.personal().notes ?? '';
      const save = () => { kit.personal({notes: area.value.slice(0, 20000)}); said.textContent = `Saved${area.value.length > 20000 ? ', first 20,000 characters' : ''}`; }; area.oninput = () => { said.textContent = 'Not saved'; }; area.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
      windowed({app: 'notepad', title: 'Notepad', icon: 'props', width: 600, height: 400, body: h('div', {class: 'notepad'}, h('div', {class: 'toolbar words'}, h('button', {onclick: save}, 'Save'), said), area)});
    }

    function calculator() {
      let value = '0', held = null, sign = null, fresh = false; const out = h('output', {'aria-live': 'polite'}, '0'), SUM = {'+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => b === 0 ? NaN : a / b};
      function press(k) {
        if (k === 'C') { value = '0'; held = sign = null; fresh = false; } else if (value === 'Error' && !/\d/.test(k)) return;
        else if (k === '⌫') value = fresh || value.length < 2 || /^-\d$/.test(value) ? '0' : value.slice(0, -1); else if (k === '±') value = String(-Number(value)); else if (k === '%') value = String(Number(value) / 100);
        else if (SUM[k] || k === '=') { if (sign && !fresh) { const r = SUM[sign](held, Number(value)); value = Number.isFinite(r) ? String(Number(r.toPrecision(12))) : 'Error'; } held = Number(value); sign = k === '=' || value === 'Error' ? null : k; fresh = true; }
        else { if (fresh || value === 'Error') { value = '0'; fresh = false; } if (k === '.' ? !value.includes('.') : value.length < 15) value = k === '.' ? `${value}.` : value === '0' ? k : value + k; }
        out.textContent = value;
      }
      const NAMES = {'C': 'Clear', '⌫': 'Backspace', '±': 'Change sign', '%': 'Percent', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '=': 'Equals', '.': 'Decimal point'}, KEYS = {'/': '÷', '*': '×', '-': '−', Enter: '=', Backspace: '⌫', Delete: 'C', ',': '.'};
      const pad = h('div', {class: 'calc', tabindex: -1, 'data-focus': true, onkeydown: e => { const k = KEYS[e.key] ?? e.key; if (e.ctrlKey || e.altKey || e.metaKey || !/^[\d.+=%÷×−⌫C]$/.test(k)) return; e.preventDefault(); press(k); }}, out, h('div', {class: 'keys'}, [...'C⌫%÷789×456−123+±0.='].map(k => h('button', {class: /\d/.test(k) ? 'digit' : k === '=' ? 'equals' : '', 'aria-label': NAMES[k], onclick: () => press(k)}, k))));
      windowed({app: 'calc', title: 'Calculator', icon: 'props', width: 300, height: 420, body: pad});
    }

    function taskManager() {
      let drawn = '', w; const list = h('div', {class: 'page'});
      function draw(force) {
        const open = kit.windows().filter(x => x !== w), services = Object.entries(kit.sys().machines[id].services), shape = JSON.stringify([open.map(x => [x.title, x.el.hidden]), services]); if (!force && shape === drawn) return; drawn = shape;
        list.replaceChildren(h('h2', {}, 'Programs'), open.length ? table(['Name', 'Status', ''], open.map(x => [x.title, x.el.hidden ? 'Minimized' : 'Running', h('button', {class: 'link', 'aria-label': `End ${x.title}`, onclick: () => { x.close(); w.el.focus(); draw(true); }}, 'End task')])) : h('p', {class: 'dim'}, 'No other programs are open.'), h('h2', {}, 'Services'), table(['Name', 'Status'], services.map(([n, on]) => [n, h('span', {class: `state ${on ? 'ok' : S.later?.(kit.sys(), id, n) ? '' : 'bad'}`}, on ? 'Running' : S.later?.(kit.sys(), id, n) ? 'Not started yet' : 'Stopped')])), h('h2', {}, 'Signed in'), table(['User', 'Type'], [[kit.user().name, kit.token().admin ? 'Administrator' : 'Standard user']]));
      }
      draw(true); w = windowed({app: 'tasks', title: 'Task Manager', icon: 'monitor', width: 560, height: 460, refresh: () => draw(true), live: draw, body: list}); draw(true);
    }

    function system() {
      const page = h('div', {class: 'page'}), draw = () => {
        const m = kit.sys().machines[id], a = S.present(kit.sys(), id, kit.net());
        page.replaceChildren(h('h2', {}, id), table(['Item', 'Value'], [['Computer name', id], ['Type', {'domain-controller': 'Domain controller', workstation: 'Workstation'}[device.role] ?? 'Server'], ['Member of', m.joined ? D.DOMAIN.dns : 'WORKGROUP (not in a domain)'], ['Signed in as', kit.user().name], ['Operating system', `${kit.server ? 'Windows Server' : 'Windows'} (training simulation)`], ['IPv4 address', a?.ip ?? 'Not connected'], ['DNS server', a?.dns || 'None'], ['Address from', !a ? 'None' : a.auto ? 'This computer, because no DHCP server answered' : a.dhcp ? `DHCP server${a.time ? `, ${time(a.time)}` : ''}` : 'Typed in by hand']]), h('p', {class: 'dim'}, 'A simulated computer made by PrempehTech. It runs in your browser.'));
      }; draw(); windowed({app: 'system', title: 'System Information', icon: 'computer', width: 560, height: 430, refresh: draw, live: draw, body: page});
    }

    function settings() {
      const now = () => kit.personal().wallpaper ?? 'server', papers = h('div', {class: 'papers', role: 'group', 'aria-label': 'Background'}, kit.WALLPAPERS.map(([key, name]) => h('button', {'aria-pressed': String(key === now()), onclick: e => { kit.personal({wallpaper: key}); papers.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }}, h('img', {src: kit.wallpaper(key, true), alt: ''}), h('span', {}, name))));
      windowed({app: 'settings', title: 'Settings', icon: 'gear', width: 640, height: 500, body: h('div', {class: 'page'}, h('h2', {}, 'Background'), h('p', {class: 'dim'}, `For ${kit.user().name} on ${id}.`), papers, h('p', {class: 'dim'}, 'Photos from Unsplash.'))});
    }

    return {
      notepad: {title: 'Notepad', icon: 'props', run: notepad, on: true, extra: true}, calc: {title: 'Calculator', icon: 'props', run: calculator, on: true, extra: true}, tasks: {title: 'Task Manager', icon: 'monitor', run: taskManager, on: true, extra: true},
      system: {title: 'System Information', icon: 'computer', run: system, on: true, extra: true}, settings: {title: 'Settings', icon: 'gear', run: settings, on: true, extra: true}
    };
  };
})();
