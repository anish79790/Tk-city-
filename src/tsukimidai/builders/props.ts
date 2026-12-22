import * as THREE from 'three';
import { ColliderBox } from '../config';
import { MaterialLibrary } from '../materials';
import { GeometryBatcher } from './geometryUtils';

/**
 * Adds a detailed multi-part 3D Japanese street vending machine (red or blue) with:
 * leveling feet, recessed toe-kick, beveled painted steel cabinet, top rain-hood visor,
 * deeply recessed backlit drink showcase with 3D shelves & 3D miniature cans/PET bottles
 * behind a clear glossy acrylic glass pane, coin/bill validator control panel with LED readout,
 * recessed dark bottom pickup flap chute, side louver vents, and a matching side recycling bin.
 */
export function addVendingMachine(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  z: number,
  rotY: number,
  color: 'red' | 'blue' = 'blue',
  colliders?: ColliderBox[],
  baseY = 0
): void {
  const primaryHex = color === 'red' ? '#cf3f36' : '#2d72ba';
  const accentHex = color === 'red' ? '#f2f4f7' : '#e6eef7';
  const bodyMat = mats.toon(primaryHex, `vendBody_${color}`);
  const sideStripeMat = mats.toon(accentHex, `vendTrim_${color}`);
  const darkMetalMat = mats.toon('#252a32', 'vendDarkSteel');
  const chromeMat = mats.toon('#cfd6de', 'vendChromeMetal');
  const frontShowcaseMat = mats.vendingFront(primaryHex);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdff2ff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.15,
    depthWrite: false,
  });

  // Local-to-world placement helper (machine faces +Z in local coordinates)
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const addLocalBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number,
    outline = false
  ) => {
    const wx = x + lx * cosR + lz * sinR;
    const wz = z - lx * sinR + lz * cosR;
    batch.addBox(w, h, d, mat, wx, baseY + ly, wz, 0, rotY, 0, outline);
  };
  const addLocalCyl = (
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number
  ) => {
    const wx = x + lx * cosR + lz * sinR;
    const wz = z - lx * sinR + lz * cosR;
    batch.addCylinder(rTop, rBot, h, segs, mat, wx, baseY + ly, wz, 0, rotY, 0);
  };

  const w = 1.06;
  const h = 1.92;
  const d = 0.72;

  // 1. 4 heavy leveling feet + recessed dark toe-kick plinth
  for (const fx of [-0.42, 0.42]) {
    for (const fz of [-0.26, 0.26]) {
      addLocalCyl(0.032, 0.036, 0.06, 6, darkMetalMat, fx, 0.03, fz);
    }
  }
  addLocalBox(w - 0.1, 0.07, d - 0.08, darkMetalMat, 0, 0.075, -0.02);

  // 2. Main steel cabinet back/core + side panels framing the recessed front display cavity
  addLocalBox(w, h - 0.08, d - 0.14, bodyMat, 0, 0.08 + (h - 0.08) * 0.5, -0.07, true);
  // Crisp white/ice vertical accent side bands
  addLocalBox(0.03, h - 0.22, 0.12, sideStripeMat, -w * 0.5 - 0.005, 0.98, 0.14);
  addLocalBox(0.03, h - 0.22, 0.12, sideStripeMat, w * 0.5 + 0.005, 0.98, 0.14);
  // Side cooling vent louvers (left & right lower sides)
  for (let lv = 0; lv < 4; lv++) {
    addLocalBox(0.02, 0.024, 0.26, darkMetalMat, -w * 0.5 - 0.006, 0.24 + lv * 0.048, -0.1);
    addLocalBox(0.02, 0.024, 0.26, darkMetalMat, w * 0.5 + 0.006, 0.24 + lv * 0.048, -0.1);
  }

  // Front cabinet surround (left/right vertical pillars + top header + mid divider + lower skirt)
  const frontZ = d * 0.5 - 0.07;
  addLocalBox(0.075, h - 0.08, 0.14, bodyMat, -w * 0.5 + 0.038, 0.08 + (h - 0.08) * 0.5, frontZ);
  addLocalBox(0.075, h - 0.08, 0.14, bodyMat, w * 0.5 - 0.038, 0.08 + (h - 0.08) * 0.5, frontZ);
  addLocalBox(w, 0.11, 0.15, bodyMat, 0, h - 0.055, frontZ + 0.005);
  // Sloped top rain-hood visor
  addLocalBox(w + 0.04, 0.035, d + 0.08, sideStripeMat, 0, h + 0.015, 0.02, true);
  // Mid fascia bar between display showcase and lower pickup area
  addLocalBox(w - 0.14, 0.36, 0.12, bodyMat, 0, 0.72, frontZ - 0.01);
  // Lower cabinet front skirt below pickup chute
  addLocalBox(w - 0.14, 0.18, 0.12, bodyMat, 0, 0.17, frontZ - 0.01);

  // 3. Deeply recessed illuminated showcase (backlit poster + 3D inner shelves + 3D miniature cans & bottles!)
  const winW = w - 0.16;
  const winH = 0.88;
  const winCenterY = 1.36;
  // Recessed glowing backlit showcase backplate
  addLocalBox(winW, winH, 0.02, frontShowcaseMat, 0, winCenterY, frontZ - 0.06);

  // 3 physical white metal showcase shelves + 18 miniature 3D cans & bottles inside the cavity!
  const canPalette = ['#d9382c', '#2382d6', '#3fa34d', '#f0a626', '#e86892', '#6e452d'];
  const shelfMat = mats.toon('#f0f4f8', 'vendShelf');
  const capMat = mats.toon('#ffffff', 'vendBottleCap');
  for (let row = 0; row < 3; row++) {
    const sy = 1.03 + row * 0.275;
    addLocalBox(winW - 0.02, 0.016, 0.085, shelfMat, 0, sy, frontZ - 0.018);
    // Selection button bar strip directly beneath each shelf
    addLocalBox(winW - 0.04, 0.024, 0.02, darkMetalMat, 0, sy - 0.026, frontZ + 0.015);
    for (let col = 0; col < 6; col++) {
      const cx = -0.34 + col * 0.136;
      const dHex = canPalette[(row * 3 + col) % canPalette.length];
      const dMat = mats.toon(dHex, `vendDrink_${row}_${col}`);
      const isPet = (row + col) % 2 === 1;
      if (isPet) {
        // 3D miniature PET bottle
        addLocalCyl(0.022, 0.023, 0.115, 7, dMat, cx, sy + 0.066, frontZ - 0.015);
        addLocalCyl(0.011, 0.021, 0.028, 6, dMat, cx, sy + 0.136, frontZ - 0.015);
        addLocalCyl(0.012, 0.012, 0.016, 6, capMat, cx, sy + 0.156, frontZ - 0.015);
      } else {
        // 3D miniature aluminum soda can
        addLocalCyl(0.022, 0.022, 0.105, 7, dMat, cx, sy + 0.061, frontZ - 0.015);
        addLocalCyl(0.021, 0.021, 0.008, 7, chromeMat, cx, sy + 0.116, frontZ - 0.015);
      }
    }
  }
  // Clear glossy front display glass pane + thin aluminum perimeter trim
  addLocalBox(winW + 0.01, winH + 0.01, 0.014, glassMat, 0, winCenterY, frontZ + 0.056);
  addLocalBox(winW + 0.03, 0.025, 0.03, chromeMat, 0, winCenterY + winH * 0.5, frontZ + 0.058);
  addLocalBox(winW + 0.03, 0.025, 0.03, chromeMat, 0, winCenterY - winH * 0.5, frontZ + 0.058);

  // 4. Right-hand tactile payment module (chrome fascia, coin slot, bill validator, LED price readout, coin return)
  const payX = 0.25;
  addLocalBox(0.32, 0.28, 0.035, chromeMat, payX, 0.72, frontZ + 0.058);
  // Digital LED readout window (glowing green-cyan / red digits)
  addLocalBox(0.11, 0.042, 0.02, darkMetalMat, payX - 0.08, 0.79, frontZ + 0.072);
  addLocalBox(0.085, 0.022, 0.01, mats.toon('#47e888', 'streetLamp'), payX - 0.08, 0.79, frontZ + 0.081);
  // ¥1000 bill validator slot
  addLocalBox(0.11, 0.055, 0.025, darkMetalMat, payX - 0.08, 0.71, frontZ + 0.074);
  // Protruding round coin slot + return lever
  addLocalCyl(0.024, 0.024, 0.026, 8, darkMetalMat, payX + 0.08, 0.78, frontZ + 0.075);
  // Recessed coin return cup
  addLocalBox(0.085, 0.085, 0.025, darkMetalMat, payX + 0.08, 0.65, frontZ + 0.072);

  // Left-hand glowing brand badge plate
  addLocalBox(0.38, 0.14, 0.024, sideStripeMat, -0.18, 0.72, frontZ + 0.054);

  // 5. Deep recessed bottom pickup chute with dark interior, chrome lip & clear angled push flap
  addLocalBox(w - 0.24, 0.28, 0.14, darkMetalMat, 0, 0.40, frontZ - 0.02);
  addLocalBox(w - 0.20, 0.028, 0.06, chromeMat, 0, 0.545, frontZ + 0.045);
  addLocalBox(w - 0.20, 0.028, 0.06, chromeMat, 0, 0.255, frontZ + 0.045);
  addLocalBox(w - 0.28, 0.20, 0.015, glassMat, 0, 0.41, frontZ + 0.028);

  // 6. Classic companion Japanese PET-bottle & can recycling bin tucked right next to the machine
  const binX = w * 0.5 + 0.25;
  const binMat = mats.toon('#d8dee6', 'recycleBinBody');
  const binLidMat = mats.toon(color === 'red' ? '#c94338' : '#2d72ba', `recycleLid_${color}`);
  addLocalBox(0.38, 0.74, 0.44, binMat, binX, 0.37, -0.06, true);
  addLocalBox(0.40, 0.11, 0.46, binLidMat, binX, 0.79, -0.06, true);
  // Twin dark circular drop holes on front-top of bin
  addLocalCyl(0.055, 0.055, 0.03, 8, darkMetalMat, binX - 0.08, 0.84, 0.06);
  addLocalCyl(0.055, 0.055, 0.03, 8, darkMetalMat, binX + 0.08, 0.84, 0.06);

  if (colliders) {
    colliders.push({
      minX: x - 0.62,
      maxX: x + 0.62,
      minY: baseY,
      maxY: baseY + h,
      minZ: z - 0.58,
      maxZ: z + 0.58,
    });
  }
}

/**
 * Adds a detailed composite 3D Japanese mamachari bicycle parked on a kickstand:
 * torus rubber tires, alloy rims, crossed spokes, curved fenders, step-through tubular steel frame,
 * swept chrome handlebars with rubber grips & brass bell, open wire-grid front basket,
 * brown leather sprung saddle, enclosed chain guard, crank/pedals, headlamp, rear rack & kickstand.
 */
export function addBicycle(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  z: number,
  rotY: number,
  frameColor = '#5587c4'
): void {
  const tireMat = mats.toon('#23262b', 'bikeTire');
  const rimMat = mats.toon('#d4dce4', 'bikeRim');
  const chromeMat = mats.toon('#e4eaf0', 'bikeChrome');
  const frameMat = mats.toon(frameColor, `bikeFrame_${frameColor}`);
  const basketWireMat = mats.toon('#5e6670', 'bikeBasketWire');
  const seatMat = mats.toon('#5c3b24', 'bikeSeat');
  const gripMat = mats.toon('#25272b', 'bikeGrip');
  const brassMat = mats.toon('#dfb654', 'bikeBrass');
  const lampGlassMat = mats.toon('#fff6d6', 'bikeHeadlamp');
  const reflectorMat = mats.toon('#e03b32', 'bikeReflector');

  // Root transform: parked position (x, 0, z), yaw rotY, subtle natural kickstand lean
  const rootMat = new THREE.Matrix4().compose(
    new THREE.Vector3(x, 0, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  const leanMat = new THREE.Matrix4().makeRotationZ(0.065);
  const bikeMat = new THREE.Matrix4().multiplyMatrices(rootMat, leanMat);

  const tmpLocal = new THREE.Matrix4();
  const tmpFinal = new THREE.Matrix4();
  const tmpVecA = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  const pushPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ) => {
    tmpLocal.compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    tmpFinal.multiplyMatrices(bikeMat, tmpLocal);
    geo.applyMatrix4(tmpFinal);
    batch.add(geo, mat, 0, 0, 0, 0, 0, 0, outline);
  };

  const pushTube = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    r: number,
    mat: THREE.Material,
    segs = 7
  ) => {
    tmpVecA.set(x0, y0, z0);
    tmpVecB.set(x1, y1, z1);
    tmpDir.subVectors(tmpVecB, tmpVecA);
    const len = tmpDir.length();
    if (len < 0.002) return;
    tmpMid.addVectors(tmpVecA, tmpVecB).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(upAxis, tmpDir.normalize());
    tmpLocal.compose(tmpMid, tmpQuat, new THREE.Vector3(1, 1, 1));
    tmpFinal.multiplyMatrices(bikeMat, tmpLocal);
    const geo = new THREE.CylinderGeometry(r, r, len, segs);
    geo.applyMatrix4(tmpFinal);
    batch.add(geo, mat);
  };

  const wheelY = 0.335;
  const frontZ = 0.54;
  const rearZ = -0.54;

  // 1. Front & Rear Spoked Wheels + Tires + Alloy Rims + Curved Fenders
  for (const wz of [frontZ, rearZ]) {
    // Rubber Torus Tire (outer radius 0.305 + 0.030 = 0.335 -> rests flush on y = 0!)
    pushPart(new THREE.TorusGeometry(0.305, 0.03, 8, 20), tireMat, 0, wheelY, wz, 0, Math.PI / 2, 0);
    // Brushed Alloy Rim
    pushPart(new THREE.TorusGeometry(0.272, 0.011, 6, 18), rimMat, 0, wheelY, wz, 0, Math.PI / 2, 0);
    // Center Hub Cylinder
    pushPart(new THREE.CylinderGeometry(0.024, 0.024, 0.072, 10), chromeMat, 0, wheelY, wz, 0, 0, Math.PI / 2);
    // 4 Crossed Stainless Wire Spokes (8 spoke radii)
    for (let s = 0; s < 4; s++) {
      const ang = (s * Math.PI) / 4;
      pushPart(new THREE.CylinderGeometry(0.004, 0.004, 0.53, 4), chromeMat, 0, wheelY, wz, ang, 0, 0);
    }
    // Curved Painted Steel Mudguard / Fender hugging top arc of wheel
    const fenderStart = wz > 0 ? Math.PI * 0.12 : Math.PI * 0.02;
    pushPart(
      new THREE.TorusGeometry(0.342, 0.018, 6, 14, Math.PI * 0.82),
      frameMat,
      0,
      wheelY,
      wz,
      0,
      Math.PI / 2,
      fenderStart
    );
  }

  // 2. Classic Step-Through Mamachari Tubular Frame
  // Head tube
  pushTube(0, 0.64, 0.43, 0, 0.84, 0.37, 0.022, frameMat, 8);
  // Twin front fork blades down to front axle
  pushTube(-0.04, 0.64, 0.43, -0.04, wheelY, frontZ, 0.014, frameMat, 6);
  pushTube(0.04, 0.64, 0.43, 0.04, wheelY, frontZ, 0.014, frameMat, 6);
  // Graceful double curved step-through down tubes (head tube -> mid bend -> bottom bracket)
  pushTube(0, 0.78, 0.39, 0, 0.52, 0.16, 0.017, frameMat, 7);
  pushTube(0, 0.52, 0.16, 0, 0.31, -0.04, 0.017, frameMat, 7);
  pushTube(0, 0.67, 0.42, 0, 0.43, 0.18, 0.014, frameMat, 7);
  pushTube(0, 0.43, 0.18, 0, 0.31, -0.04, 0.014, frameMat, 7);
  // Seat tube (bottom bracket -> seat collar)
  pushTube(0, 0.31, -0.04, 0, 0.74, -0.22, 0.018, frameMat, 8);
  // Twin rear stays (chain stays & seat stays to rear axle)
  for (const sx of [-0.042, 0.042]) {
    pushTube(sx * 0.6, 0.31, -0.04, sx, wheelY, rearZ, 0.011, frameMat, 6);
    pushTube(sx * 0.5, 0.70, -0.20, sx, wheelY, rearZ, 0.011, frameMat, 6);
  }

  // 3. Enclosed Painted Chain Guard + Crankset & Pedals
  pushPart(new THREE.CylinderGeometry(0.088, 0.088, 0.032, 12), frameMat, -0.052, 0.31, -0.04, 0, 0, Math.PI / 2);
  pushPart(new THREE.BoxGeometry(0.032, 0.11, 0.52), frameMat, -0.052, 0.32, -0.29);
  pushPart(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 10), frameMat, -0.052, wheelY, rearZ, 0, 0, Math.PI / 2);
  // Crank arms + black flat pedals
  pushTube(0.05, 0.31, -0.04, 0.08, 0.18, -0.01, 0.011, chromeMat, 6);
  pushPart(new THREE.BoxGeometry(0.085, 0.022, 0.065), gripMat, 0.12, 0.18, -0.01);
  pushTube(-0.06, 0.31, -0.04, -0.09, 0.44, -0.07, 0.011, chromeMat, 6);
  pushPart(new THREE.BoxGeometry(0.085, 0.022, 0.065), gripMat, -0.13, 0.44, -0.07);

  // 4. Swept Chrome Cruiser Handlebars, Rubber Grips, Brake Levers & Brass Bell
  pushTube(0, 0.84, 0.37, 0, 0.99, 0.33, 0.014, chromeMat, 8); // Stem
  pushTube(-0.22, 1.00, 0.32, 0.22, 1.00, 0.32, 0.013, chromeMat, 8); // Center bar
  // Swept-back grip bars
  pushTube(-0.22, 1.00, 0.32, -0.28, 0.98, 0.17, 0.013, chromeMat, 7);
  pushTube(0.22, 1.00, 0.32, 0.28, 0.98, 0.17, 0.013, chromeMat, 7);
  // Black textured rubber grips + brake levers
  pushTube(-0.24, 0.993, 0.27, -0.285, 0.978, 0.16, 0.019, gripMat, 8);
  pushTube(0.24, 0.993, 0.27, 0.285, 0.978, 0.16, 0.019, gripMat, 8);
  pushTube(-0.23, 0.97, 0.26, -0.27, 0.95, 0.19, 0.006, chromeMat, 5);
  pushTube(0.23, 0.97, 0.26, 0.27, 0.95, 0.19, 0.006, chromeMat, 5);
  // Shiny brass bell dome on right bar
  pushPart(new THREE.SphereGeometry(0.024, 8, 6), brassMat, -0.17, 1.022, 0.31);

  // 5. Open Wire-Grid Front Shopping Basket (transparent lattice, NOT a solid box!)
  const bCx = 0;
  const bCy = 0.77;
  const bCz = 0.56;
  const bW = 0.32;
  const bH = 0.22;
  const bD = 0.24;
  // Solid bottom basket floor tray
  pushPart(new THREE.BoxGeometry(bW - 0.02, 0.016, bD - 0.02), basketWireMat, bCx, bCy - bH * 0.5, bCz);
  // Top rim & mid-rail wire rectangles
  for (const ry of [bCy + bH * 0.5, bCy + 0.01]) {
    pushTube(-bW * 0.5, ry, bCz - bD * 0.5, bW * 0.5, ry, bCz - bD * 0.5, 0.007, basketWireMat, 5);
    pushTube(-bW * 0.5, ry, bCz + bD * 0.5, bW * 0.5, ry, bCz + bD * 0.5, 0.007, basketWireMat, 5);
    pushTube(-bW * 0.5, ry, bCz - bD * 0.5, -bW * 0.5, ry, bCz + bD * 0.5, 0.007, basketWireMat, 5);
    pushTube(bW * 0.5, ry, bCz - bD * 0.5, bW * 0.5, ry, bCz + bD * 0.5, 0.007, basketWireMat, 5);
  }
  // Vertical corner & intermediate wire ribs
  for (const bx of [-bW * 0.5, 0, bW * 0.5]) {
    pushTube(bx, bCy - bH * 0.5, bCz + bD * 0.5, bx, bCy + bH * 0.5, bCz + bD * 0.5, 0.006, basketWireMat, 5);
    pushTube(bx, bCy - bH * 0.5, bCz - bD * 0.5, bx, bCy + bH * 0.5, bCz - bD * 0.5, 0.006, basketWireMat, 5);
  }
  for (const bx of [-bW * 0.5, bW * 0.5]) {
    pushTube(bx, bCy - bH * 0.5, bCz, bx, bCy + bH * 0.5, bCz, 0.006, basketWireMat, 5);
  }
  // Chrome basket support strut to front hub
  pushTube(0, bCy - bH * 0.5, bCz - 0.02, 0, 0.64, 0.43, 0.008, chromeMat, 5);

  // 6. Brown Leather Sprung Saddle + Chrome Seatpost
  pushTube(0, 0.72, -0.21, 0, 0.85, -0.25, 0.013, chromeMat, 7);
  pushPart(new THREE.BoxGeometry(0.18, 0.052, 0.16), seatMat, 0, 0.88, -0.29);
  pushPart(new THREE.BoxGeometry(0.095, 0.044, 0.13), seatMat, 0, 0.875, -0.18);
  for (const sx of [-0.045, 0.045]) {
    pushPart(new THREE.CylinderGeometry(0.015, 0.015, 0.045, 6), chromeMat, sx, 0.835, -0.32);
  }

  // 7. Chrome Rear Luggage Rack, Dynamo Headlamp, Red Tail Reflector & Grounded Kickstand
  // Rear luggage rack deck & support stays
  for (const rx of [-0.085, 0.085]) {
    pushTube(rx, 0.71, -0.33, rx, 0.71, -0.78, 0.009, chromeMat, 6);
    pushTube(rx, 0.71, -0.72, rx * 0.52, wheelY, rearZ, 0.008, chromeMat, 5);
  }
  for (const rz of [-0.36, -0.56, -0.76]) {
    pushTube(-0.085, 0.71, rz, 0.085, 0.71, rz, 0.008, chromeMat, 5);
  }
  // Front chrome dynamo headlamp + lens
  pushPart(new THREE.CylinderGeometry(0.032, 0.024, 0.075, 10), chromeMat, 0.055, 0.62, 0.52, Math.PI / 2, 0, 0);
  pushPart(new THREE.CylinderGeometry(0.029, 0.029, 0.012, 10), lampGlassMat, 0.055, 0.62, 0.56, Math.PI / 2, 0, 0);
  // Red rear reflector on rear fender
  pushPart(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 8), reflectorMat, 0, 0.45, -0.87, Math.PI / 2, 0, 0);
  // Angled metal kickstand touching y = 0 flush!
  pushTube(0.04, wheelY, rearZ, 0.19, 0.005, rearZ - 0.12, 0.009, chromeMat, 6);
}

/**
 * Adds a classic Japanese red street postbox (yuubin posuto).
 */
export function addPostbox(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  z: number,
  rotY = 0
): void {
  const redMat = mats.toon('#d93b32', 'postboxRed');
  const darkMat = mats.toon('#2d2b2a', 'postSlot');
  batch.addCylinder(0.12, 0.14, 0.75, 8, redMat, x, 0.375, z);
  batch.addBox(0.46, 0.62, 0.42, redMat, x, 1.02, z, 0, rotY, 0, true);
  batch.addBox(0.52, 0.08, 0.48, redMat, x, 1.35, z, 0, rotY, 0);
  batch.addBox(0.28, 0.06, 0.05, darkMat, x + Math.sin(rotY) * 0.21, 1.15, z + Math.cos(rotY) * 0.21, 0, rotY, 0);
}

/**
 * Adds a Japanese neighborhood garbage collection station (blue bird-net over yellow bags).
 */
export function addGarbageStation(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  z: number,
  rotY = 0
): void {
  const bagMat = mats.toon('#efe6a8', 'trashBag');
  const netMat = mats.toon('#4789c7', 'trashNet');
  const signMat = mats.toon('#e8e4d8', 'trashSign');
  const postMat = mats.toon('#5e646c', 'trashSignPost');
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const loc = (lx: number, lz: number): [number, number] => [
    x + lx * cosR + lz * sinR,
    z - lx * sinR + lz * cosR,
  ];
  // Compact curb-friendly depth (0.60m) with properly rotated bags & back sign facing +Z
  batch.addBox(1.12, 0.52, 0.60, netMat, x, 0.26, z, 0, rotY, 0, true);
  const [b1x, b1z] = loc(-0.24, 0.02);
  const [b2x, b2z] = loc(0.26, 0.04);
  const [sx, sz] = loc(0, -0.32);
  batch.addBox(0.40, 0.40, 0.38, bagMat, b1x, 0.21, b1z, 0, rotY + 0.28, 0);
  batch.addBox(0.38, 0.36, 0.36, bagMat, b2x, 0.19, b2z, 0, rotY - 0.22, 0);
  batch.addCylinder(0.022, 0.022, 0.86, 6, postMat, sx, 0.43, sz);
  batch.addBox(0.46, 0.32, 0.04, signMat, sx, 0.84, sz, 0, rotY, 0);
}

/**
 * Adds a cartoon Japanese sedan or kei-car (e.g. Suneo's purple sedan 4.2x1.8x1.4m).
 */
export function addCartoonCar(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  z: number,
  rotY: number,
  bodyColor: string,
  isKei = false,
  colliders?: ColliderBox[]
): void {
  // Authentic Japanese vehicle proportions:
  // Kei tall-wagon (Suzuki WagonR / Honda N-Box): 3.38m x 1.48m x 1.62m
  // Japanese suburban sedan (Toyota Corolla / Crown): 4.38m x 1.74m x 1.44m
  const len = isKei ? 3.38 : 4.38;
  const wid = isKei ? 1.50 : 1.74;
  const h = isKei ? 1.60 : 1.44;

  const paintMat = mats.toon(bodyColor, `carBody_${bodyColor}`);
  const bumperMat = mats.toon(isKei ? bodyColor : '#34383e', `carBumper_${isKei ? bodyColor : 'dark'}`);
  const trimBlackMat = mats.toon('#26292e', 'carTrimBlack');
  const chassisMat = mats.toon('#1c1f24', 'carChassis');
  const chromeMat = mats.toon('#cfd6de', 'carChrome');
  const glassMat = mats.windowGlass('#4d6b84');
  const tireMat = mats.toon('#222428', 'carTire');
  const rimMat = mats.toon('#d2d7de', 'carAlloyRim');
  const lampMat = mats.emissive('#fff7d6', 0.45);
  const amberMat = mats.toon('#e89428', 'carTurnSignal');
  const tailMat = mats.emissive('#d93832', 0.32);
  const plateMat = mats.carLicensePlate(isKei);

  const fx = Math.sin(rotY);
  const fz = Math.cos(rotY);
  const rx = Math.cos(rotY);
  const rz = -Math.sin(rotY);
  const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + rx * lx + fx * lz,
    ly,
    z + rz * lx + fz * lz,
  ];

  // 1. Dark undercarriage chassis & wheel arch liner recesses
  const [chX, chY, chZ] = pt(0, 0.28, 0);
  batch.addBox(wid - 0.16, 0.16, len - 0.24, chassisMat, chX, chY, chZ, 0, rotY, 0);

  // 2. Sculpted Lower Beltline Body + Sloped Front Hood (Bonnet) + Rear Deck / Tailgate
  const beltY = isKei ? 0.60 : 0.56;
  const beltH = isKei ? 0.52 : 0.46;
  const bodyCenterZ = isKei ? -0.06 : -0.08;
  const bodyMainLen = isKei ? len - 0.36 : len - 0.52;
  const [bX, bY, bZ] = pt(0, beltY, bodyCenterZ);
  batch.addBox(wid, beltH, bodyMainLen, paintMat, bX, bY, bZ, 0, rotY, 0, true);

  // Tapered sculpted front hood (bonnet) angling cleanly down toward the grille
  const hoodLen = isKei ? 0.68 : 1.12;
  const hoodZ = len * 0.5 - hoodLen * 0.5 - 0.08;
  const [hdX, hdY, hdZ] = pt(0, isKei ? 0.78 : 0.73, hoodZ);
  batch.addBox(wid - 0.06, 0.16, hoodLen, paintMat, hdX, hdY, hdZ, 0.14 * fz, rotY, -0.14 * fx, true);
  // Lower front nose apron
  const [nsX, nsY, nsZ] = pt(0, 0.50, len * 0.5 - 0.22);
  batch.addBox(wid - 0.04, 0.38, 0.36, paintMat, nsX, nsY, nsZ, 0, rotY, 0, true);

  // Sculpted rear trunk deck (Sedan) or upright rear tailgate (Kei)
  if (!isKei) {
    const [trX, trY, trZ] = pt(0, 0.72, -len * 0.5 + 0.48);
    batch.addBox(wid - 0.06, 0.24, 0.84, paintMat, trX, trY, trZ, -0.05 * fz, rotY, 0.05 * fx, true);
  }

  // 3. Wrap-Around Front & Rear Bumpers + Lower Air Intake + Chrome Grille & Emblem
  const [fbX, fbY, fbZ] = pt(0, 0.35, len * 0.5 - 0.04);
  batch.addBox(wid + 0.03, 0.22, 0.18, bumperMat, fbX, fbY, fbZ, 0, rotY, 0, true);
  const [rbX, rbY, rbZ] = pt(0, 0.35, -len * 0.5 + 0.04);
  batch.addBox(wid + 0.03, 0.22, 0.18, bumperMat, rbX, rbY, rbZ, 0, rotY, 0, true);
  // Dark lower front air dam intake grille
  const [aiX, aiY, aiZ] = pt(0, 0.32, len * 0.5 + 0.045);
  batch.addBox(wid * 0.56, 0.11, 0.03, trimBlackMat, aiX, aiY, aiZ, 0, rotY, 0);
  // Upper front radiator grille with horizontal chrome bar & center emblem badge
  const [grX, grY, grZ] = pt(0, isKei ? 0.60 : 0.56, len * 0.5 - 0.01);
  batch.addBox(wid * 0.48, 0.16, 0.05, trimBlackMat, grX, grY, grZ, 0, rotY, 0);
  batch.addBox(wid * 0.44, 0.028, 0.06, chromeMat, grX, grY + 0.02, grZ, 0, rotY, 0);
  batch.addBox(wid * 0.44, 0.022, 0.06, chromeMat, grX, grY - 0.03, grZ, 0, rotY, 0);
  batch.addBox(0.08, 0.075, 0.07, chromeMat, grX, grY + 0.01, grZ, 0, rotY, 0);

  // 4. Sculpted Greenhouse Cabin + Sloped Windshield & Rear Glass + Black A/B/C Pillars + Roof Panel
  const cabTopLen = isKei ? len * 0.62 : len * 0.42;
  const cabBaseLen = isKei ? len * 0.72 : len * 0.56;
  const cabZ = isKei ? -0.26 : -0.18;
  const cabH = isKei ? 0.66 : 0.54;
  const cabBaseY = isKei ? 0.86 : 0.79;
  const roofY = cabBaseY + cabH;
  const cabW = wid - 0.18;

  // Inner dark greenhouse glass cabin volume
  const [cgX, cgY, cgZ] = pt(0, cabBaseY + cabH * 0.48, cabZ);
  batch.addBox(cabW, cabH - 0.04, cabTopLen + 0.04, glassMat, cgX, cgY, cgZ, 0, rotY, 0);
  // Angled front windshield pane + outer dark pillar trim
  const wsZ = cabZ + cabTopLen * 0.5 + (cabBaseLen - cabTopLen) * 0.25;
  const wsAngle = isKei ? 0.36 : 0.56;
  const wsLen = cabH / Math.cos(wsAngle);
  const [wsX, wsY, wsZ2] = pt(0, cabBaseY + cabH * 0.48, wsZ);
  batch.addBox(cabW - 0.02, wsLen * 0.96, 0.045, glassMat, wsX, wsY, wsZ2, -wsAngle * fz, rotY, wsAngle * fx);
  // Left & right A-pillars framing windshield
  for (const side of [-1, 1]) {
    const [apX, apY, apZ] = pt(side * (cabW * 0.5), cabBaseY + cabH * 0.48, wsZ);
    batch.addBox(0.065, wsLen, 0.07, paintMat, apX, apY, apZ, -wsAngle * fz, rotY, wsAngle * fx);
  }
  // Angled rear window pane + C-pillars
  const rwAngle = isKei ? 0.16 : 0.52;
  const rwZ = cabZ - cabTopLen * 0.5 - (cabBaseLen - cabTopLen) * 0.25;
  const rwLen = cabH / Math.cos(rwAngle);
  const [rwX, rwY, rwZ2] = pt(0, cabBaseY + cabH * 0.48, rwZ);
  batch.addBox(cabW - 0.02, rwLen * 0.96, 0.045, glassMat, rwX, rwY, rwZ2, rwAngle * fz, rotY, -rwAngle * fx);
  for (const side of [-1, 1]) {
    const [cpX, cpY, cpZ] = pt(side * (cabW * 0.5), cabBaseY + cabH * 0.48, rwZ);
    batch.addBox(0.085, rwLen, 0.09, paintMat, cpX, cpY, cpZ, rwAngle * fz, rotY, -rwAngle * fx);
    // Black center B-pillar separating front & rear door glass
    const [bpX, bpY, bpZ] = pt(side * (cabW * 0.5 + 0.008), cabBaseY + cabH * 0.48, cabZ + 0.04);
    batch.addBox(0.035, cabH, 0.095, trimBlackMat, bpX, bpY, bpZ, 0, rotY, 0);
  }
  // Sculpted body-colored roof panel + subtle black roof rails / shark-fin antenna
  const [rfX, rfY, rfZ] = pt(0, roofY, cabZ);
  batch.addBox(cabW + 0.06, 0.085, cabTopLen + 0.14, paintMat, rfX, rfY, rfZ, 0, rotY, 0, true);
  const [anX, anY, anZ] = pt(0, roofY + 0.08, cabZ - cabTopLen * 0.35);
  batch.addBox(0.04, 0.10, 0.14, trimBlackMat, anX, anY, anZ, 0, rotY, 0);

  // 5. Side Wing Mirrors (ドアミラー), Chrome Door Handles, Side Trim Molding & Wipers
  for (const side of [-1, 1]) {
    const mirrorZ = cabZ + cabTopLen * 0.5 + 0.04;
    const [msX, msY, msZ] = pt(side * (wid * 0.5 + 0.06), cabBaseY + 0.04, mirrorZ);
    batch.addBox(0.14, 0.04, 0.05, trimBlackMat, msX, msY, msZ, 0, rotY, 0);
    const [mhX, mhY, mhZ] = pt(side * (wid * 0.5 + 0.12), cabBaseY + 0.08, mirrorZ);
    batch.addBox(0.13, 0.10, 0.09, paintMat, mhX, mhY, mhZ, 0, rotY, 0, true);
    // Black horizontal protective side door molding strip
    const [smX, smY, smZ] = pt(side * (wid * 0.5 + 0.008), 0.48, bodyCenterZ);
    batch.addBox(0.02, 0.045, bodyMainLen * 0.72, trimBlackMat, smX, smY, smZ, 0, rotY, 0);
    // Front & rear horizontal door handles
    for (const hz of [cabZ + 0.24, cabZ - 0.42]) {
      const [dhX, dhY, dhZ] = pt(side * (wid * 0.5 + 0.015), cabBaseY - 0.12, hz);
      batch.addBox(0.03, 0.035, 0.14, chromeMat, dhX, dhY, dhZ, 0, rotY, 0);
    }
  }
  // Windshield wipers tucked at cowl base
  for (const wx of [-0.26, 0.22]) {
    const [wpX, wpY, wpZ] = pt(wx, cabBaseY + 0.03, wsZ + 0.14);
    batch.addBox(0.38, 0.02, 0.025, trimBlackMat, wpX, wpY, wpZ, 0, rotY, 0.12);
  }

  // 6. Crystal Headlights + Amber Turn Signals + 3-Band Taillights + Japanese License Plates + Exhaust Pipe
  for (const side of [-1, 1]) {
    // Headlight + outer amber turn indicator
    const [hlX, hlY, hlZ] = pt(side * (wid * 0.35), isKei ? 0.61 : 0.57, len * 0.5 - 0.01);
    batch.addBox(0.28, 0.15, 0.07, lampMat, hlX, hlY, hlZ, 0, rotY, 0);
    const [tiX, tiY, tiZ] = pt(side * (wid * 0.46), isKei ? 0.61 : 0.57, len * 0.5 - 0.04);
    batch.addBox(0.09, 0.13, 0.11, amberMat, tiX, tiY, tiZ, 0, rotY, 0);
    // Rear 3-band taillight cluster (red brake + amber blinker + white reverse strip)
    const [tlX, tlY, tlZ] = pt(side * (wid * 0.36), isKei ? 0.66 : 0.62, -len * 0.5 + 0.01);
    batch.addBox(0.30, 0.16, 0.07, tailMat, tlX, tlY, tlZ, 0, rotY, 0);
    batch.addBox(0.11, 0.05, 0.078, amberMat, tlX, tlY + 0.035, tlZ, 0, rotY, 0);
    batch.addBox(0.10, 0.045, 0.078, chromeMat, tlX, tlY - 0.035, tlZ, 0, rotY, 0);
  }
  // Authentic Japanese yellow Kei / white Sedan license plates on front & rear!
  const [fpX, fpY, fpZ] = pt(0, 0.37, len * 0.5 + 0.06);
  batch.addBox(0.34, 0.17, 0.02, plateMat, fpX, fpY, fpZ, 0, rotY, 0);
  const [rpX, rpY, rpZ] = pt(0, isKei ? 0.42 : 0.54, -len * 0.5 - 0.025);
  batch.addBox(0.34, 0.17, 0.02, plateMat, rpX, rpY, rpZ, 0, rotY + Math.PI, 0);
  // Chrome exhaust tailpipe under rear right bumper
  const [exX, exY, exZ] = pt(wid * 0.30, 0.22, -len * 0.5 - 0.02);
  batch.addCylinder(0.032, 0.032, 0.18, 8, chromeMat, exX, exY, exZ, Math.PI / 2, 0, -rotY);

  // 7. 4 Detailed Wheels (Recessed Fender Arch + Wide Tire Tread + Recessed Alloy Rim + Center Hubcap)
  const wheelZ = isKei ? len * 0.34 : len * 0.31;
  const wheelX = wid * 0.48;
  const wheelR = isKei ? 0.27 : 0.31;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [wx, wy, wz] = pt(sx * wheelX, wheelR, sz * wheelZ);
      // Dark wheel well liner arch framing top of tire
      const [arX, arY, arZ] = pt(sx * (wheelX - 0.02), wheelR + 0.08, sz * wheelZ);
      batch.addBox(0.14, wheelR * 1.1, wheelR * 2.25, chassisMat, arX, arY, arZ, 0, rotY, 0);
      // Rubber tire + recessed alloy rim + center lug-nut cap
      batch.addCylinder(wheelR, wheelR, 0.21, 14, tireMat, wx, wy, wz, 0, rotY, Math.PI / 2);
      batch.addCylinder(wheelR * 0.62, wheelR * 0.62, 0.225, 10, rimMat, wx, wy, wz, 0, rotY, Math.PI / 2);
      batch.addCylinder(wheelR * 0.22, wheelR * 0.22, 0.235, 8, trimBlackMat, wx, wy, wz, 0, rotY, Math.PI / 2);
    }
  }

  if (colliders) {
    const cosR = Math.abs(Math.cos(rotY));
    const sinR = Math.abs(Math.sin(rotY));
    const hx = (wid * cosR + len * sinR) * 0.5;
    const hz = (wid * sinR + len * cosR) * 0.5;
    colliders.push({
      minX: x - hx,
      maxX: x + hx,
      minY: 0,
      maxY: h,
      minZ: z - hz,
      maxZ: z + hz,
    });
  }
}

/**
 * Adds a stone Japanese garden lantern (toro) for shrines and Suneo's koi garden.
 */
export function addStoneLantern(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x: number,
  y: number,
  z: number,
  scale = 1.0
): void {
  const stoneMat = mats.toon('#b5b2a8', 'stoneLantern');
  const glowMat = mats.toon('#fff0b5', 'lanternGlow');
  batch.addBox(0.55 * scale, 0.2 * scale, 0.55 * scale, stoneMat, x, y + 0.1 * scale, z, 0, 0, 0, true);
  batch.addCylinder(0.14 * scale, 0.18 * scale, 0.72 * scale, 6, stoneMat, x, y + 0.56 * scale, z);
  batch.addBox(0.42 * scale, 0.38 * scale, 0.42 * scale, glowMat, x, y + 1.06 * scale, z);
  batch.addBox(0.48 * scale, 0.08 * scale, 0.48 * scale, stoneMat, x, y + 0.88 * scale, z);
  batch.addCylinder(0.1 * scale, 0.52 * scale, 0.3 * scale, 4, stoneMat, x, y + 1.38 * scale, z, 0, Math.PI / 4, 0, true);
}

