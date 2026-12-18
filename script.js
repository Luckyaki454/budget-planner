
// ==============================
// 1. HTML ELEMENTS
// ==============================

const $ = id => document.getElementById(id);

const incomeForm = $("income-form");
const incomeInput = $("income-input");

const expenseForm = $("expense-form");
const expenseName = $("expense-name");
const expenseAmount = $("expense-amount");
const expenseCategory = $("expense-category");

const expenseSection = document.querySelector(".expense-section");
const expenseHeading = expenseSection.querySelector("h2");

const monthInput = $("budget-month");

const searchInput = $("search-expense");
const filterCategory = $("filter-category");
const sortExpenses = $("sort-expenses");

const limitForm = $("limit-form");
const limitCategory = $("limit-category");
const limitAmount = $("limit-amount");
const removeLimitButton = $("remove-limit");

const exportMonthlyButton = $("export-monthly");
const exportFilteredButton = $("export-filtered");


// ==============================
// 2. APPLICATION CONFIGURATION
// ==============================

const CATEGORIES = [
    {
        name: "Food & Groceries",
        color: "#2563eb",
        icon: "🍴"
    },
    {
        name: "Transportation",
        color: "#60a5fa",
        icon: "🚌"
    },
    {
        name: "Bills & Utilities",
        color: "#0e7490",
        icon: "▤"
    },
    {
        name: "Shopping",
        color: "#8b5cf6",
        icon: "🛍"
    },
    {
        name: "Entertainment",
        color: "#d97706",
        icon: "▶"
    },
    {
        name: "Others",
        color: "#64748b",
        icon: "•••"
    }
];

const validCategories = CATEGORIES.map(c => c.name);

const STORAGE_KEY = "personalBudgetPlannerV2";
const OLD_STORAGE_KEY = "personalBudgetPlanner";

let budgets = Object.create(null);
let activeMonth = getCurrentMonth();
let budget = createEmptyBudget();
let editingExpenseId = null;
let storageReadFailed = false;

const categoryViews = [];


// ==============================
// 3. HELPER FUNCTIONS
// ==============================

function getCurrentMonth() {
    const today = new Date();

    return today.getFullYear() + "-" +
        String(today.getMonth() + 1).padStart(2, "0");
}

function createEmptyBudget() {
    return {
        income: 0,
        expenses: [],
        nextExpenseId: 1,
        limits: Object.create(null)
    };
}

function formatCurrency(amount) {
    return amount.toLocaleString("en-PH", {
        style: "currency",
        currency: "PHP"
    });
}

function formatMonth(month) {
    return new Date(
        month + "-01T00:00:00"
    ).toLocaleDateString("en-PH", {
        month: "long",
        year: "numeric"
    });
}

function isValidMonth(month) {
    return (
        typeof month === "string" &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
        !month.startsWith("0000")
    );
}

function isValidMoney(amount, minimum) {
    return (
        Number.isFinite(amount) &&
        amount >= minimum &&
        Number.isSafeInteger(Math.round(amount * 100)) &&
        Math.abs(
            amount * 100 - Math.round(amount * 100)
        ) < 0.000001
    );
}

function getTotalCents(expenses) {
    return expenses.reduce(
        (sum, expense) =>
            sum + Math.round(expense.amount * 100),
        0
    );
}

function showMessage(id, message, isError = false) {
    $(id).textContent = message;
    $(id).style.color = isError ? "#dc2626" : "#15803d";

    if (id === "storage-message") {
        const indicator = document.querySelector(
            ".storage-indicator"
        );

        indicator.classList.toggle("saved", !isError);
        indicator.classList.toggle("failed", isError);
    }
}

function makeElement(tag, className = "", text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}


// ==============================
// 4. GENERATE CATEGORY CONTROLS
// ==============================

function populateCategories(select, defaultText, defaultValue) {
    select.replaceChildren();

    const first = makeElement("option", "", defaultText);

    first.value = defaultValue;
    select.appendChild(first);

    CATEGORIES.forEach(category => {
        const option = makeElement("option", "", category.name);

        option.value = category.name;
        select.appendChild(option);
    });

    select.value = defaultValue;
}

function initializeCategories() {
    populateCategories(
        expenseCategory,
        "Select a category",
        ""
    );

    populateCategories(
        limitCategory,
        "Select a category",
        ""
    );

    populateCategories(
        filterCategory,
        "All Categories",
        "all"
    );

    const container = $("categories");

    container.replaceChildren();
    categoryViews.length = 0;

    CATEGORIES.forEach(category => {
        const card = makeElement("div", "category");
        card.dataset.category = category.name;

        const header = makeElement("div", "category-header");

        const amount = makeElement(
            "span",
            "category-amount",
            "₱0.00"
        );

        header.append(
            makeElement("h3", "", category.name),
            amount
        );

        const track = makeElement("div", "progress-bar");
        track.setAttribute("aria-hidden", "true");

        const fill = makeElement("div", "progress-fill");
        fill.style.backgroundColor = category.color;

        track.appendChild(fill);

        const percentage = makeElement(
            "span",
            "category-percentage",
            "0.0%"
        );

        card.append(header, track, percentage);
        container.appendChild(card);

        categoryViews.push({
            amount,
            fill,
            percentage
        });
    });
}


// ==============================
// 5. VALIDATE SAVED DATA
// ==============================

function validateBudget(data) {
    if (
        !data ||
        !isValidMoney(data.income, 0) ||
        !Array.isArray(data.expenses)
    ) {
        throw new Error("Invalid budget data.");
    }

    const usedIds = new Set();
    let highestId = 0;

    data.expenses.forEach(expense => {
        if (
            !expense ||
            !Number.isSafeInteger(expense.id) ||
            expense.id <= 0 ||
            usedIds.has(expense.id) ||
            typeof expense.name !== "string" ||
            !expense.name.trim() ||
            expense.name.length > 100 ||
            !isValidMoney(expense.amount, 0.01) ||
            !validCategories.includes(expense.category)
        ) {
            throw new Error("Invalid expense record.");
        }

        usedIds.add(expense.id);
        highestId = Math.max(highestId, expense.id);
    });

    if (
        !Number.isSafeInteger(data.nextExpenseId) ||
        data.nextExpenseId <= highestId ||
        !Number.isSafeInteger(getTotalCents(data.expenses))
    ) {
        throw new Error("Invalid budget totals or IDs.");
    }

    const limits = Object.create(null);

    if (data.limits !== undefined) {
        if (
            !data.limits ||
            typeof data.limits !== "object" ||
            Array.isArray(data.limits)
        ) {
            throw new Error("Invalid budget limits.");
        }

        Object.entries(data.limits).forEach(
            ([category, amount]) => {
                if (
                    !validCategories.includes(category) ||
                    !isValidMoney(amount, 0.01)
                ) {
                    throw new Error("Invalid category limit.");
                }

                limits[category] = amount;
            }
        );
    }

    return {
        income: data.income,
        expenses: data.expenses,
        nextExpenseId: data.nextExpenseId,
        limits
    };
}


// ==============================
// 6. SAVE DATA
// ==============================

function saveData() {
    if (storageReadFailed) {
        showMessage(
            "storage-message",
            "Saved data could not be loaded. Changes are temporary.",
            true
        );

        return false;
    }

    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                version: 2,
                activeMonth,
                budgets
            })
        );

        showMessage(
            "storage-message",
            "All changes saved on this device."
        );

        return true;

    } catch (error) {
        console.error("Unable to save data:", error);

        showMessage(
            "storage-message",
            "Unable to save data. Changes are temporary.",
            true
        );

        return false;
    }
}

function saveCurrentBudget() {
    budgets[activeMonth] = budget;
    return saveData();
}


// ==============================
// 7. LOAD SAVED DATA
// ==============================

function loadData() {
    try {
        const savedData = localStorage.getItem(STORAGE_KEY);

        if (savedData !== null) {
            const parsed = JSON.parse(savedData);

            if (
                !parsed ||
                parsed.version !== 2 ||
                !isValidMonth(parsed.activeMonth) ||
                !parsed.budgets ||
                typeof parsed.budgets !== "object" ||
                Array.isArray(parsed.budgets)
            ) {
                throw new Error("Invalid monthly storage data.");
            }

            const restored = Object.create(null);

            Object.entries(parsed.budgets).forEach(
                ([month, savedBudget]) => {
                    if (!isValidMonth(month)) {
                        throw new Error("Invalid saved month.");
                    }

                    restored[month] = validateBudget(savedBudget);
                }
            );

            budgets = restored;
            activeMonth = parsed.activeMonth;

            showMessage(
                "storage-message",
                "Saved monthly budgets loaded successfully."
            );

            return;
        }

        // Support older single-budget records

        const oldData = localStorage.getItem(OLD_STORAGE_KEY);

        if (oldData !== null) {
            budgets[activeMonth] = validateBudget(
                JSON.parse(oldData)
            );

            if (saveData()) {
                showMessage(
                    "storage-message",
                    "Previous budget imported into " +
                    formatMonth(activeMonth) +
                    ". Original backup retained."
                );
            }
        }

    } catch (error) {
        console.error("Unable to load budget data:", error);

        storageReadFailed = true;

        showMessage(
            "storage-message",
            "Unable to load saved data. Existing records will not be overwritten.",
            true
        );
    }
}


// ==============================
// 8. MONTH SELECTION
// ==============================

function switchMonth(newMonth) {
    if (!isValidMonth(newMonth)) {
        monthInput.value = activeMonth;
        return;
    }

    if (newMonth === activeMonth) {
        return;
    }

    const savedLimit = budget.limits[limitCategory.value];

    const limitDraftChanged =
        limitAmount.validity.badInput ||
        (
            savedLimit === undefined
                ? limitAmount.value !== ""
                : limitAmount.value === "" ||
                  limitAmount.valueAsNumber !== savedLimit
        );

    const unfinished = (
        editingExpenseId !== null ||
        expenseName.value.trim() !== "" ||
        expenseAmount.value !== "" ||
        expenseCategory.value !== "" ||
        incomeInput.value !== "" ||
        limitDraftChanged
    );

    if (
        unfinished &&
        !confirm("Switch months and discard unsaved form changes?")
    ) {
        monthInput.value = activeMonth;
        return;
    }

    resetExpenseForm();
    resetFilters();

    incomeInput.value = "";

    [
        "income-message",
        "expense-message",
        "limit-message",
        "export-message"
    ].forEach(id => {
        $(id).textContent = "";
    });

    activeMonth = newMonth;
    budget = budgets[activeMonth] || createEmptyBudget();

    resetLimitForm();
    renderDashboard();
    saveData();
}

monthInput.addEventListener("change", () => {
    switchMonth(monthInput.value);
});


// ==============================
// 9. MONTHLY INCOME
// ==============================

incomeForm.addEventListener("submit", event => {
    event.preventDefault();

    const amount = incomeInput.valueAsNumber;

    if (!isValidMoney(amount, 0)) {
        showMessage(
            "income-message",
            "Please enter a valid income.",
            true
        );

        return;
    }

    budget.income = amount;

    const saved = saveCurrentBudget();

    incomeInput.value = "";
    renderDashboard();

    showMessage(
        "income-message",
        saved
            ? "Monthly income saved successfully!"
            : "Income updated temporarily. Saving failed.",
        !saved
    );
});


// ==============================
// 10. ADD OR UPDATE EXPENSE
// ==============================

expenseForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = expenseName.value.trim();
    const amount = expenseAmount.valueAsNumber;
    const category = expenseCategory.value;

    if (
        !name ||
        name.length > 100 ||
        !isValidMoney(amount, 0.01) ||
        !validCategories.includes(category)
    ) {
        showMessage(
            "expense-message",
            "Please enter valid expense details.",
            true
        );

        return;
    }

    let existing = null;

    if (editingExpenseId !== null) {
        existing = budget.expenses.find(
            expense => expense.id === editingExpenseId
        );

        if (!existing) {
            resetExpenseForm();

            showMessage(
                "expense-message",
                "Expense not found.",
                true
            );

            return;
        }
    }

    const previousCents = existing
        ? Math.round(existing.amount * 100)
        : 0;

    const newTotal =
        getTotalCents(budget.expenses) -
        previousCents +
        Math.round(amount * 100);

    if (!Number.isSafeInteger(newTotal)) {
        showMessage(
            "expense-message",
            "The expense total is too large.",
            true
        );

        return;
    }

    let message;
    let savedExpenseId;

    if (existing) {
        Object.assign(existing, {
            name,
            amount,
            category
        });

        savedExpenseId = existing.id;
        message = "Expense updated successfully!";

    } else {
        if (budget.nextExpenseId >= Number.MAX_SAFE_INTEGER) {
            showMessage(
                "expense-message",
                "Expense ID limit reached.",
                true
            );

            return;
        }

        savedExpenseId = budget.nextExpenseId++;

        budget.expenses.push({
            id: savedExpenseId,
            name,
            amount,
            category
        });

        message = "Expense added successfully!";
    }

    const saved = saveCurrentBudget();

    resetExpenseForm();
    renderDashboard();

    const isVisible = getFilteredExpenses().some(
        expense => expense.id === savedExpenseId
    );

    const notice = isVisible
        ? ""
        : " Clear your filters to see this expense.";

    showMessage(
        "expense-message",
        (
            saved
                ? message
                : "Expense changed temporarily. Saving failed."
        ) + notice,
        !saved
    );
});


// ==============================
// 11. SEARCH, FILTER AND SORT
// ==============================

function getFilteredExpenses() {
    const search = searchInput.value.trim().toLowerCase();
    const category = filterCategory.value;
    const sort = sortExpenses.value;

    const filtered = budget.expenses.filter(expense => {
        return (
            expense.name.toLowerCase().includes(search) &&
            (
                category === "all" ||
                expense.category === category
            )
        );
    });

    switch (sort) {
        case "oldest":
            filtered.sort((a, b) => a.id - b.id);
            break;

        case "highest":
            filtered.sort(
                (a, b) => b.amount - a.amount || b.id - a.id
            );
            break;

        case "lowest":
            filtered.sort(
                (a, b) => a.amount - b.amount || b.id - a.id
            );
            break;

        case "alphabetical":
            filtered.sort(
                (a, b) =>
                    a.name.localeCompare(
                        b.name,
                        "en",
                        { sensitivity: "base" }
                    ) || b.id - a.id
            );
            break;

        default:
            filtered.sort((a, b) => b.id - a.id);
    }

    return filtered;
}

function resetFilters() {
    searchInput.value = "";
    filterCategory.value = "all";
    sortExpenses.value = "newest";
}

searchInput.addEventListener("input", displayExpenses);
filterCategory.addEventListener("change", displayExpenses);
sortExpenses.addEventListener("change", displayExpenses);

$("clear-filters").addEventListener("click", () => {
    resetFilters();
    displayExpenses();
});


// ==============================
// 12. DISPLAY TRANSACTIONS
// ==============================

function displayExpenses() {
    const list = $("expense-list");
    list.replaceChildren();

    const filtered = getFilteredExpenses();

    $("expense-count").textContent =
        `Showing ${filtered.length} of ${budget.expenses.length} expenses`;

    $("filtered-total").textContent =
        formatCurrency(getTotalCents(filtered) / 100);

    $("empty-expenses").hidden = budget.expenses.length !== 0;

    $("no-results").hidden =
        budget.expenses.length === 0 ||
        filtered.length !== 0;

    filtered.forEach(expense => {
        const item = makeElement("div", "expense-item");

        const category = CATEGORIES.find(
            c => c.name === expense.category
        );

        // NEW: Category symbol

        const icon = makeElement(
            "span",
            "expense-icon-box",
            category ? category.icon : "₱"
        );

        icon.setAttribute("aria-hidden", "true");

        if (category) {
            icon.style.color = category.color;
        }

        // Transaction details

        const info = makeElement("div", "expense-info");

        info.append(
            makeElement("h3", "", expense.name),
            makeElement("p", "", expense.category)
        );

        const actions = makeElement("div", "expense-actions");

        const edit = makeElement("button", "edit-btn", "Edit");
        edit.type = "button";

        edit.setAttribute(
            "aria-label",
            "Edit expense: " + expense.name
        );

        edit.addEventListener("click", () => {
            editExpense(expense.id);
        });

        const del = makeElement("button", "delete-btn", "Delete");
        del.type = "button";

        del.setAttribute(
            "aria-label",
            "Delete expense: " + expense.name
        );

        del.addEventListener("click", () => {
            deleteExpense(expense.id);
        });

        actions.append(
            makeElement(
                "span",
                "expense-value",
                formatCurrency(expense.amount)
            ),
            edit,
            del
        );

        item.append(icon, info, actions);

        list.appendChild(item);
    });

    updateExportInfo(filtered);
}


// ==============================
// 13. EDIT AND RESET EXPENSE
// ==============================

function editExpense(id) {
    const expense = budget.expenses.find(
        expense => expense.id === id
    );

    if (!expense) {
        return;
    }

    editingExpenseId = id;

    expenseName.value = expense.name;
    expenseAmount.value = expense.amount;
    expenseCategory.value = expense.category;

    expenseHeading.textContent = "Edit Expense";

    $("expense-submit").textContent = "Save Changes";
    $("cancel-edit").hidden = false;

    expenseSection.classList.add("editing");

    $("expense-message").textContent = "";

    expenseName.focus();
}

function resetExpenseForm() {
    expenseForm.reset();

    editingExpenseId = null;

    expenseHeading.textContent = "Add Expense";

    $("expense-submit").textContent = "Add Expense";
    $("cancel-edit").hidden = true;

    expenseSection.classList.remove("editing");
}

$("cancel-edit").addEventListener("click", () => {
    resetExpenseForm();

    $("expense-message").textContent = "Editing cancelled.";
    $("expense-message").style.color = "#64748b";
});


// ==============================
// 14. DELETE EXPENSE
// ==============================

function deleteExpense(id) {
    const index = budget.expenses.findIndex(
        expense => expense.id === id
    );

    if (index === -1) {
        return;
    }

    if (!confirm(
        "Are you sure you want to delete " +
        budget.expenses[index].name + "?"
    )) {
        return;
    }

    budget.expenses.splice(index, 1);

    if (editingExpenseId === id) {
        resetExpenseForm();
    }

    const saved = saveCurrentBudget();

    renderDashboard();

    showMessage(
        "expense-message",
        saved
            ? "Expense deleted successfully!"
            : "Expense removed temporarily. Saving failed.",
        !saved
    );
}


// ==============================
// 15. FINANCIAL CALCULATIONS
// ==============================

function getFinancialSummary() {
    const incomeCents = Math.round(budget.income * 100);
    const totalCents = getTotalCents(budget.expenses);

    const categoryTotals = CATEGORIES.map(category => {
        const cents = getTotalCents(
            budget.expenses.filter(
                expense => expense.category === category.name
            )
        );

        return {
            name: category.name,
            color: category.color,
            cents,
            percentage: totalCents > 0
                ? cents / totalCents * 100
                : 0
        };
    });

    return {
        incomeCents,
        totalCents,
        balanceCents: incomeCents - totalCents,
        categoryTotals
    };
}


// ==============================
// 16. UPDATE SUMMARY CARDS
// ==============================

function updateSummary(summary) {
    $("monthly-income").textContent =
        formatCurrency(summary.incomeCents / 100);

    $("total-expenses").textContent =
        formatCurrency(summary.totalCents / 100);

    $("remaining-balance").textContent =
        formatCurrency(summary.balanceCents / 100);

    $("remaining-balance").classList.toggle(
        "negative",
        summary.balanceCents < 0
    );

    // NEW: Balance card progress indicator

    const remainingPercent = summary.incomeCents > 0
        ? summary.balanceCents / summary.incomeCents * 100
        : 0;

    $("balance-progress").style.width =
        Math.max(0, Math.min(100, remainingPercent)) + "%";

    if (summary.balanceCents < 0) {
        $("balance-caption").textContent =
            "Overspent by " +
            formatCurrency(-summary.balanceCents / 100);

    } else if (summary.incomeCents === 0) {
        $("balance-caption").textContent = "No income recorded";

    } else {
        $("balance-caption").textContent =
            remainingPercent.toFixed(1) + "% of income remaining";
    }

    categoryViews.forEach((view, index) => {
        const category = summary.categoryTotals[index];

        view.amount.textContent =
            formatCurrency(category.cents / 100);

        view.percentage.textContent =
            category.percentage.toFixed(1) + "%";

        view.fill.style.width =
            category.percentage + "%";
    });
}


// ==============================
// 17. EXPENSE DISTRIBUTION CHART
// ==============================

function updateExpenseChart(summary) {
    $("donut-total").textContent =
        formatCurrency(summary.totalCents / 100);

    $("chart-empty").hidden = summary.totalCents !== 0;

    const legend = $("chart-legend");
    legend.replaceChildren();

    const nonzero = summary.categoryTotals.filter(
        category => category.cents > 0
    );

    let cumulativeCents = 0;

    const stops = nonzero.map((category, index) => {
        const start =
            cumulativeCents / summary.totalCents * 100;

        cumulativeCents += category.cents;

        const end = index === nonzero.length - 1
            ? 100
            : cumulativeCents / summary.totalCents * 100;

        return `${category.color} ${start}% ${end}%`;
    });

    if (nonzero.length === 0) {
        $("expense-donut").style.background = "var(--border)";

    } else if (nonzero.length === 1) {
        $("expense-donut").style.background = nonzero[0].color;

    } else {
        $("expense-donut").style.background =
            `conic-gradient(${stops.join(", ")})`;
    }

    summary.categoryTotals.forEach(category => {
        const item = makeElement("li", "legend-item");

        const dot = makeElement("span", "legend-dot");
        dot.style.backgroundColor = category.color;
        dot.setAttribute("aria-hidden", "true");

        const value = makeElement(
            "span",
            "legend-value",
            formatCurrency(category.cents / 100)
        );

        value.appendChild(
            makeElement(
                "span",
                "legend-percent",
                category.percentage.toFixed(1) + "%"
            )
        );

        item.append(
            dot,
            makeElement("span", "", category.name),
            value
        );

        legend.appendChild(item);
    });
}


// ==============================
// 18. FINANCIAL COMPARISON CHART
// ==============================

function updateComparisonChart(summary) {
    const {
        incomeCents,
        totalCents,
        balanceCents
    } = summary;

    const rows = [
        {
            name: "Monthly Income",
            cents: incomeCents,
            color: "#2563eb"
        },
        {
            name: "Total Expenses",
            cents: totalCents,
            color: "#94a3b8"
        },
        {
            name: "Remaining Balance",
            cents: balanceCents,
            color: balanceCents < 0 ? "#dc2626" : "#15803d"
        }
    ];

    const min = Math.min(0, balanceCents);

    const max = Math.max(
        0,
        incomeCents,
        totalCents,
        balanceCents
    );

    const range = max - min || 1;
    const zero = -min / range * 100;

    const chart = $("financial-bars");
    chart.replaceChildren();

    rows.forEach(row => {
        const item = makeElement("div", "bar-row");
        const heading = makeElement("div", "bar-heading");

        heading.append(
            makeElement("span", "", row.name),
            makeElement(
                "span",
                row.cents < 0 ? "negative" : "",
                formatCurrency(row.cents / 100)
            )
        );

        const track = makeElement("div", "bar-track");
        track.setAttribute("aria-hidden", "true");

        const fill = makeElement("div", "bar-fill");

        fill.style.backgroundColor = row.color;

        fill.style.left =
            (Math.min(0, row.cents) - min) / range * 100 + "%";

        fill.style.width =
            Math.abs(row.cents) / range * 100 + "%";

        const baseline = makeElement("div", "zero-line");
        baseline.style.left = zero + "%";

        track.append(fill, baseline);
        item.append(heading, track);
        chart.appendChild(item);
    });

    $("chart-scale").textContent =
        "Shared scale: " +
        formatCurrency(min / 100) +
        " to " +
        formatCurrency(max / 100) +
        ". The line marks zero.";

    const insight = $("chart-insight");

    insight.classList.toggle("negative", balanceCents < 0);

    if (incomeCents === 0 && totalCents === 0) {
        insight.textContent =
            "Add income or expenses to see your financial overview.";

    } else if (balanceCents < 0) {
        insight.textContent =
            "Expenses exceed your recorded income by " +
            formatCurrency(-balanceCents / 100) + ".";

    } else {
        insight.textContent =
            (totalCents / incomeCents * 100).toFixed(1) +
            "% of your recorded income has been spent.";
    }
}


// ==============================
// 19. BUDGET LIMIT MANAGEMENT
// ==============================

function syncLimitForm() {
    const currentLimit = budget.limits[limitCategory.value];

    limitAmount.value = currentLimit !== undefined
        ? currentLimit
        : "";

    removeLimitButton.disabled =
        currentLimit === undefined;
}

function resetLimitForm() {
    limitForm.reset();
    limitCategory.value = "";
    syncLimitForm();
}

limitCategory.addEventListener("change", () => {
    syncLimitForm();
    $("limit-message").textContent = "";
});

limitForm.addEventListener("submit", event => {
    event.preventDefault();

    const category = limitCategory.value;
    const amount = limitAmount.valueAsNumber;

    if (
        !validCategories.includes(category) ||
        !isValidMoney(amount, 0.01)
    ) {
        showMessage(
            "limit-message",
            "Select a category and enter a positive spending limit.",
            true
        );

        return;
    }

    budget.limits[category] = amount;

    const saved = saveCurrentBudget();

    syncLimitForm();
    renderDashboard();

    showMessage(
        "limit-message",
        saved
            ? category + " budget limit saved successfully!"
            : "Limit updated temporarily. Saving failed.",
        !saved
    );
});

removeLimitButton.addEventListener("click", () => {
    const category = limitCategory.value;

    if (
        !validCategories.includes(category) ||
        budget.limits[category] === undefined
    ) {
        return;
    }

    if (!confirm(
        "Remove the spending limit for " + category + "?"
    )) {
        return;
    }

    delete budget.limits[category];

    const saved = saveCurrentBudget();

    syncLimitForm();
    renderDashboard();

    showMessage(
        "limit-message",
        saved
            ? "Budget limit removed successfully!"
            : "Limit removed temporarily. Saving failed.",
        !saved
    );
});


// ==============================
// 20. CALCULATE BUDGET STATUS
// ==============================

function getLimitStatus(category, spentCents) {
    const limit = budget.limits[category];

    if (limit === undefined) {
        return {
            configured: false,
            percentage: 0,
            className: "neutral",
            message: "No limit set"
        };
    }

    const limitCents = Math.round(limit * 100);
    const remainingCents = limitCents - spentCents;
    const percentage = spentCents / limitCents * 100;

    let className;
    let message;

    if (spentCents > limitCents) {
        className = "danger";
        message = "Over budget";

    } else if (spentCents === limitCents) {
        className = "danger";
        message = "Limit reached";

    } else if (percentage >= 80) {
        className = "warning";
        message = "Approaching limit";

    } else {
        className = "safe";
        message = "Within budget";
    }

    return {
        configured: true,
        limitCents,
        remainingCents,
        percentage,
        className,
        message
    };
}


// ==============================
// 21. DISPLAY BUDGET LIMITS
// ==============================

function displayBudgetLimits(summary) {
    const list = $("limit-list");
    list.replaceChildren();

    let configured = 0;
    let warning = 0;
    let reached = 0;
    let exceeded = 0;

    summary.categoryTotals.forEach(category => {
        const status = getLimitStatus(
            category.name,
            category.cents
        );

        if (status.configured) {
            configured++;

            if (status.remainingCents < 0) {
                exceeded++;

            } else if (status.remainingCents === 0) {
                reached++;

            } else if (status.className === "warning") {
                warning++;
            }
        }

        const card = makeElement(
            "div",
            "limit-card " + status.className
        );

        const title = makeElement("h3", "", category.name);

        const values = makeElement("div", "limit-values");

        values.append(
            makeElement(
                "span",
                "",
                "Spent: " + formatCurrency(category.cents / 100)
            ),

            makeElement(
                "strong",
                "",
                status.configured
                    ? "Limit: " +
                      formatCurrency(status.limitCents / 100)
                    : "No limit"
            )
        );

        const track = makeElement("div", "limit-track");
        track.setAttribute("aria-hidden", "true");

        const fill = makeElement("div", "limit-fill");

        fill.style.width =
            Math.min(100, status.percentage) + "%";

        track.appendChild(fill);

        const footer = makeElement("div", "limit-footer");

        footer.append(
            makeElement(
                "span",
                "",
                status.configured
                    ? status.percentage.toFixed(1) + "% used"
                    : "Not configured"
            ),
            makeElement("span", "limit-status", status.message)
        );

        let remainingText;

        if (!status.configured) {
            remainingText =
                "Set a limit to monitor this category.";

        } else if (status.remainingCents < 0) {
            remainingText =
                "Exceeded by " +
                formatCurrency(-status.remainingCents / 100);

        } else {
            remainingText =
                formatCurrency(status.remainingCents / 100) +
                " remaining in this category";
        }

        const remaining = makeElement(
            "p",
            "limit-remaining",
            remainingText
        );

        const configure = makeElement(
            "button",
            "configure-limit",
            status.configured ? "Edit limit" : "Set limit"
        );

        configure.type = "button";

        configure.setAttribute(
            "aria-label",
            (status.configured ? "Edit limit for " : "Set limit for ") +
            category.name
        );

        configure.addEventListener("click", () => {
            limitCategory.value = category.name;
            syncLimitForm();
            $("limit-message").textContent = "";
            limitAmount.focus();
        });

        card.append(
            title,
            values,
            track,
            footer,
            remaining,
            configure
        );

        list.appendChild(card);
    });

    updateBudgetAlert(
        configured,
        warning,
        reached,
        exceeded
    );
}

function updateBudgetAlert(configured, warning, reached, exceeded) {
    const alert = $("budget-alert");

    alert.className = "budget-alert";

    if (configured === 0) {
        alert.textContent =
            "No spending limits configured. Set your first category limit.";

        return;
    }

    const details =
        `${configured} of ${CATEGORIES.length} categories have limits. ` +
        `${exceeded} over budget, ${reached} at the limit, ` +
        `${warning} approaching the limit.`;

    if (exceeded > 0 || reached > 0) {
        alert.classList.add("danger");
        alert.textContent = "Spending Alert: " + details;

    } else if (warning > 0) {
        alert.classList.add("warning");
        alert.textContent = "Budget Warning: " + details;

    } else {
        alert.classList.add("safe");
        alert.textContent =
            "All configured categories are within budget. " +
            details;
    }
}


// ==============================
// 22. MONTHLY BUDGET HISTORY
// ==============================

function displayHistory() {
    const list = $("history-list");
    list.replaceChildren();

    const months = Object.keys(budgets).sort().reverse();

    $("empty-history").hidden = months.length !== 0;

    months.forEach(month => {
        const savedBudget = budgets[month];
        const total = getTotalCents(savedBudget.expenses);

        const balance =
            Math.round(savedBudget.income * 100) - total;

        const item = makeElement("button", "history-item");
        item.type = "button";

        if (month === activeMonth) {
            item.classList.add("active");
            item.setAttribute("aria-current", "true");
        }

        const info = makeElement("span", "history-info");

        info.append(
            makeElement(
                "span",
                "history-month",
                formatMonth(month)
            ),

            makeElement(
                "span",
                "history-details",
                "Income: " +
                formatCurrency(savedBudget.income) +
                " | Expenses: " +
                formatCurrency(total / 100)
            ),

            makeElement(
                "span",
                "history-details",
                Object.keys(savedBudget.limits).length +
                " category limits configured"
            )
        );

        const summary = makeElement("span", "history-summary");

        const value = makeElement(
            "span",
            "history-balance",
            formatCurrency(balance / 100)
        );

        value.classList.toggle("negative", balance < 0);

        summary.append(
            makeElement("span", "history-details", "Remaining Balance"),
            value
        );

        item.append(info, summary);

        item.addEventListener("click", () => {
            switchMonth(month);
        });

        list.appendChild(item);
    });
}


// ==============================
// 23. CSV EXPORT
// ==============================

function updateExportInfo(filtered) {
    $("export-month").textContent = formatMonth(activeMonth);

    $("export-details").textContent =
        `${budget.expenses.length} total expenses | ` +
        `${filtered.length} matching records | Filtered total: ` +
        formatCurrency(getTotalCents(filtered) / 100);

    exportFilteredButton.disabled = filtered.length === 0;

    $("export-message").textContent = "";
}

function safeCsvText(value) {
    let text = String(value ?? "");

    if (
        /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text) ||
        /^[\t\r\n]/.test(text)
    ) {
        text = "'" + text;
    }

    return text;
}

function escapeCSV(value) {
    return '"' +
        String(value ?? "").replace(/"/g, '""') +
        '"';
}

function centsToCSV(cents) {
    const sign = cents < 0 ? "-" : "";
    const absolute = Math.abs(cents);
    const pesos = Math.floor(absolute / 100);
    const centavos = String(absolute % 100).padStart(2, "0");

    return sign + pesos + "." + centavos;
}

function convertToCSV(rows) {
    return rows.map(
        row => row.map(escapeCSV).join(",")
    ).join("\r\n");
}

function downloadCSV(filename, rows) {
    const blob = new Blob(
        ["\uFEFF", convertToCSV(rows)],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    link.hidden = true;

    document.body.appendChild(link);

    try {
        link.click();

    } finally {
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
}

function getCSVHeader() {
    return [
        "Budget Month",
        "Record Type",
        "Expense ID",
        "Name",
        "Category",
        "Amount (PHP)"
    ];
}

function createExpenseCSVRow(expense) {
    return [
        activeMonth,
        "Expense",
        expense.id,
        safeCsvText(expense.name),
        safeCsvText(expense.category),
        centsToCSV(Math.round(expense.amount * 100))
    ];
}

function exportMonthlyBudget() {
    const summary = getFinancialSummary();

    const rows = [
        getCSVHeader(),

        [
            activeMonth,
            "Summary",
            "",
            "Monthly Income",
            "",
            centsToCSV(summary.incomeCents)
        ],

        [
            activeMonth,
            "Summary",
            "",
            "Total Expenses",
            "",
            centsToCSV(summary.totalCents)
        ],

        [
            activeMonth,
            "Summary",
            "",
            "Remaining Balance",
            "",
            centsToCSV(summary.balanceCents)
        ]
    ];

    [...budget.expenses]
        .sort((a, b) => b.id - a.id)
        .forEach(expense => {
            rows.push(createExpenseCSVRow(expense));
        });

    const filename = `budget-${activeMonth}.csv`;

    try {
        downloadCSV(filename, rows);

        showMessage(
            "export-message",
            "Download requested: " + filename
        );

    } catch (error) {
        console.error("CSV export failed:", error);

        showMessage(
            "export-message",
            "Unable to export monthly budget.",
            true
        );
    }
}

function exportFilteredExpenses() {
    const filtered = getFilteredExpenses();

    if (filtered.length === 0) {
        showMessage(
            "export-message",
            "No matching expenses to export.",
            true
        );

        return;
    }

    const rows = [
        getCSVHeader(),
        ...filtered.map(createExpenseCSVRow)
    ];

    const filename = `expenses-filtered-${activeMonth}.csv`;

    try {
        downloadCSV(filename, rows);

        showMessage(
            "export-message",
            "Download requested: " + filename +
            ` (${filtered.length} records)`
        );

    } catch (error) {
        console.error("CSV export failed:", error);

        showMessage(
            "export-message",
            "Unable to export filtered expenses.",
            true
        );
    }
}

exportMonthlyButton.addEventListener(
    "click",
    exportMonthlyBudget
);

exportFilteredButton.addEventListener(
    "click",
    exportFilteredExpenses
);


// ==============================
// 24. NEW: SIDEBAR NAVIGATION
// ==============================

function updateNavigation() {
    const links = document.querySelectorAll(".nav-link");

    const requested = window.location.hash || "#overview";

    const current = [...links].some(
        link => link.getAttribute("href") === requested
    ) ? requested : "#overview";

    links.forEach(link => {
        const active = link.getAttribute("href") === current;

        link.classList.toggle("active", active);

        if (active) {
            link.setAttribute("aria-current", "location");

        } else {
            link.removeAttribute("aria-current");
        }
    });
}

window.addEventListener("hashchange", updateNavigation);


// ==============================
// 25. RENDER DASHBOARD
// ==============================

function renderDashboard() {
    monthInput.value = activeMonth;

    $("selected-month").textContent =
        "Viewing " + formatMonth(activeMonth);

    const summary = getFinancialSummary();

    displayExpenses();
    updateSummary(summary);
    updateExpenseChart(summary);
    updateComparisonChart(summary);
    displayBudgetLimits(summary);
    displayHistory();
}


// ==============================
// 26. INITIALIZE APPLICATION
// ==============================

initializeCategories();

loadData();

budget = budgets[activeMonth] || createEmptyBudget();

resetFilters();
resetLimitForm();

renderDashboard();

updateNavigation();
