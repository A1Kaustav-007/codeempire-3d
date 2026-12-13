import { EventBus } from './EventBus.js';
import { GameState } from './GameState.js';

/**
 * In-game TimeSystem: 1 real second = 2 game minutes (at 1x speed).
 */
export class TimeSystem {
  constructor() {
    this._minuteAccumulator = 0;
    this._lastHour = GameState.get().time.hour;
    this._lastDay = GameState.get().time.day;
  }

  setSpeed(speed) {
    const s = GameState.get();
    s.time.speed = speed;
    EventBus.emit('time:speed', { speed });
    EventBus.emit('state:changed', s);
  }

  update(dtSeconds) {
    const s = GameState.get();
    if (s.time.speed <= 0 || s.runtime.uiModalOpen) return;

    // 1 real second = 2 game minutes at 1x speed
    const gameMinutesDelta = dtSeconds * 2 * s.time.speed;
    this._advanceMinutes(gameMinutesDelta);
  }

  advanceHours(hours) {
    this._advanceMinutes(hours * 60);
  }

  _advanceMinutes(deltaMinutes) {
    const s = GameState.get();
    this._minuteAccumulator += deltaMinutes;
    s.time.totalGameMinutes += deltaMinutes;

    const wholeMinutes = Math.floor(this._minuteAccumulator);
    if (wholeMinutes <= 0) {
      EventBus.emit('time:frame', { hourFloat: this.getHourFloat() });
      return;
    }

    this._minuteAccumulator -= wholeMinutes;
    let totalMins = s.time.hour * 60 + s.time.minute + wholeMinutes;

    while (totalMins >= 1440) {
      totalMins -= 1440;
      s.time.day += 1;
      s.stats.daysSurvived = s.time.day;
      this._onNewDay(s);
    }

    s.time.hour = Math.floor(totalMins / 60);
    s.time.minute = totalMins % 60;

    if (s.time.hour !== this._lastHour) {
      const hoursElapsed = (s.time.day !== this._lastDay)
        ? (24 - this._lastHour + s.time.hour)
        : (s.time.hour - this._lastHour);
      this._lastHour = s.time.hour;
      this._lastDay = s.time.day;
      const elapsed = Math.max(1, hoursElapsed);
      GameState.adjustHunger(-elapsed * 1.9);
      EventBus.emit('time:hour', {
        hour: s.time.hour,
        day: s.time.day,
        hoursElapsed: elapsed
      });
    }

    EventBus.emit('time:tick', {
      day: s.time.day,
      hour: s.time.hour,
      minute: s.time.minute,
      hourFloat: this.getHourFloat()
    });
  }

  _onNewDay(s) {
    EventBus.emit('time:day', { day: s.time.day });

    // Daily marketing ad spend deduction
    if (s.agency.registered && s.agency.dailyAdSpend > 0) {
      if (s.cash >= s.agency.dailyAdSpend) {
        GameState.spendCash(s.agency.dailyAdSpend, 'Daily Ad Spend');
        EventBus.emit('agency:ad_day', { spend: s.agency.dailyAdSpend });
      } else {
        s.agency.dailyAdSpend = 0;
        EventBus.emit('toast', { message: 'Ad campaign paused: insufficient cash.', type: 'warning' });
      }
    }

    // Monthly rent, payroll & passive income settlement every 30 days
    if (s.time.day - s.time.lastBillingDay >= 30) {
      s.time.lastBillingDay = s.time.day;
      EventBus.emit('economy:monthly_settlement', { day: s.time.day });
    }
  }

  getHourFloat() {
    const t = GameState.get().time;
    return t.hour + t.minute / 60;
  }

  isNight() {
    const h = GameState.get().time.hour;
    return h >= 18 || h < 6;
  }

  isEveningMeetup() {
    const h = GameState.get().time.hour;
    return h >= 18 && h < 23;
  }

  formatClock() {
    const t = GameState.get().time;
    const hh = String(t.hour).padStart(2, '0');
    const mm = String(t.minute).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}
