const storageKey = "personalFinanceTransactions";
const themeKey = "personalFinanceTheme";
const currencyKey = "personalFinanceCurrency";
const exchangeRatesKey = "personalFinanceExchangeRates";

const supportedCurrencies = ["USD", "INR", "EUR", "GBP", "JPY", "CAD", "AUD"];
const fallbackRates = {
  USD: 1,
  INR: 83.2,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 151.5,
  CAD: 1.36,
  AUD: 1.52,
};

const categories = {
  income: ["Salary", "Scholarship", "Freelance", "Gift", "Other income"],
  expense: ["Food", "Rent", "Transport", "Utilities", "Study", "Entertainment", "Other expense"],
};

const form = document.querySelector("#transactionForm");
const transactionId = document.querySelector("#transactionId");
const description = document.querySelector("#description");
const amount = document.querySelector("#amount");
const transactionCurrency = document.querySelector("#transactionCurrency");
const type = document.querySelector("#type");
const category = document.querySelector("#category");
const date = document.querySelector("#date");
const notes = document.querySelector("#notes");
const formTitle = document.querySelector("#formTitle");
const submitButton = document.querySelector("#submitButton");
const cancelEdit = document.querySelector("#cancelEdit");
const clearAll = document.querySelector("#clearAll");
const exportCsv = document.querySelector("#exportCsv");
const clearFilters = document.querySelector("#clearFilters");
const themeSwatches = document.querySelectorAll("[data-theme-option]");
const currencySelect = document.querySelector("#currencySelect");
const searchInput = document.querySelector("#searchInput");
const typeFilter = document.querySelector("#typeFilter");
const monthFilter = document.querySelector("#monthFilter");
const storageStatus = document.querySelector("#storageStatus");
const tableBody = document.querySelector("#transactionTable");
const emptyState = document.querySelector("#emptyState");
const incomeTotal = document.querySelector("#incomeTotal");
const expenseTotal = document.querySelector("#expenseTotal");
const balanceTotal = document.querySelector("#balanceTotal");
const transactionCount = document.querySelector("#transactionCount");
const filteredNet = document.querySelector("#filteredNet");
const largestExpense = document.querySelector("#largestExpense");
const topCategory = document.querySelector("#topCategory");
const savingsRate = document.querySelector("#savingsRate");
const rateStatus = document.querySelector("#rateStatus");
const healthTitle = document.querySelector("#healthTitle");
const healthScore = document.querySelector("#healthScore");
const healthBar = document.querySelector("#healthBar");
const healthMessage = document.querySelector("#healthMessage");
const categoryBreakdown = document.querySelector("#categoryBreakdown");

let selectedCurrency = loadCurrency();
let exchangeRates = loadExchangeRates();
let transactions = loadTransactions();

function loadTransactions() {
  try {
    const savedTransactions = JSON.parse(localStorage.getItem(storageKey));

    if (!Array.isArray(savedTransactions)) {
      return [];
    }

    return savedTransactions
      .map((transaction) => ({
        id: String(transaction.id || createTransactionId()),
        description: String(transaction.description || "").trim(),
        amount: Number(transaction.amount),
        currency: supportedCurrencies.includes(transaction.currency) ? transaction.currency : "USD",
        type: transaction.type === "expense" ? "expense" : "income",
        category: String(transaction.category || ""),
        date: String(transaction.date || ""),
        notes: String(transaction.notes || "").trim(),
      }))
      .filter(
        (transaction) =>
          transaction.description &&
          Number.isFinite(transaction.amount) &&
          transaction.amount > 0 &&
          transaction.date,
      );
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(storageKey, JSON.stringify(transactions));
}

function loadCurrency() {
  const savedCurrency = localStorage.getItem(currencyKey);
  return supportedCurrencies.includes(savedCurrency) ? savedCurrency : "USD";
}

function saveCurrency() {
  localStorage.setItem(currencyKey, selectedCurrency);
}

function loadExchangeRates() {
  try {
    const savedRates = JSON.parse(localStorage.getItem(exchangeRatesKey));

    if (savedRates && savedRates.rates && supportedCurrencies.every((currency) => savedRates.rates[currency])) {
      return savedRates;
    }
  } catch {
    return { date: "fallback", rates: fallbackRates, source: "fallback" };
  }

  return { date: "fallback", rates: fallbackRates, source: "fallback" };
}

function saveExchangeRates() {
  localStorage.setItem(exchangeRatesKey, JSON.stringify(exchangeRates));
}

async function refreshExchangeRates() {
  if (!window.fetch) {
    updateStorageStatus();
    return;
  }

  try {
    const quotes = supportedCurrencies.filter((currency) => currency !== "USD").join(",");
    const response = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=${quotes}`);

    if (!response.ok) {
      throw new Error("Could not load exchange rates");
    }

    const data = await response.json();
    const rows = Array.isArray(data)
      ? data
      : Object.entries(data.rates || {}).map(([quote, rate]) => ({
          quote,
          rate,
          date: data.date,
        }));
    const rates = { USD: 1 };

    rows.forEach((row) => {
      if (supportedCurrencies.includes(row.quote)) {
        rates[row.quote] = Number(row.rate);
      }
    });

    if (!supportedCurrencies.every((currency) => Number.isFinite(rates[currency]))) {
      throw new Error("Incomplete exchange rates");
    }

    exchangeRates = {
      date: rows[0]?.date || new Date().toISOString().slice(0, 10),
      rates,
      source: "live",
    };
    saveExchangeRates();
    render();
  } catch {
    updateStorageStatus();
  }
}

function loadTheme() {
  const savedTheme = localStorage.getItem(themeKey);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const availableThemes = ["ocean", "graphite", "sunrise", "forest"];

  if (availableThemes.includes(savedTheme)) {
    return savedTheme;
  }

  return prefersDark ? "graphite" : "ocean";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(themeKey, theme);
  themeSwatches.forEach((swatch) => {
    const isActive = swatch.dataset.themeOption === theme;
    swatch.classList.toggle("active", isActive);
    swatch.setAttribute("aria-pressed", String(isActive));
  });
}

function convertAmount(value, fromCurrency, toCurrency = selectedCurrency) {
  const fromRate = exchangeRates.rates[fromCurrency] || fallbackRates[fromCurrency] || 1;
  const toRate = exchangeRates.rates[toCurrency] || fallbackRates[toCurrency] || 1;

  return (value / fromRate) * toRate;
}

function signedAmount(transaction) {
  const convertedAmount = convertAmount(transaction.amount, transaction.currency);
  return transaction.type === "expense" ? -convertedAmount : convertedAmount;
}

function formatCurrency(value, currency = selectedCurrency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(value);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function createTransactionId() {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function setToday() {
  date.value = new Date().toISOString().slice(0, 10);
}

function renderCategoryOptions() {
  const currentCategory = category.value;

  category.innerHTML = categories[type.value]
    .map((item) => `<option value="${item}">${item}</option>`)
    .join("");

  if (categories[type.value].includes(currentCategory)) {
    category.value = currentCategory;
  }
}

function resetForm() {
  form.reset();
  transactionId.value = "";
  formTitle.textContent = "Add transaction";
  submitButton.textContent = "Add transaction";
  cancelEdit.classList.add("hidden");
  type.value = "income";
  transactionCurrency.value = selectedCurrency;
  renderCategoryOptions();
  setToday();
  description.focus();
}

function getFilteredTransactions() {
  const search = searchInput.value.trim().toLowerCase();

  return transactions.filter((transaction) => {
    const matchesType = typeFilter.value === "all" || transaction.type === typeFilter.value;
    const matchesMonth = !monthFilter.value || transaction.date.startsWith(monthFilter.value);
    const searchableText = `${transaction.description} ${transaction.category} ${transaction.notes}`.toLowerCase();
    const matchesSearch = !search || searchableText.includes(search);

    return matchesType && matchesMonth && matchesSearch;
  });
}

function renderSummary() {
  const totals = transactions.reduce(
    (acc, transaction) => {
      acc[transaction.type] += convertAmount(transaction.amount, transaction.currency);
      return acc;
    },
    { income: 0, expense: 0 },
  );

  incomeTotal.textContent = formatCurrency(totals.income);
  expenseTotal.textContent = formatCurrency(totals.expense);
  balanceTotal.textContent = formatCurrency(totals.income - totals.expense);
  transactionCount.textContent = transactions.length;
  renderHealth(totals);
  renderCategoryBreakdown();
}

function renderHealth(totals) {
  const rate = totals.income > 0 ? Math.round(((totals.income - totals.expense) / totals.income) * 100) : 0;
  const clampedRate = Math.max(0, Math.min(rate, 100));

  savingsRate.textContent = `${rate}% saved`;
  healthScore.textContent = `${rate}%`;
  healthBar.style.width = `${clampedRate}%`;

  if (transactions.length === 0) {
    healthTitle.textContent = "No data yet";
    healthMessage.textContent = "Add income and expenses to see your savings rate.";
    return;
  }

  if (rate >= 35) {
    healthTitle.textContent = "Strong surplus";
    healthMessage.textContent = "Income is comfortably ahead of expenses for the current data set.";
  } else if (rate >= 15) {
    healthTitle.textContent = "Healthy margin";
    healthMessage.textContent = "You are keeping a useful buffer after expenses.";
  } else if (rate >= 0) {
    healthTitle.textContent = "Tight margin";
    healthMessage.textContent = "Expenses are close to income, so watch recurring costs.";
  } else {
    healthTitle.textContent = "Overspending";
    healthMessage.textContent = "Expenses are above income in the current data set.";
  }
}

function renderCategoryBreakdown() {
  const expenseTotals = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((totals, transaction) => {
      totals[transaction.category] =
        (totals[transaction.category] || 0) + convertAmount(transaction.amount, transaction.currency);
      return totals;
    }, {});
  const sortedCategories = Object.entries(expenseTotals).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const totalExpenses = sortedCategories.reduce((total, item) => total + item[1], 0);

  if (sortedCategories.length === 0) {
    categoryBreakdown.innerHTML = `<div class="empty-mini">No expenses yet</div>`;
    return;
  }

  categoryBreakdown.innerHTML = sortedCategories
    .map(([name, value]) => {
      const percent = totalExpenses > 0 ? Math.round((value / totalExpenses) * 100) : 0;

      return `
        <div class="category-row">
          <div>
            <strong>${escapeHtml(name)}</strong>
            <span>${formatCurrency(value)} · ${percent}%</span>
          </div>
          <div class="mini-track" aria-hidden="true"><span style="width: ${percent}%"></span></div>
        </div>
      `;
    })
    .join("");
}

function renderInsights(filteredTransactions) {
  const net = filteredTransactions.reduce((total, transaction) => total + signedAmount(transaction), 0);
  const expenses = filteredTransactions.filter((transaction) => transaction.type === "expense");
  const biggestExpense = expenses.reduce(
    (biggest, transaction) => Math.max(biggest, convertAmount(transaction.amount, transaction.currency)),
    0,
  );
  const categoryTotals = filteredTransactions.reduce((totals, transaction) => {
    totals[transaction.category] = (totals[transaction.category] || 0) + Math.abs(signedAmount(transaction));
    return totals;
  }, {});
  const topCategoryName = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0]?.[0] || "None";

  filteredNet.textContent = formatCurrency(net);
  largestExpense.textContent = formatCurrency(biggestExpense);
  topCategory.textContent = topCategoryName;
}

function renderTransactions() {
  const filteredTransactions = getFilteredTransactions();
  const sortedTransactions = [...filteredTransactions].sort((a, b) => b.date.localeCompare(a.date));

  tableBody.innerHTML = sortedTransactions
    .map((transaction) => {
      const convertedAmount = convertAmount(transaction.amount, transaction.currency);
      const originalAmount = formatCurrency(transaction.amount, transaction.currency);
      const convertedLabel = formatCurrency(convertedAmount);
      const amountLabel =
        transaction.currency === selectedCurrency ? convertedLabel : `${convertedLabel} (${originalAmount})`;

      return `
        <tr>
          <td data-label="Date">${formatDate(transaction.date)}</td>
          <td data-label="Description">${escapeHtml(transaction.description)}</td>
          <td data-label="Category">${escapeHtml(transaction.category)}</td>
          <td data-label="Type"><span class="type-pill ${transaction.type}">${transaction.type}</span></td>
          <td class="amount-cell ${transaction.type}" data-label="Amount">
            ${transaction.type === "expense" ? "-" : "+"}${amountLabel}
          </td>
          <td data-label="Notes">${escapeHtml(transaction.notes || "-")}</td>
          <td class="actions-cell" data-label="Actions">
            <button class="action-button" type="button" data-action="edit" data-id="${transaction.id}">Edit</button>
            <button class="action-button delete" type="button" data-action="delete" data-id="${transaction.id}">Delete</button>
          </td>
        </tr>
      `;
    })
    .join("");

  emptyState.classList.toggle("hidden", filteredTransactions.length > 0);
  renderInsights(filteredTransactions);
}

function updateStorageStatus() {
  const rateDate = exchangeRates.date === "fallback" ? "fallback rates" : `rates from ${exchangeRates.date}`;
  storageStatus.textContent = `Saved in this browser - ${rateDate}`;
  rateStatus.textContent = rateDate;
}

function render() {
  renderSummary();
  renderTransactions();
  updateStorageStatus();
  saveTransactions();
}

function updateCurrency() {
  selectedCurrency = currencySelect.value;
  transactionCurrency.value = selectedCurrency;
  saveCurrency();
  render();
}

function addOrUpdateTransaction(event) {
  event.preventDefault();

  const item = {
    id: transactionId.value || createTransactionId(),
    description: description.value.trim(),
    amount: Number(amount.value),
    currency: transactionCurrency.value,
    type: type.value,
    category: category.value,
    date: date.value,
    notes: notes.value.trim(),
  };

  if (
    !item.description ||
    !Number.isFinite(item.amount) ||
    item.amount <= 0 ||
    !supportedCurrencies.includes(item.currency) ||
    !item.date
  ) {
    return;
  }

  if (transactionId.value) {
    transactions = transactions.map((transaction) =>
      transaction.id === item.id ? item : transaction,
    );
  } else {
    transactions.push(item);
  }

  render();
  resetForm();
}

function editTransaction(id) {
  const item = transactions.find((transaction) => transaction.id === id);

  if (!item) {
    return;
  }

  transactionId.value = item.id;
  description.value = item.description;
  amount.value = item.amount;
  transactionCurrency.value = item.currency;
  type.value = item.type;
  renderCategoryOptions();
  category.value = item.category;
  date.value = item.date;
  notes.value = item.notes || "";
  formTitle.textContent = "Edit transaction";
  submitButton.textContent = "Save changes";
  cancelEdit.classList.remove("hidden");
  description.focus();
}

function deleteTransaction(id) {
  transactions = transactions.filter((transaction) => transaction.id !== id);
  render();

  if (transactionId.value === id) {
    resetForm();
  }
}

function clearTransactions() {
  if (transactions.length === 0) {
    return;
  }

  const shouldClear = confirm("Clear all saved transactions?");

  if (shouldClear) {
    transactions = [];
    render();
    resetForm();
  }
}

function clearTransactionFilters() {
  searchInput.value = "";
  typeFilter.value = "all";
  monthFilter.value = "";
  renderTransactions();
}

function downloadCsv() {
  const rows = [
    ["Date", "Description", "Category", "Type", "Amount", "Currency", "Display amount", "Display currency", "Notes"],
    ...getFilteredTransactions().map((transaction) => [
      transaction.date,
      transaction.description,
      transaction.category,
      transaction.type,
      transaction.amount,
      transaction.currency,
      convertAmount(transaction.amount, transaction.currency).toFixed(2),
      selectedCurrency,
      transaction.notes,
    ]),
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "finance-transactions.csv";
  link.click();
  URL.revokeObjectURL(url);
}

type.addEventListener("change", renderCategoryOptions);
form.addEventListener("submit", addOrUpdateTransaction);
cancelEdit.addEventListener("click", resetForm);
clearAll.addEventListener("click", clearTransactions);
clearFilters.addEventListener("click", clearTransactionFilters);
exportCsv.addEventListener("click", downloadCsv);
currencySelect.addEventListener("change", updateCurrency);
searchInput.addEventListener("input", renderTransactions);
typeFilter.addEventListener("change", renderTransactions);
monthFilter.addEventListener("change", renderTransactions);
themeSwatches.forEach((swatch) => {
  swatch.addEventListener("click", () => applyTheme(swatch.dataset.themeOption));
});

tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  if (button.dataset.action === "edit") {
    editTransaction(button.dataset.id);
  }

  if (button.dataset.action === "delete") {
    deleteTransaction(button.dataset.id);
  }
});

applyTheme(loadTheme());
currencySelect.value = selectedCurrency;
transactionCurrency.value = selectedCurrency;
renderCategoryOptions();
setToday();
render();
refreshExchangeRates();
