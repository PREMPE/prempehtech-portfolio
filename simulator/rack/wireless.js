/* The simulated Wi-Fi: access points, network names, channels, signal and the devices that join.
   Pure functions that take the systems state and return a new one. Nothing here uses a real radio.
   `net` is the snapshot from the building and is only ever read. This file uses:
     wireless: {locations: {'AP-01': room}}   where each access point is mounted
     hosts, devices, ports, cables            the access point's own cable, as for any computer
   Without `wireless`, both access points count as mounted, powered and connected to a trunk port. */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : window.PrempehRackEngine, D = node ? require('./directory.js') : window.PrempehDirectory, G = node ? require('./gateway.js') : window.PrempehGateway, S = node ? require('./systems.js') : window.PrempehSystems;
  const fail = (code, message) => { throw new G.SystemError(code, message); }, copy = v => JSON.parse(JSON.stringify(v)), own = (o, k) => Object.hasOwn(o, k);

  /* ---------- fixed facts ---------- */
  // Two rows of three rooms with a corridor between them, as on the floor plan. Rooms are 10 m wide.
  // `up` is the floor above the ground, and `site` is another building, which no signal reaches.
  const ROOMS = Object.freeze({office: {name: 'IT manager', at: [0, 0]}, room: {name: 'Server room', at: [1, 0]}, noc: {name: 'Network operations', at: [2, 0]}, hr: {name: 'Human resources', at: [0, 1]}, lobby: {name: 'Reception', at: [1, 1]}, support: {name: 'IT workshop', at: [2, 1]},
    finance: {name: 'Finance', at: [0, 0], up: 1}, sales: {name: 'Sales & support', at: [2, 0], up: 1}, branch: {name: 'Ottawa branch', at: [0, 0], site: 'ottawa'}});
  const POINTS = Object.freeze(['AP-01', 'AP-02']), PLACES = Object.freeze({'AP-01': 'lobby', 'AP-02': 'noc'}), CORE = 'sw-01';
  // `loss` is the signal lost in the first metre, `wall` in each wall and `floor` between floors. All are in dB, and power is in dBm.
  const BANDS = Object.freeze({
    '2.4': {name: '2.4 GHz', channels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], loss: 40, wall: 4, floor: 14, power: {low: 8, medium: 14, high: 20}, top: 144},
    '5': {name: '5 GHz', channels: [36, 40, 44, 48, 149, 153, 157, 161], loss: 47, wall: 7, floor: 22, power: {low: 11, medium: 17, high: 23}, top: 287}
  });
  const SECURITY = Object.freeze({enterprise: 'Staff account (WPA3 Enterprise)', personal: 'Password (WPA2/WPA3 Personal)', open: 'Open, no password'});
  const NOISE = -95, JOIN = -80, HEARD = -82, STEER = -70, MAX_NETWORKS = 6;
  // Networks that belong to other people nearby. They cannot be changed, only avoided.
  const NEIGHBOURS = Object.freeze([
    {name: 'Corner cafe', band: '2.4', channel: 6, heard: {lobby: -62, hr: -74, support: -72, room: -79}},
    {name: 'Office upstairs', band: '2.4', channel: 11, heard: {office: -66, room: -70, hr: -76, noc: -78}},
    {name: 'Office upstairs', band: '5', channel: 44, heard: {office: -72, room: -76}}
  ]);

  /* ---------- state ---------- */
  function create() {
    const radio = (channel, five) => ({'2.4': {on: true, channel, power: 'medium'}, '5': {on: true, channel: five, power: 'medium'}});
    return {next: 3, radios: {'AP-01': radio(1, 36), 'AP-02': radio(6, 149)},
      networks: [{id: 1, name: 'PrempehTech-Staff', on: true, security: 'enterprise', key: '', vlan: null, bands: 'both'}, {id: 2, name: 'PrempehTech-Guest', on: true, security: 'personal', key: 'Visitor-Lab1', vlan: 20, bands: 'both'}],
      clients: {'TABLET-HR': {name: 'HR tablet', room: 'hr', bands: ['2.4', '5'], account: 'mokafor', join: {name: 'PrempehTech-Staff', key: ''}},
        'PHONE-VISITOR': {name: 'Visitor’s phone', room: 'lobby', bands: ['2.4', '5'], account: '', join: {name: 'PrempehTech-Guest', key: 'Visitor-Lab1'}},
        'SCAN-01': {name: 'Stock scanner', room: 'support', bands: ['2.4'], account: '', join: null}}};
  }
  const START = create(), checked = new WeakMap();
  /** Saves without wireless settings, or with damaged ones, use the starting settings. */
  function of(sys) { const w = sys.wireless; if (!w || typeof w !== 'object') return START; if (!checked.has(w)) checked.set(w, valid(w)); return checked.get(w) ? w : START; }
  const edit = (sys, change) => { const wireless = copy(of(sys)); change(wireless); return {...sys, wireless}; };
  function valid(w) {
    try {
      return Number.isInteger(w.next) && POINTS.every(ap => Object.keys(BANDS).every(b => cleanRadio(b, w.radios[ap][b]))) && w.networks.length <= MAX_NETWORKS && w.networks.every(n => Number.isInteger(n.id) && cleanNetwork(n))
        && Object.entries(START.clients).every(([id, c]) => { const k = w.clients[id]; return own(ROOMS, k.room) && JSON.stringify(k.bands) === JSON.stringify(c.bands) && typeof k.name === 'string' && typeof k.account === 'string' && (k.join === null || typeof k.join.name === 'string' && typeof k.join.key === 'string'); });
    } catch { return false; }
  }

  /* ---------- settings ---------- */
  function cleanRadio(band, r) { if (!own(BANDS, band)) fail('bad-radio', 'Choose the 2.4 GHz or 5 GHz radio.'); if (!BANDS[band].channels.includes(r.channel)) fail('bad-radio', `Choose one of these channels: ${BANDS[band].channels.join(', ')}.`); if (!own(BANDS[band].power, r.power)) fail('bad-radio', 'Choose low, medium or high power.'); return {on: Boolean(r.on), channel: r.channel, power: r.power}; }
  function setRadio(sys, ap, band, change) { if (!POINTS.includes(ap)) fail('no-point', 'That access point does not exist.'); const clean = cleanRadio(band, {...of(sys).radios[ap][band], ...change}); return edit(sys, w => { w.radios[ap][band] = clean; }); }
  function cleanNetwork(n) {
    const name = String(n.name ?? '').trim(), key = n.security === 'personal' ? String(n.key ?? '') : ''; if (!name || new TextEncoder().encode(name).length > 32) fail('bad-network', 'Give the network a name of up to 32 characters.'); if (!own(SECURITY, n.security)) fail('bad-network', 'Choose a kind of security.');
    if (n.security === 'personal' && (key.length < 8 || key.length > 63)) fail('bad-network', 'The Wi-Fi password must have 8 to 63 characters.'); if (n.vlan !== null && !(Number.isInteger(n.vlan) && n.vlan >= 1 && n.vlan <= 4094)) fail('bad-network', 'Use a VLAN from 1 to 4094, or leave it empty.'); if (n.bands !== 'both' && !own(BANDS, n.bands)) fail('bad-network', 'Choose which bands to use.');
    return {name, on: Boolean(n.on), security: n.security, key, vlan: n.vlan, bands: n.bands};
  }
  const networkAt = (sys, id) => { const i = of(sys).networks.findIndex(n => n.id === id); return i < 0 ? fail('no-network', 'That network no longer exists.') : i; };
  /** Add a network name, or change the one with this id. */
  function setNetwork(sys, change, id = null) {
    const i = id === null ? -1 : networkAt(sys, id), list = of(sys).networks, clean = cleanNetwork({on: true, security: 'personal', vlan: null, bands: 'both', ...list[i], ...change}); if (list.some((n, k) => k !== i && n.name === clean.name)) fail('name-taken', `A network named ${clean.name} already exists.`); if (i < 0 && list.length >= MAX_NETWORKS) fail('full', `These access points can send ${MAX_NETWORKS} network names.`);
    return edit(sys, w => { if (i < 0) w.networks.push({id: w.next++, ...clean}); else Object.assign(w.networks[i], clean); });
  }
  const removeNetwork = (sys, id) => { const i = networkAt(sys, id); return edit(sys, w => { w.networks.splice(i, 1); }); };
  const client = (sys, id) => own(of(sys).clients, id) ? of(sys).clients[id] : fail('no-client', 'That device does not exist.');
  const move = (sys, id, room) => { client(sys, id); if (!own(ROOMS, room)) fail('no-room', 'Choose a room.'); return edit(sys, w => { w.clients[id].room = room; }); };
  const join = (sys, id, name, key = '') => { client(sys, id); if (!String(name ?? '').trim()) fail('bad-network', 'Type the name of a network.'); return edit(sys, w => { w.clients[id].join = {name: String(name).trim().slice(0, 64), key: String(key).slice(0, 63)}; }); };
  const forget = (sys, id) => { client(sys, id); return edit(sys, w => { w.clients[id].join = null; }); };

  /* ---------- the access point's cable ---------- */
  const place = (ap, net) => { const at = net?.wireless ? net.wireless.locations?.[ap] : PLACES[ap]; return own(ROOMS, at ?? '') ? at : null; }, installed = net => POINTS.filter(ap => place(ap, net));
  /** Follow traffic from an access point to the core switch. `vlan` is the network's tag, or null for untagged. Returns {ok, vlan} or {ok, code, message}. */
  function uplink(net, ap, vlan = null) {
    const no = (code, message) => ({ok: false, code, message}); if (!place(ap, net)) return no('not-mounted', `${ap} is not mounted.`); const host = net?.wireless && net.hosts?.[ap]; if (!net?.wireless) return {ok: true, vlan: vlan ?? 1}; if (!host || !own(net.devices ?? {}, host)) return no('no-power', `${ap} has no cable, so it has no power.`);
    const at = `${host}/1`, cable = net.cables.find(c => c.a === at || c.b === at), far = cable && (cable.a === at ? cable.b : cable.a); if (!cable || !E.linkUp(net, at)) return no('no-power', `${ap} has no powered link. Check its cable, the patch panel and the switch port.`);
    let view = net;
    if (vlan !== null) { // Follow the tagged frame by starting it inside its own VLAN at the switch port.
      const p = net.ports?.[far], port = far.replace('/', ' port ').toUpperCase().replace('PORT', 'port'); if (!p) return no('no-route', `${ap} is not connected to a switch.`);
      if (p.mode !== 'trunk') return no('tag-on-access-port', `${port} is an access port, so it drops traffic tagged for VLAN ${vlan}. Make it a trunk.`); if (!p.allowedVlans.includes(vlan)) return no('vlan-not-allowed', `The trunk on ${port} does not allow VLAN ${vlan}.`);
      view = {...net, ports: {...net.ports, [far]: {...p, mode: 'access', accessVlan: vlan}}};
    }
    const r = E.reach(view, host, CORE); return r.ok ? {ok: true, vlan: r.vlan} : no(r.stop.code, r.stop.message);
  }
  const powered = (net, ap) => uplink(net, ap).code !== 'no-power' && Boolean(place(ap, net));

  /* ---------- radio ---------- */
  /** Signal from one room to another, in dBm. Distance and walls both weaken it, and 5 GHz loses more. */
  function signal(from, to, band, power) {
    const one = ROOMS[from], two = ROOMS[to], B = BANDS[band]; if (one.site !== two.site) return -200; const across = Math.abs(one.at[0] - two.at[0]), rows = Math.abs(one.at[1] - two.at[1]), floors = Math.abs((one.up ?? 0) - (two.up ?? 0)), metres = Math.max(3, Math.hypot(across * 10, rows * 11, floors * 4));
    return Math.round(B.power[power] - B.loss - 30 * Math.log10(metres) - (across + 2 * rows) * B.wall - floors * B.floor);
  }
  const quality = rssi => rssi >= -60 ? 'Excellent' : rssi >= -67 ? 'Good' : rssi >= -75 ? 'Fair' : rssi >= JOIN ? 'Weak' : 'Too weak';
  /** Everything a device in this room can hear. */
  function heard(sys, net, room) {
    const w = of(sys), list = []; for (const ap of installed(net)) if (powered(net, ap)) for (const band of Object.keys(BANDS)) { const r = w.radios[ap][band]; if (r.on) list.push({source: ap, ours: true, band, channel: r.channel, rssi: signal(place(ap, net), room, band, r.power)}); }
    for (const n of NEIGHBOURS) list.push({source: n.name, ours: false, band: n.band, channel: n.channel, rssi: n.heard[room] ?? -90}); return list.filter(x => x.rssi >= HEARD).sort((a, b) => b.rssi - a.rssi);
  }
  /** 2.4 GHz channels are 5 MHz apart but about 20 MHz wide, so channels closer than 5 apart overlap. These 5 GHz channels never do. */
  const clash = (band, a, b) => a === b ? 'same' : band === '2.4' && Math.abs(a - b) < 5 ? 'overlap' : null;
  /** How well one radio works for a device in this room. A radio on the same channel takes turns. One that overlaps is just noise. */
  function link(sys, net, room, ap, band) {
    const list = heard(sys, net, room), me = list.find(x => x.source === ap && x.band === band); if (!me) return null; const others = list.filter(x => x !== me && x.band === band), same = others.filter(x => clash(band, x.channel, me.channel) === 'same'), overlap = others.filter(x => clash(band, x.channel, me.channel) === 'overlap');
    const noise = Math.max(NOISE, ...overlap.map(x => x.rssi - 4 * (Math.abs(x.channel - me.channel) - 1))), snr = me.rssi - noise, share = [[35, 1], [30, .8], [25, .6], [20, .4], [15, .25], [10, .12]].find(([s]) => snr >= s)?.[1] ?? .03;
    return {...me, snr, quality: quality(me.rssi), same: same.map(x => x.source), overlap: overlap.map(x => x.source), speed: Math.max(1, Math.round(BANDS[band].top * share / (1 + same.length)))};
  }
  /** Compare every channel for one radio, as heard from where it is mounted. The quietest comes first. */
  function compare(sys, net, ap, band) {
    const at = place(ap, net); if (!at) fail('not-mounted', `${ap} is not mounted.`); const others = heard(sys, net, at).filter(x => x.band === band && x.source !== ap), sum = list => list.reduce((a, x) => a + 100 + x.rssi, 0);
    return BANDS[band].channels.map(channel => { const same = others.filter(x => clash(band, x.channel, channel) === 'same'), overlap = others.filter(x => clash(band, x.channel, channel) === 'overlap'); return {channel, same: same.map(x => x.source), overlap: overlap.map(x => x.source), score: sum(same) + 2 * sum(overlap)}; }).sort((a, b) => a.score - b.score || a.channel - b.channel);
  }
  /** The best of our signals in each room, for each band. */
  const coverage = (sys, net) => Object.keys(ROOMS).map(room => { const mine = heard(sys, net, room).filter(x => x.ours); return {room, best: Object.fromEntries(Object.keys(BANDS).map(b => [b, mine.find(x => x.band === b) ?? null]))}; });

  /* ---------- joining ---------- */
  const zoneOf = vlan => Object.keys(S.NETWORKS).find(z => S.NETWORKS[z].vlans.includes(vlan)) ?? null, num = ip => ip.split('.').reduce((a, n) => a * 256 + Number(n), 0), dotted = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');
  /** Wireless devices take free addresses from the end of the range, so they never meet the computers, which start at the beginning. */
  function lease(sys, net, zone, id) {
    const s = sys.dhcp.scopes.find(x => x.network === zone); if (!s?.active || !sys.machines['DC-01'].services.DHCP || S.segment(sys, 'DC-01', net).name !== 'staff' || zone === 'guest' && !G.relays(sys, net?.edge)) return null;
    const used = new Set([...Object.values(s.leases), ...Object.values(s.reservations), ...Object.values(sys.machines).filter(m => !m.nic.dhcp).map(m => m.nic.ip)]); let skip = Object.keys(of(sys).clients).indexOf(id);
    for (let n = num(s.end); n >= num(s.start); n--) if (!used.has(dotted(n)) && skip-- === 0) return dotted(n); return null;
  }
  /** Work through what one device does to get online. Stops at the first failure, and says which check it was.
      Returns {ok, joined, code, message, steps, ap, band, channel, rssi, snr, speed, quality, vlan, zone, ip}. */
  function connection(sys, dir, net, id) {
    const c = client(sys, id), steps = [], out = {ok: false, joined: false, ap: null}, pass = (check, detail) => { steps.push({check, ok: true, detail}); }, stop = (check, code, message) => { steps.push({check, ok: false, detail: message}); return {...out, code, message, steps}; };
    if (!c.join) return {...out, code: 'idle', message: 'Not set to join a network.', steps};
    const n = of(sys).networks.find(x => x.name === c.join.name); if (!n?.on) return stop('Network name', 'no-network', `No access point is sending the name ${c.join.name}.`); const up = installed(net).filter(ap => powered(net, ap)); if (!up.length) return stop('Network name', 'no-point', installed(net).length ? 'No access point has power.' : 'No access point is mounted.');
    const bands = c.bands.filter(b => n.bands === 'both' || n.bands === b); if (!bands.length) return stop('Network name', 'band', `${c.name} only has ${c.bands.map(b => BANDS[b].name).join(' and ')}, and ${n.name} is not sent on it.`); pass('Network name', `${n.name} is being sent`);
    const near = heard(sys, net, c.room).filter(x => x.ours && bands.includes(x.band) && x.rssi >= JOIN); if (!near.length) return stop('Signal', 'weak', `The signal in ${ROOMS[c.room].name} is too weak to join. Move the device, raise the power, or mount an access point closer.`);
    const best = near.find(x => x.band === '5' && x.rssi >= STEER) ?? near[0], air = link(sys, net, c.room, best.source, best.band); Object.assign(out, {ap: best.source, band: best.band, channel: best.channel, rssi: air.rssi, snr: air.snr, speed: air.speed, quality: air.quality}); pass('Signal', `${best.source} on ${BANDS[best.band].name}, channel ${best.channel}, at ${best.rssi} dBm`);
    if (n.security === 'personal') { if (c.join.key !== n.key) return stop('Security', 'bad-key', 'The Wi-Fi password is wrong.'); pass('Security', 'Password accepted'); }
    else if (n.security === 'open') pass('Security', 'Open network. Nothing is checked or encrypted');
    else {
      if (!c.account) return stop('Security', 'no-account', `${c.name} has no staff account, and ${n.name} needs one.`); const home = uplink(net, best.source);
      if (!home.ok || zoneOf(home.vlan) !== 'staff' || S.segment(sys, 'DC-01', net).name !== 'staff' || !sys.machines['DC-01'].services['Active Directory']) return stop('Security', 'no-server', `${best.source} cannot reach DC-01, which checks staff accounts.`);
      const user = D.byLogon(dir, c.account); if (!user || !user.enabled || user.locked) return stop('Security', 'account', `DC-01 refused the account ${c.account}: ${!user ? 'it does not exist' : user.locked ? 'it is locked' : 'it is disabled'}.`); pass('Security', `DC-01 accepted the account ${c.account}`);
    }
    out.joined = true; const wire = uplink(net, best.source, n.vlan); if (!wire.ok) return stop('Cable and VLAN', wire.code, wire.message); out.vlan = wire.vlan; out.zone = zoneOf(wire.vlan); pass('Cable and VLAN', `Reaches ${CORE.toUpperCase()} in VLAN ${wire.vlan}`);
    const ip = out.zone && lease(sys, net, out.zone, id); if (!ip) return stop('Address', 'no-address', out.zone ? `No address from DHCP on the ${out.zone} network.` : `VLAN ${wire.vlan} has no DHCP server.`); out.ip = ip; pass('Address', `${ip} on the ${out.zone} network`);
    const web = S.zoneOnline(sys, out.zone, net); if (!web.ok) return stop('Internet', 'no-internet', web.message); pass('Internet', 'Secure web pages open'); return {...out, ok: true, code: 'ok', message: '', steps};
  }

  /* ---------- monitoring ---------- */
  function checks(sys, dir, net) {
    const w = of(sys), out = [], put = (id, system, check, state, detail) => out.push({id: `wifi-${id}`, system, check, state, detail, acknowledged: state !== 'OK' && sys.acks[`wifi-${id}`] === state}), mounted = installed(net), up = mounted.filter(ap => powered(net, ap)), live = w.networks.filter(n => n.on);
    for (const ap of mounted) { const on = up.includes(ap); put(ap, ap, 'Access point', on ? 'OK' : 'Critical', on ? `Working in ${ROOMS[place(ap, net)].name}` : 'No powered link'); }
    if (!up.length) return out;
    for (const n of live) { const bad = up.map(ap => ({ap, ...uplink(net, ap, n.vlan)})).find(r => !r.ok), open = n.security === 'open' && up.some(ap => { const r = uplink(net, ap, n.vlan); return r.ok && zoneOf(r.vlan) === 'staff'; }); put(`net-${n.id}`, n.name, 'Wireless network', bad || open ? 'Warning' : 'OK', bad ? bad.message : open ? 'Anyone nearby can join the staff network' : 'Reaches the core switch'); }
    for (const band of Object.keys(BANDS)) { const on = up.filter(ap => w.radios[ap][band].on); if (on.length < 2) continue; const [a, b] = on, how = clash(band, w.radios[a][band].channel, w.radios[b][band].channel), near = heard(sys, net, place(a, net)).some(x => x.source === b && x.band === band); put(`channel-${band}`, 'Wi-Fi', `${BANDS[band].name} channels`, how && near ? 'Warning' : 'OK', !how || !near ? 'The access points do not disturb each other' : how === 'same' ? `${a} and ${b} share channel ${w.radios[a][band].channel}` : `${a} and ${b} use channels that overlap`); }
    return out;
  }

  const api = Object.freeze({ROOMS, POINTS, BANDS, SECURITY, JOIN, create, valid, of, setRadio, setNetwork, removeNetwork, client, move, join, forget, place, installed, uplink, powered, signal, quality, heard, link, compare, coverage, connection, checks});
  if (node) module.exports = api; else window.PrempehWireless = api;
})();
