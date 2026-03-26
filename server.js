/* ============================================================
   server.js — Flowt Budget Tracker Express backend
   Serves the multi-page app + REST API for transactions
   ============================================================ */

const express    = require('express');
const fs         = require('fs');
const path       = require('path');
const { randomUUID } = require('node:crypto');
const cors       = require('cors');

const app  = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = path.resolve(
  process.env.DATA_FILE || path.join(__dirname, 'transactions.json')
);

const VALID_CATEGORIES = new Set([
  'Food', 'Transport', 'Housing', 'Health',
  'Entertainment', 'Education', 'Shopping', 'Income', 'Other'
]);
const VALID_TYPES = new Set(['income', 'expense']);

/* ============================================================
   MIDDLEWARE
   ============================================================ */
app.use(cors());
app.use(express.json({ limit: '50kb' }));

/* Serve all static assets (HTML pages, css/, js/) */
app.use(express.static(__dirname, { index: 'index.html' }));

/* ============================================================
   DATA HELPERS
   ============================================================ */
function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
  }
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth()    === month - 1 &&
    parsed.getUTCDate()     === day
  );
}

function normalizeTransaction(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const amount      = Number(raw.amount);
  const date        = typeof raw.date === 'string' ? raw.date.slice(0, 10) : '';
  const category    = typeof raw.category === 'string' ? raw.category.trim() : 'Other';
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 120) : '';
  const type        = VALID_TYPES.has(raw.type) ? raw.type : 'expense';
  const createdAt   = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();

  if (!Number.isFinite(amount) || amount <= 0 || !isValidDate(date)) return null;

  return {
    id:          String(raw.id || randomUUID()),
    amount:      Number(amount.toFixed(2)),
    category,
    date,
    description,
    type,
    createdAt
  };
}

function sortTransactions(txs) {
  return [...txs].sort((a, b) => {
    const diff = new Date(`${b.date}T00:00:00Z`) - new Date(`${a.date}T00:00:00Z`);
    if (diff !== 0) return diff;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });
}

function readTransactions() {
  ensureDataFile();
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(data) ? data.map(normalizeTransaction).filter(Boolean) : [];
  } catch { return []; }
}

function writeTransactions(txs) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(sortTransactions(txs), null, 2));
}

function validateInput(payload) {
  const amount      = Number(payload?.amount);
  const category    = typeof payload?.category    === 'string' ? payload.category.trim()    : '';
  const date        = typeof payload?.date        === 'string' ? payload.date.trim()        : '';
  const description = typeof payload?.description === 'string' ? payload.description.trim() : '';
  const type        = payload?.type;

  if (!Number.isFinite(amount) || amount <= 0)
    return { error: 'Amount must be a number greater than 0.' };
  if (!category || !VALID_CATEGORIES.has(category))
    return { error: 'Please choose a valid category.' };
  if (!isValidDate(date))
    return { error: 'Date must be a valid YYYY-MM-DD value.' };
  if (!description)
    return { error: 'Description is required.' };
  if (!VALID_TYPES.has(type))
    return { error: 'Type must be income or expense.' };

  return {
    transaction: {
      amount:      Number(amount.toFixed(2)),
      category,
      date,
      description: description.slice(0, 120),
      type
    }
  };
}

/* ============================================================
   REST API — /api/transactions
   ============================================================ */

/* GET all */
app.get('/api/transactions', (req, res) => {
  res.json(sortTransactions(readTransactions()));
});

/* POST create */
app.post('/api/transactions', (req, res) => {
  const { error, transaction } = validateInput(req.body);
  if (error) return res.status(400).json({ error });

  const txs   = readTransactions();
  const newTx = { id: randomUUID(), createdAt: new Date().toISOString(), ...transaction };
  txs.push(newTx);
  writeTransactions(txs);
  return res.status(201).json(newTx);
});

/* PUT update */
app.put('/api/transactions/:id', (req, res) => {
  const { error, transaction } = validateInput(req.body);
  if (error) return res.status(400).json({ error });

  const txs = readTransactions();
  const idx = txs.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Transaction not found.' });

  txs[idx] = { ...txs[idx], ...transaction };
  writeTransactions(txs);
  return res.json(txs[idx]);
});

/* DELETE */
app.delete('/api/transactions/:id', (req, res) => {
  const txs      = readTransactions();
  const filtered = txs.filter(t => t.id !== req.params.id);
  if (filtered.length === txs.length)
    return res.status(404).json({ error: 'Transaction not found.' });

  writeTransactions(filtered);
  return res.status(204).send();
});

app.get('/favicon.ico', (req, res) => res.status(204).end());

/* ============================================================
   START
   ============================================================ */
if (require.main === module) {
  app.listen(PORT, () =>
    console.log(`Flowt server running at http://localhost:${PORT}`)
  );
}

module.exports = app;
