/* A new forest in an isolated copy of the enterprise. No production systems are contacted. */
(() => {
  "use strict";
  const query = new URLSearchParams(location.search);
  const active = query.has("build") && query.has("learn") && !query.has("ticket");
  const S = window.PrempehSystems,
    D = window.PrempehDirectory;
  const host = "DC-01";
  const ip = "10.20.10.5";
  const adapter = { ip, mask: "255.255.255.0", gateway: S.NETWORKS.staff.gateway, dns: ip };
  const name = D.DOMAIN.dns;
  const machine = (sys) => sys.machines[host];

  function prepare(sys) {
    // The server OS is installed but has no static address, domain or running roles.
    const dc = machine(sys);
    dc.joined = false;
    dc.services = { "Active Directory": false, DNS: false, DHCP: false };
    dc.nic = { enabled: true, dhcp: true, ip: "", mask: "", gateway: "", dns: "" };
    dc.lease = null;
    // A new zone holds nothing. The restart adds the controller, and clients add themselves.
    sys.dns.records = [];
    // DHCP stays off until Lab 3.
    sys.deployment = { stage: "workgroup", registered: {}, later: "DHCP" };
    const admin = sys.machines.ADMIN;
    admin.nic = { ...adapter, enabled: true, dhcp: false, ip: "10.20.10.10" };
    admin.lease = null;
    admin.joined = false;
    return sys;
  }
  function staticReady(sys) {
    const nic = machine(sys).nic;
    return (
      nic.enabled && !nic.dhcp && Object.entries(adapter).every(([key, value]) => nic[key] === value)
    );
  }
  function ready(sys, net) {
    return staticReady(sys) && S.segment(sys, host, net).name === "staff";
  }
  function requireState(ok, message) {
    if (!ok) throw Error(message);
  }
  function configure(sys, settings, net) {
    requireState(sys.deployment.stage !== "online", "Use Network Connections on the promoted server.");
    const updated = S.setNic(sys, host, { ...settings, enabled: true, dhcp: false }, net);
    const mismatch = Object.keys(adapter).find((k) => machine(updated).nic[k] !== adapter[k]);
    requireState(
      !mismatch,
      "Check the " +
        {
          ip: "IP address",
          mask: "subnet mask",
          dns: "preferred DNS server",
          gateway: "default gateway",
        }[mismatch] +
        " against the address plan.",
    );
    return updated;
  }
  function advance(sys, action, values, net) {
    const stage = sys.deployment.stage;
    const next = structuredClone(sys);
    const dc = machine(next);
    requireState(
      ready(sys, net),
      "DC-01 needs the planned static address and a live staff network link.",
    );
    if (action === "roles") {
      requireState(
        stage === "workgroup" && values.ad && values.dns,
        "Select Active Directory Domain Services and DNS Server.",
      );
      next.deployment.stage = "roles";
    } else if (action === "promote") {
      requireState(stage === "roles", "Install the roles first.");
      requireState(
        values.forest === "new" && values.domain.trim().toLowerCase() === name,
        "Create the new forest specified in the change request.",
      );
      requireState(
        values.dns && values.gc,
        "The first controller must provide DNS and the global catalog.",
      );
      requireState(
        values.netbios.trim().toUpperCase() === D.DOMAIN.netbios,
        "Use the NetBIOS name from the change request.",
      );
      const secret = values.recovery;
      requireState(
        secret === values.confirm &&
          secret.length >= 8 &&
          [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-z0-9]/i].filter((r) => r.test(secret)).length >= 3,
        "Enter matching training-only restore passwords with 8 or more characters and three character types.",
      );
      // Never retain passwords in a save, event, or verification record.
      next.deployment.stage = "restart";
    } else if (action === "reboot") {
      requireState(stage === "restart", "Complete promotion before restarting.");
      dc.joined = true;
      dc.services.DNS = dc.services["Active Directory"] = true;
      next.deployment.stage = "online";
      next.deployment.forest = name;
      for (const record of ["@", "dc-01"]) {
        next.dns.records = next.dns.records.filter((r) => r.name !== record);
        next.dns.records.push({ name: record, type: "A", value: ip });
      }
      // The prepared management workstation joins the new training domain.
      next.machines.ADMIN.joined = true;
      return S.enroll(next, net);
    } else throw Error("Unknown deployment step.");
    return next;
  }
  function status(sys) {
    const stage = sys.deployment.stage;
    if (stage === "online") {
      const services = machine(sys).services;
      if (!services.DNS || !services["Active Directory"]) return "Check AD DS and DNS";
      return name;
    }
    if (stage === "restart") return "Restart pending";
    if (stage === "roles") return "Promotion pending";
    return "WORKGROUP";
  }
  function checks(sys, dir, net) {
    const dc = machine(sys),
      admin = D.byLogon(dir, D.TRAINING.admin.logon);
    const record = S.lookup(sys, "ADMIN", "dc-01." + name, net);
    return [
      ["DC-01 has the reserved static address and a live uplink", ready(sys, net)],
      [
        "AD DS and DNS are running after restart",
        sys.deployment.stage === "online" &&
          sys.deployment.forest === name &&
          dc.joined &&
          dc.services.DNS &&
          dc.services["Active Directory"],
      ],
      ["Administrator signed in on the new domain controller", !!dc.cached?.[admin?.id]],
      ["ADMIN resolves dc-01." + name + " to " + ip, record.ok && record.ip === ip],
      ["ADMIN can locate the domain and reach DC-01", S.domainUp(sys, "ADMIN", net)],
    ];
  }
  window.Commission = Object.freeze({
    active,
    host,
    adapter,
    name,
    prepare,
    staticReady,
    ready,
    configure,
    advance,
    status,
    checks,
  });
})();
