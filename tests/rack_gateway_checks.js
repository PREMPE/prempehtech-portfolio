/* Run with: node --test tests/rack_gateway_checks.js */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const at = f => require(path.join(__dirname, '../simulator/rack', f)), G = at('gateway.js'), S = at('systems.js'), W = at('winshell.js'), D = at('directory.js');
const code = c => e => e instanceof S.SystemError && e.code === c, WEB = '203.0.113.10';
const UP = {gateway: true, transit: true, fibre: true, online: true, staff: true, guest: true}, net = edge => ({edge: {...UP, ...edge}});
const fresh = () => ['KIOSK', 'TECH-02', 'HR-01', 'HR-02'].reduce((s, id) => S.boot(s, id, null), S.create()), go = (sys, id, ip, service = 'https', n = net()) => S.connect(sys, id, ip, n, service);
const why = (sys, id, ip, service, n) => go(sys, id, ip, service, n).verdict?.code;

test('the starting setup lets both networks out, keeps guests off the servers, and leaves the old state alone', () => {
  const sys = fresh(), before = JSON.stringify(sys); assert.ok(go(sys, 'HR-03', WEB).ok); assert.ok(go(sys, 'KIOSK', WEB).ok); assert.equal(why(sys, 'KIOSK', '10.20.10.21', 'http'), 'denied'); assert.equal(why(sys, 'HR-03', '10.20.20.11', 'icmp'), 'denied', 'nothing allows staff to guests');
  assert.deepEqual(go(sys, 'HR-03', WEB).hops, ['10.20.10.1', '10.20.0.1', '192.0.2.1', WEB]); assert.ok(go(sys, 'HR-03', '10.20.10.6', 'smb').ok); assert.equal(go(sys, 'HR-03', '10.20.10.6').verdict, undefined, 'the same network does not use the firewall');
  G.setNat(sys, false); G.setRule(sys, {name: 'x', action: 'deny'}); G.removeRoute(sys, 'router', 0); G.setInterface(sys, 'router', 'wan', false); assert.equal(JSON.stringify(sys), before);
});
test('rules: the first match decides, and address, service and on/off all count', () => {
  let sys = G.setRule(fresh(), {name: 'No web for HR-03', action: 'deny', from: 'staff', to: 'outside', service: 'https'}); assert.ok(go(sys, 'HR-03', WEB).ok, 'an earlier rule already allows it'); const id = sys.gateway.rules.at(-1).id;
  for (let i = 0; i < 5; i++) sys = G.moveRule(sys, id, -1); assert.equal(sys.gateway.rules[0].id, id); assert.equal(why(sys, 'HR-03', WEB, 'https'), 'denied'); assert.ok(go(sys, 'HR-03', WEB, 'icmp').ok, 'only one service is blocked');
  const ip = S.address(sys, 'HR-03', null).ip; sys = G.setRule(sys, {source: ip}, id); assert.equal(go(sys, 'HR-03', WEB).ok, false); assert.ok(go(sys, 'FRONT', WEB).ok, 'only one computer is blocked'); assert.ok(go(G.setRule(sys, {enabled: false}, id), 'HR-03', WEB).ok); assert.ok(go(G.removeRule(sys, id), 'HR-03', WEB).ok);
  sys = G.setRule(fresh(), {name: 'Intranet for guests', action: 'allow', from: 'guest', to: 'staff', dest: '10.20.10.21', service: 'http'}, null, true); assert.ok(S.web(sys, 'KIOSK', '10.20.10.21', net()).ok); assert.equal(go(sys, 'KIOSK', '10.20.10.21', 'ssh').ok, false); assert.equal(go(sys, 'KIOSK', '10.20.10.5', 'http').ok, false);
});
test('rules, routes and interfaces refuse values that make no sense', () => {
  const sys = fresh(); for (const bad of [{name: ''}, {name: 'a', source: '10.20.10.300'}, {name: 'a', dest: '10.20.10.5/24'}, {name: 'a', service: 'x'}, {name: 'a', from: 'moon'}, {name: 'a', action: 'maybe'}]) assert.throws(() => G.setRule(sys, {action: 'allow', ...bad}), code('bad-rule'), JSON.stringify(bad)); assert.throws(() => G.setRule(sys, {name: 'staff to INTERNET', action: 'allow'}), code('name-taken')); assert.throws(() => G.removeRule(sys, 99), code('no-rule'));
  for (const bad of [{dest: '10.1.1.1', via: '10.20.0.1'}, {dest: '10.1.0.0/16', via: '172.16.0.1'}, {dest: '10.1.0.0/16', via: '10.20.0.2'}, {dest: '10.1.0.0/16', via: ''}]) assert.throws(() => G.setRoute(sys, 'firewall', bad), code('bad-route'), JSON.stringify(bad)); assert.throws(() => G.setRoute(sys, 'firewall', {dest: '0.0.0.0/0', via: '10.20.0.1'}), code('route-taken')); assert.throws(() => G.setInterface(sys, 'router', 'toString', false), code('no-interface'));
});
test('routes: longest match wins, a missing default stops traffic, and replies need a way back', () => {
  const sys = fresh(); assert.equal(G.findRoute(sys, 'router', '10.20.20.9').dest, '10.20.20.0/24'); assert.equal(G.findRoute(sys, 'router', WEB).dest, '0.0.0.0/0'); assert.equal(why(G.removeRoute(sys, 'firewall', 0), 'HR-03', WEB), 'no-route'); assert.match(go(G.removeRoute(sys, 'firewall', 0), 'HR-03', WEB).message, /10\.20\.10\.1: Destination net unreachable/);
  const oneWay = G.removeRoute(sys, 'router', 2); assert.equal(why(oneWay, 'KIOSK', WEB), 'no-return'); assert.ok(go(oneWay, 'HR-03', WEB).ok); assert.equal(why(G.setRoute(sys, 'router', {dest: '203.0.113.0/24', via: '10.20.0.2'}), 'HR-03', WEB), 'loop'); assert.equal(why(G.setRoute(sys, 'firewall', {dest: '203.0.113.0/24', via: '10.20.10.77'}), 'KIOSK', WEB), 'next-hop'); assert.equal(why(G.setNat(sys, false), 'HR-03', WEB), 'no-nat');
});
test('interfaces and leads: a disabled port or a pulled lead stops the right traffic', () => {
  const sys = fresh(); assert.equal(why(G.setInterface(sys, 'router', 'wan', false), 'HR-03', WEB), 'no-route', 'its connected network and default route go too'); const noGuest = G.setInterface(sys, 'firewall', 'guest', false); assert.equal(go(noGuest, 'KIOSK', WEB).ok, false); assert.equal(go(noGuest, 'KIOSK', '10.20.20.1', 'icmp').ok, false); assert.ok(go(noGuest, 'HR-03', WEB).ok); assert.equal(S.renew(noGuest, 'KIOSK', net()).code, 'no-server');
  for (const lead of ['transit', 'fibre']) { const n = net({[lead]: false, staff: false, guest: false, online: false}); assert.equal(why(sys, 'HR-03', WEB, 'https', n), 'link', lead); assert.ok(go(sys, 'HR-03', '10.20.10.1', 'icmp', n).ok, lead); } assert.equal(why(sys, 'KIOSK', WEB, 'https', net({guest: false})), 'panel'); assert.ok(go(sys, 'HR-03', WEB, 'https', net({guest: false})).ok);
  assert.equal(G.interfaces(sys, 'router', net({fibre: false}).edge).find(p => p.id === 'wan').up, false); assert.equal(why(sys, 'HR-03', WEB, 'https', net({power: {router: false, firewall: true}})), 'link');
});
test('traffic log: commands on any computer leave entries, quiet rules only count, and it stays short', () => {
  let sys = fresh(); const run = (id, line, n = net()) => { const r = W.run({sys, dir: D.create(), net: n, id, user: {logon: 'x'}, token: {groups: [], admin: true}}, line); sys = r.sys; return r.output; }; run('KIOSK', 'ping 10.20.10.5'); let [last] = sys.gateway.log; assert.deepEqual([last.action, last.rule, last.src, last.dst, last.service], ['Denied', 'Guests to staff', '10.20.20.11', '10.20.10.5', 'icmp']);
  run('HR-03', `curl http://${WEB}`); assert.equal(sys.gateway.log[0].action, 'Allowed'); assert.equal(sys.gateway.log[0].service, 'http'); run('HR-03', 'ping 10.20.10.5'); assert.equal(sys.gateway.log.length, 2, 'the same network is not logged'); assert.match(run('HR-03', `tracert ${WEB}`), /10\.20\.0\.1[\s\S]*192\.0\.2\.1/);
  sys = G.setRule(sys, {log: false}, 2); const size = sys.gateway.log.length, hits = sys.gateway.rules[1].hits; run('HR-03', `ping ${WEB}`); assert.equal(sys.gateway.log.length, size); assert.equal(sys.gateway.rules[1].hits, hits + 1); for (let i = 0; i < 120; i++) run('KIOSK', 'ping 10.20.10.5'); assert.equal(sys.gateway.log.length, 100); assert.ok(S.valid(JSON.parse(JSON.stringify(sys)))); sys = G.clearLog(sys); assert.equal(sys.gateway.log.length, 0);
});
test('DNS and the cloud depend on the way out, and monitoring says so', () => {
  const sys = fresh(), noDns = G.setRule(sys, {name: 'No DNS', action: 'deny', from: 'staff', service: 'dns', source: '10.20.10.5'}, null, true); assert.equal(S.lookup(noDns, 'HR-03', 'www.example.com', net()).code, 'timeout'); assert.ok(S.lookup(noDns, 'HR-03', 'intranet', net()).ok); assert.ok(S.lookup(noDns, 'KIOSK', 'www.example.com', net()).ok); assert.throws(() => S.syncIdentity(G.setNat(sys, false), D.create(), net()), code('no-cloud'));
  const check = (s, id, n = net()) => S.monitor(s, D.create(), n).find(c => c.id === id).state; assert.equal(check(sys, 'internet-staff'), 'OK'); assert.equal(check(sys, 'guest-isolation'), 'OK'); assert.equal(check(G.setNat(sys, false), 'internet-staff'), 'Critical'); assert.equal(check(G.setRule(sys, {name: 'Open', action: 'allow', from: 'guest', to: 'staff'}, null, true), 'guest-isolation'), 'Warning');
});
test('older saves keep working, and damaged settings are noticed', () => {
  const {gateway, ...old} = fresh(); assert.ok(S.valid(old)); assert.ok(go(old, 'HR-03', WEB).ok); assert.equal(G.setNat(old, false).gateway.nat, false);
  for (const bad of [null, {}, {...gateway, rules: [{id: 1}]}, {...gateway, routes: {firewall: [], router: [{dest: 'x', via: 'y'}]}}, {...gateway, off: {firewall: ['x'], router: []}}, {...gateway, log: [null]}]) assert.equal(S.valid({...old, gateway: bad}), false, JSON.stringify(bad)?.slice(0, 80));
});
test('monitoring ignores wired equipment that is not a computer, such as an access point', () => { assert.ok(S.monitor(fresh(), D.create(), {hosts: {'HR-03': 'pc-hr-03', 'AP-01': 'ap-01'}}).length); });
