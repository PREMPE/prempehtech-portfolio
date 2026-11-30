/* Real-tool workflows, round 10: Network Policy Server, a Cisco IOS switch session (PuTTY) and the
   Configuration Manager console (software distribution). Opened from Server Manager ▸ Tools. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui || !R.commitTask) return;
  R.serverTools ||= {}; R.toolOverride ||= {};
  const {dialog, closeDialog, msgbox, menu, esc, code, $$, norm, done} = R.ui;
  const rt = () => window.PrempehDesktopLab.getRuntime();
  const T = id => rt().current.data.tasks.find(t => t.id === id);
  const D = id => `.rt-dlg[data-rt-dlg="${id}"]`;
  const step = (t, text, ops) => ({action: 'ui', taskId: t.id, app: 'server', text, ops});
  const opt = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const tryCommit = (ids, derive) => { const fixed = []; for (const id of ids) { const t = T(id); if (!t || done(id)) continue; const v = derive(id, t); if (v && t.fields.every(([k]) => norm(v[k]) === norm(t.expected[k]))) { R.commitTask(t, v); if (done(id)) fixed.push(t.title); } } return fixed; };
  const say = (dlg, fixed) => { const m = dlg?.querySelector('[data-r6-msg]'); if (m) { m.className = 'r6-msg ' + (fixed.length ? 'good' : ''); m.textContent = fixed.length ? 'Ticket updated: ' + fixed.join('; ') + '.' : ''; } };

  /* ======================================================= Network Policy Server */
  (() => {
    const IDS = ['networking10fix0', 'networking10fix1'];
    R.toolOverride.networking10fix1 = 'Network Policy Server';
    const EAP = {PEAP: 'Microsoft: Protected EAP (PEAP)', TLS: 'Microsoft: Smart Card or other certificate', MD5: 'MD5-Challenge'};
    const S = win => (win._rtSt10 ||= {}).nps ||= {clients: {'WLC-01': {addr: '10.10.0.52', secret: '********'}}, pol: {'Secure Wireless Connections': {order: 1, ssid: 'CorpGuest', eap: ['PEAP'], cert: 'nps01.corp.local', validate: false, attrs: {}}, 'Managed devices': {order: 2, ssid: 'CorpWiFi', eap: ['TLS'], cert: 'nps01.corp.local', validate: true, attrs: {'Tunnel-Type': 'Virtual LANs (VLAN)', 'Tunnel-Medium-Type': '802 (includes all 802 media plus Ethernet canonical format)', 'Tunnel-Pvt-Group-ID': '20'}}, 'Guest devices': {order: 3, ssid: 'CorpGuest', eap: ['PEAP'], cert: 'nps01.corp.local', validate: false, attrs: {'Tunnel-Type': 'Virtual LANs (VLAN)', 'Tunnel-Medium-Type': '802 (includes all 802 media plus Ethernet canonical format)', 'Tunnel-Pvt-Group-ID': '90'}}}, node: 'pol', touched: {}};
    function open(win) {
      const st = S(win);
      const dlg = dialog({id: 'nps', title: 'Network Policy Server', owner: win, width: 800, icon: 'network', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>NPS (Local)</b><span class="d2">RADIUS Clients and Servers</span><button type="button" class="d3" data-np="clients">RADIUS Clients</button><span class="d2">Policies</span><button type="button" class="d3" data-np="crp">Connection Request Policies</button><button type="button" class="d3" data-np="pol">Network Policies</button><button type="button" class="d2" data-np="acct">Accounting</button></div><div data-np-main></div><aside class="r6-actions"><h4>Actions</h4><button type="button">New</button><button type="button">Export List...</button><button type="button">Refresh</button></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const after = () => { say(dlg, tryCommit(IDS, derive)); draw(); };
      const draw = () => {
        $$('[data-np]', dlg).forEach(b => b.classList.toggle('sel', b.dataset.np === st.node));
        const m = dlg.querySelector('[data-np-main]');
        if (st.node === 'clients') m.innerHTML = `<h3 class="r6-iish">RADIUS Clients</h3><table class="rt-grid r6-table"><tr><th>Friendly Name</th><th>IP Address</th><th>Device Manufacturer</th><th>Status</th></tr>${Object.entries(st.clients).map(([n, c]) => `<tr data-np-client="${n}"><td>${n}</td><td>${c.addr}</td><td>RADIUS Standard</td><td>Enabled</td></tr>`).join('')}</table><p class="rt-note">Double-click a client for its properties. NPS silently discards requests from addresses that are not listed.</p>`;
        if (st.node === 'pol') m.innerHTML = `<h3 class="r6-iish">Network Policies</h3><table class="rt-grid r6-table"><tr><th>Policy Name</th><th>Status</th><th>Processing Order</th><th>Access Type</th></tr>${Object.entries(st.pol).map(([n, p]) => `<tr data-np-pol="${n}"><td>${n}</td><td>Enabled</td><td>${p.order}</td><td>Grant Access</td></tr>`).join('')}</table><p class="rt-note">Double-click a policy to open its properties.</p>`;
        if (st.node === 'crp') m.innerHTML = `<h3 class="r6-iish">Connection Request Policies</h3><table class="rt-grid r6-table"><tr><th>Policy Name</th><th>Status</th><th>Source</th></tr><tr><td>Use Windows authentication for all users</td><td>Enabled</td><td>Unspecified</td></tr></table>`;
        if (st.node === 'acct') m.innerHTML = `<h3 class="r6-iish">Accounting</h3><p>Log file: C:\\Windows\\system32\\LogFiles\\IN*.log</p>`;
        $$('[data-np-client]', m).forEach(r => r.ondblclick = () => clientProps(r.dataset.npClient));
        $$('[data-np-pol]', m).forEach(r => r.ondblclick = () => polProps(r.dataset.npPol));
      };
      const clientProps = n => {
        const c = st.clients[n];
        const d = dialog({id: 'np-client', title: `${n} Properties`, owner: dlg, width: 420, html: `<div class="rt-tabs"><button type="button" class="on">Settings</button><button type="button">Advanced</button></div><div class="rt-tabpage"><label class="rt-check"><input type="checkbox" checked> Enable this RADIUS client</label><label class="rt-row2"><span>Friendly name:</span><input value="${n}" readonly></label><label class="rt-row2"><span>Address (IP or DNS):</span><input class="rt-ip" data-np-addr value="${c.addr}"></label><button type="button" data-np-verify>Verify...</button><fieldset><legend>Shared Secret</legend><label class="rt-row2"><span>Shared secret:</span><input type="password" value="secretsecret"></label></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-np-verify]').onclick = () => { const v = d.querySelector('[data-np-addr]').value.trim(); msgbox('Verify Client', v === '10.10.0.25' ? `${v} resolves to wlc01.corp.local (wireless LAN controller).` : `${v}: no device responded at this address.`, {owner: d, icon: v === '10.10.0.25' ? 'info' : 'warn'}); };
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-client');
        d.querySelector('[data-rt-act=ok]').onclick = () => { c.addr = d.querySelector('[data-np-addr]').value.trim(); st.touched.client = true; closeDialog('np-client'); after(); };
      };
      const polProps = n => {
        const p = st.pol[n]; let tab = 'cond', eap = [...p.eap], attrs = {...p.attrs}, ssid = p.ssid, cert = p.cert, validate = p.validate, sel = null;
        const d = dialog({id: 'np-pol', title: `${n} Properties`, owner: dlg, width: 520, html: `<div class="rt-tabs">${[['ov', 'Overview'], ['cond', 'Conditions'], ['cons', 'Constraints'], ['set', 'Settings']].map(([k, l]) => `<button type="button" data-np-tab="${k}">${l}</button>`).join('')}</div><div class="rt-tabpage" data-np-page></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button">Apply</button></footer>`});
        const drawP = () => {
          $$('[data-np-tab]', d).forEach(b => b.classList.toggle('on', b.dataset.npTab === tab));
          const pg = d.querySelector('[data-np-page]');
          if (tab === 'ov') pg.innerHTML = `<label class="rt-row2"><span>Policy name:</span><input value="${esc(n)}" readonly></label><label class="rt-check"><input type="checkbox" checked> Policy enabled</label><p>Access Permission: <b>Grant access</b></p>`;
          if (tab === 'cond') pg.innerHTML = `<table class="rt-grid r6-table"><tr><th>Condition</th><th>Value</th></tr><tr><td>NAS Port Type</td><td>Wireless - IEEE 802.11</td></tr><tr data-np-cond="ssid"><td>Called Station ID</td><td>*:${esc(ssid)}</td></tr><tr><td>Windows Groups</td><td>CORP\\Domain Computers</td></tr></table><button type="button" data-np-editcond>Edit...</button>`;
          if (tab === 'cons') pg.innerHTML = `<p><b>Authentication Methods</b> — EAP types are negotiated between NPS and the client in the order in which they are listed.</p><table class="rt-grid rt-pick">${eap.map(x => `<tr data-np-eap="${x}" class="${sel === x ? 'sel' : ''}"><td>${EAP[x]}</td></tr>`).join('') || '<tr><td>(none)</td></tr>'}</table><span class="rt-split"><button type="button" data-np-add>Add...</button><button type="button" data-np-edit>Edit...</button><button type="button" data-np-rm>Remove</button></span><p>Less secure authentication methods:</p><label class="rt-check"><input type="checkbox"> Microsoft Encrypted Authentication version 2 (MS-CHAP-v2)</label><label class="rt-check"><input type="checkbox"> Unencrypted authentication (PAP, SPAP)</label>`;
          if (tab === 'set') pg.innerHTML = `<p><b>RADIUS Attributes ▸ Standard</b></p><table class="rt-grid r6-table"><tr><th>Name</th><th>Value</th></tr>${Object.entries(attrs).map(([k, v]) => `<tr data-np-attr="${k}"><td>${k}</td><td>${esc(v)}</td></tr>`).join('') || '<tr><td colspan="2">Framed-Protocol: PPP</td></tr>'}</table><p class="rt-note">Double-click an attribute to edit its value.</p>`;
          $$('[data-np-tab]', d).forEach(b => b.onclick = () => { tab = b.dataset.npTab; drawP(); });
          pg.querySelector('[data-np-editcond]')?.addEventListener('click', () => { const x = dialog({id: 'np-cond', title: 'Called Station ID', owner: d, width: 360, html: `<div class="rt-pad"><p>Specify the SSID the access point reports in Called-Station-Id (pattern *:SSID):</p><input data-np-ssid value="${esc(ssid)}"></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); x.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-cond'); x.querySelector('[data-rt-act=ok]').onclick = () => { ssid = x.querySelector('[data-np-ssid]').value.trim().replace(/^\*:/, ''); closeDialog('np-cond'); drawP(); }; });
          $$('[data-np-eap]', pg).forEach(r => r.onclick = () => { sel = r.dataset.npEap; drawP(); });
          pg.querySelector('[data-np-add]')?.addEventListener('click', () => { const x = dialog({id: 'np-addeap', title: 'Add EAP', owner: d, width: 340, html: `<div class="rt-pad"><p>Authentication methods:</p><select data-np-neweap size="4">${Object.entries(EAP).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); x.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-addeap'); x.querySelector('[data-rt-act=ok]').onclick = () => { const v = x.querySelector('[data-np-neweap]').value; if (v && !eap.includes(v)) eap.push(v); closeDialog('np-addeap'); drawP(); }; });
          pg.querySelector('[data-np-rm]')?.addEventListener('click', () => { eap = eap.filter(x => x !== sel); sel = null; drawP(); });
          pg.querySelector('[data-np-edit]')?.addEventListener('click', () => { if (sel !== 'TLS') { msgbox('Network Policy Server', 'Select “Microsoft: Smart Card or other certificate” to edit its certificate settings.', {owner: d}); return; } const x = dialog({id: 'np-tls', title: 'Smart Card or other Certificate Properties', owner: d, width: 420, html: `<div class="rt-pad"><p>This server identifies itself to callers before the connection is completed. Select the certificate that you want it to use as proof of identity.</p><label class="rt-row2"><span>Certificate issued to:</span><select data-np-cert>${opt(['nps01.corp.local', 'nps01.corp.local (expired 2025)', 'WIN-SELFSIGNED'], cert)}</select></label><p>Issuer: Corp Issuing CA 02 · Expiration: 3/1/2027</p><label class="rt-check"><input type="checkbox" data-np-validate ${validate ? 'checked' : ''}> Validate client certificates (chain and revocation)</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); x.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-tls'); x.querySelector('[data-rt-act=ok]').onclick = () => { cert = x.querySelector('[data-np-cert]').value; validate = x.querySelector('[data-np-validate]').checked; closeDialog('np-tls'); drawP(); }; });
          $$('[data-np-attr]', pg).forEach(r => r.ondblclick = () => { const k = r.dataset.npAttr; const x = dialog({id: 'np-attr', title: 'Attribute Information', owner: d, width: 360, html: `<div class="rt-pad"><p>Attribute name: <b>${k}</b></p>${k === 'Tunnel-Type' ? `<select data-np-av>${opt(['Virtual LANs (VLAN)', 'Generic Route Encapsulation (GRE)'], attrs[k])}</select>` : `<input data-np-av value="${esc(attrs[k])}">`}</div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); x.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-attr'); x.querySelector('[data-rt-act=ok]').onclick = () => { attrs[k] = x.querySelector('[data-np-av]').value.trim(); closeDialog('np-attr'); drawP(); }; });
        };
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('np-pol');
        d.querySelector('[data-rt-act=ok]').onclick = async () => { if (!eap.length) { await msgbox('Network Policy Server', 'At least one authentication method must be selected.', {owner: d, icon: 'error'}); return; } Object.assign(p, {eap, attrs, ssid, cert, validate}); st.touched[n] = true; st.lastPol = n; closeDialog('np-pol'); after(); };
        drawP();
      };
      const derive = id => {
        const s = st.pol['Secure Wireless Connections'];
        if (id === 'networking10fix0') return st.touched.client && st.touched['Secure Wireless Connections'] && {ssid: s.ssid, radius: st.clients['WLC-01'].addr, method: s.eap[0] === 'TLS' && s.eap.length === 1 ? 'EAP-TLS' : s.eap[0] === 'TLS' ? 'EAP-TLS with PEAP fallback' : 'PEAP-MSCHAPv2', certificateValidation: s.validate && s.cert === 'nps01.corp.local' ? 'Enabled' : 'Disabled'};
        if (id === 'networking10fix1') { const p = st.pol[st.lastPol]; return p && p.attrs['Tunnel-Pvt-Group-ID'] && {policy: st.lastPol, vlan: p.attrs['Tunnel-Type'] === 'Virtual LANs (VLAN)' ? p.attrs['Tunnel-Pvt-Group-ID'] : ''}; }
      };
      $$('[data-np]', dlg).forEach(b => b.onclick = () => { st.node = b.dataset.np; draw(); });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('nps');
      draw();
    }
    R.serverTools['Network Policy Server'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, X = D('nps'), c = s => ({op: 'click', sel: s}), s = [step(t, o.text, o.ops)], close = c(`${X} [data-rt-act="close"]`);
        if (t.id === 'networking10fix0') {
          s.push(step(t, `Expand ${code('RADIUS Clients and Servers')} and select ${code('RADIUS Clients')}. Double-click ${code('WLC-01')}: its address is wrong. Set ${code('Address (IP or DNS)')} to ${code(ex.radius)}, click ${code('Verify...')} to confirm it is the wireless controller, then ${code('OK')}.`, [c(`${X} [data-np="clients"]`), {op: 'dblclick', sel: `${X} [data-np-client="WLC-01"]`}, {op: 'fill', sel: '[data-np-addr]', value: ex.radius}, c('[data-np-verify]'), c('.rt-msgbox [data-rt-msg="OK"]'), c(`${D('np-client')} [data-rt-act="ok"]`)]));
          s.push(step(t, `Select ${code('Policies ▸ Network Policies')} and double-click ${code('Secure Wireless Connections')}. On ${code('Conditions')} select ${code('Called Station ID')}, click ${code('Edit...')} and enter ${code(ex.ssid)}.`, [c(`${X} [data-np="pol"]`), {op: 'dblclick', sel: `${X} [data-np-pol="Secure Wireless Connections"]`}, c('[data-np-tab="cond"]'), c('[data-np-editcond]'), {op: 'fill', sel: '[data-np-ssid]', value: ex.ssid}, c(`${D('np-cond')} [data-rt-act="ok"]`)]));
          s.push(step(t, `On ${code('Constraints')} click ${code('Add...')} and choose ${code('Microsoft: Smart Card or other certificate')} (EAP-TLS). Select ${code('Microsoft: Protected EAP (PEAP)')} and click ${code('Remove')}. Select the certificate method, click ${code('Edit...')}, keep ${code('nps01.corp.local')}, check ${code('Validate client certificates')} and click ${code('OK')}. Click ${code('OK')} to save the policy.`, [c('[data-np-tab="cons"]'), c('[data-np-add]'), {op: 'select', sel: '[data-np-neweap]', value: 'TLS'}, c(`${D('np-addeap')} [data-rt-act="ok"]`), c('[data-np-eap="PEAP"]'), c('[data-np-rm]'), c('[data-np-eap="TLS"]'), c('[data-np-edit]'), {op: 'select', sel: '[data-np-cert]', value: 'nps01.corp.local'}, {op: 'check', sel: '[data-np-validate]'}, c(`${D('np-tls')} [data-rt-act="ok"]`), c(`${D('np-pol')} [data-rt-act="ok"]`), close]));
        }
        if (t.id === 'networking10fix1') s.push(step(t, `Select ${code('Network Policies')} and double-click ${code(ex.policy)}. On ${code('Settings ▸ RADIUS Attributes ▸ Standard')} double-click ${code('Tunnel-Pvt-Group-ID')} and change it to ${code(ex.vlan)} (keep ${code('Tunnel-Type')} = VLAN). Click ${code('OK')} twice.`, [c(`${X} [data-np="pol"]`), {op: 'dblclick', sel: `${X} [data-np-pol="${ex.policy}"]`}, c('[data-np-tab="set"]'), {op: 'dblclick', sel: '[data-np-attr="Tunnel-Pvt-Group-ID"]'}, {op: 'fill', sel: '[data-np-av]', value: ex.vlan}, c(`${D('np-attr')} [data-rt-act="ok"]`), c(`${D('np-pol')} [data-rt-act="ok"]`), close]));
        return s;
      }
    };
  })();

  /* ======================================================= Cisco IOS switch over SSH (PuTTY) */
  (() => {
    const IDS = ['anetworking15repair0', 'anetworking15repair2', 'anetworking15repair3'];
    R.toolOverride.anetworking15repair2 = 'Switch Management Console';
    const RESEARCH = Array.from({length: 12}, (_, i) => `Gi1/0/${i + 1}`);
    const fresh = () => {
      const ifs = {};
      for (let i = 1; i <= 24; i++) ifs[`Gi1/0/${i}`] = {desc: i <= 12 ? 'RESEARCH' : 'OFFICE', mode: 'access', vlan: i <= 12 ? 1 : 120, guest: null, shut: false, up: i <= 12 || i % 3 === 0};
      ifs['Te1/1/1'] = {desc: 'UPLINK-A', mode: 'trunk', allowed: 'all', native: 1, shut: false, up: false, loop: false};
      ifs['Te1/1/2'] = {desc: 'UPLINK-B', mode: 'trunk', allowed: 'all', native: 1, shut: true, up: true, loop: false};
      return {ifs, gw: '10.150.0.254', loopGlobal: false, mode: 'user', cur: [], out: 'ACCESS-01 line 1 (SSH v2)\n\nUser Access Verification\n\nUsername: netops\nPassword:\n\n', hist: []};
    };
    const S = win => (win._rtSt10 ||= {}).sw ||= fresh();
    const prompt = st => 'ACCESS-01' + ({user: '>', exec: '#', config: '(config)#', if: '(config-if)#', range: '(config-if-range)#', vlan: '(config-vlan)#'}[st.mode]);
    const ifName = s => { s = s.replace(/\s+/g, ''); let m = s.match(/^(?:gi|gigabitethernet)(\d\/\d\/\d+)$/i); if (m) return 'Gi' + m[1]; m = s.match(/^(?:te|tengigabitethernet)(\d\/\d\/\d+)$/i); if (m) return 'Te' + m[1]; return null; };
    const range = (s, st) => { const m = s.replace(/\s+/g, '').match(/^(?:gi|gigabitethernet)(\d)\/(\d)\/(\d+)-(\d+)$/i); if (!m) return null; const out = []; for (let i = +m[3]; i <= +m[4]; i++) { const n = `Gi${m[1]}/${m[2]}/${i}`; if (st.ifs[n]) out.push(n); } return out.length ? out : null; };
    const vlist = s => s.split(',').map(x => x.trim()).filter(Boolean).join(',');
    function exec(st, line) {
      const raw = line.trim(), c = raw.toLowerCase().replace(/\s+/g, ' '); if (!c) return '';
      const inv = `% Invalid input detected at '^' marker.`;
      const ifCmds = fn => { if (!['if', 'range'].includes(st.mode)) return inv; st.cur.forEach(n => fn(st.ifs[n])); return ''; };
      if (c === 'end' || c === '\x1a') { if (st.mode !== 'user') st.mode = 'exec'; return ''; }
      if (c === 'exit') { st.mode = {config: 'exec', if: 'config', range: 'config', vlan: 'config', exec: 'user', user: 'user'}[st.mode]; return ''; }
      if (st.mode === 'user') { if (/^en(able)?$/.test(c)) { st.mode = 'exec'; return ''; } if (/^sh(ow)? /.test(c)) return '% Use "enable" to view the configuration.'; return inv; }
      if (/^sh(ow)? (vlan brief|vlan)$/.test(c)) return `VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n` + [1, 60, 120, 150, 190, 999].map(v => `${String(v).padEnd(4)} ${({1: 'default', 60: 'MANAGED', 120: 'OFFICE', 150: 'RESEARCH', 190: 'GUEST', 999: 'NATIVE-UNUSED'})[v].padEnd(32)} active    ${Object.entries(st.ifs).filter(([, i]) => i.mode === 'access' && i.vlan === v).map(([n]) => n).slice(0, 6).join(', ')}`).join('\n');
      if (/^sh(ow)? (int|interfaces) status$/.test(c)) return 'Port      Name        Status       Vlan    Duplex Speed Type\n' + Object.entries(st.ifs).map(([n, i]) => `${n.padEnd(9)} ${i.desc.padEnd(11)} ${(i.shut ? 'disabled' : i.up ? 'connected' : 'notconnect').padEnd(12)} ${String(i.mode === 'trunk' ? 'trunk' : i.vlan).padEnd(7)} a-full a-1000 ${n.startsWith('Te') ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'}`).join('\n');
      if (/^sh(ow)? (int|interfaces) trunk$/.test(c)) return 'Port      Mode   Encapsulation Status    Native vlan\n' + ['Te1/1/1', 'Te1/1/2'].map(n => `${n.padEnd(9)} on     802.1q        ${st.ifs[n].shut || !st.ifs[n].up ? 'not-trunking' : 'trunking'}  ${st.ifs[n].native}`).join('\n') + '\n\nPort      Vlans allowed on trunk\n' + ['Te1/1/1', 'Te1/1/2'].map(n => `${n.padEnd(9)} ${st.ifs[n].allowed === 'all' ? '1-4094' : st.ifs[n].allowed}`).join('\n');
      if (/^sh(ow)? spanning-tree summary$/.test(c)) return `Switch is in rapid-pvst mode\nLoopguard Default            is ${st.loopGlobal ? 'enabled' : 'disabled'}\nPortFast Default             is disabled\nBPDU Guard Default           is enabled`;
      if (/^sh(ow)? run(ning-config)?/.test(c)) return `hostname ACCESS-01\n!\n${st.loopGlobal ? 'spanning-tree loopguard default\n' : ''}!\n` + Object.entries(st.ifs).filter(([n]) => !/Gi1\/0\/(1[3-9]|2\d)$/.test(n)).map(([n, i]) => `interface ${n.replace('Gi', 'GigabitEthernet').replace('Te', 'TenGigabitEthernet')}\n description ${i.desc}\n switchport mode ${i.mode}\n` + (i.mode === 'access' ? ` switchport access vlan ${i.vlan}\n` + (i.guest ? ` authentication event no-response action authorize vlan ${i.guest}\n` : '') : ` switchport trunk native vlan ${i.native}\n` + (i.allowed !== 'all' ? ` switchport trunk allowed vlan ${i.allowed}\n` : '') + (i.loop ? ' spanning-tree guard loop\n' : '')) + (i.shut ? ' shutdown\n' : '') + '!').join('\n') + `\nip default-gateway ${st.gw}\n!\nend`;
      if (/^(conf|configure)( t| terminal)?$/.test(c)) { if (st.mode !== 'exec') return inv; st.mode = 'config'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }
      if (/^(wr|write)( mem(ory)?)?$|^copy run(ning-config)? start(up-config)?$/.test(c)) return 'Building configuration...\n[OK]';
      if (/^sh(ow)?/.test(c)) return inv;
      if (st.mode === 'exec') return inv;
      let m;
      if ((m = c.match(/^int(?:erface)? range (.+)$/))) { const r = range(m[1], st); if (!r) return '% Invalid interface range'; st.cur = r; st.mode = 'range'; return ''; }
      if ((m = c.match(/^int(?:erface)? (.+)$/))) { const n = ifName(m[1]); if (!n || !st.ifs[n]) return /uplink/i.test(m[1]) ? `% Invalid input. "${m[1].toUpperCase()}" is an interface description, not a name. Use "show interfaces status".` : inv; st.cur = [n]; st.mode = 'if'; return ''; }
      if ((m = c.match(/^ip default-gateway ((\d{1,3}\.){3}\d{1,3})$/))) { if (st.mode !== 'config') return inv; st.gw = m[1]; return ''; }
      if (c === 'spanning-tree loopguard default') { if (st.mode !== 'config') return inv; st.loopGlobal = true; return ''; }
      if (c === 'no spanning-tree loopguard default') { st.loopGlobal = false; return ''; }
      if ((m = c.match(/^vlan (\d+)$/))) { st.mode = 'vlan'; return ''; }
      if (/^name /.test(c) && st.mode === 'vlan') return '';
      if ((m = c.match(/^switchport mode (access|trunk)$/))) return ifCmds(i => { i.mode = m[1]; if (m[1] === 'trunk') { i.allowed ||= 'all'; i.native ||= 1; } });
      if ((m = c.match(/^switchport access vlan (\d+)$/))) return ifCmds(i => { i.vlan = +m[1]; });
      if ((m = c.match(/^switchport trunk allowed vlan (?:(add|remove) )?([\d,\- ]+)$/))) return ifCmds(i => { if (i.mode !== 'trunk') return; const cur = i.allowed === 'all' ? [] : i.allowed.split(','); const v = vlist(m[2]).split(','); i.allowed = m[1] === 'add' ? [...new Set([...cur, ...v])].join(',') : m[1] === 'remove' ? cur.filter(x => !v.includes(x)).join(',') : vlist(m[2]); });
      if ((m = c.match(/^switchport trunk native vlan (\d+)$/))) return ifCmds(i => { i.native = +m[1]; });
      if ((m = c.match(/^authentication event no-response action authorize vlan (\d+)$/))) return ifCmds(i => { i.guest = +m[1]; });
      if (c === 'spanning-tree guard loop') return ifCmds(i => { i.loop = true; });
      if (c === 'shutdown' || c === 'shut') return ifCmds(i => { i.shut = true; });
      if (c === 'no shutdown' || c === 'no shut') return ifCmds(i => { i.shut = false; });
      if (/^description /.test(c)) return ifCmds(i => { i.desc = raw.slice(12).trim(); });
      return inv;
    }
    function open(win) {
      const st = S(win);
      const dlg = dialog({id: 'sw', title: 'ACCESS-01 - PuTTY', owner: win, width: 760, icon: 'network', html: `<div class="r10-term" data-sw-term><pre data-sw-out></pre><label class="r10-line"><span data-sw-prompt></span><input data-sw-in spellcheck="false" autocomplete="off" aria-label="Switch command"></label></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const out = dlg.querySelector('[data-sw-out]'), inp = dlg.querySelector('[data-sw-in]');
      const draw = () => { out.textContent = st.out; dlg.querySelector('[data-sw-prompt]').textContent = prompt(st); out.parentElement.scrollTop = 1e6; };
      inp.onkeydown = e => {
        if (e.key === 'ArrowUp' && st.hist.length) { inp.value = st.hist[st.hist.length - 1]; return; }
        if (e.key !== 'Enter') return;
        const line = inp.value; inp.value = ''; st.hist.push(line);
        const p = prompt(st), r = exec(st, line);
        st.out += p + line + '\n' + (r ? r + '\n' : '');
        say(dlg, tryCommit(IDS, derive)); draw();
      };
      dlg.querySelector('[data-sw-term]').onclick = () => inp.focus();
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('sw');
      draw(); inp.focus();
    }
    const derive = (id, t) => {
      const st = (document.querySelector('.vm-window[data-app="server"]')?._rtSt10 || {}).sw; if (!st) return null;
      if (id === 'anetworking15repair0') { const r = RESEARCH.map(n => st.ifs[n]); const v = r[0].vlan, g = r[0].guest; return {ports: r.every(i => i.vlan === v && i.guest === g) ? 'ACCESS-01 research ports' : 'Some research ports', vlan: String(v), guestVlan: String(g ?? '')}; }
      if (id === 'anetworking15repair2') { const i = st.ifs['Te1/1/2']; return {interface: i.desc, allowedVlans: i.allowed, nativeVlan: String(i.native)}; }
      if (id === 'anetworking15repair3') { const up = ['Te1/1/1', 'Te1/1/2'].find(n => !st.ifs[n].shut && st.ifs[n].up); return {activeUplink: up ? st.ifs[up].desc : 'None', loopProtection: st.loopGlobal || st.ifs['Te1/1/2'].loop ? 'Enabled' : 'Disabled', gateway: st.gw}; }
    };
    R.serverTools['Switch Management Console'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, X = D('sw'), cmd = list => list.flatMap(l => [{op: 'fill', sel: `${X} [data-sw-in]`, value: l}, {op: 'press', sel: `${X} [data-sw-in]`, value: 'Enter'}]);
        const s = [step(t, o.text, o.ops)], close = {op: 'click', sel: `${X} [data-rt-act="close"]`};
        const run = (text, list) => s.push(step(t, text + `<pre class="rt-cmd">${list.map(esc).join('\n')}</pre>`, cmd(list)));
        const pre = ['enable', 'show interfaces status', 'configure terminal'];
        if (t.id === 'anetworking15repair0') run(`In the switch session, enter privileged mode, check the port list, then put all twelve research ports (${code('Gi1/0/1-12')}) in VLAN ${code(ex.vlan)} with guest VLAN ${code(ex.guestVlan)} for devices that do not answer 802.1X:`, [...pre, 'interface range gi1/0/1 - 12', `switchport access vlan ${ex.vlan}`, `authentication event no-response action authorize vlan ${ex.guestVlan}`, 'end', 'write memory']);
        if (t.id === 'anetworking15repair2') run(`${code('UPLINK-B')} is the description of ${code('Te1/1/2')}. Restrict the trunk to VLANs ${code(ex.allowedVlans)} and move the native VLAN to the unused VLAN ${code(ex.nativeVlan)}:`, [...pre, 'interface te1/1/2', `switchport trunk allowed vlan ${ex.allowedVlans}`, `switchport trunk native vlan ${ex.nativeVlan}`, 'end', 'write memory']);
        if (t.id === 'anetworking15repair3') run(`Bring the standby uplink up, enable loop protection and point the switch at the new gateway:`, [...pre, 'spanning-tree loopguard default', 'interface te1/1/2', 'no shutdown', 'exit', `ip default-gateway ${ex.gateway}`, 'end', 'show interfaces trunk', 'write memory']);
        s.push(step(t, `Close the PuTTY window.`, [close]));
        return s;
      }
    };
  })();

  /* ======================================================= Configuration Manager console (software distribution) */
  (() => {
    const IDS = ['acyber12repair2', 'acyber12repair3'];
    const S = win => (win._rtSt10 ||= {}).cm ||= {ws: 'lib', node: 'apps', dp: {'MIRROR-A': ['agent-4.2.6-approved'], 'MIRROR-B': ['agent-4.2.6-approved', 'agent-4.2.7']}, quarantine: [], deleted: [], deploy: [], signed: false, touched: {}};
    const APPS = {'agent-4.2.6-approved': {pub: 'Corp Security Engineering', signer: 'Corp Release Signing (valid)', ver: '4.2.6'}, 'agent-4.2.7': {pub: 'Unknown', signer: 'Signature mismatch', ver: '4.2.7'}};
    function open(win) {
      const st = S(win);
      const dlg = dialog({id: 'cm', title: 'Configuration Manager (Connected to CM1 - Corp Site)', owner: win, width: 860, icon: 'admin', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Software Library</b><span class="d2">Application Management</span><button type="button" class="d3" data-cm="apps">Applications</button><b>Monitoring</b><button type="button" class="d2" data-cm="deploys">Deployments</button><b>Administration</b><span class="d2">Distribution Points</span>${Object.keys(st.dp).map(n => `<button type="button" class="d3" data-cm="dp:${n}">${n}</button>`).join('')}</div><div data-cm-main></div><aside class="r6-actions" data-cm-actions></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      let sel = null;
      const after = () => { say(dlg, tryCommit(IDS, derive)); draw(); };
      const draw = () => {
        $$('[data-cm]', dlg).forEach(b => b.classList.toggle('sel', b.dataset.cm === st.node));
        const m = dlg.querySelector('[data-cm-main]'), a = dlg.querySelector('[data-cm-actions]'); let acts = [];
        if (st.node === 'apps') { m.innerHTML = `<h3 class="r6-iish">Applications</h3><table class="rt-grid r6-table"><tr><th>Name</th><th>Version</th><th>Publisher</th><th>Signature</th><th>Deployed</th></tr>${Object.entries(APPS).map(([n, x]) => `<tr data-cm-app="${n}" class="${sel === n ? 'sel' : ''}"><td>${n}</td><td>${x.ver}</td><td>${x.pub}</td><td>${x.signer}</td><td>${st.deploy.some(d => d.app === n) ? 'Yes' : 'No'}</td></tr>`).join('')}</table><p class="rt-note">Right-click an application for options.</p>`; }
        if (st.node === 'deploys') m.innerHTML = `<h3 class="r6-iish">Deployments</h3><table class="rt-grid r6-table"><tr><th>Software</th><th>Collection</th><th>Compliance %</th><th>Result</th></tr>${st.deploy.map(d => `<tr><td>${d.app}</td><td>${d.coll}</td><td>100</td><td>${d.coll.startsWith('Sandbox') ? 'Success (validation checks passed)' : 'In progress'}</td></tr>`).join('') || '<tr><td colspan="4">No deployments.</td></tr>'}</table>`;
        if (st.node.startsWith('dp:')) { const n = st.node.slice(3); m.innerHTML = `<h3 class="r6-iish">${n} - Content</h3><table class="rt-grid r6-table"><tr><th>Content</th><th>Status</th><th>Hash</th></tr>${st.dp[n].map(x => `<tr data-cm-content="${x}" class="${sel === x ? 'sel' : ''}"><td>${x}</td><td>Installed</td><td>${x === 'agent-4.2.7' ? '<b class="dx-high">Does not match the publisher manifest</b>' : 'Matches manifest'}</td></tr>`).join('') || '<tr><td colspan="3">No content.</td></tr>'}</table>${st.quarantine.length ? `<p class="rt-note">Quarantine share \\\\${n}\\Quarantine$: ${st.quarantine.join(', ')}</p>` : ''}`; acts = [['remove', 'Remove Content...'], ['redist', 'Redistribute'], ['validate', 'Validate']]; }
        a.innerHTML = '<h4>Actions</h4>' + acts.map(([c, l]) => `<button type="button" data-cm-act="${c}">${l}</button>`).join('') + '<button type="button">Refresh</button>';
        $$('[data-cm-app]', m).forEach(r => { r.onclick = () => { sel = r.dataset.cmApp; draw(); }; r.oncontextmenu = e => { e.preventDefault(); sel = r.dataset.cmApp; menu(e.clientX, e.clientY, [{cmd: 'distribute', label: 'Distribute Content'}, {cmd: 'deploy', label: 'Deploy'}, {cmd: 'retire', label: 'Retire'}, {cmd: 'props', label: 'Properties'}], c => appAct(c, sel)); }; });
        $$('[data-cm-content]', m).forEach(r => r.onclick = () => { sel = r.dataset.cmContent; draw(); });
        $$('[data-cm-act]', a).forEach(b => b.onclick = () => dpAct(b.dataset.cmAct));
      };
      const dpAct = async c => {
        const n = st.node.slice(3);
        if (!sel || !st.dp[n].includes(sel)) { msgbox('Configuration Manager', 'Select content on this distribution point first.', {owner: dlg}); return; }
        if (c === 'validate') { msgbox('Content Validation', sel === 'agent-4.2.7' ? `${sel} on ${n}: hash mismatch. The content does not match the signed publisher manifest.` : `${sel} on ${n}: content validated successfully.`, {owner: dlg, icon: sel === 'agent-4.2.7' ? 'warn' : 'info'}); return; }
        if (c === 'redist') { msgbox('Configuration Manager', `${sel} was redistributed to ${n}.`, {owner: dlg}); return; }
        const d = dialog({id: 'cm-remove', title: 'Remove Content', owner: dlg, width: 420, html: `<div class="rt-pad"><p>Remove <b>${esc(sel)}</b> from <b>${n}</b>.</p><label class="rt-radio"><input type="radio" name="cmrm" value="Quarantine" checked> Move the content to the distribution point quarantine share (keep for analysis)</label><label class="rt-radio"><input type="radio" name="cmrm" value="Delete"> Delete the content</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('cm-remove');
        d.querySelector('[data-rt-act=ok]').onclick = () => { const how = d.querySelector('input[name=cmrm]:checked').value; st.dp[n] = st.dp[n].filter(x => x !== sel); (how === 'Quarantine' ? st.quarantine : st.deleted).push(sel); st.lastRemove = {dp: n, pkg: sel, how}; sel = null; closeDialog('cm-remove'); after(); };
      };
      const appAct = (c, n) => {
        if (c === 'props') { msgbox(`${n} Properties`, `Publisher: ${APPS[n].pub}\nSigner: ${APPS[n].signer}\nSoftware version: ${APPS[n].ver}`, {owner: dlg}); return; }
        if (c === 'retire') { msgbox('Configuration Manager', 'Retiring stops new deployments but does not remove cached content. Use the distribution point to remove content.', {owner: dlg}); return; }
        if (c === 'distribute') { const d = dialog({id: 'cm-dist', title: 'Distribute Content Wizard', owner: dlg, width: 460, html: `<div class="rt-pad"><h3>Content Destination</h3>${Object.keys(st.dp).map(x => `<label class="rt-check"><input type="checkbox" data-cm-dest="${x}" checked> ${x}</label>`).join('')}<h3>Content validation</h3><label class="rt-check"><input type="checkbox" data-cm-sig> Require signature from an approved publisher and an approved release before distributing</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('cm-dist'); d.querySelector('[data-rt-act=ok]').onclick = async () => { const sig = d.querySelector('[data-cm-sig]').checked; if (sig && APPS[n].signer !== 'Corp Release Signing (valid)') { closeDialog('cm-dist'); await msgbox('Distribute Content Wizard', `${n} is not signed by an approved publisher. Distribution was blocked.`, {owner: dlg, icon: 'error'}); return; } $$('[data-cm-dest]', d).filter(x => x.checked).forEach(x => { if (!st.dp[x.dataset.cmDest].includes(n)) st.dp[x.dataset.cmDest].push(n); }); st.dist = {app: n, sig}; closeDialog('cm-dist'); await msgbox('Distribute Content Wizard', `The task "Distribute Content" completed successfully.`, {owner: dlg}); after(); }; }
        if (c === 'deploy') { const d = dialog({id: 'cm-deploy', title: 'Deploy Software Wizard', owner: dlg, width: 440, html: `<div class="rt-pad"><label class="rt-row2"><span>Software:</span><input value="${esc(n)}" readonly></label><label class="rt-row2"><span>Collection:</span><select data-cm-coll>${opt(['', 'Sandbox - Agent Validation', 'Agent-Canary', 'All Workstations'], '')}</select></label><label class="rt-row2"><span>Purpose:</span><select>${opt(['Required', 'Available'], 'Required')}</select></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">Deploy</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('cm-deploy'); d.querySelector('[data-rt-act=ok]').onclick = async () => { const coll = d.querySelector('[data-cm-coll]').value; if (!coll) { await msgbox('Deploy Software Wizard', 'Choose a collection.', {owner: d, icon: 'warn'}); return; } st.deploy.push({app: n, coll}); closeDialog('cm-deploy'); after(); }; }
      };
      const derive = id => {
        if (id === 'acyber12repair2') { const r = st.lastRemove; return r && {mirror: r.dp, package: r.pkg, action: r.how}; }
        if (id === 'acyber12repair3') { const d = st.dist; if (!d) return null; const sb = st.deploy.find(x => x.app === d.app && x.coll.startsWith('Sandbox')), first = st.deploy.find(x => x.app === d.app); return sb && {package: d.app, publisherPolicy: d.sig ? 'Approved signer and release' : 'Not enforced', validation: first === sb ? 'Sandbox passed' : 'Deployed before validation'}; }
      };
      $$('[data-cm]', dlg).forEach(b => b.onclick = () => { st.node = b.dataset.cm; sel = null; draw(); });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('cm');
      draw();
    }
    R.serverTools['Software Distribution Point'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, X = D('cm'), c = s => ({op: 'click', sel: s}), s = [step(t, o.text, o.ops)], close = c(`${X} [data-rt-act="close"]`);
        if (t.id === 'acyber12repair2') s.push(step(t, `Under ${code('Administration ▸ Distribution Points')} select ${code(ex.mirror)}. Select ${code(ex.package)} (its hash does not match the manifest), click ${code('Remove Content...')}, choose ${code('Move the content to the distribution point quarantine share')} and click ${code('OK')}.`, [c(`${X} [data-cm="dp:${ex.mirror}"]`), c(`${X} [data-cm-content="${ex.package}"]`), c(`${X} [data-cm-act="validate"]`), c('.rt-msgbox [data-rt-msg="OK"]'), c(`${X} [data-cm-act="remove"]`), {op: 'check', sel: `${D('cm-remove')} input[value="Quarantine"]`}, c(`${D('cm-remove')} [data-rt-act="ok"]`), close]));
        if (t.id === 'acyber12repair3') s.push(step(t, `Select ${code('Software Library ▸ Applications')}. Right-click ${code(ex.package)} ▸ ${code('Distribute Content')}, check ${code('Require signature from an approved publisher and an approved release')} and click ${code('Next')}, then ${code('OK')}. Right-click it again ▸ ${code('Deploy')}, choose collection ${code('Sandbox - Agent Validation')} and click ${code('Deploy')}. Check ${code('Monitoring ▸ Deployments')} shows success before any wider rollout.`, [c(`${X} [data-cm="apps"]`), {op: 'rclick', sel: `${X} [data-cm-app="${ex.package}"]`}, c('.rt-menu [data-rt-cmd="distribute"]'), {op: 'check', sel: '[data-cm-sig]'}, c(`${D('cm-dist')} [data-rt-act="ok"]`), c('.rt-msgbox [data-rt-msg="OK"]'), {op: 'rclick', sel: `${X} [data-cm-app="${ex.package}"]`}, c('.rt-menu [data-rt-cmd="deploy"]'), {op: 'select', sel: '[data-cm-coll]', value: 'Sandbox - Agent Validation'}, c(`${D('cm-deploy')} [data-rt-act="ok"]`), c(`${X} [data-cm="deploys"]`), close]));
        return s;
      }
    };
  })();
})();
