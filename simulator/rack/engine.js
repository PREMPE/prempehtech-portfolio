/* Rack exercise engine: devices, ports, cables and VLANs. No DOM, no storage, no network.
   Every action returns a new state and leaves the old one untouched, so undo is keeping the previous state.
   Practice only. Never put ranked or prize scenarios here: this file is public and runs in the player's browser. */
(() => {
  'use strict';

  // Port positions are millimetres from the top-left of a real 1U faceplate, for placing hit areas and cable ends on artwork.
  const FACE = Object.freeze({width: 482.6, height: 44.45});
  const switchPorts = Array.from({length: 24}, (_, i) => {
    const column = Math.floor(i / 2);
    return {n: i + 1, x: +(103.3 + column * 14.6 + Math.floor(column / 6) * 6).toFixed(1), y: i % 2 ? 30 : 14.4};
  });
  const MODELS = {
    'switch-24': {kind: 'switch', units: 1, face: FACE, ports: switchPorts},
    host: {kind: 'host', units: 0, ports: [{n: 1}]}
  };

  class RackError extends Error { constructor(code, message) { super(message); this.name = 'RackError'; this.code = code; } }
  const fail = (code, message) => { throw new RackError(code, message); };
  const copy = value => JSON.parse(JSON.stringify(value));
  const split = id => { const at = id.lastIndexOf('/'); return {device: id.slice(0, at), n: Number(id.slice(at + 1))}; };
  const isSwitch = (state, id) => MODELS[state.devices[id].model].kind === 'switch';
  const label = (state, id) => { const p = split(id), d = state.devices[p.device]; return isSwitch(state, p.device) ? `${d.name} port ${p.n}` : d.name; };
  const cableAt = (state, id) => state.cables.find(c => c.a === id || c.b === id);
  const peer = (state, id) => { const c = cableAt(state, id); return c ? (c.a === id ? c.b : c.a) : null; };
  const vlanId = v => Number.isInteger(v) && v >= 1 && v <= 4094;

  function needPort(state, id) {
    const {device, n} = split(String(id)), d = Object.hasOwn(state.devices, device) && state.devices[device];
    if (!d || !MODELS[d.model].ports.some(p => p.n === n)) fail('unknown-port', `There is no port ${id}.`);
  }
  function needSwitch(state, id) { if (!Object.hasOwn(state.devices, id) || !isSwitch(state, id)) fail('not-a-switch', `${id} is not a switch.`); }

  /* ---------- actions ---------- */
  function mount(state, id, unit) {
    needSwitch(state, id);
    if (!Number.isInteger(unit) || unit < 1 || unit > state.rack.units) fail('bad-unit', `Choose a rack unit from 1 to ${state.rack.units}.`);
    const other = Object.entries(state.devices).find(([key, d]) => key !== id && d.unit === unit);
    if (other) fail('unit-occupied', `Rack unit ${unit} already holds ${other[1].name}.`);
    const next = copy(state); next.devices[id].unit = unit; return next;
  }
  function unmount(state, id) {
    needSwitch(state, id);
    if (state.cables.some(c => split(c.a).device === id || split(c.b).device === id)) fail('still-cabled', `Unplug ${state.devices[id].name} before removing it.`);
    const next = copy(state); next.devices[id].unit = null; return next;
  }
  function setPower(state, id, on) { needSwitch(state, id); const next = copy(state); next.devices[id].power = Boolean(on); return next; }
  function connect(state, a, b) {
    needPort(state, a); needPort(state, b);
    if (split(a).device === split(b).device) fail('same-device', 'Connect ports on two different devices.');
    for (const id of [a, b]) {
      const {device} = split(id);
      if (cableAt(state, id)) fail('port-occupied', `${label(state, id)} already has a cable.`);
      if (isSwitch(state, device) && state.devices[device].unit === null) fail('not-mounted', `Mount ${state.devices[device].name} before cabling it.`);
    }
    const next = copy(state); next.cables.push({id: `cable-${next.nextCable++}`, a, b}); return next;
  }
  function disconnect(state, port) { needPort(state, port); const c = cableAt(state, port); if (!c) return state; const next = copy(state); next.cables = next.cables.filter(x => x.id !== c.id); return next; }
  function addVlan(state, id, vlan, name = '') { needSwitch(state, id); if (!vlanId(vlan)) fail('bad-vlan', 'Use a VLAN from 1 to 4094.'); const next = copy(state); next.devices[id].vlans[vlan] = String(name).slice(0, 32); return next; }
  function setPort(state, id, change) {
    needPort(state, id); needSwitch(state, split(id).device);
    const next = copy(state), port = next.ports[id];
    for (const [key, value] of Object.entries(change)) {
      if (key === 'enabled') port.enabled = Boolean(value);
      else if (key === 'mode' && ['access', 'trunk'].includes(value)) port.mode = value;
      else if ((key === 'accessVlan' || key === 'nativeVlan') && vlanId(value)) port[key] = value;
      else if (key === 'allowedVlans' && Array.isArray(value) && value.every(vlanId)) port.allowedVlans = [...new Set(value)].sort((x, y) => x - y);
      else fail('bad-setting', `Cannot set ${key} to ${JSON.stringify(value)}.`);
    }
    return next;
  }

  /* ---------- forwarding ---------- */
  const stop = (code, port, message) => ({stop: {code, port, message}});
  /** Link light: both ends enabled, on powered computers and on powered and mounted devices. It says nothing about VLANs, as on real equipment. */
  function linkUp(state, id) {
    const other = peer(state, id); if (!other) return false;
    return [id, other].every(p => { const {device} = split(p), d = state.devices[device]; return !isSwitch(state, device) ? d.power !== false : (d.power && d.unit !== null && state.ports[p].enabled); });
  }
  /** Move one frame across one cable. `vlan` is the VLAN inside the sending switch, or null when a host sends. */
  function hop(state, out, vlan) {
    const from = split(out), to = peer(state, out), name = p => label(state, p); let tag = null;
    if (isSwitch(state, from.device)) {
      const p = state.ports[out];
      if (!p.enabled) return stop('port-disabled', out, `${name(out)} is shut down.`);
      if (p.mode === 'access') { if (p.accessVlan !== vlan) return stop('wrong-access-vlan', out, `${name(out)} is in VLAN ${p.accessVlan}. This traffic is in VLAN ${vlan}.`); }
      else { if (!p.allowedVlans.includes(vlan)) return stop('vlan-not-allowed', out, `The trunk on ${name(out)} does not allow VLAN ${vlan}.`); tag = vlan === p.nativeVlan ? null : vlan; }
    }
    const step = {cable: cableAt(state, out).id, from: out, to, tag}, {device} = split(to);
    const d = state.devices[device], p = state.ports[to], halt = (code, message) => ({step, ...stop(code, to, message)});
    if (!isSwitch(state, device)) return d.power === false ? halt('no-power', `${d.name} has no power.`) : {step, device, vlan};
    if (!d.power) return halt('no-power', `${d.name} has no power.`);
    if (!p.enabled) return halt('port-disabled', `${name(to)} is shut down.`);
    let inside;
    if (p.mode === 'access') { if (tag !== null) return halt('tag-on-access-port', `${name(to)} is an access port, but the traffic arrived tagged for VLAN ${tag}.`); inside = p.accessVlan; }
    else { inside = tag ?? p.nativeVlan; if (!p.allowedVlans.includes(inside)) return halt('vlan-not-allowed', `The trunk on ${name(to)} does not allow VLAN ${inside}.`); }
    if (!Object.hasOwn(d.vlans, inside)) return halt('vlan-missing', `VLAN ${inside} has not been created on ${d.name}.`);
    return {step, device, vlan: inside};
  }
  const cabled = (state, device) => state.cables.flatMap(c => [c.a, c.b]).filter(p => split(p).device === device);
  /** Send test traffic between two hosts. Returns the cables it crossed, and where and why it stopped. */
  function send(state, from, to) {
    for (const id of [from, to]) if (!Object.hasOwn(state.devices, id) || isSwitch(state, id)) fail('not-a-host', `${id} is not a computer.`);
    if (!peer(state, `${to}/1`)) return {ok: false, path: [], ...stop('unplugged', `${to}/1`, `${state.devices[to].name} has no cable.`)};
    const {vlan, ...result} = trace(state, from, to); return result;
  }
  /** Which VLAN a computer's traffic is in when it arrives at a switch, or where and why it stopped. */
  function reach(state, host, id) {
    if (!Object.hasOwn(state.devices, host) || isSwitch(state, host)) fail('not-a-host', `${host} is not a computer.`); needSwitch(state, id);
    return trace(state, host, id);
  }
  function trace(state, from, to) {
    const halt = (code, message) => ({ok: false, path: [], ...stop(code, `${from}/1`, message)}), name = state.devices[from].name;
    if (state.devices[from].power === false) return halt('no-power', `${name} has no power.`);
    if (!peer(state, `${from}/1`)) return halt('unplugged', `${name} has no cable.`);
    const queue = [{device: from, vlan: null, path: []}], seen = new Set(), order = physicalRoute(state, from, to);
    let best = null;
    while (queue.length) {
      const at = queue.shift();
      for (const out of cabled(state, at.device)) {
        if (at.path.at(-1)?.to === out) continue;
        const r = hop(state, out, at.vlan), path = r.step ? [...at.path, r.step] : at.path;
        if (r.stop) { // Explain the failure furthest along the direct route, not one on an unrelated port.
          const rank = order.indexOf(r.stop.port); if (rank >= 0 && (!best || rank > best.rank)) best = {rank, path, stop: r.stop}; continue;
        }
        if (r.device === to) return {ok: true, path, stop: null, vlan: r.vlan};
        const key = `${r.device}|${r.vlan}`; if (!isSwitch(state, r.device) || seen.has(key)) continue;
        seen.add(key); queue.push({device: r.device, vlan: r.vlan, path});
      }
    }
    if (best) return {ok: false, path: best.path, stop: best.stop};
    return {ok: false, path: [], ...stop('no-route', `${from}/1`, `No cable route joins ${state.devices[from].name} to ${state.devices[to].name}.`)};
  }
  /** Port ids along the shortest cabled route, ignoring settings. Empty when the two are not joined by cable. */
  function physicalRoute(state, from, to) {
    const queue = [{device: from, ports: []}], seen = new Set([from]);
    while (queue.length) {
      const at = queue.shift();
      for (const out of cabled(state, at.device)) {
        const far = peer(state, out), {device} = split(far); if (seen.has(device)) continue;
        const ports = [...at.ports, out, far]; if (device === to) return ports;
        seen.add(device); if (isSwitch(state, device)) queue.push({device, ports});
      }
    }
    return [];
  }

  /* ---------- first exercise ---------- */
  function createState() {
    const device = name => ({model: 'switch-24', name, unit: null, power: true, vlans: {1: 'default'}});
    const host = (name, ip) => ({model: 'host', name, ip});
    const state = {version: 1, exercise: 'two-switch-trunk', rack: {units: 12}, devices: {
      'sw-01': device('SW-01'), 'sw-02': device('SW-02'),
      'staff-a': host('Staff PC A', '10.20.10.11'), 'staff-b': host('Staff PC B', '10.20.10.12'),
      'guest-a': host('Guest PC A', '10.20.20.11'), 'guest-b': host('Guest PC B', '10.20.20.12')
    }, ports: {}, cables: [], nextCable: 1};
    for (const id of ['sw-01', 'sw-02']) for (const p of switchPorts) state.ports[`${id}/${p.n}`] = {enabled: true, mode: 'access', accessVlan: 1, nativeVlan: 1, allowedVlans: [1]};
    return state;
  }
  /** Checks behaviour, not a list of expected values, so any working design passes. */
  function check(state) {
    const uplinks = state.cables.filter(c => [c.a, c.b].every(p => isSwitch(state, split(p).device)));
    const pair = (a, b) => { const there = send(state, a, b), back = send(state, b, a); return {done: there.ok && back.ok, result: there.ok ? back : there}; };
    const staff = pair('staff-a', 'staff-b'), guest = pair('guest-a', 'guest-b');
    const leaks = ['staff-a', 'staff-b'].flatMap(s => ['guest-a', 'guest-b'].flatMap(g => [send(state, s, g), send(state, g, s)])).find(r => r.ok);
    const goals = [
      {id: 'mounted', title: 'Mount both switches', done: ['sw-01', 'sw-02'].every(id => state.devices[id].unit !== null)},
      {id: 'uplink', title: 'Connect the switches with one trunk cable', done: uplinks.length === 1 && linkUp(state, uplinks[0].a) && [uplinks[0].a, uplinks[0].b].every(p => state.ports[p].mode === 'trunk')},
      {id: 'staff', title: 'Staff computers can reach each other', ...staff},
      {id: 'guest', title: 'Guest computers can reach each other', ...guest},
      // Separation only counts once both networks work. An unplugged network is not a separated one.
      {id: 'separate', title: 'Staff and guests stay separate', done: staff.done && guest.done && !leaks, ...(leaks ? {result: leaks} : {})}
    ];
    return {solved: goals.every(g => g.done), goals};
  }

  const api = Object.freeze({MODELS, RackError, createState, mount, unmount, setPower, connect, disconnect, addVlan, setPort, linkUp, send, reach, check});
  if (typeof module === 'object' && module.exports) module.exports = api; else window.PrempehRackEngine = api;
})();
