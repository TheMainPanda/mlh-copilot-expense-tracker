const CATEGORIES = ["Food", "Transport", "Entertainment", "Bills", "Other"];
const STORAGE_KEYS = {
  expenses: "expense-tracker-expenses",
  budget: "expense-tracker-monthly-budget",
};
const CATEGORY_COLORS = {
  Food: "#5c9b76",
  Transport: "#6c8fb0",
  Entertainment: "#b28ac4",
  Bills: "#df9a5c",
  Other: "#96a19b",
};
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const expenseForm = document.querySelector("#expense-form");
const budgetForm = document.querySelector("#budget-form");
const expenseList = document.querySelector("#expense-list");
const categoryTotals = document.querySelector("#category-totals");
const categoryFilter = document.querySelector("#category-filter");
const statusMessage = document.querySelector("#status-message");
const budgetInput = document.querySelector("#budget-amount");
const dateInput = document.querySelector("#date");
const budgetProgress = document.querySelector("#budget-progress");
const budgetProgressTrack = document.querySelector(".budget-track");

let expenses = loadExpenses();
let monthlyBudget = loadBudget();

dateInput.value = getLocalDateString(new Date());
budgetInput.value = monthlyBudget !== null ? monthlyBudget : "";
document.querySelector("#budget-month").textContent = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
}).format(new Date());

render();

expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(expenseForm);
  const description = String(formData.get("description")).trim();
  const category = String(formData.get("category"));
  const amount = Number(formData.get("amount"));
  const date = String(formData.get("date"));

  if (!description || !CATEGORIES.includes(category) || !Number.isFinite(amount) || amount <= 0 || !isValidDate(date)) {
    showStatus("Enter a description, valid category, positive amount, and valid date.");
    return;
  }

  expenses.unshift({
    id: createId(),
    description,
    category,
    amount: Math.round(amount * 100) / 100,
    date,
  });
  if (!saveExpenses()) return;
  expenseForm.reset();
  dateInput.value = getLocalDateString(new Date());
  render();
  document.querySelector("#description").focus();
});

budgetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(budgetInput.value);
  if (!Number.isFinite(amount) || amount < 0 || budgetInput.value.trim() === "") {
    showStatus("Enter a monthly budget of zero or more.");
    budgetInput.focus();
    return;
  }

  const updatedBudget = Math.round(amount * 100) / 100;
  try {
    localStorage.setItem(STORAGE_KEYS.budget, String(updatedBudget));
    monthlyBudget = updatedBudget;
    showStatus("");
    renderSummary();
  } catch (error) {
    showStatus(`Could not save your budget in this browser: ${error.message}`);
  }
});

categoryFilter.addEventListener("change", renderExpenses);

expenseList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-id]");
  if (!button) return;

  expenses = expenses.filter((expense) => expense.id !== button.dataset.deleteId);
  saveExpenses();
  render();
});

function loadExpenses() {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.expenses);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("Saved expenses are not in the expected format.");
    return parsed.filter(isExpense);
  } catch (error) {
    showStatus(`Could not load saved expenses: ${error.message}`);
    return [];
  }
}

function loadBudget() {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.budget);
    if (stored === null) return null;
    const amount = Number(stored);
    if (!Number.isFinite(amount) || amount < 0) throw new Error("Saved budget is not a valid amount.");
    return amount;
  } catch (error) {
    showStatus(`Could not load your saved budget: ${error.message}`);
    return null;
  }
}

function isExpense(value) {
  return value
    && typeof value.id === "string"
    && typeof value.description === "string"
    && CATEGORIES.includes(value.category)
    && Number.isFinite(value.amount)
    && value.amount > 0
    && isValidDate(value.date);
}

function saveExpenses() {
  try {
    localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(expenses));
    showStatus("");
    return true;
  } catch (error) {
    showStatus(`Could not save your expenses in this browser: ${error.message}`);
    return false;
  }
}

function render() {
  renderSummary();
  renderCategoryTotals();
  renderExpenses();
}

function renderSummary() {
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const currentMonth = getMonthKey(getLocalDateString(new Date()));
  const spentThisMonth = expenses
    .filter((expense) => getMonthKey(expense.date) === currentMonth)
    .reduce((sum, expense) => sum + expense.amount, 0);
  const remaining = monthlyBudget === null ? null : monthlyBudget - spentThisMonth;
  const percentage = monthlyBudget > 0
    ? Math.min((spentThisMonth / monthlyBudget) * 100, 100)
    : monthlyBudget === 0 && spentThisMonth > 0 ? 100 : 0;

  document.querySelector("#total-spent").textContent = formatCurrency(total);
  document.querySelector("#remaining-budget").textContent = remaining === null ? "—" : formatCurrency(remaining);
  document.querySelector("#remaining-budget").classList.toggle("over-budget", remaining !== null && remaining < 0);
  document.querySelector("#budget-note").textContent = monthlyBudget !== null
    ? `${formatCurrency(spentThisMonth)} spent this month`
    : "Set a budget to track your monthly spending.";
  budgetProgress.style.width = `${percentage}%`;
  budgetProgressTrack.setAttribute("aria-valuenow", String(Math.round(percentage)));
  budgetProgressTrack.setAttribute("aria-valuetext", `${Math.round(percentage)}% of monthly budget used`);
}

function renderCategoryTotals() {
  const totals = Object.fromEntries(CATEGORIES.map((category) => [category, 0]));
  expenses.forEach((expense) => {
    totals[expense.category] += expense.amount;
  });
  categoryTotals.innerHTML = CATEGORIES.map((category) => `
    <article class="category-card">
      <p class="category-name">
        <span class="category-dot" style="--dot-color: ${CATEGORY_COLORS[category]}"></span>
        ${category}
      </p>
      <p class="category-amount">${formatCurrency(totals[category])}</p>
    </article>
  `).join("");
}

function renderExpenses() {
  const selectedCategory = categoryFilter.value;
  const visibleExpenses = expenses
    .filter((expense) => selectedCategory === "All" || expense.category === selectedCategory)
    .slice()
    .sort((first, second) => second.date.localeCompare(first.date));

  if (visibleExpenses.length === 0) {
    expenseList.innerHTML = `<p class="empty-state">${expenses.length === 0
      ? "No expenses yet. Add your first one to get started."
      : "No expenses in this category yet."}</p>`;
    return;
  }

  expenseList.innerHTML = visibleExpenses.map((expense) => `
    <article class="expense-row">
      <div>
        <p class="expense-description">${escapeHtml(expense.description)}</p>
        <div class="expense-meta">
          <span class="expense-category">${escapeHtml(expense.category)}</span>
          <time datetime="${expense.date}">${formatDate(expense.date)}</time>
        </div>
      </div>
      <p class="expense-value">${formatCurrency(expense.amount)}</p>
      <button class="delete-button" type="button" data-delete-id="${escapeHtml(expense.id)}" aria-label="Delete ${escapeHtml(expense.description)}">Delete</button>
    </article>
  `).join("");
}

function formatCurrency(amount) {
  return currency.format(amount);
}

function formatDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(year, month - 1, day));
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMonthKey(date) {
  return date.slice(0, 7);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && getLocalDateString(date) === value;
}

function createId() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function showStatus(message) {
  statusMessage.textContent = message;
}
