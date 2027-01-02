"use strict";
let walkPose = null;
let activeRenderer;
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
      if (
        roomImages.size !== 4 ||
        [...roomImages.values()].some((image) => !image.complete)
      )
        await loadSurfaces();
      if (!photo.isConnected) return;
      const renderer = (activeRenderer ??= new THREE.WebGLRenderer({
        antialias: true,
      }));
      photo.hidden = true;
      start.hidden = true;
      moving = "";
      const stage = document.createElement("div");
      stage.className = "walk";
      bar.before(stage);
      stopWalk = () => {
        if (!walkPose || page !== walkPose.room || moving) {
          activeRenderer = undefined;
          renderer.dispose();
          renderer.forceContextLoss();
        }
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
  delete canvas.dataset.ready;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Walk around " + rooms[page]);
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const targets = [],
    blocks = [],
    resources = new Set(),
    cube = new T.BoxGeometry(),
    materials = new Map();
  const finish = roomFinish(T, resources, world);
  function box(x, y, z, w, h, d, color, id) {
    if (!materials.has(color)) materials.set(color, finish(color));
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
    ctx.fillStyle = "#242623";
    ctx.fillRect(0, 0, 512, 104);
    ctx.fillStyle = "#fff5dc";
    ctx.font = "bold 45px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 68, 490);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    resources.add(tex);
    const plate = box(x, y, z, w, w * 0.203, 0.012, 0, id);
    plate.material = new T.MeshBasicMaterial({ map: tex });
    resources.add(plate.material);
    return plate;
  }
  world.background = new T.Color(0xd5d5cd);
  const interior = roomInterior({
    T,
    world,
    resources,
    box,
    sign,
    targets,
    blocks,
  });
  const { shadow, light, floor } = interior;
  if (page === "room")
    buildRackModels({
      T,
      world,
      resources,
      box,
      sign,
      targets,
      blocks,
      shadow,
    });
  function model(id, x, z) {
    const printer = printerIds.includes(id);
    buildDesk({
      T,
      world,
      resources,
      box,
      sign,
      targets,
      blocks,
      shadow,
      id,
      x,
      z,
      printer,
    });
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
      const tube = new T.TubeGeometry(curve, 48, 0.014, 8, false);
      const [cx, cy, cz] = points.at(-1);
      box(cx, cy, cz, 0.042, 0.037, 0.079, 0xaaaead, id);
      box(
        cx,
        cy,
        cz - 0.043,
        0.044,
        0.042,
        0.056,
        run.connected ? 0x2368ca : 0xc07112,
        id,
      );
      box(outlet, 0.32, -4.919, 0.061, 0.056, 0.025, 0x202120, id);
      resources.add(tube);
      const mat = new T.MeshStandardMaterial({
        color: run.connected ? 0x167cdb : 0xffab49,
        roughness: 0.48,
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
  // Equipment actions sit directly under the picture, so a tap on a phone shows them.
  bar.before(readout, options);
  readout.textContent = matchMedia("(pointer: coarse)").matches
    ? "Drag to look around. Tap equipment to operate it."
    : "Use WASD to walk, drag to look and select equipment to operate it.";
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
    canvas.dataset.ready = "true";
  }
  const observer = new ResizeObserver(() => {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // A narrow picture needs a wider lens, or the desks and racks start out of view.
    camera.fov = camera.aspect < 1.3 ? 84 : 68;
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
    if (hall?.move(x, z)) return;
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
  const hall =
    page === "branch"
      ? null
      : buildHall({
          T,
          resources,
          box,
          sign,
          control,
          bar,
          canvas,
          camera,
          draw,
          readout,
          look: (angle) => {
            yaw = angle;
            pitch = -0.07;
            placing = false;
            options.replaceChildren();
          },
        });
  hall?.update();
  // Draw repeated components in batches. Retain original meshes for picking,
  // including empty U slots and each individual selectable switch.
  const batches = new Map();
  for (const m of world.children) {
    if (m.geometry !== cube || m === floor || m.material.transparent) continue;
    const key = m.material.uuid + m.castShadow + m.receiveShadow;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(m);
  }
  for (const group of batches.values()) {
    if (group.length < 3) continue;
    const first = group[0],
      batch = new T.InstancedMesh(cube, first.material, group.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    group.forEach((m, i) => {
      m.updateMatrixWorld();
      batch.setMatrixAt(i, m.matrix);
      world.remove(m);
    });
    resources.add(batch);
    world.add(batch);
  }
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
    queueMicrotask(() => options.scrollIntoView({ block: "nearest" }));
    if (!selectedId) return;
    if (selectedId.startsWith("door/")) {
      const id = selectedId.slice(5);
      if (camera.position.z >= 5) hall.enter(id);
      return;
    }
    if (camera.position.z >= 5) return;
    if (selectedId.startsWith("hardware/") || selectedId.startsWith("slot/")) {
      const [kind, name, unit] = selectedId.split("/");
      if (kind === "slot") {
        readout.textContent = "Available bay · U" + unit;
        if (name === "1") {
          for (const sw of switches)
            if (!state.devices[sw].unit)
              options.append(btn("Install " + sw, "mount", sw + ":" + unit));
        } else if (available(Number(unit))) {
          for (const server of serverIds)
            if (!cabinet.units[server])
              control(options, "Install " + server, () => {
                currentServer = server;
                dispatchAction("install", unit);
              });
        }
      } else if (switches.includes(name)) {
        const sw = state.devices[name];
        readout.textContent = name.toUpperCase() + " · U" + sw.unit;
        options.append(
          btn(sw.plugged ? "Disconnect PDU" : "Connect PDU", "pdu", name),
        );
        if (sw.plugged)
          options.append(
            btn(sw.power ? "Power down" : "Power up", "switch-power", name),
          );
        else options.append(btn("Remove switch", "remove", name));
      } else {
        const unit = cabinet.units[name];
        readout.textContent =
          name +
          " · U" +
          unit.base +
          " · " +
          liveFeeds(name).length +
          " live feeds";
        const host = hostIds[name],
          run = runs[host];
        readout.textContent +=
          " · NIC 1 " + (E.linkUp(network(), host + "/1") ? "up" : "down");
        if (Commission.active && name === Commission.host && powerById[name])
          readout.textContent +=
            " · " + Commission.status(PrempehDesktop.trainingState().sys);
        const act = (text, action, value = "") =>
          control(options, text, () => {
            currentServer = name;
            dispatchAction(action, value);
          });
        for (const feed of feeds)
          act(
            (unit[feed] ? "Disconnect" : "Connect") + " PSU " + feed,
            "cord",
            feed,
          );
        if (liveFeeds(name).length)
          act(powerById[name] ? "Shut down" : "Start server", "boot");
        if (!unit.A && !unit.B) act("Remove server", "unmount");
        options.append(
          run
            ? btn(run.connected ? "Unplug NIC" : "Connect NIC", "desk", host)
            : btn("Run Cat6", "run", host),
        );
        options.append(btn("Open " + name, "computer", name));
      }
      options.append(
        btn("Open switch rack", "go", "rack"),
        btn("Server cabinet", "cabinet"),
      );
      return;
    }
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
