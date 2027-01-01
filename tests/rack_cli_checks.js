'use strict';
const assert = require('node:assert/strict'), test = require('node:test'), E = require('../simulator/rack/engine.js'), C = require('../simulator/rack/cli.js');
const type = (state, device, lines, session = C.open(device)) => { let r = {state, session, output: '', prompt: ''}; const out = []; for (const l of lines) { r = C.run(r.state, r.session, l); out.push(r.output); } return {...r, all: out}; };
const racked = () => E.mount(E.mount(E.createState(), 'sw-01', 10), 'sw-02', 8);
const setup = ['enable', 'configure terminal', 'vlan 10', 'name STAFF', 'vlan 20', 'name GUEST', 'interface gi0/1', 'switchport mode access', 'switchport access vlan 10', 'interface gi0/2', 'switchport access vlan 20', 'interface gi0/24', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end'];

test('the exercise can be solved by typing', () => {
  let s = racked(); for (const d of ['sw-01', 'sw-02']) { const r = type(s, d, setup); assert.ok(r.all.every(o => o === ''), r.all.join('|')); s = r.state; }
  for (const [a, b] of [['staff-a/1', 'sw-01/1'], ['guest-a/1', 'sw-01/2'], ['staff-b/1', 'sw-02/1'], ['guest-b/1', 'sw-02/2'], ['sw-01/24', 'sw-02/24']]) s = E.connect(s, a, b);
  assert.equal(E.check(s).solved, true);
  const seen = type(s, 'sw-01', ['en', 'sh vl br', 'sh int tr', 'sh int status', 'sh run']).all;
  assert.match(seen[1], /10 +STAFF +active +Gi0\/1$/m); assert.match(seen[2], /Gi0\/24 +1 +10,20 +10,20/); assert.match(seen[3], /Gi0\/24 +connected +trunk/); assert.match(seen[4], /switchport trunk allowed vlan 10,20/);
});
test('prompts follow the mode', () => {
  const p = lines => type(racked(), 'sw-01', lines).prompt;
  assert.equal(C.prompt(racked(), C.open('sw-01')), 'SW-01>'); assert.equal(p(['en']), 'SW-01#'); assert.equal(p(['en', 'conf t']), 'SW-01(config)#');
});
test('full words, ranges and exits', () => {
  const p = lines => type(racked(), 'sw-01', ['enable', 'configure terminal', ...lines]);
  assert.equal(p(['vlan 10']).prompt, 'SW-01(config-vlan)#'); assert.equal(p(['interface gi0/3']).prompt, 'SW-01(config-if)#'); assert.equal(p(['interface range gi0/1-4']).prompt, 'SW-01(config-if-range)#');
  assert.equal(p(['int g0/3', 'exit']).prompt, 'SW-01(config)#'); assert.equal(p(['int g0/3', 'end']).prompt, 'SW-01#');
  const r = p(['interface range gi0/1-4', 'shutdown']); assert.deepEqual([1, 4, 5].map(n => r.state.ports['sw-01/' + n].enabled), [false, false, true]);
  assert.equal(type(r.state, 'sw-01', ['no shut'], r.session).state.ports['sw-01/1'].enabled, true);
});
test('trunk VLANs can be added and removed', () => {
  const list = lines => type(racked(), 'sw-01', ['enable', 'configure terminal', 'interface gi0/24', ...lines]).state.ports['sw-01/24'].allowedVlans;
  assert.deepEqual(list(['switchport trunk allowed vlan 10', 'switchport trunk allowed vlan add 20-22', 'switchport trunk allowed vlan remove 21']), [10, 20, 22]);
});
test('assigning a new VLAN creates it and says so', () => { const r = type(racked(), 'sw-01', ['enable', 'configure terminal', 'interface gi0/5', 'switchport access vlan 30']); assert.match(r.output, /Creating vlan 30/); assert.ok(Object.hasOwn(r.state.devices['sw-01'].vlans, 30)); });
test('mistakes explain themselves and change nothing', () => {
  const s = racked(), at = [...['enable', 'configure terminal', 'interface gi0/1']];
  for (const [before, line] of [[[], 'show vlan brief'], [['enable'], 'vlan 10'], [at, 'switchport access vlan 9999'], [at, 'switchport trunk allowed vlan all-of-them'], [at, 'interface gi0/25'], [at, 'show vlan brief'], [at, 'do reload'], [at, '<img src=x>'], [['enable', 'configure terminal'], 'vlan 0']]) {
    const r = type(s, 'sw-01', [...before, line]); assert.match(r.output, /^%/, line); assert.deepEqual(r.state, s, line);
  }
});
test('no power means no console', () => assert.match(type(E.setPower(racked(), 'sw-01', false), 'sw-01', ['enable']).output, /no power/));
