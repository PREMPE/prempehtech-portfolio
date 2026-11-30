/* Real-tool workflows, batch 5: AWS-style Management Console and a security operations portal.
   Both are web consoles in a browser frame: a service/section menu, resource tables, an Actions menu
   and full-page forms with the console's own wording. Submitting a form runs the lab's task check. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui) return;
  const {msgbox, menu, esc, code, $, $$, norm, commit, tasksOf, done} = R.ui;
  const lab = () => window.PrempehDesktopLab, rt = () => lab().getRuntime();
  const TOGGLES = [['Enabled', 'Disabled'], ['Yes', 'No'], ['Blocked', 'Allowed'], ['Required', 'Optional'], ['Inactive', 'Active'], ['Fenced', 'Writable']];
  const ctlKind = (k, type, ex) => {
    const v = String(ex ?? '');
    if (type === 'select') return {};
    const pair = TOGGLES.find(p => p.includes(v)); if (pair) return {toggle: true, pair};
    if (/^\d+$/.test(v)) return {number: true};
    if (/^(name|cidr|path|prefix|bucket|budget|dataset)$/i.test(k) || /^(\d+\.){3}\d+\/\d+$/.test(v)) return {text: k === 'cidr' ? '10.0.0.0/24' : k === 'path' ? '/health' : ''};
    return {};
  };
  const pretty = s => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, c => c.toUpperCase());
  function commitTask(t, values) {
    if (!document.querySelector(`#vmDesktop .vm-window[data-app="${t.app}"]`)) {
      // Record against the owning console without stealing focus from the web console.
      const active = document.activeElement; lab().openApp(t.app);
      document.querySelector(`#vmDesktop .vm-window[data-app="${t.app}"] .vm-min`)?.click(); active?.focus?.();
    }
    commit(t, values);
    const fb = document.querySelector(`.vm-window[data-app="${t.app}"] [data-feedback="${t.id}"]`);
    return {ok: done(t.id), text: fb?.textContent || ''};
  }

  /* -------------------------------------------------------------- generic web portal */
  function portal(cfg) {
    const S = win => win._rtPortal ||= {page: 'home', flash: null};
    const svcOf = t => cfg.services.find(s => s.match(t)) || cfg.services[cfg.services.length - 1];
    function render(win) {
      const st = S(win), body = win.querySelector('.vm-app-body'); if (!body) return;
      let root = body.querySelector(':scope > .rt-root');
      if (!root) { root = document.createElement('div'); root.className = `rt-root rt-browser rt-portal ${cfg.cls}`; body.prepend(root); }
      const tasks = cfg.tasks(), svc = cfg.services.find(s => s.id === st.page), form = st.page.startsWith('form:') && tasks.find(t => t.id === st.page.slice(5));
      const crumb = form ? [svcOf(form).label, cfg.actionLabel(form)] : svc ? [svc.label] : [cfg.homeLabel];
      root.innerHTML = `<div class="rt-chrome"><div class="rt-chrome-tab"><i></i>${esc(crumb[crumb.length - 1])} | ${esc(cfg.product)}</div><div class="rt-chrome-bar"><span class="rt-lock"></span><span class="rt-url">${esc(cfg.url(st.page, form))}</span></div></div>
        ${cfg.top(st)}
        <div class="pt-body"><nav class="pt-nav">${cfg.navHead || ''}<button type="button" data-pt-go="home" class="${st.page === 'home' ? 'on' : ''}">${esc(cfg.homeLabel)}</button>${cfg.services.map(s => `<button type="button" data-pt-go="${s.id}" class="${(svc || (form && svcOf(form)))?.id === s.id ? 'on' : ''}">${esc(s.label)}</button>`).join('')}</nav>
        <main class="pt-main"><div class="pt-crumbs">${[cfg.homeLabel, ...crumb.filter(c => c !== cfg.homeLabel)].map((c, i, a) => i < a.length - 1 ? `<button type="button" data-pt-crumb="${i}">${esc(c)}</button> &gt; ` : `<span>${esc(c)}</span>`).join('')}</div>
        ${st.flash ? `<div class="pt-flash ${st.flash.ok ? 'ok' : 'bad'}">${esc(st.flash.text)}<button type="button" data-pt-dismiss>×</button></div>` : ''}
        ${form ? formPage(form) : svc ? servicePage(svc, tasks.filter(t => svcOf(t) === svc)) : homePage(tasks)}</main></div>`;
      wire(win, root, tasks);
    }
    function homePage(tasks) {
      const used = cfg.services.filter(s => tasks.some(t => svcOf(t) === s));
      return `<h1>${esc(cfg.homeTitle)}</h1><div class="pt-cards">${(used.length ? used : cfg.services.slice(0, 4)).map(s => `<button type="button" class="pt-card" data-pt-go="${s.id}"><b>${esc(s.label)}</b><span>${esc(s.desc || '')}</span></button>`).join('')}</div>${cfg.homeExtra ? cfg.homeExtra() : ''}`;
    }
    function servicePage(svc, tasks) {
      const rows = cfg.rows(svc, tasks);
      const creates = tasks.filter(t => cfg.isCreate(t));
      return `<div class="pt-titlebar"><h1>${esc(svc.title || svc.label)} <small>(${rows.length})</small></h1><div class="pt-tools"><button type="button" data-pt-refresh title="Refresh">⟳</button><button type="button" data-pt-actions>Actions ▾</button>${creates.map(t => `<button type="button" class="pt-primary" data-pt-form="${t.id}">${esc(cfg.actionLabel(t))}</button>`).join('')}</div></div>
        <div class="pt-search"><input placeholder="Find resources" aria-label="Find resources"></div>
        <table class="pt-table"><tr><th></th>${(svc.cols || ['Name', 'State', 'Details']).map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map((r, i) => `<tr data-pt-row="${i}"><td><input type="radio" name="ptrow" aria-label="Select ${esc(r[0])}"></td>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="6" class="pt-empty">No resources to display.</td></tr>`}</table>
        ${tasks.some(t => !cfg.isCreate(t)) ? `<p class="pt-hint">Select a resource, then use <b>Actions</b> to change it.</p>` : ''}`;
    }
    function control(k, type, opts, ex) {
      const kind = ctlKind(k, type, ex);
      if (kind.toggle) return `<span class="pt-radios">${kind.pair.map(o => `<label><input type="radio" name="pt-${k}" data-pt-f="${k}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</span>`;
      if (kind.number) return `<input type="number" min="0" data-pt-f="${k}">`;
      if (kind.text != null) return `<input data-pt-f="${k}" placeholder="${esc(kind.text)}">`;
      const list = type === 'select' ? opts : (R.choices ? R.choices(k, ex) : [ex]);
      return `<select data-pt-f="${k}"><option value="">Choose an option</option>${list.map(o => `<option>${esc(o)}</option>`).join('')}</select>`;
    }
    function formPage(t) {
      const ok = done(t.id);
      return `<h1>${esc(cfg.actionLabel(t))}</h1><p class="pt-sub">${esc(t.title)}</p>${t.evidence?.length ? `<div class="pt-panel"><h2>Current state</h2><table class="pt-table">${t.evidence.map(r => `<tr>${r.map(c => `<td>${esc(String(c).replace(/<[^>]+>/g, ''))}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}
        <div class="pt-panel"><h2>${esc(cfg.panelTitle(t))}</h2><div class="pt-form">${t.fields.map(([k, l, type, opts]) => `<label><b>${esc(cfg.fieldLabel(k, l))}</b>${cfg.hint?.(k) ? `<small>${esc(cfg.hint(k))}</small>` : ''}${control(k, type, opts, t.expected[k])}</label>`).join('')}</div></div>
        <div class="pt-formbtns">${ok ? '<span class="pt-done">✔ Completed</span>' : ''}<button type="button" data-pt-cancel>Cancel</button><button type="button" class="pt-primary" data-pt-submit="${t.id}">${esc(cfg.submitLabel(t))}</button></div>`;
    }
    function wire(win, root, tasks) {
      const st = S(win), go = p => { st.page = p; st.flash = null; render(win); };
      $$('[data-pt-go]', root).forEach(b => b.onclick = () => go(b.dataset.ptGo));
      $$('[data-pt-crumb]', root).forEach(b => b.onclick = () => go(+b.dataset.ptCrumb === 0 ? 'home' : st.page.startsWith('form:') ? svcOf(tasks.find(t => t.id === st.page.slice(5))).id : st.page));
      $$('[data-pt-form]', root).forEach(b => b.onclick = () => go('form:' + b.dataset.ptForm));
      root.querySelector('[data-pt-dismiss]')?.addEventListener('click', () => { st.flash = null; render(win); });
      root.querySelector('[data-pt-refresh]')?.addEventListener('click', () => render(win));
      cfg.wireTop?.(win, root, st, go);
      $$('[data-pt-row]', root).forEach(r => r.onclick = () => { $$('[data-pt-row]', root).forEach(x => x.classList.toggle('sel', x === r)); r.querySelector('input').checked = true; });
      const act = root.querySelector('[data-pt-actions]');
      if (act) act.onclick = () => {
        const svc = cfg.services.find(s => s.id === st.page), list = tasks.filter(t => svcOf(t) === svc && !cfg.isCreate(t)), b = act.getBoundingClientRect();
        menu(b.left, b.bottom, [...list.map(t => ({cmd: 'form:' + t.id, label: cfg.actionLabel(t)})), ...(list.length ? ['-'] : []), ...cfg.decoys.map(d => ({cmd: 'decoy', label: d}))], cmd => {
          if (cmd === 'decoy') msgbox(cfg.product, 'That action isn’t needed for this ticket.', {owner: win}); else go(cmd);
        });
      };
      root.querySelector('[data-pt-cancel]')?.addEventListener('click', () => go(svcOf(tasks.find(t => t.id === st.page.slice(5))).id));
      const sub = root.querySelector('[data-pt-submit]');
      if (sub) sub.onclick = () => {
        const t = tasks.find(x => x.id === sub.dataset.ptSubmit), values = {};
        for (const [k] of t.fields) { const el = root.querySelector(`[data-pt-f="${k}"]`); values[k] = el?.type === 'radio' ? (root.querySelector(`[data-pt-f="${k}"]:checked`)?.value || '') : (el?.value || '').trim(); }
        const missing = t.fields.filter(([k]) => !values[k]);
        if (missing.length) { st.flash = {ok: false, text: 'Required fields are missing: ' + missing.map(([k, l]) => cfg.fieldLabel(k, l)).join(', ')}; render(win); return; }
        const r = commitTask(t, values);
        st.flash = {ok: r.ok, text: r.ok ? cfg.successText(t) : (r.text || 'The change was rejected. Review the ticket and the current state.')};
        if (r.ok) st.page = svcOf(t).id;
        render(win);
      };
    }
    function plan(t, app) {
      const W = `.vm-window[data-app="${cfg.app}"]`, svc = svcOf(t), steps = [], add = (text, ops) => steps.push({action: 'ui', taskId: t.id, app: app || t.app, text, ops});
      add(`In ${code(cfg.product)}, open ${code(svc.label)} from the navigation menu.`, [{op: 'click', sel: `${W} .pt-nav [data-pt-go="${svc.id}"]`}]);
      if (cfg.isCreate(t)) add(`Click ${code(cfg.actionLabel(t))}.`, [{op: 'click', sel: `${W} [data-pt-form="${t.id}"]`}]);
      else add(`Select the affected resource, open ${code('Actions')} and choose ${code(cfg.actionLabel(t))}.`, [{op: 'click', sel: `${W} [data-pt-row="0"]`}, {op: 'click', sel: `${W} [data-pt-actions]`}, {op: 'click', sel: `.rt-menu [data-rt-cmd="form:${t.id}"]`}]);
      add(`Set:<ul>${t.fields.map(([k, l, type]) => `<li>${esc(cfg.fieldLabel(k, l))}: ${ctlKind(k, type, t.expected[k]).toggle ? 'choose ' + code(t.expected[k]) : code(t.expected[k])}</li>`).join('')}</ul>Click ${code(cfg.submitLabel(t))}.`, [...t.fields.map(([k, , type]) => { const kind = ctlKind(k, type, t.expected[k]); return kind.toggle ? {op: 'check', sel: `${W} [data-pt-f="${k}"][value="${t.expected[k]}"]`} : {op: kind.number || kind.text != null ? 'fill' : 'select', sel: `${W} [data-pt-f="${k}"]`, value: t.expected[k]}; }), {op: 'click', sel: `${W} [data-pt-submit="${t.id}"]`}]);
      return steps;
    }
    return {render, plan, svcOf};
  }

  /* -------------------------------------------------------------- AWS-style Management Console */
  const cloudServer = t => t.app === 'server' && R.isRecord && !R.isRecord(t) && R.serverToolFor?.(t) === 'Cloud Management Console';
  const cloudTasks = () => rt().current.data.tasks.filter(t => (t.app === 'cloudconsole' && t.type === 'form') || cloudServer(t));
  const keys = t => t.fields.map(f => f[0]).join(' ') + ' ' + t.title;
  const SVC = [
    {id: 'ec2', label: 'EC2', title: 'Instances', desc: 'Virtual servers in the cloud', cols: ['Name', 'Instance state', 'Instance type', 'Availability Zone'], match: t => t.service === 'compute' || /instance|ami|capacity|desired|zones|replicas|rollout|node|readiness|health check|target group|health/i.test(keys(t)) && t.service !== 'network'},
    {id: 'vpc', label: 'VPC', title: 'Your VPCs', desc: 'Isolated cloud resources', cols: ['Name', 'State', 'IPv4 CIDR', 'Details'], match: t => t.service === 'network' || /subnet|cidr|route|endpoint|privateNetwork|routeAssociation/i.test(keys(t))},
    {id: 'iam', label: 'IAM', title: 'Roles', desc: 'Manage access to AWS resources', cols: ['Role name', 'Trusted entities', 'Last activity', 'Details'], match: t => t.service === 'identity' || /role|trust|principal|access key|disableKey|staticKeys|secretAccess|workload/i.test(keys(t))},
    {id: 's3', label: 'S3', title: 'Buckets', desc: 'Scalable storage in the cloud', cols: ['Name', 'Access', 'Region', 'Creation date'], match: t => t.service === 'storage' || /bucket|blockPublic|versioning/i.test(keys(t))},
    {id: 'cw', label: 'CloudWatch', title: 'Alarms', desc: 'Monitor resources and applications', cols: ['Name', 'State', 'Conditions', 'Actions'], match: t => t.service === 'monitor' || /alarm|threshold|evaluations|period|retentionDays|archiveAfter|retainDays|redaction|incidentLogs/i.test(keys(t))},
    {id: 'backup', label: 'AWS Backup', title: 'Recovery points', desc: 'Centralized backup and restore', cols: ['Recovery point', 'Status', 'Resource', 'Created'], match: t => t.service === 'recovery' || /snapshot|rpo|integrity|restore|recovery/i.test(keys(t))},
    {id: 'rds', label: 'RDS', title: 'Databases', desc: 'Managed relational databases', cols: ['DB identifier', 'Status', 'Role', 'Region & AZ'], match: t => /writer|database|fenc|settlement|region|publicAddress|db/i.test(keys(t))},
    {id: 'sm', label: 'Secrets Manager', title: 'Secrets', desc: 'Rotate and manage secrets', cols: ['Secret name', 'Description', 'Last retrieved', 'Rotation'], match: t => /secret|revoke|version/i.test(keys(t))},
    {id: 'kms', label: 'Key Management Service', title: 'Customer managed keys', desc: 'Create and control encryption keys', cols: ['Alias', 'Status', 'Key spec', 'Usage'], match: t => /\bkey\b|writeKey|encryption/i.test(keys(t))},
    {id: 'sqs', label: 'Simple Queue Service', title: 'Queues', desc: 'Managed message queues', cols: ['Name', 'Type', 'Messages available', 'Encryption'], match: t => /deadLetter|message|maxAttempts|worker|deduplication|idempotency|replayFilter|checkpoint|replay/i.test(keys(t))},
    {id: 'billing', label: 'Billing and Cost Management', title: 'Budgets', desc: 'Budgets and cost alerts', cols: ['Name', 'Budgeted', 'Forecasted', 'Alerts'], match: t => /budget|monthlyLimit|warningPercent|shutdown/i.test(keys(t))},
    {id: 'ssm', label: 'Systems Manager', title: 'Managed nodes', desc: 'Operate your infrastructure', cols: ['Node name', 'Ping status', 'Platform', 'Agent version'], match: () => true}
  ];
  const cloud = portal({
    app: 'cloudconsole', cls: 'rt-aws', product: 'AWS Management Console (Simulated)', homeLabel: 'Console Home', homeTitle: 'Console Home',
    navHead: '<div class="pt-navh">Services</div>',
    url: (p, form) => `https://ca-central-1.console.aws.example/${form ? form.service || 'ssm' : p === 'home' ? 'console/home' : p + '/home'}?region=ca-central-1`,
    top: () => `<div class="aws-top"><span class="aws-mark">☁</span><button type="button" data-aws-services>▦ Services</button><input class="aws-search" placeholder="Search                                     [Alt+S]" aria-label="Search services"><span class="aws-sp"></span><span>⚑</span><span>Canada (Central) ▾</span><span>student @ 1234-5678-9012 ▾</span></div><div class="aws-banner">Training account — simulated resources, no AWS account required, no charges.</div>`,
    wireTop: (win, root, st, go) => {
      root.querySelector('[data-aws-services]').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); menu(b.left, b.bottom, SVC.map(s => ({cmd: s.id, label: s.label})), go); };
      const q = root.querySelector('.aws-search'); q.onkeydown = e => { if (e.key !== 'Enter') return; const s = SVC.find(x => norm(x.label).includes(norm(q.value)) || norm(x.title).includes(norm(q.value))); if (s) go(s.id); };
    },
    services: SVC, tasks: cloudTasks,
    rows: (svc, tasks) => {
      const ev = tasks.flatMap(t => t.evidence || []).map(r => r.map(c => String(c).replace(/<[^>]+>/g, '')).slice(0, 4));
      if (ev.length) return ev;
      return ({ec2: [['WEB-01', 'Pending', 't3.micro', 'ca-central-1a'], ['bastion', 'Running', 't3.nano', 'ca-central-1a']], vpc: [['prod-vpc', 'Available', '10.20.0.0/16', 'vpc-0a12']], iam: [['AWSServiceRoleForSupport', 'AWS Service: support', '2 days ago', 'Service-linked']], s3: [['reports-archive', 'Objects can be public', 'ca-central-1', 'November 2, 2026']], cw: [['cpu-high', 'Insufficient data', 'CPUUtilization > 80', 'No notifications']], backup: [['snap-approved-01', 'Completed', 'vol-app', 'Nov 28, 2026']]}[svc.id]) || [['default', 'Active', '—', '—']];
    },
    isCreate: t => /^(Create|Launch|Restore|Publish|Stage)/.test(t.title),
    actionLabel: t => /^Launch/.test(t.title) ? 'Launch instances' : /^Create/.test(t.title) ? t.title.replace(/^Create (the |a |an )?/i, 'Create ') : t.title,
    panelTitle: t => /^Launch/.test(t.title) ? 'Name, image and instance type' : 'Settings',
    fieldLabel: (k, l) => ({ami: 'Application and OS Images (Amazon Machine Image)', type: 'Instance type', subnet: 'Subnet', min: 'Minimum capacity', desired: 'Desired capacity', max: 'Maximum capacity', zones: 'Availability Zones and subnets', topic: 'Send a notification to the following SNS topic', threshold: 'Threshold value', period: 'Period (seconds)', evaluations: 'Datapoints to alarm', public: 'Auto-assign public IP'}[k] || pretty(l)),
    hint: k => ({ami: 'Choose an image that matches the ticket.', min: 'Never fewer than this many instances.', topic: 'Who is notified when the alarm fires.'}[k]),
    submitLabel: t => /^Launch/.test(t.title) ? 'Launch instance' : /^Create/.test(t.title) ? 'Create' : 'Save changes',
    successText: t => `Successfully ${/^Launch/.test(t.title) ? 'initiated launch of instance' : /^Create/.test(t.title) ? 'created' : 'saved changes for'} "${t.title}".`,
    decoys: ['Manage tags', 'Delete', 'Monitor and troubleshoot']
  });
  R.cloudHandles = true;
  R.cloudPlan = t => cloud.plan(t, t.app);
  R.register('cloudconsole', {render: cloud.render, plan: t => cloud.plan(t)});

  /* -------------------------------------------------------------- Security operations portal */
  const secTasks = app => () => tasksOf(app);
  const SEC = app => [
    {id: 'incidents', label: 'Incidents & alerts', title: 'Incidents', cols: ['Incident name', 'Severity', 'Status', 'Impacted assets'], match: t => t.app === 'siem' || /classification|case|status/i.test(keys(t))},
    {id: 'devices', label: 'Assets ▸ Devices', title: 'Device inventory', cols: ['Device name', 'Risk level', 'Exposure level', 'Health state'], match: t => /host|device|group|network|blockedShare|isolate/i.test(keys(t))},
    {id: 'identities', label: 'Assets ▸ Identities', title: 'Identities', cols: ['User', 'Risk', 'Last seen', 'Domain'], match: t => /identity|user/i.test(keys(t))},
    {id: 'indicators', label: 'Settings ▸ Indicators', title: 'Indicators', cols: ['Indicator', 'Type', 'Action', 'Scope'], match: t => /source|block/i.test(keys(t))},
    {id: 'policies', label: 'Endpoints ▸ Configuration management', title: 'Endpoint security policies', cols: ['Policy name', 'Type', 'Assigned', 'Last modified'], match: () => true}
  ];
  const secPortal = app => portal({
    app, cls: 'rt-sec', product: app === 'siem' ? 'Security Operations Console' : 'Endpoint Security Portal', homeLabel: 'Home', homeTitle: 'Security operations',
    url: p => `https://security.corp.local/${p === 'home' ? 'homepage' : p}`,
    top: () => `<div class="sec-top"><span class="sec-grid">⠿</span><b>Security Operations</b><input placeholder="Search" aria-label="Search"><span class="aws-sp"></span><span>?</span><span>⚙</span><span class="sec-user">ST</span></div>`,
    homeExtra: () => `<div class="sec-kpis"><div><b>${tasksOf(app).filter(t => !done(t.id)).length}</b><span>Active incidents assigned to you</span></div><div><b>2</b><span>Devices at high risk</span></div><div><b>1</b><span>Users at risk</span></div></div>`,
    services: SEC(app), tasks: secTasks(app),
    rows: (svc, tasks) => {
      const ev = tasks.flatMap(t => t.evidence || []).map(r => r.map(c => String(c).replace(/<[^>]+>/g, '')).slice(0, 4));
      if (svc.id === 'incidents') return [[rt().current.data.title, 'High', 'Active', 'Multiple'], ...ev.slice(0, 6)];
      if (svc.id === 'devices') return [...new Set(tasks.flatMap(t => [t.expected.host, t.expected.device, t.expected.group]).filter(Boolean))].map(h => [h, 'High', 'Medium', 'Active']).concat([['FIN-PC02', 'Low', 'Low', 'Active'], ['HR-LT11', 'None', 'Low', 'Active']]);
      return ev.length ? ev : [['—', '—', '—', '—']];
    },
    isCreate: t => /^(Create|Add)/.test(t.title),
    actionLabel: t => /isolat|contain/i.test(t.title) ? t.title.replace(/^Contain/, 'Contain:').replace(/^Isolate/, 'Isolate device:') : t.app === 'siem' ? 'Manage incident: ' + t.title : t.title,
    panelTitle: () => 'Response details',
    fieldLabel: (k, l) => ({host: 'Device', mode: 'Isolation type', response: 'Response action', evidence: 'Evidence handling', classification: 'Classification', status: 'Incident status', case: 'Incident ID', scanner: 'Scanner alert assessment'}[k] || pretty(l)),
    hint: k => ({mode: 'Isolation keeps the device connected to the security service so investigation can continue.'}[k]),
    submitLabel: t => /isolat|contain/i.test(t.title) ? 'Confirm' : 'Save',
    successText: t => `Action submitted: ${t.title}.`,
    decoys: ['Run antivirus scan', 'Collect investigation package', 'Restrict app execution', 'Initiate Live Response session']
  });
  for (const app of ['siem', 'endpoint']) { const p = secPortal(app); R.register(app, {render: p.render, plan: t => p.plan(t)}); }
})();
