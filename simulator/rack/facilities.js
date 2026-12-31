"use strict";
const radios = ["AP-01", "AP-02"];
const plant = {
  locations: {},
  client: null,
  ups: false,
  mains: true,
  wh: 300,
  minute: 0,
  log: [],
};
let traceId = "HR-01";
function restorePlant(saved) {
  const old = saved?.plant;
  if (old) {
    plant.ups = old.ups === true;
    plant.mains = old.mains !== false;
    if (Number.isFinite(old.wh)) plant.wh = Math.max(0, Math.min(300, old.wh));
    plant.minute = Number.isFinite(old.minute) ? Math.max(0, old.minute) : 0;
    plant.log = PrempehPower.cleanLog(old.log);
    for (const id of radios) {
      const room = old.locations?.[id];
      if (
        Object.hasOwn(building, room) &&
        !Object.values(plant.locations).includes(room)
      )
        plant.locations[id] = room;
    }
    if (Object.hasOwn(plant.locations, old.client)) plant.client = old.client;
  }
  for (const id of radios)
    if (!plant.locations[id]) delete runs[id.toLowerCase()];
}
function cabinetSupply() {
  return plant.mains || (plant.ups && plant.wh > 0);
}
const serverWatts = { "DC-01": 120, "FS-01": 180, "VMH-01": 240 };
function upsReadings() {
  return {
    installed: plant.ups,
    mains: plant.mains,
    wh: plant.wh,
    capacity: 300,
    base: 10,
    loads: { ...serverWatts },
    log: plant.log,
  };
}
// Run a change to the power or the servers, then add what happened to the UPS history.
function withPowerLog(change) {
  const read = () => PrempehPower.status(upsReadings(), { ...powerById });
  const before = read();
  change();
  plant.log = PrempehPower.record(plant.log, before, read(), plant.minute);
}
function watts() {
  return (
    10 +
    serverIds.reduce((w, id) => w + (powerById[id] ? serverWatts[id] : 0), 0)
  );
}
function plantAction(action, value) {
  switch (action) {
    case "ups":
      plant.ups = !plant.ups;
      break;
    case "mains":
      plant.mains = !plant.mains;
      break;
    case "time":
      plant.minute += 5;
      if (plant.ups)
        plant.wh = Math.min(
          300,
          Math.max(0, plant.wh + (plant.mains ? 120 : -watts()) / 12),
        );
      break;
    case "place":
      if (
        plant.locations[value] ||
        Object.values(plant.locations).includes(page)
      )
        return;
      plant.locations[value] = page;
      break;
    case "return":
      if (runs[hostIds[value]])
        throw Error("Disconnect the AP and remove its cable run first.");
      delete plant.locations[value];
      if (plant.client === value) plant.client = null;
      break;
    case "join":
      plant.client = plant.client === value ? null : value;
      break;
    default:
      return;
  }
  if (!cabinetSupply()) for (const id of serverIds) powerById[id] = false;
}
function section(parent, title) {
  const box = document.createElement("section");
  box.className = "facility";
  const h = document.createElement("h3");
  h.textContent = title;
  box.append(h);
  parent.append(box);
  return box;
}
function line(parent, text) {
  const p = document.createElement("p");
  p.textContent = text;
  parent.append(p);
  return p;
}
function facilityButton(parent, text, action, value = "") {
  const b = btn(text, "plant-" + action, value);
  parent.append(b);
  return b;
}
function upsPanel(view) {
  const box = section(view, "Server cabinet · Battery backup");
  line(
    box,
    (plant.mains
      ? "Utility power"
      : cabinetSupply()
        ? "On battery"
        : "Supply lost") +
      " · Both PDUs share this input. Switches have separate power.",
  );
  facilityButton(
    box,
    plant.ups ? "Remove UPS" : "Install UPS",
    "ups",
  ).disabled = !plant.mains;
  facilityButton(
    box,
    plant.mains ? "Cut utility power" : "Restore utility power",
    "mains",
  );
  if (plant.ups) {
    const meter = document.createElement("progress");
    meter.max = 300;
    meter.value = plant.wh;
    meter.setAttribute("aria-label", "Battery charge");
    box.append(meter);
    line(
      box,
      Math.floor(plant.wh) +
        " / 300 Wh · " +
        (cabinetSupply() ? watts() : 0) +
        " W · " +
        Math.floor((60 * plant.wh) / watts()) +
        " min estimated backup",
    );
    facilityButton(box, "Advance 5 minutes", "time");
  }
}
function accessPoint(view) {
  const id = radios.find((r) => plant.locations[r] === page);
  const box = section(view, "Ceiling access point");
  if (!id) {
    const spare = radios.find((r) => !plant.locations[r]);
    if (spare) facilityButton(box, "Mount " + spare, "place", spare);
    else
      line(
        box,
        "Both access points are installed. Check inventory for locations.",
      );
    return;
  }
  const host = hostIds[id],
    run = runs[host],
    net = network(),
    up = E.linkUp(net, host + "/1");
  const marker = document.createElement("button");
  marker.className = "radio-marker";
  marker.textContent = id + (up ? " · On" : " · Off");
  marker.onclick = () => box.scrollIntoView({ block: "center" });
  view.querySelector(".scene").append(marker);
  const route = E.reach(net, host, "sw-01");
  line(
    box,
    id +
      " · " +
      jack(id) +
      " · " +
      (up ? "PoE active" : "No powered link") +
      " · " +
      (peerOf(host + "/1") || "Unpatched"),
  );
  box.append(btn(run ? "Remove run" : "Run AP cable", "run", host));
  if (run)
    box.append(
      btn(run.connected ? "Disconnect AP" : "Connect AP", "desk", host),
    );
  facilityButton(box, "Return to stock", "return", id).disabled = !!run;
  const joined = plant.client === id;
  facilityButton(
    box,
    joined ? "Disconnect test client" : "Join test client",
    "join",
    id,
  ).disabled = !up && !joined;
  if (joined)
    line(
      box,
      !up
        ? "Wi-Fi signal lost"
        : route.ok
          ? "Test client → " +
            id +
            " → SW-01 · VLAN " +
            route.vlan +
            " · " +
            (internet(net, route.vlan).ok
              ? "Internet path available"
              : internet(net, route.vlan).message)
          : route.stop.message,
    );
}
function internet(net, vlan) {
  if (![1, 10, 20].includes(vlan))
    return { ok: false, message: "No routed interface for this VLAN" };
  return PrempehDesktop.zoneOnline(vlan === 20 ? "guest" : "staff", net);
}
function inventory(view) {
  const box = section(view, "Equipment inventory");
  const places = [
    ...switches.map((id) => [
      id.toUpperCase(),
      state.devices[id].unit
        ? "Switch rack · U" + state.devices[id].unit
        : null,
    ]),
    ...serverIds.map((id) => [
      id,
      cabinet.units[id] ? "Cabinet · U" + cabinet.units[id].base : null,
    ]),
    ["Router", edge.router ? "Internet edge" : null],
    ["Firewall", edge.firewall ? "Internet edge" : null],
    ["UPS", plant.ups ? "Server cabinet" : null],
    ...radios.map((id) => [id, rooms[plant.locations[id]]]),
  ];
  const grid = document.createElement("div");
  grid.className = "stock";
  box.append(grid);
  for (const [id, location] of places) {
    const b = btn(
      id + " · " + (location || "In stock"),
      "go",
      plant.locations[id] || "room",
    );
    grid.append(b);
  }
  line(
    box,
    Object.keys(runs).length +
      " Cat6 runs · " +
      (state.cables.length + edge.leads.length) +
      " patch leads installed",
  );
}
function topology(view) {
  const box = section(view, "Trace a network path");
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Trace endpoint");
  for (const id of endpoints) select.add(new Option(id, id));
  select.value = traceId;
  box.append(select);
  const graph = document.createElement("div");
  graph.className = "trace";
  box.append(graph);
  function update() {
    traceId = select.value;
    graph.replaceChildren();
    const net = network(),
      h = hostIds[traceId],
      route = E.reach(net, h, "sw-01");
    function node(name, ok = true) {
      const step = document.createElement("span");
      step.textContent = name;
      step.className = ok ? "pass" : "break";
      graph.append(step);
    }
    node(traceId);
    drawRun(traceId);
    const info = pathInfo(traceId);
    if (info) node(info.label, !info.fault);
    if (!runs[h]) return node("No cable run", false);
    node(jack(traceId));
    if (!runs[h].connected) return node("Endpoint unplugged", false);
    if (info?.fault) return node(info.fault, false);
    for (const step of route.path)
      node(step.to + (step.tag === null ? "" : " · VLAN " + step.tag));
    if (!route.ok) return node(route.stop.message, false);
    node("Core · VLAN " + route.vlan);
    for (const [name, up] of [
      ["Firewall", net.edge.gateway],
      ["Router", net.edge.transit],
      ["ISP", net.edge.fibre],
    ]) {
      if (!up) return node(name + " link down", false);
      node(name);
    }
    const { ok, message } = internet(net, route.vlan);
    node(ok ? "Internet path available" : message, ok);
  }
  select.onchange = update;
  update();
  line(
    box,
    "Tests the zone’s HTTPS policy. Check individual device addresses and DNS separately.",
  );
}
