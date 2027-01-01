"use strict";
// Training changes are isolated from the host and use the roadmap's address plan.
const foundationSteps = (() => {
  const text = (label, answer, hint) => [label, answer, null, null, hint];
  const choice = (label, answer, b, c) => [label, answer, b, c];
  const host = "PVE01   HP EliteDesk   64 GB RAM   2 TB SSD";
  const lan = "vmbr0   Home LAN   192.168.2.0/24   router 192.168.2.1";
  const srv = "vmbr1   Servers   172.16.10.0/24   gateway 172.16.10.1";
  const clients = "vmbr2   Clients   172.16.20.0/24   gateway 172.16.20.1";
  const dc = "DC01   172.16.10.10   AD DS + DNS   corp.example";
  const pc = "CLIENT01   Windows 11   172.16.20.50/24";
  const file = "FILE01   172.16.10.20   data volume D:";
  const pack = (brief, lines, fields, result, verify) => [
    brief,
    lines.join("\n"),
    fields,
    result,
    verify,
  ];
  return {
    1: pack(
      "Prepare the lab host and give its management interface a fixed address on the home LAN.",
      [
        host,
        lan,
        "Reserved management IP  192.168.2.200",
        "Firmware  UEFI enabled · VT-x disabled",
        "Drive  NVMe 2 TB blank · USB installer 16 GB",
      ],
      [
        choice(
          "CPU virtualization",
          "Enable VT-x",
          "Leave disabled",
          "Disable UEFI",
        ),
        choice(
          "Proxmox installation target",
          "Blank NVMe drive",
          "USB installer",
          "Remote backup volume",
        ),
        text(
          "Management IPv4",
          "192.168.2.200",
          "Use the reserved address without a prefix.",
        ),
        choice("Management bridge", "vmbr0", "vmbr1", "vmbr3"),
      ],
      "PVE01   KVM enabled\nvmbr0   192.168.2.200/24   UP\nWeb console   https://192.168.2.200:8006",
      [
        "Which endpoint tests the management service?",
        "HTTPS on TCP 8006",
        "ICMP echo alone",
        "DNS on UDP 53",
        "The browser must reach the management service on its listening port.",
      ],
    ),
    2: pack(
      "Bring PVE01 up to date while preserving a recovery path if its management interface fails.",
      [
        host,
        "Maintenance window approved   21:00–22:00",
        "Repository   enterprise · subscription absent",
        "Physical keyboard and monitor available · backup verified",
      ],
      [
        choice(
          "Package source",
          "Matching no-subscription repository",
          "Unsigned mirror",
          "Enterprise repository with no entitlement",
        ),
        choice(
          "Fallback access",
          "Test local console sign-in",
          "Open another browser tab",
          "Depend on remote SSH",
        ),
        choice(
          "Update order",
          "Refresh index, review updates, apply in window",
          "Reboot before checking the console",
          "Mix packages from two release branches",
        ),
      ],
      "Repository signatures valid\nPending updates   0\nLocal console login OK   management GUI OK",
      [
        "Which test remains possible during a network outage?",
        "Physical console login",
        "GUI over vmbr0",
        "SSH over vmbr0",
        "The console has no dependency on the management bridge.",
      ],
    ),
    3: pack(
      "Assign the domain controller and the first Windows client to separate segments. Record the client’s next hop.",
      [srv, clients, "Reserved final octets   DC01 = 10   CLIENT01 = 50"],
      [
        text(
          "DC01 address",
          "172.16.10.10",
          "Combine the server prefix with host 10.",
        ),
        text(
          "CLIENT01 address",
          "172.16.20.50",
          "Combine the client prefix with host 50.",
        ),
        text(
          "Client gateway",
          "172.16.20.1",
          "Use the router on the local subnet.",
        ),
      ],
      "CLIENT01 → vmbr2 → pfSense → vmbr1 → DC01\nNo overlapping address ranges",
      [
        "Which device forwards between these two bridges?",
        "pfSense",
        "An unmanaged bridge",
        "The directory service",
        "Different IP networks require a router.",
      ],
    ),
    4: pack(
      "Prepare a reusable Windows Server image. Clones need separate identities and must start without domain membership.",
      [
        host,
        "VM 900   Windows Server   VirtIO drivers installed",
        "State   workgroup · updates complete · running",
      ],
      [
        choice(
          "Identity preparation",
          "Sysprep with generalize",
          "Join the production domain",
          "Copy the local identity",
        ),
        choice(
          "After preparation",
          "Shut down",
          "Hibernate",
          "Log in and configure a user",
        ),
        choice(
          "Proxmox operation",
          "Convert VM 900 to template",
          "Export a live memory dump",
          "Delete the system disk",
        ),
      ],
      "VM 900   template   stopped\nClone test   first-run setup pending",
      [
        "When should a clone receive its permanent name?",
        "During clone provisioning",
        "Before generalizing the shared image",
        "After every reboot",
        "Each instance needs its own name before domain join.",
      ],
    ),
    5: pack(
      "Provision the first Windows 11 workstation on the isolated client network.",
      [clients, pc, "Profile   UEFI · TPM 2.0 · signed network driver"],
      [
        text("Computer name", "CLIENT01", "Use the inventory name."),
        choice(
          "Boot and security profile",
          "UEFI with TPM 2.0",
          "Legacy BIOS only",
          "No firmware or TPM",
        ),
        choice("Virtual NIC attachment", "vmbr2", "vmbr0", "vmbr4"),
      ],
      "CLIENT01   Windows 11 ready\nTPM 2.0 present   NIC attached to vmbr2",
      [
        "What still needs verification before reaching a server?",
        "IP settings and a routed path",
        "A second TPM",
        "The host wallpaper",
        "A connected NIC alone does not establish inter-subnet reachability.",
      ],
    ),
    6: pack(
      "Create two internal software switches without exposing either network to the home LAN.",
      [host, lan, srv, clients, "eno1   already attached to vmbr0"],
      [
        choice("Server bridge", "vmbr1", "vmbr0", "vmbr2"),
        choice("Workstation bridge", "vmbr2", "vmbr3", "vmbr1"),
        choice(
          "Physical ports on both internal bridges",
          "None",
          "eno1 on both",
          "eno1 on vmbr2",
        ),
        choice(
          "Additional host default routes",
          "None",
          "One per internal bridge",
          "One via DC01",
        ),
      ],
      "vmbr1   internal   no uplink\nvmbr2   internal   no uplink\nPVE01 default via 192.168.2.1",
      [
        "Before adding the router, can a broadcast cross between the bridges?",
        "No, each is a separate broadcast domain",
        "Yes, through the host gateway",
        "Yes, because both are virtual",
        "Separate bridges isolate layer-two traffic.",
      ],
    ),
    7: pack(
      "Replace the client’s self-assigned IPv4 settings with the address reserved in the build plan.",
      [pc, clients, "Adapter Ethernet   169.254.8.3/16   no default route"],
      [
        text("Static IPv4", "172.16.20.50", "Use the inventory address."),
        text("Prefix length", "24", "Enter the number following the slash."),
        text("Gateway", "172.16.20.1", "Use the client interface of pfSense."),
      ],
      "Ethernet   172.16.20.50/24\nOn-link   172.16.20.0/24\nDefault   via 172.16.20.1",
      [
        "Which destination is on-link?",
        "172.16.20.60",
        "172.16.10.10",
        "192.168.2.1",
        "With a /24 prefix the first three octets must match.",
      ],
    ),
    8: pack(
      "Restore the virtual NIC after an image change without introducing unsigned drivers.",
      [
        pc,
        "Device Manager   Ethernet Controller · code 28",
        "Attached media   signed VirtIO driver ISO",
        "OS   Windows 11 x64",
      ],
      [
        choice(
          "Device to repair",
          "Ethernet Controller",
          "Display adapter",
          "Storage controller",
        ),
        choice(
          "Driver package",
          "NetKVM for Windows 11 x64",
          "VirtIO storage driver",
          "Unsigned generic driver",
        ),
        choice(
          "Post-install check",
          "Check device status and adapter link",
          "Check only disk space",
          "Disable driver signing",
        ),
      ],
      "Ethernet   NetKVM loaded   device working\nLink   Up   1 Gbps",
      [
        "If the client still has a 169.254 address, what is the next check?",
        "Address assignment",
        "Display scaling",
        "Driver signature bypass",
        "A working adapter can still lack an IPv4 lease.",
      ],
    ),
    9: pack(
      "Provision a data volume and make USB storage read-only for standard users.",
      [
        "CLIENT01   Disk 0 system · Disk 1 blank 100 GB",
        "Required   NTFS   drive D   label Project",
        "USB import allowed · export prohibited",
      ],
      [
        choice("Disk", "Disk 1", "Disk 0", "Both disks"),
        choice("File system", "NTFS", "FAT32", "Unformatted"),
        text("Volume label", "Project", "Use the required name."),
        choice(
          "Removable disk policy",
          "Deny write access",
          "Deny read access",
          "Deny all access",
        ),
      ],
      "D:   Project   NTFS   Healthy\nUSB test   read OK   write denied",
      [
        "What confirms the policy has the correct scope?",
        "USB reads work and writes fail",
        "All local disk access fails",
        "USB writes succeed",
        "Import requires read access while export requires write access.",
      ],
    ),
    10: pack(
      "Identify the failed layer in a simulated web health check. Preserve working network paths.",
      [
        "WEBTEST01   172.16.10.90",
        "ICMP   4/4 replies",
        "TCP 443   connected",
        "GET /health   HTTP 503 · backend unavailable",
      ],
      [
        choice("Network path", "Reachable", "No route", "Host offline"),
        choice(
          "Transport",
          "TCP listener responds",
          "TCP timeout",
          "ICMP only",
        ),
        choice(
          "Next action",
          "Check backend service health",
          "Replace the gateway",
          "Change the subnet mask",
        ),
      ],
      "Backend restarted   /health 200 OK\nTCP handshake unchanged",
      [
        "Which test proves the application recovered?",
        "Successful health response",
        "A single ping reply",
        "A link LED",
        "A listener can accept connections while the application fails.",
      ],
    ),
    11: pack(
      "Record the normal request sequence from this supplied capture before comparing an outage.",
      [
        "Trace A   CLIENT01 → WEBTEST01",
        "0 ms   DNS query    7 ms   DNS response",
        "9 ms   SYN   23 ms   SYN-ACK   24 ms   ACK",
        "38 ms  TLS negotiation   93 ms   application data",
      ],
      [
        text(
          "DNS elapsed time in ms",
          "7",
          "Subtract the query timestamp from the response.",
        ),
        text("SYN to SYN-ACK in ms", "14", "Subtract 9 from 23."),
        choice("First encrypted application data", "93 ms", "24 ms", "7 ms"),
      ],
      "Baseline A saved   DNS 7 ms   handshake response 14 ms   payload 93 ms",
      [
        "What should be kept constant in a comparison?",
        "Source, destination and request",
        "Only the filename",
        "Only the time of day",
        "Comparable traces need equivalent traffic and observation points.",
      ],
    ),
    12: pack(
      "Map the router interfaces from their bridge assignments before enabling any routing rules.",
      [lan, srv, clients, "vtnet0 → vmbr0   vtnet1 → vmbr1   vtnet2 → vmbr2"],
      [
        choice("WAN using DHCP", "vtnet0", "vtnet1", "vtnet2"),
        text("vtnet1 IPv4", "172.16.10.1", "Enter the server gateway."),
        text("vtnet2 IPv4", "172.16.20.1", "Enter the client gateway."),
      ],
      "WAN   DHCP\nServers   172.16.10.1/24\nClients   172.16.20.1/24",
      [
        "Where should CLIENT01 send off-subnet packets?",
        "vtnet2",
        "vtnet0",
        "vtnet1",
        "The next hop must share the client subnet.",
      ],
    ),
    13: pack(
      "Approve package downloads for the Linux admin VM for one maintenance window. DNS is already available.",
      [
        "Linux admin   172.16.10.80",
        "Approved alias   PKG_MIRRORS   HTTPS only",
        "Change expires 22:00   default deny",
      ],
      [
        text(
          "Source host",
          "172.16.10.80",
          "Use the single Linux admin address.",
        ),
        choice(
          "Destination",
          "PKG_MIRRORS",
          "Any internet host",
          "Client subnet",
        ),
        choice("Service", "TCP 443", "UDP 443", "All TCP ports"),
        choice("Schedule", "Expire at 22:00", "Always", "Start after 22:00"),
      ],
      "Mirror retrieval   pass\nOther host and destination   denied\nRule expiry   22:00",
      [
        "Which negative test proves source restriction?",
        "Another server cannot use this exception",
        "The admin VM can download",
        "DNS resolves",
        "A second source must remain blocked under the same conditions.",
      ],
    ),
    14: pack(
      "Allow CLIENT01 to open the training site on WEBTEST01. Keep unrelated server traffic blocked.",
      [clients, srv, pc, "WEBTEST01   172.16.10.90   TLS 443"],
      [
        choice("Ingress ruleset", "Clients", "WAN", "Servers"),
        text("Target address", "172.16.10.90", "Use WEBTEST01."),
        choice("Service", "TCP 443", "TCP 445", "UDP 53"),
      ],
      "Pass   172.16.20.50 → 172.16.10.90 TCP 443\nBlock  172.16.20.50 → 172.16.10.90 TCP 445",
      [
        "Why is no second pass rule needed for normal replies?",
        "The firewall tracks connection state",
        "All return traffic is public",
        "The router broadcasts the reply",
        "A stateful firewall associates replies with the permitted flow.",
      ],
    ),
    15: pack(
      "Resolve the Ethernet destination for CLIENT01 sending to DC01 on another network.",
      [pc, clients, dc, "Neighbor cache   172.16.20.1 → 02:11:22:33:44:01"],
      [
        text(
          "ARP target IPv4",
          "172.16.20.1",
          "Resolve the next hop on vmbr2.",
        ),
        text(
          "Destination MAC",
          "02:11:22:33:44:01",
          "Copy the gateway entry with colons.",
        ),
        text(
          "Destination IP",
          "172.16.10.10",
          "The ultimate target remains DC01.",
        ),
      ],
      "Frame → 02:11:22:33:44:01\nIP packet → 172.16.10.10",
      [
        "What changes when the router forwards this packet without NAT?",
        "Ethernet addresses",
        "Destination IP",
        "Application payload",
        "Routers rebuild the link-layer header on each segment.",
      ],
    ),
    16: pack(
      "Compare two routing tables for the same application address. Choose the longest matching route.",
      [
        "Destination   172.16.10.70",
        "Windows   0.0.0.0/0 via 172.16.20.1   172.16.10.0/24 via 172.16.20.2",
        "Linux     default via 172.16.20.1     172.16.20.0/24 dev eth0",
      ],
      [
        text("Windows next hop", "172.16.20.2", "Prefer the matching /24."),
        text("Linux next hop", "172.16.20.1", "Only the default matches."),
        choice(
          "Winning Windows route",
          "172.16.10.0/24",
          "0.0.0.0/0",
          "172.16.20.0/24",
        ),
      ],
      "Windows   /24 route selected\nLinux   default route selected",
      [
        "If the Windows /24 route is removed, what wins?",
        "The default route",
        "The local loopback",
        "No route remains",
        "The default covers any destination without a more specific match.",
      ],
    ),
    17: pack(
      "Repair CLIENT01 after a manual change. Local peers respond but no server is reachable.",
      [
        pc,
        clients,
        "Default via 172.16.20.254   neighbor unresolved",
        "172.16.20.60 responds   DNS unchanged",
      ],
      [
        choice(
          "Failed setting",
          "Default route",
          "Network driver",
          "Local prefix",
        ),
        text("New next hop", "172.16.20.1", "Use the documented gateway."),
        choice(
          "Retest",
          "Gateway then remote server by IP",
          "Loopback only",
          "Local hostname only",
        ),
      ],
      "172.16.20.1 reachable\n172.16.10.90 TCP 443 connected",
      [
        "Why did the local peer still respond?",
        "Same-subnet traffic skips the gateway",
        "DNS rewrote the route",
        "The default route was correct",
        "An on-link destination uses direct neighbor resolution.",
      ],
    ),
    18: pack(
      "Consolidate two isolated bridges onto one VLAN-aware uplink. The workstations must remain untagged at the guest NIC.",
      [
        srv,
        clients,
        "Proposed tags   Servers 10   Clients 20",
        "Uplink accepts both tags",
      ],
      [
        choice(
          "Bridge mode",
          "VLAN aware",
          "Untagged only",
          "Disable switching",
        ),
        text("Server guest port tag", "10", "Use the server VLAN ID."),
        text("Client guest port tag", "20", "Use the client VLAN ID."),
        choice("Uplink", "Tagged 10 and 20", "Only untagged", "Access VLAN 20"),
      ],
      "vmbr trunk   10,20 tagged\nGuest NICs   untagged access\nCross-VLAN traffic   routed",
      [
        "Which traffic still needs a router?",
        "Client to server",
        "Two clients in VLAN 20",
        "Two servers in VLAN 10",
        "Tagging separates broadcast domains on a shared link.",
      ],
    ),
    19: pack(
      "Translate server package traffic at the WAN while retaining original addresses between internal networks.",
      [
        srv,
        "WAN address   DHCP   192.168.2.41",
        "Upstream has no return route to the server subnet",
      ],
      [
        choice("Translation interface", "WAN", "Servers", "Clients"),
        text("Source CIDR", "172.16.10.0/24", "Use the entire server subnet."),
        choice(
          "Translation address",
          "WAN interface address",
          "CLIENT01",
          "Loopback",
        ),
      ],
      "Outbound source   172.16.10.80 → 192.168.2.41\nInternal traffic   unchanged",
      [
        "What must still authorize the connection?",
        "Firewall pass rule",
        "A second NAT rule",
        "A broadcast address",
        "Address translation does not grant permission.",
      ],
    ),
    20: pack(
      "Recover a failed test guest without bringing a duplicate identity onto the original LAN.",
      [
        host,
        "Backup archive   VM 105   verified   02:00",
        "VM 105 is online   VM 905 unused   vmbr9 has no external ports",
      ],
      [
        text("Restore VM ID", "905", "Use the unused ID."),
        choice("Restore network", "vmbr9", "vmbr0", "vmbr1"),
        choice(
          "Acceptance test",
          "Boot and verify the recovered application",
          "Check archive name only",
          "Run both guests on vmbr1",
        ),
      ],
      "905 booted in isolation\nData spot check passed   original 105 unaffected",
      [
        "What demonstrates recoverability?",
        "A tested restore",
        "A successful backup notification alone",
        "A snapshot name",
        "Recovery requires a working system and usable data.",
      ],
    ),
    21: pack(
      "Promote the first domain controller and host the internal DNS zone on it.",
      [srv, dc, "No existing forest   DC01 has a static address"],
      [
        choice(
          "Directory deployment",
          "New forest",
          "Additional controller",
          "Child domain",
        ),
        text("Forest root", "corp.example", "Use the internal domain name."),
        choice(
          "DNS service",
          "Install DNS with AD DS",
          "Use only public DNS",
          "Disable name resolution",
        ),
      ],
      "Forest corp.example created\n_ldap._tcp.dc._msdcs.corp.example → DC01   TCP 389",
      [
        "Which record type lets clients locate directory services?",
        "SRV",
        "TXT",
        "PTR",
        "Service records advertise directory servers and ports.",
      ],
    ),
    22: pack(
      "Create a temporary client DHCP scope on the router. Keep reserved hosts .1–.99 out of the dynamic pool.",
      [clients, dc, "Policy   assign .100 through .199 · use internal DNS"],
      [
        text("Pool start", "172.16.20.100", "Use the first approved address."),
        text("Pool end", "172.16.20.199", "Use the last approved address."),
        text("Option 003 · router", "172.16.20.1", "Use the local gateway."),
        text(
          "Option 006 · DNS",
          "172.16.10.10",
          "Use the internal DNS server.",
        ),
      ],
      "Lease   172.16.20.100/24\nGateway   172.16.20.1   DNS   172.16.10.10",
      [
        "Which option controls directory name resolution?",
        "006",
        "003",
        "The lease lifetime",
        "Clients query the resolver supplied in option 006.",
      ],
    ),
    23: pack(
      "Move DHCP to the authorized Windows server on DC01 without duplicate offers.",
      [
        dc,
        clients,
        "Temporary pfSense DHCP enabled on vmbr2   Windows scope staged",
      ],
      [
        choice(
          "Temporary router DHCP",
          "Disable at cutover",
          "Keep serving the same pool",
          "Add an overlapping scope",
        ),
        choice("Relay ingress", "vmbr2", "vmbr1", "vmbr4"),
        text("Relay target", "172.16.10.10", "Use the authorized DHCP server."),
        choice(
          "Windows scope",
          "172.16.20.0/24",
          "172.16.10.0/24",
          "192.168.2.0/24",
        ),
      ],
      "Relay address   172.16.20.1\nOne OFFER from DC01   ACK received on vmbr2",
      [
        "Why is a relay required?",
        "The client broadcast stays on its local segment",
        "DNS cannot resolve leases",
        "Client and server use the same subnet",
        "A relay forwards DHCP requests across the routed boundary.",
      ],
    ),
    24: pack(
      "Restore domain-controller discovery for the client segment while keeping external resolution available.",
      [
        pc,
        dc,
        "Current DNS   home router   internal SRV query fails",
        "Approved forwarder   192.168.2.1",
      ],
      [
        text(
          "Client DNS",
          "172.16.10.10",
          "Use the authoritative internal resolver.",
        ),
        text(
          "DC01 upstream forwarder",
          "192.168.2.1",
          "Forward only unresolved external requests.",
        ),
        choice(
          "Discovery check",
          "Query the LDAP SRV record",
          "Ping the DNS server",
          "Check the DNS cache size",
        ),
      ],
      "Internal SRV → DC01\nExternal test name → forwarded response",
      [
        "What breaks if the client bypasses DC01?",
        "Internal service discovery",
        "The Ethernet link",
        "Layer-two switching",
        "External resolvers lack the private AD records.",
      ],
    ),
    25: pack(
      "Join the Windows client and the file server to the same forest after validating DNS and time.",
      [
        pc,
        file,
        dc,
        "Clock skew 35 seconds   domain ports allowed   join account delegated",
      ],
      [
        text("DNS domain", "corp.example", "Use the forest root."),
        choice(
          "Join targets",
          "CLIENT01 and FILE01",
          "DC01 and PVE01",
          "CLIENT01 only",
        ),
        choice(
          "Post-restart test",
          "Check both secure channels",
          "Check a public web page",
          "Compare MAC addresses",
        ),
      ],
      "CLIENT01   secure channel OK\nFILE01     secure channel OK",
      [
        "What proves machine trust after restart?",
        "A successful secure-channel check",
        "A local administrator login",
        "A DNS A record alone",
        "Name resolution does not verify the computer account relationship.",
      ],
    ),
    26: pack(
      "Provision the approved HR hire with standard access and a required password change at first sign-in.",
      [
        dc,
        "HR ticket 041   Ama Boateng   username aboateng",
        "Container   HR Users   start date today",
      ],
      [
        text("Logon name", "aboateng", "Copy the approved username."),
        choice(
          "Container",
          "HR Users",
          "Domain Controllers",
          "Service Accounts",
        ),
        choice(
          "Initial sign-in",
          "Require password change",
          "Password never expires",
          "User cannot change password",
        ),
        choice(
          "Privilege",
          "Standard user",
          "Domain administrator",
          "Backup operator",
        ),
      ],
      "aboateng@corp.example   enabled   HR Users\nFirst sign-in   change required",
      [
        "When should the temporary credential be replaced?",
        "At the first sign-in",
        "After the next annual audit",
        "Never",
        "The onboarding credential is for initial access only.",
      ],
    ),
    27: pack(
      "Design a group-based access path for HR editors inside one domain.",
      [
        "Accounts   HR Users OU",
        "Role   GG-HR-Editors   Resource   DL-HR-Modify",
        "Target   FILE01 HR folder",
      ],
      [
        choice(
          "Account membership",
          "GG-HR-Editors",
          "Everyone",
          "Domain Admins",
        ),
        choice(
          "Group nesting",
          "GG-HR-Editors into DL-HR-Modify",
          "DL-HR-Modify into GG-HR-Editors",
          "Nest the OU in the group",
        ),
        choice(
          "Folder permission",
          "DL-HR-Modify · Modify",
          "HR Users OU · Full control",
          "Everyone · Write",
        ),
      ],
      "Account → global role → domain local resource → Modify",
      [
        "Where should a new HR editor be added?",
        "GG-HR-Editors",
        "Directly on the folder ACL",
        "Domain Admins",
        "Role membership avoids editing every resource ACL.",
      ],
    ),
    28: pack(
      "Stage an onboarding CSV for a simulated PowerShell import. Keep only new, complete accounts.",
      [
        "Name,Logon,OU",
        "A Boateng,aboateng,HR",
        "J Wong,jwong,Sales",
        "T Fox,,IT",
        "Existing accounts   aboateng",
      ],
      [
        text(
          "New logon",
          "jwong",
          "Exclude the duplicate and the row missing a logon.",
        ),
        choice(
          "Preflight",
          "Preview intended changes with WhatIf where supported",
          "Skip unique-name checks",
          "Remove the OU column",
        ),
        text("Rows to hold", "2", "Count rejected and duplicate rows."),
      ],
      "Import preview   1 create   1 duplicate   1 missing logon\nApproved batch   jwong → Sales",
      [
        "How should a repeat import behave?",
        "Skip the existing account",
        "Create a second jwong",
        "Reset all passwords",
        "Idempotent provisioning leaves existing records intact.",
      ],
    ),
    29: pack(
      "Temporarily suspend a test identity and verify both the denial and the approved recovery.",
      [
        "Change 229   account jwong   hold approved",
        "New sign-in at 09:00   success   recovery approval 11:00",
      ],
      [
        text("Account", "jwong", "Use the named test account."),
        choice(
          "Suspension",
          "Disable account",
          "Delete account",
          "Remove one drive mapping",
        ),
        choice(
          "Check during hold",
          "Attempt fresh test sign-in",
          "Inspect an existing session",
          "Check the profile folder",
        ),
        choice(
          "At approval",
          "Enable and test a new sign-in",
          "Create a new identity",
          "Assign administrator rights",
        ),
      ],
      "09:10   new sign-in denied\n11:01   same account enabled   new sign-in passed",
      [
        "What can persist after disabling an account?",
        "An already established session",
        "The ability to create new domain sessions indefinitely",
        "A deleted identity",
        "Existing access tokens can outlive the account change.",
      ],
    ),
    30: pack(
      "Set effective permissions for three users on the HR share. Only editors may update files remotely.",
      [
        file,
        "Share ACL   HR team Change · no other grants",
        "NTFS   Editors Modify   Readers Read",
        "Ama = team + Editors   Jo = team + Readers   Lee = neither",
      ],
      [
        choice("Ama", "Modify", "Read only", "Full control"),
        choice("Jo", "Read only", "Modify", "Full control"),
        choice("Lee", "No access", "Read only", "Modify"),
      ],
      "Remote write   Ama OK   Jo denied   Lee denied\nRead   Ama OK   Jo OK   Lee denied",
      [
        "Why can Jo read but not write?",
        "NTFS limits the share grant",
        "Share Change forces write access",
        "Ownership is automatic",
        "Remote access is constrained by both permission layers.",
      ],
    ),
    31: pack(
      "Check the segment matrix and isolate the single overly broad path.",
      [
        "Policy   clients → DNS and HTTPS only   management → RDP",
        "A   CLIENT01 → DC01 UDP 53 pass",
        "B   CLIENT01 → FILE01 TCP 3389 pass",
        "C   MGMT01 → FILE01 TCP 3389 pass",
      ],
      [
        text("Noncompliant flow", "B", "Enter the flow letter."),
        choice(
          "Adjustment",
          "Block client RDP to FILE01",
          "Block all management traffic",
          "Block DNS from CLIENT01",
        ),
        choice(
          "Regression test",
          "Repeat A, B and C",
          "Repeat B only",
          "Inspect the GUI theme",
        ),
      ],
      "A pass   B blocked   C pass",
      [
        "Which control prevents accidental loss of administration?",
        "Retesting C",
        "Retesting B alone",
        "Checking the DNS lease",
        "A fix must preserve explicitly permitted traffic.",
      ],
    ),
    32: pack(
      "Restore short-name lookups for the file server without sending private queries to an external resolver.",
      [
        dc,
        file,
        "FILE01.corp.example resolves   FILE01 fails",
        "Current suffix   old.example   external lookups pass",
      ],
      [
        text(
          "Search suffix",
          "corp.example",
          "Use the working fully qualified name.",
        ),
        choice("Resolver", "DC01", "Home router", "Public resolver only"),
        choice(
          "Retest",
          "Clear stale cache and query FILE01",
          "Change the default gateway",
          "Remove all forwarders",
        ),
      ],
      "FILE01 → FILE01.corp.example → 172.16.10.20\nExternal lookup still succeeds",
      [
        "Why did the fully qualified query already work?",
        "It did not need the suffix search list",
        "The host had no DNS record",
        "It used a different Ethernet cable",
        "The missing component was name expansion.",
      ],
    ),
    33: pack(
      "Delegate HR password resets while leaving group and domain administration with IT.",
      [
        dc,
        "Role   GG-HR-Helpdesk   scope   HR Users OU",
        "Required action   reset passwords and force change at sign-in",
      ],
      [
        text("Trustee", "GG-HR-Helpdesk", "Use the approved support role."),
        choice(
          "Delegation root",
          "HR Users OU",
          "Domain root",
          "Domain Controllers OU",
        ),
        choice(
          "Allowed task",
          "Reset password and require change",
          "Manage group membership",
          "Full control",
        ),
      ],
      "HR user reset   allowed\nIT user reset   denied\nGroup edit   denied",
      [
        "Which test proves the OU boundary?",
        "A reset outside HR is denied",
        "A reset inside HR succeeds",
        "The group can sign in",
        "A negative test demonstrates that privilege does not extend to another OU.",
      ],
    ),
    34: pack(
      "Recover a client spreadsheet as it existed before an accidental edit and preserve the current copy.",
      [
        "Budget.xlsx   corrupted at 15:10",
        "Versions   10:00   15:00   16:00",
        "Restore folder   D:/Recovery",
      ],
      [
        text(
          "Latest clean time",
          "15:00",
          "Use HH:MM immediately preceding the incident.",
        ),
        choice(
          "Destination",
          "D:/Recovery",
          "Overwrite the current workbook",
          "Replace the backup history",
        ),
        choice(
          "Validation",
          "Open and reconcile the recovered totals",
          "Compare filenames only",
          "Check the folder colour",
        ),
      ],
      "15:00 version restored to D:/Recovery\nTotals match approved copy   original retained",
      [
        "Why exclude the 16:00 version?",
        "It includes the accidental edit",
        "It predates the incident",
        "It cannot have a timestamp",
        "A later backup can faithfully preserve corrupted data.",
      ],
    ),
    35: pack(
      "Apply the training domain’s approved sign-in policy and confirm its effective settings.",
      [
        dc,
        "Baseline   minimum length 15   threshold 10 failed attempts",
        "Lockout duration 15 minutes   observation window 15 minutes",
      ],
      [
        text("Minimum length", "15", "Enter a character count."),
        text("Lockout threshold", "10", "Enter the number of failures."),
        text("Lockout minutes", "15", "Use the specified duration."),
        choice(
          "Validation",
          "Inspect resultant account policy",
          "Inspect an unrelated local policy",
          "Check the wallpaper GPO",
        ),
      ],
      "Effective domain policy   length 15   threshold 10   duration 15 min",
      [
        "Why check the resultant policy for a user?",
        "A fine-grained policy may apply",
        "A locked account changes the domain name",
        "The default gateway sets password length",
        "Effective settings can differ across account groups.",
      ],
    ),
    36: pack(
      "Grant the backup job its required batch right on FILE01 without granting interactive access.",
      [
        file,
        "Principal   svc-backup   scheduled task",
        "Result   requested logon type not granted",
      ],
      [
        text("Principal", "svc-backup", "Use the scheduled task identity."),
        choice(
          "User right",
          "Log on as a batch job",
          "Allow local interactive sign-in",
          "Log on as a service",
        ),
        choice(
          "Target",
          "FILE01 computer policy",
          "All domain users",
          "Default browser policy",
        ),
      ],
      "Scheduled task   started\nInteractive sign-in   still restricted",
      [
        "What could override the grant?",
        "Deny log on as a batch job",
        "An unrelated browser setting",
        "A longer task name",
        "A matching deny right takes precedence.",
      ],
    ),
    37: pack(
      "Move the inventory service to a managed service identity on APP01.",
      [
        "KDS root key ready   account gmsa-inv$",
        "Approved retrieval host   APP01   service   Inventory",
      ],
      [
        text(
          "Service identity",
          "gmsa-inv$",
          "Include the trailing dollar sign.",
        ),
        choice(
          "Password retrieval",
          "APP01 only",
          "All workstations",
          "Anonymous clients",
        ),
        choice(
          "Credential lifecycle",
          "Domain-managed rotation",
          "Embed a permanent secret",
          "Use an operator account",
        ),
      ],
      "APP01   managed password retrieval OK\nInventory   running as gmsa-inv$",
      [
        "What should be tested on CLIENT01?",
        "Managed password retrieval is denied",
        "The inventory service controls the workstation",
        "A local password is saved",
        "Only approved service hosts should retrieve the managed credential.",
      ],
    ),
    38: pack(
      "Repair Kerberos authentication for a training web alias with a missing service principal.",
      [
        "Alias   reports.corp.example   protocol HTTP",
        "Service identity   gmsa-inv$   duplicate query   none",
      ],
      [
        text(
          "Service principal",
          "HTTP/reports.corp.example",
          "Combine service class, slash and DNS alias.",
        ),
        choice("Registration owner", "gmsa-inv$", "CLIENT01", "A staff user"),
        choice(
          "Validation",
          "Request a fresh service ticket",
          "Inspect DNS only",
          "Reuse a cached browser session",
        ),
      ],
      "Ticket   HTTP/reports.corp.example\nAuthentication provider   Kerberos",
      [
        "What is unsafe about duplicate SPN registrations?",
        "The service identity becomes ambiguous",
        "They double bandwidth",
        "They shorten DNS names",
        "A service principal should identify a unique account.",
      ],
    ),
    39: pack(
      "Deploy a workstation screen-lock computer setting and confirm that it applies only to the pilot.",
      [
        "Policy   Pilot-Lock   timeout   600 seconds",
        "CLIENT01 location   Pilot Computers OU",
      ],
      [
        choice(
          "Settings branch",
          "Computer Configuration",
          "User Preferences",
          "DNS Manager",
        ),
        choice(
          "Link target",
          "Pilot Computers OU",
          "Domain Controllers OU",
          "Forest root",
        ),
        text("Timeout in seconds", "600", "Use the approved idle interval."),
        choice(
          "Evidence",
          "Computer gpresult report",
          "Printer inventory",
          "Lease table",
        ),
      ],
      "CLIENT01   Pilot-Lock applied   idle limit 600 s\nNon-pilot machine unchanged",
      [
        "Which object must be in scope?",
        "The computer account",
        "Only the logged-on user",
        "The printer queue",
        "Computer settings follow the computer object’s policy scope.",
      ],
    ),
    40: pack(
      "Reuse last month’s validated workstation settings in a new pilot GPO while preserving the original.",
      [
        "Backup   B-041   Workstation-Base",
        "Target   Pilot-Base   new empty GPO   no links",
      ],
      [
        text("Backup ID", "B-041", "Use the recorded backup."),
        choice(
          "Action",
          "Import settings into Pilot-Base",
          "Restore over Workstation-Base",
          "Delete the original",
        ),
        choice(
          "Before rollout",
          "Review references and link to pilot",
          "Link to domain immediately",
          "Assume links copied",
        ),
      ],
      "Pilot-Base   settings imported   pilot link approved\nOriginal GPO unchanged",
      [
        "Which object retains its own identity?",
        "Pilot-Base",
        "A newly created domain",
        "A second forest",
        "Import transfers settings into an existing target.",
      ],
    ),
    41: pack(
      "Resolve a conflicting idle timeout within the same OU. Neither link is enforced.",
      [
        "Link order 1   Old-Lock   1800 s",
        "Link order 2   Pilot-Lock   600 s",
        "Both apply   required result 600 s",
      ],
      [
        choice("Current winner", "Old-Lock", "Pilot-Lock", "Neither"),
        text(
          "New Pilot-Lock order",
          "1",
          "Lower link order wins within this OU.",
        ),
        choice(
          "Validate",
          "Refresh and inspect resultant policy",
          "Edit CLIENT01 registry only",
          "Remove unrelated OUs",
        ),
      ],
      "Winning GPO   Pilot-Lock\nEffective value   600 seconds",
      [
        "What made the difference?",
        "Precedence at the same container",
        "A new DNS suffix",
        "An account rename",
        "With equal scope and no enforcement, link order resolves the conflict.",
      ],
    ),
    42: pack(
      "Deploy a signed MSI at startup to pilot computers and set a user preference for the pilot staff.",
      [
        "Package   FILE01 / Software / Viewer.msi",
        "Computer accounts have share read access   pilot users scoped separately",
      ],
      [
        choice(
          "Package path",
          "UNC path on FILE01",
          "Installer on an admin desktop",
          "User mapped drive",
        ),
        choice(
          "MSI assignment",
          "Computer Configuration",
          "Login screen shortcut",
          "DNS policy",
        ),
        choice(
          "User preference",
          "Pilot user GPO",
          "Domain controllers only",
          "Firmware menu",
        ),
      ],
      "Startup install   Viewer present\nPilot user preference   applied at sign-in",
      [
        "Why avoid a mapped drive for startup installation?",
        "User drive mappings may not exist at startup",
        "UNC paths cannot be read by computers",
        "The MSI needs no path",
        "Computer startup runs before a user session is established.",
      ],
    ),
    43: pack(
      "Publish the HR drive, shared printer and intranet shortcut only to approved HR staff.",
      [
        "Target group   GG-HR-Staff",
        "FILE01   HR share → H:   printer HR-Mono",
        "Portal   https://hr.corp.example",
      ],
      [
        text(
          "Item-level group",
          "GG-HR-Staff",
          "Use the approved security group.",
        ),
        text("Drive letter", "H:", "Include the colon."),
        choice(
          "Printer connection",
          "FILE01 / HR-Mono",
          "Local PDF printer",
          "Reception queue",
        ),
        choice(
          "Shortcut",
          "https://hr.corp.example",
          "Local temporary folder",
          "Server management console",
        ),
      ],
      "HR sign-in   H: connected   HR-Mono ready   portal present\nIT test user   no HR items",
      [
        "Which mechanism controls individual preference items?",
        "Item-level targeting",
        "DHCP reservation",
        "Server boot order",
        "Each preference can evaluate group membership at sign-in.",
      ],
    ),
    44: pack(
      "Redirect Documents to isolated user folders on FILE01 and retain existing files.",
      [
        file,
        "Approved root   UserData   principal   aboateng",
        "Requirement   one folder per user   migrate local contents",
      ],
      [
        choice("Folder", "Documents", "Windows system folder", "Program Files"),
        text("User folder name", "aboateng", "Use the logon name."),
        choice(
          "Content action",
          "Move existing documents",
          "Discard local files",
          "Grant all users full control",
        ),
        choice(
          "Privacy check",
          "Second user denied",
          "Everyone reads the folder",
          "Share visible in Explorer only",
        ),
      ],
      "FILE01 / UserData / aboateng / Documents   migration complete\nCross-user access denied",
      [
        "Why verify a second user?",
        "To test isolation between folders",
        "To replace the file owner",
        "To force a DHCP renewal",
        "Successful access by the owner alone does not show isolation.",
      ],
    ),
    45: pack(
      "Prepare a repeatable Linux account onboarding plan using only the supplied public key.",
      [
        "LINUX01   account jlee   group analysts",
        "Public key reference   KEY-17   owner jlee",
        "Approved modes   .ssh 700   authorized_keys 600",
      ],
      [
        text("Account", "jlee", "Use the case record."),
        choice(
          "File content",
          "KEY-17 public key",
          "Operator private key",
          "Account password",
        ),
        text("authorized_keys mode", "600", "Use three octal digits."),
        choice(
          "Repeat execution",
          "Keep one matching entry",
          "Append another copy",
          "Reset all users",
        ),
      ],
      "jlee   analysts   ownership OK\nSecond pass   0 changes",
      [
        "Where should the private key remain?",
        "With the authorized client",
        "In the shared home template",
        "In the public key file",
        "The server only needs the public portion to authenticate a user.",
      ],
    ),
    46: pack(
      "Add a replica controller using the existing directory and confirm object replication.",
      [
        dc,
        "DC02   172.16.10.11   DNS not configured",
        "Marker   Pilot-Replication",
      ],
      [
        text(
          "Initial preferred DNS",
          "172.16.10.10",
          "Use the existing domain controller.",
        ),
        choice(
          "Promotion type",
          "Additional DC in corp.example",
          "Create another forest",
          "Create child domain",
        ),
        choice(
          "Acceptance",
          "Check both replication directions and marker",
          "Check the new hostname only",
          "Disable replication",
        ),
      ],
      "DC01 ↔ DC02   last result 0\nPilot-Replication visible on both",
      [
        "What does a successful ping alone establish?",
        "Basic IP reachability",
        "Complete AD replication",
        "Successful directory backup",
        "Directory replication requires working services beyond ICMP.",
      ],
    ),
    47: pack(
      "Move the PDC emulator role to DC02 during planned maintenance. Both controllers are healthy.",
      [
        "Current   DC01   target   DC02",
        "Replication healthy   old owner available",
      ],
      [
        choice(
          "Operation",
          "Graceful transfer",
          "Emergency seizure",
          "Delete the old owner",
        ),
        text("Destination", "DC02", "Use the approved new owner."),
        choice(
          "After transfer",
          "Verify ownership and time source",
          "Disable DNS",
          "Delete all role records",
        ),
      ],
      "PDC emulator   DC02\nDC01 reachable   time sync healthy",
      [
        "When is seizure considered?",
        "After permanent loss of the role holder",
        "During every patch window",
        "For a routine reboot",
        "A healthy role owner can transfer its role normally.",
      ],
    ),
    48: pack(
      "Recover an accidentally deleted group with its original identity. Preserve the system-state recovery plan.",
      [
        "AD Recycle Bin enabled before deletion",
        "Deleted object   GG-HR-Editors   within retention",
        "System-state backup   verified yesterday",
      ],
      [
        text("Object", "GG-HR-Editors", "Use the deleted group name."),
        choice(
          "Recovery path",
          "Restore deleted object",
          "Create a namesake",
          "Rebuild the forest",
        ),
        choice(
          "Validation",
          "Compare original SID and memberships",
          "Check display name only",
          "Delete the backup",
        ),
      ],
      "Object restored   SID matched   memberships verified\nSystem-state backup retained",
      [
        "Why would a namesake be insufficient?",
        "It would receive a different SID",
        "It would always reuse the old SID",
        "Groups cannot share names across time",
        "Permissions reference identities rather than display names.",
      ],
    ),
    49: pack(
      "Deploy a branch controller without caching privileged credentials at the remote site.",
      [
        "Branch site   Ottawa   RODC01   172.16.10.12",
        "Approved cache group   Ottawa-Staff   privileged accounts excluded",
      ],
      [
        text("Controller", "RODC01", "Use the branch inventory record."),
        choice(
          "Deployment",
          "Read-only replica",
          "Forest root",
          "Standalone workgroup",
        ),
        choice(
          "Password replication policy",
          "Allow Ottawa-Staff and deny privileged groups",
          "Allow all accounts",
          "Cache only administrator accounts",
        ),
      ],
      "RODC01   inbound replication healthy\nStaff eligible   privileged account denied",
      [
        "Where are normal directory writes processed?",
        "A writable controller",
        "RODC local database only",
        "The client DNS cache",
        "An RODC refers writes to a writable domain controller.",
      ],
    ),
    50: pack(
      "Create the branch child domain and give its users a shorter alternate sign-in suffix.",
      [
        dc,
        "Child label   east   controller CHILD01",
        "Approved alternate UPN suffix   staff.example",
      ],
      [
        text(
          "Child FQDN",
          "east.corp.example",
          "Prefix the forest root with the child label.",
        ),
        choice(
          "Domain relationship",
          "Child in existing forest",
          "Independent forest",
          "Workgroup",
        ),
        text("UPN suffix", "staff.example", "Enter the suffix without @."),
      ],
      "CHILD01   east.corp.example\nTest user   jlee@staff.example",
      [
        "What does the alternate UPN change?",
        "The user sign-in name",
        "The child DNS zone name",
        "The domain SID",
        "An alternate suffix does not rename the domain.",
      ],
    ),
    51: pack(
      "Permit selected partner identities to access an approved corporate resource. No reciprocal access is authorized.",
      [
        "PARTNERDC   partner.example   accounts",
        "FILE01   corp.example   resource",
        "Both forests resolve each other",
      ],
      [
        choice("Trusting forest", "corp.example", "partner.example", "Neither"),
        choice("Trusted forest", "partner.example", "corp.example", "Both"),
        choice(
          "Authentication scope",
          "Selective authentication",
          "Forest-wide access for everyone",
          "Anonymous",
        ),
        choice(
          "Resource grant",
          "Approved partner group only",
          "All partner computers",
          "Guest",
        ),
      ],
      "Approved partner user → designated resource OK\nOther user denied   reverse path absent",
      [
        "What is still needed after trust validation?",
        "Resource permissions and allowed authentication",
        "A second two-way trust",
        "Universal administrator access",
        "Trust enables identity validation. The resource still enforces authorization.",
      ],
    ),
    52: pack(
      "Issue a training web certificate through the authorized enterprise CA with tightly scoped enrollment.",
      [
        "CA01   enterprise issuing CA",
        "Service   app.corp.example   APP01   TLS server",
        "Approved enrollment group   Web-Servers",
      ],
      [
        choice(
          "Template purpose",
          "Server Authentication",
          "Code Signing",
          "Smart Card Logon",
        ),
        text(
          "DNS subject alternative name",
          "app.corp.example",
          "Use the hostname presented to clients.",
        ),
        text("Enrollment group", "Web-Servers", "Use the approved group."),
        choice(
          "Validation",
          "Check name, chain, validity and revocation",
          "Ignore trust errors",
          "Publish the private key",
        ),
      ],
      "APP01   certificate bound\nTLS name match   chain trusted   revocation check OK",
      [
        "Why is a trusted chain alone insufficient?",
        "The requested hostname must also match",
        "The CA must host the website",
        "The browser requires a client certificate for every site",
        "Identity and trust checks address different risks.",
      ],
    ),
    53: pack(
      "Allow the reporting service to retrieve authorized files on behalf of users, limited to the file service.",
      [
        "Front end   APP01   identity gmsa-inv$",
        "Approved backend   cifs/file01.corp.example",
        "Users authenticate with Kerberos",
      ],
      [
        choice(
          "Delegating identity",
          "gmsa-inv$",
          "Every client computer",
          "All administrators",
        ),
        choice(
          "Delegation",
          "Constrained to listed services",
          "Unconstrained",
          "Anonymous forwarding",
        ),
        text(
          "Allowed backend SPN",
          "cifs/file01.corp.example",
          "Use the exact approved service principal.",
        ),
        choice(
          "Negative test",
          "Unlisted service denied",
          "All services permitted",
          "User ACLs bypassed",
        ),
      ],
      "Report read as authorized user   OK\nUnlisted service   denied",
      [
        "Does delegation grant file rights to an unauthorized user?",
        "No, the backend checks the user’s access",
        "Yes, it grants full control",
        "Yes, it replaces the file ACL",
        "Delegation preserves the relevant user context.",
      ],
    ),
    54: pack(
      "Repair the client HTTPS exception without relaxing other service restrictions.",
      [
        "pfSense Clients   first match wins",
        "10   block Clients → Servers any",
        "20   pass CLIENT01 → WEBTEST01 TCP 443",
        "30   default deny",
      ],
      [
        text("Shadowed rule number", "20", "Which exception is never reached?"),
        choice("New order", "20, 10, 30", "10, 30, 20", "30, 20, 10"),
        choice(
          "Test method",
          "New connection and rule counters",
          "Reuse a cached page",
          "Disable default deny",
        ),
      ],
      "CLIENT01 HTTPS   pass rule 20\nOther server traffic   block rule 10",
      [
        "What caused the failure?",
        "A broader block matched first",
        "A missing destination address",
        "A failed NIC",
        "The first matching rule terminates evaluation for this ruleset.",
      ],
    ),
    55: pack(
      "Place the training website in the DMZ and keep it separate from directory servers.",
      [
        "vmbr4   DMZ   172.16.40.0/24   gateway 172.16.40.1",
        "DMZWEB01   reserved host 20   TLS listener 8443",
        "Default deny to Servers",
      ],
      [
        choice("NIC bridge", "vmbr4", "vmbr1", "vmbr0"),
        text(
          "Static address",
          "172.16.40.20",
          "Combine the DMZ prefix with host 20.",
        ),
        text("Gateway", "172.16.40.1", "Use the DMZ router interface."),
        choice(
          "Isolation check",
          "Service responds locally and directory path is denied",
          "Permit all DMZ traffic to servers",
          "Publish the directory controller",
        ),
      ],
      "DMZWEB01   HTTPS 8443 ready\nDMZ → DC01 blocked   outside publication pending",
      [
        "Which check distinguishes service readiness from publication?",
        "Test the listener inside the DMZ first",
        "Open every WAN port",
        "Move the site into Servers",
        "Local service readiness and an external forwarding rule are separate requirements.",
      ],
    ),
  };
})();
