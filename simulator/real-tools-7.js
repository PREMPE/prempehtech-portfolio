/* Real-tool workflows, round 7: Routing and Remote Access and the Windows Server Backup Recovery Wizard. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui || !R.commitTask || !R.serverTools) return;
  const {dialog, closeDialog, msgbox, menu, esc, code, $, $$, norm, done} = R.ui;
  const rt = () => window.PrempehDesktopLab.getRuntime();
  const T = id => rt().current.data.tasks.find(t => t.id === id);
  const D = id => `.rt-dlg[data-rt-dlg="${id}"]`;
  const step = (t, text, ops) => ({action: 'ui', taskId: t.id, app: 'server', text, ops});
  const okMsg = {op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'};
  const bits = m => m.split('.').reduce((n, x) => n + (Number(x).toString(2).match(/1/g) || []).length, 0);
  const maskOf = b => [0, 1, 2, 3].map(i => (0xffffffff << (32 - b) >>> (24 - i * 8)) & 255).join('.');
  const isIp = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v);
  const report = (dlg, r, okText) => { const m = dlg?.querySelector('[data-r6-msg]'); if (m) { m.className = 'r6-msg ' + (r.ok ? 'good' : 'bad'); m.textContent = r.ok ? okText : (r.text || 'Saved, but it does not resolve the ticket yet.'); } };

  /* ======================================================= Routing and Remote Access */
  (() => {
    const IDS = ['networking7fix0', 'networking8fix0', 'networking9fix1', 'anetworking11repair0', 'anetworking11repair1', 'anetworking11repair3', 'anetworking12repair0', 'anetworking12repair2', 'anetworking13repair0', 'anetworking13repair2'];
    const IFACES = ['Ethernet0', 'VLAN22', 'VLAN44', 'EDGE-A', 'EDGE-B', 'SYNC-01', 'SYNC-02', 'OVERLAY-A', 'OVERLAY-B'];
    const S = win => (win._rtSt7 ||= {}).rras ||= {routes: [], relay: {servers: ['10.10.0.99'], ifaces: []}, ra: {}, bgp: {'PARTNER-01': {adv: ['203.0.113.0/24', '10.0.0.0/8', '0.0.0.0/0']}}, ifs: Object.fromEntries(IFACES.map(n => [n, {mtu: n === 'SYNC-01' ? 9000 : 1500, underlay: 1500, peer: n === 'SYNC-01' ? 'EDGE-A' : '', sync: n === 'SYNC-01'}]))};
    function open(win) {
      const st = S(win); let node = 'routes';
      const dlg = dialog({id: 'rras', title: 'Routing and Remote Access', owner: win, width: 800, icon: 'network', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Routing and Remote Access</b><span>Server Status</span><span>EDGE-RTR (local)</span>${[['ifs', 'Network Interfaces', 2], ['v4', 'IPv4', 2], ['routes', 'Static Routes', 3], ['relay', 'DHCP Relay Agent', 3], ['v6', 'IPv6', 2], ['ra', 'Router Advertisement', 3], ['bgp', 'BGP Peers', 2]].map(([id, l, d]) => `<button type="button" class="d${d}" data-rr="${id}">${l}</button>`).join('')}</div><div data-rr-main></div><aside class="r6-actions" data-rr-actions></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        $$('[data-rr]', dlg).forEach(b => b.classList.toggle('sel', b.dataset.rr === node));
        const m = dlg.querySelector('[data-rr-main]'), a = dlg.querySelector('[data-rr-actions]');
        let acts = [];
        if (node === 'routes') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Destination</th><th>Network mask</th><th>Gateway</th><th>Interface</th><th>Metric</th></tr>${st.routes.map((r, i) => `<tr data-rr-route="${i}"><td>${r.dest}</td><td>${r.mask}</td><td>${r.gw}</td><td>${r.iface}</td><td>${r.metric}</td></tr>`).join('') || '<tr><td colspan="5">There are no items to show in this view.</td></tr>'}</table>`; acts = [['newroute', 'New Static Route...'], ['table', 'Show IP Routing Table...']]; }
        if (node === 'relay') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Interface</th><th>Relay Mode</th><th>Requests Received</th></tr>${st.relay.ifaces.map(n => `<tr><td>${n}</td><td>Enabled</td><td>0</td></tr>`).join('') || '<tr><td colspan="3">No interfaces</td></tr>'}</table><p class="rt-note">DHCP servers: ${st.relay.servers.join(', ')}</p>`; acts = [['relayif', 'New Interface...'], ['relayprops', 'Properties']]; }
        if (node === 'ifs') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>LAN or Demand Dial</th><th>Type</th><th>Status</th><th>Connection State</th></tr>${IFACES.map(n => `<tr data-rr-if="${n}"><td>${n}</td><td>${/OVERLAY/.test(n) ? 'Tunnel' : 'Dedicated'}</td><td>Enabled</td><td>Connected</td></tr>`).join('')}</table><p class="rt-note">Double-click an interface for its properties.</p>`; }
        if (node === 'ra') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Interface</th><th>Advertising</th><th>Prefix</th><th>Valid lifetime (s)</th></tr>${Object.entries(st.ra).map(([n, r]) => `<tr><td>${n}</td><td>${r.on ? 'Yes' : 'No'}</td><td>${r.prefix}</td><td>${r.life}</td></tr>`).join('') || '<tr><td colspan="4">No interfaces advertise</td></tr>'}</table>`; acts = [['raif', 'Configure Interface...']]; }
        if (node === 'bgp') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Peer</th><th>State</th><th>Advertised prefixes</th></tr>${Object.entries(st.bgp).map(([n, p]) => `<tr data-rr-peer="${n}"><td>${n}</td><td>Established</td><td>${p.adv.join(', ')}</td></tr>`).join('')}</table><p class="rt-note">Double-click a peer to edit its export policy.</p>`; }
        if (node === 'v4' || node === 'v6') { m.innerHTML = '<p class="rt-note">Select a node below this protocol.</p>'; }
        a.innerHTML = '<h4>Actions</h4>' + acts.map(([c, l]) => `<button type="button" data-rr-act="${c}">${l}</button>`).join('') + '<button type="button" data-rr-act="refresh">Refresh</button>';
        $$('[data-rr-act]', a).forEach(b => b.onclick = () => act(b.dataset.rrAct));
        $$('[data-rr-route]', m).forEach(r => r.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY, [{cmd: 'del', label: 'Delete'}, {cmd: 'props', label: 'Properties'}], c => { if (c === 'del') { st.routes.splice(+r.dataset.rrRoute, 1); draw(); evaluate(dlg); } else routeDialog(+r.dataset.rrRoute); }); });
        $$('[data-rr-if]', m).forEach(r => r.ondblclick = () => ifDialog(r.dataset.rrIf));
        $$('[data-rr-peer]', m).forEach(r => r.ondblclick = () => peerDialog(r.dataset.rrPeer));
      };
      const act = c => { if (c === 'newroute') routeDialog(null); else if (c === 'relayif') relayIf(); else if (c === 'relayprops') relayProps(); else if (c === 'raif') raDialog(); else if (c === 'table') msgbox('IPv4 Routing Table', st.routes.map(r => `${r.dest}/${bits(r.mask)} via ${r.gw} (${r.iface}, metric ${r.metric})`).join('\n') || 'Only connected routes.', {owner: dlg}); else draw(); };
      const routeDialog = i => {
        const r = st.routes[i] || {iface: 'Ethernet0', dest: '', mask: '', gw: '', metric: 256, sym: false};
        const d = dialog({id: 'rr-route', title: 'IPv4 Static Route', owner: dlg, width: 380, html: `<div class="rt-pad"><label class="rt-row2"><span>Interface:</span><select data-rr-f="iface">${IFACES.map(n => `<option ${n === r.iface ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="rt-row2"><span>Destination:</span><input class="rt-ip" data-rr-f="dest" value="${r.dest}"></label><label class="rt-row2"><span>Network mask:</span><input class="rt-ip" data-rr-f="mask" value="${r.mask}"></label><label class="rt-row2"><span>Gateway:</span><input class="rt-ip" data-rr-f="gw" value="${r.gw}"></label><label class="rt-row2"><span>Metric:</span><input data-rr-f="metric" value="${r.metric}" class="short"></label><label class="rt-check"><input type="checkbox" data-rr-f="sym" ${r.sym ? 'checked' : ''}> Use this interface for return traffic (symmetric routing)</label><label class="rt-check"><input type="checkbox"> Use this route to initiate demand-dial connections</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        const f = k => d.querySelector(`[data-rr-f="${k}"]`);
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('rr-route');
        d.querySelector('[data-rt-act=ok]').onclick = async () => {
          const v = {iface: f('iface').value, dest: f('dest').value.trim(), mask: f('mask').value.trim(), gw: f('gw').value.trim(), metric: +f('metric').value || 256, sym: f('sym').checked};
          if (!isIp(v.dest) || !isIp(v.mask) || !isIp(v.gw)) { await msgbox('Routing and Remote Access', 'The destination, network mask and gateway must be valid IPv4 addresses.', {owner: d, icon: 'error'}); return; }
          if (i == null) st.routes.push(v); else st.routes[i] = v; closeDialog('rr-route'); draw(); evaluate(dlg);
        };
      };
      const relayProps = () => {
        const d = dialog({id: 'rr-relay', title: 'DHCP Relay Agent Properties', owner: dlg, width: 360, html: `<div class="rt-tabs"><button type="button" class="on">General</button></div><div class="rt-tabpage"><p>Forward DHCP requests to these servers:</p><span class="rt-split"><input class="rt-ip" data-rr-srv><button type="button" data-rr-add>Add</button></span><table class="rt-grid rt-pick" data-rr-srvs></table><button type="button" data-rr-rm>Remove</button></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button></footer>`});
        let list = [...st.relay.servers], sel = null;
        const drawL = () => { d.querySelector('[data-rr-srvs]').innerHTML = list.map(x => `<tr data-rr-s="${x}" class="${sel === x ? 'sel' : ''}"><td>${x}</td></tr>`).join(''); $$('[data-rr-s]', d).forEach(r => r.onclick = () => { sel = r.dataset.rrS; drawL(); }); };
        d.querySelector('[data-rr-add]').onclick = () => { const v = d.querySelector('[data-rr-srv]').value.trim(); if (isIp(v) && !list.includes(v)) list.push(v); d.querySelector('[data-rr-srv]').value = ''; drawL(); };
        d.querySelector('[data-rr-rm]').onclick = () => { list = list.filter(x => x !== sel); sel = null; drawL(); };
        d.querySelector('[data-rt-act=ok]').onclick = () => { st.relay.servers = list; closeDialog('rr-relay'); draw(); evaluate(dlg); };
        drawL();
      };
      const relayIf = () => {
        const d = dialog({id: 'rr-relayif', title: 'New Interface for DHCP Relay Agent', owner: dlg, width: 340, html: `<div class="rt-pad"><p>Interfaces:</p><select data-rr-relayif size="6">${IFACES.map(n => `<option>${n}</option>`).join('')}</select><label class="rt-check"><input type="checkbox" checked disabled> Relay DHCP packets</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('rr-relayif');
        d.querySelector('[data-rt-act=ok]').onclick = () => { const v = d.querySelector('[data-rr-relayif]').value; if (v && !st.relay.ifaces.includes(v)) st.relay.ifaces.push(v); st.relay.last = v; closeDialog('rr-relayif'); draw(); evaluate(dlg); };
      };
      const raDialog = () => {
        const d = dialog({id: 'rr-ra', title: 'Router Advertisement Interface', owner: dlg, width: 380, html: `<div class="rt-pad"><label class="rt-row2"><span>Interface:</span><select data-rr-raif>${IFACES.map(n => `<option>${n}</option>`).join('')}</select></label><label class="rt-check"><input type="checkbox" data-rr-raon checked> Advertise on this interface</label><label class="rt-row2"><span>Prefix:</span><input data-rr-prefix placeholder="2001:db8::/64"></label><label class="rt-row2"><span>Valid lifetime (s):</span><input data-rr-life value="86400" class="short"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('rr-ra');
        d.querySelector('[data-rt-act=ok]').onclick = async () => { const p = d.querySelector('[data-rr-prefix]').value.trim(); if (!/^[0-9a-f:]+\/\d+$/i.test(p)) { await msgbox('Routing and Remote Access', 'Enter an IPv6 prefix such as 2001:db8:44::/64.', {owner: d, icon: 'error'}); return; } const n = d.querySelector('[data-rr-raif]').value; st.ra[n] = {on: d.querySelector('[data-rr-raon]').checked, prefix: p, life: d.querySelector('[data-rr-life]').value.trim()}; st.raLast = n; closeDialog('rr-ra'); draw(); evaluate(dlg); };
      };
      const ifDialog = n => {
        const x = st.ifs[n], tunnel = /OVERLAY/.test(n);
        const d = dialog({id: 'rr-if', title: `${n} Properties`, owner: dlg, width: 400, html: `<div class="rt-tabs"><button type="button" class="on">General</button></div><div class="rt-tabpage"><label class="rt-row2"><span>${tunnel ? 'Payload IP MTU' : 'IP MTU'}:</span><input data-rr-mtu value="${x.mtu}" class="short"></label>${tunnel ? `<label class="rt-row2"><span>Underlay interface MTU:</span><input data-rr-under value="${x.underlay}" class="short"></label>` : ''}<fieldset><legend>State synchronization</legend><label class="rt-check"><input type="checkbox" data-rr-sync ${x.sync ? 'checked' : ''}> Use this link for session state synchronization</label><label class="rt-row2"><span>Synchronization peer:</span><select data-rr-peer><option value=""></option><option ${x.peer === 'EDGE-A' ? 'selected' : ''}>EDGE-A</option><option ${x.peer === 'EDGE-B' ? 'selected' : ''}>EDGE-B</option></select></label></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('rr-if');
        d.querySelector('[data-rt-act=ok]').onclick = () => { x.mtu = +d.querySelector('[data-rr-mtu]').value || x.mtu; if (tunnel) x.underlay = +d.querySelector('[data-rr-under]').value || x.underlay; x.sync = d.querySelector('[data-rr-sync]').checked; x.peer = d.querySelector('[data-rr-peer]').value; if (x.sync) Object.entries(st.ifs).forEach(([k, y]) => { if (k !== n) y.sync = false; }); st.ifLast = n; closeDialog('rr-if'); draw(); evaluate(dlg); };
      };
      const peerDialog = n => {
        const p = st.bgp[n];
        const d = dialog({id: 'rr-peer', title: `${n} Properties`, owner: dlg, width: 380, html: `<div class="rt-tabs"><button type="button" class="on">Export Policy</button></div><div class="rt-tabpage"><p>Advertise these prefixes to ${n}:</p>${['203.0.113.0/24', '10.0.0.0/8', '0.0.0.0/0'].map(x => `<label class="rt-check"><input type="checkbox" data-rr-adv="${x}" ${p.adv.includes(x) ? 'checked' : ''}> ${x}${x === '0.0.0.0/0' ? ' (default route)' : x === '10.0.0.0/8' ? ' (internal)' : ' (partner-facing)'}</label>`).join('')}</div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('rr-peer');
        d.querySelector('[data-rt-act=ok]').onclick = () => { p.adv = $$('[data-rr-adv]', d).filter(c => c.checked).map(c => c.dataset.rrAdv); st.peerLast = n; closeDialog('rr-peer'); draw(); evaluate(dlg); };
      };
      $$('[data-rr]', dlg).forEach(b => b.onclick = () => { node = b.dataset.rr; draw(); });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('rras');
      const evaluate = d => {
        const sub = (t, v, text) => { if (t && !done(t.id) && v && Object.entries(v).every(([k, x]) => norm(x) === norm(t.expected[k]))) report(d, R.commitTask(t, v), text); };
        for (const id of IDS) {
          const t = T(id); if (!t || done(id)) continue; const ex = t.expected;
          if (id === 'networking7fix0' && st.relay.last) sub(t, {interface: st.relay.last, relay: st.relay.servers[0] || ''}, 'DHCP relay configured.');
          if (('destination' in ex || 'prefix' in ex || 'network' in ex) && 'nextHop' in ex || 'network' in ex) {
            for (const r of st.routes) {
              const cidr = `${r.dest}/${bits(r.mask)}`;
              if ('preference' in ex) sub(t, {prefix: cidr, nextHop: r.gw, preference: String(r.metric)}, 'Route installed.');
              else if ('preferredEdge' in ex) sub(t, {network: cidr, preferredEdge: r.iface, returnPath: r.sym ? r.iface : r.iface === 'EDGE-A' ? 'EDGE-B' : 'EDGE-A'}, 'Symmetric routing restored.');
              else if ('destination' in ex) sub(t, {destination: cidr, nextHop: r.gw}, 'Route installed.');
            }
          }
          if ('lifetime' in ex && st.raLast) { const r = st.ra[st.raLast]; sub(t, {interface: st.raLast, prefix: r.on ? r.prefix : '', lifetime: r.life}, 'Router advertisement corrected.'); }
          if ('defaultExport' in ex && st.peerLast) { const p = st.bgp[st.peerLast]; sub(t, {neighbor: st.peerLast, export: p.adv.length === 1 && p.adv[0] === '203.0.113.0/24' ? '203.0.113.0/24 only' : p.adv.join(', '), defaultExport: p.adv.includes('0.0.0.0/0') ? 'Allowed' : 'Denied'}, 'Export policy restricted.'); }
          if ('syncLink' in ex && st.ifLast) { const s2 = Object.entries(st.ifs).find(([, y]) => y.sync); if (s2) sub(t, {peer: s2[1].peer, syncLink: s2[0], mtu: String(s2[1].mtu)}, 'Synchronization moved.'); }
          if ('payloadMtu' in ex && st.ifs[ex.tunnel]) { const y = st.ifs[ex.tunnel]; sub(t, {tunnel: ex.tunnel, payloadMtu: String(y.mtu), underlayMtu: String(y.underlay)}, 'Tunnel MTU set.'); }
        }
      };
      draw();
    }
    R.serverTools['Routing and Remote Access'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, s = [step(t, o.text, o.ops)];
        const route = (dest, mask, gw, metric, iface, sym) => [{op: 'click', sel: '[data-rr="routes"]'}, {op: 'click', sel: '[data-rr-act="newroute"]'}, {op: 'select', sel: '[data-rr-f="iface"]', value: iface}, {op: 'fill', sel: '[data-rr-f="dest"]', value: dest}, {op: 'fill', sel: '[data-rr-f="mask"]', value: mask}, {op: 'fill', sel: '[data-rr-f="gw"]', value: gw}, {op: 'fill', sel: '[data-rr-f="metric"]', value: String(metric)}, ...(sym ? [{op: 'check', sel: '[data-rr-f="sym"]'}] : []), {op: 'click', sel: `${D('rr-route')} [data-rt-act="ok"]`}];
        const close = {op: 'click', sel: `${D('rras')} [data-rt-act="close"]`};
        if (t.id === 'networking7fix0') s.push(step(t, `Expand ${code('IPv4')} and select ${code('DHCP Relay Agent')}. Click ${code('Properties')}, select the wrong server ${code('10.10.0.99')}, click ${code('Remove')}, add ${code(ex.relay)} and click ${code('OK')}. Then click ${code('New Interface...')}, choose ${code(ex.interface)} and click ${code('OK')}.`, [{op: 'click', sel: '[data-rr="relay"]'}, {op: 'click', sel: '[data-rr-act="relayprops"]'}, {op: 'click', sel: '[data-rr-s="10.10.0.99"]'}, {op: 'click', sel: '[data-rr-rm]'}, {op: 'fill', sel: '[data-rr-srv]', value: ex.relay}, {op: 'click', sel: '[data-rr-add]'}, {op: 'click', sel: `${D('rr-relay')} [data-rt-act="ok"]`}, {op: 'click', sel: '[data-rr-act="relayif"]'}, {op: 'select', sel: '[data-rr-relayif]', value: ex.interface}, {op: 'click', sel: `${D('rr-relayif')} [data-rt-act="ok"]`}, close]));
        else if ('preference' in ex) { const [d, b] = ex.prefix.split('/'); s.push(step(t, `Select ${code('Static Routes')} and click ${code('New Static Route...')}. Destination ${code(d)}, mask ${code(maskOf(+b))}, gateway ${code(ex.nextHop)}, metric ${code(ex.preference)}. Click ${code('OK')}.`, [...route(d, maskOf(+b), ex.nextHop, ex.preference, 'Ethernet0'), close])); }
        else if ('preferredEdge' in ex) { const [d, b] = ex.network.split('/'); s.push(step(t, `Select ${code('Static Routes')} ▸ ${code('New Static Route...')}. Interface ${code(ex.preferredEdge)}, destination ${code(d)}, mask ${code(maskOf(+b))}, gateway ${code('172.31.0.1')}, and check ${code('Use this interface for return traffic')}. Click ${code('OK')}.`, [...route(d, maskOf(+b), '172.31.0.1', 10, ex.preferredEdge, true), close])); }
        else if ('destination' in ex) { const [d, b] = ex.destination.split('/'); s.push(step(t, `Select ${code('Static Routes')} ▸ ${code('New Static Route...')}. Destination ${code(d)}, mask ${code(maskOf(+b))}, gateway ${code(ex.nextHop)}. Click ${code('OK')}.`, [...route(d, maskOf(+b), ex.nextHop, 256, 'Ethernet0'), close])); }
        else if ('lifetime' in ex) s.push(step(t, `Select ${code('IPv6')} ▸ ${code('Router Advertisement')} and click ${code('Configure Interface...')}. Choose ${code(ex.interface)}, keep advertising on, prefix ${code(ex.prefix)}, valid lifetime ${code(ex.lifetime)}. Click ${code('OK')}.`, [{op: 'click', sel: '[data-rr="ra"]'}, {op: 'click', sel: '[data-rr-act="raif"]'}, {op: 'select', sel: '[data-rr-raif]', value: ex.interface}, {op: 'fill', sel: '[data-rr-prefix]', value: ex.prefix}, {op: 'fill', sel: '[data-rr-life]', value: ex.lifetime}, {op: 'click', sel: `${D('rr-ra')} [data-rt-act="ok"]`}, close]));
        else if ('defaultExport' in ex) s.push(step(t, `Select ${code('BGP Peers')} and double-click ${code(ex.neighbor)}. Leave only ${code('203.0.113.0/24')} checked (clear the internal and default routes). Click ${code('OK')}.`, [{op: 'click', sel: '[data-rr="bgp"]'}, {op: 'dblclick', sel: `[data-rr-peer="${ex.neighbor}"]`}, {op: 'uncheck', sel: '[data-rr-adv="10.0.0.0/8"]'}, {op: 'uncheck', sel: '[data-rr-adv="0.0.0.0/0"]'}, {op: 'click', sel: `${D('rr-peer')} [data-rt-act="ok"]`}, close]));
        else if ('syncLink' in ex) s.push(step(t, `Select ${code('Network Interfaces')} and double-click ${code(ex.syncLink)}. Check ${code('Use this link for session state synchronization')}, choose peer ${code(ex.peer)}, set ${code('IP MTU')} to ${code(ex.mtu)}. Click ${code('OK')}.`, [{op: 'click', sel: '[data-rr="ifs"]'}, {op: 'dblclick', sel: `[data-rr-if="${ex.syncLink}"]`}, {op: 'fill', sel: '[data-rr-mtu]', value: ex.mtu}, {op: 'check', sel: '[data-rr-sync]'}, {op: 'select', sel: '[data-rr-peer]', value: ex.peer}, {op: 'click', sel: `${D('rr-if')} [data-rt-act="ok"]`}, close]));
        else if ('payloadMtu' in ex) s.push(step(t, `Select ${code('Network Interfaces')} and double-click ${code(ex.tunnel)}. Set ${code('Payload IP MTU')} to ${code(ex.payloadMtu)} and ${code('Underlay interface MTU')} to ${code(ex.underlayMtu)}. Click ${code('OK')}.`, [{op: 'click', sel: '[data-rr="ifs"]'}, {op: 'dblclick', sel: `[data-rr-if="${ex.tunnel}"]`}, {op: 'fill', sel: '[data-rr-mtu]', value: ex.payloadMtu}, {op: 'fill', sel: '[data-rr-under]', value: ex.underlayMtu}, {op: 'click', sel: `${D('rr-if')} [data-rt-act="ok"]`}, close]));
        return s;
      }
    };
  })();

  /* ======================================================= Windows Server Backup: Recovery Wizard */
  (() => {
    const IDS = ['sysadmin9fix0', 'asysadmin11repair0', 'asysadmin15repair0', 'cyber8fix2', 'integrated10fix2'];
    const POINTS = ['FIN-0200', 'FIN-0199', 'AD-0200', 'AD-0199-UNVERIFIED', 'PRJ-0315', 'PRJ-0314', 'ENG-0100', 'ENG-0101-INFECTED', 'DSP-0300', 'DSP-0301'];
    function open(win) {
      const st = (win._rtSt7 ||= {}).wbadmin ||= {done: []};
      const t = IDS.map(T).find(x => x && !done(x.id)) || IDS.map(T).find(Boolean);
      const dlg = dialog({id: 'wsb', title: 'wbadmin - [Windows Server Backup (Local)\\Local Backup]', owner: win, width: 780, icon: 'admin', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Windows Server Backup (Local)</b><button type="button" class="d2 sel">Local Backup</button></div><div><h3 class="r6-iish">Local Backup</h3><p>You can perform a single backup or schedule a regular backup using this application.</p><table class="rt-grid r6-table"><tr><th>Time</th><th>Message</th><th>Description</th></tr>${POINTS.map((p, i) => `<tr><td>11/${28 - (i % 5)}/2026 1:00 AM</td><td>${p}</td><td>${/UNVERIFIED|INFECTED/.test(p) ? 'Successful (integrity warning)' : 'Successful'}</td></tr>`).join('')}</table></div><aside class="r6-actions"><h4>Actions</h4><button type="button">Backup Schedule...</button><button type="button">Backup Once...</button><button type="button" data-wsb-recover>Recover...</button><button type="button">Configure Performance Settings...</button><button type="button" data-rt-more>Other recovery tasks...</button></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-wsb-recover]').onclick = () => wizard(dlg);
      dlg.querySelector('[data-rt-more]').onclick = () => { closeDialog('wsb'); R.serverToolDialog(win, 'Windows Server Backup'); };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('wsb');
    }
    function wizard(owner) {
      const v = {server: 'this', point: '', type: 'Files and folders', item: '', loc: 'another', path: '', host: '', network: 'Production network', damaged: 'Overwrite', verify: false, runAs: ''};
      const P = ['start', 'date', 'type', 'items', 'options', 'confirm'];
      let page = 0;
      const w = dialog({id: 'wsb-wiz', title: 'Recovery Wizard', owner, width: 560, html: `<div class="r7-wiz"><nav data-wsb-nav></nav><div data-wsb-page></div></div><footer class="rt-btns"><button type="button" data-rt-act="back">&lt; Previous</button><button type="button" class="rt-default" data-rt-act="next">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const draw = () => {
        w.querySelector('[data-wsb-nav]').innerHTML = ['Getting Started', 'Select Backup Date', 'Select Recovery Type', 'Select Items to Recover', 'Specify Recovery Options', 'Confirmation'].map((l, i) => `<span class="${i === page ? 'on' : ''}">${l}</span>`).join('');
        const b = w.querySelector('[data-wsb-page]'), p = P[page];
        if (p === 'start') b.innerHTML = `<h3>Getting Started</h3><p>Where is the backup stored that you want to use for the recovery?</p><label class="rt-radio"><input type="radio" name="wsrv" checked> This server (DC01)</label><label class="rt-radio"><input type="radio" name="wsrv"> A backup stored on another location</label>`;
        if (p === 'date') b.innerHTML = `<h3>Select Backup Date</h3><p>Select the date of a backup to use for recovery. Backups are available for dates shown in bold.</p><label class="rt-row2"><span>Backup:</span><select data-wsb-point><option value=""></option>${POINTS.map(x => `<option ${x === v.point ? 'selected' : ''}>${x}</option>`).join('')}</select></label><p class="rt-note">Recovery points flagged “UNVERIFIED” or “INFECTED” failed integrity checks.</p>`;
        if (p === 'type') b.innerHTML = `<h3>Select Recovery Type</h3><p>What do you want to recover?</p>${['Files and folders', 'Hyper-V', 'Volumes', 'Applications', 'System state'].map(x => `<label class="rt-radio"><input type="radio" name="wtype" value="${x}" ${x === v.type ? 'checked' : ''}> ${x}</label>`).join('')}`;
        if (p === 'items') b.innerHTML = `<h3>Select Items to Recover</h3><p>Available items:</p><select data-wsb-item size="5">${['D:\\Finance\\Budget-2026', 'D:\\Shares\\PROJECTS', 'C:\\Windows\\NTDS', 'D:\\Apps\\Dispatch', 'E:\\Engineering'].map(x => `<option ${x === v.item ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
        if (p === 'options') b.innerHTML = `<h3>Specify Recovery Options</h3><p>Recovery destination</p><label class="rt-radio"><input type="radio" name="wloc" value="original" ${v.loc === 'original' ? 'checked' : ''}> Original location</label><label class="rt-radio"><input type="radio" name="wloc" value="another" ${v.loc === 'another' ? 'checked' : ''}> Another location:</label><input data-wsb-path value="${esc(v.path)}" placeholder="D:\\Restore\\..."><label class="rt-row2"><span>Recover on server:</span><select data-wsb-host>${['', 'DC01', 'DC-RECOVERY', 'FS01', 'APP-B'].map(x => `<option ${x === v.host ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="rt-row2"><span>Network:</span><select data-wsb-net>${['Production network', 'Isolated recovery network', 'Isolated recovery sandbox'].map(x => `<option ${x === v.network ? 'selected' : ''}>${x}</option>`).join('')}</select></label><p>When this wizard finds items in the recovery destination:</p><label class="rt-row2"><span>Existing damaged copy:</span><select data-wsb-dmg>${['Overwrite', 'Keep as read-only evidence', 'Delete'].map(x => `<option ${x === v.damaged ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="rt-check"><input type="checkbox" checked> Restore access control list (ACL) permissions to the file or folder being recovered</label><label class="rt-check"><input type="checkbox" data-wsb-verify ${v.verify ? 'checked' : ''}> Verify recovered files against the SHA-256 manifest</label><label class="rt-row2"><span>Run recovered service as:</span><input data-wsb-runas value="${esc(v.runAs)}" placeholder="corp\\account (optional)"></label>`;
        if (p === 'confirm') b.innerHTML = `<h3>Confirmation</h3><pre class="rt-summary">Backup: ${esc(v.point)}\nItems: ${esc(v.item)}\nDestination: ${esc(v.loc === 'original' ? 'Original location' : v.path || '(not set)')}\nServer: ${esc(v.host || 'DC01')} · Network: ${esc(v.network)}\nExisting damaged copy: ${esc(v.damaged)}\nVerify SHA-256 manifest: ${v.verify ? 'Yes' : 'No'}${v.runAs ? '\nRun as: ' + esc(v.runAs) : ''}</pre>`;
        $$('input[name=wtype]', b).forEach(i => i.onchange = () => v.type = i.value);
        $$('input[name=wloc]', b).forEach(i => i.onchange = () => v.loc = i.value);
        w.querySelector('[data-rt-act=back]').disabled = page === 0;
        w.querySelector('[data-rt-act=next]').textContent = page === P.length - 1 ? 'Recover' : 'Next >';
      };
      const read = () => {
        const g = s => w.querySelector(s);
        if (g('[data-wsb-point]')) v.point = g('[data-wsb-point]').value;
        if (g('[data-wsb-item]')) v.item = g('[data-wsb-item]').value;
        if (g('[data-wsb-path]')) { v.path = g('[data-wsb-path]').value.trim(); v.host = g('[data-wsb-host]').value; v.network = g('[data-wsb-net]').value; v.damaged = g('[data-wsb-dmg]').value; v.verify = g('[data-wsb-verify]').checked; v.runAs = g('[data-wsb-runas]').value.trim(); }
      };
      w.querySelector('[data-rt-act=back]').onclick = () => { read(); page--; draw(); };
      w.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('wsb-wiz');
      w.querySelector('[data-rt-act=next]').onclick = async () => {
        read();
        if (P[page] === 'date' && !v.point) { await msgbox('Recovery Wizard', 'Select a backup to continue.', {owner: w, icon: 'warn'}); return; }
        if (P[page] === 'items' && !v.item) { await msgbox('Recovery Wizard', 'Select at least one item to recover.', {owner: w, icon: 'warn'}); return; }
        if (P[page] === 'options' && v.loc === 'another' && !v.path) { await msgbox('Recovery Wizard', 'Type the path of the alternate location.', {owner: w, icon: 'warn'}); return; }
        if (page < P.length - 1) { page++; draw(); return; }
        closeDialog('wsb-wiz');
        await msgbox('Recovery Progress', `Recovery of ${v.item} from ${v.point} completed successfully.${v.verify ? '\nSHA-256 manifest verification: all files match.' : ''}`, {owner});
        const s = (id, vals, text) => { const t = T(id); if (t && !done(id) && Object.entries(vals).every(([k, x]) => norm(x) === norm(t.expected[k]))) report(owner, R.commitTask(t, vals), text); };
        const dest = v.loc === 'original' ? 'Original location' : v.path;
        s('sysadmin9fix0', {backup: v.point, destination: dest}, 'Backup staged.');
        s('asysadmin11repair0', {backup: v.point, host: v.host, network: v.network === 'Isolated recovery network' ? 'Isolated recovery' : v.network}, 'Directory recovery staged in isolation.');
        s('asysadmin15repair0', {source: v.item.includes('PROJECTS') ? 'PROJECTS' : v.item, damagedCopy: v.damaged === 'Keep as read-only evidence' ? 'Read-only evidence' : v.damaged, snapshot: v.point}, 'Damaged copy preserved; restore staged.');
        s('cyber8fix2', {backup: v.point, target: v.network, integrity: v.verify ? 'SHA-256 verified' : 'Not verified'}, 'Recovery validated in isolation.');
        s('integrated10fix2', {snapshot: v.point, staging: /Isolated/.test(v.network) ? 'Isolated' : 'Production', integrity: v.verify ? 'SHA-256 verified' : 'Not verified', runAs: v.runAs}, 'Business recovery staged and validated.');
      };
      draw();
    }
    R.serverTools['Windows Server Backup'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, point = ex.backup || ex.snapshot, N = `${D('wsb-wiz')} [data-rt-act="next"]`;
        const item = {sysadmin9fix0: 'D:\\Finance\\Budget-2026', asysadmin11repair0: 'C:\\Windows\\NTDS', asysadmin15repair0: 'D:\\Shares\\PROJECTS', cyber8fix2: 'E:\\Engineering', integrated10fix2: 'D:\\Apps\\Dispatch'}[t.id];
        const opts = [{op: 'fill', sel: '[data-wsb-path]', value: ex.destination || 'D:\\Restore\\' + point}];
        const words = [`destination ${code(ex.destination || 'D:\\Restore\\' + point)}`];
        if (ex.host) { opts.push({op: 'select', sel: '[data-wsb-host]', value: ex.host}); words.push(`server ${code(ex.host)}`); }
        const net = ex.network ? 'Isolated recovery network' : ex.target || (ex.staging === 'Isolated' ? 'Isolated recovery sandbox' : null);
        if (net) { opts.push({op: 'select', sel: '[data-wsb-net]', value: net}); words.push(`network ${code(net)}`); }
        if (ex.damagedCopy) { opts.push({op: 'select', sel: '[data-wsb-dmg]', value: 'Keep as read-only evidence'}); words.push(`existing damaged copy ${code('Keep as read-only evidence')}`); }
        if (ex.integrity) { opts.push({op: 'check', sel: '[data-wsb-verify]'}); words.push(`check ${code('Verify recovered files against the SHA-256 manifest')}`); }
        if (ex.runAs) { opts.push({op: 'fill', sel: '[data-wsb-runas]', value: ex.runAs}); words.push(`run as ${code(ex.runAs)}`); }
        return [step(t, o.text, o.ops),
          step(t, `In Actions click ${code('Recover...')}. Keep ${code('This server')} and click ${code('Next')}. Select backup ${code(point)} (not one flagged UNVERIFIED or INFECTED) and click ${code('Next')}; keep ${code('Files and folders')}, click ${code('Next')}; select ${code(item)}, click ${code('Next')}.`, [{op: 'click', sel: '[data-wsb-recover]'}, {op: 'click', sel: N}, {op: 'select', sel: '[data-wsb-point]', value: point}, {op: 'click', sel: N}, {op: 'click', sel: N}, {op: 'select', sel: '[data-wsb-item]', value: item}, {op: 'click', sel: N}]),
          step(t, `On ${code('Specify Recovery Options')} choose ${code('Another location')} and set ${words.join(', ')}. Click ${code('Next')}, review, click ${code('Recover')} and ${code('OK')}.`, [...opts, {op: 'click', sel: N}, {op: 'click', sel: N}, okMsg, {op: 'click', sel: `${D('wsb')} [data-rt-act="close"]`}])];
      }
    };
  })();
})();
