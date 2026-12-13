import * as THREE from 'three';
import { buildDetailedCharacter } from '../../js/world/PlayerController.js';

const canvas = document.getElementById('fps-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0x87ceeb, 0.0085);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 280);
scene.add(camera);

// Procedural PMREM studio/sky environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0xdbeafe);
const envSky = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide })
);
envSky.position.y = 12;
envSky.rotation.x = Math.PI / 2;
envScene.add(envSky);
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
pmrem.dispose();

// Lights
const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
sunLight.position.set(25, 38, 20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -38;
sunLight.shadow.camera.right = 38;
sunLight.shadow.camera.top = 38;
sunLight.shadow.camera.bottom = -38;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);

// Tactical Flashlight attached to camera
const flashlight = new THREE.SpotLight(0xfef9c3, 0, 36, Math.PI / 5, 0.42, 1.2);
const flashTarget = new THREE.Object3D();
flashTarget.position.set(0, 0, -10);
camera.add(flashlight);
camera.add(flashTarget);
flashlight.target = flashTarget;

// Sky Dome + Sun + Moon + Stars + Drifting Clouds
const skyUniforms = {
  topColor: { value: new THREE.Color(0x0284c7) },
  horizonColor: { value: new THREE.Color(0xbae6fd) },
  sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.2).normalize() },
  sunGlowColor: { value: new THREE.Color(0xfef08a) },
  sunGlowStrength: { value: 0.45 }
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(180, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vW;
      void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunDir; uniform vec3 sunGlowColor; uniform float sunGlowStrength;
      varying vec3 vW;
      void main() {
        vec3 d = normalize(vW);
        float h = clamp(d.y * 1.15, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.65));
        col += sunGlowColor * pow(max(dot(d, normalize(sunDir)), 0.0), 16.0) * sunGlowStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
scene.add(skyDome);

const sunGroup = new THREE.Group();
sunGroup.add(new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false })));
sunGroup.add(new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.28, fog: false, depthWrite: false })));
scene.add(sunGroup);

const moonGroup = new THREE.Group();
moonGroup.add(new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 20), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })));
moonGroup.add(new THREE.Mesh(new THREE.SphereGeometry(5.6, 18, 18), new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.22, fog: false, depthWrite: false })));
scene.add(moonGroup);

const starCount = 420;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const th = Math.random() * Math.PI * 2;
  const ph = Math.acos(0.15 + Math.random() * 0.85);
  starPos[i * 3] = 160 * Math.sin(ph) * Math.cos(th);
  starPos[i * 3 + 1] = 160 * Math.cos(ph);
  starPos[i * 3 + 2] = 160 * Math.sin(ph) * Math.sin(th);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.2, transparent: true, opacity: 0, fog: false, depthWrite: false });
scene.add(new THREE.Points(starGeo, starMat));

const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, transparent: true, opacity: 0.92 });
const clouds = [];
for (let i = 0; i < 6; i++) {
  const cg = new THREE.Group();
  cg.position.set(-45 + i * 18, 26 + (i % 3) * 3, -30 + (i % 2) * 45);
  for (const [px, py, pz, r] of [[0, 0, 0, 2.3], [-1.9, -0.3, 0.3, 1.6], [2.0, -0.2, -0.3, 1.7], [0.3, 0.7, 0.2, 1.5]]) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.3, 2), cloudMat);
    puff.scale.set(1.25, 0.68, 1.0);
    puff.position.set(px * 1.3, py * 1.3, pz * 1.3);
    cg.add(puff);
  }
  scene.add(cg);
  clouds.push({ group: cg, speed: 0.45 + (i % 3) * 0.15 });
}

// Sculpted Blender-style Arena Surroundings
const colliders = [];
const nightLamps = [];
const nightBeacons = [];

function makeBeveledBox(w, h, d, color, x, y, z, opts = {}) {
  const s = new THREE.Shape();
  const hw = w / 2 - 0.04;
  const hd = d / 2 - 0.04;
  const r = Math.min(0.14, hw * 0.3, hd * 0.3);
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r); s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r); s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.05, h - 0.08), bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 });
  geo.center();
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.2,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  if (opts.solid) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }
  return m;
}

// Textured Arena Floor
const floorCanvas = document.createElement('canvas');
floorCanvas.width = 256; floorCanvas.height = 256;
const fctx = floorCanvas.getContext('2d');
fctx.fillStyle = '#1e293b'; fctx.fillRect(0, 0, 256, 256);
fctx.strokeStyle = '#334155'; fctx.lineWidth = 4;
for (let g = 0; g <= 256; g += 64) {
  fctx.beginPath(); fctx.moveTo(g, 0); fctx.lineTo(g, 256); fctx.stroke();
  fctx.beginPath(); fctx.moveTo(0, g); fctx.lineTo(256, g); fctx.stroke();
}
const floorTex = new THREE.CanvasTexture(floorCanvas);
floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(18, 18);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Perimeter Arena Walls
makeBeveledBox(76, 4.5, 1.5, 0x334155, 0, 2.25, -37, { solid: true });
makeBeveledBox(76, 4.5, 1.5, 0x334155, 0, 2.25, 37, { solid: true });
makeBeveledBox(1.5, 4.5, 76, 0x334155, -37, 2.25, 0, { solid: true });
makeBeveledBox(1.5, 4.5, 76, 0x334155, 37, 2.25, 0, { solid: true });

// Cover Bunkers, Pillars, Neon Crates & Curved Trees
const bunkerCoords = [
  [0, 0, 4.5, 2.4, 4.5],
  [-12, -10, 5.2, 2.0, 2.0],
  [12, -10, 5.2, 2.0, 2.0],
  [-12, 10, 5.2, 2.0, 2.0],
  [12, 10, 5.2, 2.0, 2.0],
  [-22, 0, 2.4, 2.2, 6.0],
  [22, 0, 2.4, 2.2, 6.0]
];
for (const [bx, bz, bw, bh, bd] of bunkerCoords) {
  makeBeveledBox(bw, bh, bd, 0x475569, bx, bh / 2, bz, { solid: true, metalness: 0.35 });
  const trim = makeBeveledBox(bw + 0.1, 0.12, bd + 0.1, 0x38bdf8, bx, bh + 0.04, bz, { emissive: 0x0ea5e9, emissiveIntensity: 0.3 });
  nightBeacons.push(trim.material);
}

// Corner Arena Towers with Night Lamps & Trees
for (const [lx, lz] of [[-25, -25], [25, -25], [-25, 25], [25, 25]]) {
  makeBeveledBox(2.4, 6.0, 2.4, 0x1e293b, lx, 3.0, lz, { solid: true, metalness: 0.5 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.2 });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), bulbMat);
  orb.position.set(lx, 6.35, lz);
  scene.add(orb);
  const pl = new THREE.PointLight(0xfde68a, 0, 28, 1.4);
  pl.position.set(lx, 6.2, lz);
  scene.add(pl);
  nightLamps.push({ bulbMat, pl });
}

for (const [tx, tz] of [[-18, -24], [18, -24], [-18, 24], [18, 24]]) {
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(tx, 0, tz),
    new THREE.Vector3(tx + 0.1, 1.4, tz - 0.05),
    new THREE.Vector3(tx - 0.08, 2.6, tz + 0.08)
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 8, 0.25, 8, false), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
  trunk.castShadow = true;
  scene.add(trunk);
  for (const [cx, cy, cz, r] of [[0, 3.2, 0, 1.35], [-0.8, 2.7, 0.4, 0.95], [0.8, 2.75, -0.35, 0.95]]) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }));
    leaf.position.set(tx + cx, cy, tz + cz);
    leaf.castShadow = true;
    scene.add(leaf);
  }
  colliders.push({ minX: tx - 0.5, maxX: tx + 0.5, minZ: tz - 0.5, maxZ: tz + 0.5 });
}

// First-Person Sculpted Weapon Viewmodel
const weaponGroup = new THREE.Group();
weaponGroup.position.set(0.26, -0.24, -0.44);
camera.add(weaponGroup);

const gunMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.28 });
const gunGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.95 });
const rec = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.42), gunMat);
weaponGroup.add(rec);
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.34, 12), gunMat);
barrel.rotation.x = Math.PI / 2;
barrel.position.set(0, 0.02, -0.3);
weaponGroup.add(barrel);
const core = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.24), gunGlowMat);
core.position.set(0, 0.035, -0.05);
weaponGroup.add(core);
const muzzleFlash = new THREE.PointLight(0x38bdf8, 0, 8);
muzzleFlash.position.set(0, 0.03, -0.55);
weaponGroup.add(muzzleFlash);

// Player & Enemy State
const player = { pos: new THREE.Vector3(0, 1.7, 22), velY: 0, onGround: true, yaw: 0, pitch: 0, hp: 100, ammo: 24, maxAmmo: 24, reloading: false };
let wave = 1;
let score = 0;
let hourFloat = 9.0;
let flashlightOn = false;
let weaponRecoil = 0;
const keys = new Set();
const enemies = [];
const tracers = [];

function spawnWave(n) {
  const count = 3 + n * 2;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const dist = 20 + Math.random() * 10;
    const ex = Math.max(-32, Math.min(32, Math.cos(ang) * dist));
    const ez = Math.max(-32, Math.min(32, Math.sin(ang) * dist));
    const rig = buildDetailedCharacter({
      skinColor: 0x94a3b8,
      shirtColor: i % 2 === 0 ? 0xbe123c : 0x7c3aed,
      accentColor: 0xf43f5e,
      hairColor: 0x0f172a,
      outfit: 'hoodie',
      hairStyle: 'parted',
      glasses: true,
      headphones: true
    });
    rig.root.position.set(ex, 0, ez);
    scene.add(rig.root);
    enemies.push({ rig, hp: 60 + n * 15, walkPhase: i, attackCd: 1.5 });
  }
  updateHUD();
}

function updateDayNight(h) {
  const sunAngle = ((h - 6) / 12) * Math.PI;
  const daylight = Math.max(0, Math.min(1, (Math.sin(sunAngle) + 0.22) / 1.1));
  const nightAmt = 1 - daylight;
  const topCol = new THREE.Color(0x020617).lerp(new THREE.Color(0x0284c7), daylight);
  const horCol = new THREE.Color(0x0f172a).lerp(new THREE.Color(0xbae6fd), daylight);
  skyUniforms.topColor.value.copy(topCol);
  skyUniforms.horizonColor.value.copy(horCol);
  skyUniforms.sunGlowStrength.value = 0.15 + daylight * 0.45;
  scene.background.copy(horCol);
  scene.fog.color.copy(horCol);
  cloudMat.color.copy(new THREE.Color(0x334155).lerp(new THREE.Color(0xffffff), daylight));

  const sx = Math.cos(sunAngle) * 120;
  const sy = Math.sin(sunAngle) * 120;
  sunGroup.position.set(sx, sy, -35);
  sunGroup.visible = sy > -12;
  skyUniforms.sunDir.value.set(sx, sy, -35).normalize();

  const ma = sunAngle + Math.PI;
  moonGroup.position.set(Math.cos(ma) * 120, Math.sin(ma) * 120, 32);
  moonGroup.visible = Math.sin(ma) > -10;
  starMat.opacity = Math.max(0, Math.min(0.95, (nightAmt - 0.35) * 1.55));

  sunLight.intensity = 0.18 + daylight * 1.3;
  hemiLight.intensity = 0.35 + daylight * 0.5;
  const isNight = nightAmt > 0.5;
  for (const l of nightLamps) {
    l.bulbMat.emissiveIntensity = isNight ? 1.6 : 0.2;
    l.pl.intensity = isNight ? 2.8 : 0;
  }
  for (const m of nightBeacons) {
    m.emissiveIntensity = isNight ? 1.2 : 0.3;
  }
  const hh = String(Math.floor(h) % 24).padStart(2, '0');
  const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
  document.getElementById('hud-clock').textContent = `${hh}:${mm}`;
}

function updateHUD() {
  document.getElementById('hud-hp').textContent = `HP ${Math.max(0, Math.round(player.hp))}`;
  document.getElementById('hud-ammo').textContent = player.reloading ? 'RELOADING...' : `AMMO ${player.ammo} / ${player.maxAmmo}`;
  document.getElementById('hud-wave').textContent = `WAVE ${wave} • SCORE ${score}`;
}

function shoot() {
  if (player.reloading || (!arenaActive && document.pointerLockElement !== canvas)) return;
  if (player.ammo <= 0) { reload(); return; }
  player.ammo -= 1;
  weaponRecoil = 0.09;
  muzzleFlash.intensity = 4.5;
  updateHUD();

  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const start = new THREE.Vector3(0.22, -0.18, -0.6).applyMatrix4(camera.matrixWorld);
  const end = start.clone().addScaledVector(ray.ray.direction, 45);

  const targets = enemies.map((e) => e.rig.root);
  const hits = ray.intersectObjects(targets, true);
  if (hits.length > 0) {
    end.copy(hits[0].point);
    let obj = hits[0].object;
    while (obj.parent && obj.parent !== scene) obj = obj.parent;
    const enemy = enemies.find((e) => e.rig.root === obj);
    if (enemy) {
      enemy.hp -= 35;
      if (enemy.hp <= 0) {
        scene.remove(enemy.rig.root);
        enemies.splice(enemies.indexOf(enemy), 1);
        score += 100;
        if (enemies.length === 0) {
          wave += 1;
          player.hp = Math.min(100, player.hp + 20);
          spawnWave(wave);
        }
        updateHUD();
      }
    }
  }

  const tracerGeo = new THREE.BufferGeometry().setFromPoints([start, end]);
  const tracer = new THREE.Line(tracerGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }));
  scene.add(tracer);
  tracers.push({ mesh: tracer, life: 0.08 });
}

function reload() {
  if (player.reloading || player.ammo === player.maxAmmo) return;
  player.reloading = true;
  updateHUD();
  setTimeout(() => {
    player.ammo = player.maxAmmo;
    player.reloading = false;
    updateHUD();
  }, 900);
}

// Input & Pointer Lock
const overlay = document.getElementById('start-overlay');
let arenaActive = false;
let wasPointerLocked = false;
const virtualFpsDirs = new Set();
const dragLook = { active: false, moved: false, pointerId: null, lastX: 0, lastY: 0 };

function requestPointerLockSafe() {
  try {
    const res = canvas.requestPointerLock?.();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Pointer lock unsupported or blocked; drag-to-look fallback remains active
  }
}

document.getElementById('btn-start-fps').addEventListener('click', () => {
  if (player.hp <= 0) {
    for (const e of enemies) scene.remove(e.rig.root);
    enemies.length = 0;
    player.hp = 100;
    player.ammo = player.maxAmmo;
    player.pos.set(0, 1.7, 22);
    wave = 1;
    score = 0;
    spawnWave(1);
    updateHUD();
  }
  arenaActive = true;
  overlay.classList.add('hidden');
  requestPointerLockSafe();
});
document.getElementById('btn-daynight').addEventListener('click', () => {
  hourFloat = hourFloat >= 18 || hourFloat < 6 ? 10.5 : 22.0;
  updateDayNight(hourFloat);
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    wasPointerLocked = true;
    arenaActive = true;
    overlay.classList.add('hidden');
  } else if (wasPointerLocked) {
    wasPointerLocked = false;
    arenaActive = false;
    overlay.classList.remove('hidden');
  }
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape' && arenaActive && document.pointerLockElement !== canvas) {
    arenaActive = false;
    overlay.classList.remove('hidden');
    return;
  }
  keys.add(k);
  if (k === 'r') reload();
  if (k === 'f') { flashlightOn = !flashlightOn; flashlight.intensity = flashlightOn ? 4.2 : 0; }
  if (k === 'n') { hourFloat = hourFloat >= 18 || hourFloat < 6 ? 10.5 : 22.0; updateDayNight(hourFloat); }
  if (k === ' ' && player.onGround) { player.velY = 6.8; player.onGround = false; }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - e.movementY * 0.002));
});
canvas.addEventListener('pointerdown', (e) => {
  if (!arenaActive || document.pointerLockElement === canvas) return;
  dragLook.active = true;
  dragLook.moved = false;
  dragLook.pointerId = e.pointerId;
  dragLook.lastX = e.clientX;
  dragLook.lastY = e.clientY;
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragLook.active || dragLook.pointerId !== e.pointerId || document.pointerLockElement === canvas) return;
  const dx = e.clientX - dragLook.lastX;
  const dy = e.clientY - dragLook.lastY;
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
    dragLook.moved = true;
  }
  dragLook.lastX = e.clientX;
  dragLook.lastY = e.clientY;
  player.yaw -= dx * 0.0045;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - dy * 0.004));
});
const endFpsDrag = (e) => {
  if (dragLook.active && dragLook.pointerId === e.pointerId) {
    const wasClick = !dragLook.moved;
    dragLook.active = false;
    dragLook.pointerId = null;
    if (wasClick && arenaActive && document.pointerLockElement !== canvas) {
      if (e.pointerType !== 'touch') {
        requestPointerLockSafe();
      }
      shoot();
    }
  }
};
canvas.addEventListener('pointerup', endFpsDrag);
canvas.addEventListener('pointercancel', endFpsDrag);
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0 && document.pointerLockElement === canvas) shoot();
});

// Touch FPS Controls
document.querySelectorAll('[data-fps-move]').forEach((btn) => {
  const dir = btn.getAttribute('data-fps-move');
  const down = (e) => { e.preventDefault(); virtualFpsDirs.add(dir); btn.classList.add('active'); };
  const up = () => { virtualFpsDirs.delete(dir); btn.classList.remove('active'); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
});
document.getElementById('btn-fps-jump')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (player.onGround) { player.velY = 6.8; player.onGround = false; }
});
document.getElementById('btn-fps-reload')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  reload();
});
document.getElementById('btn-fps-light')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  flashlightOn = !flashlightOn;
  flashlight.intensity = flashlightOn ? 4.2 : 0;
});
document.getElementById('btn-fps-shoot')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  shoot();
});

window.addEventListener('resize', () => {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

function collides(x, z, r = 0.48) {
  return colliders.some((b) => x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ);
}

spawnWave(1);
updateDayNight(hourFloat);

let last = performance.now();
let fpsCount = 0;
let fpsAcc = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  fpsCount += 1; fpsAcc += dt;
  if (fpsAcc >= 0.5) {
    document.getElementById('hud-fps').textContent = `${Math.round(fpsCount / fpsAcc)} FPS`;
    fpsCount = 0; fpsAcc = 0;
  }

  for (const c of clouds) {
    c.group.position.x += c.speed * dt;
    if (c.group.position.x > 65) c.group.position.x = -65;
  }

  if ((arenaActive || document.pointerLockElement === canvas) && player.hp > 0) {
    let fwd = 0; let strafe = 0;
    if (keys.has('w') || virtualFpsDirs.has('up')) fwd += 1;
    if (keys.has('s') || virtualFpsDirs.has('down')) fwd -= 1;
    if (keys.has('a') || virtualFpsDirs.has('left')) strafe -= 1;
    if (keys.has('d') || virtualFpsDirs.has('right')) strafe += 1;
    const speed = keys.has('shift') ? 10.5 : 7.0;
    const sy = Math.sin(player.yaw); const cy = Math.cos(player.yaw);
    let mx = -sy * fwd + cy * strafe;
    let mz = -cy * fwd - sy * strafe;
    if (mx !== 0 || mz !== 0) {
      const len = Math.hypot(mx, mz);
      mx = (mx / len) * speed * dt;
      mz = (mz / len) * speed * dt;
      if (!collides(player.pos.x + mx, player.pos.z)) player.pos.x += mx;
      if (!collides(player.pos.x, player.pos.z + mz)) player.pos.z += mz;
    }

    player.velY -= 18 * dt;
    player.pos.y += player.velY * dt;
    if (player.pos.y <= 1.7) { player.pos.y = 1.7; player.velY = 0; player.onGround = true; }

    // Update enemies
    for (const e of enemies) {
      const ep = e.rig.root.position;
      const dx = player.pos.x - ep.x;
      const dz = player.pos.z - ep.z;
      const dist = Math.hypot(dx, dz);
      e.rig.root.rotation.y = Math.atan2(dx, dz);
      if (dist > 2.2) {
        const step = 3.2 * dt;
        const nx = ep.x + (dx / dist) * step;
        const nz = ep.z + (dz / dist) * step;
        if (!collides(nx, ep.z, 0.42)) ep.x = nx;
        if (!collides(ep.x, nz, 0.42)) ep.z = nz;
        e.walkPhase += dt * 9;
        const sw = Math.sin(e.walkPhase) * 0.55;
        e.rig.leftLegPivot.rotation.x = sw;
        e.rig.rightLegPivot.rotation.x = -sw;
        e.rig.leftArmPivot.rotation.x = -0.8;
        e.rig.rightArmPivot.rotation.x = -0.8;
      } else {
        e.attackCd -= dt;
        if (e.attackCd <= 0) {
          e.attackCd = 1.2;
          player.hp -= 10;
          updateHUD();
          if (player.hp <= 0) {
            arenaActive = false;
            document.exitPointerLock?.();
            document.getElementById('overlay-title').textContent = 'Game Over';
            document.getElementById('overlay-desc').textContent = `Final Score: ${score} (Reached Wave ${wave}). Click below to play again.`;
            overlay.classList.remove('hidden');
          }
        }
      }
    }
  }

  // Camera & Viewmodel update
  camera.position.copy(player.pos);
  camera.quaternion.setFromEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
  weaponRecoil *= 0.8;
  muzzleFlash.intensity *= 0.7;
  weaponGroup.position.z = -0.44 + weaponRecoil;

  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].mesh);
      tracers.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
