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
      ["VMH-01", 73, 51, "Virtualization host", "server"],
      ["FS-01", 73, 73, "File server", "server"],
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
  for (const [key, room] of Object.entries(building).slice(0, 6)) {
    const door = btn("", "go", key);
    const label = document.createElement("span");
    label.textContent = room.name;
    door.append(label);
    map.append(door);
  }
  const hint = document.createElement("p");
  hint.textContent = freeBuild
    ? "Select a room to install cabling, or open the server room to mount equipment."
    : "Select a room to explore its equipment. Start ticket #1042 in the IT manager’s office.";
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
  snapshot.workspace = key;
  for (const [id, host] of Object.entries(hostIds))
    snapshot.devices[host].power = powerById[id] !== false;
  snapshot.machines = { ...powerById };
  if (freeBuild) {
    snapshot.edge = edgeStatus();
    snapshot.hosts = { ...hostIds };
    snapshot.printers = structuredClone(printers);
    snapshot.wireless = { locations: { ...plant.locations } };
    snapshot.ups = upsReadings();
    snapshot.cables = snapshot.cables.filter((c) =>
      [c.a, c.b].every(
        (port) => state.ports[port] || liveRun(port.split("/")[0]),
      ),
    );
  }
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
  dialog.onclose = () => {
    dialog.remove();
    if (Commission.active) {
      updateTraining();
      document.querySelector("#shift").scrollIntoView({ block: "nearest" });
    }
  };
  dialog.append(back);
  if (stage !== "closed" && (!freeBuild || !serverIds.includes(id))) {
    const toggle = btn(power ? "Power off" : "Power on", "machine-power", id);
    dialog.append(toggle);
  }
  // The lab’s steps stay within reach while a computer fills the window.
  if (Training.steps()) {
    const steps = document.createElement("button");
    steps.textContent = "Steps";
    steps.onclick = Training.openSteps;
    dialog.append(steps);
  }
  dialog.append(root);
  document.body.append(dialog);
  dialog.showModal();
  const tasks = [];
  const job = Training.shortcut(id);
  if (job) tasks.push(job);
  function shortcut(label, action, value = "") {
    tasks.push({
      label,
      run() {
        onClose();
        dispatchAction(action, value);
      },
    });
  }
  if (id === "ADMIN" && stage === "active")
    shortcut("Switch console", "go", "terminal");
  if (id === "IT-MGR" && stage === "new")
    shortcut("Accept ticket #1042", "accept");
  if (page === "hr" && stage === "active")
    shortcut("Verify connectivity", "test");
  window.PrempehDesktop.open({
    root,
    device: { id, role, room: page, host, power },
    network,
    power,
    tasks,
    onClose,
  });
}
