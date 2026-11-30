/* Real-tool workflows, round 11: an administrator PowerShell session (with Enter-PSSession, icacls, robocopy,
   repadmin, ntdsutil, w32tm, wbadmin, cluster, routing/firewall and AWS CLI) for the remaining command-line
   recovery work, and the IIS Application Request Routing server farm. */
(() => {
  'use strict';
  const R = window.PrempehRealTools; if (!R?.ui || !R.commitTask) return;
  R.serverTools ||= {}; R.toolOverride ||= {};
  const {dialog, closeDialog, msgbox, menu, esc, code, $$, norm, done} = R.ui;
  const rt = () => window.PrempehDesktopLab.getRuntime();
  const T = id => rt().current.data.tasks.find(t => t.id === id);
  const D = id => `.rt-dlg[data-rt-dlg="${id}"]`;
  const step = (t, text, ops) => ({action: 'ui', taskId: t.id, app: 'server', text, ops});
  const tryCommit = (ids, derive) => { const fixed = []; for (const id of ids) { const t = T(id); if (!t || done(id)) continue; const v = derive(id, t); if (v && t.fields.every(([k]) => norm(v[k]) === norm(t.expected[k]))) { R.commitTask(t, v); if (done(id)) fixed.push(t.title); } } return fixed; };
  const say = (dlg, fixed) => { const m = dlg?.querySelector('[data-r6-msg]'); if (m) { m.className = 'r6-msg ' + (fixed.length ? 'good' : ''); m.textContent = fixed.length ? 'Ticket updated: ' + fixed.join('; ') + '.' : ''; } };

  /* ======================================================= Administrator PowerShell session */
  const PS_IDS = ['asysadmin11repair1', 'asysadmin11repair3', 'sysadmin9fix1', 'sysadmin9fix2', 'asysadmin15repair1', 'asysadmin15repair2', 'aintegrated13repair2', 'aintegrated13repair3', 'aintegrated13repair0', 'acyber11repair3', 'acyber15repair3', 'aintegrated12repair1', 'aintegrated15repair2'];
  const TOOL = 'Windows PowerShell (Administrator)';
  PS_IDS.forEach(id => { R.toolOverride[id] = TOOL; });
  const HOSTS = ['DC-RECOVERY', 'DC-B', 'DC-A', 'FS01', 'STAGE-ISO', 'APP-B', 'APP-21', 'PAY-DB-A', 'PAY-DB-B', 'OT-GW-A', 'OT-GW-B', 'EDGE-RTR'];
  const fresh = () => ({host: 'localhost', out: 'Windows PowerShell\nCopyright (C) Microsoft Corporation. All rights reserved.\n\n', hist: [], f: {
    ntds: false, time: 'Local CMOS Clock', timeHost: null, authTest: null, replOpts: {}, repl: [], hashes: {}, manifests: {}, acl: {}, robo: null, mounts: {'APP-B': {E: 'PROJECTS-RESTORED', C: 'System'}},
    stopped: [], restoredSnap: null, dbcc: null, writer: 'PAY-DB-A', replay: null, routes: {'EDGE-RTR': [], 'OT-GW-B': [{p: '10.60.20.0/24', nh: '10.60.0.1', name: 'Telemetry collector'}, {p: '10.60.10.0/24', nh: '10.60.0.1', name: 'Controller network'}]}, fw: [], evidence: {}, svc: {'RemoteAssistX': {start: 'Automatic', status: 'Running'}}, keys: {'AKIAEXAMPLEDEPLOY01': 'Active'}, rolePolicies: {'deploy-runner': ['AdministratorAccess']}}});
  const S = win => (win._rtSt11 ||= {}).ps ||= fresh();
  const prompt = st => (st.host === 'localhost' ? '' : `[${st.host}]: `) + 'PS C:\\Windows\\system32> ';
  const notRec = w => `${w} : The term '${w}' is not recognized as the name of a cmdlet, function, script file, or operable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`;
  const FILES = {'D:\\Restore\\Budget-2026': ['Budget-2026.xlsx', 'Forecast-Q1.xlsx', 'Payroll-Summary.xlsx'], 'D:\\Staging\\PROJECTS': ['Project-Plan.docx', 'Designs.zip', 'Contracts.pdf']};
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).toUpperCase().padStart(8, '0').repeat(8);
  function run(st, line) {
    const raw = line.trim(), c = raw.replace(/\s+/g, ' '), lc = c.toLowerCase(), f = st.f; let m;
    if (!c) return '';
    if ((m = c.match(/^enter-pssession(?: -computername)? (\S+)$/i))) { const h = m[1].toUpperCase(); if (!HOSTS.includes(h)) return `Enter-PSSession : Connecting to remote server ${h} failed: WinRM cannot complete the operation. Verify that the specified computer name is valid.`; st.host = h; return ''; }
    if (/^(exit-pssession|exit)$/i.test(c)) { st.host = 'localhost'; return ''; }
    if (/^(cls|clear|clear-host)$/i.test(c)) { st.out = ''; return ''; }
    if (/^hostname$/i.test(c) || /^\$env:computername$/i.test(c)) return st.host === 'localhost' ? 'SRV-ADMIN01' : st.host;
    if (/^get-help/i.test(c)) return 'Useful commands: Enter-PSSession <host>, Get-ChildItem, Get-FileHash, Get-Content, icacls, robocopy, ntdsutil, w32tm, repadmin, Get-Volume, Get-Partition | Set-Partition, Get-ClusterNode, Stop-ClusterNode, Move-ClusterGroup, wbadmin, Invoke-Sqlcmd, Get-NetRoute, New-NetRoute, Remove-NetRoute, New-NetFirewallRule, Get-Service, Set-Service, Stop-Service, wevtutil, aws';
    // ----- files, hashes, manifests
    if ((m = c.match(/^(?:get-childitem|dir|ls) (\S+)$/i))) { const p = m[1].replace(/\\$/, ''); const k = Object.keys(FILES).find(x => norm(x) === norm(p)); if (!k) return `Get-ChildItem : Cannot find path '${p}' because it does not exist.`; return `\n    Directory: ${k}\n\nMode   LastWriteTime        Length Name\n----   -------------        ------ ----\n` + FILES[k].concat('manifest.sha256').map(n => `-a---  11/28/2026  1:00 AM   ${String(n.length * 2048).padStart(6)} ${n}`).join('\n'); }
    if ((m = c.match(/^get-filehash (?:-path )?(\S+?)(?:\\\*(?:\.\w+)?)?(?: -algorithm (\w+))?$/i))) { const k = Object.keys(FILES).find(x => norm(m[1]).startsWith(norm(x))); if (!k) return `Get-FileHash : Cannot find path '${m[1]}' because it does not exist.`; const alg = (m[2] || 'SHA256').toUpperCase(); f.hashes[k] = alg; return `\nAlgorithm Hash                                                             Path\n--------- ----                                                             ----\n` + FILES[k].map(n => `${alg.padEnd(9)} ${hash(alg + n)} ${k}\\${n}`).join('\n'); }
    if ((m = c.match(/^(?:get-content|type|cat) (\S+)\\manifest\.sha256$/i))) { const k = Object.keys(FILES).find(x => norm(x) === norm(m[1])); if (!k) return `Get-Content : Cannot find path '${m[1]}\\manifest.sha256'.`; f.manifests[k] = true; return FILES[k].map(n => `${hash('SHA256' + n)}  ${n}`).join('\n') + '\n# Signed manifest generated at backup time (SHA-256)'; }
    if ((m = c.match(/^icacls (\S+) \/grant (?:"|')?(?:corp\\)?([\w-]+):(?:\(oi\)\(ci\))?\(?(m|f|rx|r|w)\)?(?:"|')?$/i))) { const k = Object.keys(FILES).concat(['D:\\Finance\\Budget-2026']).find(x => norm(x) === norm(m[1])); if (!k) return `${m[1]}: The system cannot find the file specified.\nSuccessfully processed 0 files; Failed processing 1 files`; f.acl[k] = {group: m[2], perm: {m: 'Modify', f: 'Full control', rx: 'Read & execute', r: 'Read', w: 'Write'}[m[3].toLowerCase()]}; return `processed file: ${k}\nSuccessfully processed 1 files; Failed processing 0 files`; }
    if ((m = c.match(/^icacls (\S+)$/i))) { const k = Object.keys(f.acl).find(x => norm(x) === norm(m[1])); return `${m[1]} BUILTIN\\Administrators:(OI)(CI)(F)\n         NT AUTHORITY\\SYSTEM:(OI)(CI)(F)${k ? `\n         CORP\\${f.acl[k].group}:(OI)(CI)(${{Modify: 'M', 'Full control': 'F', 'Read & execute': 'RX', Read: 'R', Write: 'W'}[f.acl[k].perm]})` : ''}\n\nSuccessfully processed 1 files; Failed processing 0 files`; }
    if ((m = c.match(/^robocopy (\S+) (\S+)(.*)$/i))) { const flags = m[3].toLowerCase(); f.robo = {src: m[1], dst: m[2], mir: /\/mir|\/purge/.test(flags)}; return `-------------------------------------------------------------------------------\n   ROBOCOPY     ::     Robust File Copy for Windows\n-------------------------------------------------------------------------------\n  Source : ${m[1]}\\\n    Dest : ${m[2]}\\\n Options : ${flags.trim() || '/COPY:DAT /R:1000000 /W:30'}\n\n               Total    Copied   Skipped  Mismatch    FAILED    Extras\n    Files :         3         3         0         0         0        ${f.robo.mir ? '14 (deleted)' : '14'}\n${f.robo.mir ? '\n  *EXTRA File 14 unrelated finance files were DELETED from the destination (/MIR).' : '\n  Extra files in the destination were left untouched.'}`; }
    // ----- directory services
    if (/^ntdsutil/i.test(c)) { if (st.host !== 'DC-RECOVERY') return 'ntdsutil: Run this on the recovered domain controller (Enter-PSSession DC-RECOVERY).'; if (/integrity|semantic database analysis/i.test(c)) { f.ntds = true; return 'Opening database [Current].\nExecuting Command: esentutl /g "C:\\Windows\\NTDS\\ntds.dit"\nIntegrity check successful.\nSemantic database analysis: no errors found.'; } return 'ntdsutil: activate instance ntds\nntdsutil: (use "files" then "integrity", or "semantic database analysis" then "go")'; }
    if (/^dcdiag/i.test(c)) { if (/\/test:(dns|replications|services)/i.test(c) || c.toLowerCase() === 'dcdiag') return `   Testing server: Default-First-Site\\${st.host === 'localhost' ? 'DC-RECOVERY' : st.host}\n      Starting test: Connectivity\n         ......................... passed test Connectivity\n      Starting test: Replications\n         ......................... passed test Replications`; return 'dcdiag: unknown test.'; }
    if ((m = c.match(/^w32tm \/config (.+)$/i))) { const a = m[1].toLowerCase(); if (/\/syncfromflags:domhier/.test(a)) { f.time = 'Approved domain hierarchy'; f.timeHost = st.host; } else if (/\/manualpeerlist/.test(a)) { f.time = 'Manual external peer'; f.timeHost = st.host; } return 'The command completed successfully.'; }
    if (/^w32tm \/resync/i.test(c)) return 'Sending resync command to local computer\nThe command completed successfully.';
    if (/^w32tm \/query \/source/i.test(c)) return f.time === 'Approved domain hierarchy' && f.timeHost === st.host ? 'DC-B.corp.local' : f.time === 'Manual external peer' ? 'time.external-ntp.example' : 'Local CMOS Clock';
    if ((m = c.match(/^runas \/user:(?:corp\\)?([\w-]+) /i))) { f.authTest = {user: m[1], host: st.host}; return `Enter the password for CORP\\${m[1]}:\nAttempting to start cmd /c whoami as user "CORP\\${m[1]}" ...\ncorp\\${m[1].toLowerCase()}`; }
    if ((m = c.match(/^repadmin \/options (\S+) (.+)$/i))) { const h = m[1].toUpperCase(), o = f.replOpts[h] ||= new Set(); m[2].split(/\s+/).forEach(x => { const k = x.replace(/^[+-]/, '').toUpperCase(); if (x.startsWith('-')) o.delete(k); else o.add(k); }); return `Current DSA Options: IS_GC ${[...o].join(' ')}\nNew DSA Options: IS_GC ${[...o].join(' ')}`; }
    if ((m = c.match(/^repadmin \/replicate (\S+) (\S+) (\S+)$/i))) { const dst = m[1].toUpperCase(), src = m[2].toUpperCase(); if ((f.replOpts[dst] || new Set()).has('DISABLE_INBOUND_REPL') || (f.replOpts[src] || new Set()).has('DISABLE_OUTBOUND_REPL')) return `DsReplicaSync() failed with status 8456 (0x2108):\n    The source server is currently rejecting replication requests.`; f.repl.push({dst, src}); return `Sync from ${src} to ${dst} completed successfully.`; }
    if (/^repadmin \/replsummary/i.test(c)) return 'Source DSA          largest delta    fails/total %%   error\n DC-RECOVERY             02m:11s    0 /   5    0\n DC-B                    02m:40s    0 /   5    0\n DC-A                  >60 days     5 /   5  100  (8456) The source server is currently rejecting replication requests.';
    // ----- volumes
    if (/^get-volume$/i.test(c)) { const v = f.mounts[st.host]; if (!v) return 'DriveLetter FileSystemLabel FileSystem HealthStatus SizeRemaining Size\n----------- --------------- ---------- ------------ ------------- ----\nC           System          NTFS       Healthy       41.2 GB       80 GB'; return 'DriveLetter FileSystemLabel   FileSystem HealthStatus SizeRemaining   Size\n----------- ---------------   ---------- ------------ -------------   ----\n' + Object.entries(v).map(([d, l]) => `${d.padEnd(11)} ${l.padEnd(17)} NTFS       Healthy       ${l === 'System' ? '41.2 GB' : '612 GB'}       ${l === 'System' ? '80 GB' : '1 TB'}`).join('\n'); }
    if ((m = c.match(/^get-partition -driveletter (\w) \| set-partition -newdriveletter (\w)$/i)) || (m = c.match(/^set-partition -driveletter (\w) -newdriveletter (\w)$/i))) { const v = f.mounts[st.host]; const a = m[1].toUpperCase(), b = m[2].toUpperCase(); if (!v || !v[a]) return `Get-Partition : No MSFT_Partition objects found with property 'DriveLetter' equal to '${a}'.`; if (v[b]) return `Set-Partition : The requested access path is already in use.`; v[b] = v[a]; delete v[a]; f.lastMount = {host: st.host, letter: b + ':', label: v[b]}; return ''; }
    // ----- cluster, backup, SQL, replay
    if (/^get-clusternode/i.test(c)) return `Name      State   Type\n----      -----   ----\nPAY-DB-A  ${f.stopped.includes('PAY-DB-A') ? 'Down  ' : 'Up    '}  Node\nPAY-DB-B  Up      Node`;
    if ((m = c.match(/^stop-clusternode (?:-name )?(\S+)$/i))) { const n = m[1].toUpperCase(); if (!/^PAY-DB-[AB]$/.test(n)) return `Stop-ClusterNode : The cluster node '${m[1]}' was not found.`; f.stopped.includes(n) || f.stopped.push(n); return `Name      State\n----      -----\n${n}  Down`; }
    if ((m = c.match(/^move-clustergroup (?:-name )?"?payments"?(?: -node)? (\S+)$/i))) { const n = m[1].toUpperCase(); if (f.stopped.includes(n)) return `Move-ClusterGroup : The cluster node ${n} is down.`; f.writer = n; return `Name      OwnerNode State\n----      --------- -----\nPayments  ${n}  Online`; }
    if (/^wbadmin get versions/i.test(c)) return ['PAY-0399', 'PAY-0400', 'PAY-0401-PARTIAL'].map(v => `Backup time: 11/2${v.endsWith('9') ? 7 : 8}/2026 1:00 AM\nBackup location: \\\\BACKUP01\\Payments\nVersion identifier: ${v}\nCan recover: Volume(s), File(s), Application(s)${v.includes('PARTIAL') ? '\nWARNING: backup did not complete (settlement log truncated)' : ''}`).join('\n\n');
    if ((m = c.match(/^wbadmin start recovery -version:(\S+) -itemtype:app -items:payments/i))) { if (f.writer === 'PAY-DB-A' && !f.stopped.includes('PAY-DB-A')) return 'ERROR - The old writer PAY-DB-A is still online and accepting writes. Fence it before restoring (Stop-ClusterNode PAY-DB-A).'; f.restoredSnap = m[1].toUpperCase(); return `Starting a recovery operation for version ${m[1]}...\nRecovery of Payments completed successfully.`; }
    if (/^invoke-sqlcmd/i.test(c)) { if (/dbcc checkdb/i.test(c)) { f.dbcc = f.restoredSnap ? 'Verified' : 'Not restored'; return f.restoredSnap ? 'CHECKDB found 0 allocation errors and 0 consistency errors in database \'Payments\'.' : 'Msg 911: Database \'Payments\' does not exist.'; } if (/settlement/i.test(c)) return f.restoredSnap ? 'LastCommittedSettlementId  CheckpointId\n-------------------------  ------------\nSTL-88412                  STL-88412' : 'Msg 208: Invalid object name.'; return 'Command(s) completed successfully.'; }
    if ((m = c.match(/^\.\\replay-settlements\.ps1(.*)$/i))) { const a = m[1]; const status = (a.match(/-status (\w+)/i) || [])[1] || 'All', key = (a.match(/-idempotencykey (\w+)/i) || [])[1] || ''; if (!key) return 'Replay-Settlements.ps1 : WARNING: no idempotency key supplied. Replaying without one may post duplicate settlements. Aborted.'; f.replay = {status, key}; return `Replaying ${status.toLowerCase() === 'uncommitted' ? 'uncommitted settlements (STL-88413 .. STL-88431)' : 'ALL settlements'} using key ${key} on ${f.writer}...\nDone. 19 settlements processed, 0 duplicates.`; }
    // ----- routing and firewall
    if (/^get-netroute/i.test(c)) { const r = f.routes[st.host] || []; return 'DestinationPrefix   NextHop      RouteMetric ifIndex\n-----------------   -------      ----------- -------\n0.0.0.0/0           172.30.0.1   0           4\n' + r.map(x => `${x.p.padEnd(19)} ${x.nh.padEnd(12)} 256         4`).join('\n'); }
    if ((m = c.match(/^new-netroute -destinationprefix (\S+) .*-nexthop (\S+)/i)) || (m = c.match(/^new-netroute .*-nexthop (\S+) .*-destinationprefix (\S+)/i) && [null, RegExp.$2, RegExp.$1])) { const r = f.routes[st.host] ||= []; r.push({p: m[1], nh: m[2]}); f.lastRoute = {host: st.host, p: m[1], nh: m[2]}; return `ifIndex DestinationPrefix NextHop    RouteMetric PolicyStore\n------- ----------------- -------    ----------- -----------\n4       ${m[1]}     ${m[2]} 256         ActiveStore`; }
    if ((m = c.match(/^remove-netroute -destinationprefix (\S+)/i))) { const r = f.routes[st.host] || []; const i = r.findIndex(x => x.p === m[1]); if (i < 0) return `Remove-NetRoute : No matching MSFT_NetRoute objects found by CIM query for instances of the ROOT/StandardCimv2/MSFT_NetRoute class.`; r.splice(i, 1); f.routeEdit = st.host; return ''; }
    if (/^new-netfirewallrule/i.test(c)) { const g = k => (c.match(new RegExp(`-${k} (?:"([^"]+)"|(\\S+))`, 'i')) || []).slice(1).find(Boolean) || ''; const r = {name: g('displayname'), dir: g('direction') || 'Inbound', proto: g('protocol'), lport: g('localport'), rport: g('remoteport'), ra: g('remoteaddress'), la: g('localaddress'), action: g('action') || 'Allow', host: st.host}; f.fw.push(r); return `Name        : {${hash(r.name).slice(0, 8)}-...}\nDisplayName : ${r.name}\nEnabled     : True\nDirection   : ${r.dir}\nAction      : ${r.action}\nPrimaryStatus : OK`; }
    // ----- services and evidence
    if ((m = c.match(/^get-service (\S+)$/i))) { const s = f.svc[m[1]]; return s ? `Status   Name           DisplayName\n------   ----           -----------\n${s.status.padEnd(8)} ${m[1].padEnd(14)} Remote Assist X Agent` : `Get-Service : Cannot find any service with service name '${m[1]}'.`; }
    if ((m = c.match(/^wevtutil epl (\w+) (\S+)$/i))) { (f.evidence[st.host] ||= []).push(m[2]); return ''; }
    if ((m = c.match(/^get-service (\S+) \| export-clixml (\S+)$/i)) || (m = c.match(/^copy-item .*remoteassistx.* (\S+)$/i) && [null, 'RemoteAssistX', RegExp.$1])) { (f.evidence[st.host] ||= []).push(m[2]); return ''; }
    if ((m = c.match(/^set-service (?:-name )?(\S+) -startuptype (\w+)$/i))) { const s = f.svc[m[1]]; if (!s) return `Set-Service : Service '${m[1]}' was not found on computer '${st.host}'.`; if (st.host !== 'APP-21') return `Set-Service : Service '${m[1]}' was not found on computer '${st.host}'.`; s.start = m[2]; f.svcAction = {host: st.host, svc: m[1], evidenceFirst: !!(f.evidence['APP-21'] || []).length}; return ''; }
    if ((m = c.match(/^stop-service (?:-name )?(\S+)(?: -force)?$/i))) { const s = f.svc[m[1]]; if (!s || st.host !== 'APP-21') return `Stop-Service : Cannot find any service with service name '${m[1]}'.`; s.status = 'Stopped'; return ''; }
    if ((m = c.match(/^remove-item .*remoteassistx/i))) { f.deletedBinary = true; return ''; }
    // ----- AWS CLI
    if (/^aws /i.test(c)) {
      if ((m = c.match(/^aws iam list-access-keys --user-name (\S+)$/i))) return JSON.stringify({AccessKeyMetadata: Object.entries(f.keys).map(([k, s]) => ({UserName: m[1], AccessKeyId: k, Status: s}))}, null, 2);
      if ((m = c.match(/^aws iam update-access-key --user-name (\S+) --access-key-id (\S+) --status (\w+)$/i))) { if (!f.keys[m[2]]) return `An error occurred (NoSuchEntity) when calling the UpdateAccessKey operation: The Access Key with id ${m[2]} cannot be found.`; f.keys[m[2]] = m[3][0].toUpperCase() + m[3].slice(1).toLowerCase(); f.keyUser = m[1]; return ''; }
      if ((m = c.match(/^aws iam delete-access-key --user-name (\S+) --access-key-id (\S+)$/i))) { delete f.keys[m[2]]; f.keyUser = m[1]; f.keyDeleted = true; return ''; }
      if ((m = c.match(/^aws iam list-attached-role-policies --role-name (\S+)$/i))) return JSON.stringify({AttachedPolicies: (f.rolePolicies[m[1]] || []).map(p => ({PolicyName: p, PolicyArn: `arn:aws:iam::111122223333:policy/${p}`}))}, null, 2);
      if ((m = c.match(/^aws iam (attach|detach)-role-policy --role-name (\S+) --policy-arn arn:aws:iam::(?:aws|111122223333):policy\/(\S+)$/i))) { const r = f.rolePolicies[m[2]] ||= []; if (m[1].toLowerCase() === 'attach') r.includes(m[3]) || r.push(m[3]); else f.rolePolicies[m[2]] = r.filter(x => x !== m[3]); f.roleEdit = m[2]; return ''; }
      return `usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\naws: error: argument operation: Invalid choice`;
    }
    const w = c.split(' ')[0];
    return notRec(w);
  }
  const derive = (st) => (id, t) => {
    const f = st.f, ex = t.expected;
    switch (id) {
      case 'asysadmin11repair1': return f.ntds && f.authTest && {databaseCheck: 'Passed', timeSource: f.timeHost === 'DC-RECOVERY' ? f.time : 'Local CMOS Clock', authentication: f.authTest.host === 'DC-RECOVERY' ? 'Test account passed' : 'Not tested on DC-RECOVERY'};
      case 'asysadmin11repair3': { const r = f.repl.at(-1), q = f.replOpts['DC-A']; return r && {primary: r.src, secondary: r.dst, untrustedCopy: q?.has('DISABLE_INBOUND_REPL') && q?.has('DISABLE_OUTBOUND_REPL') ? 'Quarantined' : 'Replicating'}; }
      case 'sysadmin9fix1': case 'asysadmin15repair1': { const k = id === 'sysadmin9fix1' ? 'D:\\Restore\\Budget-2026' : 'D:\\Staging\\PROJECTS', a = f.acl[k]; if (!a) return null; const ok = f.hashes[k] === 'SHA256' && f.manifests[k]; return id === 'sysadmin9fix1' ? {manifest: ok ? 'SHA-256 verified' : 'Not verified', group: a.group, permission: a.perm} : {manifest: ok ? 'SHA-256 matched' : 'Not verified', acl: `${a.group} ${a.perm}`, staging: 'Isolated'}; }
      case 'sysadmin9fix2': return f.robo && norm(f.robo.src) === norm('D:\\Restore\\Budget-2026') && {destination: f.robo.dst, preserveUnrelated: f.robo.mir ? 'No' : 'Yes'};
      case 'asysadmin15repair2': return f.lastMount && {host: f.lastMount.host, mount: f.lastMount.letter, volume: f.lastMount.label};
      case 'aintegrated13repair2': return f.restoredSnap && f.dbcc && {oldWriter: f.stopped.includes('PAY-DB-A') ? 'Fenced' : 'Online', snapshot: f.restoredSnap, settlementCheckpoint: f.dbcc};
      case 'aintegrated13repair3': return f.replay && {writer: f.writer, idempotencyKey: f.replay.key, replay: /uncommitted/i.test(f.replay.status) ? 'Uncommitted settlements only' : 'All settlements'};
      case 'aintegrated13repair0': { const r = f.lastRoute, w = f.fw.at(-1); return r && w && {destination: r.p, nextHop: r.nh, port: w.rport || w.lport}; }
      case 'aintegrated12repair1': { const w = f.fw.at(-1); return w && {source: w.ra, destination: w.la, port: w.lport}; }
      case 'aintegrated15repair2': { if (f.routeEdit !== 'OT-GW-B') return null; const r = f.routes['OT-GW-B']; return {gateway: 'OT-GW-B', destination: r.length === 1 && r[0].name === 'Telemetry collector' ? 'Telemetry collector only' : r.length ? 'Mixed routes' : 'No routes', controllerRoute: r.some(x => x.p === '10.60.10.0/24') ? 'Present' : 'Removed'}; }
      case 'acyber11repair3': { const a = f.svcAction; return a && {host: a.host, service: a.svc, action: /disabled/i.test(f.svc[a.svc].start) ? (a.evidenceFirst ? 'Disable after evidence export' : 'Disable without evidence') : 'Left enabled'}; }
      case 'acyber15repair3': { const r = f.roleEdit, k = f.keyUser; if (!r || !k) return null; const pol = f.rolePolicies[r]; return {workload: r, role: pol.length === 1 ? pol[0] : pol.join(', ') || 'None', staticKeys: Object.values(f.keys).every(s => s === 'Inactive') ? 'Disabled' : 'Active'}; }
    }
    return null;
  };
  function openPs(win) {
    const st = S(win);
    const dlg = dialog({id: 'ps', title: 'Administrator: Windows PowerShell', owner: win, width: 780, icon: 'admin', html: `<div class="r10-term r11-ps" data-ps-term><pre data-ps-out></pre><label class="r10-line"><span data-ps-prompt></span><input data-ps-in spellcheck="false" autocomplete="off" aria-label="PowerShell command"></label></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
    const out = dlg.querySelector('[data-ps-out]'), inp = dlg.querySelector('[data-ps-in]');
    const draw = () => { out.textContent = st.out; dlg.querySelector('[data-ps-prompt]').textContent = prompt(st); out.parentElement.scrollTop = 1e6; };
    inp.onkeydown = e => {
      if (e.key === 'ArrowUp' && st.hist.length) { inp.value = st.hist[st.hist.length - 1]; return; }
      if (e.key !== 'Enter') return;
      const line = inp.value; inp.value = ''; st.hist.push(line);
      const p = prompt(st), r = run(st, line);
      st.out += p + line + '\n' + (r ? r + '\n' : '');
      say(dlg, tryCommit(PS_IDS, derive(st))); draw();
    };
    dlg.querySelector('[data-ps-term]').onclick = () => inp.focus();
    dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('ps');
    draw(); inp.focus();
  }
  const CMDS = {
    asysadmin11repair1: ['Enter-PSSession DC-RECOVERY', 'ntdsutil "activate instance ntds" files integrity quit quit', 'w32tm /config /syncfromflags:domhier /update', 'w32tm /resync', 'w32tm /query /source', 'runas /user:corp\\recovery-test "cmd /c whoami"', 'Exit-PSSession'],
    asysadmin11repair3: ['repadmin /replsummary', 'repadmin /options DC-A +DISABLE_INBOUND_REPL +DISABLE_OUTBOUND_REPL', 'repadmin /replicate DC-B DC-RECOVERY DC=corp,DC=local'],
    sysadmin9fix1: ['Get-ChildItem D:\\Restore\\Budget-2026', 'Get-FileHash D:\\Restore\\Budget-2026\\* -Algorithm SHA256', 'Get-Content D:\\Restore\\Budget-2026\\manifest.sha256', 'icacls D:\\Restore\\Budget-2026 /grant "CORP\\Payroll-Staff:(OI)(CI)M"'],
    sysadmin9fix2: ['robocopy D:\\Restore\\Budget-2026 D:\\Finance\\Budget-2026 /E /COPY:DATS'],
    asysadmin15repair1: ['Get-FileHash D:\\Staging\\PROJECTS\\* -Algorithm SHA256', 'Get-Content D:\\Staging\\PROJECTS\\manifest.sha256', 'icacls D:\\Staging\\PROJECTS /grant "CORP\\Project-Staff:(OI)(CI)M"'],
    asysadmin15repair2: ['Enter-PSSession APP-B', 'Get-Volume', 'Get-Partition -DriveLetter E | Set-Partition -NewDriveLetter P', 'Get-Volume', 'Exit-PSSession'],
    aintegrated13repair2: ['Get-ClusterNode', 'Stop-ClusterNode PAY-DB-A', 'wbadmin get versions', 'wbadmin start recovery -version:PAY-0400 -itemtype:App -items:Payments -recoverytarget:PAY-DB-B', 'Invoke-Sqlcmd -ServerInstance PAY-DB-B -Query "DBCC CHECKDB(Payments)"', 'Invoke-Sqlcmd -ServerInstance PAY-DB-B -Query "SELECT LastCommittedSettlementId, CheckpointId FROM dbo.SettlementCheckpoint"'],
    aintegrated13repair3: ['Move-ClusterGroup Payments -Node PAY-DB-B', '.\\Replay-Settlements.ps1 -Status Uncommitted -IdempotencyKey settlementId'],
    aintegrated13repair0: ['Enter-PSSession EDGE-RTR', 'New-NetRoute -DestinationPrefix 10.120.2.0/24 -InterfaceAlias Ethernet0 -NextHop 172.30.0.2', 'New-NetFirewallRule -DisplayName "Payments app 443" -Direction Outbound -Protocol TCP -RemoteAddress 10.120.2.0/24 -RemotePort 443 -Action Allow', 'Exit-PSSession'],
    aintegrated12repair1: ['New-NetFirewallRule -DisplayName "Merger app private route" -Direction Inbound -Protocol TCP -RemoteAddress 10.110.20.0/24 -LocalAddress 10.100.8.20 -LocalPort 443 -Action Allow'],
    aintegrated15repair2: ['Enter-PSSession OT-GW-B', 'Get-NetRoute', 'Remove-NetRoute -DestinationPrefix 10.60.10.0/24 -Confirm:$false', 'Get-NetRoute', 'Exit-PSSession'],
    acyber11repair3: ['Enter-PSSession APP-21', 'Get-Service RemoteAssistX', 'wevtutil epl System C:\\Evidence\\APP-21-System.evtx', 'Get-Service RemoteAssistX | Export-Clixml C:\\Evidence\\RemoteAssistX.xml', 'Stop-Service RemoteAssistX -Force', 'Set-Service RemoteAssistX -StartupType Disabled', 'Exit-PSSession'],
    acyber15repair3: ['aws iam list-attached-role-policies --role-name deploy-runner', 'aws iam detach-role-policy --role-name deploy-runner --policy-arn arn:aws:iam::aws:policy/AdministratorAccess', 'aws iam attach-role-policy --role-name deploy-runner --policy-arn arn:aws:iam::111122223333:policy/DeployScoped', 'aws iam list-access-keys --user-name deploy-runner', 'aws iam update-access-key --user-name deploy-runner --access-key-id AKIAEXAMPLEDEPLOY01 --status Inactive']
  };
  const WHY = {
    asysadmin11repair1: 'Connect to the recovered domain controller, check the directory database, point time at the domain hierarchy and prove a test account can sign in:',
    asysadmin11repair3: 'Check replication health, quarantine the untrusted copy DC-A (block inbound and outbound replication), then replicate DC-B from the trusted DC-RECOVERY:',
    sysadmin9fix1: 'Hash the restored files, compare them with the signed manifest, then grant Payroll-Staff Modify (M) on the restored folder:',
    sysadmin9fix2: 'Copy only the recovered folder into place. Use /E, not /MIR: /MIR would delete the unrelated files already in the destination.',
    asysadmin15repair1: 'Hash the staged dataset, compare it with the manifest, then grant Project-Staff Modify:',
    asysadmin15repair2: 'Connect to APP-B, find the PROJECTS-RESTORED volume and give it the drive letter the application expects:',
    aintegrated13repair2: 'Fence the old writer first, restore the last complete snapshot (not the partial one), then check the database and the settlement checkpoint:',
    aintegrated13repair3: 'Make PAY-DB-B the only writer, then replay only uncommitted settlements using the idempotency key so nothing posts twice:',
    aintegrated13repair0: 'On the edge router add the route to the payment network and allow only HTTPS to it:',
    aintegrated12repair1: 'Allow only the acquired subnet to reach the application server on port 443:',
    aintegrated15repair2: 'On the standby OT gateway remove the controller-network route so only the telemetry collector stays reachable:',
    acyber11repair3: 'On APP-21 export the evidence first, then stop and disable the persistence service. Do not delete the binary.',
    acyber15repair3: 'Replace the admin policy on the deploy-runner role with the scoped one and deactivate its static access key:'
  };
  R.serverTools[TOOL] = {
    handles: t => PS_IDS.includes(t.id), open: openPs,
    plan: (t, o) => {
      const list = CMDS[t.id], X = D('ps');
      return [step(t, o.text, o.ops), step(t, `${esc(WHY[t.id])}<pre class="rt-cmd">${list.map(esc).join('\n')}</pre>Type each command and press Enter, then close the window.`, [...list.flatMap(l => [{op: 'fill', sel: `${X} [data-ps-in]`, value: l}, {op: 'press', sel: `${X} [data-ps-in]`, value: 'Enter'}]), {op: 'click', sel: `${X} [data-rt-act="close"]`}])];
    }
  };

  /* ======================================================= IIS Manager: Application Request Routing server farm */
  (() => {
    const ID = 'aintegrated12repair3', base = R.serverTools['IIS Manager'];
    if (!base) return;
    const S = win => (win._rtSt11 ||= {}).arr ||= {servers: {'MERGER-NEW': {online: true, cert: 'CN=merger.corp.local (new, chain incomplete)'}, 'MERGER-OLD': {online: false, cert: 'CN=merger.corp.local (previously verified chain)'}}, touched: false};
    function openArr(win) {
      const st = S(win);
      const dlg = dialog({id: 'arr', title: 'Internet Information Services (IIS) Manager', owner: win, width: 800, icon: 'admin', html: `<div class="r6-mmc"><div class="rt-mini-tree"><b>Start Page</b><span class="d2">WEB-FRONT01</span><span class="d3">Application Pools</span><span class="d3">Sites</span><span class="d3">Server Farms</span><button type="button" class="d3 sel" style="padding-left:48px">MergerFarm</button></div><div data-arr-main></div><aside class="r6-actions"><h4>Actions</h4><button type="button" data-arr-act="online">Add to Load Balance</button><button type="button" data-arr-act="offline">Take Server Offline</button><button type="button" data-arr-act="cert">Server Certificate...</button><button type="button" data-arr-act="health">Health Test</button></aside></div><p class="r6-msg" data-r6-msg></p><footer class="rt-btns"><button type="button" data-rt-act="close">Close</button></footer>`});
      let sel = null;
      const draw = () => { dlg.querySelector('[data-arr-main]').innerHTML = `<h3 class="r6-iish">MergerFarm ▸ Monitoring and Management</h3><table class="rt-grid r6-table"><tr><th>Server</th><th>Status</th><th>Health</th><th>Certificate</th></tr>${Object.entries(st.servers).map(([n, s]) => `<tr data-arr-srv="${n}" class="${sel === n ? 'sel' : ''}"><td>${n}</td><td>${s.online ? 'Available' : 'Unavailable (offline)'}</td><td>${n === 'MERGER-NEW' ? 'Unhealthy: TLS chain validation failed' : 'Healthy'}</td><td>${esc(s.cert)}</td></tr>`).join('')}</table><p class="rt-note">Select a server, then use Actions.</p>`; $$('[data-arr-srv]', dlg).forEach(r => r.onclick = () => { sel = r.dataset.arrSrv; draw(); }); };
      $$('[data-arr-act]', dlg).forEach(b => b.onclick = async () => {
        if (!sel) { msgbox('IIS Manager', 'Select a server in the farm first.', {owner: dlg}); return; }
        const s = st.servers[sel], a = b.dataset.arrAct;
        if (a === 'health') { msgbox('Health Test', sel === 'MERGER-NEW' ? 'https://merger-new/health: TLS handshake failed (unable to build certificate chain).' : 'https://merger-old/health: 200 OK in 41 ms.', {owner: dlg}); return; }
        if (a === 'online') s.online = true;
        if (a === 'offline') { if (await msgbox('Take Server Offline', `Take ${sel} offline? Choose Yes to stop sending it new requests (existing connections drain).`, {owner: dlg, buttons: ['Yes', 'No'], icon: 'warn'}) !== 'Yes') return; s.online = false; }
        if (a === 'cert') { const d = dialog({id: 'arr-cert', title: 'Server Certificate', owner: dlg, width: 420, html: `<div class="rt-pad"><p>Certificate presented by ${sel}:</p><select data-arr-cert>${['CN=merger.corp.local (previously verified chain)', 'CN=merger.corp.local (new, chain incomplete)', 'CN=WIN-SELFSIGNED'].map(x => `<option ${x === s.cert ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div><footer class="rt-btns"><button type="button" class="rt-default" data-rt-act="ok">OK</button><button type="button" data-rt-act="cancel">Cancel</button></footer>`}); d.querySelector('[data-rt-act=cancel]').onclick = () => closeDialog('arr-cert'); await new Promise(res => { d.querySelector('[data-rt-act=ok]').onclick = () => { s.cert = d.querySelector('[data-arr-cert]').value; closeDialog('arr-cert'); res(); }; }); }
        st.touched = true; say(dlg, tryCommit([ID], () => { const live = Object.entries(st.servers).filter(([, x]) => x.online); return live.length === 1 && {endpoint: live[0][0], certificate: /previously verified/.test(live[0][1].cert) ? 'Previously verified chain' : 'Unverified chain', newEndpoint: st.servers['MERGER-NEW'].online ? 'Serving traffic' : 'Quarantined'}; })); draw();
      });
      dlg.querySelector('[data-rt-act=close]').onclick = () => closeDialog('arr');
      draw();
    }
    const tech = () => rt().current.data.tasks.filter(t => t.app === 'server' && R.serverToolFor?.(t) === 'IIS Manager');
    R.serverTools['IIS Manager'] = {
      handles: t => t.id === ID || base.handles(t),
      open: win => (tech().some(t => t.id === ID) ? openArr : base.open)(win),
      plan: (t, o) => t.id !== ID ? base.plan(t, o) : [step(t, o.text, o.ops), step(t, `Expand ${code('Server Farms')} ▸ ${code('MergerFarm')}. Select ${code('MERGER-NEW')} and run ${code('Health Test')}: its certificate chain fails. Click ${code('Take Server Offline')} and confirm ${code('Yes')} to quarantine it. Select ${code('MERGER-OLD')}, check ${code('Server Certificate...')} is the previously verified chain, click ${code('OK')}, then ${code('Add to Load Balance')}.`, [{op: 'click', sel: '[data-arr-srv="MERGER-NEW"]'}, {op: 'click', sel: '[data-arr-act="health"]'}, {op: 'click', sel: '.rt-msgbox [data-rt-msg="OK"]'}, {op: 'click', sel: '[data-arr-act="offline"]'}, {op: 'click', sel: '.rt-msgbox [data-rt-msg="Yes"]'}, {op: 'click', sel: '[data-arr-srv="MERGER-OLD"]'}, {op: 'click', sel: '[data-arr-act="cert"]'}, {op: 'select', sel: '[data-arr-cert]', value: 'CN=merger.corp.local (previously verified chain)'}, {op: 'click', sel: `${D('arr-cert')} [data-rt-act="ok"]`}, {op: 'click', sel: '[data-arr-act="online"]'}, {op: 'click', sel: `${D('arr')} [data-rt-act="close"]`}])]
    };
  })();
})();
