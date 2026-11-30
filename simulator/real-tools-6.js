/* Real-tool workflows, round 6: full replicas of specialised Windows Server tools opened from
   Server Manager ▸ Tools — File and Storage Services shares, Task Scheduler, WSUS, IIS Manager and
   Failover Cluster Manager — plus Windows Time configured with real w32tm commands. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui || !R.commitTask) return;
  const {dialog, closeDialog, msgbox, menu, esc, code, $, $$, norm, tasksOf, done} = R.ui;
  const lab = () => window.PrempehDesktopLab, rt = () => lab().getRuntime();
  const T = id => rt().current.data.tasks.find(t => t.id === id);
  const has = id => !!T(id) && T(id).app === 'server';
  R.serverTools ||= {};
  const store = win => win._rtSt6 ||= {};
  const report = (dlg, r, okText) => { const m = dlg.querySelector('[data-r6-msg]'); if (m) { m.className = 'r6-msg ' + (r.ok ? 'good' : 'bad'); m.textContent = r.ok ? okText : (r.text || 'The change was saved but does not resolve the ticket yet.'); } };
  const step = (t, text, ops) => ({action: 'ui', taskId: t.id, app: 'server', text, ops});
  const D = id => `.rt-dlg[data-rt-dlg="${id}"]`;
  const okMsg = {op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'};

  /* ======================================================= File and Storage Services: share + NTFS permissions */
  (() => {
    const IDS = ['s1perm', 'i2share', 'sysacl', 'integrated7fix1'];
    const shareFor = id => ({s1perm: 'Finance', i2share: 'Branch', sysacl: 'PAYROLL-DATA', integrated7fix1: 'Clinic-Documents'})[id];
    const BASE_NTFS = [['Administrators', 'Full control'], ['SYSTEM', 'Full control'], ['CREATOR OWNER', 'Special'], ['Users', 'Read & execute']];
    const LEVELS = ['Full control', 'Modify', 'Read & execute', 'List folder contents', 'Read', 'Write'];
    const level = v => /full/i.test(v) ? 'Full Control' : /modify|change/i.test(v) ? 'Modify' : 'Read';
    function shares(win) {
      const st = store(win);
      return st.shares ||= ['Finance', 'Branch', 'PAYROLL-DATA', 'Clinic-Documents', 'PROJECTS', 'NETLOGON', 'SYSVOL'].map(n => ({name: n, path: n === 'NETLOGON' || n === 'SYSVOL' ? `C:\\Windows\\SYSVOL\\sysvol\\corp.local${n === 'NETLOGON' ? '\\scripts' : ''}` : `D:\\Shares\\${n}`, share: [['Everyone', 'Read']], ntfs: BASE_NTFS.map(a => [...a])}));
    }
    function open(win) {
      const list = shares(win); let sel = null;
      const dlg = dialog({id: 'fs', title: 'Server Manager • File and Storage Services', owner: win, width: 760, icon: 'serverops', html: `<div class="r6-sm"><nav><b>File and Storage Services</b><span>Servers</span><span>Volumes</span><span>Disks</span><span>Storage Pools</span><span class="on">Shares</span><span>iSCSI</span><span>Work Folders</span></nav><div><div class="r6-h"><b>SHARES</b><span>All shares | ${list.length} total</span><button type="button" data-fs-tasks>TASKS ▾</button></div><table class="rt-grid r6-table"><tr><th>Share</th><th>Local Path</th><th>Protocol</th><th>Availability Type</th></tr>${list.map(s => `<tr data-fs-share="${esc(s.name)}"><td><i class="rt-ad-share"></i>${esc(s.name)}</td><td>${esc(s.path)}</td><td>SMB</td><td>Not Clustered</td></tr>`).join('')}</table><p class="rt-note">Right-click a share and choose Properties to change share and NTFS permissions.</p></div></div><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      $$('[data-fs-share]', dlg).forEach(r => {
        r.onclick = () => { sel = r.dataset.fsShare; $$('[data-fs-share]', dlg).forEach(x => x.classList.toggle('sel', x === r)); };
        r.ondblclick = () => props(win, list.find(s => s.name === r.dataset.fsShare));
        r.oncontextmenu = e => { e.preventDefault(); r.onclick(); menu(e.clientX, e.clientY, [{cmd: 'open', label: 'Open Share'}, {cmd: 'stop', label: 'Stop Sharing'}, '-', {cmd: 'props', label: 'Properties'}], cmd => { if (cmd === 'props') props(win, list.find(s => s.name === sel)); else if (cmd === 'stop') msgbox('Stop Sharing', 'Stopping this share would disconnect users. The share was kept.', {owner: dlg, icon: 'warn'}); else msgbox('Shares', 'Opened \\\\FS01\\' + sel + ' in File Explorer.', {owner: dlg}); }); };
      });
      dlg.querySelector('[data-fs-tasks]').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); menu(b.left, b.bottom, [{cmd: 'new', label: 'New Share...'}, {cmd: 'refresh', label: 'Refresh'}], () => msgbox('New Share Wizard', 'All shares needed for this ticket already exist.', {owner: dlg})); };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('fs');
    }
    function props(win, s) {
      if (!s) return;
      let page = 'perm';
      const dlg = dialog({id: 'fs-props', title: `${s.name} Properties`, owner: $(D('fs')), width: 620, html: `<div class="r6-wiz"><nav>${[['general', 'General'], ['perm', 'Permissions'], ['settings', 'Settings'], ['mgmt', 'Management Properties']].map(([p, l]) => `<button type="button" data-fs-page="${p}">${l}</button>`).join('')}</nav><div data-fs-body></div></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      const draw = () => {
        $$('[data-fs-page]', dlg).forEach(b => b.classList.toggle('on', b.dataset.fsPage === page));
        const b = dlg.querySelector('[data-fs-body]');
        b.innerHTML = page === 'perm' ? `<h3>Permissions</h3><p>Permissions to access the files on a share are set using a combination of folder permissions, share permissions, and, optionally, a central access policy.</p><p><b>Share permissions:</b> ${s.share.map(a => esc(a[0]) + ' ' + esc(a[1] === 'Change' ? 'Change' : a[1])).join(', ')}</p><p><b>Folder permissions:</b></p><table class="rt-grid"><tr><th>Type</th><th>Principal</th><th>Access</th><th>Applies To</th></tr>${s.ntfs.map(a => `<tr><td>Allow</td><td>${esc(a[0])}</td><td>${esc(a[1])}</td><td>This folder, subfolders and files</td></tr>`).join('')}</table><div class="rt-right"><button type="button" data-fs-custom>Customize permissions...</button></div>` : page === 'general' ? `<h3>General</h3><dl class="rt-kv"><dt>Server Name:</dt><dd>FS01</dd><dt>Share name:</dt><dd>${esc(s.name)}</dd><dt>Local path:</dt><dd>${esc(s.path)}</dd><dt>Protocol:</dt><dd>SMB</dd></dl>` : page === 'settings' ? `<h3>Settings</h3><label class="rt-check"><input type="checkbox"> Enable access-based enumeration</label><label class="rt-check"><input type="checkbox" checked> Allow caching of share</label><label class="rt-check"><input type="checkbox"> Encrypt data access</label>` : `<h3>Management Properties</h3><p>Folder usage: User Files</p>`;
        b.querySelector('[data-fs-custom]')?.addEventListener('click', () => advanced(win, s, draw));
      };
      $$('[data-fs-page]', dlg).forEach(x => x.onclick = () => { page = x.dataset.fsPage; draw(); });
      const apply = () => evaluate(win, s, dlg);
      dlg.querySelector('[data-rt-act=apply]').onclick = apply;
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { apply(); closeDialog('fs-props'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('fs-props');
      draw();
    }
    function advanced(win, s, redraw) {
      let tab = 'perm', ntfs = s.ntfs.map(a => [...a]), share = s.share.map(a => [...a]), sel = null;
      const dlg = dialog({id: 'fs-adv', title: `Advanced Security Settings for ${s.name}`, owner: $(D('fs-props')), width: 600, html: `<div class="rt-pad"><dl class="rt-kv"><dt>Name:</dt><dd>${esc(s.path)}</dd><dt>Owner:</dt><dd>Administrators (FS01\\Administrators)</dd></dl></div><div class="rt-tabs"><button type="button" data-fs-tab="perm" class="on">Permissions</button><button type="button" data-fs-tab="share">Share</button><button type="button" data-fs-tab="audit">Auditing</button><button type="button" data-fs-tab="eff">Effective Access</button></div><div class="rt-tabpage" data-fs-adv></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button><button type="button" data-rt-act="apply">Apply</button></footer>`});
      const draw = () => {
        $$('[data-fs-tab]', dlg).forEach(b => b.classList.toggle('on', b.dataset.fsTab === tab));
        const list = tab === 'share' ? share : ntfs, pane = dlg.querySelector('[data-fs-adv]');
        if (tab === 'audit' || tab === 'eff') { pane.innerHTML = '<p class="rt-note">Not needed for this ticket.</p>'; return; }
        pane.innerHTML = `<p>${tab === 'share' ? 'To modify share permissions, select the entry and click Edit.' : 'For additional information, double-click a permission entry. To modify a permission entry, select the entry and click Edit.'}</p><table class="rt-grid rt-pick">${list.map(a => `<tr data-fs-ace="${esc(a[0])}" class="${sel === a[0] ? 'sel' : ''}"><td>Allow</td><td>${esc(a[0])}</td><td>${esc(a[1])}</td></tr>`).join('')}</table><div class="rt-inline-btns"><button type="button" data-fs-add>Add</button><button type="button" data-fs-remove>Remove</button><button type="button" data-fs-edit>Edit</button></div>`;
        $$('[data-fs-ace]', pane).forEach(r => { r.onclick = () => { sel = r.dataset.fsAce; draw(); }; r.ondblclick = () => entry(sel); });
        pane.querySelector('[data-fs-add]').onclick = () => entry(null);
        pane.querySelector('[data-fs-edit]').onclick = () => sel && entry(sel);
        pane.querySelector('[data-fs-remove]').onclick = () => { if (!sel) return; if (['Administrators', 'SYSTEM'].includes(sel)) { msgbox('Windows Security', 'Removing this entry would lock administrators out. It was kept.', {owner: dlg, icon: 'warn'}); return; } const l = tab === 'share' ? share : ntfs; l.splice(l.findIndex(a => a[0] === sel), 1); sel = null; draw(); };
      };
      const entry = who => {
        const isShare = tab === 'share', cur = (isShare ? share : ntfs).find(a => a[0] === who);
        const e = dialog({id: 'fs-entry', title: `Permission Entry for ${s.name}`, owner: dlg, width: 520, html: `<div class="rt-pad"><label class="rt-row2"><span>Principal:</span><span class="rt-split"><input data-fs-who value="${esc(who || '')}" ${who ? 'disabled' : ''} placeholder="Type a user or group name"><button type="button" data-fs-check ${who ? 'disabled' : ''}>Check Names</button></span></label><label class="rt-row2"><span>Type:</span><select><option>Allow</option><option>Deny</option></select></label>${isShare ? '' : '<label class="rt-row2"><span>Applies to:</span><select><option>This folder, subfolders and files</option><option>This folder only</option></select></label>'}<fieldset><legend>Basic permissions:</legend>${(isShare ? ['Full Control', 'Change', 'Read'] : LEVELS).map((l, i) => `<label class="rt-check"><input type="checkbox" data-fs-lv="${i}" ${cur && (isShare ? ['Full Control', 'Change', 'Read'].indexOf(cur[1]) <= i && ['Full Control', 'Change', 'Read'].indexOf(cur[1]) >= 0 : LEVELS.indexOf(cur[1]) >= 0 && implied(LEVELS.indexOf(cur[1]), i)) ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        const boxes = $$('[data-fs-lv]', e);
        boxes.forEach(c => c.onchange = () => { const i = +c.dataset.fsLv; if (c.checked) boxes.forEach(x => { if (isShare ? +x.dataset.fsLv > i : implied(i, +x.dataset.fsLv)) x.checked = true; }); else boxes.forEach(x => { if (isShare ? +x.dataset.fsLv < i : implied(+x.dataset.fsLv, i)) x.checked = false; }); });
        const known = ['Accounting', 'Finance', 'Payroll-Staff', 'Branch-Users', 'Clinic-Staff', 'Project-Staff', 'Domain Users', 'Domain Admins', 'Everyone', 'Authenticated Users', 'Users', 'HR', 'jlee'];
        e.querySelector('[data-fs-check]').onclick = () => { const i = e.querySelector('[data-fs-who]'), k = known.find(x => norm(x) === norm(i.value.replace(/^corp\\/i, ''))); if (!k) { msgbox('Name Not Found', `An object named "${i.value}" cannot be found. Check the name and try again.`, {owner: e, icon: 'error'}); return; } i.value = k; i.style.textDecoration = 'underline'; };
        e.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('fs-entry');
        e.querySelector('[data-rt-act=ok]').onclick = () => {
          const name = who || e.querySelector('[data-fs-who]').value.trim().replace(/^corp\\/i, ''), k = known.find(x => norm(x) === norm(name));
          if (!k) { msgbox('Windows Security', 'Select a principal and click Check Names first.', {owner: e, icon: 'warn'}); return; }
          const checked = boxes.filter(c => c.checked).map(c => +c.dataset.fsLv);
          if (!checked.length) { msgbox('Windows Security', 'Select at least one permission.', {owner: e, icon: 'warn'}); return; }
          const lv = isShare ? ['Full Control', 'Change', 'Read'][Math.min(...checked)] : LEVELS[Math.min(...checked)];
          const l = isShare ? share : ntfs, x = l.find(a => a[0] === k); if (x) x[1] = lv; else l.push([k, lv]);
          sel = k; closeDialog('fs-entry'); draw();
        };
      };
      $$('[data-fs-tab]', dlg).forEach(b => b.onclick = () => { tab = b.dataset.fsTab; sel = null; draw(); });
      const save = () => { s.ntfs = ntfs.map(a => [...a]); s.share = share.map(a => [...a]); redraw(); };
      dlg.querySelector('[data-rt-act=apply]').onclick = save;
      dlg.querySelector('[data-rt-act=ok]').onclick = () => { save(); closeDialog('fs-adv'); };
      dlg.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('fs-adv');
      draw();
    }
    // NTFS basic permissions imply lower ones: Full control > Modify > Read & execute > List folder contents / Read; Modify also includes Write.
    function implied(top, i) { if (top === 0) return true; if (top === 1) return i >= 1; if (top === 2) return [2, 3, 4].includes(i); if (top === 3) return [3, 4].includes(i); return top === i; }
    function evaluate(win, s, dlg) {
      const custom = s.ntfs.filter(a => !BASE_NTFS.some(b => b[0] === a[0]));
      for (const id of IDS) {
        const t = T(id); if (!t || done(id) || shareFor(id) !== s.name && id !== 'integrated7fix1') continue;
        const a = custom.slice(-1)[0]; if (!a) continue;
        let v;
        if (id === 'sysacl') { const sh = s.share.find(x => x[0] === a[0]); v = {group: a[0], share: sh ? level(sh[1]) : 'Read', ntfs: level(a[1])}; }
        else if (id === 'integrated7fix1') v = {share: s.name, group: a[0], permission: level(a[1])};
        else v = {principal: a[0], permission: level(a[1])};
        report(dlg, R.commitTask(t, v), 'Permissions applied. Access test passed.');
      }
    }
    R.serverTools['File and Storage Services'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, s = shareFor(t.id) || ex.share, who = ex.principal || ex.group, perm = ex.permission || ex.ntfs;
        const lv = LEVELS.findIndex(l => level(l) === perm);
        const steps = [step(t, o.text, o.ops),
          step(t, `Right-click the ${code(s)} share and choose ${code('Properties')}. On ${code('Permissions')} click ${code('Customize permissions...')}.`, [{op: 'rclick', sel: `[data-fs-share="${s}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: '[data-fs-custom]'}])];
        if (ex.share) steps.push(step(t, `On the ${code('Share')} tab click ${code('Add')}, type ${code(who)}, click ${code('Check Names')}, check ${code('Change')} (which the ticket calls Modify) and click ${code('OK')}.`, [{op: 'click', sel: '[data-fs-tab="share"]'}, {op: 'click', sel: '[data-fs-add]'}, {op: 'fill', sel: '[data-fs-who]', value: who}, {op: 'click', sel: '[data-fs-check]'}, {op: 'check', sel: '[data-fs-lv="1"]'}, {op: 'click', sel: `${D('fs-entry')} [data-rt-act="ok"]`}]));
        steps.push(step(t, `On the ${code('Permissions')} tab click ${code('Add')}, type ${code(who)}, click ${code('Check Names')}, check ${code(LEVELS[lv])} and click ${code('OK')}. Click ${code('OK')} to close Advanced Security Settings, then ${code('OK')} in the share properties.`, [{op: 'click', sel: '[data-fs-tab="perm"]'}, {op: 'click', sel: '[data-fs-add]'}, {op: 'fill', sel: '[data-fs-who]', value: who}, {op: 'click', sel: '[data-fs-check]'}, {op: 'check', sel: `[data-fs-lv="${lv}"]`}, {op: 'click', sel: `${D('fs-entry')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('fs-adv')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('fs-props')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('fs')} [data-rt-act="close"]`}]));
        return steps;
      }
    };
  })();

  /* ======================================================= Task Scheduler */
  (() => {
    const id = 'cyber9fix2';
    function open(win) {
      const st = store(win);
      st.ts ||= {host: 'DC01', tasks: {'APP-07': [['UpdateCheck', 'Ready', 'At log on of any user', 'C:\\ProgramData\\updchk\\upd.exe -silent'], ['GoogleUpdateTaskMachineCore', 'Ready', 'Daily at 3:00 AM', 'C:\\Program Files\\Google\\Update\\GoogleUpdate.exe /c'], ['DefenderScan', 'Ready', 'Weekly', 'MpCmdRun.exe -Scan -ScanType 1']], 'DC01': [['ADBackup', 'Ready', 'Daily at 1:00 AM', 'wbadmin start backup']]}};
      let sel = null;
      const dlg = dialog({id: 'ts', title: 'Task Scheduler', owner: win, width: 760, icon: 'admin', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b data-ts-root>Task Scheduler (${esc(st.ts.host)})</b><span class="sel">Task Scheduler Library</span><span class="d2">Microsoft</span></div><div><table class="rt-grid r6-table" data-ts-list></table><div class="r6-detail" data-ts-detail></div></div><aside class="r6-actions"><h4>Actions</h4><button type="button" data-ts-act="connect">Connect to Another Computer...</button><button type="button" data-ts-act="create">Create Basic Task...</button><button type="button" data-ts-act="import">Import Task...</button><button type="button" data-ts-act="history">Enable All Tasks History</button><button type="button" data-ts-act="refresh">Refresh</button></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        dlg.querySelector('[data-ts-root]').textContent = `Task Scheduler (${st.ts.host})`;
        const list = st.ts.tasks[st.ts.host] || [];
        dlg.querySelector('[data-ts-list]').innerHTML = `<tr><th>Name</th><th>Status</th><th>Triggers</th><th>Next Run Time</th><th>Last Run Result</th></tr>` + list.map(r => `<tr data-ts-task="${esc(r[0])}" class="${sel === r[0] ? 'sel' : ''}"><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${r[1] === 'Disabled' ? '' : '11/30/2026 3:00:00 AM'}</td><td>The operation completed successfully. (0x0)</td></tr>`).join('');
        const t = list.find(r => r[0] === sel);
        dlg.querySelector('[data-ts-detail]').innerHTML = t ? `<b>General</b><p>Name: ${esc(t[0])} · Location: \\ · Author: ${t[0] === 'UpdateCheck' ? 'APP-07\\temp-support' : 'NT AUTHORITY\\SYSTEM'}</p><p>Action: Start a program — ${esc(t[3])}</p>` : '';
        $$('[data-ts-task]', dlg).forEach(r => {
          r.onclick = () => { sel = r.dataset.tsTask; draw(); };
          r.oncontextmenu = e => { e.preventDefault(); sel = r.dataset.tsTask; draw(); const row = list.find(x => x[0] === sel); menu(e.clientX, e.clientY, [{cmd: 'run', label: 'Run'}, {cmd: 'end', label: 'End'}, {cmd: row[1] === 'Disabled' ? 'enable' : 'disable', label: row[1] === 'Disabled' ? 'Enable' : 'Disable'}, {cmd: 'export', label: 'Export...'}, {cmd: 'props', label: 'Properties'}, {cmd: 'delete', label: 'Delete'}], async cmd => {
            if (cmd === 'disable' || cmd === 'enable') { row[1] = cmd === 'disable' ? 'Disabled' : 'Ready'; draw(); commitState(); }
            else if (cmd === 'delete') { if (await msgbox('Task Scheduler', `Are you sure you want to delete this task?`, {owner: dlg, icon: 'warn', buttons: ['Yes', 'No']}) === 'Yes') { list.splice(list.indexOf(row), 1); st.ts.deleted = row[0]; sel = null; draw(); msgbox('Task Scheduler', 'The task was deleted. Deleting persistence destroys evidence the incident response team needed.', {owner: dlg, icon: 'warn'}); } }
            else if (cmd === 'run') msgbox('Task Scheduler', 'Running a suspicious persistence task would re-trigger the compromise. It was not run.', {owner: dlg, icon: 'warn'});
            else msgbox('Task Scheduler', 'Not needed for this ticket.', {owner: dlg});
          }); };
        });
      };
      const commitState = () => { const t = T(id); if (!t || done(id)) return; const row = (st.ts.tasks[st.ts.host] || []).find(r => r[0] === t.expected.task); if (!row) return; report(dlg, R.commitTask(t, {host: st.ts.host, task: row[0], state: row[1]}), 'Task disabled. Persistence stopped; evidence preserved.'); };
      $$('[data-ts-act]', dlg).forEach(b => b.onclick = () => {
        if (b.dataset.tsAct === 'connect') {
          const c = dialog({id: 'ts-connect', title: 'Select Computer', owner: dlg, width: 360, html: `<div class="rt-pad"><label class="rt-radio"><input type="radio" name="tsc"> Local computer</label><label class="rt-radio"><input type="radio" name="tsc" checked> Another computer:</label><input data-ts-host></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
          c.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('ts-connect');
          c.querySelector('[data-rt-act=ok]').onclick = () => { const h = c.querySelector('[data-ts-host]').value.trim().toUpperCase(); if (!st.ts.tasks[h]) { msgbox('Task Scheduler', `Task Scheduler cannot connect to "${h}". The network path was not found.`, {owner: c, icon: 'error'}); return; } st.ts.host = h; sel = null; closeDialog('ts-connect'); draw(); };
        } else if (b.dataset.tsAct === 'refresh') draw();
        else msgbox('Task Scheduler', 'Not needed for this ticket.', {owner: dlg});
      });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('ts');
      draw();
    }
    R.serverTools['Task Scheduler'] = {
      handles: t => t.id === id, open,
      plan: (t, o) => [step(t, o.text, o.ops),
        step(t, `In the Actions pane click ${code('Connect to Another Computer...')}, type ${code(t.expected.host)} and click ${code('OK')}.`, [{op: 'click', sel: '[data-ts-act="connect"]'}, {op: 'fill', sel: '[data-ts-host]', value: t.expected.host}, {op: 'click', sel: `${D('ts-connect')} [data-rt-act="ok"]`}]),
        step(t, `In ${code('Task Scheduler Library')}, select ${code(t.expected.task)}, read its action, then right-click it and choose ${code('Disable')} (do not delete it — it is evidence). Close Task Scheduler.`, [{op: 'click', sel: `[data-ts-task="${t.expected.task}"]`}, {op: 'rclick', sel: `[data-ts-task="${t.expected.task}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="disable"]'}, {op: 'click', sel: `${D('ts')} [data-rt-act="close"]`}])]
    };
  })();

  /* ======================================================= WSUS */
  (() => {
    const id = 'sysadmin7fix1';
    function open(win) {
      const st = store(win);
      st.wsus ||= {updates: [['KB-PT204', 'Security Update for line-of-business agent (KB-PT204)', 'Approved: Install', 'Critical'], ['KB-PT198', 'Cumulative Update for Windows Server 2019 (KB-PT198)', 'Approved: Install', 'Important'], ['KB-PT201', 'Servicing Stack Update (KB-PT201)', 'Approved: Install', 'Critical']], changed: new Set()};
      let sel = null;
      const dlg = dialog({id: 'wsus', title: 'Update Services', owner: win, width: 780, icon: 'admin', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Update Services</b><span>WSUS01</span><span class="d2 sel">Updates</span><span class="d3">All Updates</span><span class="d2">Computers</span><span class="d3">All Computers</span><span class="d3">Canary - APP-CANARY01</span><span class="d2">Downstream Servers</span><span class="d2">Reports</span></div><div><table class="rt-grid r6-table" data-wsus-list></table><p class="rt-note">Right-click an update and choose Approve... to change its approval for a computer group.</p></div><aside class="r6-actions"><h4>Actions</h4><button type="button">Search...</button><button type="button">Import Updates...</button><button type="button">New Update View...</button><button type="button">Refresh</button></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        dlg.querySelector('[data-wsus-list]').innerHTML = `<tr><th>Title</th><th>Classification</th><th>Installed/Not Applicable Percentage</th><th>Approval</th></tr>` + st.wsus.updates.map(u => `<tr data-wsus-kb="${u[0]}" class="${sel === u[0] ? 'sel' : ''}"><td>${esc(u[1])}</td><td>${u[3]}</td><td>100%</td><td>${esc(u[2])}</td></tr>`).join('');
        $$('[data-wsus-kb]', dlg).forEach(r => { r.onclick = () => { sel = r.dataset.wsusKb; draw(); }; r.oncontextmenu = e => { e.preventDefault(); sel = r.dataset.wsusKb; draw(); menu(e.clientX, e.clientY, [{cmd: 'approve', label: 'Approve...'}, {cmd: 'decline', label: 'Decline'}, {cmd: 'report', label: 'Status Report'}, {cmd: 'revision', label: 'Revision History'}], cmd => cmd === 'approve' ? approve(sel) : cmd === 'decline' ? (st.wsus.updates.find(u => u[0] === sel)[2] = 'Declined', st.wsus.changed.add(sel), draw()) : msgbox('Update Services', 'Not needed for this ticket.', {owner: dlg})); }; });
      };
      const approve = kb => {
        const a = dialog({id: 'wsus-approve', title: 'Approve Updates', owner: dlg, width: 520, html: `<div class="rt-pad"><p>To approve an update, select a computer group and the approval type.</p><table class="rt-grid"><tr><th>Computer Groups</th><th>Approval</th></tr><tr><td>All Computers</td><td>Approved for Install</td></tr><tr><td>Canary - APP-CANARY01</td><td><select data-wsus-appr><option>Approved for Install</option><option>Approved for Removal</option><option>Not Approved</option></select></td></tr></table></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        a.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('wsus-approve');
        a.querySelector('[data-rt-act=ok]').onclick = async () => {
          const v = a.querySelector('[data-wsus-appr]').value, u = st.wsus.updates.find(x => x[0] === kb);
          if (v !== 'Approved for Install') { u[2] = v === 'Approved for Removal' ? 'Approved: Remove (Canary)' : 'Not approved (Canary)'; st.wsus.changed.add(kb); }
          closeDialog('wsus-approve'); await msgbox('Approval Progress', 'Approval process complete. Success.', {owner: dlg}); draw();
          const t = T(id); if (t && !done(id)) { const removed = st.wsus.updates.find(x => /Remove/.test(x[2])); if (removed) report(dlg, R.commitTask(t, {host: 'APP-CANARY01', remove: removed[0], retainOtherUpdates: [...st.wsus.changed].length === 1 ? 'Yes' : 'No'}), 'Removal approved for the canary only. Other updates retained.'); }
        };
      };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('wsus');
      draw();
    }
    R.serverTools['Windows Server Update Services'] = {
      handles: t => t.id === id, open,
      plan: (t, o) => [step(t, o.text, o.ops), step(t, `Under ${code('Updates')}, right-click ${code(t.expected.remove)} and choose ${code('Approve...')}. For ${code('Canary - APP-CANARY01')} choose ${code('Approved for Removal')}, click ${code('OK')}, then ${code('OK')} on the progress window. Leave every other update unchanged.`, [{op: 'rclick', sel: `[data-wsus-kb="${t.expected.remove}"]`}, {op: 'click', sel: '.rt-menu [data-rt-cmd="approve"]'}, {op: 'select', sel: '[data-wsus-appr]', value: 'Approved for Removal'}, {op: 'click', sel: `${D('wsus-approve')} [data-rt-act="ok"]`}, okMsg, {op: 'click', sel: `${D('wsus')} [data-rt-act="close"]`}])]
    };
  })();

  /* ======================================================= IIS Manager: site bindings */
  (() => {
    const IDS = ['asysadmin13repair1', 'asysadmin13repair2', 'asysadmin13repair3'];
    function open(win) {
      const st = store(win);
      st.iis ||= {server: 'APP-A', servers: {'APP-A': {bindings: [['https', '*', '443', '', 'APP-2025'], ['https', '*', '8443', 'legacy.corp.local', 'APP-2025']], certs: ['APP-2025', 'APP-2026'], chain: true}, 'APP-B': {bindings: [['https', '*', '443', 'service.corp.local', 'APP-2025']], certs: ['APP-2025', 'APP-2026'], chain: false}}, viewed: false};
      const dlg = dialog({id: 'iis', title: 'Internet Information Services (IIS) Manager', owner: win, width: 780, icon: 'server', html: `<div class="r6-mmc"><div class="rt-mini-tree" data-iis-tree></div><div data-iis-main></div><aside class="r6-actions" data-iis-actions></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      let view = 'site';
      const S = () => st.iis.servers[st.iis.server];
      const draw = () => {
        dlg.querySelector('[data-iis-tree]').innerHTML = `<b>Connections</b>${Object.keys(st.iis.servers).map(n => `<button type="button" data-iis-server="${n}" class="${n === st.iis.server && view === 'certs' ? 'sel' : ''}">${n} (CORP\\administrator)</button><span class="d2">Application Pools</span><span class="d2">Sites</span><button type="button" class="d3 ${n === st.iis.server && view === 'site' ? 'sel' : ''}" data-iis-site="${n}">service-site</button>`).join('')}`;
        $$('[data-iis-server]', dlg).forEach(b => b.onclick = () => { st.iis.server = b.dataset.iisServer; view = 'certs'; draw(); });
        $$('[data-iis-site]', dlg).forEach(b => b.onclick = () => { st.iis.server = b.dataset.iisSite; view = 'site'; draw(); });
        const m = dlg.querySelector('[data-iis-main]'), a = dlg.querySelector('[data-iis-actions]');
        if (view === 'certs') {
          m.innerHTML = `<h3 class="r6-iish">Server Certificates</h3><table class="rt-grid r6-table"><tr><th>Name</th><th>Issued To</th><th>Issued By</th><th>Expiration Date</th></tr>${S().certs.map(c => `<tr data-iis-cert="${c}"><td>${c}</td><td>service.corp.local</td><td>CORP-Issuing-CA${c === 'APP-2026' ? '-2026' : ''}</td><td>${c === 'APP-2026' ? '12/1/2027' : '12/15/2026'}</td></tr>`).join('')}</table>`;
          a.innerHTML = `<h4>Actions</h4><button type="button" data-iis-act="import">Import...</button><button type="button" data-iis-act="view">View...</button><button type="button" data-iis-act="request">Create Certificate Request...</button>`;
        } else {
          m.innerHTML = `<h3 class="r6-iish">service-site Home</h3><div class="r6-iisicons">${['Authentication', 'Compression', 'Default Document', 'Error Pages', 'Handler Mappings', 'HTTP Response Headers', 'Logging', 'SSL Settings', 'URL Rewrite'].map(n => `<span><i></i>${n}</span>`).join('')}</div>`;
          a.innerHTML = `<h4>Actions</h4><button type="button" data-iis-act="explore">Explore</button><button type="button" data-iis-act="perm">Edit Permissions...</button><h5>Edit Site</h5><button type="button" data-iis-act="bindings">Bindings...</button><button type="button" data-iis-act="basic">Basic Settings...</button><h5>Manage Website</h5><button type="button" data-iis-act="restart">Restart</button><button type="button" data-iis-act="browse">Browse *:443 (https)</button>`;
        }
        $$('[data-iis-act]', a).forEach(b => b.onclick = () => action(b.dataset.iisAct));
        $$('[data-iis-cert]', m).forEach(r => r.onclick = () => { $$('[data-iis-cert]', m).forEach(x => x.classList.toggle('sel', x === r)); m.dataset.sel = r.dataset.iisCert; });
      };
      const action = cmd => {
        if (cmd === 'bindings') bindings();
        else if (cmd === 'import') {
          const i = dialog({id: 'iis-import', title: 'Import Certificate', owner: dlg, width: 400, html: `<div class="rt-pad"><label class="rt-col">Certificate file (.pfx / .cer):<select data-iis-file><option>C:\\Certs\\CA-2026-Intermediate.cer</option><option>C:\\Certs\\APP-2026.pfx</option></select></label><label class="rt-col">Select Certificate Store:<select><option>Intermediate Certification Authorities</option><option>Personal</option></select></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
          i.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('iis-import');
          i.querySelector('[data-rt-act=ok]').onclick = () => { if (/Intermediate/.test(i.querySelector('[data-iis-file]').value)) S().chain = true; closeDialog('iis-import'); msgbox('Import Certificate', 'The import was successful.', {owner: dlg}); evaluate(); };
        } else if (cmd === 'view') { const c = dlg.querySelector('[data-iis-main]').dataset.sel || 'APP-2026'; st.iis.viewed = true; msgbox('Certificate', `${c}\nCertification path: CORP-Root-CA > CORP-Issuing-CA${c === 'APP-2026' ? '-2026' : ''} > ${c}\nCertificate status: ${S().chain || c !== 'APP-2026' ? 'This certificate is OK.' : 'Windows does not have enough information to verify this certificate (intermediate missing).'}\nRevocation: online check passed.`, {owner: dlg}); }
        else if (cmd === 'restart') msgbox('IIS Manager', 'Website restarted.', {owner: dlg});
        else msgbox('IIS Manager', 'Not needed for this ticket.', {owner: dlg});
      };
      const bindings = () => {
        let sel = null;
        const b = dialog({id: 'iis-bind', title: 'Site Bindings', owner: dlg, width: 560, html: `<div class="rt-pad"><table class="rt-grid rt-pick" data-iis-bl></table><div class="rt-inline-btns"><button type="button" data-iis-b="add">Add...</button><button type="button" data-iis-b="edit">Edit...</button><button type="button" data-iis-b="remove">Remove</button><button type="button" data-iis-b="browse">Browse</button></div></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="close">Close</button></footer>`});
        const drawB = () => { b.querySelector('[data-iis-bl]').innerHTML = '<tr><th>Type</th><th>Host Name</th><th>Port</th><th>IP Address</th><th>Certificate</th></tr>' + S().bindings.map((x, i) => `<tr data-iis-bind="${x[2]}" class="${sel === i ? 'sel' : ''}"><td>${x[0]}</td><td>${esc(x[3])}</td><td>${x[2]}</td><td>${x[1]}</td><td>${x[4]}</td></tr>`).join(''); $$('[data-iis-bind]', b).forEach((r, i) => { r.onclick = () => { sel = i; drawB(); }; r.ondblclick = () => edit(i); }); };
        const edit = i => {
          const x = S().bindings[i] || ['https', '*', '443', '', 'APP-2026'];
          const e = dialog({id: 'iis-edit', title: i == null ? 'Add Site Binding' : 'Edit Site Binding', owner: b, width: 460, html: `<div class="rt-pad"><div class="rt-two"><label class="rt-col">Type:<select disabled><option>${x[0]}</option></select></label><label class="rt-col">IP address:<select><option>All Unassigned</option></select></label></div><label class="rt-col">Port:<input data-iis-port value="${x[2]}"></label><label class="rt-col">Host name:<input data-iis-host value="${esc(x[3])}"></label><label class="rt-check"><input type="checkbox" checked> Require Server Name Indication</label><label class="rt-col">SSL certificate:<span class="rt-split"><select data-iis-cert-pick>${S().certs.map(c => `<option ${c === x[4] ? 'selected' : ''}>${c}</option>`).join('')}</select><button type="button" data-iis-viewc>View...</button></span></label></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
          e.querySelector('[data-iis-viewc]').onclick = () => { st.iis.viewed = true; msgbox('Certificate', `${e.querySelector('[data-iis-cert-pick]').value}: This certificate is OK. Revocation check passed.`, {owner: e}); };
          e.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('iis-edit');
          e.querySelector('[data-rt-act=ok]').onclick = () => { const v = ['https', '*', e.querySelector('[data-iis-port]').value.trim(), e.querySelector('[data-iis-host]').value.trim(), e.querySelector('[data-iis-cert-pick]').value]; if (i == null) S().bindings.push(v); else S().bindings[i] = v; closeDialog('iis-edit'); drawB(); evaluate(); };
        };
        $$('[data-iis-b]', b).forEach(x => x.onclick = async () => {
          const c = x.dataset.iisB;
          if (c === 'add') edit(null); else if (c === 'edit' && sel != null) edit(sel);
          else if (c === 'remove' && sel != null) { if (await msgbox('Site Bindings', 'Are you sure that you want to remove the selected binding?', {owner: b, icon: 'warn', buttons: ['Yes', 'No']}) === 'Yes') { st.iis.removed = S().bindings[sel][4]; S().bindings.splice(sel, 1); sel = null; drawB(); evaluate(); } }
          else if (c === 'browse') msgbox('Browse', 'https://service.corp.local/ — HTTP 200 OK', {owner: b});
        });
        b.querySelector('[data-rt-act=close]').onclick = () => closeDialog('iis-bind');
        drawB();
      };
      const evaluate = () => {
        const A = st.iis.servers['APP-A'], B = st.iis.servers['APP-B'];
        const t1 = T(IDS[0]), t2 = T(IDS[1]), t3 = T(IDS[2]);
        const a443 = A.bindings.find(x => x[2] === '443'), b443 = B.bindings.find(x => x[2] === '443');
        if (t1 && !done(t1.id) && a443?.[3]) report(dlg, R.commitTask(t1, {listener: 'APP-A:443', certificate: a443[4], hostname: a443[3]}), 'Binding updated and verified.');
        if (t2 && !done(t2.id) && b443) report(dlg, R.commitTask(t2, {listener: 'APP-B:443', certificate: b443[4], chain: B.chain ? 'Complete' : 'Incomplete'}), 'Standby listener updated with a complete chain.');
        if (t3 && !done(t3.id) && st.iis.removed) { const still = Object.values(st.iis.servers).some(s => s.bindings.some(x => x[4] === 'APP-2025')); report(dlg, R.commitTask(t3, {certificate: 'APP-2025', action: still ? 'Partial removal' : 'Remove obsolete binding', revocationCheck: st.iis.viewed ? 'Passed' : 'Not checked'}), 'Obsolete binding removed.'); }
      };
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('iis');
      draw();
    }
    R.serverTools['IIS Manager'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        const ex = t.expected, srv = (ex.listener || 'APP-A:443').split(':')[0];
        const site = [{op: 'click', sel: `[data-iis-site="${srv}"]`}, {op: 'click', sel: '[data-iis-act="bindings"]'}];
        if (t.id === 'asysadmin13repair1') return [step(t, o.text, o.ops), step(t, `In ${code('Connections')}, select ${code('APP-A')} ▸ ${code('Sites')} ▸ ${code('service-site')}. In Actions click ${code('Bindings...')}.`, site), step(t, `Double-click the ${code('https')} binding on port ${code('443')}. Set ${code('Host name')} to ${code(ex.hostname)}, choose SSL certificate ${code(ex.certificate)}, click ${code('OK')}, then ${code('Close')}.`, [{op: 'dblclick', sel: '[data-iis-bind="443"]'}, {op: 'fill', sel: '[data-iis-host]', value: ex.hostname}, {op: 'select', sel: '[data-iis-cert-pick]', value: ex.certificate}, {op: 'click', sel: `${D('iis-edit')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('iis-bind')} [data-rt-act="close"]`}, {op: 'click', sel: `${D('iis')} [data-rt-act="close"]`}])];
        if (t.id === 'asysadmin13repair2') return [step(t, o.text, o.ops), step(t, `Select the server ${code('APP-B')} (Server Certificates). Click ${code('Import...')}, choose ${code('CA-2026-Intermediate.cer')} into ${code('Intermediate Certification Authorities')} and click ${code('OK')}.`, [{op: 'click', sel: '[data-iis-server="APP-B"]'}, {op: 'click', sel: '[data-iis-act="import"]'}, {op: 'select', sel: '[data-iis-file]', value: 'C:\\Certs\\CA-2026-Intermediate.cer'}, {op: 'click', sel: `${D('iis-import')} [data-rt-act="ok"]`}, okMsg]), step(t, `Select ${code('APP-B')} ▸ ${code('service-site')} ▸ ${code('Bindings...')}. Edit the port ${code('443')} binding, choose certificate ${code(ex.certificate)}, click ${code('OK')}, then ${code('Close')}.`, [{op: 'click', sel: '[data-iis-site="APP-B"]'}, {op: 'click', sel: '[data-iis-act="bindings"]'}, {op: 'dblclick', sel: '[data-iis-bind="443"]'}, {op: 'select', sel: '[data-iis-cert-pick]', value: ex.certificate}, {op: 'click', sel: `${D('iis-edit')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('iis-bind')} [data-rt-act="close"]`}, {op: 'click', sel: `${D('iis')} [data-rt-act="close"]`}])];
        return [step(t, o.text, o.ops), step(t, `Select ${code('APP-A')} (Server Certificates), select ${code('APP-2026')} and click ${code('View...')} to confirm the certificate is OK and revocation checks pass.`, [{op: 'click', sel: '[data-iis-server="APP-A"]'}, {op: 'click', sel: '[data-iis-cert="APP-2026"]'}, {op: 'click', sel: '[data-iis-act="view"]'}, okMsg]), step(t, `Open ${code('APP-A')} ▸ ${code('service-site')} ▸ ${code('Bindings...')}. Select the port ${code('8443')} binding that still uses ${code('APP-2025')}, click ${code('Remove')} and confirm. Close the dialogs.`, [{op: 'click', sel: '[data-iis-site="APP-A"]'}, {op: 'click', sel: '[data-iis-act="bindings"]'}, {op: 'click', sel: '[data-iis-bind="8443"]'}, {op: 'click', sel: '[data-iis-b="remove"]'}, {op: 'click', sel: '.rt-msgbox [data-rt-msg="Yes"]'}, {op: 'click', sel: `${D('iis-bind')} [data-rt-act="close"]`}, {op: 'click', sel: `${D('iis')} [data-rt-act="close"]`}])];
      }
    };
  })();

  /* ======================================================= Failover Cluster Manager */
  (() => {
    const IDS = ['asysadmin12repair0', 'asysadmin12repair1', 'asysadmin12repair2'];
    function open(win) {
      const st = store(win);
      st.fc ||= {witness: 'None (WITNESS-01 offline)', quorum: 'Node majority', fencing: false, reservation: 'Persistent reservation held by NODE-A (stale)', cleared: false};
      let view = 'cluster';
      const dlg = dialog({id: 'fc', title: 'Failover Cluster Manager', owner: win, width: 800, icon: 'server', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Failover Cluster Manager</b>${[['cluster', 'FILES-HA.corp.local'], ['roles', 'Roles'], ['nodes', 'Nodes'], ['disks', 'Storage ▸ Disks'], ['networks', 'Networks'], ['events', 'Cluster Events']].map(([v, l], i) => `<button type="button" data-fc-view="${v}" class="${i ? 'd2' : ''}">${l}</button>`).join('')}</div><div data-fc-main></div><aside class="r6-actions" data-fc-actions></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      const draw = () => {
        $$('[data-fc-view]', dlg).forEach(b => b.classList.toggle('sel', b.dataset.fcView === view));
        const m = dlg.querySelector('[data-fc-main]'), a = dlg.querySelector('[data-fc-actions]');
        if (view === 'cluster') { m.innerHTML = `<h3 class="r6-iish">Cluster FILES-HA</h3><dl class="rt-kv"><dt>Name:</dt><dd>FILES-HA.corp.local</dd><dt>Current Host Server:</dt><dd>NODE-A</dd><dt>Quorum Configuration:</dt><dd>${esc(st.fc.quorum)}</dd><dt>Witness:</dt><dd>${esc(st.fc.witness)}</dd></dl>`; a.innerHTML = `<h4>Actions</h4><button type="button" data-fc-act="validate">Validate Cluster...</button><button type="button" data-fc-act="more">More Actions ▸</button><button type="button" data-fc-act="refresh">Refresh</button>`; }
        if (view === 'nodes') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Name</th><th>Status</th><th>Assigned Vote</th><th>Current Vote</th></tr>${[['NODE-A', 'Up'], ['NODE-B', 'Down (failed)']].map(([n, s]) => `<tr data-fc-node="${n}"><td>${n}</td><td>${s}</td><td>1</td><td>${s === 'Up' ? 1 : 0}</td></tr>`).join('')}</table><p class="rt-note">Right-click a node for its actions.</p>`; a.innerHTML = `<h4>Actions</h4><button type="button" data-fc-act="addnode">Add Node...</button><button type="button" data-fc-act="refresh">Refresh</button>`; }
        if (view === 'disks') { m.innerHTML = `<table class="rt-grid r6-table"><tr><th>Name</th><th>Status</th><th>Assigned To</th><th>Owner Node</th></tr><tr data-fc-disk="Cluster Disk 1"><td>Cluster Disk 1</td><td>${st.fc.cleared ? 'Online' : 'Online (reservation conflict)'}</td><td>File Server (FILES-HA)</td><td>NODE-A</td></tr></table><p class="rt-note">Right-click the disk for its properties.</p>`; a.innerHTML = `<h4>Actions</h4><button type="button" data-fc-act="adddisk">Add Disk</button><button type="button" data-fc-act="refresh">Refresh</button>`; }
        if (['roles', 'networks', 'events'].includes(view)) { m.innerHTML = `<p class="rt-note">${view === 'roles' ? 'File Server (FILES-HA) — Running — Owner node NODE-A' : view === 'networks' ? 'Cluster Network 1 — Up — Cluster and Client' : 'Event 1177: The Cluster service is shutting down because quorum was lost (NODE-B).'}</p>`; a.innerHTML = '<h4>Actions</h4><button type="button" data-fc-act="refresh">Refresh</button>'; }
        $$('[data-fc-act]', a).forEach(b => b.onclick = e => act(b.dataset.fcAct, e));
        $$('[data-fc-node]', m).forEach(r => r.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY, [{cmd: 'pause', label: 'Pause'}, {cmd: 'resume', label: 'Resume'}, {cmd: 'more', label: 'More Actions', sub: [{cmd: 'evict', label: 'Evict'}, {cmd: 'stop', label: 'Stop Cluster Service'}]}, '-', {cmd: 'props', label: 'Properties'}], cmd => cmd === 'props' ? nodeProps(r.dataset.fcNode) : cmd === 'evict' ? msgbox('Evict node', 'Evicting the node removes it from the cluster permanently. The ticket only requires fencing it. Cancelled.', {owner: dlg, icon: 'warn'}) : msgbox('Failover Cluster Manager', 'Not needed for this ticket.', {owner: dlg})); });
        $$('[data-fc-disk]', m).forEach(r => r.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY, [{cmd: 'bring', label: 'Bring Online'}, {cmd: 'take', label: 'Take Offline'}, {cmd: 'more', label: 'More Actions', sub: [{cmd: 'repair', label: 'Repair'}]}, '-', {cmd: 'props', label: 'Properties'}], cmd => cmd === 'props' ? diskProps() : msgbox('Failover Cluster Manager', cmd === 'take' ? 'Taking the disk offline would stop the file service. Cancelled.' : 'Not needed for this ticket.', {owner: dlg})); });
      };
      const act = (cmd, e) => {
        if (cmd === 'more') { const b = e.currentTarget.getBoundingClientRect(); menu(b.left - 200, b.bottom, [{cmd: 'quorum', label: 'Configure Cluster Quorum Settings...'}, {cmd: 'cau', label: 'Cluster-Aware Updating'}, {cmd: 'shutdown', label: 'Shut Down Cluster...'}], c => c === 'quorum' ? quorum() : msgbox('Failover Cluster Manager', 'Not needed for this ticket.', {owner: dlg})); }
        else if (cmd === 'validate') msgbox('Validate a Configuration Wizard', 'Validation completed with warnings: quorum witness unavailable; NODE-B unreachable.', {owner: dlg, icon: 'warn'});
        else if (cmd === 'refresh') draw();
        else msgbox('Failover Cluster Manager', 'Not needed for this ticket.', {owner: dlg});
      };
      const quorum = () => {
        let page = 1, opt = 'witness', wtype = 'share', path = '';
        const q = dialog({id: 'fc-quorum', title: 'Configure Cluster Quorum Wizard', owner: dlg, width: 520, html: `<div class="rt-wiz" data-fcq></div><footer class="rt-btns"><button type="button" data-rt-act="back">&lt; Previous</button><button type="button" class="rt-default" data-rt-act="next">Next &gt;</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        const drawQ = () => {
          const w = q.querySelector('[data-fcq]');
          if (page === 1) w.innerHTML = `<div class="rt-wiz-top"><b>Select Quorum Configuration Option</b></div><div class="rt-pad"><label class="rt-radio"><input type="radio" name="qo" value="default" ${opt === 'default' ? 'checked' : ''}> Use default quorum configuration</label><label class="rt-radio"><input type="radio" name="qo" value="witness" data-fc-opt="witness" ${opt === 'witness' ? 'checked' : ''}> Select the quorum witness</label><label class="rt-radio"><input type="radio" name="qo" value="advanced" ${opt === 'advanced' ? 'checked' : ''}> Advanced quorum configuration</label></div>`;
          if (page === 2) w.innerHTML = `<div class="rt-wiz-top"><b>Select Quorum Witness</b></div><div class="rt-pad"><label class="rt-radio"><input type="radio" name="qw" value="disk"> Configure a disk witness</label><label class="rt-radio"><input type="radio" name="qw" value="share" checked> Configure a file share witness</label><label class="rt-radio"><input type="radio" name="qw" value="cloud"> Configure a cloud witness</label><label class="rt-radio"><input type="radio" name="qw" value="none"> Do not configure a quorum witness</label></div>`;
          if (page === 3) w.innerHTML = `<div class="rt-wiz-top"><b>Configure File Share Witness</b></div><div class="rt-pad"><label class="rt-col">File Share Path:<input data-fc-path value="${esc(path)}" placeholder="\\\\server\\share"></label></div>`;
          if (page === 4) w.innerHTML = `<div class="rt-wiz-top"><b>Confirmation</b></div><div class="rt-pad"><p>You are ready to configure the quorum settings of the cluster.</p><pre class="rt-summary">File Share Witness: ${esc(path)}\nCluster Managed Voting: Enabled\nYour cluster quorum configuration will be: Node and File Share Majority</pre></div>`;
          $$('input[name=qo]', w).forEach(i => i.onchange = () => { opt = i.value; });
          $$('input[name=qw]', w).forEach(i => i.onchange = () => { wtype = i.value; });
          q.querySelector('[data-rt-act=back]').disabled = page === 1;
          q.querySelector('[data-rt-act=next]').textContent = page === 4 ? 'Finish' : 'Next >';
        };
        q.querySelector('[data-rt-act=back]').onclick = () => { page--; drawQ(); };
        q.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('fc-quorum');
        q.querySelector('[data-rt-act=next]').onclick = async () => {
          if (page === 1 && opt !== 'witness') { await msgbox('Configure Cluster Quorum', 'Choose "Select the quorum witness" to replace the failed witness.', {owner: q}); return; }
          if (page === 2 && wtype !== 'share') { await msgbox('Configure Cluster Quorum', 'This cluster uses a file share witness on the witness server named in the ticket.', {owner: q}); return; }
          if (page === 3) { path = q.querySelector('[data-fc-path]').value.trim(); if (!/^\\\\[^\\]+\\.+/.test(path)) { await msgbox('Configure Cluster Quorum', 'Enter a valid UNC path such as \\\\server\\share.', {owner: q, icon: 'error'}); return; } }
          if (page === 4) { st.fc.witness = path.split('\\')[2].toUpperCase(); st.fc.quorum = 'Node and witness majority'; closeDialog('fc-quorum'); draw(); const t = T(IDS[0]); if (t && !done(t.id)) report(dlg, R.commitTask(t, {cluster: 'FILES-HA', witness: st.fc.witness, quorum: st.fc.quorum}), 'Quorum witness configured.'); return; }
          page++; drawQ();
        };
        drawQ();
      };
      const nodeProps = n => {
        const p = dialog({id: 'fc-node', title: `${n} Properties`, owner: dlg, width: 420, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button">Advanced Policies</button></div><div class="rt-tabpage"><p>Name: ${n} · Status: ${n === 'NODE-B' ? 'Down (failed)' : 'Up'}</p><fieldset><legend>Failure response</legend><label class="rt-check"><input type="checkbox" data-fc-fence ${st.fc.fencing ? 'checked' : ''}> Fence (isolate) this node when it is unhealthy, so it cannot write to shared storage</label></fieldset></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`});
        p.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('fc-node');
        p.querySelector('[data-rt-act=ok]').onclick = () => { if (n === 'NODE-B') st.fc.fencing = p.querySelector('[data-fc-fence]').checked; closeDialog('fc-node'); const t = T(IDS[1]); if (t && !done(t.id) && n === 'NODE-B') report(dlg, R.commitTask(t, {node: 'NODE-B', fencing: st.fc.fencing ? 'Enabled' : 'Disabled', dualWriter: st.fc.fencing ? 'Prevented' : 'Possible'}), 'Fencing enabled for NODE-B.'); };
      };
      const diskProps = () => {
        const p = dialog({id: 'fc-disk', title: 'Cluster Disk 1 Properties', owner: dlg, width: 440, html: `<div class="rt-tabs"><button type="button" class="on">General</button><button type="button">Policies</button><button type="button">Advanced Policies</button></div><div class="rt-tabpage"><p>Persistent reservation: <b data-fc-res>${esc(st.fc.cleared ? 'Exclusive cluster reservation (NODE-A)' : st.fc.reservation)}</b></p><button type="button" data-fc-clear ${st.fc.fencing ? '' : 'disabled'}>Clear stale reservation and re-register</button><p class="rt-note">${st.fc.fencing ? 'NODE-B is fenced; the stale reservation can be cleared safely.' : 'Fence the failed node first so it cannot reclaim the disk.'}</p></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button></footer>`});
        p.querySelector('[data-fc-clear]').onclick = () => { st.fc.cleared = true; p.querySelector('[data-fc-res]').textContent = 'Exclusive cluster reservation (NODE-A)'; };
        p.querySelector('[data-rt-act=ok]').onclick = () => { closeDialog('fc-disk'); draw(); const t = T(IDS[2]); if (t && !done(t.id) && st.fc.cleared) report(dlg, R.commitTask(t, {node: 'NODE-B', reservation: 'Exclusive cluster reservation', staleOwner: st.fc.fencing ? 'Cleared after fencing' : 'Cleared'}), 'Reservation repaired.'); };
      };
      $$('[data-fc-view]', dlg).forEach(b => b.onclick = () => { view = b.dataset.fcView; draw(); });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('fc');
      draw();
    }
    R.serverTools['Failover Cluster Manager'] = {
      handles: t => IDS.includes(t.id), open,
      plan: (t, o) => {
        if (t.id === IDS[0]) return [step(t, o.text, o.ops), step(t, `Select ${code('FILES-HA.corp.local')}. In Actions choose ${code('More Actions')} ▸ ${code('Configure Cluster Quorum Settings...')}. Choose ${code('Select the quorum witness')}, then ${code('Configure a file share witness')}.`, [{op: 'click', sel: '[data-fc-view="cluster"]'}, {op: 'click', sel: '[data-fc-act="more"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="quorum"]'}, {op: 'check', sel: '[data-fc-opt="witness"]'}, {op: 'click', sel: `${D('fc-quorum')} [data-rt-act="next"]`}, {op: 'click', sel: `${D('fc-quorum')} [data-rt-act="next"]`}]), step(t, `Enter the file share path ${code('\\\\' + t.expected.witness + '\\Quorum')}, click ${code('Next')}, review that the configuration becomes ${code('Node and File Share Majority')} and click ${code('Finish')}.`, [{op: 'fill', sel: '[data-fc-path]', value: '\\\\' + t.expected.witness + '\\Quorum'}, {op: 'click', sel: `${D('fc-quorum')} [data-rt-act="next"]`}, {op: 'click', sel: `${D('fc-quorum')} [data-rt-act="next"]`}, {op: 'click', sel: `${D('fc')} [data-rt-act="close"]`}])];
        if (t.id === IDS[1]) return [step(t, o.text, o.ops), step(t, `Select ${code('Nodes')}, right-click ${code('NODE-B')} and choose ${code('Properties')}. Check the fencing option and click ${code('OK')}.`, [{op: 'click', sel: '[data-fc-view="nodes"]'}, {op: 'rclick', sel: '[data-fc-node="NODE-B"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'check', sel: '[data-fc-fence]'}, {op: 'click', sel: `${D('fc-node')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('fc')} [data-rt-act="close"]`}])];
        return [step(t, o.text, o.ops), step(t, `Select ${code('Storage ▸ Disks')}, right-click ${code('Cluster Disk 1')} and choose ${code('Properties')}. Click ${code('Clear stale reservation and re-register')} (available only after NODE-B is fenced), then ${code('OK')}.`, [{op: 'click', sel: '[data-fc-view="disks"]'}, {op: 'rclick', sel: '[data-fc-disk="Cluster Disk 1"]'}, {op: 'click', sel: '.rt-menu [data-rt-cmd="props"]'}, {op: 'click', sel: '[data-fc-clear]'}, {op: 'click', sel: `${D('fc-disk')} [data-rt-act="ok"]`}, {op: 'click', sel: `${D('fc')} [data-rt-act="close"]`}])];
      }
    };
  })();

  /* ======================================================= Windows Time via w32tm (PowerShell / Command Prompt) */
  (() => {
    const IDS = ['sysadmin8fix1', 'asysadmin14repair1'];
    const time = {lab: null, cfg: {}};
    const C = () => { if (time.lab !== rt().current) { time.lab = rt().current; time.cfg = {}; } return time.cfg; };
    function install() {
      const E = window.PrempehEnterprise; if (!E || E._rtW32) return; E._rtW32 = true;
      const original = E.commandFromState;
      E.commandFromState = (app, raw) => {
        const cmd = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!['cmd', 'powershell'].includes(app) || !cmd.startsWith('w32tm')) return original(app, raw);
        const host = (cmd.match(/\/computer:(\S+)/) || [, 'dc01'])[1].toUpperCase(), c = C(), h = c[host] ||= {source: 'Local CMOS Clock', skew: host === 'ID-A' ? 312 : 45};
        if (/\/config/.test(cmd) && /\/syncfromflags:domhier/.test(cmd)) { if (!/\/update/.test(cmd)) return 'The command completed successfully. (Run with /update to apply the configuration.)'; h.source = 'Domain hierarchy'; evaluate(); return 'The command completed successfully.'; }
        if (/\/config/.test(cmd) && /\/manualpeerlist/.test(cmd)) { h.source = 'Manual peer list'; return 'The command completed successfully.'; }
        if (/\/resync/.test(cmd)) { if (h.source !== 'Domain hierarchy') return 'The computer did not resync because no time data was available.'; h.skew = 2; evaluate(); return `Sending resync command to ${host}...\nThe command completed successfully.`; }
        if (/\/query/.test(cmd) && /\/source/.test(cmd)) return h.source === 'Domain hierarchy' ? 'DC01.corp.local' : h.source;
        if (/\/query/.test(cmd) && /\/status/.test(cmd)) return `Leap Indicator: 0(no warning)\nStratum: ${h.source === 'Domain hierarchy' ? 3 : 1}\nSource: ${h.source === 'Domain hierarchy' ? 'DC01.corp.local' : h.source}\nPhase Offset: ${h.skew}.0000000s`;
        if (/\/stripchart/.test(cmd)) return `Tracking ${host} [${host === 'ID-A' ? '10.20.0.11' : '172.16.10.11'}:123].\nThe current time is 11/29/2026 8:14:02 PM.\n20:14:02, d:+00.0012s o:${h.skew >= 0 ? '+' : ''}${h.skew}.0000000s`;
        return 'The following arguments were unexpected. Run w32tm /? for help.';
      };
    }
    function evaluate() {
      const c = C();
      for (const id of IDS) {
        const t = T(id); if (!t || done(id)) continue;
        const host = t.expected.host || t.expected.node, h = c[host]; if (!h) continue;
        const v = id === 'sysadmin8fix1' ? {host, timeSource: h.source} : {node: host, timeSource: h.source, skewSeconds: String(h.skew)};
        if (Object.entries(v).every(([k, x]) => norm(x) === norm(t.expected[k]))) R.commitTask(t, v);
      }
    }
    install(); document.addEventListener('DOMContentLoaded', install);
    R.stateHook?.('w32tm', {capture: () => time.lab === rt().current ? time.cfg : null, restore: v => { if (v) { time.lab = rt().current; time.cfg = v; } }});
    R.serverTools['Windows Time Service'] = {
      handles: t => IDS.includes(t.id),
      open: win => msgbox('Windows Time Service', 'Windows Time is configured from an elevated PowerShell or Command Prompt with w32tm. Open Windows PowerShell from Start.', {owner: win}),
      plan: t => {
        const host = t.expected.host || t.expected.node, cmd = (command, text) => ({action: 'command', taskId: t.id, app: 'powershell', command, text: text + '<pre>' + code(command) + '</pre>Press Enter.'});
        return [{action: 'open', taskId: t.id, app: 'powershell', text: `Click ${code('PT Start')}, search for ${code('Windows PowerShell')} and open it.`},
          cmd(`w32tm /query /computer:${host} /status`, `Check where ${host} gets its time. Type:`),
          cmd(`w32tm /config /computer:${host} /syncfromflags:domhier /update`, `Make ${host} follow the domain hierarchy. Type:`),
          ...(t.expected.skewSeconds ? [cmd(`w32tm /resync /computer:${host}`, 'Force a resync. Type:'), cmd(`w32tm /stripchart /computer:${host} /samples:1 /dataonly`, 'Confirm the offset is now about 2 seconds. Type:')] : [cmd(`w32tm /query /computer:${host} /source`, 'Confirm the new source. Type:')])];
      }
    };
  })();
})();
