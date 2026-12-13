import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

let _contactShadowTex = null;
function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.48)');
  grad.addColorStop(0.6, 'rgba(2, 6, 23, 0.18)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  _contactShadowTex = new THREE.CanvasTexture(c);
  return _contactShadowTex;
}

function createRoundedShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createBeveledExtrude(shape, depth, bevel = 0.025, segs = 3) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
    curveSegments: 12
  });
  geo.center();
  return geo;
}

export function buildDetailedCharacter(opts = {}) {
  const {
    skinColor = 0xf4c29f,
    shirtColor = 0x0284c7,
    accentColor = 0x38bdf8,
    pantsColor = 0x1e293b,
    shoeColor = 0xf8fafc,
    hairColor = 0x1e293b,
    outfit = 'hoodie', // 'hoodie' | 'blazer'
    hairStyle = 'swept', // 'swept' | 'parted' | 'bob'
    glasses = false,
    headphones = false,
    withBackpack = false
  } = opts;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft AO contact shadow on ground
  const aoDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false
    })
  );
  aoDisc.rotation.x = -Math.PI / 2;
  aoDisc.position.y = 0.025;
  root.add(aoDisc);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.56, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45, metalness: 0.15 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.42 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.58 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32 });

  // Sculpted Lathe Trouser Leg + Beveled Sneaker
  const legPoints = [
    new THREE.Vector2(0.068, -0.58), // ankle cuff
    new THREE.Vector2(0.082, -0.56),
    new THREE.Vector2(0.095, -0.34), // calf curve
    new THREE.Vector2(0.088, -0.25), // knee taper
    new THREE.Vector2(0.112, -0.05), // upper thigh
    new THREE.Vector2(0.105, 0.03)
  ];
  const legGeo = new THREE.LatheGeometry(legPoints, 16);

  const soleGeo = createBeveledExtrude(createRoundedShape(0.16, 0.28, 0.06), 0.03, 0.015, 2);
  soleGeo.rotateX(Math.PI / 2);

  const shoeUpperShape = new THREE.Shape();
  shoeUpperShape.moveTo(-0.09, -0.02);
  shoeUpperShape.lineTo(0.11, -0.02);
  shoeUpperShape.quadraticCurveTo(0.145, 0.02, 0.09, 0.06);
  shoeUpperShape.lineTo(0.01, 0.1);
  shoeUpperShape.quadraticCurveTo(-0.08, 0.11, -0.1, 0.04);
  shoeUpperShape.closePath();
  const shoeUpperGeo = createBeveledExtrude(shoeUpperShape, 0.11, 0.022, 3);
  shoeUpperGeo.rotateY(-Math.PI / 2);

  const makeLeg = (sideX) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideX, 0.72, 0);

    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.castShadow = true;
    leg.receiveShadow = true;
    hipPivot.add(leg);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.66, 0.045);

    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.position.set(0, -0.025, 0);
    sole.castShadow = true;
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(shoeUpperGeo, shoeMat);
    upper.position.set(0, 0.025, 0);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const tongue = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.08, 0.08, 0.025), 0.02, 0.01, 2),
      accentMat
    );
    tongue.position.set(0, 0.075, 0.02);
    tongue.rotation.x = -0.5;
    shoeGroup.add(tongue);

    hipPivot.add(shoeGroup);
    return hipPivot;
  };

  const leftLegPivot = makeLeg(-0.13);
  const rightLegPivot = makeLeg(0.13);
  root.add(leftLegPivot);
  root.add(rightLegPivot);

  // Sculpted Lathe Pelvis & Waistband
  const pelvisPts = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.22, 0.07),
    new THREE.Vector2(0.215, 0.15),
    new THREE.Vector2(0.195, 0.19)
  ];
  const pelvis = new THREE.Mesh(new THREE.LatheGeometry(pelvisPts, 20), pantsMat);
  pelvis.scale.set(1.02, 1, 0.74);
  pelvis.position.set(0, 0.67, 0);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.024, 8, 22), darkMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.0, 0.74, 1.0);
  belt.position.set(0, 0.84, 0);
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(
    createBeveledExtrude(createRoundedShape(0.065, 0.045, 0.012), 0.015, 0.008, 2),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 })
  );
  buckle.position.set(0, 0.84, 0.165);
  bodyGroup.add(buckle);

  // Sculpted Lathe Torso (slim waist -> ribcage -> broad rounded shoulders)
  const torsoPts = [
    new THREE.Vector2(0.205, 0.0),
    new THREE.Vector2(0.235, 0.08),
    new THREE.Vector2(0.215, 0.2),  // waist taper
    new THREE.Vector2(0.255, 0.38), // chest swell
    new THREE.Vector2(0.265, 0.49), // upper shoulders
    new THREE.Vector2(0.18, 0.56),  // shoulder slope
    new THREE.Vector2(0.105, 0.58)  // collar neck hole
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), shirtMat);
  torso.scale.set(1.04, 1, 0.7);
  torso.position.set(0, 0.82, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  if (outfit === 'hoodie') {
    // Curved Tube Hoodie Collar & Draped Hood
    const collarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 1.37, 0.06),
      new THREE.Vector3(-0.14, 1.39, -0.05),
      new THREE.Vector3(0, 1.4, -0.14),
      new THREE.Vector3(0.14, 1.39, -0.05),
      new THREE.Vector3(0.11, 1.37, 0.06)
    ]);
    const collar = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 18, 0.038, 10, false), shirtMat);
    collar.castShadow = true;
    bodyGroup.add(collar);

    const hoodFold = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.24, 0.16, 0.07), 0.08, 0.04, 3),
      shirtMat
    );
    hoodFold.position.set(0, 1.32, -0.18);
    hoodFold.rotation.x = 0.35;
    hoodFold.castShadow = true;
    bodyGroup.add(hoodFold);

    const pocket = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.22, 0.12, 0.03), 0.025, 0.015, 2),
      shirtMat
    );
    pocket.position.set(0, 0.96, 0.165);
    bodyGroup.add(pocket);

    for (const dx of [-0.042, 0.042]) {
      const laceCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx, 1.35, 0.12),
        new THREE.Vector3(dx * 1.15, 1.27, 0.165),
        new THREE.Vector3(dx, 1.18, 0.17)
      ]);
      const lace = new THREE.Mesh(new THREE.TubeGeometry(laceCurve, 10, 0.009, 6, false), soleMat);
      bodyGroup.add(lace);
    }
  } else {
    // Sculpted Blazer Lapels + Crisp Shirt + Lanyard
    const innerShirt = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.14, 0.3, 0.04), 0.04, 0.015, 2),
      soleMat
    );
    innerShirt.position.set(0, 1.2, 0.13);
    bodyGroup.add(innerShirt);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(
        createBeveledExtrude(createRoundedShape(0.065, 0.32, 0.02), 0.025, 0.012, 2),
        accentMat
      );
      lapel.position.set(side * 0.075, 1.2, 0.16);
      lapel.rotation.z = side * 0.2;
      bodyGroup.add(lapel);
    }

    const badge = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.075, 0.105, 0.015), 0.01, 0.006, 2),
      soleMat
    );
    badge.position.set(0.11, 1.04, 0.185);
    bodyGroup.add(badge);
  }

  // Sculpted Lathe Arms + Hands
  const armPts = [
    new THREE.Vector2(0.056, -0.45), // cuff
    new THREE.Vector2(0.068, -0.43),
    new THREE.Vector2(0.072, -0.25), // forearm
    new THREE.Vector2(0.084, -0.08), // bicep
    new THREE.Vector2(0.092, 0.02),
    new THREE.Vector2(0.04, 0.06)    // shoulder dome
  ];
  const armGeo = new THREE.LatheGeometry(armPts, 14);

  const makeArm = (sideX, withWatch = false) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideX, 1.32, 0);

    const sleeve = new THREE.Mesh(armGeo, shirtMat);
    sleeve.castShadow = true;
    shoulderPivot.add(sleeve);

    if (withWatch) {
      const watch = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 8, 16), accentMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.set(0, -0.46, 0.01);
      shoulderPivot.add(watch);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.78);
    hand.position.set(0, -0.51, 0.015);
    hand.castShadow = true;
    shoulderPivot.add(hand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.032, 4, 8), skinMat);
    thumb.position.set(sideX < 0 ? 0.045 : -0.045, -0.49, 0.045);
    thumb.rotation.x = 0.5;
    shoulderPivot.add(thumb);

    return shoulderPivot;
  };

  const leftArmPivot = makeArm(-0.305, true);
  const rightArmPivot = makeArm(0.305, false);
  bodyGroup.add(leftArmPivot);
  bodyGroup.add(rightArmPivot);

  // Sculpted Head & Expressive Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.37, 0);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.095, 0.15, 14), skinMat);
  neck.position.set(0, 0.06, 0);
  headGroup.add(neck);

  // Sculpted Lathe Head Profile (chin -> cheeks -> forehead -> crown)
  const headPts = [
    new THREE.Vector2(0.01, 0.07),
    new THREE.Vector2(0.115, 0.1),  // jawline
    new THREE.Vector2(0.188, 0.18), // lower cheeks
    new THREE.Vector2(0.215, 0.28), // temples
    new THREE.Vector2(0.2, 0.39),   // forehead
    new THREE.Vector2(0.135, 0.47), // crown
    new THREE.Vector2(0.0, 0.495)
  ];
  const head = new THREE.Mesh(new THREE.LatheGeometry(headPts, 24), skinMat);
  head.scale.set(0.96, 1.0, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Ears & Nose
  for (const ex of [-0.205, 0.205]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
    ear.scale.set(0.45, 1.05, 0.72);
    ear.position.set(ex, 0.265, -0.01);
    headGroup.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), skinMat);
  nose.scale.set(0.82, 0.95, 1.25);
  nose.position.set(0, 0.255, 0.21);
  headGroup.add(nose);

  // Expressive Eyes + Sclera + Catchlights + Animated Eyelids + Subtle Smile
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.2 });
  const eyelids = [];
  for (const ex of [-0.076, 0.076]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), whiteMat);
    sclera.scale.set(1.05, 1.15, 0.55);
    sclera.position.set(ex, 0.295, 0.184);
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), irisMat);
    pupil.scale.set(1, 1.05, 0.65);
    pupil.position.set(ex, 0.295, 0.195);
    headGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), whiteMat);
    glint.position.set(ex + 0.008, 0.304, 0.207);
    headGroup.add(glint);

    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      skinMat
    );
    lid.scale.set(1.08, 0.25, 0.65);
    lid.position.set(ex, 0.318, 0.186);
    headGroup.add(lid);
    eyelids.push(lid);

    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - 0.035, 0.342, 0.186),
      new THREE.Vector3(ex, 0.354, 0.194),
      new THREE.Vector3(ex + 0.035, 0.342, 0.186)
    ]);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.009, 6, false), hairMat);
    headGroup.add(brow);
  }

  // Smile Curve
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.042, 0.198, 0.182),
    new THREE.Vector3(0, 0.186, 0.195),
    new THREE.Vector3(0.042, 0.198, 0.182)
  ]);
  const smileMat = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.6 });
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 8, 0.007, 6, false), smileMat));

  // Sculpted Hair Cap + Flowing Tube Strands
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCrown.scale.set(0.98, 1.04, 1.02);
  hairCrown.position.set(0, 0.3, -0.015);
  hairCrown.rotation.x = -0.22;
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  const addHairLock = (pts, radius = 0.042) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, radius, 8, false), hairMat);
    lock.castShadow = true;
    headGroup.add(lock);
  };

  if (hairStyle === 'swept') {
    addHairLock([
      new THREE.Vector3(-0.14, 0.45, 0.06),
      new THREE.Vector3(-0.02, 0.49, 0.16),
      new THREE.Vector3(0.14, 0.43, 0.15),
      new THREE.Vector3(0.2, 0.36, 0.08)
    ], 0.048);
    addHairLock([
      new THREE.Vector3(-0.1, 0.42, 0.12),
      new THREE.Vector3(0.02, 0.44, 0.19),
      new THREE.Vector3(0.15, 0.38, 0.14)
    ], 0.036);
  } else if (hairStyle === 'bob') {
    for (const sx of [-0.18, 0.18]) {
      addHairLock([
        new THREE.Vector3(sx * 0.7, 0.44, 0.05),
        new THREE.Vector3(sx * 1.12, 0.32, 0.02),
        new THREE.Vector3(sx * 1.05, 0.16, -0.06)
      ], 0.056);
    }
    const backBob = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.14, 8, 14), hairMat);
    backBob.position.set(0, 0.25, -0.1);
    headGroup.add(backBob);
  } else {
    addHairLock([
      new THREE.Vector3(-0.14, 0.44, 0.08),
      new THREE.Vector3(-0.05, 0.48, 0.16),
      new THREE.Vector3(0.06, 0.43, 0.15)
    ], 0.042);
    addHairLock([
      new THREE.Vector3(0.04, 0.46, 0.04),
      new THREE.Vector3(0.15, 0.44, 0.12),
      new THREE.Vector3(0.19, 0.35, 0.08)
    ], 0.038);
  }

  // Glasses
  if (glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.25 });
    for (const gx of [-0.076, 0.076]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 8, 18), frameMat);
      rim.position.set(gx, 0.295, 0.205);
      headGroup.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.012), frameMat);
    bridge.position.set(0, 0.3, 0.205);
    headGroup.add(bridge);
  }

  // Sculpted Over-Ear Headphones (Curved Tube Arch + Contoured Cushions)
  if (headphones) {
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.85
    });
    const bandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.29, 0),
      new THREE.Vector3(-0.19, 0.51, 0),
      new THREE.Vector3(0, 0.56, 0),
      new THREE.Vector3(0.19, 0.51, 0),
      new THREE.Vector3(0.24, 0.29, 0)
    ]);
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bandCurve, 22, 0.022, 10, false), bandMat));

    const cupPts = [
      new THREE.Vector2(0.06, -0.025),
      new THREE.Vector2(0.082, -0.01),
      new THREE.Vector2(0.08, 0.02),
      new THREE.Vector2(0.055, 0.035),
      new THREE.Vector2(0.0, 0.038)
    ];
    const cupGeo = new THREE.LatheGeometry(cupPts, 16);

    for (const cx of [-0.24, 0.24]) {
      const cup = new THREE.Mesh(cupGeo, bandMat);
      cup.rotation.z = cx > 0 ? -Math.PI / 2 : Math.PI / 2;
      cup.position.set(cx, 0.27, 0);
      headGroup.add(cup);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 16), ledMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(cx + (cx > 0 ? 0.036 : -0.036), 0.27, 0);
      headGroup.add(ring);
    }
  }

  // Beveled Tech Backpack
  let backpack = null;
  if (withBackpack) {
    backpack = new THREE.Group();
    backpack.position.set(0, 1.07, -0.19);

    const packBody = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.32, 0.42, 0.08), 0.1, 0.035, 3),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 })
    );
    packBody.castShadow = true;
    backpack.add(packBody);

    const frontZip = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.24, 0.18, 0.04), 0.04, 0.018, 2),
      new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.6 })
    );
    frontZip.position.set(0, -0.06, -0.075);
    backpack.add(frontZip);

    const glowStrip = new THREE.Mesh(
      createBeveledExtrude(createRoundedShape(0.2, 0.024, 0.01), 0.01, 0.005, 2),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.95 })
    );
    glowStrip.position.set(0, 0.09, -0.09);
    backpack.add(glowStrip);

    backpack.visible = false;
    bodyGroup.add(backpack);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    eyelids,
    backpack
  };
}

export class PlayerController {
  constructor(scene, camera, domElement, cityBuilder, interactables) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.cityBuilder = cityBuilder;
    this.interactables = interactables;

    this.keys = new Set();
    this.clickTarget = null;
    this.pendingInteractable = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.playerRadius = 0.42;
    this.walkSpeed = 6.2;
    this.sprintSpeed = 9.4;
    this.walkCycle = 0;

    // First-Person View & Flashlight state
    this.cameraMode = 'isometric'; // 'isometric' | 'fps'
    this.fpsLook = { yaw: -Math.PI * 0.5, pitch: -0.04, bobOffset: 0 };
    this.flashlightOn = false;
    this.virtualMove = { x: 0, y: 0, sprint: false };
    this._fpsDragLook = { active: false, moved: false, lastX: 0, lastY: 0, pointerId: null };

    this._buildMesh();
    this._buildFlashlight();
    this._buildClickMarker();
    this._bindEvents();
  }

  _buildFlashlight() {
    this.flashlight = new THREE.SpotLight(0xfef9c3, 0, 26, Math.PI / 5, 0.42, 1.3);
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
  }

  _buildMesh() {
    this.rig = buildDetailedCharacter({
      skinColor: 0xf4c29f,
      shirtColor: 0x0284c7,
      accentColor: 0x38bdf8,
      pantsColor: 0x1e293b,
      shoeColor: 0xf8fafc,
      hairColor: 0x0f172a,
      outfit: 'hoodie',
      hairStyle: 'swept',
      glasses: false,
      headphones: true,
      withBackpack: true
    });

    this.group = this.rig.root;
    this.backpack = this.rig.backpack;

    const pos = GameState.get().runtime.playerPos;
    this.group.position.set(pos.x, 0, pos.z);
    this.scene.add(this.group);
  }

  _buildClickMarker() {
    const geo = new THREE.RingGeometry(0.22, 0.36, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8
    });
    this.clickMarker = new THREE.Mesh(geo, mat);
    this.clickMarker.rotation.x = -Math.PI / 2;
    this.clickMarker.position.y = 0.08;
    this.clickMarker.visible = false;
    this.scene.add(this.clickMarker);
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!GameState.get().runtime.uiModalOpen) {
        if (k === 'v') {
          this.toggleCameraMode();
          return;
        }
        if (k === 'f') {
          this.toggleFlashlight();
          return;
        }
      }

      this.keys.add(k);
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.clickTarget = null;
        this.pendingInteractable = null;
        this.clickMarker.visible = false;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    window.addEventListener('mousemove', (e) => {
      if (this.cameraMode !== 'fps' || GameState.get().runtime.uiModalOpen) return;
      if (document.pointerLockElement === this.domElement) {
        this.fpsLook.yaw -= e.movementX * 0.0024;
        this.fpsLook.pitch = Math.max(-1.32, Math.min(1.32, this.fpsLook.pitch - e.movementY * 0.0022));
      }
    });

    this.domElement.addEventListener('pointermove', (e) => {
      if (
        this.cameraMode !== 'fps' ||
        GameState.get().runtime.uiModalOpen ||
        document.pointerLockElement === this.domElement ||
        !this._fpsDragLook.active ||
        this._fpsDragLook.pointerId !== e.pointerId
      ) {
        return;
      }
      const dx = e.clientX - this._fpsDragLook.lastX;
      const dy = e.clientY - this._fpsDragLook.lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        this._fpsDragLook.moved = true;
      }
      this._fpsDragLook.lastX = e.clientX;
      this._fpsDragLook.lastY = e.clientY;
      this.fpsLook.yaw -= dx * 0.0045;
      this.fpsLook.pitch = Math.max(-1.32, Math.min(1.32, this.fpsLook.pitch - dy * 0.004));
    });

    const endDragLook = (e) => {
      if (this._fpsDragLook.active && this._fpsDragLook.pointerId === e.pointerId) {
        const wasTap = !this._fpsDragLook.moved;
        this._fpsDragLook.active = false;
        this._fpsDragLook.pointerId = null;
        if (wasTap && this.cameraMode === 'fps' && !GameState.get().runtime.uiModalOpen) {
          this._triggerCenterInteractable();
        }
      }
    };
    this.domElement.addEventListener('pointerup', endDragLook);
    this.domElement.addEventListener('pointercancel', endDragLook);

    document.addEventListener('pointerlockchange', () => {
      EventBus.emit('camera:pointerlock', {
        locked: document.pointerLockElement === this.domElement,
        mode: this.cameraMode
      });
    });

    this.domElement.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || GameState.get().runtime.uiModalOpen) return;

      if (this.cameraMode === 'fps') {
        if (document.pointerLockElement !== this.domElement) {
          // Try pointer lock safely, and simultaneously enable drag-to-look fallback for touch / iframes
          if (e.pointerType !== 'touch') {
            this._requestPointerLockSafe();
          }
          this._fpsDragLook.active = true;
          this._fpsDragLook.moved = false;
          this._fpsDragLook.lastX = e.clientX;
          this._fpsDragLook.lastY = e.clientY;
          this._fpsDragLook.pointerId = e.pointerId;
          return;
        }
        // In FPS pointer lock, left-click triggers centered looked-at interactable
        this._triggerCenterInteractable();
        return;
      }

      // First check if user clicked an interactable
      const clickedDef = this.interactables.raycastClick(e.clientX, e.clientY);
      if (clickedDef) {
        const dist = Math.hypot(
          this.group.position.x - clickedDef.position.x,
          this.group.position.z - clickedDef.position.z
        );
        if (dist <= clickedDef.radius) {
          this.interactables.trigger(clickedDef);
          return;
        }
        // Walk to interactable and trigger upon arrival
        this.clickTarget = new THREE.Vector3(clickedDef.position.x, 0, clickedDef.position.z);
        this.pendingInteractable = clickedDef;
        this._showMarker(this.clickTarget);
        return;
      }

      // Otherwise raycast walkable ground
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObject(this.cityBuilder.groundWalkableMesh);
      if (hits.length > 0) {
        const pt = hits[0].point;
        this.clickTarget = new THREE.Vector3(pt.x, 0, pt.z);
        this.pendingInteractable = null;
        this._showMarker(this.clickTarget);
      }
    });

    EventBus.on('ui:modal_state', ({ open }) => {
      if (open && document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
    });
    EventBus.on('camera:toggle_mode', () => this.toggleCameraMode());
    EventBus.on('player:toggle_flashlight', () => this.toggleFlashlight());
    EventBus.on('input:virtual_move', ({ x = 0, y = 0, sprint = false }) => {
      this.virtualMove.x = x;
      this.virtualMove.y = y;
      this.virtualMove.sprint = Boolean(sprint);
      if (x !== 0 || y !== 0) {
        this.clickTarget = null;
        this.pendingInteractable = null;
        this.clickMarker.visible = false;
      }
    });

    EventBus.on('state:loaded', (s) => {
      if (s.runtime && s.runtime.playerPos) {
        this.group.position.set(s.runtime.playerPos.x, 0, s.runtime.playerPos.z);
      }
      this.clickTarget = null;
      this.clickMarker.visible = false;
    });

    EventBus.on('state:reset', (s) => {
      this.group.position.set(s.runtime.playerPos.x, 0, s.runtime.playerPos.z);
      this.clickTarget = null;
      this.clickMarker.visible = false;
    });
  }

  _requestPointerLockSafe() {
    try {
      const res = this.domElement.requestPointerLock?.();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Pointer lock unavailable (e.g. touch device or restricted iframe)
    }
  }

  _triggerCenterInteractable() {
    const centerDef = this.interactables.raycastCenter();
    if (centerDef) {
      const dist = Math.hypot(
        this.group.position.x - centerDef.position.x,
        this.group.position.z - centerDef.position.z
      );
      if (dist <= centerDef.radius + 0.8) {
        this.interactables.trigger(centerDef);
      }
    }
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'isometric' ? 'fps' : 'isometric';
    this.group.visible = this.cameraMode !== 'fps';
    this.clickTarget = null;
    this.pendingInteractable = null;
    this.clickMarker.visible = false;
    this._fpsDragLook.active = false;

    if (this.cameraMode === 'fps') {
      this.fpsLook.yaw = this.group.rotation.y + Math.PI;
      this.fpsLook.pitch = -0.04;
      this._requestPointerLockSafe();
    } else if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }

    EventBus.emit('camera:mode_changed', { mode: this.cameraMode });
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 3.8 : 0;
    EventBus.emit('player:flashlight_changed', { on: this.flashlightOn });
  }

  _showMarker(pos) {
    this.clickMarker.position.set(pos.x, 0.08, pos.z);
    this.clickMarker.visible = true;
  }

  getPosition() {
    return this.group.position;
  }

  update(dt) {
    const s = GameState.get();
    this.backpack.visible = Boolean(s.hasPortableLaptop);

    if (s.runtime.uiModalOpen) {
      this.keys.clear();
      return;
    }

    let moveX = 0;
    let moveZ = 0;

    if (this.cameraMode === 'fps') {
      // Camera-relative FPS WASD movement + virtual touch pad + optional Arrow-key look
      let fwd = this.virtualMove.y;
      let strafe = this.virtualMove.x;
      if (this.keys.has('w') || this.keys.has('arrowup')) fwd += 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) fwd -= 1;
      if (this.keys.has('a')) strafe -= 1;
      if (this.keys.has('d')) strafe += 1;
      if (this.keys.has('arrowleft')) this.fpsLook.yaw += 1.8 * dt;
      if (this.keys.has('arrowright')) this.fpsLook.yaw -= 1.8 * dt;

      const sinY = Math.sin(this.fpsLook.yaw);
      const cosY = Math.cos(this.fpsLook.yaw);
      moveX = -sinY * fwd + cosY * strafe;
      moveZ = -cosY * fwd - sinY * strafe;
    } else {
      // Isometric-friendly screen-aligned WASD + virtual touch pad mapped to XZ plane
      if (this.keys.has('w') || this.keys.has('arrowup')) { moveX -= 1; moveZ -= 1; }
      if (this.keys.has('s') || this.keys.has('arrowdown')) { moveX += 1; moveZ += 1; }
      if (this.keys.has('a') || this.keys.has('arrowleft')) { moveX -= 1; moveZ += 1; }
      if (this.keys.has('d') || this.keys.has('arrowright')) { moveX += 1; moveZ -= 1; }
      if (this.virtualMove.x !== 0 || this.virtualMove.y !== 0) {
        moveX += this.virtualMove.x - this.virtualMove.y;
        moveZ += -this.virtualMove.x - this.virtualMove.y;
      }
    }

    let isMoving = false;
    const isSprinting = this.keys.has('shift') || this.virtualMove.sprint;
    const speed = isSprinting ? this.sprintSpeed : this.walkSpeed;

    if (moveX !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveZ);
      moveX = (moveX / len) * speed * dt;
      moveZ = (moveZ / len) * speed * dt;
      isMoving = true;
    } else if (this.clickTarget && this.cameraMode !== 'fps') {
      const dx = this.clickTarget.x - this.group.position.x;
      const dz = this.clickTarget.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (this.pendingInteractable && dist <= this.pendingInteractable.radius * 0.85) {
        const def = this.pendingInteractable;
        this.pendingInteractable = null;
        this.clickTarget = null;
        this.clickMarker.visible = false;
        this.interactables.trigger(def);
      } else if (dist < 0.25) {
        this.clickTarget = null;
        this.clickMarker.visible = false;
      } else {
        moveX = (dx / dist) * speed * dt;
        moveZ = (dz / dist) * speed * dt;
        isMoving = true;
      }
    }

    if (isMoving) {
      this._moveWithCollisions(moveX, moveZ);
      if (this.cameraMode !== 'fps') {
        this.group.rotation.y = Math.atan2(moveX, moveZ);
      } else {
        this.group.rotation.y = this.fpsLook.yaw + Math.PI;
      }

      // Articulated hip/shoulder walking animation + subtle stride bounce
      this.walkCycle += dt * (isSprinting ? 14 : 9.5);
      const swing = Math.sin(this.walkCycle) * (isSprinting ? 0.72 : 0.55);
      this.rig.leftLegPivot.rotation.x = swing;
      this.rig.rightLegPivot.rotation.x = -swing;
      this.rig.leftArmPivot.rotation.x = -swing * 0.68;
      this.rig.rightArmPivot.rotation.x = swing * 0.68;
      this.rig.bodyGroup.position.y = Math.abs(Math.sin(this.walkCycle)) * 0.045;
      this.rig.bodyGroup.rotation.x = isSprinting ? 0.11 : 0.04;
      this.fpsLook.bobOffset = Math.sin(this.walkCycle * 2) * (isSprinting ? 0.045 : 0.025);

      // Subtle energy drain from walking/sprinting
      const energyCost = (isSprinting ? 1.15 : 0.35) * dt;
      if (s.time.speed > 0) {
        GameState.adjustEnergy(-energyCost);
      }
    } else {
      this.rig.leftLegPivot.rotation.x *= 0.8;
      this.rig.rightLegPivot.rotation.x *= 0.8;
      this.rig.leftArmPivot.rotation.x *= 0.8;
      this.rig.rightArmPivot.rotation.x *= 0.8;
      this.rig.bodyGroup.rotation.x *= 0.85;
      this.fpsLook.bobOffset *= 0.82;
      this._idlePhase = (this._idlePhase || 0) + dt * 2.2;
      this.rig.bodyGroup.position.y = Math.sin(this._idlePhase) * 0.012;
    }

    // Natural eye blink cycle
    this._blinkTimer = (this._blinkTimer || 0) + dt;
    if (this._blinkTimer > 3.6) {
      const blinkProg = (this._blinkTimer - 3.6) / 0.14;
      if (blinkProg >= 1) {
        this._blinkTimer = 0;
        this.rig.eyelids.forEach((l) => { l.scale.y = 0.25; });
      } else {
        const sY = 0.25 + Math.sin(blinkProg * Math.PI) * 1.15;
        this.rig.eyelids.forEach((l) => { l.scale.y = sY; });
      }
    }

    // Update Flashlight aim
    if (this.flashlightOn) {
      if (this.cameraMode === 'fps') {
        this.flashlight.position.copy(this.camera.position);
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        this.flashlightTarget.position.copy(this.camera.position).addScaledVector(dir, 12);
      } else {
        this.flashlight.position.set(this.group.position.x, 1.35, this.group.position.z);
        const yaw = this.group.rotation.y;
        this.flashlightTarget.position.set(
          this.group.position.x + Math.sin(yaw) * 10,
          0.3,
          this.group.position.z + Math.cos(yaw) * 10
        );
      }
    }

    // Update runtime player pos & current zone
    s.runtime.playerPos.x = this.group.position.x;
    s.runtime.playerPos.y = this.group.position.y;
    s.runtime.playerPos.z = this.group.position.z;

    const zone = this.cityBuilder.getZoneAt(this.group.position.x, this.group.position.z);
    if (
      s.runtime.currentZone !== zone.name ||
      s.runtime.inCafeZone !== zone.inCafe ||
      s.runtime.inOfficeZone !== zone.inOffice
    ) {
      s.runtime.currentZone = zone.name;
      s.runtime.inCafeZone = zone.inCafe;
      s.runtime.inOfficeZone = zone.inOffice;
      EventBus.emit('player:zone_changed', zone);
    }
  }

  _moveWithCollisions(dx, dz) {
    const r = this.playerRadius;
    const pos = this.group.position;

    // Try X axis
    const nextX = pos.x + dx;
    if (!this._collides(nextX, pos.z, r)) {
      pos.x = nextX;
    }

    // Try Z axis
    const nextZ = pos.z + dz;
    if (!this._collides(pos.x, nextZ, r)) {
      pos.z = nextZ;
    }
  }

  _collides(x, z, r) {
    for (const box of this.cityBuilder.colliders) {
      if (
        x + r > box.minX &&
        x - r < box.maxX &&
        z + r > box.minZ &&
        z - r < box.maxZ
      ) {
        return true;
      }
    }
    return false;
  }
}
