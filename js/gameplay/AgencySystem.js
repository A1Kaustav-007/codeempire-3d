import { EventBus } from '../core/EventBus.js';
import { GameState, OFFICE_TIERS } from '../core/GameState.js';

export const STAFF_CATALOG = [
  {
    role: 'junior_dev',
    title: 'Junior Developer',
    hireCost: 600,
    monthlySalary: 800,
    description: '+2.2 work/hr on active projects and +1 concurrent project slot.'
  },
  {
    role: 'senior_dev',
    title: 'Senior Developer',
    hireCost: 1500,
    monthlySalary: 1800,
    description: '+4.4 work/hr, +1 project slot, and can auto-patch Live Server Bugs.'
  },
  {
    role: 'marketer',
    title: 'Digital Marketer',
    hireCost: 1000,
    monthlySalary: 1200,
    description: '+8% contract payouts and stronger ad lead generation.'
  }
];

export const CITY_ASSETS = [
  {
    id: 'asset_roastery',
    name: 'Cyber Coffee Roastery',
    cost: 12000,
    monthlyIncome: 1400,
    description: 'Supplies espresso across the tech district for steady monthly cashflow.'
  },
  {
    id: 'asset_datacenter',
    name: 'Edge Cloud Data Center',
    cost: 35000,
    monthlyIncome: 4500,
    description: 'Hosts regional SaaS workloads with high-margin recurring fees.'
  },
  {
    id: 'asset_tower',
    name: 'Commercial Office Tower',
    cost: 75000,
    monthlyIncome: 9500,
    description: 'Own the entire skyscraper: ₹0 office rent + 16 desks + tenant rent income.'
  },
  {
    id: 'asset_rival_agency',
    name: 'Acquire Apex Digital Agency',
    cost: 150000,
    monthlyIncome: 22000,
    description: 'Absorb your biggest city competitor and dominate the market.'
  }
];

export const PC_UPGRADES = [
  { tier: 2, name: 'Pro Dev Rig (Tier 2)', cost: 650, speedNote: '+35% base coding speed' },
  { tier: 3, name: 'Liquid-Cooled Workstation (Tier 3)', cost: 1600, speedNote: '+70% base coding speed' },
  { tier: 4, name: 'Dual-GPU Quantum Rig (Tier 4)', cost: 3800, speedNote: '+105% base coding speed' }
];

export const PORTABLE_LAPTOP_COST = 1200;

export class AgencySystem {
  constructor() {
    this._bindEvents();
  }

  _bindEvents() {
    EventBus.on('economy:monthly_settlement', () => this._processMonthlySettlement());
  }

  buyPcUpgrade(tier) {
    const s = GameState.get();
    const item = PC_UPGRADES.find((p) => p.tier === tier);
    if (!item) return false;
    if (s.pcTier >= tier) {
      EventBus.emit('toast', { message: 'You already own this tier or better.', type: 'info' });
      return false;
    }
    if (s.pcTier !== tier - 1) {
      EventBus.emit('toast', { message: `Purchase Tier ${tier - 1} first.`, type: 'warning' });
      return false;
    }
    if (!GameState.spendCash(item.cost, item.name)) {
      EventBus.emit('toast', { message: 'Not enough cash!', type: 'warning' });
      return false;
    }
    s.pcTier = tier;
    s.missionFlags.tech_purchase = (s.missionFlags.tech_purchase || 0) + 1;
    EventBus.emit('toast', { message: `Upgraded to ${item.name}!`, type: 'success' });
    EventBus.emit('state:changed', s);
    return true;
  }

  buyPortableLaptop() {
    const s = GameState.get();
    if (s.hasPortableLaptop) return false;
    if (!GameState.spendCash(PORTABLE_LAPTOP_COST, 'Portable Laptop')) {
      EventBus.emit('toast', { message: 'Not enough cash for Portable Laptop!', type: 'warning' });
      return false;
    }
    s.hasPortableLaptop = true;
    s.missionFlags.tech_purchase = (s.missionFlags.tech_purchase || 0) + 1;
    EventBus.emit('toast', {
      message: 'Portable Laptop acquired! Press [L] anywhere in the city to open CodeOS!',
      type: 'success'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  registerAgency(agencyName) {
    const s = GameState.get();
    const clean = (agencyName || '').trim();
    if (s.agency.registered) {
      EventBus.emit('toast', { message: 'Agency is already registered.', type: 'info' });
      return false;
    }
    if (s.level < 10) {
      EventBus.emit('toast', { message: 'Requires Level 10 to register an Agency.', type: 'warning' });
      return false;
    }
    if (!clean) {
      EventBus.emit('toast', { message: 'Please enter a valid Agency Name.', type: 'warning' });
      return false;
    }
    if (!GameState.spendCash(2000, 'City Hall Registration')) {
      EventBus.emit('toast', { message: `Requires ${GameState.formatMoney(2000)} registration fee.`, type: 'warning' });
      return false;
    }

    s.agency.registered = true;
    s.agency.name = clean;
    GameState.addXp(250);
    EventBus.emit('toast', {
      message: `Congratulations! "${clean}" is officially registered! Office leasing unlocked.`,
      type: 'success'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  upgradeOffice(targetTier) {
    const s = GameState.get();
    if (!s.agency.registered) {
      EventBus.emit('toast', { message: 'Register your agency at City Hall first!', type: 'warning' });
      return false;
    }
    const spec = OFFICE_TIERS[targetTier];
    if (!spec || s.agency.officeTier >= targetTier) return false;

    if (!GameState.spendCash(spec.deposit, `Lease: ${spec.name}`)) {
      EventBus.emit('toast', { message: `Need ${GameState.formatMoney(spec.deposit)}!`, type: 'warning' });
      return false;
    }

    s.agency.officeTier = targetTier;
    if (targetTier === 3 && !s.agency.ownedAssets.includes('asset_tower')) {
      s.agency.ownedAssets.push('asset_tower');
    }
    EventBus.emit('toast', { message: `Moved into ${spec.name}!`, type: 'success' });
    EventBus.emit('state:changed', s);
    return true;
  }

  hireStaff(role) {
    const s = GameState.get();
    if (s.agency.officeTier < 1) {
      EventBus.emit('toast', { message: 'Lease the Startup Office at Commercial Tower first!', type: 'warning' });
      return false;
    }
    const office = OFFICE_TIERS[s.agency.officeTier];
    if (s.agency.staff.length >= office.desks) {
      EventBus.emit('toast', { message: `Office full (${office.desks} desks). Upgrade your office!`, type: 'warning' });
      return false;
    }

    const spec = STAFF_CATALOG.find((st) => st.role === role);
    if (!spec) return false;

    const discount = s.unlockedSkills.includes('talent_scouting') ? 0.85 : 1.0;
    const hireCost = Math.round(spec.hireCost * discount);
    const salary = Math.round(spec.monthlySalary * discount);

    if (!GameState.spendCash(hireCost, `Hire ${spec.title}`)) {
      EventBus.emit('toast', { message: `Need ${GameState.formatMoney(hireCost)} to hire.`, type: 'warning' });
      return false;
    }

    const firstNames = ['Elena', 'Marcus', 'Zoe', 'Liam', 'Aria', 'Dev', 'Noah', 'Sora', 'Kieran', 'Nadia'];
    const name = `${firstNames[Math.floor(Math.random() * firstNames.length)]} (${spec.title.split(' ')[0]})`;

    s.agency.staff.push({
      id: `staff_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      role: spec.role,
      name,
      salary,
      seatIndex: s.agency.staff.length
    });

    EventBus.emit('agency:staff_changed', s.agency.staff);
    EventBus.emit('toast', { message: `Hired ${name}! Look inside the Office Tower.`, type: 'success' });
    EventBus.emit('state:changed', s);
    return true;
  }

  fireStaff(staffId) {
    const s = GameState.get();
    const member = s.agency.staff.find((m) => m.id === staffId);
    if (!member) return false;
    s.agency.staff = s.agency.staff.filter((m) => m.id !== staffId);
    EventBus.emit('agency:staff_changed', s.agency.staff);
    EventBus.emit('toast', { message: `Released ${member.name}.`, type: 'info' });
    EventBus.emit('state:changed', s);
    return true;
  }

  setDailyAdSpend(amount) {
    const s = GameState.get();
    if (!s.agency.registered && amount > 0) {
      EventBus.emit('toast', { message: 'Register your agency at City Hall to run ads!', type: 'warning' });
      return false;
    }
    s.agency.dailyAdSpend = amount;
    EventBus.emit('toast', {
      message: amount > 0 ? `Ad budget set to ${GameState.formatMoney(amount)}/day.` : 'Ad campaigns paused.',
      type: 'info'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  buyCityAsset(assetId) {
    const s = GameState.get();
    const asset = CITY_ASSETS.find((a) => a.id === assetId);
    if (!asset) return false;
    if (s.agency.ownedAssets.includes(assetId)) {
      EventBus.emit('toast', { message: 'Already owned!', type: 'info' });
      return false;
    }
    if (!GameState.spendCash(asset.cost, `Purchased ${asset.name}`)) {
      EventBus.emit('toast', { message: `Need ${GameState.formatMoney(asset.cost)}!`, type: 'warning' });
      return false;
    }

    s.agency.ownedAssets.push(assetId);
    if (assetId === 'asset_tower' && s.agency.officeTier < 3) {
      s.agency.officeTier = 3;
    }
    GameState.addXp(500);
    EventBus.emit('toast', {
      message: `Acquired ${asset.name}! +${GameState.formatMoney(asset.monthlyIncome)}/mo passive income.`,
      type: 'success'
    });
    EventBus.emit('state:changed', s);
    return true;
  }

  _processMonthlySettlement() {
    const s = GameState.get();
    const income = GameState.getMonthlyPassiveIncome(CITY_ASSETS);
    const expenses = GameState.getMonthlyExpenses();
    const net = income - expenses;

    s.cash += net;
    EventBus.emit('toast', {
      message: `Monthly Billing: Passive +${GameState.formatMoney(income)} | Expenses -${GameState.formatMoney(expenses)} | Net ${GameState.formatMoney(net)}`,
      type: net >= 0 ? 'success' : 'warning'
    });
    EventBus.emit('state:changed', s);
  }
}
