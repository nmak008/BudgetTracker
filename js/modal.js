/* ============================================================
   modal.js — Add / Edit / Delete modal logic
   Depends on: state.js
   Included on: index.html, transactions.html, income.html
   ============================================================ */

/* ===== MODULE STATE ===== */
let txType    = 'expense'; // current type selected in modal
let editingId = null;      // id of transaction being edited (null = new)
let deleteId  = null;      // id of transaction pending deletion

/* ============================================================
   ADD / EDIT MODAL
   ============================================================ */

function openModal(id = null) {
  const { transactions } = loadState();
  editingId = id;

  if (id) {
    /* ── EDIT MODE ── */
    const tx = transactions.find(t => t.id === id);
    if (!tx) return;

    document.getElementById('modal-title').textContent = 'Edit Transaction';
    document.getElementById('tx-desc').value           = tx.description;
    document.getElementById('tx-amount').value         = tx.amount;
    document.getElementById('tx-date').value           = tx.date;
    document.getElementById('tx-category').value       = tx.category;
    txType = tx.type;

  } else {
    /* ── ADD MODE ── */
    document.getElementById('modal-title').textContent = 'New Transaction';
    document.getElementById('tx-desc').value           = '';
    document.getElementById('tx-amount').value         = '';
    document.getElementById('tx-date').value           = todayISO();
    document.getElementById('tx-category').value       = 'Food';
    txType = 'expense';
  }

  _clearAllModalErrors();
  updateTypeUI();
  document.getElementById('modal').classList.add('open');
}

function closeModal() {
  document.getElementById('modal').classList.remove('open');
  editingId = null;
}

/* ===== TYPE TOGGLE ===== */

function setType(type) {
  txType = type;
  updateTypeUI();
  if (type === 'income') document.getElementById('tx-category').value = 'Income';
}

function updateTypeUI() {
  document.getElementById('btn-expense').className =
    'type-btn' + (txType === 'expense' ? ' active-expense' : '');
  document.getElementById('btn-income').className =
    'type-btn' + (txType === 'income'  ? ' active-income'  : '');
}

/* ===== INLINE VALIDATION ===== */

function _clearAllModalErrors() {
  ['tx-desc', 'tx-amount', 'tx-date'].forEach(clearFieldError);
}

function _validateModal() {
  _clearAllModalErrors();
  const desc   = document.getElementById('tx-desc').value.trim();
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const date   = document.getElementById('tx-date').value;
  let hasError = false;

  if (!desc) {
    showFieldError('tx-desc', 'Description is required.');
    hasError = true;
  }
  if (isNaN(amount) || amount <= 0) {
    showFieldError('tx-amount', 'Enter a valid amount greater than 0.');
    hasError = true;
  }
  if (!date) {
    showFieldError('tx-date', 'Please choose a date.');
    hasError = true;
  }

  if (hasError) return null;
  return { desc, amount, date, category: document.getElementById('tx-category').value };
}

/* ===== SAVE ===== */

async function saveTransaction() {
  const fields = _validateModal();
  if (!fields) return;

  const { desc, amount, date, category } = fields;
  const state = loadState();

  if (editingId) {
    /* ── UPDATE existing ── */
    const idx = state.transactions.findIndex(t => t.id === editingId);
    if (idx !== -1) {
      state.transactions[idx] = {
        ...state.transactions[idx],
        description: desc, amount, date, category, type: txType
      };
    }
    saveState(state);
    closeModal();
    if (typeof renderPage === 'function') renderPage();
    updateSidebarBalance();

    /* sync edit to server (fire and forget) */
    updateOnServer(editingId, { amount, category, date, description: desc, type: txType });

  } else {
    /* ── CREATE new ── */
    const newTx = {
      id:          'local-' + Date.now(),
      description: desc,
      amount,
      date,
      category,
      type:        txType,
      createdAt:   new Date().toISOString()
    };
    state.transactions.unshift(newTx);
    saveState(state);
    closeModal();
    if (typeof renderPage === 'function') renderPage();
    updateSidebarBalance();

    /* sync to server, swap local id when done (fire and forget) */
    saveToServer(newTx);
  }
}

/* ============================================================
   DELETE MODAL
   ============================================================ */

function openDeleteModal(id) {
  deleteId = id;
  document.getElementById('delete-modal').classList.add('open');
}

function closeDeleteModal() {
  document.getElementById('delete-modal').classList.remove('open');
  deleteId = null;
}

async function confirmDelete() {
  const state        = loadState();
  state.transactions = state.transactions.filter(t => t.id !== deleteId);
  saveState(state);
  closeDeleteModal();

  if (typeof renderPage === 'function') renderPage();
  updateSidebarBalance();

  /* remove from server (fire and forget) */
  deleteFromServer(deleteId);
}
