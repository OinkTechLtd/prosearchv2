// ============================================================
//  MAIN APP — ProPoisk Premium
// ============================================================

import {
  hashPin, loadState, saveState,
  loadHistory, saveHistory, addHistory,
  loadRefs, saveRefs,
  checkDailyStars, isPremiumActive, activatePremium,
  getPremiumDaysLeft, hasVisitedRef, markRefVisited
} from './state.js';

import {
  fetchSuggestions, searchWeb, searchImages,
  searchVideos, getEmbedUrl
} from './search.js';

import { SERVICES, DOCS_CONTENT } from './config.js';

import {
  toast, popStars, openModal, closeModal,
  formatDate, fmtNum, debounce, sanitize,
  copyToClipboard, generateRefId, setupVoiceSearch
} from './ui.js';

// ──────────────────────────────────────────────────────────
//  STATE
// ──────────────────────────────────────────────────────────
let APP = loadState();
let currentQuery = '';
let currentTab = 'web';
let pinMode = 'enter'; // 'create' | 'enter' | 'confirm'
let pinBuffer = [];
let pinCreationFirst = '';

// ──────────────────────────────────────────────────────────
//  BOOT SEQUENCE
// ──────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  // Check referral link first
  const hash = window.location.hash;
  if (hash.startsWith('#/ref/')) {
    handleRefLanding(hash.slice(6));
    return;
  }

  // Check consent
  if (!APP.hasConsent) {
    showConsent();
    return;
  }

  // PIN check
  if (!APP.pinHash) {
    showPin('create');
  } else {
    showPin('enter');
  }
});

// ──────────────────────────────────────────────────────────
//  CONSENT
// ──────────────────────────────────────────────────────────
function showConsent() {
  const el = document.getElementById('consent-screen');
  if (el) el.style.display = 'flex';
}

window.__acceptConsent = function () {
  APP.hasConsent = true;
  saveState(APP);
  const el = document.getElementById('consent-screen');
  if (el) el.style.display = 'none';

  if (!APP.pinHash) {
    showPin('create');
  } else {
    showPin('enter');
  }
};

window.__declineConsent = function () {
  // Still allow use but mark minimal consent
  APP.hasConsent = true;
  saveState(APP);
  const el = document.getElementById('consent-screen');
  if (el) el.style.display = 'none';
  if (!APP.pinHash) showPin('create');
  else showPin('enter');
};

// ──────────────────────────────────────────────────────────
//  PIN SCREEN
// ──────────────────────────────────────────────────────────
function showPin(mode) {
  pinMode = mode;
  pinBuffer = [];
  pinCreationFirst = '';
  const screen = document.getElementById('pin-screen');
  screen.style.display = 'flex';

  const title = screen.querySelector('.pin-title');
  if (mode === 'create') {
    title.textContent = 'Создайте PIN-код (4 цифры)';
  } else if (mode === 'confirm') {
    title.textContent = 'Повторите PIN-код';
  } else {
    title.textContent = 'Введите PIN-код';
  }

  updatePinDots();
  clearPinError();
}

function hidePin() {
  const screen = document.getElementById('pin-screen');
  screen.style.display = 'none';
  initApp();
}

function updatePinDots() {
  const dots = document.querySelectorAll('.pin-dot');
  dots.forEach((dot, i) => {
    dot.classList.toggle('filled', i < pinBuffer.length);
  });
}

function clearPinError() {
  const err = document.querySelector('.pin-error');
  if (err) err.textContent = '';
}

function showPinError(msg) {
  const err = document.querySelector('.pin-error');
  if (err) {
    err.textContent = msg;
    // Shake animation
    const screen = document.getElementById('pin-screen');
    screen.style.animation = 'none';
    setTimeout(() => screen.style.animation = '', 10);
  }
}

window.__pinKey = function (val) {
  if (val === 'del') {
    pinBuffer.pop();
  } else if (pinBuffer.length < 4) {
    pinBuffer.push(val);
  }
  updatePinDots();
  clearPinError();

  if (pinBuffer.length === 4) {
    setTimeout(() => handlePinComplete(), 120);
  }
};

function handlePinComplete() {
  const pin = pinBuffer.join('');
  const hash = hashPin(pin);

  if (pinMode === 'create') {
    pinCreationFirst = hash;
    pinBuffer = [];
    updatePinDots();
    // Move to confirm step
    pinMode = 'confirm';
    const title = document.querySelector('.pin-title');
    if (title) title.textContent = 'Повторите PIN-код';

  } else if (pinMode === 'confirm') {
    if (hash === pinCreationFirst) {
      APP.pinHash = hash;
      saveState(APP);
      toast('PIN-код установлен', 'success');
      hidePin();
    } else {
      pinBuffer = [];
      pinCreationFirst = '';
      pinMode = 'create';
      updatePinDots();
      showPinError('PIN-коды не совпадают. Попробуйте снова.');
      const title = document.querySelector('.pin-title');
      if (title) title.textContent = 'Создайте PIN-код (4 цифры)';
    }

  } else { // enter
    if (hash === APP.pinHash) {
      hidePin();
    } else {
      pinBuffer = [];
      updatePinDots();
      showPinError('Неверный PIN-код');
    }
  }
}

window.__resetPin = function () {
  if (confirm('Сбросить PIN и все данные приложения?')) {
    localStorage.clear();
    location.reload();
  }
};

// ──────────────────────────────────────────────────────────
//  APP INIT
// ──────────────────────────────────────────────────────────
function initApp() {
  // Daily stars check
  const changed = checkDailyStars(APP);
  saveState(APP);
  if (changed.stars || changed.premiumBonus) {
    setTimeout(() => {
      let msg = '';
      if (changed.stars) msg += '+10 Oink Stars за вход! ';
      if (changed.premiumBonus) msg += '+50 Oink Stars за Premium! ';
      if (msg) {
        toast(msg.trim(), 'premium', 4000);
        popStars(changed.premiumBonus ? 60 : 10);
      }
    }, 1000);
  }

  buildHeader();
  buildServices();
  buildWidgets();
  renderProfileBadge();
  setupHomeSearch();
  setupHeaderSearch();
  showPage('home');
}

// ──────────────────────────────────────────────────────────
//  PAGES
// ──────────────────────────────────────────────────────────
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById(`${name}-page`);
  if (page) page.classList.add('active');

  const hdrSearch = document.getElementById('header-search-wrap');
  if (hdrSearch) hdrSearch.style.display = name === 'home' ? 'none' : '';
}

// ──────────────────────────────────────────────────────────
//  HEADER
// ──────────────────────────────────────────────────────────
function buildHeader() {
  const logoEl = document.getElementById('header-logo');
  if (logoEl) logoEl.addEventListener('click', () => {
    showPage('home');
    currentQuery = '';
  });

  // Premium pill
  const pill = document.getElementById('premium-pill');
  if (pill) {
    renderPremiumPill();
    pill.addEventListener('click', () => openModal('premium-modal-overlay'));
  }

  // Incognito button
  const incogBtn = document.getElementById('incog-btn');
  if (incogBtn) incogBtn.addEventListener('click', toggleIncognito);

  // Profile button
  const profBtn = document.getElementById('profile-btn');
  if (profBtn) profBtn.addEventListener('click', () => {
    buildProfileModal();
    openModal('profile-modal-overlay');
  });

  // Referral button
  const refBtn = document.getElementById('ref-btn');
  if (refBtn) refBtn.addEventListener('click', () => {
    buildRefModal();
    openModal('ref-modal-overlay');
  });

  // Docs button
  const docsBtn = document.getElementById('docs-btn');
  if (docsBtn) docsBtn.addEventListener('click', () => {
    openModal('docs-modal-overlay');
    showDocsTab('docs');
  });
}

function renderPremiumPill() {
  const pill = document.getElementById('premium-pill');
  if (!pill) return;
  const active = isPremiumActive(APP);
  if (active) {
    const days = getPremiumDaysLeft(APP);
    pill.innerHTML = `<span class="star">★</span><span>Premium · ${days}д</span>`;
    pill.style.background = 'linear-gradient(135deg, #ffe082, #d4960e)';
  } else {
    pill.innerHTML = `<span class="star">★</span><span>One Premium</span>`;
    pill.style.background = 'linear-gradient(135deg, #ffe082, #d4960e)';
  }
}

function renderProfileBadge() {
  const wrap = document.getElementById('avatar-wrap');
  if (!wrap) return;
  if (APP.profile.avatarData) {
    wrap.innerHTML = `<img src="${APP.profile.avatarData}" alt="avatar">`;
  } else {
    const initial = (APP.profile.name || 'П')[0].toUpperCase();
    wrap.innerHTML = `<div class="avatar-initial">${initial}</div>`;
  }
}

// ──────────────────────────────────────────────────────────
//  INCOGNITO
// ──────────────────────────────────────────────────────────
function toggleIncognito() {
  if (!APP.incognito) {
    // Entering incognito — require PIN
    showPinWithCallback('Введите PIN для входа в инкогнито', () => {
      APP.incognito = true;
      saveState(APP);
      updateIncognitoUI();
      toast('Режим инкогнито включён', 'info');
    });
  } else {
    exitIncognito();
  }
}

function exitIncognito() {
  showPinWithCallback('Введите PIN для выхода из инкогнито', () => {
    APP.incognito = false;
    saveState(APP);
    updateIncognitoUI();
    toast('Режим инкогнито выключен', 'info');
  });
}

let pinCallback = null;
function showPinWithCallback(titleText, cb) {
  pinCallback = cb;
  pinBuffer = [];
  const screen = document.getElementById('pin-screen');
  screen.style.display = 'flex';
  const title = screen.querySelector('.pin-title');
  if (title) title.textContent = titleText;
  pinMode = 'callback';
  updatePinDots();
  clearPinError();
}

// Override pin complete for callback mode
const origHandleComplete = handlePinComplete;
function handlePinComplete() {
  if (pinMode === 'callback') {
    const pin = pinBuffer.join('');
    const hash = hashPin(pin);
    if (hash === APP.pinHash) {
      document.getElementById('pin-screen').style.display = 'none';
      pinBuffer = [];
      if (pinCallback) { pinCallback(); pinCallback = null; }
    } else {
      pinBuffer = [];
      updatePinDots();
      showPinError('Неверный PIN-код');
    }
    return;
  }
  origHandleComplete.apply(this, arguments);
}
// Re-assign
window.__pinKey = function (val) {
  if (val === 'del') {
    pinBuffer.pop();
  } else if (pinBuffer.length < 4) {
    pinBuffer.push(val);
  }
  updatePinDots();
  clearPinError();
  if (pinBuffer.length === 4) {
    setTimeout(handlePinComplete, 120);
  }
};

function updateIncognitoUI() {
  const bar = document.getElementById('incognito-bar');
  const btn = document.getElementById('incog-btn');
  if (bar) bar.classList.toggle('visible', APP.incognito);
  if (btn) btn.classList.toggle('incog-active', APP.incognito);
}

// ──────────────────────────────────────────────────────────
//  SERVICES GRID
// ──────────────────────────────────────────────────────────
function buildServices() {
  const grid = document.getElementById('services-grid');
  if (!grid) return;
  grid.innerHTML = SERVICES.map(s => `
    <div class="svc-card ${s.premium ? 'premium-svc' : ''}" data-svc-id="${s.id}" title="${s.name}">
      ${s.premium ? '<span class="svc-star">★</span>' : ''}
      <div class="svc-icon" style="background:${s.bg}">${s.icon}</div>
      <div class="svc-name">${s.name}</div>
    </div>
  `).join('');

  grid.querySelectorAll('.svc-card').forEach(card => {
    const id = card.dataset.svcId;
    const svc = SERVICES.find(s => s.id === id);
    if (!svc) return;
    card.addEventListener('click', () => openService(svc));
  });
}

function openService(svc) {
  const modal = document.getElementById('svc-modal-overlay');
  const iframe = document.getElementById('svc-iframe');
  const title = document.getElementById('svc-modal-title');
  const blurWall = document.getElementById('svc-blur-wall');

  if (title) title.textContent = svc.name;

  const hasPremium = isPremiumActive(APP);
  const needsPremium = svc.premium && !hasPremium;

  if (blurWall) blurWall.style.display = needsPremium ? 'flex' : 'none';

  if (!needsPremium && iframe) {
    iframe.src = svc.url;
  } else if (iframe) {
    iframe.src = 'about:blank';
  }

  openModal('svc-modal-overlay');
}

// Double-click protected premium
window.__svcBlurClick = function () {
  toast('Сервис защищён. Оформите One Premium.', 'error');
  setTimeout(() => openModal('premium-modal-overlay'), 500);
};

// ──────────────────────────────────────────────────────────
//  WIDGETS
// ──────────────────────────────────────────────────────────
function buildWidgets() {
  // Simple Moscow time clock
  const timeEl = document.getElementById('widget-time');
  if (timeEl) {
    const updateClock = () => {
      const now = new Date();
      const msk = new Date(now.getTime() + (3 * 60 - now.getTimezoneOffset()) * 60000);
      timeEl.textContent = msk.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    updateClock();
    setInterval(updateClock, 1000);
  }

  // Stars widget
  const starsEl = document.getElementById('widget-stars');
  if (starsEl) starsEl.textContent = fmtNum(APP.stars.balance);

  // Premium widget
  const premEl = document.getElementById('widget-premium');
  if (premEl) {
    premEl.textContent = isPremiumActive(APP) ? `${getPremiumDaysLeft(APP)} дн.` : 'Нет';
  }
}

// ──────────────────────────────────────────────────────────
//  SEARCH — HOME
// ──────────────────────────────────────────────────────────
function setupHomeSearch() {
  const input = document.getElementById('home-search-input');
  const btn = document.getElementById('home-search-btn');
  const micBtn = document.getElementById('home-mic-btn');
  const sugBox = document.getElementById('home-suggestions');

  if (!input) return;

  setupVoiceSearch(input, micBtn);

  const suggest = debounce(async (q) => {
    if (!q || q.length < 2) {
      sugBox.classList.remove('open');
      return;
    }
    const suggs = await fetchSuggestions(q);
    if (!suggs.length) { sugBox.classList.remove('open'); return; }
    sugBox.innerHTML = suggs.map(s => `
      <div class="sugg-item" data-q="${sanitize(s)}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <span class="sugg-text">${sanitize(s)}</span>
        <span class="sugg-fill">↗</span>
      </div>
    `).join('');
    sugBox.classList.add('open');

    sugBox.querySelectorAll('.sugg-item').forEach(item => {
      item.addEventListener('click', () => {
        input.value = item.dataset.q;
        sugBox.classList.remove('open');
        doSearch(item.dataset.q);
      });
    });
  }, 280);

  input.addEventListener('input', () => suggest(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { sugBox.classList.remove('open'); doSearch(input.value); }
  });
  btn.addEventListener('click', () => doSearch(input.value));

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#home-search-wrap')) sugBox.classList.remove('open');
  });
}

// ──────────────────────────────────────────────────────────
//  SEARCH — HEADER
// ──────────────────────────────────────────────────────────
function setupHeaderSearch() {
  const input = document.getElementById('header-search-input');
  const btn = document.getElementById('header-search-btn');
  const micBtn = document.getElementById('header-mic-btn');
  const sugBox = document.getElementById('header-suggestions');

  if (!input) return;
  setupVoiceSearch(input, micBtn);

  const suggest = debounce(async (q) => {
    if (!q || q.length < 2) { sugBox.classList.remove('open'); return; }
    const suggs = await fetchSuggestions(q);
    if (!suggs.length) { sugBox.classList.remove('open'); return; }
    sugBox.innerHTML = suggs.map(s => `
      <div class="sugg-item" data-q="${sanitize(s)}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <span class="sugg-text">${sanitize(s)}</span>
      </div>
    `).join('');
    sugBox.classList.add('open');
    sugBox.querySelectorAll('.sugg-item').forEach(item => {
      item.addEventListener('click', () => {
        input.value = item.dataset.q;
        sugBox.classList.remove('open');
        doSearch(item.dataset.q);
      });
    });
  }, 280);

  input.addEventListener('input', () => suggest(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { sugBox.classList.remove('open'); doSearch(input.value); }
  });
  btn.addEventListener('click', () => doSearch(input.value));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#header-search-wrap')) sugBox.classList.remove('open');
  });
}

// ──────────────────────────────────────────────────────────
//  PERFORM SEARCH
// ──────────────────────────────────────────────────────────
async function doSearch(query) {
  query = (query || '').trim();
  if (!query) return;

  currentQuery = query;

  // Sync header/home inputs
  const hi = document.getElementById('header-search-input');
  const hmi = document.getElementById('home-search-input');
  if (hi) hi.value = query;
  if (hmi) hmi.value = query;

  // Save history if not incognito
  if (!APP.incognito) {
    addHistory(query);
  }

  showPage('results');
  switchTab(currentTab, true);
}

async function switchTab(tab, force = false) {
  if (tab === currentTab && !force) return;
  currentTab = tab;

  // Update tab UI
  document.querySelectorAll('.nav-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });

  const container = document.getElementById('results-content');
  if (!container) return;

  container.innerHTML = `<div class="results-loading"><div class="spinner"></div><span>Поиск "${sanitize(currentQuery)}"…</span></div>`;

  try {
    if (tab === 'web') {
      const { results, total } = await searchWeb(currentQuery);
      renderWebResults(results, total);
    } else if (tab === 'images') {
      const imgs = await searchImages(currentQuery);
      renderImageResults(imgs);
    } else if (tab === 'videos') {
      const vids = await searchVideos(currentQuery);
      renderVideoResults(vids);
    }
  } catch (e) {
    container.innerHTML = `<div class="no-results"><h3>Ошибка поиска</h3><p>${e.message}</p></div>`;
  }
}

function renderWebResults(results, total) {
  const c = document.getElementById('results-content');
  const meta = document.getElementById('results-meta');
  if (meta) meta.textContent = `Найдено результатов: ${total}`;

  if (!results.length) {
    c.innerHTML = `<div class="no-results"><h3>Ничего не найдено</h3><p>Попробуйте изменить запрос.</p></div>`;
    return;
  }

  c.innerHTML = results.map(r => `
    <div class="result-card" onclick="window.open('${r.url}','_blank')">
      <div class="result-source">
        <div class="result-favicon"></div>
        ${sanitize(r.source || '')}
      </div>
      <div class="result-title">${sanitize(r.title || '')}</div>
      <div class="result-snippet">${sanitize(r.snippet || '').replace(new RegExp(sanitize(currentQuery), 'gi'), m => `<em>${m}</em>`)}</div>
    </div>
  `).join('');
}

function renderImageResults(images) {
  const c = document.getElementById('results-content');
  if (!images.length) {
    c.innerHTML = `<div class="no-results"><h3>Изображения не найдены</h3></div>`;
    return;
  }
  c.innerHTML = `<div class="img-results-grid">${images.map(img => `
    <div class="img-result-item" onclick="window.__viewImage('${img.url.replace(/'/g,'\\\'')}')" title="${sanitize(img.title || '')}">
      <img src="${img.url}" alt="${sanitize(img.title || '')}" loading="lazy" onerror="this.parentElement.style.display='none'">
    </div>
  `).join('')}</div>`;
}

function renderVideoResults(videos) {
  const c = document.getElementById('results-content');
  if (!videos.length) {
    c.innerHTML = `<div class="no-results"><h3>Видео не найдено</h3></div>`;
    return;
  }
  c.innerHTML = `<div class="vid-results-grid">${videos.map(v => `
    <div class="vid-card" onclick="window.__playVideo('${v.platform}','${v.embedId}','${sanitize(v.title)}')">
      <div class="vid-thumb">
        <img src="${v.thumb}" alt="" loading="lazy" onerror="this.style.display='none'">
        <div class="vid-play-overlay"><div class="vid-play-circle">▶</div></div>
      </div>
      <div class="vid-info">
        <div class="vid-title">${sanitize(v.title)}</div>
        <div class="vid-source">📺 ${sanitize(v.source)}</div>
      </div>
    </div>
  `).join('')}</div>`;
}

// ──────────────────────────────────────────────────────────
//  VIDEO PLAYER
// ──────────────────────────────────────────────────────────
window.__playVideo = function (platform, embedId, title) {
  const embedUrl = getEmbedUrl(platform, embedId);
  const container = document.getElementById('vid-embed-wrap');
  const titleEl = document.getElementById('vid-modal-title');
  if (titleEl) titleEl.textContent = title || 'Видео';
  if (container) container.innerHTML = `<iframe src="${embedUrl}" allowfullscreen allow="autoplay; encrypted-media"></iframe>`;
  openModal('vid-modal-overlay');
};

// Image viewer
window.__viewImage = function (url) {
  const img = document.getElementById('img-viewer-img');
  if (img) img.src = url;
  openModal('img-viewer-overlay');
};

// ──────────────────────────────────────────────────────────
//  PROFILE MODAL
// ──────────────────────────────────────────────────────────
function buildProfileModal() {
  const hasPremium = isPremiumActive(APP);
  const daysLeft = getPremiumDaysLeft(APP);
  const history = loadHistory().slice(0, 15);

  // Hero
  const heroEl = document.getElementById('profile-hero');
  if (heroEl) {
    const avaHtml = APP.profile.avatarData
      ? `<img src="${APP.profile.avatarData}" alt="avatar">`
      : `<div class="profile-ava-initial">${(APP.profile.name || 'П')[0].toUpperCase()}</div>`;

    heroEl.innerHTML = `
      <div class="profile-ava-wrap" id="profile-ava-btn">
        ${avaHtml}
        <div class="ava-edit-overlay">📷</div>
      </div>
      <div class="profile-meta">
        <div class="profile-name">${sanitize(APP.profile.name || 'Пользователь')}</div>
        <div class="profile-oink">OINK ID: ${APP.profile.oinkId || '—'}</div>
        <div class="profile-status">
          ${hasPremium ? `<span class="badge-premium">★ One Premium · ${daysLeft}д</span>` : ''}
          ${APP.incognito ? '<span class="badge-incog">🕵️ Инкогнито</span>' : ''}
        </div>
      </div>
    `;
    document.getElementById('profile-ava-btn')?.addEventListener('click', uploadAvatar);
  }

  // Stats
  document.getElementById('pstat-searches').textContent = fmtNum(loadHistory().length);
  document.getElementById('pstat-stars').textContent = fmtNum(APP.stars.balance);
  document.getElementById('pstat-days').textContent = hasPremium ? daysLeft : 0;

  // Stars panel
  document.getElementById('stars-balance-big').textContent = fmtNum(APP.stars.balance);

  // History
  const histEl = document.getElementById('search-history-list');
  if (histEl) {
    if (!history.length) {
      histEl.innerHTML = '<div style="color:var(--text2);font-size:13px;padding:8px 0">История пуста</div>';
    } else {
      histEl.innerHTML = history.map((h, i) => `
        <div class="history-entry" data-idx="${i}">
          <span class="history-entry-icon">🔍</span>
          <span class="history-entry-q">${sanitize(h.q)}</span>
          <span class="history-entry-t">${formatDate(h.t)}</span>
          <button class="history-del-btn" data-idx="${i}" onclick="window.__delHistory(${i},event)">✕</button>
        </div>
      `).join('');

      histEl.querySelectorAll('.history-entry').forEach(entry => {
        entry.addEventListener('click', (e) => {
          if (e.target.classList.contains('history-del-btn')) return;
          const h = loadHistory()[entry.dataset.idx];
          if (h) {
            closeModal('profile-modal-overlay');
            doSearch(h.q);
          }
        });
      });
    }
  }
}

window.__delHistory = function (idx, e) {
  e.stopPropagation();
  const h = loadHistory();
  h.splice(idx, 1);
  saveHistory(h);
  buildProfileModal();
};

window.__clearHistory = function () {
  if (confirm('Очистить всю историю поиска?')) {
    saveHistory([]);
    buildProfileModal();
    toast('История очищена', 'success');
  }
};

function uploadAvatar() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      APP.profile.avatarData = ev.target.result;
      saveState(APP);
      renderProfileBadge();
      buildProfileModal();
      toast('Аватар обновлён', 'success');
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

window.__openEditName = function () {
  const name = prompt('Введите имя:', APP.profile.name || '');
  if (name !== null && name.trim()) {
    APP.profile.name = name.trim().slice(0, 40);
    saveState(APP);
    renderProfileBadge();
    buildProfileModal();
    toast('Имя обновлено', 'success');
  }
};

window.__changePin = function () {
  closeModal('profile-modal-overlay');
  showPinWithCallback('Введите текущий PIN', () => {
    // Create new pin
    APP.pinHash = null;
    saveState(APP);
    pinBuffer = [];
    pinCreationFirst = '';
    pinMode = 'create';
    const screen = document.getElementById('pin-screen');
    screen.style.display = 'flex';
    const title = screen.querySelector('.pin-title');
    if (title) title.textContent = 'Введите новый PIN-код';
    updatePinDots();
    clearPinError();
  });
};

window.__redeemStars = function () {
  if (APP.stars.balance < 15000) {
    toast(`Недостаточно Oink Stars. Нужно 15 000, у вас ${fmtNum(APP.stars.balance)}`, 'error');
    return;
  }
  if (confirm('Потратить 15 000 Oink Stars на 30 дней One Premium?')) {
    APP.stars.balance -= 15000;
    APP = activatePremium(APP, 30);
    saveState(APP);
    renderPremiumPill();
    buildProfileModal();
    toast('🎉 One Premium активирован на 30 дней!', 'premium', 5000);
  }
};

// ──────────────────────────────────────────────────────────
//  PREMIUM MODAL
// ──────────────────────────────────────────────────────────
window.__buyPremium = function () {
  // Simulate purchase (no real payment)
  toast('Платёжная система будет доступна в следующем обновлении 😊', 'info', 4000);
};

window.__usePremiumStars = function () {
  closeModal('premium-modal-overlay');
  buildProfileModal();
  openModal('profile-modal-overlay');
  setTimeout(() => {
    document.getElementById('stars-balance-big')?.scrollIntoView({ behavior: 'smooth' });
  }, 300);
};

// ──────────────────────────────────────────────────────────
//  REFERRAL MODAL
// ──────────────────────────────────────────────────────────
function buildRefModal() {
  renderRefList();
}

function renderRefList() {
  const refs = loadRefs();
  const listEl = document.getElementById('my-refs-list');
  if (!listEl) return;

  if (!refs.length) {
    listEl.innerHTML = '<div style="color:var(--text2);font-size:14px;text-align:center;padding:24px 0">Нет созданных проектов</div>';
    return;
  }

  listEl.innerHTML = refs.map((r, i) => `
    <div class="ref-project-card">
      <img class="ref-proj-img" src="${r.imageUrl || 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'60\' height=\'60\'%3E%3Crect width=\'60\' height=\'60\' fill=\'%23eee\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dominant-baseline=\'middle\' font-size=\'24\'%3E📦%3C/text%3E%3C/svg%3E'}" alt="" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'60\' height=\'60\'%3E%3Crect width=\'60\' height=\'60\' fill=\'%23eee\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dominant-baseline=\'middle\' font-size=\'24\'%3E📦%3C/text%3E%3C/svg%3E'">
      <div class="ref-proj-body">
        <div class="ref-proj-name">${sanitize(r.name)}</div>
        <div class="ref-proj-desc">${sanitize(r.description || '')}</div>
        <div class="ref-proj-stats">Переходов: ${r.visits || 0} · +${(r.visits || 0) * 500} Stars</div>
        <div class="ref-proj-actions">
          <button class="ref-proj-btn btn-copy-ref" onclick="window.__copyRef('${r.id}')">Копировать ссылку</button>
          <button class="ref-proj-btn btn-del-ref" onclick="window.__delRef(${i})">Удалить</button>
        </div>
      </div>
    </div>
  `).join('');
}

window.__createRef = function () {
  const name = document.getElementById('ref-name')?.value?.trim();
  const imageUrl = document.getElementById('ref-image')?.value?.trim();
  const description = document.getElementById('ref-desc')?.value?.trim();

  if (!name) { toast('Введите название проекта', 'error'); return; }

  const refs = loadRefs();
  const id = generateRefId();
  refs.push({ id, name, imageUrl, description, visits: 0, createdAt: Date.now() });
  saveRefs(refs);

  const link = `${location.origin}${location.pathname}#/ref/${id}`;
  const resultEl = document.getElementById('ref-link-result');
  const linkEl = document.getElementById('generated-ref-link');
  if (linkEl) linkEl.textContent = link;
  if (resultEl) resultEl.classList.add('show');

  renderRefList();
  document.getElementById('ref-tab-list')?.click();
  toast('Реферальная ссылка создана!', 'success');
};

window.__copyRef = function (id) {
  const link = `${location.origin}${location.pathname}#/ref/${id}`;
  copyToClipboard(link);
};

window.__copyGeneratedLink = function () {
  const link = document.getElementById('generated-ref-link')?.textContent;
  if (link) copyToClipboard(link);
};

window.__delRef = function (idx) {
  if (!confirm('Удалить этот проект?')) return;
  const refs = loadRefs();
  refs.splice(idx, 1);
  saveRefs(refs);
  renderRefList();
  toast('Проект удалён', 'info');
};

// ──────────────────────────────────────────────────────────
//  REFERRAL LANDING
// ──────────────────────────────────────────────────────────
function handleRefLanding(refId) {
  const refs = loadRefs();
  const ref = refs.find(r => r.id === refId);

  const landing = document.getElementById('ref-landing');
  if (!landing) return;

  const alreadyVisited = hasVisitedRef(refId);

  // Find creator name from refs, or use generic
  const projectName = ref ? ref.name : 'Проект';
  const projectImg = ref?.imageUrl || '';
  const projectDesc = ref?.description || 'Перейдите по ссылке и получите бонус!';

  landing.innerHTML = `
    <div class="ref-landing-card">
      <div class="ref-landing-logos">
        ${projectImg ? `<img src="${sanitize(projectImg)}" alt="" onerror="this.style.display='none'">` : '<div class="ref-logo-pp" style="background:#eee;font-size:2rem">📦</div>'}
        <span class="ref-landing-x">×</span>
        <div class="ref-logo-pp">PP</div>
      </div>
      <h2 class="ref-landing-title">${sanitize(projectName)} <span>× ProPoisk</span></h2>
      <p class="ref-landing-desc">${sanitize(projectDesc)}</p>
      <div class="ref-premium-offer">
        <h3>🎁 Специальное предложение</h3>
        <p>${alreadyVisited ? 'Вы уже использовали это предложение' : 'Получите One Premium на 14 дней бесплатно!'}</p>
      </div>
      ${!alreadyVisited ? `<button class="ref-accept-btn" onclick="window.__acceptRefOffer('${sanitize(refId)}')">Получить Premium на 14 дней</button>` : `<button class="ref-accept-btn" style="background:#ccc;color:#888;cursor:default">Уже использовано</button>`}
      <p class="ref-already">или <span style="cursor:pointer;color:var(--accent)" onclick="window.__skipRefLanding()">перейти на главную →</span></p>
    </div>
  `;

  landing.style.display = 'flex';

  // Count visit
  if (ref && !alreadyVisited) {
    ref.visits = (ref.visits || 0) + 1;
    saveRefs(refs);
  }
}

window.__acceptRefOffer = function (refId) {
  if (hasVisitedRef(refId)) {
    toast('Вы уже использовали это предложение', 'error');
    return;
  }
  markRefVisited(refId);
  APP = activatePremium(APP, 14);
  saveState(APP);

  // Bonus stars for referrer (local simulation)
  APP.stars.balance += 500;
  saveState(APP);

  toast('🎉 One Premium на 14 дней активирован!', 'premium', 5000);
  window.__skipRefLanding();
};

window.__skipRefLanding = function () {
  const landing = document.getElementById('ref-landing');
  if (landing) landing.style.display = 'none';
  window.location.hash = '';

  if (!APP.hasConsent) { showConsent(); return; }
  if (!APP.pinHash) showPin('create');
  else showPin('enter');
};

// ──────────────────────────────────────────────────────────
//  DOCS MODAL
// ──────────────────────────────────────────────────────────
function showDocsTab(tab) {
  document.querySelectorAll('.docs-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  const content = document.getElementById('docs-content-body');
  if (content) content.innerHTML = DOCS_CONTENT[tab] || '';
}

window.__showDocsTab = showDocsTab;

// ──────────────────────────────────────────────────────────
//  CLOSE HANDLERS
// ──────────────────────────────────────────────────────────
window.__closeModal = closeModal;

// Ref modal tabs
window.__switchRefTab = function (tab) {
  document.querySelectorAll('.ref-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.ref-tab-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === tab));
};

// ──────────────────────────────────────────────────────────
//  EXPORT for HTML inline access
// ──────────────────────────────────────────────────────────
window.__doSearch = doSearch;
window.__switchTab = switchTab;
window.__openModal = openModal;
window.__closeAllModals = closeAllModals;
window.__fmtNum = fmtNum;

// Profile avatar button
const profAvaBtn = document.getElementById('avatar-wrap');
if (profAvaBtn) {
  profAvaBtn.addEventListener('click', () => {
    buildProfileModal();
    openModal('profile-modal-overlay');
  });
}
