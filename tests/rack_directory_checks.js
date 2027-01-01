'use strict';
const assert = require('node:assert/strict'), test = require('node:test'), D = require('../simulator/rack/directory.js');
const named = (s, name, type) => D.list(s).find(o => o.name === name && (!type || o.type === type)).id, throws = (f, code) => assert.throws(f, e => e.code === code, code);
const base = D.create(), hr = named(base, 'Human Resources'), it = named(base, 'IT', 'ou'), person = {first: 'Ada', last: 'Mensah', logon: 'amensah', password: 'Harbour-77'};
const withAda = extra => D.addUser(base, hr, {...person, ...extra});

test('the starting directory is valid and stores no readable passwords', () => { assert.ok(D.valid(base)); const text = JSON.stringify(base); for (const t of Object.values(D.TRAINING)) assert.ok(!text.includes(t.password)); });
test('a new user can sign in on a workstation in every name format', () => { const {state} = withAda(); for (const n of ['amensah', 'PREMPEHTECH\\amensah', 'AMENSAH@prempehtech.local']) assert.equal(D.signIn(state, n, person.password).ok, true, n); assert.equal(D.signIn(state, 'OTHER\\amensah', person.password).code, 'bad-credentials'); });
test('only administrators can sign in to the domain controller', () => {
  const {state, id} = withAda(), at = s => D.signIn(s, 'amensah', person.password, 'domain-controller').code; assert.equal(at(state), 'not-allowed'); assert.equal(at(D.setMember(state, named(state, 'Domain Admins'), id, true)), 'ok');
  assert.equal(D.signIn(base, D.TRAINING.admin.logon, D.TRAINING.admin.password, 'domain-controller').ok, true);
});
test('disabled, expired and locked accounts are refused', () => {
  const {state, id} = withAda(); assert.equal(D.signIn(D.update(state, id, {enabled: false}), 'amensah', person.password).code, 'disabled'); assert.equal(D.signIn(withAda({mustChange: true}).state, 'amensah', person.password).code, 'must-change');
  let s = state; for (let i = 0; i < 5; i++) s = D.signIn(s, 'amensah', 'nope').state; assert.equal(D.signIn(s, 'amensah', person.password).code, 'locked'); assert.equal(D.signIn(D.unlock(s, id), 'amensah', person.password).ok, true);
});
test('a password reset replaces the old password', () => { const {state, id} = withAda(), s = D.setPassword(state, id, 'Lantern-88'); assert.equal(D.signIn(s, 'amensah', person.password).ok, false); assert.equal(D.signIn(s, 'amensah', 'Lantern-88').ok, true); });
test('weak passwords and duplicate names are refused', () => { throws(() => withAda({password: 'short1A'.slice(0, 6)}), 'weak-password'); throws(() => withAda({password: 'alllowercase'}), 'weak-password'); throws(() => withAda({password: 'Amensah-2027'}), 'weak-password'); throws(() => D.addUser(withAda().state, it, person), 'logon-taken'); throws(() => withAda({logon: 'a b'}), 'bad-logon'); throws(() => D.addOu(base, named(base, 'Headquarters'), 'it'), 'name-taken'); });
test('moving and deleting keep the directory consistent', () => {
  const {state, id} = withAda(), moved = D.move(state, id, it); assert.equal(D.canonical(moved, id), 'prempehtech.local/Headquarters/IT/Ada Mensah'); assert.equal(D.distinguished(moved, id), 'CN=Ada Mensah,OU=IT,OU=Headquarters,DC=prempehtech,DC=local');
  const s = D.remove(D.setMember(moved, named(moved, 'IT-Support'), id, true), id); assert.ok(D.valid(s)); throws(() => D.remove(base, hr), 'not-empty'); throws(() => D.remove(base, named(base, 'Domain Admins')), 'protected'); throws(() => D.move(base, named(base, 'Headquarters'), hr), 'bad-parent');
});
test('the training administrator cannot be locked out of the lab', () => { const a = D.byLogon(base, 'Administrator').id; throws(() => D.update(base, a, {enabled: false}), 'protected'); throws(() => D.setMember(base, named(base, 'Domain Admins'), a, false), 'protected'); throws(() => D.remove(base, a), 'protected'); });
test('damaged saved data is rejected', () => { for (const bad of [null, {}, {version: 1, nextId: 1, objects: {}}]) assert.equal(D.valid(bad), false); const s = structuredClone(base); s.objects[hr].parent = 'gone'; assert.equal(D.valid(s), false); });

test('campus upgrade preserves existing users and never recreates deliberately removed accounts', () => {
  const {state, id} = withAda();
  delete state.campusVersion;
  const names = ['FIN-01', 'SALES-01', 'OTT-01'];
  for (const name of names) delete state.objects[named(state, name, 'computer')];
  const expanded = D.expand(state);
  assert.ok(D.valid(expanded));
  assert.deepEqual(expanded.objects[id], state.objects[id]);
  for (const name of names) assert.ok(named(expanded, name, 'computer'));
  delete expanded.objects[named(expanded, 'OTT-01', 'computer')];
  assert.equal(D.list(D.expand(expanded)).some(o => o.name === 'OTT-01'), false);
});
