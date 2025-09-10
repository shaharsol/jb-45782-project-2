const COINS_LIMIT = 100;
const STORAGE_KEY = "reports.selected.symbols";
const MORE_INFO_CACHE_MS = 2 * 60 * 1000;

const API_KEY = "212c65d1d99a72770a3fe432a02c2e0208071f610f85ee1dcbf27ca2c68e9f72";
const COINCAP_LIST_URL = `https://rest.coincap.io/v3/assets?apiKey=${API_KEY}`;
const COINCAP_COIN_URL = (id) => `https://rest.coincap.io/v3/assets/${id}?apiKey=${API_KEY}`;
const PRICES_URL = (symbolsCSV) =>
  `https://min-api.cryptocompare.com/data/pricemulti?fsyms=${symbolsCSV}&tsyms=USD`;

let allCoins = [];
let selectedSymbols = [];
let moreInfoCache = {};
let currentView = "coins";

let chart = null;
let chartTimer = null;

let pageSize = 100;
let currentPage = 1;


function showLoading(show) {
  const msg = document.getElementById("loading-message");
  if (!msg) return;
  if (show) msg.classList.remove("d-none");
  else msg.classList.add("d-none");
}

/* Minimal HTML escape */
function escapeHtml(str) {
  str = String(str == null ? "" : str);
  str = str.replace(/&/g, "&amp;");
  str = str.replace(/</g, "&lt;");
  return str;
}

function saveSelected() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedSymbols));
}

function loadSelected() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (Array.isArray(arr)) return arr.slice(0, 5).map((s) => String(s).toUpperCase());
  } catch (e) {}
  return [];
}

document.addEventListener("DOMContentLoaded", initApp);

function initApp() {

  const navHome    = document.getElementById("nav-home");
  const navCoins   = document.getElementById("nav-coins");
  const navReports = document.getElementById("nav-reports");
  const navAbout   = document.getElementById("nav-about");

  if (navHome)    navHome.addEventListener("click",   function(e){ e.preventDefault(); switchView("coins");   });
  if (navCoins)   navCoins.addEventListener("click",  function(e){ e.preventDefault(); switchView("coins");   });
  if (navReports) navReports.addEventListener("click",function(e){ e.preventDefault(); switchView("reports"); });
  if (navAbout)   navAbout.addEventListener("click",  function(e){ e.preventDefault(); switchView("about");   });

  const searchForm = document.getElementById("search-form");
  if (searchForm) {
    searchForm.addEventListener("submit", function(e) {
      e.preventDefault();
      currentPage = 1;
      renderCoins();
    });
  }
const searchInput = document.getElementById("search-input");
if (searchInput) {
  const onSearchChange = function () {
    currentPage = 1;
    renderCoins();
  };

  searchInput.addEventListener("input", onSearchChange);
  searchInput.addEventListener("search", onSearchChange);
}
  const onlySel = document.getElementById("only-selected");
  if (onlySel) {
    onlySel.addEventListener("change", function() {
      currentPage = 1;
      renderCoins();
    });
  }

  const limitConfirm = document.getElementById("limit-confirm");
  if (limitConfirm) limitConfirm.addEventListener("click", onConfirmReplace);

 
  const pageSizeEl = document.getElementById("page-size");
  if (pageSizeEl) {
    pageSizeEl.addEventListener("change", function(e) {
      pageSize = Number(e.target.value);
      currentPage = 1;
      renderCoins();
    });
    pageSize = Number(pageSizeEl.value || 100);
  }
  const prevBtn = document.getElementById("prev-page");
  const nextBtn = document.getElementById("next-page");
  if (prevBtn) prevBtn.addEventListener("click", function() {
    if (currentPage > 1) { currentPage--; renderCoins(); }
  });
  if (nextBtn) nextBtn.addEventListener("click", function() {
    const totalPages = computeTotalPages();
    if (currentPage < totalPages) { currentPage++; renderCoins(); }
  });

  selectedSymbols = loadSelected();
  switchView("coins");
  loadCoins();
}

function switchView(view) {
  currentView = view;

  const navCoins   = document.getElementById("nav-coins");
  const navReports = document.getElementById("nav-reports");
  const navAbout   = document.getElementById("nav-about");

  if (navCoins)   navCoins.classList.remove("active");
  if (navReports) navReports.classList.remove("active");
  if (navAbout)   navAbout.classList.remove("active");

  if (view === "coins"   && navCoins)   navCoins.classList.add("active");
  if (view === "reports" && navReports) navReports.classList.add("active");
  if (view === "about"   && navAbout)   navAbout.classList.add("active");

  document.getElementById("coins-section").classList.toggle("d-none", view !== "coins");
  document.getElementById("reports-section").classList.toggle("d-none", view !== "reports");
  document.getElementById("about-section").classList.toggle("d-none", view !== "about");

  if (view === "reports") startReports();
  else stopReports();
}

async function loadCoins() {
  try {
    showLoading(true); 
    const res = await fetch(COINCAP_LIST_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    const items = Array.isArray(json && json.data) ? json.data : [];

    allCoins = items.slice(0, COINS_LIMIT).map(function (c) {
      return { id: c.id, symbol: (c.symbol || "").toUpperCase(), name: c.name || c.id };
    });

    renderCoins();
  } catch (err) {
    document.getElementById("coins-container").innerHTML =
      '<div class="col-12"><div class="alert alert-danger" role="alert">Error loading the list of coins.</div></div>';
  } finally {
    showLoading(false)
  }
}

function getFilteredCoins() {
  const onlySelEl = document.getElementById("only-selected");
  const onlySel = onlySelEl ? onlySelEl.checked : false;
  const qInput = document.getElementById("search-input");
  const q = (qInput ? qInput.value : "").trim().toUpperCase();

  let list = allCoins.slice();
  if (q) list = list.filter(function (c) { return c.symbol.toUpperCase() === q; });
  if (onlySel) list = list.filter(function (c) { return selectedSymbols.indexOf(c.symbol.toUpperCase()) !== -1; });
  return list;
}

function computeTotalPages() {
  const list = getFilteredCoins();
  return Math.max(1, Math.ceil(list.length / pageSize));
}

function renderCoins() {
  const list = getFilteredCoins();
  const container = document.getElementById("coins-container");
  container.innerHTML = "";

  const totalPages = computeTotalPages();
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * pageSize;
  const end = start + pageSize;
  const pageItems = list.slice(start, end);

  const noRes = document.getElementById("no-results");
  if (noRes) noRes.classList.toggle("d-none", list.length !== 0);

  const indicator = document.getElementById("page-indicator");
  if (indicator) indicator.textContent = "Page " + (list.length ? currentPage : 0) + " / " + totalPages;

  const prevBtn = document.getElementById("prev-page");
  const nextBtn = document.getElementById("next-page");
  if (prevBtn) prevBtn.disabled = currentPage <= 1 || totalPages <= 1;
  if (nextBtn) nextBtn.disabled = currentPage >= totalPages || totalPages <= 1;

  for (let i = 0; i < pageItems.length; i++) {
    const coin = pageItems[i];
    const symbol = coin.symbol.toUpperCase();
    const isSelected = selectedSymbols.indexOf(symbol) !== -1;
    const collapseId = "more-" + coin.id;

    const html =
      '<div class="col-12 col-sm-6 col-md-4 col-lg-3">' +
        '<div class="card coin-card h-100 shadow-sm">' +
          '<div class="card-body d-flex flex-column">' +
            '<div class="d-flex justify-content-between align-items-start">' +
              '<div>' +
                '<div class="symbol h5 mb-1">' + symbol + '</div>' +
                '<div class="text-muted small">' + escapeHtml(coin.name) + '</div>' +
              '</div>' +
              '<div class="form-check form-switch m-0">' +
                '<input class="form-check-input toggle-switch" type="checkbox" id="switch-' + symbol + '" data-symbol="' + symbol + '" ' + (isSelected ? "checked" : "") + '>' +
              '</div>' +
            '</div>' +
            '<div class="mt-3 d-grid">' +
              '<button class="btn btn-light border d-flex justify-content-center align-items-center gap-2" data-bs-toggle="collapse" data-bs-target="#' + collapseId + '" aria-expanded="false">' +
                '<i class="bi bi-info-circle"></i> More Info' +
              '</button>' +
            '</div>' +
            '<div class="collapse mt-3" id="' + collapseId + '" data-coin-id="' + coin.id + '">' +
              '<div class="moreinfo-body border rounded p-3">Loading...</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;
    const cardEl = wrapper.firstElementChild;
    container.appendChild(cardEl);

 
    const sw = document.getElementById("switch-" + symbol);
    if (sw) {
      sw.addEventListener("change", function () { onToggleCoin(symbol); });
    }

 
    const collapseEl = document.getElementById(collapseId);
    if (collapseEl) {
      collapseEl.addEventListener("show.bs.collapse", function () {
        const bodyList = collapseEl.getElementsByClassName("moreinfo-body");
        const body = bodyList && bodyList[0] ? bodyList[0] : null;
        if (body) {
          body.textContent = "Loading...";
          loadMoreInfo(coin.id, body);
        }
      });
    }
  }
}

let pendingSymbol = null;

function onToggleCoin(symbol) {
  const i = selectedSymbols.indexOf(symbol);
  if (i !== -1) {
    selectedSymbols.splice(i, 1);
    saveSelected();
    renderCoins();
    if (currentView === "reports") startReports();
    return;
  }

  if (selectedSymbols.length < 5) {
    selectedSymbols.push(symbol);
    saveSelected();
    renderCoins();
    if (currentView === "reports") startReports();
  } else {
    pendingSymbol = symbol;
    openLimitModal();
  }
}

function openLimitModal() {
  const list = document.getElementById("limit-list");
  list.innerHTML = "";
  for (let i = 0; i < selectedSymbols.length; i++) {
    const s = selectedSymbols[i];
    const row = document.createElement("label");
    row.className = "list-group-item d-flex justify-content-between align-items-center";
    row.innerHTML =
      '<div class="d-flex align-items-center gap-2">' +
        '<input class="form-check-input me-1" type="radio" name="to-remove" value="' + s + '" ' + (i === 0 ? "checked" : "") + '>' +
        '<span>' + s + '</span>' +
      '</div>' +
      '<span class="badge bg-primary rounded-pill">in report</span>';
    list.appendChild(row);
  }
  const modal = new bootstrap.Modal(document.getElementById("limitModal"));
  modal.show();
}

function onConfirmReplace() {
  const radios = document.getElementsByName("to-remove");
  let toRemove = null;
  for (let i = 0; i < radios.length; i++) {
    if (radios[i].checked) { toRemove = radios[i].value; break; }
  }
  if (!toRemove || !pendingSymbol) return;

  selectedSymbols = selectedSymbols.filter(function (s) { return s !== toRemove; });
  selectedSymbols.push(pendingSymbol);
  pendingSymbol = null;

  saveSelected();
  renderCoins();
  if (currentView === "reports") startReports();

  const modalEl = document.getElementById("limitModal");
  bootstrap.Modal.getInstance(modalEl).hide();
}

async function loadMoreInfo(id, container) {
  const hit = moreInfoCache[id];
  const now = Date.now();
  if (hit && now - hit.ts < MORE_INFO_CACHE_MS) {
    showMoreInfo(container, hit.data);
    return;
  }

  container.textContent = "Loading...";

  try {
    const res = await fetch(COINCAP_COIN_URL(id));
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    const data = json && json.data ? json.data : null;
    if (!data) throw new Error("no-data");
    moreInfoCache[id] = { ts: Date.now(), data: data };
    showMoreInfo(container, data);
  } catch (e) {
    container.innerHTML = '<div class="alert alert-danger m-0">Error loading details.</div>';
  }
}

function showMoreInfo(container, data) {
  const usd = data && data.priceUsd ? Number(data.priceUsd) : null;
  container.innerHTML =
    '<div class="d-flex align-items-center gap-3">' +
      '<div>' +
        '<div class="fw-bold">' + escapeHtml(data && data.name ? data.name : "") + '</div>' +
        '<div class="text-muted small">' + escapeHtml(data && data.symbol ? data.symbol.toUpperCase() : "") + '</div>' +
      '</div>' +
    '</div>' +
    '<hr>' +
    '<div class="d-flex flex-wrap gap-2">' +
      '<span class="badge text-bg-light border price-badge">USD: ' +
        ((typeof usd === "number" && !isNaN(usd)) ? usd.toFixed(2) + "$" : "N/A") +
      '</span>' +
    '</div>';
}

function startReports() {
  stopReports();
  renderSelectedBadges();

  const noSel = document.getElementById("no-selected");
  const chartWrap = document.getElementById("chartContainer");

  if (selectedSymbols.length === 0) {
    if (noSel) noSel.classList.remove("d-none");
    if (chartWrap) chartWrap.classList.add("d-none");
    return;
  }
  if (noSel) noSel.classList.add("d-none");
  if (chartWrap) chartWrap.classList.remove("d-none");

  if (chart) chart.destroy();
  const series = [];
  for (let i = 0; i < selectedSymbols.length; i++) {
    series.push({ type: "line", name: selectedSymbols[i], showInLegend: true, dataPoints: [] });
  }

  chart = new CanvasJS.Chart("chartContainer", {
    animationEnabled: false,
    theme: "light2",
    axisX: { valueFormatString: "HH:mm:ss" },
    axisY: { title: "Price (USD)" },
    legend: { cursor: "pointer" },
    data: series
  });
  chart.render();

  chartTimer = setInterval(updatePrices, 2000);
  updatePrices();
}

function stopReports() {
  if (chartTimer) {
    clearInterval(chartTimer);
    chartTimer = null;
  }
}

async function updatePrices() {
  if (selectedSymbols.length === 0 || !chart) return;
  const symbolsCSV = selectedSymbols.join(",");
  try {
    const res = await fetch(PRICES_URL(symbolsCSV));
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const now = new Date();

    for (let i = 0; i < selectedSymbols.length; i++) {
      const sym = selectedSymbols[i];
      const priceObj = data && data[sym] ? data[sym] : null;
      const price = priceObj && typeof priceObj.USD === "number" ? priceObj.USD : null;
      if (price !== null && chart.options.data[i]) {
        const points = chart.options.data[i].dataPoints;
        points.push({ x: now, y: price });
        if (points.length > 60) points.shift();
      }
    }
    chart.render();
  } catch (e) {
  }
}

function renderSelectedBadges() {
  const wrap = document.getElementById("selected-badges");
  wrap.innerHTML = "";
  for (let i = 0; i < selectedSymbols.length; i++) {
    const s = selectedSymbols[i];
    const b = document.createElement("span");
    b.className = "badge text-bg-primary";
    b.textContent = s;
    wrap.appendChild(b);
  }
}