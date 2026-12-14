"use strict";
const { month, today, view, categories, bills, budgets, linked } = state;
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const cash = (cents) =>
  (cents < 0 ? "−" : "") +
  "₹" +
  (Math.abs(cents) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const cents = (row) => Math.round(Number(row.amount) * 100);
const sum = (rows) => rows.reduce((n, r) => n + cents(r), 0);
const date = (iso) => new Date(iso + "T12:00:00");
const label = (iso, options) => date(iso).toLocaleDateString("en-GB", options);
const monthLabel = (m) => label(m + "-01", { month: "long", year: "numeric" });
const shift = (n) => {
  const d = date(month + "-01");
  d.setMonth(d.getMonth() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};
const colors = [
  "#4263ec",
  "#13a68c",
  "#f09649",
  "#a074e6",
  "#db6384",
  "#409fc8",
  "#9099ae",
  "#139273",
];
const color = (c) => colors[categories.indexOf(c)];
const spend = state.history.filter((r) => r.category !== "Income");
const inMonth = (rows, m = month) => rows.filter((r) => r.spent.startsWith(m));
const rows = inMonth(state.history);
const expenses = inMonth(spend);
const total = sum(expenses);
const income = sum(rows) - total;
const previous = sum(inMonth(spend, shift(-1)));
const breakdown = categories
  .slice(0, -1)
  .map((category) => ({
    category,
    value: sum(expenses.filter((r) => r.category === category)),
  }))
  .sort((a, b) => b.value - a.value);
const due = (b) =>
  month +
  "-" +
  String(
    Math.min(b.dueDay, new Date(...month.split("-").map(Number), 0).getDate()),
  ).padStart(2, "0");
const unpaid = bills.filter((b) => !b.paid);
const paths = {
  Overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Transactions: "M3 7h18l-4-4M21 17H3l4 4",
  Budgets: "M20 12a8 8 0 1 1-8-8v8z M15 2v7h7a8 8 0 0 0-7-7",
  Bills: "M5 3h14v18l-4-3-3 3-3-3-4 3z M9 8h6M9 12h4",
  Reports: "M4 20V10m8 10V4m8 16v-7",
  plus: "M12 5v14M5 12h14",
  next: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  close: "M6 6l12 12M6 18L18 6",
  up: "M5 19L19 5M7 5h12v12",
  down: "M19 5L5 19M5 7v12h12",
};
const icon = (key) =>
  `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
const link = (v, m = month) =>
  (state.demo ? "/demo" : "/") + "?view=" + v + "&month=" + m;
$("nav").innerHTML = Object.keys(paths)
  .slice(0, 5)
  .map(
    (v) =>
      `<a href="${link(v)}" ${view === v ? 'aria-current="page"' : ""}>${icon(v)}${v}</a>`,
  )
  .join("");
$("#actions").innerHTML =
  `<div class="picker"><a aria-label="Previous month" href="${link(view, shift(-1))}">${icon("back")}</a>
<label>${monthLabel(month)}<input aria-label="Choose month" type="month" value="${month}" min="1001-01" max="9998-12"></label>
<a aria-label="Next month" href="${link(view, shift(1))}">${icon("next")}</a></div>
<button data-open="${view === "Budgets" ? "budget" : view === "Bills" ? "bill" : "entry"}">${icon("plus")} Add ${view === "Budgets" ? "budget" : view === "Bills" ? "bill" : "transaction"}</button>`;
$(".picker input").onchange = (e) => {
  if (e.target.value) location.href = link(view, e.target.value);
};
const empty = (msg) => `<p class="empty">${msg}</p>`;
const metric = (name, n, detail, key) =>
  `<section class="metric"><div>${name}<i>${icon(key)}</i></div><strong>${cash(n)}</strong><small>${detail}</small></section>`;
const metrics = `<div class="metrics">${metric("Net cash flow", income - total, "Income less expenses", "Overview")}
${metric("Income", income, rows.length - expenses.length + (rows.length - expenses.length === 1 ? " deposit" : " deposits"), "down")}
${metric("Expenses", total, previous ? (total > previous ? "↑ " : "↓ ") + Math.abs(((total - previous) * 100) / previous).toFixed(1) + "% vs last month" : expenses.length + " payments", "up")}</div>`;
const months = Array.from({ length: 6 }, (_, i) => {
  const m = shift(i - 5),
    cost = sum(inMonth(spend, m));
  return { m, cost, earned: sum(inMonth(state.history, m)) - cost };
});
function trend() {
  const peak = Math.max(1, ...months.flatMap((m) => [m.cost, m.earned]));
  return `<section><h2>Cash flow <small><em></em> Income <em></em> Expenses</small></h2>
 <div class="plot">${months
   .map(
     ({
       m,
       cost,
       earned,
     }) => `<a href="${link("Reports", m)}" title="${m} · In ${cash(earned)} · Out ${cash(cost)}">
 <small>${cost ? "₹" + (cost / 100).toLocaleString("en-IN", { notation: "compact" }) : "–"}</small>
 <div style="height:${(Math.max(earned, cost) / peak) * 150 + 2}px"><b style="height:${(earned / peak) * 150}px"></b><b style="height:${(cost / peak) * 150}px"></b></div>
 ${label(m + "-01", { month: "short" })}</a>`,
   )
   .join("")}</div></section>`;
}
function ring() {
  let at = 0;
  const parts = breakdown.filter((b) => b.value);
  const stops = parts.map(({ category, value }) => {
    const start = at;
    at += (value / total) * 100;
    return color(category) + " " + start + "% " + at + "%";
  });
  return `<section><h2>Spending mix</h2><div class="mix"><div class="ring" style="background:${total ? "conic-gradient(" + stops.join(",") + ")" : "#edf0f6"}"><b>${parts.length}<small>categories</small></b></div>
 <div>${parts.map((b) => `<p><span><i style="background:${color(b.category)}"></i>${b.category}</span><b>${Math.round((100 * b.value) / total)}%</b></p>`).join("") || "Record an expense to see your breakdown."}</div></div></section>`;
}
function list(items) {
  return (
    items
      .map(
        (r) => `<button class="row" data-open="entry" data-id="${r.id}">
 <i style="color:${color(r.category)}">${icon(r.category === "Income" ? "down" : "up")}</i>
 <span>${escapeHtml(r.description)}<small>${label(r.spent, { day: "numeric", month: "short" })}</small></span>
 <small>${r.category}</small><b class="${r.category === "Income" ? "green" : ""}">${r.category === "Income" ? "+" : "−"}${cash(cents(r))}</b>${icon("next")}</button>`,
      )
      .join("") || empty("No matching transactions this month.")
  );
}
function limits() {
  return (
    budgets
      .map((b) => {
        const n = breakdown.find((x) => x.category === b.category).value,
          cap = cents(b);
        return `<button class="limit" data-open="budget" data-category="${b.category}"><b>${b.category}</b><span>${cash(n)} of ${cash(cap)}</span>
 <progress max="${cap}" value="${n}" style="--fill:${n > cap ? "#ce4259" : color(b.category)}"></progress>
 <small class="${n > cap ? "red" : ""}">${cash(Math.abs(cap - n))} ${n > cap ? "over" : "left"}</small></button>`;
      })
      .join("") ||
    empty("Set a monthly category limit to compare it with actual spending.")
  );
}
const fields = `<input type="hidden" name="_csrf" value="${state.token}"><input type="hidden" name="month" value="${month}">`;
const post = (url, text, confirmText = "") =>
  state.demo
    ? ""
    : `<form action="${url}" method="post" data-confirm="${confirmText}">${fields}<button class="${confirmText ? "quiet" : ""}">${text}</button></form>`;
function schedules() {
  return (
    bills
      .map(
        (
          b,
        ) => `<div class="bill"><span>${escapeHtml(b.label)}<small>${b.category} · ${due(b)}</small></span><b>${cash(cents(b))}</b>
 ${b.paid ? '<b class="green">Paid</b>' : month > today.slice(0, 7) ? "Upcoming" : post("/bill/" + b.id + "/pay", due(b) < today ? "Mark paid · overdue" : "Mark paid")}
 ${post("/bill/" + b.id + "/stop", "Stop", "Stop this schedule from the selected month? Recorded payments will stay.")}</div>`,
      )
      .join("") ||
    empty("Add a monthly bill to track its due date and payment status.")
  );
}
const sections = (a, b) => `<div class="pair">${a}${b}</div>`;
const panel = (title, content, v) =>
  `<section><h2>${title} ${v ? `<a href="${link(v)}">View all →</a>` : ""}</h2>${content}</section>`;
const options = (items) => items.map((c) => `<option>${c}</option>`).join("");
const page = $("#page");
switch (view) {
  case "Overview":
    page.innerHTML =
      metrics +
      sections(trend(), ring()) +
      sections(
        panel("Recent transactions", list(rows.slice(0, 5)), "Transactions"),
        panel("Budget progress", limits(), "Budgets"),
      ) +
      panel("Monthly bills", schedules(), "Bills");
    break;
  case "Transactions":
    page.innerHTML = `<section><div class="filters"><input type="search" placeholder="Search transactions" aria-label="Search"><select aria-label="Filter category"><option value="">All categories</option>${options(categories)}</select><button class="quiet">Export CSV</button></div><div id="results"></div></section>`;
    const filtered = () =>
      rows.filter(
        (r) =>
          (!$(".filters select").value ||
            r.category === $(".filters select").value) &&
          r.description
            .toLowerCase()
            .includes($(".filters input").value.toLowerCase()),
      );
    const refresh = () => ($("#results").innerHTML = list(filtered()));
    $(".filters").oninput = refresh;
    refresh();
    $(".filters button").onclick = () => {
      const csv = [
        "Date,Description,Category,Amount",
        ...filtered().map((r) => {
          const safe = r.description
            .replace(/^[\s]*[=+@-]/, (m) => "'" + m)
            .replaceAll('"', '""');
          return [
            r.spent,
            '"' + safe + '"',
            r.category,
            (((r.category === "Income" ? 1 : -1) * cents(r)) / 100).toFixed(2),
          ].join(",");
        }),
      ];
      const a = document.createElement("a");
      a.download = "outflow-" + month + ".csv";
      a.href = URL.createObjectURL(
        new Blob([csv.join("\r\n")], { type: "text/csv" }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    break;
  case "Budgets":
    const tracked = breakdown
      .filter((x) => budgets.some((b) => b.category === x.category))
      .reduce((n, b) => n + b.value, 0);
    page.innerHTML =
      sections(
        metric(
          "Planned",
          sum(budgets),
          budgets.length + " category limits",
          "Budgets",
        ),
        metric(
          "Available",
          sum(budgets) - tracked,
          "Across budgeted categories",
          "Reports",
        ),
      ) +
      panel("Monthly limits", limits()) +
      panel(
        "Outside your budget",
        breakdown
          .filter(
            (x) => x.value && !budgets.some((b) => b.category === x.category),
          )
          .map(
            (b) =>
              `<button class="limit" data-open="budget" data-category="${b.category}">${b.category} · ${cash(b.value)} <span>Set limit →</span></button>`,
          )
          .join("") || empty("No unbudgeted spending."),
      );
    break;
  case "Bills":
    page.innerHTML =
      sections(
        metric(
          "Due this month",
          sum(bills),
          bills.length + " recurring bills",
          "Bills",
        ),
        metric("Unpaid", sum(unpaid), unpaid.length + " remaining", "Reports"),
      ) + panel("Payment schedule", schedules());
    break;
  case "Reports":
    page.innerHTML =
      metrics +
      sections(trend(), ring()) +
      panel(
        "Six-month statement",
        `<div class="scroll"><table><thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead><tbody>${months.map((b) => `<tr><td>${b.m}</td><td>${cash(b.earned)}</td><td>${cash(b.cost)}</td><td>${cash(b.earned - b.cost)}</td></tr>`).join("")}</tbody></table></div>`,
      ) +
      panel(
        "Expenses by category",
        breakdown
          .map(
            (b) => `<p class="amount">${b.category}<b>${cash(b.value)}</b></p>`,
          )
          .join(""),
      );
}

if (state.demo) {
  $("#actions [data-open]").remove();
  document.querySelectorAll("[data-open]").forEach((b) => {
    b.disabled = true;
  });
  $(".filters")?.addEventListener("input", () =>
    document.querySelectorAll("[data-open]").forEach((b) => {
      b.disabled = true;
    }),
  );
}
document.addEventListener("submit", (event) => {
  const prompt = event.target.dataset.confirm;
  if (prompt && !confirm(prompt)) event.preventDefault();
});
const modal = $("dialog");
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-close]")) return modal.close();
  const trigger = event.target.closest("[data-open]");
  if (!trigger || state.demo) return;
  const { open, id, category } = trigger.dataset;
  const entry = rows.find((r) => String(r.id) === id);
  const limit = budgets.find((b) => b.category === category);
  const locked = entry && linked.includes(entry.id);
  const title =
    open === "entry"
      ? entry
        ? "Transaction details"
        : "Add transaction"
      : open === "bill"
        ? "New monthly bill"
        : "Category budget";
  const selectedDate = month === today.slice(0, 7) ? today : month + "-01";
  $("#editor").innerHTML =
    `<h2>${title}<button class="quiet" data-close aria-label="Close">${icon("close")}</button></h2>
 <form method="post" action="/${open === "entry" ? "save" : open}">${fields}
 ${entry ? `<input type="hidden" name="id" value="${entry.id}">` : ""}
 <fieldset ${locked ? "disabled" : ""}>
 ${open !== "budget" ? `<label>${open === "bill" ? "Bill name" : "Description"}<input name="${open === "bill" ? "label" : "description"}" required maxlength="${open === "bill" ? 60 : 100}" value="${escapeHtml(entry?.description || "")}"></label>` : ""}
 <label>Category<select name="category">${options(open === "entry" ? categories : categories.slice(0, -1))}</select></label>
 <label>Amount (₹)<input type="number" required name="amount" step="0.01" min="${open === "budget" ? 0 : 0.01}" max="9999999999.99" value="${entry?.amount ?? limit?.amount ?? ""}"></label>
 ${
   open === "entry"
     ? `<label>Date<input type="date" required name="spent" min="1001-01-01" max="${today}" value="${entry?.spent || selectedDate}"></label>`
     : open === "bill"
       ? '<label>Due day of month<input name="day" type="number" min="1" max="31" required></label><small>Starts in ' +
         monthLabel(month) +
         ". Shorter months use their last day. Mark paid to record an expense.</small>"
       : "<small>For " +
         monthLabel(month) +
         ". Enter zero to clear a limit.</small>"
 }
 </fieldset>${locked ? "<p>Recorded from Bills. Deleting this payment reopens the bill while its schedule is active.</p>" : "<button>Save</button>"}</form>
 ${entry ? post("/delete/" + entry.id, "Delete transaction", "Delete this transaction permanently?") : ""}`;
  $("#editor select").value = entry?.category || category || "Food";
  modal.showModal();
});
