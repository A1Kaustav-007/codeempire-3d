import { EventBus } from './EventBus.js';
import { GameState } from './GameState.js';

const SAVE_KEY = 'codeempire_3d_save_v1';

export class SaveManager {
  constructor() {
    this._autoSaveIntervalSec = 30;
    this._elapsed = 0;
  }

  update(dtSeconds) {
    this._elapsed += dtSeconds;
    if (this._elapsed >= this._autoSaveIntervalSec) {
      this._elapsed = 0;
      this.save(true);
    }
  }

  save(silent = false) {
    try {
      const payload = JSON.stringify(GameState.get());
      localStorage.setItem(SAVE_KEY, payload);
      if (!silent) {
        EventBus.emit('toast', { message: 'Game saved to browser storage.', type: 'success' });
      }
      return true;
    } catch (err) {
      console.error('[SaveManager] Save failed:', err);
      if (!silent) {
        EventBus.emit('toast', { message: 'Failed to save game.', type: 'error' });
      }
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.cash !== 'number') return false;
      GameState.replaceState(parsed);
      return true;
    } catch (err) {
      console.error('[SaveManager] Load failed:', err);
      return false;
    }
  }

  exportJSON() {
    return JSON.stringify(GameState.get(), null, 2);
  }

  importJSON(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed.cash !== 'number' || !parsed.time) {
        throw new Error('Invalid save file format.');
      }
      GameState.replaceState(parsed);
      this.save(true);
      EventBus.emit('toast', { message: 'Save imported successfully!', type: 'success' });
      return true;
    } catch (err) {
      EventBus.emit('toast', { message: `Import failed: ${err.message}`, type: 'error' });
      return false;
    }
  }

  hardReset() {
    localStorage.removeItem(SAVE_KEY);
    GameState.reset();
    EventBus.emit('toast', { message: 'Game reset to Day 1.', type: 'warning' });
  }
}
