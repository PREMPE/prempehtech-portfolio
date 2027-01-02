"use strict";
const serverIds = building.room.machines.filter((m) => m[4]).map((m) => m[0]);
const feeds = ["A", "B"];
let cabinet = { feeds: { A: true, B: true }, units: {} };
let currentServer = serverIds[0];

function initCabinet(saved) {
  // Existing builds predate physical server installation.
  if (saved && !saved.cabinet) {
    serverIds.forEach(
      (id, i) => (cabinet.units[id] = { base: 1 + i * 2, A: true, B: true }),
    );
  } else if (saved?.cabinet) {
    const { feeds: power, units } = saved.cabinet;
    const used = new Set();
    const valid =
      units &&
      typeof units === "object" &&
      !Array.isArray(units) &&
      feeds.every((f) => typeof power?.[f] === "boolean") &&
      Object.entries(units).every(([id, u]) => {
        if (
          !serverIds.includes(id) ||
          !Number.isInteger(u?.base) ||
          u.base < 1 ||
          u.base > 11 ||
          used.has(u.base) ||
          used.has(u.base + 1) ||
          !feeds.every((f) => typeof u[f] === "boolean")
        )
          return false;
        used.add(u.base);
        used.add(u.base + 1);
        return true;
      });
    if (valid) cabinet = saved.cabinet;
    else
      message(
        "The saved server cabinet was damaged. Reinstall the servers. Room cabling was kept.",
      );
  }
  for (const id of serverIds)
    powerById[id] = liveFeeds(id).length > 0 && powerById[id] !== false;
}
function liveFeeds(id) {
  if (!cabinetSupply()) return [];
  return feeds.filter((f) => cabinet.feeds[f] && cabinet.units[id]?.[f]);
}
function available(base) {
  return (
    Number.isInteger(base) &&
    base >= 1 &&
    base <= 11 &&
    !Object.values(cabinet.units).some((unit) => Math.abs(unit.base - base) < 2)
  );
}
function cabinetAction(action, value) {
  const id = currentServer,
    unit = cabinet.units[id];
  if (action === "choose") {
    currentServer = value;
    return;
  }
  if (action === "install") {
    const base = Number(value);
    if (unit || !available(base))
      throw Error("Choose two adjoining empty units.");
    cabinet.units[id] = { base, A: false, B: false };
    powerById[id] = false;
  } else if (action === "feed") cabinet.feeds[value] = !cabinet.feeds[value];
  else if (action === "cord") unit[value] = !unit[value];
  else if (action === "boot") powerById[id] = powerById[id] === false;
  else if (action === "unmount") {
    if (unit.A || unit.B || runs[hostIds[id]]?.connected)
      throw Error(
        "Disconnect both power cords and the Ethernet lead before removing the server.",
      );
    delete cabinet.units[id];
  }
  for (const name of serverIds)
    if (!liveFeeds(name).length) powerById[name] = false;
}
function serverCabinet(view) {
  const section = document.createElement("section");
  section.className = "cabinet";
  const title = document.createElement("h2");
  title.textContent = "Server cabinet · U01–12";
  const tabs = document.createElement("div");
  tabs.className = "bar";
  for (const id of serverIds)
    tabs.append(btn(id, "choose", id, id === currentServer ? "primary" : ""));
  const frame = document.createElement("div");
  frame.className = "server-frame";
  const id = currentServer,
    unit = cabinet.units[id];
  for (let u = 12; u >= 1; u--) {
    const label = document.createElement("span");
    label.textContent = u;
    label.style.gridRow = 13 - u;
    frame.append(label);
    const mounted = serverIds.find((name) => cabinet.units[name]?.base === u);
    if (mounted) {
      const face = btn("", "choose", mounted, "chassis");
      const tag = document.createElement("b");
      tag.textContent = mounted;
      face.append(tag);
      face.style.gridRow = 12 - u + " / span 2";
      face.classList.toggle("running", powerById[mounted] !== false);
      face.setAttribute("aria-pressed", String(mounted === id));
      frame.append(face);
    } else if (!unit && available(u)) {
      const mount = btn(
        "Mount " + id + " · U" + u + "–" + (u + 1),
        "install",
        String(u),
      );
      mount.style.gridRow = 13 - u;
      frame.append(mount);
    }
  }
  const detail = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = building.room.machines.find((m) => m[0] === id)[3];
  if (Commission.active && id === Commission.host) {
    heading.textContent =
      "DC-01  ·  " +
      (unit && powerById[id]
        ? Commission.status(PrempehDesktop.trainingState().sys)
        : "Windows Server");
  }
  const hint = document.createElement("p");
  const live = liveFeeds(id);
  hint.textContent = unit
    ? "U" +
      unit.base +
      "–" +
      (unit.base + 1) +
      " · " +
      (powerById[id] ? "Online" : "Off") +
      " · " +
      ["No supply", "Single feed", "Redundant power"][live.length]
    : "Choose a rack position. This chassis occupies two units.";
  detail.append(heading, hint);
  if (unit) {
    for (const feed of feeds)
      detail.append(
        btn(
          (unit[feed] ? "Disconnect " : "Connect ") + "PSU " + feed,
          "cord",
          feed,
        ),
      );
    const power = btn(powerById[id] ? "Shut down" : "Start server", "boot");
    power.disabled = !live.length;
    detail.append(
      power,
      btn("Open " + id, "computer", id),
      btn("Remove server", "unmount"),
    );
    const line = document.createElement("p");
    line.textContent =
      "NIC 1 · " +
      jack(id) +
      " · " +
      (E.linkUp(network(), hostIds[id] + "/1") ? "Link up" : "Link down");
    detail.append(line);
    if (Commission.active) {
      const host = hostIds[id],
        run = runs[host];
      detail.append(
        run
          ? btn(run.connected ? "Unplug NIC" : "Connect NIC", "desk", host)
          : btn("Run Cat6", "run", host),
      );
    }
  }
  const supply = document.createElement("h3");
  supply.textContent = "Shared power feeds";
  detail.append(supply);
  for (const feed of feeds)
    detail.append(
      btn(
        (cabinet.feeds[feed] ? "Trip " : "Restore ") + "PDU " + feed,
        "feed",
        feed,
      ),
    );
  const note = document.createElement("p");
  note.textContent =
    "One live feed keeps a server running. After a total outage, restore a feed and restart the server.";
  detail.append(note);
  const grid = document.createElement("div");
  grid.className = "cabinet-grid";
  grid.append(frame, detail);
  section.append(title, tabs, grid);
  view.append(section);
}
