"use strict";
// Written steps for every workplace lab and repair ticket. Each step names the exact button, and the page ticks it off.
const LabSteps = (() => {
  const step = (text, ok, code) => ({ text, ok, code });
  const admin = () => {
    const { logon, password } = PrempehDirectory.TRAINING.admin;
    return "user name *" + logon + "* and password *" + password + "*";
  };
  const commands = [
    "enable",
    "configure terminal",
    "vlan 10",
    "vlan 20",
    "interface gi0/1",
    "switchport access vlan 10",
    "interface gi0/2",
    "switchport access vlan 20",
    "interface gi0/24",
    "switchport mode trunk",
    "switchport trunk allowed vlan 10,20",
    "end",
  ].join("\n");
  const cabled = (id) => !!runs[hostIds[id]]?.connected;
  const joined = (a, b) => peerOf(a) === b;
  const configured = (id) => {
    const port = (n) => state.ports[id + "/" + n];
    return (
      port(1).accessVlan === 10 &&
      port(2).accessVlan === 20 &&
      port(24).mode === "trunk" &&
      [10, 20].every((v) => port(24).allowedVlans.includes(v))
    );
  };

  function domain({ sys, dir, net, done }) {
    const C = Commission,
      id = C.host,
      stage = sys.deployment.stage,
      local = PrempehSystems.LOCAL;
    const boss = PrempehDirectory.byLogon(dir, PrempehDirectory.TRAINING.admin.logon);
    return [
      step("Tap *Enter Server room*.", page === "room" || !!cabinet.units[id]),
      step("Scroll to *Server cabinet*. Tap *Mount DC-01 · U1–2*.", !!cabinet.units[id]),
      step("Tap *Connect PSU A* to give the server power.", liveFeeds(id).length > 0),
      step("Tap *Start server*.", !!powerById[id]),
      step("Tap *Connect NIC* to plug in the network cable.", PrempehSystems.segment(sys, id, net).name === "staff"),
      step("Tap *Open DC-01*. Type the password *" + local.password + "* and tap *Sign in*."),
      step(
        "Tap *Configure this local server*, then *Ethernet*. Type these four values and tap *OK*.",
        C.staticReady(sys),
        "IP address      " + C.adapter.ip +
          "\nSubnet mask     " + C.adapter.mask +
          "\nDefault gateway " + C.adapter.gateway +
          "\nPreferred DNS   " + C.adapter.dns,
      ),
      step(
        "Tap *Add roles and features*. Tick *Active Directory Domain Services* and *DNS Server*. Tap *Next*, then *Install*.",
        stage !== "workgroup",
      ),
      step("Tap *Promote this server to a domain controller*. In the first list choose *Add a new forest*. For *Root domain name* type *" + C.name + "* and tap *Next*.", ["restart", "online"].includes(stage)),
      step("For *NetBIOS domain name* type *PREMPEHTECH*. Type the made-up password *Demo-1234* in both DSRM boxes. Tap *Next*, then *Install*.", ["restart", "online"].includes(stage)),
      step("Tap *Restart now* and wait for the room to come back.", stage === "online"),
      step(
        "Tap *Open DC-01* again and unlock the screen. Sign in with " + admin() + ".",
        !!sys.machines[id].cached?.[boss?.id],
      ),
      step("Tap *← Server room* at the top, then *Run checks*.", done),
    ];
  }
  function identity({ sys, dir, done }) {
    const D = PrempehDirectory,
      user = D.byLogon(dir, "aboateng");
    const made = !!user && D.get(dir, user.parent).name === "Human Resources";
    return [
      step("In the Server room, tap *Open DC-01*. Sign in with " + admin() + "."),
      step("In Server Manager tap *Tools*, then *Active Directory Users and Computers*."),
      step("In the list of folders open *Headquarters*, then tap *Human Resources*."),
      step("Tap the *Create a new user in this folder* button on the toolbar.", made),
      step(
        "Fill in these names and tap *Next*.",
        made,
        "First name        Ama\nLast name         Boateng\nUser logon name   aboateng",
      ),
      step("Type the made-up password *Sunny-Day42* in both boxes. Tap *Next*, then *Finish*. Remember it for Lab 3.", made),
      step(
        "Double-tap Ama Boateng, tap the *Member Of* tab, then *Add…*. Choose *HR-Staff* and tap *OK*. Tap *OK* again.",
        made && D.groupsOf(dir, user.id).some((g) => g.name === "HR-Staff"),
      ),
      step("Tap *← Server room* at the top, then *Run checks*.", done),
    ];
  }
  function client({ sys, dir, net, done }) {
    const pc = sys.machines["HR-01"],
      user = PrempehDirectory.byLogon(dir, "aboateng");
    const online = PrempehSystems.segment(sys, "HR-01", net).name === "staff";
    return [
      step("In the Server room, tap *Open DC-01*. Sign in with " + admin() + "."),
      step(
        "Tap *Tools*, then *Services*. Tap the *DHCP* row, then *Start*.",
        sys.machines["DC-01"].services.DHCP,
      ),
      step("Tap *← Server room* at the top, then *Enter Human resources*.", page === "hr" || cabled("HR-01")),
      step("Scroll to *Wall outlets*. Beside HR-01 tap *Run Cat6*.", !!runs[hostIds["HR-01"]]),
      step("Beside HR-01 tap *Connect PC*.", cabled("HR-01")),
      step("Tap *Open rack*. Tap the HR-01 jack in the patch panel, then port 3 on SW-01.", online),
      step("Go back to Human resources and tap *Open HR-01*. Sign in as aboateng with the password you made in Lab 2 (*Sunny-Day42*)."),
      step(
        "You are asked for a new password. Type *Rainy-Day43* in both boxes and tap *OK*.",
        !!pc.cached?.[user?.id],
      ),
      step("Tap *← Human resources* at the top, then *Run checks*.", done),
    ];
  }
  function trunk() {
    const over = stage === "closed";
    return [
      step("On the floor plan tap *IT manager*, then *Accept ticket*.", stage !== "new"),
      step(
        "In the Server room tap *Rack*. Tap *Mount SW-01* on one empty row and *Mount SW-02* on another.",
        switches.every((id) => state.devices[id].unit),
      ),
      step(
        "Connect the four PCs. Under the rack, tap a PC’s name, then tap its switch port.",
        [["staff-a", "sw-01/1"], ["guest-a", "sw-01/2"], ["staff-b", "sw-02/1"], ["guest-b", "sw-02/2"]].every(
          ([host, port]) => joined(host + "/1", port),
        ),
        "Staff PC A   SW-01 port 1\nGuest PC A   SW-01 port 2\nStaff PC B   SW-02 port 1\nGuest PC B   SW-02 port 2",
      ),
      step("Tap port 24 on SW-01, then port 24 on SW-02. This links the two switches.", joined("sw-01/24", "sw-02/24")),
      step("Tap *Console* and choose SW-01. Type each line below and tap *Send* after each one.", configured("sw-01"), commands),
      step("Choose SW-02 and type the same lines again.", configured("sw-02"), commands),
      step("Tap *← Room*, then *Floor plan*, then Human resources. Tap *Run network tests*.", over),
    ].map((s) => (over ? { ...s, ok: true } : s));
  }
  const online = (...ids) => ids.every((id) => E.reach(network(), hostIds[id], "sw-01").ok);
  const repairs = {
    carrier: () => [
      step("On the floor plan page, tap *Remote site · Ottawa branch*.", page === "branch" || campus.remote),
      step("Scroll to *Building services*. The Ottawa demarc has no power. Tap *Power on Ottawa demarc*.", campus.remote),
      step("Look for *Service restored* on the page. OTT-01 can reach SW-01 again.", online("OTT-01")),
    ],
    riser: () => [
      step("On the floor plan tap Server room.", page === "room" || campus.riser),
      step("Scroll to *Building services*. Both upstairs departments share one cable. Tap *Connect Floor 02 riser*.", campus.riser),
      step("Look for *Service restored* on the page. FIN-01 and SALES-01 can reach SW-01 again.", online("FIN-01", "SALES-01")),
    ],
    copper: () => {
      const host = hostIds["SALES-01"],
        fixed = !campus.perimeter["SALES-01"];
      const again = fixed && !!runs[host];
      return [
        step("On the floor plan page tap *Floor 02 · Sales & support*.", page === "sales" || fixed || !cabled("SALES-01")),
        step("The cable takes the long way round and is over 90 m. Beside SALES-01 tap *Unplug PC*.", fixed || !cabled("SALES-01")),
        step("Go to the Server room and tap *Rack*. Tap the Unplug button that names sales-01.", fixed || !leadAt(host + "/1")),
        step("Go back to Sales & support. Beside SALES-01 tap *Remove run*.", fixed || !runs[host]),
        step("Tap *Use tray*. This is the shorter route.", fixed),
        step("Tap *Run Cat6*, then *Connect PC*.", again && cabled("SALES-01")),
        step("Go to the rack. Tap the SALES-01 jack in the patch panel, then port 3 on SW-01.", fixed && !!leadAt(host + "/1")),
        step("Look for *Service restored* on the page. SALES-01 can reach SW-01 again.", online("SALES-01")),
      ];
    },
    desk: () => [
      step("On the floor plan tap Human resources.", page === "hr" || cabled("HR-01")),
      step("Scroll to *Wall outlets*. The PC was left unplugged after the move. Beside HR-01 tap *Connect PC*.", cabled("HR-01")),
      step("Look for *Service restored* on the page. HR-01 can reach SW-01 again.", online("HR-01")),
    ],
  };
  function order({ id, room, done }) {
    return [
      step("Tap *Enter " + rooms[room] + "*.", page === room || done),
      step("Tap *Open " + id + "*."),
      step("Follow the numbered steps at the top of the exercise. They end with *Verify exercise*.", done),
    ];
  }

  /** Steps with a tick for each finished one. A step the page cannot see is finished once a later one is. */
  function list(id, context = {}) {
    const make = { domain, identity, client, trunk, ...repairs }[id] || order;
    const rows = make({ id, ...context });
    const last = context.done ? rows.length : rows.findLastIndex((s) => s.ok);
    return rows.map((s, i) => ({ ...s, done: !!context.done || (s.ok === undefined ? i < last : !!s.ok) }));
  }
  /** Put a step on the page. Words between asterisks are the exact labels and values to look for. */
  function write(el, text) {
    text.split("*").forEach((part, i) => {
      const b = i % 2 ? document.createElement("strong") : null;
      if (b) b.textContent = part;
      if (part) el.append(b || part);
    });
    return el;
  }
  function draw(rows) {
    const ol = document.createElement("ol");
    ol.className = "lab-steps";
    const now = rows.findIndex((s) => !s.done);
    rows.forEach((s, i) => {
      const li = document.createElement("li");
      write(li, s.text);
      if (s.done) {
        li.className = "done";
        li.setAttribute("aria-label", "Done. " + s.text.replaceAll("*", ""));
      }
      if (i === now) li.setAttribute("aria-current", "step");
      if (s.code) {
        const pre = document.createElement("pre");
        pre.textContent = s.code;
        li.append(pre);
      }
      ol.append(li);
    });
    return ol;
  }
  return { list, draw, write };
})();
