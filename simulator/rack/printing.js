/* Printers on the company network. FS-01 is the print server: it holds the print queues, their drivers and permissions, and
   the spooler that sends each document to a printer. The logic is a set of pure functions, followed by the screens.
   Paper, toner, jams, power and cabling belong to the building and are only read here, from network().printers. No real
   printer is ever used. */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports, S = node ? require('./systems.js') : window.PrempehSystems, D = node ? require('./directory.js') : window.PrempehDirectory;
  const {SystemError} = S, fail = (code, message) => { throw new SystemError(code, message); }, copy = v => JSON.parse(JSON.stringify(v)), low = s => String(s ?? '').trim().toLowerCase();
  const SERVER = 'FS-01', SERVICE = 'Print Spooler', FOLDER = 'C:\\Windows\\System32\\spool\\PRINTERS', PAGE = 1500, MAX_JOBS = 40, MAX_LOG = 40;
  const RIGHTS = Object.freeze(['No access', 'Print', 'Manage documents', 'Manage this printer']);
  /** The two printers. Each needs the driver written for its language. */
  const PRINTERS = Object.freeze({'PRN-01': {model: 'Office Mono 400', driver: 'mono'}, 'PRN-02': {model: 'Office Color 700', driver: 'color'}});
  const DRIVERS = Object.freeze({mono: 'Office Mono PCL6', color: 'Office Color PS', text: 'Generic / Text Only'});
  const START = Object.freeze({version: 1, next: 2, nextJob: 1, drivers: ['mono', 'text'], counts: {}, using: {}, jobs: [], log: [], queues: [{id: 'q1', name: 'HR-Laser', port: '10.20.10.31', driver: 'mono', share: 'HR-Laser', location: 'Human resources', paused: false, acl: [{who: 'everyone', level: 1, deny: false}]}]});

  /* ---------- saved state ---------- */
  const text = (v, max) => typeof v === 'string' && v.length <= max, whole = v => Number.isInteger(v) && v >= 0, map = v => v && typeof v === 'object' && !Array.isArray(v), checked = new WeakMap();
  function valid(p) {
    if (!map(p) || p.version !== 1 || !whole(p.next) || !whole(p.nextJob) || !map(p.counts) || !map(p.using) || ![p.drivers, p.queues, p.jobs, p.log].every(Array.isArray)) return false;
    return p.drivers.every(d => Object.hasOwn(DRIVERS, d)) && Object.values(p.counts).every(whole) && Object.values(p.using).every(u => map(u) && Array.isArray(u.list)) &&
      p.queues.every(q => map(q) && ['id', 'name', 'port', 'driver', 'location'].every(k => text(q[k], 80)) && (q.share === null || text(q.share, 40)) && Array.isArray(q.acl) && q.acl.every(a => map(a) && [1, 2, 3].includes(a.level))) &&
      p.jobs.every(j => map(j) && whole(j.id) && whole(j.pages) && whole(j.done) && (j.at === null || Number.isFinite(j.at)) && ['queue', 'doc', 'owner', 'name'].every(k => text(j[k], 120))) && p.log.every(l => map(l) && Number.isFinite(l.time) && ['doc', 'result', 'printer', 'name'].every(k => text(l[k], 160)));
  }
  /** The printing part of the shared state. Saves without it, or with a damaged one, use the starting setup. */
  function of(sys) { const p = sys.printing; if (!p || typeof p !== 'object') return START; if (!checked.has(p)) checked.set(p, valid(p)); return checked.get(p) ? p : START; }
  const edit = (sys, change) => { const p = copy(of(sys)); change(p); return {...sys, printing: p}; }, queueOf = (p, id) => p.queues.find(q => q.id === id) ?? fail('no-printer', 'This printer no longer exists on the print server.');

  /* ---------- the printers themselves ---------- */
  const left = (supply, key, count) => supply && Number.isFinite(supply[key]) ? Math.max(0, Math.min(supply[key], supply[key] - (count - (supply.at || 0)))) : Infinity;
  /** What a printer shows on its own panel. `count` is its page counter. */
  function device(sys, net, id, count = of(sys).counts[id] ?? 0) {
    const r = net?.printers?.[id] ?? {}, say = (code, message) => ({ok: code === 'ready', code, message, sheets: left(r.paper, 'sheets', count), toner: left(r.toner, 'pages', count)}), a = S.address(sys, id, net);
    if (!S.isOn(sys, id, net)) return say('offline', 'No power'); if (r.jam) return say('jam', 'Paper jam'); if (left(r.paper, 'sheets', count) < 1) return say('paper', 'Out of paper'); if (left(r.toner, 'pages', count) < 1) return say('toner', 'Out of toner');
    return !a ? say('offline', 'No network connection') : a.auto ? say('offline', 'No address from DHCP') : say('ready', 'Ready');
  }
  const running = (sys, net) => S.isOn(sys, SERVER, net) && sys.machines[SERVER].services[SERVICE] !== false;
  /** Follow a port from the print server. Returns {ok, code, message, device}. */
  function follow(sys, net, port) {
    const off = message => ({ok: false, code: 'offline', message, device: null}), byName = !/^[\d.]+$/.test(port), r = byName ? S.lookup(sys, SERVER, port, net) : {ok: true, ip: port}; if (!r.ok) return off(`${port} is not found in DNS`);
    const p = S.connect(sys, SERVER, r.ip, net, 'print'); if (!p.ok) return off(`${r.ip} does not answer`); return Object.hasOwn(PRINTERS, p.owner ?? '') ? {ok: true, code: 'ready', message: `${p.owner} answers at ${r.ip}`, device: p.owner} : off(`${r.ip} is not a printer`);
  }
  /** Can this queue send its next document? */
  function condition(sys, net, q, counts = of(sys).counts) {
    const no = (code, message, dev = null) => ({ok: false, code, message, device: dev}); if (!running(sys, net)) return no('stopped', 'Print spooler stopped'); if (q.paused) return no('paused', 'Paused'); const p = follow(sys, net, q.port); if (!p.ok) return no('offline', 'Offline');
    const d = device(sys, net, p.device, counts[p.device] ?? 0); return {ok: d.ok, code: d.code, message: d.message, device: p.device};
  }
  const head = (p, queue) => p.jobs.find(j => j.queue === queue && !j.held), waiting = (p, queue) => p.jobs.filter(j => j.queue === queue);
  const record = (p, j, q, result, ok, time) => { p.finished = (p.finished ?? 0) + 1; p.log.unshift({n: p.finished, job: j.id, from: j.from, port: q?.port ?? '', time, doc: j.doc, name: j.name, owner: j.owner, printer: q?.name ?? '', pages: j.done, result, ok}); p.log.length = Math.min(p.log.length, MAX_LOG); };
  const garbled = (q, dev) => q.driver !== 'text' && q.driver !== PRINTERS[dev].driver;
  /** Let time pass. Printers that were just connected ask for an address, and each queue prints what it can. Returns the same state when nothing happened. */
  function advance(sys, net, now = Date.now()) {
    let next = Object.keys(PRINTERS).filter(id => sys.machines[id]).reduce((s, id) => { if (!S.address(s, id, net)?.auto) return s; const r = S.renew(s, id, net, now); return r.ok ? r.sys : s; }, sys); if (!of(next).jobs.length) return next; const p = copy(of(next)), busy = new Set(); let moved = false;
    for (const q of p.queues) for (;;) {
      const j = head(p, q.id); if (!j) break; const c = condition(next, net, q, p.counts); if (j.corrupt || !c.ok || busy.has(c.device)) { if (j.at !== null) { j.at = null; moved = true; } break; }
      if (j.at === null || j.at > now) { j.at = now; moved = true; } const d = device(next, net, c.device, p.counts[c.device] ?? 0), n = Math.min(Math.floor((now - j.at) / PAGE), j.pages - j.done, d.sheets, d.toner);
      if (n > 0) { j.done += n; j.at += n * PAGE; p.counts[c.device] = (p.counts[c.device] ?? 0) + n; moved = true; } if (j.done < j.pages) { busy.add(c.device); break; }
      const bad = garbled(q, c.device); record(p, j, q, bad ? 'Printed, but only unreadable characters' : q.driver === 'text' ? 'Printed as plain text' : 'Printed', !bad, j.at); p.jobs = p.jobs.filter(x => x !== j); moved = true; const after = head(p, q.id); if (after && !after.corrupt) after.at = j.at;
    }
    if (moved) next = {...next, printing: p}; return next;
  }
  /** What a printer's own light and screen show. The building can call this through PrempehDesktop.printer(). */
  function panel(sys, net, id) {
    if (!Object.hasOwn(PRINTERS, id)) fail('no-printer', `There is no printer named ${id}.`); const p = of(sys), d = device(sys, net, id), mine = p.queues.filter(q => follow(sys, net, q.port).device === id), busy = d.ok && mine.some(q => { const j = head(p, q.id); return j && j.at !== null && !j.corrupt; });
    return {pages: p.counts[id] ?? 0, state: busy ? 'printing' : d.code, message: busy ? 'Printing' : d.message, waiting: mine.reduce((n, q) => n + waiting(p, q.id).length, 0)};
  }

  /* ---------- printing from a computer ---------- */
  const rights = (q, token) => token.admin ? 3 : S.level(q.acl, token), shared = p => p.queues.filter(q => q.share), key = (id, token) => `${id}|${token.id}`;
  const localOk = (sys, id) => sys.machines[id].services[SERVICE] !== false, needLocal = (sys, id) => { if (!localOk(sys, id)) fail('local-spooler', `The Print Spooler service on ${id} is not running.`); };
  /** Can this computer talk to the print server? Returns {ok, message, sys}; keep sys, because names are remembered. */
  function server(sys, id, token, net) {
    const no = (message, s = sys) => ({ok: false, message, sys: s}); if (id === SERVER) return running(sys, net) ? {ok: true, sys} : no('The Print Spooler service on FS-01 is not running.');
    const r = S.resolve(sys, id, SERVER, net), lost = no('Windows cannot connect to the print server \\\\FS-01. Check the network connection and that the server is on.', r.sys); if (!r.ok || S.connect(r.sys, id, r.ip, net, 'smb').owner !== SERVER) return lost;
    if (token.id === 'local' || !S.domainUp(r.sys, id, net)) return no('Sign in with a domain account to use printers on \\\\FS-01.', r.sys); return running(r.sys, net) ? {ok: true, sys: r.sys} : no('\\\\FS-01 answers, but its Print Spooler service is not running.', r.sys);
  }
  const reach = (sys, id, token, net) => { needLocal(sys, id); const r = server(sys, id, token, net); return r.ok ? r.sys : fail('no-server', r.message); };
  /** The printers a person has on this computer. The print server itself shows every queue. */
  function installed(sys, id, token) { const p = of(sys), u = p.using[key(id, token)] ?? {list: [], main: null}, list = id === SERVER ? p.queues : p.queues.filter(q => u.list.includes(q.id)); return list.map(q => ({...q, main: u.main === q.id || u.main === null && q === list[0]})); }
  function install(sys, id, token, net, path) {
    const next = reach(sys, id, token, net), m = /^(?:\\\\(?:fs-01(?:\.prempehtech\.local)?)\\)?([^\\]+)$/i.exec(String(path).trim()), q = m && shared(of(next)).find(x => low(x.share) === low(m[1])); if (!q) fail('no-printer', 'No printer with that name is shared on \\\\FS-01.'); if (!rights(q, token)) fail('denied', `You do not have access to ${q.name}. Ask an administrator for the Print permission.`);
    return edit(next, p => { const u = p.using[key(id, token)] ??= {list: [], main: null}; if (!u.list.includes(q.id)) u.list.push(q.id); u.main ??= q.id; });
  }
  const uninstall = (sys, id, token, queue) => edit(sys, p => { const u = p.using[key(id, token)]; if (!u) return; u.list = u.list.filter(x => x !== queue); if (u.main === queue) u.main = u.list[0] ?? null; });
  const setMain = (sys, id, token, queue) => edit(sys, p => { (p.using[key(id, token)] ??= {list: [], main: null}).main = queue; });
  const pagesOf = body => Math.max(1, Math.ceil(String(body).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 90)), 0) / 50));
  function print(sys, id, user, token, net, {queue, doc, pages = 1, copies = 1}, now = Date.now()) {
    const next = reach(sys, id, token, net), p = of(next), q = queueOf(p, queue); if (id !== SERVER && !q.share) fail('no-printer', `${q.name} is no longer shared.`); if (!rights(q, token)) fail('denied', `You do not have permission to print on ${q.name}.`);
    if (!Number.isInteger(copies) || copies < 1 || copies > 20) fail('bad-copies', 'Type a number of copies from 1 to 20.'); if (p.jobs.length >= MAX_JOBS) fail('full', 'The print server has too many waiting documents. Clear the queue first.');
    return edit(next, x => { x.jobs.push({id: x.nextJob++, queue, doc: String(doc).slice(0, 80), owner: token.id, name: String(user.logon).slice(0, 60), from: id, pages: Math.max(1, Math.min(200, pages * copies)), done: 0, at: null, time: now, held: false, corrupt: false, deleting: false}); });
  }
  /** What the queue window says about one document. */
  function jobState(sys, net, j) { const p = of(sys), q = queueOf(p, j.queue), c = condition(sys, net, q); if (j.deleting) return 'Deleting'; if (j.held) return 'Paused'; if (j !== head(p, j.queue)) return 'Waiting'; if (j.corrupt && c.ok) return 'Error'; return c.ok ? j.at === null ? 'Waiting' : `Printing, ${j.done} of ${j.pages}` : c.message; }
  /** action: pause, resume or cancel. People may change their own documents; anyone else's needs Manage documents. */
  function manageJob(sys, id, token, net, jobId, action, now = Date.now()) {
    const next = reach(sys, id, token, net), j = of(next).jobs.find(x => x.id === jobId) ?? fail('no-job', 'This document is no longer in the queue.'); if (j.owner !== token.id && rights(queueOf(of(next), j.queue), token) < 2) fail('denied', 'Access is denied. You can only change your own documents.');
    return edit(next, p => { const x = p.jobs.find(y => y.id === jobId); if (action !== 'cancel') { x.held = action === 'pause'; x.at = null; } else if (x.corrupt) x.deleting = true; else { record(p, x, queueOf(p, x.queue), 'Canceled', false, now); p.jobs = p.jobs.filter(y => y !== x); } });
  }
  function manageQueue(sys, id, token, net, queue, action, now = Date.now()) {
    const next = reach(sys, id, token, net), level = rights(queueOf(of(next), queue), token); if (level < (action === 'clear' ? 2 : 3)) fail('denied', 'Access is denied. You do not have permission to manage this printer.');
    return edit(next, p => { const q = queueOf(p, queue); if (action !== 'clear') { q.paused = action === 'pause'; return; } for (const j of waiting(p, queue)) if (j.corrupt) j.deleting = true; else record(p, j, q, 'Canceled', false, now); p.jobs = p.jobs.filter(j => j.queue !== queue || j.corrupt); });
  }

  /* ---------- the print server ---------- */
  const needServer = (sys, net) => { if (!S.isOn(sys, SERVER, net)) fail('no-host', 'FS-01 has no power.'); if (!running(sys, net)) fail('stopped', 'The Print Spooler service on FS-01 is not running.'); };
  function setSpooler(sys, net, on) { if (!S.isOn(sys, SERVER, net)) fail('no-host', 'FS-01 has no power.'); return S.setService(sys, SERVER, SERVICE, on); }
  function addDriver(sys, net, id) { needServer(sys, net); if (!Object.hasOwn(DRIVERS, id)) fail('no-driver', 'Choose a driver from the list.'); return of(sys).drivers.includes(id) ? sys : edit(sys, p => { p.drivers.push(id); }); }
  /** Make a queue, or change one when `id` is given. */
  function setQueue(sys, net, change, id = null) {
    needServer(sys, net); const p = of(sys), old = id === null ? {paused: false, location: '', share: null, acl: START.queues[0].acl} : queueOf(p, id), q = {...copy(old), ...change}, clean = v => String(v ?? '').trim(); q.name = clean(q.name); q.port = low(q.port); q.location = clean(q.location).slice(0, 40); q.share = q.share === null ? null : clean(q.share);
    if (!/^[^\\,!"<>|/]{1,40}$/.test(q.name)) fail('bad-name', 'Type a printer name of up to 40 characters, without \\ / , ! " < > |'); if (p.queues.some(x => x.id !== id && low(x.name) === low(q.name))) fail('name-taken', `A printer named ${q.name} already exists.`);
    if (/^[\d.]+$/.test(q.port) ? !(q.port.split('.').length === 4 && q.port.split('.').every(n => n !== '' && Number(n) <= 255)) : !/^[a-z0-9]([a-z0-9.-]{0,60}[a-z0-9])?$/.test(q.port)) fail('bad-port', 'Type the printer’s IP address or its name in DNS.'); if (!p.drivers.includes(q.driver)) fail('no-driver', 'Install that driver on the print server first.');
    if (q.share !== null) { if (!/^[\w $-]{1,40}$/.test(q.share)) fail('bad-share', 'Use letters, numbers, spaces and hyphens for the share name.'); if (p.queues.some(x => x.id !== id && low(x.share) === low(q.share)) || sys.files.shares.some(s => low(s.name) === low(q.share))) fail('name-taken', `The share name ${q.share} is already in use on FS-01.`); }
    q.acl = q.acl.map(a => { if (![1, 2, 3].includes(a.level)) fail('bad-permission', 'Choose Print, Manage documents or Manage this printer.'); return {who: String(a.who), level: a.level, deny: Boolean(a.deny)}; });
    return edit(sys, x => { if (id === null) x.queues.push({id: `q${x.next++}`, ...q}); else Object.assign(x.queues.find(y => y.id === id), q); });
  }
  function removeQueue(sys, net, id) { needServer(sys, net); if (waiting(of(sys), id).length) fail('busy', 'Documents are still waiting on this printer. Cancel them first.'); return edit(sys, p => { p.queues = p.queues.filter(q => q.id !== id); for (const u of Object.values(p.using)) { u.list = u.list.filter(x => x !== id); if (u.main === id) u.main = u.list[0] ?? null; } }); }
  /** The files the spooler keeps on disk for each waiting document. */
  const files = sys => of(sys).jobs.map(j => ({job: j.id, name: `${String(j.id).padStart(5, '0')}.SPL`, doc: j.doc, owner: j.name}));
  /** Delete spool files: one document's, or all of them. The spooler locks them while it runs. */
  function clearFiles(sys, net, jobId = null, now = Date.now()) {
    if (!S.isOn(sys, SERVER, net)) fail('no-host', 'FS-01 has no power.'); if (running(sys, net)) fail('in-use', 'The file is open in Print Spooler. Stop the service, then try again.');
    return edit(sys, p => { for (const j of p.jobs) if (jobId === null || j.id === jobId) record(p, j, p.queues.find(q => q.id === j.queue), 'Deleted from the spool folder', false, now); p.jobs = p.jobs.filter(j => jobId !== null && j.id !== jobId); });
  }

  /* ---------- monitoring and practice faults ---------- */
  function checks(sys, net) {
    const p = of(sys); if (!running(sys, net)) return []; // The stopped service or server has its own line.
    return p.queues.map(q => { const c = condition(sys, net, q), n = waiting(p, q.id).length, stuck = Boolean(head(p, q.id)?.corrupt), state = c.ok && !stuck ? 'OK' : stuck || n ? 'Critical' : 'Warning'; return {id: `print-${q.id}`, system: SERVER, check: `Printer ${q.name}`, state, detail: `${stuck && c.ok ? 'A document is stuck' : c.message}${n ? `, ${n} waiting` : ''}`, acknowledged: state !== 'OK' && sys.acks[`print-${q.id}`] === state}; });
  }
  const hrQueue = (s, net) => of(s).queues.find(q => q.share && follow(s, net, q.port).device === 'PRN-01'), works = (s, net) => Boolean(running(s, net) && hrQueue(s, net)), mary = d => { const u = D.byLogon(d, 'mokafor'); return u && D.tokenOf(d, u.id); };
  S.addFaults([
    {id: 'spooler-stopped', from: 'Mary Okafor', report: 'I can open files on FS-01, but every printer has stopped working.', hint: 'Look at the services on FS-01, not only at the printers.', make: (s, d) => works(s) ? [S.setService(s, SERVER, SERVICE, false), d] : null, fixed: s => s.machines[SERVER].services[SERVICE] !== false},
    {id: 'printer-port', from: 'HR supervisor', report: 'The laser printer in HR shows as offline. Its own screen says it is ready.', hint: 'Compare the address the printer has with the port that FS-01 sends to.', make: null, fixed: (s, d, net) => Boolean(hrQueue(s, net))},
    {id: 'print-stuck', from: 'Daniel Reyes', report: 'One document has blocked the HR printer. I tried to cancel it, and it just says Deleting.', hint: 'The spooler keeps each document in a file, and it cannot delete a damaged one while it is running.', make: null, fixed: s => !of(s).jobs.some(j => j.corrupt)},
    {id: 'printer-denied', from: 'Mary Okafor', report: 'The HR printer says I don’t have access. Priya in IT can still print on it.', hint: 'Open the permissions of the printer on FS-01, and check the groups of the person who reported it.', make: null, fixed: (s, d, net) => { const t = mary(d), q = hrQueue(s, net); return !t || Boolean(q && rights(q, t)); }}
  ].map(f => ({...f, make: {
    'printer-port': (s, d) => { const q = hrQueue(s); return q ? [edit(s, p => { queueOf(p, q.id).port = '10.20.10.39'; }), d] : null; },
    'print-stuck': (s, d) => { const q = hrQueue(s), u = D.byLogon(d, 'pnair'), v = D.byLogon(d, 'dreyes'); if (!q || !u || !v || !works(s)) return null; const job = (x, doc, pages, extra) => x.jobs.push({id: x.nextJob++, queue: q.id, doc, pages, done: 0, at: null, time: Date.now(), held: false, corrupt: false, deleting: false, ...extra}); return [edit(s, x => { job(x, 'Floor plan (damaged).pdf', 6, {owner: u.id, name: u.logon, from: 'TECH-01', corrupt: true, deleting: true}); job(x, 'Interview schedule.docx', 2, {owner: v.id, name: v.logon, from: 'HR-02'}); }), d]; },
    'printer-denied': (s, d) => { const q = hrQueue(s), it = D.list(d).find(o => o.type === 'group' && o.name === 'IT-Support'), t = mary(d); return q && it && t && !t.groups.includes(it.id) && !t.admin ? [edit(s, p => { queueOf(p, q.id).acl = [{who: it.id, level: 2, deny: false}]; }), d] : null; }
  }[f.id] ?? f.make})));

  const api = Object.freeze({SERVER, SERVICE, FOLDER, PAGE, RIGHTS, PRINTERS, DRIVERS, valid, of, device, follow, condition, advance, panel, rights, shared, localOk, server, installed, install, uninstall, setMain, pagesOf, print, jobState, manageJob, manageQueue, setSpooler, addDriver, setQueue, removeQueue, files, clearFiles, running, waiting, checks});
  if (node) { module.exports = api; return; } window.PrempehPrinting = api;

  /* ---------- screens ---------- */
  window.PrempehPrintApps = kit => {
    const {h, act, alertBox, ask, buttons, check, dialog, field, management, select, textbox, time, top, admin, sys, dir, net, nameOf} = kit, id = kit.device.id, me = () => kit.token(), dim = t => h('p', {class: 'dim'}, t), css = c => c === 'ready' ? 'ok' : ['paused', 'paper', 'toner'].includes(c) ? 'warn' : 'bad';
    const say = (message, kind = 'info') => alertBox('Printers', message, kind, top()), status = q => { const c = condition(sys(), net(), q), stuck = c.ok && head(of(sys()), q.id)?.corrupt; return stuck ? {code: 'error', message: 'Error, document stuck'} : c; };
    const send = (owner, queue, doc, pages, copies = 1) => act(owner, () => print(sys(), id, kit.user(), me(), net(), {queue, doc, pages, copies}), 'Print');

    /* ---------- a person's printers ---------- */
    function add() {
      const r = localOk(sys(), id) ? server(sys(), id, me(), net()) : {ok: false, message: `The Print Spooler service on ${id} is not running.`, sys: sys()}; kit.commit(r.sys); if (!r.ok) return say(r.message, 'error'); const list = shared(of(sys())), pick = select([...list.map(q => [q.share, `${q.share}${q.location ? `, ${q.location}` : ''}`]), ['', 'Another name…']]), path = textbox('\\\\FS-01\\'), row = field('Shared printer:', path), sync = () => { row.hidden = Boolean(pick.value); }; pick.setAttribute('data-focus', ''); pick.onchange = sync; sync();
      ask('Add Printer', 'printer', top(), [field('Printers on FS-01:', pick), row, dim('The driver comes from the print server. The printer is added for your account on this computer.')], w => act(w, () => install(sys(), id, me(), net(), pick.value || path.value), 'Add Printer'), 'Add');
    }
    function printers() {
      management({app: 'printers', title: 'Printers', ic: 'printer', width: 820, height: 440, live: true, help: 'Printers are shared by the print server, FS-01. Your documents wait there until the printer is ready.', nodes: () => [
        {id: 'mine', name: 'Printers', icon: 'printer', cols: ['Printer', 'Status', 'Documents', 'Location'], stateCol: 1, empty: 'No printers yet. Choose Add printer.', note: () => localOk(sys(), id) ? '' : `The Print Spooler service on ${id} is not running, so nothing can print from here.`, actions: id === SERVER ? [] : [['Add printer…', add]], rows: () => installed(sys(), id, me()).map(q => { const local = localOk(sys(), id), s = local ? id === SERVER || running(sys(), net()) ? status(q) : {code: 'stopped', message: 'Not available'} : {code: 'stopped', message: 'Spooler stopped'}; return {key: q.id, state: css(s.code), cells: [`${q.name}${q.main ? ' (default)' : ''}`, s.message, String(waiting(of(sys()), q.id).length), q.location], open: () => queue(q.id), actions: [['Open queue…', () => queue(q.id)], ['Print test page', () => { if (send(top(), q.id, 'Test page', 1)) say(`A test page was sent to ${q.name}. Its result appears under Finished documents.`); }], ['Set as default', () => act(top(), () => setMain(sys(), id, me(), q.id)), q.main], ...(id === SERVER ? [] : [['Remove', () => act(top(), () => uninstall(sys(), id, me(), q.id))]])]}; })},
        {id: 'done', name: 'Finished documents', icon: 'props', cols: ['Document', 'Result', 'Printer', 'Pages', 'Time'], stateCol: 1, empty: 'Nothing has been printed yet.', rows: () => of(sys()).log.filter(l => l.owner === me().id).map((l, i) => ({key: `${l.time}-${i}`, state: l.ok ? 'ok' : 'bad', cells: [l.doc, l.result, l.printer, String(l.pages), time(l.time)]}))}] });
    }
    function queue(queueId) {
      const q = () => of(sys()).queues.find(x => x.id === queueId), name = q().name, job = (j, action) => () => act(top(), () => manageJob(sys(), id, me(), net(), j.id, action), name), all = action => () => act(top(), () => manageQueue(sys(), id, me(), net(), queueId, action), name);
      management({app: `queue-${queueId}`, title: `${name} Queue`, ic: 'printer', width: 800, height: 400, live: true, help: 'Documents print from the top down. You can always pause or cancel your own. Someone else’s needs the Manage documents permission.', nodes: () => [{id: 'jobs', name, icon: 'printer', cols: ['Document', 'Status', 'Owner', 'Pages', 'Sent'], stateCol: 1, empty: 'No documents are waiting.', note: () => q() ? `Printer: ${status(q()).message}` : 'This printer was removed from the print server.', actions: q() ? [[q().paused ? 'Resume printing' : 'Pause printing', all(q().paused ? 'resume' : 'pause')], ['Cancel all documents', () => alertBox(name, 'Cancel every document on this printer, including other people’s?', 'warn', top(), all('clear'))]] : [], rows: () => q() ? waiting(of(sys()), queueId).map(j => { const s = jobState(sys(), net(), j); return {key: j.id, state: /^Printing/.test(s) ? 'ok' : ['Waiting', 'Paused'].includes(s) ? '' : 'bad', cells: [j.doc, s, j.name, String(j.pages), time(j.time)], actions: [[j.held ? 'Resume' : 'Pause', job(j, j.held ? 'resume' : 'pause'), j.deleting], ['Cancel', job(j, 'cancel'), j.deleting]]}; }) : []}]});
    }
    /** The Print window that programs open. */
    function printBox(doc, body, owner) {
      const list = installed(sys(), id, me()); if (!list.length) return alertBox('Print', 'No printer is set up for your account on this computer. Open Printers and add one.', 'info', owner); const pages = pagesOf(body), pick = select(list.map(q => [q.id, q.name]), list.find(q => q.main)?.id), copies = textbox('1', {inputMode: 'numeric', 'data-focus': true});
      ask('Print', 'printer', owner, [field('Printer:', pick), field('Copies:', copies), dim(`${doc}: ${pages} page${pages === 1 ? '' : 's'}`)], w => send(w, pick.value, doc, pages, /^\d+$/.test(copies.value.trim()) ? Number(copies.value) : NaN), 'Print');
    }

    /* ---------- the print server ---------- */
    function edition(q = null) {
      const p = of(sys()), f = {name: textbox(q?.name ?? '', {'data-focus': true}), port: textbox(q?.port ?? '', {placeholder: 'Address or DNS name'}), location: textbox(q?.location ?? ''), share: textbox(q?.share ?? '')}, driver = select(p.drivers.map(d => [d, DRIVERS[d]]), q?.driver), on = check('Share this printer', q ? q.share !== null : true), row = field('Share name:', f.share), sync = () => { row.hidden = !on.box.checked; }; on.box.onchange = sync; sync();
      ask(q ? `${q.name} Properties` : 'New Printer', 'printer', top(), [field('Name:', f.name), field('Port:', f.port), field('Driver:', driver), field('Location:', f.location), on.el, row, dim('The port is where FS-01 sends documents. The driver must match the printer’s model.')], w => act(w, () => setQueue(sys(), net(), {name: f.name.value, port: f.port.value, driver: driver.value, location: f.location.value, share: on.box.checked ? f.share.value.trim() || f.name.value : null}, q?.id ?? null), 'Print Management'));
    }
    function security(q) {
      let acl = q.acl.map(a => ({...a})), w; const box = h('div', {class: 'pane'}), people = [['everyone', 'Everyone'], ...D.list(dir()).filter(o => ['group', 'user'].includes(o.type)).map(o => [o.id, o.name]).sort((a, b) => a[1].localeCompare(b[1]))], users = people.filter(([x]) => dir().objects[x]?.type === 'user');
      function show() {
        const who = select(people), level = select([1, 2, 3].map(n => [n, RIGHTS[n]]), 1), type = select([['allow', 'Allow'], ['deny', 'Deny']]), test = select(users), out = h('p', {class: 'verdict', role: 'status'}), work = () => { const t = test.value && D.tokenOf(dir(), test.value); out.textContent = t ? `${nameOf(test.value)}: ${RIGHTS[rights({acl}, t)]}${t.admin ? ', as an administrator' : ''}` : ''; }; [[who, 'Account'], [type, 'Type'], [level, 'Permission']].forEach(([el, l]) => el.setAttribute('aria-label', l)); test.onchange = work; work();
        box.replaceChildren(h('div', {class: 'gridwrap'}, h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, ['Name', 'Permission', ''].map(c => h('th', {}, c)))), h('tbody', {}, acl.map((a, i) => h('tr', {}, h('td', {}, nameOf(a.who)), h('td', {}, `${a.deny ? 'Deny' : 'Allow'}: ${RIGHTS[a.level]}`), h('td', {}, h('button', {class: 'link', onclick: () => { acl.splice(i, 1); show(); }}, 'Remove'))))))), h('div', {class: 'adder'}, who, type, level, h('button', {onclick: () => { acl.push({who: who.value, level: Number(level.value), deny: type.value === 'deny'}); show(); }}, 'Add')), field('Check a user:', test), out);
      }
      show(); w = dialog(`Permissions for ${q.name}`, 'printer', 500, top(), h('div', {class: 'form props'}, box, dim('Each level includes the ones before it. Administrators can always manage printers. A person’s groups are read when they sign in.'), buttons(h('button', {class: 'primary', 'data-focus': true, onclick: () => { if (act(w, () => setQueue(sys(), net(), {acl}, q.id), 'Print Management')) w.close(); }}, 'OK'), h('button', {onclick: () => w.close()}, 'Cancel'))));
    }
    function console_() {
      const go = f => () => act(top(), f, 'Print Management'), driver = () => { const pick = select(Object.entries(DRIVERS).filter(([d]) => !of(sys()).drivers.includes(d))); pick.setAttribute('data-focus', ''); ask('Add Driver', 'gear', top(), [field('Driver:', pick), dim('Office Mono 400 uses the PCL6 driver. Office Color 700 uses the PS driver. Generic / Text Only prints plain text on either.')], w => act(w, () => addDriver(sys(), net(), pick.value), 'Print Management'), 'Install'); };
      management({app: 'printmgmt', title: 'Print Management', ic: 'printer', width: 960, height: 500, live: true, help: 'FS-01 is the print server. A printer here is a queue: a name, a port, a driver and permissions. The spooler sends its documents to the real device.', nodes: () => { const p = of(sys()), up = running(sys(), net()), on = S.isOn(sys(), SERVER, net()); return [
        {id: 'q', name: 'Printers', icon: 'printer', cols: ['Printer', 'Status', 'Documents', 'Port', 'Driver', 'Shared as'], stateCol: 1, note: () => up ? '' : on ? 'The Print Spooler service is stopped, so nothing prints.' : 'FS-01 has no power.', actions: [['New printer…', () => edition()]], rows: () => p.queues.map(q => { const s = status(q); return {key: q.id, state: css(s.code), cells: [q.name, s.message, String(waiting(p, q.id).length), q.port, DRIVERS[q.driver], q.share ?? 'Not shared'], open: () => edition(q), actions: [['Properties…', () => edition(q)], ['Permissions…', () => security(q)], ['Open queue…', () => queue(q.id)], ['Check port', () => { const r = follow(sys(), net(), q.port); say(r.ok ? `${r.message}. Model: ${PRINTERS[r.device].model}.` : `${r.message}.`, r.ok ? 'info' : 'warn'); }], ['Print test page', () => send(top(), q.id, 'Test page', 1)], ['Delete', () => alertBox('Print Management', `Delete ${q.name}? It disappears from every computer that uses it.`, 'warn', top(), go(() => removeQueue(sys(), net(), q.id)))]]}; })},
        {id: 'drv', name: 'Drivers', icon: 'gear', cols: ['Driver', 'Used by'], actions: [['Add driver…', driver, p.drivers.length === Object.keys(DRIVERS).length]], rows: () => p.drivers.map(d => ({key: d, cells: [DRIVERS[d], p.queues.filter(q => q.driver === d).map(q => q.name).join(', ') || 'No printer']}))},
        {id: 'dev', name: 'Devices on the network', icon: 'printer', cols: ['Device', 'Panel shows', 'Model', 'IP address', 'Pages printed'], stateCol: 1, note: () => 'Give a printer a DHCP reservation, so its address stays the same as its port.', rows: () => Object.entries(PRINTERS).map(([d, x]) => { const v = panel(sys(), net(), d); return {key: d, state: css(v.state === 'printing' ? 'ready' : v.state), cells: [d, v.message, x.model, S.address(sys(), d, net())?.ip ?? 'None', String(v.pages)]}; })},
        {id: 'svc', name: 'Print server', icon: 'server', cols: ['Service on FS-01', 'Status'], stateCol: 1, rows: () => [{key: 's', state: up ? 'ok' : 'bad', cells: [SERVICE, !on ? 'No power' : up ? 'Running' : 'Stopped'], actions: [['Start', go(() => setSpooler(sys(), net(), true)), up], ['Stop', go(() => setSpooler(sys(), net(), false)), !up]]}]},
        {id: 'dir', name: 'Spool folder', icon: 'container', cols: ['File', 'Document', 'Owner'], empty: 'The folder is empty.', note: () => `${FOLDER} on FS-01. ${up ? 'The spooler has these files open.' : 'Deleting a file removes that document for good, so tell its owner.'}`, actions: [['Delete all files', () => alertBox('Print Management', 'Delete every waiting document on the print server?', 'warn', top(), go(() => clearFiles(sys(), net()))), !p.jobs.length]], rows: () => files(sys()).map(f => ({key: f.job, icon: 'props', cells: [f.name, f.doc, f.owner], actions: [['Delete file', go(() => clearFiles(sys(), net(), f.job))]]}))},
        {id: 'log', name: 'History', icon: 'props', cols: ['Document', 'Result', 'Owner', 'Printer', 'Pages', 'Time'], stateCol: 1, empty: 'Nothing has been printed yet.', rows: () => p.log.map((l, i) => ({key: `${l.time}-${i}`, state: l.ok ? 'ok' : 'bad', cells: [l.doc, l.result, l.name, l.printer, String(l.pages), time(l.time)]}))}]; }});
    }
    return {box: printBox, apps: {printers: {title: 'Printers', icon: 'printer', run: printers, on: id !== 'DC-01'}, printmgmt: {title: 'Print Management', icon: 'printer', run: admin(console_), on: [SERVER, 'ADMIN', 'IT-MGR'].includes(id)}}};
  };
})();
