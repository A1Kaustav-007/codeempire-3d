import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

const FALLBACK_CLIENTS = [
  { id: 't1_bakery_site', tier: 1, title: 'Local Bakery Landing Page', client: 'Crust & Crumb Bakery', requiredSkills: ['html_css'], payout: 350, retainer: 0, workRequired: 40, deadlineHours: 48, xp: 55, description: 'Build a clean mobile-friendly menu page with contact form.' },
  { id: 't1_css_hotfix', tier: 1, title: 'Portfolio Responsive Fix', client: 'Maya Lin Photography', requiredSkills: ['html_css'], payout: 280, retainer: 0, workRequired: 30, deadlineHours: 36, xp: 45, description: 'Fix overlapping gallery cards on mobile screens.' },
  { id: 't1_js_calculator', tier: 1, title: 'Interactive Mortgage Widget', client: 'Oakridge Realty', requiredSkills: ['html_css', 'modern_js'], payout: 620, retainer: 60, workRequired: 55, deadlineHours: 54, xp: 85, description: 'Build a live JS amortization calculator with chart breakdown.' },
  { id: 't2_saas_dashboard', tier: 2, title: 'Analytics SaaS Dashboard', client: 'MetricPulse Inc.', requiredSkills: ['react_vue', 'php_node'], payout: 1450, retainer: 220, workRequired: 95, deadlineHours: 72, xp: 160, description: 'Full-stack React dashboard with Node REST endpoints.' },
  { id: 't2_ecommerce_api', tier: 2, title: 'Headless Storefront & DB', client: 'UrbanThread Apparel', requiredSkills: ['modern_js', 'php_node', 'sql_db'], payout: 1750, retainer: 280, workRequired: 110, deadlineHours: 80, xp: 195, description: 'Custom inventory schema, cart API, and checkout integration.' },
  { id: 't3_3d_configurator', tier: 3, title: '3D Sneaker Configurator', client: 'StrideLab Studio', requiredSkills: ['react_vue', 'three_webgl'], payout: 3400, retainer: 480, workRequired: 160, deadlineHours: 96, xp: 320, description: 'Real-time WebGL product customizer with colorways and lighting.' },
  { id: 't3_growth_portal', tier: 3, title: 'Growth CRM & Ad Tracker', client: 'Beacon Media Group', requiredSkills: ['react_vue', 'sql_db', 'seo_ads'], payout: 3900, retainer: 550, workRequired: 180, deadlineHours: 100, xp: 360, description: 'Attribution pipeline tracking multi-channel ad ROI.' },
  { id: 't4_cloud_fintech', tier: 4, title: 'Cloud Ledger Microservices', client: 'NovaPay Financial', requiredSkills: ['sql_db', 'cloud_devops', 'agile_sprints'], payout: 7800, retainer: 1200, workRequired: 280, deadlineHours: 120, xp: 620, description: 'Auto-scaling Kubernetes payment gateway with zero-downtime deploys.' },
  { id: 't4_enterprise_erp', tier: 4, title: 'Enterprise Supply Portal', client: 'Apex Logistics Corp', requiredSkills: ['react_vue', 'cloud_devops', 'enterprise_sales'], payout: 9200, retainer: 1450, workRequired: 320, deadlineHours: 130, xp: 740, description: 'Global shipment telemetry suite for 500+ enterprise warehouses.' },
  { id: 't5_ai_metaverse', tier: 5, title: 'Digital Twin Cloud Platform', client: 'Aether Industries', requiredSkills: ['three_webgl', 'cloud_devops', 'automated_qa'], payout: 18500, retainer: 3200, workRequired: 460, deadlineHours: 160, xp: 1400, description: 'City-scale 3D telemetry engine with automated QA pipelines.' }
];

export class ProjectEngine {
  constructor(timeSystem) {
    this.timeSystem = timeSystem;
    this.templates = [...FALLBACK_CLIENTS];
    this._bindEvents();
  }

  async init() {
    try {
      const res = await fetch('assets/data/clients.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          this.templates = data;
        }
      }
    } catch {
      // Fallback already populated
    }
    if (GameState.get().availableContracts.length === 0) {
      this.refreshContracts();
    }
  }

  _bindEvents() {
    EventBus.on('time:hour', ({ hoursElapsed }) => this._onHoursPassed(hoursElapsed));
    EventBus.on('agency:ad_day', () => this.refreshContracts(true));
    EventBus.on('state:reset', () => this.refreshContracts());
  }

  _getPayoutMultiplier() {
    const s = GameState.get();
    let mult = 1;
    if (s.unlockedSkills.includes('cold_pitching')) mult += 0.1;
    if (s.unlockedSkills.includes('seo_ads')) mult += 0.12;
    if (s.unlockedSkills.includes('enterprise_sales')) mult += 0.2;
    const marketers = s.agency.staff.filter((m) => m.role === 'marketer').length;
    mult += marketers * 0.08;
    mult += (s.reputation - 50) * 0.004;
    return Math.max(0.75, mult);
  }

  refreshContracts(fromAds = false) {
    const s = GameState.get();
    const careerTier = s.getCareerTierInfo ? s.getCareerTierInfo().tier : GameState.getCareerTierInfo().tier;
    const maxAllowedTier = Math.min(5, careerTier + (s.agency.dailyAdSpend > 0 ? 1 : 0));
    const eligible = this.templates.filter((t) => t.tier <= maxAllowedTier + 1);
    const pool = eligible.length > 0 ? eligible : this.templates.slice(0, 3);

    const payoutMult = this._getPayoutMultiplier();
    const count = 4 + (s.agency.dailyAdSpend >= 150 ? 2 : 0);
    const list = [];

    for (let i = 0; i < count; i++) {
      const tpl = pool[Math.floor(Math.random() * pool.length)];
      const variance = 0.9 + Math.random() * 0.22;
      list.push({
        uid: `job_${Date.now()}_${i}_${Math.floor(Math.random() * 999)}`,
        templateId: tpl.id,
        tier: tpl.tier,
        title: tpl.title,
        client: tpl.client,
        requiredSkills: [...tpl.requiredSkills],
        payout: Math.round(tpl.payout * variance * payoutMult),
        retainer: Math.round(tpl.retainer * variance),
        workRequired: tpl.workRequired,
        deadlineHours: tpl.deadlineHours,
        xp: tpl.xp,
        description: tpl.description,
        offMarket: false
      });
    }

    s.availableContracts = list;
    if (fromAds) {
      EventBus.emit('toast', { message: 'Ad campaign generated fresh client leads!', type: 'info' });
    }
    EventBus.emit('state:changed', s);
  }

  generateFounderContract(founderName) {
    const s = GameState.get();
    const career = GameState.getCareerTierInfo().tier;
    const pool = this.templates.filter((t) => t.tier >= career && t.tier <= Math.min(5, career + 1));
    const tpl = (pool.length ? pool : this.templates)[Math.floor(Math.random() * (pool.length || this.templates.length))];
    const payoutMult = this._getPayoutMultiplier() * 1.45; // Off-market premium

    return {
      uid: `founder_${Date.now()}`,
      templateId: tpl.id,
      tier: tpl.tier,
      title: `[Off-Market] ${tpl.title}`,
      client: founderName,
      requiredSkills: [...tpl.requiredSkills],
      payout: Math.round(tpl.payout * payoutMult),
      retainer: Math.round(tpl.retainer * 1.35),
      workRequired: Math.round(tpl.workRequired * 0.95),
      deadlineHours: tpl.deadlineHours + 12,
      xp: Math.round(tpl.xp * 1.3),
      description: `Direct referral from ${founderName}. High payout, zero platform fees.`,
      offMarket: true
    };
  }

  acceptContract(contractObj) {
    const s = GameState.get();
    const maxProjects = GameState.getMaxConcurrentProjects();
    if (s.activeProjects.length >= maxProjects) {
      EventBus.emit('toast', {
        message: `Max concurrent projects reached (${maxProjects}). Finish one or hire developers!`,
        type: 'warning'
      });
      return false;
    }

    const missing = contractObj.requiredSkills.filter((sk) => !s.unlockedSkills.includes(sk));
    if (missing.length > 0) {
      EventBus.emit('toast', {
        message: `Missing required skills: ${missing.join(', ')}`,
        type: 'warning'
      });
      return false;
    }

    const active = {
      ...contractObj,
      workDone: 0,
      hoursRemaining: contractObj.deadlineHours,
      qualityBonus: 0,
      bugRisk: 0.15 * GameState.getBugProbabilityMultiplier()
    };

    s.activeProjects.push(active);
    s.availableContracts = s.availableContracts.filter((c) => c.uid !== contractObj.uid);
    EventBus.emit('toast', { message: `Accepted contract: ${active.title}`, type: 'success' });
    EventBus.emit('state:changed', s);
    return true;
  }

  workManually(projectId) {
    const s = GameState.get();
    const proj = s.activeProjects.find((p) => p.uid === projectId);
    if (!proj) return false;

    if (s.energy < 8) {
      EventBus.emit('toast', { message: 'Exhausted! Sleep or drink coffee before coding.', type: 'error' });
      return false;
    }

    GameState.adjustEnergy(-10);
    if (this.timeSystem) {
      this.timeSystem.advanceHours(1.5);
    }

    const speed = GameState.getCodingSpeedMultiplier();
    const gain = 18 * speed;
    proj.workDone = Math.min(proj.workRequired, proj.workDone + gain);

    if (s.runtime.inCafeZone) {
      s.missionFlags.coded_at_cafe = (s.missionFlags.coded_at_cafe || 0) + 1;
    }

    if (proj.workDone >= proj.workRequired) {
      this._completeProject(proj);
    } else {
      EventBus.emit('state:changed', s);
    }
    return true;
  }

  applyMinigameBoost(projectId, scoreRatio) {
    const s = GameState.get();
    const proj = s.activeProjects.find((p) => p.uid === projectId);
    if (!proj) return;

    GameState.adjustEnergy(-12);
    const speedBonus = GameState.getCodingSpeedMultiplier();
    // Minigame grants +20% to +36% instant progress and cuts bug risk near zero
    const pctGain = 0.2 + scoreRatio * 0.16;
    const workGain = proj.workRequired * pctGain * Math.min(1.5, speedBonus * 0.85);
    proj.workDone = Math.min(proj.workRequired, proj.workDone + workGain);
    proj.qualityBonus = Math.min(1, proj.qualityBonus + scoreRatio * 0.6);
    proj.bugRisk = Math.max(0.01, proj.bugRisk * (1 - scoreRatio * 0.85));

    if (s.runtime.inCafeZone) {
      s.missionFlags.coded_at_cafe = (s.missionFlags.coded_at_cafe || 0) + 1;
    }

    EventBus.emit('toast', {
      message: `Code Sprint complete! +${Math.round((workGain / proj.workRequired) * 100)}% progress.`,
      type: 'success'
    });

    if (proj.workDone >= proj.workRequired) {
      this._completeProject(proj);
    } else {
      EventBus.emit('state:changed', s);
    }
  }

  _onHoursPassed(hours) {
    const s = GameState.get();
    if (s.activeProjects.length === 0) return;

    // Staff developers automatically advance active projects
    const devOutputPerHour = s.agency.staff.reduce((sum, st) => {
      if (st.role === 'junior_dev') return sum + 2.2;
      if (st.role === 'senior_dev') return sum + 4.4;
      return sum;
    }, 0) * (s.unlockedSkills.includes('agile_sprints') ? 1.2 : 1.0);

    const perProjectGain = s.activeProjects.length > 0
      ? (devOutputPerHour * hours) / s.activeProjects.length
      : 0;

    const toComplete = [];
    const toFail = [];

    for (const proj of s.activeProjects) {
      proj.hoursRemaining -= hours;
      if (perProjectGain > 0) {
        proj.workDone = Math.min(proj.workRequired, proj.workDone + perProjectGain);
      }

      if (proj.workDone >= proj.workRequired) {
        toComplete.push(proj);
      } else if (proj.hoursRemaining <= 0) {
        toFail.push(proj);
      }
    }

    for (const proj of toComplete) {
      this._completeProject(proj);
    }
    for (const proj of toFail) {
      this._failProject(proj);
    }
    EventBus.emit('state:changed', s);
  }

  _completeProject(proj) {
    const s = GameState.get();
    s.activeProjects = s.activeProjects.filter((p) => p.uid !== proj.uid);
    s.stats.projectsCompleted += 1;

    const hadLowBugs = Math.random() > proj.bugRisk;
    const repGain = hadLowBugs ? 6 : 3;
    const payout = hadLowBugs ? proj.payout : Math.round(proj.payout * 0.85);

    GameState.addCash(payout, `Delivered: ${proj.title}`);
    GameState.addXp(proj.xp);
    GameState.adjustReputation(repGain);

    if (proj.retainer > 0) {
      s.portfolio.push({
        uid: `live_${proj.uid}`,
        title: proj.title,
        client: proj.client,
        retainer: proj.retainer,
        uptime: 100,
        deliveredDay: s.time.day
      });
    }

    EventBus.emit('project:completed', { project: proj, payout, hadLowBugs });
    EventBus.emit('toast', {
      message: `Delivered "${proj.title}"! +${GameState.formatMoney(payout)} & +${repGain}% Rep`,
      type: 'success'
    });
    EventBus.emit('state:changed', s);
  }

  _failProject(proj) {
    const s = GameState.get();
    s.activeProjects = s.activeProjects.filter((p) => p.uid !== proj.uid);
    GameState.adjustReputation(-14);
    EventBus.emit('toast', {
      message: `Deadline missed on "${proj.title}"! Reputation -14%.`,
      type: 'error'
    });
    EventBus.emit('state:changed', s);
  }
}
