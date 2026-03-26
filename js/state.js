/* ============================================================
   state.js — Shared state, persistence, server sync, utilities
   Used by every page in the app.
   ============================================================ */

/* ===== CONSTANTS ===== */
const STORAGE_KEY = 'budget-tracker-transactions';
const API_BASE    = '/api/transactions';

const CATEGORIES = {
  Food:          '🍔',
  Transport:     '🚗',
  Housing:       '🏠',
  Health:        '💊',
  Entertainment: '🎬',
  Education:     '📚',
  Shopping:      '🛍',
  Income:        '💰',
  Other:         '📦'
};

/* ===== HELPERS ===== */

/** Escape a string for safe insertion into HTML. */
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

/** Return today's date as YYYY-MM-DD (local time). */
function todayISO() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

/* ===== PERSISTENCE ===== */

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (e) { /* fall through */ }
  }
  return { transactions: [] };
}

/* ===== CALCULATIONS ===== */

function getStats(transactions) {
  const expenses    = transactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const incomeTotal = transactions
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  return { expenses, income: incomeTotal, balance: incomeTotal - expenses };
}

/* ===== FORMATTING ===== */

function fmt(n) {
  return '$' + Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/* ===== INLINE VALIDATION HELPERS ===== */

/** Clear the error state for a form field. */
function clearFieldError(fieldId) {
  const el  = document.getElementById(fieldId);
  const err = document.getElementById(fieldId + '-error');
  if (el)  el.classList.remove('input-invalid');
  if (err) err.textContent = '';
}

/** Mark a field invalid and show an inline error message. */
function showFieldError(fieldId, message) {
  const el  = document.getElementById(fieldId);
  const err = document.getElementById(fieldId + '-error');
  if (el)  el.classList.add('input-invalid');
  if (err) err.textContent = message;
}

/* ===== SHARED RENDERING ===== */

function buildTxItem(tx) {
  const icon     = CATEGORIES[tx.category] || '📦';
  const isIncome = tx.type === 'income';
  const bgColor  = isIncome
    ? 'rgba(74,240,200,0.1)'
    : 'rgba(240,74,122,0.1)';

  return `
    <div class="tx-item" id="tx-${escapeHtml(tx.id)}">
      <div class="tx-icon" style="background:${bgColor}">${icon}</div>

      <div class="tx-info">
        <div class="tx-name">${escapeHtml(tx.description)}</div>
        <div class="tx-meta">
          <span>${escapeHtml(tx.date)}</span>
          <span class="tx-category">${escapeHtml(tx.category)}</span>
        </div>
      </div>

      <div class="tx-amount ${escapeHtml(tx.type)}">
        ${isIncome ? '+' : '-'}${fmt(tx.amount)}
      </div>

      <div class="tx-actions">
        <button class="tx-action-btn"        onclick="openModal('${escapeHtml(tx.id)}')"       title="Edit">✏</button>
        <button class="tx-action-btn delete" onclick="openDeleteModal('${escapeHtml(tx.id)}')" title="Delete">✕</button>
      </div>
    </div>`;
}

function updateSidebarBalance() {
  const { transactions } = loadState();
  const { balance }      = getStats(transactions);
  const el               = document.getElementById('sidebar-balance');
  if (!el) return;
  el.textContent = (balance < 0 ? '-' : '') + fmt(balance);
  el.className   = 'amount ' + (balance >= 0 ? 'positive' : 'negative');
}

/* ===== SYNC STATUS UI ===== */

function updateSyncUI(mode, message) {
  const pill = document.getElementById('sync-pill');
  const copy = document.getElementById('sync-copy');
  if (!pill || !copy) return;

  pill.className = `sync-pill sync-${mode}`;
  pill.textContent =
    mode === 'live'  ? '● Server Sync'   :
    mode === 'local' ? '● Browser Cache' : '◌ Loading';
  copy.textContent = message;
}

/* ===== SERVER SYNC ===== */

/**
 * On page load: fetch all transactions from the server, merge with
 * any local-only items, persist the result, and re-render.
 */
async function syncWithServer() {
  const state   = loadState();
  const localTxs = state.transactions;

  updateSyncUI('loading', localTxs.length
    ? 'Checking server for updates…'
    : 'Loading saved transactions…');

  try {
    const res = await fetch(API_BASE);
    if (!res.ok) throw new Error('Server error');

    const serverTxs = await res.json();
    const serverIds = new Set(serverTxs.map(t => t.id));

    /* prefer local version for any id that exists in both stores
       so edits saved to localStorage are never overwritten by stale server data */
    const localById = new Map(localTxs.map(t => [String(t.id), t]));
    const localOnly = localTxs.filter(t => String(t.id).startsWith('local-'));
    const merged    = [
      ...serverTxs.map(t => localById.get(String(t.id)) || t),
      ...localOnly.filter(t => !serverIds.has(t.id))
    ].sort((a, b) => b.date.localeCompare(a.date));

    saveState({ transactions: merged });
    updateSidebarBalance();

    const pendingCount = localOnly.length;
    updateSyncUI('live', pendingCount
      ? `Synced. ${pendingCount} local item${pendingCount > 1 ? 's' : ''} pending upload.`
      : merged.length
        ? 'Server synced and ready.'
        : 'Ready — add your first transaction.');

    if (typeof renderPage === 'function') renderPage();

  } catch (err) {
    updateSyncUI('local', localTxs.length
      ? 'Server unavailable — showing local data.'
      : 'Server unavailable — entries will be saved locally.');
  }
}

/**
 * After saving to localStorage, push the transaction to the server.
 * On success, replaces the local-prefixed id with the server uuid.
 */
async function saveToServer(tx) {
  try {
    const res = await fetch(API_BASE, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        amount:      tx.amount,
        category:    tx.category,
        date:        tx.date,
        description: tx.description,
        type:        tx.type
      })
    });

    if (!res.ok) return;

    const saved = await res.json();
    /* swap the local placeholder id for the server-assigned uuid */
    const state = loadState();
    const idx   = state.transactions.findIndex(t => t.id === tx.id);
    if (idx !== -1) {
      state.transactions[idx] = {
        ...state.transactions[idx],
        id:        saved.id,
        createdAt: saved.createdAt
      };
      saveState(state);
    }
    updateSyncUI('live', 'Transaction saved to server.');

  } catch (err) {
    updateSyncUI('local', 'Saved locally — server unavailable.');
  }
}

/**
 * Send a PUT request to update a server-persisted transaction.
 * Local-only items (local- prefix) are not sent to the server.
 */
async function updateOnServer(id, payload) {
  if (String(id).startsWith('local-')) return;
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload)
    });
    if (res.ok) updateSyncUI('live', 'Transaction updated.');
  } catch (err) {
    updateSyncUI('local', 'Updated locally — server unavailable.');
  }
}

/**
 * Send DELETE to the server. Local-only items are silently skipped.
 * Always returns true so the caller can remove from localStorage.
 */
async function deleteFromServer(id) {
  if (String(id).startsWith('local-')) return true;
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok || res.status === 404) {
      updateSyncUI('live', 'Transaction removed.');
      return true;
    }
    return false;
  } catch (err) {
    updateSyncUI('local', 'Removed locally — server unavailable.');
    return true;
  }
}
