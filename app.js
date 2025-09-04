"use strict";

const CryptoTracker = (() => {

    const API_KEY = '32c00efc9f34add418fa98262c82dc86014697e37bcb00c802c5993086bc185a';
    const CACHE_AGE_IN_SECONDS = 30;
    const EXCHANGE_RATE_CACHE_AGE = 300;

    const getData = async (url, apiKey) => {
        let data = memoryCache.get(url);
        if (data) {
            const { createdAt } = data;
            if ((new Date(createdAt).getTime() + CACHE_AGE_IN_SECONDS * 1000) > new Date().getTime()) {
                console.log('cache hit');
                return JSON.parse(data.data);
            }
        }

        data = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } }).then(response => response.json());
        memoryCache.set(url, { data: JSON.stringify(data), createdAt: new Date() });
        console.log('cache miss');
        return data;
    };


    let currencies = [];
    let selected = [];
    let combinedChart = null;
    let currentDisplayCurrency = 'USD';
    let exchangeRates = { USD: 1, EUR: 1, ILS: 1 };


    const chartColors = [
        '#007bff', '#28a745', '#dc3545', '#ffc107', '#6f42c1'
    ];


    const memoryCache = new Map();


    const currencySymbols = {
        'USD': '$',
        'EUR': '€',
        'ILS': '₪'
    };


    const getExchangeRates = async () => {
        const cacheKey = 'exchange_rates';
        let cachedData = memoryCache.get(cacheKey);

        if (cachedData) {
            const { createdAt } = cachedData;
            if ((new Date(createdAt).getTime() + EXCHANGE_RATE_CACHE_AGE * 1000) > new Date().getTime()) {
                return JSON.parse(cachedData.data);
            }
        }

        try {
            const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
            const data = await response.json();

            const rates = {
                USD: 1,
                EUR: data.rates.EUR || 0.85,
                ILS: data.rates.ILS || 3.7
            };

            memoryCache.set(cacheKey, {
                data: JSON.stringify(rates),
                createdAt: new Date()
            });

            return rates;
        } catch (error) {
            console.error('Failed to fetch exchange rates:', error);
            return { USD: 1, EUR: 0.85, ILS: 3.7 };
        }
    };

    const convertPrice = (usdPrice, targetCurrency) => {
        if (targetCurrency === 'USD') return usdPrice;
        return usdPrice * exchangeRates[targetCurrency];
    };

    const formatPrice = (price, currency, decimals = 4) => {
        const symbol = currencySymbols[currency] || currency;
        if (currency === 'USD' && price < 1) {
            return `${symbol}${price.toFixed(6)}`;
        }
        return `${symbol}${price.toFixed(decimals)}`;
    };

    const updateConversionInfo = () => {
        const rate = exchangeRates[currentDisplayCurrency];
        const symbol = currencySymbols[currentDisplayCurrency];
        document.getElementById('conversionRate').textContent =
            `1 USD = ${rate.toFixed(4)} ${currentDisplayCurrency}`;
        document.getElementById('rateTimestamp').textContent =
            `Updated: ${new Date().toLocaleTimeString()}`;
    };

    const changeCurrency = async (currency) => {
        if (currentDisplayCurrency === currency) return;

        document.querySelectorAll('.currency-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-currency="${currency}"]`).classList.add('active');

        currentDisplayCurrency = currency;

        exchangeRates = await getExchangeRates();
        updateConversionInfo();
        updateCombinedChart();
    };

    const updateCombinedChart = () => {
        if (combinedChart) {
            combinedChart.options.scales.y.ticks.callback = function (value) {
                return formatPrice(value, currentDisplayCurrency, 2);
            };

            combinedChart.data.datasets.forEach((dataset, index) => {
                const currency = selected[index];
                if (currency) {
                    dataset.label = `${currency.name} (${currentDisplayCurrency})`;

                    dataset.data = dataset.data.map(usdPrice => {
                        return convertPrice(usdPrice / exchangeRates.USD, currentDisplayCurrency);
                    });
                }
            });

            combinedChart.update();
        }
    };

    

    const formatNumber = (num) => {
        if (!num || isNaN(num)) return 'N/A';
        const n = parseFloat(num);
        if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
        if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
        if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
        return n.toFixed(2);
    };

    const showTab = (tab) => {
        Array.from(document.querySelectorAll('.tab-content')).map(el => el.style.display = 'none');
        Array.from(document.querySelectorAll('.nav-link')).map(el => el.classList.remove('active'));
        document.getElementById(tab).style.display = 'block';
        event.target.classList.add('active');
        if (tab === 'charts') {
            updateCharts();
            initializeExchangeRates();
        }
    };

    const initializeExchangeRates = async () => {
        exchangeRates = await getExchangeRates();
        updateConversionInfo();
    };

    const convertCoinCapData = (asset) => {
        const priceUsd = parseFloat(asset.priceUsd) || 0;
        const changePercent24Hr = parseFloat(asset.changePercent24Hr) || 0;
        const marketCapUsd = parseFloat(asset.marketCapUsd) || 0;
        const volumeUsd24Hr = parseFloat(asset.volumeUsd24Hr) || 0;

        return {
            id: asset.id,
            name: asset.name,
            symbol: asset.symbol,
            current_price: priceUsd,
            price_change_percentage_24h: changePercent24Hr,
            market_cap: marketCapUsd,
            market_cap_rank: parseInt(asset.rank) || 0,
            total_volume: volumeUsd24Hr,
            supply: parseFloat(asset.supply) || 0,
            maxSupply: parseFloat(asset.maxSupply) || null,
            explorer: asset.explorer || null
        };
    };

    const loadCurrencies = async () => {
        try {
            document.getElementById('currenciesList').innerHTML =
                `<div class="col-12">
                            <div class="alert alert-info">
                                <div class="d-flex align-items-center">
                                    <div class="spinner-border spinner-border-sm me-2" role="status"></div>
                                    Loading currencies from CoinCap API...
                                </div>
                            </div>
                        </div>`;

            const response = await getData('https://rest.coincap.io/v3/assets', API_KEY);
            const data = response.result || response.data || response;

            if (!Array.isArray(data)) {
                throw new Error('Invalid response format - expected array');
            }

            if (data.length === 0) {
                throw new Error('No currency data received from API');
            }

            const convertedData = data.map(convertCoinCapData);
            currencies = convertedData.sort(() => 0.5 - Math.random()).slice(0, 16);
            displayCurrencies();

        } catch (error) {
            console.error('Load currencies error:', error);
            let errorMessage = error.message;
            let suggestions = [];

            if (error.message.includes('Failed to fetch') || error.message.includes('Network')) {
                errorMessage = 'Network Error: Unable to connect to the API.';
                suggestions = [
                    'Check your internet connection',
                    'The API server might be temporarily down',
                    'Try refreshing the page in a few moments'
                ];
            } else if (error.message.includes('429')) {
                errorMessage = 'Rate Limited: Too many API requests.';
                suggestions = ['Wait a moment and try refreshing the page'];
            } else if (error.message.includes('401') || error.message.includes('403')) {
                errorMessage = 'Authentication Error: API key might be invalid.';
                suggestions = ['Check if the API key is correct and has proper permissions'];
            }

            document.getElementById('currenciesList').innerHTML =
                `<div class="col-12">
                            <div class="alert alert-danger">
                                <h6><i class="fas fa-exclamation-triangle"></i> Failed to load currencies</h6>
                                <p><strong>Error:</strong> ${errorMessage}</p>
                                ${suggestions.length > 0 ?
                    `<p><strong>Suggestions:</strong></p>
                                    <ul class="mb-2">
                                        ${suggestions.map(s => `<li>${s}</li>`).join('')}
                                    </ul>` : ''
                }
                                <button class="btn btn-outline-danger btn-sm" onclick="CryptoTracker.refreshData()">
                                    <i class="fas fa-retry"></i> Try Again
                                </button>
                            </div>
                        </div>`;
        }
    };

    const displayCurrencies = () => {
        const container = document.getElementById('currenciesList');
        container.innerHTML = currencies.map(currency => {
            const isSelected = selected.some(c => c.id === currency.id);
            const change = currency.price_change_percentage_24h || 0;
            const changeClass = change >= 0 ? 'price-positive' : 'price-negative';
            const changeIcon = change >= 0 ? 'fa-arrow-up' : 'fa-arrow-down';
            const canSelect = selected.length < 5 || isSelected;

            return `
                        <div class="col-lg-3 col-md-4 col-sm-6 mb-3">
                            <div class="card currency-card h-100 ${isSelected ? 'selected-currency' : ''}">
                                <div class="card-body">
                                    <div class="d-flex justify-content-between align-items-start mb-2">
                                        <div class="flex-grow-1">
                                            <h6 class="card-title mb-1">${currency.name}</h6>
                                            <small class="text-muted">${currency.symbol.toUpperCase()}</small>
                                        </div>
                                        <div class="d-flex flex-column align-items-end">
                                            <span class="badge bg-secondary mb-2">Rank ${currency.market_cap_rank || 'N/A'}</span>
                                            <div class="form-check form-switch">
                                                <input class="form-check-input" type="checkbox" 
                                                       id="switch-${currency.id}" 
                                                       ${isSelected ? 'checked' : ''}
                                                       ${!canSelect && !isSelected ? 'disabled' : ''}
                                                       onchange="CryptoTracker.toggleCurrencyFromSwitch('${currency.id}')">
                                                <label class="form-check-label" for="switch-${currency.id}">
                                                    <small>${isSelected ? 'Tracking' : 'Track'}</small>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="mb-2">
                                        <div class="h5 mb-1">$${currency.current_price.toFixed(4)}</div>
                                        <div class="${changeClass}">
                                            <i class="fas ${changeIcon}"></i> ${change.toFixed(2)}%
                                        </div>
                                    </div>
                                    <div class="d-flex justify-content-between align-items-center">
                                        <small class="text-muted">Cap: ${formatNumber(currency.market_cap)}</small>
                                        <button class="btn btn-sm btn-outline-info" onclick="CryptoTracker.showDetails('${currency.id}')">
                                            <i class="fas fa-info-circle"></i> Info
                                        </button>
                                    </div>
                                    ${!canSelect && !isSelected ? '<div class="text-center mt-1"><small class="text-muted">Max 5 currencies</small></div>' : ''}
                                </div>
                            </div>
                        </div>
                    `;
        }).join('');
    };


    const showDetails = (currencyId) => {
        const currency = currencies.find(c => c.id === currencyId);
        if (!currency) return;

        const isSelected = selected.some(c => c.id === currencyId);

        document.getElementById('modalTitle').textContent = `${currency.name} (${currency.symbol.toUpperCase()})`;
        document.getElementById('modalBody').innerHTML = `
                    <div class="d-flex align-items-center mb-3">
                        <div class="flex-grow-1">
                            <h6 class="mb-0">Tracking Status</h6>
                        </div>
                        <span class="badge ${isSelected ? 'bg-success' : 'bg-secondary'}">
                            ${isSelected ? 'Currently Tracking' : 'Not Tracking'}
                        </span>
                    </div>
                    <table class="table table-sm">
                        <tr><td><strong>Price:</strong></td><td>$${currency.current_price.toFixed(6)}</td></tr>
                        <tr><td><strong>Market Cap:</strong></td><td>${formatNumber(currency.market_cap)}</td></tr>
                        <tr><td><strong>Volume (24h):</strong></td><td>${formatNumber(currency.total_volume)}</td></tr>
                        <tr><td><strong>Change (24h):</strong></td><td class="${currency.price_change_percentage_24h >= 0 ? 'price-positive' : 'price-negative'}">${currency.price_change_percentage_24h.toFixed(2)}%</td></tr>
                        <tr><td><strong>Supply:</strong></td><td>${formatNumber(currency.supply)}</td></tr>
                        ${currency.maxSupply ? `<tr><td><strong>Max Supply:</strong></td><td>${formatNumber(currency.maxSupply)}</td></tr>` : ''}
                        <tr><td><strong>Market Rank:</strong></td><td>#${currency.market_cap_rank || 'N/A'}</td></tr>
                    </table>
                `;

        document.getElementById('modal').style.display = 'block';
    };

    const closeModal = () => {
        document.getElementById('modal').style.display = 'none';
    };

    const toggleCurrency = (currencyId) => {
        const currency = currencies.find(c => c.id === currencyId);
        if (!currency) return;

        const index = selected.findIndex(c => c.id === currencyId);
        if (index >= 0) {
            selected.splice(index, 1);
        } else if (selected.length < 5) {
            selected.push(currency);
        }

        document.getElementById('selectedCount').textContent = selected.length;
        displayCurrencies();
        closeModal();
    };


    const toggleCurrencyFromSwitch = (currencyId) => {
        const currency = currencies.find(c => c.id === currencyId);
        if (!currency) return;

        const index = selected.findIndex(c => c.id === currencyId);
        if (index >= 0) {
            selected.splice(index, 1);
        } else if (selected.length < 5) {
            selected.push(currency);
        }

        document.getElementById('selectedCount').textContent = selected.length;
        displayCurrencies();
    };


    const setupSearch = () => {
        const input = document.getElementById('searchInput');

        input.addEventListener('input', (e) => {
            const query = e.target.value.trim();

            if (query.length === 0) {
                loadCurrencies();
            } else {
                searchAndUpdateDisplay(query);
            }
        });
    };

    const searchAndUpdateDisplay = async (query) => {
        try {
            const response = await getData('https://rest.coincap.io/v3/assets', API_KEY);
            const data = response.result || response.data || response;

            if (!Array.isArray(data)) {
                return;
            }

            const filtered = data.filter(asset =>
                asset.name.toLowerCase().includes(query.toLowerCase()) ||
                asset.symbol.toLowerCase().includes(query.toLowerCase())
            );

            const sorted = filtered.sort((a, b) => {
                const aExactName = a.name.toLowerCase() === query.toLowerCase();
                const aExactSymbol = a.symbol.toLowerCase() === query.toLowerCase();
                const aStartsWithName = a.name.toLowerCase().startsWith(query.toLowerCase());
                const aStartsWithSymbol = a.symbol.toLowerCase().startsWith(query.toLowerCase());
                const bExactName = b.name.toLowerCase() === query.toLowerCase();
                const bExactSymbol = b.symbol.toLowerCase() === query.toLowerCase();
                const bStartsWithName = b.name.toLowerCase().startsWith(query.toLowerCase());
                const bStartsWithSymbol = b.symbol.toLowerCase().startsWith(query.toLowerCase());
                if ((aExactName || aExactSymbol) && !(bExactName || bExactSymbol)) return -1;
                if (!(aExactName || aExactSymbol) && (bExactName || bExactSymbol)) return 1;
                if ((aStartsWithName || aStartsWithSymbol) && !(bStartsWithName || bStartsWithSymbol)) return -1;
                if (!(aStartsWithName || aStartsWithSymbol) && (bStartsWithName || bStartsWithSymbol)) return 1;
                return (parseInt(a.rank) || 999999) - (parseInt(b.rank) || 999999);
            });

            const topResults = sorted.slice(0, 16);

            if (topResults.length === 0) {
                document.getElementById('currenciesList').innerHTML =
                    `<div class="col-12">
                                <div class="alert alert-warning">
                                    <i class="fas fa-search"></i> No currencies found matching "${query}"
                                </div>
                            </div>`;
                return;
            }

            currencies = topResults.map(convertCoinCapData);
            displayCurrencies();

        } catch (error) {
            console.error('Search error:', error);
        }
    };

    const updateCharts = () => {
        const container = document.getElementById('chartsContainer');
        const noMessage = document.getElementById('noChartsMessage');

        if (!selected.length) {
            noMessage.style.display = 'block';
            container.innerHTML = '';
            if (combinedChart) {
                combinedChart.destroy();
                combinedChart = null;
            }
            return;
        }

        noMessage.style.display = 'none';

        if (!combinedChart) {
            createCombinedChart();
        } else {
            updateCombinedChartDatasets();
        }
    };

    const createCombinedChart = () => {
        const container = document.getElementById('chartsContainer');

        container.innerHTML = '';

        const chartDiv = document.createElement('div');
        chartDiv.className = 'mb-4';
        chartDiv.innerHTML = `
                    <div class="card">
                        <div class="card-header">
                            <h6 class="mb-0">Combined Price Chart (${currentDisplayCurrency})</h6>
                        </div>
                        <div class="card-body">
                            <canvas id="combinedChart" height="100"></canvas>
                        </div>
                    </div>
                `;
        container.appendChild(chartDiv);

        const ctx = document.getElementById('combinedChart');

        const datasets = selected.map((currency, index) => ({
            label: `${currency.name} (${currentDisplayCurrency})`,
            data: [],
            borderColor: chartColors[index % chartColors.length],
            backgroundColor: chartColors[index % chartColors.length] + '20',
            tension: 0.4,
            fill: false
        }));

        combinedChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top'
                    }
                },
                scales: {
                    y: {
                        beginAtZero: false,
                        ticks: {
                            callback: function (value) {
                                return formatPrice(value, currentDisplayCurrency, 2);
                            }
                        }
                    }
                }
            }
        });

        updateCombinedChartData();
    };

    const updateCombinedChartDatasets = () => {
        if (!combinedChart) return;

        const datasets = selected.map((currency, index) => {
            const existingDataset = combinedChart.data.datasets[index];
            return {
                label: `${currency.name} (${currentDisplayCurrency})`,
                data: existingDataset ? existingDataset.data : [],
                borderColor: chartColors[index % chartColors.length],
                backgroundColor: chartColors[index % chartColors.length] + '20',
                tension: 0.4,
                fill: false
            };
        });

        combinedChart.data.datasets = datasets;
        combinedChart.update();
    };

    const updateCombinedChartData = async () => {
        if (!combinedChart || !selected.length) return;

        try {
            const response = await getData('https://rest.coincap.io/v3/assets', API_KEY);
            const data = response.result || response.data || response;
            if (!Array.isArray(data)) return;
            const now = new Date().toLocaleTimeString();
            selected.forEach((currency, index) => {
                const asset = data.find(a => a.id === currency.id);
                if (asset && combinedChart.data.datasets[index]) {
                    const usdPrice = parseFloat(asset.priceUsd) || 0;
                    const convertedPrice = convertPrice(usdPrice, currentDisplayCurrency);
                    combinedChart.data.datasets[index].data.push(convertedPrice);
                }
            });

            combinedChart.data.labels.push(now);
            if (combinedChart.data.labels.length > 20) {
                combinedChart.data.labels.shift();
                combinedChart.data.datasets.forEach(dataset => {
                    if (dataset.data.length > 20) {
                        dataset.data.shift();
                    }
                });
            }

            combinedChart.update('none');
            setTimeout(() => updateCombinedChartData(), 30000);
        } catch (error) {
            console.error('Chart update error:', error);
            setTimeout(() => updateCombinedChartData(), 60000);
        }
    };

    const refreshData = () => {
        memoryCache.clear();
        selected = [];
        document.getElementById('selectedCount').textContent = '0';
        if (combinedChart) {
            combinedChart.destroy();
            combinedChart = null;
        }
        document.getElementById('chartsContainer').innerHTML = '';
        loadCurrencies();
    };

    const init = () => {
        loadCurrencies();
        setupSearch();

        document.getElementById('modal').addEventListener('click', (e) => {
            if (e.target.id === 'modal') closeModal();
        });
    };

    document.addEventListener('DOMContentLoaded', init);

    return {
        showTab,
        showDetails,
        closeModal,
        toggleCurrency,
        toggleCurrencyFromSwitch,
        refreshData,
        changeCurrency
    };
})();