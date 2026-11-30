/* Real-tool workflows, batch 2: DNS Manager, DHCP, Services and Group Policy Management.
   Same contract as real-tools.js: learners use the real console; their actions are translated into
   the lab's existing task fields and validated by the existing Apply / Validate control. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui) return;
  const {dialog, closeDialog, msgbox, menu, esc, code, $, $$, norm, commit, tasksOf, done, isIp} = R.ui;
  const isIp6 = v => /^[0-9a-f:]+$/i.test(v) && v.includes(':');

  /* ------------------------------------------------------------ generic MMC 3 console */
  function mmc(win, cfg) {
    const st = cfg.state(win), body = win.querySelector('.vm-app-body'); if (!body) return;
    let root = body.querySelector(':scope > .rt-root');
    if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-mmc3'; body.prepend(root); }
    const nodes = cfg.tree(st).filter(n => !n.parent || isOpen(st, n));
    const pane = cfg.pane(st);
    const tree = `<div class="rt-tree" role="tree" aria-label="Console tree">${nodes.map(n => `<div class="rt-tn ${st.sel === n.id ? 'sel' : ''}" data-rt-node="${esc(n.id)}" style="--d:${n.depth}" role="treeitem"><i class="rt-tw ${n.kids ? (st.closed.has(n.id) ? 'closed' : 'open') : ''}" ${n.kids ? `data-rt-twisty="1"` : ''}></i><i class="${n.icon}"></i><span>${esc(n.label)}</span></div>`).join('')}</div>`;
    const list = pane.html ? `<div class="rt-list rt-custom">${pane.html}</div>` : `<div class="rt-list"><table><thead><tr>${pane.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${pane.rows.map(r => `<tr data-rt-row="${esc(r.id)}" class="${st.row === r.id ? 'sel' : ''}" tabindex="0">${r.cells.map((c, i) => `<td>${i === 0 && r.icon ? `<i class="${r.icon}"></i>` : ''}${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${pane.rows.length ? '' : '<p class="rt-empty">There are no items to show in this view.</p>'}</div>`;
    root.innerHTML = `${cfg.header ? cfg.header(st) : ''}<div class="rt-mmc3-panes">${tree}${list}<aside class="rt-actions"></aside></div>`;
    const actions = () => {
      const a = root.querySelector('.rt-actions'), nodeLabel = cfg.tree(st).find(n => n.id === st.sel)?.label || '', rowLabel = st.row && pane.rows?.find(r => r.id === st.row)?.cells[0];
      a.innerHTML = `<h4>Actions</h4><h5>${esc(nodeLabel)}</h5><button type="button" data-rt-pane="more">More Actions <span>▸</span></button>${rowLabel ? `<h5>${esc(rowLabel)}</h5><button type="button" data-rt-pane="rowmore">More Actions <span>▸</span></button>` : ''}`;
      a.querySelector('[data-rt-pane=more]').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); cfg.nodeMenu(win, st.sel, b.left - 160, b.bottom); };
      const rm = a.querySelector('[data-rt-pane=rowmore]'); if (rm) rm.onclick = e => { const b = e.currentTarget.getBoundingClientRect(); cfg.rowMenu(win, st.row, b.left - 160, b.bottom); };
    };
    actions();
    $$('[data-rt-node]', root).forEach(n => {
      const id = n.dataset.rtNode;
      n.onclick = e => { if (e.target.dataset.rtTwisty) { st.closed.has(id) ? st.closed.delete(id) : st.closed.add(id); mmc(win, cfg); return; } st.sel = id; st.row = null; mmc(win, cfg); };
      n.ondblclick = () => { if (cfg.tree(st).find(x => x.id === id)?.kids) { st.closed.has(id) ? st.closed.delete(id) : st.closed.add(id); mmc(win, cfg); } };
      n.oncontextmenu = e => { e.preventDefault(); st.sel = id; st.row = null; mmc(win, cfg); cfg.nodeMenu(win, id, e.clientX, e.clientY); };
    });
    $$('[data-rt-row]', root).forEach(r => {
      const id = r.dataset.rtRow;
      r.onclick = () => { st.row = id; $$('[data-rt-row]', root).forEach(x => x.classList.toggle('sel', x === r)); actions(); };
      r.ondblclick = () => cfg.rowOpen(win, id);
      r.oncontextmenu = e => { e.preventDefault(); st.row = id; $$('[data-rt-row]', root).forEach(x => x.classList.toggle('sel', x === r)); actions(); cfg.rowMenu(win, id, e.clientX, e.clientY); };
      r.onkeydown = e => { if (e.key === 'Enter') cfg.rowOpen(win, id); };
    });
    cfg.wire?.(win, root, st);
  }
  function isOpen(st, n) { let p = n.parent; while (p) { if (st.closed.has(p)) return false; p = st.parents[p]; } return true; }
  function treeWithParents(st, list) { st.parents = {}; list.forEach(n => { if (n.parent) st.parents[n.id] = n.parent; }); const kids = new Set(list.map(n => n.parent).filter(Boolean)); list.forEach(n => { n.kids = kids.has(n.id); }); return list; }
  R.mmc = mmc; R.treeWithParents = treeWithParents;
  const notNeeded = (win, title) => msgbox(title, 'That action exists on a real server but isn’t needed for this ticket.', {owner: win});

  /* Ticket fields that a console records through an extension tab (abstract incident decisions). */
  function ticketPage(t, skip, title = 'Ticket Action') {
    return `<div class="rt-tabpage" data-rt-page="ticket"><p>${esc(t.title)}</p>${t.fields.filter(([k]) => !skip.includes(k)).map(([k, label, type, opts]) => `<label class="rt-row2"><span>${esc(label.replace(/^\w/, c => c.toUpperCase()))}:</span>${type === 'select' ? `<select data-rt-tf="${k}"><option value=""></option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : `<input data-rt-tf="${k}">`}</label>`).join('')}</div>`;
  }
  const ticketValues = dlg => Object.fromEntries($$('[data-rt-tf]', dlg).map(i => [i.dataset.rtTf, i.value.trim()]));
  function tabs(dlg) {
    $$('[data-rt-tab]', dlg).forEach(b => b.onclick = () => { $$('[data-rt-tab]', dlg).forEach(x => x.classList.toggle('on', x === b)); $$('[data-rt-page]', dlg).forEach(p => p.hidden = p.dataset.rtPage !== b.dataset.rtTab); });
    $$('[data-rt-page]', dlg).forEach((p, i) => p.hidden = i > 0);
  }
  /* Submit a task once its values are complete and differ from the last attempt. */
  const lastTry = new WeakMap();
  /* Each task's values in the untouched starting state; a task is only applied once the learner changed it. */
  function prime(st, app, valuesFn) { st.base = Object.fromEntries(tasksOf(app).map(t => [t.id, JSON.stringify(valuesFn(t, {...st, touched: {has: () => true}}))])); return st; }
  function attempt(win, t, values, st) {
    if (!values) return;
    if (st?.base && JSON.stringify(values) === st.base[t.id]) return;
    if (t.fields.some(([k]) => !String(values[k] ?? '').trim())) return;
    // A real system has no "submit": the ticket is satisfied once the live configuration matches it.
    const map = lastTry.get(win) || {}; lastTry.set(win, map);
    const sig = JSON.stringify(values); if (map[t.id] === sig) return; map[t.id] = sig;
    const same = (a, b) => norm(a).replace(/\.$/, '') === norm(b).replace(/\.$/, '');
    if (t.expected && t.fields.some(([k]) => k in t.expected && !same(values[k], t.expected[k]))) {
      // A wrong setting still takes effect on the running lab (nslookup, ping … show it), it just doesn't fix the ticket.
      const host = document.querySelector(`.vm-window[data-app="${t.app}"]`);
      if (host && ['dns', 'dhcp'].includes(t.app)) window.PrempehLabEnvironment?.apply?.(t, values, host);
      return;
    }
    if (!done(t.id)) commit(t, values);
  }
  const step = (t, app) => (text, ops) => ({action: 'ui', taskId: t.id, app, text, ops});
  const dlgSel = (id, rest) => `.rt-dlg[data-rt-dlg="${id}"] ${rest}`;
  const okMsg = [{op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'}];

  /* ================================================================ DNS MANAGER */
  R.register('dns', (() => {
    const fqdnStyle = (t, rel, zone) => (t.expected.name || '').includes('.') ? (rel === '@' ? zone : `${rel}.${zone}`) : rel;
    function seed() {
      const zones = {'corp.local': [], '_msdcs.corp.local': []}, fwd = [];
      const add = (zone, name, type, data, ttl = 3600) => { (zones[zone] ||= []).push({name, type, data, ttl}); };
      add('corp.local', '@', 'SOA', '[23], dc01.corp.local., hostmaster.corp.local.'); add('corp.local', '@', 'NS', 'dc01.corp.local.');
      add('corp.local', 'dc01', 'A', '172.16.10.10'); add('corp.local', 'dc02', 'A', '172.16.10.11'); add('corp.local', 'fs01', 'A', '10.0.0.20');
      add('corp.local', 'intranet', 'A', '10.0.0.10'); add('corp.local', 'printer01', 'A', '10.0.0.31'); add('corp.local', 'hrportal', 'A', '10.0.0.42');
      add('_msdcs.corp.local', '@', 'NS', 'dc01.corp.local.'); add('_msdcs.corp.local', '_ldap._tcp.dc', 'SRV', '[0][100][389] dc01.corp.local.');
      const ids = tasksOf('dns').map(t => t.id), set = (zone, name, type, data, ttl) => { const z = zones[zone] ||= []; const r = z.find(x => x.name === name && x.type === type); if (r) { r.data = data; if (ttl) r.ttl = ttl; } else add(zone, name, type, data, ttl); };
      const drop = (zone, name) => { zones[zone] = (zones[zone] || []).filter(r => r.name !== name); };
      if (ids.includes('n2dns')) drop('corp.local', 'fs01');
      if (ids.includes('netdns')) set('corp.local', 'ledger', 'A', '10.60.8.9');
      if (ids.includes('networking9fix0')) set('corp.local', 'reports', 'AAAA', '2001:db8:44::99');
      if (ids.includes('s5dns')) set('corp.local', 'dc01', 'A', '172.16.10.99');
      if (ids.includes('opsdns')) set('corp.local', 'dispatch', 'A', '10.72.4.99');
      if (ids.includes('integrated7fix0')) set('corp.local', 'clinic', 'A', '10.85.2.10');
      if (ids.includes('aintegrated11repair3')) set('corp.local', 'clinic', 'A', '10.85.2.20');
      if (ids.includes('aintegrated12repair2')) set('corp.local', 'merger-app', 'A', '10.100.8.99', 3600);
      if (ids.includes('cloud8fix2')) set('corp.local', 'orders-db', 'CNAME', 'orders-db-a.internal.');
      if (ids.includes('acloud11repair2')) { zones['internal'] ||= [{name: '@', type: 'SOA', data: '[5], dc01.corp.local.', ttl: 3600}]; set('internal', 'orders', 'CNAME', 'orders.region-a.internal.', 3600); }
      if (ids.some(i => i.startsWith('acloud13'))) zones['storage.internal'] ||= [{name: '@', type: 'SOA', data: '[9], dc01.corp.local.', ttl: 3600}, {name: 'blob', type: 'CNAME', data: 'endpoint-a.private.', ttl: 300}];
      return {zones, fwd, touched: new Set(), ticket: {}, host: 'DC01'};
    }
    const S = win => win._rtDns ||= prime(Object.assign(seed(), {sel: 'zone:corp.local', row: null, closed: new Set(['rev', 'tp', 'logs'])}), 'dns', values);
    const recId = (zone, r) => `rec:${zone}:${r.name}:${r.type}`;
    const findRec = (st, id) => { const [, zone, name, type] = id.split(':'); return {zone, r: (st.zones[zone] || []).find(x => x.name === name && x.type === type)}; };
    const typeName = {A: 'Host (A)', AAAA: 'IPv6 Host (AAAA)', CNAME: 'Alias (CNAME)', NS: 'Name Server (NS)', SOA: 'Start of Authority (SOA)', SRV: 'Service Location (SRV)'};
    const cfg = {
      state: S,
      tree: st => treeWithParents(st, [
        {id: 'dns', label: 'DNS', depth: 0, icon: 'rt-ic-dns'},
        {id: 'srv', label: st.host, depth: 1, icon: 'rt-ad-computer', parent: 'dns'},
        {id: 'fwdz', label: 'Forward Lookup Zones', depth: 2, icon: 'rt-ad-container', parent: 'srv'},
        ...Object.keys(st.zones).sort().map(z => ({id: 'zone:' + z, label: z, depth: 3, icon: 'rt-ic-zone', parent: 'fwdz'})),
        {id: 'rev', label: 'Reverse Lookup Zones', depth: 2, icon: 'rt-ad-container', parent: 'srv'},
        {id: 'rev:10.in-addr.arpa', label: '10.in-addr.arpa', depth: 3, icon: 'rt-ic-zone', parent: 'rev'},
        {id: 'tp', label: 'Trust Points', depth: 2, icon: 'rt-ad-container', parent: 'srv'},
        {id: 'cf', label: 'Conditional Forwarders', depth: 2, icon: 'rt-ad-container', parent: 'srv'},
        ...st.fwd.map(f => ({id: 'cf:' + f.domain, label: f.domain, depth: 3, icon: 'rt-ic-zone', parent: 'cf'})),
        {id: 'logs', label: 'Global Logs', depth: 1, icon: 'rt-ad-container', parent: 'dns'}
      ]),
      pane: st => {
        if (st.sel.startsWith('zone:')) { const z = st.sel.slice(5); return {cols: ['Name', 'Type', 'Data', 'Timestamp'], rows: (st.zones[z] || []).map(r => ({id: recId(z, r), icon: 'rt-ic-rec', cells: [r.name === '@' ? '(same as parent folder)' : r.name, typeName[r.type] || r.type, r.data, 'static']}))}; }
        if (st.sel === 'cf') return {cols: ['Name', 'Type', 'Master servers'], rows: st.fwd.map(f => ({id: 'cf:' + f.domain, icon: 'rt-ic-zone', cells: [f.domain, 'Conditional Forwarder', f.ips.join(', ')]}))};
        if (st.sel === 'fwdz') return {cols: ['Name', 'Type', 'Status'], rows: Object.keys(st.zones).map(z => ({id: 'zone:' + z, icon: 'rt-ic-zone', cells: [z, 'Active Directory-Integrated Primary', 'Running']}))};
        return {cols: ['Name'], rows: []};
      },
      nodeMenu: (win, id, x, y) => {
        const st = S(win);
        if (id.startsWith('zone:')) return menu(x, y, [{cmd: 'update', label: 'Update Server Data File'}, {cmd: 'reload', label: 'Reload'}, '-', {cmd: 'new-host', label: 'New Host (A or AAAA)...'}, {cmd: 'new-alias', label: 'New Alias (CNAME)...'}, {cmd: 'new-mx', label: 'New Mail Exchanger (MX)...'}, {cmd: 'new-domain', label: 'New Domain...'}, {cmd: 'new-deleg', label: 'New Delegation...'}, {cmd: 'other', label: 'Other New Records...'}, '-', {cmd: 'dnssec', label: 'DNSSEC', sub: [{cmd: 'sign', label: 'Sign the Zone...'}]}, {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'reload', label: 'Reload'}]}, '-', {cmd: 'delete', label: 'Delete'}, {cmd: 'refresh', label: 'Refresh'}, {cmd: 'export', label: 'Export List...'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          const zone = id.slice(5);
          if (cmd === 'new-host') newHost(win, zone);
          else if (cmd === 'new-alias') newAlias(win, zone);
          else if (cmd === 'refresh' || cmd === 'reload') mmc(win, cfg);
          else if (cmd === 'props') zoneProps(win, zone);
          else if (cmd === 'delete') msgbox('DNS', `Deleting the zone ${zone} would break name resolution for the whole site. The zone was not deleted.`, {owner: win, icon: 'warn'});
          else notNeeded(win, 'DNS Manager');
        });
        if (id === 'cf') return menu(x, y, [{cmd: 'new-cf', label: 'New Conditional Forwarder...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'new-cf') newForwarder(win); else mmc(win, cfg); });
        if (id === 'srv') return menu(x, y, [{cmd: 'config', label: 'Configure a DNS Server...'}, {cmd: 'newzone', label: 'New Zone...'}, {cmd: 'scav', label: 'Set Aging/Scavenging for All Zones...'}, {cmd: 'clear', label: 'Clear Cache'}, {cmd: 'launch', label: 'Launch nslookup'}, '-', {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'restart', label: 'Restart'}]}, '-', {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'props', label: 'Properties'}], cmd => { if (cmd === 'props') serverProps(win); else if (cmd === 'clear') msgbox('DNS', 'The server cache was cleared.', {owner: win}); else if (cmd === 'refresh') mmc(win, cfg); else notNeeded(win, 'DNS Manager'); });
        if (id === 'dns') return menu(x, y, [{cmd: 'connect', label: 'Connect to DNS Server...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'connect') connectDialog(win); else mmc(win, cfg); });
        menu(x, y, [{cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], () => mmc(win, cfg));
      },
      rowMenu: (win, id, x, y) => {
        if (id.startsWith('zone:')) return cfg.nodeMenu(win, id, x, y);
        menu(x, y, [{cmd: 'update', label: 'Update Server Data File'}, '-', {cmd: 'delete', label: 'Delete'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          if (cmd === 'props') cfg.rowOpen(win, id);
          else if (cmd === 'delete') delRecord(win, id);
          else notNeeded(win, 'DNS Manager');
        });
      },
      rowOpen: (win, id) => { if (id.startsWith('zone:')) { S(win).sel = id; mmc(win, cfg); } else if (id.startsWith('rec:')) recProps(win, id); else if (id.startsWith('cf:')) msgbox('Conditional Forwarder', 'Master servers: ' + S(win).fwd.find(f => 'cf:' + f.domain === id)?.ips.join(', '), {owner: win}); }
    };
    async function delRecord(win, id) {
      const st = S(win), {zone, r} = findRec(st, id); if (!r) return;
      if (r.type === 'SOA' || r.type === 'NS') { msgbox('DNS', 'You cannot delete the SOA or NS record of a zone.', {owner: win, icon: 'error'}); return; }
      if (await msgbox('DNS', `Do you want to delete the record ${r.name}?`, {owner: win, icon: 'warn', buttons: ['Yes', 'No']}) !== 'Yes') return;
      st.zones[zone] = st.zones[zone].filter(x => x !== r); st.touched.add(norm(r.name)); st.row = null; mmc(win, cfg); evaluate(win);
    }
    function connectDialog(win) {
      const dlg = dialog({id: 'dns-connect', title: 'Connect to DNS Server', owner: win, width: 380, html: `<div class="rt-pad"><p>The DNS server is running on:</p><label class="rt-radio"><input type="radio" name="dc" checked> This computer</label><label class="rt-radio"><input type="radio" name="dc" data-rt-field="dns-other"> The following computer:</label><input data-rt-field="dns-host"><label class="rt-check"><input type="checkbox" checked> Connect to the specified computer now</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-connect');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { const h = dlg.querySelector('[data-rt-field=dns-host]').value.trim().toUpperCase(); if (dlg.querySelector('[data-rt-field=dns-other]').checked && h) { S(win).host = h; S(win).touched.add(norm(h)); } closeDialog('dns-connect'); mmc(win, cfg); };
    }
    function newHost(win, zone) {
      const st = S(win);
      const dlg = dialog({id: 'dns-newhost', title: 'New Host', owner: win, width: 380, html: `<div class="rt-pad"><label class="rt-col">Name (uses parent domain name if blank):<input data-rt-field="hostname"></label><label class="rt-col">Fully qualified domain name (FQDN):<input data-rt-field="fqdn" value="${esc(zone)}." disabled></label><label class="rt-col">IP address:<input data-rt-field="hostip"></label><label class="rt-check"><input type="checkbox"> Create associated pointer (PTR) record</label><label class="rt-check"><input type="checkbox"> Allow any authenticated user to update DNS records with the same owner name</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="add">Add Host</button><button type="button" data-rt-act="done">Done</button></footer>`});
      const name = dlg.querySelector('[data-rt-field=hostname]');
      name.oninput = () => dlg.querySelector('[data-rt-field=fqdn]').value = (name.value ? name.value + '.' : '') + zone + '.';
      dlg.querySelector('[data-rt-act=done]').onclick = () => closeDialog('dns-newhost');
      dlg.querySelector('[data-rt-act=add]').onclick = async () => {
        const n = name.value.trim().toLowerCase().replace(new RegExp('\\.' + zone.replace(/\./g, '\\.') + '\\.?$'), '') || '@', ip = dlg.querySelector('[data-rt-field=hostip]').value.trim();
        const type = isIp6(ip) ? 'AAAA' : 'A';
        if (!isIp(ip) && !isIp6(ip)) { await msgbox('DNS', 'The host record cannot be created. The IP address is not valid.', {owner: dlg, icon: 'error'}); return; }
        if (/[^a-z0-9@-]/.test(n)) { await msgbox('DNS', `The record name "${n}" contains invalid characters. Use only letters, numbers and hyphens.`, {owner: dlg, icon: 'error'}); return; }
        const z = st.zones[zone], existing = z.find(r => r.name === n && r.type === type);
        if (existing) { existing.data = ip; } else z.push({name: n, type, data: ip, ttl: 3600});
        st.touched.add(norm(n)); st.lastRec = {zone, name: n, type};
        await msgbox('DNS', `The host record ${n === '@' ? zone : n + '.' + zone} was successfully created.`, {owner: dlg});
        name.value = ''; dlg.querySelector('[data-rt-field=hostip]').value = ''; name.oninput();
        mmc(win, cfg); evaluate(win);
      };
    }
    function newAlias(win, zone) {
      const st = S(win);
      const dlg = dialog({id: 'dns-newalias', title: 'New Resource Record', owner: win, width: 380, html: `<div class="rt-tabs"><button type="button" class="on">Alias (CNAME)</button></div><div class="rt-tabpage"><label class="rt-col">Alias name (uses parent domain if left blank):<input data-rt-field="alias"></label><label class="rt-col">Fully qualified domain name (FQDN) for target host:<input data-rt-field="aliastarget"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-newalias');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => {
        const n = dlg.querySelector('[data-rt-field=alias]').value.trim().toLowerCase() || '@', target = dlg.querySelector('[data-rt-field=aliastarget]').value.trim();
        if (!target) return;
        const z = st.zones[zone], ex = z.find(r => r.name === n && r.type === 'CNAME');
        if (ex) ex.data = target.replace(/\.?$/, '.'); else z.push({name: n, type: 'CNAME', data: target.replace(/\.?$/, '.'), ttl: 3600});
        st.touched.add(norm(n)); closeDialog('dns-newalias'); mmc(win, cfg); evaluate(win);
      };
    }
    function newForwarder(win) {
      const st = S(win);
      const dlg = dialog({id: 'dns-newcf', title: 'New Conditional Forwarder', owner: win, width: 420, html: `<div class="rt-pad"><label class="rt-col">DNS Domain:<input data-rt-field="cfdomain"></label><label class="rt-col">IP addresses of the master servers:<input data-rt-field="cfip" placeholder="<Click here to add an IP Address or DNS Name>"></label><label class="rt-check"><input type="checkbox"> Store this conditional forwarder in Active Directory, and replicate it as follows:</label><label class="rt-row2"><span>Number of seconds before forward queries time out:</span><input value="5" class="short"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-newcf');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const domain = dlg.querySelector('[data-rt-field=cfdomain]').value.trim().toLowerCase(), ip = dlg.querySelector('[data-rt-field=cfip]').value.trim();
        if (!domain) { await msgbox('DNS', 'Type a DNS domain name.', {owner: dlg, icon: 'warn'}); return; }
        if (!isIp(ip)) { await msgbox('DNS', 'The server with this IP address is not authoritative for the required zone, or the address is not valid.', {owner: dlg, icon: 'error'}); return; }
        st.fwd = st.fwd.filter(f => f.domain !== domain); st.fwd.push({domain, ips: [ip]}); st.touched.add(norm(domain)); st.lastFwd = {domain, ip};
        closeDialog('dns-newcf'); st.sel = 'cf'; mmc(win, cfg); evaluate(win);
      };
    }
    const anchorTask = (win, name) => tasksOf('dns').find(t => !done(t.id) && t.fields.some(([k]) => !['name', 'address', 'type', 'ttl', 'target', 'zone', 'forwarder'].includes(k)) && Object.values(t.expected).some(v => norm(v) === norm(name) || norm(v).startsWith(norm(name) + '.')));
    function recProps(win, id) {
      const st = S(win), {zone, r} = findRec(st, id); if (!r) return;
      const label = r.name === '@' ? '(same as parent folder)' : r.name;
      if (r.type === 'SOA' || r.type === 'NS' || r.type === 'SRV') { msgbox(`${label} Properties`, `${typeName[r.type]}: ${r.data}`, {owner: win}); return; }
      const t = anchorTask(win, r.name === '@' ? zone : r.name);
      const extra = t ? t.fields.filter(([k]) => !['name', 'address', 'target', 'ttl', 'type'].includes(k)).map(([k]) => k) : [];
      const dataField = r.type === 'CNAME' ? `<label class="rt-col">Fully qualified domain name (FQDN) for target host:<input data-rt-field="recdata" value="${esc(r.data)}"></label>` : `<label class="rt-col">${r.type === 'AAAA' ? 'IPv6 address' : 'IP address'}:<input data-rt-field="recdata" value="${esc(r.data)}"></label><label class="rt-check"><input type="checkbox"> Update associated pointer (PTR) record</label>`;
      const dlg = dialog({id: 'dns-recprops', title: `${label} Properties`, owner: win, width: 400, html: `<div class="rt-tabs"><button type="button" class="on" data-rt-tab="rec">${typeName[r.type]}</button><button type="button" data-rt-tab="sec">Security</button>${extra.length ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div><div class="rt-tabpage" data-rt-page="rec"><label class="rt-col">Host (uses parent domain if left blank):<input value="${esc(r.name === '@' ? '' : r.name)}" disabled></label><label class="rt-col">Fully qualified domain name (FQDN):<input value="${esc((r.name === '@' ? '' : r.name + '.') + zone)}" disabled></label>${dataField}<label class="rt-row2"><span>Time to live (TTL), seconds:</span><input data-rt-field="recttl" value="${r.ttl}" class="short"></label></div><div class="rt-tabpage" data-rt-page="sec"><p>Group or user names: Authenticated Users, DnsAdmins, Domain Admins, SYSTEM</p></div>${extra.length ? ticketPage(t, t.fields.map(f => f[0]).filter(k => !extra.includes(k))) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      tabs(dlg);
      const save = async () => {
        const v = dlg.querySelector('[data-rt-field=recdata]').value.trim(), ttl = dlg.querySelector('[data-rt-field=recttl]').value.trim();
        if (r.type === 'A' && !isIp(v)) { await msgbox('DNS', 'The IP address is not valid. Enter a valid IPv4 address.', {owner: dlg, icon: 'error'}); return false; }
        if (r.type === 'AAAA' && !isIp6(v)) { await msgbox('DNS', 'The IPv6 address is not valid.', {owner: dlg, icon: 'error'}); return false; }
        if (!/^\d+$/.test(ttl)) { await msgbox('DNS', 'The TTL must be a number of seconds.', {owner: dlg, icon: 'error'}); return false; }
        r.data = r.type === 'CNAME' ? v.replace(/\.?$/, '.') : v; r.ttl = +ttl; st.touched.add(norm(r.name === '@' ? zone : r.name));
        if (t && extra.length) st.ticket[t.id] = ticketValues(dlg);
        mmc(win, cfg); evaluate(win); return true;
      };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => { if (await save()) closeDialog('dns-recprops'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-recprops');
    }
    function zoneProps(win, zone) {
      const st = S(win), t = anchorTask(win, zone);
      const dlg = dialog({id: 'dns-zoneprops', title: `${zone} Properties`, owner: win, width: 420, html: `<div class="rt-tabs wrap"><button type="button" class="on" data-rt-tab="general">General</button><button type="button" data-rt-tab="soa">Start of Authority (SOA)</button><button type="button" data-rt-tab="ns">Name Servers</button><button type="button" data-rt-tab="wins">WINS</button><button type="button" data-rt-tab="zt">Zone Transfers</button>${t ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div><div class="rt-tabpage" data-rt-page="general"><p>Status: Running</p><p>Type: Active Directory-Integrated Primary</p><p>Replication: All DNS servers in this domain</p><label class="rt-row2"><span>Dynamic updates:</span><select><option>Secure only</option><option>Nonsecure and secure</option><option>None</option></select></label></div><div class="rt-tabpage" data-rt-page="soa"><p>Serial number: 23 · Primary server: dc01.corp.local.</p></div><div class="rt-tabpage" data-rt-page="ns"><p>dc01.corp.local. [172.16.10.10]</p></div><div class="rt-tabpage" data-rt-page="wins"><p>WINS lookup is not used.</p></div><div class="rt-tabpage" data-rt-page="zt"><p>Allow zone transfers: Only to servers listed on the Name Servers tab.</p></div>${t ? ticketPage(t, [t.fields.find(([k]) => norm(t.expected[k]) === norm(zone))?.[0]].filter(Boolean)) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      tabs(dlg);
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-zoneprops');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { if (t) { st.ticket[t.id] = {...ticketValues(dlg), [t.fields.find(([k]) => norm(t.expected[k]) === norm(zone))?.[0]]: zone}; st.touched.add(norm(zone)); evaluate(win); } closeDialog('dns-zoneprops'); };
    }
    function serverProps(win) {
      const st = S(win), t = tasksOf('dns').find(x => !done(x.id) && 'host' in x.expected);
      const dlg = dialog({id: 'dns-srvprops', title: `${st.host} Properties`, owner: win, width: 420, html: `<div class="rt-tabs wrap"><button type="button" class="on" data-rt-tab="if">Interfaces</button><button type="button" data-rt-tab="fw">Forwarders</button><button type="button" data-rt-tab="adv">Advanced</button><button type="button" data-rt-tab="root">Root Hints</button>${t ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div><div class="rt-tabpage" data-rt-page="if"><p>Listen on: All IP addresses</p></div><div class="rt-tabpage" data-rt-page="fw"><p>Forwarders: none configured.</p></div><div class="rt-tabpage" data-rt-page="adv"><p>Server version number: 10.0 17763</p></div><div class="rt-tabpage" data-rt-page="root"><p>13 root servers</p></div>${t ? ticketPage(t, ['host']) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      tabs(dlg);
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dns-srvprops');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { if (t) { st.ticket[t.id] = {...ticketValues(dlg), host: st.host}; evaluate(win); } closeDialog('dns-srvprops'); };
    }
    function values(t, st) {
      const ex = t.expected, tv = st.ticket[t.id] || {};
      if ('forwarder' in ex) { const f = st.lastFwd; return f && {zone: f.domain, forwarder: f.ip}; }
      if ('host' in ex) return {host: st.host, ...tv};
      if ('zone' in ex && !('name' in ex)) return tv.zone ? tv : null;
      const rel = String(ex.name || '').toLowerCase().replace(/\.corp\.local$/, '').replace(/\.internal$/, '');
      for (const [zone, recs] of Object.entries(st.zones)) {
        const wanted = zone === 'corp.local' || String(ex.name).endsWith(zone);
        if (!wanted) continue;
        const r = recs.find(x => x.name === rel && (ex.type ? true : ['A', 'AAAA', 'CNAME'].includes(x.type)) && (!('target' in ex) || x.type === 'CNAME'));
        const anyR = ex.type ? recs.filter(x => x.name === rel).find(x => x.type === ex.type) || recs.find(x => x.name === rel) : r;
        if (!anyR || !st.touched.has(norm(rel))) continue;
        const out = {name: fqdnStyle(t, rel, zone), ...tv};
        if ('address' in ex) out.address = anyR.type === 'CNAME' ? anyR.data.replace(/\.$/, '') : anyR.data;
        if ('target' in ex) out.target = anyR.data.replace(/\.$/, '');
        if ('type' in ex) out.type = anyR.type;
        if ('ttl' in ex) out.ttl = String(anyR.ttl);
        return out;
      }
      return null;
    }
    function evaluate(win) { const st = S(win); for (const t of tasksOf('dns')) attempt(win, t, values(t, st), st); }
    function plan(t) {
      const ex = t.expected, add = step(t, 'dns'), W = '.vm-window[data-app="dns"]', s = [];
      const zoneOf = n => String(n).endsWith('.internal') && !String(n).endsWith('corp.local') ? (n.split('.').slice(1).join('.') === 'internal' ? 'internal' : 'corp.local') : 'corp.local';
      const rel = String(ex.name || '').toLowerCase().replace(/\.corp\.local$/, '').replace(/\.internal$/, '');
      if ('forwarder' in ex) {
        s.push(add(`In the console tree under ${code('DC01')}, right-click ${code('Conditional Forwarders')} and choose ${code('New Conditional Forwarder...')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="cf"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new-cf"]'}]));
        s.push(add(`Type ${code(ex.zone)} in ${code('DNS Domain')}, add ${code(ex.forwarder)} as the master server, and click ${code('OK')}.`, [{op: 'fill', sel: '[data-rt-field="cfdomain"]', value: ex.zone}, {op: 'fill', sel: '[data-rt-field="cfip"]', value: ex.forwarder}, {op: 'click', sel: dlgSel('dns-newcf', '[data-rt-act="ok"]')}]));
        return s;
      }
      if ('host' in ex) {
        s.push(add(`Right-click ${code('DNS')} at the top of the tree and choose ${code('Connect to DNS Server...')}. Select ${code('The following computer')}, type ${code(ex.host)} and click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="dns"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="connect"]'}, {op: 'check', sel: '[data-rt-field="dns-other"]'}, {op: 'fill', sel: '[data-rt-field="dns-host"]', value: ex.host}, {op: 'click', sel: dlgSel('dns-connect', '[data-rt-act="ok"]')}]));
        const rest = t.fields.filter(([k]) => k !== 'host');
        s.push(add(`Right-click the server ${code(ex.host)}, choose ${code('Properties')} and open the ${code('Ticket Action')} tab. Set:<ul>${rest.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="srv"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: dlgSel('dns-srvprops', '[data-rt-tab="ticket"]')}, ...rest.map(([k]) => ({op: 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: dlgSel('dns-srvprops', '[data-rt-act="ok"]')}]));
        return s;
      }
      if ('zone' in ex) {
        s.push(add(`Under ${code('Forward Lookup Zones')}, right-click the ${code(ex.zone)} zone and choose ${code('Properties')}. Open the ${code('Ticket Action')} tab.`, [{op: 'rclick', sel: `${W} [data-rt-node="zone:${ex.zone}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: dlgSel('dns-zoneprops', '[data-rt-tab="ticket"]')}]));
        const rest = t.fields.filter(([k]) => k !== 'zone');
        s.push(add(`Set:<ul>${rest.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('OK')}.`, [...rest.map(([k]) => ({op: 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: dlgSel('dns-zoneprops', '[data-rt-act="ok"]')}]));
        return s;
      }
      const zone = String(ex.name).endsWith('.internal') ? 'internal' : 'corp.local';
      const exists = !['n2dns', 'i2dns'].includes(t.id);
      const type = ex.type || ('target' in ex ? 'CNAME' : 'A');
      s.push(add(`In the console tree, expand ${code('DC01')} ▸ ${code('Forward Lookup Zones')} and click the ${code(zone)} zone.`, [{op: 'click', sel: `${W} [data-rt-node="zone:${zone}"]`}]));
      if (!exists) {
        s.push(add(`Right-click ${code(zone)} and choose ${code('New Host (A or AAAA)...')}. Type ${code(rel)} in ${code('Name')} and ${code(ex.address)} in ${code('IP address')}. Click ${code('Add Host')}, then ${code('OK')} and ${code('Done')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="zone:${zone}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new-host"]'}, {op: 'fill', sel: '[data-rt-field="hostname"]', value: rel}, {op: 'fill', sel: '[data-rt-field="hostip"]', value: ex.address}, {op: 'click', sel: dlgSel('dns-newhost', '[data-rt-act="add"]')}, ...okMsg, {op: 'click', sel: dlgSel('dns-newhost', '[data-rt-act="done"]')}]));
        return s;
      }
      const extra = t.fields.filter(([k]) => !['name', 'address', 'target', 'ttl', 'type'].includes(k));
      const value = ex.address || ex.target;
      s.push(add(`Double-click the existing ${code(rel)} ${type === 'CNAME' ? 'Alias (CNAME)' : type === 'AAAA' ? 'IPv6 Host (AAAA)' : 'Host (A)'} record. Replace the ${type === 'CNAME' ? 'target host' : 'address'} with ${code(value)}${ex.ttl ? ` and set ${code('Time to live (TTL)')} to ${code(ex.ttl)} seconds` : ''}.`, [{op: 'dblclick', sel: `${W} [data-rt-row="rec:${zone}:${rel}:${type}"]`}, {op: 'fill', sel: '[data-rt-field="recdata"]', value}, ...(ex.ttl ? [{op: 'fill', sel: '[data-rt-field="recttl"]', value: ex.ttl}] : [])]));
      if (extra.length) s.push(add(`Open the ${code('Ticket Action')} tab and set:<ul>${extra.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>`, [{op: 'click', sel: dlgSel('dns-recprops', '[data-rt-tab="ticket"]')}, ...extra.map(([k]) => ({op: 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]}))]));
      s.push(add(`Click ${code('OK')}.`, [{op: 'click', sel: dlgSel('dns-recprops', '[data-rt-act="ok"]')}]));
      return s;
    }
    return {render: win => mmc(win, cfg), plan};
  })());

  /* ================================================================ DHCP */
  R.register('dhcp', (() => {
    const ipNum = ip => ip.split('.').reduce((a, b) => a * 256 + +b, 0);
    function seed() {
      const scopes = [], ids = tasksOf('dhcp').map(t => t.id);
      const scope = (net, name, start, end, router, dns, extra = {}) => scopes.push({net, name, start, end, mask: '255.255.255.0', opts: {3: router ? [router] : [], 6: dns ? [dns] : [], 15: 'corp.local'}, excl: [], active: true, failover: null, ...extra});
      scope('192.168.10.0', 'Office LAN', '192.168.10.100', '192.168.10.200', '192.168.10.1', '192.168.10.53');
      if (ids.includes('n2dhcp')) scope('192.168.20.0', 'Support VLAN 20', '192.168.20.10', '192.168.20.50', '192.168.20.254', '8.8.8.8');
      if (ids.includes('networking7fix1')) scope('10.22.0.0', 'Branch-22', '10.22.0.100', '10.22.0.120', '10.22.0.254', '8.8.8.8');
      if (ids.some(i => i.startsWith('anetworking14'))) scope('10.44.0.0', 'BRANCH44', '10.44.0.50', '10.44.0.200', '10.44.0.254', '10.44.0.53', {failover: {relationship: 'BRANCH44', partner: 'DHCP-B', mode: 'Hot standby', state: 'Communication interrupted'}});
      return {scopes, server: 'dc01.corp.local', touched: new Set(), ticket: {}, created: null};
    }
    const S = win => win._rtDhcp ||= prime(Object.assign(seed(), {sel: 'v4', row: null, closed: new Set(['v6'])}), 'dhcp', values);
    const label = s => `Scope [${s.net}] ${s.name}`;
    const cfg = {
      state: S,
      tree: st => treeWithParents(st, [
        {id: 'dhcp', label: 'DHCP', depth: 0, icon: 'rt-ic-dhcp'},
        {id: 'srv', label: st.server, depth: 1, icon: 'rt-ad-computer', parent: 'dhcp'},
        {id: 'v4', label: 'IPv4', depth: 2, icon: 'rt-ic-v4', parent: 'srv'},
        ...st.scopes.flatMap(s => [
          {id: 'scope:' + s.net, label: label(s), depth: 3, icon: 'rt-ad-container', parent: 'v4'},
          {id: 'pool:' + s.net, label: 'Address Pool', depth: 4, icon: 'rt-ic-pool', parent: 'scope:' + s.net},
          {id: 'leases:' + s.net, label: 'Address Leases', depth: 4, icon: 'rt-ic-pool', parent: 'scope:' + s.net},
          {id: 'res:' + s.net, label: 'Reservations', depth: 4, icon: 'rt-ad-container', parent: 'scope:' + s.net},
          {id: 'opts:' + s.net, label: 'Scope Options', depth: 4, icon: 'rt-ic-opts', parent: 'scope:' + s.net},
          {id: 'pol:' + s.net, label: 'Policies', depth: 4, icon: 'rt-ad-container', parent: 'scope:' + s.net}
        ]),
        {id: 'srvopts', label: 'Server Options', depth: 3, icon: 'rt-ic-opts', parent: 'v4'},
        {id: 'policies', label: 'Policies', depth: 3, icon: 'rt-ad-container', parent: 'v4'},
        {id: 'filters', label: 'Filters', depth: 3, icon: 'rt-ad-container', parent: 'v4'},
        {id: 'v6', label: 'IPv6', depth: 2, icon: 'rt-ic-v4', parent: 'srv'}
      ]),
      pane: st => {
        const [kind, net] = st.sel.split(':'), s = st.scopes.find(x => x.net === net);
        if (st.sel === 'v4') return {cols: ['Contents of DHCP Server', 'Status', 'Description'], rows: st.scopes.map(x => ({id: 'scope:' + x.net, icon: 'rt-ad-container', cells: [label(x), x.active ? '** Active **' : '** Inactive **', '']}))};
        if (!s) return {cols: ['Name'], rows: []};
        if (kind === 'scope') return {cols: ['Contents of Scope'], rows: ['Address Pool', 'Address Leases', 'Reservations', 'Scope Options', 'Policies'].map((n, i) => ({id: ['pool', 'leases', 'res', 'opts', 'pol'][i] + ':' + net, icon: 'rt-ic-pool', cells: [n]}))};
        if (kind === 'pool') return {cols: ['Start IP Address', 'End IP Address', 'Description'], rows: [{id: 'range:' + net, icon: 'rt-ic-pool', cells: [s.start, s.end, 'Address range for distribution']}, ...s.excl.map((e, i) => ({id: `excl:${net}:${i}`, icon: 'rt-ic-excl', cells: [e[0], e[1], 'IP Addresses excluded from distribution']}))]};
        if (kind === 'leases') return {cols: ['Client IP Address', 'Name', 'Lease Expiration', 'Type'], rows: [{id: 'lease:1', icon: 'rt-ad-computer', cells: [s.start, 'PC-14.corp.local', '12/6/2026 9:14:02 AM', 'DHCP']}]};
        if (kind === 'opts') return {cols: ['Option Name', 'Vendor', 'Value', 'Policy Name'], rows: [[3, '003 Router'], [6, '006 DNS Servers'], [15, '015 DNS Domain Name']].filter(([n]) => (Array.isArray(s.opts[n]) ? s.opts[n].length : s.opts[n])).map(([n, l]) => ({id: `opt:${net}:${n}`, icon: 'rt-ic-opts', cells: [l, 'Standard', [].concat(s.opts[n]).join(', '), 'None']}))};
        return {cols: ['Name'], rows: []};
      },
      nodeMenu: (win, id, x, y) => {
        const [kind, net] = id.split(':');
        if (id === 'v4') return menu(x, y, [{cmd: 'display', label: 'Display Statistics...'}, {cmd: 'new-scope', label: 'New Scope...'}, {cmd: 'new-super', label: 'New Superscope...'}, {cmd: 'new-multi', label: 'New Multicast Scope...'}, {cmd: 'failover', label: 'Configure Failover...'}, {cmd: 'replicate', label: 'Replicate Failover Scopes'}, {cmd: 'policy', label: 'Define User Classes...'}, '-', {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'new-scope') newScope(win); else if (cmd === 'refresh') mmc(win, cfg); else notNeeded(win, 'DHCP'); });
        if (kind === 'scope') return menu(x, y, [{cmd: 'display', label: 'Display Statistics...'}, {cmd: 'failover', label: 'Configure Failover...'}, {cmd: 'replicate', label: 'Replicate Relationship'}, {cmd: 'reconcile', label: 'Reconcile...'}, {cmd: 'deactivate', label: S(win).scopes.find(s => s.net === net)?.active ? 'Deactivate' : 'Activate'}, '-', {cmd: 'delete', label: 'Delete'}, {cmd: 'refresh', label: 'Refresh'}, {cmd: 'export', label: 'Export List...'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          const s = S(win).scopes.find(x => x.net === net);
          if (cmd === 'props') scopeProps(win, s);
          else if (cmd === 'deactivate') { s.active = !s.active; mmc(win, cfg); }
          else if (cmd === 'delete') msgbox('DHCP', 'Deleting this scope would cut off every client on it. The scope was not deleted.', {owner: win, icon: 'warn'});
          else if (cmd === 'refresh') mmc(win, cfg);
          else notNeeded(win, 'DHCP');
        });
        if (kind === 'pool') return menu(x, y, [{cmd: 'excl', label: 'New Exclusion Range...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'excl') newExclusion(win, net); else mmc(win, cfg); });
        if (kind === 'opts') return menu(x, y, [{cmd: 'configure', label: 'Configure Options...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'configure') options(win, net); else mmc(win, cfg); });
        if (kind === 'res') return menu(x, y, [{cmd: 'newres', label: 'New Reservation...'}, '-', {cmd: 'refresh', label: 'Refresh'}], () => notNeeded(win, 'DHCP'));
        menu(x, y, [{cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], () => mmc(win, cfg));
      },
      rowMenu: (win, id, x, y) => {
        const [kind, net] = id.split(':');
        if (['scope', 'pool', 'opts', 'leases', 'res', 'pol'].includes(kind)) return cfg.nodeMenu(win, id, x, y);
        if (kind === 'opt') return menu(x, y, [{cmd: 'props', label: 'Properties'}, {cmd: 'delete', label: 'Delete'}, '-', {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'props') options(win, net, +id.split(':')[2]); else notNeeded(win, 'DHCP'); });
        if (kind === 'excl') return menu(x, y, [{cmd: 'delete', label: 'Delete'}], () => { const s = S(win).scopes.find(x => x.net === net); s.excl.splice(+id.split(':')[2], 1); mmc(win, cfg); });
        menu(x, y, [{cmd: 'props', label: 'Properties'}], () => notNeeded(win, 'DHCP'));
      },
      rowOpen: (win, id) => {
        const [kind, net] = id.split(':');
        if (['scope', 'pool', 'opts', 'leases', 'res', 'pol'].includes(kind)) { S(win).sel = id; S(win).closed.delete('scope:' + net); mmc(win, cfg); }
        else if (kind === 'opt') options(win, net, +id.split(':')[2]);
        else if (kind === 'range') scopeProps(win, S(win).scopes.find(x => x.net === net));
      }
    };
    function ipListEditor(title, list) {
      return `<label class="rt-col">${title}<span class="rt-split"><input data-rt-field="optip"><button type="button" data-rt-act="optadd">Add</button></span></label><table class="rt-grid rt-pick" data-rt-optlist>${list.map(ip => `<tr data-rt-optip="${esc(ip)}"><td>${esc(ip)}</td></tr>`).join('')}</table><div class="rt-inline-btns"><button type="button" data-rt-act="optremove">Remove</button><button type="button" data-rt-act="optup">Up</button><button type="button" data-rt-act="optdown">Down</button></div>`;
    }
    function options(win, net, focus) {
      const st = S(win), s = st.scopes.find(x => x.net === net); let cur = focus || 3, sel = null;
      const staged = {3: [...s.opts[3]], 6: [...s.opts[6]], 15: s.opts[15]};
      const on = {3: s.opts[3].length > 0, 6: s.opts[6].length > 0, 15: !!s.opts[15]};
      const dlg = dialog({id: 'dhcp-opts', title: 'Scope Options', owner: win, width: 420, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button" data-rt-tab="adv">Advanced</button></div><div class="rt-tabpage"><p>Available Options</p><div class="rt-checklist" data-rt-optlistall>${[[2, '002 Time Offset'], [3, '003 Router'], [4, '004 Time Server'], [5, '005 Name Servers'], [6, '006 DNS Servers'], [15, '015 DNS Domain Name'], [44, '044 WINS/NBNS Servers'], [46, '046 WINS/NBT Node Type']].map(([n, l]) => `<div class="rt-check-item" data-rt-opt="${n}"><input type="checkbox" data-rt-optcheck="${n}" ${on[n] ? 'checked' : ''} aria-label="${l}"><span>${l}</span></div>`).join('')}</div><fieldset><legend>Data entry</legend><div data-rt-optedit></div></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      const draw = () => {
        $$('[data-rt-opt]', dlg).forEach(r => r.classList.toggle('sel', +r.dataset.rtOpt === cur));
        const ed = dlg.querySelector('[data-rt-optedit]');
        if (cur === 3) ed.innerHTML = ipListEditor('IP address:', staged[3]);
        else if (cur === 6) ed.innerHTML = `<label class="rt-col">Server name:<span class="rt-split"><input disabled placeholder="dc01.corp.local"><button type="button" disabled>Resolve</button></span></label>` + ipListEditor('IP address:', staged[6]) + `<button type="button" data-rt-act="validate">Validate</button>`;
        else if (cur === 15) ed.innerHTML = `<label class="rt-col">String value:<input data-rt-field="opt15" value="${esc(staged[15])}"></label>`;
        else ed.innerHTML = '<p class="rt-note">This option isn’t used on this network.</p>';
        const add = ed.querySelector('[data-rt-act=optadd]');
        if (add) {
          add.onclick = async () => { const ip = ed.querySelector('[data-rt-field=optip]').value.trim(); if (!isIp(ip)) { await msgbox('DHCP', 'The IP address is not valid.', {owner: dlg, icon: 'error'}); return; } if (!staged[cur].includes(ip)) staged[cur].push(ip); on[cur] = true; dlg.querySelector(`[data-rt-optcheck="${cur}"]`).checked = true; draw(); };
          $$('[data-rt-optip]', ed).forEach(r => r.onclick = () => { sel = r.dataset.rtOptip; $$('[data-rt-optip]', ed).forEach(x => x.classList.toggle('sel', x === r)); });
          ed.querySelector('[data-rt-act=optremove]').onclick = () => { if (sel) { staged[cur] = staged[cur].filter(x => x !== sel); sel = null; draw(); } };
          ed.querySelector('[data-rt-act=optup]').onclick = () => { const i = staged[cur].indexOf(sel); if (i > 0) { [staged[cur][i - 1], staged[cur][i]] = [staged[cur][i], staged[cur][i - 1]]; draw(); } };
          ed.querySelector('[data-rt-act=optdown]').onclick = () => { const i = staged[cur].indexOf(sel); if (i >= 0 && i < staged[cur].length - 1) { [staged[cur][i + 1], staged[cur][i]] = [staged[cur][i], staged[cur][i + 1]]; draw(); } };
        }
        const v = ed.querySelector('[data-rt-act=validate]'); if (v) v.onclick = () => msgbox('DHCP', staged[6].length ? `${staged[6][0]} responded to a DNS query.` : 'Add a DNS server address first.', {owner: dlg});
        const s15 = ed.querySelector('[data-rt-field=opt15]'); if (s15) s15.oninput = () => staged[15] = s15.value;
      };
      $$('[data-rt-opt]', dlg).forEach(r => r.onclick = e => { cur = +r.dataset.rtOpt; if (e.target.type === 'checkbox') on[cur] = e.target.checked; draw(); });
      dlg.querySelector('[data-rt-tab=adv]').onclick = () => msgbox('Scope Options', 'Vendor class: DHCP Standard Options. User class: Default User Class.', {owner: dlg});
      const save = () => { [3, 6].forEach(n => s.opts[n] = on[n] ? [...staged[n]] : []); s.opts[15] = on[15] ? staged[15] : ''; st.touched.add(s.net); mmc(win, cfg); evaluate(win); };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { save(); closeDialog('dhcp-opts'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dhcp-opts');
      draw();
    }
    function scopeProps(win, s) {
      const st = S(win), t = tasksOf('dhcp').find(x => !done(x.id) && x.fields.some(([k]) => ['fault', 'primary', 'relationship', 'active'].includes(k)) && (x.id === 'n2inspect' ? s.net === '192.168.20.0' : s.net === '10.44.0.0'));
      const dlg = dialog({id: 'dhcp-scopeprops', title: `${label(s)} Properties`, owner: win, width: 420, html: `<div class="rt-tabs wrap"><button type="button" class="on" data-rt-tab="general">General</button><button type="button" data-rt-tab="dns">DNS</button><button type="button" data-rt-tab="nap">Network Access Protection</button><button type="button" data-rt-tab="adv">Advanced</button>${s.failover ? '<button type="button" data-rt-tab="failover">Failover</button>' : ''}${t ? `<button type="button" data-rt-tab="ticket">${t.id === 'n2inspect' ? 'Diagnosis' : 'Ticket Action'}</button>` : ''}</div><div class="rt-tabpage" data-rt-page="general"><label class="rt-row2"><span>Scope name:</span><input value="${esc(s.name)}" data-rt-field="sname"></label><fieldset><legend>Address range</legend><label class="rt-iprow"><span>Start IP address:</span><input class="rt-ip" data-rt-field="sstart" value="${esc(s.start)}"></label><label class="rt-iprow"><span>End IP address:</span><input class="rt-ip" data-rt-field="send" value="${esc(s.end)}"></label><label class="rt-iprow"><span>Subnet mask:</span><input class="rt-ip" value="${esc(s.mask)}" disabled></label></fieldset><fieldset><legend>Lease duration for DHCP clients</legend><label class="rt-radio"><input type="radio" checked name="ld"> Limited to: 8 days 0 hours 0 minutes</label><label class="rt-radio"><input type="radio" name="ld"> Unlimited</label></fieldset></div><div class="rt-tabpage" data-rt-page="dns"><label class="rt-check"><input type="checkbox" checked> Enable DNS dynamic updates according to the settings below</label></div><div class="rt-tabpage" data-rt-page="nap"><p>Network Access Protection is disabled.</p></div><div class="rt-tabpage" data-rt-page="adv"><label class="rt-radio"><input type="radio" checked> DHCP only</label></div>${s.failover ? `<div class="rt-tabpage" data-rt-page="failover"><dl class="rt-kv"><dt>Relationship name:</dt><dd>${esc(s.failover.relationship)}</dd><dt>Partner server:</dt><dd>${esc(s.failover.partner)}</dd><dt>Mode:</dt><dd>${esc(s.failover.mode)}</dd><dt>State of this server:</dt><dd>${esc(s.failover.state)}</dd></dl></div>` : ''}${t ? ticketPage(t, []) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      tabs(dlg);
      const save = async () => {
        const a = dlg.querySelector('[data-rt-field=sstart]').value.trim(), b = dlg.querySelector('[data-rt-field=send]').value.trim();
        if (!isIp(a) || !isIp(b)) { await msgbox('DHCP', 'The start or end IP address is not valid.', {owner: dlg, icon: 'error'}); return false; }
        if (ipNum(a) > ipNum(b)) { await msgbox('DHCP', 'The start IP address must be lower than the end IP address.', {owner: dlg, icon: 'error'}); return false; }
        if (a.split('.').slice(0, 3).join('.') !== s.net.split('.').slice(0, 3).join('.')) { await msgbox('DHCP', `The address range must be within the scope subnet ${s.net}/24.`, {owner: dlg, icon: 'error'}); return false; }
        s.start = a; s.end = b; s.name = dlg.querySelector('[data-rt-field=sname]').value.trim() || s.name; st.touched.add(s.net);
        if (t) { const tv = ticketValues(dlg); if (Object.values(tv).some(Boolean)) st.ticket[t.id] = tv; }
        mmc(win, cfg); evaluate(win); return true;
      };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => { if (await save()) closeDialog('dhcp-scopeprops'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dhcp-scopeprops');
    }
    function newExclusion(win, net) {
      const st = S(win), s = st.scopes.find(x => x.net === net);
      const dlg = dialog({id: 'dhcp-excl', title: 'Add Exclusion or Delay', owner: win, width: 360, html: `<div class="rt-pad"><p>Type the IP address range that you want to exclude. If you want to exclude a single address, type an address in Start IP address only.</p><label class="rt-iprow"><span>Start IP address:</span><input class="rt-ip" data-rt-field="exstart"></label><label class="rt-iprow"><span>End IP address:</span><input class="rt-ip" data-rt-field="exend"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="add">Add</button><button type="button" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('dhcp-excl');
      dlg.querySelector('[data-rt-act=add]').onclick = async () => {
        const a = dlg.querySelector('[data-rt-field=exstart]').value.trim(), b = dlg.querySelector('[data-rt-field=exend]').value.trim() || a;
        if (!isIp(a) || !isIp(b) || ipNum(a) > ipNum(b)) { await msgbox('DHCP', 'The exclusion range is not valid.', {owner: dlg, icon: 'error'}); return; }
        if (ipNum(a) < ipNum(s.start) || ipNum(b) > ipNum(s.end)) { await msgbox('DHCP', 'The addresses in the exclusion range must be within the scope’s address range.', {owner: dlg, icon: 'error'}); return; }
        s.excl.push([a, b]); st.touched.add(net); dlg.querySelector('[data-rt-field=exstart]').value = ''; dlg.querySelector('[data-rt-field=exend]').value = ''; mmc(win, cfg); evaluate(win);
      };
    }
    function newScope(win) {
      const st = S(win); let page = 1; const v = {name: '', desc: '', start: '', end: '', len: '24', router: '', dns: '', domain: 'corp.local', activate: true};
      const dlg = dialog({id: 'dhcp-newscope', title: 'New Scope Wizard', owner: win, width: 470, html: `<div class="rt-wiz" data-rt-wiz></div><footer class="rt-btns"><button type="button" data-rt-act="back">&lt; Back</button><button type="button" class="rt-default" data-rt-act="next">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      const P = ['welcome', 'name', 'range', 'excl', 'lease', 'cfg', 'router', 'dns', 'wins', 'act', 'finish'];
      const draw = () => {
        const w = dlg.querySelector('[data-rt-wiz]'), p = P[page - 1];
        const top = (h, s) => `<div class="rt-wiz-top"><b>${h}</b><span>${s}</span></div>`;
        w.innerHTML = p === 'welcome' ? `<div class="rt-wiz-welcome"><b>Welcome to the New Scope Wizard</b><p>This wizard helps you set up a scope for distributing IP addresses to computers on your network.</p><p>To continue, click Next.</p></div>`
          : p === 'name' ? top('Scope Name', 'You have to provide an identifying scope name. You also have the option of providing a description.') + `<div class="rt-pad"><label class="rt-row2"><span>Name:</span><input data-rt-w="name" value="${esc(v.name)}"></label><label class="rt-row2"><span>Description:</span><input data-rt-w="desc" value="${esc(v.desc)}"></label></div>`
          : p === 'range' ? top('IP Address Range', 'You define the scope address range by identifying a set of consecutive IP addresses.') + `<div class="rt-pad"><fieldset><legend>Configuration settings for DHCP Server</legend><label class="rt-iprow"><span>Start IP address:</span><input class="rt-ip" data-rt-w="start" value="${esc(v.start)}"></label><label class="rt-iprow"><span>End IP address:</span><input class="rt-ip" data-rt-w="end" value="${esc(v.end)}"></label></fieldset><fieldset><legend>Configuration settings that propagate to DHCP Client</legend><label class="rt-iprow"><span>Length:</span><input data-rt-w="len" value="${esc(v.len)}" class="short"></label><label class="rt-iprow"><span>Subnet mask:</span><input class="rt-ip" value="255.255.255.0" disabled></label></fieldset></div>`
          : p === 'excl' ? top('Add Exclusions and Delay', 'Exclusions are addresses or a range of addresses that are not distributed by the server.') + `<div class="rt-pad"><p class="rt-note">No exclusions are required. Click Next.</p></div>`
          : p === 'lease' ? top('Lease Duration', 'The lease duration specifies how long a client can use an IP address from this scope.') + `<div class="rt-pad"><p>Limited to: 8 days 0 hours 0 minutes</p></div>`
          : p === 'cfg' ? top('Configure DHCP Options', 'You have to configure the most common DHCP options before clients can use the scope.') + `<div class="rt-pad"><label class="rt-radio"><input type="radio" name="cfgnow" checked> Yes, I want to configure these options now</label><label class="rt-radio"><input type="radio" name="cfgnow"> No, I will configure these options later</label></div>`
          : p === 'router' ? top('Router (Default Gateway)', 'You can specify the routers, or default gateways, to be distributed by this scope.') + `<div class="rt-pad"><label class="rt-col">IP address:<span class="rt-split"><input class="rt-ip" data-rt-w="router" value="${esc(v.router)}"><button type="button" disabled>Add</button></span></label></div>`
          : p === 'dns' ? top('Domain Name and DNS Servers', 'The Domain Name System (DNS) maps and translates domain names used by clients on your network.') + `<div class="rt-pad"><label class="rt-row2"><span>Parent domain:</span><input data-rt-w="domain" value="${esc(v.domain)}"></label><label class="rt-col">IP address:<span class="rt-split"><input class="rt-ip" data-rt-w="dns" value="${esc(v.dns)}"><button type="button" disabled>Add</button></span></label></div>`
          : p === 'wins' ? top('WINS Servers', 'Computers running Windows can use WINS servers to convert NetBIOS computer names to IP addresses.') + `<div class="rt-pad"><p class="rt-note">No WINS servers are used. Click Next.</p></div>`
          : p === 'act' ? top('Activate Scope', 'Clients can obtain address leases only if a scope is activated.') + `<div class="rt-pad"><label class="rt-radio"><input type="radio" name="actnow" data-rt-w="activate" checked> Yes, I want to activate this scope now</label><label class="rt-radio"><input type="radio" name="actnow"> No, I will activate this scope later</label></div>`
          : `<div class="rt-wiz-welcome"><b>Completing the New Scope Wizard</b><p>You have successfully completed the New Scope wizard.</p><p>To close this wizard, click Finish.</p></div>`;
        $$('[data-rt-w]', w).forEach(i => i.oninput = i.onchange = () => { v[i.dataset.rtW] = i.type === 'radio' ? i.checked : i.value.trim(); });
        dlg.querySelector('[data-rt-act=back]').disabled = page === 1;
        dlg.querySelector('[data-rt-act=next]').textContent = page === P.length ? 'Finish' : 'Next >';
      };
      dlg.querySelector('[data-rt-act=back]').onclick = () => { page--; draw(); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('dhcp-newscope');
      dlg.querySelector('[data-rt-act=next]').onclick = async () => {
        const p = P[page - 1];
        if (p === 'name' && !v.name) { await msgbox('New Scope Wizard', 'You must type a name for the scope.', {owner: dlg, icon: 'warn'}); return; }
        if (p === 'range') { if (!isIp(v.start) || !isIp(v.end) || ipNum(v.start) > ipNum(v.end)) { await msgbox('New Scope Wizard', 'The IP address range is not valid. Check the start and end addresses.', {owner: dlg, icon: 'error'}); return; } }
        if (p === 'router' && v.router && !isIp(v.router)) { await msgbox('New Scope Wizard', 'The router IP address is not valid.', {owner: dlg, icon: 'error'}); return; }
        if (p === 'dns' && v.dns && !isIp(v.dns)) { await msgbox('New Scope Wizard', 'The DNS server IP address is not valid.', {owner: dlg, icon: 'error'}); return; }
        if (page === P.length) {
          const net = v.start.split('.').slice(0, 3).join('.') + '.0';
          st.scopes = st.scopes.filter(x => x.net !== net);
          st.scopes.push({net, name: v.name, start: v.start, end: v.end, mask: '255.255.255.0', opts: {3: v.router ? [v.router] : [], 6: v.dns ? [v.dns] : [], 15: v.domain}, excl: [], active: v.activate !== false, failover: null});
          st.created = net; st.touched.add(net); closeDialog('dhcp-newscope'); st.sel = 'v4'; mmc(win, cfg); evaluate(win); return;
        }
        page++; draw();
      };
      draw();
    }
    function scopeFor(t, st) {
      const ex = t.expected, ip = ex.start || ex.excludeStart || ex.gateway || (ex.scope || '').split('/')[0];
      if (t.id === 'i2dhcp') return st.scopes.find(s => s.net === st.created);
      if (!ip) return null;
      return st.scopes.find(s => s.net.split('.').slice(0, 3).join('.') === ip.split('.').slice(0, 3).join('.'));
    }
    function values(t, st) {
      const ex = t.expected, tv = st.ticket[t.id];
      if ('fault' in ex || 'primary' in ex || 'relationship' in ex || 'active' in ex) return tv || null;
      const s = scopeFor(t, st); if (!s || !st.touched.has(s.net)) return null;
      const out = {};
      if ('start' in ex) out.start = s.start; if ('end' in ex) out.end = s.end;
      if ('router' in ex) out.router = s.opts[3][0] || ''; if ('gateway' in ex) out.gateway = s.opts[3][0] || '';
      if ('dns' in ex) out.dns = s.opts[6][0] || '';
      if ('excludeStart' in ex) { const e = s.excl.slice(-1)[0]; if (!e) return null; out.excludeStart = e[0]; out.excludeEnd = e[1]; }
      if ('scope' in ex) out.scope = s.net + '/24';
      return out;
    }
    function evaluate(win) { const st = S(win); for (const t of tasksOf('dhcp')) attempt(win, t, values(t, st), st); }
    function plan(t) {
      const ex = t.expected, add = step(t, 'dhcp'), W = '.vm-window[data-app="dhcp"]', s = [];
      const netOf = ip => ip.split('.').slice(0, 3).join('.') + '.0';
      if (t.id === 'i2dhcp') {
        s.push(add(`In the console tree, expand ${code('dc01.corp.local')}, right-click ${code('IPv4')} and choose ${code('New Scope...')}. Click ${code('Next')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="v4"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new-scope"]'}, {op: 'click', sel: dlgSel('dhcp-newscope', '[data-rt-act="next"]')}]));
        s.push(add(`Name the scope ${code('Branch Clients')} and click ${code('Next')}. Enter start ${code(ex.start)} and end ${code(ex.end)} with length ${code('24')}, then click ${code('Next')} through ${code('Exclusions')}, ${code('Lease Duration')} and ${code('Configure DHCP Options')} (keep ${code('Yes')}).`, [{op: 'fill', sel: '[data-rt-w="name"]', value: 'Branch Clients'}, {op: 'click', sel: dlgSel('dhcp-newscope', '[data-rt-act="next"]')}, {op: 'fill', sel: '[data-rt-w="start"]', value: ex.start}, {op: 'fill', sel: '[data-rt-w="end"]', value: ex.end}, ...Array(4).fill({op: 'click', sel: dlgSel('dhcp-newscope', '[data-rt-act="next"]')})]));
        s.push(add(`On ${code('Router (Default Gateway)')} enter ${code(ex.router)}, click ${code('Next')}. On ${code('Domain Name and DNS Servers')} enter ${code(ex.dns)}, click ${code('Next')}. Skip WINS, keep ${code('Yes, I want to activate this scope now')}, then click ${code('Finish')}.`, [{op: 'fill', sel: '[data-rt-w="router"]', value: ex.router}, {op: 'click', sel: dlgSel('dhcp-newscope', '[data-rt-act="next"]')}, {op: 'fill', sel: '[data-rt-w="dns"]', value: ex.dns}, ...Array(4).fill({op: 'click', sel: dlgSel('dhcp-newscope', '[data-rt-act="next"]')})]));
        return s;
      }
      if ('fault' in ex || 'primary' in ex || 'relationship' in ex || 'active' in ex) {
        const net = t.id === 'n2inspect' ? '192.168.20.0' : '10.44.0.0';
        const tab = t.id === 'n2inspect' ? 'Diagnosis' : 'Ticket Action';
        s.push(add(`Review ${code('Scope Options')} for scope ${code(net)}. Then right-click the scope and choose ${code('Properties')}; open the ${code(tab)} tab.`, [{op: 'click', sel: `${W} [data-rt-node="opts:${net}"]`}, {op: 'rclick', sel: `${W} [data-rt-node="scope:${net}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: dlgSel('dhcp-scopeprops', '[data-rt-tab="ticket"]')}]));
        s.push(add(`Set:<ul>${t.fields.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('OK')}.`, [...t.fields.map(([k, , type]) => ({op: type === 'select' ? 'select' : 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: dlgSel('dhcp-scopeprops', '[data-rt-act="ok"]')}]));
        return s;
      }
      const net = netOf(ex.start || ex.excludeStart || ex.gateway || ex.scope.split('/')[0]);
      if ('start' in ex) {
        s.push(add(`Expand ${code('IPv4')}, right-click ${code('Scope [' + net + ']')} and choose ${code('Properties')}. On the ${code('General')} tab set ${code('Start IP address')} to ${code(ex.start)} and ${code('End IP address')} to ${code(ex.end)}. Click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="scope:${net}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'fill', sel: '[data-rt-field="sstart"]', value: ex.start}, {op: 'fill', sel: '[data-rt-field="send"]', value: ex.end}, {op: 'click', sel: dlgSel('dhcp-scopeprops', '[data-rt-act="ok"]')}]));
      }
      if ('excludeStart' in ex) {
        s.push(add(`Under the scope, right-click ${code('Address Pool')} and choose ${code('New Exclusion Range...')}. Enter ${code(ex.excludeStart)} to ${code(ex.excludeEnd)}, click ${code('Add')}, then ${code('Close')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="pool:${net}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="excl"]'}, {op: 'fill', sel: '[data-rt-field="exstart"]', value: ex.excludeStart}, {op: 'fill', sel: '[data-rt-field="exend"]', value: ex.excludeEnd}, {op: 'click', sel: dlgSel('dhcp-excl', '[data-rt-act="add"]')}, {op: 'click', sel: dlgSel('dhcp-excl', '[data-rt-act="close"]')}]));
      }
      const gw = ex.router || ex.gateway;
      if (gw || ex.dns) {
        const ops = [{op: 'rclick', sel: `${W} [data-rt-node="opts:${net}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="configure"]'}];
        if (gw) ops.push({op: 'click', sel: '[data-rt-opt="3"] span'}, {op: 'click', sel: '[data-rt-optip]'}, {op: 'click', sel: '[data-rt-act="optremove"]'}, {op: 'fill', sel: '[data-rt-field="optip"]', value: gw}, {op: 'click', sel: '[data-rt-act="optadd"]'});
        if (ex.dns) ops.push({op: 'click', sel: '[data-rt-opt="6"] span'}, {op: 'click', sel: '[data-rt-optip]'}, {op: 'click', sel: '[data-rt-act="optremove"]'}, {op: 'fill', sel: '[data-rt-field="optip"]', value: ex.dns}, {op: 'click', sel: '[data-rt-act="optadd"]'});
        ops.push({op: 'click', sel: dlgSel('dhcp-opts', '[data-rt-act="ok"]')});
        s.push(add(`Right-click ${code('Scope Options')} and choose ${code('Configure Options...')}.${gw ? ` Select ${code('003 Router')}, remove the wrong address and add ${code(gw)}.` : ''}${ex.dns ? ` Select ${code('006 DNS Servers')}, remove the wrong address and add ${code(ex.dns)}.` : ''} Click ${code('OK')}.`, ops));
      }
      return s;
    }
    return {render: win => mmc(win, cfg), plan};
  })());

  /* ================================================================ SERVICES */
  R.register('services', (() => {
    const TASK_SERVICE = {s2recovery: 'W3SVC', sysservice: 'PayrollExport', opsservice: 'dispatch-api'};
    function seed() {
      const base = [['AppIDSvc', 'Application Identity', 'Stopped', 'Manual'], ['BITS', 'Background Intelligent Transfer Service', 'Running', 'Manual'], ['CryptSvc', 'Cryptographic Services', 'Running', 'Automatic'], ['Dhcp', 'DHCP Client', 'Running', 'Automatic'], ['Dnscache', 'DNS Client', 'Running', 'Automatic'], ['EventLog', 'Windows Event Log', 'Running', 'Automatic'], ['LanmanServer', 'Server', 'Running', 'Automatic'], ['LanmanWorkstation', 'Workstation', 'Running', 'Automatic'], ['MpsSvc', 'Windows Defender Firewall', 'Running', 'Automatic'], ['Netlogon', 'Netlogon', 'Running', 'Automatic'], ['RemoteRegistry', 'Remote Registry', 'Stopped', 'Disabled'], ['Schedule', 'Task Scheduler', 'Running', 'Automatic'], ['Spooler', 'Print Spooler', 'Running', 'Automatic'], ['TermService', 'Remote Desktop Services', 'Running', 'Manual'], ['W32Time', 'Windows Time', 'Running', 'Manual'], ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'], ['wuauserv', 'Windows Update', 'Stopped', 'Manual']];
      const svcs = base.map(([name, display, status, startup]) => ({name, display, status, startup, logon: name === 'Netlogon' || name === 'LanmanServer' ? 'Local System' : 'Local System', desc: '', recovery: {first: 'Take No Action', minutes: 1}, host: 'local'}));
      const ids = tasksOf('services').map(t => t.id), put = (name, display, status, startup, extra = {}) => { const s = svcs.find(x => x.name === name); if (s) Object.assign(s, {display, status, startup, ...extra}); else svcs.push({name, display, status, startup, logon: 'Local System', desc: '', recovery: {first: 'Take No Action', minutes: 1}, host: 'local', ...extra}); };
      if (ids.includes('s2svc')) put('W3SVC', 'World Wide Web Publishing Service', 'Stopped', 'Manual');
      if (ids.includes('s4svc') || ids.includes('sysadmin8fix2')) put('Netlogon', 'Netlogon', 'Stopped', 'Disabled');
      if (ids.includes('sysservice')) put('PayrollExport', 'Payroll Export Service', 'Stopped', 'Manual', {logon: 'corp\\svc-payroll'});
      if (ids.includes('i4restore')) put('APP-SVC', 'Line-of-Business Application Service', 'Stopped', 'Automatic');
      if (ids.includes('asysadmin15repair3')) put('ProjectService', 'Project Collaboration Service', 'Stopped', 'Automatic', {logon: 'corp\\svc-old'});
      if (ids.includes('opsservice')) put('dispatch-api', 'Dispatch API', 'Stopped', 'Automatic', {logon: 'corp\\svc-dispatch'});
      if (ids.includes('asysadmin12repair3')) put('FILES-HA', 'Clustered File Server Role', 'Running', 'Automatic', {owner: 'NODE-A'});
      if (ids.includes('aintegrated15repair3')) put('TelemetryForwarder', 'Telemetry Forwarder', 'Stopped', 'Manual', {logon: 'corp\\svc-telemetry', host: 'OT-GW-B'});
      return {svcs, host: 'local', touched: new Set(), ticket: {}};
    }
    const S = win => win._rtSvc ||= prime(Object.assign(seed(), {sel: 'svc', row: null, closed: new Set()}), 'services', values);
    const visible = st => st.svcs.filter(s => st.host === 'local' ? s.host === 'local' : s.host === st.host || s.host === 'local');
    const cfg = {
      state: S,
      tree: st => treeWithParents(st, [{id: 'svc', label: `Services (${st.host === 'local' ? 'Local' : st.host})`, depth: 0, icon: 'rt-ic-svc'}]),
      pane: st => ({cols: ['Name', 'Description', 'Status', 'Startup Type', 'Log On As'], rows: visible(st).sort((a, b) => a.display.localeCompare(b.display)).map(s => ({id: 'svc:' + s.name, icon: 'rt-ic-svc', cells: [s.display, s.desc || 'Provides ' + s.display.toLowerCase() + '.', s.status === 'Running' ? 'Running' : '', s.startup, s.logon]}))}),
      nodeMenu: (win, id, x, y) => menu(x, y, [{cmd: 'connect', label: 'Connect to another computer...'}, '-', {cmd: 'export', label: 'Export List...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'connect') connect(win); else if (cmd === 'refresh') mmc(win, cfg); else notNeeded(win, 'Services'); }),
      rowMenu: (win, id, x, y) => {
        const s = S(win).svcs.find(v => 'svc:' + v.name === id);
        menu(x, y, [{cmd: 'start', label: 'Start', disabled: s.status === 'Running'}, {cmd: 'stop', label: 'Stop', disabled: s.status !== 'Running'}, {cmd: 'pause', label: 'Pause', disabled: true}, {cmd: 'resume', label: 'Resume', disabled: true}, {cmd: 'restart', label: 'Restart', disabled: s.status !== 'Running'}, '-', {cmd: 'alltasks', label: 'All Tasks', sub: [{cmd: 'start', label: 'Start'}, {cmd: 'stop', label: 'Stop'}]}, '-', {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'props', label: 'Properties', bold: true}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          if (cmd === 'props') props(win, s); else if (cmd === 'start' || cmd === 'stop' || cmd === 'restart') control(win, s, cmd); else if (cmd === 'refresh') mmc(win, cfg); else notNeeded(win, 'Services');
        });
      },
      rowOpen: (win, id) => props(win, S(win).svcs.find(v => 'svc:' + v.name === id)),
      header: st => `<div class="rt-svc-head"><b>Services (${st.host === 'local' ? 'Local' : esc(st.host)})</b></div>`
    };
    async function control(win, s, cmd, owner) {
      if ((cmd === 'start' || cmd === 'restart') && s.startup === 'Disabled') { await msgbox('Services', `Windows could not start the ${s.display} service on ${S(win).host === 'local' ? 'Local Computer' : S(win).host}.\n\nError 1058: The service cannot be started, either because it is disabled or because it has no enabled devices associated with it.`, {owner: owner || win, icon: 'error'}); return false; }
      s.status = cmd === 'stop' ? 'Stopped' : 'Running'; S(win).touched.add(norm(s.name));
      const prog = dialog({id: 'svc-progress', title: 'Service Control', owner: owner || win, width: 360, html: `<div class="rt-pad"><p>Windows is attempting to ${cmd} the following service on ${S(win).host === 'local' ? 'Local Computer' : esc(S(win).host)}...</p><p>${esc(s.display)}</p><div class="rt-progress"><span></span></div></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      prog.querySelector('[data-rt-act=close]').onclick = () => closeDialog('svc-progress');
      setTimeout(() => closeDialog('svc-progress'), 600);
      mmc(win, cfg); evaluate(win); return true;
    }
    function connect(win) {
      const dlg = dialog({id: 'svc-connect', title: 'Select Computer', owner: win, width: 380, html: `<div class="rt-pad"><p>Select the computer you want this snap-in to manage.</p><label class="rt-radio"><input type="radio" name="sc" checked> Local computer: (the computer this console is running on)</label><label class="rt-radio"><input type="radio" name="sc" data-rt-field="svc-other"> Another computer:</label><input data-rt-field="svc-host"></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('svc-connect');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const st = S(win), h = dlg.querySelector('[data-rt-field=svc-host]').value.trim().toUpperCase();
        if (dlg.querySelector('[data-rt-field=svc-other]').checked) {
          if (!h) return;
          if (!['OT-GW-B', 'OT-GW-A', 'SRV-WEB01', 'FS01', 'DC01', 'APP-07'].includes(h)) { await msgbox('Services', `Windows was unable to open service control manager database on ${h}.\n\nError 1722: The RPC server is unavailable.`, {owner: dlg, icon: 'error'}); return; }
          st.host = h;
        } else st.host = 'local';
        closeDialog('svc-connect'); mmc(win, cfg);
      };
    }
    const RECOVERY = ['Take No Action', 'Restart the Service', 'Run a Program', 'Restart the Computer'];
    function props(win, s) {
      if (!s) return;
      const st = S(win), t = tasksOf('services').find(x => !done(x.id) && x.id === 'asysadmin12repair3' && s.name === 'FILES-HA');
      const local = /^local system$/i.test(s.logon);
      const dlg = dialog({id: 'svc-props', title: `${s.display} Properties (${st.host === 'local' ? 'Local Computer' : st.host})`, owner: win, width: 410, html: `<div class="rt-tabs"><button type="button" class="on" data-rt-tab="general">General</button><button type="button" data-rt-tab="logon">Log On</button><button type="button" data-rt-tab="recovery">Recovery</button><button type="button" data-rt-tab="deps">Dependencies</button>${t ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div>
        <div class="rt-tabpage" data-rt-page="general"><label class="rt-row2"><span>Service name:</span><span>${esc(s.name)}</span></label><label class="rt-row2"><span>Display name:</span><input value="${esc(s.display)}" disabled></label><label class="rt-row2"><span>Description:</span><textarea rows="2" disabled>${esc(s.desc || 'Provides ' + s.display.toLowerCase() + '.')}</textarea></label><label class="rt-col">Path to executable:<input value="C:\\Windows\\system32\\svchost.exe -k ${esc(s.name)}" disabled></label><label class="rt-row2"><span>Startup type:</span><select data-rt-field="startup">${['Automatic (Delayed Start)', 'Automatic', 'Manual', 'Disabled'].map(o => `<option ${o === s.startup ? 'selected' : ''}>${o}</option>`).join('')}</select></label><hr><label class="rt-row2"><span>Service status:</span><span data-rt-status>${s.status}</span></label><div class="rt-inline-btns"><button type="button" data-rt-act="start">Start</button><button type="button" data-rt-act="stop">Stop</button><button type="button" disabled>Pause</button><button type="button" disabled>Resume</button></div><p class="rt-note">You can specify the start parameters that apply when you start the service from here.</p></div>
        <div class="rt-tabpage" data-rt-page="logon"><p>Log on as:</p><label class="rt-radio"><input type="radio" name="lo" data-rt-field="lo-local" ${local ? 'checked' : ''}> Local System account</label><label class="rt-check" style="margin-left:22px"><input type="checkbox" disabled> Allow service to interact with desktop</label><label class="rt-radio"><input type="radio" name="lo" data-rt-field="lo-acct" ${local ? '' : 'checked'}> This account:</label><div style="margin-left:22px"><span class="rt-split"><input data-rt-field="account" value="${local ? '' : esc(s.logon)}"><button type="button" data-rt-act="browse">Browse...</button></span><label class="rt-row2"><span>Password:</span><input type="password" data-rt-field="pw" value="${local ? '' : '••••••••'}"></label><label class="rt-row2"><span>Confirm password:</span><input type="password" data-rt-field="pw2" value="${local ? '' : '••••••••'}"></label></div></div>
        <div class="rt-tabpage" data-rt-page="recovery"><p>Select the computer’s response if this service fails.</p>${['First failure:', 'Second failure:', 'Subsequent failures:'].map((l, i) => `<label class="rt-row2"><span>${l}</span><select data-rt-field="rec${i}">${RECOVERY.map(o => `<option ${i === 0 && o === s.recovery.first ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`).join('')}<label class="rt-row2"><span>Reset fail count after:</span><span><input class="short" value="1"> days</span></label><label class="rt-row2"><span>Restart service after:</span><span><input class="short" data-rt-field="recmin" value="${s.recovery.minutes}"> minutes</span></label><label class="rt-check"><input type="checkbox"> Enable actions for stops with errors.</label></div>
        <div class="rt-tabpage" data-rt-page="deps"><p>Some services depend on other services, system drivers or load order groups.</p><p>This service depends on: Remote Procedure Call (RPC)</p></div>
        ${t ? ticketPage(t, ['service']) : ''}
        <footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      tabs(dlg);
      const f = k => dlg.querySelector(`[data-rt-field=${k}]`);
      const sync = () => { const acct = f('lo-acct').checked; ['account', 'pw', 'pw2'].forEach(k => f(k).disabled = !acct); dlg.querySelector('[data-rt-act=start]').disabled = s.status === 'Running'; dlg.querySelector('[data-rt-act=stop]').disabled = s.status !== 'Running'; dlg.querySelector('[data-rt-status]').textContent = s.status; };
      [f('lo-local'), f('lo-acct')].forEach(r => r.onchange = sync); sync();
      dlg.querySelector('[data-rt-act=browse]').onclick = () => msgbox('Select User', 'Type the account as DOMAIN\\name (for example corp\\svc-app) in the box.', {owner: dlg});
      const save = async () => {
        if (f('lo-acct').checked) {
          const a = f('account').value.trim();
          if (!a) { await msgbox('Services', 'You must specify an account name.', {owner: dlg, icon: 'warn'}); return false; }
          if (f('pw').value !== f('pw2').value) { await msgbox('Services', 'The password and confirmation password do not match.', {owner: dlg, icon: 'error'}); return false; }
          if (!f('pw').value) { await msgbox('Services', 'Enter the account password.', {owner: dlg, icon: 'warn'}); return false; }
          const changed = norm(a) !== norm(s.logon); s.logon = /\\/.test(a) ? 'corp\\' + a.split('\\').pop() : 'corp\\' + a;
          if (changed) await msgbox('Services', `The account ${s.logon} has been granted the Log On As A Service right.`, {owner: dlg});
        } else s.logon = 'Local System';
        s.startup = f('startup').value; s.recovery = {first: f('rec0').value, minutes: +f('recmin').value || 0};
        st.touched.add(norm(s.name)); if (t) st.ticket[t.id] = {...ticketValues(dlg), service: s.name};
        mmc(win, cfg); evaluate(win); return true;
      };
      dlg.querySelector('[data-rt-act=start]').onclick = async () => { if (!await save()) return; await control(win, s, 'start', dlg); sync(); };
      dlg.querySelector('[data-rt-act=stop]').onclick = async () => { await control(win, s, 'stop', dlg); sync(); };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => { if (await save()) closeDialog('svc-props'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('svc-props');
    }
    const recLabel = r => ({'Restart the Service': 'Restart the service', 'Take No Action': 'Take no action', 'Restart the Computer': 'Restart the computer', 'Run a Program': 'Run a program'}[r.first]);
    function values(t, st) {
      const ex = t.expected, name = ex.service || TASK_SERVICE[t.id];
      if (t.id === 'asysadmin12repair3') return st.ticket[t.id] || null;
      const s = name ? st.svcs.find(x => norm(x.name) === norm(name)) : st.svcs.find(x => st.touched.has(norm(x.name)) && t.fields.find(f => f[0] === 'service')?.[3]?.includes(x.name));
      if (!s || !st.touched.has(norm(s.name))) return null;
      const out = {};
      for (const [k] of t.fields) {
        if (k === 'service') out.service = s.name;
        else if (k === 'startup') out.startup = s.startup;
        else if (k === 'action') out.action = s.status === 'Running' ? 'Start' : s.startup === 'Disabled' ? 'Disable' : 'Stop';
        else if (k === 'status' || k === 'state') out[k] = s.status;
        else if (k === 'first') out.first = recLabel(s.recovery);
        else if (k === 'delay') out.delay = String(s.recovery.minutes * 60);
        else if (k === 'recovery') out.recovery = s.recovery.first === 'Restart the Service' ? `Restart after ${s.recovery.minutes * 60} seconds` : s.recovery.first === 'Restart the Computer' ? 'Restart the server' : 'Take no action';
        else if (k === 'account') out.account = s.logon;
        else if (k === 'identity') out.identity = s.logon.replace(/^corp\\/i, '');
        else if (k === 'host') out.host = st.host === 'local' ? 'local' : st.host;
      }
      return out;
    }
    function evaluate(win) { const st = S(win); for (const t of tasksOf('services')) attempt(win, t, values(t, st), st); }
    function plan(t) {
      const ex = t.expected, add = step(t, 'services'), W = '.vm-window[data-app="services"]', s = [];
      const name = ex.service || TASK_SERVICE[t.id];
      if (t.id === 'asysadmin12repair3') {
        s.push(add(`Double-click ${code('Clustered File Server Role')} and open the ${code('Ticket Action')} tab. Set ${code('owner')} to ${code(ex.owner)} and ${code('state')} to ${code(ex.state)}. Click ${code('OK')}.`, [{op: 'dblclick', sel: `${W} [data-rt-row="svc:FILES-HA"]`}, {op: 'click', sel: dlgSel('svc-props', '[data-rt-tab="ticket"]')}, {op: 'fill', sel: '[data-rt-tf="owner"]', value: ex.owner}, {op: 'fill', sel: '[data-rt-tf="state"]', value: ex.state}, {op: 'click', sel: dlgSel('svc-props', '[data-rt-act="ok"]')}]));
        return s;
      }
      if (ex.host) s.push(add(`Right-click ${code('Services (Local)')} and choose ${code('Connect to another computer...')}. Select ${code('Another computer')}, type ${code(ex.host)} and click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="svc"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="connect"]'}, {op: 'check', sel: '[data-rt-field="svc-other"]'}, {op: 'fill', sel: '[data-rt-field="svc-host"]', value: ex.host}, {op: 'click', sel: dlgSel('svc-connect', '[data-rt-act="ok"]')}]));
      const ops = [{op: 'dblclick', sel: `${W} [data-rt-row="svc:${name}"]`}];
      let text = `Double-click the ${code(name)} service to open its Properties.`;
      if (ex.startup) { text += ` On the ${code('General')} tab set ${code('Startup type')} to ${code(ex.startup)}.`; ops.push({op: 'select', sel: '[data-rt-field="startup"]', value: ex.startup}); }
      if (ex.account || ex.identity) {
        const acct = ex.account || 'corp\\' + ex.identity;
        text += ` On the ${code('Log On')} tab select ${code('This account')}, type ${code(acct)} and enter its password twice.`;
        ops.push({op: 'click', sel: dlgSel('svc-props', '[data-rt-tab="logon"]')}, {op: 'check', sel: '[data-rt-field="lo-acct"]'}, {op: 'fill', sel: '[data-rt-field="account"]', value: acct}, {op: 'fill', sel: '[data-rt-field="pw"]', value: 'Service2026!'}, {op: 'fill', sel: '[data-rt-field="pw2"]', value: 'Service2026!'});
      }
      if (ex.first || ex.recovery) {
        text += ` On the ${code('Recovery')} tab set ${code('First failure')} to ${code('Restart the Service')} and ${code('Restart service after')} to ${code('1')} minute.`;
        ops.push({op: 'click', sel: dlgSel('svc-props', '[data-rt-tab="recovery"]')}, {op: 'select', sel: '[data-rt-field="rec0"]', value: 'Restart the Service'}, {op: 'fill', sel: '[data-rt-field="recmin"]', value: String((+ex.delay || 60) / 60)});
      }
      s.push(add(text, ops));
      const start = ex.action === 'Start' || ex.status === 'Running' || ex.state === 'Running' || ex.identity;
      if (start) s.push(add(`Back on the ${code('General')} tab click ${code('Start')}. When the service shows ${code('Running')}, click ${code('OK')}.`, [{op: 'click', sel: dlgSel('svc-props', '[data-rt-tab="general"]')}, {op: 'click', sel: dlgSel('svc-props', '[data-rt-act="start"]')}, ...(ex.account && !ex.identity ? [{op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'}] : ex.identity ? [{op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'}] : []), {op: 'click', sel: dlgSel('svc-props', '[data-rt-act="ok"]')}]));
      else s.push(add(`Click ${code('OK')}.`, [{op: 'click', sel: dlgSel('svc-props', '[data-rt-act="ok"]')}]));
      return s;
    }
    return {render: win => mmc(win, cfg), plan};
  })());

  /* ================================================================ GROUP POLICY MANAGEMENT */
  R.register('gpmc', (() => {
    const OUS = ['Accounting', 'Branch-Staff', 'Domain Controllers', 'Engineering', 'Finance', 'HR', 'IT', 'Servers', 'Workstations'];
    function seed() {
      const ids = tasksOf('gpmc').map(t => t.id), gpos = [];
      const gpo = (name, links = [], extra = {}) => gpos.push({name, links, drives: [], rights: {}, audit: {s: false, f: false}, status: 'Enabled', ...extra});
      gpo('Default Domain Policy', [{ou: 'corp.local', enabled: true}]);
      gpo('Default Domain Controllers Policy', [{ou: 'Domain Controllers', enabled: true}]);
      gpo('Workstation Security Baseline', [{ou: 'Workstations', enabled: !ids.includes('s5gpo')}]);
      gpo('Server Baseline', [{ou: 'Servers', enabled: true}]);
      if (ids.includes('i3gpo')) gpo('Engineering Security Baseline');
      if (ids.includes('sysadmin7fix2')) gpo('Production-Ring', [{ou: 'Workstations', enabled: true}]);
      if (ids.includes('asysadmin13repair0')) gpo('Enterprise TLS trust', [{ou: 'corp.local', enabled: true}]);
      return {gpos, touched: new Set(), ticket: {}, log: []};
    }
    const S = win => win._rtGp ||= prime(Object.assign(seed(), {sel: 'ou:Accounting', row: null, closed: new Set(['sites'])}), 'gpmc', values);
    const find = (st, n) => st.gpos.find(g => norm(g.name) === norm(n));
    const cfg = {
      state: S,
      tree: st => treeWithParents(st, [
        {id: 'gpm', label: 'Group Policy Management', depth: 0, icon: 'rt-ic-gpo'},
        {id: 'forest', label: 'Forest: corp.local', depth: 1, icon: 'rt-ad-domain', parent: 'gpm'},
        {id: 'domains', label: 'Domains', depth: 2, icon: 'rt-ad-container', parent: 'forest'},
        {id: 'ou:corp.local', label: 'corp.local', depth: 3, icon: 'rt-ad-domain', parent: 'domains'},
        ...st.gpos.filter(g => g.links.some(l => l.ou === 'corp.local')).map(g => ({id: `link:corp.local:${g.name}`, label: g.name, depth: 4, icon: g.links.find(l => l.ou === 'corp.local').enabled ? 'rt-ic-link' : 'rt-ic-link-off', parent: 'ou:corp.local'})),
        ...OUS.flatMap(ou => [{id: 'ou:' + ou, label: ou, depth: 4, icon: 'rt-ad-ou', parent: 'ou:corp.local'}, ...st.gpos.filter(g => g.links.some(l => l.ou === ou)).map(g => ({id: `link:${ou}:${g.name}`, label: g.name, depth: 5, icon: g.links.find(l => l.ou === ou).enabled ? 'rt-ic-link' : 'rt-ic-link-off', parent: 'ou:' + ou}))]),
        {id: 'gpos', label: 'Group Policy Objects', depth: 4, icon: 'rt-ad-container', parent: 'ou:corp.local'},
        ...st.gpos.map(g => ({id: 'gpo:' + g.name, label: g.name, depth: 5, icon: 'rt-ic-gpo', parent: 'gpos'})),
        {id: 'wmi', label: 'WMI Filters', depth: 4, icon: 'rt-ad-container', parent: 'ou:corp.local'},
        {id: 'starter', label: 'Starter GPOs', depth: 4, icon: 'rt-ad-container', parent: 'ou:corp.local'},
        {id: 'sites', label: 'Sites', depth: 2, icon: 'rt-ad-container', parent: 'forest'},
        {id: 'model', label: 'Group Policy Modeling', depth: 1, icon: 'rt-ad-container', parent: 'gpm'},
        {id: 'results', label: 'Group Policy Results', depth: 1, icon: 'rt-ad-container', parent: 'gpm'}
      ]),
      pane: st => {
        const [kind, a, ...b] = st.sel.split(':'), rest = b.join(':');
        if (kind === 'ou') return {cols: ['GPO', 'Link Order', 'Enforced', 'Link Enabled', 'GPO Status'], rows: st.gpos.filter(g => g.links.some(l => l.ou === a)).map((g, i) => ({id: `link:${a}:${g.name}`, icon: 'rt-ic-gpo', cells: [g.name, String(i + 1), 'No', g.links.find(l => l.ou === a).enabled ? 'Yes' : 'No', g.status]}))};
        if (kind === 'gpos') return {cols: ['Name', 'GPO Status', 'WMI Filter', 'Modified'], rows: st.gpos.map(g => ({id: 'gpo:' + g.name, icon: 'rt-ic-gpo', cells: [g.name, g.status, 'None', '11/29/2026 9:02:14 AM']}))};
        if (kind === 'gpo' || kind === 'link') { const g = find(st, kind === 'gpo' ? a : rest); return g ? {cols: ['Location', 'Enforced', 'Link Enabled', 'Path'], rows: g.links.map(l => ({id: `link:${l.ou}:${g.name}`, icon: l.ou === 'corp.local' ? 'rt-ad-domain' : 'rt-ad-ou', cells: [l.ou, 'No', l.enabled ? 'Yes' : 'No', l.ou === 'corp.local' ? 'corp.local' : 'corp.local/' + l.ou]}))} : {cols: ['Name'], rows: []}; }
        return {cols: ['Name'], rows: []};
      },
      header: st => { const [kind, a, ...b] = st.sel.split(':'); const n = kind === 'link' ? b.join(':') : a; return kind === 'link' || kind === 'gpo' ? `<div class="rt-svc-head"><b>${esc(n)}</b><span>Scope · Details · Settings · Delegation</span></div>` : kind === 'ou' ? `<div class="rt-svc-head"><b>${esc(a)}</b><span>Linked Group Policy Objects · Group Policy Inheritance · Delegation</span></div>` : ''; },
      nodeMenu: (win, id, x, y) => {
        const st = S(win), [kind, a, ...b] = id.split(':'), gname = b.join(':');
        if (kind === 'ou') return menu(x, y, [{cmd: 'create', label: 'Create a GPO in this domain, and Link it here...'}, {cmd: 'linkexist', label: 'Link an Existing GPO...'}, {cmd: 'block', label: 'Block Inheritance'}, {cmd: 'gpupdate', label: 'Group Policy Update...'}, {cmd: 'modeling', label: 'Group Policy Modeling Wizard...'}, {cmd: 'newou', label: 'New Organizational Unit'}, '-', {cmd: 'view', label: 'View', sub: [{cmd: 'refresh', label: 'Refresh'}]}, {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          if (cmd === 'create') createGpo(win, a);
          else if (cmd === 'linkexist') linkExisting(win, a);
          else if (cmd === 'gpupdate') msgbox('Force Group Policy update', `Group Policy update was scheduled for all computers in ${a}. Clients refresh within 10 minutes.`, {owner: win});
          else if (cmd === 'refresh') mmc(win, cfg);
          else notNeeded(win, 'Group Policy Management');
        });
        if (kind === 'link') { const g = find(st, gname), l = g?.links.find(x => x.ou === a); return menu(x, y, [{cmd: 'edit', label: 'Edit...'}, {cmd: 'enforced', label: 'Enforced'}, {cmd: 'linkenabled', label: (l?.enabled ? '✓ ' : '') + 'Link Enabled'}, {cmd: 'report', label: 'Save Report...'}, '-', {cmd: 'view', label: 'View', sub: [{cmd: 'refresh', label: 'Refresh'}]}, {cmd: 'delete', label: 'Delete'}, {cmd: 'rename', label: 'Rename'}, {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          if (cmd === 'edit') editor(win, g);
          else if (cmd === 'linkenabled') { l.enabled = !l.enabled; st.touched.add(norm(g.name)); mmc(win, cfg); evaluate(win); }
          else if (cmd === 'delete') msgbox('Group Policy Management', 'Do you want to delete this link? This will not delete the GPO itself. (The link was kept for this ticket.)', {owner: win, icon: 'warn'});
          else if (cmd === 'refresh') mmc(win, cfg);
          else notNeeded(win, 'Group Policy Management');
        }); }
        if (kind === 'gpo') { const g = find(st, a); return menu(x, y, [{cmd: 'edit', label: 'Edit...'}, {cmd: 'status', label: 'GPO Status', sub: [{cmd: 'en', label: 'Enabled'}, {cmd: 'dis', label: 'All Settings Disabled'}]}, {cmd: 'backup', label: 'Back Up...'}, {cmd: 'restore', label: 'Restore from Backup...'}, {cmd: 'import', label: 'Import Settings...'}, {cmd: 'report', label: 'Save Report...'}, '-', {cmd: 'copy', label: 'Copy'}, {cmd: 'delete', label: 'Delete'}, {cmd: 'rename', label: 'Rename'}, {cmd: 'refresh', label: 'Refresh'}, '-', {cmd: 'props', label: 'Properties'}, '-', {cmd: 'help', label: 'Help'}], cmd => {
          if (cmd === 'edit') editor(win, g); else if (cmd === 'props') gpoProps(win, g); else if (cmd === 'en' || cmd === 'dis') { g.status = cmd === 'en' ? 'Enabled' : 'All settings disabled'; mmc(win, cfg); } else if (cmd === 'refresh') mmc(win, cfg); else notNeeded(win, 'Group Policy Management');
        }); }
        if (kind === 'gpos') return menu(x, y, [{cmd: 'new', label: 'New...'}, {cmd: 'backupall', label: 'Back Up All...'}, '-', {cmd: 'refresh', label: 'Refresh'}], cmd => { if (cmd === 'new') createGpo(win, null); else mmc(win, cfg); });
        menu(x, y, [{cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], () => mmc(win, cfg));
      },
      rowMenu: (win, id, x, y) => cfg.nodeMenu(win, id, x, y),
      rowOpen: (win, id) => { const st = S(win); st.sel = id; mmc(win, cfg); }
    };
    function createGpo(win, ou) {
      const st = S(win);
      const dlg = dialog({id: 'gp-new', title: 'New GPO', owner: win, width: 380, html: `<div class="rt-pad"><label class="rt-col">Name:<input data-rt-field="gponame" value="New Group Policy Object"></label><label class="rt-col">Source Starter GPO:<select><option>(none)</option></select></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      setTimeout(() => dlg.querySelector('input').select(), 0);
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-new');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const name = dlg.querySelector('input').value.trim(); if (!name) return;
        if (find(st, name)) { await msgbox('Group Policy Management', 'A GPO with this name already exists in this domain. Choose a different name.', {owner: dlg, icon: 'error'}); return; }
        st.gpos.push({name, links: ou ? [{ou, enabled: true}] : [], drives: [], rights: {}, audit: {s: false, f: false}, status: 'Enabled'});
        st.touched.add(norm(name)); closeDialog('gp-new'); st.sel = ou ? `link:${ou}:${name}` : 'gpo:' + name; mmc(win, cfg); evaluate(win);
      };
    }
    function linkExisting(win, ou) {
      const st = S(win); let pick = null;
      const dlg = dialog({id: 'gp-linkexist', title: 'Select GPO', owner: win, width: 380, html: `<div class="rt-pad"><p>Look in this domain: corp.local</p><p>Group Policy objects:</p><table class="rt-grid rt-pick">${st.gpos.map(g => `<tr data-rt-gpopick="${esc(g.name)}"><td><i class="rt-ic-gpo"></i>${esc(g.name)}</td></tr>`).join('')}</table></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      $$('[data-rt-gpopick]', dlg).forEach(r => r.onclick = () => { pick = r.dataset.rtGpopick; $$('[data-rt-gpopick]', dlg).forEach(x => x.classList.toggle('sel', x === r)); });
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-linkexist');
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => {
        const g = find(st, pick); if (!g) return;
        if (g.links.some(l => l.ou === ou)) { await msgbox('Group Policy Management', 'This GPO is already linked to this container.', {owner: dlg, icon: 'warn'}); return; }
        g.links.push({ou, enabled: true}); st.touched.add(norm(g.name)); closeDialog('gp-linkexist'); mmc(win, cfg); evaluate(win);
      };
    }
    function gpoProps(win, g) {
      const st = S(win), t = tasksOf('gpmc').find(x => !done(x.id) && ['sysadmin7fix2', 'asysadmin13repair0'].includes(x.id) && Object.values(x.expected).some(v => norm(v) === norm(g.name)));
      const anchor = t && t.fields.find(([k]) => norm(t.expected[k]) === norm(g.name))?.[0];
      const dlg = dialog({id: 'gp-props', title: `${g.name} Properties`, owner: win, width: 400, html: `<div class="rt-tabs"><button type="button" class="on" data-rt-tab="general">General</button><button type="button" data-rt-tab="links">Links</button><button type="button" data-rt-tab="sec">Security</button>${t ? '<button type="button" data-rt-tab="ticket">Ticket Action</button>' : ''}</div><div class="rt-tabpage" data-rt-page="general"><dl class="rt-kv"><dt>Domain:</dt><dd>corp.local</dd><dt>Owner:</dt><dd>Domain Admins (CORP\\Domain Admins)</dd><dt>GPO Status:</dt><dd>${esc(g.status)}</dd></dl></div><div class="rt-tabpage" data-rt-page="links"><p>${g.links.map(l => esc(l.ou)).join('<br>') || 'Not linked'}</p></div><div class="rt-tabpage" data-rt-page="sec"><p>Authenticated Users: Read, Apply group policy</p></div>${t ? ticketPage(t, [anchor]) : ''}<footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      tabs(dlg);
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-props');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { if (t) { st.ticket[t.id] = {...ticketValues(dlg), [anchor]: g.name}; evaluate(win); } closeDialog('gp-props'); };
    }
    /* Group Policy Management Editor */
    const EDITOR_NODES = [
      ['comp', 'Computer Configuration', 0], ['cpol', 'Policies', 1, 'comp'], ['cws', 'Windows Settings', 2, 'cpol'], ['csec', 'Security Settings', 3, 'cws'], ['clp', 'Local Policies', 4, 'csec'],
      ['ura', 'User Rights Assignment', 5, 'clp'], ['audit', 'Audit Policy', 5, 'clp'], ['secopt', 'Security Options', 5, 'clp'], ['pkp', 'Public Key Policies', 4, 'csec'],
      ['cprefs', 'Preferences', 1, 'comp'],
      ['user', 'User Configuration', 0], ['upol', 'Policies', 1, 'user'], ['uprefs', 'Preferences', 1, 'user'], ['uws', 'Windows Settings', 2, 'uprefs'], ['drives', 'Drive Maps', 3, 'uws']
    ];
    const RIGHTS = ['Access this computer from the network', 'Allow log on locally', 'Allow log on through Remote Desktop Services', 'Back up files and directories', 'Deny log on as a service', 'Log on as a batch job', 'Log on as a service', 'Shut down the system'];
    const AUDITS = ['Audit account logon events', 'Audit account management', 'Audit directory service access', 'Audit logon events', 'Audit object access', 'Audit policy change', 'Audit privilege use', 'Audit system events'];
    function editor(win, g) {
      const st = S(win); let node = 'comp';
      const dlg = dialog({id: 'gp-editor', title: 'Group Policy Management Editor', owner: win, width: 640, icon: 'gpmc', html: `<div class="rt-gpe"><div class="rt-mini-tree" data-rt-gpetree></div><div data-rt-gpepane class="rt-gpe-pane"></div></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        dlg.querySelector('[data-rt-gpetree]').innerHTML = `<b>${esc(g.name)} [DC01.CORP.LOCAL] Policy</b>` + EDITOR_NODES.map(([id, l, d]) => `<button type="button" data-rt-gpe="${id}" class="${node === id ? 'sel' : ''}" style="padding-left:${6 + d * 12}px"><i class="${['drives'].includes(id) ? 'rt-ic-drive' : ['ura', 'audit', 'secopt'].includes(id) ? 'rt-ic-opts' : 'rt-ad-container'}"></i>${esc(l)}</button>`).join('');
        $$('[data-rt-gpe]', dlg).forEach(b => b.onclick = () => { node = b.dataset.rtGpe; draw(); });
        const p = dlg.querySelector('[data-rt-gpepane]');
        if (node === 'ura') { p.innerHTML = `<table class="rt-grid"><tr><th>Policy</th><th>Policy Setting</th></tr>${RIGHTS.map(r => `<tr data-rt-right="${esc(r)}"><td><i class="rt-ic-opts"></i>${esc(r)}</td><td>${g.rights[r]?.length ? esc(g.rights[r].join(', ')) : 'Not Defined'}</td></tr>`).join('')}</table>`; $$('[data-rt-right]', p).forEach(r => r.ondblclick = () => rightDialog(win, g, r.dataset.rtRight, draw)); }
        else if (node === 'audit') { p.innerHTML = `<table class="rt-grid"><tr><th>Policy</th><th>Policy Setting</th></tr>${AUDITS.map(a => `<tr data-rt-audit="${esc(a)}"><td><i class="rt-ic-opts"></i>${esc(a)}</td><td>${a === 'Audit account management' && (g.audit.s || g.audit.f) ? [g.audit.s && 'Success', g.audit.f && 'Failure'].filter(Boolean).join(', ') : 'Not Defined'}</td></tr>`).join('')}</table>`; $$('[data-rt-audit]', p).forEach(r => r.ondblclick = () => auditDialog(win, g, r.dataset.rtAudit, draw)); }
        else if (node === 'drives') { p.innerHTML = `<table class="rt-grid" data-rt-drivelist><tr><th>Name</th><th>Order</th><th>Action</th><th>Path</th></tr>${g.drives.map((d, i) => `<tr><td><i class="rt-ic-drive"></i>${esc(d.letter)}</td><td>${i + 1}</td><td>${esc(d.action)}</td><td>${esc(d.path)}</td></tr>`).join('')}</table><p class="rt-note">${g.drives.length ? '' : 'There are no items to show in this view.'} Right-click in this pane and choose New ▸ Mapped Drive.</p>`; p.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY, [{cmd: 'new', label: 'New', sub: [{cmd: 'mapped', label: 'Mapped Drive'}]}, '-', {cmd: 'refresh', label: 'Refresh'}], cmd => { if (cmd === 'mapped') driveDialog(win, g, draw); else draw(); }); }; }
        else { p.oncontextmenu = null; p.innerHTML = `<p class="rt-note">Select an item in the tree to view its settings.</p>${EDITOR_NODES.filter(n => n[3] === node).map(n => `<p><i class="rt-ad-container"></i> ${esc(n[1])}</p>`).join('')}`; }
      };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('gp-editor');
      draw();
    }
    function rightDialog(win, g, right, redraw) {
      const st = S(win); let list = [...(g.rights[right] || [])], defined = list.length > 0, sel = null;
      const dlg = dialog({id: 'gp-right', title: `${right} Properties`, owner: $('.rt-dlg[data-rt-dlg="gp-editor"]'), width: 380, html: `<div class="rt-tabs"><button type="button" class="on">Security Policy Setting</button></div><div class="rt-tabpage"><p><b>${esc(right)}</b></p><label class="rt-check"><input type="checkbox" data-rt-field="definepol" ${defined ? 'checked' : ''}> Define these policy settings:</label><table class="rt-grid rt-pick" data-rt-rlist></table><div class="rt-inline-btns"><button type="button" data-rt-act="radd">Add User or Group...</button><button type="button" data-rt-act="rremove">Remove</button></div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      const draw = () => { dlg.querySelector('[data-rt-rlist]').innerHTML = list.map(a => `<tr data-rt-ra="${esc(a)}" class="${sel === a ? 'sel' : ''}"><td>${esc(a)}</td></tr>`).join(''); $$('[data-rt-ra]', dlg).forEach(r => r.onclick = () => { sel = r.dataset.rtRa; draw(); }); const on = dlg.querySelector('[data-rt-field=definepol]').checked; dlg.querySelector('[data-rt-act=radd]').disabled = !on; dlg.querySelector('[data-rt-act=rremove]').disabled = !on; };
      dlg.querySelector('[data-rt-field=definepol]').onchange = draw;
      dlg.querySelector('[data-rt-act=radd]').onclick = () => {
        const a = dialog({id: 'gp-adduser', title: 'Add User or Group', owner: dlg, width: 360, html: `<div class="rt-pad"><label class="rt-col">User and group names:<span class="rt-split"><input data-rt-field="rightuser"><button type="button" data-rt-act="browse">Browse...</button></span></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        a.querySelector('[data-rt-act=browse]').onclick = () => msgbox('Select Users, Service Accounts, or Groups', 'Type the account as DOMAIN\\name (for example corp\\svc-app).', {owner: a});
        a.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-adduser');
        a.querySelector('[data-rt-act=ok]').onclick = () => { const v = a.querySelector('input').value.trim(); if (v) { const n = /\\/.test(v) ? 'CORP\\' + v.split('\\').pop() : 'CORP\\' + v; if (!list.includes(n)) list.push(n); } closeDialog('gp-adduser'); draw(); };
      };
      dlg.querySelector('[data-rt-act=rremove]').onclick = () => { list = list.filter(x => x !== sel); sel = null; draw(); };
      const save = () => { g.rights[right] = dlg.querySelector('[data-rt-field=definepol]').checked ? [...list] : []; st.touched.add(norm(g.name)); st.lastRight = {gpo: g.name, right}; redraw(); evaluate(win); };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { save(); closeDialog('gp-right'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-right');
      draw();
    }
    function auditDialog(win, g, audit, redraw) {
      const st = S(win), mine = audit === 'Audit account management';
      const dlg = dialog({id: 'gp-audit', title: `${audit} Properties`, owner: $('.rt-dlg[data-rt-dlg="gp-editor"]'), width: 360, html: `<div class="rt-tabs"><button type="button" class="on">Security Policy Setting</button></div><div class="rt-tabpage"><p><b>${esc(audit)}</b></p><label class="rt-check"><input type="checkbox" data-rt-field="auddef" ${mine && (g.audit.s || g.audit.f) ? 'checked' : ''}> Define these policy settings</label><p>Audit these attempts:</p><label class="rt-check"><input type="checkbox" data-rt-field="auds" ${mine && g.audit.s ? 'checked' : ''}> Success</label><label class="rt-check"><input type="checkbox" data-rt-field="audf" ${mine && g.audit.f ? 'checked' : ''}> Failure</label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-audit');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => {
        const def = dlg.querySelector('[data-rt-field=auddef]').checked;
        if (mine) { g.audit = {s: def && dlg.querySelector('[data-rt-field=auds]').checked, f: def && dlg.querySelector('[data-rt-field=audf]').checked}; st.touched.add(norm(g.name)); }
        closeDialog('gp-audit'); redraw(); evaluate(win);
      };
    }
    function driveDialog(win, g, redraw) {
      const st = S(win);
      const dlg = dialog({id: 'gp-drive', title: 'New Drive Properties', owner: $('.rt-dlg[data-rt-dlg="gp-editor"]'), width: 400, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button">Common</button></div><div class="rt-tabpage"><label class="rt-row2"><span>Action:</span><select data-rt-field="dact"><option>Create</option><option>Replace</option><option selected>Update</option><option>Delete</option></select></label><label class="rt-row2"><span>Location:</span><input data-rt-field="dpath"></label><label class="rt-check"><input type="checkbox" checked> Reconnect:</label><label class="rt-row2"><span>Label as:</span><input></label><fieldset><legend>Drive Letter</legend><label class="rt-radio"><input type="radio" name="dl"> Use first available, starting at:</label><label class="rt-radio"><input type="radio" name="dl" checked> Use: <select data-rt-field="dletter">${'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => `<option>${c}</option>`).join('')}</select></label></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('gp-drive');
      const save = async () => {
        const path = dlg.querySelector('[data-rt-field=dpath]').value.trim();
        if (!/^\\\\[^\\]+\\.+/.test(path)) { await msgbox('Group Policy Preferences', 'Enter a UNC path such as \\\\server\\share.', {owner: dlg, icon: 'warn'}); return false; }
        g.drives.push({letter: dlg.querySelector('[data-rt-field=dletter]').value + ':', path, action: dlg.querySelector('[data-rt-field=dact]').value}); st.touched.add(norm(g.name)); redraw(); evaluate(win); return true;
      };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = async () => { if (await save()) closeDialog('gp-drive'); };
    }
    function values(t, st) {
      const ex = t.expected, tv = st.ticket[t.id];
      if (['sysadmin7fix2', 'asysadmin13repair0'].includes(t.id)) return tv || null;
      if (t.id === 's3gpo') { const g = st.gpos.find(x => x.drives.length && st.touched.has(norm(x.name))); if (!g) return null; const d = g.drives.slice(-1)[0]; return {name: g.name, drive: d.letter, path: d.path, link: g.links.find(l => l.enabled)?.ou || ''}; }
      if (t.id === 's5gpo') { const g = find(st, ex.gpo); if (!g || !st.touched.has(norm(g.name))) return null; return {gpo: g.name, link: g.links.some(l => l.enabled) ? 'Yes' : 'No'}; }
      if (t.id === 'sysidentity') { const r = st.lastRight; if (!r) return null; const g = find(st, r.gpo), acct = (g.rights[r.right] || []).find(a => !/^CORP\\(Administrators|Domain Admins)$/i.test(a)); return acct ? {account: 'corp\\' + acct.split('\\').pop(), right: r.right} : null; }
      if (t.id === 'sysadmin10fix2') { const g = st.gpos.find(x => (x.audit.s || x.audit.f) && st.touched.has(norm(x.name))); if (!g) return null; return {policy: g.name, link: g.links.find(l => l.enabled)?.ou || '', auditing: g.audit.s && g.audit.f ? 'Success and Failure' : g.audit.s ? 'Success' : 'Failure'}; }
      if (t.id === 'i3gpo') { const g = find(st, ex.name); if (!g || !st.touched.has(norm(g.name))) return null; return {name: g.name, ou: g.links.find(l => l.enabled)?.ou || ''}; }
      return null;
    }
    function evaluate(win) { const st = S(win); for (const t of tasksOf('gpmc')) attempt(win, t, values(t, st), st); }
    function plan(t) {
      const ex = t.expected, add = step(t, 'gpmc'), W = '.vm-window[data-app="gpmc"]', s = [];
      const edit = (ou, name) => [{op: 'rclick', sel: `${W} [data-rt-node="link:${ou}:${name}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="edit"]'}];
      if (t.id === 's3gpo') {
        s.push(add(`In the tree expand ${code('Forest: corp.local')} ▸ ${code('Domains')} ▸ ${code('corp.local')}. Right-click the ${code(ex.link)} OU and choose ${code('Create a GPO in this domain, and Link it here...')}. Name it ${code(ex.name)} and click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="ou:${ex.link}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="create"]'}, {op: 'fill', sel: '[data-rt-field="gponame"]', value: ex.name}, {op: 'click', sel: dlgSel('gp-new', '[data-rt-act="ok"]')}]));
        s.push(add(`Right-click the new link ${code(ex.name)} under ${code(ex.link)} and choose ${code('Edit...')}. In the editor open ${code('User Configuration')} ▸ ${code('Preferences')} ▸ ${code('Windows Settings')} ▸ ${code('Drive Maps')}.`, [...edit(ex.link, ex.name), {op: 'click', sel: '[data-rt-gpe="drives"]'}]));
        s.push(add(`Right-click the empty right pane and choose ${code('New')} ▸ ${code('Mapped Drive')}. Set ${code('Location')} to ${code(ex.path)}, select drive letter ${code(ex.drive.replace(':', ''))} under ${code('Use')}, and click ${code('OK')}. Close the editor.`, [{op: 'rclick', sel: '[data-rt-gpepane]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="new"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="mapped"]'}, {op: 'fill', sel: '[data-rt-field="dpath"]', value: ex.path}, {op: 'select', sel: '[data-rt-field="dletter"]', value: ex.drive.replace(':', '')}, {op: 'click', sel: dlgSel('gp-drive', '[data-rt-act="ok"]')}, {op: 'click', sel: dlgSel('gp-editor', '[data-rt-act="close"]')}]));
      } else if (t.id === 's5gpo') {
        s.push(add(`Expand the ${code('Workstations')} OU. Right-click the ${code(ex.gpo)} link — its icon is greyed because the link is disabled — and click ${code('Link Enabled')} so it shows a check mark.`, [{op: 'rclick', sel: `${W} [data-rt-node="link:Workstations:${ex.gpo}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="linkenabled"]'}]));
      } else if (t.id === 'sysidentity') {
        s.push(add(`Expand the ${code('Servers')} OU, right-click the ${code('Server Baseline')} link and choose ${code('Edit...')}. Open ${code('Computer Configuration')} ▸ ${code('Policies')} ▸ ${code('Windows Settings')} ▸ ${code('Security Settings')} ▸ ${code('Local Policies')} ▸ ${code('User Rights Assignment')}.`, [...edit('Servers', 'Server Baseline'), {op: 'click', sel: '[data-rt-gpe="ura"]'}]));
        s.push(add(`Double-click ${code(ex.right)}. Check ${code('Define these policy settings')}, click ${code('Add User or Group...')}, type ${code(ex.account)} and click ${code('OK')} twice. Close the editor. Do not add the account to Domain Admins.`, [{op: 'dblclick', sel: `[data-rt-right="${ex.right}"]`}, {op: 'check', sel: '[data-rt-field="definepol"]'}, {op: 'click', sel: '[data-rt-act="radd"]'}, {op: 'fill', sel: '[data-rt-field="rightuser"]', value: ex.account}, {op: 'click', sel: dlgSel('gp-adduser', '[data-rt-act="ok"]')}, {op: 'click', sel: dlgSel('gp-right', '[data-rt-act="ok"]')}, {op: 'click', sel: dlgSel('gp-editor', '[data-rt-act="close"]')}]));
      } else if (t.id === 'sysadmin10fix2') {
        s.push(add(`Right-click the ${code(ex.link)} OU and choose ${code('Create a GPO in this domain, and Link it here...')}. Name it ${code(ex.policy)} and click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="ou:${ex.link}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="create"]'}, {op: 'fill', sel: '[data-rt-field="gponame"]', value: ex.policy}, {op: 'click', sel: dlgSel('gp-new', '[data-rt-act="ok"]')}]));
        s.push(add(`Right-click the new link and choose ${code('Edit...')}. Open ${code('Computer Configuration')} ▸ … ▸ ${code('Local Policies')} ▸ ${code('Audit Policy')} and double-click ${code('Audit account management')}. Check ${code('Define these policy settings')}, ${code('Success')} and ${code('Failure')}, click ${code('OK')}, then close the editor.`, [...edit(ex.link, ex.policy), {op: 'click', sel: '[data-rt-gpe="audit"]'}, {op: 'dblclick', sel: '[data-rt-audit="Audit account management"]'}, {op: 'check', sel: '[data-rt-field="auddef"]'}, {op: 'check', sel: '[data-rt-field="auds"]'}, {op: 'check', sel: '[data-rt-field="audf"]'}, {op: 'click', sel: dlgSel('gp-audit', '[data-rt-act="ok"]')}, {op: 'click', sel: dlgSel('gp-editor', '[data-rt-act="close"]')}]));
      } else if (t.id === 'i3gpo') {
        s.push(add(`Right-click the ${code(ex.ou)} OU and choose ${code('Link an Existing GPO...')}. Select ${code(ex.name)} and click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="ou:${ex.ou}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="linkexist"]'}, {op: 'click', sel: `[data-rt-gpopick="${ex.name}"]`}, {op: 'click', sel: dlgSel('gp-linkexist', '[data-rt-act="ok"]')}]));
      } else {
        const anchor = t.fields.find(([k]) => ['ring', 'policy'].includes(k))[0], name = ex[anchor], rest = t.fields.filter(([k]) => k !== anchor);
        s.push(add(`Expand ${code('Group Policy Objects')}, right-click ${code(name)} and choose ${code('Properties')}. Open the ${code('Ticket Action')} tab and set:<ul>${rest.map(([k, l]) => `<li>${esc(l)}: ${code(ex[k])}</li>`).join('')}</ul>Click ${code('OK')}.`, [{op: 'rclick', sel: `${W} [data-rt-node="gpo:${name}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: dlgSel('gp-props', '[data-rt-tab="ticket"]')}, ...rest.map(([k]) => ({op: 'fill', sel: `[data-rt-tf="${k}"]`, value: ex[k]})), {op: 'click', sel: dlgSel('gp-props', '[data-rt-act="ok"]')}]));
      }
      return s;
    }
    return {render: win => mmc(win, cfg), plan};
  })());
})();
