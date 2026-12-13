import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

export class MaintenanceSys {
  constructor() {
    this._spawnCooldownHours = 10;
    this._bindEvents();
  }

  _bindEvents() {
    EventBus.on('time:hour', ({ hoursElapsed }) => this._onHour(hoursElapsed));
    EventBus.on('event:trigger_server_crash', () => this.spawnEmergencyBug(true));
  }

  _onHour(hoursElapsed) {
    const s = GameState.get();
    if (s.portfolio.length === 0) return;

    this._spawnCooldownHours -= hoursElapsed;
    if (this._spawnCooldownHours <= 0) {
      this._spawnCooldownHours = 12 + Math.floor(Math.random() * 14);
      const baseChance = 0.35 * GameState.getBugProbabilityMultiplier();
      if (Math.random() < Math.min(0.85, baseChance)) {
        this.spawnEmergencyBug(false);
      }
    }
  }

  spawnEmergencyBug(force = false) {
    const s = GameState.get();
    if (s.portfolio.length === 0) return null;
    if (!force && s.activeBugs.length >= 2) return null;

    const candidates = s.portfolio.filter(
      (p) => !s.activeBugs.some((b) => b.portfolioId === p.uid)
    );
    if (candidates.length === 0) return null;

    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const issues = [
      'Memory Leak & 502 Bad Gateway',
      'SSL Cert Expired on Production API',
      'Database Deadlock Under Traffic Spike',
      'Redis Cache Eviction Storm'
    ];
    const bug = {
      id: `bug_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      portfolioId: target.uid,
      projectTitle: target.title,
      client: target.client,
      issue: issues[Math.floor(Math.random() * issues.length)],
      secondsRemaining: 120,
      maxSeconds: 120
    };

    s.activeBugs.push(bug);
    EventBus.emit('bug:spawned', bug);
    EventBus.emit('toast', {
      message: `CRITICAL BUG on ${target.title}! Fix within 02:00 or lose retainer!`,
      type: 'error'
    });
    EventBus.emit('state:changed', s);
    return bug;
  }

  update(dtSeconds) {
    const s = GameState.get();
    if (s.activeBugs.length === 0 || s.time.speed <= 0) return;
    // Pause countdown while player is actively inside the Hotfix minigame modal
    if (s.runtime.inHotfixMinigame) return;

    let changed = false;
    const expired = [];

    for (const bug of s.activeBugs) {
      bug.secondsRemaining -= dtSeconds;
      changed = true;
      if (bug.secondsRemaining <= 0) {
        expired.push(bug);
      }
    }

    for (const bug of expired) {
      this._failBug(bug);
    }

    if (changed) {
      EventBus.emit('bug:tick', s.activeBugs);
    }
  }

  resolveBug(bugId, byStaff = false) {
    const s = GameState.get();
    const idx = s.activeBugs.findIndex((b) => b.id === bugId);
    if (idx === -1) return false;

    const bug = s.activeBugs[idx];
    s.activeBugs.splice(idx, 1);
    s.stats.bugsFixed += 1;

    GameState.addXp(byStaff ? 40 : 85);
    GameState.adjustReputation(byStaff ? 2 : 4);

    EventBus.emit('toast', {
      message: `${byStaff ? 'Senior Dev patched' : 'Hotfix deployed for'} ${bug.projectTitle}!`,
      type: 'success'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  assignSeniorDev(bugId) {
    const s = GameState.get();
    const hasSenior = s.agency.staff.some((m) => m.role === 'senior_dev');
    if (!hasSenior) {
      EventBus.emit('toast', { message: 'Requires a hired Senior Developer!', type: 'warning' });
      return false;
    }
    return this.resolveBug(bugId, true);
  }

  _failBug(bug) {
    const s = GameState.get();
    s.activeBugs = s.activeBugs.filter((b) => b.id !== bug.id);
    s.portfolio = s.portfolio.filter((p) => p.uid !== bug.portfolioId);
    s.stats.bugsFailed += 1;
    GameState.adjustReputation(-16);

    EventBus.emit('toast', {
      message: `Outage unresolved on ${bug.projectTitle}! Retainer cancelled & Rep -16%.`,
      type: 'error'
    });
    EventBus.emit('state:changed', s);
  }
}
