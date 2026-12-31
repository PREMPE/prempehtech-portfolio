'use strict';
const assert = require('node:assert/strict'), test = require('node:test'), E = require('../simulator/rack/engine.js');
const run = (s, ...steps) => steps.reduce((x, [f, ...a]) => E[f](x, ...a), s);
const trunk = {mode: 'trunk', allowedVlans: [10, 20]};
const solved = () => run(E.createState(), ['mount', 'sw-01', 10], ['mount', 'sw-02', 8],
  ...['sw-01', 'sw-02'].flatMap(s => [['addVlan', s, 10, 'STAFF'], ['addVlan', s, 20, 'GUEST'], ['setPort', s + '/1', {accessVlan: 10}], ['setPort', s + '/2', {accessVlan: 20}], ['setPort', s + '/24', trunk]]),
  ['connect', 'staff-a/1', 'sw-01/1'], ['connect', 'guest-a/1', 'sw-01/2'], ['connect', 'staff-b/1', 'sw-02/1'], ['connect', 'guest-b/1', 'sw-02/2'], ['connect', 'sw-01/24', 'sw-02/24']);
const code = (s, a = 'staff-a', b = 'staff-b') => E.send(s, a, b).stop?.code;
const throws = (f, c) => assert.throws(f, e => e.code === c);

test('a new exercise has nothing done', () => assert.ok(E.check(E.createState()).goals.every(g => !g.done)));
test('a working build passes and reports the path', () => {
  assert.equal(E.check(solved()).solved, true);
  assert.deepEqual(E.send(solved(), 'guest-a', 'guest-b').path.map(p => [p.from, p.to, p.tag]), [['guest-a/1', 'sw-01/2', null], ['sw-01/24', 'sw-02/24', 20], ['sw-02/2', 'guest-b/1', null]]);
});
test('other ports and VLAN numbers also pass', () => {
  let s = E.createState(); for (const [i, w] of ['sw-01', 'sw-02'].entries()) s = run(s, ['mount', w, i + 1], ['addVlan', w, 30], ['addVlan', w, 40], ['setPort', w + '/5', {accessVlan: 30}], ['setPort', w + '/6', {accessVlan: 40}], ['setPort', w + '/' + (11 + i), {mode: 'trunk', allowedVlans: [30, 40]}]);
  s = run(s, ['connect', 'sw-01/5', 'staff-a/1'], ['connect', 'sw-02/5', 'staff-b/1'], ['connect', 'sw-01/6', 'guest-a/1'], ['connect', 'sw-02/6', 'guest-b/1'], ['connect', 'sw-01/11', 'sw-02/12']); assert.equal(E.check(s).solved, true);
});
test('each fault stops traffic for the right reason', () => {
  const s = solved();
  assert.equal(code(E.disconnect(s, 'staff-a/1')), 'unplugged');
  assert.equal(code(E.disconnect(s, 'sw-01/24')), 'no-route');
  assert.equal(code(E.setPort(s, 'sw-01/24', {enabled: false})), 'port-disabled');
  assert.equal(code(E.setPort(s, 'sw-01/24', {allowedVlans: [20]})), 'vlan-not-allowed');
  assert.equal(E.send(E.setPort(s, 'sw-02/24', {allowedVlans: [20]}), 'staff-a', 'staff-b').stop.port, 'sw-02/24');
  assert.equal(code(E.setPort(s, 'sw-02/24', {mode: 'access', accessVlan: 10})), 'tag-on-access-port');
  assert.equal(code(E.setPort(s, 'sw-02/1', {accessVlan: 20})), 'wrong-access-vlan');
  assert.equal(code(E.setPower(s, 'sw-02', false)), 'no-power');
  const missing = structuredClone(s); delete missing.devices['sw-02'].vlans[10]; assert.equal(code(missing), 'vlan-missing');
});
test('one shared VLAN connects everyone and fails separation', () => {
  let s = solved(); for (const w of ['sw-01', 'sw-02']) s = E.setPort(s, w + '/2', {accessVlan: 10});
  const goals = Object.fromEntries(E.check(s).goals.map(g => [g.id, g.done])); assert.deepEqual([goals.staff, goals.guest, goals.separate], [true, true, false]);
});
test('a native VLAN mismatch leaks between networks', () => {
  const s = run(solved(), ['setPort', 'sw-01/24', {nativeVlan: 10}], ['setPort', 'sw-02/24', {nativeVlan: 20}]); assert.equal(E.send(s, 'staff-a', 'guest-b').ok, true); assert.equal(E.check(s).solved, false);
});
test('separation is not granted while a network is down', () => assert.equal(E.check(E.disconnect(solved(), 'guest-a/1')).goals.at(-1).done, false));
test('link light ignores VLANs but follows power and shutdown', () => {
  const s = solved(); assert.equal(E.linkUp(E.setPort(s, 'sw-01/1', {accessVlan: 99}), 'sw-01/1'), true); assert.equal(E.linkUp(E.setPort(s, 'sw-01/24', {enabled: false}), 'sw-02/24'), false); assert.equal(E.linkUp(E.setPower(s, 'sw-01', false), 'staff-a/1'), false);
});
test('impossible moves are refused', () => {
  const s = solved(), n = E.createState();
  throws(() => E.connect(n, 'sw-01/1', 'staff-a/1'), 'not-mounted'); throws(() => E.mount(s, 'sw-01', 8), 'unit-occupied'); throws(() => E.mount(n, 'sw-01', 13), 'bad-unit'); throws(() => E.unmount(s, 'sw-01'), 'still-cabled');
  throws(() => E.connect(s, 'sw-01/3', 'sw-02/1'), 'port-occupied'); throws(() => E.connect(s, 'sw-01/3', 'sw-01/4'), 'same-device'); throws(() => E.connect(s, 'sw-01/25', 'sw-02/3'), 'unknown-port'); throws(() => E.connect(s, '__proto__/1', 'sw-02/3'), 'unknown-port'); throws(() => E.setPort(s, 'sw-01/1', {accessVlan: 5000}), 'bad-setting');
});
test('actions never change the state they were given', () => { const s = solved(), before = JSON.stringify(s); E.setPort(s, 'sw-01/1', {accessVlan: 20}); E.disconnect(s, 'sw-01/1'); E.check(s); assert.equal(JSON.stringify(s), before); });
test('port positions fit the faceplate', () => { const {ports, face} = E.MODELS['switch-24']; assert.equal(ports.length, 24); assert.ok(ports.every(p => p.x > 0 && p.x < face.width && p.y > 0 && p.y < face.height)); });
