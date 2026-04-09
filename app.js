const STORAGE_KEY = 'expenses';
const THEME_KEY = 'theme';

// Dark mode
function applyTheme(dark) {
  document.body.classList.toggle('dark', dark);
  document.getElementById('theme-toggle').textContent = dark ? '☀️' : '🌙';
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved ? saved === 'dark' : prefersDark);
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const isDark = !document.body.classList.contains('dark');
    applyTheme(isDark);
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  });
});

const categoryIcons = {
  Food: '🍔',
  Transport: '🚗',
  Housing: '🏠',
  Entertainment: '🎬',
  Health: '💊',
  Shopping: '🛍️',
  Other: '📦',
};

const categoryClass = {
  Food: 'cat-food',
  Transport: 'cat-transport',
  Housing: 'cat-housing',
  Entertainment: 'cat-entertainment',
  Health: 'cat-health',
  Shopping: 'cat-shopping',
  Other: 'cat-other',
};

function loadExpenses() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveExpenses(expenses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function formatCurrency(amount) {
  return '$' + Number(amount).toFixed(2);
}

function formatDate(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function updateSummary(expenses) {
  const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);

  const now = new Date();
  const monthly = expenses
    .filter(e => {
      const d = new Date(e.date);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    })
    .reduce((sum, e) => sum + Number(e.amount), 0);

  document.getElementById('total').textContent = formatCurrency(total);
  document.getElementById('monthly').textContent = formatCurrency(monthly);
  document.getElementById('count').textContent = expenses.length;
}

function renderList(expenses, filterCategory) {
  const list = document.getElementById('expense-list');

  const filtered = filterCategory === 'all'
    ? expenses
    : expenses.filter(e => e.category === filterCategory);

  if (filtered.length === 0) {
    list.innerHTML = '<p class="empty-state">No expenses found.</p>';
    return;
  }

  // Newest first
  const sorted = [...filtered].sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id);

  list.innerHTML = sorted.map(expense => `
    <div class="expense-item" data-id="${expense.id}">
      <div class="expense-icon ${categoryClass[expense.category] || 'cat-other'}">
        ${categoryIcons[expense.category] || '📦'}
      </div>
      <div class="expense-info">
        <div class="expense-desc">${escapeHtml(expense.description)}</div>
        <div class="expense-meta">${expense.category} &middot; ${formatDate(expense.date)}</div>
      </div>
      <span class="expense-amount">${formatCurrency(expense.amount)}</span>
      <button class="delete-btn" data-id="${expense.id}" title="Delete">&#x2715;</button>
    </div>
  `).join('');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  const expenses = loadExpenses();
  const filterCategory = document.getElementById('filter-category').value;
  updateSummary(expenses);
  renderList(expenses, filterCategory);
}

// Set today's date as default
document.getElementById('date').valueAsDate = new Date();

// Add expense
document.getElementById('expense-form').addEventListener('submit', e => {
  e.preventDefault();

  const description = document.getElementById('description').value.trim();
  const amount = parseFloat(document.getElementById('amount').value);
  const category = document.getElementById('category').value;
  const date = document.getElementById('date').value;

  if (!description || isNaN(amount) || amount <= 0 || !date) return;

  const expenses = loadExpenses();
  expenses.push({
    id: Date.now(),
    description,
    amount,
    category,
    date,
  });
  saveExpenses(expenses);

  e.target.reset();
  document.getElementById('date').valueAsDate = new Date();
  render();
});

// Delete expense (event delegation)
document.getElementById('expense-list').addEventListener('click', e => {
  const btn = e.target.closest('.delete-btn');
  if (!btn) return;

  const id = Number(btn.dataset.id);
  const expenses = loadExpenses().filter(ex => ex.id !== id);
  saveExpenses(expenses);
  render();
});

// Clear all
document.getElementById('clear-all').addEventListener('click', () => {
  if (loadExpenses().length === 0) return;
  if (confirm('Delete all expenses? This cannot be undone.')) {
    saveExpenses([]);
    render();
  }
});

// Filter
document.getElementById('filter-category').addEventListener('change', render);

// Initial render
render();
