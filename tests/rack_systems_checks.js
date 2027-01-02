/* Run with: node --test tests/rack_systems_checks.js */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const at = f => require(path.join(__dirname, '../simulator/rack', f)), E = at('engine.js'), D = at('directory.js'), S = at('systems.js'), L = at('linux.js'), W = at('winshell.js');
const code = c => e => e.code === c;
/** A finished practice rack: staff on VLAN 10, guests on VLAN 20, one trunk. */
function rack() {
  let s = E.createState(); s = E.mount(s, 'sw-01', 1); s = E.mount(s, 'sw-02', 2);
  for (const id of ['sw-01', 'sw-02']) { for (const v of [10, 20]) s = E.addVlan(s, id, v); s = E.setPort(s, `${id}/1`, {accessVlan: 10}); s = E.setPort(s, `${id}/2`, {accessVlan: 20}); s = E.setPort(s, `${id}/24`, {mode: 'trunk', allowedVlans: [10, 20]}); }
  for (const [a, b] of [['staff-a/1', 'sw-01/1'], ['guest-a/1', 'sw-01/2'], ['staff-b/1', 'sw-02/1'], ['guest-b/1', 'sw-02/2'], ['sw-01/24', 'sw-02/24']]) s = E.connect(s, a, b); return s;
}
const net = rack(), fresh = () => { const dir = D.create(); let sys = S.create(dir); for (const id of Object.keys(S.RACK)) sys = S.boot(sys, id, net); return {dir, sys}; };
const enter = (w, id, logon, pass, role = 'workstation', n = net) => S.signIn(w.sys, w.dir, id, logon, pass, role, n), ping = (sys, id, ip, n = net) => S.connect(sys, id, ip, n).ok;

test('a powered-off computer has no link light and cannot send, and a missing power flag means on', () => {
  assert.ok(E.linkUp(net, 'staff-a/1')); const off = structuredClone(net); off.devices['staff-a'].power = false; assert.equal(E.linkUp(off, 'staff-a/1'), false);
  assert.equal(E.send(off, 'staff-a', 'staff-b').stop.code, 'no-power'); assert.equal(E.send(off, 'staff-b', 'staff-a').stop.code, 'no-power'); assert.equal(E.reach(net, 'staff-b', 'sw-01').vlan, 10); assert.equal(E.check(net).solved, true); assert.equal(E.check(off).solved, false);
});
test('starts valid, survives saving, and every action leaves the old state alone', () => {
  const {sys} = fresh(), before = JSON.stringify(sys); assert.ok(S.valid(JSON.parse(before))); assert.equal(S.valid({version: 1}), false); S.setService(sys, 'DC-01', 'DNS', false); S.release(sys, 'HR-01'); S.failDisk(sys, 0); assert.equal(JSON.stringify(sys), before);
});
test('rack wiring decides addresses: staff, guest, and none without a cable', () => {
  const {sys} = fresh(); assert.equal(S.address(sys, 'HR-01', net).ip, '10.20.10.11'); assert.equal(S.address(sys, 'KIOSK', net).ip, '10.20.20.11'); assert.equal(S.address(sys, 'HR-01', E.createState()), null);
  assert.ok(ping(sys, 'HR-01', '10.20.10.5')); assert.equal(ping(sys, 'KIOSK', '10.20.10.5'), false, 'guests cannot reach servers'); assert.ok(ping(sys, 'KIOSK', '203.0.113.10')); assert.ok(ping(sys, 'KIOSK', '10.20.20.12'));
});
test('DHCP: a stopped service gives a 169.254 address, and renew recovers', () => {
  let {sys} = fresh(); sys = S.setService(sys, 'DC-01', 'DHCP', false); let r = S.renew(sys, 'HR-03', net); assert.equal(r.ok, false); assert.match(S.address(r.sys, 'HR-03', net).ip, /^169\.254/); assert.equal(ping(r.sys, 'HR-03', '10.20.10.5'), false);
  r = S.renew(S.setService(r.sys, 'DC-01', 'DHCP', true), 'HR-03', net); assert.ok(r.ok); assert.ok(ping(r.sys, 'HR-03', '10.20.10.5')); assert.throws(() => S.setScope(sys, 0, {start: '10.20.99.1'}), code('bad-scope'));
  sys = S.setScope(r.sys, 0, {start: '10.20.10.100', end: '10.20.10.100'}); sys = S.release(sys, 'HR-03'); const ids = ['HR-03', 'FRONT'].map(id => { const x = S.renew(S.release(sys, id), id, net); sys = x.sys; return x.ok; }); assert.ok(ids.filter(Boolean).length <= 1, 'one address goes to one machine');
});
test('no two machines ever hold the same address', () => { const {sys} = fresh(), all = Object.keys(sys.machines).map(id => S.address(sys, id, net)?.ip).filter(Boolean); assert.equal(new Set(all).size, all.length); assert.equal(all.length, Object.keys(sys.machines).length); });
test('DNS: records, aliases, stale cache, stopped service and power loss', () => {
  let {sys} = fresh(); const r = S.lookup(sys, 'HR-01', 'intranet', net); assert.equal(r.ip, '10.20.10.21'); assert.deepEqual(r.chain, ['intranet.prempehtech.local']); sys = S.setRecord(sys, {name: 'printer', type: 'A', value: '10.20.10.40'}); sys = S.resolve(sys, 'HR-01', 'printer', net).sys; const i = sys.dns.records.findIndex(x => x.name === 'printer');
  sys = S.setRecord(sys, {name: 'printer', type: 'A', value: '10.20.10.41'}, i); assert.equal(S.resolve(sys, 'HR-01', 'printer', net).ip, '10.20.10.40'); assert.equal(S.resolve(S.flush(sys, 'HR-01'), 'HR-01', 'printer', net).ip, '10.20.10.41'); assert.throws(() => S.setRecord(sys, {name: 'x', type: 'A', value: '10.20.10.999'}), code('bad-value')); assert.throws(() => S.setRecord(sys, {name: 'printer', type: 'A', value: '10.20.10.4'}), code('name-taken'));
  const loop = S.setRecord(S.setRecord(sys, {name: 'a1', type: 'CNAME', value: 'a2'}), {name: 'a2', type: 'CNAME', value: 'a1'}); assert.equal(S.lookup(loop, 'HR-01', 'a1', net).code, 'nxdomain'); assert.equal(S.lookup(S.setService(sys, 'DC-01', 'DNS', false), 'HR-01', 'fs-01', net).code, 'timeout'); assert.equal(S.lookup(sys, 'HR-01', 'fs-01', {...net, machines: {'DC-01': false}}).code, 'timeout');
  assert.equal(S.lookup(sys, 'KIOSK', 'fs-01.prempehtech.local', net).code, 'nxdomain'); assert.equal(S.lookup(S.setForwarder(sys, false), 'HR-01', 'www.example.com', net).ok, false);
});
test('adapter settings: conflicts and wrong values are refused, and a wrong DNS server hides the domain', () => {
  let {sys} = fresh(); assert.throws(() => S.setNic(sys, 'HR-03', {dhcp: false, ip: '10.20.10.5', mask: '255.255.255.0'}, net), code('address-taken')); assert.throws(() => S.setNic(sys, 'HR-03', {dhcp: false, ip: '10.20.10.60', mask: '255.0.255.0'}, net), code('bad-address'));
  sys = S.setNic(sys, 'HR-03', {dhcp: false, ip: '10.20.10.60', mask: '255.255.255.0', gateway: '10.20.10.1', dns: '10.20.10.9'}, net); assert.ok(ping(sys, 'HR-03', '10.20.10.5')); assert.equal(S.domainUp(sys, 'HR-03', net), false); sys = S.setNic(sys, 'HR-03', {dhcp: true}, net); assert.ok(S.domainUp(sys, 'HR-03', net)); sys = S.setNic(sys, 'HR-03', {enabled: false}, net); assert.equal(S.address(sys, 'HR-03', net), null);
});
test('sign-in: domain, cached, local, and unavailable', () => {
  const w = fresh(), off = {...net, machines: {'DC-01': false}}; assert.equal(enter(w, 'HR-01', 'mokafor', 'Welcome-Lab1', 'workstation', off).code, 'no-domain'); const first = enter(w, 'HR-01', 'mokafor', 'Welcome-Lab1'); assert.ok(first.ok); assert.equal(enter(first, 'HR-01', 'mokafor', 'Welcome-Lab1', 'workstation', off).code, 'cached'); assert.equal(enter(first, 'HR-01', 'mokafor', 'nope', 'workstation', off).ok, false); assert.equal(enter(first, 'HR-02', 'mokafor', 'Welcome-Lab1', 'workstation', off).code, 'no-domain');
  assert.ok(enter(w, 'HR-01', '.\\localadmin', S.LOCAL.password, 'workstation', off).ok); assert.ok(enter(w, 'KIOSK', 'localadmin', S.LOCAL.password).ok); assert.equal(enter(w, 'KIOSK', 'mokafor', 'Welcome-Lab1').ok, false); assert.equal(enter(w, 'DC-01', '.\\localadmin', S.LOCAL.password, 'domain-controller').code, 'not-allowed'); assert.equal(enter(w, 'DC-01', 'mokafor', 'Welcome-Lab1', 'domain-controller').code, 'not-allowed'); let bad = w; for (let i = 0; i < 5; i++) bad = enter(bad, 'HR-01', 'mokafor', 'x'); assert.equal(enter(bad, 'HR-01', 'mokafor', 'Welcome-Lab1').code, 'locked');
});
test('domain policy changes what a new password needs and when an account locks', () => { let d = D.create(); const id = D.byLogon(d, 'mokafor').id; d = D.setPolicy(d, {minLength: 12, lockout: 2}); assert.throws(() => D.setPassword(d, id, 'Short-Pw1'), code('weak-password')); for (let i = 0; i < 2; i++) d = D.signIn(d, 'mokafor', 'x').state; assert.equal(D.get(d, id).locked, true); assert.throws(() => D.setPolicy(d, {minLength: 0}), code('bad-policy')); });
test('files: group membership gives access, at the next sign-in', () => {
  let w = fresh(); const daniel = D.byLogon(w.dir, 'dreyes').id, hr = D.list(w.dir).find(o => o.name === 'HR-Staff').id, old = enter(w, 'HR-02', 'dreyes', 'Welcome-Lab2'); assert.equal(S.openShare(old.sys, 'HR-02', 'HR', old.token, net).code, 'denied'); assert.ok(S.openShare(old.sys, 'HR-02', 'Public', old.token, net).ok); w = {...old, dir: D.setMember(old.dir, hr, daniel, true)};
  assert.equal(S.openShare(w.sys, 'HR-02', 'HR', old.token, net).code, 'denied', 'the open session still has the old groups'); const now = enter(w, 'HR-02', 'dreyes', 'Welcome-Lab2'), r = S.openShare(now.sys, 'HR-02', 'HR', now.token, net); assert.ok(r.ok); const made = S.newFile(r.sys, 'hr', 'file', 'Plan.txt', now.token, 'HR'), s = S.writeFile(made.sys, made.id, 'text', now.token, 'HR'); assert.equal(S.readFile(s, made.id, now.token, 'HR'), 'text');
});
test('files: the stricter permission wins, deny wins, and inheritance can be cut', () => {
  const w = fresh(), t = enter(w, 'HR-01', 'mokafor', 'Welcome-Lab1').token, hr = D.list(w.dir).find(o => o.name === 'HR-Staff').id; let s = S.setShare(w.sys, 'hr', 'HR', [{who: 'everyone', level: 1}]); assert.deepEqual(S.access(s, 'f4', t, 'HR'), {level: 1, ntfs: 2, share: 1}); assert.throws(() => S.writeFile(s, 'f4', 'x', t, 'HR'), code('denied')); s = S.setAcl(w.sys, 'f4', [{who: t.id, level: 1, deny: true}]); assert.equal(S.access(s, 'f4', t).level, 0); assert.equal(S.access(s, 'f3', t).level, 2); s = S.setAcl(w.sys, 'f4', [{who: t.id, level: 2, deny: true}]); assert.equal(S.access(s, 'f4', t).level, 1);
  s = S.setAcl(w.sys, 'f4', [], false); assert.equal(S.access(s, 'f4', t).level, 0); assert.equal(S.entries(w.sys, 'f4').some(a => a.who === hr && a.inherited), true); assert.equal(S.openShare(S.setService(w.sys, 'FS-01', 'File Sharing', false), 'HR-01', 'Public', t, net).code, 'no-path'); assert.throws(() => S.newFile(w.sys, 'public', 'file', 'a/b', t), code('bad-name')); assert.throws(() => S.removeFile(w.sys, 'hr', {id: 'x', groups: [], admin: true}), code('denied'));
});
test('storage: one failed disk is survivable, two need a backup', () => {
  const {sys} = fresh(); let s = S.runBackup(sys, 'files', 'local', net, 1).sys; const count = Object.keys(s.files.nodes).length; s = S.failDisk(s, 0, 2); assert.equal(S.storageStatus(s, 2).state, 'Degraded'); s = S.replaceDisk(s, 0, 3); assert.equal(S.storageStatus(s, 4).state, 'Rebuilding'); assert.equal(S.storageStatus(s, 60000).state, 'Healthy'); s = S.failDisk(s, 1, 4); assert.equal(S.storageStatus(s, 60000).state, 'Failed', 'the rebuild had not finished'); assert.throws(() => S.restore(s, s.backup.points[0].id, null, net, 5), code('offline')); assert.equal(S.runBackup(s, 'files', 'local', net, 5).ok, false);
  s = S.replaceDisk(s, 1, 6); assert.throws(() => S.createVolume(s), code('need-disks')); s = S.createVolume(S.replaceDisk(S.failDisk(s, 0, 6), 0, 6)); assert.equal(Object.keys(s.files.nodes).length, 1); s = S.restore(s, s.backup.points[0].id, null, net, 7); assert.equal(Object.keys(s.files.nodes).length, count); assert.equal(S.storageStatus(s, 8).state, 'Healthy');
});
test('backup: a deleted file comes back alone', () => { const w = fresh(), t = {id: 'x', groups: [], admin: true}; let s = S.setAcl(S.runBackup(w.sys, 'files', 'local', net).sys, 'root', [{who: 'everyone', level: 3}]); s = S.writeFile(s, 'f1', 'changed', t); s = S.removeFile(s, 'f2', t); s = S.restore(s, s.backup.points[0].id, 'f2', net); assert.match(s.files.nodes.f2.content, /January/); assert.equal(s.files.nodes.f1.content, 'changed'); assert.equal(S.runBackup(w.sys, 'files', 'cloud', net).ok, false); });
test('virtual machines: memory limits, checkpoints, and the host losing power', () => {
  const {sys} = fresh(); let s = S.createVm(sys, {name: 'big-01', memory: 32, cpus: 2}, net); assert.throws(() => S.setVm(s, 'BIG-01', true, net), code('no-memory')); s = S.setVm(S.resizeVm(s, 'BIG-01', 4), 'BIG-01', true, net); assert.ok(ping(s, 'HR-01', S.address(s, 'BIG-01', net).ip)); assert.throws(() => S.removeVm(s, 'BIG-01'), code('running')); s = S.checkpoint(s, 'LNX-01'); s = {...s, linux: {...s.linux, 'LNX-01': L.run(s.linux['LNX-01'], L.open(), 'sudo rm /var/www/html/index.html').state}}; assert.equal(S.web(s, 'HR-01', 'intranet', net).ok, false); assert.equal(S.web(S.revert(s, 'LNX-01', 0), 'HR-01', 'intranet', net).ok, true); assert.equal(ping(sys, 'HR-01', '10.20.10.21', {...net, machines: {'VMH-01': false}}), false);
});
test('cloud: overlapping ranges and a wrong key are refused, and the firewall rule matters', () => {
  const {sys, dir} = fresh(); assert.throws(() => S.connectSite(sys, 'east', '10.20.0.0/24', S.CLOUD_KEY), code('overlap')); assert.equal(S.connectSite(sys, 'east', '10.50.0.0/16', 'wrong').cloud.sites.east.connected, false); let s = S.connectSite(sys, 'east', '10.50.0.0/16', S.CLOUD_KEY); assert.throws(() => S.connectSite(s, 'west', '10.50.1.0/24', S.CLOUD_KEY), code('overlap')); s = S.addInstance(s, 'east', 'web-01'); const ip = s.cloud.instances[0].ip; assert.equal(ping(s, 'HR-01', ip), false); s = S.setInstance(s, 'web-01', {allowOffice: true}); assert.ok(ping(s, 'HR-01', ip)); assert.equal(ping(s, 'KIOSK', ip), false); assert.equal(ping(S.disconnectSite(s, 'east'), 'HR-01', ip), false); assert.ok(S.runBackup(s, 'files', 'cloud', net).ok);
  assert.equal(S.syncIdentity(s, dir, net).cloud.identity.users.length, 3); assert.throws(() => S.syncIdentity(s, dir, {...net, machines: {'DC-01': false}}), code('no-domain'));
});
test('monitoring shows real causes', () => { const {sys, dir} = fresh(), state = (s, id, n = net) => S.monitor(s, dir, n).find(x => x.id === id).state; assert.equal(state(sys, 'DC-01-up'), 'OK'); assert.equal(state(sys, 'web'), 'OK'); assert.equal(state(sys, 'backup-files'), 'Critical'); assert.equal(state(S.runBackup(sys, 'files', 'local', net).sys, 'backup-files'), 'OK'); assert.equal(state(sys, 'web', {...net, machines: {'VMH-01': false}}), 'Critical'); assert.equal(state(S.failDisk(sys, 0), 'storage'), 'Warning'); assert.equal(state(sys, 'HR-01-net', E.createState()), 'Warning'); });

const sh = (s, ...all) => { let ses = L.open(), output = ''; for (const l of all) { const r = L.run(s, ses, l); s = r.state; ses = r.session; output = r.output; } return {s, ses, output}; };
test('Linux: permissions, sudo, users and joined commands', () => {
  const s = L.create('LNX-01', true); assert.match(sh(s, 'echo hi > /etc/x').output, /Permission denied/); assert.equal(sh(s, 'echo "hello world" > a.txt && cat a.txt | wc -l').output, '1\n'); assert.match(sh(s, 'cat /root/x').output, /Permission denied/); assert.match(sh(s, 'sudo useradd -m ama', 'sudo usermod -aG www-data ama', 'id ama').output, /www-data/); assert.match(sh(s, 'useradd bob').output, /sudo/); assert.match(sh(s, 'sudo useradd -m ama', 'sudo su - ama', 'sudo ls').output, /sudoers/); assert.equal(sh(s, 'sudo -i', 'exit', 'whoami').output, 'trainee\n');
  assert.match(sh(s, 'touch f', 'chmod 640 f', 'ls -l f').output, /^-rw-r-----/); assert.match(sh(s, 'sudo rm -rf /').output, /protects/); assert.match(sh(s, 'constructor').output, /not found/); assert.equal(sh(s, 'false_cmd && echo no').output, 'false_cmd: command not found\n'); assert.match(sh(s, 'mkdir -p a/b/c', 'cp -r a z', 'find z').output, /z\/b\/c/); assert.match(sh(s, 'echo "x').output, /matching quote/); assert.match(sh(s, 'chown trainee /etc/hosts').output, /not permitted/);
});
test('Linux: a broken configuration stops the website until it is fixed', () => {
  let {s} = sh(L.create('LNX-01', true), "sudo sed -i 's/listen 80;/listen 80/' /etc/nginx/sites-enabled/default"); assert.notEqual(L.page(s), null, 'the running server is not affected yet'); assert.match(sh(s, 'sudo nginx -t').output, /not terminated/); const bad = sh(s, 'sudo systemctl restart nginx'); assert.match(bad.output, /failed/); assert.equal(L.page(bad.s), null); assert.match(sh(bad.s, 'journalctl -u nginx').output, /listen/); const good = sh(bad.s, "sudo sed -i 's/listen 80/listen 80;/' /etc/nginx/sites-enabled/default", 'sudo systemctl restart nginx', 'curl localhost'); assert.match(good.output, /intranet/); assert.equal(L.page(L.reboot(sh(good.s, 'sudo systemctl disable nginx').s)), null); assert.equal(L.http(sh(good.s, 'sudo chmod 600 /var/www/html/index.html').s).code, 403);
});
test('Linux: a full disk blocks writing until space is freed', () => { const s = L.create('LNX-01', true); s.files['/var/log/app/debug.log'].size = 30000; assert.equal(L.diskUsed(s), 100); assert.match(sh(s, 'echo a > b').output, /No space left/); assert.match(sh(s, 'sudo rm /var/log/app/debug.log', 'echo a > b', 'cat b').output, /a/); });
test('Windows commands follow the same state', () => {
  const w = fresh(), t = enter(w, 'HR-01', 'mokafor', 'Welcome-Lab1'), c = (sys, line, n = net) => W.run({sys, dir: w.dir, net: n, id: 'HR-01', user: t.user, token: t.token}, line), out = (...a) => c(...a).output; assert.match(out(t.sys, 'ipconfig /all'), /10\.20\.10\.11/); assert.match(out(t.sys, 'ipconfig', E.createState()), /disconnected/); assert.match(out(t.sys, 'ping dc-01'), /Received = 4/); assert.match(out(t.sys, 'ping dc-01', {...net, machines: {'DC-01': false}}), /could not find/); assert.match(out(t.sys, 'nslookup nothing'), /Non-existent/); assert.match(out(t.sys, 'net view \\\\FS-01'), /Public/);
  assert.match(out(t.sys, 'curl http://intranet'), /intranet/); assert.equal(c(t.sys, 'ssh trainee@lnx-01').ssh, 'LNX-01'); assert.match(out(c(t.sys, 'ipconfig /release').sys, 'ipconfig'), /169\.254/); assert.match(out(t.sys, 'net user dreyes /domain'), /Daniel/); assert.match(out(t.sys, 'toString'), /not recognized/); assert.match(out(t.sys, 'whoami /groups'), /HR-Staff/); assert.match(out(t.sys, 'ping'), /Usage/); assert.match(out(t.sys, 'net stop DNS'), /invalid/);
});
test('every practice fault can start, is noticed, and is not solved until something is done', () => {
  const {sys, dir} = fresh(); for (const f of S.FAULTS) { assert.ok(f.fixed(sys, dir, net), f.id); const [s, d] = f.make(sys, dir); assert.equal(Boolean(f.fixed(s, d, net)), false, f.id); assert.ok(f.report && f.hint); }
  const a = S.breakSomething(sys, dir, net, 0); assert.equal(S.faultFixed(a.sys, a.dir, net), false); const done = S.setService(a.sys, 'DC-01', 'DNS', true); assert.ok(S.faultFixed(done, a.dir, net)); assert.notEqual(S.breakSomething(S.endFault(done), a.dir, net, 0).sys.fault.id, a.sys.fault.id);
});
test('a building that wires every machine: an unplugged server cannot hand out addresses', () => {
  const {sys, dir} = fresh(); let s = net; s = structuredClone(s); s.devices['dc-01'] = {name: 'DC-01', model: 'host'}; s.hosts = {...S.RACK, 'DC-01': 'dc-01'}; assert.equal(S.renew(sys, 'HR-01', s).ok, false); assert.equal(S.monitor(sys, dir, s).find(c => c.id === 'DC-01-up').state, 'Critical');
  const joined = {...E.setPort(E.connect(s, 'dc-01/1', 'sw-01/5'), 'sw-01/5', {accessVlan: 10}), hosts: s.hosts}; assert.ok(S.renew(sys, 'HR-01', joined).ok); assert.ok(S.domainUp(sys, 'HR-01', joined));
});

test('ISP outage preserves the local network and firewall gateway', () => {
  const {sys} = fresh();
  const offline = {...net, edge: {gateway: true, staff: false, guest: false}};
  assert.ok(ping(sys, 'HR-01', '10.20.10.5', offline));
  assert.ok(ping(sys, 'HR-01', '10.20.10.1', offline));
  assert.ok(!ping(sys, 'HR-01', '203.0.113.10', offline));
  assert.ok(!S.lookup(sys, 'HR-01', 'www.example.com', offline).ok);
  assert.ok(S.domainUp(sys, 'HR-01', offline));
  offline.edge.gateway = false;
  assert.ok(!ping(sys, 'HR-01', '10.20.10.1', offline));
  assert.ok(!S.renew(sys, 'KIOSK', offline).ok);
});

test('egress rules distinguish guest from staff', () => {
  const {sys} = fresh();
  for (const staff of [true, false]) {
    const filtered = {...net, edge: {gateway: true, staff, guest: !staff}};
    assert.equal(ping(sys, 'HR-01', '203.0.113.10', filtered), staff);
    assert.equal(ping(sys, 'KIOSK', '203.0.113.10', filtered), !staff);
  }
});

test('domain health follows services, records, settings, links and power', () => {
  const {sys, dir} = fresh(), health = (s, n = net) => Object.fromEntries(S.domainHealth(s, dir, n).map(x => [x.id, x.state])), all = Object.values(health(sys)); assert.deepEqual(all, Array(8).fill('ok')); assert.deepEqual(Object.values(health(sys, null)), all);
  const ads = health(S.setService(sys, 'DC-01', 'Active Directory', false)); assert.deepEqual([ads.Connectivity, ads.Advertising, ads.Services, ads.DnsRecords], ['ok', 'bad', 'bad', 'ok']);
  const dns = health(S.setService(sys, 'DC-01', 'DNS', false)); assert.deepEqual([dns.Connectivity, dns.Advertising, dns.DnsService, dns.DnsRecords], ['bad', 'bad', 'bad', 'skip']);
  const record = (name, value) => S.setRecord(sys, {name, type: 'A', value}, sys.dns.records.findIndex(r => r.name === name)); assert.deepEqual([health(record('@', '10.20.10.66')).Connectivity, health(record('@', '10.20.10.66')).Advertising], ['ok', 'bad']); assert.equal(health(record('dc-01', '10.20.10.66')).Connectivity, 'bad');
  const moved = S.setNic(sys, 'DC-01', {dns: '10.20.10.6'}, net); assert.equal(health(moved).DnsClient, 'bad'); assert.equal(health(S.setForwarder(sys, false)).DnsForwarder, 'warn'); assert.equal(health(sys, {...net, edge: {gateway: true, transit: false, fibre: false, online: false}}).DnsForwarder, 'warn');
  const off = health(sys, {...net, machines: {'DC-01': false}}); assert.equal(off.Connectivity, 'bad'); assert.ok(Object.values(off).slice(1).every(x => x === 'skip'));
  const loose = structuredClone(net); loose.devices['dc-01'] = {name: 'DC-01', model: 'host'}; loose.hosts = {...S.RACK, 'DC-01': 'dc-01'}; assert.deepEqual([health(sys, loose).Connectivity, health(sys, loose).Services], ['bad', 'ok']);
});

test('dcdiag reports the same health and never changes the lab', () => {
  const {sys, dir} = fresh(), run = (line, s = sys, id = 'DC-01') => { const r = W.run({sys: s, dir, net, id, user: {logon: 'Administrator'}, token: {id: 'x', groups: [], admin: true}}, line); assert.equal(r.sys, s); return r.output; }, down = S.setService(sys, 'DC-01', 'DNS', false), quiet = S.setService(sys, 'DC-01', 'Active Directory', false);
  assert.match(run('dcdiag'), /DC-01 passed test Connectivity[\s\S]*passed test Advertising[\s\S]*passed test MachineAccount[\s\S]*passed test Services$/); assert.match(run('dcdiag /test:dns'), /prempehtech\.local passed test DNS$/); assert.equal(run('dcdiag /q'), '');
  assert.match(run('dcdiag', down), /failed test Connectivity[\s\S]*Skipping all tests/); assert.match(run('dcdiag /test:DNS', down), /FAIL  DNS service[\s\S]*failed test DNS/); assert.match(run('dcdiag /q', quiet), /failed test Advertising/); assert.doesNotMatch(run('dcdiag /test:services'), /Advertising/);
  assert.match(run('dcdiag /fix'), /only reads/); assert.match(run('dcdiag /test:nothing'), /^Usage/); assert.match(run('dcdiag', sys, 'HR-03'), /not recognized/); assert.match(run('help'), /dcdiag/); assert.doesNotMatch(run('help', sys, 'HR-03'), /dcdiag/);
});

/** A training building just after DC-01 restarts: an empty zone, DHCP off and only the controller's own records. */
function newDomain() {
  const {sys, dir} = fresh(), s = structuredClone(sys); s.machines['DC-01'].services.DHCP = false; s.dns.records = ['@', 'dc-01'].map(name => ({name, type: 'A', value: '10.20.10.5'})); for (const m of Object.values(s.machines)) m.lease = null; s.dhcp.scopes.forEach(x => { x.leases = {}; });
  s.deployment = {stage: 'online', registered: {}, later: 'DHCP'}; return {sys: s, dir};
}
const names = s => s.dns.records.map(r => r.name).sort();

test('computers add themselves to a new zone once, when they can reach the domain', () => {
  const {sys} = newDomain(), off = {...net, machines: {'FS-01': false, 'VMH-01': false}}, first = S.enroll(sys, off); assert.deepEqual(names(first), ['@', 'dc-01']);
  const both = S.enroll(first, net); assert.deepEqual(names(both), ['@', 'dc-01', 'fs-01', 'vmh-01']); assert.ok(!names(both).some(n => ['hr-01', 'lnx-01', 'kiosk'].includes(n)));
  const gone = S.removeRecord(both, both.dns.records.findIndex(r => r.name === 'fs-01')); assert.equal(S.enroll(gone, net), gone);
  const back = W.run({sys: gone, dir: {}, net, id: 'FS-01', user: {logon: 'Administrator'}, token: {id: 'x', groups: [], admin: true}}, 'ipconfig /registerdns'); assert.ok(names(back.sys).includes('fs-01')); assert.match(W.run({sys: gone, dir: {}, net, id: 'FS-01', user: {logon: 'x'}, token: {id: 'x', groups: [], admin: false}}, 'ipconfig /registerdns').output, /elevation/);
  const silent = S.setService(sys, 'DC-01', 'DNS', false); assert.deepEqual(names(S.enroll(silent, net)), ['@', 'dc-01']); const ordinary = fresh().sys; assert.equal(S.enroll(ordinary, net), ordinary);
});

test('DHCP is planned to be off until it is first started, and then registers its clients', () => {
  const {sys, dir} = newDomain(), check = s => S.monitor(s, dir, net).find(c => c.id === 'DC-01-DHCP'); assert.ok(S.later(sys, 'DC-01', 'DHCP')); assert.ok(!S.later(sys, 'DC-01', 'DNS')); assert.match(check(sys).detail, /Lab 3/); assert.equal(S.renew(sys, 'HR-01', net).ok, false);
  const on = S.setService(sys, 'DC-01', 'DHCP', true), lease = S.renew(on, 'HR-01', net); assert.ok(lease.ok); assert.equal(lease.sys.dns.records.find(r => r.name === 'hr-01').value, lease.ip); assert.ok(!names(S.renew(on, 'KIOSK', net).sys).includes('kiosk'));
  const off = S.setService(on, 'DC-01', 'DHCP', false); assert.ok(!S.later(off, 'DC-01', 'DHCP')); assert.equal(check(off).state, 'Critical'); assert.equal(S.renew(off, 'HR-01', net).ok, false);
  const plain = fresh().sys; assert.equal(check(S.setService(plain, 'DC-01', 'DHCP', false)).state, 'Critical');
});
