/* ============================================================
   analytics.js — Analytics / Charts page logic (analytics.html)
   Depends on: state.js
   ============================================================ */

/* Keep Chart.js instances so we can destroy before re-rendering */
const charts = {};

/* ============================================================
   PAGE ENTRY POINT
   ============================================================ */
function renderPage() {
  renderDonut();
  renderBar();
  renderLine();
}

/* ============================================================
   SHARED CHART DEFAULTS
   ============================================================ */

/** Base Chart.js options shared across axis-based charts. */
function chartDefaults() {
  return {
    plugins: {
      legend: {
        labels: { color: '#6b7570', font: { family: 'DM Mono' } }
      }
    },
    scales: {
      x: {
        grid:  { color: '#1c1f1e' },
        ticks: { color: '#6b7570', font: { family: 'DM Mono', size: 11 } }
      },
      y: {
        grid:  { color: '#1c1f1e' },
        ticks: {
          color:    '#6b7570',
          font:     { family: 'DM Mono', size: 11 },
          callback: v => '$' + v
        }
      }
    }
  };
}

function destroyChart(key) {
  if (charts[key]) { charts[key].destroy(); delete charts[key]; }
}

/* ============================================================
   DONUT CHART — Spending by Category
   ============================================================ */
function renderDonut() {
  destroyChart('donut');
  const ctx = document.getElementById('donutChart');
  if (!ctx) return;

  const { transactions } = loadState();

  /* aggregate expense amounts per category */
  const cats = {};
  transactions
    .filter(t => t.type === 'expense')
    .forEach(t => { cats[t.category] = (cats[t.category] || 0) + t.amount; });

  const labels = Object.keys(cats);
  const data   = Object.values(cats);
  const colors = [
    '#f04a7a', '#4af0c8', '#b8f04a', '#f0c84a',
    '#4a8af0', '#c84af0', '#f08c4a', '#4af04a', '#f04ac8'
  ];

  charts.donut = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth:     0,
        hoverOffset:     6
      }]
    },
    options: {
      plugins: {
        legend: {
          position: 'bottom',
          labels:   { color: '#6b7570', font: { family: 'DM Mono', size: 11 }, padding: 12 }
        }
      }
    }
  });
}

/* ============================================================
   BAR CHART — Total Income vs Total Expenses
   ============================================================ */
function renderBar() {
  destroyChart('bar');
  const ctx = document.getElementById('barChart');
  if (!ctx) return;

  const { transactions } = loadState();
  const totalIncome  = transactions.filter(t => t.type === 'income') .reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  charts.bar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels:   ['Income', 'Expenses'],
      datasets: [{
        data:            [totalIncome, totalExpense],
        backgroundColor: ['rgba(74,240,200,0.7)', 'rgba(240,74,122,0.7)'],
        borderColor:     ['#4af0c8', '#f04a7a'],
        borderWidth:     1,
        borderRadius:    6
      }]
    },
    options: {
      ...chartDefaults(),
      plugins: { legend: { display: false } }
    }
  });
}

/* ============================================================
   LINE CHART — Monthly Income & Expense Trend
   ============================================================ */
function renderLine() {
  destroyChart('line');
  const ctx = document.getElementById('lineChart');
  if (!ctx) return;

  const { transactions } = loadState();

  /* group by YYYY-MM */
  const months = {};
  transactions.forEach(t => {
    const m = t.date.slice(0, 7);
    if (!months[m]) months[m] = { income: 0, expense: 0 };
    months[m][t.type] += t.amount;
  });

  const labels      = Object.keys(months).sort();
  const incomeData  = labels.map(m => months[m].income);
  const expenseData = labels.map(m => months[m].expense);

  if (!labels.length) return; /* nothing to draw */

  charts.line = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label:                'Income',
          data:                 incomeData,
          borderColor:          '#4af0c8',
          backgroundColor:      'rgba(74,240,200,0.06)',
          fill:                 true,
          tension:              0.4,
          pointBackgroundColor: '#4af0c8',
          pointRadius:          4
        },
        {
          label:                'Expenses',
          data:                 expenseData,
          borderColor:          '#f04a7a',
          backgroundColor:      'rgba(240,74,122,0.06)',
          fill:                 true,
          tension:              0.4,
          pointBackgroundColor: '#f04a7a',
          pointRadius:          4
        }
      ]
    },
    options: chartDefaults()
  });
}

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  updateSidebarBalance();
  renderPage();
  syncWithServer();
});
