import { EventBus } from '../core/EventBus.js';
import { GameState, OFFICE_TIERS } from '../core/GameState.js';
import { STAFF_CATALOG, CITY_ASSETS } from '../gameplay/AgencySystem.js';

export class LaptopUI {
  constructor(skillSystem, projectEngine, maintenanceSys, agencySystem, codingMinigame) {
    this.skillSystem = skillSystem;
    this.projectEngine = projectEngine;
    this.maintenanceSys = maintenanceSys;
    this.agencySystem = agencySystem;
    this.codingMinigame = codingMinigame;

    this.modal = document.getElementById('laptop-modal');
    this.viewport = document.getElementById('os-app-viewport');
    this.activeApp = 'jobs';
    this.isOpen = false;

    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById('btn-close-laptop')?.addEventListener('click', () => this.close());

    document.querySelectorAll('.os-dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeApp = btn.getAttribute('data-app') || 'jobs';
        this._syncDockButtons();
        this.render();
      });
    });

    EventBus.on('state:changed', () => {
      if (this.isOpen) this.render();
    });
    EventBus.on('bug:tick', () => {
      if (this.isOpen && this.activeApp === 'maintenance') this._updateBugTimersOnly();
    });
    EventBus.on('minigame:closed', () => {
      if (this.isOpen) {
        GameState.setModalOpen(true);
        this.render();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen && !GameState.get().runtime.inHotfixMinigame) {
        this.close();
      }
      if ((e.key === 'l' || e.key === 'L') && !this.isOpen && !GameState.get().runtime.uiModalOpen) {
        if (GameState.get().hasPortableLaptop) {
          this.open('jobs', 'Portable Laptop');
        }
      }
    });
  }

  open(defaultApp = 'jobs', stationLabel = null) {
    const s = GameState.get();
    s.missionFlags.laptop_opened = (s.missionFlags.laptop_opened || 0) + 1;
    if (stationLabel) {
      s.runtime.activeWorkStation = stationLabel;
    }
    this.activeApp = defaultApp;
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    GameState.setModalOpen(true);
    this._syncDockButtons();
    this.render();
    EventBus.emit('state:changed', s);
  }

  close() {
    this.isOpen = false;
    this.modal.classList.add('hidden');
    GameState.setModalOpen(false);
  }

  _syncDockButtons() {
    document.querySelectorAll('.os-dock-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-app') === this.activeApp);
    });
  }

  render() {
    const s = GameState.get();

    // Update topbar
    const locPill = document.getElementById('os-location-pill');
    const pcPill = document.getElementById('os-pc-tier-pill');
    const cashEl = document.getElementById('os-cash-display');
    const energyEl = document.getElementById('os-energy-display');

    if (locPill) locPill.textContent = s.runtime.inCafeZone ? 'Cyber Cafe (+25% Speed)' : s.runtime.activeWorkStation;
    if (pcPill) pcPill.textContent = `PC Tier ${s.pcTier} (${Math.round(GameState.getCodingSpeedMultiplier() * 100)}% Speed)`;
    if (cashEl) cashEl.textContent = GameState.formatMoney(s.cash);
    if (energyEl) energyEl.textContent = `${Math.round(s.energy)}% Energy`;

    // Dock badges
    const ideBadge = document.getElementById('dock-badge-ide');
    if (ideBadge) {
      ideBadge.textContent = String(s.activeProjects.length);
      ideBadge.classList.toggle('hidden', s.activeProjects.length === 0);
    }
    const bugBadge = document.getElementById('dock-badge-bugs');
    if (bugBadge) {
      bugBadge.textContent = String(s.activeBugs.length);
      bugBadge.classList.toggle('hidden', s.activeBugs.length === 0);
    }

    switch (this.activeApp) {
      case 'jobs':
        this._renderJobs(s);
        break;
      case 'skills':
        this._renderSkills(s);
        break;
      case 'ide':
        this._renderIDE(s);
        break;
      case 'maintenance':
        this._renderMaintenance(s);
        break;
      case 'agency':
        this._renderAgency(s);
        break;
    }
  }

  _renderJobs(s) {
    const maxSlots = GameState.getMaxConcurrentProjects();
    const cards = s.availableContracts
      .map((c) => {
        const missing = c.requiredSkills.filter((sk) => !s.unlockedSkills.includes(sk));
        const chips = c.requiredSkills
          .map((sk) => {
            const skillObj = this.skillSystem.getSkillById(sk);
            const met = s.unlockedSkills.includes(sk);
            return `<span class="skill-chip ${met ? 'met' : 'missing'}">${skillObj ? skillObj.name : sk}</span>`;
          })
          .join('');

        return `
          <div class="os-card">
            <div class="os-card-header">
              <span class="os-card-title">${c.title}</span>
              <span class="os-tag">Tier ${c.tier}</span>
            </div>
            <div class="os-subtitle">${c.client} &mdash; ${c.description}</div>
            <div class="os-skill-chips">${chips}</div>
            <div class="os-meta-row">
              <span>Payout: <strong style="color:#34d399">${GameState.formatMoney(c.payout)}</strong></span>
              <span>Retainer: <strong>${c.retainer > 0 ? GameState.formatMoney(c.retainer) + '/mo' : 'None'}</strong></span>
            </div>
            <div class="os-meta-row">
              <span>Effort: ${c.workRequired} pts</span>
              <span>Deadline: ${c.deadlineHours}h</span>
            </div>
            <div class="os-card-actions">
              <button class="btn btn-primary" data-accept-job="${c.uid}" ${missing.length > 0 ? 'disabled' : ''}>
                ${missing.length > 0 ? 'Missing Skills' : 'Accept Contract'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    this.viewport.innerHTML = `
      <div class="os-section-header">
        <div>
          <h2>Freelance &amp; Agency Job Board</h2>
          <p class="os-subtitle">Active Capacity: ${s.activeProjects.length} / ${maxSlots} concurrent projects</p>
        </div>
        <button id="btn-refresh-jobs" class="btn btn-ghost">Refresh Leads</button>
      </div>
      <div class="os-grid">${cards || '<div class="os-empty-state">No leads right now. Click Refresh Leads.</div>'}</div>
    `;

    document.getElementById('btn-refresh-jobs')?.addEventListener('click', () => {
      this.projectEngine.refreshContracts();
    });

    this.viewport.querySelectorAll('[data-accept-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-accept-job');
        const contract = s.availableContracts.find((c) => c.uid === uid);
        if (contract && this.projectEngine.acceptContract(contract)) {
          this.activeApp = 'ide';
          this._syncDockButtons();
          this.render();
        }
      });
    });
  }

  _renderSkills(s) {
    const branches = ['Frontend', 'Backend', 'Marketing', 'Management'];
    const skills = this.skillSystem.getAllSkills();

    let studyBanner = '';
    if (s.activeStudy) {
      const sk = this.skillSystem.getSkillById(s.activeStudy.skillId);
      const pct = Math.min(100, Math.round((s.activeStudy.hoursDone / s.activeStudy.totalHours) * 100));
      studyBanner = `
        <div class="os-card" style="margin-bottom:16px;border-color:#a855f7;">
          <div class="os-card-header">
            <span class="os-card-title">Currently Studying: ${sk ? sk.name : s.activeStudy.skillId}</span>
            <span class="os-tag">${s.activeStudy.hoursDone} / ${s.activeStudy.totalHours}h (${pct}%)</span>
          </div>
          <div class="progress-track"><div class="progress-fill study-fill" style="width:${pct}%"></div></div>
          <div class="os-card-actions">
            <button id="btn-study-session" class="btn btn-primary">Study Intensive Session (+2h, -10% Energy)</button>
          </div>
        </div>
      `;
    }

    const branchHtml = branches
      .map((branch) => {
        const nodes = skills
          .filter((sk) => sk.branch === branch)
          .map((sk) => {
            const unlocked = s.unlockedSkills.includes(sk.id);
            const studying = s.activeStudy && s.activeStudy.skillId === sk.id;
            const check = this.skillSystem.canLearn(sk.id);
            const tag = unlocked
              ? '<span class="os-tag os-tag-green">Unlocked</span>'
              : studying
              ? '<span class="os-tag os-tag-amber">Studying</span>'
              : `<span class="os-tag">${GameState.formatMoney(sk.cost)}</span>`;

            return `
              <div class="os-card ${!unlocked && !check.ok ? 'locked' : ''}">
                <div class="os-card-header">
                  <span class="os-card-title">${sk.name}</span>
                  ${tag}
                </div>
                <p class="os-subtitle">${sk.description}</p>
                <div class="os-meta-row">
                  <span>Study Time: ${sk.studyHours}h</span>
                  <span>Tier ${sk.tierUnlocked}</span>
                </div>
                <div class="os-card-actions">
                  ${
                    unlocked
                      ? '<button class="btn btn-ghost" disabled>Mastered</button>'
                      : studying
                      ? '<button class="btn btn-ghost" disabled>In Progress...</button>'
                      : `<button class="btn btn-primary" data-learn-skill="${sk.id}" ${!check.ok ? 'disabled' : ''}>${check.ok ? 'Enroll &amp; Learn' : check.reason}</button>`
                  }
                </div>
              </div>
            `;
          })
          .join('');

        return `
          <div class="skill-branch">
            <h3 class="skill-branch-title">${branch} Track</h3>
            <div class="skill-chain">${nodes}</div>
          </div>
        `;
      })
      .join('');

    this.viewport.innerHTML = `
      <div class="os-section-header">
        <div>
          <h2>Skill Academy</h2>
          <p class="os-subtitle">Unlock tech stacks and management perks to qualify for enterprise contracts.</p>
        </div>
      </div>
      ${studyBanner}
      ${branchHtml}
    `;

    document.getElementById('btn-study-session')?.addEventListener('click', () => {
      this.skillSystem.studyInstantSession();
    });

    this.viewport.querySelectorAll('[data-learn-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.skillSystem.startLearning(btn.getAttribute('data-learn-skill'));
      });
    });
  }

  _renderIDE(s) {
    const cards = s.activeProjects
      .map((p) => {
        const pct = Math.min(100, Math.round((p.workDone / p.workRequired) * 100));
        return `
          <div class="os-card">
            <div class="os-card-header">
              <span class="os-card-title">${p.title}</span>
              <span class="os-tag">${pct}% Done</span>
            </div>
            <div class="os-subtitle">${p.client} &bull; Payout: ${GameState.formatMoney(p.payout)}</div>
            <div class="progress-track"><div class="progress-fill xp-fill" style="width:${pct}%"></div></div>
            <div class="os-meta-row">
              <span>Work: ${Math.round(p.workDone)} / ${p.workRequired}</span>
              <span>Deadline: ${Math.max(0, Math.round(p.hoursRemaining))}h left</span>
            </div>
            <div class="os-meta-row">
              <span>Bug Risk: ${Math.round(p.bugRisk * 100)}%</span>
              <span>${GameState.isBurnout() ? '<strong style="color:#fb7185">BURNOUT (-50%)</strong>' : 'Ready'}</span>
            </div>
            <div class="os-card-actions">
              <button class="btn btn-ghost" data-work-proj="${p.uid}">Work (+Progress, 1.5h)</button>
              <button class="btn btn-primary" data-sprint-proj="${p.uid}">Code Sprint (15s)</button>
            </div>
          </div>
        `;
      })
      .join('');

    this.viewport.innerHTML = `
      <div class="os-section-header">
        <div>
          <h2>Active IDE &amp; Sprint Workbench</h2>
          <p class="os-subtitle">Code manually or launch a 15-second Code Sprint minigame for rapid progress &amp; clean QA.</p>
        </div>
      </div>
      ${
        s.activeProjects.length > 0
          ? `<div class="os-grid">${cards}</div>`
          : `<div class="os-empty-state">No active projects. Open <strong>Job Board</strong> to accept a client contract!</div>`
      }
    `;

    this.viewport.querySelectorAll('[data-work-proj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.projectEngine.workManually(btn.getAttribute('data-work-proj'));
      });
    });

    this.viewport.querySelectorAll('[data-sprint-proj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (GameState.get().energy < 10) {
          EventBus.emit('toast', { message: 'Too exhausted for Code Sprint! Drink coffee or sleep.', type: 'warning' });
          return;
        }
        this.codingMinigame.startCodeSprint(btn.getAttribute('data-sprint-proj'));
      });
    });
  }

  _renderMaintenance(s) {
    const bugCards = s.activeBugs
      .map((b) => {
        const hasSenior = s.agency.staff.some((st) => st.role === 'senior_dev');
        return `
          <div class="os-card urgent">
            <div class="os-card-header">
              <span class="os-card-title">CRITICAL SERVER BUG: ${b.projectTitle}</span>
              <span class="os-tag os-tag-red" data-bug-timer="${b.id}">${this._formatSec(b.secondsRemaining)} REMAINING</span>
            </div>
            <div class="os-subtitle">${b.client} &mdash; ${b.issue}</div>
            <div class="os-card-actions">
              <button class="btn btn-danger" data-hotfix-bug="${b.id}">Emergency Hotfix (10s)</button>
              <button class="btn btn-ghost" data-staff-bug="${b.id}" ${!hasSenior ? 'disabled' : ''}>
                ${hasSenior ? 'Assign Senior Dev' : 'Needs Senior Dev'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const totalRetainers = s.portfolio.reduce((sum, p) => sum + (p.retainer || 0), 0);
    const portfolioCards = s.portfolio
      .map((p) => {
        const hasBug = s.activeBugs.some((b) => b.portfolioId === p.uid);
        return `
          <div class="os-card ${hasBug ? 'urgent' : ''}">
            <div class="os-card-header">
              <span class="os-card-title">${p.title}</span>
              <span class="os-tag ${hasBug ? 'os-tag-red' : 'os-tag-green'}">${hasBug ? 'OUTAGE' : 'ONLINE'}</span>
            </div>
            <div class="os-subtitle">Client: ${p.client}</div>
            <div class="os-meta-row">
              <span>Monthly Retainer</span>
              <strong style="color:#34d399">${GameState.formatMoney(p.retainer)}/mo</strong>
            </div>
          </div>
        `;
      })
      .join('');

    this.viewport.innerHTML = `
      <div class="os-section-header">
        <div>
          <h2>Live Portfolio &amp; Maintenance</h2>
          <p class="os-subtitle">Active Retainers: <strong style="color:#34d399">${GameState.formatMoney(totalRetainers)}/mo</strong> across ${s.portfolio.length} live systems</p>
        </div>
      </div>
      ${bugCards ? `<div class="os-grid" style="margin-bottom:16px;">${bugCards}</div>` : ''}
      ${
        s.portfolio.length > 0
          ? `<div class="os-grid">${portfolioCards}</div>`
          : `<div class="os-empty-state">Deliver projects with Monthly Retainers to earn recurring passive income here.</div>`
      }
    `;

    this.viewport.querySelectorAll('[data-hotfix-bug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.codingMinigame.startHotfix(btn.getAttribute('data-hotfix-bug'));
      });
    });

    this.viewport.querySelectorAll('[data-staff-bug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.maintenanceSys.assignSeniorDev(btn.getAttribute('data-staff-bug'));
      });
    });
  }

  _updateBugTimersOnly() {
    const s = GameState.get();
    for (const b of s.activeBugs) {
      const el = this.viewport.querySelector(`[data-bug-timer="${b.id}"]`);
      if (el) {
        el.textContent = `${this._formatSec(b.secondsRemaining)} REMAINING`;
      }
    }
  }

  _renderAgency(s) {
    const office = OFFICE_TIERS[s.agency.officeTier] || OFFICE_TIERS[0];
    const passive = GameState.getMonthlyPassiveIncome(CITY_ASSETS);
    const expenses = GameState.getMonthlyExpenses();
    const discount = s.unlockedSkills.includes('talent_scouting') ? 0.85 : 1.0;

    const hireCards = STAFF_CATALOG.map((st) => {
      const hireCost = Math.round(st.hireCost * discount);
      const salary = Math.round(st.monthlySalary * discount);
      return `
        <div class="os-card">
          <div class="os-card-header">
            <span class="os-card-title">${st.title}</span>
            <span class="os-tag">${GameState.formatMoney(salary)}/mo</span>
          </div>
          <p class="os-subtitle">${st.description}</p>
          <div class="os-card-actions">
            <button class="btn btn-primary" data-hire-role="${st.role}" ${s.agency.officeTier < 1 ? 'disabled' : ''}>
              Hire (${GameState.formatMoney(hireCost)})
            </button>
          </div>
        </div>
      `;
    }).join('');

    const staffRoster = s.agency.staff
      .map(
        (m) => `
        <div class="world-item-row">
          <div>
            <strong>${m.name}</strong>
            <div class="os-subtitle">${GameState.formatMoney(m.salary)}/mo</div>
          </div>
          <button class="btn btn-ghost" data-fire-staff="${m.id}">Release</button>
        </div>
      `
      )
      .join('');

    const assetCards = CITY_ASSETS.map((a) => {
      const owned = s.agency.ownedAssets.includes(a.id);
      return `
        <div class="os-card">
          <div class="os-card-header">
            <span class="os-card-title">${a.name}</span>
            <span class="os-tag ${owned ? 'os-tag-green' : 'os-tag-amber'}">${owned ? 'OWNED' : GameState.formatMoney(a.cost)}</span>
          </div>
          <p class="os-subtitle">${a.description}</p>
          <div class="os-meta-row">
            <span>Passive Yield</span>
            <strong style="color:#34d399">+${GameState.formatMoney(a.monthlyIncome)}/mo</strong>
          </div>
          <div class="os-card-actions">
            <button class="btn btn-success" data-buy-asset="${a.id}" ${owned ? 'disabled' : ''}>
              ${owned ? 'Owned' : 'Acquire Asset'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const adPresets = [0, 50, 150, 400];

    this.viewport.innerHTML = `
      <div class="os-section-header">
        <div>
          <h2>Agency HQ &amp; City Real Estate</h2>
          <p class="os-subtitle">
            Status: <strong>${s.agency.registered ? s.agency.name : `Unregistered (Visit City Hall at Lvl 10 + ${GameState.formatMoney(2000)})`}</strong>
            &bull; HQ: <strong>${office.name}</strong> (${s.agency.staff.length}/${office.desks} desks)
          </p>
        </div>
        <div class="os-pill os-pill-accent">
          Monthly Net: ${GameState.formatMoney(passive - expenses)} (${GameState.formatMoney(passive)} in / ${GameState.formatMoney(expenses)} out)
        </div>
      </div>

      <h3 style="margin-bottom:10px;">Hire Agency Talent</h3>
      <div class="os-grid">${hireCards}</div>

      ${staffRoster ? `<div style="margin-top:14px;"><h4>Current Team</h4><div class="world-item-list">${staffRoster}</div></div>` : ''}

      <div class="os-divider"></div>
      <div class="os-section-header">
        <div>
          <h3>Daily Marketing Ad Spend</h3>
          <p class="os-subtitle">Automatically generates fresh high-tier client leads every day.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${adPresets
            .map(
              (amt) => `
            <button class="btn ${s.agency.dailyAdSpend === amt ? 'btn-primary' : 'btn-ghost'}" data-ad-spend="${amt}">
              ${amt === 0 ? 'Paused' : GameState.formatMoney(amt) + '/day'}
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="os-divider"></div>
      <h3 style="margin-bottom:10px;">City Real Estate &amp; Infrastructure</h3>
      <div class="os-grid">${assetCards}</div>
    `;

    this.viewport.querySelectorAll('[data-hire-role]').forEach((btn) => {
      btn.addEventListener('click', () => this.agencySystem.hireStaff(btn.getAttribute('data-hire-role')));
    });
    this.viewport.querySelectorAll('[data-fire-staff]').forEach((btn) => {
      btn.addEventListener('click', () => this.agencySystem.fireStaff(btn.getAttribute('data-fire-staff')));
    });
    this.viewport.querySelectorAll('[data-ad-spend]').forEach((btn) => {
      btn.addEventListener('click', () => this.agencySystem.setDailyAdSpend(Number(btn.getAttribute('data-ad-spend'))));
    });
    this.viewport.querySelectorAll('[data-buy-asset]').forEach((btn) => {
      btn.addEventListener('click', () => this.agencySystem.buyCityAsset(btn.getAttribute('data-buy-asset')));
    });
  }

  _formatSec(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
}
