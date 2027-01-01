"use strict";
// The room faces -Z. Its rear doorway opens onto a four metre wide corridor.
function buildHall({
  T,
  resources,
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
  const accent = upper ? 0xb66d43 : 0x758464;
  const doors = [];
  const label = (text, x, y, z, w, angle, id) => {
    const panel = sign(text, x, y, z, w, id);
    panel.rotation.y = angle;
    return panel;
  };
  const lift = upper ? "room" : "finance";
  const liftLabel = upper ? "Lift to Floor 01" : "Lift to Floor 02";
  const charcoal = 0x302f2b,
    metal = roomMetal.aluminium,
    trim = 0x514f49;
  const tint = upper ? "#ffcd87" : "#d3e0b9";
  const number = (id) =>
    id === "sales"
      ? "202"
      : id === "finance"
        ? "201"
        : String(101 + rows.flat().indexOf(id));
  // Bake repeatable wall sconces, carpet and ceiling lighting into small maps.
  // The corridor needs no additional light passes or shadow maps.
  function paint(w, h, drawTexture, repeat = 1) {
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    drawTexture(sheet.getContext("2d"), w, h);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    map.wrapS = T.RepeatWrapping;
    map.repeat.x = repeat;
    const material = new T.MeshBasicMaterial({ map });
    resources.add(map);
    resources.add(material);
    return material;
  }
  function face(mesh, material) {
    mesh.material = material;
    mesh.castShadow = false;
    return mesh;
  }
  function pool(g, x, y, w, h, color) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const paint = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    paint.addColorStop(0, color);
    paint.addColorStop(1, "transparent");
    g.fillStyle = paint;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  const floorMat = paint(
    384,
    512,
    (g, w, h) => {
      let seed = 889;
      const pixels = g.createImageData(w, h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          seed = (seed * 16807) % 2147483647;
          const noise = seed / 2147483647 - 0.5;
          const joint = i % 64 === 0 || j % 64 === 0;
          const edge = Math.min(j, h - j);
          const warp = (Math.floor(i / 64) + Math.floor(j / 64)) % 2 ? i : j;
          const base =
            (edge < 51 ? 122 : 86) +
            Math.sin(warp * 2.1) * 4 +
            noise * 20 -
            (joint ? 12 : 0);
          const shade = 0.62 + 0.38 * Math.min(1, Math.sqrt(edge / 66));
          const ix = (w * j + i) * 4;
          pixels.data[ix] = base * shade;
          pixels.data[ix + 1] = (base - 1) * shade;
          pixels.data[ix + 2] = (base - 4) * shade;
          pixels.data[ix + 3] = 255;
        }
      g.putImageData(pixels, 0, 0);
      for (const y of [73, 439]) pool(g, 192, y, 192, 119, "#fff1cd30");
      pool(g, 192, 256, 201, 218, "#fffff92b");
    },
    width / 3,
  );
  const wall = paint(512, 384, (g, w, h) => {
    const color = g.createLinearGradient(0, 0, 0, h);
    for (const [y, c] of [
      [0, "#86847e"],
      [0.13, "#d5d3ca"],
      [0.7, "#dfdcd3"],
      [0.95, "#c5c1b9"],
      [1, "#817e77"],
    ])
      color.addColorStop(y, c);
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    pool(g, 248, 68, 245, 338, "#fff4d1bb");
    pool(g, 248, 52, 102, 245, "#fff8de88");
    for (const x of [128, 256, 384]) {
      g.fillStyle = "#202a360f";
      g.fillRect(x, 0, 2, h);
      g.fillStyle = "#ffffff21";
      g.fillRect(x + 2, 0, 1, h);
    }
  });
  const ceiling = paint(
    384,
    512,
    (g, w, h) => {
      g.fillStyle = "#b6b4ac";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 96)
        for (let j = 0; j < h; j += 128) {
          g.fillStyle = "#dcdad4";
          g.fillRect(i + 2, j + 2, 92, 124);
        }
      for (const y of [94, 418]) pool(g, 192, y, 225, 111, "#fffedae6");
    },
    width / 3,
  );
  const art = [
    ["#444b3d", "#868d72", "#d6a868"],
    ["#393531", "#976048", "#e2bb87"],
  ].map((colors) =>
    paint(320, 432, (g, w, h) => {
      g.fillStyle = "#efece4";
      g.fillRect(0, 0, w, h);
      g.fillStyle = colors[2];
      g.beginPath();
      g.arc(195, 150, 90, 0, 2 * Math.PI);
      g.fill();
      for (let i = 1; i >= 0; i--) {
        g.fillStyle = colors[i];
        g.beginPath();
        g.moveTo(22, h - 26);
        g.lineTo(22, 296 - i * 110);
        g.bezierCurveTo(
          117,
          127 + i * 44,
          208,
          379 - i * 113,
          298,
          197 + i * 75,
        );
        g.lineTo(298, h - 26);
        g.fill();
      }
      g.strokeStyle = "#ffffff66";
      for (let i = 0; i < 12; i++) {
        g.beginPath();
        g.moveTo(36, 75 + 8 * i);
        g.bezierCurveTo(146, 105 + 8 * i, 129, 343 + 5 * i, 288, 287 + 7 * i);
        g.stroke();
      }
    }),
  );
  const pane = paint(256, 384, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, w, h);
    sky.addColorStop(0, "#777b73");
    sky.addColorStop(0.42, "#404541");
    sky.addColorStop(1, "#b8b8ad");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = "#f4f3e37a";
      g.fillRect(0, 139 + 14 * i, w, 9);
    }
    g.fillStyle = "#ffffff29";
    g.beginPath();
    g.moveTo(0, 12);
    g.lineTo(218, 0);
    g.lineTo(0, 189);
    g.fill();
  });
  face(box(mid, -0.06, 7, width, 0.12, 4, charcoal), floorMat);
  face(box(mid, 3.45, 7, width, 0.1, 4, charcoal), ceiling);
  for (let x = left + 1.5; x < right; x += 3) {
    for (const s of [-1, 1]) {
      box(x, 3.371, 7 + s * 1.17, 2.8, 0.04, 0.13, trim).castShadow = false;
      box(x, 3.342, 7 + s * 1.17, 2.75, 0.02, 0.083, 0xffffff).castShadow =
        false;
      box(x, 3.358, 7 + s * 1.82, 0.19, 0.05, 0.17, trim).castShadow = false;
      box(x, 3.324, 7 + s * 1.82, 0.145, 0.02, 0.126, 0xffe5ad).castShadow =
        false;
    }
  }
  for (const far of [0, 1]) {
    const z = far ? 9 : 5,
      d = far ? -1 : 1,
      angle = far ? 0 : Math.PI;
    const board = (x, y, offset, w, h, depth, color, target) =>
      box(x, y, z + d * offset, w, h, depth, color, target);
    board(mid, 0.003, 0.47, width, 0.006, 0.056, accent);
    board(mid, 0.003, 0.56, width, 0.006, 0.018, metal);
    board(mid, 3.254, 0.091, width, 0.254, 0.185, trim);
    board(mid, 3.15, 0.188, width, 0.03, 0.011, 0xffe5ad).castShadow = false;
    for (let i = 0; i < rows[0].length; i++) {
      const x = left + 6 + 12 * i,
        id = rows[side ^ far][i];
      const open = id === page;
      for (const s of [-1, 1]) {
        const axis = x + s * 3.5;
        face(board(axis, 1.7, 0, 5, 3.4, 0.1, charcoal), wall);
        board(axis, 0.094, 0.073, 5, 0.188, 0.046, charcoal);
        board(axis, 0.191, 0.076, 5, 0.018, 0.051, metal);
        board(x + s * 1.52, 1.65, 0.069, 0.88, 3.3, 0.053, 0x865b40);
        for (let n = 0; n < 6; n++)
          board(
            x + s * (1.12 + n * 0.153),
            1.65,
            0.106,
            0.022,
            3.3,
            0.026,
            charcoal,
          );
        board(x + s * 1.971, 1.65, 0.072, 0.033, 3.3, 0.036, metal);
        board(axis, 1.71, 0.092, 1.12, 1.505, 0.068, charcoal);
        face(
          board(axis, 1.71, 0.133, 1.06, 1.447, 0.027, charcoal),
          art[(i + far + (s > 0 ? 1 : 0)) % 2],
        );
        board(axis, 2.52, 0.114, 0.86, 0.038, 0.11, trim);
        board(axis, 2.495, 0.156, 0.813, 0.014, 0.029, 0xffe5ad);
      }
      board(x, 2.96, 0, 2, 0.88, 0.1, charcoal);
      if (!id) {
        board(x, 1.26, 0, 2, 2.52, 0.1, trim);
        for (let j = 0; j < 15; j++)
          board(x - 0.93 + j * 0.133, 1.57, 0.08, 0.095, 3.14, 0.088, 0x865b40);
        continue;
      }
      doors.push({ x, z, id });
      const target = "door/" + id;
      for (const s of [-1, 1]) {
        board(x + s, 1.27, 0, 0.118, 2.54, 0.229, charcoal, target);
        board(x + s * 0.959, 1.27, 0.12, 0.019, 2.54, 0.012, metal, target);
      }
      board(x, 2.528, 0.032, 2.13, 0.109, 0.19, charcoal, target);
      board(x, 0.008, 0, 1.97, 0.016, 0.273, metal, target);
      if (!open) {
        for (const s of [-1, 1]) {
          const center = x + s * 0.47;
          board(center, 1.25, 0, 0.937, 2.46, 0.102, 0x865b40, target);
          board(center, 1.573, 0.057, 0.714, 1.435, 0.024, charcoal, target);
          face(
            board(center, 1.573, 0.077, 0.645, 1.369, 0.024, charcoal, target),
            pane,
          );
          board(center, 0.206, 0.066, 0.878, 0.24, 0.027, metal, target);
          board(x + s * 0.124, 1.158, 0.17, 0.035, 0.405, 0.047, metal, target);
          for (const y of [1.01, 1.31])
            board(x + s * 0.124, y, 0.11, 0.035, 0.032, 0.119, metal, target);
        }
      }
      const px = x + d * 1.509;
      board(px, 1.598, 0.149, 0.73, 0.41, 0.069, charcoal, target);
      label(number(id), px, 1.598, z + d * 0.19, 0.642, angle, target);
      board(px, 1.049, 0.164, 0.155, 0.236, 0.078, charcoal, target);
      board(px, 1.123, 0.206, 0.095, 0.012, 0.01, 0x38dfaf, target);
      label(rooms[id], x, 2.849, z + d * 0.088, 1.903, angle, target);
    }
  }
  label("CORRIDOR", 0, 2.95, 4.91, 1.84, Math.PI);
  for (const x of [left, right]) box(x, 1.7, 7, 0.12, 3.4, 4, charcoal);
  const elevator = "door/" + lift;
  for (const s of [-1, 1]) {
    box(right - 0.106, 1.23, 7 + s * 0.542, 0.1, 2.46, 1.068, metal, elevator);
    box(
      right - 0.174,
      1.245,
      7 + s * 1.123,
      0.173,
      2.49,
      0.111,
      trim,
      elevator,
    );
    box(
      right - 0.179,
      1.228,
      7 + s * 0.537,
      0.07,
      2.445,
      0.958,
      0xb6b7b2,
      elevator,
    );
    box(
      right - 0.208,
      1.242,
      7 + s * 1.17,
      0.024,
      2.48,
      0.027,
      0xffe5ad,
      elevator,
    );
    box(
      right - 0.107,
      1.545,
      7 + s * 1.562,
      0.081,
      3.09,
      0.66,
      0x865b40,
      elevator,
    );
    box(left + 0.112, 1.545, 7 + s * 1.562, 0.081, 3.09, 0.66, 0x865b40);
  }
  box(right - 0.164, 2.46, 7, 0.173, 0.148, 2.35, trim, elevator);
  box(right - 0.17, 1.323, 8.517, 0.117, 0.54, 0.259, charcoal, elevator);
  box(right - 0.232, 1.323, 8.517, 0.015, 0.109, 0.109, 0x38dfaf, elevator);
  label(liftLabel, right - 0.213, 2.824, 7, 2.223, -Math.PI / 2, elevator);
  label(
    "Toronto  /  " + (upper ? "02" : "01"),
    left + 0.08,
    1.6,
    7,
    2.5,
    Math.PI / 2,
  );
  // Two-sided overhead wayfinding remains legible while walking in either direction.
  for (let i = 0; i < rows[0].length; i++) {
    const x = left + 9.8 + 12 * i;
    box(x, 2.77, 7, 0.119, 0.52, 2.42, charcoal);
    for (const s of [-1, 1]) {
      box(x, 3.211, 7 + s * 0.857, 0.035, 0.421, 0.035, trim);
      const next = s < 0 ? i + 1 : i;
      const names = [rows[side][next], rows[1 - side][next]].filter(Boolean);
      if (s > 0) names.reverse();
      const destination = s < 0 ? "Lift  ↑" : "Lift  ↓";
      const title =
        names.map((key) => number(key) + " " + rooms[key]).join("   /   ") ||
        liftLabel;
      const sheet = paint(768, 148, (g, w, h) => {
        g.fillStyle = "#292b27";
        g.fillRect(0, 0, w, h);
        g.fillStyle = upper ? "#b66d43" : "#758464";
        g.fillRect(0, 0, 18, h);
        g.fillStyle = tint;
        g.font = "bold 31px sans-serif";
        g.fillText("TORONTO    /    " + (upper ? "02" : "01"), 44, 51);
        g.textAlign = "right";
        g.fillText(destination, w - 34, 51);
        g.textAlign = "left";
        g.fillStyle = "#ffffff";
        g.font = "bold 38px sans-serif";
        g.fillText(title, 44, 113, w - 78);
      });
      const plate = box(x + s * 0.067, 2.77, 7, 2.36, 0.455, 0.012, charcoal);
      plate.rotation.y = (s * Math.PI) / 2;
      face(plate, sheet);
    }
  }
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
