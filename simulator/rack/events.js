/* Event logs on the simulated Windows machines. Nothing here decides what happens in the lab: observe() compares each
   machine with how it looked last time and writes down what changed, so an event always has a real cause behind it.
   The logic is a set of pure functions, followed by the Event Viewer screen. */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports, S = node ? require('./systems.js') : window.PrempehSystems, D = node ? require('./directory.js') : window.PrempehDirectory, P = node ? require('./printing.js') : window.PrempehPrinting;
  const {SystemError} = S, fail = (code, message) => { throw new SystemError(code, message); }, low = s => String(s ?? '').trim().toLowerCase(), DC = 'DC-01', MAX = 50;
  const SYSTEM = 'System', SECURITY = 'Security', DNS = 'DNS Server', NETWORK = 'Microsoft-Windows-NetworkProfile/Operational', PRINT = 'Microsoft-Windows-PrintService/Operational', PRINT_ADMIN = 'Microsoft-Windows-PrintService/Admin';
  const LEVELS = Object.freeze(['Critical', 'Error', 'Warning', 'Information']);
  /** Every event the lab can write: [log, source, event ID, level, message, what it tells you]. */
  const E = (log, source, id, level, text, help) => Object.freeze({log, source, id, level, text, help});
  const CATALOG = Object.freeze({
    start: E(SYSTEM, 'EventLog', 6005, 'Information', () => 'The Event log service was started.', 'Windows writes this each time it starts, so it marks a restart or the return of power.'),
    service: E(SYSTEM, 'Service Control Manager', 7036, 'Information', (n, s) => `The ${n} service entered the ${s} state.`, 'A service that was stopped by hand leaves only this Information event, not an error. Compare its time with the first complaint.'),
    linkDown: E(SYSTEM, 'Network Adapter', 27, 'Warning', () => 'Ethernet: Network link is disconnected.', 'The adapter has no signal, or it was turned off. Check the lead and the switch port. The source and number come from the adapter’s driver, so they differ between real computers.'),
    linkUp: E(SYSTEM, 'Network Adapter', 32, 'Information', () => 'Ethernet: Network link has been established.', 'The adapter sees a live port. It does not show that the port leads anywhere useful.'),
    noLease: E(SYSTEM, 'Dhcp-Client', 1001, 'Error', () => 'Your computer was not assigned an address from the network (by the DHCP server) for the network adapter Ethernet. Your computer will continue to try to obtain an address on its own.', 'The link works, but no DHCP server answered. Check the DHCP service and scope, and the VLAN of the switch port.'),
    dnsTimeout: E(SYSTEM, 'DNS Client Events', 1014, 'Warning', name => `Name resolution for the name ${name} timed out after none of the configured DNS servers responded.`, 'The computer asked its DNS server and heard nothing. See which server it uses with ipconfig /all, then check that server.'),
    noDomain: E(SYSTEM, 'GroupPolicy', 1129, 'Error', () => 'The processing of Group Policy failed because of lack of network connectivity to a domain controller.', 'The computer is on the network but cannot find the domain. Look for a DNS event at the same time, then check DC-01.'),
    domain: E(SYSTEM, 'GroupPolicy', 1500, 'Information', () => 'The Group Policy settings for the computer were processed successfully.', 'The domain controller can be reached again.'),
    netUp: E(NETWORK, 'NetworkProfile', 10000, 'Information', (name, ip) => `Network Connected\nName: ${name}\nAddress: ${ip}`, 'The computer has a working address. Real Windows leaves the address out of this event.'),
    netDown: E(NETWORK, 'NetworkProfile', 10001, 'Information', name => `Network Disconnected\nName: ${name}`, 'Use the time to see exactly when the connection was lost.'),
    dnsStart: E(DNS, 'DNS-Server-Service', 2, 'Information', () => 'The DNS server has started.', 'Names can be looked up again.'),
    dnsStop: E(DNS, 'DNS-Server-Service', 3, 'Information', () => 'The DNS server has shut down.', 'Every computer that uses this server stops finding names, including the domain.'),
    queueNew: E(PRINT, 'PrintService', 300, 'Information', q => `Printer ${q} was created. No user action is required.`, 'A queue was added on the print server.'),
    queueGone: E(PRINT, 'PrintService', 301, 'Information', q => `Printer ${q} was deleted, and users will no longer be able to print to this printer. No user action is required.`, 'People who used this queue need another one.'),
    queuePaused: E(PRINT, 'PrintService', 303, 'Information', q => `Printer ${q} was paused. No user action is required.`, 'Documents wait until someone resumes the printer.'),
    queueResumed: E(PRINT, 'PrintService', 304, 'Information', q => `Printer ${q} was resumed. No user action is required.`, 'Waiting documents start to print again.'),
    queueChanged: E(PRINT, 'PrintService', 306, 'Information', q => `Settings for printer ${q} were changed. No user action is required.`, 'The port, driver, sharing or permissions changed. The event does not say which, so open the printer’s properties and permissions when trouble started at this time.'),
    printed: E(PRINT, 'PrintService', 307, 'Information', (n, doc, who, from, q, port, pages) => `Document ${n}, ${doc} owned by ${who} on ${from} was printed on ${q} through port ${port}. Pages printed: ${pages}. No user action is required.`, 'The print server sent the document. It cannot see the paper, so this also appears when a wrong driver prints unreadable characters.'),
    deleted: E(PRINT, 'PrintService', 310, 'Information', (n, doc, who, q) => `Document ${n}, ${doc} owned by ${who} was deleted on ${q}. No user action is required.`, 'Someone canceled the document or removed its spool file.'),
    driver: E(PRINT, 'PrintService', 316, 'Information', d => `Printer driver ${d} for Windows x64 was added or updated. No user action is required.`, 'The driver can now be chosen for a queue.'),
    printFailed: E(PRINT_ADMIN, 'PrintService', 372, 'Error', (n, doc, who, q) => `The document ${doc}, owned by ${who}, failed to print on printer ${q}. Try to print the document again, or restart the print spooler. Document number: ${n}.`, 'A damaged document holds up the ones behind it. Stop the spooler, delete that document’s file from the spool folder, then start the spooler.'),
    printWaiting: E(PRINT_ADMIN, 'PrempehTech Port Monitor', 1, 'Warning', (q, port, why) => `Documents are waiting on ${q}. Port ${port}: ${why}.`, 'This event belongs to the lab. On real servers the message depends on the printer maker’s software. Compare the port with the printer’s own address.'),
    signIn: E(SECURITY, 'Security-Auditing', 4624, 'Information', who => `An account was successfully logged on.\nAccount Name: ${who}`, 'Shows who signed in on this computer, and when.'),
    signInFailed: E(SECURITY, 'Security-Auditing', 4625, 'Information', (who, why) => `An account failed to log on.\nAccount Name: ${who}\nFailure Reason: ${why}`, 'In a real log this is marked Audit Failure, and the reason separates a mistyped password from a locked or disabled account.'),
    locked: E(SECURITY, 'Security-Auditing', 4740, 'Information', who => `A user account was locked out.\nAccount Name: ${who}`, 'Too many wrong passwords. Look for failed sign-ins on that person’s computer.'),
    unlocked: E(SECURITY, 'Security-Auditing', 4767, 'Information', who => `A user account was unlocked.\nAccount Name: ${who}`, 'The person can sign in again.'),
    cleared: E(SYSTEM, 'Eventlog', 104, 'Information', (log, who) => `The ${log} log file was cleared.\nAccount Name: ${who}`, 'Older events are gone.'),
    auditCleared: E(SECURITY, 'Eventlog', 1102, 'Information', who => `The audit log was cleared.\nAccount Name: ${who}`, 'Security teams watch for this, because it can hide what happened before.')
  });
  const REASONS = Object.freeze({'bad-credentials': 'Unknown user name or bad password.', locked: 'Account locked out.', disabled: 'Account currently disabled.', 'not-allowed': 'The user has not been granted the requested logon type at this machine.', 'no-domain': 'There are currently no logon servers available.'});

  /* ---------- saved state ---------- */
  const START = Object.freeze({version: 1, next: 1, logs: {}, seen: {}}), map = v => v && typeof v === 'object' && !Array.isArray(v), checked = new WeakMap();
  const valid = v => map(v) && v.version === 1 && Number.isInteger(v.next) && map(v.logs) && map(v.seen) && Object.values(v.seen).every(map) && Object.values(v.logs).every(m => map(m) && Object.values(m).every(l => Array.isArray(l) && l.every(e => map(e) && Number.isInteger(e.n) && Number.isFinite(e.t) && Object.hasOwn(CATALOG, e.e) && Array.isArray(e.a) && e.a.every(x => typeof x === 'string' && x.length <= 200))));
  /** The event part of the shared state. Saves without it, or with a damaged one, start with empty logs. */
  function of(sys) { const v = sys.events; if (!map(v)) return START; if (!checked.has(v)) checked.set(v, valid(v)); return checked.get(v) ? v : START; }
  const machines = sys => Object.keys(sys.machines).filter(id => sys.machines[id].os.startsWith('Windows'));
  const logsOf = id => [SYSTEM, SECURITY, ...(id === DC ? [DNS] : []), NETWORK, ...(id === P?.SERVER ? [PRINT_ADMIN, PRINT] : [])];
  /** Add events: [machine, catalog key, ...words]. Each log keeps its newest 50. */
  function write(sys, list, seen, now) {
    const old = of(sys), v = {...old, seen: seen ?? old.seen, logs: {...old.logs}}; for (const [id, key, ...words] of list) { const log = CATALOG[key].log, mine = v.logs[id] ?? {}; v.logs[id] = {...mine, [log]: [{n: v.next++, t: now, e: key, a: words.map(w => String(w).slice(0, 200))}, ...(mine[log] ?? [])].slice(0, MAX)}; } return {...sys, events: v};
  }

  /* ---------- noticing what changed ---------- */
  function look(sys, dir, id, net) {
    if (!S.isOn(sys, id, net)) return {on: false}; const m = sys.machines[id], a = S.present(sys, id, net), at = S.segment(sys, id, net), up = Boolean(a && at.name && !a.auto), now = {on: true, services: {...m.services}, link: Boolean(a), net: !a ? 'down' : a.auto ? 'auto' : up ? 'up' : 'limited'};
    if (up) { const name = m.joined ? D.DOMAIN.dns : 'www.example.com'; now.ip = a.ip; now.name = S.lookup(sys, id, name, net).code !== 'timeout'; if (m.joined && id !== DC) now.domain = S.domainUp(sys, id, net); }
    if (id === DC) now.locked = D.list(dir).filter(o => o.type === 'user' && o.locked).map(o => o.id).sort();
    if (id === P?.SERVER) { const p = P.of(sys); now.printed = p.finished ?? 0; now.drivers = [...p.drivers]; now.queues = Object.fromEntries(p.queues.map(q => { const list = P.waiting(p, q.id), c = list.length ? P.condition(sys, net, q) : null, head = list.find(j => !j.held); return [q.id, {name: q.name, paused: q.paused, set: JSON.stringify([q.name, q.port, q.driver, q.share, q.location, q.acl]), stuck: c?.ok && head?.corrupt ? head.id : null, wait: c && ['offline', 'jam', 'paper', 'toner'].includes(c.code) ? c.code === 'offline' && !c.device ? P.follow(sys, net, q.port).message : c.message : null}]; })); }
    return now;
  }
  function compare(sys, dir, id, was, now) {
    const out = [], put = (...e) => out.push([id, ...e]); if (!now.on) return out; if (!was.on) { was = {}; put('start'); }
    for (const [n, on] of Object.entries(now.services)) if (was.services?.[n] !== on) { put('service', n, on ? 'running' : 'stopped'); if (n === 'DNS') put(on ? 'dnsStart' : 'dnsStop'); }
    const place = sys.machines[id].joined ? D.DOMAIN.dns : 'Network'; if (was.link !== now.link) put(now.link ? 'linkUp' : 'linkDown'); if (was.net === 'up' && (now.net !== 'up' || was.ip !== now.ip)) put('netDown', place); if (now.net === 'auto' && was.net !== 'auto') put('noLease'); if (now.net === 'up' && (was.net !== 'up' || was.ip !== now.ip)) put('netUp', place, now.ip);
    if (now.name === false && was.name !== false) put('dnsTimeout', sys.machines[id].joined ? D.DOMAIN.dns : 'www.example.com'); if (now.domain === false && was.domain !== false) put('noDomain'); if (now.domain && was.domain === false) put('domain');
    const logon = x => dir.objects[x]?.logon; if (was.locked) { for (const x of now.locked) if (!was.locked.includes(x)) put('locked', logon(x)); for (const x of was.locked) if (!now.locked.includes(x) && logon(x)) put('unlocked', logon(x)); }
    if (now.queues) {
      if (was.drivers) for (const d of now.drivers) if (!was.drivers.includes(d)) put('driver', P.DRIVERS[d]);
      if (was.queues) for (const [q, old] of Object.entries(was.queues)) if (!now.queues[q]) put('queueGone', old.name);
      for (const l of P.of(sys).log.filter(l => l.n > (was.printed ?? now.printed)).reverse()) if (/^Printed/.test(l.result)) put('printed', l.job, l.doc, l.name, `\\\\${l.from}`, l.printer, l.port, l.pages); else put('deleted', l.job, l.doc, l.name, l.printer);
      for (const [q, x] of Object.entries(now.queues)) { const old = was.queues?.[q]; if (was.queues && !old) put('queueNew', x.name); if (old && old.set !== x.set) put('queueChanged', x.name); if (old && old.paused !== x.paused) put(x.paused ? 'queuePaused' : 'queueResumed', x.name); const job = x.stuck !== null && x.stuck !== old?.stuck && P.of(sys).jobs.find(j => j.id === x.stuck); if (job) put('printFailed', job.id, job.doc, job.name, x.name); if (x.wait && x.wait !== old?.wait) put('printWaiting', x.name, P.of(sys).queues.find(y => y.id === q).port, x.wait); }
    }
    return out;
  }
  /** Write down everything that changed since the last look. Returns the same state when nothing did. */
  function observe(sys, dir, net, now = Date.now()) {
    const prev = of(sys), workspace = net?.workspace ?? null;
    // Independent wiring layouts share log history, but each needs a fresh baseline on entry.
    const changed = (prev.workspace ?? null) !== workspace;
    const baseline = changed && Object.keys(prev.seen).length > 0;
    const seen = {}, list = [];
    for (const id of machines(sys)) {
      const current = seen[id] = look(sys, dir, id, net);
      if (!baseline) list.push(...compare(sys, dir, id, prev.seen[id] ?? {}, current));
    }
    if (!changed && !list.length && JSON.stringify(prev.seen) === JSON.stringify(seen)) return sys;
    const next = write(sys, list, seen, now);
    next.events.workspace = workspace;
    return next;
  }
  /** Record a sign-in attempt. `r` is the answer from PrempehSystems.signIn(). Only the name is kept, never the password. */
  const signedIn = (sys, id, logon, r, now = Date.now()) => r.code === 'must-change' || !sys.machines[id].os.startsWith('Windows') ? sys : write(sys, [r.ok ? [id, 'signIn', r.user.logon] : [id, 'signInFailed', String(logon).trim().slice(0, 60) || '-', REASONS[r.code] ?? 'An error occurred during logon.']], null, now);

  /* ---------- reading ---------- */
  const show = (log, e) => { const c = CATALOG[e.e]; return {key: e.n, log, source: c.source, id: c.id, level: c.level, time: e.t, text: c.text(...e.a), help: c.help}; };
  /** Events of one log, or of several, newest first. Only an administrator can read Security. */
  function read(sys, id, logs, token) {
    const names = [logs].flat(); for (const l of names) if (!logsOf(id).includes(l)) fail('no-log', `The specified channel could not be found: ${l}`); if (names.includes(SECURITY) && !token.admin) fail('denied', 'Event Viewer cannot open the Security log. Access is denied. Sign in as an administrator.');
    const mine = of(sys).logs[id] ?? {}; return names.flatMap(l => (mine[l] ?? []).map(e => show(l, e))).sort((a, b) => b.time - a.time || b.key - a.key);
  }
  /** Event IDs as people type them in the filter: 1014, 7000-7040, and a minus sign to leave one out. */
  function parseIds(text) {
    const parts = String(text ?? '').split(',').map(x => x.trim()).filter(Boolean), list = parts.map(x => { const m = /^(-?)(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(x); if (!m || m[3] && Number(m[3]) < Number(m[2])) fail('bad-ids', 'Type event IDs such as 1014, a range such as 7000-7040, or -7036 to leave one out. Separate them with commas.'); return {not: Boolean(m[1]), from: Number(m[2]), to: Number(m[3] ?? m[2])}; });
    const only = list.filter(x => !x.not), not = list.filter(x => x.not), hit = id => x => id >= x.from && id <= x.to; return id => (!only.length || only.some(hit(id))) && !not.some(hit(id));
  }
  /** f: {levels, ids, source, hours, text}. Anything left out matches everything. */
  function filter(list, f = {}, now = Date.now()) { const ids = parseIds(f.ids), word = low(f.text); return list.filter(e => (!f.levels?.length || f.levels.includes(e.level)) && ids(e.id) && (!f.source || e.source === f.source) && (!f.hours || now - e.time <= f.hours * 36e5) && (!word || low(`${e.source} ${e.text}`).includes(word))); }
  function clear(sys, id, log, user, token, now = Date.now()) {
    if (!token.admin) fail('denied', 'Access is denied. Only an administrator can clear a log.'); read(sys, id, log, token); const v = of(sys), next = {...sys, events: {...v, logs: {...v.logs, [id]: {...v.logs[id], [log]: []}}}}; return write(next, [log === SECURITY ? [id, 'auditCleared', user.logon] : [id, 'cleared', log, user.logon]], null, now);
  }
  /** Can this computer read the logs of another one? Returns the state, because names are remembered. */
  function remote(sys, from, to, token, net) {
    if (from === to) return sys; if (!token.admin || token.id === 'local') fail('denied', 'Access is denied. Sign in with a domain administrator account to read another computer’s logs.'); const r = S.resolve(sys, from, to, net);
    if (!r.ok || S.connect(r.sys, from, r.ip, net, 'smb').owner !== to) fail('no-rpc', `Event Viewer cannot connect to ${to}. The RPC server is unavailable. Check its power, its network connection and its name in DNS.`); if (!sys.machines[to].joined) fail('denied', `${to} is not in the domain, so your account has no rights there.`); return r.sys;
  }

  /* ---------- wevtutil ---------- */
  function wevtutil(sys, id, user, token, line, now = Date.now()) {
    const say = (output, next = sys) => ({sys: next, output}), a = [...line.matchAll(/"[^"]*"|(?:[^\s"]|"[^"]*")+/g)].map(m => m[0]), word = low(a[0]), name = (a[1] ?? '').replace(/"/g, ''), log = logsOf(id).find(l => low(l) === low(name)), option = k => a.slice(2).map(x => new RegExp(`^/${k}:(.*)$`, 'i').exec(x)?.[1].replace(/^"|"$/g, '')).find(x => x !== undefined);
    if (['el', 'enum-logs'].includes(word)) return say(logsOf(id).join('\n')); if (!['qe', 'query-events', 'cl', 'clear-log'].includes(word)) return say('wevtutil el                     List the logs\nwevtutil qe <log> [/c:10] [/rd:true] [/q:"*[System[(EventID=7036)]]"]\n                                Read events. /rd:true shows the newest first.\nwevtutil cl <log>               Clear a log'); if (!log) return say('The specified channel could not be found.');
    try {
      if (word.startsWith('cl')) return say('', clear(sys, id, log, user, token, now)); let list = read(sys, id, log, token); const q = option('q') ?? '', ids = [...q.matchAll(/EventID\s*=\s*(\d+)/gi)].map(m => Number(m[1])), levels = [...q.matchAll(/Level\s*=\s*(\d)/gi)].map(m => Number(m[1])); if (q && q !== '*' && !ids.length && !levels.length) return say('The specified query is invalid. In this lab, use EventID=number or Level=1 to 4.');
      list = list.filter(e => (!ids.length || ids.includes(e.id)) && (!levels.length || levels.includes(LEVELS.indexOf(e.level) + 1))); if (low(option('rd')) !== 'true') list.reverse(); const c = option('c'); if (c !== undefined && !/^[1-9]\d{0,3}$/.test(c)) return say('The value of the option c is invalid.');
      return say(list.slice(0, c ? Number(c) : list.length).map((e, i) => `Event[${i}]\n  Log Name: ${e.log}\n  Source: ${e.source}\n  Date: ${new Date(e.time).toLocaleString()}\n  Event ID: ${e.id}\n  Level: ${e.level}\n  Computer: ${id}\n  Description:\n${e.text}\n`).join('\n'));
    } catch (err) { if (!(err instanceof SystemError)) throw err; return say(err.code === 'denied' ? 'Access is denied.' : err.message); }
  }

  const api = Object.freeze({LEVELS, CATALOG, SYSTEM, SECURITY, DNS, NETWORK, PRINT, PRINT_ADMIN, MAX, valid, of, logsOf, observe, signedIn, read, parseIds, filter, clear, remote, wevtutil});
  if (node) { module.exports = api; return; } window.PrempehEvents = api;

  /* ---------- screen ---------- */
  window.PrempehEventApps = kit => {
    const {h, act, alertBox, ask, buttons, check, dialog, field, management, select, textbox, top, sys, net} = kit, home = kit.device.id, me = () => kit.token(), ICON = {Critical: 'error', Error: 'error', Warning: 'warn', Information: 'info'}, NAMES = {[NETWORK]: 'NetworkProfile', [PRINT]: 'PrintService: Operational', [PRINT_ADMIN]: 'PrintService: Admin'}, ADMIN_VIEW = 'Administrative Events';
    const stamp = t => new Date(t).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit'}), HOURS = [['', 'Any time'], ['1', 'Last hour'], ['12', 'Last 12 hours'], ['24', 'Last 24 hours'], ['168', 'Last 7 days']];
    function viewer() {
      let id = home; const filters = {}, refusal = l => { try { remote(sys(), home, id, me(), net()); if (l) read(sys(), id, l, me()); return ''; } catch (err) { if (!(err instanceof SystemError)) throw err; return err.message; } };
      const readable = () => logsOf(id).filter(l => l !== SECURITY || me().admin), all = view => refusal(view === ADMIN_VIEW ? null : view) ? [] : view === ADMIN_VIEW ? read(sys(), id, readable(), me()).filter(e => e.level !== 'Information') : read(sys(), id, view, me()), list = view => filter(all(view), filters[view]);
      function setFilter(view) {
        const f = filters[view] ?? {}, levels = LEVELS.filter(l => view !== ADMIN_VIEW || l !== 'Information').map(l => [l, check(l, f.levels?.includes(l))]), ids = textbox(f.ids ?? '', {placeholder: 'All event IDs', 'data-focus': true}), source = select([['', 'All sources'], ...[...new Set(all(view).map(e => e.source).concat(f.source || []))].sort().map(s => [s, s])], f.source ?? ''), hours = select(HOURS, String(f.hours || '')), text = textbox(f.text ?? '');
        ask('Filter Current Log', 'find', top(), [field('Logged:', hours), h('fieldset', {}, h('legend', {}, 'Event level'), h('div', {class: 'two'}, levels.map(([, c]) => c.el))), field('Event source:', source), field('Event IDs:', ids), h('p', {class: 'dim'}, 'Separate with commas. Use 7000-7040 for a range, or -7036 to leave one out. With no level checked, all levels are shown.'), field('Keywords:', text)], () => { const next = {levels: levels.filter(([, c]) => c.box.checked).map(([l]) => l), ids: ids.value.trim(), source: source.value, hours: Number(hours.value) || 0, text: text.value.trim()}; try { parseIds(next.ids); } catch (err) { alertBox('Filter Current Log', err.message, 'error', top()); return false; } if (next.levels.length || next.ids || next.source || next.hours || next.text) filters[view] = next; else delete filters[view]; w.refresh(); });
      }
      function details(view, key) {
        const events = list(view); let i = Math.max(0, events.findIndex(e => e.key === key)), box; const pane = h('div', {class: 'form event'}), step = (label, by) => h('button', {disabled: !events[i + by], onclick: () => { i += by; draw(); pane.querySelector('button:not(:disabled)')?.focus(); }}, label);
        function draw() { const e = events[i], line = (k, v) => field(k, h('output', {}, v)); pane.replaceChildren(h('pre', {class: 'summary', role: 'status'}, e.text), line('Log Name:', e.log), line('Source:', e.source), line('Event ID:', String(e.id)), line('Level:', e.level), line('Logged:', stamp(e.time)), line('Computer:', sys().machines[id].joined ? `${id}.${D.DOMAIN.dns}` : id), h('p', {class: 'verdict'}, e.help), buttons(step('Newer', -1), step('Older', 1), h('button', {class: 'primary', 'data-focus': true, onclick: () => box.close()}, 'Close'))); }
        draw(); box = dialog('Event Properties', 'props', 540, top(), pane);
      }
      function connect() { const pick = select(Object.keys(sys().machines).filter(m => sys().machines[m].os.startsWith('Windows')).map(m => [m, m === home ? `${m} (this computer)` : m]), id); pick.dataset.focus = ''; ask('Select Computer', 'computer', top(), field('Computer:', pick), x => { if (!act(x, () => remote(sys(), home, pick.value, me(), net()), 'Event Viewer')) return false; id = pick.value; for (const k of Object.keys(filters)) delete filters[k]; w.refresh(); }); }
      const empty = l => alertBox('Event Viewer', `Clear every event in ${NAMES[l] ?? l} on ${id}? This cannot be undone.`, 'warn', top(), () => act(top(), () => clear(remote(sys(), home, id, me(), net()), id, l, kit.user(), me()), 'Event Viewer'));
      const page = l => ({id: l, name: NAMES[l] ?? l, icon: l === ADMIN_VIEW ? 'find' : 'props', cols: ['Level', 'Date and Time', 'Source', 'Event ID', ...(l === ADMIN_VIEW ? ['Log'] : [])], empty: filters[l] ? 'No event matches the filter.' : l === ADMIN_VIEW ? 'No warnings or errors. A service that someone stopped is only Information, so look in System too.' : 'There are no events in this log.', note: () => refusal(l === ADMIN_VIEW ? null : l) || `${id}${filters[l] ? `: filtered, showing ${list(l).length} of ${all(l).length} events` : `: ${all(l).length} events`}`,
        actions: [['Filter Current Log…', () => setFilter(l)], ...(filters[l] ? [['Clear Filter', () => { delete filters[l]; w.refresh(); }]] : []), ...(l !== ADMIN_VIEW && me().admin ? [['Clear Log…', () => empty(l)]] : []), ['Connect to Another Computer…', connect]], rows: () => list(l).map(e => ({key: e.key, icon: ICON[e.level], cells: [e.level, stamp(e.time), e.source, String(e.id), ...(l === ADMIN_VIEW ? [NAMES[e.log] ?? e.log] : [])], open: () => details(l, e.key), actions: [['Event Properties', () => details(l, e.key)]]}))});
      const w = management({app: 'events', title: 'Event Viewer', ic: 'props', width: 980, height: 560, live: true, help: 'Choose a log on the left, then open an event for its full text. Start with the time the trouble began. Events say what a computer noticed, which is not always the cause.', nodes: () => [ADMIN_VIEW, ...logsOf(id)].map(page)});
    }
    return {events: {title: 'Event Viewer', icon: 'props', run: viewer, on: true}};
  };
})();
