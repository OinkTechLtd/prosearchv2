// ============================================================
//  UI UTILITIES — ProPoisk Premium
// ============================================================

// Toast notifications
const toastContainer = (() => {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  return container;
})();

function toast(message, type = 'info', duration = 3000) {
  const icons = { success: '✅', error: '❌', info: 'ℹ️', premium: '⭐' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'slideUp 0.3s ease reverse';
    setTimeout(() => el.remove(), 300);
  }, duration);
}

// Star pop animation
function popStars(amount, x, y) {
  const el = document.createElement('div');
  el.className = 'star-popup';
  el.textContent = `+${amount} ⭐`;
  el.style.left = (x || window.innerWidth / 2) + 'px';
  el.style.top = (y || window.innerHeight / 2) + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

// Modal management
const modalStack = [];

function openModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.style.display = 'flex';
  overlay.classList.remove('closing');
  document.body.style.overflow = 'hidden';
  modalStack.push(id);
}

function closeModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.classList.add('closing');
  setTimeout(() => {
    overlay.style.display = 'none';
    overlay.classList.remove('closing');
    const i = modalStack.indexOf(id);
    if (i !== -1) modalStack.splice(i, 1);
    if (modalStack.length === 0) document.body.style.overflow = '';
  }, 200);
}

function closeAllModals() {
  [...modalStack].forEach(id => closeModal(id));
}

// Close on overlay click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    const id = e.target.id;
    if (id) closeModal(id);
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalStack.length > 0) {
    closeModal(modalStack[modalStack.length - 1]);
  }
});

// Format date
function formatDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff < 60) return 'только что';
  if (diff < 3600) return Math.floor(diff / 60) + ' мин. назад';
  if (diff < 86400) return Math.floor(diff / 3600) + ' ч. назад';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

// Format number
function fmtNum(n) {
  return Number(n).toLocaleString('ru-RU');
}

// Debounce
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// Sanitize HTML
function sanitize(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Copy to clipboard
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Скопировано в буфер обмена', 'success');
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('Скопировано', 'success');
    return true;
  }
}

// Generate ref ID
function generateRefId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// Check if URL is valid
function isValidUrl(url) {
  try { new URL(url); return true; } catch { return false; }
}

// Voice search setup
function setupVoiceSearch(inputEl, btnEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    btnEl.style.display = 'none';
    return null;
  }
  const sr = new SR();
  sr.lang = 'ru-RU';
  sr.continuous = false;
  sr.interimResults = false;

  sr.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    inputEl.value = transcript;
    inputEl.dispatchEvent(new Event('input'));
    btnEl.classList.remove('active', 'mic-active');
  };
  sr.onend = () => btnEl.classList.remove('active', 'mic-active');
  sr.onerror = () => btnEl.classList.remove('active', 'mic-active');

  btnEl.addEventListener('click', () => {
    if (btnEl.classList.contains('active')) {
      sr.abort();
      btnEl.classList.remove('active', 'mic-active');
    } else {
      sr.start();
      btnEl.classList.add('active', 'mic-active');
    }
  });
  return sr;
}

export {
  toast, popStars,
  openModal, closeModal, closeAllModals,
  formatDate, fmtNum, debounce, sanitize,
  copyToClipboard, generateRefId, isValidUrl,
  setupVoiceSearch
};
