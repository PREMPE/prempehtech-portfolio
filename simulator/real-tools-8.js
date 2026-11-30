/* Real-tool workflows, round 8: a unified Microsoft Defender (XDR + Sentinel) security portal.
   Both the "siem" and "endpoint" apps open the same portal, the way a real SOC uses security.microsoft.com:
   incidents queue, alerts, advanced hunting (KQL), device inventory and device pages with response actions,
   identities, indicators, endpoint policies and update channels. Tickets are scored from what the learner
   actually does in the portal (which device they isolated, what they classified, what they linked). */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui) return;
  const {esc, code, $$, norm, commit, done} = R.ui;
  const lab = () => window.PrempehDesktopLab, rt = () => lab().getRuntime();
  const APPS = ['siem', 'endpoint'];
  // A real SOC investigates and preserves evidence in the SIEM, not in a server's local Event Viewer.
  for (let n = 6; n <= 15; n++) {
    const sc = lab().getScenario?.('cyber', n); if (!sc) continue;
    let moved = false;
    sc.tasks.forEach(t => { if (t.app === 'event') { t.app = 'siem'; moved = true; } });
    if (moved) sc.apps = [...new Set(sc.apps.map(a => a === 'event' ? 'siem' : a).concat(sc.tasks.map(t => t.app)))];
  }
  const strip = s => String(s).replace(/<[^>]+>/g, '');
  const tasks = () => (rt().current?.data?.tasks || []).filter(t => APPS.includes(t.app) && t.type !== 'command');

  /* ------------------------------------------------------------ shared portal state (one tenant) */
  let G = null, GL = null;
  const fresh = () => ({summaries: {}, exports: {}, iso: {}, lastIso: '', pkg: [], air: [], tags: {}, compromised: [], signout: [], indicators: [], alerts: {}, incidents: {}, openedInc: '', queries: [], linked: [], broad: 'Active', pol: null, actions: []});
  const S = () => { const l = rt().current; if (GL !== l || !G) { GL = l; G = fresh(); } return G; };
  R.stateHook('defender', {capture: () => GL === rt().current ? JSON.parse(JSON.stringify(G)) : null, restore: v => { if (v) { GL = rt().current; G = Object.assign(fresh(), v); } }});

  /* ------------------------------------------------------------ tenant data derived from the lab */
  const HOSTKEYS = ['host', 'device', 'group'];
  function data() {
    const ts = tasks(), ex = ts.map(t => t.expected), cur = rt().current;
    const hosts = [...new Set(ex.flatMap(e => [...HOSTKEYS.map(k => e[k]), ...[e.action, e.status].flatMap(v => String(v || '').match(/\b[A-Z]{2,}-[A-Z]*\d+\b/g) || [])]).filter(h => h && /^[A-Z][A-Za-z0-9-]+$/.test(h)))];
    const decoys = ['FIN-PC02', 'HR-LT11'];
    if (ex.some(e => e.dbAction)) decoys.unshift('DB-21');
    if (ex.some(e => e.scanner)) decoys.unshift('SCAN-01');
    const users = [...new Set(ex.map(e => e.identity).filter(Boolean).concat(['jmensah', 'kboateng', 'svc-backup']))];
    const caseId = ex.map(e => e.case).find(c => c && /^[A-Z]+-\d+$/.test(c)) || `INC-${2000 + ((cur?.id | 0) % 900)}`;
    const evidence = ts.flatMap(t => t.evidence || []).map(r => r.map(strip));
    const alerts = hosts.map((h, i) => ({id: 'a' + i, host: h, title: alertTitle(h, ts), sev: 'High'}));
    if (ex.some(e => e.scanner)) alerts.push({id: 'scan', host: 'SCAN-01', title: 'Network port sweep from SCAN-01', sev: 'Medium'});
    const incidents = [{id: caseId, title: cur?.data?.title || 'Multi-stage incident', sev: 'High', main: true}, {id: 'INC-1988', title: 'Unfamiliar sign-in properties involving one user', sev: 'Low'}, {id: 'INC-1991', title: 'Suspicious sign-in on HR-LT11', sev: 'Informational'}];
    return {hosts, devices: [...hosts, ...decoys], users, incidents, alerts, evidence, caseId, needs: k => ex.some(e => k in e)};
  }
  function alertTitle(h, ts) {
    if (/canary/i.test(h)) return `Unexpected agent update behaviour on device group ${h}`;
    const t = ts.find(x => HOSTKEYS.some(k => x.expected[k] === h));
    if (t?.expected.classification) return `Suspicious PowerShell launched from Outlook on ${h}`;
    if (/LAP|CLIENT/.test(h)) return `Suspicious activity on ${h}`;
    return `Multi-stage attack activity involving ${h}`;
  }

  /* ------------------------------------------------------------ scoring: derive ticket values from portal state */
  const isoVal = (t, k, h) => { const g = S(); const type = g.iso[h]; return !type ? null : type === 'Full' ? t.expected[k] : 'Selective isolation (Outlook and Teams allowed)'; };
  const isoHost = t => { const g = S(), h = HOSTKEYS.map(k => t.expected[k]).find(Boolean); return g.iso[h] ? h : g.lastIso; };
  const DERIVE = {
    irdiagnose: t => { const g = S(), a = g.alerts.scan; if (!g.compromised.length || !g.air.length || !a?.cls) return null; return {identity: g.compromised.at(-1), host: g.air.at(-1), scanner: a.cls === 'Informational, expected activity' && a.det === 'Security testing' ? 'Approved scanner; retain evidence' : a.cls === 'False positive' ? 'False positive; suppress alerts' : 'True positive; block scanner'}; },
    irisolate: t => { const h = isoHost(t); return h && {host: h, mode: isoVal(t, 'mode', h)}; },
    cyber8fix1: t => { const h = isoHost(t), b = S().indicators.find(i => i.type === 'url' && i.action === 'Block'); return h && b && {host: h, mode: isoVal(t, 'mode', h), blockedShare: b.value}; },
    acyber11repair1: t => { const g = S(), h = isoHost(t), db = g.iso['DB-21'] ? 'Isolate DB-21' : (g.tags['DB-21'] || []).some(x => /monitor/i.test(x)) ? 'Monitor DB-21' : null; return h && db && {host: h, network: isoVal(t, 'network', h), dbAction: db}; },
    acyber12repair1: t => { const h = isoHost(t); return h && {group: h, response: isoVal(t, 'response', h), broadRollout: S().broad}; },
    acyber14repair3: t => { const h = isoHost(t); return h && S().pkg.includes(h) && {host: h, response: isoVal(t, 'response', h), evidence: 'Preserved'}; },
    i2alert: t => { const g = S(), h = isoHost(t), a = Object.values(g.alerts).find(x => x.host === 'BR-PC07' && x.cls); if (!h || !a) return null; return {classification: {'True positive': 'Suspicious', 'False positive': 'Benign', 'Informational, expected activity': 'Informational'}[a.cls], action: 'Isolate ' + h, evidence: g.pkg.includes(h) ? 'Preserve telemetry' : 'Not preserved'}; },
    i2handover: t => { const g = S(), inc = g.incidents[data().caseId]; if (inc?.status !== 'Resolved') return null; return {status: g.iso['BR-PC07'] ? 'Branch ready; BR-PC07 remains isolated' : 'Branch ready; BR-PC07 released from isolation'}; },
    i4soc: t => { const g = S(), b = g.indicators.find(i => i.type === 'ip'); if (!b) return null; return {source: b.value, action: b.action === 'Block' ? (g.linked.length ? 'Block source and preserve evidence' : 'Block source') : b.action}; },
    i5soc: t => { const g = S(); if (!g.iso['APP-05'] || !g.linked.length || !g.queries.includes('IdentityLogonEvents')) return null; return {host: 'APP-05', action: 'Isolate APP-05, preserve logs, investigate credential use'}; },
    integrated8fix1: t => { const p = S().pol; if (!p) return null; return {device: p.devices.includes(t.expected.device) ? t.expected.device : p.devices[0] || '', compliance: p.comp ? 'Compliant' : 'Not required', policy: p.name, mfa: p.mfa ? 'Required' : 'Not required'}; },
    integrated10fix0: t => { const g = S(), h = isoHost(t); return h && g.pkg.includes(h) && {case: g.openedInc, host: h, response: isoVal(t, 'response', h), evidence: 'Endpoint and identity logs preserved'}; },
    aintegrated14repair0: t => { const g = S(), h = isoHost(t), c = g.indicators.find(i => i.type === 'cert'); return h && c && {device: h, certificate: c.action === 'Block and remediate' && c.value.includes(h) ? 'Revoked' : 'Allowed', network: isoVal(t, 'network', h)}; }
  };
  const SUMKEYS = ['cause', 'finding', 'fault'];
  const isSummary = t => !DERIVE[t.id] && t.fields.some(([k]) => SUMKEYS.includes(k));
  const isExport = t => !DERIVE[t.id] && !isSummary(t) && t.fields.some(([k]) => k === 'case');
  const choicesFor = (t, k) => { const f = t.fields.find(x => x[0] === k); return f?.[2] === 'select' ? f[3] : (R.choices ? R.choices(k, t.expected[k]) : [t.expected[k]]); };
  const generic = t => { const g = S(); if (isSummary(t)) return g.summaries?.[t.id] || null; if (isExport(t)) return g.exports?.[t.id] || null; return null; };
  function commitX(t, values) {
    if (!document.querySelector(`#vmDesktop .vm-window[data-app="${t.app}"]`)) { lab().openApp(t.app); document.querySelector(`#vmDesktop .vm-window[data-app="${t.app}"] .vm-min`)?.click(); }
    commit(t, values); return done(t.id);
  }
  function evaluate() {
    const out = [];
    for (const t of tasks()) {
      if (done(t.id) || (!DERIVE[t.id] && !isSummary(t) && !isExport(t))) continue;
      const v = (DERIVE[t.id] || generic)(t); if (!v) continue;
      if (t.fields.every(([k]) => norm(v[k]) === norm(t.expected[k])) && commitX(t, v)) out.push(t.title);
    }
    return out;
  }

  /* ------------------------------------------------------------ rendering */
  const W = win => win._rtDx ||= {page: win.dataset.app === 'siem' ? 'incidents' : 'home', tab: 'story', itab: 'ip', panel: null, kql: 'DeviceProcessEvents\n| where Timestamp > ago(7d)\n| take 100', result: null, toast: null};
  const NAV = [['home', 'Home'], ['#', 'Investigation & response'], ['incidents', 'Incidents & alerts ▸ Incidents'], ['alerts', 'Incidents & alerts ▸ Alerts'], ['hunting', 'Hunting ▸ Advanced hunting'], ['action', 'Actions & submissions ▸ Action center'], ['#', 'Microsoft Sentinel (SIEM)'], ['logs', 'Logs'], ['connectors', 'Data connectors'], ['analytics', 'Analytics rules'], ['#', 'Assets'], ['devices', 'Devices'], ['identities', 'Identities'], ['#', 'Endpoints'], ['policies', 'Configuration management'], ['channels', 'Update channels'], ['#', 'System'], ['indicators', 'Settings ▸ Endpoints ▸ Indicators']];
  const TABLES = ['CommonSecurityLog', 'DnsEvents', 'AuditLogs', 'DeviceProcessEvents', 'DeviceNetworkEvents', 'DeviceFileEvents', 'DeviceLogonEvents', 'IdentityLogonEvents', 'EmailEvents', 'AlertInfo', 'SecurityEvent', 'SigninLogs'];
  const CLS = ['', 'True positive', 'Informational, expected activity', 'False positive'];
  const DET = ['', 'Multistage attack', 'Malicious user activity', 'Compromised account', 'Malware', 'Phishing', 'Unwanted software', 'Security testing', 'Confirmed activity', 'Line-of-business application', 'Not malicious', 'Not enough data to validate', 'Other'];
  const opt = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  function renderAll() { $$('#vmDesktop .vm-window').filter(w => APPS.includes(w.dataset.app)).forEach(render); }
  function render(win) {
    const body = win.querySelector('.vm-app-body'); if (!body) return;
    let root = body.querySelector(':scope > .rt-root');
    if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-browser rt-dx'; body.prepend(root); }
    const w = W(win), d = data(), pageKey = w.page.split(':')[0];
    const title = {home: 'Home', incidents: 'Incidents', alerts: 'Alerts', hunting: 'Advanced hunting', logs: 'Logs', connectors: 'Data connectors', analytics: 'Analytics rules', action: 'Action center', devices: 'Device inventory', identities: 'Identities', policies: 'Endpoint security policies', channels: 'Update channels', indicators: 'Indicators', device: w.page.slice(7), user: w.page.slice(5), inc: 'Incident', alert: 'Alert'}[pageKey];
    root.innerHTML = `<div class="rt-chrome"><div class="rt-chrome-tab"><i></i>${esc(title)} - Microsoft Defender</div><div class="rt-chrome-bar"><span class="rt-lock"></span><span class="rt-url">https://security.microsoft.com/${esc(w.page.replace(':', '/').toLowerCase())}</span></div></div>
      <div class="dx-top"><span class="dx-waffle">⠿</span><b>Microsoft Defender</b><input placeholder="Search" aria-label="Search"><span class="dx-sp"></span><span title="Help">?</span><span title="Settings">⚙</span><span class="dx-me">ST</span></div>
      <div class="dx-body"><nav class="dx-nav">${NAV.map(([id, l]) => id === '#' ? `<h5>${esc(l)}</h5>` : `<button type="button" data-dx-go="${id}" class="${pageKey === id || (pageKey === 'device' && id === 'devices') || (pageKey === 'user' && id === 'identities') || (pageKey === 'inc' && id === 'incidents') || (pageKey === 'alert' && id === 'alerts') ? 'on' : ''}">${esc(l)}</button>`).join('')}</nav>
      <main class="dx-main">${w.toast ? `<div class="dx-toast ${w.toast.ok ? 'ok' : ''}">${esc(w.toast.text)}<button type="button" data-dx-dismiss aria-label="Dismiss">×</button></div>` : ''}${page(w, d)}</main>${w.panel ? panel(w, d) : ''}</div>`;
    wire(win, root, w, d);
  }
  const head = (h, sub = '') => `<h1 class="dx-h1">${esc(h)}</h1>${sub ? `<p class="dx-sub">${sub}</p>` : ''}`;
  function page(w, d) {
    const g = S(), [k, arg] = [w.page.split(':')[0], w.page.split(':').slice(1).join(':')];
    if (k === 'home') return head('Home') + `<div class="dx-cards"><button type="button" class="dx-card" data-dx-go="incidents"><b>${d.incidents.filter(i => g.incidents[i.id]?.status !== 'Resolved').length}</b><span>Active incidents</span></button><button type="button" class="dx-card" data-dx-go="devices"><b>${d.hosts.length}</b><span>Devices at high risk</span></button><button type="button" class="dx-card" data-dx-go="identities"><b>${d.needs('identity') ? 1 : 0}</b><span>Users at risk</span></button><button type="button" class="dx-card" data-dx-go="hunting"><b>KQL</b><span>Advanced hunting</span></button></div><p class="dx-sub">Start with the incident queue, open the incident, review its assets and evidence, then take response actions from the device or user page.</p>`;
    if (k === 'incidents') return head('Incidents', 'Most recent incidents and alerts. Click an incident name to investigate.') + table(['Incident name', 'Incident ID', 'Severity', 'Status', 'Assigned to'], d.incidents.map(i => [`<button type="button" class="dx-link" data-dx-go="inc:${i.id}">${esc(i.title)}</button>`, i.id, sev(i.sev), g.incidents[i.id]?.status || 'Active', g.incidents[i.id]?.status ? 'You' : 'Unassigned']));
    if (k === 'inc') {
      const i = d.incidents.find(x => x.id === arg) || d.incidents[0], s = g.incidents[i.id] || {};
      const tabs = [['story', 'Attack story'], ['alerts', 'Alerts'], ['assets', 'Assets'], ['evidence', 'Evidence and Response']];
      let inner = '';
      if (w.tab === 'story') inner = `<div class="dx-story">${i.main ? d.alerts.map(a => `<div class="dx-node"><b>${esc(a.title)}</b><span>${esc(a.host)}</span></div>`).join('<i class="dx-arrow">→</i>') : '<p>One informational alert. No related activity.</p>'}</div>`;
      if (w.tab === 'alerts') inner = table(['Alert', 'Severity', 'Device', 'Status'], (i.main ? d.alerts : []).map(a => [`<button type="button" class="dx-link" data-dx-go="alert:${a.id}">${esc(a.title)}</button>`, sev(a.sev), a.host, g.alerts[a.id]?.status || 'New']));
      if (w.tab === 'assets') inner = `<h3>Devices</h3>${table(['Device', 'Risk level', 'Isolation'], (i.main ? d.devices : ['HR-LT11']).map(h => [`<button type="button" class="dx-link" data-dx-go="device:${h}">${esc(h)}</button>`, d.hosts.includes(h) ? 'High' : 'Low', g.iso[h] ? 'Isolated' : 'Not isolated']))}<h3>Users</h3>${table(['User', 'Investigation priority'], d.users.slice(0, i.main ? 9 : 1).map(u => [`<button type="button" class="dx-link" data-dx-go="user:${u}">${esc(u)}</button>`, d.users.indexOf(u) === 0 && d.needs('identity') ? 'High' : 'Low']))}`;
      if (w.tab === 'evidence') inner = d.evidence.length && i.main ? table(['Evidence', 'Detail', 'Detail', 'Verdict'], d.evidence.map(r => r.slice(0, 4))) : '<p>No evidence entities.</p>';
      return `${head(i.title, `${esc(i.id)} · ${sev(i.sev)} · Status: ${esc(s.status || 'Active')}${s.cls ? ' · ' + esc(s.cls) : ''}`)}<div class="dx-bar"><button type="button" data-dx-act="manage">✎ Manage incident</button><button type="button" data-dx-act="comment">💬 Comments and history</button>${i.main && tasks().some(isExport) ? '<button type="button" data-dx-act="export">⤓ Export evidence package</button>' : ''}<button type="button" data-dx-go="hunting">Hunt</button></div><div class="dx-tabs">${tabs.map(([id, l]) => `<button type="button" data-dx-tab="${id}" class="${w.tab === id ? 'on' : ''}">${l}</button>`).join('')}</div>${inner}`;
    }
    if (k === 'alerts') return head('Alerts') + table(['Alert name', 'Severity', 'Device', 'Status', 'Classification'], d.alerts.map(a => [`<button type="button" class="dx-link" data-dx-go="alert:${a.id}">${esc(a.title)}</button>`, sev(a.sev), a.host, g.alerts[a.id]?.status || 'New', g.alerts[a.id]?.cls || 'Not set']));
    if (k === 'alert') { const a = d.alerts.find(x => x.id === arg) || d.alerts[0]; if (!a) return head('Alert'); const s = g.alerts[a.id] || {}; return `${head(a.title, `${sev(a.sev)} · Status: ${esc(s.status || 'New')} · Classification: ${esc(s.cls || 'Not set')}`)}<div class="dx-bar"><button type="button" data-dx-act="managealert" data-dx-arg="${a.id}">✎ Manage alert</button><button type="button" data-dx-go="device:${a.host}">Open device page</button></div><h3>Alert story</h3><div class="dx-proc">${a.id === 'scan' ? 'nmap.exe -sS 10.20.0.0/16 (SCAN-01, scheduled weekly by Security Engineering, ticket SEC-118)' : `outlook.exe ▸ powershell.exe -enc JABzAD0ATgBlAHcALQBPAGIA… on ${esc(a.host)}`}</div>`; }
    if (k === 'connectors') return head('Data connectors', 'Sources streaming into the Microsoft Sentinel workspace (law-corp-soc).') + table(['Connector', 'Status', 'Data types', 'Last log received'], [['Windows Security Events via AMA', 'Connected', 'SecurityEvent', '1 minute ago'], ['Microsoft Entra ID', 'Connected', 'SigninLogs, AuditLogs', '2 minutes ago'], ['Microsoft Defender XDR', 'Connected', 'DeviceProcessEvents, DeviceNetworkEvents, AlertInfo', 'Just now'], ['Common Event Format (proxy, firewall)', 'Connected', 'CommonSecurityLog', '3 minutes ago'], ['DNS via AMA', 'Connected', 'DnsEvents', '1 minute ago']]);
    if (k === 'analytics') return head('Analytics rules', 'Scheduled KQL rules that create the alerts and incidents in your queue.') + table(['Rule name', 'Severity', 'Type', 'Status'], [['Impossible travel followed by MFA push flood', 'High', 'Scheduled', 'Enabled'], ['Encoded PowerShell launched by Office app', 'High', 'Scheduled', 'Enabled'], ['Mass file rename on file share', 'High', 'NRT', 'Enabled'], ['Long DNS labels to rare domain', 'Medium', 'Scheduled', 'Enabled'], ['New privileged role assignment', 'High', 'Scheduled', 'Enabled']]);
    if (k === 'hunting' || k === 'logs') {
      const r = w.result;
      return head(k === 'logs' ? 'Logs' : 'Advanced hunting', k === 'logs' ? 'Microsoft Sentinel workspace law-corp-soc · Kusto Query Language (KQL)' : 'Query the raw telemetry with Kusto Query Language (KQL).') + `<div class="dx-hunt"><aside><h5>Schema</h5>${TABLES.map(x => `<button type="button" data-dx-tbl="${x}">${x}</button>`).join('')}</aside><div><textarea data-dx-kql spellcheck="false" aria-label="Query">${esc(w.kql)}</textarea><div class="dx-bar"><button type="button" class="dx-primary" data-dx-run>▷ Run query</button><button type="button" data-dx-act="link" ${r?.rows ? '' : 'disabled'}>Link to incident</button><span class="dx-sp"></span><span>Time range: Last 7 days</span></div>${r ? r.error ? `<div class="dx-err">${esc(r.error)}</div>` : `<p class="dx-sub">${r.rows.length} items · ${esc(r.table)}</p>${table(['Timestamp', 'Event', 'Detail', 'Detail', 'Result'], r.rows.map((x, n) => [`2026-11-${String(29 - (n % 3)).padStart(2, '0')} 0${n % 9}:1${n % 6}`, ...x.slice(0, 4)]))}` : ''}</div></div>`;
    }
    if (k === 'action') return head('Action center', 'Pending and completed response actions.') + table(['Action', 'Entity', 'Status', 'Comment'], g.actions.slice().reverse().map(a => [a.action, a.entity, 'Completed', a.comment || '']));
    if (k === 'devices') return head('Device inventory') + `<div class="dx-bar"><input placeholder="Search device name" aria-label="Search devices" data-dx-filter><button type="button">Export</button></div>` + table(['Device name', 'Domain', 'Risk level', 'Exposure level', 'OS platform', 'Tags'], d.devices.map(h => [`<button type="button" class="dx-link" data-dx-go="device:${h}">${esc(h)}</button>`, 'corp.local', d.hosts.includes(h) ? 'High' : 'Low', d.hosts.includes(h) ? 'Medium' : 'Low', /canary/i.test(h) ? 'Device group (3 devices)' : /SRV|APP|DB|FILE/.test(h) ? 'Windows Server 2019' : 'Windows 10', (g.tags[h] || []).join(', ') + (g.iso[h] ? (g.tags[h]?.length ? ', ' : '') + 'Isolated' : '')]));
    if (k === 'device') {
      const h = arg, iso = g.iso[h];
      const acts = [['tags', 'Manage tags'], [iso ? 'release' : 'isolate', iso ? 'Release from isolation' : 'Isolate device'], ['restrict', 'Restrict app execution'], ['scan', 'Run antivirus scan'], ['package', 'Collect investigation package'], ['live', 'Initiate Live Response session'], ['air', 'Initiate automated investigation']];
      const tl = d.evidence.filter(r => r.join(' ').includes(h)); const rows = (tl.length ? tl : d.evidence.slice(0, 4));
      return `${head(h, `Risk level: ${d.hosts.includes(h) ? '<b class="dx-high">High</b>' : 'Low'} · Exposure: Medium · ${iso ? '<b class="dx-high">Isolated (' + esc(iso) + ')</b>' : 'Not isolated'}${g.tags[h]?.length ? ' · Tags: ' + esc(g.tags[h].join(', ')) : ''}`)}<div class="dx-bar">${acts.map(([c, l]) => `<button type="button" data-dx-act="${c}" data-dx-arg="${esc(h)}">${l}</button>`).join('')}</div><div class="dx-tabs"><button type="button" class="on">Timeline</button><button type="button">Overview</button><button type="button">Alerts</button><button type="button">Security recommendations</button></div>${table(['Event time', 'Event', 'Detail', 'Detail'], rows.map((r, n) => [`11/29/2026 0${n}:4${n} AM`, ...r.slice(0, 3)]))}`;
    }
    if (k === 'identities') return head('Identities') + table(['User', 'Domain', 'Investigation priority', 'Status'], d.users.map((u, n) => [`<button type="button" class="dx-link" data-dx-go="user:${u}">${esc(u)}</button>`, 'corp.local', n === 0 && d.needs('identity') ? 'High' : 'Low', g.compromised.includes(u) ? 'Compromised' : 'Active']));
    if (k === 'user') return `${head(arg, `corp.local · ${g.compromised.includes(arg) ? '<b class="dx-high">Marked as compromised</b>' : 'Active'}${g.signout.includes(arg) ? ' · Sessions revoked' : ''}`)}<div class="dx-bar"><button type="button" data-dx-act="compromised" data-dx-arg="${esc(arg)}">Mark as compromised</button><button type="button" data-dx-act="signout" data-dx-arg="${esc(arg)}">Require user to sign in again</button><button type="button" data-dx-act="suspend" data-dx-arg="${esc(arg)}">Suspend user in Microsoft Entra ID</button></div>${table(['Time', 'Activity', 'Device', 'Result'], [['11/29 08:12', 'Interactive sign-in', d.hosts[0] || 'FIN-PC02', 'Success'], ['11/29 08:15', 'Token refresh from new IP', '—', 'Success'], ['11/28 17:02', 'Interactive sign-in', 'FIN-PC02', 'Success']])}`;
    if (k === 'indicators') { const tabs = [['file', 'File hashes'], ['ip', 'IP addresses'], ['url', 'URLs/Domains'], ['cert', 'Certificates']]; return head('Indicators') + `<div class="dx-tabs">${tabs.map(([id, l]) => `<button type="button" data-dx-itab="${id}" class="${w.itab === id ? 'on' : ''}">${l}</button>`).join('')}</div><div class="dx-bar"><button type="button" class="dx-primary" data-dx-act="addind">+ Add item</button></div>` + table(['Indicator', 'Action', 'Title', 'Scope'], g.indicators.filter(i => i.type === w.itab).map(i => [i.value, i.action, i.title, 'All devices'])); }
    if (k === 'policies') return head('Endpoint security policies') + table(['Policy name', 'Policy type', 'Assigned', 'Last modified'], [['Analytics-Remote', 'Conditional access device requirements', S().pol?.name === 'Analytics-Remote' ? 'Yes' : 'No'], ['Finance-Laptops', 'Antivirus', 'Yes'], ['Default Device Policy', 'Firewall', 'Yes']].map(([n, ty, a]) => [`<button type="button" class="dx-link" data-dx-pol="${n}">${n}</button>`, ty, a, '11/20/2026']));
    if (k === 'channels') return head('Update channels', 'Gradual rollout of the security agent across device rings.') + `<table class="dx-table"><tr><th>Ring</th><th>Devices</th><th>Channel</th><th>Rollout</th></tr><tr><td>Canary</td><td>Agent-Canary (3)</td><td>Beta</td><td>${S().iso['Agent-Canary'] ? 'Isolated' : 'Active'}</td></tr><tr><td>Broad</td><td>All other devices (1,842)</td><td>Current</td><td><select data-dx-f="broad" aria-label="Broad rollout">${opt(['Active', 'Paused'], S().broad)}</select></td></tr></table><div class="dx-bar"><button type="button" class="dx-primary" data-dx-save-ch>Save</button></div>`;
    return '';
  }
  const sev = s => `<span class="dx-sev dx-sev-${s.toLowerCase()}">${s}</span>`;
  const table = (cols, rows) => `<table class="dx-table"><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${/^<(button|span|b)/.test(String(c)) ? c : esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="dx-empty">No items to show</td></tr>`}</table>`;
  function panel(w, d) {
    const p = w.panel, g = S(), F = (l, h) => `<label class="dx-fld"><span>${l}</span>${h}</label>`, cm = (req = true) => F(`Comment${req ? ' *' : ''}`, `<textarea data-dx-f="comment" rows="3"></textarea>`);
    let h = '';
    if (p.kind === 'isolate') h = `<h2>Isolate device</h2><p>${esc(p.arg)} will be disconnected from the network. It stays connected to the Microsoft Defender service so you can keep investigating.</p>${F('Isolation type', `<label class="dx-radio"><input type="radio" name="isotype" data-dx-f="isotype" value="Full" checked> Full isolation</label><label class="dx-radio"><input type="radio" name="isotype" data-dx-f="isotype" value="Selective"> Selective (allow Outlook, Teams and Skype)</label>`)}${cm()}`;
    if (p.kind === 'release') h = `<h2>Release from isolation</h2><p>${esc(p.arg)} will be reconnected to the network.</p>${cm()}`;
    if (p.kind === 'package') h = `<h2>Collect investigation package</h2><p>Collects forensic data (autoruns, processes, network connections, event logs) from ${esc(p.arg)}.</p>${cm()}`;
    if (['restrict', 'scan', 'live', 'air'].includes(p.kind)) h = `<h2>${{restrict: 'Restrict app execution', scan: 'Run antivirus scan', live: 'Initiate Live Response session', air: 'Initiate automated investigation'}[p.kind]}</h2><p>Device: ${esc(p.arg)}</p>${p.kind === 'scan' ? F('Scan type', `<select data-dx-f="scantype">${opt(['Quick scan', 'Full scan'], 'Quick scan')}</select>`) : ''}${cm(p.kind !== 'air')}`;
    if (p.kind === 'tags') h = `<h2>Manage tags</h2><p>${esc(p.arg)}</p>${F('Tag', `<input data-dx-f="tag" placeholder="Type a tag and press Add">`)}<button type="button" data-dx-addtag>Add</button><div class="dx-chips">${(g.tags[p.arg] || []).map(t => `<span>${esc(t)} <button type="button" data-dx-rmtag="${esc(t)}" aria-label="Remove ${esc(t)}">×</button></span>`).join('')}</div>`;
    if (['compromised', 'signout', 'suspend'].includes(p.kind)) h = `<h2>${{compromised: 'Mark as compromised', signout: 'Require user to sign in again', suspend: 'Suspend user'}[p.kind]}</h2><p>User: ${esc(p.arg)}</p>${cm(false)}`;
    if (p.kind === 'manage') { const s = g.incidents[p.arg] || {}; h = `<h2>Manage incident</h2>${F('Incident name', `<input value="${esc(d.incidents.find(i => i.id === p.arg)?.title || '')}" readonly>`)}${F('Assign to', `<input value="ST (you)" readonly>`)}${F('Status', `<select data-dx-f="status">${opt(['Active', 'In progress', 'Resolved'], s.status || 'Active')}</select>`)}${F('Classification', `<select data-dx-f="cls">${opt(CLS, s.cls || '')}</select>`)}${F('Determination', `<select data-dx-f="det">${opt(DET, s.det || '')}</select>`)}${d.incidents.find(i => i.id === p.arg)?.main ? tasks().filter(isSummary).map(t => t.fields.filter(([k]) => SUMKEYS.includes(k)).map(([k]) => F(`Root cause: ${esc(t.title)}`, `<select data-dx-sum="${t.id}:${k}"><option value=""></option>${opt(choicesFor(t, k), g.summaries?.[t.id]?.[k] || '')}</select>`)).join('')).join('') : ''}${cm(false)}`; }
    if (p.kind === 'managealert') { const s = g.alerts[p.arg] || {}; h = `<h2>Manage alert</h2>${F('Status', `<select data-dx-f="status">${opt(['New', 'In progress', 'Resolved'], s.status || 'New')}</select>`)}${F('Classification', `<select data-dx-f="cls">${opt(CLS, s.cls || '')}</select>`)}${F('Determination', `<select data-dx-f="det">${opt(DET, s.det || '')}</select>`)}${cm(false)}`; }
    if (p.kind === 'export') { const t = tasks().filter(isExport).find(x => !done(x.id)) || tasks().find(isExport); h = `<h2>Export evidence package</h2><p>Incident ${esc(p.arg)}. The package is written to the evidence store with chain-of-custody metadata.</p>${t.fields.filter(([k]) => k !== 'case').map(([k, l]) => k === 'manifest' ? `<label class="dx-radio"><input type="checkbox" data-dx-ex="${k}"> Include a SHA-256 hash manifest</label>` : k === 'host' ? F('Device scope', `<select data-dx-ex="${k}"><option value=""></option>${opt(d.devices, '')}</select>`) : F(esc(l), `<select data-dx-ex="${k}"><option value=""></option>${opt(choicesFor(t, k), '')}</select>`)).join('')}`; p.task = t.id; }
    if (p.kind === 'comment') h = `<h2>Comments and history</h2>${(g.incidents[p.arg]?.log || []).map(x => `<p class="dx-sub">${esc(x)}</p>`).join('') || '<p class="dx-sub">No comments yet.</p>'}${cm(false)}`;
    if (p.kind === 'link') h = `<h2>Link to incident</h2><p>Attach the query results to an incident as evidence.</p>${F('Incident', `<select data-dx-f="linkinc">${opt(['', ...d.incidents.map(i => i.id)], '')}</select>`)}${F('Title', `<input data-dx-f="linktitle" value="Hunting results">`)}`;
    if (p.kind === 'addind') { const ty = w.itab; h = `<h2>Add indicator</h2>${F(ty === 'ip' ? 'IP address *' : ty === 'url' ? 'URL/Domain *' : ty === 'cert' ? 'Certificate *' : 'File hash (SHA-256) *', ty === 'cert' ? `<select data-dx-f="indval">${opt(['', 'CN=LAP-ENG07.corp.local (device certificate)', 'CN=LAP-ENG08.corp.local (device certificate)', 'CN=Corp Issuing CA 02'], '')}</select>` : `<input data-dx-f="indval">`)}${F('Action', `<select data-dx-f="indact">${opt(ty === 'cert' || ty === 'file' ? ['Allow', 'Audit', 'Block and remediate'] : ['Allow', 'Audit', 'Warn', 'Block'], 'Audit')}</select>`)}${F('Title *', `<input data-dx-f="indtitle">`)}${F('Description', `<textarea data-dx-f="inddesc" rows="2"></textarea>`)}`; }
    if (p.kind === 'policy') { const cur = g.pol?.name === p.arg ? g.pol : {devices: [], comp: false, mfa: false}; h = `<h2>Edit policy: ${esc(p.arg)}</h2><h3>Assignments</h3>${d.devices.concat(['LAP-AN42', 'LAP-AN43']).filter((x, i, a) => a.indexOf(x) === i).map(x => `<label class="dx-radio"><input type="checkbox" data-dx-poldev="${esc(x)}" ${cur.devices.includes(x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}<h3>Requirements</h3><label class="dx-radio"><input type="checkbox" data-dx-f="polcomp" ${cur.comp ? 'checked' : ''}> Require device to be marked as compliant</label><label class="dx-radio"><input type="checkbox" data-dx-f="polmfa" ${cur.mfa ? 'checked' : ''}> Require multifactor authentication</label>`; }
    const btn = {export: 'Export', isolate: 'Confirm', release: 'Confirm', package: 'Confirm', restrict: 'Confirm', scan: 'Confirm', live: 'Confirm', air: 'Confirm', compromised: 'Mark as compromised', signout: 'Confirm', suspend: 'Suspend user', link: 'Save', addind: 'Save'}[p.kind] || 'Save';
    return `<aside class="dx-panel" role="dialog" aria-label="${esc(p.kind)}"><button type="button" class="dx-x" data-dx-cancel aria-label="Close">×</button>${h}<p class="dx-err" data-dx-perr hidden></p><div class="dx-pbtns"><button type="button" class="dx-primary" data-dx-confirm>${btn}</button><button type="button" data-dx-cancel>Cancel</button></div></aside>`;
  }
  function wire(win, root, w, d) {
    const go = pg => { w.page = pg; w.panel = null; w.toast = null; if (pg.startsWith('inc:')) { S().openedInc = pg.slice(4); w.tab = 'story'; } render(win); };
    $$('[data-dx-go]', root).forEach(b => b.onclick = () => go(b.dataset.dxGo));
    $$('[data-dx-tab]', root).forEach(b => b.onclick = () => { w.tab = b.dataset.dxTab; render(win); });
    $$('[data-dx-itab]', root).forEach(b => b.onclick = () => { w.itab = b.dataset.dxItab; render(win); });
    $$('[data-dx-tbl]', root).forEach(b => b.onclick = () => { w.kql = b.dataset.dxTbl + '\n| where Timestamp > ago(7d)\n| take 100'; render(win); });
    $$('[data-dx-pol]', root).forEach(b => b.onclick = () => { w.panel = {kind: 'policy', arg: b.dataset.dxPol}; render(win); });
    root.querySelector('[data-dx-dismiss]')?.addEventListener('click', () => { w.toast = null; render(win); });
    root.querySelector('[data-dx-filter]')?.addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('.dx-table tr', root).slice(1).forEach(tr => tr.hidden = q && !tr.textContent.toLowerCase().includes(q)); });
    $$('[data-dx-act]', root).forEach(b => b.onclick = () => { const k = b.dataset.dxAct; const arg = b.dataset.dxArg || (k === 'manage' || k === 'comment' || k === 'export' ? (w.page.slice(4) || d.caseId) : ''); w.panel = {kind: k, arg}; render(win); });
    root.querySelector('[data-dx-run]')?.addEventListener('click', () => {
      w.kql = root.querySelector('[data-dx-kql]').value; const first = (w.kql.trim().split(/[\s|]/)[0] || '');
      if (!TABLES.includes(first)) { w.result = {error: `Failed to resolve table or column expression named '${first || '(empty)'}'`}; render(win); return; }
      const g = S(); if (!g.queries.includes(first)) g.queries.push(first);
      const needles = [...w.kql.matchAll(/"([^"]+)"/g)].map(m => m[1].toLowerCase());
      let rows = d.evidence.filter(r => !needles.length || needles.some(n => r.join(' ').toLowerCase().includes(n)));
      if (!rows.length && !needles.length) rows = [['No matching activity', '', '', '']];
      w.result = {table: first, rows}; render(win);
    });
    root.querySelector('[data-dx-save-ch]')?.addEventListener('click', () => { const g = S(); g.broad = root.querySelector('[data-dx-f="broad"]').value; g.actions.push({action: 'Update channel changed', entity: 'Broad ring', comment: 'Rollout ' + g.broad.toLowerCase()}); after(win, w, 'Update channel settings saved.'); });
    const pn = root.querySelector('.dx-panel'); if (!pn) return;
    $$('[data-dx-cancel]', pn).forEach(b => b.onclick = () => { w.panel = null; render(win); });
    pn.querySelector('[data-dx-addtag]')?.addEventListener('click', () => { const v = pn.querySelector('[data-dx-f="tag"]').value.trim(); if (!v) return; const g = S(); (g.tags[w.panel.arg] ||= []).includes(v) || g.tags[w.panel.arg].push(v); render(win); });
    $$('[data-dx-rmtag]', pn).forEach(b => b.onclick = () => { const g = S(); g.tags[w.panel.arg] = (g.tags[w.panel.arg] || []).filter(x => x !== b.dataset.dxRmtag); render(win); });
    pn.querySelector('[data-dx-confirm]').onclick = () => {
      const g = S(), p = w.panel, f = k => pn.querySelector(`[data-dx-f="${k}"]`), val = k => (f(k)?.value || '').trim(), err = m => { const e = pn.querySelector('[data-dx-perr]'); e.hidden = false; e.textContent = m; };
      const needComment = ['isolate', 'release', 'package', 'restrict', 'scan', 'live'].includes(p.kind);
      if (needComment && !val('comment')) return err('A comment is required for this action.');
      const log = (action, entity) => g.actions.push({action, entity, comment: val('comment')});
      let msg = '';
      if (p.kind === 'isolate') { const ty = pn.querySelector('[data-dx-f="isotype"]:checked').value; g.iso[p.arg] = ty; g.lastIso = p.arg; log('Isolate device (' + ty + ')', p.arg); msg = `Isolation of ${p.arg} submitted.`; }
      else if (p.kind === 'release') { delete g.iso[p.arg]; log('Release from isolation', p.arg); msg = `${p.arg} released from isolation.`; }
      else if (p.kind === 'package') { g.pkg.includes(p.arg) || g.pkg.push(p.arg); log('Collect investigation package', p.arg); msg = 'Investigation package collection started.'; }
      else if (p.kind === 'air') { g.air.push(p.arg); log('Automated investigation', p.arg); msg = `Automated investigation started on ${p.arg}.`; }
      else if (['restrict', 'scan', 'live'].includes(p.kind)) { log({restrict: 'Restrict app execution', scan: 'Antivirus scan', live: 'Live Response session'}[p.kind], p.arg); msg = 'Action submitted.'; }
      else if (p.kind === 'tags') msg = 'Tags saved.';
      else if (p.kind === 'compromised') { g.compromised.includes(p.arg) || g.compromised.push(p.arg); log('Mark user as compromised', p.arg); msg = `${p.arg} marked as compromised.`; }
      else if (p.kind === 'signout') { g.signout.push(p.arg); log('Revoke sessions', p.arg); msg = 'User must sign in again.'; }
      else if (p.kind === 'suspend') { log('Suspend user', p.arg); msg = 'User suspended.'; }
      else if (p.kind === 'manage') { const s = g.incidents[p.arg] ||= {log: []}; Object.assign(s, {status: val('status'), cls: val('cls'), det: val('det')}); $$('[data-dx-sum]', pn).forEach(x => { if (!x.value) return; const [id, k] = x.dataset.dxSum.split(':'); (g.summaries[id] ||= {})[k] = x.value; }); if (val('comment')) (s.log ||= []).push(val('comment')); msg = 'Incident updated.'; }
      else if (p.kind === 'managealert') { g.alerts[p.arg] = {status: val('status'), cls: val('cls'), det: val('det'), host: d.alerts.find(a => a.id === p.arg)?.host}; msg = 'Alert updated.'; }
      else if (p.kind === 'export') { const vals = {case: p.arg}; let miss = false; $$('[data-dx-ex]', pn).forEach(x => { const k = x.dataset.dxEx; if (x.type === 'checkbox') vals[k] = x.checked ? 'SHA-256 recorded' : 'Not recorded'; else { vals[k] = x.value; if (!x.value) miss = true; } }); if (miss) return err('Choose what to include in the package.'); g.exports[p.task] = vals; log('Export evidence package', p.arg); msg = `Evidence package for ${p.arg} exported.`; }
      else if (p.kind === 'comment') { if (val('comment')) ((g.incidents[p.arg] ||= {}).log ||= []).push(val('comment')); msg = 'Comment added.'; }
      else if (p.kind === 'link') { if (!val('linkinc')) return err('Choose an incident.'); g.linked.includes(val('linkinc')) || g.linked.push(val('linkinc')); msg = `Results linked to ${val('linkinc')}.`; }
      else if (p.kind === 'addind') { if (!val('indval')) return err('Enter the indicator value.'); if (!val('indtitle')) return err('Title is required.'); if (w.itab === 'ip' && !/^(\d{1,3}\.){3}\d{1,3}$/.test(val('indval'))) return err('Enter a valid IPv4 address.'); g.indicators.push({type: w.itab, value: val('indval'), action: val('indact'), title: val('indtitle')}); msg = 'Indicator added.'; }
      else if (p.kind === 'policy') { g.pol = {name: p.arg, devices: $$('[data-dx-poldev]', pn).filter(c => c.checked).map(c => c.dataset.dxPoldev), comp: f('polcomp').checked, mfa: f('polmfa').checked}; msg = 'Policy saved.'; }
      w.panel = null; after(win, w, msg);
    };
  }
  function after(win, w, msg) {
    const fixed = evaluate();
    w.toast = {ok: !!fixed.length, text: msg + (fixed.length ? ` Ticket updated: ${fixed.join('; ')}.` : '')};
    renderAll(); render(win);
  }

  /* ------------------------------------------------------------ guided steps (Show me / walkthrough) */
  function plan(t) {
    const X = `.vm-window[data-app="${t.app}"]`, ex = t.expected, steps = [];
    const add = (text, ops) => steps.push({action: 'ui', taskId: t.id, app: t.app, text, ops});
    const c = sel => ({op: 'click', sel: `${X} ${sel}`}), fill = (sel, value) => ({op: 'fill', sel: `${X} ${sel}`, value}), pick = (sel, value) => ({op: 'select', sel: `${X} ${sel}`, value});
    const ok = c('[data-dx-confirm]'), note = 'Ticket ' + (data().caseId);
    const device = h => [c('[data-dx-go="devices"]'), c(`[data-dx-go="device:${h}"]`)];
    const isolate = (h) => add(`Open ${code('Assets ▸ Devices')}, click ${code(h)} and choose ${code('Isolate device')}. Keep ${code('Full isolation')} (the device keeps reporting to Defender), type a comment such as ${code(note)} and click ${code('Confirm')}.`, [...device(h), c(`[data-dx-act="isolate"]`), {op: 'check', sel: `${X} [data-dx-f="isotype"][value="Full"]`}, fill('[data-dx-f="comment"]', note), ok]);
    const pkg = h => add(`On the ${code(h)} device page choose ${code('Collect investigation package')}, add a comment and click ${code('Confirm')}. This preserves the forensic evidence.`, [...device(h), c('[data-dx-act="package"]'), fill('[data-dx-f="comment"]', 'Preserve evidence ' + note), ok]);
    const openInc = () => add(`Open ${code('Incidents & alerts ▸ Incidents')} and click the incident ${code(data().incidents[0].title)}. Review the ${code('Attack story')}, ${code('Assets')} and ${code('Evidence and Response')} tabs.`, [c('[data-dx-go="incidents"]'), c(`[data-dx-go="inc:${data().caseId}"]`), c('[data-dx-tab="assets"]'), c('[data-dx-tab="evidence"]')]);
    const hunt = (table, needle) => add(`Open ${code('Hunting ▸ Advanced hunting')}, enter ${code(`${table} | where * has "${needle}"`)} and click ${code('Run query')}. Then click ${code('Link to incident')}, choose ${code(data().caseId)} and ${code('Save')} to preserve the results as evidence.`, [c('[data-dx-go="hunting"]'), fill('[data-dx-kql]', `${table}\n| where * has "${needle}"`), c('[data-dx-run]'), c('[data-dx-act="link"]'), pick('[data-dx-f="linkinc"]', data().caseId), ok]);
    const indicator = (tab, value, action, label) => add(`Open ${code('Settings ▸ Endpoints ▸ Indicators')}, select ${code(label)} and click ${code('+ Add item')}. Enter ${code(value)}, action ${code(action)}, a title, and click ${code('Save')}.`, [c('[data-dx-go="indicators"]'), c(`[data-dx-itab="${tab}"]`), c('[data-dx-act="addind"]'), tab === 'cert' ? pick('[data-dx-f="indval"]', value) : fill('[data-dx-f="indval"]', value), pick('[data-dx-f="indact"]', action), fill('[data-dx-f="indtitle"]', note), ok]);
    const alert = (id, cls, det, text) => add(text, [c('[data-dx-go="alerts"]'), c(`[data-dx-go="alert:${id}"]`), c('[data-dx-act="managealert"]'), pick('[data-dx-f="status"]', 'In progress'), pick('[data-dx-f="cls"]', cls), ...(det ? [pick('[data-dx-f="det"]', det)] : []), ok]);
    const alertId = h => data().alerts.find(a => a.host === h)?.id;
    switch (t.id) {
      case 'irdiagnose':
        openInc();
        add(`On the ${code('Assets')} tab click user ${code(ex.identity)} and choose ${code('Mark as compromised')}.`, [c('[data-dx-go="identities"]'), c(`[data-dx-go="user:${ex.identity}"]`), c('[data-dx-act="compromised"]'), ok]);
        add(`Open device ${code(ex.host)} and choose ${code('Initiate automated investigation')} to scope the endpoint.`, [...device(ex.host), c('[data-dx-act="air"]'), ok]);
        alert('scan', 'Informational, expected activity', 'Security testing', `Open the alert ${code('Network port sweep from SCAN-01')}. The process tree shows the approved weekly scan (ticket SEC-118). Click ${code('Manage alert')}, classify it ${code('Informational, expected activity')} with determination ${code('Security testing')} and ${code('Save')}. Do not delete the alert: the evidence is retained.`);
        break;
      case 'irisolate': case 'acyber14repair3': case 'integrated10fix0': case 'acyber12repair1': case 'aintegrated14repair0': case 'cyber8fix1': case 'acyber11repair1': {
        const h = ex.host || ex.device || ex.group;
        if (t.id === 'integrated10fix0') openInc();
        if (t.id === 'acyber12repair1') add(`Open ${code('Endpoints ▸ Update channels')}, set the ${code('Broad')} ring rollout to ${code('Paused')} and click ${code('Save')} so the bad agent version stops spreading.`, [c('[data-dx-go="channels"]'), pick('[data-dx-f="broad"]', 'Paused'), c('[data-dx-save-ch]')]);
        if (t.id === 'aintegrated14repair0') indicator('cert', 'CN=LAP-ENG07.corp.local (device certificate)', 'Block and remediate', 'Certificates');
        if (t.id === 'cyber8fix1') indicator('url', ex.blockedShare, 'Block', 'URLs/Domains');
        if (t.id === 'acyber11repair1') add(`Open device ${code('DB-21')}. It is a production database, so do not isolate it. Choose ${code('Manage tags')}, add the tag ${code('Monitor')}, click ${code('Add')} then ${code('Save')}.`, [...device('DB-21'), c('[data-dx-act="tags"]'), fill('[data-dx-f="tag"]', 'Monitor'), c('[data-dx-addtag]'), ok]);
        if (['acyber14repair3', 'integrated10fix0'].includes(t.id)) pkg(h);
        isolate(h);
        break;
      }
      case 'i2alert':
        alert(alertId('BR-PC07'), 'True positive', 'Malware', `Open ${code('Incidents & alerts ▸ Alerts')} and click ${code('Suspicious PowerShell launched from Outlook on BR-PC07')}. Review the encoded PowerShell in the alert story, click ${code('Manage alert')}, classify ${code('True positive')} (determination ${code('Malware')}) and ${code('Save')}.`);
        pkg('BR-PC07'); isolate('BR-PC07');
        break;
      case 'i2handover':
        openInc();
        add(`Click ${code('Manage incident')}, set status ${code('Resolved')}, classification ${code('True positive')}, and leave ${code('BR-PC07')} isolated. Add a handover comment and ${code('Save')}.`, [c('[data-dx-act="manage"]'), pick('[data-dx-f="status"]', 'Resolved'), pick('[data-dx-f="cls"]', 'True positive'), fill('[data-dx-f="comment"]', 'Branch ready; BR-PC07 remains isolated'), ok]);
        break;
      case 'i4soc':
        openInc(); hunt('DeviceNetworkEvents', ex.source); indicator('ip', ex.source, 'Block', 'IP addresses');
        break;
      case 'i5soc':
        openInc(); hunt('DeviceProcessEvents', 'APP-05');
        add(`Investigate credential use: run ${code('IdentityLogonEvents | where * has "APP-05"')} in Advanced hunting.`, [c('[data-dx-go="hunting"]'), fill('[data-dx-kql]', 'IdentityLogonEvents\n| where * has "APP-05"'), c('[data-dx-run]')]);
        isolate('APP-05');
        break;

      case 'integrated8fix1':
        add(`Open ${code('Endpoints ▸ Configuration management')} and click ${code(ex.policy)}. Under ${code('Assignments')} check ${code(ex.device)}; under ${code('Requirements')} check ${code('Require device to be marked as compliant')} and ${code('Require multifactor authentication')}. Click ${code('Save')}.`, [c('[data-dx-go="policies"]'), c(`[data-dx-pol="${ex.policy}"]`), {op: 'check', sel: `${X} [data-dx-poldev="${ex.device}"]`}, {op: 'check', sel: `${X} [data-dx-f="polcomp"]`}, {op: 'check', sel: `${X} [data-dx-f="polmfa"]`}, ok]);
        break;
      default:
        if (isSummary(t)) { openInc(); const fs = t.fields.filter(([k]) => SUMKEYS.includes(k)); add(`Correlate the alerts, assets and evidence. Then click ${code('Manage incident')} and under ${code('Root cause: ' + t.title)} choose ${code(fs.map(([k]) => ex[k]).join(' / '))}. Click ${code('Save')}.`, [c('[data-dx-tab="evidence"]'), c('[data-dx-act="manage"]'), pick('[data-dx-f="status"]', 'In progress'), ...fs.map(([k]) => pick(`[data-dx-sum="${t.id}:${k}"]`, ex[k])), ok]); break; }
        if (isExport(t)) { openInc(); const fs = t.fields.filter(([k]) => k !== 'case'); add(`On incident ${code(ex.case)} click ${code('Export evidence package')}. ${fs.map(([k, l]) => k === 'manifest' ? `Check ${code('Include a SHA-256 hash manifest')}.` : `${esc(k === 'host' ? 'Device scope' : l)}: ${code(ex[k])}.`).join(' ')} Click ${code('Export')}.`, [c('[data-dx-act="export"]'), ...fs.map(([k]) => k === 'manifest' ? {op: 'check', sel: `${X} [data-dx-ex="manifest"]`} : pick(`[data-dx-ex="${k}"]`, ex[k])), ok]); break; }
        return null;
    }
    return steps;
  }
  for (const app of APPS) R.register(app, {render: win => { S(); render(win); }, plan});
})();
