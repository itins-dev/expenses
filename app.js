const STORAGE_KEY = 'expenses';
const THEME_KEY = 'theme';

// Pollinations BYOP — optional AI features
const APP_KEY = ''; // Optional: paste your pk_... app key from enter.pollinations.ai
const POLLINATIONS_KEY_STORAGE = 'pollinations_api_key';
const POLLINATIONS_AUTH_BASE = 'https://enter.pollinations.ai/authorize';
const POLLINATIONS_API = 'https://gen.pollinations.ai/v1/chat/completions';
const AI_MODEL = 'gemini-fast';

function getApiKey() { return localStorage.getItem(POLLINATIONS_KEY_STORAGE); }
function isConnected() { return !!getApiKey(); }

function initiateByop() {
  const params = new URLSearchParams({ redirect_url: location.href });
  if (APP_KEY) params.set('app_key', APP_KEY);
  location.href = `${POLLINATIONS_AUTH_BASE}?${params}`;
}

function handleByopCallback() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const key = hash.get('api_key');
  if (key) {
    localStorage.setItem(POLLINATIONS_KEY_STORAGE, key);
    history.replaceState(null, '', location.pathname);
  }
}

function disconnectByop() {
  localStorage.removeItem(POLLINATIONS_KEY_STORAGE);
  updateConnectionUI();
}

function updateConnectionUI() {
  const connected = isConnected();
  document.getElementById('parse-btn').disabled = !connected;
  document.getElementById('insights-btn').disabled = !connected;
  const status = document.getElementById('connection-status');
  if (connected) {
    status.innerHTML = '<span style="color:#22c55e">●</span> Connected · <button class="inline-btn" id="disconnect-btn">Disconnect</button>';
    document.getElementById('disconnect-btn').addEventListener('click', disconnectByop);
  } else {
    status.innerHTML = '<button class="inline-btn" id="connect-btn">Connect with Pollinations 🌼</button>';
    document.getElementById('connect-btn').addEventListener('click', initiateByop);
  }
}

async function parseExpenseWithAI(text) {
  const today = new Date().toISOString().split('T')[0];
  const response = await fetch(POLLINATIONS_API, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${getApiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: AI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are an expense parser. Extract expense info from natural language and return ONLY a JSON object with:
- description: string (short, clean description, title case)
- amount: number (positive float) or null if unclear
- category: string (exactly one of: Food, Transport, Housing, Entertainment, Health, Shopping, Other)
- date: string (YYYY-MM-DD) — today is ${today}

If the date is relative (e.g. yesterday, last Friday), calculate the absolute date. If unclear, use today.`,
        },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  const data = await response.json();
  return JSON.parse(data.choices[0].message.content);
}

async function getSpendingInsights(expenses) {
  const today = new Date().toISOString().split('T')[0];
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0).toFixed(2);

  // Build a compact summary to keep tokens low
  const byCategory = {};
  expenses.forEach(e => {
    byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount);
  });
  const categorySummary = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => `${cat}: $${amt.toFixed(2)}`)
    .join(', ');

  const response = await fetch(POLLINATIONS_API, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${getApiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages: [
        {
          role: 'system',
          content: `You are a personal finance assistant. Analyze the user's expense data and return 4–6 concise bullet points (plain text, start each with "• "). Cover: top categories, notable patterns, any concern, and one actionable tip. Be specific with numbers. Today is ${today}.`,
        },
        {
          role: 'user',
          content: `Total spent: $${total}\nTransactions: ${expenses.length}\nBy category: ${categorySummary}\nFull data: ${JSON.stringify(expenses.map(e => ({ amount: e.amount, category: e.category, date: e.date })))}`,
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  const data = await response.json();
  return data.choices[0].message.content.trim();
}

function renderInsights(text) {
  const panel = document.getElementById('insights-panel');
  const content = document.getElementById('insights-content');
  // Convert "• item" lines to an HTML list
  const lines = text.split('\n').filter(l => l.trim());
  const items = lines.map(l => `<li>${escapeHtml(l.replace(/^[•\-*]\s*/, ''))}</li>`).join('');
  content.innerHTML = `<ul>${items}</ul>`;
  panel.classList.remove('hidden');
}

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

  handleByopCallback();
  updateConnectionUI();

  document.getElementById('insights-btn').addEventListener('click', async () => {
    const expenses = loadExpenses();
    if (expenses.length === 0) return;
    const btn = document.getElementById('insights-btn');
    const content = document.getElementById('insights-content');
    const panel = document.getElementById('insights-panel');
    btn.textContent = '⏳ Analyzing...';
    btn.disabled = true;
    panel.classList.remove('hidden');
    content.innerHTML = '<span class="insights-loading">Analyzing your spending...</span>';
    try {
      const text = await getSpendingInsights(expenses);
      renderInsights(text);
    } catch (err) {
      content.innerHTML = '<span class="insights-loading">Failed to generate insights. Please try again.</span>';
      console.error(err);
    } finally {
      btn.textContent = '✨ Insights';
      btn.disabled = false;
    }
  });

  document.getElementById('insights-close').addEventListener('click', () => {
    document.getElementById('insights-panel').classList.add('hidden');
  });

  document.getElementById('parse-btn').addEventListener('click', async () => {
    const text = document.getElementById('nl-input').value.trim();
    if (!text) return;
    const btn = document.getElementById('parse-btn');
    btn.textContent = 'Parsing...';
    btn.disabled = true;
    try {
      const parsed = await parseExpenseWithAI(text);
      if (parsed.description) document.getElementById('description').value = parsed.description;
      if (parsed.amount != null) document.getElementById('amount').value = parsed.amount;
      if (parsed.category) document.getElementById('category').value = parsed.category;
      if (parsed.date) document.getElementById('date').value = parsed.date;
      document.getElementById('nl-input').value = '';
    } catch (err) {
      alert('Failed to parse expense. Please try again.');
      console.error(err);
    } finally {
      btn.textContent = 'Parse with AI';
      btn.disabled = false;
    }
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
