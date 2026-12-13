import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

export class CityBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // { minX, maxX, minZ, maxZ }
    this.interactableDefs = []; // { id, label, actionType, mesh, radius, position }
    this.streetLights = [];
    this.interiorLights = [];
    this.nightGlowMaterials = [];
    this.carHeadlights = [];
    this.trafficSignals = [];
    this.fireflyPoints = null;
    this.pcTowerMeshes = [];
    this.officeDeskPositions = [];
    this.cafeMeetupPositions = [
      new THREE.Vector3(7.5, 0, -1.5),
      new THREE.Vector3(13.8, 0, -1.5),
      new THREE.Vector3(10.0, 0, 1.5)
    ];

    this.groundWalkableMesh = null;
    this._textures = {};
    this._matCache = new Map();
    this._unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._sharedFoliageGeo = new THREE.IcosahedronGeometry(1, 1);
    this._sharedChairGeo = null;
    this._sharedCarGeo = null;
    this._initProceduralTextures();
    this._buildWorld();
    this._bindEvents();
  }

  _getMat(color, opts = {}) {
    if (opts.unique) {
      return new THREE.MeshStandardMaterial({
        color: opts.map ? 0xffffff : color,
        map: opts.map ?? null,
        bumpMap: opts.bumpMap ?? null,
        bumpScale: opts.bumpScale ?? 0.03,
        roughness: opts.roughness ?? 0.68,
        metalness: opts.metalness ?? 0.1,
        emissive: opts.emissive ?? 0x000000,
        emissiveMap: opts.emissiveMap ?? null,
        emissiveIntensity: opts.emissiveIntensity ?? 0,
        transparent: opts.transparent ?? false,
        opacity: opts.opacity ?? 1
      });
    }
    const key = [
      opts.map ? opts.map.uuid : color,
      opts.bumpMap ? opts.bumpMap.uuid : '',
      opts.roughness ?? 0.68,
      opts.metalness ?? 0.1,
      opts.emissive ?? 0,
      opts.emissiveIntensity ?? 0,
      opts.transparent ? 1 : 0,
      opts.opacity ?? 1
    ].join('|');
    if (this._matCache.has(key)) return this._matCache.get(key);
    const mat = new THREE.MeshStandardMaterial({
      color: opts.map ? 0xffffff : color,
      map: opts.map ?? null,
      bumpMap: opts.bumpMap ?? null,
      bumpScale: opts.bumpScale ?? 0.03,
      roughness: opts.roughness ?? 0.68,
      metalness: opts.metalness ?? 0.1,
      emissive: opts.emissive ?? 0x000000,
      emissiveMap: opts.emissiveMap ?? null,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1
    });
    this._matCache.set(key, mat);
    return mat;
  }

  _bindEvents() {
    EventBus.on('time:tick', ({ hour }) => this._updateStreetLamps(hour));
    EventBus.on('state:changed', (s) => this._syncDynamicVisuals(s));
    EventBus.on('state:loaded', (s) => this._syncDynamicVisuals(s));
  }

  _addCollider(minX, maxX, minZ, maxZ) {
    this.colliders.push({ minX, maxX, minZ, maxZ });
  }

  _makeCanvasTex(width, height, drawFn, repeatX = 1, repeatY = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  }

  _initProceduralTextures() {
    this._textures.ao = this._makeCanvasTex(64, 64, (ctx) => {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
      grad.addColorStop(0.65, 'rgba(2, 6, 23, 0.14)');
      grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    });

    this._textures.grass = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 0, w, h);
      const shades = ['#3f6212', '#65a30d', '#365314', '#84cc16'];
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = shades[i % shades.length];
        ctx.globalAlpha = 0.22;
        ctx.fillRect((i * 73) % w, (i * 137) % h, 5 + (i % 7), 4 + (i % 6));
      }
      ctx.globalAlpha = 1;
    }, 22, 18);

    // Individual Beveled Concrete Sidewalk Pavers + Bump
    this._textures.sidewalk = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, w, h);
      const tones = ['#cbd5e1', '#d6dde6', '#c2cbd6', '#cfd6df'];
      let idx = 0;
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          ctx.fillStyle = tones[(idx++ + (y >> 6)) % tones.length];
          ctx.fillRect(x + 3, y + 3, 58, 58);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(x + 3, y + 3, 58, 3);
        }
      }
    }, 26, 2);

    this._textures.sidewalkBump = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#333333';
      ctx.lineWidth = 6;
      for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, 26, 2);

    // Weathered Asphalt with Tire Wear
    this._textures.asphalt = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#273244';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(0, 42, w, 46);
      ctx.fillRect(0, 168, w, 46);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#111827' : '#3b485e';
        ctx.globalAlpha = 0.25;
        ctx.fillRect((i * 59) % w, (i * 97) % h, 2, 2);
      }
      ctx.globalAlpha = 1;
    }, 24, 2);

    // Terracotta Brick & Mortar Texture + Bump
    this._textures.brick = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d6cfc7';
      ctx.fillRect(0, 0, w, h);
      const bricks = ['#a9563b', '#b86246', '#944830', '#c26d50'];
      const rowH = 32;
      const colW = 64;
      for (let r = 0; r < h / rowH; r++) {
        const offset = (r % 2) * (colW / 2);
        for (let c = -1; c < w / colW + 1; c++) {
          ctx.fillStyle = bricks[(r * 5 + c + 4) % bricks.length];
          ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
        }
      }
    }, 3, 1.5);

    this._textures.brickBump = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, w, h);
      const rowH = 32;
      const colW = 64;
      ctx.fillStyle = '#e5e5e5';
      for (let r = 0; r < h / rowH; r++) {
        const offset = (r % 2) * (colW / 2);
        for (let c = -1; c < w / colW + 1; c++) {
          ctx.fillRect(c * colW + offset + 3, r * rowH + 3, colW - 6, rowH - 6);
        }
      }
    }, 3, 1.5);

    // Honey Oak Wood Planks + Bump
    this._textures.wood = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#a86b32';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? '#975c26' : '#b8783b';
        ctx.fillRect(0, y, w, 30);
        ctx.fillStyle = '#6b3e17';
        ctx.fillRect(0, y + 30, w, 2);
        ctx.fillRect((y * 3) % w, y, 2, 32);
      }
    }, 4, 4);

    this._textures.tile = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      for (let x = 0; x <= w; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }, 5, 4);

    // Detailed Blue Woven Medallion Rug
    this._textures.rug = this._makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#2c4c7e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = '#dbeafe';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, w - 56, h - 56);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 6;
      ctx.strokeRect(52, 52, w - 104, h - 104);
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.moveTo(w / 2, 66); ctx.lineTo(w - 66, h / 2);
      ctx.lineTo(w / 2, h - 66); ctx.lineTo(66, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 3;
      ctx.stroke();
    });

    // Scenic Framed Wall Painting
    this._textures.painting = this._makeCanvasTex(192, 128, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      sky.addColorStop(0, '#38bdf8'); sky.addColorStop(1, '#fde68a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(140, 36, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.moveTo(0, 92); ctx.lineTo(54, 42); ctx.lineTo(108, 92); ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.moveTo(64, 92); ctx.lineTo(128, 34); ctx.lineTo(192, 92); ctx.fill();
      ctx.fillStyle = '#15803d'; ctx.fillRect(0, 90, w, h - 90);
    });

    this._textures.codeScreen = this._makeCanvasTex(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, 46, h);
      ctx.fillRect(0, 0, w, 18);
      const colors = ['#38bdf8', '#a855f7', '#34d399', '#fbbf24', '#f472b6'];
      for (let line = 0; line < 10; line++) {
        ctx.fillStyle = colors[line % colors.length];
        const indent = 56 + ((line % 3) * 14);
        const len = 50 + ((line * 37) % 110);
        ctx.fillRect(indent, 28 + line * 12, len, 6);
      }
    });

    this._textures.clock = this._makeCanvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 28); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(92, 64); ctx.stroke();
    });

    this._textures.menuBoard = this._makeCanvasTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('CAFE MENU', 22, 34);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px monospace';
      ctx.fillText('ESPRESSO ....... ₹400', 22, 64);
      ctx.fillText('MATCHA LATTE ... ₹400', 22, 90);
      ctx.fillText('FIBER WIFI .... FREE', 22, 112);
    });
  }

  _makeSignTexture(text, bgColor = '#0f172a', fgColor = '#38bdf8') {
    return this._makeCanvasTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fgColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = fgColor;
      ctx.font = 'bold 44px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2);
    });
  }

  _roundedRectShape(w, d, r) {
    const s = new THREE.Shape();
    const hw = w / 2;
    const hd = d / 2;
    const rad = Math.min(r, hw * 0.48, hd * 0.48);
    s.moveTo(-hw + rad, -hd);
    s.lineTo(hw - rad, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + rad);
    s.lineTo(hw, hd - rad);
    s.quadraticCurveTo(hw, hd, hw - rad, hd);
    s.lineTo(-hw + rad, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - rad);
    s.lineTo(-hw, -hd + rad);
    s.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);
    return s;
  }

  _createBeveledBox(w, h, d, color, x, y, z, opts = {}) {
    const radius = opts.radius ?? Math.min(0.08, Math.min(w, d) * 0.12);
    const bevel = opts.bevel ?? Math.min(0.03, h * 0.12);
    const innerH = Math.max(0.01, h - bevel * 2);
    const shape = this._roundedRectShape(Math.max(0.02, w - bevel * 2), Math.max(0.02, d - bevel * 2), radius);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: innerH,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: opts.bevelSegments ?? 1,
      curveSegments: 4
    });
    geo.center();
    geo.rotateX(Math.PI / 2);

    const mat = this._getMat(color, opts);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    this.scene.add(mesh);
    return mesh;
  }

  _createBox(w, h, d, color, x, y, z, opts = {}) {
    const mat = this._getMat(color, opts);
    const mesh = new THREE.Mesh(this._unitBoxGeo, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    this.scene.add(mesh);
    return mesh;
  }

  _createLathe(points, segs, color, x, y, z, opts = {}) {
    const geo = new THREE.LatheGeometry(points, segs);
    const mat = this._getMat(color, opts);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    this.scene.add(mesh);
    return mesh;
  }

  _createTube(pts, radius, tubularSegs, color, opts = {}) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, opts.radialSegs ?? 7, false);
    const mat = this._getMat(color, opts);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    this.scene.add(mesh);
    return mesh;
  }

  _createCyl(rTop, rBot, h, color, x, y, z, segs = 12, opts = {}) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    const mat = this._getMat(color, opts);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    this.scene.add(mesh);
    return mesh;
  }

  _addContactShadow(x, z, w, d, y = 0.03) {
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: this._textures.ao, transparent: true, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, y, z);
    this.scene.add(disc);
  }

  _createPottedPlant(x, z, scale = 1, baseY = 0) {
    const potPts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.22 * scale, 0),
      new THREE.Vector2(0.32 * scale, 0.28 * scale),
      new THREE.Vector2(0.29 * scale, 0.46 * scale),
      new THREE.Vector2(0.33 * scale, 0.49 * scale),
      new THREE.Vector2(0.26 * scale, 0.49 * scale)
    ];
    const pot = this._createLathe(potPts, 12, 0xb45309, x, baseY, z, { roughness: 0.45 });
    this._createCyl(0.27 * scale, 0.27 * scale, 0.04 * scale, 0x3f2305, x, baseY + 0.44 * scale, z, 10, { castShadow: false });

    const leafMat = this._getMat(0x16a34a, { roughness: 0.68 });
    const leaves = [
      [0, 0.78, 0, 0.33],
      [-0.2, 0.66, 0.14, 0.24],
      [0.2, 0.68, -0.14, 0.25],
      [0.04, 0.92, -0.14, 0.22]
    ];
    for (const [lx, ly, lz, lr] of leaves) {
      const puff = new THREE.Mesh(this._sharedFoliageGeo, leafMat);
      puff.scale.set(1.1 * lr * scale, 0.85 * lr * scale, 1.1 * lr * scale);
      puff.position.set(x + lx * scale, baseY + ly * scale, z + lz * scale);
      puff.castShadow = true;
      this.scene.add(puff);
    }
    return pot;
  }

  _createChair(x, z, rotY = 0, seatColor = 0x1e293b) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    if (!this._sharedChairGeo) {
      const seatGeo = new THREE.ExtrudeGeometry(this._roundedRectShape(0.5, 0.48, 0.12), {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2
      });
      seatGeo.center();
      seatGeo.rotateX(Math.PI / 2);

      const backGeo = new THREE.ExtrudeGeometry(this._roundedRectShape(0.46, 0.56, 0.12), {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2
      });
      backGeo.center();

      const stemGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.36, 8);
      const spokeGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6);
      spokeGeo.rotateZ(Math.PI / 2);
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.44, -0.1),
        new THREE.Vector3(0, 0.62, -0.1),
        new THREE.Vector3(0, 0.62, 0.12)
      ]);
      const armGeo = new THREE.TubeGeometry(armCurve, 8, 0.022, 6, false);
      this._sharedChairGeo = { seatGeo, backGeo, stemGeo, spokeGeo, armGeo };
    }

    const metalMat = this._getMat(0x64748b, { metalness: 0.8, roughness: 0.25 });
    const padMat = this._getMat(seatColor, { roughness: 0.55 });

    const stem = new THREE.Mesh(this._sharedChairGeo.stemGeo, metalMat);
    stem.position.y = 0.22;
    g.add(stem);

    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(this._sharedChairGeo.spokeGeo, metalMat);
      spoke.rotation.y = ang;
      spoke.position.set(Math.cos(ang) * 0.15, 0.06, -Math.sin(ang) * 0.15);
      g.add(spoke);
    }

    const seat = new THREE.Mesh(this._sharedChairGeo.seatGeo, padMat);
    seat.position.y = 0.44;
    seat.castShadow = true;
    g.add(seat);

    const back = new THREE.Mesh(this._sharedChairGeo.backGeo, padMat);
    back.position.set(0, 0.78, -0.24);
    back.rotation.x = -0.1;
    back.castShadow = true;
    g.add(back);

    for (const ax of [-0.28, 0.28]) {
      const arm = new THREE.Mesh(this._sharedChairGeo.armGeo, metalMat);
      arm.position.x = ax;
      g.add(arm);
    }

    this.scene.add(g);
  }

  _createWorkstationProps(x, deskTopY, z, screenColor = 0x0ea5e9, dualMonitor = true) {
    const screenMat = this._getMat(0xffffff, {
      map: this._textures.codeScreen,
      emissive: screenColor,
      emissiveMap: this._textures.codeScreen,
      emissiveIntensity: 0.55,
      roughness: 0.15
    });
    const frameMat = this._getMat(0x0f172a, { roughness: 0.35, metalness: 0.5 });

    if (!this._sharedMonitorGeo) {
      const bezelGeo = new THREE.ExtrudeGeometry(this._roundedRectShape(0.82, 0.48, 0.03), {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
        bevelSegments: 1
      });
      bezelGeo.center();
      const panelGeo = new THREE.PlaneGeometry(0.77, 0.44);
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, -0.02),
        new THREE.Vector3(0, -0.18, -0.08),
        new THREE.Vector3(0, -0.39, -0.05)
      ]);
      const armGeo = new THREE.TubeGeometry(armCurve, 6, 0.022, 6, false);
      const mugGeo = new THREE.LatheGeometry([
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.045, 0),
        new THREE.Vector2(0.052, 0.1),
        new THREE.Vector2(0.044, 0.11)
      ], 10);
      this._sharedMonitorGeo = { bezelGeo, panelGeo, armGeo, mugGeo };
    }

    const offsets = dualMonitor ? [-0.46, 0.46] : [0];
    offsets.forEach((ox, idx) => {
      const monGroup = new THREE.Group();
      monGroup.position.set(x + ox, deskTopY + 0.42, z - 0.22);
      if (dualMonitor) monGroup.rotation.y = idx === 0 ? 0.18 : -0.18;

      const bezel = new THREE.Mesh(this._sharedMonitorGeo.bezelGeo, frameMat);
      bezel.castShadow = true;
      monGroup.add(bezel);

      const panel = new THREE.Mesh(this._sharedMonitorGeo.panelGeo, screenMat);
      panel.position.z = 0.024;
      monGroup.add(panel);
      monGroup.add(new THREE.Mesh(this._sharedMonitorGeo.armGeo, frameMat));

      this.scene.add(monGroup);
    });

    this._createBox(1.16, 0.02, 0.44, 0x1e293b, x, deskTopY + 0.01, z + 0.16, { castShadow: false });
    this._createBox(0.54, 0.035, 0.2, 0x334155, x - 0.12, deskTopY + 0.028, z + 0.16, { castShadow: false });
    this._createBox(0.09, 0.035, 0.13, 0x94a3b8, x + 0.32, deskTopY + 0.028, z + 0.16, { castShadow: false });

    const mug = new THREE.Mesh(this._sharedMonitorGeo.mugGeo, this._getMat(0xf8fafc, { roughness: 0.25 }));
    mug.position.set(x + 0.54, deskTopY + 0.01, z + 0.06);
    this.scene.add(mug);
  }

  _registerInteractable(id, label, actionType, mesh, x, z, radius = 2.6, ringColor = 0x38bdf8) {
    const ringGeo = new THREE.RingGeometry(0.55, 0.75, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.09, z);
    this.scene.add(ring);

    this.interactableDefs.push({
      id,
      label,
      actionType,
      mesh,
      ring,
      position: new THREE.Vector3(x, 0.8, z),
      radius
    });
  }

  _buildWorld() {
    // Expanded City Ground Lawn
    const groundGeo = new THREE.PlaneGeometry(160, 120);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this._textures.grass,
      roughness: 0.94
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(4, 0, 14);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.groundWalkableMesh = ground;

    // Extended Beveled Sidewalks, Pavers (with bump) & Curb Gutters
    this._createBox(120, 0.12, 7, 0xcbd5e1, 4, 0.06, 6.5, { map: this._textures.sidewalk, bumpMap: this._textures.sidewalkBump, bumpScale: 0.025, castShadow: false });
    this._createBox(120, 0.16, 0.3, 0x94a3b8, 4, 0.08, 9.95, { castShadow: false });
    this._createBox(120, 0.05, 0.35, 0x475569, 4, 0.032, 10.22, { castShadow: false });
    this._createBox(120, 0.12, 7, 0xcbd5e1, 4, 0.06, 21.5, { map: this._textures.sidewalk, bumpMap: this._textures.sidewalkBump, bumpScale: 0.025, castShadow: false });
    this._createBox(120, 0.16, 0.3, 0x94a3b8, 4, 0.08, 18.05, { castShadow: false });
    this._createBox(120, 0.05, 0.35, 0x475569, 4, 0.032, 17.78, { castShadow: false });
    this._createBox(10, 0.1, 15, 0xcbd5e1, 0, 0.05, -3, { map: this._textures.sidewalk, bumpMap: this._textures.sidewalkBump, bumpScale: 0.02, castShadow: false });

    // Extended Asphalt Road & Crosswalks
    this._createBox(120, 0.06, 8, 0x1e293b, 4, 0.03, 14, { map: this._textures.asphalt, castShadow: false, roughness: 0.88 });
    for (let x = -52; x <= 60; x += 4.5) {
      this._createBox(2.2, 0.07, 0.22, 0xfacc15, x, 0.038, 14, { castShadow: false });
    }
    for (const cx of [-26, -2, 14, 38]) {
      for (let z = 10.8; z <= 17.2; z += 1.15) {
        this._createBox(2.4, 0.07, 0.45, 0xf8fafc, cx, 0.039, z, { castShadow: false });
      }
    }

    // Expanded World Boundary Colliders
    this._addCollider(-58, -56, -18, 46);
    this._addCollider(62, 64, -18, 46);
    this._addCollider(-58, 64, -18, -15);
    this._addCollider(-58, 64, 44, 46);

    this._buildApartment();
    this._buildGroceryStore();
    this._buildCyberCafe();
    this._buildTechStore();
    this._buildCityHall();
    this._buildOfficeTower();
    this._buildShoppingMall();
    this._buildResidentialHouses();
    this._buildStreetProps();
    this._buildNightFireflies();

    this._syncDynamicVisuals(GameState.get());
    this._updateStreetLamps(GameState.get().time.hour);
  }

  _buildApartment() {
    this._createBox(14, 0.12, 14, 0xb45309, -11, 0.06, -3, { map: this._textures.wood, castShadow: false, roughness: 0.72 });
    this._createBeveledBox(5.6, 0.05, 4.2, 0x1e3a8a, -11, 0.11, -2.5, { castShadow: false, bevel: 0.015 });
    const rugTop = new THREE.Mesh(
      new THREE.PlaneGeometry(5.35, 3.95),
      new THREE.MeshStandardMaterial({ map: this._textures.rug, roughness: 0.9 })
    );
    rugTop.rotation.x = -Math.PI / 2;
    rugTop.position.set(-11, 0.138, -2.5);
    rugTop.receiveShadow = true;
    this.scene.add(rugTop);

    // Warm Interior Fill Light (turns on smoothly in evening/night)
    const aptLight = new THREE.PointLight(0xfde68a, 0.4, 16, 1.5);
    aptLight.position.set(-11, 3.2, -3);
    this.scene.add(aptLight);
    this.interiorLights.push(aptLight);

    // Brick Exterior Walls with Stone Coping Caps
    this._createBox(14.4, 3.8, 0.44, 0xb86246, -11, 1.9, -10, { map: this._textures.brick, bumpMap: this._textures.brickBump, bumpScale: 0.04 });
    this._createBox(14.5, 0.16, 0.52, 0xd6d3d1, -11, 3.86, -10, { castShadow: false });
    this._createBox(14.2, 0.22, 0.48, 0x334155, -11, 0.18, -9.98, { castShadow: false });
    this._addCollider(-18.2, -3.8, -10.3, -9.7);

    this._createBox(0.44, 3.8, 14, 0xb86246, -18, 1.9, -3, { map: this._textures.brick, bumpMap: this._textures.brickBump, bumpScale: 0.04 });
    this._createBox(0.52, 0.16, 14.2, 0xd6d3d1, -18, 3.86, -3, { castShadow: false });
    this._createBox(0.48, 0.22, 14, 0x334155, -17.98, 0.18, -3, { castShadow: false });
    this._addCollider(-18.3, -17.7, -10.2, 4.2);

    // Framed Window with Mullions
    this._createBox(0.5, 1.85, 3.5, 0x1e293b, -17.98, 2.2, -5.2);
    this._createBox(0.54, 1.55, 3.1, 0x7dd3fc, -17.98, 2.2, -5.2, {
      transparent: true,
      opacity: 0.55,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.2
    });
    this._createBox(0.56, 1.6, 0.08, 0x1e293b, -17.98, 2.2, -5.2, { castShadow: false });

    // East Wall + Doorway + South-East Sliding Glass Patio & Balcony Deck
    this._createBox(0.44, 3.8, 7, 0xb86246, -4, 1.9, -6.5, { map: this._textures.brick, bumpMap: this._textures.brickBump, bumpScale: 0.04 });
    this._createBox(0.52, 0.16, 7.1, 0xd6d3d1, -4, 3.86, -6.5, { castShadow: false });
    this._addCollider(-4.3, -3.7, -10.2, -3.1);

    // Sliding Glass Patio Door (z: 1.2..3.8) + Balcony Railing
    this._createBox(0.32, 3.2, 2.6, 0x1e293b, -4.0, 1.6, 2.5);
    this._createBox(0.36, 2.9, 2.3, 0x7dd3fc, -4.0, 1.6, 2.5, { transparent: true, opacity: 0.45 });
    this._createBox(0.52, 0.16, 3.1, 0xd6d3d1, -4, 3.86, 2.5, { castShadow: false });
    this._addCollider(-4.3, -3.7, 1.1, 4.2);
    this._createBox(0.52, 0.85, 4.4, 0x334155, -4, 3.4, -1.0);

    // Exterior Balcony Deck & Railing beside Patio Door (x: -4..-2.2, z: 1.1..4.0)
    this._createBox(1.8, 0.14, 3.0, 0x64748b, -3.0, 0.08, 2.55, { castShadow: false });
    this._createBox(1.8, 0.85, 0.08, 0x1e293b, -3.0, 0.5, 4.0);
    this._createBox(0.08, 0.85, 3.0, 0x1e293b, -2.15, 0.5, 2.55);
    this._addCollider(-3.9, -2.05, 1.2, 4.1);

    // Low South Cutaway Brick Wall with Stone Cap
    this._createBox(14, 0.65, 0.38, 0xb86246, -11, 0.325, 4, { map: this._textures.brick, bumpMap: this._textures.brickBump, bumpScale: 0.04 });
    this._createBox(14.2, 0.12, 0.46, 0xd6d3d1, -11, 0.68, 4, { castShadow: false });
    this._addCollider(-18.2, -3.8, 3.7, 4.3);

    // Corner Wooden Staircase + Handrail (top-left along back wall)
    for (let st = 0; st < 7; st++) {
      this._createBox(0.46, 0.14, 0.9, 0x92400e, -16.9 + st * 0.44, 0.32 + st * 0.36, -9.32);
    }
    this._createTube([
      new THREE.Vector3(-17.1, 0.95, -8.88),
      new THREE.Vector3(-14.2, 3.25, -8.88)
    ], 0.035, 6, 0x334155, { metalness: 0.6 });

    // Wooden Interior Bedroom Door & Framed Scenic Painting on Back Wall
    this._createBox(1.4, 2.55, 0.12, 0x78350f, -10.2, 1.32, -9.75);
    this._createBox(1.54, 2.65, 0.08, 0x451a03, -10.2, 1.35, -9.78, { castShadow: false });
    this._createBox(1.9, 1.25, 0.08, 0x78350f, -7.5, 2.45, -9.76);
    const paintFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.68, 1.05),
      this._getMat(0xffffff, { map: this._textures.painting, roughness: 0.6 })
    );
    paintFace.position.set(-7.5, 2.45, -9.71);
    this.scene.add(paintFace);

    const sign = this._createBox(4.2, 0.9, 0.2, 0x0f172a, -4, 3.4, -1.0);
    sign.rotation.y = Math.PI / 2;
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('MY APARTMENT', '#1e293b', '#f8fafc')
    });

    // Sculpted Desk + Dual Monitors + Curved Desk Lamp (-14.2, -7.8)
    const deskMesh = this._createBeveledBox(3.6, 0.1, 1.45, 0x92400e, -14.2, 0.82, -7.8, { radius: 0.1, bevel: 0.025 });
    for (const lx of [-15.8, -12.6]) {
      for (const lz of [-8.4, -7.2]) {
        this._createCyl(0.04, 0.03, 0.8, 0x334155, lx, 0.4, lz, 10, { metalness: 0.6 });
      }
    }
    this._addCollider(-16.0, -12.4, -8.6, -7.0);
    this._createWorkstationProps(-14.4, 0.87, -7.8, 0x38bdf8, true);
    this._createChair(-14.3, -6.55, Math.PI, 0x0284c7);

    // Architect Desk Lamp
    this._createCyl(0.14, 0.16, 0.04, 0x1e293b, -15.65, 0.89, -8.2, 12);
    this._createTube([
      new THREE.Vector3(-15.65, 0.9, -8.2),
      new THREE.Vector3(-15.72, 1.25, -8.25),
      new THREE.Vector3(-15.48, 1.42, -8.05)
    ], 0.02, 10, 0x475569, { metalness: 0.7 });
    this._createLathe([
      new THREE.Vector2(0.03, 0),
      new THREE.Vector2(0.14, -0.14),
      new THREE.Vector2(0.02, -0.14)
    ], 14, 0xfef3c7, -15.45, 1.45, -8.02, { emissive: 0xfbbf24, emissiveIntensity: 0.65 });

    this._registerInteractable('desk', 'Open Laptop OS / Code', 'open_laptop_apartment', deskMesh, -14.2, -5.8, 2.8, 0x38bdf8);

    // Upgradeable PC Towers (Beveled Chassis + RGB Rings)
    const makePcRig = (w, h, d, bodyCol, glowCol) => {
      const g = new THREE.Group();
      g.position.set(-12.75, 0.87 + h / 2, -7.85);
      const chassisGeo = new THREE.ExtrudeGeometry(this._roundedRectShape(w, d, 0.03), {
        depth: h - 0.04,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2
      });
      chassisGeo.center();
      chassisGeo.rotateX(Math.PI / 2);
      const chassis = new THREE.Mesh(
        chassisGeo,
        new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.35, metalness: 0.45 })
      );
      chassis.castShadow = true;
      g.add(chassis);
      if (glowCol) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.025, h * 0.75, d * 0.78),
          new THREE.MeshStandardMaterial({ color: glowCol, emissive: glowCol, emissiveIntensity: 1.0 })
        );
        strip.position.x = -w / 2 - 0.015;
        g.add(strip);
        const frontFan = new THREE.Mesh(
          new THREE.TorusGeometry(w * 0.28, 0.024, 8, 16),
          new THREE.MeshStandardMaterial({ color: glowCol, emissive: glowCol, emissiveIntensity: 0.9 })
        );
        frontFan.position.set(0, 0, d / 2 + 0.015);
        g.add(frontFan);
      }
      this.scene.add(g);
      return g;
    };
    this.pcTowerMeshes = [
      makePcRig(0.32, 0.58, 0.56, 0x94a3b8, null),
      makePcRig(0.36, 0.66, 0.62, 0x1e293b, 0x0ea5e9),
      makePcRig(0.4, 0.74, 0.68, 0x0f172a, 0x8b5cf6),
      makePcRig(0.46, 0.84, 0.74, 0x020617, 0x10b981)
    ];

    // Wall Poster & Bookshelf
    this._createBeveledBox(1.85, 1.15, 0.06, 0x0f172a, -14.2, 2.4, -9.75, { bevel: 0.015 });
    this._createBox(1.6, 0.9, 0.07, 0x38bdf8, -14.2, 2.4, -9.73, { emissive: 0x0284c7, emissiveIntensity: 0.3 });

    this._createBeveledBox(1.65, 2.1, 0.5, 0x78350f, -11.0, 1.08, -9.5, { bevel: 0.025 });
    const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xec4899];
    for (let i = 0; i < 6; i++) {
      this._createBeveledBox(0.14, 0.36, 0.32, bookColors[i], -11.55 + i * 0.21, 1.56, -9.45, { bevel: 0.01 });
    }
    this._addCollider(-11.9, -10.1, -9.8, -9.1);

    // Sculpted Cozy Bed + Plump Beveled Pillows + Lathe Nightstand Lamp (-7.5, -7.5)
    const bedFrame = this._createBeveledBox(2.45, 0.42, 3.65, 0x451a03, -7.5, 0.24, -7.5, { radius: 0.08, bevel: 0.03 });
    this._createBeveledBox(2.55, 1.18, 0.2, 0x78350f, -7.5, 0.68, -9.3, { radius: 0.1, bevel: 0.03 });
    this._createBeveledBox(2.22, 0.28, 3.35, 0xf8fafc, -7.5, 0.56, -7.4, { radius: 0.12, bevel: 0.05 });
    this._createBeveledBox(2.28, 0.2, 2.25, 0x0284c7, -7.5, 0.68, -6.8, { radius: 0.12, bevel: 0.05 });
    this._createBeveledBox(0.86, 0.18, 0.52, 0xe2e8f0, -8.0, 0.74, -8.65, { radius: 0.14, bevel: 0.05 });
    this._createBeveledBox(0.86, 0.18, 0.52, 0xe2e8f0, -7.0, 0.74, -8.65, { radius: 0.14, bevel: 0.05 });
    this._addCollider(-8.8, -6.2, -9.4, -5.6);

    this._createBeveledBox(0.75, 0.65, 0.75, 0x78350f, -5.6, 0.35, -8.9, { bevel: 0.025 });
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.11, 0),
      new THREE.Vector2(0.06, 0.12),
      new THREE.Vector2(0.1, 0.22),
      new THREE.Vector2(0.05, 0.28)
    ], 14, 0x334155, -5.6, 0.68, -8.9);
    this._createLathe([
      new THREE.Vector2(0.12, 0),
      new THREE.Vector2(0.22, 0),
      new THREE.Vector2(0.14, 0.24)
    ], 14, 0xfef3c7, -5.6, 0.94, -8.9, { emissive: 0xfbbf24, emissiveIntensity: 0.75 });
    this._addCollider(-6.1, -5.1, -9.4, -8.4);
    this._registerInteractable('bed', 'Sleep (Restore 100% Energy, +8h)', 'sleep', bedFrame, -7.5, -4.9, 2.7, 0x818cf8);

    // Lounge Beveled Armchair & Coffee Table (near South Wall)
    this._createBeveledBox(1.6, 0.38, 1.0, 0x0f766e, -10.8, 0.32, 2.4, { radius: 0.16, bevel: 0.06 });
    this._createBeveledBox(1.6, 0.56, 0.28, 0x0f766e, -10.8, 0.74, 2.76, { radius: 0.12, bevel: 0.05 });
    for (const ax of [-11.5, -10.1]) {
      this._createBeveledBox(0.24, 0.45, 0.96, 0x115e59, ax, 0.56, 2.4, { radius: 0.08, bevel: 0.04 });
    }
    this._addCollider(-11.8, -9.8, 1.8, 3.0);

    // Coffee Counter & Espresso Machine (-16.4, -1.5)
    const counter = this._createBeveledBox(1.4, 0.92, 2.4, 0x475569, -16.4, 0.48, -1.5, { bevel: 0.03 });
    this._createBeveledBox(1.48, 0.1, 2.48, 0xf1f5f9, -16.4, 0.98, -1.5, { bevel: 0.025 });
    this._createBeveledBox(0.55, 0.58, 0.55, 0x1e293b, -16.4, 1.32, -1.3, { metalness: 0.55, bevel: 0.03 });
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.05, 0),
      new THREE.Vector2(0.07, 0.12)
    ], 12, 0xfbbf24, -16.2, 1.04, -2.0);
    this._addCollider(-17.3, -15.5, -2.8, -0.2);
    this._registerInteractable('coffee_apt', 'Drink Coffee (+25% Energy, ₹400)', 'coffee', counter, -14.7, -1.5, 2.5, 0xf59e0b);

    // Kitchen Stove, Frying Pan, Range Hood & Mini-Fridge (-16.4, -4.3)
    const stove = this._createBeveledBox(1.35, 0.95, 1.5, 0xe2e8f0, -16.45, 0.48, -4.3, { metalness: 0.4, bevel: 0.03 });
    this._createBox(1.2, 0.06, 1.35, 0x0f172a, -16.45, 0.98, -4.3);
    for (const [bx, bz] of [[-16.7, -4.6], [-16.2, -4.6], [-16.7, -4.0], [-16.2, -4.0]]) {
      this._createCyl(0.14, 0.14, 0.03, 0xf97316, bx, 1.02, bz, 12, { emissive: 0xea580c, emissiveIntensity: 0.5 });
    }
    this._createCyl(0.24, 0.2, 0.08, 0x334155, -16.2, 1.08, -4.0, 12, { metalness: 0.7 });
    this._createBeveledBox(1.2, 0.42, 1.3, 0x94a3b8, -16.55, 2.75, -4.3, { metalness: 0.6, bevel: 0.03 });
    // Mini-Fridge next to stove
    this._createBeveledBox(1.1, 1.65, 1.0, 0xf8fafc, -16.55, 0.85, -5.7, { metalness: 0.25, bevel: 0.04 });
    this._addCollider(-17.3, -15.6, -6.3, -3.5);
    this._registerInteractable('kitchen_stove', 'Cook Meal in Kitchen', 'open_kitchen', stove, -14.7, -4.2, 2.5, 0x10b981);

    this._createPottedPlant(-16.6, 2.7, 1.1, 0.12);
    this._addCollider(-17.1, -16.1, 2.2, 3.2);
  }

  _buildGroceryStore() {
    // FreshMart Grocery Store (x: -36..-22, z: -10..4)
    this._createBox(14, 0.12, 14, 0xfefce8, -29, 0.06, -3, { map: this._textures.tile, castShadow: false });
    this._createBeveledBox(14, 4.6, 10.5, 0xfef3c7, -29, 2.3, -4.6, { radius: 0.25, bevel: 0.06 });
    this._addCollider(-36.2, -21.8, -10.2, 1.0);

    // Emerald & Cream Curved Awning
    const awShape = new THREE.Shape();
    awShape.moveTo(0, 0);
    awShape.quadraticCurveTo(1.0, -0.1, 1.8, -0.6);
    awShape.lineTo(1.75, -0.78);
    awShape.quadraticCurveTo(0.95, -0.25, 0, -0.15);
    awShape.closePath();
    const awGeo = new THREE.ExtrudeGeometry(awShape, { depth: 13.6, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    awGeo.center();
    awGeo.rotateY(Math.PI / 2);
    const aw = new THREE.Mesh(awGeo, new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 }));
    aw.position.set(-29, 3.35, 1.6);
    aw.castShadow = true;
    this.scene.add(aw);

    // Glass Storefront & Illuminated Interior
    const gMat = new THREE.MeshPhysicalMaterial({ color: 0xdcfce7, transparent: true, opacity: 0.45, roughness: 0.1, clearcoat: 1.0 });
    const gPane = new THREE.Mesh(new THREE.BoxGeometry(12.8, 2.8, 0.16), gMat);
    gPane.position.set(-29, 1.6, 0.7);
    this.scene.add(gPane);

    const sign = this._createBox(7.2, 1.3, 0.3, 0x052e16, -29, 4.15, 0.9);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('FRESHMART GROCERY', '#052e16', '#4ade80')
    });

    // Outdoor Produce Crates (Apples, Oranges, Greens)
    const fruitColors = [0xef4444, 0xf97316, 0x22c55e, 0xfacc15];
    [-33.5, -31.5, -26.5, -24.5].forEach((cx, idx) => {
      this._createBeveledBox(1.5, 0.72, 1.0, 0x92400e, cx, 0.38, 1.9, { bevel: 0.025 });
      for (let fx = -0.45; fx <= 0.45; fx += 0.3) {
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          new THREE.MeshStandardMaterial({ color: fruitColors[(idx + Math.round(fx * 3)) % fruitColors.length], roughness: 0.45 })
        );
        fruit.position.set(cx + fx, 0.82, 1.9);
        fruit.castShadow = true;
        this.scene.add(fruit);
      }
      this._addCollider(cx - 0.8, cx + 0.8, 1.3, 2.5);
    });

    // Grocery Checkout Kiosk
    const kiosk = this._createBeveledBox(2.8, 1.05, 1.15, 0x166534, -29, 0.55, 2.3, { radius: 0.12, bevel: 0.03 });
    this._createBeveledBox(2.9, 0.1, 1.25, 0xfef9c3, -29, 1.1, 2.3, { bevel: 0.02 });
    this._addCollider(-30.5, -27.5, 1.6, 3.0);
    this._registerInteractable('grocery_store', 'FreshMart Grocery (Buy Ingredients)', 'open_grocery', kiosk, -29, 4.1, 2.9, 0x4ade80);
  }

  _buildCyberCafe() {
    this._createBox(14, 0.12, 14, 0x1e293b, 11, 0.06, -3, { map: this._textures.tile, castShadow: false });
    this._createBeveledBox(14.4, 4.2, 0.42, 0x0f172a, 11, 2.1, -10, { bevel: 0.04 });
    this._addCollider(3.8, 18.2, -10.3, -9.7);
    this._createBeveledBox(0.42, 4.2, 14, 0x0f172a, 4, 2.1, -3, { bevel: 0.04 });
    this._addCollider(3.7, 4.3, -10.2, 4.2);
    this._createBeveledBox(0.42, 4.2, 14, 0x0f172a, 18, 2.1, -3, { bevel: 0.04 });
    this._addCollider(17.7, 18.3, -10.2, 4.2);

    const cafeLight = new THREE.PointLight(0x67e8f9, 0.45, 16, 1.5);
    cafeLight.position.set(11, 3.4, -3);
    this.scene.add(cafeLight);
    this.interiorLights.push(cafeLight);

    // Curved Beveled Awning & Neon Trim
    const awningShape = new THREE.Shape();
    awningShape.moveTo(0, 0);
    awningShape.quadraticCurveTo(1.1, -0.1, 1.9, -0.65);
    awningShape.lineTo(1.85, -0.82);
    awningShape.quadraticCurveTo(1.0, -0.25, 0, -0.16);
    awningShape.closePath();
    const awningGeo = new THREE.ExtrudeGeometry(awningShape, {
      depth: 14.0,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    awningGeo.center();
    awningGeo.rotateY(Math.PI / 2);
    const awning = new THREE.Mesh(
      awningGeo,
      new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.45 })
    );
    awning.position.set(11, 3.65, 4.6);
    awning.castShadow = true;
    this.scene.add(awning);

    this._createBeveledBox(14.4, 0.25, 0.4, 0x22d3ee, 11, 4.25, 3.8, { emissive: 0x06b6d4, emissiveIntensity: 0.9, bevel: 0.03 });
    const sign = this._createBox(6.4, 1.3, 0.3, 0x0f172a, 11, 4.9, 3.8);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('24/7 CYBER CAFE', '#090d16', '#22d3ee')
    });

    this._createBeveledBox(2.65, 1.35, 0.08, 0x78350f, 15.2, 2.4, -9.74, { bevel: 0.015 });
    const menuFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.45, 1.18),
      new THREE.MeshStandardMaterial({ map: this._textures.menuBoard, roughness: 0.85 })
    );
    menuFace.position.set(15.2, 2.4, -9.68);
    this.scene.add(menuFace);

    // Gaming / Coding Booth
    const cafeDesk = this._createBeveledBox(3.6, 0.1, 1.35, 0x1e293b, 9.5, 0.82, -7.2, { radius: 0.12, bevel: 0.025 });
    this._createBeveledBox(3.5, 0.78, 0.12, 0x06b6d4, 9.5, 0.41, -7.8, { emissive: 0x0891b2, emissiveIntensity: 0.35, bevel: 0.02 });
    this._addCollider(7.6, 11.4, -8.0, -6.4);
    this._createWorkstationProps(9.5, 0.87, -7.2, 0x22d3ee, true);
    this._createChair(9.5, -5.9, Math.PI, 0x0891b2);
    this._registerInteractable('cyber_cafe_desk', 'Code at Cyber Cafe (+25% Speed)', 'open_laptop_cafe', cafeDesk, 9.5, -5.3, 2.8, 0x22d3ee);

    // Espresso Bar + Lathe Stools + Commercial Espresso Machine
    const bar = this._createBeveledBox(2.8, 1.0, 1.4, 0x451a03, 15.2, 0.5, -6.8, { bevel: 0.03 });
    this._createBeveledBox(2.9, 0.1, 1.5, 0x92400e, 15.2, 1.05, -6.8, { radius: 0.1, bevel: 0.025 });
    this._createBeveledBox(0.85, 0.62, 0.58, 0x475569, 14.8, 1.4, -6.8, { metalness: 0.75, roughness: 0.25, bevel: 0.03 });
    this._createBeveledBox(0.8, 0.55, 0.6, 0xe0f2fe, 15.9, 1.36, -6.8, { transparent: true, opacity: 0.55, bevel: 0.02 });
    this._addCollider(13.7, 16.7, -7.6, -6.0);
    this._registerInteractable('coffee_cafe', 'Buy Cafe Espresso (+25% Energy, ₹400)', 'coffee', bar, 15.2, -5.0, 2.6, 0xf59e0b);

    // Bistro Meetup Table (Lathe Pedestal)
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.36, 0),
      new THREE.Vector2(0.08, 0.12),
      new THREE.Vector2(0.07, 0.72),
      new THREE.Vector2(0.75, 0.74),
      new THREE.Vector2(0.76, 0.8),
      new THREE.Vector2(0, 0.8)
    ], 22, 0x92400e, 11.5, 0.06, -1.5, { roughness: 0.45 });
    this._addCollider(10.7, 12.3, -2.3, -0.7);
    this._createPottedPlant(5.2, -8.8, 1.0, 0.12);
  }

  _buildTechStore() {
    this._createBox(14, 0.12, 14, 0xe2e8f0, 29, 0.06, -3, { map: this._textures.tile, castShadow: false });
    this._createBeveledBox(14, 4.8, 11, 0xf1f5f9, 29, 2.4, -4.5, { radius: 0.35, bevel: 0.08 });
    this._addCollider(21.8, 36.2, -10.2, 1.2);

    // Curved Pavilion Canopy Roof
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-7.2, 0);
    roofShape.quadraticCurveTo(0, 1.5, 7.2, 0);
    roofShape.lineTo(7.2, -0.32);
    roofShape.quadraticCurveTo(0, 1.18, -7.2, -0.32);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 12.6,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    roofGeo.center();
    const roofMesh = new THREE.Mesh(
      roofGeo,
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.25 })
    );
    roofMesh.position.set(29, 5.25, -4.0);
    roofMesh.castShadow = true;
    this.scene.add(roofMesh);

    // Brushed Aluminum Pillars & Glass Facade
    for (const px of [22.3, 26.8, 31.2, 35.7]) {
      this._createCyl(0.2, 0.2, 4.8, 0x64748b, px, 2.4, 1.15, 14, { metalness: 0.75, roughness: 0.25 });
    }
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0
    });
    const facade = new THREE.Mesh(new THREE.BoxGeometry(13.2, 3.4, 0.16), glassMat);
    facade.position.set(29, 1.9, 1.1);
    this.scene.add(facade);

    const sign = this._createBox(6.2, 1.3, 0.3, 0x0f172a, 29, 4.2, 1.3);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('TECH STORE', '#0f172a', '#60a5fa')
    });

    // Display Pedestals with Mini Laptops
    for (const dx of [25.0, 33.0]) {
      this._createLathe([
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.55, 0),
        new THREE.Vector2(0.52, 0.85),
        new THREE.Vector2(0.6, 0.92),
        new THREE.Vector2(0, 0.92)
      ], 20, 0xf8fafc, dx, 0.06, 0.0, { roughness: 0.3 });
      this._createBeveledBox(0.52, 0.05, 0.38, 0x334155, dx, 1.02, 0.0, { metalness: 0.6, bevel: 0.01 });
      const lid = this._createBeveledBox(0.5, 0.34, 0.04, 0x0f172a, dx, 1.2, -0.17, { emissive: 0x38bdf8, emissiveIntensity: 0.7, bevel: 0.01 });
      lid.rotation.x = -0.22;
    }

    // Sleek Digital Kiosk
    const kiosk = this._createBeveledBox(2.5, 1.1, 1.1, 0x1e293b, 29, 0.55, 2.4, { metalness: 0.5, radius: 0.16, bevel: 0.04 });
    const kioskBezel = this._createBeveledBox(1.88, 0.78, 0.08, 0x0f172a, 29, 1.5, 2.4, { metalness: 0.5, bevel: 0.015 });
    kioskBezel.rotation.x = -0.15;
    const kioskScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.74, 0.66),
      new THREE.MeshStandardMaterial({
        map: this._textures.codeScreen,
        emissive: 0x3b82f6,
        emissiveMap: this._textures.codeScreen,
        emissiveIntensity: 0.65,
        roughness: 0.15
      })
    );
    kioskScreen.position.set(29, 1.5, 2.448);
    kioskScreen.rotation.x = -0.15;
    this.scene.add(kioskScreen);
    this._addCollider(27.6, 30.4, 1.7, 3.1);
    this._registerInteractable('tech_store', 'Tech Store (PC Upgrades & Laptop)', 'open_tech_store', kiosk, 29, 4.2, 2.9, 0x60a5fa);
  }

  _buildCityHall() {
    this._createBeveledBox(16, 6.4, 12, 0xf8fafc, -10, 3.2, 31.5, { bevel: 0.08 });
    this._addCollider(-18.2, -1.8, 25.0, 37.5);

    // Beveled Granite Steps
    this._createBeveledBox(14.2, 0.25, 1.8, 0xcbd5e1, -10, 0.125, 24.8, { bevel: 0.03 });
    this._createBeveledBox(13.2, 0.25, 1.2, 0xe2e8f0, -10, 0.35, 25.1, { bevel: 0.03 });

    // Triangular Gabled Pediment Roof
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-8.4, 0);
    pedShape.lineTo(0, 2.1);
    pedShape.lineTo(8.4, 0);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, {
      depth: 12.6,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2
    });
    pedGeo.center();
    const pedMesh = new THREE.Mesh(
      pedGeo,
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 })
    );
    pedMesh.position.set(-10, 7.55, 31.5);
    pedMesh.castShadow = true;
    this.scene.add(pedMesh);

    // Sculpted Domed Clock Cupola (LatheGeometry Dome + Finial!)
    this._createBeveledBox(4.8, 2.2, 4.8, 0xf1f5f9, -10, 9.0, 30.5, { bevel: 0.05 });
    const domePts = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      domePts.push(new THREE.Vector2(Math.cos(a) * 2.1, Math.sin(a) * 2.0));
    }
    domePts.push(new THREE.Vector2(0.1, 2.45));
    domePts.push(new THREE.Vector2(0.0, 2.75));
    this._createLathe(domePts, 24, 0xb45309, -10, 10.1, 30.5, { metalness: 0.65, roughness: 0.28 });

    const clock = this._createCyl(0.85, 0.85, 0.12, 0xffffff, -10, 9.0, 28.05, 24);
    clock.rotation.x = Math.PI / 2;
    clock.material = new THREE.MeshStandardMaterial({ map: this._textures.clock });

    // Classical Lathe Columns (Entasis Taper + Plinth + Capital)
    const colPts = [
      new THREE.Vector2(0.55, 0),
      new THREE.Vector2(0.55, 0.28),
      new THREE.Vector2(0.42, 0.42),
      new THREE.Vector2(0.42, 2.6),
      new THREE.Vector2(0.35, 5.2),
      new THREE.Vector2(0.54, 5.55),
      new THREE.Vector2(0.54, 5.8)
    ];
    for (const px of [-15.5, -12.2, -7.8, -4.5]) {
      this._createLathe(colPts, 18, 0xf1f5f9, px, 0.45, 25.0, { roughness: 0.48 });
    }

    // Flagpole & Waving Banner
    this._createCyl(0.05, 0.07, 5.5, 0xe2e8f0, -3.5, 10.2, 26.2, 10);
    const flagGeo = new THREE.PlaneGeometry(1.7, 0.95, 12, 4);
    const posAttr = flagGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const fx = posAttr.getX(i);
      posAttr.setZ(i, Math.sin((fx + 0.85) * 3.5) * 0.12);
    }
    flagGeo.computeVertexNormals();
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: 0x2563eb, side: THREE.DoubleSide, roughness: 0.65 })
    );
    flag.position.set(-2.65, 12.2, 26.2);
    this.scene.add(flag);

    const sign = this._createBox(6.2, 1.3, 0.3, 0x1e293b, -10, 5.4, 25.4);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('CITY HALL', '#1e293b', '#fbbf24')
    });

    this._createPottedPlant(-16.5, 24.4, 1.15);
    this._createPottedPlant(-3.5, 24.4, 1.15);

    const podium = this._createBeveledBox(2.2, 1.0, 1.2, 0x475569, -10, 0.5, 23.2, { bevel: 0.04 });
    this._createBeveledBox(2.3, 0.14, 1.3, 0xfbbf24, -10, 1.05, 23.2, { metalness: 0.7, bevel: 0.02 });
    this._addCollider(-11.2, -8.8, 22.5, 23.9);
    this._registerInteractable('city_hall', 'City Hall (Register Agency)', 'open_city_hall', podium, -10, 21.8, 2.9, 0xfbbf24);
  }

  _buildOfficeTower() {
    this._createBox(22, 0.14, 14, 0xe2e8f0, 15, 0.07, 31, { map: this._textures.tile, castShadow: false });
    this._createBeveledBox(22, 4.5, 0.5, 0x1e293b, 15, 2.25, 38, { bevel: 0.04 });
    this._addCollider(3.8, 26.2, 37.6, 38.4);
    this._createBeveledBox(0.5, 4.5, 14, 0x1e293b, 4, 2.25, 31, { bevel: 0.04 });
    this._addCollider(3.6, 4.4, 24, 38);
    this._createBeveledBox(0.5, 4.5, 14, 0x1e293b, 26, 2.25, 31, { bevel: 0.04 });
    this._addCollider(25.6, 26.4, 24, 38);

    const officeLight = new THREE.PointLight(0xe0f2fe, 0.45, 22, 1.4);
    officeLight.position.set(15, 3.6, 30);
    this.scene.add(officeLight);
    this.interiorLights.push(officeLight);

    // Beveled Glass Skyscraper Core (ExtrudeGeometry with smooth rounded corners!)
    const towerGeo = new THREE.ExtrudeGeometry(this._roundedRectShape(21.4, 8.0, 0.85), {
      depth: 11.8,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.12,
      bevelSegments: 3
    });
    towerGeo.center();
    towerGeo.rotateX(Math.PI / 2);
    const towerMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.65,
      metalness: 0.45,
      roughness: 0.1,
      clearcoat: 1.0
    });
    const towerMesh = new THREE.Mesh(towerGeo, towerMat);
    towerMesh.position.set(15, 10.5, 34);
    towerMesh.castShadow = true;
    this.scene.add(towerMesh);

    for (const fy of [7.5, 10.5, 13.5, 16.4]) {
      this._createBeveledBox(22.1, 0.35, 8.6, 0x0f172a, 15, fy, 34, { radius: 0.9, metalness: 0.6, bevel: 0.04 });
    }
    this._createCyl(0.05, 0.18, 4.4, 0x94a3b8, 15, 18.8, 34, 12);
    this._createBox(0.28, 0.28, 0.28, 0xf43f5e, 15, 21.0, 34, { emissive: 0xf43f5e, emissiveIntensity: 1.2 });

    const sign = this._createBox(7.4, 1.4, 0.35, 0x0f172a, 15, 5.2, 29.8);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('OFFICE TOWER', '#0f172a', '#34d399')
    });

    const kiosk = this._createBeveledBox(2.4, 1.1, 1.1, 0x0f172a, 15, 0.55, 23.2, { radius: 0.15, bevel: 0.04 });
    this._createBeveledBox(2.5, 0.12, 1.2, 0x10b981, 15, 1.12, 23.2, { emissive: 0x10b981, emissiveIntensity: 0.35, bevel: 0.02 });
    this._addCollider(13.7, 16.3, 22.5, 23.9);
    this._registerInteractable('office_tower', 'Office Tower (Lease / Upgrade)', 'open_office_tower', kiosk, 15, 21.8, 2.9, 0x34d399);

    // Server Rack & Lobby Palms
    this._createBeveledBox(1.1, 2.4, 0.9, 0x090d16, 24.4, 1.2, 36.2, { bevel: 0.03 });
    for (let ly = 0.5; ly <= 2.0; ly += 0.35) {
      this._createBox(0.75, 0.08, 0.05, 0x10b981, 24.4, ly, 35.72, { emissive: 0x10b981, emissiveIntensity: 0.9 });
    }
    this._createPottedPlant(5.2, 25.2, 1.15, 0.14);
    this._createPottedPlant(24.6, 25.2, 1.15, 0.14);

    // 8 Beveled Staff Workstations
    const deskCoords = [
      [10.5, 27.5], [14.0, 27.5], [17.5, 27.5], [21.0, 27.5],
      [10.5, 32.0], [14.0, 32.0], [17.5, 32.0], [21.0, 32.0]
    ];
    for (const [dx, dz] of deskCoords) {
      this._createBeveledBox(2.1, 0.09, 1.05, 0xf8fafc, dx, 0.8, dz, { radius: 0.08, bevel: 0.02 });
      for (const lx of [dx - 0.95, dx + 0.95]) {
        this._createCyl(0.035, 0.03, 0.78, 0x475569, lx, 0.4, dz, 10, { metalness: 0.6 });
      }
      this._createWorkstationProps(dx, 0.845, dz + 0.1, 0x38bdf8, false);
      this._createChair(dx, dz - 0.85, 0, 0x334155);
      this._addCollider(dx - 1.08, dx + 1.08, dz - 0.55, dz + 0.55);
      this.officeDeskPositions.push(new THREE.Vector3(dx, 0, dz - 0.95));
    }

    const founderDesk = this._createBeveledBox(2.5, 0.1, 1.25, 0x78350f, 6.8, 0.82, 28.5, { radius: 0.1, bevel: 0.025 });
    this._createBeveledBox(2.3, 0.78, 1.05, 0x451a03, 6.8, 0.41, 28.5, { bevel: 0.02 });
    this._createWorkstationProps(6.8, 0.87, 28.5, 0x10b981, true);
    this._createChair(6.8, 27.3, 0, 0x065f46);
    this._addCollider(5.5, 8.1, 27.8, 29.2);
    this._registerInteractable('office_desk', 'Code at Agency Office', 'open_laptop_office', founderDesk, 6.8, 26.8, 2.8, 0x10b981);
  }

  _buildStreetProps() {
    // Extended Streetlamps across x: -46..54
    const lampXs = [-46, -30, -14, -2, 10, 22, 34, 48];
    for (const lx of lampXs) {
      for (const lz of [9.4, 18.6]) {
        const armDir = lz < 14 ? 0.65 : -0.65;
        this._createLathe([
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.24, 0),
          new THREE.Vector2(0.2, 0.35),
          new THREE.Vector2(0.11, 0.55)
        ], 14, 0x1e293b, lx, 0.06, lz, { metalness: 0.7 });

        this._createTube([
          new THREE.Vector3(lx, 0.55, lz),
          new THREE.Vector3(lx, 3.65, lz),
          new THREE.Vector3(lx, 4.35, lz + armDir * 0.45),
          new THREE.Vector3(lx, 4.18, lz + armDir)
        ], 0.068, 16, 0x334155, { metalness: 0.7, roughness: 0.3 });

        this._createLathe([
          new THREE.Vector2(0.08, 0.14),
          new THREE.Vector2(0.28, 0),
          new THREE.Vector2(0.05, 0)
        ], 14, 0x0f172a, lx, 4.12, lz + armDir, { metalness: 0.7 });

        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xfbbf24,
          emissiveIntensity: 0.1
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), bulbMat);
        bulb.position.set(lx, 4.04, lz + armDir);
        this.scene.add(bulb);

        let pointLight = null;
        if (lz < 14 && (lx === -30 || lx === -2 || lx === 22)) {
          pointLight = new THREE.PointLight(0xfde68a, 0, 18, 1.5);
          pointLight.visible = false;
          pointLight.position.set(lx, 3.95, lz + armDir);
          this.scene.add(pointLight);
        }

        this.streetLights.push({ bulbMat, pointLight });
        this._addCollider(lx - 0.35, lx + 0.35, lz - 0.35, lz + 0.35);
      }
    }

    // Organic Curved-Trunk Trees with Branching Limbs
    const treeCoords = [
      [-53, 5.5], [-37, 5.5], [-21, 5.5], [-21, 22], [1, 22], [20, 5.5], [37.5, 5.5], [56, 5.5], [28, 22.5], [56, 22.5], [-38, 22]
    ];
    const greens = [0x15803d, 0x16a34a, 0x22c55e, 0x166534];
    treeCoords.forEach(([tx, tz], idx) => {
      this._addContactShadow(tx, tz, 3.4, 3.4);
      this._createBeveledBox(1.5, 0.14, 1.5, 0x475569, tx, 0.08, tz, { castShadow: false, bevel: 0.02 });

      // Curved organic trunk
      this._createTube([
        new THREE.Vector3(tx, 0.08, tz),
        new THREE.Vector3(tx + 0.08, 1.1, tz - 0.05),
        new THREE.Vector3(tx - 0.06, 2.25, tz + 0.06)
      ], 0.24, 10, 0x78350f, { roughness: 0.92 });

      // Secondary branches
      this._createTube([
        new THREE.Vector3(tx, 1.65, tz),
        new THREE.Vector3(tx - 0.55, 2.3, tz + 0.35)
      ], 0.11, 6, 0x78350f, { roughness: 0.92 });
      this._createTube([
        new THREE.Vector3(tx, 1.75, tz),
        new THREE.Vector3(tx + 0.55, 2.35, tz - 0.3)
      ], 0.11, 6, 0x78350f, { roughness: 0.92 });

      const clusters = [
        [0, 2.85, 0, 1.25],
        [-0.78, 2.42, 0.45, 0.9],
        [0.75, 2.48, -0.38, 0.92],
        [0.14, 3.52, 0.12, 0.85]
      ];
      clusters.forEach(([cx, cy, cz, cr], cIdx) => {
        const foliage = new THREE.Mesh(
          this._sharedFoliageGeo,
          this._getMat(greens[(idx + cIdx) % greens.length], { roughness: 0.8 })
        );
        foliage.scale.set(1.08 * cr, 0.88 * cr, 1.05 * cr);
        foliage.position.set(tx + cx, cy, tz + cz);
        foliage.castShadow = true;
        this.scene.add(foliage);
      });
      this._addCollider(tx - 0.55, tx + 0.55, tz - 0.55, tz + 0.55);
    });

    // Curved Cast-Iron & Wood Park Benches
    for (const [bx, bz] of [[2.5, 5.6], [24.5, 20.6], [-19, 19.6]]) {
      this._createBeveledBox(1.9, 0.08, 0.58, 0x92400e, bx, 0.46, bz, { bevel: 0.015 });
      this._createBeveledBox(1.9, 0.44, 0.08, 0x92400e, bx, 0.78, bz - 0.28, { bevel: 0.015 });
      for (const lx of [bx - 0.82, bx + 0.82]) {
        this._createTube([
          new THREE.Vector3(lx, 0.1, bz + 0.25),
          new THREE.Vector3(lx, 0.46, bz + 0.25),
          new THREE.Vector3(lx, 0.65, bz + 0.15),
          new THREE.Vector3(lx, 0.65, bz - 0.26),
          new THREE.Vector3(lx, 0.1, bz - 0.26)
        ], 0.04, 12, 0x1e293b, { metalness: 0.7 });
      }
      this._addCollider(bx - 1.0, bx + 1.0, bz - 0.38, bz + 0.38);
    }

    // Lathe Recycling Bins & Fire Hydrant
    for (const [rx, rz] of [[3.3, 8.6], [20.5, 8.6], [12.0, 19.2]]) {
      this._createLathe([
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.24, 0),
        new THREE.Vector2(0.28, 0.78),
        new THREE.Vector2(0.3, 0.84),
        new THREE.Vector2(0.22, 0.94),
        new THREE.Vector2(0, 0.96)
      ], 16, 0x0f766e, rx, 0.06, rz);
      this._addCollider(rx - 0.35, rx + 0.35, rz - 0.35, rz + 0.35);
    }

    // Fire Hydrant on North Sidewalk
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.2, 0),
      new THREE.Vector2(0.16, 0.55),
      new THREE.Vector2(0.22, 0.62),
      new THREE.Vector2(0.14, 0.78),
      new THREE.Vector2(0, 0.86)
    ], 14, 0xdc2626, -3.2, 0.08, 8.8, { roughness: 0.35, metalness: 0.3 });
    this._addCollider(-3.5, -2.9, 8.5, 9.1);

    // Rooftop HVAC & Solar Panel on Apartment/Cafe side
    this._createBeveledBox(1.8, 0.45, 1.4, 0x64748b, -15.5, 4.05, -8.5, { metalness: 0.4, bevel: 0.03 });
    this._createBeveledBox(3.4, 0.12, 2.2, 0x1e3a8a, 14.5, 4.45, -8.2, { metalness: 0.6, bevel: 0.02 });

    // Tall Illuminated 3D Downtown Billboard (Courtyard Plaza, facing main street)
    for (const px of [-2.1, 2.1]) {
      this._createBeveledBox(0.75, 0.36, 0.75, 0x475569, px, 0.2, -8.2, { bevel: 0.04 });
      this._createCyl(0.16, 0.19, 4.1, 0x334155, px, 2.25, -8.2, 10, { metalness: 0.75 });
      this._addCollider(px - 0.4, px + 0.4, -8.6, -7.8);
    }
    // Cross-brace & maintenance catwalk under billboard
    this._createBox(4.2, 0.12, 0.12, 0x475569, 0.0, 2.6, -8.2, { metalness: 0.7 });
    this._createBeveledBox(7.2, 0.12, 0.85, 0x334155, 0.0, 3.85, -7.75, { metalness: 0.65, bevel: 0.02 });

    // Billboard Frame & Glowing Canvas Face
    this._createBeveledBox(7.4, 3.15, 0.34, 0x09090b, 0.0, 5.5, -8.2, { metalness: 0.45, bevel: 0.05 });
    const billboardTex = this._makeCanvasTex(768, 320, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(16, 16, w - 32, 62);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = '#09090b';
      ctx.font = '900 32px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CODEEMPIRE 3D  //  OFFICIAL EDITION', w / 2, 58);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px Inter, Segoe UI, sans-serif';
      ctx.fillText('KAUSTAV BHATTACHARYA', w / 2, 175);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 26px Consolas, monospace';
      ctx.fillText('CREATED & ENGINEERED BY', w / 2, 122);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText('WELCOME TO MY 3D TECH EMPIRE', w / 2, 248);
    });
    const billboardMat = new THREE.MeshStandardMaterial({
      map: billboardTex,
      emissive: 0xffffff,
      emissiveMap: billboardTex,
      emissiveIntensity: 0.22,
      roughness: 0.35
    });
    this.nightGlowMaterials.push({ mat: billboardMat, day: 0.22, night: 0.95 });
    const billboardFace = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.75), billboardMat);
    billboardFace.position.set(0.0, 5.5, -8.01);
    this.scene.add(billboardFace);

    // 3 Overhanging Gooseneck Floodlights Illuminating the Billboard
    const floodBulbMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.2 });
    this.nightGlowMaterials.push({ mat: floodBulbMat, day: 0.2, night: 1.8 });
    for (const fx of [-2.4, 0.0, 2.4]) {
      this._createTube([
        new THREE.Vector3(fx, 6.95, -8.1),
        new THREE.Vector3(fx, 7.35, -7.5),
        new THREE.Vector3(fx, 7.05, -7.05)
      ], 0.045, 8, 0x334155, { metalness: 0.75 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), floodBulbMat);
      bulb.position.set(fx, 6.98, -7.05);
      this.scene.add(bulb);
    }

    // Outdoor Cyber Cafe Patio Umbrella & Bistro Table (Sidewalk terrace)
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.28, 0),
      new THREE.Vector2(0.06, 0.1),
      new THREE.Vector2(0.05, 0.7),
      new THREE.Vector2(0.62, 0.72),
      new THREE.Vector2(0.64, 0.78),
      new THREE.Vector2(0, 0.78)
    ], 18, 0x92400e, 7.2, 0.12, 5.4);
    this._createCyl(0.03, 0.03, 2.3, 0xe2e8f0, 7.2, 1.9, 5.4, 8);
    this._createLathe([
      new THREE.Vector2(0, 0.55),
      new THREE.Vector2(0.85, 0.35),
      new THREE.Vector2(1.45, 0.05),
      new THREE.Vector2(1.42, 0.0)
    ], 10, 0x06b6d4, 7.2, 2.5, 5.4, { roughness: 0.6 });
    this._addCollider(6.4, 8.0, 4.7, 6.1);

    // City Bus Stop Shelter (x: 20, z: 19.6)
    this._createBeveledBox(3.8, 0.14, 1.7, 0x334155, 20.5, 2.55, 19.8, { metalness: 0.65, bevel: 0.03 });
    for (const bx of [18.8, 22.2]) {
      this._createCyl(0.05, 0.05, 2.45, 0x475569, bx, 1.3, 20.4, 8, { metalness: 0.7 });
    }
    this._createBox(3.5, 2.2, 0.08, 0xbae6fd, 20.5, 1.35, 20.5, { transparent: true, opacity: 0.42 });
    this._createBeveledBox(2.4, 0.1, 0.52, 0x92400e, 20.5, 0.52, 20.0, { bevel: 0.015 });
    const busAdMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.25 });
    this.nightGlowMaterials.push({ mat: busAdMat, day: 0.2, night: 1.1 });
    const busAd = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 1.0), busAdMat);
    busAd.position.set(18.75, 1.4, 19.8);
    this.scene.add(busAd);
    this._addCollider(18.5, 22.5, 19.3, 20.7);

    // Crosswalk Traffic Signal Poles
    for (const [tx, tz] of [[-3.6, 9.7], [15.6, 18.3]]) {
      this._createCyl(0.07, 0.09, 3.6, 0x1e293b, tx, 1.8, tz, 10, { metalness: 0.7 });
      this._createBeveledBox(0.32, 0.85, 0.3, 0x0f172a, tx, 3.3, tz, { bevel: 0.02 });
      const red = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.9 });
      const green = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.2 });
      const rOrb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), red);
      rOrb.position.set(tx, 3.5, tz + (tz < 14 ? 0.16 : -0.16));
      const gOrb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), green);
      gOrb.position.set(tx, 3.12, tz + (tz < 14 ? 0.16 : -0.16));
      this.scene.add(rOrb);
      this.scene.add(gOrb);
      this.trafficSignals.push({ red, green });
      this._addCollider(tx - 0.25, tx + 0.25, tz - 0.25, tz + 0.25);
    }

    // Asphalt Manhole Covers
    for (const mx of [-8, 10, 22]) {
      this._createCyl(0.45, 0.45, 0.04, 0x475569, mx, 0.05, 12.6, 16, { metalness: 0.6, castShadow: false });
    }

    // City Hall Night-Lit Windows & Office Tower Glowing Bands
    const cityWinMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0xfde68a, emissiveIntensity: 0.15 });
    this.nightGlowMaterials.push({ mat: cityWinMat, day: 0.12, night: 1.25 });
    for (const wx of [-14.2, -10, -5.8]) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.14), cityWinMat);
      wMesh.position.set(wx, 2.8, 25.45);
      this.scene.add(wMesh);
    }

    const towerWinMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.18 });
    this.nightGlowMaterials.push({ mat: towerWinMat, day: 0.15, night: 1.1 });
    for (const fy of [8.9, 11.9, 14.9]) {
      for (const wx of [8, 12.5, 17.5, 22]) {
        const wBand = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.14), towerWinMat);
        wBand.position.set(wx, fy, 29.88);
        this.scene.add(wBand);
      }
    }

    // Lush Park Pine Trees & Flowering Shrub Bushes
    const pineCoords = [
      [-24, -13.5], [-17, -13.8], [-10, -13.2], [-3, -13.6], [4, -13.5], [16, -13.8], [30, -13.4], [46, -13.5]
    ];
    for (const [px, pz] of pineCoords) {
      this._createCyl(0.22, 0.32, 1.6, 0x78350f, px, 0.8, pz, 8);
      this._createCyl(0.05, 1.55, 2.1, 0x166534, px, 2.3, pz, 9);
      this._createCyl(0.05, 1.2, 1.8, 0x15803d, px, 3.45, pz, 9);
      this._createCyl(0.02, 0.82, 1.5, 0x16a34a, px, 4.45, pz, 9);
    }

    const bushCoords = [
      [-1.5, 2.8], [-1.5, -5.5], [-1.5, -8.5], [-20.2, 2.2], [-20.2, -4.5],
      [2.2, 2.8], [19.8, 2.8], [-37.2, -3.2], [38.2, 2.2], [-20.2, 26.5], [27.8, 26.5]
    ];
    const flowerCols = [0xf472b6, 0xfef08a, 0xf8fafc, 0xfb7185];
    bushCoords.forEach(([bx, bz], idx) => {
      const bush = new THREE.Mesh(this._sharedFoliageGeo, this._getMat(0x16a34a, { roughness: 0.82 }));
      bush.scale.set(0.85, 0.62, 0.85);
      bush.position.set(bx, 0.42, bz);
      bush.castShadow = true;
      this.scene.add(bush);

      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + idx;
        const fl = new THREE.Mesh(
          this._sharedFoliageGeo,
          this._getMat(flowerCols[(idx + f) % flowerCols.length], { roughness: 0.6 })
        );
        fl.scale.set(0.13, 0.13, 0.13);
        fl.position.set(bx + Math.cos(ang) * 0.48, 0.56 + (f % 2) * 0.15, bz + Math.sin(ang) * 0.48);
        this.scene.add(fl);
      }
    });

    // Stepping Stones from Apartment Patio to Park
    for (let sx = -1.6; sx <= 2.2; sx += 0.95) {
      this._createBox(0.55, 0.05, 0.45, 0x94a3b8, sx, 0.04, -11.5 + (sx * 0.2), { castShadow: false });
    }

    // Keep road lanes clear for moving traffic! Park 1 car neatly on Suburban House driveway
    const parked = this.createSculptedCarMesh(0xef4444, false);
    parked.group.position.set(51.5, 0, 3.2);
    parked.group.rotation.y = Math.PI / 2;
    this.scene.add(parked.group);
    this._addCollider(50.3, 52.7, 1.0, 5.4);
  }

  _buildShoppingMall() {
    // MetroTech Shopping Mall (x: 30..54, z: 25..40)
    this._createBox(26, 0.14, 17, 0xf1f5f9, 42, 0.07, 32.5, { map: this._textures.tile, castShadow: false });
    this._createBeveledBox(24, 6.4, 14, 0xf8fafc, 42, 3.2, 33.5, { radius: 0.4, bevel: 0.1 });
    this._addCollider(29.8, 54.2, 26.2, 40.8);

    // Grand Curved Glass Atrium Roof
    const domeShape = new THREE.Shape();
    domeShape.moveTo(-7.2, 0);
    domeShape.quadraticCurveTo(0, 3.2, 7.2, 0);
    domeShape.closePath();
    const domeGeo = new THREE.ExtrudeGeometry(domeShape, { depth: 12.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3 });
    domeGeo.center();
    const domeMesh = new THREE.Mesh(
      domeGeo,
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, roughness: 0.08, metalness: 0.2, clearcoat: 1.0 })
    );
    domeMesh.position.set(42, 7.6, 33.5);
    this.scene.add(domeMesh);

    // Mall Night-Lit Boutique Shop Windows
    const mallWinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.2 });
    this.nightGlowMaterials.push({ mat: mallWinMat, day: 0.18, night: 1.3 });
    for (const wx of [34.5, 38.5, 45.5, 49.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.16), mallWinMat);
      win.position.set(wx, 2.2, 26.42);
      this.scene.add(win);
    }

    // Glowing Mall Marquee Sign
    this._createBeveledBox(10.5, 0.28, 1.4, 0xdb2777, 42, 5.2, 26.1, { emissive: 0xbe185d, emissiveIntensity: 0.4, bevel: 0.04 });
    const sign = this._createBox(9.2, 1.5, 0.35, 0x0f172a, 42, 6.2, 26.3);
    sign.material = new THREE.MeshStandardMaterial({
      map: this._makeSignTexture('METRO SHOPPING MALL', '#1e1b4b', '#f472b6')
    });

    // Tiered Plaza Water Fountain
    this._createLathe([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(1.7, 0),
      new THREE.Vector2(1.75, 0.42),
      new THREE.Vector2(1.5, 0.42),
      new THREE.Vector2(0.32, 0.35),
      new THREE.Vector2(0.28, 1.1),
      new THREE.Vector2(0.95, 1.25),
      new THREE.Vector2(0.18, 1.32),
      new THREE.Vector2(0, 1.55)
    ], 24, 0xcbd5e1, 35.5, 0.08, 23.2);
    this._createCyl(1.48, 1.48, 0.08, 0x38bdf8, 35.5, 0.4, 23.2, 20, { emissive: 0x0284c7, emissiveIntensity: 0.35 });
    this._addCollider(33.7, 37.3, 21.4, 25.0);

    // Mall Concierge & Food Court Kiosk
    const kiosk = this._createBeveledBox(3.4, 1.15, 1.3, 0x312e81, 42, 0.58, 24.4, { radius: 0.16, bevel: 0.04 });
    this._createBeveledBox(3.5, 0.12, 1.4, 0xf472b6, 42, 1.18, 24.4, { emissive: 0xec4899, emissiveIntensity: 0.4, bevel: 0.02 });
    this._addCollider(40.1, 43.9, 23.6, 25.2);
    this._registerInteractable('shopping_mall', 'Metro Mall (Food Court & Upgrades)', 'open_mall', kiosk, 42, 22.4, 3.0, 0xf472b6);
  }

  _buildResidentialHouses() {
    const buildHouse = (cx, cz, w, d, wallCol, roofCol, facingSouth = true) => {
      const h = 3.8;
      this._createBeveledBox(w, h, d, wallCol, cx, h / 2, cz, { bevel: 0.06 });
      this._addCollider(cx - w / 2 - 0.2, cx + w / 2 + 0.2, cz - d / 2 - 0.2, cz + d / 2 + 0.2);

      // Pitched Gabled Roof
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-w / 2 - 0.55, 0);
      roofShape.lineTo(0, 2.3);
      roofShape.lineTo(w / 2 + 0.55, 0);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.8, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
      roofGeo.center();
      const roof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.72 }));
      roof.position.set(cx, h + 1.12, cz);
      roof.castShadow = true;
      this.scene.add(roof);

      // Brick Chimney
      this._createBeveledBox(0.85, 2.2, 0.85, 0x991b1b, cx + w * 0.26, h + 1.6, cz - d * 0.18, { bevel: 0.03 });

      // Front Door, Porch & Glowing Windows
      const frontZ = facingSouth ? cz + d / 2 + 0.06 : cz - d / 2 - 0.06;
      const porchZ = facingSouth ? frontZ + 0.75 : frontZ - 0.75;
      this._createBeveledBox(3.4, 0.22, 1.5, 0x94a3b8, cx, 0.11, porchZ, { bevel: 0.03 });
      this._createBeveledBox(1.25, 2.35, 0.16, 0x78350f, cx, 1.25, frontZ, { bevel: 0.02 });

      const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0xfef08a, emissiveIntensity: 0.15 });
      this.nightGlowMaterials.push({ mat: winMat, day: 0.12, night: 1.25 });
      for (const wx of [cx - w * 0.3, cx + w * 0.3]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 0.14), winMat);
        win.position.set(wx, 2.15, frontZ);
        this.scene.add(win);
      }

      // Porch Lantern & Garden Shrubs
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), winMat);
      lantern.position.set(cx + 0.9, 2.35, frontZ + (facingSouth ? 0.12 : -0.12));
      this.scene.add(lantern);
      this._createPottedPlant(cx - 2.0, porchZ, 0.85);
      this._createPottedPlant(cx + 2.0, porchZ, 0.85);
    };

    // North-side Houses
    buildHouse(-44, -3.5, 10.5, 10.5, 0xfef3c7, 0xb45309, true);   // West Townhouse
    buildHouse(46.5, -3.5, 11.5, 10.5, 0xe2e8f0, 0x1e3a8a, true);  // East Suburban Home
    // Driveway beside East Suburban Home
    this._createBox(4.2, 0.08, 10, 0x94a3b8, 51.5, 0.04, 3.2, { castShadow: false });

    // South-side Houses (west of City Hall)
    buildHouse(-29, 30.5, 11.0, 10.5, 0xdbeafe, 0x0f766e, false);  // South-West Cottage
    buildHouse(-45, 30.5, 11.5, 10.5, 0xfecdd3, 0x475569, false);  // Corner Craftsman Home
  }

  createSculptedCarMesh(bodyColor, includeBeam = false) {
    const g = new THREE.Group();
    const wheelMeshes = [];

    if (!this._sharedCarGeo) {
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-2.0, 0.28);
      bodyShape.lineTo(2.02, 0.28);
      bodyShape.quadraticCurveTo(2.12, 0.55, 1.92, 0.78);
      bodyShape.lineTo(1.12, 0.88);
      bodyShape.lineTo(0.45, 1.44);
      bodyShape.quadraticCurveTo(-0.25, 1.52, -0.98, 1.42);
      bodyShape.lineTo(-1.72, 0.92);
      bodyShape.quadraticCurveTo(-2.08, 0.82, -2.05, 0.42);
      bodyShape.closePath();

      const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
        depth: 1.66,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.08,
        bevelSegments: 2
      });
      bodyGeo.translate(0, 0, -0.83);

      const cabinShape = new THREE.Shape();
      cabinShape.moveTo(-1.5, 0.92);
      cabinShape.lineTo(0.95, 0.92);
      cabinShape.lineTo(0.38, 1.35);
      cabinShape.lineTo(-0.92, 1.35);
      cabinShape.closePath();
      const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
        depth: 1.72,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1
      });
      cabinGeo.translate(0, 0, -0.86);

      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 14);
      wheelGeo.rotateX(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.24, 10);
      rimGeo.rotateX(Math.PI / 2);

      this._sharedCarGeo = { bodyGeo, cabinGeo, wheelGeo, rimGeo };
    }

    const paint = this._getMat(bodyColor, { metalness: 0.38, roughness: 0.22 });
    const glass = this._getMat(0x0f172a, { metalness: 0.6, roughness: 0.12 });
    const tire = this._getMat(0x09090b, { roughness: 0.9 });
    const rim = this._getMat(0xe2e8f0, { metalness: 0.85, roughness: 0.2 });

    const bodyMesh = new THREE.Mesh(this._sharedCarGeo.bodyGeo, paint);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    g.add(bodyMesh);
    g.add(new THREE.Mesh(this._sharedCarGeo.cabinGeo, glass));

    for (const wx of [-1.22, 1.24]) {
      for (const wz of [-0.88, 0.88]) {
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(wx, 0.36, wz);
        const w = new THREE.Mesh(this._sharedCarGeo.wheelGeo, tire);
        w.castShadow = true;
        wheelGroup.add(w);
        wheelGroup.add(new THREE.Mesh(this._sharedCarGeo.rimGeo, rim));
        g.add(wheelGroup);
        wheelMeshes.push(wheelGroup);
      }
    }

    const headMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.8 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.8 });
    for (const lz of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(this._unitBoxGeo, headMat);
      hl.scale.set(0.08, 0.16, 0.32);
      hl.position.set(2.04, 0.62, lz);
      g.add(hl);
      const tl = new THREE.Mesh(this._unitBoxGeo, tailMat);
      tl.scale.set(0.08, 0.16, 0.32);
      tl.position.set(-2.04, 0.62, lz);
      g.add(tl);
    }

    let beam = null;
    if (includeBeam) {
      beam = new THREE.SpotLight(0xfef9c3, 0, 16, Math.PI / 5, 0.5, 1.5);
      beam.visible = false;
      beam.position.set(2.1, 0.65, 0);
      const beamTarget = new THREE.Object3D();
      beamTarget.position.set(10.0, 0.1, 0);
      g.add(beam);
      g.add(beamTarget);
      beam.target = beamTarget;
    }

    this.carHeadlights.push({ beam, headMat, tailMat });
    return { group: g, wheelMeshes };
  }

  _buildNightFireflies() {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -22 + Math.random() * 60;
      pos[i * 3 + 1] = 0.8 + Math.random() * 2.4;
      pos[i * 3 + 2] = 4 + Math.random() * 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xd9f99d,
      size: 0.18,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.fireflyPoints = new THREE.Points(geo, this.fireflyMat);
    this.scene.add(this.fireflyPoints);
  }

  _updateStreetLamps(hour) {
    const isNight = hour >= 18 || hour < 6;
    for (const lamp of this.streetLights) {
      lamp.bulbMat.emissiveIntensity = isNight ? 1.55 : 0.1;
      if (lamp.pointLight) {
        lamp.pointLight.intensity = isNight ? 2.8 : 0;
        lamp.pointLight.visible = isNight;
      }
    }
    for (const il of this.interiorLights) {
      il.intensity = isNight ? 1.35 : 0;
      il.visible = isNight;
    }
    for (const item of this.nightGlowMaterials) {
      item.mat.emissiveIntensity = isNight ? item.night : item.day;
    }
    for (const car of this.carHeadlights) {
      if (car.beam) {
        car.beam.intensity = isNight ? 2.6 : 0;
        car.beam.visible = isNight;
      }
      car.headMat.emissiveIntensity = isNight ? 1.6 : 0.35;
      car.tailMat.emissiveIntensity = isNight ? 1.4 : 0.35;
    }
    if (this.fireflyPoints) {
      this.fireflyPoints.visible = isNight;
      this.fireflyMat.opacity = isNight ? 0.85 : 0;
    }
    const greenPhase = hour % 2 === 0;
    for (const sig of this.trafficSignals) {
      sig.red.emissiveIntensity = greenPhase ? 0.15 : 1.3;
      sig.green.emissiveIntensity = greenPhase ? 1.3 : 0.15;
    }
  }

  _syncDynamicVisuals(state) {
    const tier = Math.max(1, Math.min(4, state.pcTier || 1));
    this.pcTowerMeshes.forEach((mesh, idx) => {
      mesh.visible = idx === tier - 1;
    });
  }

  getZoneAt(x, z) {
    if (x >= -36.5 && x <= -21.5 && z >= -10.5 && z <= 4.5) {
      return { name: 'FreshMart Grocery', inCafe: false, inOffice: false };
    }
    if (x >= -18.5 && x <= -3.5 && z >= -10.5 && z <= 4.5) {
      return { name: 'Starting Apartment', inCafe: false, inOffice: false };
    }
    if (x >= 3.5 && x <= 18.5 && z >= -10.5 && z <= 4.5) {
      return { name: '24/7 Cyber Cafe (+25% Speed)', inCafe: true, inOffice: false };
    }
    if (x >= 21.5 && x <= 36.5 && z >= -10.5 && z <= 4.5) {
      return { name: 'Tech Store Plaza', inCafe: false, inOffice: false };
    }
    if (x >= -18.5 && x <= -1.5 && z >= 21 && z <= 37.5) {
      return { name: 'City Hall Plaza', inCafe: false, inOffice: false };
    }
    if (x >= 3.5 && x <= 26.5 && z >= 21.5 && z <= 38.5) {
      return { name: 'Commercial Office Tower', inCafe: false, inOffice: true };
    }
    if (x >= 29.5 && x <= 55.0 && z >= 21.0 && z <= 41.0) {
      return { name: 'Metro Shopping Mall', inCafe: false, inOffice: false };
    }
    if (x <= -37 || x >= 39) {
      return { name: 'Residential Neighborhood', inCafe: false, inOffice: false };
    }
    return { name: 'Downtown Street', inCafe: false, inOffice: false };
  }
}
