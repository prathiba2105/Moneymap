
const LS_KEY = "bt_transactions_v1";
const BUDGET_KEY = "bt_monthly_budget_v1";

const qs = (sel) => document.querySelector(sel);
const qsa = (sel) => Array.from(document.querySelectorAll(sel));

const fmt = (n) => "₹" + (Number(n)||0).toLocaleString(undefined, {maximumFractionDigits:2});

// State
let transactions = [];
let chart;

// Load state
function load(){
  const raw = localStorage.getItem(LS_KEY);
  transactions = raw ? JSON.parse(raw) : sampleSeed();
  save(); // ensure consistent
}

// Save state
function save(){
  localStorage.setItem(LS_KEY, JSON.stringify(transactions));
}

// Sample data
function sampleSeed(){
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth()+1).padStart(2,"0");
  return [
    {id:cid(), type:"income", date:`${y}-${m}-01`, desc:"Salary", amount:40000, category:"Salary"},
    {id:cid(), type:"expense", date:`${y}-${m}-02`, desc:"Groceries", amount:2500, category:"Food"},
    {id:cid(), type:"expense", date:`${y}-${m}-05`, desc:"Bus Pass", amount:900, category:"Transport"},
    {id:cid(), type:"expense", date:`${y}-${m}-06`, desc:"Rent", amount:12000, category:"Rent"},
    {id:cid(), type:"expense", date:`${y}-${m}-10`, desc:"Electricity Bill", amount:1800, category:"Bills"},
  ];
}

function cid(){ return Math.random().toString(36).slice(2,9) }

// UI Binding
document.addEventListener("DOMContentLoaded", () => {
  load();
  initForm();
  initFilters();
  initActions();
  render();
});

function initForm(){
  const form = qs("#txForm");
  const date = qs("#date");
  date.valueAsDate = new Date();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const type = qs("#type").value;
    const desc = qs("#desc").value.trim();
    const amount = parseFloat(qs("#amount").value);
    const category = qs("#category").value;
    const dt = qs("#date").value;

    if(!desc || !dt || isNaN(amount) || amount < 0){ return alert("Please fill all fields with valid values."); }

    transactions.push({ id:cid(), type, date:dt, desc, amount, category });
    save();
    form.reset();
    qs("#date").valueAsDate = new Date();
    render();
  });
}

function initFilters(){
  const m = qs("#filterMonth");
  const now = new Date();
  m.value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;

  qs("#resetFilters").addEventListener("click", () => {
    qs("#search").value = "";
    m.value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
    render();
  });

  qs("#search").addEventListener("input", render);
  m.addEventListener("change", render);

  // Budget
  const budget = localStorage.getItem(BUDGET_KEY);
  if(budget){
    qs("#budget").value = budget;
  }
  qs("#saveBudget").addEventListener("click", () => {
    const val = parseFloat(qs("#budget").value);
    if(isNaN(val) || val < 0) return alert("Enter a valid monthly budget.");
    localStorage.setItem(BUDGET_KEY, String(val));
    renderBudgetBar(val);
  });
}

function initActions(){
  qs("#clearAll").addEventListener("click", () => {
    if(confirm("Delete ALL transactions? This cannot be undone.")){
      transactions = [];
      save();
      render();
    }
  });

  qs("#exportCsv").addEventListener("click", () => {
    const rows = [["Date","Type","Description","Category","Amount"]];
    filtered().forEach(t => rows.push([t.date, t.type, t.desc, t.category, t.amount]));
    const csv = rows.map(r => r.map(escapeCsv).join(",")).join("\n");
    downloadText("transactions.csv", csv);
  });

  qs("#exportJson").addEventListener("click", () => {
    downloadText("budget-tracker-data.json", JSON.stringify(transactions, null, 2));
  });

  qs("#importJson").addEventListener("click", () => qs("#fileInput").click());
  qs("#fileInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try{
        const data = JSON.parse(reader.result);
        if(!Array.isArray(data)) throw new Error("Invalid JSON format");
        transactions = data;
        save();
        render();
      }catch(err){
        alert("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
  });
}

function escapeCsv(v){
  const s = String(v ?? "");
  if(s.includes(",") || s.includes("\"") || s.includes("\n")){
    return `"${s.replace(/"/g,'""')}"`;
  }
  return s;
}

function downloadText(filename, text){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type: "text/plain"}));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function filtered(){
  const month = qs("#filterMonth").value; // yyyy-mm
  const q = qs("#search").value.toLowerCase().trim();
  return transactions.filter(t => {
    const inMonth = !month || t.date.startsWith(month);
    const qmatch = !q || [t.desc, t.category, t.type].some(x => String(x).toLowerCase().includes(q));
    return inMonth && qmatch;
  }).sort((a,b) => a.date.localeCompare(b.date));
}

function render(){
  renderList();
  renderTotals();
  renderPie();
  renderBudgetBar();
}

function renderList(){
  const wrap = qs("#txList");
  wrap.innerHTML = "";
  const list = filtered();
  if(list.length === 0){
    wrap.innerHTML = `<div class="muted small" style="padding:8px">No transactions found for filters.</div>`;
    return;
  }

  list.forEach(t => {
    const row = document.createElement("div");
    row.className = "tx";
    row.innerHTML = `
      <span>${t.date}</span>
      <span>${t.desc}</span>
      <span>${t.category}</span>
      <span><span class="badge ${t.type}">${t.type}</span></span>
      <span class="right">${fmt(t.amount)}</span>
      <span class="center">
        <button class="btn" data-edit="${t.id}">Edit</button>
        <button class="btn danger" data-del="${t.id}">Delete</button>
      </span>
    `;
    wrap.appendChild(row);
  });

  wrap.addEventListener("click", (e) => {
    const delId = e.target.getAttribute("data-del");
    const editId = e.target.getAttribute("data-edit");
    if(delId){
      if(confirm("Delete this transaction?")){
        transactions = transactions.filter(x => x.id !== delId);
        save(); render();
      }
    }else if(editId){
      const t = transactions.find(x => x.id === editId);
      if(!t) return;
      const desc = prompt("Description:", t.desc); if(desc === null) return;
      const amount = parseFloat(prompt("Amount:", t.amount)); if(isNaN(amount)) return;
      const category = prompt("Category:", t.category) || t.category;
      const type = prompt("Type (income/expense):", t.type) || t.type;
      const date = prompt("Date (YYYY-MM-DD):", t.date) || t.date;
      Object.assign(t, {desc, amount, category, type, date});
      save(); render();
    }
  }, {once:true}); // rebind each render
}

function renderTotals(){
  const list = filtered();
  const income = list.filter(t => t.type==="income").reduce((s,t)=>s+t.amount,0);
  const expense = list.filter(t => t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const balance = income - expense;
  qs("#totalIncome").textContent = fmt(income);
  qs("#totalExpense").textContent = fmt(expense);
  qs("#balance").textContent = fmt(balance);
}

function renderPie(){
  const list = filtered().filter(t => t.type==="expense");
  const byCat = {};
  list.forEach(t => byCat[t.category] = (byCat[t.category]||0)+t.amount);
  const labels = Object.keys(byCat);
  const data = Object.values(byCat);

  const ctx = qs("#pieChart").getContext("2d");
  if(chart){ chart.destroy(); }
  chart = new Chart(ctx, {
    type: "pie",
    data: {
      labels,
      datasets: [{ data }]
    },
    options: {
      plugins: {
        legend: { position: "bottom", labels: { color: "#e7ecf3" } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${fmt(ctx.parsed)}` } }
      }
    }
  });
}

function renderBudgetBar(budgetVal){
  const list = filtered().filter(t => t.type==="expense");
  const spent = list.reduce((s,t)=>s+t.amount,0);
  const budget = typeof budgetVal === "number" ? budgetVal : parseFloat(localStorage.getItem(BUDGET_KEY) || "0");
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const bar = qs("#budgetBar");
  bar.style.width = `${pct}%`;
  bar.style.background = spent > budget && budget > 0 ? "var(--danger)" : "var(--ok)";
  qs("#budgetText").textContent = budget > 0 ? `Spent ${fmt(spent)} of ${fmt(budget)} (${pct}%)` : "Set a monthly budget to track usage";
}

// Utility
