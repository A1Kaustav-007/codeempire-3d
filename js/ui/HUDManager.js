import { EventBus } from '../core/EventBus.js';
import { GameState, OFFICE_TIERS, GROCERY_CATALOG, MALL_FOOD_COURT } from '../core/GameState.js';
import { PC_UPGRADES, PORTABLE_LAPTOP_COST } from '../gameplay/AgencySystem.js';

export class HUDManager {
  constructor(systems) {
    this.timeSystem = systems.timeSystem;
    this.saveManager = systems.saveManager;
    this.skillSystem = systems.skillSystem;
    this.projectEngine = systems.projectEngine;
    this.agencySystem = systems.agencySystem;
    this.missionManager = systems.missionManager;
    this.laptopUI = systems.laptopUI;

    this.worldModal = document.getElementById('world-modal');
    this.worldModalCard = document.getElementById('world-modal-card');
    this.toastContainer = document.getElementById('toast-container');

    this._bindEvents();
    this._setupResponsiveLayout();
    this.render();
  }

  _setupResponsiveLayout() {
    const hudTop = document.getElementById('hud-top');
    const updateOffset = () => {
      if (!hudTop) return;
      const rect = hudTop.getBoundingClientRect();
      document.documentElement.style.setProperty('--hud-top-offset', `${Math.ceil(rect.bottom)}px`);
    };
    updateOffset();
    window.addEventListener('resize', updateOffset);
    if (typeof ResizeObserver !== 'undefined' && hudTop) {
      this._hudObserver = new ResizeObserver(updateOffset);
      this._hudObserver.observe(hudTop);
    }

    const questPanel = document.getElementById('hud-quest-panel');
    const toggleQuestBtn = document.getElementById('btn-toggle-quest');
    toggleQuestBtn?.addEventListener('click', () => {
      if (!questPanel) return;
      const collapsed = questPanel.classList.toggle('collapsed');
      toggleQuestBtn.textContent = collapsed ? '+' : '−';
      toggleQuestBtn.setAttribute('aria-expanded', String(!collapsed));
    });

    document.getElementById('interaction-prompt')?.addEventListener('click', () => {
      EventBus.emit('interaction:trigger_active');
    });

    this._bindTouchControls();
  }

  _bindTouchControls() {
    const touchRoot = document.getElementById('touch-controls');
    if (!touchRoot) return;

    const heldDirs = new Set();
    let sprintActive = false;

    const emitMove = () => {
      let x = 0;
      let y = 0;
      if (heldDirs.has('left')) x -= 1;
      if (heldDirs.has('right')) x += 1;
      if (heldDirs.has('up')) y += 1;
      if (heldDirs.has('down')) y -= 1;
      EventBus.emit('input:virtual_move', { x, y, sprint: sprintActive });
    };

    touchRoot.querySelectorAll('[data-move]').forEach((btn) => {
      const dir = btn.getAttribute('data-move');
      const press = (e) => {
        e.preventDefault();
        heldDirs.add(dir);
        btn.classList.add('active');
        emitMove();
      };
      const release = () => {
        if (!heldDirs.has(dir)) return;
        heldDirs.delete(dir);
        btn.classList.remove('active');
        emitMove();
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    const sprintBtn = document.getElementById('btn-touch-sprint');
    sprintBtn?.addEventListener('click', () => {
      sprintActive = !sprintActive;
      sprintBtn.classList.toggle('active', sprintActive);
      sprintBtn.setAttribute('aria-pressed', String(sprintActive));
      emitMove();
    });

    document.getElementById('btn-touch-interact')?.addEventListener('click', () => {
      EventBus.emit('interaction:trigger_active');
    });

    EventBus.on('ui:modal_state', ({ open }) => {
      if (open && heldDirs.size > 0) {
        heldDirs.clear();
        touchRoot.querySelectorAll('[data-move]').forEach((b) => b.classList.remove('active'));
        emitMove();
      }
    });
  }

  _bindEvents() {
    EventBus.on('state:changed', () => this.render());
    EventBus.on('time:tick', () => this.renderClockOnly());
    EventBus.on('bug:tick', () => this.renderBugBannerOnly());
    EventBus.on('player:zone_changed', (zone) => {
      const badge = document.getElementById('hud-zone-badge');
      if (badge) badge.textContent = zone.name;
      this.render();
    });

    EventBus.on('interaction:prompt', (prompt) => {
      const el = document.getElementById('interaction-prompt');
      const txt = document.getElementById('interaction-prompt-text');
      if (!el || !txt) return;
      if (prompt) {
        txt.textContent = prompt.label;
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });

    EventBus.on('interaction:trigger', (ev) => this._handleWorldInteraction(ev));
    EventBus.on('toast', ({ message, type }) => this.showToast(message, type));
    EventBus.on('event:dynamic_modal', (data) => this._openDynamicEventModal(data));

    // Speed buttons (clicking Pause while paused resumes 1x, and Play always sets speed >= 1)
    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        let speed = Number(btn.getAttribute('data-speed'));
        const curr = GameState.get().time.speed;
        if (speed === 0 && curr === 0) {
          speed = 1;
        }
        // Ensure no stale modal flag keeps the simulation frozen
        if (speed > 0 && this.worldModal.classList.contains('hidden') && document.getElementById('laptop-modal')?.classList.contains('hidden')) {
          GameState.setModalOpen(false);
        }
        this.timeSystem.setSpeed(speed);
        this._syncSpeedButtons(speed);
      });
    });

    // Portable Laptop & Menu buttons
    document.getElementById('btn-camera-mode')?.addEventListener('click', () => {
      EventBus.emit('camera:toggle_mode');
    });
    document.getElementById('btn-flashlight')?.addEventListener('click', () => {
      EventBus.emit('player:toggle_flashlight');
    });
    EventBus.on('camera:mode_changed', ({ mode }) => {
      const btn = document.getElementById('btn-camera-mode');
      const cross = document.getElementById('fps-crosshair');
      if (btn) {
        btn.classList.toggle('active', mode === 'fps');
        btn.textContent = mode === 'fps' ? 'FPS View [V]' : 'View [V]';
      }
      if (cross) cross.classList.toggle('hidden', mode !== 'fps');
      if (mode === 'fps') {
        this.showToast('First-Person View active! Click canvas to mouse-look, [V] to exit.', 'info');
      }
    });
    EventBus.on('player:flashlight_changed', ({ on }) => {
      const btn = document.getElementById('btn-flashlight');
      if (btn) btn.classList.toggle('active', on);
    });
    EventBus.on('render:fps', ({ fps }) => {
      this._setText('hud-fps', `${fps} FPS`);
    });

    document.getElementById('btn-portable-laptop')?.addEventListener('click', () => {
      this.laptopUI.open('jobs', 'Portable Laptop');
    });
    document.getElementById('btn-system-menu')?.addEventListener('click', () => {
      this._openSystemMenu();
    });
    document.getElementById('btn-bug-alert-open')?.addEventListener('click', () => {
      const s = GameState.get();
      if (s.hasPortableLaptop || s.runtime.inCafeZone || s.runtime.currentZone === 'Starting Apartment' || s.runtime.inOfficeZone) {
        this.laptopUI.open('maintenance');
      } else {
        this.showToast('Walk to your Apartment Desk, Cyber Cafe, or buy the Portable Laptop to deploy a hotfix!', 'warning');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.worldModal.classList.contains('hidden')) {
        this.closeWorldModal();
      }
    });
  }

  render() {
    const s = GameState.get();
    const tier = GameState.getCareerTierInfo();
    const xpNext = GameState.getXpForNextLevel();

    this._setText('hud-company-name', s.agency.name);
    this._setText('hud-career-tier', tier.title);
    this._setText('hud-cash', GameState.formatMoney(s.cash));
    this._setText('hud-level', `LVL ${s.level}`);
    this._setText('hud-xp-text', `${s.xp} / ${xpNext} XP`);
    this._setWidth('hud-xp-bar', `${Math.min(100, (s.xp / xpNext) * 100)}%`);

    this._setText('hud-rep-text', `${s.reputation}%`);
    this._setWidth('hud-rep-bar', `${s.reputation}%`);

    const energyInt = Math.round(s.energy);
    this._setText('hud-energy-text', `${energyInt}%`);
    this._setWidth('hud-energy-bar', `${energyInt}%`);
    const energyBar = document.getElementById('hud-energy-bar');
    if (energyBar) energyBar.classList.toggle('low', GameState.isBurnout());

    const hungerInt = Math.round(s.hunger ?? 100);
    this._setText('hud-hunger-text', `${hungerInt}%`);
    this._setWidth('hud-hunger-bar', `${hungerInt}%`);
    const hungerBar = document.getElementById('hud-hunger-bar');
    if (hungerBar) hungerBar.classList.toggle('low', GameState.isHungry());

    const burnout = GameState.isBurnout();
    document.getElementById('burnout-vignette')?.classList.toggle('hidden', !burnout);
    document.getElementById('hud-burnout-badge')?.classList.toggle('hidden', !burnout);
    document.getElementById('hud-buff-badge')?.classList.toggle('hidden', !s.runtime.inCafeZone);
    document.getElementById('btn-portable-laptop')?.classList.toggle('hidden', !s.hasPortableLaptop);

    // Active study mini-progress
    const studyBox = document.getElementById('hud-active-study');
    if (studyBox) {
      if (s.activeStudy) {
        const sk = this.skillSystem.getSkillById(s.activeStudy.skillId);
        const pct = Math.min(100, Math.round((s.activeStudy.hoursDone / s.activeStudy.totalHours) * 100));
        this._setText('hud-study-name', sk ? sk.name : s.activeStudy.skillId);
        this._setWidth('hud-study-bar', `${pct}%`);
        studyBox.classList.remove('hidden');
      } else {
        studyBox.classList.add('hidden');
      }
    }

    // Active Quest
    const mission = this.missionManager.getCurrentMission();
    if (mission) {
      const prog = this.missionManager.getProgressForMission(mission);
      this._setText('hud-quest-title', mission.title);
      this._setText('hud-quest-desc', mission.description);
      this._setText('hud-quest-progress', `${prog.current} / ${prog.goal} • Reward: ${GameState.formatMoney(mission.rewardCash)}`);
    } else {
      this._setText('hud-quest-title', 'Tech Tycoon Sandbox');
      this._setText('hud-quest-desc', 'All story milestones complete! Expand your real estate empire.');
      this._setText('hud-quest-progress', 'Mastered');
    }

    this.renderClockOnly();
    this.renderBugBannerOnly();
    this._syncSpeedButtons(s.time.speed);
  }

  _syncSpeedButtons(speed) {
    document.querySelectorAll('.speed-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-speed')) === speed);
    });
  }

  renderClockOnly() {
    const s = GameState.get();
    this._setText('hud-day', `Day ${s.time.day}`);
    this._setText('hud-time', this.timeSystem.formatClock());
  }

  renderBugBannerOnly() {
    const s = GameState.get();
    const banner = document.getElementById('bug-alert-banner');
    if (!banner) return;

    if (s.activeBugs.length === 0) {
      banner.classList.add('hidden');
      return;
    }

    const urgent = [...s.activeBugs].sort((a, b) => a.secondsRemaining - b.secondsRemaining)[0];
    banner.classList.remove('hidden');
    this._setText('bug-alert-title', `CRITICAL BUG: ${urgent.projectTitle}`);
    this._setText('bug-alert-detail', urgent.issue);

    const sec = Math.max(0, Math.ceil(urgent.secondsRemaining));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    this._setText('bug-alert-timer', `${mm}:${ss}`);
  }

  showToast(message, type = 'info') {
    if (!this.toastContainer) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 4200);
  }

  _handleWorldInteraction(ev) {
    const s = GameState.get();
    switch (ev.actionType) {
      case 'open_laptop_apartment':
        this.laptopUI.open('jobs', 'Apartment Workstation');
        break;
      case 'open_laptop_cafe':
        this.laptopUI.open('ide', 'Cyber Cafe Terminal');
        break;
      case 'open_laptop_office':
        if (s.agency.officeTier < 1) {
          this.showToast('Lease the Startup Office at the Commercial Tower entrance first!', 'warning');
          return;
        }
        this.laptopUI.open('agency', 'Agency Founder Desk');
        break;
      case 'sleep':
        s.energy = 100;
        this.timeSystem.advanceHours(8);
        this.saveManager.save(true);
        this.showToast('Slept 8 hours! Energy restored to 100% & game auto-saved.', 'success');
        EventBus.emit('state:changed', s);
        break;
      case 'coffee':
        if (!GameState.spendCash(5, 'Espresso Coffee')) {
          this.showToast(`Need ${GameState.formatMoney(5)} for coffee!`, 'warning');
          return;
        }
        GameState.adjustEnergy(25);
        this.showToast(`Drank fresh coffee! +25% Energy (-${GameState.formatMoney(5)}).`, 'success');
        break;
      case 'open_tech_store':
        this._openTechStoreModal();
        break;
      case 'open_grocery':
        this._openGroceryModal();
        break;
      case 'open_mall':
        this._openMallModal();
        break;
      case 'open_kitchen':
        this._openKitchenModal();
        break;
      case 'open_city_hall':
        this._openCityHallModal();
        break;
      case 'open_office_tower':
        this._openOfficeTowerModal();
        break;
      case 'founder_meetup':
        this._openFounderMeetupModal(ev.payload);
        break;
    }
  }

  _openWorldModal(html) {
    this.worldModalCard.innerHTML = html;
    this.worldModal.classList.remove('hidden');
    GameState.setModalOpen(true);
    this.worldModalCard.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeWorldModal());
    });
  }

  closeWorldModal() {
    this.worldModal.classList.add('hidden');
    GameState.setModalOpen(false);
  }

  _openGroceryModal() {
    const s = GameState.get();
    const rows = GROCERY_CATALOG.map((item) => {
      const qty = s.inventory.groceries[item.id] || 0;
      const canBuy = s.cash >= item.cost;
      return `
        <div class="world-item-row">
          <div>
            <strong>${item.name}</strong> <span class="os-tag">Pantry: ${qty}</span>
            <div class="os-subtitle">${item.description} (+${item.hungerGain}% Hunger / serving)</div>
          </div>
          <button class="btn btn-success" data-buy-grocery="${item.id}" ${!canBuy ? 'disabled' : ''}>
            ${GameState.formatMoney(item.cost)}
          </button>
        </div>
      `;
    }).join('');

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">FreshMart Grocery Store</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      <p class="os-subtitle">Buy fresh cooking ingredients, then cook hot meals in your Apartment Kitchen! Cash: <strong style="color:#34d399">${GameState.formatMoney(s.cash)}</strong></p>
      <div class="world-item-list">${rows}</div>
    `);

    this.worldModalCard.querySelectorAll('[data-buy-grocery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (GameState.buyGrocery(btn.getAttribute('data-buy-grocery'))) {
          this._openGroceryModal();
        }
      });
    });
  }

  _openMallModal() {
    const s = GameState.get();
    const mealRows = MALL_FOOD_COURT.map((meal) => {
      const canBuy = s.cash >= meal.cost;
      return `
        <div class="world-item-row">
          <div>
            <strong>${meal.name}</strong>
            <div class="os-subtitle">Ready to eat: +${meal.hungerGain}% Hunger &amp; +${meal.energyGain}% Energy</div>
          </div>
          <button class="btn btn-primary" data-eat-mall="${meal.id}" ${!canBuy ? 'disabled' : ''}>
            ${GameState.formatMoney(meal.cost)}
          </button>
        </div>
      `;
    }).join('');

    const smartKitchenOwned = s.kitchenTier > 1;
    const bulkCost = 40;

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">MetroTech Shopping Mall</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      <p class="os-subtitle">Hunger: <strong>${Math.round(s.hunger)}%</strong> &bull; Cash: <strong style="color:#34d399">${GameState.formatMoney(s.cash)}</strong></p>
      <h4 style="margin-top:10px;">Mall Food Court (Eat Now)</h4>
      <div class="world-item-list">${mealRows}</div>
      <h4 style="margin-top:12px;">Hypermarket &amp; Home Appliances</h4>
      <div class="world-item-list">
        <div class="world-item-row">
          <div>
            <strong>Chef Bulk Grocery Crate</strong>
            <div class="os-subtitle">Adds +2 servings of EVERY ingredient pack to your apartment fridge!</div>
          </div>
          <button class="btn btn-success" id="btn-mall-bulk" ${s.cash < bulkCost ? 'disabled' : ''}>
            ${GameState.formatMoney(bulkCost)}
          </button>
        </div>
        <div class="world-item-row" style="border-color:#f472b6;">
          <div>
            <strong>Smart Induction Kitchen Upgrade</strong>
            <div class="os-subtitle">Boosts all home-cooked meal Hunger &amp; Energy recovery by +25%!</div>
          </div>
          <button class="btn ${smartKitchenOwned ? 'btn-ghost' : 'btn-primary'}" id="btn-mall-kitchen" ${smartKitchenOwned || s.cash < 350 ? 'disabled' : ''}>
            ${smartKitchenOwned ? 'Owned' : GameState.formatMoney(350)}
          </button>
        </div>
      </div>
    `);

    this.worldModalCard.querySelectorAll('[data-eat-mall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (GameState.eatPreparedMeal(btn.getAttribute('data-eat-mall'))) {
          this._openMallModal();
        }
      });
    });

    document.getElementById('btn-mall-bulk')?.addEventListener('click', () => {
      if (GameState.spendCash(bulkCost, 'Metro Mall Bulk Groceries')) {
        for (const item of GROCERY_CATALOG) {
          s.inventory.groceries[item.id] = (s.inventory.groceries[item.id] || 0) + 2;
        }
        this.showToast('Stocked apartment fridge with +2 of every meal kit!', 'success');
        EventBus.emit('state:changed', s);
        this._openMallModal();
      }
    });

    document.getElementById('btn-mall-kitchen')?.addEventListener('click', () => {
      if (s.kitchenTier < 2 && GameState.spendCash(350, 'Smart Kitchen Upgrade')) {
        s.kitchenTier = 2;
        this.showToast('Smart Induction Kitchen installed! Home cooking +25% bonus!', 'success');
        EventBus.emit('state:changed', s);
        this._openMallModal();
      }
    });
  }

  _openKitchenModal() {
    const s = GameState.get();
    const bonusMult = s.kitchenTier > 1 ? 1.25 : 1.0;
    const rows = GROCERY_CATALOG.map((item) => {
      const qty = s.inventory.groceries[item.id] || 0;
      const hGain = Math.round(item.hungerGain * bonusMult);
      const eGain = Math.round(item.energyGain * bonusMult);
      return `
        <div class="world-item-row">
          <div>
            <strong>${item.cookTitle}</strong> <span class="os-tag">${qty} left</span>
            <div class="os-subtitle">Restores +${hGain}% Hunger &amp; +${eGain}% Energy</div>
          </div>
          <button class="btn btn-primary" data-cook-meal="${item.id}" ${qty <= 0 ? 'disabled' : ''}>
            ${qty > 0 ? 'Cook (30m)' : 'No Ingredients'}
          </button>
        </div>
      `;
    }).join('');

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">Apartment Kitchen ${s.kitchenTier > 1 ? '(Smart Pro +25%)' : ''}</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      <p class="os-subtitle">Hunger: <strong>${Math.round(s.hunger)}%</strong> &bull; Energy: <strong>${Math.round(s.energy)}%</strong>. Need more ingredients? Visit FreshMart Grocery next door or Metro Mall!</p>
      <div class="world-item-list">${rows}</div>
    `);

    this.worldModalCard.querySelectorAll('[data-cook-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (GameState.cookGroceryMeal(btn.getAttribute('data-cook-meal'))) {
          this.timeSystem.advanceHours(0.5);
          this._openKitchenModal();
        }
      });
    });
  }

  _openTechStoreModal() {
    const s = GameState.get();
    const pcRows = PC_UPGRADES.map((u) => {
      const owned = s.pcTier >= u.tier;
      const canBuy = s.pcTier === u.tier - 1 && s.cash >= u.cost;
      return `
        <div class="world-item-row">
          <div>
            <strong>${u.name}</strong>
            <div class="os-subtitle">${u.speedNote}</div>
          </div>
          <button class="btn ${owned ? 'btn-ghost' : 'btn-primary'}" data-buy-pc="${u.tier}" ${owned || !canBuy ? 'disabled' : ''}>
            ${owned ? 'Owned' : GameState.formatMoney(u.cost)}
          </button>
        </div>
      `;
    }).join('');

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">Tech Store — Hardware &amp; Mobility</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      <p class="os-subtitle">Available Cash: <strong style="color:#34d399">${GameState.formatMoney(s.cash)}</strong></p>
      <div class="world-item-list">
        ${pcRows}
        <div class="world-item-row" style="border-color:#38bdf8;">
          <div>
            <strong>Portable Laptop [Press L]</strong>
            <div class="os-subtitle">Open CodeOS &amp; patch live bugs from anywhere in the city!</div>
          </div>
          <button class="btn ${s.hasPortableLaptop ? 'btn-ghost' : 'btn-success'}" id="btn-buy-laptop" ${s.hasPortableLaptop || s.cash < PORTABLE_LAPTOP_COST ? 'disabled' : ''}>
            ${s.hasPortableLaptop ? 'Owned' : GameState.formatMoney(PORTABLE_LAPTOP_COST)}
          </button>
        </div>
      </div>
    `);

    this.worldModalCard.querySelectorAll('[data-buy-pc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.agencySystem.buyPcUpgrade(Number(btn.getAttribute('data-buy-pc')))) {
          this._openTechStoreModal();
        }
      });
    });
    document.getElementById('btn-buy-laptop')?.addEventListener('click', () => {
      if (this.agencySystem.buyPortableLaptop()) {
        this._openTechStoreModal();
      }
    });
  }

  _openCityHallModal() {
    const s = GameState.get();
    const eligible = s.level >= 10 && s.cash >= 2000;

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">City Hall — Business Registration</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      ${
        s.agency.registered
          ? `<p>Your agency <strong>${s.agency.name}</strong> is officially registered with the city! Visit the Commercial Office Tower to lease your HQ.</p>`
          : `
            <p class="os-subtitle">Register your software agency to unlock Commercial Office leasing, hiring staff, and ad campaigns.</p>
            <div class="world-item-list">
              <div class="world-item-row"><span>Required Level</span><strong>Level 10 (You: Lvl ${s.level})</strong></div>
              <div class="world-item-row"><span>Registration Fee</span><strong>${GameState.formatMoney(2000)}</strong></div>
            </div>
            <label for="agency-name-input" class="os-subtitle">Official Agency Name:</label>
            <input id="agency-name-input" class="world-input" type="text" maxlength="28" placeholder="e.g. Hyperion Labs LLC" value="PixelForge Studio" />
            <button id="btn-register-agency" class="btn btn-primary" ${!eligible ? 'disabled' : ''}>
              ${eligible ? `Register Agency (${GameState.formatMoney(2000)})` : 'Requirements Not Met'}
            </button>
          `
      }
    `);

    document.getElementById('btn-register-agency')?.addEventListener('click', () => {
      const name = document.getElementById('agency-name-input')?.value;
      if (this.agencySystem.registerAgency(name)) {
        this.closeWorldModal();
      }
    });
  }

  _openOfficeTowerModal() {
    const s = GameState.get();
    const rows = [1, 2, 3]
      .map((tier) => {
        const spec = OFFICE_TIERS[tier];
        const owned = s.agency.officeTier >= tier;
        const canLease = s.agency.registered && !owned && s.cash >= spec.deposit;
        return `
          <div class="world-item-row">
            <div>
              <strong>${spec.name}</strong>
              <div class="os-subtitle">Capacity: ${spec.desks} desks &bull; Rent: ${GameState.formatMoney(spec.monthlyRent)}/mo</div>
            </div>
            <button class="btn ${owned ? 'btn-ghost' : 'btn-success'}" data-lease-tier="${tier}" ${!canLease ? 'disabled' : ''}>
              ${owned ? 'Current / Unlocked' : GameState.formatMoney(spec.deposit)}
            </button>
          </div>
        `;
      })
      .join('');

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">Commercial Office Tower</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      ${
        !s.agency.registered
          ? `<p class="os-subtitle" style="color:#fda4af;">You must register your agency at City Hall (Level 10 + ${GameState.formatMoney(2000)}) before leasing commercial space.</p>`
          : `<p class="os-subtitle">Expand your studio floor to hire developers and marketers.</p>`
      }
      <div class="world-item-list">${rows}</div>
    `);

    this.worldModalCard.querySelectorAll('[data-lease-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.agencySystem.upgradeOffice(Number(btn.getAttribute('data-lease-tier')))) {
          this._openOfficeTowerModal();
        }
      });
    });
  }

  _openFounderMeetupModal(payload) {
    const contract = this.projectEngine.generateFounderContract(payload.founderName);
    const s = GameState.get();
    const missing = contract.requiredSkills.filter((sk) => !s.unlockedSkills.includes(sk));

    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">Cyber Cafe Meetup — ${payload.founderName}</span>
        <button class="btn btn-ghost" data-close-modal>Close</button>
      </div>
      <p class="os-subtitle">"Hey! Looking for a sharp builder for an off-market rush project. Interested?"</p>
      <div class="os-card" style="margin:14px 0;">
        <div class="os-card-header">
          <span class="os-card-title">${contract.title}</span>
          <span class="os-tag os-tag-amber">+45% Off-Market Bonus</span>
        </div>
        <div class="os-meta-row"><span>Payout: <strong style="color:#34d399">${GameState.formatMoney(contract.payout)}</strong></span><span>Retainer: ${GameState.formatMoney(contract.retainer)}/mo</span></div>
        <div class="os-meta-row"><span>Required Skills: ${contract.requiredSkills.join(', ')}</span><span>Deadline: ${contract.deadlineHours}h</span></div>
      </div>
      <button id="btn-accept-founder" class="btn btn-primary" ${missing.length > 0 ? 'disabled' : ''}>
        ${missing.length > 0 ? `Missing: ${missing.join(', ')}` : 'Accept Off-Market Contract'}
      </button>
    `);

    document.getElementById('btn-accept-founder')?.addEventListener('click', () => {
      if (this.projectEngine.acceptContract(contract)) {
        EventBus.emit('founder:contract_claimed', payload.npcId);
        this.closeWorldModal();
      }
    });
  }

  _openDynamicEventModal(data) {
    if (GameState.get().runtime.uiModalOpen) return;

    if (data.type === 'scope_creep') {
      this._openWorldModal(`
        <div class="world-modal-header">
          <span class="world-modal-title">${data.title}</span>
          <button class="btn btn-ghost" data-close-modal>Decline</button>
        </div>
        <p class="os-subtitle" style="margin-bottom:14px;">${data.description}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button id="btn-scope-accept" class="btn btn-success">Accept (+40% Pay / +30% Work)</button>
          <button class="btn btn-ghost" data-close-modal>Stick to Original Scope</button>
        </div>
      `);
      document.getElementById('btn-scope-accept')?.addEventListener('click', () => {
        const proj = GameState.get().activeProjects.find((p) => p.uid === data.projectId);
        if (proj) {
          proj.payout = Math.round(proj.payout * 1.4);
          proj.workRequired = Math.round(proj.workRequired * 1.3);
          this.showToast(`Scope expanded on ${proj.title}! Payout boosted +40%.`, 'info');
          EventBus.emit('state:changed', GameState.get());
        }
        this.closeWorldModal();
      });
    } else if (data.type === 'talent_poach') {
      this._openWorldModal(`
        <div class="world-modal-header">
          <span class="world-modal-title">${data.title}</span>
        </div>
        <p class="os-subtitle" style="margin-bottom:14px;">${data.description}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button id="btn-poach-pay" class="btn btn-primary">Pay ${GameState.formatMoney(400)} Retention Bonus</button>
          <button id="btn-poach-decline" class="btn btn-danger">Let Them Leave</button>
        </div>
      `);
      document.getElementById('btn-poach-pay')?.addEventListener('click', () => {
        if (GameState.spendCash(400, 'Staff Retention Bonus')) {
          this.showToast('Staff stayed loyal!', 'success');
          this.closeWorldModal();
        } else {
          this.showToast('Not enough cash for bonus!', 'error');
        }
      });
      document.getElementById('btn-poach-decline')?.addEventListener('click', () => {
        this.agencySystem.fireStaff(data.staffId);
        this.closeWorldModal();
      });
    }
  }

  _openSystemMenu() {
    this._openWorldModal(`
      <div class="world-modal-header">
        <span class="world-modal-title">CodeEmpire 3D — System &amp; Saves</span>
        <button class="btn btn-ghost" data-close-modal>Resume</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button id="btn-manual-save" class="btn btn-primary">Manual Save</button>
        <button id="btn-export-save" class="btn btn-ghost">Export JSON</button>
        <button id="btn-hard-reset" class="btn btn-danger">Hard Reset</button>
      </div>
      <label class="os-subtitle">Save JSON (Export or Paste to Import):</label>
      <textarea id="save-json-area" class="world-textarea" placeholder="Click Export JSON or paste a save JSON here..."></textarea>
      <div style="margin-top:8px;">
        <button id="btn-import-save" class="btn btn-success">Import Save JSON</button>
      </div>
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.2);font-size:0.8rem;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span>Created by <strong style="color:#facc15;">Kaustav Bhattacharya</strong></span>
        <span style="color:#94a3b8;">&copy; 2026 All Rights Reserved</span>
      </div>
    `);

    document.getElementById('btn-manual-save')?.addEventListener('click', () => this.saveManager.save(false));
    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      const area = document.getElementById('save-json-area');
      if (area) area.value = this.saveManager.exportJSON();
    });
    document.getElementById('btn-import-save')?.addEventListener('click', () => {
      const area = document.getElementById('save-json-area');
      if (area && this.saveManager.importJSON(area.value)) {
        this.closeWorldModal();
      }
    });
    document.getElementById('btn-hard-reset')?.addEventListener('click', () => {
      this.saveManager.hardReset();
      this.closeWorldModal();
    });
  }

  _setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  _setWidth(id, pct) {
    const el = document.getElementById(id);
    if (el) el.style.width = pct;
  }
}
