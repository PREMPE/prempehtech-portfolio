/* The systems behind every simulated machine: network settings, DNS, DHCP, files and permissions, virtual machines,
   storage, backup, monitoring and cloud. Pure functions that return a new state. Nothing here touches a real network.
   `net` is the rack snapshot from the building: {devices, cables, ports, machines?: {ID: powered}}. It is only ever read. */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : window.PrempehRackEngine, D = node ? require('./directory.js') : window.PrempehDirectory, L = node ? require('./linux.js') : window.PrempehLinux, G = node ? require('./gateway.js') : window.PrempehGateway;
  const {SystemError} = G, fail = (code, message) => { throw new SystemError(code, message); }, copy = v => JSON.parse(JSON.stringify(v)), low = s => String(s ?? '').trim().toLowerCase();
  const edit = (sys, change) => { const next = copy(sys); change(next); return next; };

  /* ---------- fixed facts about the building ---------- */
  const RACK = Object.freeze({'HR-01': 'staff-a', 'HR-02': 'staff-b', KIOSK: 'guest-a', 'TECH-02': 'guest-b'}), GUESTS = ['KIOSK', 'TECH-02'];
  const UPLINK = 'sw-01'; // The switch that joins the practice rack to the rest of the building.
  const NETWORKS = Object.freeze({staff: {base: '10.20.10.0', gateway: '10.20.10.1', vlans: [1, 10]}, guest: {base: '10.20.20.0', gateway: '10.20.20.1', vlans: [20]}});
  const MASK = '255.255.255.0', OUTSIDE = Object.freeze({'www.example.com': '203.0.113.10', 'example.com': '203.0.113.10', 'updates.example.net': '198.51.100.20'});
  const LOCAL = Object.freeze({logon: 'localadmin', password: 'Training-Local1'}), CLOUD_KEY = 'Lab-Tunnel-Key';
  const LEVELS = Object.freeze(['No access', 'Read', 'Modify', 'Full control']);

  /* ---------- addresses ---------- */
  const isIp = t => /^(\d{1,3}\.){3}\d{1,3}$/.test(t) && t.split('.').every(n => Number(n) <= 255 && String(Number(n)) === n), num = ip => ip.split('.').reduce((a, n) => a * 256 + Number(n), 0), dotted = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');
  const isMask = t => isIp(t) && /^1+0+$/.test(num(t).toString(2).padStart(32, '0')), sameNet = (a, b, mask) => { const size = 2 ** 32 - num(mask); return Math.floor(num(a) / size) === Math.floor(num(b) / size); };
  function range(cidr) { const [ip, bits] = String(cidr).split('/'), b = Number(bits); if (!isIp(ip) || !/^\d+$/.test(bits ?? '') || b < 8 || b > 29) fail('bad-range', 'Type an address range such as 10.50.0.0/16.'); const size = 2 ** (32 - b), start = num(ip); if (start % size) fail('bad-range', `${cidr} does not start on a network boundary.`); return [start, start + size - 1]; }
  const machine = (sys, id) => Object.hasOwn(sys.machines, id) ? sys.machines[id] : fail('no-machine', `There is no machine named ${id}.`), vmOf = (sys, id) => sys.vms.find(v => v.name === id);

  /* ---------- power, links and reachability ---------- */
  function isOn(sys, id, net) { const vm = vmOf(sys, id); if (vm) return vm.running && isOn(sys, 'VMH-01', net); return net?.machines?.[id] !== false && net?.devices?.[RACK[id]]?.power !== false; }
  /** Which network a machine is plugged into. */
  function segment(sys, id, net) {
    const no = reason => ({name: null, reason}); if (!isOn(sys, id, net)) return no(`${id} has no power.`); if (!machine(sys, id).nic.enabled) return no('The network adapter is disabled.');
    const rackHost = net?.hosts?.[id] ?? RACK[id];
    if (!rackHost) return {name: 'staff'}; if (!net?.devices) return {name: GUESTS.includes(id) ? 'guest' : 'staff'};
    const r = E.reach(net, rackHost, UPLINK); if (!r.ok) return {...no(r.stop.message), linked: E.linkUp(net, `${rackHost}/1`)}; // The port can have a link and still lead nowhere.
    return {name: Object.keys(NETWORKS).find(n => NETWORKS[n].vlans.includes(r.vlan)) ?? `vlan ${r.vlan}`};
  }
  /** The settings a machine is really using now, or null when it is not on any network. */
  const address = (sys, id, net) => { const at = segment(sys, id, net); return at.name ? settingsOn(sys, id, at) : null; };
  /** What the machine itself shows: as address(), but also when its port has a link that leads nowhere. Null means no link. */
  const present = (sys, id, net) => { const at = segment(sys, id, net); return at.name || at.linked ? settingsOn(sys, id, at) : null; };
  function settingsOn(sys, id, at) {
    const m = machine(sys, id); if (!m.nic.dhcp) return {ip: m.nic.ip, mask: m.nic.mask, gateway: m.nic.gateway, dns: m.nic.dns, dhcp: false, segment: at.name};
    if (m.lease && m.lease.segment === at.name) return {...m.lease, dhcp: true}; const n = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 60000, 7);
    return {ip: `169.254.${1 + Math.floor(n / 254)}.${1 + n % 254}`, mask: '255.255.0.0', gateway: '', dns: '', dhcp: true, auto: true, segment: at.name};
  }
  const ownerOf = (sys, ip, net) => Object.keys(sys.machines).find(id => address(sys, id, net)?.ip === ip);
  const RESOLVER = '198.51.100.53'; // Stands in for the internet provider's DNS server.
  /** Can traffic from a machine reach an address? `service` is a key of PrempehGateway.SERVICES. When FW-01 was involved, `flow` and `verdict` say what it decided. */
  function connect(sys, id, ip, net, service = 'icmp') {
    const no = (code, message) => ({ok: false, code, message}), here = address(sys, id, net); if (!here) return no('no-link', 'PING: transmit failed. General failure.');
    if (ip === here.ip || ip.startsWith('127.')) return {ok: true, hops: [ip], owner: id}; const quiet = no('timeout', 'Request timed out.'), lost = no('unreachable', `Reply from ${here.ip}: Destination host unreachable.`);
    const router = NETWORKS[here.segment], inside = sameNet(here.ip, ip, here.mask);
    const owner = ownerOf(sys, ip, net), there = owner && address(sys, owner, net);
    if (inside) { if (router?.gateway === ip) return net?.edge?.gateway === false || !G.interfaces(sys, 'firewall', net?.edge).find(p => p.id === here.segment).up ? lost : {ok: true, hops: [ip]}; return there?.segment === here.segment && sameNet(there.ip, here.ip, there.mask) ? {ok: true, hops: [ip], owner} : lost; }
    if (!here.gateway) return no('no-route', 'PING: transmit failed. General failure.'); if (!router || here.gateway !== router.gateway || !sameNet(here.ip, router.base, MASK)) return lost;
    const flow = {from: here.segment, src: here.ip, dst: ip, service}, verdict = G.decide(sys, flow, net?.edge), tell = r => ({...r, flow, verdict});
    if (!verdict.ok) return tell(verdict.code === 'no-route' ? no('unreachable', `Reply from ${verdict.at}: Destination net unreachable.`) : quiet);
    if (verdict.to === 'self' || Object.values(OUTSIDE).includes(ip) || verdict.hops.at(-1) === '10.20.0.1' || ip === '192.0.2.1') return tell({ok: true, hops: verdict.hops});
    const cloud = sys.cloud.instances.find(i => i.ip === ip); if (cloud) return tell(here.segment === 'staff' && cloudReachable(sys, cloud) ? {ok: true, hops: [here.gateway, sys.cloud.sites[cloud.site].range.split('/')[0].replace(/0$/, '1'), ip], cloud: cloud.name} : quiet);
    return tell(there?.segment === verdict.to && there.gateway === NETWORKS[verdict.to].gateway ? {ok: true, hops: verdict.hops, owner} : quiet);
  }

  /** Remember what FW-01 decided, in its traffic log. */
  const note = (sys, r) => r?.verdict ? G.record(sys, r.flow, r.verdict) : sys;
  /** Can this machine reach services on the internet, such as the cloud portal? */
  const online = (sys, id, net, service = 'https') => { const here = address(sys, id, net); return Boolean(here && NETWORKS[here.segment]) && G.decide(sys, {from: here.segment, src: here.ip, dst: RESOLVER, service}, net?.edge).ok; };

  /* ---------- DNS ---------- */
  const SUFFIX = '.' + D.DOMAIN.dns, short = name => { const n = low(name).replace(/\.$/, ''); return n === D.DOMAIN.dns ? '@' : n.endsWith(SUFFIX) ? n.slice(0, -SUFFIX.length) : n; };
  /** Ask the machine's DNS server. Never uses the machine's own cache. */
  function lookup(sys, id, name, net) {
    const no = (code, message, server = '') => ({ok: false, code, message, server}), here = address(sys, id, net); if (!here) return no('no-link', 'The network is not connected.'); if (!here.dns) return no('no-server', 'No DNS server is set.');
    const full = low(name).replace(/\.$/, ''), local = !full.includes('.') || full === D.DOMAIN.dns || full.endsWith(SUFFIX), missing = no('nxdomain', `Non-existent domain`, here.dns);
    if (here.dns === NETWORKS.guest.gateway) { if (!connect(sys, id, here.dns, net).ok) return no('timeout', 'DNS request timed out.', here.dns); if (!local && !G.decide(sys, {from: 'self', dst: RESOLVER, service: 'dns'}, net?.edge).ok) return no('timeout', 'DNS request timed out.', here.dns); return !local && OUTSIDE[full] ? {ok: true, ip: OUTSIDE[full], name: full, server: here.dns, chain: []} : missing; }
    const path = connect(sys, id, here.dns, net); if (!path.ok || path.owner !== 'DC-01' || !sys.machines['DC-01'].services.DNS) return no('timeout', 'DNS request timed out.', here.dns);
    if (!local) { if (!sys.dns.forwarder) return missing; if (!online(sys, 'DC-01', net, 'dns')) return no('timeout', 'DNS request timed out.', here.dns); return OUTSIDE[full] ? {ok: true, ip: OUTSIDE[full], name: full, server: here.dns, chain: []} : missing; }
    let at = short(full); const chain = [];
    for (let i = 0; i < 8; i++) { const r = sys.dns.records.find(x => x.name === at); if (!r) return missing; if (r.type === 'A') return {ok: true, ip: r.value, name: at === '@' ? D.DOMAIN.dns : at + SUFFIX, server: here.dns, chain}; chain.push(at + SUFFIX); at = short(r.value); }
    return missing;
  }
  /** Turn a name or address into an address, the way programs on the machine do: cache first, then DNS. */
  function resolve(sys, id, name, net) {
    const n = low(name); if (isIp(n)) return {ok: true, ip: n, name: n, sys}; if (n === 'localhost' || n === low(id)) return {ok: true, ip: address(sys, id, net)?.ip ?? '127.0.0.1', name: n, sys};
    const kept = machine(sys, id).cache?.[n]; if (kept) return {ok: true, ip: kept, name: n, cached: true, sys};
    const r = lookup(sys, id, n, net); return r.ok ? {...r, sys: edit(sys, s => { (s.machines[id].cache ??= {})[n] = r.ip; })} : {...r, sys};
  }
  const flush = (sys, id) => edit(sys, s => { s.machines[id].cache = {}; });
  function cleanRecord(sys, r, except) {
    const name = short(r.name || '@'), type = r.type === 'CNAME' ? 'CNAME' : 'A', value = low(r.value).replace(/\.$/, '');
    if (name !== '@' && !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) fail('bad-name', 'Use letters, numbers and hyphens for the host name.'); if (type === 'A' ? !isIp(value) : !/^[a-z0-9.-]{1,120}$/.test(value)) fail('bad-value', type === 'A' ? 'Type a valid IPv4 address, such as 10.20.10.40.' : 'Type the name this alias should point to.');
    if (sys.dns.records.some((x, i) => i !== except && x.name === name)) fail('name-taken', `A record named ${name} already exists in ${D.DOMAIN.dns}.`); return {name, type, value};
  }
  const setRecord = (sys, record, index = -1) => { const r = cleanRecord(sys, record, index); return edit(sys, s => { if (index < 0) s.dns.records.push(r); else s.dns.records[index] = r; }); };
  const removeRecord = (sys, index) => edit(sys, s => { s.dns.records.splice(index, 1); }), setForwarder = (sys, on) => edit(sys, s => { s.dns.forwarder = Boolean(on); });
  const register = (sys, id, net) => { const a = address(sys, id, net); if (!machine(sys, id).joined || !a || a.auto || !domainUp(sys, id, net)) return sys; return edit(sys, s => { s.dns.records = s.dns.records.filter(r => r.name !== low(id)); s.dns.records.push({name: low(id), type: 'A', value: a.ip}); }); };
  /** A joined machine finds its domain controller through DNS, so either one failing makes the domain unavailable. */
  const domainUp = (sys, id, net) => { if (!machine(sys, id).joined || !isOn(sys, 'DC-01', net) || !sys.machines['DC-01'].services['Active Directory']) return false; if (id === 'DC-01') return true; const r = lookup(sys, id, D.DOMAIN.dns, net); return r.ok && connect(sys, id, r.ip, net).owner === 'DC-01'; };
  /** In a training building the zone starts empty, and each joined computer adds itself the first time it can reach the domain. Only once, so a record deleted later stays deleted. */
  const enroll = (sys, net) => !sys.deployment?.registered ? sys : Object.keys(sys.machines).reduce((all, id) => {
    if (all.deployment.registered[id] || !all.machines[id].joined) return all; const a = address(all, id, net); if (!a || a.auto || !domainUp(all, id, net)) return all;
    return edit(all.dns.records.some(r => r.name === low(id)) ? all : register(all, id, net), s => { s.deployment.registered[id] = true; });
  }, sys);
  /** Read-only checks of the domain controller, in the order to fix them. Each is {id, area: 'ad' or 'dns', name, state: 'ok', 'warn', 'bad' or 'skip', detail}. Changes nothing. */
  function domainHealth(sys, dir, net) {
    const id = 'DC-01', host = low(id) + SUFFIX, out = [], put = (key, area, name, state, detail) => out.push({id: key, area, name, state, detail}), here = address(sys, id, net), {DNS: dns, 'Active Directory': ad} = machine(sys, id).services;
    if (!isOn(sys, id, net)) return [['Connectivity', 'ad', 'Network and name'], ['Advertising', 'ad', 'Found as a domain controller'], ['MachineAccount', 'ad', 'Computer account'], ['Services', 'ad', 'Services'], ['DnsService', 'dns', 'DNS service'], ['DnsClient', 'dns', 'DNS setting on this server'], ['DnsRecords', 'dns', 'Domain records'], ['DnsForwarder', 'dns', 'Internet names']].map(([key, area, name], i) => ({id: key, area, name, state: i ? 'skip' : 'bad', detail: `${id} has no power.`}));
    const asks = Boolean(here?.dns) && connect(sys, id, here.dns, net).owner === id, ask = name => lookup(sys, id, name, net), own = name => { const r = ask(name); return r.ok ? r.ip === here.ip ? '' : `${name} points to ${r.ip}, but ${id} uses ${here.ip}.` : `${name} has no address in DNS.`; };
    const ready = here && dns && asks, waiting = !here ? `${id} is not on the network.` : !dns ? 'The DNS service is stopped.' : `${id} does not use itself for DNS.`, hostWrong = ready && own(host), rootWrong = ready && own(D.DOMAIN.dns);
    put('Connectivity', 'ad', 'Network and name', !ready || hostWrong ? 'bad' : 'ok', !here ? segment(sys, id, net).reason ?? waiting : !ready ? `${host} could not be looked up. ${waiting}` : hostWrong || `${host} is ${here.ip}.`);
    put('Advertising', 'ad', 'Found as a domain controller', !ready || !ad || rootWrong ? 'bad' : 'ok', !ad ? 'The Active Directory service is stopped, so nobody can sign in to the domain.' : !ready ? `Computers cannot find the domain. ${waiting}` : rootWrong || `Computers that look up ${D.DOMAIN.dns} find ${id}.`);
    const account = D.list(dir).find(o => o.type === 'computer' && o.name === id), placed = account && dir.objects[account.parent].name === 'Domain Controllers'; put('MachineAccount', 'ad', 'Computer account', placed ? 'ok' : 'bad', placed ? `${id} is in Domain Controllers.` : `${id} is missing from Domain Controllers.`);
    const stopped = [!ad && 'Active Directory', !dns && 'DNS'].filter(Boolean); put('Services', 'ad', 'Services', stopped.length ? 'bad' : 'ok', stopped.length ? `Stopped: ${stopped.join(', ')}.` : 'Active Directory and DNS are running.');
    put('DnsService', 'dns', 'DNS service', dns ? 'ok' : 'bad', dns ? 'Running.' : 'Stopped.');
    put('DnsClient', 'dns', 'DNS setting on this server', !here ? 'skip' : asks ? 'ok' : 'bad', !here ? waiting : asks ? `${id} asks itself, at ${here.dns}.` : `${id} asks ${here.dns || 'no server'}. It should ask itself, at ${here.ip}.`);
    put('DnsRecords', 'dns', 'Domain records', !ready ? 'skip' : hostWrong || rootWrong ? 'bad' : 'ok', !ready ? waiting : [hostWrong, rootWrong].filter(Boolean).join(' ') || `${D.DOMAIN.dns} and ${host} point to ${here.ip}.`);
    const outside = ready && sys.dns.forwarder && online(sys, id, net, 'dns'); put('DnsForwarder', 'dns', 'Internet names', !ready ? 'skip' : outside ? 'ok' : 'warn', !ready ? waiting : !sys.dns.forwarder ? 'Forwarding is off, so only company names are answered.' : outside ? 'Forwarded to the internet provider.' : 'The internet cannot be reached. Company names still work.');
    return out;
  }

  /* ---------- DHCP and adapter settings ---------- */
  function cleanScope(s) {
    const base = NETWORKS[s.network]?.base; if (!base) fail('bad-scope', 'Choose the staff or guest network.'); for (const [k, what] of [['start', 'start address'], ['end', 'end address'], ['gateway', 'router'], ['dns', 'DNS server']]) if (!isIp(s[k])) fail('bad-scope', `Type a valid ${what}.`);
    if (!sameNet(s.start, base, MASK) || !sameNet(s.end, base, MASK)) fail('bad-scope', `The address range must be inside ${base}/24.`); if (num(s.start) > num(s.end)) fail('bad-scope', 'The start address must come before the end address.');
    return {name: String(s.name || 'Scope').slice(0, 40), network: s.network, start: s.start, end: s.end, gateway: s.gateway, dns: s.dns, active: Boolean(s.active)};
  }
  const setScope = (sys, index, change) => { const old = sys.dhcp.scopes[index] ?? {reservations: {}, leases: {}}, clean = cleanScope({...old, ...change}); if (sys.dhcp.scopes.some((s, i) => i !== index && s.network === clean.network)) fail('bad-scope', 'That network already has a scope.'); return edit(sys, s => { s.dhcp.scopes[index] = {...copy(old), ...clean}; }); };
  const removeScope = (sys, index) => edit(sys, s => { s.dhcp.scopes.splice(index, 1); });
  function reserve(sys, index, id, ip) { const s = sys.dhcp.scopes[index]; machine(sys, id); if (ip && (!isIp(ip) || !sameNet(ip, NETWORKS[s.network].base, MASK))) fail('bad-address', 'The reserved address must be inside the scope’s network.'); if (ip && Object.entries({...s.reservations}).some(([m, x]) => m !== id && x === ip)) fail('address-taken', `${ip} is already reserved.`); return edit(sys, n => { if (ip) n.dhcp.scopes[index].reservations[id] = ip; else delete n.dhcp.scopes[index].reservations[id]; }); }
  function release(sys, id) { return edit(sys, s => { s.machines[id].lease = null; s.dhcp.scopes.forEach(x => { delete x.leases[id]; }); }); }
  /** Ask for an address. Always returns the new state, plus whether a server answered. */
  function renew(sys, id, net, now = Date.now()) {
    const m = machine(sys, id), at = segment(sys, id, net), no = (code, message, state = sys) => ({ok: false, code, message, sys: state}); if (!m.nic.dhcp) return no('static', 'The operation failed as no adapter is in the state permissible for this operation.'); if (!at.name && !at.linked) return no('no-link', `No operation can be performed while the network cable is unplugged. ${at.reason}`);
    const none = no('no-server', 'An error occurred while renewing interface Ethernet: unable to contact your DHCP server. Request has timed out.', release(sys, id)), index = sys.dhcp.scopes.findIndex(s => s.network === at.name), scope = sys.dhcp.scopes[index];
    if (at.name === 'guest' && !G.relays(sys, net?.edge)) return none;
    if (segment(sys, 'DC-01', net).name !== 'staff' || !sys.machines['DC-01'].services.DHCP || !scope?.active) return none; // The server must be on the network too.
    const used = new Set([...Object.entries(scope.leases), ...Object.entries(scope.reservations)].filter(([k]) => k !== id).map(([, ip]) => ip).concat(Object.values(sys.machines).filter(x => !x.nic.dhcp).map(x => x.nic.ip)));
    let ip = scope.reservations[id] ?? scope.leases[id] ?? null; if (!scope.reservations[id] && ip && (num(ip) < num(scope.start) || num(ip) > num(scope.end) || used.has(ip))) ip = null; for (let n = num(scope.start); !ip && n <= num(scope.end); n++) if (!used.has(dotted(n))) ip = dotted(n); if (!ip) return none;
    const next = edit(release(sys, id), s => { s.dhcp.scopes[index].leases[id] = ip; s.machines[id].lease = {ip, mask: MASK, gateway: scope.gateway, dns: scope.dns, segment: at.name, time: now}; }); return {ok: true, ip, sys: register(next, id, net)};
  }
  /** What a machine does when it starts or its cable changes: ask for an address if it has none that fits. */
  const boot = (sys, id, net) => { const a = address(sys, id, net); return a?.auto ? renew(sys, id, net).sys : sys; };
  function setNic(sys, id, change, net) {
    const old = machine(sys, id).nic, n = {...old, ...change}; if (!n.dhcp) { if (!isIp(n.ip)) fail('bad-address', 'Type a valid IP address.'); if (!isMask(n.mask)) fail('bad-address', 'Type a valid subnet mask, such as 255.255.255.0.'); for (const k of ['gateway', 'dns']) if (n[k] && !isIp(n[k])) fail('bad-address', `Type a valid ${k === 'dns' ? 'DNS server' : 'default gateway'}, or leave it empty.`); const other = ownerOf(sys, n.ip, net); if (n.enabled && other && other !== id) fail('address-taken', `Windows has detected an IP address conflict. ${n.ip} is already used by another computer on this network.`); }
    const next = edit(n.dhcp ? sys : release(sys, id), s => { s.machines[id].nic = {enabled: Boolean(n.enabled), dhcp: Boolean(n.dhcp), ip: n.ip || '', mask: n.mask || '', gateway: n.gateway || '', dns: n.dns || ''}; s.machines[id].cache = {}; }); return register(boot(next, id, net), id, net);
  }
  const setService = (sys, id, name, on) => { if (!Object.hasOwn(machine(sys, id).services, name)) fail('no-service', 'The specified service does not exist as an installed service.'); return edit(sys, s => { s.machines[id].services[name] = Boolean(on); if (on && later(s, id, name)) delete s.deployment.later; }); };
  /** True for a service that a training building leaves off until a later lab. Once started, it is like any other. */
  const later = (sys, id, name) => id === 'DC-01' && Boolean(sys.deployment?.later) && sys.deployment.later === name;

  /* ---------- sign-in ---------- */
  /** Returns {ok, code, message, user, dir, sys}. Keep dir and sys: they count failed attempts and remember cached sign-ins. */
  function signIn(sys, dir, id, logon, password, role, net) {
    const m = machine(sys, id), text = String(logon).trim(), back = (r, extra = {}) => ({dir, sys, ...r, ...extra}), wrong = {ok: false, code: 'bad-credentials', message: 'The user name or password is incorrect. Try again.', user: null};
    const mine = text.startsWith('.\\') ? text.slice(2) : low(text).startsWith(low(id) + '\\') ? text.slice(id.length + 1) : !m.joined ? text : null;
    if (mine !== null) { if (role === 'domain-controller') return back({ok: false, code: 'not-allowed', message: 'Domain controllers have no local accounts. Sign in with a domain account.', user: null}); return low(mine) === LOCAL.logon && password === LOCAL.password ? back({ok: true, code: 'ok', message: '', user: {id: 'local', name: 'Local administrator', logon: LOCAL.logon, local: true}, token: {id: 'local', groups: [], admin: true}}) : back(wrong); }
    if (!domainUp(sys, id, net)) {
      const name = text.split('\\').at(-1).split('@')[0], known = Object.values(m.cached ?? {}).find(u => low(u.logon) === low(name)); if (!known) return back({ok: false, code: 'no-domain', message: `We can’t sign you in with this credential because your domain isn’t available. Make sure this device is connected to your organization’s network and try again.`, user: null});
      return D.matches(known.id, password, known.secret) ? back({ok: true, code: 'cached', message: '', user: {id: known.id, name: known.name, logon: known.logon}, token: known.token}) : back(wrong);
    }
    const r = D.signIn(dir, text, password, role); if (!r.ok) return {ok: false, code: r.code, message: r.message, user: r.user, dir: r.state, sys}; return {...enter(sys, r.state, id, r.user.id), ok: true, code: 'ok', message: ''};
  }
  /** Start a domain user's session: work out their groups and remember them on this machine. */
  function enter(sys, dir, id, user) { const u = D.get(dir, user), token = D.tokenOf(dir, user); return {dir, user: u, token, sys: edit(sys, s => { (s.machines[id].cached ??= {})[user] = {id: user, name: u.name, logon: u.logon, secret: u.secret, token}; })}; }

  /* ---------- files and permissions ---------- */
  const file = (sys, id) => Object.hasOwn(sys.files.nodes, id) ? sys.files.nodes[id] : fail('not-found', 'The system cannot find the file specified.'), inside = (sys, id) => Object.values(sys.files.nodes).filter(n => n.parent === id).sort((a, b) => (a.type === b.type ? 0 : a.type === 'folder' ? -1 : 1) || a.name.localeCompare(b.name));
  const holds = (token, who) => who === 'everyone' || who === token.id || token.groups.includes(who);
  const level = (acl, token) => { const mine = acl.filter(a => holds(token, a.who)), top = Math.max(0, ...mine.filter(a => !a.deny).map(a => a.level)); return Math.min(top, ...mine.filter(a => a.deny).map(a => a.level - 1)); };
  /** The permission list in force on a file or folder: its own entries, then those it inherits. */
  function entries(sys, id) { const out = []; for (let n = file(sys, id), first = true; n; n = n.inherit && n.parent ? sys.files.nodes[n.parent] : null, first = false) out.push(...n.acl.map((a, index) => ({...a, index, inherited: !first, from: n.name}))); return out; }
  /** Effective access is the stricter of the share permission and the file permission. A deny always wins over an allow. */
  function access(sys, id, token, share = null) {
    const ntfs = level(entries(sys, id), token), via = share && sys.files.shares.find(s => s.name === share), over = via ? level(via.acl, token) : 3; return {level: Math.min(ntfs, over), ntfs, share: via ? over : null};
  }
  const volumeOk = (sys, now = Date.now()) => storageStatus(sys, now).state !== 'Failed';
  const DENIED = 'Access is denied. You do not have permission to open this. Contact your network administrator to request access.';
  /** Open \\FS-01 from another machine. Checks name, network, server, share and permission, in that order. */
  function openShare(sys, id, share, token, net) {
    const r = resolve(sys, id, 'FS-01', net), next = r.sys, missing = {ok: false, code: 'no-path', message: `Windows cannot access \\\\FS-01${share ? '\\' + share : ''}. Check the spelling of the name. Otherwise, there might be a problem with your network.`, sys: next};
    if (!r.ok || connect(next, id, r.ip, net, 'smb').owner !== 'FS-01' || !next.machines['FS-01'].services['File Sharing']) return missing; if (!domainUp(next, id, net) || token.id === 'local') return {ok: false, code: 'no-logon', message: 'The user name or password is incorrect. Sign in with a domain account to use \\\\FS-01.', sys: next};
    if (!share) return {ok: true, sys: next}; const s = next.files.shares.find(x => low(x.name) === low(share)); if (!s || !volumeOk(next)) return missing; return access(next, s.node, token, s.name).level ? {ok: true, sys: next, node: s.node, share: s.name} : {ok: false, code: 'denied', message: DENIED, sys: next};
  }
  const cleanFile = (sys, parent, name, except) => { const n = String(name ?? '').trim(); if (!n || n.length > 80 || /[\\/:*?"<>|\u0000-\u001f]/.test(n)) fail('bad-name', 'A file name can’t be empty or contain any of these characters: \\ / : * ? " < > |'); if (inside(sys, parent).some(x => x.id !== except && low(x.name) === low(n))) fail('name-taken', `This location already contains something named ${n}.`); return n; };
  const need = (sys, id, token, share, wanted) => { if (!volumeOk(sys)) fail('offline', 'D:\\ is not accessible. The volume is offline.'); if (access(sys, id, token, share).level < wanted) fail('denied', 'Access is denied. You need permission to perform this action.'); };
  function readFile(sys, id, token, share = null) { need(sys, id, token, share, 1); return file(sys, id).content ?? ''; }
  function writeFile(sys, id, content, token, share = null) { need(sys, id, token, share, 2); return edit(sys, s => { s.files.nodes[id].content = String(content).slice(0, 4000); }); }
  function newFile(sys, parent, type, name, token, share = null) { need(sys, parent, token, share, 2); const n = cleanFile(sys, parent, name), id = `f${sys.files.next}`; return {id, sys: edit(sys, s => { s.files.next++; s.files.nodes[id] = {id, name: n, type, parent, inherit: true, acl: [], ...(type === 'file' ? {content: ''} : {})}; })}; }
  function removeFile(sys, id, token, share = null) { const f = file(sys, id); if (!f.parent) fail('protected', 'The volume cannot be deleted.'); need(sys, id, token, share, 2); if (sys.files.shares.some(s => s.node === id)) fail('shared', 'Stop sharing this folder before you delete it.'); if (inside(sys, id).length) fail('not-empty', 'The folder is not empty.'); return edit(sys, s => { delete s.files.nodes[id]; }); }
  const cleanAcl = acl => acl.map(a => { if (![1, 2, 3].includes(a.level)) fail('bad-permission', 'Choose Read, Modify or Full control.'); return {who: String(a.who), level: a.level, deny: Boolean(a.deny)}; });
  const setAcl = (sys, id, acl, inherit) => { file(sys, id); return edit(sys, s => { s.files.nodes[id].acl = cleanAcl(acl); if (inherit !== undefined) s.files.nodes[id].inherit = Boolean(inherit); }); };
  function setShare(sys, id, name, acl) { const n = String(name ?? '').trim(), f = file(sys, id); if (f.type !== 'folder') fail('bad-share', 'Only folders can be shared.'); if (!/^[\w $-]{1,40}$/.test(n)) fail('bad-share', 'Use letters, numbers, spaces and hyphens for the share name.'); if (sys.files.shares.some(s => s.node !== id && low(s.name) === low(n))) fail('name-taken', `The share name ${n} is already in use.`); return edit(sys, s => { s.files.shares = s.files.shares.filter(x => x.node !== id); s.files.shares.push({name: n, node: id, acl: cleanAcl(acl)}); }); }
  const removeShare = (sys, id) => edit(sys, s => { s.files.shares = s.files.shares.filter(x => x.node !== id); });

  /* ---------- storage on FS-01 ---------- */
  const REBUILD = 20000;
  function storageStatus(sys, now = Date.now()) {
    const s = sys.storage, disks = s.disks.map(d => ({...d, health: d.health === 'Rebuilding' && now >= d.ready ? 'Healthy' : d.health})), good = disks.filter(d => d.health === 'Healthy').length;
    return {disks, state: s.lost || !good ? 'Failed' : good < disks.length ? disks.some(d => d.health === 'Rebuilding') ? 'Rebuilding' : 'Degraded' : 'Healthy', lost: s.lost};
  }
  const settle = (sys, now) => edit(sys, s => { s.storage.disks = storageStatus(sys, now).disks; });
  function failDisk(sys, index, now = Date.now()) { return edit(settle(sys, now), s => { s.storage.disks[index].health = 'Failed'; if (!s.storage.disks.some(d => d.health === 'Healthy')) { s.storage.lost = true; const root = s.files.root; for (const id of Object.keys(s.files.nodes)) if (id !== root) delete s.files.nodes[id]; } }); }
  function replaceDisk(sys, index, now = Date.now()) { const next = settle(sys, now); if (next.storage.disks[index].health !== 'Failed') fail('disk-ok', 'Only a failed disk needs replacing.'); return edit(next, s => { const d = s.storage.disks[index]; d.serial = `LAB-${1000 + s.storage.swaps++}`; if (s.storage.lost) d.health = 'New'; else { d.health = 'Rebuilding'; d.ready = now + REBUILD; } }); }
  /** After both disks are lost, two new disks make an empty mirror. The files only come back from a backup. */
  function createVolume(sys, now = Date.now()) { if (!sys.storage.lost) fail('volume-ok', 'The volume already exists.'); if (sys.storage.disks.some(d => d.health !== 'New')) fail('need-disks', 'Replace both failed disks first.'); return edit(sys, s => { s.storage.disks.forEach(d => { d.health = 'Healthy'; }); s.storage.lost = false; void now; }); }

  /* ---------- virtual machines on VMH-01 ---------- */
  const HOST_MEMORY = 32, vmAt = (sys, name) => { const i = sys.vms.findIndex(v => v.name === name); return i < 0 ? fail('no-vm', 'This virtual machine no longer exists.') : i; };
  function setVm(sys, name, running, net) {
    const i = vmAt(sys, name), vm = sys.vms[i]; if (!isOn(sys, 'VMH-01', net)) fail('no-host', 'VMH-01 has no power.');
    if (running && !vm.running) { const free = HOST_MEMORY - 8 - sys.vms.filter(v => v.running).reduce((a, v) => a + v.memory, 0); if (vm.memory > free) fail('no-memory', `${name} could not start. Not enough memory: it needs ${vm.memory} GB and VMH-01 has ${free} GB free.`); }
    const next = edit(sys, s => { s.vms[i].running = Boolean(running); if (running && !vm.running) s.linux[name] = L.reboot(s.linux[name]); }); return running ? boot(next, name, net) : next;
  }
  function createVm(sys, {name, memory, cpus}, net) { const n = String(name ?? '').trim().toUpperCase(); if (!/^[A-Z][A-Z0-9-]{1,14}$/.test(n)) fail('bad-name', 'Use 2 to 15 letters, numbers and hyphens, starting with a letter.'); if (Object.hasOwn(sys.machines, n)) fail('name-taken', `The name ${n} is already in use.`); if (![1, 2, 4, 8, 16, 32].includes(memory) || ![1, 2, 4].includes(cpus)) fail('bad-size', 'Choose memory and processors from the lists.'); if (!isOn(sys, 'VMH-01', net)) fail('no-host', 'VMH-01 has no power.'); if (sys.vms.length >= 6) fail('full', 'VMH-01 has no disk space for another virtual machine.'); return edit(sys, s => { s.vms.push({name: n, memory, cpus, running: false, checkpoints: []}); s.machines[n] = {joined: false, os: 'Linux', nic: {enabled: true, dhcp: true, ip: '', mask: '', gateway: '', dns: ''}, lease: null, services: {}}; s.linux[n] = L.create(n); }); }
  function resizeVm(sys, name, memory) { const i = vmAt(sys, name); if (sys.vms[i].running) fail('running', 'Turn off the virtual machine before changing its memory.'); return edit(sys, s => { s.vms[i].memory = memory; }); }
  function removeVm(sys, name) { const i = vmAt(sys, name); if (sys.vms[i].running) fail('running', 'Turn off the virtual machine before deleting it.'); if (name === 'LNX-01') fail('protected', 'LNX-01 runs the intranet for this lab, so it cannot be deleted.'); return edit(release(sys, name), s => { s.vms.splice(i, 1); delete s.machines[name]; delete s.linux[name]; }); }
  const checkpoint = (sys, name, now = Date.now()) => { const i = vmAt(sys, name); return edit(sys, s => { s.vms[i].checkpoints.push({time: now, data: s.linux[name]}); s.vms[i].checkpoints = s.vms[i].checkpoints.slice(-3); }); };
  const revert = (sys, name, index) => { const i = vmAt(sys, name), c = sys.vms[i].checkpoints[index] ?? fail('no-checkpoint', 'That checkpoint no longer exists.'); return edit(sys, s => { s.linux[name] = L.reboot(copy(c.data)); }); };
  /** Is the intranet page answering for this machine? */
  function web(sys, id, name, net) { const r = resolve(sys, id, name, net); if (!r.ok) return {ok: false, sys: r.sys, message: `We can’t connect to the server at ${name}. The name could not be found.`}; const path = connect(r.sys, id, r.ip, net, 'http'); r.sys = note(r.sys, path); if (Object.values(OUTSIDE).includes(r.ip) && path.ok) return {ok: true, sys: r.sys, page: 'Example Domain\n\nThis page stands in for the internet in this training lab.'}; const page = path.ok && path.owner && r.sys.linux[path.owner] ? L.page(r.sys.linux[path.owner]) : null; return page === null ? {ok: false, sys: r.sys, message: `${name} took too long to respond, or refused to connect.`} : {ok: true, sys: r.sys, page}; }

  /* ---------- backup ---------- */
  const SOURCES = Object.freeze({files: 'FS-01 files', linux: 'LNX-01 virtual machine'});
  function runBackup(sys, source, place, net, now = Date.now()) {
    if (!Object.hasOwn(SOURCES, source)) fail('bad-source', 'Choose what to back up.'); if (!isOn(sys, 'VMH-01', net)) fail('no-host', 'The backup server VMH-01 has no power.'); const log = (ok, message) => ({ok, message, sys: edit(sys, s => { s.backup.log.unshift({time: now, source, place, ok, message}); s.backup.log = s.backup.log.slice(0, 20); })});
    if (source === 'files' && (!isOn(sys, 'FS-01', net) || !address(sys, 'FS-01', net))) return log(false, 'FS-01 did not respond.'); if (source === 'files' && !volumeOk(sys, now)) return log(false, 'Volume D: on FS-01 is offline.'); if (place === 'cloud' && (!online(sys, 'VMH-01', net) || !Object.values(sys.cloud.sites).some(c => c.connected))) return log(false, 'No cloud connection is up, so the vault cannot be reached.');
    const r = log(true, 'Completed'); return {...r, sys: edit(r.sys, s => { s.backup.points.unshift({id: `b${s.backup.next++}`, time: now, source, place, data: copy(source === 'files' ? {nodes: s.files.nodes, shares: s.files.shares} : s.linux['LNX-01'])}); const same = s.backup.points.filter(p => p.source === source); s.backup.points = s.backup.points.filter(p => p.source !== source || same.indexOf(p) < 4); })};
  }
  const pointAt = (sys, id) => sys.backup.points.find(p => p.id === id) ?? fail('no-point', 'This restore point no longer exists.');
  /** Restore everything in a point, or a single file. A restored file goes back to its folder, or to the volume root if that folder is gone. */
  function restore(sys, id, only, net, now = Date.now()) {
    const p = pointAt(sys, id); if (p.place === 'cloud' && (!online(sys, 'VMH-01', net) || !Object.values(sys.cloud.sites).some(c => c.connected))) fail('no-cloud', 'No cloud connection is up, so this restore point cannot be read.'); if (p.source === 'linux') { if (vmOf(sys, 'LNX-01').running) fail('running', 'Turn off LNX-01 before restoring it.'); return edit(sys, s => { s.linux['LNX-01'] = L.reboot(copy(p.data)); }); }
    if (!isOn(sys, 'FS-01', net)) fail('no-host', 'FS-01 has no power.'); if (!volumeOk(sys, now)) fail('offline', 'Volume D: is offline. Replace the disks and create the volume first.');
    if (!only) return edit(sys, s => { s.files.nodes = copy(p.data.nodes); s.files.shares = copy(p.data.shares); s.files.next = sys.files.next; });
    const f = p.data.nodes[only] ?? fail('not-found', 'That file is not in this restore point.'); return edit(sys, s => { const back = copy(f); if (back.parent && !s.files.nodes[back.parent]) back.parent = s.files.root; if (Object.values(s.files.nodes).some(n => n.id !== only && n.parent === back.parent && low(n.name) === low(back.name))) back.name = back.name.replace(/(\.[^.]*)?$/, ' (restored)$1'); s.files.nodes[only] = back; });
  }

  /* ---------- cloud (simulated AWS and Azure style services) ---------- */
  const site = (sys, id) => sys.cloud.sites[id] ?? fail('bad-site', 'Choose a cloud site.');
  function connectSite(sys, id, range1, key) {
    site(sys, id); const [a, b] = range(range1), [c, d] = range('10.20.0.0/16'); if (a <= d && b >= c) fail('overlap', `${range1} overlaps the office network 10.20.0.0/16, so traffic could not be routed. Choose another range.`); for (const [k, o] of Object.entries(sys.cloud.sites)) if (k !== id && o.range) { const [e, f] = range(o.range); if (a <= f && b >= e) fail('overlap', `${range1} overlaps the network already used by ${o.name}.`); }
    if (sys.cloud.instances.some(i => i.site === id) && site(sys, id).range !== range1) fail('in-use', 'Delete the virtual machines in this network before changing its range.'); if (!key) fail('no-key', 'Type the shared key.');
    return edit(sys, s => { Object.assign(s.cloud.sites[id], {range: range1, connected: key === CLOUD_KEY, status: key === CLOUD_KEY ? 'Connected' : 'Not connected: the shared keys do not match'}); });
  }
  const disconnectSite = (sys, id) => { site(sys, id); return edit(sys, s => { Object.assign(s.cloud.sites[id], {connected: false, status: 'Disconnected'}); }); };
  function addInstance(sys, id, name) { const c = site(sys, id), n = low(name); if (!c.range) fail('no-network', 'Create the network connection first.'); if (!/^[a-z][a-z0-9-]{1,20}$/.test(n)) fail('bad-name', 'Use 2 to 21 letters, numbers and hyphens, starting with a letter.'); if (sys.cloud.instances.some(i => i.name === n)) fail('name-taken', `${n} already exists.`); if (sys.cloud.instances.length >= 6) fail('quota', 'The quota for this training subscription is 6 virtual machines.'); return edit(sys, s => { s.cloud.instances.push({name: n, site: id, ip: dotted(range(c.range)[0] + 10 + s.cloud.next++), running: true, allowOffice: false}); }); }
  const setInstance = (sys, name, change) => edit(sys, s => { const i = s.cloud.instances.find(x => x.name === name) ?? fail('not-found', 'That virtual machine no longer exists.'); for (const k of ['running', 'allowOffice']) if (k in change) i[k] = Boolean(change[k]); }), removeInstance = (sys, name) => edit(sys, s => { s.cloud.instances = s.cloud.instances.filter(i => i.name !== name); });
  const cloudReachable = (sys, i) => i.running && i.allowOffice && sys.cloud.sites[i.site].connected;
  function syncIdentity(sys, dir, net, now = Date.now()) { if (!isOn(sys, 'DC-01', net) || !sys.machines['DC-01'].services['Active Directory']) fail('no-domain', 'The sync could not read the directory, because DC-01 is not available.'); if (!online(sys, 'DC-01', net)) fail('no-cloud', 'DC-01 cannot reach the internet, so the accounts were not copied.'); return edit(sys, s => { s.cloud.identity = {time: now, users: D.list(dir).filter(o => o.type === 'user' && !o.builtin).map(u => ({id: u.id, name: u.name, sign: `${u.logon}@prempehtech.example`, enabled: u.enabled}))}; }); }

  /* ---------- checks on the way out of the building ---------- */
  /** An ordinary computer on this network opening a secure web page. */
  const zoneOnline = (sys, zone, net) => G.decide(sys, {from: zone, src: zone === 'staff' ? '10.20.10.199' : '10.20.20.199', dst: OUTSIDE['www.example.com'], service: 'https'}, net?.edge);
  /** The servers a guest computer could open a connection to. */
  const exposed = (sys, net) => ['DC-01', 'FS-01', 'VMH-01', 'LNX-01'].filter(id => { const ip = sys.machines[id]?.nic.ip; return ip && Object.keys(G.SERVICES).filter(s => s !== 'any').some(service => G.decide(sys, {from: 'guest', src: '10.20.20.199', dst: ip, service}, net?.edge).ok); });

  /* ---------- monitoring ---------- */
  function monitor(sys, dir, net, now = Date.now()) {
    const out = [], put = (id, system, check, state, detail) => out.push({id, system, check, state, detail, acknowledged: state !== 'OK' && sys.acks[id] === state}), servers = ['DC-01', 'FS-01', 'VMH-01'];
    if (net?.edge) {
      for (const [key, name] of [['fibre', 'ISP fibre'], ['transit', 'Router to firewall'], ['gateway', 'Firewall to core']]) {
        const up = net.edge[key];
        put('edge-' + key, name, 'Uplink', up ? 'OK' : 'Critical', up ? 'Connected' : 'Check power and patch leads');
      }
    }
    for (const [zone, name] of Object.entries({staff: 'Staff', guest: 'Guest'})) { const r = zoneOnline(sys, zone, net); put(`internet-${zone}`, 'FW-01', `${name} internet access`, r.ok ? 'OK' : zone === 'staff' ? 'Critical' : 'Warning', r.ok ? 'Working' : r.message); }
    const seen = exposed(sys, net); put('guest-isolation', 'FW-01', 'Guest network kept apart', seen.length ? 'Warning' : 'OK', seen.length ? `Guests can reach ${seen.join(', ')}` : 'Guests cannot reach the servers');
    for (const id of servers) { const on = isOn(sys, id, net), up = on && address(sys, id, net); put(`${id}-up`, id, 'Host', up ? 'OK' : 'Critical', up ? `Responding at ${up.ip}` : on ? 'Powered on but not on the network' : 'No power'); if (on) for (const [name, ok] of Object.entries(sys.machines[id].services)) put(`${id}-${name}`, id, `${name} service`, ok || later(sys, id, name) ? 'OK' : 'Critical', ok ? 'Running' : later(sys, id, name) ? 'Not started yet. Lab 3 starts it.' : 'Stopped'); }
    for (const v of sys.vms) put(`${v.name}-vm`, v.name, 'Virtual machine', isOn(sys, v.name, net) ? 'OK' : v.name === 'LNX-01' ? 'Critical' : 'Warning', isOn(sys, v.name, net) ? 'Running' : 'Off');
    const page = isOn(sys, 'LNX-01', net) && L.page(sys.linux['LNX-01']) !== null; put('web', 'LNX-01', 'Intranet website', page ? 'OK' : 'Critical', page ? 'HTTP 200' : 'No answer on port 80'); const used = isOn(sys, 'LNX-01', net) ? L.diskUsed(sys.linux['LNX-01']) : null; if (used !== null) put('linux-disk', 'LNX-01', 'Disk space', used >= 95 ? 'Critical' : used >= 85 ? 'Warning' : 'OK', `/ is ${used}% full`);
    const st = storageStatus(sys, now).state; put('storage', 'FS-01', 'Mirror on volume D:', {Healthy: 'OK', Failed: 'Critical'}[st] ?? 'Warning', st); for (const s of sys.dhcp.scopes) { const total = num(s.end) - num(s.start) + 1, left = total - Object.keys(s.leases).length; put(`dhcp-${s.network}`, 'DC-01', `DHCP scope ${s.name}`, !s.active ? 'Warning' : left < 1 ? 'Critical' : 'OK', s.active ? `${left} of ${total} addresses free` : 'Not active'); }
    for (const [k, name] of Object.entries(SOURCES)) { const p = sys.backup.points.find(x => x.source === k), old = p && now - p.time > 864e5; put(`backup-${k}`, 'VMH-01', `Backup of ${name}`, !p ? 'Critical' : old ? 'Warning' : 'OK', !p ? 'No restore point exists' : old ? 'Older than 24 hours' : 'Recent restore point'); }
    const locked = D.list(dir).filter(o => o.type === 'user' && o.locked); put('locked', 'DC-01', 'Locked accounts', locked.length ? 'Warning' : 'OK', locked.length ? locked.map(u => u.logon).join(', ') : 'None'); for (const id of Object.keys(net?.hosts ?? RACK)) if (Object.hasOwn(sys.machines, id) && !servers.includes(id) && isOn(sys, id, net)) { const at = segment(sys, id, net), a = address(sys, id, net); put(`${id}-net`, id, 'Network', !a || a.auto ? 'Warning' : 'OK', !a ? at.reason : a.auto ? 'No address from DHCP' : `${a.ip} on the ${at.name} network`); }
    for (const [id, c] of Object.entries(sys.cloud.sites)) if (c.range) put(`cloud-${id}`, c.name, 'Site-to-site connection', c.connected && online(sys, 'VMH-01', net) ? 'OK' : 'Critical', c.connected && !online(sys, 'VMH-01', net) ? 'The office cannot reach the internet' : c.status); return out;
  }
  const acknowledge = (sys, id, state) => edit(sys, s => { s.acks[id] = state; });

  /* ---------- practice faults: something breaks, a colleague reports it, and the player finds out why ---------- */
  const conf = '/etc/nginx/sites-enabled/default', userId = (dir, logon) => D.byLogon(dir, logon)?.id;
  const FAULTS = [
    {id: 'dns-stopped', from: 'Mary Okafor', report: 'Nothing opens by name any more, not even \\\\FS-01.', hint: 'Compare ping by address with ping by name.', make: (s, d) => [setService(flushAll(s), 'DC-01', 'DNS', false), d], fixed: s => s.machines['DC-01'].services.DNS},
    {id: 'dhcp-stopped', from: 'Reception', report: 'FRONT says it is connected, but it can’t reach anything.', hint: 'Look at the address that ipconfig shows on FRONT.', make: (s, d) => [setService(release(s, 'FRONT'), 'DC-01', 'DHCP', false), d], fixed: (s, d, net) => s.machines['DC-01'].services.DHCP && address(s, 'FRONT', net)?.auto !== true},
    {id: 'wrong-record', from: 'Priya Nair', report: 'The file server is up, but \\\\FS-01 won’t open from any computer.', hint: 'Ask DNS for the address of fs-01, then check that address on the server.', make: (s, d) => [edit(flushAll(s), x => { x.dns.records = x.dns.records.filter(r => r.name !== 'fs-01').concat({name: 'fs-01', type: 'A', value: '10.20.10.66'}); }), d], fixed: (s, d, net) => lookup(s, 'ADMIN', 'fs-01', net).ip === address(s, 'FS-01', net)?.ip},
    {id: 'web-config', from: 'Daniel Reyes', report: 'The intranet page stopped loading after last night’s change.', hint: 'On LNX-01, read the nginx log and test the configuration.', make: (s, d) => [edit(s, x => { const l = x.linux['LNX-01']; l.files[conf].c = l.files[conf].c.replace(/(listen\s+\d+);/, '$1'); x.linux['LNX-01'] = L.service(l, 'nginx', 'restart').state; }), d], fixed: s => L.page(s.linux['LNX-01']) !== null},
    {id: 'web-disk', from: 'Monitoring', report: 'LNX-01 is nearly out of disk space, and the intranet is down.', hint: 'Use df -h, then du -h on the folders under /var/log.', make: (s, d) => [edit(s, x => { const l = x.linux['LNX-01']; l.files['/var/log/app/debug.log'] = {...(l.files['/var/log/app/debug.log'] ?? {t: 'f', o: 'root', g: 'root', m: 0o644, c: 'debug: request served\n'}), size: 30000}; x.linux['LNX-01'] = L.service(l, 'nginx', 'restart').state; }), d], fixed: s => L.diskUsed(s.linux['LNX-01']) < 85 && L.page(s.linux['LNX-01']) !== null},
    {id: 'disk', from: 'Monitoring', report: 'FS-01 raised a storage warning. Files still open normally.', hint: 'Open Disk Management on FS-01 and look at both disks.', make: (s, d) => [failDisk(s, 1), d], fixed: s => storageStatus(s).state === 'Healthy'},
    {id: 'wrong-dns', from: 'HR supervisor', report: 'HR-03 can’t sign me in. It says the domain isn’t available.', hint: 'Sign in to HR-03 with the local account and check its network settings.', make: (s, d) => [edit(release(s, 'HR-03'), x => { x.machines['HR-03'].nic = {enabled: true, dhcp: false, ip: '10.20.10.77', mask: MASK, gateway: '10.20.10.1', dns: '10.20.10.77'}; x.machines['HR-03'].cache = {}; }), d], fixed: (s, d, net) => domainUp(s, 'HR-03', net)},
    {id: 'sharing', from: 'Mary Okafor', report: 'I can ping FS-01, but the shared folders are gone.', hint: 'A server can answer ping while one of its services is stopped.', make: (s, d) => [setService(s, 'FS-01', 'File Sharing', false), d], fixed: s => s.machines['FS-01'].services['File Sharing']},
    {id: 'locked', from: 'Mary Okafor', report: 'I mistyped my password a few times, and now it won’t accept the right one.', hint: 'Find the account in Active Directory and open its Account tab.', make: (s, d) => { const id = userId(d, 'mokafor'); if (!id) return null; const next = copy(d); next.objects[id].locked = true; return [s, next]; }, fixed: (s, d) => { const id = userId(d, 'mokafor'); return !id || !d.objects[id].locked; }},
    {id: 'fw-order', from: 'Mary Okafor', report: 'No website opens for anyone in HR. The intranet still works.', hint: 'Open the traffic log on FW-01 and see which rule dropped the connection. The first matching rule decides.', make: (s, d) => [G.setRule(s, {name: 'Temporary block', action: 'deny', from: 'staff', to: 'outside'}, null, true), d], fixed: s => zoneOnline(s, 'staff').ok, ready: s => !G.of(s).rules.some(r => r.name === 'Temporary block')},
    {id: 'fw-return', from: 'Reception', report: 'Visitors can’t get online. Staff are fine.', hint: 'Run a connection test on FW-01 from KIOSK. Replies need a route back too.', make: (s, d) => { const i = G.of(s).routes.router.findIndex(r => r.dest === '10.20.20.0/24'); return i < 0 ? null : [G.removeRoute(s, 'router', i), d]; }, fixed: s => zoneOnline(s, 'guest').ok},
    {id: 'fw-open', from: 'Priya Nair', report: 'I opened our intranet server from the visitor kiosk. That should not be possible.', hint: 'Look for a rule on FW-01 that allows more than its name suggests. Guests still need the internet.', make: (s, d) => [G.setRule(s, {name: 'Visitor printing', action: 'allow', from: 'guest', to: 'any'}, null, true), d], fixed: s => !exposed(s).length && zoneOnline(s, 'guest').ok, ready: s => !G.of(s).rules.some(r => r.name === 'Visitor printing')}
  ];
  /** Other parts of the lab, such as printing, bring their own faults. */
  const addFaults = list => { FAULTS.push(...list.filter(f => !FAULTS.some(x => x.id === f.id))); };
  const flushAll = sys => edit(sys, s => { Object.values(s.machines).forEach(m => { m.cache = {}; }); }), faultOf = sys => FAULTS.find(f => f.id === sys.fault?.id);
  /** Start a fault. `pick` is a number from 0 up to 1, normally Math.random(). Faults that are already present are skipped. */
  function breakSomething(sys, dir, net, pick, now = Date.now()) {
    const ready = FAULTS.filter(f => f.id !== sys.lastFault && f.fixed(sys, dir, net) && (f.ready?.(sys) ?? true) && f.make(sys, dir)); if (!ready.length) fail('no-fault', 'Fix what is already broken before starting a practice fault.'); const f = ready[Math.floor(pick * ready.length)], [s, d] = f.make(sys, dir); return {dir: d, sys: edit(s, x => { x.fault = {id: f.id, started: now, hint: false}; x.lastFault = f.id; })};
  }
  const faultFixed = (sys, dir, net) => Boolean(faultOf(sys)?.fixed(sys, dir, net)), endFault = sys => edit(sys, s => { s.fault = null; }), showHint = sys => edit(sys, s => { s.fault.hint = true; });

  /* ---------- starting state ---------- */
  const PRINTER_IPS = Object.freeze({'PRN-01': '10.20.10.31', 'PRN-02': '10.20.10.32'}); // Reserved in DHCP.
  function create(dir = D.create()) {
    const group = name => D.list(dir).find(o => o.type === 'group' && o.name === name)?.id ?? 'everyone', nic = ip => ({enabled: true, dhcp: !ip, ip: ip || '', mask: ip ? MASK : '', gateway: ip ? NETWORKS.staff.gateway : '', dns: ip ? '10.20.10.5' : ''}), m = (os, ip, services = {}, joined = true) => ({os, joined, nic: nic(ip), lease: null, services}), machines = {};
    for (const id of ['IT-MGR', 'ADMIN', 'NOC-01', 'NOC-02', 'HR-01', 'HR-02', 'HR-03', 'FRONT', 'TECH-01', 'FIN-01', 'SALES-01', 'OTT-01']) machines[id] = m('Windows', '', {'Print Spooler': true}); for (const id of GUESTS) machines[id] = m('Windows', '', {'Print Spooler': true}, false); for (const id of Object.keys(PRINTER_IPS)) machines[id] = m('Printer', '', {}, false);
    machines['DC-01'] = m('Windows Server', '10.20.10.5', {'Active Directory': true, DNS: true, DHCP: true}); machines['FS-01'] = m('Windows Server', '10.20.10.6', {'File Sharing': true, 'Print Spooler': true}); machines['VMH-01'] = m('Windows Server', '10.20.10.7', {'Virtual Machine Management': true}); machines['LNX-01'] = m('Linux', '10.20.10.21', {}, false);
    const admins = group('Administrators'), users = group('Domain Users'), hr = group('HR-Staff'), it = group('IT-Support'), nodes = {}, put = (id, name, type, parent, extra = {}) => { nodes[id] = {id, name, type, parent, inherit: true, acl: [], ...(type === 'file' ? {content: ''} : {}), ...extra}; }, ace = (who, l) => ({who, level: l, deny: false});
    put('root', 'Data (D:)', 'folder', null, {acl: [ace(admins, 3)]}); put('public', 'Public', 'folder', 'root', {acl: [ace(users, 2)]}); put('hr', 'Human Resources', 'folder', 'root', {acl: [ace(hr, 2)]}); put('it', 'IT Tools', 'folder', 'root', {acl: [ace(it, 2)]});
    put('f1', 'Welcome.txt', 'file', 'public', {content: 'Welcome to PrempehTech.\nEveryone in the company can read and change files in this folder.'}); put('f2', 'Holiday calendar.txt', 'file', 'public', {content: 'January 1: New Year’s Day\nDecember 25: Christmas Day'}); put('f3', 'New starter checklist.txt', 'file', 'hr', {content: '1. Create the account.\n2. Add it to the right groups.\n3. Prepare the workstation.'}); put('f4', 'Interview notes.txt', 'file', 'hr', {content: 'Training document. Only HR staff should be able to open this.'}); put('f5', 'Rack diagram.txt', 'file', 'it', {content: 'SW-01 port 24 to SW-02 port 24 (trunk)'});
    const scope = (name, network, start, end, dns, reservations) => ({name, network, start, end, gateway: NETWORKS[network].gateway, dns, active: true, reservations, leases: {}});
    let sys = {version: 1, machines, dns: {forwarder: true, records: [['@', '10.20.10.5'], ['dc-01', '10.20.10.5'], ['fs-01', '10.20.10.6'], ['vmh-01', '10.20.10.7'], ['lnx-01', '10.20.10.21'], ...Object.entries(PRINTER_IPS).map(([id, ip]) => [low(id), ip])].map(([name, value]) => ({name, type: 'A', value})).concat({name: 'intranet', type: 'CNAME', value: 'lnx-01.prempehtech.local'})},
      dhcp: {scopes: [scope('Staff', 'staff', '10.20.10.100', '10.20.10.150', '10.20.10.5', {'HR-01': '10.20.10.11', 'HR-02': '10.20.10.12', ...PRINTER_IPS}), scope('Guests', 'guest', '10.20.20.100', '10.20.20.150', '10.20.20.1', {KIOSK: '10.20.20.11', 'TECH-02': '10.20.20.12'})]},
      files: {root: 'root', next: 100, nodes, shares: [{name: 'Public', node: 'public', acl: [ace('everyone', 2)]}, {name: 'HR', node: 'hr', acl: [ace(users, 2)]}, {name: 'IT', node: 'it', acl: [ace(users, 2)]}]}, storage: {lost: false, swaps: 3, disks: [1, 2].map(n => ({name: `Disk ${n}`, size: '2 TB', serial: `LAB-100${n}`, health: 'Healthy'}))},
      vms: [{name: 'LNX-01', memory: 4, cpus: 2, running: true, checkpoints: []}], linux: {'LNX-01': L.create('LNX-01', true)}, backup: {next: 1, points: [], log: []}, cloud: {next: 0, sites: {east: {name: 'Azure-style network', range: '', connected: false, status: 'Not set up'}, west: {name: 'AWS-style network', range: '', connected: false, status: 'Not set up'}}, instances: [], identity: null}, gateway: G.create(), acks: {}};
    for (const id of Object.keys(machines)) if (!RACK[id]) sys = boot(sys, id, null); return sys;
  }
  /** Bring an older save up to date: machines and services that were added to the building since then. */
  function upgrade(saved) {
    const now = create(), added = Object.keys(now.machines).filter(id => !Object.hasOwn(saved.machines, id)); for (const id of added) saved.machines[id] = now.machines[id];
    for (const [id, m] of Object.entries(now.machines)) if (Object.hasOwn(m.services, 'Print Spooler') && saved.machines[id].services && !Object.hasOwn(saved.machines[id].services, 'Print Spooler')) saved.machines[id].services['Print Spooler'] = true;
    const staff = saved.dhcp.scopes.find(s => s.network === 'staff'); for (const [id, ip] of Object.entries(PRINTER_IPS)) if (added.includes(id)) { const taken = Object.entries(saved.machines).some(([k, m]) => k !== id && (m.nic.ip === ip || m.lease?.ip === ip)); if (staff && !taken && !Object.values(staff.reservations).includes(ip)) staff.reservations[id] = ip; else saved.machines[id].lease = null; if (!saved.dns.records.some(r => r.name === low(id))) saved.dns.records.push({name: low(id), type: 'A', value: ip}); } return saved;
  }
  function valid(sys) { try { if (sys?.version !== 1 || sys.gateway !== undefined && !G.valid(sys.gateway)) return false; for (const id of Object.keys(create().machines)) address(sys, id, null); monitor(sys, D.create(), null, 0); return Object.hasOwn(sys.files.nodes, sys.files.root) && Object.values(sys.files.nodes).every(n => n.parent === null || Object.hasOwn(sys.files.nodes, n.parent)) && sys.files.shares.every(s => Array.isArray(s.acl)); } catch { return false; } }

  const api = Object.freeze({SystemError, RACK, NETWORKS, LOCAL, CLOUD_KEY, LEVELS, SOURCES, OUTSIDE, HOST_MEMORY, create, valid, upgrade, level, isOn, segment, address, present, connect, note, online, zoneOnline, lookup, resolve, flush, domainHealth, setRecord, removeRecord, setForwarder, register, enroll, later, domainUp, setScope, removeScope, reserve, release, renew, boot, setNic, setService, signIn, enter, file, inside, entries, access, openShare, readFile, writeFile, newFile, removeFile, setAcl, setShare, removeShare, volumeOk, storageStatus, failDisk, replaceDisk, createVolume, setVm, createVm, resizeVm, removeVm, checkpoint, revert, web, runBackup, restore, connectSite, disconnectSite, addInstance, setInstance, removeInstance, syncIdentity, monitor, acknowledge, FAULTS, addFaults, faultOf, breakSomething, faultFixed, endFault, showHint});
  if (node) module.exports = api; else window.PrempehSystems = api;
})();
