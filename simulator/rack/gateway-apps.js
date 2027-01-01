/* The administration screens for the simulated firewall FW-01 and router R-01. apps.js adds them to the management computers.
   They work over the devices' console cable, so a wrong rule or a pulled lead never locks the player out. */
(() => {
  'use strict';
  const G = window.PrempehGateway, S = window.PrempehSystems;
  window.PrempehGatewayApps = kit => {
    const {h, act, alertBox, ask, check, dialog, buttons, field, management, select, textbox, time, top, admin, sys, net} = kit;
    const edge = () => net()?.edge, on = device => G.powered(device, edge()), zone = z => z === 'any' ? 'Any' : z === 'self' ? 'FW-01' : G.ZONES[z] ?? z, change = (device, f) => () => act(top(), f, G.DEVICES[device].name), dim = text => h('p', {class: 'dim'}, text);
    const says = (device, text) => () => on(device) ? text ?? '' : `${G.DEVICES[device].name} has no power. These are its saved settings.`;

    /* ---------- shared by both devices ---------- */
    const interfaces = device => ({id: 'if', name: 'Interfaces', icon: 'computer', cols: ['Interface', 'Status', 'IP address', 'Network'], stateCol: 1, note: says(device), rows: () => G.interfaces(sys(), device, edge()).map(p => ({key: p.id, state: p.up ? 'ok' : p.enabled ? 'bad' : 'warn', cells: [p.label, p.status, p.ip, p.net], actions: [[p.enabled ? 'Disable' : 'Enable', change(device, () => G.setInterface(sys(), device, p.id, !p.enabled))]]}))});
    function routes(device) {
      function edit(r = null) { const dest = textbox(r?.dest ?? '', {'data-focus': true, placeholder: '10.20.20.0/24'}), via = textbox(r?.via ?? ''); ask(r ? 'Edit Static Route' : 'New Static Route', 'domain', top(), [field('Destination:', dest), field('Next hop:', via), dim('The next hop is the router that takes the traffic closer. Use 0.0.0.0/0 for everything else.')], w => act(w, () => G.setRoute(sys(), device, {dest: dest.value, via: via.value}, r ? r.index : -1), G.DEVICES[device].name)); }
      function find() { const ip = textbox('203.0.113.10', {'data-focus': true}); ask('Find Route', 'find', top(), [field('Address:', ip), dim('The most specific matching route is used, wherever it is in the list.')], w => { try { const at = ip.value.trim(), r = G.findRoute(sys(), device, at); alertBox('Find Route', r ? `${at} uses ${r.dest}, ${r.via ? `next hop ${r.via}` : 'directly connected'}, out of ${G.DEVICES[device].ports[r.port].label}.` : `There is no route to ${at}. The traffic is dropped.`, r ? 'info' : 'warn', w); } catch (err) { if (!(err instanceof S.SystemError)) throw err; alertBox('Find Route', err.message, 'error', w); } return false; }, 'Find'); }
      return {id: 'routes', name: 'Routes', icon: 'domain', cols: ['Destination', 'Type', 'Next hop', 'Interface'], note: says(device), actions: [['New route…', () => edit()], ['Find route…', find]], rows: () => G.routes(sys(), device).map(r => ({key: `${r.type}-${r.dest}`, cells: [r.dest, r.idle ? 'Static, not in use' : r.type, r.via || 'Directly connected', G.DEVICES[device].ports[r.port].label], open: r.type === 'Static' ? () => edit(r) : null, actions: r.type === 'Static' ? [['Edit…', () => edit(r)], ['Delete', () => alertBox(G.DEVICES[device].name, `Delete the route to ${r.dest}?`, 'warn', top(), change(device, () => G.removeRoute(sys(), device, r.index)))]] : []}))};
    }

    /* ---------- firewall ---------- */
    function rule(r = null) {
      const zones = [['any', 'Any'], ...Object.entries(G.ZONES)], name = textbox(r?.name ?? '', {'data-focus': true, maxLength: 40}), action = select([['allow', 'Allow'], ['deny', 'Deny']], r?.action), from = select(zones, r?.from ?? 'staff'), source = textbox(r?.source ?? '', {placeholder: 'Any address'}), to = select(zones, r?.to ?? 'outside'), dest = textbox(r?.dest ?? '', {placeholder: 'Any address'}), service = select(Object.entries(G.SERVICES), r?.service), log = check('Write matching traffic to the log', r?.log ?? true), first = check('Place above the other rules', false);
      ask(r ? `Edit ${r.name}` : 'New Rule', 'props', top(), [field('Name:', name), field('Action:', action), field('From network:', from), field('Source address:', source), field('To network:', to), field('Destination address:', dest), field('Service:', service), log.el, !r && first.el], w => act(w, () => G.setRule(sys(), {name: name.value, action: action.value, from: from.value, source: source.value, to: to.value, dest: dest.value, service: service.value, log: log.box.checked}, r?.id ?? null, first.box.checked), 'FW-01'));
    }
    function test() {
      const from = select(Object.keys(sys().machines).map(m => [m, m]), 'HR-01'), dest = textbox('203.0.113.10', {'data-focus': true}), service = select(Object.entries(G.SERVICES).filter(([k]) => k !== 'any'), 'https'), out = h('div', {class: 'stack', role: 'status'}); let w;
      const go = () => {
        const id = from.value, r = S.resolve(sys(), id, dest.value, net()), fresh = (title, text, steps = []) => out.replaceChildren(...[h('b', {class: `state ${text === null ? 'ok' : 'bad'}`}, title), text && h('p', {}, text), steps.length > 0 && h('div', {class: 'gridwrap'}, h('table', {class: 'grid'}, h('thead', {}, h('tr', {}, ['Device', 'Check', 'Result'].map(c => h('th', {}, c)))), h('tbody', {}, steps.map(s => h('tr', {}, h('td', {}, s.device), h('td', {}, s.check), h('td', {class: `state ${s.ok ? 'ok' : 'bad'}`}, s.detail))))))].filter(Boolean));
        if (!dest.value.trim()) return fresh('Not sent', 'Type a name or an address.');
        if (!r.ok) return fresh('Not sent', `${id} could not find an address for ${dest.value.trim()}.`); const p = S.connect(r.sys, id, r.ip, net(), service.value); kit.commit(S.note(r.sys, p));
        if (!p.verdict) return fresh(p.ok ? 'Delivered' : 'Not delivered', p.ok ? `${id} and ${r.ip} are on the same network, so the firewall is not involved.` : `${id} could not send it. Check its power, cable and address.`);
        fresh(p.ok ? 'Delivered' : 'Not delivered', p.ok ? null : p.verdict.ok ? `The firewall and router forwarded it, but ${r.ip} did not answer.` : p.verdict.message, p.verdict.steps);
      };
      w = dialog('Connection Test', 'find', 620, top(), h('div', {class: 'form'}, field('From:', from), field('To:', dest), field('Service:', service), buttons(h('button', {class: 'primary', onclick: go}, 'Test'), h('button', {onclick: () => w.close()}, 'Close')), out));
    }
    function firewall() {
      management({app: 'firewall', title: 'FW-01 Firewall', ic: 'server', width: 1040, height: 560, live: true, help: 'Rules are read from the top, and the first match decides. Traffic that matches no rule is dropped. Replies to an allowed connection are let back in. FW-01 is part of the lab and filters nothing real.', nodes: () => [
        {id: 'rules', name: 'Rules', icon: 'props', cols: ['Name', 'Action', 'From', 'To', 'Service', 'Matches'], stateCol: 1, note: says('firewall', 'Read from the top. The first match decides, and anything left over is dropped.'), empty: 'There are no rules, so everything is dropped.', actions: [['New rule…', () => rule()], ['Test a connection…', test]], rows: () => { const all = G.of(sys()).rules; return all.map((r, i) => ({key: r.id, state: !r.enabled ? '' : r.action === 'allow' ? 'ok' : 'bad', cells: [`${i + 1}. ${r.name}`, (r.action === 'allow' ? 'Allow' : 'Deny') + (r.enabled ? '' : ' (off)'), zone(r.from) + (r.source ? `, ${r.source}` : ''), zone(r.to) + (r.dest ? `, ${r.dest}` : ''), G.SERVICES[r.service], r.hits], open: () => rule(r), actions: [['Edit…', () => rule(r)], ['Move up', change('firewall', () => G.moveRule(sys(), r.id, -1)), i === 0], ['Move down', change('firewall', () => G.moveRule(sys(), r.id, 1)), i === all.length - 1], [r.enabled ? 'Turn off' : 'Turn on', change('firewall', () => G.setRule(sys(), {enabled: !r.enabled}, r.id))], ['Delete', () => alertBox('FW-01', `Delete the rule ${r.name}?`, 'warn', top(), change('firewall', () => G.removeRule(sys(), r.id)))]]})); }},
        {id: 'log', name: 'Traffic log', icon: 'monitor', cols: ['Time', 'Action', 'Source', 'Destination', 'Service', 'Rule', 'Result'], stateCol: 1, empty: 'Nothing logged yet. Use ping or the web browser on any computer, or test a connection.', actions: [['Test a connection…', test], ['Clear log', change('firewall', () => G.clearLog(sys()))]], rows: () => G.of(sys()).log.map((l, i) => ({key: `${l.time}-${i}`, state: l.action === 'Allowed' ? 'ok' : 'bad', cells: [time(l.time), l.action, `${l.src} (${zone(l.from)})`, `${l.dst} (${zone(l.to)})`, G.SERVICES[l.service], l.rule, l.result]}))},
        interfaces('firewall'), routes('firewall')]});
    }

    /* ---------- router ---------- */
    function router() {
      management({app: 'router', title: 'R-01 Router', ic: 'server', width: 900, height: 480, live: true, help: 'R-01 joins FW-01 to the internet provider. It needs a route to every office network, or replies cannot get back. R-01 is part of the lab and routes nothing real.', nodes: () => [interfaces('router'), routes('router'),
        {id: 'nat', name: 'Address translation', icon: 'gear', cols: ['Setting', 'Status', 'Inside', 'Outside'], stateCol: 1, note: says('router', 'Office addresses are private. The router replaces them with its own WAN address, so internet servers can reply.'), rows: () => { const {nat} = G.of(sys()); return [{key: 'nat', state: nat ? 'ok' : 'bad', cells: ['Share the WAN address', nat ? 'On' : 'Off', '10.20.0.0/16', G.DEVICES.router.ports.wan.ip], actions: [[nat ? 'Turn off' : 'Turn on', change('router', () => G.setNat(sys(), !nat))]]}]; }}]});
    }
    const here = ['ADMIN', 'IT-MGR', 'NOC-01', 'NOC-02'].includes(kit.device.id);
    return {firewall: {title: 'FW-01 Firewall', icon: 'server', run: admin(firewall), on: here}, router: {title: 'R-01 Router', icon: 'server', run: admin(router), on: here}};
  };
})();
