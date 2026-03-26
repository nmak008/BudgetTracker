/* ============================================================
   transactions.js — Transactions page logic (transactions.html)
   Depends on: state.js, modal.js
   ============================================================ */

let currentFilter = 'all'; // active category filter

/* ============================================================
   PAGE ENTRY POINT
   ============================================================ */
function renderPage() {
  renderTransactionsList();
}

/* ============================================================
   CATEGORY FILTER
   ============================================================ */

/**
 * Set the active category filter and re-render the list.
 * @param {string}      category  Category name or 'all'
 * @param {HTMLElement} chipEl    The clicked filter chip element
 */
function setFilter(category, chipEl) {
  currentFilter = category;

  /* update chip active state */
  document.querySelectorAll('.filter-chip')
    .forEach(c => c.classList.remove('active'));
  chipEl.classList.add('active');

  renderTransactionsList();
}

/* ============================================================
   TRANSACTION LIST
   ============================================================ */

/** Render all transactions, applying the current category filter. */
function renderTransactionsList() {
  const { transactions } = loadState();
  const list = document.getElementById('tx-list');

  /* sort newest first, then apply filter */
  let txs = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  if (currentFilter !== 'all') {
    txs = txs.filter(t => t.category === currentFilter);
  }

  list.innerHTML = txs.length
    ? txs.map(buildTxItem).join('')
    : `<div class="empty-state">
         <div class="big">📭</div>
         <p>No transactions found</p>
       </div>`;
}

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  updateSidebarBalance();
  renderPage();
  syncWithServer();

  /* close modals when clicking the backdrop */
  document.getElementById('modal').addEventListener('click', e => {
    if (e.target === document.getElementById('modal')) closeModal();
  });
  document.getElementById('delete-modal').addEventListener('click', e => {
    if (e.target === document.getElementById('delete-modal')) closeDeleteModal();
  });
});
