/* Real-tool workflows, batch 3: router configuration by Cisco IOS commands.
   The router's tasks are completed by typing real IOS configuration (subinterfaces, ACLs, static
   routes) in the console; the running configuration is translated into the lab's task fields. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui) return;
  const {code, esc, norm, commit, tasksOf, done} = R.ui;
  const rt = () => window.PrempehDesktopLab.getRuntime();

  /* ---------------------------------------------------------------- Cisco IOS router */
  const ios = {lab: null, cfg: null};
  const cfg = () => {
    if (ios.lab !== rt().current) { ios.lab = rt().current; ios.cfg = {subif: {}, acls: {}, aclOrder: [], acl: null, iface: '', lastAce: null}; }
    return ios.cfg;
  };
  const ifName = raw => {
    const m = String(raw).toLowerCase().replace(/\s+/g, '').match(/^(?:g|gi|gig|gigabitethernet)(\d+\/\d+)(?:\.(\d+))?$/);
    return m ? `GigabitEthernet${m[1]}${m[2] ? '.' + m[2] : ''}` : null;
  };
  const maskBits = m => m.split('.').reduce((n, x) => n + (Number(x).toString(2).match(/1/g) || []).length, 0);
  const wildBits = w => 32 - maskBits(w);
  const isIp = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) && v.split('.').every(x => +x <= 255);
  /* Parse one ACL address spec starting at tokens[i]; returns [text, nextIndex] or null. */
  function addr(tokens, i) {
    const t = tokens[i];
    if (t === 'any') return ['any', i + 1];
    if (t === 'host' && isIp(tokens[i + 1])) return [tokens[i + 1], i + 2];
    if (isIp(t) && isIp(tokens[i + 1])) return [`${t}/${wildBits(tokens[i + 1])}`, i + 2];
    return null;
  }
  function ace(words) {
    const [action, proto, ...rest] = words;
    if (!['permit', 'deny'].includes(action) || !['ip', 'tcp', 'udp', 'icmp'].includes(proto)) return '% Invalid input detected at \'^\' marker.';
    const s = addr(rest, 0); if (!s) return '% Incomplete command.';
    const d = addr(rest, s[1]); if (!d) return '% Incomplete command.';
    return {action, proto, source: s[0], destination: d[0], extra: rest.slice(d[1]).join(' ')};
  }
  function modeOf(original) {
    const p = original('router') || '';
    return p.includes('(config-if)') ? 'interface' : p.includes('(config)') ? 'config' : p.endsWith('#') ? 'exec' : 'user';
  }
  function runningConfig(c) {
    const s = window.PrempehEnterprise?.capture?.() || {};
    const lines = ['Building configuration...', '', 'Current configuration : 1874 bytes', '!', 'version 15.4', 'hostname R1', '!', 'interface GigabitEthernet0/0', ' description Trunk to SW1 Gi0/24', ' no ip address', ' duplex auto', ' speed auto', '!'];
    Object.entries(c.subif).sort().forEach(([n, x]) => { lines.push(`interface ${n}`); if (x.encap) lines.push(` encapsulation dot1Q ${x.encap}`); if (x.ip) lines.push(` ip address ${x.ip} ${x.mask}`); lines.push('!'); });
    lines.push('interface GigabitEthernet0/1', ' ip address 172.16.254.1 255.255.255.252', '!');
    c.aclOrder.forEach(n => { lines.push(`ip access-list extended ${n}`); c.acls[n].forEach(a => lines.push(` ${a.action} ${a.proto} ${a.raw}`)); lines.push('!'); });
    (s.routes || []).forEach(([prefix, nh]) => { const [net, bits] = prefix.split('/'); const mask = [0, 0, 0, 0].map((_, i) => (0xffffffff << (32 - bits) >>> (24 - i * 8)) & 255).join('.'); lines.push(`ip route ${net} ${mask} ${nh}`); });
    lines.push('!', 'line con 0', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end');
    return lines.join('\n');
  }
  function evaluate() {
    const c = cfg();
    for (const t of tasksOf('router')) {
      if (done(t.id)) continue;
      const ex = t.expected; let v = null;
      if ('users' in ex) {
        const a = c.subif['GigabitEthernet0/0.10'], b = c.subif['GigabitEthernet0/0.20'];
        if (a && b) v = {users: a.ip || '', servers: b.ip || '', encap10: a.encap || '', encap20: b.encap || ''};
      } else if ('action' in ex && 'source' in ex && c.lastAce) {
        v = {action: c.lastAce.action, source: c.lastAce.source, destination: c.lastAce.destination};
      }
      if (!v || t.fields.some(([k]) => !String(v[k] ?? '').trim())) continue;
      if (t.fields.some(([k]) => norm(v[k]) !== norm(ex[k]))) continue;
      commit(t, v);
    }
  }
  function install() {
    const E = window.PrempehEnterprise; if (!E || E._rtIos) return;
    E._rtIos = true;
    const original = E.commandFromState, originalPrompt = E.prompt;
    E.prompt = app => {
      const p = originalPrompt(app); if (app !== 'router') return p;
      const c = cfg();
      if (c.acl) return 'R1(config-ext-nacl)#';
      if (p.includes('(config-if)') && c.iface.includes('.')) return p.replace('(config-if)', '(config-subif)');
      return p;
    };
    E.commandFromState = (app, raw) => {
      if (app !== 'router') return original(app, raw);
      const c = cfg(), line = String(raw || '').trim(), words = line.toLowerCase().split(/\s+/), cmd = words.join(' ');
      const mode = modeOf(originalPrompt);
      if (c.acl) {
        if (cmd === 'exit') { c.acl = null; return ''; }
        if (cmd === 'end') { c.acl = null; return original(app, 'end'); }
        if (words[0] === 'permit' || words[0] === 'deny') {
          const a = ace(words); if (typeof a === 'string') return a;
          a.raw = line.split(/\s+/).slice(2).join(' '); c.acls[c.acl].push(a); c.lastAce = a; evaluate(); return '';
        }
        if (words[0] === 'no' && (words[1] === 'permit' || words[1] === 'deny')) { const a = ace(words.slice(1)); c.acls[c.acl] = c.acls[c.acl].filter(x => !(x.action === a.action && x.source === a.source && x.destination === a.destination)); return ''; }
        return '% Invalid input detected at \'^\' marker.';
      }
      if (cmd === 'enable') { original(app, cmd); return ''; }
      if (cmd === 'configure terminal' || cmd === 'conf t') { const o = original(app, cmd); return String(o).startsWith('%') ? '% Invalid input detected at \'^\' marker.' : 'Enter configuration commands, one per line.  End with CNTL/Z.'; }
      if (words[0] === 'interface' && words.length >= 2) {
        const n = ifName(words.slice(1).join('')); if (!n) return '% Invalid input detected at \'^\' marker.';
        const out = original(app, 'interface ' + n.toLowerCase()); if (String(out).startsWith('%')) return out;
        c.iface = n; if (n.includes('.')) c.subif[n] ||= {}; return '';
      }
      if (cmd === 'exit' || cmd === 'end') { c.iface = cmd === 'exit' && mode === 'interface' ? '' : c.iface; if (cmd === 'end') c.iface = ''; return original(app, cmd) ? '' : ''; }
      if (words[0] === 'encapsulation') {
        if (mode !== 'interface') return '% Invalid input detected at \'^\' marker.';
        if (words[1] !== 'dot1q' || !/^\d+$/.test(words[2] || '')) return '% Incomplete command.';
        if (!c.iface.includes('.')) return '% Configuring IEEE 802.1Q encapsulation requires a subinterface.';
        c.subif[c.iface].encap = words[2]; evaluate(); return '';
      }
      if (words[0] === 'ip' && words[1] === 'address' && mode === 'interface') {
        if (!isIp(words[2] || '') || !isIp(words[3] || '')) return '% Invalid input detected at \'^\' marker.';
        if (c.iface.includes('.') && !c.subif[c.iface].encap) return '% Configure encapsulation on the subinterface before assigning an IP address.';
        if (c.iface.includes('.')) Object.assign(c.subif[c.iface], {ip: words[2], mask: words[3]});
        evaluate(); return '';
      }
      if (cmd === 'no shutdown' || cmd === 'shutdown') return mode === 'interface' ? '' : '% Invalid input detected at \'^\' marker.';
      if (words[0] === 'ip' && words[1] === 'access-list' && words[2] === 'extended' && words[3]) {
        if (mode !== 'config') return '% Invalid input detected at \'^\' marker.';
        const n = line.split(/\s+/)[3]; if (!c.acls[n]) { c.acls[n] = []; c.aclOrder.push(n); } c.acl = n; return '';
      }
      if (words[0] === 'access-list' && /^\d+$/.test(words[1] || '')) {
        if (mode !== 'config') return '% Invalid input detected at \'^\' marker.';
        const a = ace(words.slice(2)); if (typeof a === 'string') return a;
        const n = words[1]; if (!c.acls[n]) { c.acls[n] = []; c.aclOrder.push(n); }
        a.raw = line.split(/\s+/).slice(4).join(' '); c.acls[n].push(a); c.lastAce = a; evaluate(); return '';
      }
      if (words[0] === 'ip' && words[1] === 'access-group' && mode === 'interface') return '';
      if (words[0] === 'ip' && words[1] === 'route') {
        if (mode !== 'config') return '% Invalid input detected at \'^\' marker.';
        const [net, mask, next] = words.slice(2);
        if (!isIp(net || '') || !isIp(mask || '') || !isIp(next || '')) return '% Invalid input detected at \'^\' marker.';
        // Install the route in the running table (right or wrong, as IOS would), then validate the ticket.
        const E = window.PrempehEnterprise, sim = E.capture(), prefix = `${net}/${maskBits(mask)}`;
        sim.routes = (sim.routes || []).filter(r => r[0] !== prefix); sim.routes.push([prefix, next]); E.restore(sim);
        for (const t of tasksOf('router')) if (!done(t.id) && 'network' in t.expected && t.expected.network === net && t.expected.mask === mask && t.expected.next === next) commit(t, {network: net, mask, next});
        return '';
      }
      if (cmd === 'show running-config' || cmd === 'show run' || cmd === 'sh run') return mode === 'user' ? '% Invalid input detected at \'^\' marker.' : runningConfig(c);
      if (cmd === 'show access-lists' || cmd === 'show ip access-lists') return c.aclOrder.length ? c.aclOrder.map(n => `Extended IP access list ${n}\n` + c.acls[n].map((a, i) => `    ${(i + 1) * 10} ${a.action} ${a.proto} ${a.raw}`).join('\n')).join('\n') : '';
      if (cmd === 'copy running-config startup-config' || cmd === 'wr' || cmd === 'write memory') return 'Destination filename [startup-config]?\nBuilding configuration...\n[OK]';
      return original(app, raw);
    };
  }
  install();
  document.addEventListener('DOMContentLoaded', install);
  R.stateHook?.('ios', {capture: () => ios.lab === rt().current ? ios.cfg : null, restore: v => { if (v) { ios.lab = rt().current; ios.cfg = v; } }});

  /* ---------------------------------------------------------------- Edge firewall web configurator */
  const {dialog, closeDialog, msgbox, $, $$} = R.ui;
  R.register('firewall', (() => {
    const IFACES = ['WAN', 'LAN', 'GUEST', 'VPN'];
    const ALIASES = [['Internal networks', 'Network(s)', '10.0.0.0/8 172.16.0.0/12 192.168.0.0/16'], ['CLIENT-61', 'Host(s)', '10.61.0.61'], ['OT reporting gateway', 'Host(s)', '10.150.9.5'], ['IT telemetry collector', 'Host(s)', '10.160.9.20'], ['checkout pods', 'Network(s)', '10.120.4.0/24'], ['inventory:8443', 'Host(s)', '10.120.8.40'], ['CORP-DNS', 'Host(s)', '10.10.0.53']];
    const MAPPED = ['source', 'destination', 'port', 'action', 'protocol', 'type', 'icmpv6Type', 'edge', 'statefulReturn', 'purpose', 'translation', 'tunnel', 'local', 'remote'];
    const fallback = t => t.fields.some(([k]) => !MAPPED.includes(k)) || ['cyber10fix1', 'acyber14repair1'].includes(t.id);
    function seed() {
      const rules = {
        WAN: [{action: 'Block', family: 'IPv4', proto: 'any', src: 'RFC1918 networks', dst: 'any', port: '', desc: 'Block private networks', fixed: true}],
        LAN: [{action: 'Pass', family: 'IPv4', proto: 'TCP', src: 'any', dst: 'This Firewall', port: '443', desc: 'Anti-Lockout Rule', fixed: true}, {action: 'Pass', family: 'IPv4', proto: 'any', src: 'LAN net', dst: 'any', port: '', desc: 'Default allow LAN to any rule'}],
        GUEST: [{action: 'Pass', family: 'IPv4', proto: 'any', src: 'VLAN90', dst: 'any', port: '', desc: 'Temporary guest access (review)'}],
        VPN: []
      };
      const nat = [{src: 'LAN net', dst: 'any', noNat: false, desc: 'Auto created rule - LAN to WAN'}];
      const p2 = [{tunnel: 'tunnel-01', local: '172.16.30.0/24', remote: '10.50.0.0/16'}, {tunnel: 'tunnel-02', local: '10.28.0.0/24', remote: '10.80.0.0/24'}];
      return {rules, nat, p2, edge: 'EDGE-A', page: 'dash', iface: 'LAN', dirty: false, ticket: {}, last: null};
    }
    const S = win => win._rtFw ||= seed();
    const fmtAddr = (type, addr, bits) => type === 'any' ? 'any' : type === 'network' ? `${addr}/${bits}` : type === 'single' ? addr : type;
    function render(win) {
      const st = S(win), body = win.querySelector('.vm-app-body'); if (!body) return;
      let root = body.querySelector(':scope > .rt-root');
      if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-browser'; body.prepend(root); }
      const url = {dash: 'index.php', rules: `firewall_rules.php?if=${st.iface.toLowerCase()}`, edit: 'firewall_rules_edit.php', nat: 'firewall_nat_out.php', natedit: 'firewall_nat_out_edit.php', ipsec: 'vpn_ipsec.php', p2: 'vpn_ipsec_phase2.php', ha: 'system_hasync.php', aliases: 'firewall_aliases.php', ticket: 'diag_edge_actions.php'}[st.page] || 'index.php';
      const crumbs = {dash: 'Status / Dashboard', rules: `Firewall / Rules / ${st.iface}`, edit: 'Firewall / Rules / Edit', nat: 'Firewall / NAT / Outbound', natedit: 'Firewall / NAT / Outbound / Edit', ipsec: 'VPN / IPsec / Tunnels', p2: 'VPN / IPsec / Tunnels / Edit Phase 2', ha: 'System / High Availability Sync', aliases: 'Firewall / Aliases / IP', ticket: 'Diagnostics / Edge Actions'}[st.page];
      const menu = (id, label, items) => `<div class="fw-menu"><button type="button" data-fw-menu="${id}">${label} ▾</button><div class="fw-drop" hidden>${items.map(([p, l]) => `<button type="button" data-fw-nav="${p}">${l}</button>`).join('')}</div></div>`;
      root.innerHTML = `<div class="rt-chrome"><div class="rt-chrome-tab"><i></i>${esc(st.edge.toLowerCase())}.corp.local - ${esc(crumbs)}</div><div class="rt-chrome-bar"><span class="rt-lock"></span><span class="rt-url">https://${esc(st.edge.toLowerCase())}.corp.local/${url}</span></div></div>
        <div class="fw-top"><b class="fw-brand">EDGE<span>FW</span></b>${menu('system', 'System', [['ha', 'High Avail. Sync'], ['dash', 'General Setup']])}<button type="button" data-fw-nav="dash" class="fw-plain">Interfaces</button>${menu('firewall', 'Firewall', [['aliases', 'Aliases'], ['nat', 'NAT'], ['rules', 'Rules']])}<button type="button" class="fw-plain" data-fw-nav="dash">Services</button>${menu('vpn', 'VPN', [['ipsec', 'IPsec']])}<button type="button" class="fw-plain" data-fw-nav="dash">Status</button>${menu('diag', 'Diagnostics', [['ticket', 'Edge Actions']])}<span class="fw-spacer"></span><label class="fw-edge">Device <select data-fw-edge>${['EDGE-A', 'EDGE-B'].map(e => `<option ${e === st.edge ? 'selected' : ''}>${e}</option>`).join('')}</select></label></div>
        <div class="fw-page"><h1>${esc(crumbs)}</h1>${st.dirty ? `<div class="fw-alert">The firewall configuration has been changed.<br>The changes must be applied for them to take effect.<button type="button" data-fw-act="apply">✓ Apply Changes</button></div>` : st.applied ? `<div class="fw-ok">The changes have been applied successfully.</div>` : ''}${page(st, win)}</div>`;
      wire(win, root);
    }
    function page(st, win) {
      if (st.page === 'dash') return `<div class="fw-panel"><h2>System Information</h2><table class="fw-table"><tr><th>Name</th><td>${esc(st.edge)}.corp.local</td></tr><tr><th>System</th><td>Edge firewall appliance</td></tr><tr><th>Version</th><td>2.7.2-RELEASE (amd64)</td></tr><tr><th>Uptime</th><td>41 Days 06 Hours 12 Minutes</td></tr><tr><th>State table size</th><td>1% (4211/1600000)</td></tr></table></div><div class="fw-panel"><h2>Interfaces</h2><table class="fw-table">${IFACES.map(i => `<tr><th>${i}</th><td>▲ up</td><td>1000baseT &lt;full-duplex&gt;</td></tr>`).join('')}</table></div>`;
      if (st.page === 'rules') {
        const list = st.rules[st.iface];
        return `<div class="fw-tabs">${IFACES.map(i => `<button type="button" data-fw-if="${i}" class="${i === st.iface ? 'on' : ''}">${i === 'GUEST' ? 'GUEST (VLAN90)' : i}</button>`).join('')}</div><div class="fw-panel"><h2>Rules (Drag to Change Order)</h2><table class="fw-table fw-rules"><tr><th></th><th>States</th><th>Protocol</th><th>Source</th><th>Port</th><th>Destination</th><th>Port</th><th>Gateway</th><th>Description</th><th>Actions</th></tr>${list.map((r, i) => `<tr data-fw-rule="${i}"><td><span class="fw-act fw-${r.action.toLowerCase()}">${r.action === 'Pass' ? '✓' : '✕'}</span></td><td>0/0 B</td><td>${esc(r.family)} ${esc(r.proto === 'any' ? '*' : r.proto)}${r.icmp ? ' (' + esc(r.icmp) + ')' : ''}</td><td>${esc(r.src)}</td><td>*</td><td>${esc(r.dst)}</td><td>${esc(r.port || '*')}</td><td>*</td><td>${esc(r.desc || '')}</td><td>${r.fixed ? '' : `<button type="button" data-fw-edit="${i}" title="Edit">✎</button><button type="button" data-fw-del="${i}" title="Delete">🗑</button>`}</td></tr>`).join('') || '<tr><td colspan="10">No rules are currently defined for this interface. All incoming connections on this interface will be blocked until pass rules are added.</td></tr>'}</table></div><div class="fw-buttons"><button type="button" class="fw-green" data-fw-act="add">⤒ Add</button><button type="button" class="fw-green" data-fw-act="addb">⤓ Add</button><button type="button" class="fw-blue" data-fw-act="saveorder">Save</button></div>`;
      }
      if (st.page === 'edit') {
        const r = st.editing.rule, opt = (name, list, cur) => `<select data-fw-f="${name}">${list.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
        const addrRow = (pre, r2) => `<div class="fw-row"><label>${pre === 'src' ? 'Source' : 'Destination'}</label><div class="fw-inline"><label class="fw-ck"><input type="checkbox" data-fw-f="${pre}inv"> Invert match</label>${opt(pre + 'type', ['any', 'Single host or alias', 'Network', 'LAN net', 'VLAN90', 'This Firewall'], r2.type)}<input data-fw-f="${pre}addr" value="${esc(r2.addr)}" placeholder="Source Address" list="fw-aliases"><span>/</span>${opt(pre + 'bits', Array.from({length: 32}, (_, i) => String(32 - i)), r2.bits)}</div></div>`;
        return `<datalist id="fw-aliases">${ALIASES.map(a => `<option value="${esc(a[0])}">`).join('')}</datalist><div class="fw-panel"><h2>Edit Firewall Rule</h2><div class="fw-form">
          <div class="fw-row"><label>Action</label><div>${opt('action', ['Pass', 'Block', 'Reject'], r.action)}<p class="fw-help">Choose what to do with packets that match the criteria specified below. Hint: the difference between block and reject is that with reject, a packet (TCP RST or ICMP port unreachable for UDP) is returned to the sender.</p></div></div>
          <div class="fw-row"><label>Interface</label><div>${opt('iface', IFACES, st.iface)}</div></div>
          <div class="fw-row"><label>Address Family</label><div>${opt('family', ['IPv4', 'IPv6', 'IPv4+IPv6'], r.family)}</div></div>
          <div class="fw-row"><label>Protocol</label><div>${opt('proto', ['TCP', 'UDP', 'TCP/UDP', 'ICMP', 'any'], r.proto)}</div></div>
          <div class="fw-row" data-fw-icmprow ${r.proto === 'ICMP' ? '' : 'hidden'}><label>ICMP Subtypes</label><div>${opt('icmp', ['any', 'Echo request', 'Echo reply', 'Destination unreachable', 'Packet too big (type 2)', 'Fragmentation needed (type 3 code 4)', 'Time exceeded'], r.icmp || 'any')}</div></div>
          <h3>Source</h3>${addrRow('src', r.srcParts)}
          <h3>Destination</h3>${addrRow('dst', r.dstParts)}
          <div class="fw-row" data-fw-portrow><label>Destination Port Range</label><div class="fw-inline">From ${opt('portsel', ['(other)', 'HTTP', 'HTTPS', 'SSH', 'DNS', 'any'], r.port === '443' ? 'HTTPS' : r.port ? '(other)' : 'any')}<input data-fw-f="port" value="${esc(r.port)}" placeholder="Custom"> To <input disabled placeholder="Custom"></div></div>
          <h3>Extra Options</h3><div class="fw-row"><label>Log</label><div><label class="fw-ck"><input type="checkbox"> Log packets that are handled by this rule</label></div></div><div class="fw-row"><label>Description</label><div><input data-fw-f="desc" value="${esc(r.desc || '')}" class="wide"></div></div>
          <div class="fw-row"><label>State type</label><div>${opt('state', ['Keep', 'Sloppy', 'Synproxy', 'None'], r.state || 'Keep')}<p class="fw-help">Keep: return traffic for an allowed connection is permitted automatically.</p></div></div>
          </div></div><div class="fw-buttons"><button type="button" class="fw-blue" data-fw-act="save">💾 Save</button><button type="button" data-fw-nav="rules">Cancel</button></div>`;
      }
      if (st.page === 'nat') return `<div class="fw-tabs"><button type="button" class="on">Outbound</button><button type="button" data-fw-nav="nat">Port Forward</button><button type="button" data-fw-nav="nat">1:1</button></div><div class="fw-panel"><h2>Outbound NAT Mode</h2><div class="fw-inline fw-pad">${['Automatic outbound NAT rule generation', 'Hybrid Outbound NAT rule generation', 'Manual Outbound NAT rule generation', 'Disable Outbound NAT rule generation'].map((m, i) => `<label class="fw-ck"><input type="radio" name="natmode" ${i === 1 ? 'checked' : ''}> ${m}</label>`).join('')}</div></div><div class="fw-panel"><h2>Mappings</h2><table class="fw-table"><tr><th></th><th>Interface</th><th>Source</th><th>Destination</th><th>NAT Address</th><th>Description</th><th>Actions</th></tr>${st.nat.map((n, i) => `<tr><td>${n.noNat ? '✕' : '✓'}</td><td>WAN</td><td>${esc(n.src)}</td><td>${esc(n.dst)}</td><td>${n.noNat ? '<i>NO NAT</i>' : 'WAN address'}</td><td>${esc(n.desc)}</td><td><button type="button" data-fw-natedit="${i}">✎</button></td></tr>`).join('')}</table></div><div class="fw-buttons"><button type="button" class="fw-green" data-fw-act="natadd">⤒ Add</button><button type="button" class="fw-blue">Save</button></div>`;
      if (st.page === 'natedit') { const n = st.editing.nat; return `<div class="fw-panel"><h2>Edit Advanced Outbound NAT Entry</h2><div class="fw-form"><div class="fw-row"><label>Disabled</label><div><label class="fw-ck"><input type="checkbox"> Disable this rule</label></div></div><div class="fw-row"><label>Do not NAT</label><div><label class="fw-ck"><input type="checkbox" data-fw-f="nonat" ${n.noNat ? 'checked' : ''}> Enabling this option will disable NAT for traffic matching this rule and stop processing Outbound NAT rules</label></div></div><div class="fw-row"><label>Interface</label><div><select><option>WAN</option><option>VPN</option></select></div></div><div class="fw-row"><label>Protocol</label><div><select><option>any</option></select></div></div><div class="fw-row"><label>Source</label><div class="fw-inline"><select><option>Network</option></select><input data-fw-f="natsrc" value="${esc(n.src === 'LAN net' ? '' : n.src)}" placeholder="Source network (CIDR)"></div></div><div class="fw-row"><label>Destination</label><div class="fw-inline"><select><option>Network</option><option>Any</option></select><input data-fw-f="natdst" value="${esc(n.dst === 'any' ? '' : n.dst)}" placeholder="Destination network (CIDR)"></div></div><div class="fw-row"><label>Translation Address</label><div><select data-fw-f="nataddr" ${n.noNat ? 'disabled' : ''}><option>Interface Address</option></select></div></div><div class="fw-row"><label>Description</label><div><input data-fw-f="natdesc" value="${esc(n.desc)}" class="wide"></div></div></div></div><div class="fw-buttons"><button type="button" class="fw-blue" data-fw-act="natsave">💾 Save</button><button type="button" data-fw-nav="nat">Cancel</button></div>`; }
      if (st.page === 'ipsec') return `<div class="fw-tabs"><button type="button" class="on">Tunnels</button><button type="button">Mobile Clients</button><button type="button">Pre-Shared Keys</button></div><div class="fw-panel"><h2>IPsec Tunnels</h2><table class="fw-table"><tr><th>IKE</th><th>Remote Gateway</th><th>Mode</th><th>P1 Description</th><th>Actions</th></tr>${st.p2.map((p, i) => `<tr><td>V2</td><td>WAN 203.0.113.${20 + i}</td><td>Main</td><td>${esc(p.tunnel)}</td><td></td></tr><tr class="fw-p2"><td colspan="5"><table class="fw-table"><tr><th>Mode</th><th>Local Subnet</th><th>Remote Subnet</th><th>P2 Protocol</th><th>Actions</th></tr><tr><td>Tunnel IPv4</td><td>${esc(p.local)}</td><td>${esc(p.remote)}</td><td>ESP</td><td><button type="button" data-fw-p2="${i}">✎</button></td></tr></table></td></tr>`).join('')}</table></div>`;
      if (st.page === 'p2') { const p = st.editing.p2; return `<div class="fw-panel"><h2>General Information — ${esc(p.tunnel)} Phase 2</h2><div class="fw-form"><div class="fw-row"><label>Mode</label><div><select><option>Tunnel IPv4</option></select></div></div><div class="fw-row"><label>Local Network</label><div class="fw-inline"><select><option>Network</option></select><input data-fw-f="p2local" value="${esc(p.local)}"></div></div><div class="fw-row"><label>NAT/BINAT translation</label><div><select><option>None</option></select></div></div><div class="fw-row"><label>Remote Network</label><div class="fw-inline"><select><option>Network</option></select><input data-fw-f="p2remote" value="${esc(p.remote)}"></div></div></div></div><div class="fw-buttons"><button type="button" class="fw-blue" data-fw-act="p2save">💾 Save</button><button type="button" data-fw-nav="ipsec">Cancel</button></div>`; }
      if (st.page === 'aliases') return `<div class="fw-panel"><h2>Firewall Aliases IP</h2><table class="fw-table"><tr><th>Name</th><th>Type</th><th>Values</th></tr>${ALIASES.map(a => `<tr><td>${esc(a[0])}</td><td>${esc(a[1])}</td><td>${esc(a[2])}</td></tr>`).join('')}</table></div>`;
      if (st.page === 'ha' || st.page === 'ticket') {
        const tasks = tasksOf('firewall').filter(t => fallback(t) && !done(t.id) && (st.page === 'ha') === t.fields.some(([k]) => ['peer', 'syncLink', 'activeEdge', 'sessionSync'].includes(k)));
        const ha = st.page === 'ha' ? `<div class="fw-panel"><h2>State Synchronization Settings (pfsync)</h2><div class="fw-form"><div class="fw-row"><label>Synchronize states</label><div><label class="fw-ck"><input type="checkbox" checked> pfsync transfers state insertion, update, and deletion messages between firewalls.</label></div></div><div class="fw-row"><label>Synchronize Interface</label><div><select><option>SYNC-01</option><option>LAN</option></select></div></div><div class="fw-row"><label>pfsync Synchronize Peer IP</label><div><input value="10.255.0.2"></div></div></div></div>` : '';
        return ha + (tasks.length ? tasks.map(t => `<div class="fw-panel" data-fw-ticket="${t.id}"><h2>${esc(t.title)}</h2><div class="fw-form">${t.fields.map(([k, l, type, opts]) => `<div class="fw-row"><label>${esc(l.replace(/^\w/, c => c.toUpperCase()))}</label><div>${type === 'select' ? `<select data-fw-tf="${k}"><option></option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : `<input data-fw-tf="${k}">`}</div></div>`).join('')}</div><div class="fw-buttons"><button type="button" class="fw-blue" data-fw-tsave="${t.id}">💾 Save</button></div></div>`).join('') : st.page === 'ticket' ? '<div class="fw-panel"><p class="fw-pad">No edge actions are pending.</p></div>' : '');
      }
      return '';
    }
    function wire(win, root) {
      const st = S(win), go = p => { st.page = p; st.applied = false; render(win); };
      $$('[data-fw-menu]', root).forEach(b => b.onclick = e => { e.stopPropagation(); const d = b.nextElementSibling, open = d.hidden; $$('.fw-drop', root).forEach(x => x.hidden = true); d.hidden = !open; });
      root.onclick = e => { if (!e.target.closest('.fw-menu')) $$('.fw-drop', root).forEach(x => x.hidden = true); };
      $$('[data-fw-nav]', root).forEach(b => b.onclick = () => go(b.dataset.fwNav));
      root.querySelector('[data-fw-edge]').onchange = e => { st.edge = e.target.value; render(win); };
      $$('[data-fw-if]', root).forEach(b => b.onclick = () => { st.iface = b.dataset.fwIf; render(win); });
      const split = a => { if (!a || a === 'any') return {type: 'any', addr: '', bits: '32'}; if (['LAN net', 'VLAN90', 'This Firewall'].includes(a)) return {type: a, addr: '', bits: '32'}; const [x, b] = a.split('/'); return b ? {type: 'Network', addr: x, bits: b} : {type: 'Single host or alias', addr: x, bits: '32'}; };
      const edit = i => { const r = i == null ? {action: 'Pass', family: 'IPv4', proto: 'TCP', src: 'any', dst: 'any', port: '', desc: ''} : st.rules[st.iface][i]; st.editing = {index: i, rule: {...r, srcParts: split(r.src), dstParts: split(r.dst)}}; go('edit'); };
      root.querySelector('[data-fw-act=add]')?.addEventListener('click', () => edit(null));
      root.querySelector('[data-fw-act=addb]')?.addEventListener('click', () => edit(null));
      $$('[data-fw-edit]', root).forEach(b => b.onclick = () => edit(+b.dataset.fwEdit));
      $$('[data-fw-del]', root).forEach(b => b.onclick = async () => { if (await msgbox('Edge firewall', 'Delete this rule?', {owner: win, icon: 'warn', buttons: ['OK', 'Cancel']}) !== 'OK') return; st.rules[st.iface].splice(+b.dataset.fwDel, 1); st.dirty = true; render(win); });
      const f = n => root.querySelector(`[data-fw-f="${n}"]`);
      if (st.page === 'edit') {
        f('proto').onchange = () => { root.querySelector('[data-fw-icmprow]').hidden = f('proto').value !== 'ICMP'; };
        f('portsel').onchange = () => { const v = {HTTP: '80', HTTPS: '443', SSH: '22', DNS: '53', any: ''}[f('portsel').value]; if (v !== undefined) f('port').value = v; };
        ['src', 'dst'].forEach(p => { const sync = () => { const t = f(p + 'type').value; f(p + 'addr').disabled = !['Single host or alias', 'Network'].includes(t); f(p + 'bits').disabled = t !== 'Network'; }; f(p + 'type').onchange = sync; sync(); });
        root.querySelector('[data-fw-act=save]').onclick = async () => {
          const part = p => { const t = f(p + 'type').value, a = f(p + 'addr').value.trim(); if (t === 'any') return 'any'; if (t === 'Network') return a ? `${a}/${f(p + 'bits').value}` : null; if (t === 'Single host or alias') return a || null; return t; };
          const src = part('src'), dst = part('dst');
          if (!src || !dst) { await msgbox('Edge firewall', 'The following input errors were detected:\n• A valid source and destination address must be specified.', {owner: win, icon: 'error'}); return; }
          const proto = f('proto').value, port = f('port').value.trim();
          if (['TCP', 'UDP', 'TCP/UDP'].includes(proto) && port && !/^\d+$/.test(port)) { await msgbox('Edge firewall', 'The following input errors were detected:\n• A valid destination port must be specified.', {owner: win, icon: 'error'}); return; }
          const rule = {action: f('action').value, family: f('family').value, proto, icmp: proto === 'ICMP' ? f('icmp').value : '', src, dst, port: ['TCP', 'UDP', 'TCP/UDP'].includes(proto) ? port : '', desc: f('desc').value, state: f('state').value};
          const iface = f('iface').value, list = st.rules[iface];
          if (st.editing.index == null) list.push(rule); else list[st.editing.index] = rule;
          st.iface = iface; st.last = {...rule, edge: st.edge}; st.dirty = true; go('rules');
        };
      }
      if (st.page === 'nat') { root.querySelector('[data-fw-act=natadd]').onclick = () => { st.editing = {nat: {src: '', dst: '', noNat: false, desc: ''}, index: null}; go('natedit'); }; $$('[data-fw-natedit]', root).forEach(b => b.onclick = () => { st.editing = {nat: {...st.nat[+b.dataset.fwNatedit]}, index: +b.dataset.fwNatedit}; go('natedit'); }); }
      if (st.page === 'natedit') {
        f('nonat').onchange = () => { f('nataddr').disabled = f('nonat').checked; };
        root.querySelector('[data-fw-act=natsave]').onclick = async () => {
          const src = f('natsrc').value.trim(), dst = f('natdst').value.trim() || 'any';
          if (!/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(src)) { await msgbox('Edge firewall', 'The following input errors were detected:\n• A valid source network (CIDR) must be specified.', {owner: win, icon: 'error'}); return; }
          const n = {src, dst, noNat: f('nonat').checked, desc: f('natdesc').value};
          if (st.editing.index == null) st.nat.unshift(n); else st.nat[st.editing.index] = n;
          st.lastNat = n; st.dirty = true; go('nat');
        };
      }
      $$('[data-fw-p2]', root).forEach(b => b.onclick = () => { st.editing = {p2: {...st.p2[+b.dataset.fwP2]}, index: +b.dataset.fwP2}; go('p2'); });
      if (st.page === 'p2') root.querySelector('[data-fw-act=p2save]').onclick = () => { const p = {...st.editing.p2, local: f('p2local').value.trim(), remote: f('p2remote').value.trim()}; st.p2[st.editing.index] = p; st.lastP2 = p; st.dirty = true; go('ipsec'); };
      $$('[data-fw-tsave]', root).forEach(b => b.onclick = () => { const id = b.dataset.fwTsave, panel = root.querySelector(`[data-fw-ticket="${id}"]`); st.ticket[id] = Object.fromEntries($$('[data-fw-tf]', panel).map(i => [i.dataset.fwTf, i.value.trim()])); st.dirty = true; render(win); });
      root.querySelector('[data-fw-act=apply]')?.addEventListener('click', () => { st.dirty = false; st.applied = true; evaluate(win); render(win); });
    }
    function values(t, st) {
      const ex = t.expected;
      if (fallback(t)) return st.ticket[t.id] || null;
      if ('tunnel' in ex) { const p = st.lastP2; return p && {tunnel: p.tunnel, local: p.local, remote: p.remote}; }
      if ('translation' in ex || (ex.action === 'Do not NAT' || ex.action === 'Translate')) { const n = st.lastNat; if (!n) return null; return {source: n.src, destination: n.dst, ...(t.fields.some(([k]) => k === 'translation') ? {translation: n.noNat ? 'None' : 'Interface address'} : {action: n.noNat ? 'Do not NAT' : 'Translate'})}; }
      const r = st.last; if (!r) return null;
      const opts = t.fields.find(([k]) => k === 'action')?.[3];
      const action = r.action === 'Pass' ? 'Allow' : opts?.includes('Block') ? 'Block' : 'Deny';
      const out = {};
      for (const [k] of t.fields) {
        if (k === 'source') out.source = r.src; else if (k === 'destination') out.destination = r.dst; else if (k === 'port') out.port = r.port; else if (k === 'action') out.action = action;
        else if (k === 'protocol') out.protocol = r.proto !== 'ICMP' ? r.proto : r.family === 'IPv6' ? 'ICMPv6' : r.family === 'IPv4+IPv6' ? 'ICMP and ICMPv6' : 'ICMP';
        else if (k === 'type' || k === 'icmpv6Type') out[k] = /type 2/.test(r.icmp) ? '2' : /type 3/.test(r.icmp) ? '3' : '';
        else if (k === 'purpose') out.purpose = /too big|fragmentation/i.test(r.icmp) ? 'Path MTU discovery' : r.icmp;
        else if (k === 'edge') out.edge = r.edge; else if (k === 'statefulReturn') out.statefulReturn = r.state === 'None' ? 'Deny' : 'Allow';
      }
      return out;
    }
    function evaluate(win) {
      const st = S(win);
      for (const t of tasksOf('firewall')) {
        if (done(t.id)) continue;
        const v = values(t, st); if (!v || t.fields.some(([k]) => !String(v[k] ?? '').trim())) continue;
        if (t.fields.some(([k]) => norm(v[k]) !== norm(t.expected[k]))) continue;
        commit(t, v);
      }
    }
    function plan(t) {
      const ex = t.expected, W = '.vm-window[data-app="firewall"]', s = [], add = (text, ops) => s.push({action: 'ui', taskId: t.id, app: 'firewall', text, ops});
      const nav = (menu, item) => [{op: 'click', sel: `${W} [data-fw-menu="${menu}"]`}, {op: 'click', sel: `${W} .fw-drop [data-fw-nav="${item}"]`}];
      const apply = [{op: 'click', sel: `${W} [data-fw-act="apply"]`}];
      if (ex.edge) add(`In the firewall web page, set ${code('Device')} (top right) to ${code(ex.edge)}.`, [{op: 'select', sel: `${W} [data-fw-edge]`, value: ex.edge}]);
      if (fallback(t)) {
        const ha = t.fields.some(([k]) => ['peer', 'syncLink', 'activeEdge', 'sessionSync'].includes(k));
        add(`Open ${code(ha ? 'System ▸ High Avail. Sync' : 'Diagnostics ▸ Edge Actions')}. In the ${code(t.title)} section set:<ul>${t.fields.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('Save')}, then ${code('Apply Changes')}.`, [...nav(ha ? 'system' : 'diag', ha ? 'ha' : 'ticket'), ...t.fields.map(([k, , type]) => ({op: type === 'select' ? 'select' : 'fill', sel: `${W} [data-fw-ticket="${t.id}"] [data-fw-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: `${W} [data-fw-tsave="${t.id}"]`}, ...apply]);
        return s;
      }
      if ('tunnel' in ex) {
        add(`Open ${code('VPN ▸ IPsec')}. Under ${code(ex.tunnel)}, click the edit (✎) icon on its Phase 2 entry.`, [...nav('vpn', 'ipsec'), {op: 'click', sel: `${W} [data-fw-p2="1"]`}]);
        add(`Set ${code('Local Network')} to ${code(ex.local)} and ${code('Remote Network')} to ${code(ex.remote)}. Click ${code('Save')}, then ${code('Apply Changes')}.`, [{op: 'fill', sel: `${W} [data-fw-f="p2local"]`, value: ex.local}, {op: 'fill', sel: `${W} [data-fw-f="p2remote"]`, value: ex.remote}, {op: 'click', sel: `${W} [data-fw-act="p2save"]`}, ...apply]);
        return s;
      }
      if ('translation' in ex || ex.action === 'Do not NAT') {
        add(`Open ${code('Firewall ▸ NAT')} (Outbound tab; mode is Hybrid). Click ${code('⤒ Add')}.`, [...nav('firewall', 'nat'), {op: 'click', sel: `${W} [data-fw-act="natadd"]`}]);
        add(`Check ${code('Do not NAT')}. Set the source network to ${code(ex.source)} and the destination network to ${code(ex.destination)}. Description: ${code('VPN NAT exemption')}. Click ${code('Save')}, then ${code('Apply Changes')}.`, [{op: 'check', sel: `${W} [data-fw-f="nonat"]`}, {op: 'fill', sel: `${W} [data-fw-f="natsrc"]`, value: ex.source}, {op: 'fill', sel: `${W} [data-fw-f="natdst"]`, value: ex.destination}, {op: 'fill', sel: `${W} [data-fw-f="natdesc"]`, value: 'VPN NAT exemption'}, {op: 'click', sel: `${W} [data-fw-act="natsave"]`}, ...apply]);
        return s;
      }
      const iface = ex.source === 'VLAN90' ? 'GUEST' : (ex.protocol || ex.icmpv6Type) ? 'WAN' : 'LAN';
      const addrOps = (pre, val) => !val ? [] : val === 'VLAN90' ? [{op: 'select', sel: `${W} [data-fw-f="${pre}type"]`, value: 'VLAN90'}] : /\/\d+$/.test(val) ? [{op: 'select', sel: `${W} [data-fw-f="${pre}type"]`, value: 'Network'}, {op: 'fill', sel: `${W} [data-fw-f="${pre}addr"]`, value: val.split('/')[0]}, {op: 'select', sel: `${W} [data-fw-f="${pre}bits"]`, value: val.split('/')[1]}] : [{op: 'select', sel: `${W} [data-fw-f="${pre}type"]`, value: 'Single host or alias'}, {op: 'fill', sel: `${W} [data-fw-f="${pre}addr"]`, value: val}];
      add(`Open ${code('Firewall ▸ Rules')}, choose the ${code(iface === 'GUEST' ? 'GUEST (VLAN90)' : iface)} tab and click ${code('⤒ Add')}.`, [...nav('firewall', 'rules'), {op: 'click', sel: `${W} [data-fw-if="${iface}"]`}, {op: 'click', sel: `${W} [data-fw-act="add"]`}]);
      const act = !ex.action || ex.action === 'Allow' ? 'Pass' : 'Block';
      const icmp = ex.protocol || ex.icmpv6Type;
      const lines = [`${code('Action')}: ${code(act)}`];
      const ops = [{op: 'select', sel: `${W} [data-fw-f="action"]`, value: act}];
      if (icmp) {
        const fam = ex.protocol === 'ICMP and ICMPv6' ? 'IPv4+IPv6' : 'IPv6';
        lines.push(`${code('Address Family')}: ${code(fam)}`, `${code('Protocol')}: ${code('ICMP')}`, `${code('ICMP Subtypes')}: ${code('Packet too big (type 2)')}`);
        ops.push({op: 'select', sel: `${W} [data-fw-f="family"]`, value: fam}, {op: 'select', sel: `${W} [data-fw-f="proto"]`, value: 'ICMP'}, {op: 'select', sel: `${W} [data-fw-f="icmp"]`, value: 'Packet too big (type 2)'});
      } else if (ex.port) { lines.push(`${code('Protocol')}: ${code('TCP')}`); ops.push({op: 'select', sel: `${W} [data-fw-f="proto"]`, value: 'TCP'}); }
      else { lines.push(`${code('Protocol')}: ${code('any')}`); ops.push({op: 'select', sel: `${W} [data-fw-f="proto"]`, value: 'any'}); }
      if (ex.source) { lines.push(`${code('Source')}: ${code(ex.source)}`); ops.push(...addrOps('src', ex.source)); }
      if (ex.destination) { lines.push(`${code('Destination')}: ${code(ex.destination)}`); ops.push(...addrOps('dst', ex.destination)); }
      if (ex.port) { lines.push(`${code('Destination Port Range')}: ${code(ex.port)}`); ops.push({op: 'fill', sel: `${W} [data-fw-f="port"]`, value: ex.port}); }
      if (ex.statefulReturn) { lines.push(`${code('State type')}: ${code('Keep')} (return traffic allowed)`); ops.push({op: 'select', sel: `${W} [data-fw-f="state"]`, value: 'Keep'}); }
      ops.push({op: 'fill', sel: `${W} [data-fw-f="desc"]`, value: t.title});
      add(`Set:<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>Enter a description and click ${code('Save')}.`, [...ops, {op: 'click', sel: `${W} [data-fw-act="save"]`}]);
      add(`Click ${code('Apply Changes')} in the yellow banner so the rule takes effect.`, apply);
      return s;
    }
    return {render, plan};
  })());

  R.register('router', {
    cli: true,
    render: win => { if (!win.querySelector('.rt-root')) { const r = document.createElement('div'); r.className = 'rt-root'; r.hidden = true; win.querySelector('.vm-app-body')?.append(r); } install(); },
    plan: t => {
      const ex = t.expected, steps = [], cmd = (command, expected, text) => steps.push({action: 'command', taskId: t.id, app: 'router', command, text: (text || 'In ' + code('Router Console') + ', type:') + '<pre>' + code(command) + '</pre>Press Enter. ' + esc(expected)});
      cmd('enable', 'The prompt changes to R1#.', `In ${code('Router Console')}, enter privileged EXEC mode:`);
      cmd('configure terminal', 'The prompt changes to R1(config)#.');
      if ('users' in ex) {
        cmd('interface g0/0.10', 'The prompt changes to R1(config-subif)#.');
        cmd(`encapsulation dot1q ${ex.encap10}`, `Tags this subinterface for VLAN ${ex.encap10}.`);
        cmd(`ip address ${ex.users} 255.255.255.0`, 'Sets the VLAN 10 gateway address.');
        cmd('exit', 'Back to R1(config)#.');
        cmd('interface g0/0.20', 'The prompt changes to R1(config-subif)#.');
        cmd(`encapsulation dot1q ${ex.encap20}`, `Tags this subinterface for VLAN ${ex.encap20}.`);
        cmd(`ip address ${ex.servers} 255.255.255.0`, 'Sets the VLAN 20 gateway address.');
        cmd('end', 'Back to R1#.');
      } else if ('action' in ex && 'source' in ex) {
        const [net, bits] = ex.source.split('/'), wild = [0, 1, 2, 3].map(i => 255 - ((0xffffffff << (32 - bits) >>> (24 - i * 8)) & 255)).join('.');
        cmd('ip access-list extended FINANCE-APP', 'The prompt changes to R1(config-ext-nacl)#.');
        cmd(`${ex.action} ip ${net} ${wild} host ${ex.destination}`, 'Adds the approved entry (wildcard mask, not subnet mask).');
        cmd('end', 'Back to R1#.');
        cmd('show access-lists', 'Check the entry is listed.');
      } else {
        cmd(`ip route ${ex.network} ${ex.mask} ${ex.next}`, 'Installs the static route.');
        cmd('end', 'Back to R1#.');
      }
      cmd('show running-config', 'Review the running configuration.');
      return steps;
    }
  });
})();
