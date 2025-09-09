(async () => {
    const state = {
        allCoins: [], 
        selectedForReport: [],
        infoCache: {}, 
        liveReportInterval: null, 
    };

    
    const API_URLS = {
        allCoins: "https://api.coingecko.com/api/v3/coins/list",
        coinInfo: "https://api.coingecko.com/api/v3/coins/",
        multiPrice: "https://min-api.cryptocompare.com/data/pricemulti",
    };

    
    const elements = {
        loader: document.getElementById("loader"),
        coinsContainer: document.getElementById("coins-container"),
        reportsContainer: document.getElementById("reports-container"),
        aboutContainer: document.getElementById("about-container"),
        chartContainer: document.getElementById("chartContainer"),
        searchInput: document.getElementById("search-input"),
        searchForm: document.getElementById("search-form"),
        modalElement: document.getElementById('replaceCoinModal'),
        modalBody: document.getElementById('selected-coins-list'),
    };
   
    const replaceCoinModal = new bootstrap.Modal(elements.modalElement);

    

    
    async function fetchInitialCoins() {
        showLoader(true);
        try {
            const response = await fetch(API_URLS.allCoins);
            if (!response.ok) throw new Error("Network response was not ok");
            const coins = await response.json();
            state.allCoins = coins;
            displayCoins(coins); 
        } catch (error) {
            elements.coinsContainer.innerHTML = `<div class="alert alert-danger">שגיאה בטעינת המידע.</div>`;
            console.error("Failed to fetch coins:", error);
        } finally {
            showLoader(false);
        }
    }

    
    function displayCoins(coinsToDisplay) {
        
        if (coinsToDisplay.length === 0) {
            elements.coinsContainer.innerHTML = `<div class="alert alert-warning">לא נמצאו מטבעות.</div>`;
            return;
        }

       
        const allCardsHTML = coinsToDisplay.map(coin => {
            
            const isChecked = state.selectedForReport.includes(coin.symbol.toUpperCase());
            return `
                <div class="col-sm-6 col-md-4 col-lg-3 mb-4">
                    <div class="card coin-card">
                        <div class="card-body">
                             <div class="form-check form-switch float-end">
                                <input class="form-check-input report-toggle" type="checkbox" 
                                       data-coin-symbol="${coin.symbol.toUpperCase()}" ${isChecked ? 'checked' : ''}>
                            </div>
                            <h5 class="card-title">${coin.symbol.toUpperCase()}</h5>
                            <p class="card-text">${coin.name}</p>
                            <button class="btn btn-primary more-info-btn" data-coin-id="${coin.id}">More Info</button>
                            <div class="collapse" id="collapse-${coin.id}">
                               <div class="more-info-area mt-3">
                                   </div>
                            </div>
                        </div>
                    </div>
                </div>`;
        }).join('');
        elements.coinsContainer.innerHTML = allCardsHTML;
    }

   
    async function handleMoreInfoClick(coinId) {
        const collapseElement = document.getElementById(`collapse-${coinId}`);
        const moreInfoArea = collapseElement.querySelector('.more-info-area');

       
        const bsCollapse = bootstrap.Collapse.getOrCreateInstance(collapseElement, { toggle: false });
        bsCollapse.toggle();

       
        const now = Date.now();
        if (state.infoCache[coinId] && (now - state.infoCache[coinId].timestamp < 120000)) {
            displayCoinDetails(coinId, state.infoCache[coinId].data);
            return;
        }

       
        moreInfoArea.innerHTML = `<div class="spinner-border spinner-border-sm"></div>`;

        try {
            
            const response = await fetch(`${API_URLS.coinInfo}${coinId}`);
            if (!response.ok) throw new Error("Failed to fetch coin details");
            const data = await response.json();

          
            state.infoCache[coinId] = { data: data, timestamp: Date.now() };
            displayCoinDetails(coinId, data); 
        } catch (error) {
            console.error("Error fetching more info:", error);
            moreInfoArea.innerHTML = "לא ניתן לטעון מידע.";
        }
    }

    
    function displayCoinDetails(coinId, data) {
        const moreInfoArea = document.querySelector(`#collapse-${coinId} .more-info-area`);

       
        const imageUrl = data.image?.thumb || "";
        const priceUSD = data.market_data?.current_price?.usd?.toLocaleString() || "N/A";
        const priceEUR = data.market_data?.current_price?.eur?.toLocaleString() || "N/A";
        const priceILS = data.market_data?.current_price?.ils?.toLocaleString() || "N/A";

        moreInfoArea.innerHTML = `
            ${imageUrl ? `<img src="${imageUrl}" class="coin-image" alt="${data.name}">` : ''}
            <p><strong>USD:</strong> $${priceUSD}</p>
            <p><strong>EUR:</strong> €${priceEUR}</p>
            <p><strong>ILS:</strong> ₪${priceILS}</p>
        `;
    }

   
    function handleToggleChange(symbol, isChecked, toggleElement) {
        if (isChecked) {
            if (state.selectedForReport.length < 5) {
                state.selectedForReport.push(symbol);
            } else {
                toggleElement.checked = false; 
                showReplaceModal(symbol);
            }
        } else {
            state.selectedForReport = state.selectedForReport.filter(s => s !== symbol);
        }
    }

    
    function showReplaceModal(newSymbol) {
        const listHTML = state.selectedForReport.map(symbol => `
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span>${symbol}</span>
                <button class="btn btn-danger btn-sm remove-and-add-btn" 
                        data-symbol-to-remove="${symbol}" 
                        data-symbol-to-add="${newSymbol}">הסר</button>
            </div>
        `).join('');
        elements.modalBody.innerHTML = listHTML;
        replaceCoinModal.show();
    }

    
    function replaceReportCoin(symbolToRemove, symbolToAdd) {
       
        state.selectedForReport = state.selectedForReport.filter(s => s !== symbolToRemove);
        state.selectedForReport.push(symbolToAdd);

       
        const toggleToRemove = document.querySelector(`.report-toggle[data-coin-symbol="${symbolToRemove}"]`);
        if (toggleToRemove) toggleToRemove.checked = false;

        const toggleToAdd = document.querySelector(`.report-toggle[data-coin-symbol="${symbolToAdd}"]`);
        if (toggleToAdd) toggleToAdd.checked = true;

        replaceCoinModal.hide();
    }


  

    function setupNavigation() {
        document.getElementById("home-link").addEventListener("click", () => navigateTo("coins"));
        document.getElementById("reports-link").addEventListener("click", () => navigateTo("reports"));
        document.getElementById("about-link").addEventListener("click", () => navigateTo("about"));
    }

    function navigateTo(page) {
        elements.coinsContainer.style.display = "none";
        elements.reportsContainer.style.display = "none";
        elements.aboutContainer.style.display = "none";
        stopLiveReports();

        
        if (page === "coins") elements.coinsContainer.style.display = "flex"; 
        if (page === "reports") {
            elements.reportsContainer.style.display = "block";
            startLiveReports();
        }
        if (page === "about") elements.aboutContainer.style.display = "block";
    }

   

    async function startLiveReports() {
        
        if (state.selectedForReport.length === 0) {
            elements.chartContainer.innerHTML = `<p>לא נבחרו מטבעות לדוח. אנא חזור לדף הבית ובחר מטבעות.</p>`;
            return;
        }

        elements.chartContainer.innerHTML = ""; 

       
        const chartOptions = {
            animationEnabled: true,
            title: { text: "ערך מטבעות נבחרים ב-USD" },
            axisX: { valueFormatString: "HH:mm:ss" },
            axisY: { title: "Coin Value (USD)", prefix: "$" },
            legend: { cursor: "pointer", verticalAlign: "top" },
            data: state.selectedForReport.map(symbol => ({
                type: "line",
                name: symbol,
                showInLegend: true,
                xValueType: "dateTime",
                dataPoints: [] 
            }))
        };
        const chart = new CanvasJS.Chart("chartContainer", chartOptions);
        chart.render();

        
        async function updateChart() {
            try {
                const symbols = state.selectedForReport.join(',');
                console.log("Symbols to fetch:", symbols);
                const response = await fetch(`${API_URLS.multiPrice}?fsyms=${symbols}&tsyms=USD`);
                const prices = await response.json();

               
                if (prices.Response === "Error" || Object.keys(prices).length === 0) {
                    console.error("API response error or empty:", prices.Message);
                    return;
                }

                const time = new Date().getTime();

               
                chart.options.data.forEach(series => {
                    const symbol = series.name;
                    if (prices[symbol] && prices[symbol].USD) {
                        series.dataPoints.push({ x: time, y: prices[symbol].USD });
                    }
                });
                chart.render();
            } catch (error) {
                console.error("Chart update failed:", error);
                stopLiveReports();
            }
        }

        updateChart();
        state.liveReportInterval = setInterval(updateChart, 2000); 
    }

    function stopLiveReports() {
        if (state.liveReportInterval) {
            clearInterval(state.liveReportInterval);
            state.liveReportInterval = null;
        }
    }


    

    function showLoader(show) {
        elements.loader.style.display = show ? "block" : "none";
        elements.coinsContainer.style.display = show ? "none" : "flex";
    }

    function setupEventListeners() {
        elements.coinsContainer.addEventListener("click", (event) => {
            const target = event.target;
            if (target.classList.contains("more-info-btn")) {
                handleMoreInfoClick(target.dataset.coinId);
            }
        });

        elements.coinsContainer.addEventListener("change", (event) => {
            const target = event.target;
            if (target.classList.contains("report-toggle")) {
                handleToggleChange(target.dataset.coinSymbol, target.checked, target);
            }
        });

        elements.searchForm.addEventListener("submit", (event) => {
            event.preventDefault();
            const searchTerm = elements.searchInput.value.trim().toLowerCase();
            const coinsToDisplay = searchTerm === ""
                ? state.allCoins.slice(0, 100)
                : state.allCoins.filter(c => c.symbol.toLowerCase() === searchTerm);
            displayCoins(coinsToDisplay);
        });

        elements.modalElement.addEventListener("click", (event) => {
            if (event.target.classList.contains('remove-and-add-btn')) {
                const symbolToRemove = event.target.dataset.symbolToRemove;
                const symbolToAdd = event.target.dataset.symbolToAdd;
                replaceReportCoin(symbolToRemove, symbolToAdd);
            }
        });
    }

   

    setupNavigation();
    setupEventListeners();
    await fetchInitialCoins();

})();