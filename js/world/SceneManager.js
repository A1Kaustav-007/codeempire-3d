import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.0095);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      260
    );
    this.cameraOffset = new THREE.Vector3(14, 18, 16);
    this.cameraTarget = new THREE.Vector3(-12, 0.8, -2);
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.clouds = [];
    this._currentHour = 9;

    this._setupEnvironment();
    this._setupLights();
    this._setupSkySunMoonStars();
    this._setupClouds();
    this._bindEvents();
  }

  _setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0xdbeafe);

    const skyPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide })
    );
    skyPanel.position.set(0, 12, 0);
    skyPanel.rotation.x = Math.PI / 2;
    envScene.add(skyPanel);

    const warmPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, side: THREE.DoubleSide })
    );
    warmPanel.position.set(14, 7, 10);
    warmPanel.lookAt(0, 0, 0);
    envScene.add(warmPanel);

    const coolPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide })
    );
    coolPanel.position.set(-14, 6, -10);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    const groundPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({ color: 0x475569, side: THREE.DoubleSide })
    );
    groundPanel.position.set(0, -10, 0);
    groundPanel.rotation.x = Math.PI / 2;
    envScene.add(groundPanel);

    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4b5563, 0.88);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xfff7ed, 0.22);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
    this.sunLight.position.set(22, 30, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 90;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool moonlight directional fill at night (disabled in daytime for FPS)
    this.moonLight = new THREE.DirectionalLight(0x93c5fd, 0);
    this.moonLight.position.set(-20, 28, -16);
    this.moonLight.visible = false;
    this.scene.add(this.moonLight);
  }

  _setupSkySunMoonStars() {
    // Atmospheric gradient Sky Dome
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x0284c7) },
      horizonColor: { value: new THREE.Color(0xbae6fd) },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      sunGlowColor: { value: new THREE.Color(0xfef08a) },
      sunGlowStrength: { value: 0.45 }
    };

    const skyGeo = new THREE.SphereGeometry(165, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunGlowColor;
        uniform float sunGlowStrength;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.15, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.65));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunGlowColor * pow(sunDot, 16.0) * sunGlowStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Visible Sun Sphere + Halo
    this.sunGroup = new THREE.Group();
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false })
    );
    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(6.8, 20, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.28,
        fog: false,
        depthWrite: false
      })
    );
    this.sunGroup.add(sunDisc);
    this.sunGroup.add(sunHalo);
    this.scene.add(this.sunGroup);

    // Visible Moon Sphere + Soft Halo
    this.moonGroup = new THREE.Group();
    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 18, 18),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.22,
        fog: false,
        depthWrite: false
      })
    );
    this.moonGroup.add(moonDisc);
    this.moonGroup.add(moonHalo);
    this.scene.add(this.moonGroup);

    // Starfield (points distributed on upper sky hemisphere)
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 148;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 1.15,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);
  }

  _setupClouds() {
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      transparent: true,
      opacity: 0.92
    });

    const cloudSpecs = [
      { x: -32, y: 26, z: -24, s: 1.4, speed: 0.65 },
      { x: 10, y: 28, z: -18, s: 1.7, speed: 0.45 },
      { x: 42, y: 25, z: 4, s: 1.3, speed: 0.55 },
      { x: -16, y: 29, z: 32, s: 1.6, speed: 0.5 },
      { x: 26, y: 27, z: 42, s: 1.5, speed: 0.7 },
      { x: -42, y: 24, z: 12, s: 1.25, speed: 0.6 },
      { x: 4, y: 31, z: 14, s: 1.35, speed: 0.4 }
    ];

    const puffs = [
      [0, 0, 0, 2.2],
      [-1.9, -0.3, 0.35, 1.65],
      [2.0, -0.25, -0.3, 1.75],
      [0.4, 0.75, 0.2, 1.55],
      [-0.7, 0.55, -0.35, 1.4]
    ];

    const sharedCloudGeo = new THREE.IcosahedronGeometry(1, 1);
    for (const spec of cloudSpecs) {
      const cg = new THREE.Group();
      cg.position.set(spec.x, spec.y, spec.z);
      for (const [px, py, pz, r] of puffs) {
        const puff = new THREE.Mesh(sharedCloudGeo, this.cloudMat);
        puff.scale.set(1.25 * r * spec.s, 0.68 * r * spec.s, r * spec.s);
        puff.position.set(px * spec.s, py * spec.s, pz * spec.s);
        cg.add(puff);
      }
      this.scene.add(cg);
      this.clouds.push({ group: cg, speed: spec.speed });
    }
  }

  _bindEvents() {
    this._onResize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    EventBus.on('time:tick', ({ hourFloat }) => this.updateDayNightLighting(hourFloat));
    EventBus.on('time:frame', ({ hourFloat }) => this.updateDayNightLighting(hourFloat));
  }

  updateDayNightLighting(hourFloat) {
    this._currentHour = hourFloat;
    const sunAngle = ((hourFloat - 6) / 12) * Math.PI;
    const sunHeight = Math.sin(sunAngle);
    const daylight = Math.max(0, Math.min(1, (sunHeight + 0.22) / 1.1));
    const nightAmt = 1 - daylight;

    const dayTop = new THREE.Color(0x0284c7);
    const dayHorizon = new THREE.Color(0xbae6fd);
    const duskTop = new THREE.Color(0x312e81);
    const duskHorizon = new THREE.Color(0xfb923c);
    const nightTop = new THREE.Color(0x020617);
    const nightHorizon = new THREE.Color(0x0f172a);

    let topCol;
    let horizonCol;
    let sunGlowCol = new THREE.Color(0xfef08a);

    if (hourFloat >= 17 && hourFloat <= 20) {
      const t = Math.max(0, 1 - Math.abs(hourFloat - 18.5) / 1.5);
      topCol = nightTop.clone().lerp(dayTop, daylight).lerp(duskTop, t * 0.7);
      horizonCol = nightHorizon.clone().lerp(dayHorizon, daylight).lerp(duskHorizon, t * 0.85);
      sunGlowCol.setHex(0xf97316);
    } else if (hourFloat >= 5 && hourFloat <= 7.5) {
      const t = Math.max(0, 1 - Math.abs(hourFloat - 6.25) / 1.25);
      topCol = nightTop.clone().lerp(dayTop, daylight).lerp(duskTop, t * 0.6);
      horizonCol = nightHorizon.clone().lerp(dayHorizon, daylight).lerp(duskHorizon, t * 0.75);
      sunGlowCol.setHex(0xfb923c);
    } else {
      topCol = nightTop.clone().lerp(dayTop, daylight);
      horizonCol = nightHorizon.clone().lerp(dayHorizon, daylight);
    }

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.horizonColor.value.copy(horizonCol);
    this.skyUniforms.sunGlowColor.value.copy(sunGlowCol);
    this.skyUniforms.sunGlowStrength.value = 0.15 + daylight * 0.45;

    this.scene.background.copy(horizonCol);
    this.scene.fog.color.copy(horizonCol);
    this.scene.fog.density = 0.0075 + nightAmt * 0.0055;

    // Cloud tint across day / sunset / night
    const cloudDay = new THREE.Color(0xffffff);
    const cloudNight = new THREE.Color(0x334155);
    const cloudDusk = new THREE.Color(0xfdba74);
    if ((hourFloat >= 17.2 && hourFloat <= 19.6) || (hourFloat >= 5.3 && hourFloat <= 7.2)) {
      this.cloudMat.color.copy(cloudDay).lerp(cloudDusk, 0.55);
    } else {
      this.cloudMat.color.copy(cloudNight).lerp(cloudDay, daylight);
    }

    // Position Sun & Moon in Sky
    const skyCenter = this.cameraTarget;
    this.skyDome.position.copy(skyCenter);
    this.stars.position.copy(skyCenter);

    const orbitRadius = 115;
    const sunX = Math.cos(sunAngle) * orbitRadius;
    const sunY = Math.sin(sunAngle) * orbitRadius;
    const sunZ = -35;
    this.sunGroup.position.set(skyCenter.x + sunX, sunY, skyCenter.z + sunZ);
    this.sunGroup.visible = sunY > -12;
    this.skyUniforms.sunDir.value.set(sunX, sunY, sunZ).normalize();

    const moonAngle = sunAngle + Math.PI;
    const moonX = Math.cos(moonAngle) * orbitRadius;
    const moonY = Math.sin(moonAngle) * orbitRadius;
    this.moonGroup.position.set(skyCenter.x + moonX, moonY, skyCenter.z + 32);
    this.moonGroup.visible = moonY > -10;

    // Starfield fade in at night
    this.starMat.opacity = Math.max(0, Math.min(0.95, (nightAmt - 0.35) * 1.55));

    // Directional Sun & Cool Moon Lights
    this.sunLight.intensity = 0.14 + daylight * 1.48;
    this.moonLight.intensity = nightAmt * 0.38;
    this.moonLight.visible = nightAmt > 0.08;
    this.hemiLight.intensity = 0.35 + daylight * 0.58;
    this.ambientLight.intensity = 0.2 + daylight * 0.16;

    const shadowSunX = Math.cos(sunAngle) * 28;
    const shadowSunY = Math.max(10, Math.sin(sunAngle) * 32);
    this.sunLight.position.set(
      this.cameraTarget.x + shadowSunX,
      shadowSunY,
      this.cameraTarget.z + 18
    );
    this.sunLight.target.position.copy(this.cameraTarget);
  }

  updateEnvironmentEffects(dt, elapsedSec) {
    // Drift clouds gently across sky
    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 68) {
        c.group.position.x = -58;
      }
    }
    // Gentle star twinkle
    if (this.starMat.opacity > 0.05) {
      this.stars.rotation.y = elapsedSec * 0.004;
    }
  }

  followTarget(worldPos, dt, cameraMode = 'isometric', fpsLook = null) {
    if (cameraMode === 'fps' && fpsLook) {
      // First-Person Eye Camera with subtle walk bobbing
      const eyeHeight = 1.66 + (fpsLook.bobOffset || 0);
      this.camera.position.set(worldPos.x, eyeHeight, worldPos.z);
      const euler = new THREE.Euler(fpsLook.pitch, fpsLook.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
      if (this.camera.fov !== 68) {
        this.camera.fov = 68;
        this.camera.updateProjectionMatrix();
      }
      this.cameraTarget.set(worldPos.x, 0.8, worldPos.z);
      return;
    }

    if (this.camera.fov !== 45) {
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
    }

    const lerpFactor = 1 - Math.exp(-7 * dt);
    this.cameraTarget.x += (worldPos.x - this.cameraTarget.x) * lerpFactor;
    this.cameraTarget.z += (worldPos.z - this.cameraTarget.z) * lerpFactor;
    this.cameraTarget.y = 0.8;

    const desiredPos = this.cameraTarget.clone().add(this.cameraOffset);
    this.camera.position.lerp(desiredPos, lerpFactor);
    this.camera.lookAt(this.cameraTarget);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
