import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

const FALLBACK_MISSIONS = [
  { id: 'm1_first_desk', title: 'Boot Up Your Empire', description: 'Walk to your Apartment Desk and press [E] to open CodeOS.', type: 'event', target: 'laptop_opened', goal: 1, rewardCash: 100, rewardXp: 30 },
  { id: 'm2_first_contract', title: 'First Paid Gig', description: 'Accept and complete 1 freelance project from the Job Board.', type: 'stat', target: 'projectsCompleted', goal: 1, rewardCash: 250, rewardXp: 80 },
  { id: 'm3_learn_js', title: 'Level Up Your Stack', description: 'Enroll in and finish learning Modern JavaScript in Skill Academy.', type: 'skill', target: 'modern_js', goal: 1, rewardCash: 200, rewardXp: 100 },
  { id: 'm4_cyber_cafe', title: 'Caffeine & Code', description: 'Visit the 24/7 Cyber Cafe down the street and code from its terminal.', type: 'event', target: 'coded_at_cafe', goal: 1, rewardCash: 350, rewardXp: 120 },
  { id: 'm5_hardware_upgrade', title: 'Gear Up at Tech Store', description: 'Visit the Tech Store and purchase a PC Upgrade or Portable Laptop.', type: 'event', target: 'tech_purchase', goal: 1, rewardCash: 400, rewardXp: 150 },
  { id: 'm6_pro_retainer', title: 'Recurring Revenue', description: 'Complete 4 total projects and hold at least 1 active Maintenance Retainer.', type: 'stat', target: 'projectsCompleted', goal: 4, rewardCash: 800, rewardXp: 280 },
  { id: 'm7_register_agency', title: 'Go Official at City Hall', description: 'Reach Level 10 with ₹1,60,000 cash, then register your Agency at City Hall.', type: 'flag', target: 'agencyRegistered', goal: 1, rewardCash: 1500, rewardXp: 500 },
  { id: 'm8_lease_and_hire', title: 'Boss Mode', description: 'Lease the Startup Office at Commercial Tower and hire at least 1 staff member.', type: 'stat', target: 'staffCount', goal: 1, rewardCash: 2500, rewardXp: 800 },
  { id: 'm9_city_tycoon', title: 'Silicon Mayor', description: 'Purchase at least 1 City Real Estate / Infrastructure asset in Agency & City.', type: 'stat', target: 'ownedAssetsCount', goal: 1, rewardCash: 10000, rewardXp: 2000 }
];

export class MissionManager {
  constructor() {
    this.missions = [...FALLBACK_MISSIONS];
    this._dynamicEventCooldown = 16;
    this._bindEvents();
  }

  async init() {
    try {
      const res = await fetch('assets/data/missions.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          this.missions = data;
        }
      }
    } catch {
      // Fallback already populated
    }
    this.evaluate();
  }

  _bindEvents() {
    EventBus.on('state:changed', () => this.evaluate());
    EventBus.on('time:hour', ({ hoursElapsed }) => this._checkDynamicEvents(hoursElapsed));
  }

  getCurrentMission() {
    const s = GameState.get();
    return this.missions[s.missionIndex] || null;
  }

  getProgressForMission(mission) {
    if (!mission) return { current: 1, goal: 1 };
    const s = GameState.get();

    switch (mission.type) {
      case 'event':
        return { current: Math.min(mission.goal, s.missionFlags[mission.target] || 0), goal: mission.goal };
      case 'stat':
        if (mission.target === 'staffCount') {
          return { current: Math.min(mission.goal, s.agency.staff.length), goal: mission.goal };
        }
        if (mission.target === 'ownedAssetsCount') {
          return { current: Math.min(mission.goal, s.agency.ownedAssets.length), goal: mission.goal };
        }
        return { current: Math.min(mission.goal, s.stats[mission.target] || 0), goal: mission.goal };
      case 'skill':
        return { current: s.unlockedSkills.includes(mission.target) ? 1 : 0, goal: 1 };
      case 'flag':
        if (mission.target === 'agencyRegistered') {
          return { current: s.agency.registered ? 1 : 0, goal: 1 };
        }
        return { current: 0, goal: 1 };
      default:
        return { current: 0, goal: 1 };
    }
  }

  evaluate() {
    const s = GameState.get();
    const mission = this.getCurrentMission();
    if (!mission) return;

    const prog = this.getProgressForMission(mission);
    if (prog.current >= prog.goal) {
      s.missionIndex += 1;
      GameState.addCash(mission.rewardCash, `Quest: ${mission.title}`);
      GameState.addXp(mission.rewardXp);
      EventBus.emit('toast', {
        message: `Quest Complete: "${mission.title}"! +${GameState.formatMoney(mission.rewardCash)} & +${mission.rewardXp} XP`,
        type: 'success'
      });
      // Re-evaluate in case next quest is already fulfilled
      this.evaluate();
    }
  }

  _checkDynamicEvents(hoursElapsed) {
    const s = GameState.get();
    if (s.level < 2 || s.runtime.uiModalOpen) return;

    this._dynamicEventCooldown -= hoursElapsed;
    if (this._dynamicEventCooldown > 0) return;

    this._dynamicEventCooldown = 14 + Math.floor(Math.random() * 12);
    const roll = Math.random();

    if (roll < 0.4 && s.activeProjects.length > 0) {
      // Scope Creep dynamic event
      const proj = s.activeProjects[0];
      EventBus.emit('event:dynamic_modal', {
        type: 'scope_creep',
        title: 'Dynamic Event: Client Scope Creep!',
        description: `${proj.client} wants extra features on "${proj.title}". Accept for +40% payout & +30% extra work, or politely decline.`,
        projectId: proj.uid
      });
    } else if (roll < 0.7 && s.agency.staff.length > 0) {
      // Talent Poaching dynamic event
      const member = s.agency.staff[Math.floor(Math.random() * s.agency.staff.length)];
      EventBus.emit('event:dynamic_modal', {
        type: 'talent_poach',
        title: 'Dynamic Event: Talent Poaching Alert!',
        description: `A rival startup offered ${member.name} a 25% raise. Pay a ${GameState.formatMoney(400)} retention bonus or risk losing them!`,
        staffId: member.id
      });
    } else if (s.portfolio.length > 0) {
      EventBus.emit('event:trigger_server_crash');
    }
  }
}
