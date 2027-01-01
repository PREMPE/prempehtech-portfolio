/* Help with a computer's own network connection: a troubleshooter for the person at the desk, and the reports they send to IT.
   The logic is a set of pure functions. The troubleshooter only says what the computer itself can see, so finding a
   broken riser, port or circuit is still the player's job. Nothing here touches a real network. */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports, S = node ? require('./systems.js') : window.PrempehSystems;
  const MAX = 20, SERVERS = ['DC-01', 'FS-01', 'VMH-01'];
  // Machines in one area share part of their cabling.
  const AREAS = Object.freeze({'Human resources': ['HR-01', 'HR-02', 'HR-03'], Reception: ['FRONT', 'KIOSK'], 'Network operations': ['NOC-01', 'NOC-02'], 'IT workshop': ['TECH-01', 'TECH-02'], 'IT manager': ['IT-MGR'], 'Server room': ['ADMIN', ...SERVERS], 'Floor 02': ['FIN-01', 'SALES-01'], Ottawa: ['OTT-01']});
  const areaOf = id => Object.keys(AREAS).find(a => AREAS[a].includes(id)) ?? 'Headquarters';

  /* ---------- the troubleshooter ---------- */
  const FIXES = Object.freeze({enable: {label: 'Turn the adapter on', admin: true}, renew: {label: 'Renew the address'}, dhcp: {label: 'Get the settings automatically', admin: true}, flush: {label: 'Clear remembered names'}});
  /** The lease is older than a change to the scope, so a renewal would bring different settings. */
  const stale = (sys, id, a) => { const s = a.dhcp && sys.dhcp.scopes.find(x => x.network === a.segment); return Boolean(s) && (s.gateway !== a.gateway || s.dns !== a.dns); };
  /** Check one computer from the inside out, and stop at the first thing that is wrong.
      Returns {ok, code, steps: [{id, check, state: 'ok'|'bad'|'skipped', detail}], advice, fix}. `fix` is a key of FIXES, or null. */
  function diagnose(sys, net, id) {
    const m = sys.machines[id], server = SERVERS.includes(id), manual = !m.nic.dhcp && !server, names = {adapter: 'Network adapter', link: 'Cable link', address: 'IP address', gateway: 'Default gateway', dns: 'DNS server', cache: 'Remembered names', ...(m.joined && id !== 'DC-01' ? {domain: 'Company sign-in'} : {}), internet: 'Internet'}, steps = [];
    const pass = (key, detail) => { steps.push({id: key, check: names[key], state: 'ok', detail}); }, stop = (key, detail, advice, fix = null) => { steps.push({id: key, check: names[key], state: 'bad', detail}); for (const k of Object.keys(names).slice(steps.length)) steps.push({id: k, check: names[k], state: 'skipped', detail: 'Not checked'}); return {ok: false, code: key, steps, advice, fix}; };
    if (!m.nic.enabled) return stop('adapter', 'Turned off', 'The network adapter is turned off in Network Connections.', 'enable'); pass('adapter', 'Turned on');
    const a = S.present(sys, id, net); if (!a) return stop('link', 'No link', 'The port on this computer gets no signal. Check that the lead is pushed in at the computer and at the wall outlet. If both are in, the problem is further away, so report it.'); pass('link', 'Link is up');
    if (a.auto) return stop('address', `${a.ip}, chosen by this computer`, 'No DHCP server answered, so this computer gave itself an address that only works on its own cable. Renew the address. If that fails, report it.', 'renew'); pass('address', `${a.ip}, ${a.dhcp ? 'from DHCP' : 'typed in by hand'}`);
    const again = manual ? 'dhcp' : stale(sys, id, a) ? 'renew' : null, typed = manual ? ' The settings on this computer were typed in by hand and may be wrong.' : again ? ' The settings from DHCP have changed since this computer got its address.' : ' Report it, and say that the address looks right.';
    if (!a.gateway) return stop('gateway', 'None set', `Without a default gateway, this computer can only reach its own network.${typed}`, again); if (!S.connect(sys, id, a.gateway, net).ok) return stop('gateway', `${a.gateway} does not answer`, `This computer cannot reach the way out of its network.${typed}`, again); pass('gateway', `${a.gateway} answers`);
    const wanted = m.joined ? 'fs-01' : 'www.example.com'; if (!a.dns) return stop('dns', 'None set', `Without a DNS server, nothing opens by name.${typed}`, again); const look = S.lookup(sys, id, wanted, net);
    if (!look.ok) return stop('dns', look.code === 'timeout' ? `${a.dns} does not answer` : `${a.dns} does not know ${wanted}`, `Addresses still work, but names do not.${typed}`, again); pass('dns', `${a.dns} answers`);
    const old = Object.entries(m.cache ?? {}).find(([name, ip]) => { const r = S.lookup(sys, id, name, net); return r.ok && r.ip !== ip; }); if (old) return stop('cache', `${old[0]} is remembered as ${old[1]}`, 'The DNS server now gives a different address for this name.', 'flush'); pass('cache', 'Up to date');
    if (names.domain) { if (!S.domainUp(sys, id, net)) return stop('domain', 'Not available', 'The network works, but the server that checks company accounts does not answer. People who signed in here before can still sign in. Report it.'); pass('domain', 'Available'); }
    if (!S.lookup(sys, id, 'www.example.com', net).ok || !S.online(sys, id, net)) return stop('internet', 'Websites do not open', 'Everything inside the company works from here, so the problem is on the way out. Report it.'); pass('internet', 'Websites open'); return {ok: true, code: 'ok', steps, advice: '', fix: null};
  }
  /** Apply a fix. Returns {ok, message, sys}. */
  function repair(sys, net, id, fix) {
    if (fix === 'renew') { const r = S.renew(sys, id, net); return {ok: r.ok, message: r.ok ? `The new address is ${r.ip}.` : 'No DHCP server answered.', sys: r.sys}; } if (fix === 'flush') return {ok: true, message: 'Remembered names were cleared.', sys: S.flush(sys, id)};
    if (fix === 'enable') return {ok: true, message: 'The adapter is on.', sys: S.setNic(sys, id, {enabled: true}, net)}; if (fix === 'dhcp') return {ok: true, message: 'The settings now come from DHCP.', sys: S.setNic(sys, id, {dhcp: true}, net)}; throw new S.SystemError('no-fix', 'That fix does not exist.');
  }

  /* ---------- reports to IT ---------- */
  /** Saves without reports, or with damaged ones, start with none. */
  const listOf = sys => (Array.isArray(sys.reports) ? sys.reports : []).filter(r => r && Number.isInteger(r.id) && Object.hasOwn(sys.machines, r.machine) && Number.isFinite(r.time) && ['from', 'text', 'found'].every(k => typeof r[k] === 'string')).slice(0, MAX);
  function report(sys, net, id, from, text = '', now = Date.now()) {
    const list = listOf(sys), d = diagnose(sys, net, id), bad = d.steps.find(s => s.state === 'bad'); if (list.some(r => r.machine === id && !r.closed)) throw new S.SystemError('reported', `${id} already has an open report. IT is looking at it.`);
    return {...sys, reports: [{id: 1 + Math.max(0, ...list.map(r => r.id)), machine: id, from: String(from).slice(0, 60), text: String(text).trim().slice(0, 200), found: bad ? `${bad.check}: ${bad.detail}` : 'The troubleshooter found nothing wrong', time: now, closed: null}, ...list].slice(0, MAX)};
  }
  function close(sys, reportId, now = Date.now()) { const list = listOf(sys); if (!list.some(r => r.id === reportId)) throw new S.SystemError('no-report', 'That report no longer exists.'); return {...sys, reports: list.map(r => r.id === reportId ? {...r, closed: now} : r)}; }
  /** Compare a machine with the ones that share its cabling, and with the rest of the company. Returns lines for the person on the help desk. */
  function compare(sys, net, id) {
    const area = areaOf(id), state = m => !S.isOn(sys, m, net) ? 'has no power' : S.address(sys, m, net) && !S.address(sys, m, net).auto ? 'is on the network' : S.present(sys, m, net) ? 'has a link but no network' : 'has no link', near = (AREAS[area] ?? []).filter(m => m !== id), far = Object.values(AREAS).flat().filter(m => !(AREAS[area] ?? []).includes(m)), good = far.filter(m => state(m) === 'is on the network');
    return [{where: `${id}, ${area}`, state: state(id), self: true}, ...near.map(m => ({where: `${m}, ${area}`, state: state(m)})), {where: 'Everywhere else', state: `${good.length} of ${far.length} on the network`}];
  }
  const api = Object.freeze({AREAS, FIXES, areaOf, diagnose, repair, listOf, report, close, compare}); if (node) { module.exports = api; return; } window.PrempehConnection = api;

  /* ---------- screens ---------- */
  window.PrempehConnectionApps = kit => {
    const {h, act, alertBox, ask, buttons, dialog, field, management, textbox, time, top, admin, windowed, sys, net} = kit, id = kit.device.id, css = {ok: 'ok', bad: 'bad', skipped: ''};
    const table = (cols, rows) => h('div', {class: 'gridwrap'}, h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c)))), h('tbody', {}, rows.map(r => h('tr', {}, h('td', {}, r[0]), h('td', {class: `state ${r[2]}`}, r[1]))))));
    function help() {
      const box = h('div', {class: 'practice help'}); let w, note = '';
      function draw(focus = true) {
        const d = diagnose(sys(), net(), id), fix = FIXES[d.fix], blocked = fix?.admin && !kit.token().admin, sent = listOf(sys()).some(r => r.machine === id && !r.closed), first = h('button', {class: 'big', onclick: () => { if (d.ok || !fix || blocked) { note = ''; return draw(); } try { const r = repair(sys(), net(), id, d.fix); note = r.message; kit.commit(r.sys); } catch (err) { if (!(err instanceof S.SystemError)) throw err; note = err.message; } draw(); }}, d.ok || !fix || blocked ? 'Check again' : fix.label);
        box.replaceChildren(...[h('h2', {role: 'status'}, d.ok ? 'This computer’s connection works' : `Problem found: ${d.steps.find(s => s.state === 'bad').check.toLowerCase()}`), note && h('p', {class: 'verdict'}, note), d.advice && h('p', {}, d.advice), blocked && h('p', {}, `An administrator can fix this here: ${fix.label.toLowerCase()}.`), table(['Check', 'Result'], d.steps.map(s => [s.check, s.detail, css[s.state]])), h('div', {class: 'actions left'}, first, h('button', {disabled: sent, onclick: send}, sent ? 'Reported to IT' : 'Report to IT…'))].filter(Boolean)); if (focus) first.focus();
      }
      function send() { const text = textbox('', {'data-focus': true, maxLength: 200, placeholder: 'For example: the shared folder will not open'}); ask('Report to IT', 'task', w, [field('What is wrong?', text), h('p', {class: 'dim'}, 'The result of the troubleshooter is sent too. IT sees reports in Help Desk on ADMIN, IT-MGR and the Network operations computers.')], x => { const done = act(x, () => report(sys(), net(), id, kit.user().name, text.value), 'Report to IT'); if (done) { note = 'Your report was sent.'; draw(false); } return done; }, 'Send'); }
      w = windowed({app: 'help', title: 'Connection Troubleshooter', icon: 'find', width: 620, height: 520, body: h('div', {class: 'list'}, box)}); draw();
    }
    function desk() {
      const open = r => { let w; const d = diagnose(sys(), net(), r.machine), lines = compare(sys(), net(), r.machine); w = dialog(`Report ${r.id}: ${r.machine}`, 'task', 600, top(), h('div', {class: 'form'}, h('p', {}, h('b', {}, r.from), `, ${areaOf(r.machine)}, ${time(r.time)}`), r.text && h('p', {}, `“${r.text}”`), field('When reported:', h('output', {}, r.found)), field('Now:', h('output', {}, d.ok ? 'All checks pass' : `${d.steps.find(s => s.state === 'bad').check}: ${d.steps.find(s => s.state === 'bad').detail}`)), table(['Who else is affected', 'Now'], lines.map(l => [l.where, l.state, l.state === 'is on the network' ? 'ok' : l.state.startsWith('has') ? 'bad' : ''])), h('p', {class: 'dim'}, 'If neighbours fail together, look for something they share. If only one fails, start at its own desk.'), buttons(h('button', {class: 'primary', 'data-focus': true, onclick: () => w.close()}, 'Close')))); };
      const rows = closed => listOf(sys()).filter(r => Boolean(r.closed) === closed).map(r => { const ok = diagnose(sys(), net(), r.machine).ok; return {key: r.id, state: ok ? 'ok' : 'bad', cells: [`${r.id}. ${r.machine}`, ok ? 'Working now' : 'Not working', areaOf(r.machine), r.from, r.text || r.found, time(r.closed || r.time)], open: () => open(r), actions: [['Open…', () => open(r)], ...(closed ? [] : [['Close report', () => ok ? act(top(), () => close(sys(), r.id), 'Help Desk') : alertBox('Help Desk', `${r.machine} still has a problem. Close the report anyway?`, 'warn', top(), () => act(top(), () => close(sys(), r.id), 'Help Desk'))]])]}; });
      management({app: 'desk', title: 'Help Desk', ic: 'task', width: 960, height: 460, live: true, help: 'Reports that people send from the Connection Troubleshooter. The status is checked again all the time, so you can see when a repair worked.', nodes: () => { const waiting = rows(false); return [{id: 'open', name: `Open (${waiting.length})`, icon: 'task', cols: ['Computer', 'Status', 'Where', 'From', 'Problem', 'Reported'], stateCol: 1, empty: 'No open reports.', rows: () => waiting}, {id: 'closed', name: 'Closed', icon: 'props', cols: ['Computer', 'Status', 'Where', 'From', 'Problem', 'Closed'], stateCol: 1, empty: 'No reports have been closed yet.', rows: () => rows(true)}]; }});
    }
    return {help: {title: 'Connection Troubleshooter', icon: 'find', run: help, on: true}, desk: {title: 'Help Desk', icon: 'task', run: admin(desk), on: ['ADMIN', 'IT-MGR', 'NOC-01', 'NOC-02'].includes(id)}};
  };
})();
