/* ============================================================
   income.js — Income page logic (income.html)
   Depends on: state.js, modal.js
   ============================================================ */

/* ============================================================
   PAGE ENTRY POINT
   ============================================================ */
function renderPage() {
  renderIncomeList();
}

/* ============================================================
   ADD INCOME (dedicated form on this page)
   ============================================================ */

async function addIncome() {
  /* clear previous errors */
  ['income-desc', 'income-amount', 'income-date'].forEach(clearFieldError);

  const desc   = document.getElementById('income-desc').value.trim();
  const amount = parseFloat(document.getElementById('income-amount').value);
  const date   = document.getElementById('income-date').value;

  let hasError = false;
  if (!desc) {
    showFieldError('income-desc', 'Description is required.');
    hasError = true;
  }
  if (isNaN(amount) || amount <= 0) {
    showFieldError('income-amount', 'Enter a valid amount greater than 0.');
    hasError = true;
  }
  if (!date) {
    showFieldError('income-date', 'Please choose a date.');
    hasError = true;
  }
  if (hasError) return;

  const newTx = {
    id:          'local-' + Date.now(),
    description: desc,
    amount,
    date,
    category:    'Income',
    type:        'income',
    createdAt:   new Date().toISOString()
  };

  const state = loadState();
  state.transactions.unshift(newTx);
  saveState(state);

  /* reset the form fields (keep the date for convenience) */
  document.getElementById('income-desc').value   = '';
  document.getElementById('income-amount').value = '';

  renderPage();
  updateSidebarBalance();

  /* sync to server (fire and forget) */
  saveToServer(newTx);
}

/* ============================================================
   INCOME HISTORY LIST
   ============================================================ */

function renderIncomeList() {
  const { transactions } = loadState();
  const list    = document.getElementById('income-list');
  const incomes = transactions
    .filter(t => t.type === 'income')
    .sort((a, b) => b.date.localeCompare(a.date));

  list.innerHTML = incomes.length
    ? incomes.map(buildTxItem).join('')
    : `<div class="empty-state">
         <div class="big">💸</div>
         <p>No income logged yet</p>
       </div>`;
}

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('income-date').value = todayISO();

  updateSidebarBalance();
  renderPage();
  syncWithServer();

  document.getElementById('modal').addEventListener('click', e => {
    if (e.target === document.getElementById('modal')) closeModal();
  });
  document.getElementById('delete-modal').addEventListener('click', e => {
    if (e.target === document.getElementById('delete-modal')) closeDeleteModal();
  });
});
