"use strict";
// Cache decoded images across equipment actions. Each WebGL scene owns its textures.
const roomImages = new Map();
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
    const metal = [
      0x17222d, 0x506275, 0x27313a, 0x83959d, 0x354555, 0x758391, 0xb0bdc6,
      0x909ba4,
    ].includes(color);
    let map = null;
    if ([0x925331, 0x9f6842, 0xb38a61, 0x865b40, 0xdbc197].includes(color)) {
      map = surface("mocha_oak_veneer");
      color = 0xffdfbb;
    } else if ([0x596572, 0x778590].includes(color)) {
      map = surface("interior_tiles", 4, 4);
      color = 0xb5c3d1;
    } else if ([0xc3cdd3, 0xd4dce0, 0xd2dce2, 0x24475e].includes(color)) {
      map = surface("white_plaster_02", 6, 3);
      if (color !== 0x24475e) color = 0xe3f4ff;
    }
    return new T.MeshStandardMaterial({
      color,
      map,
      metalness: metal ? 0.42 : 0,
      roughness: metal ? 0.32 : 0.8,
      bumpMap: map,
      bumpScale: 0.018,
    });
  };
}
