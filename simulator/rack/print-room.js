"use strict";
const printerIds = ["PRN-01", "PRN-02"];
const printers = {};
function restorePrinters(saved) {
  for (const id of printerIds) {
    const p = saved?.[id];
    const room = Object.hasOwn(building, p?.room) ? p.room : null;
    const supply = (key, unit, max) => {
      const old = p?.[key];
      return {
        [unit]: Number.isSafeInteger(old?.[unit])
          ? Math.max(0, Math.min(max, old[unit]))
          : max,
        at: Number.isSafeInteger(old?.at) ? Math.max(0, old.at) : 0,
      };
    };
    printers[id] = {
      room,
      jam: p?.jam === true,
      paper: supply("paper", "sheets", 250),
      toner: supply("toner", "pages", 1500),
    };
    powerById[id] = !!room && powerById[id] === true;
    if (room) installPrinter(id, room);
  }
}
function installPrinter(id, room) {
  printers[id].room = room;
  building[room].machines.push([
    id,
    id === "PRN-01" ? 26 : 72,
    79,
    "Network printer",
  ]);
}
function printerAction(action, id) {
  const p = printers[id];
  if (action === "print-panel")
    return document.getElementById(id)?.scrollIntoView({ block: "center" });
  if (action === "print-place" && !p.room) installPrinter(id, page);
  else if (p.room === page) {
    const { pages } = PrempehDesktop.printer(id, network());
    switch (action) {
      case "print-store":
        if (powerById[id] || runs[hostIds[id]])
          throw Error("Switch off and remove the cable run first.");
        building[page].machines = building[page].machines.filter(
          ([name]) => name !== id,
        );
        p.room = null;
        delete campus.positions[id];
        break;
      case "print-power":
        powerById[id] = !powerById[id];
        break;
      case "print-jam":
        p.jam = !p.jam;
        break;
      case "print-paper":
        p.paper = { sheets: 250, at: pages };
        break;
      case "print-empty":
        p.paper = { sheets: 0, at: pages };
        break;
      case "print-toner":
        p.toner = { pages: 1500, at: pages };
        break;
    }
  }
  moving = "";
  render();
}
function printRoom(view) {
  const box = section(view, "Network printers");
  for (const id of printerIds) {
    const p = printers[id];
    const title = line(
      box,
      id + " · " + (id === "PRN-01" ? "Office Mono 400" : "Office Color 700"),
    );
    title.id = id;
    if (!p.room) {
      box.append(btn("Place " + id, "print-place", id));
      continue;
    }
    if (p.room !== page) {
      box.append(btn("Visit " + id + " in " + rooms[p.room], "go", p.room));
      continue;
    }
    const status = PrempehDesktop.printer(id, network());
    const remaining = (s, n) =>
      Math.max(0, n - Math.max(0, status.pages - s.at));
    line(
      box,
      status.message +
        " · " +
        status.pages +
        " pages printed · " +
        remaining(p.paper, p.paper.sheets) +
        " sheets · " +
        remaining(p.toner, p.toner.pages) +
        " toner pages left",
    );
    for (const [action, label] of [
      ["power", powerById[id] ? "Turn off" : "Turn on"],
      ["jam", p.jam ? "Clear jam" : "Simulate jam"],
      ["empty", "Empty tray"],
      ["paper", "Load paper"],
      ["toner", "Replace toner"],
      ["refresh", "Check status"],
      ["store", "Store"],
    ])
      box.append(btn(label + " " + id, "print-" + action, id));
  }
}
