/* Run with: node --test tests/rack_facility_checks.js */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const at = f => require(path.join(__dirname, '../simulator/rack', f)), E = at('engine.js'), D = at('directory.js'), G = at('gateway.js'), S = at('systems.js'), X = at('wireless.js'), P = at('power.js');
const code = c => e => e instanceof S.SystemError && e.code === c, dir = D.create(), fresh = () => S.create(), join = (sys, net, id, d = dir) => X.connection(sys, d, net, id);
/** A free-build snapshot: AP-01 patched to SW-01 port 5, and both access points mounted unless told otherwise. */
function building(change = {}, locations = {'AP-01': 'lobby'}) {
  let s = E.createState(); for (const id of ['ap-01', 'ap-02', 'dc-01']) s.devices[id] = {name: id.toUpperCase(), model: 'host'}; s = E.mount(s, 'sw-01', 1); s = E.connect(s, 'ap-01/1', 'sw-01/5'); s = E.connect(s, 'dc-01/1', 'sw-01/6'); if (Object.keys(change).length) s = E.setPort(s, 'sw-01/5', change);
  return {...s, wireless: {locations}, hosts: {'AP-01': 'ap-01', 'AP-02': 'ap-02', 'DC-01': 'dc-01'}, machines: {}};
}

test('without readings from the building everything works, and changes leave the old state alone', () => {
  const sys = fresh(), before = JSON.stringify(sys); assert.equal(join(sys, null, 'TABLET-HR').code, 'ok'); assert.equal(join(sys, null, 'PHONE-VISITOR').zone, 'guest'); assert.equal(join(sys, null, 'SCAN-01').code, 'idle'); assert.ok(X.checks(sys, dir, null).every(c => c.state === 'OK'));
  X.setRadio(sys, 'AP-01', '5', {power: 'low'}); X.setNetwork(sys, {name: 'Lab', key: '12345678'}); X.move(sys, 'SCAN-01', 'hr'); P.setWarning(sys, 5); assert.equal(JSON.stringify(sys), before);
  assert.ok(S.valid(JSON.parse(JSON.stringify(X.move(sys, 'SCAN-01', 'hr'))))); for (const bad of [5, {}, {...X.create(), radios: {}}, {...X.create(), networks: [{id: 1, name: ''}]}, {...X.create(), clients: {}}]) assert.equal(X.of({wireless: bad}).networks.length, 2, 'a damaged save uses the starting settings');
});
test('settings refuse values that make no sense', () => {
  const sys = fresh(); for (const bad of [{channel: 13}, {channel: 36}, {power: 'max'}]) assert.throws(() => X.setRadio(sys, 'AP-01', '2.4', bad), code('bad-radio')); assert.throws(() => X.setRadio(sys, 'AP-09', '5', {}), code('no-point')); assert.throws(() => X.setRadio(sys, 'AP-01', 'toString', {}), code('bad-radio'));
  for (const bad of [{name: ' '}, {name: 'é'.repeat(17)}, {name: 'a', key: 'short'}, {name: 'a', security: 'wep'}, {name: 'a', key: '12345678', vlan: 5000}, {name: 'a', key: '12345678', vlan: NaN}, {name: 'a', key: '12345678', bands: '6'}]) assert.throws(() => X.setNetwork(sys, bad), code('bad-network'), JSON.stringify(bad));
  assert.throws(() => X.setNetwork(sys, {name: 'PrempehTech-Guest', key: '12345678'}), code('name-taken')); assert.throws(() => X.move(sys, 'TABLET-HR', 'constructor'), code('no-room')); assert.throws(() => X.removeNetwork(sys, 9), code('no-network')); for (const n of [0, 121, 1.5, NaN]) assert.throws(() => P.setWarning(sys, n), code('bad-setting'));
});
test('signal: distance, walls, band and power decide it, and a device moves to the stronger access point', () => {
  assert.ok(X.signal('lobby', 'lobby', '5', 'medium') > X.signal('lobby', 'hr', '5', 'medium')); assert.ok(X.signal('lobby', 'hr', '2.4', 'medium') > X.signal('lobby', 'hr', '5', 'medium')); assert.ok(X.signal('lobby', 'hr', '5', 'high') > X.signal('lobby', 'hr', '5', 'low'));
  const sys = fresh(); assert.equal(join(sys, null, 'TABLET-HR').ap, 'AP-01'); const there = join(X.move(sys, 'TABLET-HR', 'noc'), null, 'TABLET-HR'); assert.equal(there.ap, 'AP-02'); assert.equal(there.band, '5');
  const one = {...building(), wireless: {locations: {'AP-01': 'hr'}}}; let far = X.move(sys, 'TABLET-HR', 'noc'); assert.ok(join(far, one, 'TABLET-HR').code === 'weak' || join(far, one, 'TABLET-HR').band === '2.4'); far = X.setRadio(far, 'AP-01', '2.4', {power: 'low'}); assert.equal(join(far, one, 'TABLET-HR').code, 'weak');
});
test('upstairs is weaker through the floor, and Ottawa needs its own access point', () => {
  assert.ok(X.signal('noc', 'sales', '5', 'medium') < X.signal('noc', 'noc', '5', 'medium')); assert.ok(X.signal('noc', 'sales', '2.4', 'medium') >= X.JOIN); const sys = X.move(fresh(), 'TABLET-HR', 'branch'); assert.equal(join(sys, null, 'TABLET-HR').code, 'weak'); assert.deepEqual(X.heard(sys, null, 'branch'), []);
  assert.equal(join(sys, building({}, {'AP-01': 'branch'}), 'TABLET-HR').code, 'ok'); assert.equal(X.coverage(sys, null).length, 9); const rooms = require('node:fs').readFileSync(path.join(__dirname, '../simulator/rack/campus.js'), 'utf8') + require('node:fs').readFileSync(path.join(__dirname, '../simulator/rack/building.js'), 'utf8'); for (const id of Object.keys(X.ROOMS)) assert.match(rooms, new RegExp(`^  ${id}: \\{\\n    name: "${X.ROOMS[id].name}"`, 'm'), id);
});
test('channels: the same channel shares air time, overlap is noise, and the comparison finds a quiet one', () => {
  const sys = fresh(), clear = X.link(sys, null, 'lobby', 'AP-01', '2.4'), over = X.link(X.setRadio(sys, 'AP-01', '2.4', {channel: 4}), null, 'lobby', 'AP-01', '2.4'), same = X.link(X.setRadio(sys, 'AP-01', '2.4', {channel: 6}), null, 'lobby', 'AP-01', '2.4');
  assert.ok(over.snr < clear.snr); assert.ok(over.overlap.includes('Corner cafe')); assert.ok(same.same.includes('Corner cafe')); assert.ok(same.speed < clear.speed); const list = X.compare(sys, null, 'AP-01', '2.4'); assert.equal(list.length, 11); assert.equal(list[0].channel, 1, 'far from channel 6'); assert.equal(X.compare(sys, null, 'AP-01', '5')[0].same.length, 0);
  const both = X.setRadio(sys, 'AP-02', '2.4', {channel: 1}), check = X.checks(both, dir, null).find(c => c.id === 'wifi-channel-2.4'); assert.equal(check.state, X.heard(both, null, 'lobby').some(x => x.source === 'AP-02' && x.band === '2.4') ? 'Warning' : 'OK');
});
test('joining: name, band, password and staff account are all checked', () => {
  const sys = fresh(), go = (s, id, d) => join(s, null, id, d).code; assert.equal(go(X.join(sys, 'PHONE-VISITOR', 'PrempehTech-Guest', 'wrong-key'), 'PHONE-VISITOR'), 'bad-key'); assert.equal(go(X.join(sys, 'PHONE-VISITOR', 'Nothing'), 'PHONE-VISITOR'), 'no-network'); assert.equal(go(X.join(sys, 'PHONE-VISITOR', 'PrempehTech-Staff'), 'PHONE-VISITOR'), 'no-account');
  assert.equal(go(X.setNetwork(X.join(sys, 'SCAN-01', 'PrempehTech-Guest', 'Visitor-Lab1'), {bands: '5'}, 2), 'SCAN-01'), 'band'); assert.equal(go(X.join(sys, 'SCAN-01', 'PrempehTech-Guest', 'Visitor-Lab1'), 'SCAN-01'), 'ok');
  const user = D.byLogon(dir, 'mokafor').id; assert.equal(go(sys, 'TABLET-HR', D.update(dir, user, {enabled: false})), 'account'); assert.equal(go(S.setService(sys, 'DC-01', 'Active Directory', false), 'TABLET-HR'), 'no-server'); assert.equal(go(X.setNetwork(sys, {on: false}, 1), 'TABLET-HR'), 'no-network'); assert.equal(go(X.forget(sys, 'TABLET-HR'), 'TABLET-HR'), 'idle');
});
test('the cable decides: power over the switch port, tagged networks need a trunk, and VLANs must exist', () => {
  const sys = fresh(), guest = net => join(sys, net, 'PHONE-VISITOR').code; assert.equal(join(sys, building(), 'TABLET-HR').code, 'ok'); assert.equal(guest(building()), 'tag-on-access-port'); assert.equal(guest(building({mode: 'trunk'})), 'vlan-not-allowed'); assert.equal(guest(building({mode: 'trunk', allowedVlans: [1, 20]})), 'vlan-missing');
  const ready = building({mode: 'trunk', allowedVlans: [1, 20]}), good = {...E.addVlan(ready, 'sw-01', 20, 'Guest')}; assert.equal(guest(good), 'ok'); const before = JSON.stringify(good); guest(good); assert.equal(JSON.stringify(good), before, 'the snapshot is only read');
  assert.equal(guest(building({enabled: false})), 'no-point'); assert.equal(guest({...building(), cables: []}), 'no-point'); assert.equal(guest(building({}, {})), 'no-point'); assert.deepEqual(X.checks(sys, dir, building({}, {})), []); const checks = X.checks(sys, dir, building({enabled: false})); assert.deepEqual(checks.map(c => c.state), ['Critical']);
  assert.equal(join(X.setNetwork(sys, {vlan: 30}, 2), E.addVlan(building({mode: 'trunk', allowedVlans: [1, 30]}), 'sw-01', 30), 'PHONE-VISITOR').code, 'no-address'); assert.equal(join(sys, {...building(), wireless: {locations: {'AP-01': 'nowhere'}}}, 'TABLET-HR').code, 'no-point');
});
test('addresses and internet come from the same servers and firewall as for the computers', () => {
  const sys = fresh(), ip = join(sys, null, 'TABLET-HR').ip; assert.match(ip, /^10\.20\.10\./); assert.ok(!Object.keys(sys.machines).some(m => S.address(sys, m, null)?.ip === ip)); const all = X.join(sys, 'SCAN-01', 'PrempehTech-Guest', 'Visitor-Lab1'); assert.notEqual(join(all, null, 'SCAN-01').ip, join(all, null, 'PHONE-VISITOR').ip);
  assert.equal(join(S.setService(sys, 'DC-01', 'DHCP', false), null, 'PHONE-VISITOR').code, 'no-address'); const cut = join(G.setNat(sys, false), null, 'PHONE-VISITOR'); assert.equal(cut.code, 'no-internet'); assert.ok(cut.joined && cut.ip);
  const open = X.setNetwork(sys, {security: 'open'}, 1), check = X.checks(open, dir, null).find(c => c.id === 'wifi-net-1'); assert.equal(check.state, 'Warning'); assert.match(check.detail, /staff network/);
});

/* ---------- battery backup ---------- */
const ups = change => ({installed: true, mains: true, wh: 300, capacity: 300, base: 10, loads: {'DC-01': 120, 'FS-01': 180, 'VMH-01': 240}, ...change}), ON = {'DC-01': true, 'FS-01': false, 'VMH-01': false}, OFF = {'DC-01': false, 'FS-01': false, 'VMH-01': false};
test('readings: load follows the running servers, and damaged values do no harm', () => {
  const s = P.status(ups(), ON); assert.equal(s.load, 130); assert.equal(s.minutes, 138); assert.equal(s.source, 'Utility'); assert.equal(P.estimate(s, ['DC-01', 'FS-01', 'VMH-01']).watts, 550); assert.equal(P.estimate(s, ['DC-01', 'FS-01', 'VMH-01']).minutes, 32); assert.equal(P.status(ups({mains: false}), ON).source, 'Battery');
  const dead = P.status(ups({mains: false, wh: 0}), OFF); assert.equal(dead.source, 'None'); assert.equal(dead.load, 0); assert.equal(P.status(undefined), null); assert.equal(P.status(ups({wh: 'x', loads: null}), null).wh, 0); assert.equal(P.status(ups({installed: false})).percent, null);
});
test('history: a full outage is recorded in order, and nothing is added when nothing changed', () => {
  let log = [], minute = 0, was = P.status(ups({installed: false}), ON); const step = (change, machines, add = 0) => { const now = P.status(ups(change), machines); log = P.record(log, was, now, minute += add); was = now; }; step({}, ON); const same = log; step({}, ON, 5); assert.equal(log, same);
  step({mains: false}, ON); step({mains: false, wh: 160}, ON, 65); step({mains: false, wh: 50}, ON, 50); step({mains: false, wh: 0}, OFF, 25); step({wh: 0}, OFF, 10); step({}, OFF, 150); step({}, ON);
  assert.deepEqual(log.map(e => e.kind), ['installed', 'lost', 'low', 'empty', 'off', 'restored', 'full', 'on']); assert.match(log[4].text, /DC-01 lost power/); assert.deepEqual(P.outages(log), [{start: 5, end: 155, minutes: 150, lowest: 0, held: false}]);
  const short = P.record(P.record([], P.status(ups(), ON), P.status(ups({mains: false}), ON), 0), P.status(ups({mains: false, wh: 250}), ON), P.status(ups({wh: 250}), ON), 20); assert.deepEqual(P.outages(short).map(o => [o.held, o.minutes]), [[true, 20]]); const bare = P.record([], P.status(ups({installed: false}), ON), P.status(ups({installed: false, mains: false}), OFF), 0); assert.equal(P.outages(bare)[0].held, false);
  let long = []; for (let i = 0; i < 300; i++) long = P.record(long, P.status(ups({mains: i % 2 === 0}), ON), P.status(ups({mains: i % 2 === 1}), ON), i); assert.equal(long.length, 200); assert.deepEqual(P.cleanLog(['x', null, {minute: 1}, long[0]]), [long[0]]); assert.deepEqual(P.cleanLog('x'), []);
});
test('monitoring: silent without a UPS, and critical when little time is left', () => {
  const sys = fresh(), state = (u, m = ON, s = sys) => P.checks(s, P.status(u, m)).map(c => c.state); assert.deepEqual(state(undefined), []); assert.deepEqual(state(ups({installed: false})), []); assert.deepEqual(state(ups({installed: false, mains: false}), OFF), ['Critical']); assert.deepEqual(state(ups()), ['OK', 'OK']); assert.deepEqual(state(ups({mains: false})), ['Warning', 'Warning']);
  assert.deepEqual(state(ups({mains: false, wh: 30})), ['Warning', 'Critical']); assert.deepEqual(state(ups({mains: false, wh: 30}), ON, P.setWarning(sys, 5)), ['Warning', 'Warning']); assert.deepEqual(state(ups({mains: false, wh: 0}), OFF), ['Critical', 'Critical']);
});
