/* Run with: node --test tests/rack_events_checks.js */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const at = f => require(path.join(__dirname, '../simulator/rack', f)), E = at('engine.js'), S = at('systems.js'), W = at('winshell.js'), D = at('directory.js'), P = at('printing.js'), V = at('events.js');
const code = c => e => e instanceof S.SystemError && e.code === c, dir = D.create(), T0 = 1e12, who = logon => { const u = D.byLogon(dir, logon); return [u, D.tokenOf(dir, u.id)]; }, [boss, admin] = who('Administrator'), [mary, maryT] = who('mokafor');
const begin = (net = null) => V.observe(S.create(dir), dir, net, T0), ids = (s, id, since = T0) => V.read(s, id, V.logsOf(id), admin).filter(e => e.time > since).map(e => e.id).sort((a, b) => a - b), fault = (id, s = begin()) => { const [x, d] = S.FAULTS.find(f => f.id === id).make(s, dir); return V.observe(x, d, null, T0 + 1); };

test('a first look records a normal start, and nothing is written while nothing changes', () => {
  const s = begin(); assert.ok(V.valid(s.events)); assert.ok(S.valid(s)); assert.equal(V.observe(s, dir, null, T0 + 9e9), s); assert.deepEqual(V.read(s, 'HR-03', V.SYSTEM, maryT).map(e => e.id).sort(), [32, 6005, 7036]); assert.ok(!Object.keys(V.of(s).logs).some(id => ['LNX-01', 'PRN-01'].includes(id))); assert.ok(V.read(s, 'FS-01', V.logsOf('FS-01'), admin).every(e => e.level === 'Information'));
});
test('service, network and printing faults leave events on the machines that would notice', () => {
  const dns = fault('dns-stopped'); assert.deepEqual(ids(dns, 'DC-01'), [3, 1014, 7036]); assert.deepEqual(ids(dns, 'HR-03'), [1014, 1129]); assert.deepEqual(ids(dns, 'KIOSK'), [], 'guests use another DNS server');
  const back = V.observe(S.setService(dns, 'DC-01', 'DNS', true), dir, null, T0 + 2); assert.ok(ids(back, 'DC-01', T0 + 1).includes(2)); assert.deepEqual(ids(back, 'HR-03', T0 + 1), [1500]);
  assert.deepEqual(ids(fault('dhcp-stopped'), 'FRONT'), [1001, 10001]); assert.deepEqual(ids(fault('sharing'), 'FS-01'), [7036]); assert.deepEqual(ids(fault('spooler-stopped'), 'FS-01'), [7036]); for (const f of ['printer-port', 'printer-denied']) assert.deepEqual(ids(fault(f), 'FS-01'), [306], f); assert.deepEqual(ids(fault('print-stuck'), 'FS-01'), [372]);
  const shut = fault('locked'); assert.deepEqual(ids(shut, 'DC-01'), [4740]); assert.match(V.read(shut, 'DC-01', V.SECURITY, admin)[0].text, /mokafor/);
});
test('power and cabling come from the building', () => {
  let rack = E.createState(); for (const h of ['hr-03', 'dc-01']) rack.devices[h] = {name: h, model: 'host'}; rack = E.mount(rack, 'sw-01', 1); const hosts = {'HR-03': 'hr-03', 'DC-01': 'dc-01'}, out = {...E.connect(rack, 'dc-01/1', 'sw-01/1'), hosts}, plugged = {...E.connect(out, 'hr-03/1', 'sw-01/2'), hosts};
  let s = V.observe(S.create(dir), dir, plugged, T0); s = V.observe(s, dir, out, T0 + 1); assert.deepEqual(ids(s, 'HR-03'), [27, 10001]); s = V.observe(s, dir, plugged, T0 + 2); assert.deepEqual(ids(s, 'HR-03', T0 + 1), [32, 10000]);
  const lab = {...plugged, workspace: 'build'};
  const initial = begin(lab);
  const ticket = V.observe(initial, dir, {...out, workspace: 'repair'}, T0 + 1);
  const returned = V.observe(ticket, dir, lab, T0 + 2);
  assert.deepEqual(returned.events.logs, initial.events.logs);
  assert.equal(V.observe(returned, dir, lab, T0 + 3), returned);
  const disconnected = V.observe(returned, dir, {...out, workspace: 'build'}, T0 + 4);
  assert.deepEqual(ids(disconnected, 'HR-03'), [27, 10001]);
  const off = {...plugged, machines: {'HR-03': false}}; s = V.observe(s, dir, off, T0 + 3); assert.deepEqual(ids(s, 'HR-03', T0 + 2), [], 'a computer without power writes nothing'); s = V.observe(s, dir, plugged, T0 + 4); assert.ok(ids(s, 'HR-03', T0 + 3).includes(6005));
  const lost = V.observe(s, dir, {...plugged, machines: {'DC-01': false}}, T0 + 5); assert.deepEqual(ids(lost, 'HR-03', T0 + 4), [1014, 1129]);
});
test('print jobs, queues and a printer that does not answer', () => {
  let s = P.install(begin(), 'HR-03', maryT, null, 'HR-Laser'); const send = x => P.print(x, 'HR-03', mary, maryT, null, {queue: 'q1', doc: 'Letter', pages: 2}, T0), step = (x, n, net = null) => V.observe(P.advance(x, net, n), dir, net, n);
  s = step(step(send(s), T0 + 1), T0 + 1e5); assert.match(V.read(s, 'FS-01', V.PRINT, maryT)[0].text, /^Document 1, Letter owned by mokafor on \\\\HR-03 was printed on HR-Laser through port 10\.20\.10\.31\. Pages printed: 2\./); assert.equal(ids(s, 'FS-01').filter(x => x === 307).length, 1);
  let c = P.manageJob(send(s), 'HR-03', maryT, null, 2, 'cancel', T0 + 2e5); c = V.observe(c, dir, null, T0 + 2e5); assert.deepEqual(ids(c, 'FS-01', T0 + 1e5), [310]); const paused = V.observe(P.manageQueue(s, 'ADMIN', admin, null, 'q1', 'pause'), dir, null, T0 + 2e5); assert.deepEqual(ids(paused, 'FS-01', T0 + 1e5), [303]);
  const jam = {printers: {'PRN-01': {jam: true}}}, idle = V.observe(s, dir, jam, T0 + 2e5); assert.deepEqual(ids(idle, 'FS-01', T0 + 1e5), [], 'nobody is waiting yet'); const stuck = V.observe(send(s), dir, jam, T0 + 2e5), e = V.read(stuck, 'FS-01', V.PRINT_ADMIN, maryT)[0]; assert.match(e.text, /Port 10\.20\.10\.31: Paper jam/); assert.equal(e.level, 'Warning');
  const wrong = V.observe(send(P.setQueue(s, null, {port: '10.20.10.39'}, 'q1')), dir, null, T0 + 2e5); assert.match(V.read(wrong, 'FS-01', V.PRINT_ADMIN, maryT)[0].text, /10\.20\.10\.39 does not answer/); const more = V.observe(P.setQueue(P.addDriver(s, null, 'color'), null, {name: 'Front', port: '10.20.10.32', driver: 'color', share: 'Front'}), dir, null, T0 + 2e5); assert.deepEqual(ids(more, 'FS-01', T0 + 1e5), [300, 316]);
});
test('sign-ins are recorded without the password, and only an administrator reads them', () => {
  const s = begin(), r = S.signIn(s, dir, 'HR-03', 'mokafor', 'Secret-Typo9', 'workstation', null), bad = V.signedIn(r.sys, 'HR-03', 'mokafor', r, T0 + 1), e = V.read(bad, 'HR-03', V.SECURITY, admin)[0]; assert.equal(e.id, 4625); assert.match(e.text, /Unknown user name or bad password/); assert.ok(!JSON.stringify(bad.events).includes('Secret'));
  const ok = S.signIn(s, dir, 'HR-03', 'mokafor', 'Welcome-Lab1', 'workstation', null); assert.equal(V.read(V.signedIn(ok.sys, 'HR-03', 'mokafor', ok, T0 + 1), 'HR-03', V.SECURITY, admin)[0].id, 4624); assert.throws(() => V.read(bad, 'HR-03', V.SECURITY, maryT), code('denied')); assert.ok(V.read(bad, 'HR-03', V.SYSTEM, maryT).length);
});
test('filters combine, and event IDs accept lists, ranges and exclusions', () => {
  const s = fault('dns-stopped'), list = V.read(s, 'DC-01', V.logsOf('DC-01'), admin), pick = (f, now) => V.filter(list, f, now).map(e => e.id); assert.deepEqual([...new Set(pick({ids: '7036'}))], [7036]); assert.ok(pick({ids: '1000-7999, -7036'}).every(x => x >= 1000 && x !== 7036)); assert.ok(pick({ids: '-7036'}).length); assert.deepEqual(pick({levels: ['Warning'], source: 'DNS Client Events'}), [1014]); assert.deepEqual(pick({text: 'dns SERVICE entered the stopped'}), [7036]);
  assert.equal(pick({hours: 1}, T0 + 2 * 36e5).length, 0); assert.equal(pick({hours: 1}, T0 + 1000).length, list.length); assert.equal(pick({}).length, list.length); for (const bad of ['abc', '5-', '9-3', '1 2']) assert.throws(() => V.parseIds(bad), code('bad-ids'), bad);
});
test('clearing a log, reading another computer, and the size limit', () => {
  const s = begin(), c = V.clear(s, 'HR-03', V.SYSTEM, boss, admin, T0 + 1); assert.deepEqual(V.read(c, 'HR-03', V.SYSTEM, admin).map(e => e.id), [104]); assert.deepEqual(V.read(V.clear(s, 'HR-03', V.SECURITY, boss, admin, T0 + 1), 'HR-03', V.SECURITY, admin).map(e => e.id), [1102]); assert.throws(() => V.clear(s, 'HR-03', V.SYSTEM, mary, maryT), code('denied'));
  assert.ok(V.remote(s, 'ADMIN', 'DC-01', admin, null)); assert.throws(() => V.remote(s, 'HR-03', 'DC-01', maryT, null), code('denied')); assert.throws(() => V.remote(s, 'ADMIN', 'DC-01', admin, {machines: {'DC-01': false}}), code('no-rpc')); assert.throws(() => V.remote(fault('wrong-record'), 'ADMIN', 'FS-01', admin, null), code('no-rpc'));
  let x = s; for (let i = 1; i <= 80; i++) x = V.observe(S.setService(x, 'HR-03', 'Print Spooler', i % 2 === 0), dir, null, T0 + i); const log = V.read(x, 'HR-03', V.SYSTEM, admin); assert.equal(log.length, V.MAX); assert.equal(log[0].time, T0 + 80);
});
test('wevtutil reads and clears the same logs', () => {
  const s = fault('spooler-stopped'), run = (line, id = 'FS-01', token = admin, x = s) => W.run({sys: x, dir, net: null, id, user: boss, token}, line); assert.match(run('wevtutil el').output, /PrintService\/Admin/); assert.doesNotMatch(run('wevtutil el', 'HR-03').output, /PrintService/); const one = run('wevtutil qe System /c:1 /rd:true /q:"*[System[(EventID=7036)]]" /f:text').output; assert.match(one, /Print Spooler service entered the stopped state/); assert.equal(one.match(/Event\[/g).length, 1); assert.match(run('wevtutil qe System').output, /^Event\[0\][\s\S]*Event\[3\]/);
  assert.match(run('wevtutil qe "DNS Server"', 'DC-01').output, /DNS server has started/); assert.match(run('wevtutil qe Security', 'HR-03', maryT).output, /Access is denied/); assert.match(run('wevtutil cl System', 'HR-03', maryT).output, /Access is denied/); assert.match(run('wevtutil qe Nothing').output, /could not be found/); assert.match(run('wevtutil qe System /c:x').output, /invalid/); assert.deepEqual(V.read(run('wevtutil cl System').sys, 'FS-01', V.SYSTEM, admin).map(e => e.id), [104]);
});
test('older and damaged saves still open', () => {
  const s = begin(); for (const bad of [undefined, {}, 'x', {...V.of(s), logs: {'HR-03': {System: [{n: 1, t: 1, e: 'nope', a: []}]}}}, {...V.of(s), version: 2}]) { const x = V.observe({...s, events: bad}, dir, null, T0 + 1); assert.ok(V.valid(x.events)); assert.equal(V.read(x, 'HR-03', V.SYSTEM, admin).length, 3); }
  const old = JSON.parse(JSON.stringify(s)); old.printing = {...P.of(s), log: [{time: 1, doc: 'Old', name: 'x', owner: 'y', printer: 'HR-Laser', pages: 1, result: 'Printed', ok: true}]}; assert.ok(!ids(V.observe(old, dir, null, T0 + 1), 'FS-01').includes(307), 'documents finished before the logs existed are not reported again');
});
