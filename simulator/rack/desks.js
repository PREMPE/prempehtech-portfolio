"use strict";

// Model each workstation in metres. Batch all fixed parts by finish so the keys,
// vents and caster wheels cost only a few draw calls per selectable machine.
function buildDesk({
  T,
  world,
  resources,
  box,
  targets,
  blocks,
  shadow,
  id,
  x,
  z,
  printer,
}) {
  const groups = new Map();
  const metal = "metal",
    matt = "matt",
    led = "led";
  const cream = 0xe7e7e1,
    silver = 0xbdbfbe,
    black = 0x171818,
    ink = 0x30302e,
    rubber = 0x0d0e0e;
  const powered = powerById[id] !== false;
  const executive = page === "office",
    reception = page === "lobby",
    technical = page === "noc" || page === "support" || page === "room";
  const accent =
    {
      office: 0x995234,
      hr: 0x68735a,
      lobby: 0x405c4b,
      sales: 0x85543d,
      finance: 0x654e4d,
    }[page] || 0x3a3b39;
  const frame = executive ? 0x443931 : technical ? ink : 0x999994;
  const vec = (a, b, c) => new T.Vector3(a, b, c);
  const identity = new T.Matrix4();
  let local = identity;
  function mesh(geometry, material) {
    const m = new T.Mesh(geometry, material);
    resources.add(geometry);
    resources.add(material);
    m.position.set(x, 0, z);
    m.userData.id = id;
    m.castShadow = m.receiveShadow = !material.isMeshBasicMaterial;
    world.add(m);
    targets.push(m);
    return m;
  }
  function add(geo, color, style = matt) {
    if (!groups.has(style))
      groups.set(style, { xyz: [], normals: [], colors: [], faces: [] });
    const g = groups.get(style);
    if (local !== identity) geo.applyMatrix4(local);
    const start = g.xyz.length / 3,
      { position, normal } = geo.attributes;
    const c = new T.Color(color);
    for (let i = 0; i < position.count; i++) {
      g.xyz.push(position.getX(i), position.getY(i), position.getZ(i));
      g.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      g.colors.push(c.r, c.g, c.b);
    }
    for (const i of geo.index.array) g.faces.push(start + i);
    geo.dispose();
  }
  function finish() {
    for (const [style, g] of groups) {
      const geo = new T.BufferGeometry();
      for (const [name, data] of [
        ["position", g.xyz],
        ["normal", g.normals],
        ["color", g.colors],
      ])
        geo.setAttribute(name, new T.Float32BufferAttribute(data, 3));
      geo.setIndex(g.faces);
      const material =
        style === led
          ? new T.MeshBasicMaterial({ vertexColors: true })
          : new T.MeshStandardMaterial({
              vertexColors: true,
              metalness: style === metal ? 0.55 : 0.04,
              roughness: style === metal ? 0.28 : 0.72,
            });
      mesh(geo, material);
    }
  }
  function block(a, b, c, w, h, d, color, style = matt) {
    add(new T.BoxGeometry(w, h, d).translate(a, b, c), color, style);
  }
  // A subdivided cuboid projected onto a fillet, including rounded corner normals.
  function soft(a, b, c, w, h, d, r, color, style = matt) {
    const geo = new T.BoxGeometry(1, 1, 1, 5, 5, 5),
      p = geo.attributes.position,
      n = geo.attributes.normal;
    const v = vec(),
      edge = vec();
    r = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      edge.set(
        Math.sign(v.x) * (w * 0.5 - r),
        Math.sign(v.y) * (h * 0.5 - r),
        Math.sign(v.z) * (d * 0.5 - r),
      );
      for (const axis of ["x", "y", "z"])
        v[axis] = Math.sign(v[axis]) * Math.max(0, Math.abs(v[axis]) - 0.11);
      v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(r).add(edge);
      p.setXYZ(i, v.x + a, v.y + b, v.z + c);
    }
    add(geo, color, style);
  }
  function rod(from, to, r, color, style = matt, top = r) {
    const a = vec(...from),
      b = vec(...to),
      dir = b.clone().sub(a);
    const geometry = new T.CylinderGeometry(top, r, dir.length(), 12);
    geometry.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), dir.normalize()),
    );
    add(geometry.translate(...a.lerp(b, 0.5).toArray()), color, style);
  }
  function curve(path, r, color, style = matt) {
    const spline = new T.CatmullRomCurve3(path.map((v) => vec(...v)));
    add(new T.TubeGeometry(spline, path.length * 3, r, 7, false), color, style);
  }
  function canvasPanel(cx, cy, cz, w, h, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = Math.round((768 * h) / w);
    const context = canvas.getContext("2d");
    paint(context, canvas.width, canvas.height);
    const tex = new T.CanvasTexture(canvas);
    resources.add(tex);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 2;
    mesh(
      new T.PlaneGeometry(w, h).translate(cx, cy, cz),
      new T.MeshBasicMaterial({ map: tex }),
    );
  }

  function consoleDisplay(cx, cy, cz, w, h) {
    if (!powered) return;
    const linked = E.linkUp(network(), hostIds[id] + "/1");
    canvasPanel(cx, cy, cz, w, h, (g, W, H) => {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#131d21");
      bg.addColorStop(0.52, "#29464e");
      bg.addColorStop(1, "#456156");
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) {
        const a = i / 25;
        g.strokeStyle = "rgba(189,228,203," + (0.12 + 0.27 * a) + ")";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(W * 0.33, H);
        g.bezierCurveTo(
          W * (0.78 - a * 0.16),
          H * (0.71 - a * 0.2),
          W * 0.43,
          H * (0.54 + a * 0.17),
          W,
          H * (0.19 - a * 0.31),
        );
        g.stroke();
      }
      g.fillStyle = "#effbff";
      g.font = "bold 69px system-ui";
      g.fillText(id, 40, 110);
      g.font = "30px system-ui";
      g.fillText(rooms[page], 42, 162);
      g.fillStyle = "#101514cf";
      g.fillRect(0, H - 84, W, 84);
      g.fillStyle = "white";
      g.font = "600 27px system-ui";
      g.fillText("Select to sign in", 42, H - 32);
      g.fillStyle = linked ? "#8dfbbd" : "#ffc685";
      g.textAlign = "right";
      g.fillText(linked ? "LINK UP" : "OFFLINE", W - 44, H - 32);
    });
  }
  function chair() {
    // Pull the chair out and turn it slightly so the monitor remains accessible.
    const side = id.endsWith("02") ? 1 : -1;
    local = new T.Matrix4()
      .makeRotationY(0.34 * side)
      .setPosition(side * 0.365, 0, 0.83);
    for (let i = 0; i < 5; i++) {
      const t = (i * Math.PI * 2) / 5,
        a = 0.31 * Math.cos(t),
        b = 0.31 * Math.sin(t);
      rod([0, 0.14, 0], [a, 0.081, b], 0.028, silver, metal, 0.018);
      rod([a, 0.043, b], [a, 0.09, b], 0.019, black);
      for (const offset of [-0.017, 0.017])
        rod(
          [a + offset - 0.008, 0.035, b],
          [a + offset + 0.008, 0.035, b],
          0.035,
          rubber,
        );
    }
    rod([0, 0.1, 0], [0, 0.31, 0], 0.045, black);
    rod([0, 0.29, 0], [0, 0.43, 0], 0.028, silver, metal);
    soft(0, 0.42, 0, 0.38, 0.06, 0.36, 0.026, black);
    soft(0, 0.482, 0, 0.52, 0.112, 0.495, 0.051, accent);
    rod([0.09, 0.4, 0], [0.273, 0.377, 0], 0.011, black);
    rod([0.232, 0.383, 0], [0.295, 0.37, 0], 0.021, rubber);
    for (const s of [-1, 1]) {
      curve(
        [
          [s * 0.14, 0.411, 0.03],
          [s * 0.263, 0.438, 0.025],
          [s * 0.281, 0.556, 0.025],
          [s * 0.281, 0.67, 0.025],
        ],
        0.018,
        ink,
      );
      soft(s * 0.283, 0.69, -0.012, 0.073, 0.047, 0.306, 0.023, black);
      curve(
        [
          [s * 0.138, 0.416, 0.078],
          [s * 0.125, 0.445, 0.247],
          [s * 0.173, 0.617, 0.264],
          [s * 0.214, 0.81, 0.252],
          [s * 0.19, 1.007, 0.311],
        ],
        0.018,
        black,
      );
    }
    // A flexible concave upholstered shell with rolled edges and lumbar piping.
    const yTop = executive ? 1.18 : 1.064;
    const shell = new T.BoxGeometry(1, 1, 1, 12, 14, 1),
      p = shell.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = 2 * p.getX(i),
        v = 0.5 + p.getY(i);
      const half =
        0.235 + 0.027 * Math.sin(v * Math.PI) - 0.042 * Math.pow(v, 6);
      p.setXYZ(
        i,
        half * u,
        0.516 + v * (yTop - 0.516) - 0.026 * u * u * Math.pow(v, 7),
        0.264 +
          0.1 * v * v -
          0.051 * u * u -
          0.033 * Math.sin(1.2 * Math.PI * v) +
          0.058 * p.getZ(i),
      );
    }
    shell.computeVertexNormals();
    add(shell, accent);
    for (const s of [-1, 1])
      curve(
        [
          [0, 0.408, 0.2],
          [s * 0.063, 0.475, 0.316],
          [s * 0.17, 0.684, 0.278],
          [s * 0.199, 0.81, 0.264],
        ],
        0.016,
        ink,
      );
    soft(0, 0.731, 0.286, 0.418, 0.062, 0.03, 0.014, black);
    for (let i = 0; i < 3; i++)
      rod(
        [-0.04, 0.72 + i * 0.012, 0.305],
        [0.04, 0.72 + i * 0.012, 0.305],
        0.002,
        silver,
        metal,
      );
    if (executive) {
      rod([0, 1.04, 0.374], [0, 1.234, 0.4], 0.016, black);
      soft(0, 1.25, 0.35, 0.362, 0.145, 0.105, 0.049, accent);
    }
    local = identity;
  }
  function table() {
    const pale = reception || page === "hr" || printer;
    // Hold the working surface at 800 mm, the common elevation of all peripherals.
    const top = box(
      x,
      0.774,
      z,
      1.78,
      0.052,
      0.88,
      pale ? cream : technical ? 0x575955 : 0xb38a61,
      id,
    );
    top.receiveShadow = true;
    block(0, 0.741, 0, 1.746, 0.018, 0.84, technical ? accent : ink);
    block(0, 0.703, -0.186, 1.52, 0.078, 0.084, frame);
    for (const s of [-1, 1]) {
      soft(s * 0.773, 0.051, 0, 0.093, 0.045, 0.773, 0.019, ink);
      for (const dz of [-0.31, 0.31]) {
        rod([s * 0.773, 0.008, dz], [s * 0.773, 0.032, dz], 0.038, black);
        shadow(x + s * 0.773, z + dz, 0.34, 0.25, 0.47);
      }
      block(s * 0.773, 0.275, 0, 0.082, 0.44, 0.121, frame, metal);
      block(s * 0.773, 0.587, 0, 0.068, 0.289, 0.099, silver, metal);
      block(s * 0.773, 0.713, 0, 0.088, 0.051, 0.705, frame);
    }
    if (!technical || printer) {
      const s = printer ? 1 : -1;
      soft(
        s * 0.516,
        0.361,
        0.009,
        0.416,
        0.63,
        0.697,
        0.015,
        pale ? cream : ink,
      );
      for (let i = 0; i < 3; i++) {
        const h = i === 0 ? 0.295 : 0.138,
          y = i === 0 ? 0.218 : 0.304 + 0.157 * i;
        block(s * 0.516, y, 0.364, 0.393, h, 0.023, pale ? 0xd8d6d1 : 0x4c4d49);
        block(
          s * 0.516,
          y + h * 0.26,
          0.386,
          0.148,
          0.013,
          0.023,
          silver,
          metal,
        );
      }
      for (const front of [-1, 1])
        block(s * 0.516, 0.039, front * 0.27, 0.342, 0.074, 0.053, black);
    }
    // Rear cable gutter and a desk grommet.
    block(0.224, 0.644, -0.311, 0.866, 0.074, 0.122, ink);
    rod([0.48, 0.799, -0.33], [0.48, 0.806, -0.33], 0.043, black);
    shadow(x, z, 2.56, 1.52, 0.38);
  }
  function keyboard(cx, cz, w) {
    const step = w / 20;
    block(cx, 0.815, cz, w + 0.015, 0.021, 0.175, black);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 20; j++) {
        if (i === 5 && j > 3 && j < 11) continue;
        if (j === 15 || (i === 0 && [1, 6, 11].includes(j))) continue;
        const space = i === 5 && j === 3;
        block(
          cx + step * (j - 9.5 + (space ? 3.5 : 0)),
          0.831,
          cz + (i - 2.5) * 0.027,
          step * (space ? 7.88 : 0.89),
          0.013,
          0.0228,
          j === 19 ? accent : 0x525450,
        );
      }
  }
  function computer() {
    const laptop = id === "TECH-02",
      kiosk = id === "KIOSK";
    const w = laptop ? 0.523 : kiosk ? 0.53 : 0.841,
      h = w * 0.5625;
    const cy = laptop ? 1.002 : 1.287,
      dz = laptop ? 0.026 : -0.136;
    if (!laptop) {
      soft(0, 0.816, -0.113, 0.372, 0.032, 0.246, 0.015, black);
      block(0, 1.046, -0.226, 0.081, 0.45, 0.059, ink);
      block(0, 1.026, -0.194, 0.041, 0.341, 0.007, silver, metal);
    }
    soft(0, cy, dz, w + 0.04, h + 0.057, 0.049, 0.017, ink);
    block(0, cy + 0.005, dz + 0.024, w + 0.014, h + 0.013, 0.006, rubber);
    consoleDisplay(0, cy + 0.005, dz + 0.028, w, h);
    block(
      w * 0.45,
      cy - h * 0.5 - 0.014,
      dz + 0.025,
      0.018,
      0.004,
      0.003,
      powered ? 0x79ffd8 : 0x464851,
      led,
    );
    if (!kiosk) {
      if (laptop)
        soft(0, 0.813, 0.132, 0.554, 0.025, 0.26, 0.01, silver, metal);
      else block(0.059, 0.802, 0.222, 0.93, 0.004, 0.347, 0x333532);
      keyboard(0, laptop ? 0.144 : 0.211, laptop ? 0.477 : 0.51);
      const mouse = new T.SphereGeometry(0.044, 12, 9)
        .scale(1, 0.71, 1.56)
        .translate(0.39, 0.825, 0.226);
      add(mouse, ink);
      rod([0.39, 0.851, 0.184], [0.39, 0.853, 0.213], 0.005, silver);
      curve(
        [
          [0.39, 0.825, 0.17],
          [0.42, 0.809, 0.079],
          [0.495, 0.811, -0.024],
          [0.48, 0.81, -0.33],
        ],
        0.004,
        rubber,
      );
      curve(
        [
          [0, 0.811, 0.128],
          [-0.058, 0.81, 0.043],
          [0.222, 0.807, 0.021],
          [0.446, 0.808, -0.138],
          [0.48, 0.81, -0.33],
        ],
        0.004,
        rubber,
      );
    }
    if (!laptop) {
      // Intake grille, illuminated power ring, removable drives and rear network jack.
      const tx = 0.68;
      for (const a of [-0.067, 0.067])
        block(tx + a, 0.811, -0.056, 0.024, 0.022, 0.367, black);
      soft(tx, 1.057, -0.06, 0.217, 0.452, 0.436, 0.016, ink);
      block(tx, 1.055, 0.162, 0.198, 0.433, 0.012, black);
      for (let i = 0; i < 24; i++)
        block(tx, 0.872 + i * 0.01, 0.17, 0.159, 0.004, 0.006, 0x373937);
      for (let i = 0; i < 2; i++)
        block(
          tx - 0.043 + i * 0.046,
          1.152,
          0.171,
          0.031,
          0.015,
          0.005,
          0x737571,
        );
      rod(
        [tx + 0.061, 1.153, 0.17],
        [tx + 0.061, 1.153, 0.175],
        0.016,
        powered ? 0x74d6ff : black,
        led,
      );
      block(tx, 1.22, 0.171, 0.164, 0.039, 0.009, ink);
      block(tx, 1.219, 0.176, 0.119, 0.005, 0.005, rubber);
      block(0.65, 0.87, -0.28, 0.04, 0.035, 0.022, black);
      curve(
        [
          [0.66, 1.16, -0.278],
          [0.485, 1.067, -0.349],
          [0.348, 0.835, -0.345],
          [0.055, 0.841, -0.287],
          [0.018, 1.182, -0.254],
        ],
        0.008,
        rubber,
      );
    }
    curve(
      [
        [laptop ? 0.25 : 0.749, 0.899, laptop ? 0.023 : -0.275],
        [0.53, 0.815, -0.347],
        [0.48, 0.738, -0.33],
        [0.401, 0.655, -0.335],
      ],
      0.008,
      black,
    );
    const range = technical ? 0x926144 : accent;
    for (let i = 0; i < 3; i++)
      block(
        -0.631,
        0.813 + i * 0.025,
        0.095,
        0.28,
        0.023,
        0.366,
        [range, cream, 0x575955][i],
      );
    block(-0.641, 0.878, 0.095, 0.231, 0.006, 0.331, cream);
    for (let i = 0; i < 7; i++)
      block(-0.649, 0.882, -0.024 + i * 0.015, 0.17, 0.001, 0.002, 0x818580);
    rod([-0.741, 0.891, -0.01], [-0.531, 0.891, 0.053], 0.006, ink);
    rod(
      [-0.668, 0.8, -0.255],
      [-0.668, 0.932, -0.255],
      0.068,
      cream,
      matt,
      0.075,
    );
    rod([-0.668, 0.931, -0.255], [-0.668, 0.933, -0.255], 0.064, 0x402519);
    curve(
      [
        [-0.608, 0.909, -0.255],
        [-0.553, 0.91, -0.255],
        [-0.551, 0.855, -0.255],
        [-0.608, 0.84, -0.255],
      ],
      0.01,
      cream,
    );
  }
  function copyStation() {
    soft(0, 1.043, -0.04, 0.717, 0.47, 0.576, 0.028, 0xc8c9c5);
    block(0, 1.069, 0.25, 0.677, 0.404, 0.022, ink);
    for (let i = 0; i < 2; i++) {
      const y = 0.924 + 0.145 * i;
      soft(0, y, 0.264, 0.653, 0.134, 0.051, 0.012, cream);
      block(0, y + 0.027, 0.29, 0.218, 0.035, 0.009, ink);
      block(-0.247, y, 0.291, 0.042, 0.015, 0.01, accent);
    }
    block(0, 1.243, 0.259, 0.588, 0.112, 0.028, rubber);
    block(0, 1.187, 0.292, 0.48, 0.012, 0.252, ink);
    block(0, 1.205, 0.285, 0.406, 0.014, 0.24, cream);
    soft(0, 1.32, -0.034, 0.749, 0.094, 0.622, 0.022, cream);
    soft(0, 1.384, -0.037, 0.735, 0.044, 0.608, 0.02, ink);
    soft(-0.2, 1.47, -0.082, 0.314, 0.149, 0.487, 0.024, cream);
    block(0.072, 1.444, -0.086, 0.277, 0.016, 0.388, silver);
    block(0.185, 1.452, -0.086, 0.028, 0.053, 0.412, ink);
    block(0.19, 1.333, 0.293, 0.273, 0.096, 0.058, black);
    if (powered)
      block(
        0.165,
        1.337,
        0.325,
        0.178,
        0.068,
        0.008,
        printers[id].jam ? 0xf99c34 : 0x38bacb,
        led,
      );
    rod(
      [0.291, 1.334, 0.319],
      [0.291, 1.334, 0.331],
      0.012,
      powered ? 0x7ee574 : ink,
      led,
    );
    for (let i = 0; i < 10; i++)
      block(0.359, 0.923 + i * 0.012, -0.096, 0.005, 0.005, 0.282, ink);
    for (let i = 0; i < 3; i++)
      block(
        -0.6,
        0.835 + i * 0.065,
        0.03,
        0.318,
        0.061,
        0.431,
        i % 2 ? 0x287094 : cream,
      );
    curve(
      [
        [0.357, 0.893, -0.223],
        [0.38, 0.828, -0.275],
        [0.48, 0.818, -0.33],
        [0.48, 0.645, -0.33],
      ],
      0.007,
      black,
    );
  }
  blocks.push([x, z, 0.95, 0.63]);
  table();
  if (printer) copyStation();
  else {
    computer();
    if (id !== "KIOSK") {
      chair();
      shadow(
        x + (id.endsWith("02") ? 0.365 : -0.365),
        z + 0.83,
        1.13,
        1.15,
        0.52,
      );
    }
  }
  canvasPanel(0, 0.765, 0.442, 0.283, 0.052, (g, w, h) => {
    g.fillStyle = "#222421";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f2f7f8";
    g.font = "bold 93px system-ui";
    g.fillText(id, 35, 102);
    g.fillStyle = "#bcd8ba";
    for (let i = 0; i < 25; i++)
      g.fillRect(590 + 5 * i, 30, 1 + ((i * i) % 4), 74);
  });
  finish();
}
