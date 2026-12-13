import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

export class Interactables {
  constructor(scene, camera, domElement, cityBuilder) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.cityBuilder = cityBuilder;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.dynamicDefs = []; // NPCs etc.
    this.activeClosest = null;
    this.hoveredDef = null;

    this._bindEvents();
  }

  registerDynamic(def) {
    this.dynamicDefs.push(def);
  }

  unregisterDynamic(id) {
    this.dynamicDefs = this.dynamicDefs.filter((d) => d.id !== id);
  }

  _allDefs() {
    return [...this.cityBuilder.interactableDefs, ...this.dynamicDefs];
  }

  _bindEvents() {
    this._onPointerMove = (e) => {
      if (GameState.get().runtime.uiModalOpen) return;
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this._checkHover();
    };

    this._onKeyDown = (e) => {
      if (GameState.get().runtime.uiModalOpen) return;
      if (e.key === 'e' || e.key === 'E') {
        if (this.activeClosest) {
          this.trigger(this.activeClosest);
        }
      }
    };

    this.domElement.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('keydown', this._onKeyDown);

    EventBus.on('interaction:trigger_active', () => {
      if (GameState.get().runtime.uiModalOpen) return;
      if (this.activeClosest) {
        this.trigger(this.activeClosest);
      }
    });
  }

  _checkHover() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const defs = this._allDefs();
    const meshes = defs.map((d) => d.mesh).filter(Boolean);
    const hits = this.raycaster.intersectObjects(meshes, true);

    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const found = defs.find((d) => d.mesh === hitObj || this._isDescendant(hitObj, d.mesh));
      if (found) {
        if (this.hoveredDef !== found) {
          this._setHoverScale(this.hoveredDef, 1.0);
          this.hoveredDef = found;
          this._setHoverScale(this.hoveredDef, 1.25);
        }
        return;
      }
    }

    if (this.hoveredDef) {
      this._setHoverScale(this.hoveredDef, 1.0);
      this.hoveredDef = null;
    }
  }

  _isDescendant(child, parent) {
    let curr = child;
    while (curr) {
      if (curr === parent) return true;
      curr = curr.parent;
    }
    return false;
  }

  _setHoverScale(def, scale) {
    if (def && def.ring) {
      def.ring.scale.set(scale, scale, 1);
    }
  }

  /**
   * Returns interactable if player clicked directly on one.
   */
  raycastClick(clientX, clientY) {
    this.pointer.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(clientY / window.innerHeight) * 2 + 1;
    return this._raycastPointer(this.pointer);
  }

  raycastCenter() {
    return this._raycastPointer(new THREE.Vector2(0, 0));
  }

  _raycastPointer(ndcVec) {
    this.raycaster.setFromCamera(ndcVec, this.camera);
    const defs = this._allDefs();
    const meshes = defs.map((d) => d.mesh).filter(Boolean);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      return defs.find((d) => d.mesh === hitObj || this._isDescendant(hitObj, d.mesh)) || null;
    }
    return null;
  }

  update(playerPos, elapsedSec) {
    if (GameState.get().runtime.uiModalOpen) {
      if (this.activeClosest) {
        this.activeClosest = null;
        EventBus.emit('interaction:prompt', null);
      }
      return;
    }

    let closest = null;
    let bestDist = Infinity;

    for (const def of this._allDefs()) {
      if (def.ring) {
        const pulse = 1 + Math.sin(elapsedSec * 4) * 0.08;
        if (def !== this.hoveredDef) {
          def.ring.scale.set(pulse, pulse, 1);
        }
      }
      const dx = playerPos.x - def.position.x;
      const dz = playerPos.z - def.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= def.radius && dist < bestDist) {
        bestDist = dist;
        closest = def;
      }
    }

    if (closest !== this.activeClosest) {
      this.activeClosest = closest;
      EventBus.emit('interaction:prompt', closest ? { id: closest.id, label: closest.label } : null);
    }
  }

  trigger(def) {
    if (!def) return;
    EventBus.emit('interaction:trigger', {
      id: def.id,
      actionType: def.actionType,
      label: def.label,
      payload: def.payload || null
    });
  }
}
