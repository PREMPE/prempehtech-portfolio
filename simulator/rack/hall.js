"use strict";
// The room faces -Z. Its rear doorway opens onto a four metre wide corridor.
function buildHall({
  box,
  sign,
  control,
  bar,
  canvas,
  camera,
  draw,
  look,
  readout,
}) {
  const upper = ["finance", "sales"].includes(page);
  const rows = upper
    ? [["finance", "sales"], []]
    : [
        ["office", "room", "noc"],
        ["hr", "lobby", "support"],
      ];
  const side = rows[0].includes(page) ? 0 : 1;
  const here = rows[side].indexOf(page);
  const left = -12 * here - 6,
    right = left + 12 * rows[0].length,
    mid = (left + right) / 2;
  const width = right - left;
  const accent = upper ? 0xd59f5c : 0x298592;
  const doors = [];
  const label = (text, x, y, z, w, angle, id) => {
    const panel = sign(text, x, y, z, w, id);
    panel.rotation.y = angle;
    return panel;
  };
  box(mid, -0.06, 7, width, 0.12, 4, 0x778590);
  box(mid, 3.45, 7, width, 0.1, 4, 0xc7d1d7).castShadow = false;
  for (const x of [left, right]) box(x, 1.7, 7, 0.12, 3.4, 4, 0x304858);
  for (let x = left; x < right; x += 2) {
    box(x, 0.002, 7, 0.012, 0.004, 4, 0x3f515d);
    box(x + 1, 3.37, 7, 1.4, 0.04, 0.44, 0xffffff).castShadow = false;
  }
  for (const far of [0, 1]) {
    const z = far ? 9 : 5,
      d = far ? -1 : 1;
    box(mid, 0.005, z + d * 0.52, width, 0.01, 0.09, accent);
    for (let i = 0; i < rows[0].length; i++) {
      const x = left + 6 + 12 * i,
        id = rows[side ^ far][i];
      const open = id === page;
      const angle = far ? 0 : Math.PI;
      for (const s of [-1, 1]) {
        box(x + s * 3.5, 1.7, z, 5, 3.4, 0.1, 0xd4dce0);
        box(x + s * 3.5, 0.09, z + d * 0.06, 5, 0.18, 0.04, 0x2e414c);
        box(x + s * 3.5, 1.1, z + d * 0.06, 5, 0.12, 0.04, accent);
      }
      box(x, 2.96, z, 2, 0.88, 0.1, 0x253f50);
      if (!id) {
        box(x, 1.26, z, 2, 2.52, 0.1, 0x526577);
        continue;
      }
      doors.push({ x, z, id });
      for (const s of [-1, 1]) box(x + s, 1.27, z, 0.095, 2.54, 0.2, 0x213846);
      if (!open) {
        const target = "door/" + id;
        box(x, 1.26, z, 1.95, 2.52, 0.09, 0x865b40, target);
        box(x, 1.63, z + d * 0.06, 1.58, 1.02, 0.04, 0x45677c, target);
        box(x + 0.74, 1.05, z + d * 0.1, 0.24, 0.05, 0.1, 0xc6d8db, target);
        label(rooms[id], x, 1.62, z + d * 0.1, 1.55, angle, target);
      }
      label(rooms[id], x, 2.91, z + d * 0.08, 1.92, angle, "door/" + id);
      label(
        (upper ? "2" : "1") + "0" + (i * 2 + far + 1),
        x + 1.55,
        1.63,
        z + d * 0.08,
        0.86,
        angle,
      );
    }
  }
  label("CORRIDOR", 0, 2.95, 4.91, 1.84, Math.PI);
  const lift = upper ? "room" : "finance";
  const liftLabel = upper ? "Lift to Floor 01" : "Lift to Floor 02";
  for (const s of [-1, 1])
    box(
      right - 0.09,
      1.23,
      7 + s * 0.56,
      0.1,
      2.46,
      1.09,
      0x83959d,
      "door/" + lift,
    );
  label(liftLabel, right - 0.16, 1.69, 7, 2.1, -Math.PI / 2, "door/" + lift);
  label(
    "Toronto  /  " + (upper ? "02" : "01"),
    left + 0.08,
    1.6,
    7,
    2.9,
    Math.PI / 2,
  );
  function enter(id) {
    if (id === page) {
      camera.position.set(0, 1.62, 4.35);
      look(0);
      draw();
      canvas.focus();
      return;
    }
    walkPose = { room: id, x: 0, z: 4.35, yaw: 0, pitch: -0.16 };
    dispatchAction("go", id);
    document.querySelector(".walk canvas")?.focus();
  }
  const controls = document.createElement("div");
  controls.className = "bar";
  bar.after(controls);
  function update() {
    const p = camera.position;
    controls.replaceChildren();
    if (p.z < 5) return;
    const near = doors.filter((o) => Math.abs(p.x - o.x) < 1.65);
    readout.textContent =
      "Toronto • Floor " +
      (upper ? "02" : "01") +
      " · " +
      (near.map((o) => rooms[o.id]).join(" / ") || "Walk to a numbered door");
    for (const door of near)
      control(controls, "Enter " + rooms[door.id], () => enter(door.id));
    if (p.x > right - 2) control(controls, liftLabel, () => enter(lift));
  }
  control(bar, "Corridor", () => {
    camera.position.set(0, 1.62, 7);
    look(here === rows[0].length - 1 ? Math.PI / 2 : -Math.PI / 2);
    update();
    draw();
    canvas.focus();
  });
  function move(x, z) {
    const p = camera.position;
    if (z < 4.6 && p.z < 4.6) return false;
    if (p.z >= 5) {
      if (x > right - 0.38 && Math.abs(z - 7) < 1.1) {
        enter(lift);
        return true;
      }
      for (const door of doors)
        if (Math.abs(x - door.x) < 0.9 && Math.abs(z - door.z) < 0.36) {
          enter(door.id);
          return true;
        }
    }
    if (
      (Math.abs(x) < 0.85 && z >= 4.3 && z < 5.4) ||
      (z > 5.26 && z < 8.74 && x > left + 0.28 && x < right - 0.28)
    ) {
      p.x = x;
      p.z = z;
      update();
      draw();
    }
    return true;
  }
  return { move, enter, update };
}
