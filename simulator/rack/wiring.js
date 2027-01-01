"use strict";
const freeBuild = new URLSearchParams(location.search).has("build");
let runs = {};
const endpoints = Object.values(building).flatMap((room) =>
  room.machines.map(([id]) => id),
);
const mode = document.createElement("a");
mode.href = freeBuild ? "./" : "?build";
mode.textContent = freeBuild ? "Guided ticket" : "Build from scratch";
document
  .querySelector("header")
  .insertBefore(mode, document.querySelector("#reset"));

function setupBuild() {
  for (const id of endpoints) {
    const host = (hostIds[id] ??= id.toLowerCase());
    state.devices[host] ??= { name: id, model: "host" };
  }
  for (const id of switches)
    if (!state.devices[id].plugged) state.devices[id].power = false;
  document.querySelector("aside small").textContent =
    "HEADQUARTERS   /   FREE BUILD";
  document.querySelector("aside h1").textContent = "Build your network";
  document.querySelector("aside p").textContent =
    "Mount and power the servers and switches in the server room. Run each room’s cables, connect the PCs and patch the panel to the switches. SW-01 is the building uplink. Computer settings are shared with guided practice. Wiring is saved separately.";
}
function leadAt(port) {
  return state.cables.find((c) => c.a === port || c.b === port);
}
function peerOf(port) {
  const cable = leadAt(port);
  return cable && (cable.a === port ? cable.b : cable.a);
}
function patch(from, to) {
  const old = leadAt(from);
  const fixed = peerOf(from) ?? from;
  if (leadAt(to)) throw Error("That port is occupied. Choose an empty port.");
  if (!state.ports[fixed] && !state.ports[to])
    throw Error("Connect a patch panel jack to a switch.");
  // Validate on a copy so a rejected move keeps the original cable and its identity.
  const next = E.connect(old ? E.disconnect(state, from) : state, fixed, to);
  if (old) {
    next.cables.at(-1).id = old.id;
    next.nextCable = state.nextCable;
  }
  state = next;
  message((old ? "Moved " : "Connected ") + fixed + " ↔ " + to);
}
function wire(action, id) {
  if (action === "pdu") {
    const sw = state.devices[id];
    state = E.setPower(state, id, false);
    state.devices[id].plugged = !sw.plugged;
    delete sessions[id];
    return;
  }
  if (action === "run") {
    if (runs[id]) {
      if (runs[id].connected || leadAt(id + "/1"))
        throw Error(
          "Unplug the desk and patch panel ends before removing the run.",
        );
      delete runs[id];
    } else runs[id] = { connected: false };
  } else runs[id].connected = !runs[id].connected;
}
function jack(id) {
  return "PP-" + String(endpoints.indexOf(id) + 1).padStart(2, "0");
}
function roomOutlets(view) {
  const heading = document.createElement("h3");
  heading.textContent = "Wall outlets · Cat6";
  view.append(heading);
  for (const [id] of building[page].machines) {
    const host = hostIds[id],
      run = runs[host],
      port = host + "/1";
    const row = document.createElement("div");
    row.className = "bar wiring";
    const route = document.createElement("span");
    route.textContent =
      id + " → " + jack(id) + " → " + (peerOf(port) ?? "Unpatched");
    const status = document.createElement("small");
    status.textContent = E.linkUp(network(), port) ? "LINK UP" : "LINK DOWN";
    row.append(
      route,
      status,
      btn(run ? "Remove run" : "Run Cat6", "run", host),
    );
    if (run) {
      const server = serverIds.includes(id);
      if (server && !cabinet.units[id]) row.append("Mount server first");
      else
        row.append(
          btn(
            (run.connected ? "Unplug " : "Connect ") +
              (server ? "NIC" : printerIds.includes(id) ? "printer" : "PC"),
            "desk",
            host,
          ),
        );
    }
    routeControl(row, id);
    view.append(row);
  }
}
function powerStrip(panel) {
  const row = document.createElement("div");
  row.className = "bar wiring";
  row.append("Rack PDU");
  for (const id of switches) {
    const sw = state.devices[id];
    if (!sw.unit) continue;
    row.append(btn((sw.plugged ? "Unplug " : "Supply ") + id, "pdu", id));
    if (sw.plugged)
      row.append(
        btn((sw.power ? "Power off " : "Power on ") + id, "switch-power", id),
      );
  }
  panel.append(row);
}
function patchPanel(bar) {
  bar.classList.add("patch-panel");
  for (const id of endpoints) {
    const host = hostIds[id],
      port = host + "/1";
    const b = btn(
      jack(id) +
        " · " +
        id +
        "\n" +
        (peerOf(port) ?? (runs[host] ? "Available" : "No run")),
      "patch",
      port,
      selected === port ? "primary" : "",
    );
    b.disabled = !runs[host];
    bar.append(b);
  }
}
function constructionStatus() {
  const net = network();
  const count = (fn) => endpoints.filter((id) => fn(hostIds[id])).length;
  $("#status").textContent = "PHYSICAL CONNECTIONS";
  $("#tasks").replaceChildren(
    ...[
      switches.filter((id) => state.devices[id].unit).length +
        " / 2 switches mounted",
      switches.filter((id) => state.devices[id].power).length +
        " / 2 powered on",
      Object.keys(cabinet.units).length + " / 3 servers mounted",
      serverIds.filter((id) => powerById[id]).length + " servers running",
      Object.keys(runs).length + " cable runs",
      count((h) => runs[h]?.connected) + " machines plugged in",
      count((h) => leadAt(h + "/1")) + " panel jacks patched",
      count((h) => E.linkUp(net, h + "/1")) + " live machine links",
      count((h) => E.reach(net, h, "sw-01").ok) + " paths to SW-01",
    ].map((line) => {
      const item = document.createElement("div");
      item.textContent = line;
      return item;
    }),
  );
}
// Native drag on desktop. The same endpoints work with taps and keyboard activation.
document.addEventListener("dragstart", (e) => {
  const b = e.target.closest('[data-action="patch"]');
  if (b && !b.disabled)
    e.dataTransfer.setData("application/x-rack-port", b.dataset.value);
});
document.addEventListener("dragover", (e) => {
  if (
    e.target.closest('[data-action="patch"]:enabled') &&
    e.dataTransfer.types.includes("application/x-rack-port")
  )
    e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const b = e.target.closest('[data-action="patch"]:enabled');
  const from = e.dataTransfer.getData("application/x-rack-port");
  if (
    !b ||
    !from ||
    !Array.from(
      document.querySelectorAll('[data-action="patch"]:enabled'),
    ).some((el) => el.dataset.value === from)
  )
    return;
  e.preventDefault();
  selected = from;
  dispatchAction("patch", b.dataset.value);
});
