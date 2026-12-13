import { EventBus } from './EventBus.js';

export const CURRENCY_CONFIG = {
  symbol: '₹',
  startingCash: 500,
  multiplier: 80,
  locale: 'en-IN'
};

export const CAREER_TIERS = [
  { minLevel: 1, maxLevel: 5, tier: 1, title: 'Bedroom Freelancer' },
  { minLevel: 6, maxLevel: 12, tier: 2, title: 'Pro Consultant' },
  { minLevel: 13, maxLevel: 20, tier: 3, title: 'Boutique Agency Founder' },
  { minLevel: 21, maxLevel: 30, tier: 4, title: 'Scaling Enterprise' },
  { minLevel: 31, maxLevel: 999, tier: 5, title: 'Tech Tycoon' }
];

export const OFFICE_TIERS = {
  0: { name: 'Apartment Desk', desks: 1, monthlyRent: 200, deposit: 0 },
  1: { name: 'Startup Office (4 Desks)', desks: 4, monthlyRent: 1500, deposit: 2000 },
  2: { name: 'Enterprise Floor (10 Desks)', desks: 10, monthlyRent: 4500, deposit: 8000 },
  3: { name: 'Owned Office Tower', desks: 16, monthlyRent: 0, deposit: 75000 }
};

export const GROCERY_CATALOG = [
  {
    id: 'eggs_bread',
    name: 'Eggs & Sourdough Pack',
    cost: 10,
    yieldQty: 2,
    cookTitle: 'Scrambled Eggs & Toast',
    hungerGain: 40,
    energyGain: 10,
    description: '2 servings. Quick morning fuel cooked on your apartment stove.'
  },
  {
    id: 'veggie_bowl',
    name: 'Fresh Veggie & Rice Pack',
    cost: 15,
    yieldQty: 2,
    cookTitle: 'Crispy Stir-Fry Bowl',
    hungerGain: 55,
    energyGain: 18,
    description: '2 servings. Healthy greens and rice for sustained focus.'
  },
  {
    id: 'pasta_kit',
    name: 'Artisan Pasta & Sauce Kit',
    cost: 18,
    yieldQty: 2,
    cookTitle: 'Creamy Garlic Pasta',
    hungerGain: 65,
    energyGain: 15,
    description: '2 servings. Comforting carb load for late-night coding.'
  },
  {
    id: 'steak_pack',
    name: 'Prime Steak & Herb Pack',
    cost: 30,
    yieldQty: 2,
    cookTitle: 'Seared Steak Dinner',
    hungerGain: 90,
    energyGain: 25,
    description: '2 servings. Gourmet chef meal that refills almost full hunger.'
  }
];

export const MALL_FOOD_COURT = [
  { id: 'granola', name: 'Protein Granola Bar', cost: 6, hungerGain: 22, energyGain: 5 },
  { id: 'burger', name: 'Metro Smash Burger', cost: 16, hungerGain: 52, energyGain: 12 },
  { id: 'sushi', name: 'Chef Sushi Bento', cost: 24, hungerGain: 70, energyGain: 20 }
];

export function createInitialState() {
  return {
    version: 2,
    cash: CURRENCY_CONFIG.startingCash,
    xp: 0,
    level: 1,
    reputation: 50,
    energy: 100,
    hunger: 100,

    pcTier: 1,
    kitchenTier: 1,
    hasPortableLaptop: false,

    inventory: {
      groceries: {
        eggs_bread: 1,
        veggie_bowl: 0,
        pasta_kit: 0,
        steak_pack: 0
      }
    },

    unlockedSkills: ['html_css'],
    activeStudy: null, // { skillId, hoursDone, totalHours }

    availableContracts: [],
    activeProjects: [],
    portfolio: [],
    activeBugs: [],

    agency: {
      registered: false,
      name: 'Freelance Bedroom',
      officeTier: 0,
      staff: [], // { id, role, name, salary, skillBonus, seatIndex }
      dailyAdSpend: 0,
      ownedAssets: [] // asset ids
    },

    missionIndex: 0,
    missionFlags: {
      laptop_opened: 0,
      coded_at_cafe: 0,
      tech_purchase: 0
    },
    stats: {
      projectsCompleted: 0,
      bugsFixed: 0,
      bugsFailed: 0,
      totalEarned: 0,
      daysSurvived: 1
    },

    time: {
      day: 1,
      hour: 9,
      minute: 0,
      totalGameMinutes: 9 * 60,
      speed: 1,
      lastBillingDay: 1
    },

    runtime: {
      currentZone: 'Starting Apartment',
      inCafeZone: false,
      inOfficeZone: false,
      uiModalOpen: false,
      activeWorkStation: 'apartment',
      playerPos: { x: -12, y: 0, z: -2 }
    }
  };
}

class GameStateStore {
  constructor() {
    this.state = createInitialState();
  }

  get() {
    return this.state;
  }

  replaceState(loadedState) {
    const fresh = createInitialState();
    this.state = {
      ...fresh,
      ...loadedState,
      inventory: {
        groceries: {
          ...fresh.inventory.groceries,
          ...((loadedState.inventory && loadedState.inventory.groceries) || {})
        }
      },
      agency: { ...fresh.agency, ...(loadedState.agency || {}) },
      missionFlags: { ...fresh.missionFlags, ...(loadedState.missionFlags || {}) },
      stats: { ...fresh.stats, ...(loadedState.stats || {}) },
      time: { ...fresh.time, ...(loadedState.time || {}) },
      runtime: { ...fresh.runtime, ...(loadedState.runtime || {}) }
    };
    this.state.runtime.uiModalOpen = false;
    if (!this.state.time || typeof this.state.time.speed !== 'number' || this.state.time.speed <= 0) {
      this.state.time.speed = 1;
    }
    EventBus.emit('state:changed', this.state);
    EventBus.emit('state:loaded', this.state);
  }

  reset() {
    this.state = createInitialState();
    EventBus.emit('state:changed', this.state);
    EventBus.emit('state:reset', this.state);
  }

  formatMoney(amount) {
    const val = Math.round(amount * CURRENCY_CONFIG.multiplier);
    const sign = val < 0 ? '-' : '';
    return `${sign}${CURRENCY_CONFIG.symbol}${Math.abs(val).toLocaleString(CURRENCY_CONFIG.locale || 'en-IN')}`;
  }

  getXpForNextLevel(level = this.state.level) {
    return Math.floor(100 * Math.pow(1.25, level - 1));
  }

  getCareerTierInfo() {
    const lvl = this.state.level;
    return CAREER_TIERS.find((t) => lvl >= t.minLevel && lvl <= t.maxLevel) || CAREER_TIERS[0];
  }

  isBurnout() {
    return this.state.energy < 20;
  }

  isHungry() {
    return this.state.hunger < 25;
  }

  getMaxConcurrentProjects() {
    const devCount = this.state.agency.staff.filter((s) => s.role !== 'marketer').length;
    return 2 + devCount;
  }

  getCodingSpeedMultiplier() {
    let mult = 1 + (this.state.pcTier - 1) * 0.35;
    if (this.state.runtime.inCafeZone) {
      mult *= 1.25;
    }
    if (this.state.unlockedSkills.includes('agile_sprints')) {
      mult *= 1.2;
    }
    if (this.isBurnout()) {
      mult *= 0.5;
    }
    if (this.isHungry()) {
      mult *= 0.75;
    }
    return mult;
  }

  getBugProbabilityMultiplier() {
    let mult = this.isBurnout() ? 3.0 : 1.0;
    if (this.state.unlockedSkills.includes('automated_qa')) {
      mult *= 0.5;
    }
    return mult;
  }

  getMonthlyExpenses() {
    const office = OFFICE_TIERS[this.state.agency.officeTier] || OFFICE_TIERS[0];
    const staffSalaries = this.state.agency.staff.reduce((sum, s) => sum + s.salary, 0);
    const adMonthly = this.state.agency.dailyAdSpend * 30;
    return office.monthlyRent + staffSalaries + adMonthly;
  }

  getMonthlyPassiveIncome(assetCatalog = []) {
    const retainers = this.state.portfolio.reduce((sum, p) => sum + (p.retainer || 0), 0);
    const assetIncome = this.state.agency.ownedAssets.reduce((sum, id) => {
      const asset = assetCatalog.find((a) => a.id === id);
      return sum + (asset ? asset.monthlyIncome : 0);
    }, 0);
    return retainers + assetIncome;
  }

  addCash(amount, reason = '') {
    this.state.cash = Math.round(this.state.cash + amount);
    if (amount > 0) {
      this.state.stats.totalEarned += amount;
    }
    EventBus.emit('state:changed', this.state);
    if (reason) {
      EventBus.emit('economy:transaction', { amount, reason });
    }
  }

  spendCash(amount, reason = '') {
    if (this.state.cash < amount) return false;
    this.state.cash = Math.round(this.state.cash - amount);
    EventBus.emit('state:changed', this.state);
    if (reason) {
      EventBus.emit('economy:transaction', { amount: -amount, reason });
    }
    return true;
  }

  addXp(amount) {
    this.state.xp += Math.round(amount);
    let leveledUp = false;
    while (this.state.xp >= this.getXpForNextLevel()) {
      this.state.xp -= this.getXpForNextLevel();
      this.state.level += 1;
      leveledUp = true;
      EventBus.emit('player:levelup', { level: this.state.level, tier: this.getCareerTierInfo() });
      EventBus.emit('toast', {
        message: `Level Up! You reached Level ${this.state.level} (${this.getCareerTierInfo().title})`,
        type: 'success'
      });
    }
    if (leveledUp) {
      EventBus.emit('state:changed', this.state);
    } else {
      EventBus.emit('state:changed', this.state);
    }
  }

  adjustReputation(delta) {
    this.state.reputation = Math.max(0, Math.min(100, Math.round(this.state.reputation + delta)));
    EventBus.emit('state:changed', this.state);
  }

  adjustEnergy(delta) {
    const prevBurnout = this.isBurnout();
    this.state.energy = Math.max(0, Math.min(100, this.state.energy + delta));
    const nowBurnout = this.isBurnout();
    if (!prevBurnout && nowBurnout) {
      EventBus.emit('toast', {
        message: 'BURNOUT! Energy below 20%: -50% coding speed & 3x bug risk. Rest or grab coffee!',
        type: 'error'
      });
    }
    EventBus.emit('state:changed', this.state);
  }

  adjustHunger(delta) {
    const prevHungry = this.isHungry();
    this.state.hunger = Math.max(0, Math.min(100, this.state.hunger + delta));
    const nowHungry = this.isHungry();
    if (!prevHungry && nowHungry) {
      EventBus.emit('toast', {
        message: 'Getting hungry! Buy groceries at FreshMart or Metro Mall and cook in your kitchen.',
        type: 'warning'
      });
    }
    EventBus.emit('state:changed', this.state);
  }

  buyGrocery(itemId) {
    const item = GROCERY_CATALOG.find((g) => g.id === itemId);
    if (!item) return false;
    if (!this.spendCash(item.cost, `Groceries: ${item.name}`)) {
      EventBus.emit('toast', { message: `Need ${this.formatMoney(item.cost)}!`, type: 'warning' });
      return false;
    }
    this.state.inventory.groceries[item.id] = (this.state.inventory.groceries[item.id] || 0) + item.yieldQty;
    EventBus.emit('toast', {
      message: `Bought ${item.name} (+${item.yieldQty} servings). Cook it at your apartment kitchen!`,
      type: 'success'
    });
    EventBus.emit('state:changed', this.state);
    return true;
  }

  cookGroceryMeal(itemId) {
    const item = GROCERY_CATALOG.find((g) => g.id === itemId);
    if (!item) return false;
    const qty = this.state.inventory.groceries[itemId] || 0;
    if (qty <= 0) {
      EventBus.emit('toast', { message: 'Out of ingredients! Visit FreshMart Grocery or Metro Mall.', type: 'warning' });
      return false;
    }
    this.state.inventory.groceries[itemId] = qty - 1;
    const kitchenBonus = this.state.kitchenTier > 1 ? 1.25 : 1.0;
    const hungerGain = Math.round(item.hungerGain * kitchenBonus);
    const energyGain = Math.round(item.energyGain * kitchenBonus);
    this.adjustHunger(hungerGain);
    this.adjustEnergy(energyGain);
    EventBus.emit('toast', {
      message: `Cooked ${item.cookTitle}! +${hungerGain}% Hunger & +${energyGain}% Energy.`,
      type: 'success'
    });
    EventBus.emit('state:changed', this.state);
    return true;
  }

  eatPreparedMeal(mealId) {
    const meal = MALL_FOOD_COURT.find((m) => m.id === mealId);
    if (!meal) return false;
    if (!this.spendCash(meal.cost, `Meal: ${meal.name}`)) {
      EventBus.emit('toast', { message: `Need ${this.formatMoney(meal.cost)}!`, type: 'warning' });
      return false;
    }
    this.adjustHunger(meal.hungerGain);
    this.adjustEnergy(meal.energyGain);
    EventBus.emit('toast', {
      message: `Ate ${meal.name}! +${meal.hungerGain}% Hunger & +${meal.energyGain}% Energy.`,
      type: 'success'
    });
    return true;
  }

  setModalOpen(isOpen) {
    this.state.runtime.uiModalOpen = isOpen;
    EventBus.emit('ui:modal_state', { open: isOpen });
  }
}

export const GameState = new GameStateStore();
