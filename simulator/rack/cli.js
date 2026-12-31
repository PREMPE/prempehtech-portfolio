/* Switch command line for the rack exercise. A small subset of the commands used on common managed switches.
   run(state, session, line) returns {state, session, output, prompt}. No DOM and no storage. */
(() => {
  'use strict';
  const E = typeof module === 'object' && module.exports ? require('./engine.js') : window.PrempehRackEngine;
  const PORTS = E.MODELS['switch-24'].ports.map(p => p.n);
  const HELP = {
    user: ['enable', 'exit'],
    exec: ['show vlan brief', 'show interfaces status', 'show interfaces trunk', 'show running-config', 'configure terminal', 'disable', 'exit'],
    config: ['vlan <1-4094>', 'interface gi0/<1-24>', 'interface range gi0/<first>-<last>', 'do <show command>', 'exit', 'end'],
    vlan: ['name <text>', 'exit', 'end'],
    port: ['switchport mode access', 'switchport mode trunk', 'switchport access vlan <id>', 'switchport trunk allowed vlan <ids>', 'switchport trunk allowed vlan add <ids>',
      'switchport trunk allowed vlan remove <ids>', 'switchport trunk native vlan <id>', 'shutdown', 'no shutdown', 'do <show command>', 'exit', 'end']
  };
  const open = device => ({device, mode: 'user', vlan: null, ports: []});
  function prompt(state, session) {
    const name = state.devices[session.device].name;
    return name + {user: '>', exec: '#', config: '(config)#', vlan: '(config-vlan)#', port: session.ports.length > 1 ? '(config-if-range)#' : '(config-if)#'}[session.mode];
  }
  /** "10,20,30-32" to numbers, or null when any part is not a VLAN. */
  function vlanList(text) {
    const out = [];
    for (const part of String(text || '').split(',')) {
      const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part); if (!m) return null;
      const first = Number(m[1]), last = Number(m[2] ?? m[1]); if (first < 1 || last > 4094 || last < first) return null;
      for (let v = first; v <= last; v++) out.push(v);
    }
    return out;
  }
  const compact = list => { const out = []; for (let i = 0; i < list.length; i++) { let j = i; while (list[j + 1] === list[j] + 1) j++; out.push(j > i ? `${list[i]}-${list[j]}` : `${list[i]}`); i = j; } return out.join(',') || 'none'; };
  const pad = (rows, widths) => rows.map(r => r.map((c, i) => i === r.length - 1 ? String(c) : String(c).padEnd(widths[i])).join(' ')).join('\n');

  function show(state, id, what) {
    const d = state.devices[id], port = n => state.ports[`${id}/${n}`], up = n => E.linkUp(state, `${id}/${n}`);
    if (what === 'vlan') return pad([['VLAN', 'Name', 'Status', 'Ports'], ...Object.keys(d.vlans).map(Number).sort((a, b) => a - b).map(v =>
      [v, d.vlans[v] || `VLAN${String(v).padStart(4, '0')}`, 'active', PORTS.filter(n => port(n).mode === 'access' && port(n).accessVlan === v).map(n => `Gi0/${n}`).join(', ')])], [4, 16, 8]);
    if (what === 'status') return pad([['Port', 'Status', 'Vlan'], ...PORTS.map(n => [`Gi0/${n}`, !port(n).enabled ? 'disabled' : up(n) ? 'connected' : 'notconnect', port(n).mode === 'trunk' ? 'trunk' : port(n).accessVlan])], [8, 12]);
    if (what === 'trunk') {
      const trunks = PORTS.filter(n => port(n).mode === 'trunk' && up(n)); // Like a real switch, a trunk without a link is not listed.
      return trunks.length ? pad([['Port', 'Native', 'Vlans allowed', 'Allowed and active'], ...trunks.map(n => [`Gi0/${n}`, port(n).nativeVlan, compact(port(n).allowedVlans), compact(port(n).allowedVlans.filter(v => Object.hasOwn(d.vlans, v)))])], [8, 7, 16]) : 'No active trunk ports.';
    }
    const lines = [`hostname ${d.name}`];
    for (const v of Object.keys(d.vlans).map(Number).filter(v => v !== 1)) { lines.push('!', `vlan ${v}`); if (d.vlans[v]) lines.push(` name ${d.vlans[v]}`); }
    for (const n of PORTS) {
      const p = port(n); lines.push('!', `interface Gi0/${n}`);
      if (p.accessVlan !== 1) lines.push(` switchport access vlan ${p.accessVlan}`);
      if (p.mode === 'trunk') { if (p.nativeVlan !== 1) lines.push(` switchport trunk native vlan ${p.nativeVlan}`); lines.push(` switchport trunk allowed vlan ${compact(p.allowedVlans)}`); }
      lines.push(` switchport mode ${p.mode}`); if (!p.enabled) lines.push(' shutdown');
    }
    return lines.join('\n');
  }

  function run(state, session, line) {
    let next = state, s = {...session, ports: [...session.ports]}, output = '';
    const raw = String(line).trim().slice(0, 200), id = s.device, done = () => ({state: next, session: s, output, prompt: prompt(next, s)});
    if (!raw) return done();
    if (!state.devices[id].power) { output = `${state.devices[id].name} has no power, so the console does not respond.`; return done(); }
    let words = raw.split(/\s+/);
    // Words may be shortened, as on a real switch: "sh vl br" is "show vlan brief". The first word needs at least two letters.
    const is = (...full) => words.length >= full.length && full.every((w, i) => { const t = words[i].toLowerCase(); return w === t || ((i > 0 || t.length >= 2) && w.startsWith(t)); });
    const only = (...full) => words.length === full.length && is(...full);
    const move = (mode, extra = {}) => { s = {...s, mode, vlan: null, ports: [], ...extra}; };
    const setPorts = change => { for (const n of s.ports) next = E.setPort(next, `${id}/${n}`, typeof change === 'function' ? change(next.ports[`${id}/${n}`]) : change); };
    const configuring = ['config', 'vlan', 'port'].includes(s.mode);

    if (raw === '?' || only('help')) { output = HELP[s.mode].join('\n'); return done(); }
    if (configuring && words[0].toLowerCase() === 'do') { words = words.slice(1); if (!is('show')) { output = '% Only show commands work after "do" here.'; return done(); } }
    else if (configuring && is('show')) { output = '% Type "do" first here, such as: do show vlan brief'; return done(); }
    if (is('show')) {
      if (s.mode === 'user') output = '% Type "enable" first.';
      else if (only('show', 'vlan') || only('show', 'vlan', 'brief')) output = show(next, id, 'vlan');
      else if (only('show', 'interfaces', 'status')) output = show(next, id, 'status');
      else if (only('show', 'interfaces', 'trunk')) output = show(next, id, 'trunk');
      else if (only('show', 'running-config')) output = show(next, id, 'config');
      else output = '% Unknown show command. Type ? for a list.';
      return done();
    }
    if (s.mode === 'user') { if (only('enable')) move('exec'); else if (!only('exit')) output = '% Unknown command. Type ? for a list.'; return done(); }
    if (s.mode === 'exec') {
      if (only('configure', 'terminal')) move('config'); else if (only('disable') || only('exit')) move('user'); else output = '% Unknown command. Type ? for a list.';
      return done();
    }
    if (only('end')) { move('exec'); return done(); }
    if (only('exit')) { move(s.mode === 'config' ? 'exec' : 'config'); return done(); }
    // From inside a VLAN or port, "vlan" and "interface" jump straight to the next one.
    if (words.length === 2 && is('vlan')) {
      const list = vlanList(words[1]); if (!list || list.length !== 1) { output = '% Use one VLAN from 1 to 4094.'; return done(); }
      if (!Object.hasOwn(next.devices[id].vlans, list[0])) next = E.addVlan(next, id, list[0]);
      move('vlan', {vlan: list[0]}); return done();
    }
    if (is('interface')) {
      const rest = words.slice(1), range = rest[0]?.toLowerCase() === 'range'; if (range) rest.shift();
      const m = /^(?:gi|gig|gigabitethernet|g)0\/(\d{1,2})(?:-(?:(?:gi|g)0\/)?(\d{1,2}))?$/i.exec(rest.join('')), a = Number(m?.[1]), b = Number(m?.[2] ?? m?.[1]);
      if (!m || (m[2] && !range) || !PORTS.includes(a) || !PORTS.includes(b) || b < a) output = '% Use a port from gi0/1 to gi0/24, such as: interface gi0/24';
      else move('port', {ports: PORTS.filter(n => n >= a && n <= b)});
      return done();
    }
    if (s.mode === 'vlan' && is('name') && words.length === 2) {
      if (s.vlan === 1) output = '% The default VLAN cannot be renamed.'; else next = E.addVlan(next, id, s.vlan, words[1]);
      return done();
    }
    if (s.mode === 'port') {
      const last = words.at(-1), list = vlanList(last), bad = '% Use VLANs from 1 to 4094, such as 10 or 10,20.';
      if (only('shutdown')) { setPorts({enabled: false}); return done(); }
      if (words.length === 2 && words[0].toLowerCase() === 'no' && 'shutdown'.startsWith(words[1].toLowerCase()) && words[1].length > 1) { setPorts({enabled: true}); return done(); }
      if (only('switchport', 'mode', 'access')) { setPorts({mode: 'access'}); return done(); }
      if (only('switchport', 'mode', 'trunk')) { setPorts({mode: 'trunk'}); return done(); }
      if (words.length === 4 && is('switchport', 'access', 'vlan')) {
        if (!list || list.length !== 1) { output = bad; return done(); }
        if (!Object.hasOwn(next.devices[id].vlans, list[0])) { next = E.addVlan(next, id, list[0]); output = `% Access VLAN does not exist. Creating vlan ${list[0]}`; }
        setPorts({accessVlan: list[0]}); return done();
      }
      if (words.length === 5 && is('switchport', 'trunk', 'native', 'vlan')) { if (!list || list.length !== 1) output = bad; else setPorts({nativeVlan: list[0]}); return done(); }
      if (is('switchport', 'trunk', 'allowed', 'vlan') && (words.length === 5 || words.length === 6)) {
        const how = words.length === 6 ? words[4].toLowerCase() : 'set';
        if (!list || !['set', 'add', 'remove'].includes(how)) output = bad;
        else setPorts(p => ({allowedVlans: how === 'set' ? list : how === 'add' ? [...p.allowedVlans, ...list] : p.allowedVlans.filter(v => !list.includes(v))}));
        return done();
      }
    }
    output = '% Unknown command. Type ? for a list.'; return done();
  }
  const api = Object.freeze({open, prompt, run});
  if (typeof module === 'object' && module.exports) module.exports = api; else window.PrempehRackCli = api;
})();
