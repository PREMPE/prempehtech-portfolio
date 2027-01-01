"use strict";
// Dedicated uplink ports are separate from the 24 configurable access ports.
const edgeNodes = [
  ["isp", "Provider handoff", ["ISP fibre"]],
  ["router", "R-01 · Router", ["WAN", "LAN"]],
  ["firewall", "FW-01 · Firewall", ["Outside", "Inside"]],
  ["switch", "SW-01 · Core", ["Uplink"]],
];
const edgePorts = edgeNodes.flatMap(([id, , ports]) =>
  ports.map((label) => ({ id, label })),
);
const edgeMedia = ["Fibre", "Fibre", "Cat6", "Cat6", "Cat6", "Cat6"];
let edge,
  plug = null,
  medium = "Fibre",
  patchNote = "";
function initEdge(saved) {
  const legacy = Boolean(
    saved && state.devices["sw-01"].unit && !Object.hasOwn(saved, "edge"),
  );
  edge = {
    provider: true,
    router: legacy ? 3 : 0,
    firewall: legacy ? 3 : 0,
    staff: true,
    guest: true,
    leads: legacy
      ? [
          [0, 1],
          [2, 3],
          [4, 5],
        ]
      : [],
  };
  const old = saved?.edge;
  if (!old) return;
  for (const field of ["provider", "staff", "guest"])
    if (typeof old[field] === "boolean") edge[field] = old[field];
  for (const id of ["router", "firewall"])
    if ([0, 1, 2, 3].includes(old[id])) edge[id] = old[id];
  if (Array.isArray(old.leads))
    for (const pair of old.leads) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const [a, b] = pair;
      if (
        pair.every(
          (p) =>
            Number.isInteger(p) &&
            edgePorts[p] &&
            edgePresent(p) &&
            !edgeLead(p),
        ) &&
        edgePorts[a].id !== edgePorts[b].id &&
        edgeMedia[a] === edgeMedia[b]
      )
        edge.leads.push(pair);
    }
}
function edgeLead(port) {
  return edge.leads.find((pair) => pair.includes(port));
}
function edgePresent(p) {
  const id = edgePorts[p].id;
  return id === "switch"
    ? !!state.devices["sw-01"].unit
    : id === "isp" || edge[id] > 0;
}
function edgePower(p) {
  const id = edgePorts[p].id;
  return id === "isp"
    ? edge.provider
    : id === "switch"
      ? edgePresent(p) && state.devices["sw-01"].power
      : edge[id] === 3;
}
function edgeStatus() {
  const link = (a, b) =>
    !!edgeLead(a)?.includes(b) && edgePower(a) && edgePower(b);
  const gateway = link(4, 5),
    transit = link(2, 3),
    fibre = link(0, 1);
  const online = gateway && transit && fibre;
  return {
    power: {router:edge.router===3,firewall:edge.firewall===3},
    gateway,
    transit,
    fibre,
    online,
    staff: online && edge.staff,
    guest: online && edge.guest,
  };
}
function edgeAction(action, value) {
  patchNote = "";
  if (action === "socket") {
    const p = Number(value);
    if (plug === p) {
      plug = null;
      return;
    }
    if (plug === null) {
      plug = p;
      return;
    }
    const old = edgeLead(plug),
      fixed = old ? old.find((n) => n !== plug) : plug;
    if (edgeLead(p)) patchNote = "Destination occupied. Unplug it first.";
    else if (edgePorts[fixed].id === edgePorts[p].id)
      patchNote = "Choose another device.";
    else if (
      edgeMedia[fixed] !== edgeMedia[p] ||
      (!old && medium !== edgeMedia[p])
    )
      patchNote = "Incompatible medium. Choose matching sockets and cable.";
    else {
      edge.leads = edge.leads.filter((pair) => pair !== old);
      edge.leads.push([fixed, p]);
    }
  } else if (action === "pull")
    edge.leads = edge.leads.filter((pair) => !pair.includes(Number(value)));
  else if (action === "media") medium = value;
  else if (action === "toggle") edge[value] = !edge[value];
  else if (action === "advance") edge[value] = (edge[value] + 1) % 4;
  else if (action === "back") edge[value]--;
  plug = null;
}
function edgePanel(view, readOnly = false) {
  const section = document.createElement("section");
  section.className = "edge";
  const s = edgeStatus();
  const h = document.createElement("h2");
  h.textContent = "Internet edge";
  section.append(h);
  const route = document.createElement("div");
  route.className = "route";
  for (const [label, up] of [
    ["ISP fibre", s.fibre],
    ["Router → FW", s.transit],
    ["FW → Core", s.gateway],
  ]) {
    const step = document.createElement("span");
    step.textContent = label + (up ? " · Up" : " · Down");
    step.classList.toggle("lit", up);
    route.append(step);
  }
  section.append(route);
  const status = document.createElement("p");
  status.textContent =
    "Internet access　 Staff " +
    (s.staff ? "✓" : "×") +
    "　 Guests " +
    (s.guest ? "✓" : "×");
  section.append(status);
  view.append(section);
  if (readOnly) return;
  const guide = document.createElement("p");
  guide.textContent =
    "Mount both appliances and supply power. Connect ISP fibre to WAN, then use Cat6 for LAN to Outside and Inside to the SW-01 uplink. Select a connected socket to move its plug.";
  section.append(guide);
  const tools = document.createElement("div");
  tools.className = "bar";
  const control = (text, act, val, active = false) =>
    btn(text, "edge-" + act, String(val), active ? "primary" : "");
  for (const type of ["Fibre", "Cat6"])
    tools.append(control(type, "media", type, type === medium));
  const note = document.createElement("span");
  note.setAttribute("role", "status");
  note.textContent =
    patchNote ||
    (plug === null
      ? "Select a socket"
      : "Selected " + edgePorts[plug].label + " · Select another socket");
  tools.append(note);
  section.append(tools);
  const grid = document.createElement("div");
  grid.className = "appliances";
  let p = 0;
  for (const [id, name, ports] of edgeNodes) {
    const row = document.createElement("div");
    row.className = "appliance";
    const title = document.createElement("strong");
    title.textContent = name;
    row.append(title);
    const sockets = document.createElement("div");
    sockets.className = "bar";
    for (const label of ports) {
      const socket = control(label, "socket", p, plug === p);
      socket.disabled = !edgePresent(p);
      const lead = edgeLead(p);
      socket.classList.add("jack");
      socket.classList.toggle("lit", !!lead && lead.every(edgePower));
      sockets.append(socket);
      p++;
    }
    row.append(sockets);
    if (id === "isp")
      row.append(
        control(
          edge.provider ? "Simulate outage" : "Restore ISP",
          "toggle",
          "provider",
        ),
      );
    else if (id === "switch") row.append(btn("Open switch rack", "go", "rack"));
    else {
      const n = edge[id];
      row.append(
        control(
          ["Mount", "Connect power", "Start", "Shut down"][n] + " " + id,
          n === 3 ? "back" : "advance",
          id,
        ),
      );
      if (n === 2) row.append(control("Unplug power", "back", id));
      if (n === 1) {
        const remove = control("Remove", "back", id);
        remove.disabled = edge.leads
          .flat()
          .some((port) => edgePorts[port].id === id);
        row.append(remove);
      }
    }
    grid.append(row);
  }
  section.append(grid);
  const label = (p) => edgePorts[p].id + " " + edgePorts[p].label;
  for (const [a, b] of edge.leads) {
    const line = document.createElement("div");
    line.className = "bar wiring";
    line.append(
      edgeMedia[a] + " · " + label(a) + " ↔ " + label(b),
      control("Unplug " + edgePorts[a].label, "pull", a),
    );
    section.append(line);
  }
  const rules = document.createElement("div");
  rules.className = "bar";
  rules.append("FW-01 · Outbound");
  for (const group of ["staff", "guest"]) {
    const rule = control(
      (edge[group] ? "Block " : "Allow ") + group + " internet",
      "toggle",
      group,
    );
    rule.disabled = edge.firewall !== 3;
    rules.append(rule);
  }
  section.append(rules);
}
