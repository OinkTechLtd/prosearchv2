// ============================================================
//  STATE MANAGER — ProPoisk Premium
// ============================================================

const STORE_KEY = 'pp_state';
const HISTORY_KEY = 'pp_history';
const REF_KEY = 'pp_refs';

const DEFAULT_STATE = {
  pinHash: null,
  hasConsent: false,
  profile: {
    name: 'Пользователь',
    oinkId: null,
    avatarData: null
  },
  incognito: false,
  premium: {
    active: false,
    expiresAt: null
  },
  stars: {
    balance: 0,
    lastDailyAt: null,
    lastPremiumAt: null
  },
  searchHistory: [],
  version: 2
};

// Simple hash for PIN (not crypto, just obfuscation)
function hashPin(pin) {
  let h = 5381;
  for (let i = 0; i < pin.length; i++) {
    h = ((h << 5) + h) + pin.charCodeAt(i);
    h = h & 0xffffffff;
  }
  return (h >>> 0).toString(16);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return Object.assign({}, DEFAULT_STATE);
    const saved = JSON.parse(raw);
    // deep merge defaults
    const state = Object.assign({}, DEFAULT_STATE, saved);
    state.profile = Object.assign({}, DEFAULT_STATE.profile, saved.profile || {});
    state.premium = Object.assign({}, DEFAULT_STATE.premium, saved.premium || {});
    state.stars = Object.assign({}, DEFAULT_STATE.stars, saved.stars || {});
    // Generate OINK ID if missing
    if (!state.profile.oinkId) {
      state.profile.oinkId = 'oink_' + Math.random().toString(36).slice(2, 10).toUpperCase();
    }
    return state;
  } catch (e) {
    console.error('State load error:', e);
    return Object.assign({}, DEFAULT_STATE);
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('State save error:', e);
  }
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch { return []; }
}

function saveHistory(history) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 200)));
  } catch {}
}

function addHistory(query) {
  if (!query || query.length < 2) return;
  let h = loadHistory();
  // Remove duplicates
  h = h.filter(e => e.q !== query);
  h.unshift({ q: query, t: Date.now() });
  saveHistory(h.slice(0, 200));
}

function loadRefs() {
  try {
    return JSON.parse(localStorage.getItem(REF_KEY) || '[]');
  } catch { return []; }
}

function saveRefs(refs) {
  try {
    localStorage.setItem(REF_KEY, JSON.stringify(refs));
  } catch {}
}

// MSK offset = UTC+3
function getMSKDate() {
  const now = new Date();
  const msk = new Date(now.getTime() + (3 * 60 - now.getTimezoneOffset()) * 60000);
  return msk.toISOString().slice(0, 10);
}

function checkDailyStars(state) {
  const today = getMSKDate();
  const changed = { stars: false, premiumBonus: false };

  // Daily 10 stars
  if (state.stars.lastDailyAt !== today) {
    state.stars.balance += 10;
    state.stars.lastDailyAt = today;
    changed.stars = true;
  }

  // Premium daily 50 stars
  if (isPremiumActive(state) && state.stars.lastPremiumAt !== today) {
    state.stars.balance += 50;
    state.stars.lastPremiumAt = today;
    changed.premiumBonus = true;
  }

  return changed;
}

function isPremiumActive(state) {
  if (!state.premium.active) return false;
  if (!state.premium.expiresAt) return false;
  return Date.now() < state.premium.expiresAt;
}

function activatePremium(state, days) {
  const now = Date.now();
  const current = (state.premium.active && state.premium.expiresAt > now)
    ? state.premium.expiresAt : now;
  state.premium.active = true;
  state.premium.expiresAt = current + days * 24 * 60 * 60 * 1000;
  return state;
}

function getPremiumDaysLeft(state) {
  if (!isPremiumActive(state)) return 0;
  return Math.ceil((state.premium.expiresAt - Date.now()) / (24 * 60 * 60 * 1000));
}

// Referral visited tracking
function hasVisitedRef(refId) {
  try {
    const visited = JSON.parse(localStorage.getItem('pp_visited_refs') || '[]');
    return visited.includes(refId);
  } catch { return false; }
}
function markRefVisited(refId) {
  try {
    const visited = JSON.parse(localStorage.getItem('pp_visited_refs') || '[]');
    if (!visited.includes(refId)) {
      visited.push(refId);
      localStorage.setItem('pp_visited_refs', JSON.stringify(visited));
    }
  } catch {}
}

export {
  hashPin, loadState, saveState,
  loadHistory, saveHistory, addHistory,
  loadRefs, saveRefs,
  checkDailyStars, isPremiumActive, activatePremium, getPremiumDaysLeft,
  getMSKDate, hasVisitedRef, markRefVisited
};
