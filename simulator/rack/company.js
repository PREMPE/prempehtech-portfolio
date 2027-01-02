"use strict";
const E = window.PrempehRackEngine,
  C = window.PrempehRackCli;
const $ = (s) => document.querySelector(s);
const key = Commission.active
  ? "prempeh.training.build.v1"
  : freeBuild
    ? "prempeh.enterprise.build.v1" + (drill ? "." + drill : "")
    : "prempeh.enterprise.1042.v1";
const switches = ["sw-01", "sw-02"];
const hosts = ["staff-a", "staff-b", "guest-a", "guest-b"];
const rooms = Object.fromEntries(
  Object.entries(building).map(([id, r]) => [id, r.name]),
);
let powerById = {},
  testedState = null;
let state = E.createState(),
  stage = freeBuild ? "active" : "new",
  page = "plan",
  selected = "",
  device = "sw-01";
const sessions = {},
  historyText = {};
let restored;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved && ["new", "active", "closed"].includes(saved.stage)) {
    E.check(saved.state);
    state = saved.state;
    stage = saved.stage;
    powerById = saved.powerById ?? {};
    runs = saved.runs ?? {};
    restored = saved;
    page =
      saved.stage === "new" ||
      ![...Object.keys(rooms), "plan", "rack", "terminal"].includes(saved.page)
        ? "plan"
        : saved.page;
  }
} catch {}
if (freeBuild) {
  restorePlant(restored);
  endpoints.push(...radios, ...additionalIds, ...printerIds);
  initCabinet(restored);
  setupBuild();
  initEdge(restored);
  initCampus(restored);
  if (Commission.active && !restored) {
    // The facilities team left a working access switch and two labelled drops.
    state = E.mount(state, "sw-01", 10);
    state.devices["sw-01"].plugged = true;
    state = E.setPower(state, "sw-01", true);
    for (const [id, port, connected] of [
      ["DC-01", 1, false],
      ["ADMIN", 2, true],
    ]) {
      const host = hostIds[id];
      runs[host] = { connected };
      state = E.connect(state, host + "/1", "sw-01/" + port);
    }
  }
  restorePrinters(restored?.printers);
}
function save() {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        state,
        stage,
        page,
        powerById,
        runs,
        cabinet,
        edge,
        plant,
        campus,
        printers,
      }),
    );
  } catch {
    message(
      "Browser storage unavailable. Progress lasts for this session only.",
    );
  }
}
function message(s) {
  const notice = $("#notice");
  notice.textContent = s;
  // On phones the message floats over the page for a moment. Its own place is below the equipment.
  clearTimeout(message.timer);
  notice.classList.toggle("fresh", !!s);
  message.timer = setTimeout(() => notice.classList.remove("fresh"), 5000);
}
function btn(label, action, value = "", cls = "") {
  const b = document.createElement("button");
  b.textContent = label;
  b.dataset.action = action;
  if (action === "patch") b.draggable = true;
  b.dataset.value = value;
  b.className = cls;
  return b;
}
function goals() {
  if (freeBuild) return constructionStatus();
  const result = E.check(onlineNetwork());
  const tested = stage === "closed" || testedState === state;
  if (!tested)
    for (const goal of result.goals.slice(2)) {
      goal.done = false;
      goal.title += " · Test in HR";
    }
  $("#status").textContent =
    stage === "closed"
      ? "CLOSED"
      : stage === "new"
        ? "AWAITING ACCEPTANCE"
        : result.goals.filter((g) => g.done).length + " / 5 CHECKS PASSED";
  $("#tasks").replaceChildren(
    ...result.goals.map((g) => {
      const item = document.createElement("div");
      item.textContent = (g.done ? "✓ " : "○ ") + g.title;
      if (g.done) item.className = "done";
      return item;
    }),
  );
}
function render() {
  stopWalk();
  if (walkPose?.room !== page || moving) walkPose = null;
  const view = $("#view"),
    scroll = $(".scroll");
  const pos = [scroll?.scrollLeft || 0, scroll?.scrollTop || 0];
  view.replaceChildren();
  if (freeBuild && drill) ticketStatus();
  const nav = $("nav");
  nav.replaceChildren();
  if (page === "plan") {
    const heading = document.createElement("strong");
    heading.textContent = "Headquarters  /  Floor 01";
    nav.append(heading);
    floorPlan(view);
    if (freeBuild) campusPlan(view);
    if (freeBuild) {
      topology(view);
      inventory(view);
    }
  } else {
    nav.append(btn("Floor plan", "go", "plan", "primary"));
    const destination = document.createElement("select");
    destination.setAttribute("aria-label", "Change room");
    for (const [id, name] of Object.entries(rooms))
      destination.add(new Option(name, id));
    destination.value = rooms[page] ? page : "room";
    destination.onchange = () => {
      page = destination.value;
      moving = "";
      selected = "";
      message("");
      render();
    };
    nav.append(destination);
  }
  if (rooms[page]) {
    const scene = document.createElement("div");
    scene.className = "scene";
    const photo = new Image();
    photo.src = page + ".webp";
    photo.alt = rooms[page];
    scene.append(photo);
    view.append(scene);
    if (freeBuild) walkControls(view, scene);
    function spot(label, x, y, action, value) {
      const b = btn(label, action, value, "spot");
      b.style.left = x + "%";
      b.style.top = y + "%";
      scene.append(b);
    }
    for (const [id, x, y] of building[page].machines)
      if (!freeBuild || !serverIds.includes(id))
        spot(
          id,
          ...(campus.positions[id] || [x, y]),
          printerIds.includes(id) ? "print-panel" : "computer",
          id,
        );
    if (page === "office") {
      if (stage === "new") spot("Accept ticket", 50, 80, "accept");
      else
        spot(
          stage === "closed" ? "Ticket closed" : "Visit server room",
          50,
          80,
          "go",
          stage === "closed" ? "office" : "room",
        );
    }
    if (page === "room") {
      const mini = document.createElement("div");
      mini.id = "mini";
      for (const id of switches) {
        const u = state.devices[id].unit;
        if (u) {
          const line = document.createElement("i");
          line.style.gridRow = 13 - u;
          mini.append(line);
        }
      }
      scene.append(mini);
      if (freeBuild) {
        spot("Servers", 73, 45, "cabinet");
        spot("Edge", 59, 65, "edge");
      }
      spot("Rack", 41, 55, "go", "rack");
      spot("Console", 16, 79, "go", "terminal");
    }
    if (page === "hr") spot("Run network tests", 54, 81, "test");
    const p = document.createElement("p");
    p.textContent =
      stage === "closed"
        ? "Ticket #1042 resolved. Restart to practise again."
        : stage === "new"
          ? "Accept ticket #1042 at the IT manager’s desk to begin."
          : {
              office: "Visit the server room to install the two switches.",
              room: "Open the rack to install and patch devices. Use the console to configure VLANs.",
              hr: "Test both networks and confirm that guest traffic cannot reach staff PCs.",
            }[page];
    if (!p.textContent) p.textContent = "Select a workstation to inspect it.";
    if (freeBuild) {
      if (page === "room") {
        edgePanel(view);
        upsPanel(view);
        serverCabinet(view);
      }
      if (page === "noc") edgePanel(view, true);
      if (page === "noc") topology(view);
      siteRoom(view, scene);
      printRoom(view);
      accessPoint(view);
      roomOutlets(view);
    } else view.append(p);
    if (page === "noc") {
      const links = document.createElement("p");
      links.textContent = state.cables.length
        ? state.cables
            .map(
              (c) =>
                c.a +
                " ↔ " +
                c.b +
                " • " +
                (E.linkUp(onlineNetwork(), c.a) ? "Up" : "Down"),
            )
            .join("  |  ")
        : "No physical links in the practice rack.";
      view.append(links);
    }
  } else if (page === "plan") {
    // The map already occupies the main view.
  } else {
    const panel = document.createElement("div");
    panel.className = "panel";
    view.append(panel);
    const bar = document.createElement("div");
    bar.className = "bar";
    panel.append(bar);
    bar.append(
      btn("← Room", "go", "room"),
      btn(
        page === "rack" ? "Console" : "Rack",
        "go",
        page === "rack" ? "terminal" : "rack",
      ),
    );
    if (page === "rack") {
      rack(panel);
      $(".scroll").scrollTo(...pos);
    } else terminal(panel);
  }
  goals();
  if (freeBuild) PrempehDesktop.observe(network());
  save();
  updateTraining();
}
function rack(panel) {
  const model = E.MODELS["switch-24"];
  const hint = document.createElement("p");
  hint.textContent = selected
    ? (leadAt(selected) ? "Move plug from " : "Selected ") +
      selected +
      " • Choose another port to connect or tap again to cancel."
    : "Tap two ports to connect them, or drag between ports. Start on a used port to move its plug. Green means link up.";
  panel.append(hint);
  if (freeBuild) powerStrip(panel);
  const box = document.createElement("div");
  box.className = "scroll";
  const rails = document.createElement("div");
  rails.className = "rack";
  box.append(rails);
  panel.append(box);
  for (let u = 12; u >= 1; u--) {
    const row = document.createElement("div");
    row.className = "unit";
    rails.append(row);
    const label = document.createElement("b");
    label.textContent = u;
    row.append(label);
    const id = switches.find((k) => state.devices[k].unit === u);
    if (!id) {
      const span = document.createElement("span");
      for (const k of switches)
        if (!state.devices[k].unit)
          span.append(
            btn("Mount " + state.devices[k].name, "mount", k + ":" + u),
          );
      row.append(span);
      continue;
    }
    row.classList.add("full");
    const name = document.createElement("strong");
    name.textContent = state.devices[id].name;
    row.append(name, document.createElement("em"));
    for (const p of model.ports) {
      const key = id + "/" + p.n,
        used = state.cables.some((c) => [c.a, c.b].includes(key));
      const b = btn(
        p.n,
        "patch",
        key,
        "port" +
          (used ? " used" : "") +
          (E.linkUp(onlineNetwork(), key) ? " up" : "") +
          (selected === key ? " selected" : ""),
      );
      b.style.left = (100 * p.x) / model.face.width + "%";
      b.style.top = (100 * p.y) / model.face.height + "%";
      b.title = key;
      b.setAttribute("aria-label", key);
      row.append(b);
    }
  }
  drawCables(rails, model);
  const bar = document.createElement("div");
  bar.className = "bar";
  panel.append(bar);
  if (freeBuild) patchPanel(bar);
  else
    for (const h of hosts)
      bar.append(
        btn(
          state.devices[h].name,
          "patch",
          h + "/1",
          selected === h + "/1" ? "primary" : "",
        ),
      );
  for (const c of state.cables)
    panel.append(btn("Unplug " + c.a + " ↔ " + c.b, "unplug", c.a));
  const controls = document.createElement("div");
  if (freeBuild)
    for (const id of switches)
      if (state.devices[id].unit)
        controls.append(btn("Remove " + id, "remove", id));
  controls.className = "bar";
  panel.append(controls);
  for (const id of switches)
    if (state.devices[id].unit && !freeBuild)
      controls.append(
        btn("Remove " + id, "remove", id),
        btn(
          (state.devices[id].power ? "Power off " : "Power on ") + id,
          "switch-power",
          id,
        ),
      );
}
function terminal(panel) {
  for (const id of switches)
    panel.append(
      btn(state.devices[id].name, "device", id, id === device ? "primary" : ""),
    );
  if (!state.devices[device].unit) {
    panel.append(" Mount this switch first.");
    return;
  }
  if (!state.devices[device].power) {
    panel.append(" Switch is off. Restore power in the rack.");
    return;
  }
  sessions[device] ??= C.open(device);
  historyText[device] ??= "Type ? for available commands.\n";
  const log = document.createElement("pre"),
    form = document.createElement("form"),
    input = document.createElement("input"),
    prompt = document.createElement("span");
  input.setAttribute("aria-label", "Switch command");
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  form.append(prompt, input, btn("Send", "submit"));
  panel.append(log, form);
  function refresh() {
    log.textContent = historyText[device];
    log.scrollTop = log.scrollHeight;
    prompt.textContent = C.prompt(state, sessions[device]);
    input.focus();
  }
  refresh();
  form.onsubmit = (e) => {
    e.preventDefault();
    const result = C.run(state, sessions[device], input.value);
    historyText[device] +=
      prompt.textContent +
      " " +
      input.value +
      "\n" +
      (result.output ? result.output + "\n" : "");
    sessions[device] = result.session;
    state = result.state;
    input.value = "";
    refresh();
    goals();
    if (freeBuild) PrempehDesktop.observe(network());
    save();
  };
  const guide = document.createElement("details");
  guide.innerHTML =
    "<summary>Configuration guide</summary><p>Connect staff to port 1 and guests to port 2 on each switch. Use port 24 for the uplink. Enter these commands on both switches, one line at a time.</p><pre>enable\nconfigure terminal\nvlan 10\nvlan 20\ninterface gi0/1\nswitchport access vlan 10\ninterface gi0/2\nswitchport access vlan 20\ninterface gi0/24\nswitchport mode trunk\nswitchport trunk allowed vlan 10,20\nend\nshow interfaces trunk</pre>";
  panel.append(guide);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (
    !b ||
    (!b.dataset.action && b.id !== "reset") ||
    (b.closest("dialog section") && window.PrempehDesktop?.open)
  )
    return;
  if (b.id === "reset") {
    if (
      confirm(
        Commission.active
          ? "Restart the training building, including its machines and domain? Earned badges, curriculum records and free builds are kept."
          : "Clear this workspace’s wiring and switch settings? Computer data will remain.",
      )
    ) {
      if (Commission.active) {
        PrempehDesktop.reset();
        localStorage.removeItem("prempeh.training.assignment");
      }
      localStorage.removeItem(key);
      location.reload();
    }
    return;
  }
  b.closest("dialog")?.close();
  dispatchAction(b.dataset.action, b.dataset.value);
});
function dispatchAction(action, value) {
  if (action === "go") moving = "";
  if (action === "submit") return;
  message("");
  try {
    if (freeBuild && action.startsWith("print-")) {
      printerAction(action, value);
      return;
    }
    if (freeBuild && action.startsWith("site-")) {
      siteAction(action, value);
      render();
      return;
    }
    if (freeBuild && action.startsWith("plant-")) {
      withPowerLog(() => plantAction(action.slice(6), value));
      render();
      return;
    }
    if (freeBuild && action === "edge") {
      $(".edge").scrollIntoView({ block: "start" });
      return;
    }
    if (freeBuild && action.startsWith("edge-")) {
      edgeAction(action.slice(5), value);
      render();
      return;
    }
    plug = null;
    patchNote = "";
    if (action === "cabinet") {
      $(".cabinet").scrollIntoView({ block: "start" });
      return;
    }
    if (
      freeBuild &&
      ["install", "choose", "feed", "cord", "boot", "unmount"].includes(action)
    ) {
      withPowerLog(() => cabinetAction(action, value));
      render();
      return;
    }
    if (action === "computer") {
      openMachine(value);
      return;
    }

    if (action === "machine-power" && stage !== "closed") {
      powerById[value] = powerById[value] === false;
      testedState = null;
      render();
      openMachine(value);
      return;
    }
    if (freeBuild && ["run", "desk", "pdu"].includes(action))
      wire(action, value);
    else if (action === "go" && (rooms[value] || value === "plan"))
      page = value;
    else if (action === "accept") {
      stage = "active";
      page = "room";
    } else if (stage !== "active") {
      message(
        stage === "closed"
          ? "Ticket closed. Restart to practise again."
          : "Accept the ticket in IT management first.",
      );
      return;
    } else if (action === "go") page = value;
    else if (action === "switch-power") {
      if (freeBuild && !state.devices[value].plugged)
        throw Error("Connect this switch to the PDU first.");
      state = E.setPower(state, value, !state.devices[value].power);
      delete sessions[value];
    } else if (action === "mount") {
      const [id, u] = value.split(":");
      state = E.mount(state, id, Number(u));
    } else if (action === "remove") {
      if (freeBuild && value === "sw-01" && edgeLead(5))
        throw Error("Unplug the firewall uplink first.");
      if (state.devices[value].plugged) throw Error("Disconnect power first.");
      state = E.unmount(state, value);
    } else if (action === "unplug") state = E.disconnect(state, value);
    else if (action === "device") device = value;
    else if (action === "patch") {
      if (selected && selected !== value) {
        patch(selected, value);
      } else if (!selected) {
        selected = value;
        render();
        return;
      }
    } else if (action === "test") {
      const result = E.check(onlineNetwork());
      testedState = state;
      if (freeBuild) {
        message(
          result.goals.map((g) => (g.done ? "✓ " : "✗ ") + g.title).join(" • "),
        );
      } else if (result.solved) {
        stage = "closed";
        message(
          "Both networks passed. Staff and guest traffic are isolated. Ticket closed.",
        );
      } else {
        const goal = result.goals.find((g) => !g.done);
        message(
          "Check failed • " +
            goal.title +
            ". " +
            (goal.result?.stop?.message || ""),
        );
      }
    }
  } catch (err) {
    message(err.message);
  }
  selected = "";
  render();
}
render();

// Draw in faceplate millimetres so plugs stay aligned at every zoom level.
function drawCables(rails, model) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const { width, height } = model.face;
  svg.setAttribute("viewBox", "0 0 " + width + " " + height * 12);
  svg.setAttribute("aria-hidden", "true");
  function socket(key) {
    const [id, n] = key.split("/");
    const port = model.ports[Number(n) - 1];
    return [port.x, (12 - state.devices[id].unit) * height + port.y + 4];
  }
  for (const cable of state.cables) {
    const [a, b] = state.ports[cable.a]
      ? [cable.a, cable.b]
      : [cable.b, cable.a];
    const [x, y] = socket(a);
    const trunk = !!state.ports[b];
    const [endX, endY] = trunk ? socket(b) : [width, y + 9];
    const color = trunk
      ? "#5ee9bf"
      : b.startsWith("staff")
        ? "#459eff"
        : "#ffc251";
    const d =
      "M " +
      x +
      " " +
      y +
      " C " +
      x +
      " " +
      (y + 16) +
      " " +
      endX +
      " " +
      (endY + 16) +
      " " +
      endX +
      " " +
      endY;
    for (const [stroke, size] of [
      ["#091422", 4.2],
      [color, 3.2],
      ["#ffffff55", 0.8],
    ]) {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", size);
      svg.append(path);
    }
    for (const [px, py] of trunk
      ? [
          [x, y],
          [endX, endY],
        ]
      : [[x, y]]) {
      const plug = document.createElementNS(ns, "rect");
      for (const [attr, val] of Object.entries({
        x: px - 4,
        y: py - 2,
        width: 8,
        height: 7,
        rx: 1,
        fill: color,
        stroke: "#101722",
        "stroke-width": 0.7,
      }))
        plug.setAttribute(attr, val);
      svg.append(plug);
    }
  }
  rails.append(svg);
}
