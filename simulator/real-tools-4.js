/* Real-tool workflows, batch 4: Event Viewer, IT Service Desk (incident / change / resolution records)
   and Server Manager with its Tools menu.
   Investigations happen in Event Viewer; diagnoses, evidence, change plans and handovers are recorded in
   the Service Desk incident, as technicians do; specialised server settings open from Server Manager ▸ Tools.
   Every entry is still validated by the lab's existing task checks. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui || !R.mmc) return;
  const {dialog, closeDialog, msgbox, menu, esc, code, $, $$, norm, commit, tasksOf, done} = R.ui;
  const lab = () => window.PrempehDesktopLab, rt = () => lab().getRuntime();

  /* ---------------------------------------------------------------- task classification */
  const RECORD = new Set(['case', 'scope', 'rollback', 'checkpoint', 'stopCondition', 'exercise', 'evidence', 'monitoring', 'residualRisk', 'outcome', 'followUp', 'result', 'monitor', 'finding', 'cause', 'root', 'service', 'serviceIssue', 'activity', 'response', 'logs', 'manifest', 'package', 'export', 'host']);
  R.commitTask = (...a) => commitTask(...a);
  const isRecord = t => (t.app === 'server' || t.app === 'event') && t.type === 'form' && t.fields.every(([k]) => RECORD.has(k));
  const records = () => rt().current.data.tasks.filter(isRecord);
  R.isRecord = isRecord;
  const section = t => {
    const k = t.fields.map(f => f[0]);
    if (k.some(x => ['scope', 'rollback', 'checkpoint', 'stopCondition', 'exercise'].includes(x))) return 'change';
    if (k.some(x => ['outcome', 'followUp', 'result', 'monitor', 'monitoring', 'residualRisk'].includes(x))) return 'resolution';
    if (k.some(x => ['logs', 'manifest', 'package', 'export'].includes(x)) || (k.includes('evidence') && k.includes('host'))) return 'evidence';
    return 'rca';
  };
  const SECTIONS = [['rca', 'Root Cause Analysis'], ['evidence', 'Evidence & Chain of Custody'], ['change', 'Change Request'], ['resolution', 'Resolution Information']];
  const LABELS = {case: 'Related incident / case number', scope: 'Change scope', rollback: 'Backout plan', checkpoint: 'Recovery checkpoint', stopCondition: 'Stop condition', exercise: 'Test exercise', evidence: 'Evidence attached', monitoring: 'Post-change monitoring', residualRisk: 'Residual risk', outcome: 'Resolution outcome', followUp: 'Follow-up', result: 'Resolution result', monitor: 'Monitoring plan', finding: 'Root cause summary', cause: 'Root cause', root: 'Root cause', service: 'Affected configuration item', serviceIssue: 'Problem statement', activity: 'Activity classification', response: 'Response action', logs: 'Logs collected', manifest: 'Integrity manifest', package: 'Evidence package', export: 'Evidence export', host: 'Affected host (CI)'};
  function incidentNumber() {
    const c = rt().current.data.tasks.map(t => t.expected?.case).find(Boolean);
    return c || `INC0${String(1000 + (rt().current.level || 0) * 7)}`;
  }
  function ensureWindow(app) { if (!document.querySelector(`#vmDesktop .vm-window[data-app="${app}"]`)) lab().openApp(app); }
  function commitTask(t, values) {
    ensureWindow(t.app);
    commit(t, values);
    const fb = document.querySelector(`.vm-window[data-app="${t.app}"] [data-feedback="${t.id}"]`);
    return {ok: done(t.id), text: fb?.textContent || ''};
  }


  /* Realistic choice lists for settings screens: the correct value among plausible alternatives,
     so learners pick a setting (and can pick the wrong one) instead of typing the ticket's words. */
  const PAIRS = [['Enabled', 'Disabled'], ['Yes', 'No'], ['Passed', 'Failed', 'Not run'], ['Required', 'Optional', 'Not required'], ['Allowed', 'Denied'], ['Allow', 'Deny'], ['Revoked', 'Active'], ['Fenced', 'Online'], ['Quarantined', 'Reconnected'], ['Isolated', 'Production network'], ['Preserved', 'Deleted'], ['Paused', 'Running', 'Rolling out'], ['Current', 'Stale'], ['Complete', 'Incomplete'], ['Healthy', 'Degraded'], ['Verified', 'Not verified'], ['Removed', 'Retained'], ['Prevented', 'Possible'], ['Inactive', 'Active'], ['Persistent', 'In memory only']];
  let valuePool = null;
  function pool() {
    if (valuePool) return valuePool; valuePool = {};
    try { for (const l of lab().getCatalog(true)) for (const t of l.data.tasks) for (const [k, v] of Object.entries(t.expected || {})) (valuePool[k] ||= new Set()).add(String(v)); } catch {}
    return valuePool;
  }
  R.choices = (key, value) => {
    const v = String(value), out = new Set([v]);
    const pair = PAIRS.find(p => p.some(x => norm(x) === norm(v))); if (pair) pair.forEach(x => out.add(x));
    else if (/^\d+$/.test(v)) { const n = +v; [n * 2, Math.max(1, Math.round(n / 2)), n + (n >= 100 ? 100 : 1)].forEach(x => out.add(String(x))); }
    else if (/^(\d+\.){3}\d+(\/\d+)?$/.test(v)) { const [ip, b] = v.split('/'), o = ip.split('.'); out.add([...o.slice(0, 3), (+o[3] + 1) % 255].join('.') + (b ? '/' + b : '')); if (b) out.add(ip + '/' + (+b === 24 ? 16 : 24)); else out.add([o[0], o[1], (+o[2] + 1) % 255, o[3]].join('.')); }
    else if (/-[AB]$/i.test(v)) out.add(v.replace(/-([AB])$/i, (_, c) => '-' + (c.toUpperCase() === 'A' ? 'B' : 'A')));
    else if (/\d+$/.test(v)) out.add(v.replace(/(\d+)$/, d => String(+d + 1).padStart(d.length, '0')));
    const extra = [...(pool()[key] || [])].filter(x => !out.has(x));
    for (const x of extra) { if (out.size >= 3) break; out.add(x); }
    if (out.size < 2) out.add('Keep current setting');
    return [...out].sort((a, b) => a.localeCompare(b));
  };
  /* ---------------------------------------------------------------- IT Service Desk */
  function serviceDesk(ownerWin, tab) {
    const data = rt().current.data, recs = records();
    const tabs = SECTIONS.filter(([id]) => recs.some(t => section(t) === id));
    let cur = tab && tabs.some(([id]) => id === tab) ? tab : tabs[0]?.[0];
    const dlg = dialog({id: 'sd', title: 'IT Service Desk - Incident ' + incidentNumber(), owner: ownerWin, width: 860, icon: 'edge', html: `<div class="rt-browser sd"><div class="rt-chrome"><div class="rt-chrome-tab"><i></i>${esc(incidentNumber())} | IT Service Desk</div><div class="rt-chrome-bar"><span class="rt-lock"></span><span class="rt-url">https://servicedesk.corp.local/incident.do?number=${esc(incidentNumber())}</span></div></div>
      <div class="sd-top"><b>IT Service Desk</b><span>Incidents</span><span>Change</span><span>Knowledge</span><span class="sd-sp"></span><span>Student Technician ▾</span></div>
      <div class="sd-body"><nav class="sd-nav"><b>Incident</b><span class="on">Assigned to me (1)</span><span>Open</span><span>Resolved</span><b>Change</b><span>My changes</span><b>Knowledge</b><span>Runbooks</span></nav>
      <div class="sd-main"><div class="sd-head"><span class="sd-crumb">Incident</span><h2>${esc(incidentNumber())}</h2><div class="sd-actions"><button type="button" data-sd-act="follow">Follow</button><button type="button" data-sd-act="close">Back</button></div></div>
      <div class="sd-grid"><label>Number<input value="${esc(incidentNumber())}" readonly></label><label>State<select><option>In Progress</option><option>On Hold</option><option>Resolved</option></select></label><label>Caller<input value="${esc(data.role || 'Service owner')}" readonly></label><label>Priority<select><option>2 - High</option><option>3 - Moderate</option></select></label><label>Assignment group<input value="${esc((rt().current.track || 'IT').replace(/^\w/, c => c.toUpperCase()))} Operations" readonly></label><label>Assigned to<input value="Student Technician" readonly></label><label class="wide">Short description<input value="${esc(data.title)}" readonly></label><label class="wide">Description<textarea rows="3" readonly>${esc(String(data.ticket || '').replace(/<[^>]+>/g, ' '))}</textarea></label></div>
      <div class="sd-tabs">${tabs.map(([id, l]) => `<button type="button" data-sd-tab="${id}" class="${id === cur ? 'on' : ''}">${l}</button>`).join('')}<button type="button" data-sd-tab="notes" class="${cur ? '' : 'on'}">Work notes</button></div>
      <div class="sd-pane" data-sd-pane></div></div></div></div>`});
    dlg.classList.add('rt-dlg-wide');
    const draw = () => {
      const pane = dlg.querySelector('[data-sd-pane]');
      $$('[data-sd-tab]', dlg).forEach(b => b.classList.toggle('on', b.dataset.sdTab === cur));
      if (cur === 'notes' || !cur) { pane.innerHTML = '<label class="sd-notes">Work notes<textarea rows="5" placeholder="Work notes are visible to the support team."></textarea></label><p class="sd-hint">Record root cause, evidence, change plans and the resolution on the other tabs. Each section is checked against the ticket when you click Update.</p>'; return; }
      pane.innerHTML = recs.filter(t => section(t) === cur).map(t => `<fieldset class="sd-rec ${done(t.id) ? 'ok' : ''}" data-sd-rec="${t.id}"><legend>${esc(t.title)}${done(t.id) ? ' <span>✔ Accepted</span>' : ''}</legend>${t.fields.map(([k, l, type, opts]) => `<label>${esc(LABELS[k] || l)}${type === 'select' ? `<select data-sd-f="${t.id}:${k}"><option value="">-- None --</option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : k === 'finding' ? `<textarea rows="3" data-sd-f="${t.id}:${k}"></textarea>` : `<input data-sd-f="${t.id}:${k}">`}</label>`).join('')}<div class="sd-rowbtn"><span data-sd-msg="${t.id}"></span><button type="button" data-sd-save="${t.id}">Update</button></div></fieldset>`).join('');
      $$('[data-sd-save]', pane).forEach(b => b.onclick = () => {
        const t = recs.find(x => x.id === b.dataset.sdSave), values = {};
        for (const [k] of t.fields) values[k] = (pane.querySelector(`[data-sd-f="${t.id}:${k}"]`)?.value || '').trim();
        const msg = pane.querySelector(`[data-sd-msg="${t.id}"]`);
        if (t.fields.some(([k]) => !values[k])) { msg.className = 'bad'; msg.textContent = 'The following mandatory fields are not filled in: ' + t.fields.filter(([k]) => !values[k]).map(([k, l]) => LABELS[k] || l).join(', '); return; }
        const r = commitTask(t, values);
        msg.className = r.ok ? 'good' : 'bad'; msg.textContent = r.ok ? 'Record updated.' : (r.text || 'Update rejected. Review the ticket and evidence.');
        if (r.ok) b.closest('fieldset').classList.add('ok');
      });
    };
    $$('[data-sd-tab]', dlg).forEach(b => b.onclick = () => { cur = b.dataset.sdTab; draw(); });
    dlg.querySelector('[data-sd-act=close]').onclick = () => closeDialog('sd');
    dlg.querySelector('[data-sd-act=follow]').onclick = () => msgbox('IT Service Desk', 'You will be notified of updates to this incident.', {owner: dlg});
    draw();
    return dlg;
  }
  const sdPlan = (t, open) => {
    const tab = section(t), label = SECTIONS.find(s => s[0] === tab)[1];
    return [
      {action: 'ui', taskId: t.id, app: t.app, text: open.text, ops: open.ops},
      {action: 'ui', taskId: t.id, app: t.app, text: `In the incident, open the ${code(label)} tab. Under ${code(t.title)} set:<ul>${t.fields.map(([k, l]) => `<li>${esc(LABELS[k] || l)}: ${code(t.expected[k])}</li>`).join('')}</ul>Click ${code('Update')}.`, ops: [{op: 'click', sel: `.rt-dlg[data-rt-dlg="sd"] [data-sd-tab="${tab}"]`}, ...t.fields.map(([k, , type]) => ({op: type === 'select' ? 'select' : 'fill', sel: `[data-sd-f="${t.id}:${k}"]`, value: t.expected[k]})), {op: 'click', sel: `[data-sd-save="${t.id}"]`}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="sd"] [data-sd-act="close"]'}]}
    ];
  };

  /* ---------------------------------------------------------------- Event Viewer */
  R.register('event', (() => {
    const LOGS = ['Application', 'Security', 'Setup', 'System', 'Forwarded Events'];
    function buildEvents() {
      const tasks = rt().current.data.tasks, out = [], base = Date.now() - 3600e3;
      const add = (log, level, source, id, cat, msg) => out.push({log, level, source, id, cat, msg, time: new Date(base + out.length * 97e3)});
      add('System', 'Information', 'Service Control Manager', 7036, 'None', 'The Windows Update service entered the stopped state.');
      add('System', 'Information', 'Microsoft-Windows-Kernel-General', 16, 'None', 'The access history in hive \\??\\C:\\Users\\student\\ntuser.dat was cleared updating 12 keys.');
      add('Application', 'Information', 'Microsoft-Windows-Security-SPP', 16384, 'None', 'Successfully scheduled Software Protection service for re-start.');
      add('Security', 'Information', 'Microsoft-Windows-Security-Auditing', 4624, 'Logon', 'An account was successfully logged on.\n\nSubject: CORP\\student\nLogon Type: 2');
      for (const t of tasks) {
        for (const row of t.evidence || []) {
          const cells = row.map(c => String(c).replace(/<[^>]+>/g, ''));
          const text = cells.join(' — ');
          const idCell = cells.find(c => /^\d{4,5}$/.test(c));
          const id = idCell ? +idCell : /dns/i.test(text) ? 1014 : /firewall|policy|deny|block/i.test(text) ? 5157 : /service|svc|stopped/i.test(text) ? 7031 : /logon|login|mfa|session|password/i.test(text) ? 4625 : 1000;
          const log = [4624, 4625, 4688, 4720, 4732, 4740, 4776, 5157].includes(id) || /logon|login|mfa|session|account/i.test(text) ? 'Security' : /service|route|dns|dhcp|network|gateway|interface|probe/i.test(text) ? 'System' : 'Application';
          const level = /fail|denied|deny|stopped|error|retired|block|timeout|unreach|mismatch|expired|malicious|suspicious/i.test(text) ? 'Error' : /warn|stale|drift|degraded|high|retry/i.test(text) ? 'Warning' : 'Information';
          const source = log === 'Security' ? 'Microsoft-Windows-Security-Auditing' : id === 7031 ? 'Service Control Manager' : id === 1014 ? 'Microsoft-Windows-DNS-Client' : id === 5157 ? 'Microsoft-Windows-Windows Firewall With Advanced Security' : cells[0].slice(0, 40);
          add(log, level, source, id, log === 'Security' ? (id === 4625 ? 'Logon' : 'Audit') : 'None', text);
        }
      }
      return out.sort((a, b) => b.time - a.time);
    }
    const S = win => win._rtEv ||= {sel: 'log:System', row: null, closed: new Set(['apps']), events: buildEvents(), filter: null, pick: null};
    const fmt = d => d.toLocaleDateString('en-US') + ' ' + d.toLocaleTimeString('en-US');
    const visible = st => { const log = st.sel.startsWith('log:') ? st.sel.slice(4) : null; return st.events.map((e, i) => ({...e, i})).filter(e => log && e.log === log && (!st.filter || ((!st.filter.levels.length || st.filter.levels.includes(e.level)) && (!st.filter.ids.length || st.filter.ids.includes(e.id))))); };
    const cfg = {
      state: S,
      tree: st => R.treeWithParents(st, [
        {id: 'root', label: 'Event Viewer (Local)', depth: 0, icon: 'rt-ic-ev'},
        {id: 'custom', label: 'Custom Views', depth: 1, icon: 'rt-ad-container', parent: 'root'},
        {id: 'win', label: 'Windows Logs', depth: 1, icon: 'rt-ad-container', parent: 'root'},
        ...LOGS.map(l => ({id: 'log:' + l, label: l, depth: 2, icon: 'rt-ic-log', parent: 'win'})),
        {id: 'apps', label: 'Applications and Services Logs', depth: 1, icon: 'rt-ad-container', parent: 'root'},
        {id: 'subs', label: 'Subscriptions', depth: 1, icon: 'rt-ad-container', parent: 'root'}
      ]),
      header: st => { const n = visible(st).length; return st.sel.startsWith('log:') ? `<div class="rt-svc-head"><b>${esc(st.sel.slice(4))}</b><span>Number of events: ${st.events.filter(e => e.log === st.sel.slice(4)).length}${st.filter ? ` · Filtered: Log: ${esc(st.sel.slice(4))}; Showing ${n} event(s)` : ''}</span></div>` : ''; },
      pane: st => {
        if (!st.sel.startsWith('log:')) return {cols: ['Name', 'Type', 'Number of Events', 'Size'], rows: LOGS.map(l => ({id: 'log:' + l, icon: 'rt-ic-log', cells: [l, l === 'Forwarded Events' ? 'Operational' : 'Administrative', String(st.events.filter(e => e.log === l).length), '1.07 MB']}))};
        const ev = visible(st), sel = st.events[st.pick];
        const detail = sel ? `<div class="ev-detail"><div class="ev-dtabs"><b>Event ${sel.id}, ${esc(sel.source)}</b></div><div class="ev-dt"><span class="on">General</span><span>Details</span></div><pre class="ev-msg">${esc(sel.msg)}</pre><dl class="ev-kv"><dt>Log Name:</dt><dd>${esc(sel.log)}</dd><dt>Source:</dt><dd>${esc(sel.source)}</dd><dt>Logged:</dt><dd>${fmt(sel.time)}</dd><dt>Event ID:</dt><dd>${sel.id}</dd><dt>Task Category:</dt><dd>${esc(sel.cat)}</dd><dt>Level:</dt><dd>${sel.level}</dd><dt>Keywords:</dt><dd>${sel.log === 'Security' ? (sel.level === 'Error' ? 'Audit Failure' : 'Audit Success') : 'Classic'}</dd><dt>User:</dt><dd>${sel.log === 'Security' ? 'N/A' : 'SYSTEM'}</dd><dt>Computer:</dt><dd>DC01.corp.local</dd><dt>OpCode:</dt><dd>Info</dd></dl></div>` : '';
        return {html: `<table class="ev-list"><thead><tr><th>Level</th><th>Date and Time</th><th>Source</th><th>Event ID</th><th>Task Category</th></tr></thead><tbody>${ev.map(e => `<tr data-ev="${e.i}" class="${st.pick === e.i ? 'sel' : ''}" tabindex="0"><td><i class="ev-lv ev-${e.level.toLowerCase()}"></i>${e.level}</td><td>${fmt(e.time)}</td><td>${esc(e.source)}</td><td>${e.id}</td><td>${esc(e.cat)}</td></tr>`).join('')}</tbody></table>${ev.length ? '' : '<p class="rt-empty">No events match the current filter.</p>'}${detail}`};
      },
      wire: (win, root, st) => {
        $$('[data-ev]', root).forEach(r => {
          r.onclick = () => { st.pick = +r.dataset.ev; R.mmc(win, cfg); };
          r.ondblclick = () => eventProps(win, st.events[+r.dataset.ev]);
          r.oncontextmenu = e => { e.preventDefault(); st.pick = +r.dataset.ev; R.mmc(win, cfg); menu(e.clientX, e.clientY, [{cmd: 'props', label: 'Event Properties', bold: true}, {cmd: 'task', label: 'Attach Task To This Event...'}, {cmd: 'copy', label: 'Copy'}, {cmd: 'save', label: 'Save Selected Events...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => { if (cmd === 'props') eventProps(win, st.events[st.pick]); else if (cmd === 'save') saveEvents(win, true); else if (cmd === 'copy') msgbox('Event Viewer', 'Event details copied to the clipboard.', {owner: win}); else R.mmc(win, cfg); }); };
        });
        // Actions pane: log actions plus the incident link.
        const a = root.querySelector('.rt-actions');
        if (a && st.sel.startsWith('log:')) {
          a.innerHTML = `<h4>Actions</h4><h5>${esc(st.sel.slice(4))}</h5>${[['open', 'Open Saved Log...'], ['view', 'Create Custom View...'], ['import', 'Import Custom View...'], ['clear', 'Clear Log...'], ['filter', 'Filter Current Log...'], ['clearfilter', 'Clear Filter'], ['props', 'Properties'], ['find', 'Find...'], ['saveall', 'Save All Events As...'], ['attach', 'Attach a Task To this Log...'], ['refresh', 'Refresh']].map(([c, l]) => `<button type="button" data-ev-act="${c}">${l}</button>`).join('')}${records().filter(t => t.app === 'event').length ? '<h5>Incident</h5><button type="button" data-ev-act="incident">Open related incident (Service Desk)</button>' : ''}`;
          $$('[data-ev-act]', a).forEach(b => b.onclick = () => logAction(win, b.dataset.evAct));
        }
      },
      nodeMenu: (win, id, x, y) => menu(x, y, id.startsWith('log:') ? [{cmd: 'open', label: 'Open Saved Log...'}, {cmd: 'view', label: 'Create Custom View...'}, {cmd: 'clear', label: 'Clear Log...'}, {cmd: 'filter', label: 'Filter Current Log...'}, {cmd: 'props', label: 'Properties'}, {cmd: 'find', label: 'Find...'}, {cmd: 'saveall', label: 'Save All Events As...'}, '-', {cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}] : [{cmd: 'refresh', label: 'Refresh'}, {cmd: 'help', label: 'Help'}], cmd => logAction(win, cmd)),
      rowMenu: (win, id, x, y) => cfg.nodeMenu(win, id, x, y),
      rowOpen: (win, id) => { S(win).sel = id; R.mmc(win, cfg); }
    };
    function logAction(win, cmd) {
      const st = S(win);
      if (cmd === 'filter') filterDialog(win);
      else if (cmd === 'clearfilter') { st.filter = null; R.mmc(win, cfg); }
      else if (cmd === 'find') findDialog(win);
      else if (cmd === 'saveall') saveEvents(win, false);
      else if (cmd === 'incident') serviceDesk(win);
      else if (cmd === 'clear') msgbox('Event Viewer', 'Clearing this log would destroy evidence for the open incident. The log was not cleared.', {owner: win, icon: 'warn'});
      else if (cmd === 'refresh') R.mmc(win, cfg);
      else msgbox('Event Viewer', 'That action isn’t needed for this ticket.', {owner: win});
    }
    function eventProps(win, e) {
      if (!e) return;
      const dlg = dialog({id: 'ev-props', title: `Event Properties - Event ${e.id}, ${e.source}`, owner: win, width: 520, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button">Details</button></div><div class="rt-tabpage"><pre class="ev-msg">${esc(e.msg)}</pre><dl class="ev-kv"><dt>Log Name:</dt><dd>${esc(e.log)}</dd><dt>Source:</dt><dd>${esc(e.source)}</dd><dt>Event ID:</dt><dd>${e.id}</dd><dt>Level:</dt><dd>${e.level}</dd><dt>Logged:</dt><dd>${fmt(e.time)}</dd><dt>Computer:</dt><dd>DC01.corp.local</dd></dl></div><footer class="rt-btns"><button type="button" data-rt-act="copy">Copy</button><button type="button" class="rt-default" data-rt-act="close">Close</button></footer>`});
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('ev-props');
      dlg.querySelector('[data-rt-act=copy]').onclick = () => msgbox('Event Viewer', 'Event details copied to the clipboard.', {owner: dlg});
    }
    function filterDialog(win) {
      const st = S(win);
      const dlg = dialog({id: 'ev-filter', title: 'Filter Current Log', owner: win, width: 440, html: `<div class="rt-tabs"><button type="button" class="on">Filter</button><button type="button">XML</button></div><div class="rt-tabpage"><label class="rt-row2"><span>Logged:</span><select><option>Any time</option><option>Last hour</option><option>Last 12 hours</option><option>Last 24 hours</option></select></label><div class="rt-row2"><span>Event level:</span><span>${['Critical', 'Warning', 'Verbose', 'Error', 'Information'].map(l => `<label class="rt-check" style="display:inline-flex;margin-right:10px"><input type="checkbox" data-ev-lv="${l}"> ${l}</label>`).join('')}</span></div><label class="rt-col">Includes/Excludes Event IDs: Enter ID numbers and/or ID ranges separated by commas.<input data-rt-field="evids" placeholder="<All Event IDs>"></label><label class="rt-row2"><span>Keywords:</span><select><option></option><option>Audit Failure</option><option>Audit Success</option></select></label><label class="rt-row2"><span>User:</span><input value="<All Users>"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ev-filter');
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { const levels = $$('[data-ev-lv]', dlg).filter(c => c.checked).map(c => c.dataset.evLv), ids = dlg.querySelector('[data-rt-field=evids]').value.split(',').map(x => +x.trim()).filter(Boolean); st.filter = levels.length || ids.length ? {levels, ids} : null; closeDialog('ev-filter'); R.mmc(win, cfg); };
    }
    function findDialog(win) {
      const st = S(win);
      const dlg = dialog({id: 'ev-find', title: 'Find', owner: win, width: 360, html: `<div class="rt-pad"><label class="rt-row2"><span>Find what:</span><input data-rt-field="evfind"></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="next">Find Next</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ev-find');
      dlg.querySelector('[data-rt-act=next]').onclick = () => { const q = norm(dlg.querySelector('input').value), list = visible(st), start = list.findIndex(e => e.i === st.pick), hit = [...list.slice(start + 1), ...list.slice(0, start + 1)].find(e => norm(e.msg + e.source + e.id).includes(q)); if (hit) { st.pick = hit.i; R.mmc(win, cfg); } else msgbox('Event Viewer', 'Search reached the end of the log. No more matches found.', {owner: dlg}); };
    }
    function saveEvents(win, selected) {
      const st = S(win), log = st.sel.startsWith('log:') ? st.sel.slice(4) : 'System';
      const dlg = dialog({id: 'ev-save', title: 'Save As', owner: win, width: 440, html: `<div class="rt-pad"><label class="rt-row2"><span>Save in:</span><select><option>C:\\Cases</option><option>Desktop</option><option>Documents</option></select></label><label class="rt-row2"><span>File name:</span><input data-rt-field="evfile" value="${esc(incidentNumber())}-${esc(log)}"></label><label class="rt-row2"><span>Save as type:</span><select><option>Event Files (*.evtx)</option><option>XML (*.xml)</option><option>CSV (Comma Separated) (*.csv)</option></select></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="save">Save</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ev-save');
      dlg.querySelector('[data-rt-act=save]').onclick = () => { const f = dlg.querySelector('input').value.trim() || 'events'; closeDialog('ev-save'); msgbox('Event Viewer', `${selected ? 'Selected events' : 'All events'} saved to C:\\Cases\\${f}.evtx. Record the export in the incident evidence.`, {owner: win}); };
    }
    function plan(t) {
      const W = '.vm-window[data-app="event"]';
      return sdPlan(t, {text: `In ${code('Event Viewer')}, expand ${code('Windows Logs')} and review ${code('System')}, ${code('Security')} and ${code('Application')}: click each event to read it in the details pane (use ${code('Filter Current Log...')} to show only Errors). Then, in the Actions pane, click ${code('Open related incident (Service Desk)')}.`, ops: [{op: 'click', sel: `${W} [data-rt-node="log:Security"]`}, {op: 'click', sel: `${W} [data-rt-node="log:System"]`}, {op: 'click', sel: `${W} [data-ev-act="incident"]`}]});
    }
    return {render: win => R.mmc(win, cfg), plan};
  })());

  /* ---------------------------------------------------------------- Server Manager */
  R.register('server', (() => {
    const TOOL_RULES = [
      [/route|nextHop|prefix|preference|neighbor|defaultExport|preferredEdge|returnPath|relay|tunnel|payloadMtu|underlayMtu|syncLink|interface/, 'Routing and Remote Access'],
      [/ssid|radius|certificateValidation/, 'Network Policy Server'],
      [/vlan|ports|allowedVlans|nativeVlan|activeUplink|loopProtection|guestVlan/, 'Switch Management Console'],
      [/principal|ntfs|share/, 'File and Storage Services'],
      [/remove|retainOtherUpdates/, 'Windows Server Update Services'],
      [/timeSource|skewSeconds/, 'Windows Time Service'],
      [/backup|snapshot|manifest|damagedCopy|staging|preserveUnrelated|mount|volume|untrustedCopy|databaseCheck/, 'Windows Server Backup'],
      [/cluster|witness|quorum|fencing|dualWriter|reservation|staleOwner|oldWriter|writer|settlementCheckpoint|idempotencyKey/, 'Failover Cluster Manager'],
      [/listener|chain|revocationCheck|certificate|hostname/, 'IIS Manager'],
      [/issuer|audience|metadata|activeKey|previousKey|overlap|newTokenKey|oldKeyIssuance|audienceValidation/, 'AD FS Management'],
      [/task/, 'Task Scheduler'],
      [/mirror|publisherPolicy|validation/, 'Software Distribution Point'],
      [/numberMatching|unverifiedPublishers|existingTrustedApps|mfa|device|evaluator|revocationList|staleListBehavior|guestAccess/, 'Microsoft Entra admin center'],
      [/zones|desired|threshold|evaluations|trust|bucket|blockPublic|encryption|publicAddress|subnet|retentionDays|archiveAfterDays|retainDays|budget|monthlyLimit|warningPercent|secretReference|secretVersion|health|revoke|redaction|incidentLogs|rpoMinutes|writeAccess|region|privateNetwork|readiness|replicas|maxUnavailable|rollout|secretAccess|endpoint|routeAssociation|writeKey|maxAttempts|deadLetterQueue|message|replayFilter|deduplication|workload|disableKey|staticKeys|runAs|integrity|target|protocol|path|min|max|public|port|role|key|dataset/, 'Cloud Management Console']
    ];
    const toolFor = R.serverToolFor = t => { if (rt().current?.track === 'cloud') return 'Cloud Management Console'; if (R.toolOverride?.[t.id]) return R.toolOverride[t.id]; const keys = t.fields.map(f => f[0]).join(' '); return (TOOL_RULES.find(([re]) => re.test(keys)) || [, 'Computer Management'])[1]; };
    const technical = () => tasksOf('server').filter(t => !isRecord(t));
    const LINKED = [['Active Directory Users and Computers', 'aduc'], ['DHCP', 'dhcp'], ['DNS', 'dns'], ['Event Viewer', 'event'], ['Group Policy Management', 'gpmc'], ['Services', 'services']];
    const S = win => win._rtSm ||= {page: 'dash'};
    function render(win) {
      const st = S(win), body = win.querySelector('.vm-app-body'); if (!body) return;
      let root = body.querySelector(':scope > .rt-root');
      if (!root) { root = document.createElement('div'); root.className = 'rt-root rt-sm'; body.prepend(root); }
      const tools = [...new Set(technical().map(toolFor))];
      const pageName = {dash: 'Dashboard', local: 'Local Server', all: 'All Servers', files: 'File and Storage Services'}[st.page];
      root.innerHTML = `<div class="sm-head"><span class="sm-nav"></span><span class="sm-nav f"></span><h2>Server Manager<b>▸</b>${pageName}</h2><span class="sm-sp"></span><span class="sm-refresh" title="Refresh"></span><span class="sm-flag" title="Notifications"></span><div class="sm-menus">${['Manage', 'Tools', 'View', 'Help'].map(m => `<button type="button" data-sm-menu="${m.toLowerCase()}">${m}</button>`).join('')}</div></div>
        <div class="sm-body"><nav class="sm-left">${[['dash', 'Dashboard'], ['local', 'Local Server'], ['all', 'All Servers'], ['files', 'File and Storage Services']].map(([p, l]) => `<button type="button" data-sm-page="${p}" class="${st.page === p ? 'on' : ''}"><i class="sm-i-${p}"></i>${l}</button>`).join('')}</nav><div class="sm-main">${page(st)}</div></div>`;
      $$('[data-sm-page]', root).forEach(b => b.onclick = () => { st.page = b.dataset.smPage; render(win); });
      $$('[data-sm-menu]', root).forEach(b => b.onclick = () => {
        const r = b.getBoundingClientRect();
        if (b.dataset.smMenu === 'tools') menu(r.left - 120, r.bottom, [...(records().some(t => t.app === 'server') ? [{cmd: 'sd', label: 'IT Service Desk (Incidents and Changes)'}, '-'] : []), ...tools.map(x => ({cmd: 'tool:' + x, label: x})), ...(tools.length ? ['-'] : []), ...LINKED.map(([l, a]) => ({cmd: 'app:' + a, label: l})), {cmd: 'cm', label: 'Computer Management'}, {cmd: 'tsched', label: 'Task Scheduler'}, {cmd: 'wf', label: 'Windows Defender Firewall with Advanced Security'}], cmd => {
          if (cmd === 'sd') serviceDesk(win);
          else if (cmd === 'tool:Cloud Management Console' && R.cloudHandles) lab().openApp('cloudconsole');
          else if (cmd.startsWith('tool:') && R.serverTools?.[cmd.slice(5)] && technical().some(t => toolFor(t) === cmd.slice(5) && R.serverTools[cmd.slice(5)].handles(t))) R.serverTools[cmd.slice(5)].open(win);
          else if (cmd.startsWith('tool:')) toolDialog(win, cmd.slice(5));
          else if (cmd.startsWith('app:')) lab().openApp(cmd.slice(4));
          else msgbox('Server Manager', 'That tool isn’t needed for this ticket.', {owner: win});
        });
        else if (b.dataset.smMenu === 'manage') menu(r.left - 120, r.bottom, [{cmd: 'add', label: 'Add Roles and Features'}, {cmd: 'remove', label: 'Remove Roles and Features'}, {cmd: 'servers', label: 'Add Servers'}, {cmd: 'group', label: 'Create Server Group'}, {cmd: 'props', label: 'Server Manager Properties'}], () => msgbox('Server Manager', 'No roles or features need to change for this ticket.', {owner: win}));
        else menu(r.left - 120, r.bottom, [{cmd: 'refresh', label: 'Refresh'}, {cmd: 'about', label: 'About Server Manager'}], () => render(win));
      });
    }
    function page(st) {
      if (st.page === 'local') return `<div class="sm-sec"><div class="sm-sec-h"><b>PROPERTIES</b><span>For DC01</span><button type="button">TASKS ▾</button></div><div class="sm-props">${[['Computer name', 'DC01'], ['Domain', 'corp.local'], ['Windows Defender Firewall', 'Domain: On'], ['Remote management', 'Enabled'], ['Remote Desktop', 'Enabled'], ['NIC Teaming', 'Disabled'], ['Ethernet', '172.16.10.10, IPv6 enabled'], ['Last installed updates', 'Today at 2:14 AM'], ['Windows Update', 'Download updates only, using Windows Update'], ['Windows Defender Antivirus', 'Real-Time Protection: On'], ['Time zone', '(UTC-05:00) Eastern Time (US & Canada)'], ['Operating system version', 'Microsoft Windows Server 2019 Standard'], ['Processors', 'Intel(R) Xeon(R) Gold 6230 CPU @ 2.10GHz'], ['Installed memory (RAM)', '16 GB']].map(([k, v]) => `<span>${k}</span><a>${v}</a>`).join('')}</div></div><div class="sm-sec"><div class="sm-sec-h"><b>EVENTS</b><span>All events | 12 total</span></div></div><div class="sm-sec"><div class="sm-sec-h"><b>SERVICES</b><span>All services | 142 total</span></div></div>`;
      if (st.page === 'all') return `<div class="sm-sec"><div class="sm-sec-h"><b>SERVERS</b><span>All servers | 5 total</span></div><table class="sm-table"><tr><th>Server Name</th><th>IPv4 Address</th><th>Manageability</th><th>Last Update</th></tr>${[['DC01', '172.16.10.10'], ['DC02', '172.16.10.11'], ['FS01', '10.0.0.20'], ['APP-07', '10.0.0.47'], ['SRV-WEB01', '10.0.0.10']].map(([n, ip]) => `<tr><td>${n}</td><td>${ip}</td><td>Online - Performance counters not started</td><td>11/29/2026 9:02:14 AM</td></tr>`).join('')}</table></div>`;
      if (st.page === 'files') return `<div class="sm-sec"><div class="sm-sec-h"><b>SHARES</b><span>All shares | 4 total</span></div><table class="sm-table"><tr><th>Share</th><th>Local Path</th><th>Protocol</th></tr>${[['Finance', 'D:\\Shares\\Finance'], ['PAYROLL-DATA', 'D:\\Shares\\Payroll'], ['Clinic-Documents', 'D:\\Shares\\Clinic'], ['PROJECTS', 'P:\\Projects']].map(([n, p]) => `<tr><td>${n}</td><td>${p}</td><td>SMB</td></tr>`).join('')}</table><p class="sm-hint">Use Tools ▸ File and Storage Services to change share and NTFS permissions.</p></div>`;
      return `<div class="sm-welcome"><h3>WELCOME TO SERVER MANAGER</h3><div class="sm-quick"><div class="sm-qs"><b>QUICK START</b></div><ol><li><span>1</span>Configure this local server</li><li><span>2</span>Add roles and features</li><li><span>3</span>Add other servers to manage</li><li><span>4</span>Create a server group</li><li><span>5</span>Connect this server to cloud services</li></ol></div></div><h4 class="sm-rh">ROLES AND SERVER GROUPS <span>Roles: 4 | Server groups: 1 | Servers total: 5</span></h4><div class="sm-tiles">${['AD DS', 'DNS', 'File and Storage Services', 'IIS', 'Local Server', 'All Servers'].map((n, i) => `<div class="sm-tile"><b><i></i>${n}<span>${i === 4 ? 1 : i === 5 ? 5 : 1}</span></b><p>Manageability</p><p>Events</p><p>Services</p><p>Performance</p><p>BPA results</p></div>`).join('')}</div>`;
    }
    const LABEL = s => s.replace(/([A-Z])/g, ' $1').replace(/^\w/, c => c.toUpperCase());
    R.serverToolDialog = (win, tool) => toolDialog(win, tool);
    function toolDialog(win, tool) {
      const list = technical().filter(t => toolFor(t) === tool && !R.serverTools?.[tool]?.handles(t));
      let sel = list.find(t => !done(t.id))?.id || list[0]?.id;
      const dlg = dialog({id: 'smtool', title: tool, owner: win, width: 640, icon: 'admin', html: `<div class="smt"><div class="smt-tree"><b>${esc(tool)}</b><span>DC01 (local)</span><div data-smt-list></div></div><div class="smt-pane" data-smt-pane></div></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        dlg.querySelector('[data-smt-list]').innerHTML = list.map(t => `<button type="button" data-smt-task="${t.id}" class="${sel === t.id ? 'sel' : ''}">${done(t.id) ? '✔ ' : ''}${esc(t.title)}</button>`).join('');
        $$('[data-smt-task]', dlg).forEach(b => b.onclick = () => { sel = b.dataset.smtTask; draw(); });
        const t = list.find(x => x.id === sel), pane = dlg.querySelector('[data-smt-pane]');
        if (!t) { pane.innerHTML = '<p class="rt-note">Nothing to configure.</p>'; return; }
        pane.innerHTML = `<div class="rt-tabs"><button type="button" class="on">Properties</button></div><div class="rt-tabpage"><p><b>${esc(t.title)}</b></p>${t.evidence?.length ? `<table class="rt-grid">${t.evidence.map(r => `<tr>${r.map(c => `<td>${esc(String(c).replace(/<[^>]+>/g, ''))}</td>`).join('')}</tr>`).join('')}</table>` : ''}${t.fields.map(([k, l, type, opts]) => `<label class="rt-row2"><span>${esc(LABEL(l))}:</span><select data-smt-f="${k}"><option value=""></option>${(type === 'select' ? opts : R.choices(k, t.expected[k])).map(o => `<option>${esc(o)}</option>`).join('')}</select></label>`).join('')}<p class="rt-note" data-smt-msg></p></div><div class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="apply">Apply</button></div>`;
        const apply = () => {
          const values = Object.fromEntries(t.fields.map(([k]) => [k, (pane.querySelector(`[data-smt-f="${k}"]`)?.value || '').trim()]));
          const msg = pane.querySelector('[data-smt-msg]');
          if (t.fields.some(([k]) => !values[k])) { msg.textContent = 'Fill in every setting before applying.'; return false; }
          const r = commitTask(t, values); msg.textContent = r.ok ? 'The settings were applied and verified.' : (r.text || 'The settings were applied but did not resolve the issue.'); draw(); return r.ok;
        };
        pane.querySelector('[data-rt-act=apply]').onclick = apply;
        pane.querySelector('[data-rt-act=ok]').onclick = () => { apply(); };
      };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('smtool');
      draw();
    }
    function plan(t) {
      const W = '.vm-window[data-app="server"]';
      const openTools = (text, cmd) => ({text, ops: [{op: 'click', sel: `${W} [data-sm-menu="tools"]`}, {op: 'click', sel: `.rt-menu [data-rt-cmd="${cmd}"]`}]});
      if (isRecord(t)) return sdPlan(t, openTools(`In ${code('Server Manager')}, open the ${code('Tools')} menu (top right) and choose ${code('IT Service Desk (Incidents and Changes)')}.`, 'sd'));
      const tool = toolFor(t), o = openTools(`In ${code('Server Manager')}, open ${code('Tools')} and choose ${code(tool)}.`, 'tool:' + tool);
      const replica = R.serverTools?.[tool]; if (replica?.handles(t)) return replica.plan(t, o);
      if (tool === 'Cloud Management Console' && R.cloudPlan) return [{action: 'ui', taskId: t.id, app: 'server', text: o.text, ops: o.ops}, ...R.cloudPlan(t)];
      return [
        {action: 'ui', taskId: t.id, app: 'server', text: o.text, ops: o.ops},
        {action: 'ui', taskId: t.id, app: 'server', text: `${R.serverTools?.[tool] && technical().some(x => R.serverTools[tool].handles(x)) ? `In Actions click ${code('Other recovery tasks...')}. ` : ''}Select ${code(t.title)} in the left pane and set:<ul>${t.fields.map(([k, l]) => `<li>${esc(LABEL(l))}: ${code(t.expected[k])}</li>`).join('')}</ul>Click ${code('OK')}, then ${code('Close')}.`, ops: [...(R.serverTools?.[tool] && technical().some(x => R.serverTools[tool].handles(x)) ? [{op: 'click', sel: '[data-rt-more]'}] : []), {op: 'click', sel: `[data-smt-task="${t.id}"]`}, ...t.fields.map(([k, , type]) => ({op: 'select', sel: `.rt-dlg[data-rt-dlg="smtool"] [data-smt-f="${k}"]`, value: t.expected[k]})), {op: 'click', sel: '.rt-dlg[data-rt-dlg="smtool"] [data-rt-act="ok"]'}, {op: 'click', sel: '.rt-dlg[data-rt-dlg="smtool"] footer [data-rt-act="close"]'}]}
      ];
    }
    return {render, plan};
  })());
})();
