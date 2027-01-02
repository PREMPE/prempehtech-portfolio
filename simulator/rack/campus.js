"use strict";
const annex = {
  finance: {
    name: "Finance",
    machines: [["FIN-01", 24, 39, "Accounts workstation"]],
  },
  sales: {
    name: "Sales & support",
    machines: [["SALES-01", 81, 48, "Sales workstation"]],
  },
  branch: {
    name: "Ottawa branch",
    machines: [["OTT-01", 51, 51, "Branch workstation"]],
  },
};
const additionalIds = Object.values(annex).map((r) => r.machines[0][0]);
if (freeBuild) Object.assign(building, annex);
const tickets = {
  carrier: ["OTT-01", "Ottawa lost its private connection to Toronto."],
  riser: ["FIN-01", "Both upstairs departments lost connectivity."],
  copper: ["SALES-01", "Sales failed cable certification after a refit."],
  desk: ["HR-01", "HR lost service after a desk move."],
};
const requestedTicket = new URLSearchParams(location.search).get("ticket");
const drill =
  freeBuild && Object.hasOwn(tickets, requestedTicket) ? requestedTicket : null;
const campus = {
  positions: {},
  perimeter: {},
  hq: true,
  remote: true,
  fibre: true,
  riser: true,
};
let moving = "";
function initCampus(saved) {
  const old = saved?.campus;
  for (const k of ["hq", "remote", "fibre", "riser"])
    campus[k] = old?.[k] !== false;
  for (const id of endpoints) {
    const p = old?.positions?.[id];
    if (
      Array.isArray(p) &&
      p.length === 2 &&
      p.every((n) => Number.isFinite(n) && n >= 10 && n <= 90)
    )
      campus.positions[id] = p;
    if (old?.perimeter?.[id] === true) campus.perimeter[id] = true;
  }
  if (!drill) return;
  traceId = tickets[drill][0];
  if (saved) return;
  state = E.mount(state, "sw-01", 10);
  state.devices["sw-01"].plugged = true;
  state = E.setPower(state, "sw-01", true);
  ["HR-01", ...additionalIds].forEach((id, i) => {
    const h = hostIds[id];
    runs[h] = { connected: true };
    state = E.connect(state, h + "/1", "sw-01/" + (i + 1));
  });
  if (drill === "carrier") campus.remote = false;
  if (drill === "riser") campus.riser = false;
  if (drill === "copper") campus.perimeter["SALES-01"] = true;
  if (drill === "desk") runs["staff-a"].connected = false;
}
function ticketStatus() {
  const [id, title] = tickets[drill];
  const targets = drill === "riser" ? ["FIN-01", "SALES-01"] : [id];
  const done = targets.every((t) => E.reach(network(), hostIds[t], "sw-01").ok);
  if (done) TrainingRecord.add(drill);
  $("aside h1").textContent = done ? "Service restored" : "Repair " + id;
  $("aside p").textContent =
    title + " Verify connectivity to SW-01 for " + targets.join(" and ") + ".";
}
function pathInfo(id) {
  const room =
    plant.locations[id] ||
    Object.keys(building).find((r) =>
      building[r].machines.some((m) => m[0] === id),
    );
  if (!room) return null;
  const coords = building[room].machines
    .find((m) => m[0] === id)
    ?.slice(1, 3) || [50, 20];
  const [x, y] = campus.positions[id] || coords;
  const outer = campus.perimeter[id];
  const base = {
    office: 28,
    room: 3,
    noc: 32,
    hr: 46,
    lobby: 24,
    support: 51,
    finance: 58,
    sales: 68,
    branch: 13,
  };
  const upstairs = ["finance", "sales"].includes(room);
  const metres =
    base[room] +
    Math.ceil((Math.abs(x - 50) + Math.abs(y - 50)) / 7) +
    (outer ? 24 : 0);
  const carrier = room === "branch";
  const bend = cableBend(runs[hostIds[id]]);
  const outlet = (coords[0] - 50) / 10 + 0.65,
    desk = (x - 50) / 10 + 0.65,
    depth = (y - 50) / 12 - 0.52;
  const leadLength = bend
    ? Math.hypot(outlet - bend[0], -4.78 - bend[1]) +
      Math.hypot(desk - bend[0], depth - bend[1])
    : Math.hypot(outlet - desk, depth + 4.78);
  let fault = "";
  if (metres > 90) fault = "Permanent link exceeds 90 m";
  else if (leadLength + 1 > 10)
    fault = "Desk lead exceeds the 10 m lab allowance";
  else if (upstairs && !campus.riser) fault = "Floor 02 riser disconnected";
  else if (carrier)
    fault = !campus.remote
      ? "Ottawa demarc power off"
      : !campus.fibre
        ? "Private fibre disconnected"
        : !campus.hq
          ? "Toronto demarc power off"
          : "";
  return {
    room,
    x,
    y,
    outer,
    fault,
    label:
      (outer ? "Perimeter" : "Tray") +
      " · " +
      metres +
      " m Cat6" +
      (bend ? " · " + (leadLength + 1).toFixed(1) + " m desk lead" : "") +
      (carrier
        ? " → Ottawa demarc → private fibre → Toronto demarc"
        : upstairs
          ? " → Floor 02 riser"
          : ""),
  };
}
function liveRun(host) {
  if (!runs[host]?.connected) return false;
  const id = endpoints.find((i) => hostIds[i] === host);
  const info = id && pathInfo(id);
  return !!info && !info.fault;
}
function drawRun(id) {
  const floor = $(".floor");
  if (!floor) return;
  floor.querySelector("svg")?.remove();
  const info = pathInfo(id);
  if (!info) return;
  const { room, x, y, outer } = info;
  const i = Object.keys(building).indexOf(room);
  const cx = [17, 50, 83][i % 3],
    cy = i < 3 ? 22 : 78;
  const points =
    i >= 6
      ? [[room === "branch" ? 100 : 0, 50]]
      : [[cx + (x - 50) * 0.29, cy + (y - 50) * 0.39]];
  const sx = points[0][0];
  const lane = outer ? (i < 3 ? 3 : 97) : 50;
  points.push([sx, lane], [50, lane], [50, 22]);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "polyline");
  path.setAttribute("points", points.join(" "));
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", info.fault ? "#ff785e" : "#68ffe2");
  path.setAttribute("stroke-width", "0.65");
  if (!runs[hostIds[id]]) path.setAttribute("stroke-dasharray", "1 1");
  svg.append(path);
  floor.append(svg);
}
function routeControl(row, id) {
  const info = pathInfo(id);
  const b = btn(info.outer ? "Use tray" : "Use perimeter", "site-route", id);
  b.disabled = !!runs[hostIds[id]];
  b.title = "Remove the run before changing its route";
  row.append(b, btn("Trace " + id, "site-trace", id));
  line(row, info.label + (info.fault ? " · " + info.fault : ""));
}
function campusPlan(view) {
  const cards = document.createElement("div");
  cards.className = "sites";
  for (const [key, r] of Object.entries(annex)) {
    const b = btn(
      (key === "branch" ? "Remote site" : "Floor 02") + " · " + r.name,
      "go",
      key,
    );
    const photo = new Image();
    photo.src = key + ".webp";
    photo.alt = "";
    b.prepend(photo);
    cards.append(b);
  }
  view.append(cards);
  const box = section(view, "Repair tickets");
  line(
    box,
    "Each repair has separate wiring and shares computers with Free build. The DC-01 training building has its own machines. Dashed lines show planned runs. Solid lines show installed runs.",
  );
  for (const [k, [id, title]] of Object.entries(tickets)) {
    const a = document.createElement("a");
    a.href = "?build&ticket=" + k;
    a.textContent = id + " · " + title;
    box.append(a);
  }
  if (drill) {
    const back = document.createElement("a");
    back.href = "?build";
    back.textContent = "Return to my build";
    box.append(back);
  }
  box.classList.add("tickets");
}
function siteAction(action, id) {
  if (action === "site-trace") {
    traceId = id;
    moving = "";
    page = "plan";
    selected = "";
    return;
  }
  if (action === "site-toggle") campus[id] = !campus[id];
  if (action === "site-route" && !runs[hostIds[id]])
    campus.perimeter[id] = !campus.perimeter[id];
  if (action === "site-move") moving = moving === id ? "" : id;
  if (action === "site-reset") {
    delete campus.positions[id];
    moving = "";
  }
}
function siteRoom(view, scene) {
  if (runs[hostIds[moving]]?.connected) moving = "";
  const tools = section(view, "Equipment layout");
  const machines = building[page].machines.filter(
    ([id]) => !serverIds.includes(id),
  );
  line(
    tools,
    moving
      ? "Select a new position in the room photo."
      : "Unplug the desk lead to reposition an equipment marker. Run lengths are estimates.",
  );
  function place(id, event) {
    if (printerIds.includes(id) && powerById[id]) return;
    const rect = scene.getBoundingClientRect();
    const x = Math.round((100 * (event.clientX - rect.left)) / rect.width),
      y = Math.round((100 * (event.clientY - rect.top)) / rect.height);
    if (
      x < 10 ||
      x > 90 ||
      y < 10 ||
      y > 90 ||
      machines.some(([other, a, b]) => {
        const [px, py] = campus.positions[other] || [a, b];
        return id !== other && Math.abs(x - px) < 18 && Math.abs(y - py) < 16;
      })
    )
      return message("Choose a clear position away from the room edges.");
    campus.positions[id] = [x, y];
    moving = "";
    message("");
    render();
  }
  for (const [id] of machines) {
    const locked =
      !!runs[hostIds[id]]?.connected ||
      (printerIds.includes(id) && powerById[id]);
    const move = btn(
      moving === id ? "Cancel move" : "Move " + id,
      "site-move",
      id,
    );
    move.disabled = locked;
    tools.append(move);
    if (campus.positions[id]) {
      const reset = btn("Reset " + id, "site-reset", id);
      reset.disabled = locked;
      tools.append(reset);
    }
    const marker = scene.querySelector('[data-value="' + id + '"]');
    marker.draggable = !locked;
    marker.ondragstart = (e) =>
      e.dataTransfer.setData("application/x-workstation", id);
  }
  scene.ondragover = (e) => e.preventDefault();
  scene.ondrop = (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("application/x-workstation");
    if (machines.some(([m]) => m === id) && !runs[hostIds[id]]?.connected)
      place(id, e);
  };
  if (moving && !runs[hostIds[moving]]?.connected) {
    scene.style.cursor = "crosshair";
    scene.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        place(moving, e);
      },
      true,
    );
  } else moving = "";
  const controls = {
    room: [
      ["hq", "Toronto demarc"],
      ["fibre", "Private fibre"],
      ["riser", "Floor 02 riser"],
    ],
    branch: [["remote", "Ottawa demarc"]],
  }[page];
  if (!controls) return;
  const panel = section(view, "Building services");
  line(
    panel,
    "Ottawa uses a simulated point-to-point Ethernet service over fibre. The carrier hands off to the Toronto patch panel.",
  );
  for (const [k, name] of controls) {
    const power = k === "hq" || k === "remote";
    panel.append(
      btn(
        (campus[k]
          ? power
            ? "Power off "
            : "Disconnect "
          : power
            ? "Power on "
            : "Connect ") + name,
        "site-toggle",
        k,
      ),
    );
  }
}

function cableBend(run) {
  const point = run?.bend;
  return Array.isArray(point) &&
    point.length === 2 &&
    point.every((n) => Number.isFinite(n) && Math.abs(n) <= 6)
    ? point
    : null;
}
