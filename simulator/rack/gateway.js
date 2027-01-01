/* The simulated firewall FW-01 and router R-01: interfaces, routes, rules, address translation and the traffic log.
   Pure functions that take the systems state and return a new one. Nothing here touches a real network.
   `edge` is the physical path from the building: {gateway, transit, fibre, staff, guest, power?: {router, firewall}}.
   It is only ever read. Without it, every lead counts as connected. */
(() => {
  'use strict';
  class SystemError extends Error { constructor(code, message) { super(message); this.name = 'SystemError'; this.code = code; } }
  const fail = (code, message) => { throw new SystemError(code, message); }, copy = v => JSON.parse(JSON.stringify(v));

  /* ---------- fixed facts ---------- */
  const SERVICES = Object.freeze({any: 'Any', icmp: 'Ping (ICMP)', dns: 'DNS (port 53)', http: 'Web (TCP 80)', https: 'Secure web (TCP 443)', ssh: 'SSH (TCP 22)', smb: 'File sharing (TCP 445)', print: 'Printing (TCP 9100)'});
  const ZONES = Object.freeze({staff: 'Staff', guest: 'Guest', outside: 'Outside'});
  // `lead` is the physical link each interface depends on.
  const DEVICES = Object.freeze({
    firewall: {name: 'FW-01', ports: {
      staff: {label: 'Inside.10 (Staff)', ip: '10.20.10.1', net: '10.20.10.0/24', lead: 'gateway'},
      guest: {label: 'Inside.20 (Guest)', ip: '10.20.20.1', net: '10.20.20.0/24', lead: 'gateway'},
      outside: {label: 'Outside', ip: '10.20.0.2', net: '10.20.0.0/30', lead: 'transit', peer: '10.20.0.1'}}},
    router: {name: 'R-01', ports: {
      lan: {label: 'LAN', ip: '10.20.0.1', net: '10.20.0.0/30', lead: 'transit', peer: '10.20.0.2'},
      wan: {label: 'WAN', ip: '192.0.2.2', net: '192.0.2.0/30', lead: 'fibre', peer: '192.0.2.1'}}}
  });
  const LOG_SIZE = 100, MAX_RULES = 30, MAX_ROUTES = 20;

  /* ---------- addresses ---------- */
  const isIp = t => /^(\d{1,3}\.){3}\d{1,3}$/.test(t) && t.split('.').every(n => Number(n) <= 255 && String(Number(n)) === n), num = ip => ip.split('.').reduce((a, n) => a * 256 + Number(n), 0);
  /** '10.0.0.0/8' or one address. Returns [first, last, prefix length], or null when the text is not a network. */
  function block(text) { const [ip, bits = '32', more] = String(text).split('/'), n = Number(bits); if (more !== undefined || !isIp(ip) || !/^\d{1,2}$/.test(bits) || n > 32) return null; const size = 2 ** (32 - n), first = num(ip); return first % size ? null : [first, first + size - 1, n]; }
  const holds = (text, ip) => { const b = block(text); return Boolean(b) && num(ip) >= b[0] && num(ip) <= b[1]; };

  /* ---------- state ---------- */
  const rule = (id, name, action, from, to) => ({id, name, enabled: true, action, from, source: '', to, dest: '', service: 'any', log: true, hits: 0});
  function create() {
    return {next: 4, nat: true, off: {firewall: [], router: []}, log: [],
      rules: [rule(1, 'Guests to staff', 'deny', 'guest', 'staff'), rule(2, 'Staff to internet', 'allow', 'staff', 'outside'), rule(3, 'Guests to internet', 'allow', 'guest', 'outside')],
      routes: {firewall: [{dest: '0.0.0.0/0', via: '10.20.0.1'}], router: [{dest: '0.0.0.0/0', via: '192.0.2.1'}, {dest: '10.20.10.0/24', via: '10.20.0.2'}, {dest: '10.20.20.0/24', via: '10.20.0.2'}]}};
  }
  /** Saves made before the firewall had settings have none, and use the starting ones. */
  const START = create(), of = sys => sys.gateway ?? START;
  const edit = (sys, change) => { const gateway = copy(of(sys)); change(gateway); return {...sys, gateway}; };
  function valid(gw) {
    try {
      return Number.isInteger(gw.next) && typeof gw.nat === 'boolean' && Array.isArray(gw.log) && gw.log.every(l => l && Number.isFinite(l.time)) && gw.rules.every(r => Number.isInteger(r.id) && Boolean(cleanRule(r)))
        && Object.keys(DEVICES).every(d => gw.off[d].every(p => Object.hasOwn(DEVICES[d].ports, p)) && gw.routes[d].every(r => Boolean(cleanRoute(d, r))));
    } catch { return false; }
  }

  /* ---------- interfaces ---------- */
  const port = (device, id) => (Object.hasOwn(DEVICES, device) && Object.hasOwn(DEVICES[device].ports, id) && DEVICES[device].ports[id]) || fail('no-interface', 'That interface does not exist.');
  const enabled = (gw, device, id) => !gw.off[device].includes(id), powered = (device, edge) => edge?.power?.[device] !== false;
  function interfaces(sys, device, edge) {
    const gw = of(sys); return Object.entries(DEVICES[device].ports).map(([id, p]) => { const on = enabled(gw, device, id), up = on && powered(device, edge) && edge?.[p.lead] !== false; return {id, ...p, enabled: on, up, status: !on ? 'Disabled by an administrator' : up ? 'Up' : 'Down, no link'}; });
  }
  const setInterface = (sys, device, id, on) => { port(device, id); return edit(sys, g => { g.off[device] = g.off[device].filter(x => x !== id); if (!on) g.off[device].push(id); }); };
  const setNat = (sys, on) => edit(sys, g => { g.nat = Boolean(on); });

  /* ---------- routes ---------- */
  const portFor = (device, via) => Object.keys(DEVICES[device].ports).find(id => holds(DEVICES[device].ports[id].net, via));
  function cleanRoute(device, r) {
    const dest = String(r.dest ?? '').trim(), via = String(r.via ?? '').trim(); if (!dest.includes('/') || !block(dest)) fail('bad-route', 'Type the destination as a network, such as 10.20.20.0/24. Use 0.0.0.0/0 for a default route.');
    if (!isIp(via)) fail('bad-route', 'Type a valid next hop address.'); const id = portFor(device, via); if (!id) fail('bad-route', `${via} is not on a network that ${DEVICES[device].name} is connected to.`); if (DEVICES[device].ports[id].ip === via) fail('bad-route', `${via} belongs to ${DEVICES[device].name} itself. The next hop must be another device.`);
    return {dest, via};
  }
  function setRoute(sys, device, r, index = -1) {
    const clean = cleanRoute(device, r), list = of(sys).routes[device]; if (list.some((x, i) => i !== index && x.dest === clean.dest)) fail('route-taken', `There is already a static route to ${clean.dest}.`); if (index < 0 && list.length >= MAX_ROUTES) fail('full', 'This device has no room for another route.');
    return edit(sys, g => { if (index < 0) g.routes[device].push(clean); else g.routes[device][index] = clean; });
  }
  const removeRoute = (sys, device, index) => edit(sys, g => { g.routes[device].splice(index, 1); });
  /** The routing table in use: connected networks whose interface is on, then static routes. */
  function table(gw, device) {
    const {ports} = DEVICES[device]; return [...Object.entries(ports).filter(([id]) => enabled(gw, device, id)).map(([id, p]) => ({type: 'Connected', dest: p.net, via: '', port: id})), ...gw.routes[device].map((r, index) => ({type: 'Static', ...r, port: portFor(device, r.via), index})).filter(r => enabled(gw, device, r.port))];
  }
  /** The most specific route wins, whatever its place in the list. */
  const best = (gw, device, ip) => table(gw, device).filter(r => holds(r.dest, ip)).sort((a, b) => block(b.dest)[2] - block(a.dest)[2])[0] ?? null;
  const routes = (sys, device) => { const gw = of(sys), live = table(gw, device); return [...live, ...gw.routes[device].map((r, index) => ({type: 'Static', ...r, port: portFor(device, r.via), index, idle: true})).filter(r => !live.some(x => x.index === r.index))]; };
  function findRoute(sys, device, ip) { if (!isIp(ip)) fail('bad-address', 'Type a valid IPv4 address.'); return best(of(sys), device, ip); }

  /* ---------- rules ---------- */
  function cleanRule(r) {
    const name = String(r.name ?? '').trim(), source = String(r.source ?? '').trim(), dest = String(r.dest ?? '').trim(); if (!name || name.length > 40) fail('bad-rule', 'Give the rule a name of up to 40 characters.'); if (!['allow', 'deny'].includes(r.action)) fail('bad-rule', 'Choose Allow or Deny.');
    for (const [zone, what] of [[r.from, 'source'], [r.to, 'destination']]) if (zone !== 'any' && !Object.hasOwn(ZONES, zone)) fail('bad-rule', `Choose a ${what} zone.`); if (!Object.hasOwn(SERVICES, r.service)) fail('bad-rule', 'Choose a service from the list.');
    for (const [text, what] of [[source, 'source'], [dest, 'destination']]) if (text && !block(text)) fail('bad-rule', `The ${what} must be an address such as 10.20.10.21, a network such as 10.20.10.0/24, or empty for any.`);
    return {name, enabled: Boolean(r.enabled), action: r.action, from: r.from, source, to: r.to, dest, service: r.service, log: Boolean(r.log)};
  }
  const ruleAt = (sys, id) => { const i = of(sys).rules.findIndex(r => r.id === id); return i < 0 ? fail('no-rule', 'That rule no longer exists.') : i; };
  /** Add a rule, or change the one with this id. New rules go to the bottom of the list unless `first` is set. */
  function setRule(sys, change, id = null, first = false) {
    const i = id === null ? -1 : ruleAt(sys, id), list = of(sys).rules, clean = cleanRule({enabled: true, log: true, service: 'any', from: 'any', to: 'any', ...list[i], ...change}); if (list.some((r, k) => k !== i && r.name.toLowerCase() === clean.name.toLowerCase())) fail('name-taken', `A rule named ${clean.name} already exists.`); if (i < 0 && list.length >= MAX_RULES) fail('full', 'This firewall has no room for another rule.');
    return edit(sys, g => { if (i >= 0) Object.assign(g.rules[i], clean); else g.rules[first ? 'unshift' : 'push']({id: g.next++, ...clean, hits: 0}); });
  }
  const moveRule = (sys, id, by) => { const i = ruleAt(sys, id), to = i + by; return to < 0 || to >= of(sys).rules.length ? sys : edit(sys, g => { g.rules.splice(to, 0, ...g.rules.splice(i, 1)); }); };
  const removeRule = (sys, id) => { const i = ruleAt(sys, id); return edit(sys, g => { g.rules.splice(i, 1); }); };
  /** The first enabled rule that fits decides. No match means the traffic is dropped. */
  const matching = (gw, f, to) => gw.rules.find(r => r.enabled && ['any', f.from].includes(r.from) && ['any', to].includes(r.to) && (!r.source || holds(r.source, f.src)) && (!r.dest || holds(r.dest, f.dst)) && ['any', f.service].includes(r.service)) ?? null;

  /* ---------- the path a connection takes ---------- */
  /** f: {from: 'staff'|'guest'|'self', src, dst, service}. 'self' is traffic from the firewall itself, such as its DNS lookups.
      Returns {ok, code, message, at, to, hops, steps, rule, judged}. Replies follow the same connection back, so only the first packet is checked. */
  function decide(sys, f, edge) {
    const gw = of(sys), fw = DEVICES.firewall, r1 = DEVICES.router, steps = [], hops = [], out = {to: null, rule: null, judged: false};
    const pass = (device, check, detail) => { steps.push({device, check, ok: true, detail}); }, stop = (device, check, code, detail) => { steps.push({device, check, ok: false, detail}); return {...out, ok: false, code, message: detail, at: device === 'R-01' ? r1.ports.lan.ip : fw.ports[f.from]?.ip ?? fw.ports.outside.ip, hops, steps}; }, done = () => ({...out, ok: true, code: 'ok', message: '', hops, steps});
    /** Check one interface. Returns the refusal, or null when it is up. */
    const down = (device, id) => { const d = DEVICES[device], p = d.ports[id], on = enabled(gw, device, id); if (on && powered(device, edge) && edge?.[p.lead] !== false) { pass(d.name, p.label, 'Interface is up'); return null; } return stop(d.name, p.label, on ? 'link' : 'interface', on ? `${p.label} has no link. Check the power and the lead.` : `${p.label} is disabled.`); };
    const routed = (device, ip, check = 'Route') => { const d = DEVICES[device], r = best(gw, device, ip); if (!r) return {bad: stop(d.name, check, 'no-route', `${d.name} has no route to ${ip}.`)}; if (r.via && r.via !== d.ports[r.port].peer) return {bad: stop(d.name, check, 'next-hop', `The route to ${r.dest} points at ${r.via}, but no router answers there.`)}; pass(d.name, check, `${r.dest} ${r.via ? `via ${r.via}` : 'is directly connected'}, out of ${d.ports[r.port].label}`); return r; };

    if (f.from !== 'self') { const bad = down('firewall', f.from); if (bad) return bad; hops.push(fw.ports[f.from].ip); }
    if (Object.values(fw.ports).some(p => p.ip === f.dst)) { hops.splice(0, 9, f.dst); pass('FW-01', 'Destination', 'This address belongs to FW-01'); out.to = 'self'; return done(); }
    const r = routed('firewall', f.dst); if (r.bad) return r.bad; if (r.port === f.from) return stop('FW-01', 'Route', 'no-route', 'The route leads back to the network the traffic came from.');
    out.to = r.port;
    if (f.from !== 'self') {
      out.judged = true; out.rule = matching(gw, f, r.port); const label = out.rule ? `Rule “${out.rule.name}”` : 'No rule matched, so the default is to deny';
      if (out.rule?.action !== 'allow') return stop('FW-01', 'Rules', 'denied', out.rule ? `${label} denies it` : label);
      // The rack panel has its own on/off switch for each network.
      if (r.port === 'outside' && edge?.[f.from] === false && ['gateway', 'transit', 'fibre'].every(k => edge[k] !== false)) return stop('FW-01', 'Rules', 'panel', `${ZONES[f.from]} internet access is blocked at the rack panel`); pass('FW-01', 'Rules', `${label} allows it`);
    }
    { const bad = down('firewall', r.port); if (bad) return bad; } if (r.port !== 'outside') { hops.push(f.dst); return done(); }

    { const bad = down('router', 'lan'); if (bad) return bad; } hops.push(r1.ports.lan.ip); const home = f.from === 'self' ? fw.ports.outside.ip : f.src;
    if (f.dst !== r1.ports.lan.ip && f.dst !== r1.ports.wan.ip) {
      const next = routed('router', f.dst); if (next.bad) return next.bad; if (next.port !== 'wan') return stop('R-01', 'Route', 'loop', `R-01 sends traffic for ${f.dst} back to FW-01, so it goes in circles.`);
      const bad = down('router', 'wan'); if (bad) return bad; if (!gw.nat) return stop('R-01', 'Address translation', 'no-nat', `Address translation is off, so the internet sees the private address ${home} and cannot reply.`);
      pass('R-01', 'Address translation', `${home} becomes ${r1.ports.wan.ip}`); hops.push(r1.ports.wan.peer, ...(f.dst === r1.ports.wan.peer ? [] : [f.dst]));
    }
    const back = routed('router', home, 'Route for replies'); if (back.bad) return back.bad; if (back.port !== 'lan') return stop('R-01', 'Route for replies', 'no-return', `R-01 sends replies for ${home} to the internet, because it has no route to that network.`); return done();
  }

  /* ---------- traffic log ---------- */
  /** Keep a judged connection in the log and count it against its rule. Rules with logging off are only counted. */
  function record(sys, f, r, now = Date.now()) {
    if (!r?.judged) return sys; return edit(sys, g => {
      const used = r.rule && g.rules.find(x => x.id === r.rule.id); if (used) used.hits++; if (used && !used.log) return; const allowed = !['denied', 'panel'].includes(r.code);
      g.log.unshift({time: now, from: f.from, to: r.to, src: f.src, dst: f.dst, service: f.service, action: allowed ? 'Allowed' : 'Denied', rule: r.code === 'panel' ? 'Rack panel' : r.rule?.name ?? 'Default deny', result: r.ok ? 'Forwarded' : allowed ? r.message : 'Dropped'}); g.log = g.log.slice(0, LOG_SIZE);
    });
  }
  const clearLog = sys => edit(sys, g => { g.log = []; g.rules.forEach(r => { r.hits = 0; }); });
  /** Guests get addresses from DC-01 through the firewall, so both inside interfaces must be on. */
  const relays = (sys, edge) => powered('firewall', edge) && edge?.gateway !== false && ['staff', 'guest'].every(p => enabled(of(sys), 'firewall', p));

  const api = Object.freeze({SystemError, SERVICES, ZONES, DEVICES, create, valid, of, interfaces, setInterface, setNat, routes, setRoute, removeRoute, findRoute, setRule, moveRule, removeRule, decide, record, clearLog, relays, powered});
  if (typeof module === 'object' && module.exports) module.exports = api; else window.PrempehGateway = api;
})();
