/* Company directory: users, groups, computers and organisational units, shared by every simulated machine.
   Pure functions that return a new state. Fictitious training accounts only. No DOM and no storage. */
(() => {
  'use strict';
  const DOMAIN = Object.freeze({dns: 'prempehtech.local', netbios: 'PREMPEHTECH'});
  // Default Domain Policy. minLength and lockout are numbers; a lockout of 0 means accounts never lock.
  const POLICY = Object.freeze({minLength: 7, complexity: true, lockout: 5}), policyOf = state => ({...POLICY, ...state.policy});
  class DirectoryError extends Error { constructor(code, message) { super(message); this.name = 'DirectoryError'; this.code = code; } }
  const fail = (code, message) => { throw new DirectoryError(code, message); };
  const copy = v => JSON.parse(JSON.stringify(v));
  // Keeps typed text out of saved state. This is a checksum for a game, not password security.
  const digest = (id, text) => { let a = 0x811c9dc5, b = 0x1000193; for (const c of `${id}\u0000${text}`) { a = Math.imul(a ^ c.codePointAt(0), 0x01000193) >>> 0; b = Math.imul(b ^ a, 0x85ebca6b) >>> 0; } return a.toString(16) + b.toString(16); };
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const get = (state, id) => Object.hasOwn(state.objects, id) ? state.objects[id] : fail('not-found', 'This object no longer exists.');
  const list = state => Object.values(state.objects);
  const children = (state, parent) => list(state).filter(o => o.parent === parent);
  const isContainer = o => ['domain', 'ou', 'container'].includes(o.type);
  const byLogon = (state, logon) => list(state).find(o => o.type === 'user' && same(o.logon, logon));
  const canonical = (state, id) => { const names = []; for (let o = get(state, id); o; o = o.parent && state.objects[o.parent]) names.unshift(o.name); return names.join('/'); };
  function distinguished(state, id) {
    const parts = []; for (let o = get(state, id); o.type !== 'domain'; o = state.objects[o.parent]) parts.push(`${o.type === 'ou' ? 'OU' : 'CN'}=${o.name}`);
    return [...parts, ...DOMAIN.dns.split('.').map(p => `DC=${p}`)].join(',');
  }
  const groupsOf = (state, id) => list(state).filter(o => o.type === 'group' && o.members.includes(id));

  function cleanName(text, what) {
    const name = String(text ?? '').trim(); if (!name) fail('missing-name', `Type a ${what}.`);
    if (name.length > 64 || /["\/\\[\]:;|=,+*?<>\u0000-\u001f]/.test(name)) fail('bad-name', `The ${what} is too long or contains characters that are not allowed.`); return name;
  }
  function parentOf(state, id) { const p = get(state, id); if (!isContainer(p)) fail('bad-parent', 'Choose a folder in the domain.'); return p; }
  function freeName(state, parent, name, except) { if (children(state, parent).some(o => o.id !== except && same(o.name, name))) fail('name-taken', `An object named ${name} already exists in this location.`); }
  function setPolicy(state, changes) {
    const p = {...policyOf(state), ...changes}; if (!Number.isInteger(p.minLength) || p.minLength < 1 || p.minLength > 14) fail('bad-policy', 'The minimum password length must be from 1 to 14 characters.');
    if (!Number.isInteger(p.lockout) || p.lockout < 0 || p.lockout > 999) fail('bad-policy', 'The account lockout threshold must be from 0 to 999 attempts.');
    const next = copy(state); next.policy = {minLength: p.minLength, complexity: Boolean(p.complexity), lockout: p.lockout}; return next;
  }
  function checkPassword(state, password, logon) {
    const rule = policyOf(state), p = String(password), kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length;
    if (p.length < rule.minLength || p.length > 128 || rule.complexity && (kinds < 3 || logon.length > 2 && p.toLowerCase().includes(logon.toLowerCase())))
      fail('weak-password', `The password does not meet the password policy requirements. Use at least ${rule.minLength} characters${rule.complexity ? ', with three of these: capital letters, small letters, numbers and symbols. It cannot contain the logon name' : ''}.`);
  }
  const add = (state, object) => { const next = copy(state), id = `o${next.nextId++}`; next.objects[id] = {id, description: '', ...object}; return {state: next, id}; };

  function addUser(state, parent, u) {
    parentOf(state, parent);
    const first = String(u.first ?? '').trim(), last = String(u.last ?? '').trim(), name = cleanName(u.name || `${first} ${last}`, 'full name'), logon = cleanName(u.logon, 'user logon name');
    if (/[\s@]/.test(logon) || logon.length > 20) fail('bad-logon', 'Use a logon name of up to 20 characters, without spaces or @.');
    freeName(state, parent, name); if (byLogon(state, logon)) fail('logon-taken', `The user logon name ${logon} is already in use. Choose another one.`);
    checkPassword(state, u.password, logon);
    const made = add(state, {type: 'user', parent, name, first, last, logon, enabled: !u.disabled, mustChange: Boolean(u.mustChange), locked: false, failures: 0, office: '', phone: '', email: '', title: '', department: '', company: '', manager: ''});
    made.state.objects[made.id].secret = digest(made.id, u.password);
    const everyone = list(made.state).find(o => o.type === 'group' && o.name === 'Domain Users'); if (everyone) everyone.members.push(made.id);
    return made;
  }
  function addOu(state, parent, name) { const p = parentOf(state, parent); if (p.type === 'container') fail('bad-parent', 'Organizational units can only be created in the domain or in another organizational unit.'); const n = cleanName(name, 'name'); freeName(state, parent, n); return add(state, {type: 'ou', parent, name: n}); }
  function addGroup(state, parent, name, scope = 'Global', kind = 'Security') {
    parentOf(state, parent); const n = cleanName(name, 'group name'); freeName(state, parent, n); if (list(state).some(o => o.type === 'group' && same(o.name, n))) fail('name-taken', `A group named ${n} already exists in the domain.`);
    if (!['Domain local', 'Global', 'Universal'].includes(scope) || !['Security', 'Distribution'].includes(kind)) fail('bad-group', 'Choose a valid group scope and type.');
    return add(state, {type: 'group', parent, name: n, scope, kind, members: []});
  }
  const EDITABLE = {user: ['first', 'last', 'name', 'description', 'office', 'phone', 'email', 'title', 'department', 'company', 'enabled', 'mustChange'], group: ['description'], ou: ['description'], computer: ['description']};
  function update(state, id, changes) {
    const o = get(state, id), allowed = EDITABLE[o.type] || [], next = copy(state), target = next.objects[id];
    for (const [k, v] of Object.entries(changes)) {
      if (!allowed.includes(k)) fail('read-only', `${k} cannot be changed.`);
      if (k === 'name') { target.name = cleanName(v, 'name'); freeName(state, o.parent, target.name, id); }
      else target[k] = ['enabled', 'mustChange'].includes(k) ? Boolean(v) : String(v).slice(0, 256);
    }
    if (o.builtin && changes.enabled === false && o.logon === 'Administrator') fail('protected', 'The training administrator cannot be disabled, because you would be locked out.');
    return next;
  }
  function setPassword(state, id, password, {mustChange = false, unlock = false} = {}) {
    const o = get(state, id); if (o.type !== 'user') fail('not-a-user', 'Only user accounts have passwords.'); checkPassword(state, password, o.logon);
    const next = copy(state), t = next.objects[id]; t.secret = digest(id, password); t.mustChange = Boolean(mustChange); if (unlock) { t.locked = false; t.failures = 0; } return next;
  }
  function unlock(state, id) { get(state, id); const next = copy(state); next.objects[id].locked = false; next.objects[id].failures = 0; return next; }
  function move(state, id, parent) {
    const o = get(state, id); parentOf(state, parent); if (o.builtin) fail('protected', `${o.name} is part of the domain and cannot be moved here.`);
    for (let p = parent; p; p = state.objects[p].parent) if (p === id) fail('bad-parent', 'A folder cannot be moved into itself.');
    freeName(state, parent, o.name, id); const next = copy(state); next.objects[id].parent = parent; return next;
  }
  function remove(state, id) {
    const o = get(state, id); if (o.builtin) fail('protected', `${o.name} is part of the domain and cannot be deleted.`); if (children(state, id).length) fail('not-empty', `${o.name} is not empty. Move or delete what is inside it first.`);
    const next = copy(state); delete next.objects[id]; for (const g of list(next)) if (g.type === 'group') g.members = g.members.filter(m => m !== id); return next;
  }
  function setMember(state, group, member, on) {
    const g = get(state, group), m = get(state, member); if (g.type !== 'group' || !['user', 'computer', 'group'].includes(m.type) || group === member) fail('bad-member', 'That object cannot be added to this group.');
    if (!on && g.name === 'Domain Users' && m.type === 'user') fail('primary-group', 'Domain Users is the primary group, so it cannot be removed.');
    if (!on && g.name === 'Domain Admins' && m.logon === 'Administrator') fail('protected', 'The training administrator has to stay in Domain Admins.');
    const next = copy(state), t = next.objects[group]; t.members = on ? [...new Set([...t.members, member])] : t.members.filter(x => x !== member); return next;
  }
  /** Sign in to a machine. Failed attempts count towards lockout, so the new state must always be kept. */
  function signIn(state, logon, password, role = 'workstation') {
    const text = String(logon).trim(), prefix = /^([^\\]*)\\(.*)$/.exec(text), suffix = /^([^@]*)@(.*)$/.exec(text), wrong = 'The user name or password is incorrect. Try again.';
    const domainOk = prefix ? same(prefix[1], DOMAIN.netbios) : suffix ? same(suffix[2], DOMAIN.dns) : true;
    const found = domainOk && byLogon(state, prefix ? prefix[2] : suffix ? suffix[1] : text), no = (s, code, message) => ({ok: false, state: s, code, message, user: null});
    if (!found) return no(state, 'bad-credentials', wrong);
    if (found.locked) return no(state, 'locked', 'The referenced account is currently locked out and may not be logged on to.');
    const next = copy(state), u = next.objects[found.id];
    if (u.secret !== digest(u.id, password)) { u.failures++; if (policyOf(state).lockout && u.failures >= policyOf(state).lockout && u.logon !== 'Administrator') u.locked = true; return no(next, 'bad-credentials', wrong); }
    u.failures = 0; if (!u.enabled) return no(next, 'disabled', 'Your account has been disabled. Please see your system administrator.');
    if (role === 'domain-controller' && !groupsOf(next, u.id).some(g => ['Domain Admins', 'Administrators'].includes(g.name))) return no(next, 'not-allowed', 'The sign-in method you’re trying to use isn’t allowed. For more info, contact your network administrator.');
    if (u.mustChange) return {ok: false, state: next, code: 'must-change', message: 'The user’s password must be changed before signing in.', user: copy(u)};
    return {ok: true, state: next, code: 'ok', message: '', user: copy(u)};
  }

  /** Everything a user's session carries: their own id and every security group they are in, directly or through another group. */
  function tokenOf(state, id) {
    const groups = new Set(), todo = [id]; while (todo.length) for (const g of groupsOf(state, todo.pop())) if (g.kind === 'Security' && !groups.has(g.id)) { groups.add(g.id); todo.push(g.id); }
    return {id, groups: [...groups], admin: [...groups].some(g => state.objects[g].name === 'Administrators')};
  }
  const matches = (id, password, secret) => digest(id, password) === secret;
  const TRAINING = Object.freeze({admin: {logon: 'Administrator', password: 'Training-Lab1'}, staff: {logon: 'mokafor', password: 'Welcome-Lab1'}});
  function create() {
    let state = {version: 1, nextId: 1, objects: {}}; const put = (o) => { const r = add(state, o); state = r.state; return r.id; };
    const root = put({type: 'domain', parent: null, name: DOMAIN.dns, builtin: true}), box = (name, description) => put({type: 'container', parent: root, name, description, builtin: true});
    const builtin = box('Builtin', ''), computers = box('Computers', 'Default container for upgraded computer accounts');
    const dcs = put({type: 'ou', parent: root, name: 'Domain Controllers', description: 'Default container for domain controllers', builtin: true}), users = box('Users', 'Default container for upgraded user accounts');
    const group = (parent, name, description, scope = 'Global', built = true) => put({type: 'group', parent, name, description, scope, kind: 'Security', members: [], ...(built ? {builtin: true} : {})});
    const admins = group(builtin, 'Administrators', 'Administrators have complete and unrestricted access to the computer/domain', 'Builtin local'); group(builtin, 'Users', 'Users are prevented from making accidental or intentional system-wide changes', 'Builtin local');
    group(builtin, 'Remote Desktop Users', 'Members in this group are granted the right to logon remotely', 'Builtin local');
    const domainAdmins = group(users, 'Domain Admins', 'Designated administrators of the domain'); const domainUsers = group(users, 'Domain Users', 'All domain users'); group(users, 'Domain Computers', 'All workstations and servers joined to the domain');
    put({type: 'computer', parent: dcs, name: 'DC-01', os: 'Windows Server', role: 'Domain controller', description: '', builtin: true});
    const ou = (parent, name) => put({type: 'ou', parent, name}), company = ou(root, 'Headquarters'), hr = ou(company, 'Human Resources'), it = ou(company, 'IT'), stations = ou(company, 'Workstations'), servers = ou(company, 'Servers');
    for (const name of ['ADMIN', 'IT-MGR', 'NOC-01', 'NOC-02', 'HR-01', 'HR-02', 'HR-03', 'FRONT', 'TECH-01']) put({type: 'computer', parent: stations, name, os: 'Windows', role: 'Workstation or server'});
    put({type: 'computer', parent: servers, name: 'FS-01', os: 'Windows Server', role: 'Workstation or server'}); put({type: 'computer', parent: servers, name: 'VMH-01', os: 'Windows Server', role: 'Workstation or server'}); void computers;
    const hrStaff = group(hr, 'HR-Staff', 'Access to Human Resources files', 'Global', false); group(it, 'IT-Support', 'Service desk technicians', 'Global', false);
    const person = (parent, first, last, logon, password, extra = {}) => { const r = addUser(state, parent, {first, last, logon, password}); state = r.state; Object.assign(state.objects[r.id], extra); return r.id; };
    const admin = person(users, 'Administrator', '', TRAINING.admin.logon, TRAINING.admin.password, {name: 'Administrator', first: '', description: 'Built-in account for administering the domain', builtin: true});
    const mary = person(hr, 'Mary', 'Okafor', TRAINING.staff.logon, TRAINING.staff.password, {title: 'HR Coordinator', department: 'Human Resources', company: 'PrempehTech', office: 'HR-01'});
    person(hr, 'Daniel', 'Reyes', 'dreyes', 'Welcome-Lab2', {title: 'Payroll Specialist', department: 'Human Resources', company: 'PrempehTech', office: 'HR-02'}); person(it, 'Priya', 'Nair', 'pnair', 'Welcome-Lab3', {title: 'Systems Administrator', department: 'IT', company: 'PrempehTech'});
    state = setMember(state, domainAdmins, admin, true); state = setMember(state, admins, domainAdmins, true); state = setMember(state, hrStaff, mary, true); void domainUsers;
    return expand(state);
  }
  // Append accounts last to preserve object IDs and ACL references in existing labs.
  function expand(state) {
    if (state.campusVersion) return state;
    let next = copy(state);
    const stations = list(next).find(o => o.type === 'ou' && o.name === 'Workstations') ?? list(next).find(o => o.type === 'domain');
    for (const name of ['FIN-01','SALES-01','OTT-01']) {
      if (!list(next).some(o => o.type === 'computer' && o.name === name))
        next = add(next, {type:'computer', parent:stations.id, name, os:'Windows', role:'Workstation'}).state;
    }
    next.campusVersion = 1;
    return next;
  }
  /** True when saved data can be used as it is. Anything else should be replaced with create(). */
  function valid(state) {
    if (state?.version !== 1 || !Number.isInteger(state.nextId) || typeof state.objects !== 'object' || !state.objects) return false;
    const all = Object.entries(state.objects); return all.length > 0 && all.length < 2000 && all.filter(([, o]) => o?.type === 'domain').length === 1 && all.every(([id, o]) => o && o.id === id && typeof o.name === 'string' &&
      (o.type === 'domain' ? o.parent === null : Object.hasOwn(state.objects, o.parent) && isContainer(state.objects[o.parent])) && (o.type !== 'group' || (Array.isArray(o.members) && o.members.every(m => Object.hasOwn(state.objects, m)))) && (o.type !== 'user' || (typeof o.logon === 'string' && typeof o.secret === 'string')));
  }
  const api = Object.freeze({DOMAIN, TRAINING, DirectoryError, create, expand, valid, get, list, children, isContainer, byLogon, canonical, distinguished, groupsOf, addUser, addOu, addGroup, update, setPassword, unlock, move, remove, setMember, signIn, policyOf, setPolicy, tokenOf, matches});
  if (typeof module === 'object' && module.exports) module.exports = api; else window.PrempehDirectory = api;
})();
