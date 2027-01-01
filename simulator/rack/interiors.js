"use strict";

// Dimensions are in metres. The doorway, room footprint and rack positions
// match the movement and cable model. Light pools are baked into local textures.
let lastFloor;
function roomInterior({ T, world, resources, box, blocks }) {
  const plantRoom = page === "room",
    tech = plantRoom || page === "noc" || page === "support";
  const [accent, trim, subtitle] = {
    room: ["#193849", "#76e4d7", "INFRASTRUCTURE   /   102"],
    noc: ["#152c45", "#61dcfd", "SERVICE MONITORING   /   103"],
    office: ["#313d45", "#ffce91", "TECHNOLOGY   /   101"],
    hr: ["#304e49", "#a6ded2", "PEOPLE & CULTURE   /   104"],
    lobby: ["#16394a", "#efc185", "TORONTO   /   HEAD OFFICE"],
    support: ["#314353", "#ffad60", "FIELD SERVICES   /   106"],
    finance: ["#35334c", "#d3c0ff", "CORPORATE SERVICES   /   201"],
    sales: ["#264558", "#ffb979", "CLIENT SERVICES   /   202"],
    branch: ["#243c39", "#a2e3cd", "OTTAWA   /   REGIONAL OFFICE"],
  }[page];
  const slate = 0x293542,
    silver = 0x909ba4,
    dark = 0x141e29;
  function own(res) {
    resources.add(res);
    return res;
  }
  function texture(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d"), w, h);
    const map = own(new T.CanvasTexture(c));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  function panel(x, y, z, w, h, map) {
    const m = box(x, y, z, w, h, 0.009, slate);
    m.material = own(new T.MeshBasicMaterial({ map }));
    m.castShadow = false;
    return m;
  }
  function pool(g, x, y, w, h, color) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const gradient = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "transparent");
    g.fillStyle = gradient;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  const aoMap = texture(128, 128, (g) => pool(g, 64, 64, 64, 64, "#ffffff"));
  const aoGeometry = own(new T.PlaneGeometry(1, 1));
  function shadow(x, z, w, d, strength) {
    const m = new T.Mesh(
      aoGeometry,
      own(
        new T.MeshBasicMaterial({
          map: aoMap,
          transparent: true,
          opacity: strength,
          color: 0x050813,
          depthWrite: false,
        }),
      ),
    );
    m.position.set(x, 0.003, z);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, d, 1);
    world.add(m);
  }
  const light = new T.DirectionalLight(
    plantRoom ? 0xe6f6ff : 0xfff2db,
    plantRoom ? 1.16 : 1.65,
  );
  light.position.set(plantRoom ? -2 : -4, 6, 3);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -7,
    right: 7,
    top: 7,
    bottom: -7,
    near: 0.1,
    far: 22,
  });
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.bias = -0.00024;
  light.shadow.normalBias = 0.009;
  light.shadow.radius = 3;
  world.add(light, new T.HemisphereLight(0xf3f8ff, 0xc3c3cc, 1.45));
  const bounce = new T.DirectionalLight(0xd2eaff, 0.52);
  bounce.position.set(4, 3, -4);
  world.add(bounce);
  // A warmer light washes the woodwork, a cooler one picks out the rack fronts.
  const task = new T.PointLight(
    tech ? 0xd7f5ff : 0xffdda1,
    tech ? 13 : 8,
    6,
    2,
  );
  task.position.set(plantRoom ? 2.9 : 0, 2.98, plantRoom ? 2 : -3);
  world.add(task);
  const floor = box(0, -0.06, 0, 12, 0.12, 10, 0x596572);
  // Keep a single CPU bitmap between wiring changes, independent of the WebGL context.
  const floorMap =
    lastFloor?.room === page
      ? own(new T.CanvasTexture(lastFloor.image))
      : texture(1536, 1280, (g, w, h) => {
          const tile = 128;
          let seed = 13;
          const random = () => {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
          };
          const office =
            page === "office" || page === "lobby" || page === "branch";
          const base = plantRoom
            ? [125, 142, 153]
            : office
              ? [166, 158, 143]
              : [79, 93, 107];
          const pixels = g.createImageData(w, h);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4,
                tx = x % tile,
                ty = y % tile;
              const grain =
                (random() - 0.5) * (tech || office ? 11 : 27) +
                Math.sin(x * 0.05) * Math.cos(y * 0.04) * 3;
              const edge = Math.min(x, w - x, y, h - y);
              const v =
                (0.58 + 0.42 * Math.min(1, Math.sqrt(edge / 98))) *
                (0.95 +
                  0.045 *
                    Math.cos((x * Math.PI) / 256) *
                    Math.cos((y * Math.PI) / 256));
              const line =
                tx < 1 || ty < 1 ? -0.29 : tx === 1 || ty === 1 ? 0.076 : 0;
              for (let k = 0; k < 3; k++)
                pixels.data[i + k] = base[k] * (v + line) + grain;
              pixels.data[i + 3] = 255;
            }
          g.putImageData(pixels, 0, 0);
          if (plantRoom) {
            for (let x = 0; x < w; x += tile)
              for (let y = 0; y < h; y += tile) {
                g.fillStyle = "#596574";
                g.fillRect(x + 5, y + 5, 3, 3);
                if ((x === 1024 || x === 1152) && [384, 768].includes(y)) {
                  g.fillStyle = "#303d49";
                  for (let i = 0; i < 17; i++)
                    for (let j = 0; j < 8; j++)
                      g.fillRect(x + 8 + i * 6.7, y + 8 + j * 14, 3.4, 10);
                }
              }
            g.fillStyle = "#edb04c";
            g.fillRect(937, 482, 426, 4);
            g.fillRect(937, 798, 426, 4);
            g.fillRect(937, 482, 4, 316);
            g.fillRect(1359, 482, 4, 316);
            g.font = "bold 16px sans-serif";
            g.fillText("KEEP CLEAR     /     SERVICE AISLE", 1000, 827);
          } else {
            for (let i = 0; i < 4; i++) {
              pool(g, 129, 268 + i * 254, 670, 213, "#f3fbff48");
              pool(g, w - 129, 268 + i * 254, 620, 201, "#e0f6ff30");
            }
          }
          for (let x = 256; x < w; x += 512)
            for (let y = 256; y < h; y += 384)
              pool(g, x, y, 272, 196, "#fffdec2a");
        });
  lastFloor = { room: page, image: floorMap.image };
  floorMap.colorSpace = T.SRGBColorSpace;
  floorMap.anisotropy = 4;
  floor.material = own(
    new T.MeshStandardMaterial({
      map: floorMap,
      bumpMap: floorMap,
      bumpScale: 0.011,
      roughness: plantRoom ? 0.39 : 0.69,
    }),
  );
  // Intersect the reflected view ray with the nine overhead light panels.
  // Diffuse the reflected rectangles on polished tile. Carpet stays matte.
  if (plantRoom || ["office", "lobby", "branch"].includes(page)) {
    floor.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 tilePosition;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
       tilePosition = (modelMatrix * vec4(transformed, 1.)).xyz;`,
        );
      shader.fragmentShader =
        "varying vec3 tilePosition;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `vec3 sight = tilePosition - cameraPosition;
       vec2 plane = tilePosition.xz + sight.xz * 3.31 / max(.1, -sight.y);
       vec2 cell = vec2(4.,3.);
       vec2 offset = abs(plane - clamp(floor(plane / cell + .5), vec2(-1.), vec2(1.)) * cell);
       vec2 strip = 1. - smoothstep(vec2(.09, .025), vec2(1.6,.81), offset);
       float edge = 1. - clamp(-normalize(sight).y, 0., 1.);
       outgoingLight += vec3(.86,.93,1.) * (.052 + .14 * edge) * strip.x * strip.y;
       #include <opaque_fragment>`,
        );
    };
  }
  const overhead = texture(1152, 960, (g, w, h) => {
    g.fillStyle = plantRoom ? "#778492" : "#858788";
    g.fillRect(0, 0, w, h);
    for (let col = 0; col < 12; col++)
      for (let row = 0; row < 10; row++) {
        const x = col * 96,
          y = row * 96;
        g.fillStyle = (col + row) % 3 === 0 ? "#ffffff09" : "#00000006";
        g.fillRect(x, y, 96, 96);
        g.strokeStyle = "#26323c55";
        g.strokeRect(x + 1.5, y + 1.5, 93, 93);
        g.fillStyle = "#19202420";
        for (let n = 0; n < 128; n++)
          g.fillRect(x + ((n * 17) % 93), y + ((n * n + 7 * n) % 91), 1, 1);
      }
    for (const x of [192, 576, 960])
      for (const y of [192, 480, 768]) {
        pool(g, x, y, 210, 145, "#eaf6ff94");
        pool(g, x, y, 132, 50, "#f6fbffff");
      }
  });
  const ceiling = box(0, 3.45, 0, 12, 0.1, 10, 0xe3e7eb);
  ceiling.material = own(new T.MeshBasicMaterial({ map: overhead }));
  ceiling.castShadow = false;
  for (let i = -5; i <= 5; i++)
    box(i, 3.39, 0, 0.018, 0.01, 10, silver).castShadow = false;
  for (let z = -4; z <= 4; z++)
    box(0, 3.39, z, 12, 0.01, 0.018, silver).castShadow = false;
  for (let x = -4; x <= 4; x += 4)
    for (const z of [-3, 0, 3]) {
      box(x, 3.35, z, 1.85, 0.065, 0.61, silver).castShadow = false;
      box(x, 3.31, z, 1.79, 0.023, 0.56, 0xffffff).castShadow = false;
    }
  for (const s of [-1, 1]) {
    if (s < 0 || page === "branch")
      box(0, 1.7, 5.05 * s, 12, 3.4, 0.1, 0xc3cdd3);
    if (s < 0 || page === "branch")
      box(0, 0.08, 4.97 * s, 12, 0.16, 0.06, slate);
    box(5.97 * s, 0.08, 0, 0.06, 0.16, 10, slate);
    if (plantRoom) {
      box(6.04 * s, 1.7, 0, 0.1, 3.4, 10, 0xc3cdd3);
      for (const z of [-3, 0, 3]) {
        box(5.8 * s, 1.34, z, 0.31, 2.65, 1.63, 0x99a6af);
        box(5.63 * s, 1.34, z, 0.04, 2.53, 1.56, 0xd1d8dc);
        for (const y of [0.52, 2.15]) {
          box(5.59 * s, y, z, 0.05, 0.73, 1.37, slate);
          for (let i = 0; i < 13; i++)
            box(5.55 * s, y - 0.33 + i * 0.054, z, 0.04, 0.017, 1.35, silver);
        }
        box(5.58 * s, 1.52, z, 0.07, 0.23, 0.43, dark);
        box(5.54 * s, 1.52, z, 0.02, 0.16, 0.33, 0x38dfaf);
        shadow(5.65 * s, z, 1.6, 2.5, 0.7);
        blocks.push([s * 5.8, z, 0.32, 0.82]);
      }
    } else {
      box(6.05 * s, 0.39, 0, 0.12, 0.78, 10, 0xc3cdd3);
      box(6.05 * s, 3.17, 0, 0.12, 0.46, 10, 0xc3cdd3);
      for (const end of [-1, 1])
        box(6.05 * s, 1.86, end * 4.5, 0.12, 2.18, 1.1, 0xc3cdd3);
      for (let j = -4; j <= 4; j += 1)
        box(5.96 * s, 1.86, j, 0.13, 2.17, 0.056, slate);
      for (const y of [0.78, 2.51, 2.95])
        box(5.96 * s, y, 0, 0.14, 0.062, 8.1, slate);
      box(5.87 * s, 0.745, 0, 0.35, 0.065, 8.12, 0xdddfe2);
      box(5.85 * s, 2.84, 0, 0.15, 0.32, 8.07, 0xb0b5b6);
      for (let j = 0; j < 5; j++)
        box(5.81 * s, 2.62 - j * 0.065, 0, 0.1, 0.018, 8.04, 0xc0c6ca);
    }
  }
  const wall = texture(2048, 576, (g, w, h) => {
    g.fillStyle = accent;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const x = ((i + 0.5) * w) / 12;
      pool(g, x, 30, 140, 370, i % 2 ? "#ffffff19" : "#ffffff09");
      g.fillStyle = "#13243655";
      g.fillRect((i * w) / 12, 0, 2, h);
    }
    pool(g, w / 2, 125, 560, 385, "#a2def328");
    const heading = page === "lobby" ? "PrempehTech" : rooms[page];
    g.textAlign = "center";
    g.fillStyle = "#effbff";
    g.shadowColor = "#05101b";
    g.shadowBlur = 8;
    g.shadowOffsetY = 4;
    g.font = "600 67px system-ui";
    g.fillText(heading, w / 2, 148, 741);
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.fillStyle = trim;
    g.font = "600 22px system-ui";
    g.fillText(subtitle, w / 2, 196);
    g.fillRect(w / 2 - 54, 222, 108, 4);
  });
  panel(0, 1.75, -4.98, 11.99, 3.3, wall);
  if (plantRoom) serviceWall();
  else officeWall();
  function serviceWall() {
    for (let i = 0; i < 5; i++) {
      const x = -4.4 + i * 0.17;
      box(x, 1.82, -4.82, 0.05, 3.1, 0.053, silver);
      for (const y of [0.41, 1.8, 2.74])
        box(x, y, -4.79, 0.082, 0.057, 0.095, slate);
    }
    for (const x of [-3.9, 3.9]) {
      box(x, 1.49, -4.76, 1.52, 1.48, 0.31, 0x9daab5);
      box(x, 1.49, -4.58, 1.42, 1.4, 0.06, 0xd0d4d6);
      for (let i = 0; i < 14; i++)
        box(x - 0.42 + i * 0.065, 1.18, -4.54, 0.035, 0.25, 0.018, slate);
      box(x + 0.58, 1.59, -4.53, 0.055, 0.23, 0.07, dark);
      panel(
        x,
        1.85,
        -4.534,
        0.68,
        0.22,
        texture(512, 160, (g, w, h) => {
          g.fillStyle = "#f3be42";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#1a2431";
          g.font = "bold 48px sans-serif";
          g.fillText(x < 0 ? "PANEL   A" : "PANEL   B", 28, 68);
          g.font = "32px sans-serif";
          g.fillText("AUTHORIZED STAFF", 28, 128);
        }),
      );
    }
    for (const x of [-3.5, -3.32, 3.32, 3.5])
      box(x, 2.82, -4.75, 0.055, 1.13, 0.06, silver);
    for (let j = 0; j < 3; j++)
      box(0, 0.26 + j * 0.1, -4.82, 11.9, 0.045, 0.07, silver);
    const red = 0xbc2225;
    function cylinder(y, tr, br, h, color) {
      const m = new T.Mesh(
        own(new T.CylinderGeometry(tr, br, h, 22)),
        own(new T.MeshStandardMaterial({ color, roughness: 0.31 })),
      );
      m.position.set(-2.55, y, -4.65);
      m.castShadow = true;
      world.add(m);
    }
    cylinder(0.78, 0.164, 0.164, 0.74, red);
    cylinder(1.19, 0.06, 0.164, 0.09, red);
    cylinder(0.8, 0.167, 0.167, 0.31, 0xe4e9e8);
    cylinder(1.26, 0.038, 0.04, 0.09, dark);
    box(-2.47, 1.32, -4.64, 0.28, 0.04, 0.05, dark);
    box(-2.77, 0.94, -4.65, 0.045, 0.67, 0.06, dark);
    panel(
      -2.55,
      1.74,
      -4.94,
      0.39,
      0.49,
      texture(144, 184, (g, w, h) => {
        g.fillStyle = "#be1d22";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "white";
        g.textAlign = "center";
        g.font = "bold 48px sans-serif";
        g.fillText("FIRE", 72, 70);
        g.fillText("↓", 72, 145);
      }),
    );
  }
  function officeWall() {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 20; i++)
        box(
          s * (2.59 + i * 0.168),
          1.7,
          -4.91,
          0.106,
          3.4,
          0.105,
          i % 2 ? 0x925331 : 0x9f6842,
        );
      const x = s * 4.12;
      blocks.push([x, -4.56, 1.63, 0.41]);
      shadow(x, -4.36, 4, 1.64, 0.8);
      box(x, 0.5, -4.56, 3.21, 0.97, 0.76, dark);
      box(x, 1.01, -4.56, 3.32, 0.07, 0.83, 0xdbc197);
      for (let n = 0; n < 5; n++) {
        const dx = x - 1.26 + n * 0.63;
        box(dx, 0.53, -4.16, 0.62, 0.86, 0.04, tech ? 0x354458 : 0xaeb9b9);
        box(dx, 0.86, -4.12, 0.25, 0.017, 0.04, silver);
        if (n < 2 && page !== "lobby")
          for (let j = 0; j < 6; j++) {
            box(
              dx - 0.24 + j * 0.085,
              1.26,
              -4.51,
              0.079,
              0.43,
              0.32,
              [0x234555, 0xbfc4c7, 0x1c5e6b][(j + n) % 3],
            );
            box(
              dx - 0.24 + j * 0.085,
              1.27,
              -4.345,
              0.053,
              0.13,
              0.01,
              0xeeeadd,
            );
          }
      }
      if (tech || page === "sales") {
        box(x, 1.99, -4.72, 2.9, 1.55, 0.09, dark);
        const data = texture(960, 512, (g, w, h) => {
          g.fillStyle = "#081729";
          g.fillRect(0, 0, w, h);
          g.fillStyle = trim;
          g.font = "bold 36px system-ui";
          g.fillText(
            s < 0 ? "NETWORK  /  INTERFACES" : "SYSTEMS  /  POWER",
            42,
            65,
          );
          const nodes = s < 0 ? switches : serverIds;
          nodes.forEach((id, i) => {
            const live = s < 0 ? state.devices[id].power : powerById[id];
            const y = 145 + i * 119;
            g.fillStyle = "#112941";
            g.fillRect(36, y - 44, 888, 92);
            g.fillStyle = live ? "#51dabc" : "#ffb669";
            g.fillRect(52, y - 25, 8, 54);
            g.font = "bold 31px monospace";
            g.fillText(id.toUpperCase(), 84, y + 9);
            g.fillText(live ? "ONLINE" : "OFFLINE", 690, y + 9);
            for (let j = 0; j < 24; j++) {
              g.fillStyle = (s < 0 ? leadAt(id + "/" + (j + 1)) : live)
                ? "#54dbba"
                : "#34506c";
              g.fillRect(
                281 + (j % 12) * 29,
                y - 23 + Math.floor(j / 12) * 27,
                21,
                19,
              );
            }
          });
        });
        panel(x, 1.99, -4.665, 2.81, 1.47, data);
      } else {
        // Arching leaves around a tapered ceramic planter.
        const pot = new T.Mesh(
          own(new T.CylinderGeometry(0.22, 0.165, 0.34, 22)),
          own(new T.MeshStandardMaterial({ color: 0xf1e8da })),
        );
        pot.position.set(x + 0.7, 1.21, -4.52);
        world.add(pot);
        const geo = own(new T.SphereGeometry(1, 8, 6));
        const greens = [0x3f6943, 0x3b7642, 0x638a43].map((color) =>
          own(new T.MeshStandardMaterial({ color })),
        );
        for (let j = 0; j < 18; j++) {
          const m = new T.Mesh(geo, greens[j % 3]),
            a = j * 2.4;
          m.scale.set(0.074, 0.38 + 0.06 * Math.cos(j), 0.032);
          m.rotation.set(0, a, 0.18 + (j % 4) * 0.25, "YXZ");
          m.position.set(x + 0.7, 1.36, -4.52);
          m.translateY(m.scale.y * 0.87);
          world.add(m);
        }
      }
    }
    if (page === "lobby") {
      box(0, 0.56, -3.89, 4.38, 1.1, 0.61, 0x36464f);
      for (let i = 0; i < 44; i++)
        box(-2.13 + i * 0.099, 0.54, -3.565, 0.075, 1, 0.08, 0xdbc197);
      box(0, 1.13, -3.87, 4.55, 0.09, 0.78, 0xe2ded7);
      box(0, 1.052, -3.51, 4.42, 0.022, 0.028, 0xffe5ad);
      shadow(0, -3.56, 5.95, 1.78, 0.64);
      blocks.push([0, -3.92, 2.32, 0.47]);
    }
  }
  return { light, shadow, floor };
}
