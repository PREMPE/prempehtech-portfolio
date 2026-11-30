(() => {
"use strict";

const APP_DEFS = {
  basics: {label:"Cybersecurity Learning Desk",glyph:"Learn",kind:"mmc"},
  network: { label:"Network Connections", glyph:"NET", kind:"settings" },
  cmd: { label:"Command Prompt", glyph:"C:\\", kind:"terminal" },
  powershell: { label:"Windows PowerShell", glyph:">_", kind:"terminal" },
  switch: { label:"Switch Console", glyph:"SW", kind:"terminal" },
  router: { label:"Router Console", glyph:"R1", kind:"terminal" },
  cloudconsole: {label:"Cloud Management Console",glyph:"AWS",kind:"cloud"},
  cloudshell: {label:"AWS CloudShell (Simulated)",glyph:"$_",kind:"terminal"},
  firewall: { label:"Windows Defender Firewall", glyph:"FW", kind:"mmc" },
  dhcp: { label:"DHCP Manager", glyph:"DH", kind:"mmc" },
  dns: { label:"DNS Manager", glyph:"DNS", kind:"mmc" },
  aduc: { label:"Active Directory Users and Computers", glyph:"AD", kind:"mmc" },
  gpmc: { label:"Group Policy Management", glyph:"GP", kind:"mmc" },
  services: { label:"Services", glyph:"SV", kind:"mmc" },
  server: { label:"Server Manager", glyph:"SRV", kind:"mmc" },
  event: { label:"Event Viewer", glyph:"EV", kind:"event" },
  siem: { label:"Security Operations Console", glyph:"SOC", kind:"siem" },
  endpoint: { label:"Endpoint Security", glyph:"EDR", kind:"siem" }
};

const COMMAND_DOCS = {
  "ipconfig": {what:"Displays Windows IP configuration.",means:"Shows the active adapter address, subnet mask, gateway, and related TCP/IP settings.",why:"It is usually the first place to verify whether a workstation has the address you expect."},
  "ipconfig /renew": {what:"Requests a fresh DHCP lease.",means:"The client asks the DHCP server for valid addressing information again.",why:"Use it after repairing DHCP or when a workstation has an incorrect or expired lease."},
  "ping": {what:"Sends ICMP echo requests to test reachability.",means:"Replies prove that an IP path is working to the destination.",why:"Testing the gateway and then a remote host helps narrow down where connectivity breaks."},
  "tracert": {what:"Shows the routed hops toward a destination.",means:"Each hop is a Layer 3 device the traffic crosses.",why:"It helps identify where a route stops or which part of the network is failing."},
  "nslookup": {what:"Queries DNS for name-resolution information.",means:"It shows which DNS server answered and what IP a hostname resolves to.",why:"A network can be reachable by IP while applications fail because DNS is wrong."},
  "arp -a": {what:"Displays the local ARP cache.",means:"Maps local IPv4 addresses to MAC addresses.",why:"It helps verify Layer 2 neighbor discovery and spot unexpected mappings."},
  "gpupdate /force": {what:"Forces Windows Group Policy to refresh.",means:"The computer and user reprocess applicable GPO settings.",why:"It validates that a newly linked or corrected policy can reach the client."},
  "gpresult /r": {what:"Displays Resultant Set of Policy summary.",means:"Shows which GPOs actually applied to the user and computer.",why:"A GPO existing in the console does not prove it applied to the endpoint."},
  "get-service w3svc": {what:"Queries the IIS World Wide Web Publishing Service.",means:"Shows whether W3SVC is Running, Stopped, or another state.",why:"It verifies the service after recovery instead of assuming the GUI action worked."},
  "dcdiag /test:advertising": {what:"Tests whether a domain controller is advertising required services.",means:"Checks if clients should be able to discover and use the DC.",why:"Authentication problems can occur when a DC is online but not advertising correctly."},
  "nltest /dsgetdc:corp.local": {what:"Asks Windows to locate a domain controller for corp.local.",means:"Returns the DC a client can discover for the domain.",why:"It proves domain discovery is working from the client perspective."},
  "vlan 10": {what:"Creates or enters VLAN 10 configuration on a switch.",means:"Defines a separate Layer 2 broadcast domain.",why:"VLANs separate groups of devices without needing separate physical switches."},
  "vlan 20": {what:"Creates or enters VLAN 20 configuration on a switch.",means:"Defines another Layer 2 broadcast domain.",why:"Servers and users can be segmented for performance, security, and policy control."},
  "switchport mode trunk": {what:"Configures a switch port as a VLAN trunk.",means:"The link can carry tagged traffic for multiple VLANs.",why:"A trunk is required when one physical link must transport more than one VLAN."},
  "name engineering": {what:"Assigns the name ENGINEERING to the current VLAN.",means:"Gives administrators a readable label instead of relying only on the VLAN number.",why:"Clear naming reduces configuration mistakes in larger environments."}
};
Object.assign(COMMAND_DOCS,{
 "show ip route":{what:"Displays the router routing table.",means:"Prefixes and next hops show where the router forwards each destination.",why:"Compare the HQ prefix and next hop with the approved network design before changing a route."},
 "show ip interface brief":{what:"Lists interface addresses and link/protocol states.",means:"Both status and protocol should be up on required links.",why:"A correct route cannot work across a down interface."},
 "show vlan brief":{what:"Lists VLANs and access-port membership.",means:"Each VLAN is a separate Layer 2 broadcast domain.",why:"Verify the VLAN exists before testing routed connectivity."},
 "show interfaces trunk":{what:"Lists trunk links and allowed VLANs.",means:"Only allowed VLANs can cross the uplink.",why:"Missing VLANs on a trunk break connectivity even when addressing is correct."},
 "enable":{what:"Enters privileged EXEC mode.",means:"The prompt changes from > to #.",why:"Privileged mode is required before device configuration."},
 "configure terminal":{what:"Enters global configuration mode.",means:"The prompt changes to (config)#.",why:"Configuration changes belong here rather than in a Windows shell."},
 "ip route":{what:"Installs a static route for a destination network.",means:"Supply network, subnet mask, and reachable next-hop address.",why:"The correct next hop restores the intended path without changing unrelated routes."},
 "interface":{what:"Selects an interface for configuration.",means:"Subsequent interface commands apply only to that port.",why:"Select the uplink before configuring trunking."}
});

const SCENARIOS = {
networking:{
1:{title:"Bring the Office PC Online",role:"Junior IT Support Technician",ticket:"PC-01 was moved to a new desk and cannot reach the internal server. Configure its adapter and prove end-to-end connectivity. Validation targets: gateway 192.168.10.1; internal server 10.0.0.10; internal hostname intranet.corp.local, which must resolve to 10.0.0.10.",apps:["network","cmd"],tags:["IPv4","Gateway","DNS","Ping"],tasks:[
{id:"n1cfg",app:"network",title:"Configure Ethernet adapter",type:"form",help:"Use a static address on the 192.168.10.0/24 user LAN.",fields:[["ip","IPv4 address","text"],["mask","Subnet mask","text"],["gateway","Default gateway","text"],["dns","Preferred DNS","text"]],expected:{ip:"192.168.10.10",mask:"255.255.255.0",gateway:"192.168.10.1",dns:"192.168.10.53"}},
{id:"n1ping",app:"cmd",title:"Verify the network path",type:"command",required:["ping 192.168.10.1","ping 10.0.0.10"],responses:{"ping 192.168.10.1":"Reply from 192.168.10.1: bytes=32 time<1ms TTL=64\nPackets: Sent = 4, Received = 4, Lost = 0","ping 10.0.0.10":"Reply from 10.0.0.10: bytes=32 time=2ms TTL=63\nPackets: Sent = 4, Received = 4, Lost = 0"}},
{id:"n1dns",app:"cmd",title:"Verify name resolution",type:"command",required:["nslookup intranet.corp.local"],responses:{"nslookup intranet.corp.local":"Server: dns01.corp.local\nAddress: 192.168.10.53\n\nName: intranet.corp.local\nAddress: 10.0.0.10"}}
]},
2:{title:"Repair DHCP and DNS for the Support VLAN",role:"Junior Network Technician",ticket:"Support workstations receive bad addresses and cannot resolve files.corp.local. Repair the DHCP scope and DNS record, then renew a client.",apps:["dhcp","dns","cmd"],tags:["DHCP","DNS","Client Renewal"],tasks:[
{id:"n2dhcp",app:"dhcp",title:"Correct the DHCP scope",type:"form",fields:[["start","Start IP","text"],["end","End IP","text"],["router","Router option","text"],["dns","DNS server option","text"]],expected:{start:"192.168.20.100",end:"192.168.20.200",router:"192.168.20.1",dns:"192.168.10.53"}},
{id:"n2dns",app:"dns",title:"Create the missing A record",type:"form",fields:[["name","Host name","text"],["address","IP address","text"]],expected:{name:"files",address:"10.0.0.20"}},
{id:"n2client",app:"cmd",title:"Renew and test the client",type:"command",required:["ipconfig /renew","nslookup files.corp.local"],responses:{"ipconfig /renew":"Windows IP Configuration\nEthernet adapter: 192.168.20.114 /24\nGateway: 192.168.20.1","nslookup files.corp.local":"Name: files.corp.local\nAddress: 10.0.0.20"}}
]},
3:{title:"Segment Users and Servers with VLANs",role:"Network Administrator",ticket:"A new server VLAN must be introduced without mixing user and server broadcast domains. Configure the switch and router-on-a-stick path.",apps:["switch","router","cmd"],tags:["VLANs","Trunking","Inter-VLAN Routing"],tasks:[
{id:"n3switch",app:"switch",title:"Build VLANs and trunk",type:"command",required:["vlan 10","name users","vlan 20","name servers","switchport mode trunk","switchport trunk allowed vlan 10,20"],responses:{"vlan 10":"VLAN 10 created: USERS","vlan 20":"VLAN 20 created: SERVERS","switchport mode trunk":"Gi0/24 changed to trunking mode"}},
{id:"n3router",app:"router",title:"Configure router subinterfaces",type:"form",fields:[["users","G0/0.10 address","text"],["servers","G0/0.20 address","text"],["encap10","VLAN for G0/0.10","text"],["encap20","VLAN for G0/0.20","text"]],expected:{users:"192.168.10.1",servers:"192.168.20.1",encap10:"10",encap20:"20"}},
{id:"n3test",app:"cmd",title:"Prove inter-VLAN routing",type:"command",required:["ping 192.168.20.10"],responses:{"ping 192.168.20.10":"Reply from 192.168.20.10: bytes=32 time=1ms TTL=127\nInter-VLAN routing verified."}}
]},
4:{title:"Diagnose an ACL Blocking Finance",role:"Network Operations Analyst",ticket:"Finance clients can reach their gateway and DNS, but the finance application at 10.40.0.25 is unreachable. Determine whether routing or policy is responsible and correct the access list.",apps:["router","cmd"],tags:["ACL","Traceroute","Troubleshooting"],tasks:[
{id:"n4trace",app:"cmd",title:"Locate where traffic stops",type:"command",required:["tracert 10.40.0.25"],responses:{"tracert 10.40.0.25":"1  172.16.20.1\n2  172.16.254.1\n3  * * * Request timed out."}},
{id:"n4acl",app:"router",title:"Correct the Finance ACL",type:"form",evidence:[["10","deny ip 172.16.20.0/24 10.40.0.0/24"],["20","permit ip any any"]],fields:[["action","Action","select",["permit","deny"]],["source","Source network","text"],["destination","Destination host","text"]],expected:{action:"permit",source:"172.16.20.0/24",destination:"10.40.0.25"}},
{id:"n4verify",app:"cmd",title:"Validate application reachability",type:"command",required:["ping 10.40.0.25"],responses:{"ping 10.40.0.25":"Reply from 10.40.0.25: bytes=32 time=4ms TTL=61\nFinance application path restored."}}
]},
5:{title:"Restore Branch-to-HQ Connectivity",role:"Mid-Level Network Engineer",ticket:"The branch office lost access to the HQ application network after a routing change. Restore the route and ensure private traffic is not translated before the VPN.",apps:["router","firewall","cmd"],tags:["Static Route","VPN Traffic","NAT Exemption"],tasks:[
{id:"n5route",app:"router",title:"Restore the HQ route",type:"form",fields:[["network","Destination network","text"],["mask","Prefix/mask","text"],["next","Next hop","text"]],expected:{network:"10.50.0.0",mask:"255.255.0.0",next:"172.16.254.2"}},
{id:"n5nat",app:"firewall",title:"Create VPN NAT exemption",type:"form",fields:[["source","Branch network","text"],["destination","HQ network","text"],["action","NAT action","select",["Do not NAT","Translate"]]],expected:{source:"172.16.30.0/24",destination:"10.50.0.0/16",action:"Do not NAT"}},
{id:"n5verify",app:"cmd",title:"Validate branch-to-HQ traffic",type:"command",required:["tracert 10.50.10.20","ping 10.50.10.20"],responses:{"tracert 10.50.10.20":"1 172.16.30.1\n2 172.16.254.2\n3 10.50.10.20","ping 10.50.10.20":"Reply from 10.50.10.20: time=8ms TTL=61\nHQ application reachable."}}
]}
},
sysadmin:{
1:{title:"Provision an Accounting Employee",role:"Junior Systems Technician",ticket:"HR approved Jordan Lee. Create the domain account, place it correctly, and grant Finance access using role-based permissions.",apps:["aduc","server"],tags:["AD Users","Groups","Permissions"],tasks:[
{id:"s1user",app:"aduc",title:"Create Jordan Lee",type:"form",fields:[["username","User logon name","text"],["display","Full name","text"],["ou","Organizational Unit","select",["Accounting","IT","HR"]]],expected:{username:"jlee",display:"Jordan Lee",ou:"Accounting"}},
{id:"s1group",app:"aduc",title:"Assign department membership",type:"form",fields:[["group","Security group","select",["Accounting","Domain Admins","Everyone"]]],expected:{group:"Accounting"}},
{id:"s1perm",app:"server",title:"Grant Finance folder access",type:"form",fields:[["principal","Principal","select",["Accounting","jlee","Everyone"]],["permission","Permission","select",["Read","Modify","Full Control"]]],expected:{principal:"Accounting",permission:"Modify"}}
]},
2:{title:"Repair a Failed Windows Service",role:"Junior Systems Technician",ticket:"The intranet server is online but users receive a service unavailable message. Investigate Services and validate the recovery from PowerShell.",apps:["services","powershell","event"],tags:["Services","Event Viewer","PowerShell"],tasks:[
{id:"s2event",app:"event",title:"Identify the failed service",type:"form",evidence:[["7031","World Wide Web Publishing Service terminated unexpectedly","SRV-WEB01"],["6005","Event log service started","SRV-WEB01"]],fields:[["service","Affected service","select",["W3SVC","Spooler","DNS Server"]]],expected:{service:"W3SVC"}},
{id:"s2svc",app:"services",title:"Restore the web service",type:"form",fields:[["service","Service","select",["W3SVC","Spooler","BITS"]],["startup","Startup type","select",["Automatic","Manual","Disabled"]],["action","Action","select",["Start","Stop","Disable"]]],expected:{service:"W3SVC",startup:"Automatic",action:"Start"}},
{id:"s2verify",app:"powershell",title:"Verify service health",type:"command",required:["get-service w3svc"],responses:{"get-service w3svc":"Status   Name    DisplayName\n------   ----    -----------\nRunning  W3SVC   World Wide Web Publishing Service"}}
]},
3:{title:"Deploy a Department Policy with Group Policy",role:"Systems Administrator",ticket:"Accounting needs a mapped Finance drive and a controlled desktop policy. Build and link the GPO to the Accounting OU.",apps:["gpmc","aduc","powershell"],tags:["GPO","OU","gpupdate"],tasks:[
{id:"s3ou",app:"aduc",title:"Confirm policy target",type:"form",fields:[["ou","Target OU","select",["Accounting","Domain Controllers","Users"]]],expected:{ou:"Accounting"}},
{id:"s3gpo",app:"gpmc",title:"Create and link the GPO",type:"form",fields:[["name","GPO name","text"],["drive","Drive letter","text"],["path","Share path","text"],["link","Link to OU","select",["Accounting","Domain Controllers","IT"]]],expected:{name:"Accounting Workstation Policy",drive:"F:",path:"\\\\FS01\\Finance",link:"Accounting"}},
{id:"s3apply",app:"powershell",title:"Apply and verify policy",type:"command",required:["gpupdate /force","gpresult /r"],responses:{"gpupdate /force":"Updating policy...\nComputer Policy update completed successfully.\nUser Policy update completed successfully.","gpresult /r":"Applied Group Policy Objects:\n    Accounting Workstation Policy"}}
]},
4:{title:"Recover Domain Authentication Services",role:"Infrastructure Administrator",ticket:"Clients intermittently fail domain logon. DC02 reports Netlogon errors. Diagnose service state and domain-controller health before restoring authentication.",apps:["event","services","powershell"],tags:["Netlogon","dcdiag","Authentication"],tasks:[
{id:"s4event",app:"event",title:"Correlate the authentication error",type:"form",evidence:[["5719","No domain controller is available","DC02"],["7036","Netlogon entered the stopped state","DC02"]],fields:[["root","Most likely root cause","select",["Netlogon service stopped","Disk quota","Print Spooler"]]],expected:{root:"Netlogon service stopped"}},
{id:"s4svc",app:"services",title:"Restore Netlogon",type:"form",fields:[["service","Service","select",["Netlogon","Spooler","BITS"]],["startup","Startup type","select",["Automatic","Manual","Disabled"]],["action","Action","select",["Start","Stop"]]],expected:{service:"Netlogon",startup:"Automatic",action:"Start"}},
{id:"s4health",app:"powershell",title:"Validate the domain controller",type:"command",required:["dcdiag /test:advertising","nltest /dsgetdc:corp.local"],responses:{"dcdiag /test:advertising":"DC02 passed test Advertising","nltest /dsgetdc:corp.local":"DC: \\DC02.corp.local\nThe command completed successfully"}}
]},
5:{title:"Resolve an Enterprise Policy and DNS Outage",role:"Mid-Level Systems Engineer",ticket:"Multiple workstations stopped applying policy after a DNS change. Repair name resolution, force policy, and prove clients can locate the domain.",apps:["dns","gpmc","powershell"],tags:["AD DNS","GPO","Root Cause"],tasks:[
{id:"s5dns",app:"dns",title:"Correct the domain-controller record",type:"form",fields:[["name","Host","text"],["address","Correct IP","text"]],expected:{name:"dc01",address:"172.16.10.10"}},
{id:"s5gpo",app:"gpmc",title:"Confirm GPO link state",type:"form",fields:[["gpo","Policy","select",["Workstation Security Baseline","Default Domain Controllers Policy"]],["link","Link enabled","select",["Yes","No"]]],expected:{gpo:"Workstation Security Baseline",link:"Yes"}},
{id:"s5verify",app:"powershell",title:"Validate DNS and Group Policy",type:"command",required:["nslookup dc01.corp.local","gpupdate /force","gpresult /r"],responses:{"nslookup dc01.corp.local":"Name: dc01.corp.local\nAddress: 172.16.10.10","gpupdate /force":"Policy update completed successfully.","gpresult /r":"Applied GPOs:\n Workstation Security Baseline"}}
]}
},
cyber:{
1:{title:"Investigate Repeated Failed Logins",role:"Security Operations Trainee",ticket:"The administrator account generated repeated failed logons. Determine the event, source, pattern, and safe response.",apps:["event","siem"],tags:["4625","Brute Force","Triage"],tasks:[
{id:"c1event",app:"event",title:"Identify the authentication pattern",type:"form",evidence:[["4624","jlee","10.20.30.21","Success"],["4625","administrator","10.20.30.77","Failed"],["4625","administrator","10.20.30.77","Failed"],["4625","administrator","10.20.30.77","Failed"]],fields:[["event","Event ID","select",["4624","4625","4688"]],["account","Target account","select",["administrator","jlee","guest"]],["source","Source IP","select",["10.20.30.21","10.20.30.77"]]],expected:{event:"4625",account:"administrator",source:"10.20.30.77"}},
{id:"c1class",app:"siem",title:"Classify the activity",type:"form",fields:[["activity","Activity","select",["Password brute force","Normal login","DNS outage"]]],expected:{activity:"Password brute force"}},
{id:"c1resp",app:"siem",title:"Choose the first response",type:"form",fields:[["response","Response","select",["Protect account, preserve logs, contain source","Delete logs","Ignore until success"]]],expected:{response:"Protect account, preserve logs, contain source"}}
]},
2:{title:"Triage Suspicious PowerShell",role:"Junior Security Technician",ticket:"Endpoint telemetry flagged encoded PowerShell on CLIENT-23. Determine whether the process is suspicious and contain the endpoint appropriately.",apps:["endpoint","event","powershell"],tags:["PowerShell","Process","Containment"],tasks:[
{id:"c2alert",app:"endpoint",title:"Review the endpoint alert",type:"form",evidence:[["CLIENT-23","powershell.exe -enc SQBFAFgA...","WINWORD.EXE","High"],["CLIENT-12","powershell.exe Get-Process","explorer.exe","Low"]],fields:[["host","Host","select",["CLIENT-23","CLIENT-12"]],["process","Suspicious process","select",["powershell.exe","explorer.exe"]],["severity","Severity","select",["High","Low"]]],expected:{host:"CLIENT-23",process:"powershell.exe",severity:"High"}},
{id:"c2process",app:"event",title:"Confirm process creation evidence",type:"form",evidence:[["4688","powershell.exe","WINWORD.EXE","CLIENT-23"],["4688","conhost.exe","powershell.exe","CLIENT-23"]],fields:[["event","Process creation Event ID","select",["4625","4688","4720"]],["parent","Parent process","select",["WINWORD.EXE","explorer.exe"]]],expected:{event:"4688",parent:"WINWORD.EXE"}},
{id:"c2contain",app:"endpoint",title:"Contain the endpoint",type:"form",fields:[["action","Action","select",["Isolate CLIENT-23","Delete all logs","Disable EDR"]]],expected:{action:"Isolate CLIENT-23"}}
]},
3:{title:"Harden Remote Administration Access",role:"Security Administrator",ticket:"A management server is exposed too broadly. Restrict RDP to the management subnet and disable a stale privileged account.",apps:["firewall","aduc","event"],tags:["Firewall","RDP","Privileged Accounts"],tasks:[
{id:"c3fw",app:"firewall",title:"Restrict RDP",type:"form",fields:[["port","Port","text"],["source","Allowed source","text"],["action","Action","select",["Allow","Block"]]],expected:{port:"3389",source:"172.16.30.0/24",action:"Allow"}},
{id:"c3acct",app:"aduc",title:"Disable stale privileged account",type:"form",fields:[["account","Account","select",["legacy-admin","administrator","jlee"]],["state","State","select",["Disabled","Enabled"]]],expected:{account:"legacy-admin",state:"Disabled"}},
{id:"c3audit",app:"event",title:"Confirm account change auditing",type:"form",fields:[["event","Relevant Event ID","select",["4725","4624","5156"]]],expected:{event:"4725"}}
]},
4:{title:"Correlate a Multi-Source SOC Alert",role:"Junior SOC Analyst",ticket:"The SIEM shows failed logins followed by suspicious PowerShell on the same workstation. Build the incident chain and contain the affected host.",apps:["siem","event","endpoint"],tags:["SIEM","Correlation","Incident Handling"],tasks:[
{id:"c4corr",app:"siem",title:"Correlate the timeline",type:"form",evidence:[["09:10","4625","CLIENT-44","10.20.30.88"],["09:12","4624","CLIENT-44","10.20.30.88"],["09:13","4688","CLIENT-44","powershell.exe -enc"],["09:14","Sysmon 3","CLIENT-44","185.20.55.14:443"]],fields:[["host","Affected host","select",["CLIENT-44","CLIENT-12"]],["initial","Initial activity","select",["Credential attack","Patch installation"]],["followon","Follow-on activity","select",["Encoded PowerShell","DNS query"]]],expected:{host:"CLIENT-44",initial:"Credential attack",followon:"Encoded PowerShell"}},
{id:"c4event",app:"event",title:"Identify process event evidence",type:"form",fields:[["event","Process event","select",["4688","4624","4720"]]],expected:{event:"4688"}},
{id:"c4contain",app:"endpoint",title:"Contain and preserve",type:"form",fields:[["action","Endpoint action","select",["Isolate CLIENT-44 and preserve telemetry","Reimage immediately and delete logs","Ignore"]]],expected:{action:"Isolate CLIENT-44 and preserve telemetry"}}
]},
5:{title:"Investigate Lateral Movement Across Hosts",role:"Mid-Level Security Analyst",ticket:"A privileged login, remote service creation, and outbound connection appear across three hosts. Scope the incident and choose a containment sequence.",apps:["siem","event","endpoint"],tags:["Lateral Movement","Multi-Host","Containment"],tasks:[
{id:"c5scope",app:"siem",title:"Scope the affected systems",type:"form",evidence:[["10:05","4624 Type 3","WS-17 → APP-02","svc-backup"],["10:06","7045","APP-02","RemoteUpdate"],["10:07","Sysmon 3","APP-02 → DB-01","445"],["10:08","4624 Type 3","APP-02 → DB-01","svc-backup"]],fields:[["origin","Likely origin","select",["WS-17","DB-01"]],["pivot","Pivot host","select",["APP-02","WS-17"]],["account","Account used","select",["svc-backup","jlee"]]],expected:{origin:"WS-17",pivot:"APP-02",account:"svc-backup"}},
{id:"c5tech",app:"event",title:"Identify lateral movement indicator",type:"form",fields:[["indicator","Strong indicator","select",["Remote service creation Event 7045","Normal interactive logon"]]],expected:{indicator:"Remote service creation Event 7045"}},
{id:"c5contain",app:"endpoint",title:"Choose containment order",type:"form",fields:[["action","Containment","select",["Disable svc-backup, isolate WS-17 and APP-02, preserve logs","Delete APP-02 logs","Restart DB-01 only"]]],expected:{action:"Disable svc-backup, isolate WS-17 and APP-02, preserve logs"}}
]}
},
integrated:{
1:{title:"Restore the Finance Office",role:"IT Support Technician",ticket:"Finance lost server access, a new employee needs the right folder permissions, and the administrator account shows repeated failed logins.",apps:["network","aduc","event","cmd"],tags:["Network","AD","Security"],tasks:[
{id:"i1net",app:"network",title:"Fix Finance workstation gateway",type:"form",fields:[["ip","IPv4 address","text"],["mask","Subnet mask","text"],["gateway","Default gateway","text"]],expected:{ip:"192.168.50.24",mask:"255.255.255.0",gateway:"192.168.50.1"}},
{id:"i1access",app:"aduc",title:"Grant Maya Finance access",type:"form",fields:[["group","Group","select",["Finance","Domain Admins","Everyone"]],["permission","Folder permission","select",["Read","Modify","Full Control"]]],expected:{group:"Finance",permission:"Modify"}},
{id:"i1sec",app:"event",title:"Triage administrator failures",type:"form",evidence:[["4625","administrator","10.50.20.99","Failed"],["4625","administrator","10.50.20.99","Failed"],["4625","administrator","10.50.20.99","Failed"]],fields:[["activity","Activity","select",["Credential brute force","Normal login"]],["response","Response","select",["Protect account and preserve logs","Delete logs"]]],expected:{activity:"Credential brute force",response:"Protect account and preserve logs"}}
]},
2:{title:"Onboard a New Branch Office",role:"Junior IT Technician",ticket:"A new branch needs working DHCP/DNS, a department account, and investigation of a suspicious email-launched process.",apps:["dhcp","dns","aduc","endpoint"],tags:["DHCP","Identity","Endpoint"],tasks:[
{id:"i2dhcp",app:"dhcp",title:"Create branch DHCP scope",type:"form",fields:[["start","Start IP","text"],["end","End IP","text"],["router","Gateway","text"]],expected:{start:"10.20.10.100",end:"10.20.10.200",router:"10.20.10.1"}},
{id:"i2user",app:"aduc",title:"Create branch employee access",type:"form",fields:[["username","Username","text"],["group","Group","select",["Branch-Users","Domain Admins"]]],expected:{username:"mcole",group:"Branch-Users"}},
{id:"i2alert",app:"endpoint",title:"Triage email-launched PowerShell",type:"form",evidence:[["BR-PC07","WINWORD.EXE → powershell.exe -enc","High"]],fields:[["classification","Classification","select",["Suspicious","Benign"]],["action","Action","select",["Isolate BR-PC07","Ignore"]]],expected:{classification:"Suspicious",action:"Isolate BR-PC07"}}
]},
3:{title:"Deploy a New Engineering Department",role:"Infrastructure Administrator",ticket:"Engineering needs a segmented VLAN, centralized identity policy, and a firewall rule that allows only the required application path.",apps:["switch","aduc","gpmc","firewall"],tags:["VLAN","GPO","Firewall"],tasks:[
{id:"i3vlan",app:"switch",title:"Create Engineering VLAN",type:"command",required:["vlan 30","name engineering"],responses:{"vlan 30":"VLAN 30 created.","name engineering":"VLAN 30 name set to ENGINEERING."}},
{id:"i3gpo",app:"gpmc",title:"Link Engineering security policy",type:"form",fields:[["name","GPO","text"],["ou","Link OU","select",["Engineering","Domain Controllers"]]],expected:{name:"Engineering Security Baseline",ou:"Engineering"}},
{id:"i3fw",app:"firewall",title:"Allow Engineering app access only",type:"form",fields:[["source","Source","text"],["destination","Destination","text"],["port","TCP port","text"],["action","Action","select",["Allow","Block"]]],expected:{source:"192.168.30.0/24",destination:"10.60.0.25",port:"443",action:"Allow"}}
]},
4:{title:"Recover Production While Handling an Intrusion",role:"IT & Security Analyst",ticket:"Users report production login failures while SIEM alerts show suspicious authentication activity. Restore the service and contain the security event.",apps:["event","services","siem","endpoint"],tags:["Availability","SIEM","Containment"],tasks:[
{id:"i4svc",app:"event",title:"Identify production service failure",type:"form",evidence:[["7031","APP-SVC terminated unexpectedly","PROD-APP01"],["4625","administrator","10.99.5.22","PROD-APP01"]],fields:[["serviceIssue","Service issue","select",["APP-SVC stopped","DNS record missing"]]],expected:{serviceIssue:"APP-SVC stopped"}},
{id:"i4restore",app:"services",title:"Restore production service",type:"form",fields:[["service","Service","select",["APP-SVC","Spooler"]],["action","Action","select",["Start","Disable"]]],expected:{service:"APP-SVC",action:"Start"}},
{id:"i4soc",app:"siem",title:"Contain the suspicious source",type:"form",fields:[["source","Source","select",["10.99.5.22","10.10.1.5"]],["action","Action","select",["Block source and preserve evidence","Delete logs"]]],expected:{source:"10.99.5.22",action:"Block source and preserve evidence"}}
]},
5:{title:"Enterprise Multi-System Incident",role:"Mid-Level IT Professional",ticket:"A site route is broken, a privileged group changed unexpectedly, and encoded PowerShell appears on an application server. Restore operations and scope the compromise.",apps:["router","aduc","siem","endpoint"],tags:["Routing","Identity","IR"],tasks:[
{id:"i5route",app:"router",title:"Restore application-site route",type:"form",fields:[["network","Destination","text"],["mask","Mask","text"],["next","Next hop","text"]],expected:{network:"10.80.0.0",mask:"255.255.0.0",next:"172.16.254.6"}},
{id:"i5identity",app:"aduc",title:"Reverse unauthorized privilege",type:"form",evidence:[["09:44","helpdesk-temp added to Domain Admins","admin-console"]],fields:[["account","Account","select",["helpdesk-temp","administrator"]],["action","Action","select",["Remove from Domain Admins and disable account","Leave unchanged"]]],expected:{account:"helpdesk-temp",action:"Remove from Domain Admins and disable account"}},
{id:"i5soc",app:"siem",title:"Scope encoded PowerShell activity",type:"form",evidence:[["APP-05","powershell.exe -enc","helpdesk-temp"],["APP-05","Outbound 185.40.20.8:443","Sysmon 3"]],fields:[["host","Affected host","select",["APP-05","DB-02"]],["action","Action","select",["Isolate APP-05, preserve logs, investigate credential use","Delete logs and reboot"]]],expected:{host:"APP-05",action:"Isolate APP-05, preserve logs, investigate credential use"}}
]}
}
};

if(window.PrempehCloudLab){
 SCENARIOS.cloud=window.PrempehCloudLab.scenarios;
 Object.entries(SCENARIOS.integrated).forEach(([level,data])=>{
  const cloud=SCENARIOS.cloud[level];data.apps.push('cloudconsole','cloudshell');data.tasks.push(...cloud.tasks);data.ticket+=' Cloud workstream: '+cloud.ticket;data.tags.push('Cloud Computing');
 });
}
let current=null;
let taskState={};
let terminalState={};
let z=10;
let dragState=null;

const $=id=>document.getElementById(id);
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");

function scenario(track,level){return SCENARIOS[track]?.[Number(level)]||null}
function trackLabel(track){return ({networking:"Networking",sysadmin:"System Administration",cyber:"Cybersecurity",cloud:"Cloud Computing",integrated:"All Together"})[track]||track}

function ensureShell(){
  if($("desktopLabShell")) return;
  const shell=document.createElement("section");
  shell.id="desktopLabShell"; shell.className="desktop-lab-shell hidden";
  shell.innerHTML=`
    <div class="desktop-lab-toolbar">
      <div class="desktop-lab-toolbar-left">
        <button class="desktop-back" id="desktopBack" type="button">← Exit desktop</button>
        <div><strong id="desktopMissionTitle">Lab</strong><small id="desktopMissionMeta"></small></div>
      </div>
      <div class="desktop-lab-toolbar-actions">
        <button class="desktop-fullscreen" id="desktopFullscreen" type="button">Full Screen Workspace</button>
      </div>
    </div>
    <div class="vm-frame">
      <div class="vm-monitor-bar">
        <div class="vm-monitor-dots"><i></i><i></i><i></i></div>
        <strong>PrempehTech Enterprise Desktop</strong>
        <div class="vm-monitor-status"><span>LAB-NET</span><span id="vmConnectionStatus">Connected</span></div>
      </div>
      <div class="vm-desktop" id="vmDesktop">
        <div class="vm-desktop-icons" id="vmDesktopIcons"></div>
        <aside class="vm-mission" id="vmMission"></aside>
        <div class="vm-windows" id="vmWindows"></div>
        <div class="vm-start-menu hidden" id="vmStartMenu"></div>
        <div class="vm-toast hidden" id="vmToast"></div>
        <div class="vm-complete hidden" id="vmComplete"></div>
        <div class="vm-taskbar">
          <button class="vm-start" id="vmStart" type="button" aria-label="Start">⊞</button>
          <div class="vm-taskbar-apps" id="vmTaskbarApps"></div>
          <div class="vm-clock" id="vmClock"></div>
        </div>
      </div>
    </div>`;
  const main=document.querySelector("main");
  main.appendChild(shell);
  $("desktopBack").addEventListener("click",closeLab);
  $("desktopFullscreen").addEventListener("click",()=>{const full=shell.classList.toggle("vm-fullscreen-active");$("desktopFullscreen").textContent=full?"Windowed Workspace":"Full Screen Workspace";});
  $("vmStart").addEventListener("click",()=>$("vmStartMenu").classList.toggle("hidden"));
  document.addEventListener("mousedown",e=>{if(!e.target.closest(".vm-start-menu")&&!e.target.closest("#vmStart"))$("vmStartMenu").classList.add("hidden")});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")$("vmStartMenu").classList.add("hidden")});
  document.addEventListener("mousemove",dragMove);
  document.addEventListener("mouseup",()=>dragState=null);
  updateClock(); setInterval(updateClock,30000);
}

function updateClock(){
  const el=$("vmClock"); if(!el)return;
  const d=new Date(); el.innerHTML=d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+"<br>"+d.toLocaleDateString();
}

function launch(track,level,enrolled=false){
  if(!scenario(track,level))return;
  if(!enrolled&&window.PrempehLeaderboard){window.PrempehLeaderboard.startLab(track,Number(level),()=>launch(track,level,true));return;}
  window.PrempehLabPlus?.save();
  ensureShell();
  current={track,level:Number(level),data:scenario(track,level)};
  if(!current.data) return;
  window.PrempehEnterprise?.reset?.();
  window.PrempehCloudLab?.reset?.();
  APP_DEFS.firewall.label=track==="networking"||track==="integrated"?"Network Firewall / VPN":"Windows Defender Firewall";
  window.PrempehLabEnvironment?.reset();
  window.PrempehCyberBasics?.reset();
  taskState={}; terminalState={}; current.data.tasks.forEach(t=>taskState[t.id]=false);
  const old=$("labShell"); if(old)old.classList.add("hidden");
  $("desktopLabShell").classList.remove("hidden");
  document.body.classList.add("vm-lab-active");
  $("desktopMissionTitle").textContent=current.data.title;
  $("desktopMissionMeta").textContent=trackLabel(track)+" · Level "+(current.data.curriculumLevel||1)+" · "+current.data.role;
  renderDesktop();
  window.PrempehLabPlus?.launched();
  window.PrempehCyberBasics?.caseButton();
  $("desktopLabShell").scrollIntoView({behavior:"smooth",block:"start"});
}

function openWorkspace(){
  window.PrempehLabPlus?.save();
  ensureShell();
  current={track:"workspace",level:0,data:{title:"Enterprise Workspace",role:"IT Operations",ticket:"Open Project Center to choose a lab.",apps:[],tasks:[]}};
  taskState={}; terminalState={};
  $("desktopLabShell").classList.remove("hidden");
  document.body.classList.add("vm-lab-active");
  $("desktopLabShell").classList.add("vm-fullscreen-active");
  $("desktopFullscreen").textContent="Windowed Workspace";
  $("desktopMissionTitle").textContent="PrempehTech Enterprise Desktop";
  $("desktopMissionMeta").textContent="Practice network · 80 projects";
  renderDesktop();
  $("vmMission").classList.add("ticket-minimized");
  $("desktopLabShell").scrollIntoView({block:"start"});
  window.PrempehWorkspace?.openUtility("projects");
}

function closeLab(){
  window.PrempehLabPlus?.save();
  document.body.classList.remove("vm-lab-active");
  $("desktopLabShell")?.classList.add("hidden");
  $("desktopLabShell")?.classList.remove("vm-fullscreen-active");
  document.getElementById("tracks")?.scrollIntoView({behavior:"smooth",block:"start"});
}

function renderDesktop(){
  $("vmWindows").innerHTML="";
  $("vmTaskbarApps").innerHTML="";
  $("vmComplete").classList.add("hidden");
  renderIcons(); renderMission(); renderStart();
  window.PrempehWorkspace?.mount();
  window.PrempehLabEnvironment?.mount();
}

function renderIcons(){
  $("vmDesktopIcons").innerHTML=current.data.apps.map(id=>{
    const a=APP_DEFS[id];return `<button class="vm-desktop-icon" type="button" data-app="${id}">
      <span class="vm-icon-glyph">${window.PrempehIcons.html(id)}</span><span>${a.label}</span></button>`
  }).join("");
  document.querySelectorAll("#vmDesktopIcons [data-app]").forEach(b=>b.addEventListener("dblclick",()=>openApp(b.dataset.app)));
  document.querySelectorAll("#vmDesktopIcons [data-app]").forEach(b=>b.addEventListener("click",()=>{clearTimeout(b._t);b._t=setTimeout(()=>openApp(b.dataset.app),220)}));
}

function renderStart(){
  $("vmStartMenu").innerHTML=`<div class="vm-start-rail"><span>⚙</span><span>⏻</span></div><div class="vm-start-main"><h4>Applications</h4>${
    current.data.apps.map(id=>{const a=APP_DEFS[id];return `<div class="vm-start-app" data-start-app="${id}"><span class="vm-icon-glyph">${window.PrempehIcons.html(id)}</span><span>${a.label}</span></div>`}).join("")
  }</div>`;
  document.querySelectorAll("[data-start-app]").forEach(x=>x.addEventListener("click",()=>{openApp(x.dataset.startApp);$("vmStartMenu").classList.add("hidden")}));
}

function renderMission(){
  if(!current.level){$("vmMission").innerHTML="";return;}
  const done=Object.values(taskState).filter(Boolean).length,total=current.data.tasks.length;
  $("vmMission").innerHTML=`<div class="vm-mission-head"><div><span>PROJECT TICKET · LEVEL ${current.data.curriculumLevel||1}</span><h3>${current.data.title}</h3></div><span>${done}/${total}</span></div>
    <div class="vm-ticket"><strong>Assigned role:</strong> ${current.data.role}<br><br>${current.data.ticket}</div>
    <ul class="vm-task-list">${current.data.tasks.map((t,i)=>`<li class="vm-task-item ${taskState[t.id]?"done":""}"><span class="vm-task-check">${taskState[t.id]?"✓":i+1}</span><span><strong>${t.title}</strong><br>Open ${APP_DEFS[t.app].label}</span></li>`).join("")}</ul>
    <div class="vm-progress-wrap"><div class="vm-progress-line"><span style="width:${total?done/total*100:0}%"></span></div><div class="vm-progress-copy"><span>Project progress</span><strong>${Math.round(done/total*100)}%</strong></div></div>`;
}

function openApp(appId){
  if(window.PrempehLabEnvironment?.isPowered(appId)===false){toast('Device powered off. Open Lab Environment to restore power.','bad');return;}
  const existing=document.querySelector('.vm-window[data-app="'+appId+'"]');
  if(existing){focusWindow(existing);return}
  const app=APP_DEFS[appId]; if(!app)return;
  const win=document.createElement("section");
  win.className="vm-window";win.dataset.app=appId;win.style.zIndex=++z;
  const offset=document.querySelectorAll(".vm-window").length*24;
  win.style.left=(230+offset)+"px";win.style.top=(55+offset)+"px";
  win.innerHTML=`<div class="vm-titlebar"><div class="vm-title-left"><span class="vm-title-icon">${window.PrempehIcons.html(appId)}</span><span>${app.label}</span></div>
    <div class="vm-window-controls"><button class="vm-min" type="button">—</button><button class="vm-max" type="button">□</button><button class="vm-close" type="button">×</button></div></div>
    <div class="vm-menubar">File Action View Help</div><div class="vm-app-body">${renderAppContent(appId)}</div>`;
  $("vmWindows").appendChild(win);
  addTaskbarButton(appId);
  win.addEventListener("mousedown",()=>focusWindow(win));
  win.querySelector(".vm-close").addEventListener("click",()=>closeWindow(win));
  win.querySelector(".vm-min").addEventListener("click",()=>{win.classList.add("hidden");taskButton(appId)?.classList.remove("active")});
  win.querySelector(".vm-max").addEventListener("click",()=>win.classList.toggle("maximized"));
  if(window.PrempehWorkspace) window.PrempehWorkspace.manage(win);
  else win.querySelector(".vm-titlebar").addEventListener("mousedown",e=>startDrag(e,win));
  bindApp(win,appId);
  window.PrempehEnterprise?.prepareWindow?.(win);
  window.PrempehConsoleChrome?.install(win);
  if(appId!=='basics')window.PrempehLabEnvironment?.tools(win);
  window.PrempehCyberBasics?.mount(win);
}

function closeWindow(win){const id=win.dataset.app;win.remove();taskButton(id)?.remove()}
function focusWindow(win){win.classList.remove("hidden");win.style.zIndex=++z;window.PrempehWorkspace?.focus(win);document.querySelectorAll(".vm-task-app").forEach(b=>b.classList.toggle("active",b.dataset.taskApp===win.dataset.app))}
function addTaskbarButton(id){
  const a=APP_DEFS[id],b=document.createElement("button");b.className="vm-task-app active";b.dataset.taskApp=id;b.innerHTML=window.PrempehIcons.html(id)+"<span>"+a.label+"</span>";
  b.addEventListener("click",()=>{const w=document.querySelector('.vm-window[data-app="'+id+'"]');if(!w)return;if(w.classList.contains("hidden"))focusWindow(w);else if(window.PrempehWorkspace?w.classList.contains("workspace-focused"):Number(w.style.zIndex)===z){w.classList.add("hidden");b.classList.remove("active")}else focusWindow(w)});
  $("vmTaskbarApps").appendChild(b);
}
function taskButton(id){return document.querySelector('.vm-task-app[data-task-app="'+id+'"]')}
function startDrag(e,win){if(e.target.closest(".vm-window-controls")||win.classList.contains("maximized"))return;const r=win.getBoundingClientRect(),d=$("vmDesktop").getBoundingClientRect();dragState={win,dx:e.clientX-r.left,dy:e.clientY-r.top,baseLeft:d.left,baseTop:d.top}}
function dragMove(e){if(!dragState)return;dragState.win.style.left=Math.max(0,e.clientX-dragState.baseLeft-dragState.dx)+"px";dragState.win.style.top=Math.max(0,e.clientY-dragState.baseTop-dragState.dy)+"px"}

function tasksFor(appId){return current.data.tasks.filter(t=>t.app===appId)}
function renderAppContent(appId){
  const app=APP_DEFS[appId],tasks=tasksFor(appId);
  if(current.data.curriculumLevel>=2&&app.kind!=='terminal')return renderMMC(appId,tasks);
  if(app.kind==='cloud')return window.PrempehCloudLab.render(tasks,taskForm);
  if(app.kind==="terminal")return renderTerminal(appId,tasks);
  if(app.kind==="settings")return renderSettings(appId,tasks);
  if(app.kind==="event")return renderEvent(appId,tasks);
  if(app.kind==="siem")return renderSiem(appId,tasks);
  return renderMMC(appId,tasks);
}

function taskForm(t){
  if(t.type==="command")return `<div class="vm-form-panel"><h5>${t.title}</h5><p style="font-size:.7rem;color:#555">Use the console above. Required validation commands: ${t.required.length}.</p><div class="vm-task-feedback" data-feedback="${t.id}"></div></div>`;
  const ev=t.evidence?evidenceTable(t.evidence):"";
  return `<div class="vm-form-panel" data-task-form="${t.id}"><h5>${t.title}</h5>${ev}<div class="vm-form-grid">${t.fields.map(f=>fieldHtml(t.id,f)).join("")}</div>
  <div class="vm-action-row"><button class="vm-native-btn help" type="button" data-why="${t.id}">Why this matters</button><button class="vm-native-btn primary" type="button" data-submit-task="${t.id}">Apply / Validate</button></div><div class="vm-task-feedback" data-feedback="${t.id}"></div></div>`
}
function fieldHtml(taskId,f){
  const [key,label,type,opts]=f;
  if(type==="select")return `<label>${label}<select data-field="${taskId}:${key}"><option value="">Select...</option>${opts.map(o=>`<option>${o}</option>`).join("")}</select></label>`;
  return `<label>${label}<input type="text" data-field="${taskId}:${key}" autocomplete="off"></label>`
}
function evidenceTable(rows){
  return `<table class="vm-grid-table"><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`
}

function renderSettings(id,tasks){
  return `<div class="vm-settings"><div class="vm-settings-nav"><strong>Settings</strong><span>Status</span><span class="active">Ethernet</span><span>Proxy</span><span>Advanced settings</span></div><div class="vm-settings-main"><h2>Ethernet</h2><p>Configure IP settings for the active adapter.</p>${tasks.map(taskForm).join("")}</div></div>`
}
function renderMMC(id,tasks){
  const a=APP_DEFS[id];
  if(id==="firewall"&&(current.track==="networking"||current.track==="integrated"))return `<div class="vm-network-firewall"><div class="vm-firewall-nav">Network Firewall · Rules / NAT / VPN</div><div class="vm-detail"><h4>Network policy configuration</h4><p>Configure the branch edge firewall. NAT exemptions preserve private addressing for the VPN policy.</p>${tasks.map(taskForm).join("")}</div></div>`;
  return `<div class="vm-mmc"><div class="vm-tree"><div class="vm-tree-node">▾ Console Root</div><div class="vm-tree-node active">  ▸ ${a.label}</div><div class="vm-tree-node">  ▸ CORP.LOCAL</div><div class="vm-tree-node">  ▸ Properties</div></div><div class="vm-detail"><h4>${a.label}</h4><p>Administrative console · CORP lab environment</p>${tasks.map(taskForm).join("")}</div></div>`
}
function renderEvent(id,tasks){
  const rows=tasks.flatMap(t=>t.evidence||[]);
  return `<div class="vm-event-app"><div class="vm-event-nav"><strong>Event Viewer</strong><div>Custom Views</div><div class="active">Windows Logs</div><div>Application</div><div>Security</div><div>System</div></div><div class="vm-event-main"><div class="vm-event-toolbar">Actions · Filter Current Log · Find · Refresh</div>
  ${rows.length?`<table class="vm-event-table"><thead><tr><th>Event ID</th><th>Details</th><th>Source / Host</th><th>Result</th></tr></thead><tbody>${rows.map(r=>`<tr class="${String(r).includes("Failed")?"suspicious":""}">${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`:""}
  ${tasks.map(taskForm).join("")}</div></div>`
}
function renderSiem(id,tasks){
  const rows=tasks.flatMap(t=>t.evidence||[]);
  return `<div class="vm-siem-app"><div class="vm-siem-top"><h3>${APP_DEFS[id].label}</h3><span>Live telemetry · CORP</span></div><div class="vm-siem-kpis"><div class="vm-siem-kpi"><span>Open alerts</span><strong>7</strong></div><div class="vm-siem-kpi"><span>High severity</span><strong>2</strong></div><div class="vm-siem-kpi"><span>Hosts reporting</span><strong>14</strong></div></div>
  ${rows.length?`<table class="vm-grid-table" style="color:#dce7ef"><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`:""}${tasks.map(taskForm).join("")}</div>`
}
// Startup text each console prints, matching what the real tool shows when it opens.
function terminalBanner(appId){
  if(appId==="powershell")return "Windows PowerShell\nCopyright (C) Microsoft Corporation. All rights reserved.\n";
  if(appId==="switch"||appId==="router")return "\n\nPress RETURN to get started.\n\n\n";
  if(appId==="cloudshell")return "Preparing your terminal...\nTry these commands to get started:\naws help  or  aws <command> help  or  aws <command> --cli-auto-prompt\n";
  return "Microsoft Windows [Version 10.0.17763.6532]\n(c) 2018 Microsoft Corporation. All rights reserved.\n";
}
function renderTerminal(appId,tasks){
  terminalState[appId]=terminalState[appId]||{seen:{}};
  const prompt=appId==='cloudshell'?'cloudshell:~ $':appId==="powershell"?"PS C:\\Users\\Administrator>":appId==="switch"||appId==="router"?(window.PrempehEnterprise?.prompt?.(appId)||(appId==="switch"?"SW1>":"R1>")):"C:\\Users\\student>";
  return `<div class="vm-terminal-app"><div class="vm-terminal-toolbar"><button type="button" data-terminal-help="${appId}">Command Guide</button><button type="button" data-terminal-clear="${appId}">Clear</button></div><div class="vm-terminal-output" data-terminal-output="${appId}">${terminalBanner(appId)}</div><form class="vm-terminal-input" data-terminal-form="${appId}"><span>${prompt}</span><input autocomplete="off" spellcheck="false" placeholder="Type a command"><button class="vm-native-btn" type="submit">Enter</button></form>${tasks.map(taskForm).join("")}</div>`
}

function bindApp(win,appId){
  if(appId==='cloudconsole')window.PrempehCloudLab.bind(win);
  win.querySelectorAll("[data-submit-task]").forEach(b=>b.addEventListener("click",()=>validateFormTask(b.dataset.submitTask,win)));
  win.querySelectorAll("[data-why]").forEach(b=>b.addEventListener("click",()=>showWhy(b.dataset.why)));
  const form=win.querySelector("[data-terminal-form]");
  if(form)form.addEventListener("submit",e=>{e.preventDefault();const input=form.querySelector("input"),raw=input.value;input.value="";runTerminal(appId,raw,win)});
  win.querySelectorAll("[data-terminal-clear]").forEach(b=>b.addEventListener("click",()=>{win.querySelector("[data-terminal-output]").textContent=""}));
  win.querySelectorAll("[data-terminal-help]").forEach(b=>b.addEventListener("click",()=>showTerminalGuide(appId)));
}

function validateFormTask(taskId,win){
  const t=current.data.tasks.find(x=>x.id===taskId);if(!t||taskState[taskId])return;
  if(window.PrempehLabEnvironment?.isPowered(t.app)===false){const feedback=win.querySelector('[data-feedback="'+taskId+'"]');feedback.textContent='Device powered off. Restore power before changing configuration.';feedback.className='vm-task-feedback bad';return;}
  const values={};Object.keys(t.expected).forEach(k=>{const el=win.querySelector('[data-field="'+taskId+':'+k+'"]');values[k]=el?el.value:""});
  const blocked=window.PrempehCyberBasics?.block(taskId)||window.PrempehIntermediate?.block(taskId)||window.PrempehLevelTwo?.block(taskId);
  if(blocked){const fb=win.querySelector('[data-feedback="'+taskId+'"]');fb.className="vm-task-feedback bad";fb.textContent=blocked;return;}
  const ok=Object.entries(t.expected).every(([k,v])=>norm(values[k])===norm(v));
  const fb=win.querySelector('[data-feedback="'+taskId+'"]');
  if(ok){window.PrempehLabEnvironment?.record(t,values);window.PrempehEnterprise?.beforeValidate?.(taskId,win);taskState[taskId]=true;window.PrempehCloudLab?.validated?.(t,values);fb.className="vm-task-feedback ok";fb.textContent="Configuration accepted. Validation passed.";toast("Task completed: "+t.title,"good");afterTask()}
  else{fb.className="vm-task-feedback bad";fb.textContent=window.PrempehBeginnerLearning?.feedback(t,values)||"Validation failed. One or more values do not match the required project configuration.";toast("Configuration rejected. Review the project ticket and evidence.","bad")}
}

function runTerminal(appId,raw,win){
  if(window.PrempehLabEnvironment?.isPowered(appId)===false){win.querySelector('[data-terminal-output]').textContent+='\nDevice powered off. Restore power in Lab Environment.';return;}
  const environmentalFailure=window.PrempehLabEnvironment?.block(raw);
  if(environmentalFailure){win.querySelector('[data-terminal-output]').textContent+='\n'+raw+'\n'+environmentalFailure;return;}

  if(appId==='cloudshell'){
   const out=win.querySelector('[data-terminal-output]');out.textContent+='\ncloudshell:~ $ '+raw+'\n'+window.PrempehCloudLab.shell(raw);out.scrollTop=out.scrollHeight;return;
  }
  const n=norm(raw),device=appId==="router"||appId==="switch";
  if((!device&&/^(show |configure terminal|enable$|ip route |vlan |switchport |interface |name )/.test(n))||(device&&/^(ipconfig|nslookup|gpupdate|gpresult|get-service|dcdiag|nltest|route print|whoami|netstat)/.test(n))){
    win.querySelector('[data-terminal-output]').textContent+='\n'+raw+'\nCommand belongs to a different console. Open '+(device?'Command Prompt / PowerShell.':'Router / Switch Console.');return;
  }
  window.PrempehLabEnvironment?.commandEdit(appId,raw);
  // The echoed line shows the prompt as it was when the command was typed, like a real console.
  const promptFor=()=>appId==='cloudshell'?'cloudshell:~ $':appId==="powershell"?"PS C:\\Users\\Administrator>":appId==="switch"||appId==="router"?(window.PrempehEnterprise?.prompt?.(appId)||(appId==="switch"?"SW1>":"R1>")):"C:\\Users\\student>";
  const before=promptFor();
  const enterpriseOut=window.PrempehEnterprise?.commandFromState?.(appId,raw);
  if(enterpriseOut!==null && enterpriseOut!==undefined){
    const out=win.querySelector("[data-terminal-output]");
    const prompt=promptFor();
    out.textContent+=(out.textContent?"\n":"")+before+(appId==="switch"||appId==="router"?"":" ")+raw+(enterpriseOut===""?"":"\n"+enterpriseOut);
    win.querySelector(".vm-terminal-input span").textContent=prompt;
    out.scrollTop=out.scrollHeight;
    window.PrempehEnterprise?.onCommand?.(appId,raw);
    return;
  }
  const cmd=norm(raw),out=win.querySelector("[data-terminal-output]"),prompt=appId==="powershell"?"PS C:\\Users\\Administrator>":appId==="switch"||appId==="router"?(window.PrempehEnterprise?.prompt?.(appId)||(appId==="switch"?"SW1>":"R1>")):"C:\\Users\\student>";
  out.textContent+="\n"+prompt+raw;
  let matched=false;
  tasksFor(appId).filter(t=>t.type==="command").forEach(t=>{
    const match=t.required.find(r=>norm(r)===cmd);
    if(match){matched=true;
      const blocked=window.PrempehIntermediate?.block(t.id)||window.PrempehLevelTwo?.block(t.id,cmd)||window.PrempehEnterprise?.validationBlock?.(t.id,cmd);
      if(blocked){out.textContent+='\n'+blocked;return;}
      terminalState[appId].seen[taskIdKey(t.id,match)]=true;out.textContent+="\n"+(t.responses?.[match]||"Command completed successfully.");
      const all=t.required.every(r=>terminalState[appId].seen[taskIdKey(t.id,r)]);
      const fb=win.querySelector('[data-feedback="'+t.id+'"]');
      if(all&&!taskState[t.id]){taskState[t.id]=true;if(fb){fb.className="vm-task-feedback ok";fb.textContent="Required command validation completed."}toast("Task completed: "+t.title,"good");afterTask()}
      else if(fb){fb.className="vm-task-feedback";fb.textContent="Command accepted. Continue the required checks."}
    }
  });
  if(!matched){
    const diagnostic=window.PrempehEnterprise?.diagnostic?.(appId,cmd);
    if(diagnostic)out.textContent+='\n'+diagnostic;
    else if(cmd==="help"||cmd==="?"){out.textContent+="\nAvailable commands are based on the current project. Use Command Guide for context."}
    else if(cmd){out.textContent+="\nThe training console did not recognize that command for this project. Check spelling and the ticket."}
  }
  win.querySelector(".vm-terminal-input span").textContent=appId==="router"||appId==="switch"?window.PrempehEnterprise.prompt(appId):prompt;
  out.scrollTop=out.scrollHeight;
}

function taskIdKey(id,cmd){return id+"|"+norm(cmd)}
function afterTask(){
  renderMission();
  window.dispatchEvent(new CustomEvent("prempeh-desktop-activity",{detail:{track:current.track,level:current.level,tasks:current.data.tasks.filter(t=>taskState[t.id]).map(t=>t.id)}}));
  if(Object.values(taskState).every(Boolean))completeProject();
}
function toast(msg,type=""){const t=$("vmToast");t.textContent=msg;t.className="vm-toast "+type;clearTimeout(t._timer);t._timer=setTimeout(()=>t.classList.add("hidden"),3200)}
function showWhy(taskId){
  if(window.PrempehLabEnvironment?.assessment()){toast("Assessment mode: use the ticket, evidence and diagnostics.");return;}
  const t=current.data.tasks.find(x=>x.id===taskId);if(!t)return;
  document.querySelector('.vm-guide-popup')?.remove();
  const guide=document.createElement('section');guide.className='vm-guide-popup';guide.setAttribute('role','dialog');guide.setAttribute('aria-label',t.title+' explanation');
  const subject=t.title.toLowerCase(),why=t.why|| (subject.includes('nat')?'Private branch-to-HQ traffic must match the intended VPN policy without source translation. Verify the branch and HQ prefixes, choose Do not NAT, and retest the HQ path.':subject.includes('route')?'A destination route selects the next hop for remote traffic. Compare the approved network design, correct only the affected prefix, then inspect show ip route and test the destination.':subject.includes('dns')||subject.includes('record')?'An A record maps the intended service name to its IPv4 address. Verify the zone, host name and address, then test the client answer with nslookup.':subject.includes('dhcp')?'DHCP delivers the address range, default gateway and DNS server. Incorrect scope options can affect every client receiving a lease. Verify the options, then renew a client.':subject.includes('account')||subject.includes('privilege')?'Confirm the intended identity and least-privilege requirement. Change only the required account or membership and preserve audit evidence.':subject.includes('contain')?'Contain confirmed affected identities and hosts while preserving evidence. Isolation stops network communication; deleting logs removes evidence needed for scope and recovery.':subject.includes('policy')?'Apply the GPO to the intended OU, refresh client policy, and inspect gpresult to prove that the setting reached the endpoint.':subject.includes('service')?'Service state and startup configuration determine availability after repair and restart. Confirm the correct service, restore it, and query its status again.':subject.includes('scope')||subject.includes('indicator')||subject.includes('timeline')?'Correlate event time, host, account and process or service evidence. A single alert is a lead; supporting events establish the incident sequence and affected systems.':'Inspect the approved requirement, change the smallest necessary setting, and verify the outcome using the project evidence.');
  guide.innerHTML=`<div class="vm-guide-head"><h3>${t.title}</h3><button type="button" aria-label="Close explanation">×</button></div><div class="vm-guide-body"><article><strong>What it does and why it matters</strong><p>${why}</p></article></div>`;
  $('vmDesktop').appendChild(guide);guide.querySelector('button').onclick=()=>guide.remove();
}
function showTerminalGuide(appId){
  const req=[...new Set([...tasksFor(appId).filter(t=>t.type==="command").flatMap(t=>t.required),...(appId==="router"?["show ip route","show ip interface brief","enable","configure terminal","ip route <network> <mask> <next-hop>"]:appId==="switch"?["show vlan brief","show interfaces trunk","enable","configure terminal","interface gi0/24"]:[])])];
  document.querySelector(".vm-guide-popup")?.remove();
  const guide=document.createElement("section");
  guide.className="vm-guide-popup";
  const cards=req.map((full)=>{
    const n=norm(full);
    let key=Object.keys(COMMAND_DOCS).sort((a,b)=>b.length-a.length).find(k=>n===k||n.startsWith(k+" "));
    const d=(appId==='cloudshell'?{what:'Queries AWS resource configuration using the named service API.',means:'The JSON response reports the current simulated resource state. Region and resource arguments select the intended project environment.',why:'Inspect the returned state after applying console changes. The project passes only when configuration tasks and required verification commands succeed.'}:COMMAND_DOCS[key])||{what:"Runs the required administrative command for this project.",means:"The exact effect depends on the active console and project context.",why:"Command-line validation is used because real administrators often verify GUI changes from a terminal."};
    return `<article><code>${full}</code><div><strong>What it does</strong><p>${d.what}</p><strong>What it means</strong><p>${d.means}</p><strong>Why it matters</strong><p>${d.why}</p></div></article>`;
  }).join("");
  guide.innerHTML=`<div class="vm-guide-head"><div><span>COMMAND HELP</span><h3>${APP_DEFS[appId].label}</h3></div><button type="button">×</button></div><div class="vm-guide-body">${cards||"<p>No command task is required for this project.</p>"}</div>`;
  $("vmDesktop").appendChild(guide);
  guide.querySelector("button").addEventListener("click",()=>guide.remove());
}
function completeProject(){
  const score=100;
  $("vmComplete").innerHTML=`<div class="vm-complete-card"><span style="color:#1687d2;font-weight:900;font-size:.72rem">PROJECT VALIDATED</span><h2>${current.data.title}</h2><p>You completed the Level ${current.data.curriculumLevel||1} ${trackLabel(current.track)} project in the training VM. The configuration and validation steps passed.</p><p id="vmCompetitionStatus" role="status"></p><div class="vm-complete-actions"><button class="vm-native-btn primary" id="vmReplay" type="button">Replay Project</button><button class="vm-native-btn" id="vmChoose" type="button">Choose Another Project</button></div></div>`;
  $("vmComplete").classList.remove("hidden");
  window.dispatchEvent(new CustomEvent("prempeh-desktop-complete",{detail:{track:current.track,level:current.level,score}}));
  $("vmReplay").addEventListener("click",()=>{window.PrempehLabPlus?.discard();launch(current.track,current.level)});
  $("vmChoose").addEventListener("click",closeLab);
}

window.PrempehDesktopLab={
  launch,
  openWorkspace,
  close:closeLab,
  registerScenario:(track,id,data)=>{if(SCENARIOS[track]&&!SCENARIOS[track][id])SCENARIOS[track][id]=data},
  getCatalog:(includeArchived=false)=>Object.entries(SCENARIOS).flatMap(([track,items])=>Object.entries(items).filter(([,data])=>includeArchived||!data.archived).sort(([a,x],[b,y])=>(x.curriculumLevel||1)-(y.curriculumLevel||1)||(x.displayNumber||Number(a))-(y.displayNumber||Number(b))).map(([id,data])=>({track,id:Number(id),level:data.curriculumLevel||1,data}))),
  getScenario:scenario,
  getTrackLabel:trackLabel,
  getRuntime:()=>({current,taskState,terminalState,APP_DEFS}),
  refreshMission:renderMission,
  bindApp,
  acceptTask:(id)=>{if(id in taskState&&!taskState[id]){taskState[id]=true;afterTask()}},
  openApp
};
})();
