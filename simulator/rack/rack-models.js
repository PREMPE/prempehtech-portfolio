"use strict";

// The rack hit planes stay at the original front datum. The empty bays are
// transparent there so the slide rails and harnesses are visible behind them.
function buildRackModels({
  T,
  world,
  resources,
  box,
  targets,
  blocks,
  shadow,
}) {
  const black = 0x101111,
    steel = roomMetal.graphite,
    trim = roomMetal.rail,
    nickel = roomMetal.nickel;
  const circuits = network(),
    jacks = new Map(),
    ports = new Map();
  const unitY = (u) => 0.2 + (u - 1) * 0.16;
  const materials = new Map();
  function cached(key, make) {
    if (!materials.has(key)) {
      const m = make();
      resources.add(m);
      materials.set(key, m);
    }
    return materials.get(key);
  }
  function label(key, width, height, draw) {
    return cached(key, () => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const g = c.getContext("2d");
      g.textBaseline = "middle";
      const fill = (color, x, y, w, h) => {
        g.fillStyle = color;
        g.fillRect(x, y, w, h);
      };
      const text = (value, x, y, sz, color = "#f5f5ef") => {
        g.font = "bold " + sz + "px sans-serif";
        g.fillStyle = color;
        g.fillText(value, x, y);
      };
      draw(fill, text, g);
      const map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      resources.add(map);
      return new T.MeshStandardMaterial({
        map,
        roughness: 0.54,
        metalness: 0.18,
        emissiveMap: map,
        emissive: 0x666666,
      });
    });
  }
  function panel(x, y, z, w, h, material, id = "rack") {
    const m = box(x, y, z, w, h, 0.003, black, id);
    m.material = material;
    m.castShadow = false;
    return m;
  }
  function led(x, y, z, on, id) {
    const m = box(x, y, z, 0.022, 0.012, 0.009, black, id);
    if (on)
      m.material = cached(
        "live",
        () => new T.MeshBasicMaterial({ color: 0x5cffa0 }),
      );
    m.castShadow = false;
  }
  function cable(points, radius, color, id) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    const geometry = new T.TubeGeometry(
      curve,
      points.length * 4,
      radius,
      6,
      false,
    );
    resources.add(geometry);
    const m = new T.Mesh(
      geometry,
      cached(
        color,
        () => new T.MeshStandardMaterial({ color, roughness: 0.48 }),
      ),
    );
    m.castShadow = m.receiveShadow = true;
    world.add(m);
    if (id) {
      m.userData.id = id;
      targets.push(m);
    }
  }
  // Cable ladders, suspension rods and strain relief at the wall and cabinet.
  function ladder(x) {
    box(x, 2.86, -4.91, 0.69, 0.36, 0.09, steel);
    box(x, 2.86, -4.84, 0.52, 0.2, 0.07, black);
    for (const side of [-1, 1]) {
      box(x + side * 0.259, 2.84, -2.5, 0.035, 0.107, 4.94, trim);
      box(x + side * 0.259, 2.902, -2.5, 0.053, 0.018, 4.94, nickel);
      for (const z of [-4.55, -2.35, -0.48]) {
        box(x + side * 0.3, 3.09, z, 0.014, 0.63, 0.014, nickel);
        box(x + side * 0.3, 3.366, z, 0.08, 0.07, 0.09, steel);
      }
    }
    for (const z of [-4.55, -2.35, -0.48])
      box(x, 2.765, z, 0.68, 0.045, 0.06, steel);
    for (let i = 0; i < 20; i++)
      box(x, 2.795, -4.82 + i * 0.247, 0.52, 0.029, 0.044, trim);
    const colors = [
      0x1c1c1b, 0x2469be, 0xea7924, 0xf8be2c, 0xf0ece4, 0x259453, 0x1c1c1b,
      0x2469be,
    ];
    colors.forEach((color, i) => {
      const px = x + (i - 3.5) * 0.052,
        py = 2.84 + 0.024 * (i % 2),
        pz = 0.095 + 0.05 * (i % 3);
      cable(
        [
          [px, py, -4.85],
          [px, py, -2.9],
          [px, py, -0.6],
          [px, py, -0.16],
          [px, py - 0.045, pz - 0.06],
          [px, 2.65, pz],
          [px, 2.34, pz],
        ],
        0.018,
        color,
      );
    });
    box(x, 2.43, 0.144, 0.52, 0.08, 0.27, steel);
    box(x, 2.47, 0.144, 0.46, 0.02, 0.19, black);
  }
  const rails = label("rails", 64, 1920, (fill, text) => {
    fill("#505150", 0, 0, 64, 1920);
    for (let u = 1; u <= 12; u++) {
      const y = 160 * (12 - u);
      fill("#979894", 0, y, 64, 2);
      fill("#242523", 5, y + 48, 54, 59);
      text(String(u).padStart(2, "0"), 10, y + 80, 38);
      for (const dy of [15, 121]) {
        fill("#a6a7a4", 17, y + dy, 31, 28);
        fill("#080909", 19, y + dy, 26, 24);
      }
    }
  });
  const grille = label("mesh", 512, 1024, (fill) => {
    fill("#404140", 0, 0, 512, 1024);
    for (let row = 0; row < 96; row++)
      for (let col = 0; col < 42; col++)
        fill("#0e0f0f", col * 12 + (row % 2) * 5, row * 10.8, 9, 8);
  });
  const service = label("service", 512, 896, (fill, text) => {
    fill("#242525", 0, 0, 512, 896);
    fill("#484948", 1, 0, 510, 4);
    for (const y of [48, 642])
      for (let n = 0; n < 12; n++) {
        fill("#101111", 46, y + n * 16, 420, 9);
        fill("#555654", 46, y + n * 16 + 9, 420, 2);
      }
    fill("#efefeb", 60, 377, 246, 120);
    fill("#ffbf26", 60, 377, 246, 30);
    text("!   ELECTRICAL HAZARD", 70, 392, 19, "#171715");
    text("ISOLATE BOTH SUPPLIES", 71, 433, 16, "#171715");
    for (let i = 0; i < 53; i++)
      fill("#32332f", 72 + i * 4, 452, (i % 3) + 1, 30);
  });
  function frame(x, index) {
    const title = label("title" + index, 1024, 130, (fill, text) => {
      fill("#1a1b1a", 0, 0, 1024, 130);
      fill(index ? "#edb54a" : "#dbdcd7", 0, 0, 163, 130);
      text("0" + (index + 1), 37, 69, 77, "#151716");
      text(index ? "SWITCH RACK" : "SERVER CABINET", 194, 65, 56);
      text("12U", 912, 65, 38, "#c0c2bc");
    });
    shadow(x, 0, 2.35, 2.2, 0.64);
    box(x, 0.1, 0, 1.24, 0.071, 1.26, black, "rack");
    box(x, 2.32, 0, 1.26, 0.145, 1.3, steel, "rack");
    panel(x, 2.32, 0.659, 1.15, 0.132, title);
    for (const side of [-1, 1]) {
      for (const z of [-0.6, 0.605]) {
        box(x + side * 0.585, 1.184, z, 0.083, 2.2, 0.104, steel, "rack");
        box(x + side * 0.611, 1.18, z, 0.02, 2.2, 0.112, trim, "rack");
        box(x + side * 0.548, 0.04, z, 0.105, 0.078, 0.109, black, "rack");
      }
      panel(x + side * 0.57, 1.08, 0.662, 0.06, 1.92, rails);
      box(x + side * 0.505, 1.1, -0.52, 0.09, 1.94, 0.095, black, "rack");
      if (!index) {
        // Removable steel side panels on the compute cabinet.
        box(x + side * 0.594, 1.18, 0, 0.032, 2.09, 1.08, steel, "rack");
        panel(x + side * 0.615, 1.18, 0, 1.037, 2.01, service).rotation.y =
          (side * Math.PI) / 2;
        box(x + side * 0.627, 1.28, 0.42, 0.03, 0.22, 0.05, black, "rack");
      }
      for (let i = 0; i < 3; i++) {
        const a = x + side * (0.405 - i * 0.036);
        cable(
          [
            [a, 2.28, -0.3],
            [a, 2.1, -0.38],
            [a - side * 0.045, 1.76, -0.38],
            [a, 1.1, -0.46],
            [a, 0.41, -0.43],
            [a, 0.13, -0.44],
          ],
          0.015,
          [0x242422, 0x27864b, 0xe0771d][i],
        );
      }
    }
    if (!index) {
      panel(x, 1.18, -0.604, 1.085, 2.08, grille);
      panel(x, 1.18, -0.61, 1.085, 2.08, grille).rotation.y = Math.PI;
    }
    // The upper service panel is independent of the twelve usable bays.
    box(x, 2.15, 0, 1.11, 0.18, 1.19, black, "rack");
    if (index) {
      const panelArt = label("panel", 1200, 151, (fill, text) => {
        fill("#373937", 0, 0, 1200, 151);
        for (let i = 0; i < 24; i++) {
          const x = 60 + 47 * i;
          fill("#f0efea", x - 21, 20, 43, 35);
          text(String(i + 1).padStart(2, "0"), x - 15, 38, 26, "#181a17");
          fill("#929490", x - 21, 73, 42, 40);
          fill("#0c0d0c", x - 17, 76, 34, 33);
        }
      });
      panel(x, 2.15, 0.65, 1.08, 0.14, panelArt);
      endpoints.forEach((name, i) =>
        jacks.set(hostIds[name] + "/1", [x + (0.047 * i - 0.54) * 0.9, 2.134]),
      );
    } else {
      for (const side of [-1, 1]) {
        box(x + 0.257 * side, 2.15, 0.615, 0.49, 0.156, 0.062, steel, "rack");
        const feed = side < 0 ? "A" : "B";
        const supplied = cabinet.feeds[feed] && cabinetSupply();
        const meter = label("pdu" + feed, 480, 122, (fill, text) => {
          fill("#141615", 0, 0, 480, 122);
          fill("#404240", 0, 0, 199, 122);
          text("PDU " + feed, 17, 62, 48);
          text(
            supplied ? "ONLINE" : "OFF",
            234,
            61,
            46,
            supplied ? "#6ff8ba" : "#babbb7",
          );
        });
        panel(x + 0.257 * side, 2.15, 0.65, 0.44, 0.12, meter);
      }
    }
    ladder(x);
  }
  // A satin highlight and fine horizontal grain on the aluminium fascias.
  function brushedFace(fill, height) {
    for (let y = 0; y < height; y++) {
      const shine = Math.cos((y / height - 0.29) * Math.PI * 1.4);
      const grain = ((y * 37) % 11) - 5;
      const level = Math.round(177 + 22 * shine + grain);
      fill(`rgb(${level}, ${level + 1}, ${level - 1})`, 0, y, 1024, 1);
    }
  }
  function compute(id, x, y, target) {
    const serverPanel = label("server" + id, 1024, 76, (fill, text) => {
      brushedFace(fill, 76);
      text(id, 18, 40, 46, "#111210");
      text(
        Commission.active && id === Commission.host
          ? "WINDOWS SERVER"
          : building.room.machines.find((m) => m[0] === id)[3].toUpperCase(),
        290,
        40,
        34,
        "#272927",
      );
    });
    panel(x, y + 0.11, 0.65, 0.97, 0.07, serverPanel, target);
    // The front status strip mirrors the actual feed and Ethernet link.
    const host = hostIds[id];
    box(x + 0.377, y + 0.11, 0.656, 0.139, 0.042, 0.012, black, target);
    led(x + 0.337, y + 0.11, 0.665, powerById[id], target);
    led(x + 0.377, y + 0.11, 0.665, E.linkUp(circuits, host + "/1"), target);
    led(x + 0.417, y + 0.11, 0.665, liveFeeds(id).length === 2, target);
    // A fitted data lead runs down the rear cable manager to NIC 1.
    box(x + 0.24, y, -0.342, 0.073, 0.052, 0.032, black, target);
    if (runs[host]?.connected) {
      box(x + 0.24, y, -0.373, 0.054, 0.037, 0.052, nickel, target);
      cable(
        [
          [x + 0.24, y, -0.392],
          [x + 0.24, y, -0.479],
          [x + 0.38, y - 0.04, -0.524],
          [x + 0.465, y + 0.09, -0.474],
          [x + 0.465, 2.11, -0.47],
          [x + 0.205, 2.47, -0.34],
          [x + 0.205, 2.81, -0.41],
        ],
        0.012,
        0x235db5,
        target,
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = x - 0.43 + i * 0.12;
      box(a, y - 0.042, 0.651, 0.11, 0.21, 0.044, steel, target);
      panel(a, y - 0.056, 0.678, 0.095, 0.16, grille, target);
      box(a, y - 0.1, 0.698, 0.083, 0.028, 0.043, trim, target);
      led(a, y + 0.035, 0.684, powerById[id] && i < 2, target);
    }
    for (const side of [-1, 1]) {
      const dx = x + side * 0.48;
      box(dx, y, 0.697, 0.025, 0.255, 0.069, nickel, target);
      if (cabinet.units[id][side < 0 ? "A" : "B"]) {
        cable(
          [
            [dx, y, -0.32],
            [dx, y, -0.5],
            [dx, y - 0.052, -0.61],
            [x + 0.535 * side, y - 0.068, -0.64],
            [x + 0.54 * side, y + 0.06, -0.55],
          ],
          0.016,
          side < 0 ? 0x141414 : 0x414140,
          target,
        );
      }
    }
  }
  function access(id, x, y, target) {
    const face = label(id, 1024, 144, (fill, text) => {
      brushedFace(fill, 144);
      fill("#262725", 0, 0, 172, 144);
      text(id.toUpperCase(), 17, 36, 40);
      for (let i = 0; i < 12; i++)
        for (let row = 0; row < 2; row++) {
          const dx = 210 + i * 64,
            dy = 12 + row * 64;
          fill("#585a56", dx, dy, 56, 55);
          fill("#121311", dx + 3, dy + 5, 50, 46);
          for (let j = 0; j < 8; j++)
            fill("#e8a94a", dx + 7 + j * 5.5, dy + 5, 3, 8);
        }
    });
    panel(x, y, 0.65, 1.016, 0.145, face, target);
    led(x - 0.44, y - 0.026, 0.664, state.devices[id].power, target);
    for (let i = 0; i < 24; i++) {
      const a = x - 0.27 + Math.floor(i / 2) * 0.0635,
        b = y + (i % 2 ? -0.032 : 0.032),
        port = id + "/" + (i + 1);
      ports.set(port, [a, b]);
      if (leadAt(port))
        led(a, b + 0.021, 0.66, E.linkUp(circuits, port), target);
    }
    if (id === "sw-01" && edgeLead(5)) {
      led(x - 0.365, y - 0.03, 0.67, circuits.edge.gateway, target);
      box(x - 0.395, y - 0.035, 0.68, 0.037, 0.04, 0.071, 0xeea32b, target);
      cable(
        [
          [x - 0.395, y - 0.035, 0.7],
          [x - 0.395, y - 0.04, 0.807],
          [x - 0.53, y - 0.04, 0.834],
          [x - 0.65, y + 0.04, 0.67],
          [x - 0.65, y + 0.03, 0.1],
          [x - 0.51, y, -0.41],
        ],
        0.015,
        0xeea32b,
        target,
      );
    }
  }
  blocks.push([3, 0, 1.5, 1]);
  for (let index = 0; index < 2; index++) {
    const x = 2.35 + 1.35 * index;
    frame(x, index);
    for (let u = 1; u <= 12; u++) {
      const y = unitY(u);
      const id = index
        ? switches.find((s) => state.devices[s].unit === u)
        : serverIds.find((s) => cabinet.units[s]?.base === u);
      const target = id ? "hardware/" + id : "slot/" + index + "/" + u;
      const tall = id && !index;
      const hit = box(
        x,
        y + (tall ? 0.08 : 0),
        0.711,
        1.076,
        tall ? 0.32 : 0.16,
        0.002,
        black,
        target,
      );
      hit.castShadow = hit.receiveShadow = false;
      hit.material = cached(
        "hit",
        () => new T.MeshBasicMaterial({ visible: false }),
      );
      if (id) {
        box(
          x,
          y + (index ? 0 : 0.08),
          0.14,
          1.06,
          index ? 0.15 : 0.309,
          1.01,
          steel,
          target,
        );
        if (index) access(id, x, y, target);
        else {
          compute(id, x, y + 0.08, target);
          u++;
        }
      } else {
        for (const side of [-1, 1]) {
          box(
            x + side * 0.51,
            y - 0.071,
            0.02,
            0.06,
            0.014,
            1.13,
            trim,
            target,
          );
          box(
            x + side * 0.537,
            y - 0.04,
            0.03,
            0.014,
            0.065,
            1.12,
            steel,
            target,
          );
        }
      }
    }
  }
  // Show only real patch leads. Patch panel IDs follow the saved outlet order.
  for (const { a, b } of state.cables) {
    const start = ports.get(a) || jacks.get(a),
      end = ports.get(b) || jacks.get(b);
    if (!start || !end) continue;
    const trunk = ports.has(a) && ports.has(b),
      tint = trunk ? 0xfbb727 : 0x2689e8;
    const side = start[0] + end[0] < 7.4 ? -1 : 1;
    const edge = 3.7 + side * 0.534;
    for (const [x, y] of [start, end]) {
      box(x, y, 0.677, 0.036, 0.026, 0.058, tint, "rack");
      box(x, y, 0.705, 0.027, 0.023, 0.035, steel, "rack");
    }
    cable(
      [
        [...start, 0.71],
        [...start, 0.809],
        [edge, start[1] - 0.051, 0.837],
        [edge + side * 0.02, (start[1] + end[1]) / 2, 0.79],
        [edge, end[1] + 0.025, 0.813],
        [...end, 0.79],
        [...end, 0.71],
      ],
      0.011,
      tint,
      "rack",
    );
  }
}
