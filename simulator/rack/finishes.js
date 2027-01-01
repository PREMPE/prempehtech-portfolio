"use strict";
// Cache decoded images across equipment actions. Each WebGL scene owns its textures.
const roomImages = new Map();
// Match the same finishes on the rack, cooling equipment and lift.
const roomMetal = Object.freeze({
  graphite: 0x252627,
  rail: 0x777876,
  nickel: 0xc4c5c2,
  aluminium: 0xa3a5a2,
});
function loadSurfaces() {
  return Promise.all(
    [
      "rooftop_day",
      "mocha_oak_veneer",
      "white_plaster_02",
      "interior_tiles",
    ].map((name) => {
      if (!roomImages.has(name)) {
        const image = new Image();
        image.src = "materials/" + name + ".webp";
        roomImages.set(name, image);
      }
      return roomImages
        .get(name)
        .decode()
        .catch(() => roomImages.delete(name));
    }),
  );
}
function roomFinish(T, resources, world) {
  const maps = new Map();
  function surface(name, x = 1, y = 1) {
    if (maps.has(name)) return maps.get(name);
    const image = roomImages.get(name);
    if (!image) return null;
    const t = new T.Texture(image);
    t.needsUpdate = true;
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(x, y);
    t.anisotropy = 2;
    resources.add(t);
    maps.set(name, t);
    return t;
  }
  const view = surface("rooftop_day");
  if (view) {
    const sphere = new T.SphereGeometry(32, 48, 28);
    const sky = new T.MeshBasicMaterial({
      map: view,
      side: T.BackSide,
      depthWrite: false,
    });
    const outside = new T.Mesh(sphere, sky);
    outside.scale.x = -1;
    outside.rotation.y = Object.keys(building).indexOf(page) * 0.68;
    outside.position.y = 1.6;
    outside.renderOrder = -1;
    resources.add(sphere);
    resources.add(sky);
    world.add(outside);
  }
  return (color) => {
    if (color === 0xffe5ad || color === 0xffffff || color === 0x38dfaf)
      return new T.MeshBasicMaterial({ color });
    const metal = Object.values(roomMetal).includes(color);
    const coated = color === roomMetal.graphite;
    let map = null,
      plaster = null;
    if ([0x925331, 0x9f6842, 0xb38a61, 0x865b40, 0xdbc197].includes(color)) {
      map = surface("mocha_oak_veneer");
      // Alternate the oak slats between natural and smoked finishes.
      color = color === 0x925331 || color === 0x865b40 ? 0xe8b989 : 0xffdbad;
    } else if ([0x596572, 0x778590].includes(color)) {
      map = surface("interior_tiles", 4, 4);
      color = 0xc4c3bf;
    } else if (color === 0xc3cdd3) {
      // Keep the plaster relief under a fresh coat of off-white paint.
      plaster = surface("white_plaster_02", 6, 3);
      color = 0xf7f6f0;
    }
    return new T.MeshStandardMaterial({
      color,
      map,
      metalness: coated ? 0.12 : metal ? 0.48 : 0,
      roughness: coated ? 0.72 : metal ? 0.34 : 0.8,
      bumpMap: plaster || map,
      bumpScale: 0.018,
    });
  };
}
