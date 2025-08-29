"use strict";

(async () => {
  const API_KEY = "f02b9c1a61d905d779461c3e1359fdc0ec4db7b857580b75bbe9668be93b77ae";
  const CACHE_AGE_IN_SECONDS = 30;

  const getData = async (url, apiKey) => {
    let data = localStorage.getItem(url);
    if (data) {
      data = JSON.parse(data);
      const { createdAt } = data;
      const freshUntil = new Date(createdAt).getTime() + CACHE_AGE_IN_SECONDS * 1000;
      if (freshUntil > Date.now()) return data;
    }
    const json = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } }).then(res => res.json());
    const wrapped = { data: JSON.stringify(json), createdAt: new Date() };
    localStorage.setItem(url, JSON.stringify(wrapped));
    return wrapped;
  };

  const getFiatRates = async () => {
    const KEY = "fiat:USD->EUR,ILS";
    const now = Date.now();

    let cached = localStorage.getItem(KEY);
    if (cached) {
      try {
        const obj = JSON.parse(cached);
        const age = now - new Date(obj.createdAt).getTime();
        if (age < CACHE_AGE_IN_SECONDS * 1000) return obj.rates;
      } catch { }
    }

    const url = "https://api.frankfurter.app/latest?from=USD&to=EUR,ILS";
    const res = await fetch(url).then(r => r.json());
    const rates = { EUR: +res.rates.EUR, ILS: +res.rates.ILS };
    localStorage.setItem(KEY, JSON.stringify({ rates, createdAt: new Date() }));
    return rates;
  };

  const convertFromUSD = (usd, ratePerUsd) => (!ratePerUsd || !usd) ? null : (usd * ratePerUsd);

  const REPORT_KEY = "reportCoins";

  const getReport = () => {
    try { return JSON.parse(localStorage.getItem(REPORT_KEY)) || []; }
    catch { return []; }
  };

  const setReport = (arr) => localStorage.setItem(REPORT_KEY, JSON.stringify(arr));

  const isInReport = (coinId) => getReport().indexOf(coinId) !== -1;

  const toggleReport = (coinId) => {
    const current = getReport();
    const index = current.indexOf(coinId);

    if (index !== -1) {
      current.splice(index, 1);
      setReport(current);
      const button = document.getElementById(`btn-tgl-${coinId}`);
      if (button) button.innerHTML = "Add to Report";
      return;
    }

    if (current.length >= 5) {
      alert("You already selected 5 coins. Remove one first.");
      return;
    }

    current.push(coinId);
    setReport(current);
    const button = document.getElementById(`btn-tgl-${coinId}`);
    if (button) button.innerHTML = "Remove from Report";
  };

  const toggleMoreInfo = async (coinId) => {
    const infoBox = document.getElementById(`info-${coinId}`);
    if (!infoBox) return;

    if (infoBox.innerHTML) { infoBox.innerHTML = ""; return; }

    infoBox.innerHTML = `
      <div class="d-flex align-items-center">
        <div class="spinner-border spinner-border-sm text-info me-2" role="status"></div>
        <span>Loading...</span>
      </div>
    `;

    const url = `https://rest.coincap.io/v3/assets/${coinId}`;
    const response = await getData(url, API_KEY);
    const coin = JSON.parse(response.data).data;

    const rates = await getFiatRates();
    const usd = +coin.priceUsd;
    const eurVal = convertFromUSD(usd, rates.EUR);
    const ilsVal = convertFromUSD(usd, rates.ILS);

    infoBox.innerHTML = `
      <div class="d-flex align-items-center gap-3">
        <img src="https://assets.coincap.io/assets/icons/${(coin.symbol || '').toLowerCase()}@2x.png" width="50"
             alt="${coin.symbol}" onerror="this.style.display='none'"/>
        <ul class="list-unstyled mb-0">
          <li><strong>USD:</strong> $${usd.toFixed(2)}</li>
          <li><strong>EUR:</strong> ${eurVal != null ? "€" + eurVal.toFixed(2) : "N/A"}</li>
          <li><strong>ILS:</strong> ${ilsVal != null ? "₪" + ilsVal.toFixed(2) : "N/A"}</li>
          <li><strong>Change 24h:</strong> ${(+coin.changePercent24Hr).toFixed(2)}%</li>
        </ul>
      </div>
    `;
  };

  const loadCoins = async (symbolFilter = "") => {
    const url = "https://rest.coincap.io/v3/assets?limit=100";
    const response = await getData(url, API_KEY);
    const all = JSON.parse(response.data).data;

    const filtered = symbolFilter
      ? all.filter(c => (c.symbol || "").toUpperCase() === symbolFilter.toUpperCase())
      : all;

    const coins = filtered.slice(0, 20);

    const container = document.getElementById("coins-container");
    container.innerHTML = "";

    if (coins.length === 0) {
      container.innerHTML = `<div class="alert alert-warning">No results for symbol "${symbolFilter}".</div>`;
      return;
    }

    coins.forEach(({ id, name, symbol }) => {
      const card = document.createElement("div");
      card.className = "col-md-4";
      const inReportText = isInReport(id) ? "Remove from Report" : "Add to Report";

      card.innerHTML = `
        <div class="card h-100 shadow">
          <div class="card-body">
            <h5 class="card-title">${symbol}</h5>
            <p class="card-text">${name}</p>
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-info more-info-btn" data-id="${id}">More Info</button>
              <button class="btn btn-sm btn-outline-secondary" id="btn-tgl-${id}">${inReportText}</button>
            </div>
            <div class="more-info mt-2" id="info-${id}"></div>
          </div>
        </div>
      `;
      container.appendChild(card);

      const toggleButton = document.getElementById(`btn-tgl-${id}`);
      if (toggleButton) toggleButton.onclick = () => toggleReport(id);
    });

    const buttonsNow = document.getElementsByClassName("more-info-btn");
    for (let i = 0; i < buttonsNow.length; i++) {
      buttonsNow[i].onclick = function () {
        const coinId = this.getAttribute("data-id");
        toggleMoreInfo(coinId);
      };
    }
  };

  let reportChart = null;
  const MAX_POINTS = 30;

  const CHART_COLORS = ["#007bff", "#dc3545", "#28a745", "#fd7e14", "#6f42c1"];

  const createReportChart = (ctx, rows) => {
    const labels = [];
    const datasets = [];
    for (let i = 0; i < rows.length && i < 5; i++) {
      const c = rows[i];
      datasets.push({
        label: c.symbol,
        data: [],
        borderColor: CHART_COLORS[i],
        backgroundColor: CHART_COLORS[i] + "33",
        tension: 0.2,
        pointRadius: 0,
        borderWidth: 2
      });
    }
    return new Chart(ctx, {
      type: "line",
      data: { labels, datasets },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", intersect: false },
        scales: {
          x: { title: { display: true, text: "Time" } },
          y: { title: { display: true, text: "USD" }, ticks: { callback: v => "$" + v } }
        },
        plugins: { legend: { position: "bottom" } }
      }
    });
  };

  const pushPricePoint = (chart, rows) => {
    const now = new Date();
    const timeLabel =
      now.getHours().toString().padStart(2, "0") + ":" +
      now.getMinutes().toString().padStart(2, "0") + ":" +
      now.getSeconds().toString().padStart(2, "0");

    chart.data.labels.push(timeLabel);
    if (chart.data.labels.length > MAX_POINTS) chart.data.labels.shift();

    for (let i = 0; i < chart.data.datasets.length; i++) {
      const c = rows[i];
      const price = c ? (+c.priceUsd) : null;
      if (price != null) {
        chart.data.datasets[i].data.push(+price.toFixed(6));
        if (chart.data.datasets[i].data.length > MAX_POINTS) chart.data.datasets[i].data.shift();
        chart.data.datasets[i].label = c.symbol;
      } else {
        chart.data.datasets[i].data.push(null);
        if (chart.data.datasets[i].data.length > MAX_POINTS) chart.data.datasets[i].data.shift();
      }
    }
    chart.update();
  };

  let reportTimer = null;

  const stopReports = () => {
    if (reportTimer) { clearInterval(reportTimer); reportTimer = null; }
  };

  const startReports = () => {
    const root = document.getElementById("main-content");
    if (!root) return;

    root.innerHTML = `
      <h2 class="mb-3">Reports</h2>
      <div class="row g-3">
        <div class="col-12 col-lg-5">
          <div id="report-wrap" class="table-responsive">
            <table class="table table-striped align-middle">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Name</th>
                  <th>USD</th>
                  <th>EUR</th>
                  <th>ILS</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody id="report-tbody"></tbody>
            </table>
          </div>
          <div class="text-muted">Auto-refresh every 2s.</div>
        </div>
        <div class="col-12 col-lg-7" style="height:360px;">
          <canvas id="report-chart"></canvas>
        </div>
      </div>
    `;

    const renderOnce = async () => {
      const tbody = document.getElementById("report-tbody");
      const canvas = document.getElementById("report-chart");
      if (!tbody || !canvas) return;

      const chosen = getReport();
      if (chosen.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6"><div class="alert alert-info mb-0">No coins selected. Go to Home and add up to 5.</div></td></tr>`;
        if (reportChart) { reportChart.destroy(); reportChart = null; }
        return;
      }

      // fetch up to 5 selected coins
      const rows = [];
      for (let i = 0; i < chosen.length && i < 5; i++) {
        const id = chosen[i];
        const url = `https://rest.coincap.io/v3/assets/${id}`;
        const resource = await getData(url, API_KEY);
        const coin = JSON.parse(resource.data).data;
        rows.push(coin);
      }

      const rates = await getFiatRates();
      tbody.innerHTML = "";
      for (let i = 0; i < rows.length; i++) {
        const c = rows[i];
        const usd = +c.priceUsd;
        const eurVal = convertFromUSD(usd, rates.EUR);
        const ilsVal = convertFromUSD(usd, rates.ILS);

        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${c.symbol}</td>
          <td>${c.name}</td>
          <td>$${usd.toFixed(4)}</td>
          <td>${eurVal != null ? "€" + eurVal.toFixed(4) : "N/A"}</td>
          <td>${ilsVal != null ? "₪" + ilsVal.toFixed(4) : "N/A"}</td>
          <td><button class="btn btn-sm btn-outline-danger" id="btn-rem-${c.id}">Remove</button></td>
        `;
        tbody.appendChild(tr);

        const remBtn = document.getElementById(`btn-rem-${c.id}`);
        if (remBtn) {
          remBtn.onclick = () => { toggleReport(c.id); renderOnce(); };
        }
      }

      if (!reportChart) {
        const ctx = canvas.getContext("2d");
        reportChart = createReportChart(ctx, rows);
      }
      pushPricePoint(reportChart, rows);
    };

    stopReports();
    renderOnce();
    reportTimer = setInterval(renderOnce, 2000);
  };

  const pages = {
    home: () => {
      stopReports();
      document.getElementById("main-content").innerHTML = `
        <div class="mb-3">
          <div class="input-group">
            <input id="search-symbol" type="text" class="form-control" placeholder="Search by symbol (e.g. BTC)" />
            <button id="btn-search" class="btn btn-primary">Search</button>
            <button id="btn-clear" class="btn btn-outline-secondary">Clear</button>
          </div>
        </div>
        <div id="coins-container" class="row gy-4"></div>
      `;

      const btnSearch = document.getElementById("btn-search");
      if (btnSearch) {
        btnSearch.onclick = () => {
          const inp = document.getElementById("search-symbol");
          const term = inp ? inp.value.trim() : "";
          loadCoins(term);
        };
      }

      const btnClear = document.getElementById("btn-clear");
      if (btnClear) {
        btnClear.onclick = () => {
          const inp = document.getElementById("search-symbol");
          if (inp) inp.value = "";
          loadCoins("");
        };
      }

      loadCoins();
    },

    reports: () => { startReports(); },

    about: () => {
      stopReports();
      document.getElementById("main-content").innerHTML = `
        <h2>About Me</h2>
        <p>My name is Yossi Gold.<br/>
        Yes... Gold – but unfortunately not because I have a lot of it 🪙😅</p>
        <img src="your-photo.jpg" alt="Me" class="img-thumbnail mt-3" width="200"/>
      `;
    }
  };

  const loadPage = (page) => pages[page]?.();

  const nav = document.getElementById("nav");
  if (nav) {
    nav.addEventListener("click", (e) => {
      if (e.target && e.target.dataset && e.target.dataset.page) {
        loadPage(e.target.dataset.page);
        const links = nav.getElementsByClassName("nav-link");
        for (let i = 0; i < links.length; i++) links[i].classList.remove("active");
        if (e.target.classList) e.target.classList.add("active");
      }
    });
  }

  if (document.getElementById("main-content")) {
    loadPage("home");
  } else {
    window.addEventListener("DOMContentLoaded", () => loadPage("home"));
  }
})();
