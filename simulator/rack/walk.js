"use strict";
let walkPose = null;
let stopWalk = () => {};
function walkControls(view, photo) {
  const bar = document.createElement("div");
  bar.className = "bar";
  const start = document.createElement("button");
  start.textContent = "Explore in 3D";
  bar.append(start);
  view.append(bar);
  start.onclick = async () => {
    start.disabled = true;
    try {
      if (!window.THREE)
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "vendor/three.min.js";
          script.onload = resolve;
          script.onerror = reject;
          document.head.append(script);
        });
      if (!photo.isConnected) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      photo.hidden = true;
      start.hidden = true;
      moving = "";
      const stage = document.createElement("div");
      stage.className = "walk";
      bar.before(stage);
      stopWalk = () => {
        renderer.dispose();
        renderer.forceContextLoss();
        stage.remove();
      };
      enterRoom(renderer, stage, bar);
    } catch (e) {
      walkPose = null;
      stopWalk();
      photo.hidden = false;
      start.disabled = false;
      start.hidden = false;
      message(
        "3D requires WebGL. The room photo and equipment controls are available.",
      );
    }
  };
  if (walkPose) start.click();
}

function enterRoom(renderer, stage, bar) {
  const T = window.THREE,
    canvas = renderer.domElement,
    world = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.04, 40);
  stage.append(canvas);
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Walk around " + rooms[page]);
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const targets = [],
    blocks = [],
    resources = new Set(),
    cube = new T.BoxGeometry(),
    materials = new Map();
  function box(x, y, z, w, h, d, color, id) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.72 }),
      );
    const mesh = new T.Mesh(cube, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    if (id) {
      mesh.userData.id = id;
      targets.push(mesh);
    }
    return mesh;
  }
  function sign(text, x, y, z, w, id) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 104;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#102339";
    ctx.fillRect(0, 0, 512, 104);
    ctx.fillStyle = "#83f4da";
    ctx.font = "bold 45px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 68, 490);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    resources.add(tex);
    const plate = box(x, y, z, w, w * 0.203, 0.012, 0, id);
    plate.material = new T.MeshBasicMaterial({ map: tex });
    resources.add(plate.material);
  }
  world.background = new T.Color(0xa9bac7);
  world.add(new T.HemisphereLight(0xffffff, 0xcad4e1, 1.85));
  const light = new T.DirectionalLight(0xfff3df, 2.05);
  light.position.set(-3, 7, 3);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
  });
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.0004;
  world.add(light);
  const floor = box(0, -0.06, 0, 12, 0.12, 10, 0x596572);
  for (let x = -6; x <= 6; x++) box(x, 0.001, 0, 0.012, 0.002, 10, 0x35414f);
  for (let z = -5; z <= 5; z++) box(0, 0.001, z, 12, 0.002, 0.012, 0x35414f);
  for (const s of [-1, 1]) {
    box(0, 1.7, 5.05 * s, 12, 3.4, 0.1, s < 0 ? 0x24475e : 0xc9d4db);
    box(6.05 * s, 1.7, 0, 0.1, 3.4, 10, 0xc3cdd3);
    box(0, 0.08, 4.97 * s, 12, 0.16, 0.06, 0x29384a);
    box(5.97 * s, 0.08, 0, 0.06, 0.16, 10, 0x29384a);
    for (let i = -3; i <= 3; i += 2) {
      box(5.92 * s, 1.95, i, 0.09, 1.8, 1.9, 0x243948);
      box(5.86 * s, 1.95, i, 0.04, 1.68, 1.78, 0x95bfda);
      box(5.83 * s, 1.95, i, 0.02, 0.05, 1.78, 0x304453);
    }
  }
  // The overhead surface receives light without blocking the directional light.
  box(0, 3.45, 0, 12, 0.1, 10, 0xd2dce2).castShadow = false;
  for (let x = -4; x <= 4; x += 4)
    for (let z = -3; z <= 3; z += 3)
      box(x, 3.37, z, 1.7, 0.05, 0.55, 0xffffff).castShadow = false;
  sign("PrempehTech   /   " + rooms[page], 0, 2.4, -4.91, 3.4);
  const black = 0x17222d,
    steel = 0x506275;
  if (page === "room") {
    blocks.push([3, 0, 1.5, 1]);
    for (let i = 0; i < 2; i++) {
      const x = 2.35 + i * 1.35;
      box(x, 1.17, 0, 1.23, 2.34, 1.2, black, "rack");
      for (let u = 0; u < 12; u++) {
        const y = 0.2 + u * 0.16;
        const installed = i
          ? switches.some((s) => state.devices[s].unit === u + 1)
          : Object.values(cabinet.units).some((v) => v.base === u + 1);
        box(
          x,
          y,
          0.62,
          1.12,
          0.147,
          0.05,
          installed ? steel : 0x27313a,
          "rack",
        );
        for (let j = 0; j < 12; j++)
          box(
            x - 0.48 + j * 0.086,
            y,
            0.657,
            0.06,
            0.05,
            0.025,
            installed && j === 0 ? 0x38dfaf : black,
            "rack",
          );
      }
      sign(i ? "Switch rack" : "Server cabinet", x, 2.18, 0.63, 1, "rack");
    }
  }
  // Keep storage and wall finishes outside the desk placement zone.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++)
      box(
        side * (2.18 + i * 0.19),
        1.66,
        -4.89,
        0.13,
        3.32,
        0.09,
        i % 2 ? 0x925331 : 0x9f6842,
      );
    const sx = side * 3.7;
    blocks.push([sx, -4.55, 1.46, 0.37]);
    box(sx, 0.52, -4.55, 2.88, 1.04, 0.68, 0x202e38);
    box(sx, 1.07, -4.55, 2.94, 0.06, 0.72, 0xdbc197);
    for (let k = 0; k < 4; k++) {
      const dx = sx - 1.06 + 0.71 * k;
      box(dx, 0.54, -4.19, 0.69, 0.94, 0.04, 0x53616c);
      box(dx, 0.89, -4.15, 0.21, 0.025, 0.035, 0xd6d6d6);
      if (k > 1)
        for (let f = 0; f < 5; f++) {
          box(
            dx - 0.18 + f * 0.084,
            1.32,
            -4.52,
            0.08,
            0.44,
            0.34,
            [0x256679, 0xdac195, 0x24465e][f % 3],
          );
          box(dx - 0.18 + f * 0.084, 1.4, -4.34, 0.055, 0.09, 0.01, 0xffffff);
        }
    }
    const px = sx - 0.9;
    box(px, 1.28, -4.55, 0.4, 0.36, 0.4, 0xf2e8dc);
    for (let f = 0; f < 14; f++) {
      const a = f * 2.4;
      const leaf = box(
        px + Math.cos(a) * 0.17,
        1.65 + 0.08 * Math.sin(f),
        -4.55 + Math.sin(a) * 0.17,
        0.12,
        0.62,
        0.045,
        f % 2 ? 0x3f784c : 0x72a354,
      );
      leaf.rotation.set(0, -a, -0.42 - 0.32 * Math.cos(f), "YXZ");
    }
    for (let i = -3; i <= 3; i += 2) {
      for (let n = 0; n < 7; n++)
        box(side * 5.8, 1.25 + n * 0.19, i, 0.09, 0.022, 1.82, 0xcedae2);
    }
  }
  box(0, 2.03, -4.9, 3.38, 0.022, 0.06, 0x5cd0b1);
  function model(id, x, z) {
    const printer = printerIds.includes(id);
    blocks.push([x, z, 0.95, 0.63]);
    const part = (dx, y, dz, w, h, d, c) =>
      box(x + dx, y, z + dz, w, h, d, c, id);
    part(0, 0.76, 0, 1.78, 0.08, 0.88, 0xb38a61);
    for (const s of [-1, 1]) part(0.78 * s, 0.37, 0, 0.06, 0.74, 0.78, steel);
    if (printer) {
      part(0, 1.06, 0, 0.82, 0.52, 0.6, 0xd7dce1);
      part(0, 1.35, 0, 0.82, 0.08, 0.6, steel);
      part(0, 1.18, 0.31, 0.64, 0.12, 0.02, black);
      part(0, 0.91, 0.31, 0.7, 0.14, 0.03, 0xa3acb3);
    } else {
      part(-0.39, 0.5, 0.71, 0.51, 0.11, 0.5, black);
      part(-0.39, 0.79, 0.97, 0.5, 0.58, 0.095, 0x2a4050);
      part(-0.39, 0.26, 0.71, 0.075, 0.5, 0.075, steel);
      part(-0.39, 0.06, 0.71, 0.59, 0.055, 0.08, black);
      part(-0.39, 0.06, 0.71, 0.08, 0.055, 0.59, black);
      for (const side of [-1, 1])
        part(-0.39 + side * 0.28, 0.67, 0.73, 0.05, 0.05, 0.35, black);
      part(0, 1, -0.16, 0.09, 0.4, 0.08, black);
      part(0, 1.32, -0.16, 1, 0.58, 0.07, black);
      part(
        0,
        1.32,
        -0.12,
        0.95,
        0.53,
        0.02,
        powerById[id] === false ? 0x111111 : 0x165e94,
      );
      part(0, 0.83, 0.23, 0.63, 0.04, 0.2, black);
      part(0.47, 0.83, 0.25, 0.09, 0.05, 0.13, black);
      part(0.7, 1.04, 0, 0.22, 0.48, 0.43, black);
    }
    sign(id, x, printer ? 1.55 : 1.79, z, 0.92, id);
    const run = runs[hostIds[id]];
    if (run) {
      const bend = cableBend(run);
      const outlet =
        (building[page].machines.find((m) => m[0] === id)[1] - 50) / 10 + 0.65;
      box(outlet, 0.32, -4.95, 0.17, 0.21, 0.05, 0xf3ead7, id);
      const points = [
        [outlet, 0.32, -4.91],
        [outlet, 0.06, -4.78],
        ...(bend ? [[bend[0], 0.04, bend[1]]] : []),
        [x + 0.65, 0.04, z - 0.52],
        [x + 0.65, run.connected ? 0.87 : 0.08, z - 0.29],
      ];
      const curve = new T.CatmullRomCurve3(
        points.map((p) => new T.Vector3(...p)),
        false,
        "catmullrom",
        0.075,
      );
      const tube = new T.TubeGeometry(curve, 32, 0.024, 6, false);
      resources.add(tube);
      const mat = new T.MeshBasicMaterial({
        color: run.connected ? 0x26bfff : 0xffab49,
      });
      resources.add(mat);
      const lead = new T.Mesh(tube, mat);
      world.add(lead);
      lead.userData.id = id;
      targets.push(lead);
    }
  }
  for (const [id, a, b] of building[page].machines) {
    if (serverIds.includes(id)) continue;
    const [x, y] = campus.positions[id] || [a, b];
    model(id, (x - 50) / 10, (y - 50) / 12);
  }
  let yaw = 0,
    pitch = -0.16,
    selectedId = "",
    placing = false;
  camera.position.set(0, 1.62, 4.35);
  if (walkPose) {
    camera.position.set(walkPose.x, 1.62, walkPose.z);
    yaw = walkPose.yaw;
    pitch = walkPose.pitch;
  }
  const readout = document.createElement("p"),
    options = document.createElement("div");
  options.className = "bar";
  bar.after(readout, options);
  readout.textContent =
    "Use WASD to walk, drag to look and select equipment to operate it.";
  function draw() {
    walkPose = {
      room: page,
      x: camera.position.x,
      z: camera.position.z,
      yaw,
      pitch,
    };
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    renderer.render(world, camera);
  }
  const observer = new ResizeObserver(() => {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  });
  observer.observe(stage);
  function clear(x, z, extra = 0) {
    return (
      Math.abs(x) < 5.7 - extra &&
      Math.abs(z) < 4.76 - extra &&
      !blocks.some(
        ([a, b, w, d]) =>
          Math.abs(x - a) < w + extra && Math.abs(z - b) < d + extra,
      )
    );
  }
  function step(key) {
    if (key === "ArrowLeft") yaw += 0.23;
    if (key === "ArrowRight") yaw -= 0.23;
    const forward = { w: 1, s: -1, ArrowUp: 1, ArrowDown: -1 }[key] || 0,
      right = { a: -1, d: 1 }[key] || 0;
    const p = camera.position,
      x = p.x + 0.32 * (right * Math.cos(yaw) - forward * Math.sin(yaw)),
      z = p.z - 0.32 * (forward * Math.cos(yaw) + right * Math.sin(yaw));
    if (clear(x, z, 0.15)) {
      p.x = x;
      p.z = z;
    }
    draw();
  }
  canvas.onkeydown = (e) => {
    if (
      [
        "w",
        "s",
        "a",
        "d",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].includes(e.key)
    ) {
      e.preventDefault();
      step(e.key);
    }
  };
  function control(parent, text, fn) {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    parent.append(b);
  }
  for (const [text, key] of [
    ["Turn left", "ArrowLeft"],
    ["Forward", "w"],
    ["Back", "s"],
    ["Turn right", "ArrowRight"],
  ])
    control(bar, text, () => step(key));
  control(bar, "Room photo", () => {
    walkPose = null;
    render();
  });
  let down;
  canvas.onpointerdown = (e) => {
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    down = [e.clientX, e.clientY, yaw, pitch];
  };
  canvas.onpointermove = (e) => {
    if (!down) return;
    yaw = down[2] - (e.clientX - down[0]) * 0.006;
    pitch = Math.min(
      0.85,
      Math.max(-1.3, down[3] - (e.clientY - down[1]) * 0.006),
    );
    draw();
  };
  canvas.onpointercancel = () => (down = null);
  canvas.onpointerup = (e) => {
    if (!down) return;
    const travel = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
    down = null;
    if (travel > 6) return;
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - rect.left)) / rect.width - 1,
        y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
      },
      camera,
    );
    const hit = ray.intersectObjects([...targets, floor], false)[0];
    if (!hit) return;
    if (placing === "lead") {
      if (hit.object !== floor) return;
      runs[hostIds[selectedId]].bend = [hit.point.x, hit.point.z];
      render();
      return;
    }
    if (placing) {
      const { x, z } = hit.point;
      if (
        hit.object !== floor ||
        Math.abs(x) > 4 ||
        Math.abs(z) > 3.3 ||
        !clear(x, z, 0.86) ||
        Math.hypot(camera.position.x - x, camera.position.z - z) < 1.25
      ) {
        readout.textContent =
          "Select a clear floor area away from other desks and walls.";
        return;
      }
      campus.positions[selectedId] = [
        Math.round(x * 10 + 50),
        Math.round(z * 12 + 50),
      ];
      render();
      return;
    }
    selectedId = hit.object.userData.id;
    options.replaceChildren();
    if (!selectedId) return;
    if (selectedId === "rack") {
      options.append(
        btn("Open switch rack", "go", "rack"),
        btn("Server cabinet", "cabinet"),
      );
      return;
    }
    const id = selectedId,
      host = hostIds[id],
      run = runs[host],
      printer = printerIds.includes(id);
    readout.textContent = id + " · " + jack(id) + " · " + pathInfo(id).label;
    options.append(btn("Open " + id, printer ? "print-panel" : "computer", id));
    if (!run) options.append(btn("Run Cat6", "run", host));
    else
      options.append(
        btn(run.connected ? "Unplug lead" : "Connect lead", "desk", host),
      );
    if (run && !run.connected) {
      control(options, "Route lead", () => {
        placing = "lead";
        readout.textContent = "Select a floor point for the unplugged lead.";
        options.replaceChildren();
      });
      if (cableBend(run))
        control(options, "Straighten lead", () => {
          delete run.bend;
          render();
        });
    }
    if (!run?.connected && !(printer && powerById[id]))
      control(options, "Move desk", () => {
        placing = true;
        readout.textContent =
          "Select clear floor space to relocate " + id + ".";
        options.replaceChildren();
      });
  };
  const dispose = stopWalk;
  stopWalk = () => {
    observer.disconnect();
    cube.dispose();
    light.shadow.dispose();
    for (const resource of [...resources, ...materials.values()])
      resource.dispose();
    dispose();
    stopWalk = () => {};
  };
}
