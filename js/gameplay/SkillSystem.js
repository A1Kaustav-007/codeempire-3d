import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

const FALLBACK_SKILLS = [
  { id: 'html_css', branch: 'Frontend', name: 'HTML & CSS', cost: 0, studyHours: 0, prereq: null, tierUnlocked: 1, description: 'Semantic layouts, Flexbox, Grid, and responsive styling.' },
  { id: 'modern_js', branch: 'Frontend', name: 'Modern JavaScript', cost: 300, studyHours: 4, prereq: 'html_css', tierUnlocked: 1, description: 'ES6+ modules, async/await, DOM APIs, and state architecture.' },
  { id: 'react_vue', branch: 'Frontend', name: 'React & Vue', cost: 800, studyHours: 6, prereq: 'modern_js', tierUnlocked: 2, description: 'Reactive component frameworks for full-stack SaaS dashboards.' },
  { id: 'three_webgl', branch: 'Frontend', name: 'Three.js & WebGL', cost: 2000, studyHours: 8, prereq: 'react_vue', tierUnlocked: 3, description: 'Interactive 3D web experiences, shaders, and product configurators.' },
  { id: 'php_node', branch: 'Backend', name: 'PHP & Node.js', cost: 500, studyHours: 5, prereq: 'modern_js', tierUnlocked: 2, description: 'REST APIs, authentication, and server-side business logic.' },
  { id: 'sql_db', branch: 'Backend', name: 'SQL & Databases', cost: 1000, studyHours: 6, prereq: 'php_node', tierUnlocked: 2, description: 'Relational schemas, indexing, transactions, and query optimization.' },
  { id: 'cloud_devops', branch: 'Backend', name: 'Cloud & DevOps', cost: 2500, studyHours: 8, prereq: 'sql_db', tierUnlocked: 4, description: 'Containers, CI/CD pipelines, auto-scaling, and high-availability infra.' },
  { id: 'cold_pitching', branch: 'Marketing', name: 'Cold Pitching', cost: 400, studyHours: 4, prereq: null, tierUnlocked: 1, description: 'Increases contract payout rates by +10% through sharper proposals.' },
  { id: 'seo_ads', branch: 'Marketing', name: 'SEO & Paid Ads', cost: 1200, studyHours: 6, prereq: 'cold_pitching', tierUnlocked: 3, description: 'Unlocks agency ad-campaign efficiency and +15% lead quality.' },
  { id: 'enterprise_sales', branch: 'Marketing', name: 'Enterprise Sales', cost: 3000, studyHours: 8, prereq: 'seo_ads', tierUnlocked: 4, description: 'Close multi-year enterprise retainers with +20% payout bonuses.' },
  { id: 'agile_sprints', branch: 'Management', name: 'Agile Sprints', cost: 1500, studyHours: 6, prereq: null, tierUnlocked: 3, description: 'Boosts team coding velocity by +20% and streamlines task delivery.' },
  { id: 'talent_scouting', branch: 'Management', name: 'Talent Scouting', cost: 2500, studyHours: 7, prereq: 'agile_sprints', tierUnlocked: 4, description: 'Reduces staff hiring cost & salary overhead by 15%.' },
  { id: 'automated_qa', branch: 'Management', name: 'Automated QA', cost: 4000, studyHours: 9, prereq: 'talent_scouting', tierUnlocked: 5, description: 'Cuts production bug probability by 50% across all delivered apps.' }
];

export class SkillSystem {
  constructor() {
    this.skills = [...FALLBACK_SKILLS];
    this._bindEvents();
  }

  async init() {
    try {
      const res = await fetch('assets/data/skills.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          this.skills = data;
        }
      }
    } catch {
      // Fallback already populated
    }
    EventBus.emit('skills:ready', this.skills);
  }

  _bindEvents() {
    EventBus.on('time:hour', ({ hoursElapsed }) => {
      this._advanceStudy(hoursElapsed);
    });
  }

  getAllSkills() {
    return this.skills;
  }

  getSkillById(id) {
    return this.skills.find((s) => s.id === id) || null;
  }

  canLearn(skillId) {
    const s = GameState.get();
    const skill = this.getSkillById(skillId);
    if (!skill) return { ok: false, reason: 'Skill not found' };
    if (s.unlockedSkills.includes(skillId)) return { ok: false, reason: 'Already unlocked' };
    if (s.activeStudy) return { ok: false, reason: 'Already studying another skill' };
    if (skill.prereq && !s.unlockedSkills.includes(skill.prereq)) {
      const pre = this.getSkillById(skill.prereq);
      return { ok: false, reason: `Requires ${pre ? pre.name : skill.prereq}` };
    }
    if (s.cash < skill.cost) return { ok: false, reason: 'Insufficient cash' };
    return { ok: true };
  }

  startLearning(skillId) {
    const check = this.canLearn(skillId);
    if (!check.ok) {
      EventBus.emit('toast', { message: check.reason, type: 'warning' });
      return false;
    }
    const skill = this.getSkillById(skillId);
    const s = GameState.get();
    GameState.spendCash(skill.cost, `Course: ${skill.name}`);

    if (skill.studyHours <= 0) {
      s.unlockedSkills.push(skill.id);
      EventBus.emit('skill:unlocked', skill);
      EventBus.emit('state:changed', s);
      return true;
    }

    s.activeStudy = {
      skillId: skill.id,
      hoursDone: 0,
      totalHours: skill.studyHours
    };
    EventBus.emit('toast', {
      message: `Enrolled in ${skill.name} (${skill.studyHours}h study timer started).`,
      type: 'info'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  studyInstantSession() {
    const s = GameState.get();
    if (!s.activeStudy) return false;
    if (s.energy < 10) {
      EventBus.emit('toast', { message: 'Too exhausted to study! Drink coffee or sleep.', type: 'warning' });
      return false;
    }
    GameState.adjustEnergy(-10);
    this._advanceStudy(2);
    return true;
  }

  _advanceStudy(hours) {
    const s = GameState.get();
    if (!s.activeStudy) return;

    s.activeStudy.hoursDone += hours;
    if (s.activeStudy.hoursDone >= s.activeStudy.totalHours) {
      const skill = this.getSkillById(s.activeStudy.skillId);
      if (skill && !s.unlockedSkills.includes(skill.id)) {
        s.unlockedSkills.push(skill.id);
        GameState.addXp(45);
        EventBus.emit('toast', {
          message: `Skill Mastered: ${skill.name}! New contracts unlocked.`,
          type: 'success'
        });
        EventBus.emit('skill:unlocked', skill);
      }
      s.activeStudy = null;
    }
    EventBus.emit('state:changed', s);
  }
}
