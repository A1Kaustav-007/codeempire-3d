import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';
import { buildDetailedCharacter } from './PlayerController.js';

export class NPCManager {
  constructor(scene, cityBuilder, interactables) {
    this.scene = scene;
    this.cityBuilder = cityBuilder;
    this.interactables = interactables;

    this.staffMeshes = new Map(); // staffId -> { group, targetPos, seated }
    this.founderNPCs = []; // { id, group, contractTemplate }
    this.pedestrians = []; // { rig, z, minX, maxX, dir, speed, walkPhase }
    this.trafficCars = []; // { group, wheelMeshes, laneZ, dir, speed, baseSpeed }
    this._meetupActive = false;

    this._bindEvents();
    this.syncStaff();
    this._spawnPedestrians();
    this._spawnTrafficCars();
  }

  _bindEvents() {
    EventBus.on('agency:staff_changed', () => this.syncStaff());
    EventBus.on('state:loaded', () => this.syncStaff());
    EventBus.on('state:reset', () => {
      this.syncStaff();
      this._despawnFounders();
    });
    EventBus.on('time:hour', ({ hour }) => this._checkEveningMeetup(hour));
    EventBus.on('founder:contract_claimed', (npcId) => this._removeFounder(npcId));
  }

  _createCharacterMesh(preset = {}) {
    return buildDetailedCharacter(preset);
  }

  syncStaff() {
    const s = GameState.get();
    const currentIds = new Set(s.agency.staff.map((st) => st.id));

    // Remove fired/gone staff
    for (const [id, entry] of this.staffMeshes.entries()) {
      if (!currentIds.has(id)) {
        this.scene.remove(entry.group);
        this.staffMeshes.delete(id);
      }
    }

    // Spawn new staff at tower entrance and pathfind to desk
    s.agency.staff.forEach((member, index) => {
      if (!this.staffMeshes.has(member.id)) {
        const presets = {
          junior_dev: {
            shirtColor: 0x10b981,
            accentColor: 0x6ee7b7,
            hairColor: 0x27272a,
            outfit: 'hoodie',
            hairStyle: index % 2 === 0 ? 'swept' : 'bob',
            glasses: index % 2 === 1,
            headphones: index % 2 === 0
          },
          senior_dev: {
            shirtColor: 0x6d28d9,
            accentColor: 0xc4b5fd,
            hairColor: 0x0f172a,
            outfit: 'hoodie',
            hairStyle: 'parted',
            glasses: true,
            headphones: true
          },
          marketer: {
            shirtColor: 0xd97706,
            accentColor: 0xfef3c7,
            hairColor: 0x78350f,
            outfit: 'blazer',
            hairStyle: 'bob',
            glasses: false,
            headphones: false
          }
        };
        const rig = this._createCharacterMesh(presets[member.role] || {});
        const group = rig.root;
        group.position.set(15, 0, 22);
        this.scene.add(group);

        const desks = this.cityBuilder.officeDeskPositions;
        const targetPos = desks[index % desks.length].clone();
        this.staffMeshes.set(member.id, { group, rig, targetPos, walkCycle: index });
      }
    });
  }

  _checkEveningMeetup(hour) {
    const isMeetup = hour >= 18 && hour < 23;
    if (isMeetup && !this._meetupActive) {
      this._spawnFounders();
    } else if (!isMeetup && this._meetupActive) {
      this._despawnFounders();
    }
  }

  _spawnFounders() {
    this._meetupActive = true;
    const spots = this.cityBuilder.cafeMeetupPositions;
    const founderSpecs = [
      {
        id: 'npc_founder_1',
        name: 'Alex (AI Startup Founder)',
        preset: {
          skinColor: 0xf4c29f,
          shirtColor: 0xbe123c,
          accentColor: 0xfda4af,
          hairColor: 0x451a03,
          outfit: 'blazer',
          hairStyle: 'swept',
          glasses: true
        }
      },
      {
        id: 'npc_founder_2',
        name: 'Priya (FinTech Founder)',
        preset: {
          skinColor: 0xd99b72,
          shirtColor: 0x6d28d9,
          accentColor: 0xddd6fe,
          hairColor: 0x09090b,
          outfit: 'blazer',
          hairStyle: 'bob',
          glasses: false
        }
      }
    ];

    founderSpecs.forEach((spec, idx) => {
      const pos = spots[idx % spots.length];
      const rig = this._createCharacterMesh(spec.preset);
      const group = rig.root;
      group.position.set(pos.x, 0, pos.z);
      group.rotation.y = Math.PI;
      this.scene.add(group);

      const ringGeo = new THREE.RingGeometry(0.55, 0.72, 20);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.07, pos.z);
      this.scene.add(ring);

      this.founderNPCs.push({ id: spec.id, group, rig, ring });
      this.interactables.registerDynamic({
        id: spec.id,
        label: `Network with ${spec.name}`,
        actionType: 'founder_meetup',
        mesh: group,
        ring,
        position: new THREE.Vector3(pos.x, 0.8, pos.z),
        radius: 2.7,
        payload: { npcId: spec.id, founderName: spec.name }
      });
    });

    EventBus.emit('toast', {
      message: 'Evening Meetup at Cyber Cafe (18:00-23:00): Startup Founders arrived with off-market deals!',
      type: 'info'
    });
  }

  _removeFounder(npcId) {
    const idx = this.founderNPCs.findIndex((f) => f.id === npcId);
    if (idx !== -1) {
      const f = this.founderNPCs[idx];
      this.scene.remove(f.group);
      this.scene.remove(f.ring);
      this.interactables.unregisterDynamic(npcId);
      this.founderNPCs.splice(idx, 1);
    }
  }

  _despawnFounders() {
    this._meetupActive = false;
    for (const f of this.founderNPCs) {
      this.scene.remove(f.group);
      this.scene.remove(f.ring);
      this.interactables.unregisterDynamic(f.id);
    }
    this.founderNPCs = [];
  }

  _spawnPedestrians() {
    const specs = [
      { z: 6.8, minX: -48, maxX: 52, x: -34, dir: 1, speed: 2.0, shirt: 0xe11d48, skin: 0xf4c29f, hair: 0x1e293b, outfit: 'hoodie', style: 'swept' },
      { z: 7.9, minX: -48, maxX: 52, x: -8, dir: -1, speed: 2.3, shirt: 0x059669, skin: 0xd99b72, hair: 0x09090b, outfit: 'blazer', style: 'bob' },
      { z: 6.4, minX: -40, maxX: 50, x: 14, dir: 1, speed: 1.9, shirt: 0x7c3aed, skin: 0x8d5524, hair: 0x0f172a, outfit: 'hoodie', style: 'parted' },
      { z: 8.2, minX: -48, maxX: 52, x: 35, dir: -1, speed: 2.1, shirt: 0x0284c7, skin: 0xfde68a, hair: 0x78350f, outfit: 'blazer', style: 'swept' },
      { z: 7.1, minX: -45, maxX: 45, x: -22, dir: 1, speed: 2.4, shirt: 0xd97706, skin: 0xf4c29f, hair: 0x451a03, outfit: 'hoodie', style: 'bob' },
      { z: 19.8, minX: -48, maxX: 52, x: -30, dir: 1, speed: 2.1, shirt: 0x2563eb, skin: 0xd99b72, hair: 0x1e293b, outfit: 'blazer', style: 'parted' },
      { z: 21.0, minX: -48, maxX: 52, x: -4, dir: -1, speed: 1.85, shirt: 0xdb2777, skin: 0xf4c29f, hair: 0x0f172a, outfit: 'hoodie', style: 'bob' },
      { z: 19.6, minX: -36, maxX: 52, x: 22, dir: 1, speed: 2.25, shirt: 0x0d9488, skin: 0x8d5524, hair: 0x09090b, outfit: 'hoodie', style: 'swept' },
      { z: 21.4, minX: -20, maxX: 54, x: 44, dir: -1, speed: 2.0, shirt: 0x9333ea, skin: 0xfde68a, hair: 0x78350f, outfit: 'blazer', style: 'bob' },
      { z: 20.4, minX: -48, maxX: 25, x: 6, dir: -1, speed: 2.2, shirt: 0xea580c, skin: 0xf4c29f, hair: 0x1e293b, outfit: 'hoodie', style: 'parted' }
    ];

    specs.forEach((p, idx) => {
      const rig = this._createCharacterMesh({
        skinColor: p.skin,
        shirtColor: p.shirt,
        accentColor: 0xf8fafc,
        hairColor: p.hair,
        outfit: p.outfit,
        hairStyle: p.style,
        glasses: idx % 3 === 0,
        headphones: idx % 4 === 1
      });
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        z: p.z,
        minX: p.minX,
        maxX: p.maxX,
        dir: p.dir,
        speed: p.speed,
        walkPhase: idx * 1.3
      });
    });
  }

  _spawnTrafficCars() {
    const carSpecs = [
      { x: -42, laneZ: 16.0, dir: 1, speed: 9.5, color: 0xfacc15 },  // Yellow Cab Eastbound
      { x: -6, laneZ: 16.0, dir: 1, speed: 10.5, color: 0x3b82f6 },  // Blue Sedan Eastbound
      { x: 30, laneZ: 16.0, dir: 1, speed: 9.0, color: 0x10b981 },   // Emerald Coupe Eastbound
      { x: 46, laneZ: 12.0, dir: -1, speed: 10.2, color: 0xf8fafc }, // White Sedan Westbound
      { x: 8, laneZ: 12.0, dir: -1, speed: 9.2, color: 0xa855f7 }    // Violet Hatchback Westbound
    ];

    carSpecs.forEach((spec, idx) => {
      const car = this.cityBuilder.createSculptedCarMesh(spec.color, idx < 3);
      car.group.position.set(spec.x, 0, spec.laneZ);
      car.group.rotation.y = spec.dir > 0 ? 0 : Math.PI;
      this.scene.add(car.group);
      this.trafficCars.push({
        group: car.group,
        wheelMeshes: car.wheelMeshes,
        laneZ: spec.laneZ,
        dir: spec.dir,
        baseSpeed: spec.speed,
        speed: spec.speed
      });
    });
  }

  update(dt, elapsedSec) {
    const s = GameState.get();
    const simActive = s.time.speed > 0 && !s.runtime.uiModalOpen;

    // Staff pathfind smoothly into Office Tower desks and animate typing
    for (const entry of this.staffMeshes.values()) {
      const pos = entry.group.position;
      const dx = entry.targetPos.x - pos.x;
      const dz = entry.targetPos.z - pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.15) {
        const step = Math.min(dist, 3.8 * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        entry.group.rotation.y = Math.atan2(dx, dz);
        entry.walkCycle += dt * 9;
        const swing = Math.sin(entry.walkCycle) * 0.52;
        entry.rig.leftLegPivot.rotation.x = swing;
        entry.rig.rightLegPivot.rotation.x = -swing;
        entry.rig.leftArmPivot.rotation.x = -swing * 0.65;
        entry.rig.rightArmPivot.rotation.x = swing * 0.65;
      } else {
        entry.group.rotation.y = 0; // face desk monitor
        entry.rig.leftLegPivot.rotation.x = 0;
        entry.rig.rightLegPivot.rotation.x = 0;
        entry.rig.leftArmPivot.rotation.x = -0.95 + Math.sin(elapsedSec * 14) * 0.12;
        entry.rig.rightArmPivot.rotation.x = -0.95 + Math.cos(elapsedSec * 14) * 0.12;
        entry.rig.bodyGroup.position.y = Math.sin(elapsedSec * 3) * 0.01;
      }
    }

    // Gentle conversational idle animation on founders
    for (const f of this.founderNPCs) {
      f.rig.bodyGroup.position.y = Math.sin(elapsedSec * 2.5) * 0.015;
      f.rig.leftArmPivot.rotation.x = -0.25 + Math.sin(elapsedSec * 2.2) * 0.12;
      f.rig.rightArmPivot.rotation.x = -0.15 + Math.cos(elapsedSec * 1.8) * 0.1;
    }

    if (!simActive) return;

    // Street Pedestrians strolling along sidewalks
    for (const ped of this.pedestrians) {
      const pos = ped.rig.root.position;
      pos.x += ped.dir * ped.speed * dt;
      if (pos.x >= ped.maxX) {
        pos.x = ped.maxX;
        ped.dir = -1;
      } else if (pos.x <= ped.minX) {
        pos.x = ped.minX;
        ped.dir = 1;
      }
      ped.rig.root.rotation.y = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      ped.walkPhase += dt * ped.speed * 4.4;
      const swing = Math.sin(ped.walkPhase) * 0.5;
      ped.rig.leftLegPivot.rotation.x = swing;
      ped.rig.rightLegPivot.rotation.x = -swing;
      ped.rig.leftArmPivot.rotation.x = -swing * 0.62;
      ped.rig.rightArmPivot.rotation.x = swing * 0.62;
      ped.rig.bodyGroup.position.y = Math.abs(Math.sin(ped.walkPhase)) * 0.035;
    }

    // Moving Cars cruising along the road with player proximity yielding
    const pPos = s.runtime.playerPos;
    for (const car of this.trafficCars) {
      const cPos = car.group.position;
      const aheadDist = (pPos.x - cPos.x) * car.dir;
      const playerInLane = Math.abs(pPos.z - car.laneZ) < 1.55 && aheadDist > 1.0 && aheadDist < 6.5;

      // Also check distance to car directly ahead in same lane
      let carAheadBlocked = false;
      for (const other of this.trafficCars) {
        if (other === car || other.dir !== car.dir) continue;
        const d = (other.group.position.x - cPos.x) * car.dir;
        if (d > 0 && d < 8.0) {
          carAheadBlocked = true;
          break;
        }
      }

      const targetSpeed = (playerInLane || carAheadBlocked) ? 0 : car.baseSpeed;
      car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 5);

      cPos.x += car.dir * car.speed * dt;
      if (car.dir > 0 && cPos.x > 64) cPos.x = -56;
      if (car.dir < 0 && cPos.x < -56) cPos.x = 64;

      // Spin wheels proportionally to speed
      const wheelSpin = (car.speed * dt) / 0.36;
      for (const w of car.wheelMeshes) {
        w.rotation.z -= wheelSpin;
      }
    }
  }
}
