"use strict";
const building = {
  office: {
    name: "IT manager",
    machines: [["IT-MGR", 50, 49, "Management workstation"]],
  },
  room: {
    name: "Server room",
    machines: [
      ["ADMIN", 15, 48, "Administration workstation"],
      ["DC-01", 73, 30, "Domain controller", "domain-controller"],
      ["FS-01", 73, 58, "File server", "server"],
    ],
  },
  noc: {
    name: "Network operations",
    machines: [
      ["NOC-01", 14, 57, "Monitoring station"],
      ["NOC-02", 86, 57, "Operations workstation"],
    ],
  },
  hr: {
    name: "Human resources",
    machines: [
      ["HR-01", 20, 42, "Staff PC A"],
      ["HR-02", 84, 42, "Staff PC B"],
      ["HR-03", 54, 54, "HR supervisor"],
    ],
  },
  lobby: {
    name: "Reception",
    machines: [
      ["FRONT", 52, 46, "Reception workstation"],
      ["KIOSK", 81, 46, "Visitor check-in"],
    ],
  },
  support: {
    name: "IT workshop",
    machines: [
      ["TECH-01", 18, 52, "Diagnostic workstation"],
      ["TECH-02", 85, 65, "Service laptop"],
    ],
  },
};
function floorPlan(view) {
  const map = document.createElement("div");
  map.className = "floor";
  const image = new Image();
  image.src = "plan.webp";
  image.alt = "Headquarters • six rooms along a central corridor";
  map.append(image);
  for (const [key, room] of Object.entries(building)) {
    const door = btn("", "go", key);
    const label = document.createElement("span");
    label.textContent = room.name;
    door.append(label);
    map.append(door);
  }
  const hint = document.createElement("p");
  hint.textContent =
    "Select a room to explore its equipment. Start ticket #1042 in the IT manager’s office.";
  view.append(map, hint);
}
const hostIds = {
  "HR-01": "staff-a",
  "HR-02": "staff-b",
  KIOSK: "guest-a",
  "TECH-02": "guest-b",
};
function network() {
  const snapshot = structuredClone(state);
  for (const [id, host] of Object.entries(hostIds))
    snapshot.devices[host].power = powerById[id] !== false;
  return snapshot;
}
// Keep physical cables in the rack even when a powered-down PC cannot forward traffic.
function onlineNetwork() {
  const snapshot = network();
  snapshot.cables = snapshot.cables.filter((c) =>
    [c.a, c.b].every(
      (port) => snapshot.devices[port.split("/")[0]].power !== false,
    ),
  );
  return snapshot;
}
function openMachine(id) {
  const power = powerById[id] !== false,
    host = hostIds[id];
  const [, , , description, role = "workstation"] = building[
    page
  ].machines.find((m) => m[0] === id);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", id);
  const root = document.createElement("section");
  const back = document.createElement("button");
  back.textContent = "← " + building[page].name;
  const onClose = () => dialog.close();
  back.onclick = onClose;
  dialog.onclose = () => dialog.remove();
  dialog.append(back);
  if (stage !== "closed") {
    const toggle = btn(power ? "Power off" : "Power on", "machine-power", id);
    dialog.append(toggle);
  }
  dialog.append(root);
  document.body.append(dialog);
  dialog.showModal();
  if (window.PrempehDesktop?.open) {
    window.PrempehDesktop.open({
      root,
      device: { id, role, room: page, host, power },
      network,
      power,
      onClose,
    });
    return;
  }
  const title = document.createElement("h2");
  title.textContent = id + " · " + description;
  const info = document.createElement("p");
  info.textContent = "The simulated desktop is pending integration.";
  root.append(title);
  if (host) {
    const line = document.createElement("p");
    line.textContent =
      state.devices[host].name +
      " · " +
      (E.linkUp(onlineNetwork(), host + "/1") ? "Link up" : "Link down");
    root.append(line);
  }
  if (!power) {
    root.append("Powered off");
    return;
  }
  root.append(info);
  if (id === "ADMIN") root.append(btn("Switch console", "go", "terminal"));
  if (id === "IT-MGR" && stage === "new")
    root.append(btn("Accept ticket #1042", "accept"));
  if (page === "hr" && stage === "active")
    root.append(btn("Verify connectivity", "test"));
}
