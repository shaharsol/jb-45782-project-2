"use strict";

(async () => {
    
    const API_KEY = 'ed44c6bcf9cb5fea9696e092abf13b0abd16f61632cf60a3ee120c09801e2ae6';
    const CACHE_AGE_IN_SECONDS = 50000;
    let AllCoins = [];
    let markedCoins;
    let liveChartInstance = null;
    let liveChartInterval = null;

    const storedCoins = localStorage.getItem('selectedCoins');
    if (storedCoins) {
        const storedArray = JSON.parse(storedCoins);
        markedCoins = new Set(storedArray);
    } else {
        markedCoins = new Set();
    }

    const getData = async (url, apiKey) => {
        let data = localStorage.getItem(url);
        if (data) {
            data = JSON.parse(data);
            const { createdAt } = data;
            if ((new Date(createdAt).getTime() + CACHE_AGE_IN_SECONDS * 1000) > new Date()) {
                console.log('cache hit');
                return data.data || data;
            }
        }
        data = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } }).then(response => response.json());
        localStorage.setItem(url, JSON.stringify({ data, createdAt: new Date() }));
        console.log('cache miss');
        return data;
    };

    const showAllTokens = (coins) => {
        const inHere = document.getElementById('inHere');
        inHere.innerHTML = '';
        coins.forEach(({ symbol, id, priceUsd }) => {
            const price = parseFloat(priceUsd).toFixed(2);
            const shekel = (price * 3.32).toFixed(2);
            const newDiv = document.createElement('div');
            newDiv.className = 'container';
            newDiv.innerHTML = `
                <div class="inside-container">
                    <div>${symbol}</div>
                    <div>${id}</div>
                    <div class="more-info-btn">
                        <button>more info </button>
                        <span class="hidden">USD: ${price} <br> ILS: ${shekel}</span>
                    </div>
                </div>
                <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" data-coin-id="${id}">
                </div>`;
            const checkbox = newDiv.querySelector('input[type="checkbox"]');
            if (markedCoins.has(id)) {
                checkbox.checked = true;
            }
            checkbox.addEventListener('change', handleCheckboxChange);
            inHere.appendChild(newDiv);
        });
    };

    const handleCheckboxChange = (event) => {
        const checkbox = event.target;
        const coinId = checkbox.dataset.coinId;
        if (checkbox.checked) {
            if (markedCoins.size >= 5) {
                checkbox.checked = false;
                alert("You've reached the number limit(5). Please remove a coin to choose another.");
            } else {
                markedCoins.add(coinId);
            }
        } else {
            markedCoins.delete(coinId);
        }
        console.log('Selected coins:', markedCoins);
        const markedArray = [...markedCoins];
        const jsonString = JSON.stringify(markedArray);
        localStorage.setItem('selectedCoins', jsonString);
    };

    const findCoins = (coins) => {
        const userInput = document.getElementById('searchInfo').value.toLowerCase();
        const filteredCoins = coins.filter(({ symbol, id }) => {
            return symbol.toLowerCase().includes(userInput) || id.toLowerCase().includes(userInput);
        });
        if (filteredCoins.length === 0) {
            document.getElementById('inHere').innerHTML = `<p>Can't find any coin. Please try again.</p>`;
        } else {
            showAllTokens(filteredCoins);
        }
    };

    const handleLiveReportTab = async () => {
        if (liveChartInstance) {
            liveChartInstance.destroy();
        }
        if (liveChartInterval) {
            clearInterval(liveChartInterval);
        }

        const selectedCoins = AllCoins.filter(coin => markedCoins.has(coin.id));
        const liveChartContainer = document.getElementById('profile-tab-pane');
        
        if (selectedCoins.length === 0) {
            liveChartContainer.innerHTML = '<p style="text-align: center; margin-top: 50px;">Please select at least one coin from the Home tab to view the live report.</p>';
            return;
        }

        liveChartContainer.innerHTML = `<div class="canvasDiv" style="height: 400px; width: 800px; margin: 20px auto;"><canvas id="LiveChart"></canvas></div>`;
        const ctx = document.getElementById('LiveChart').getContext('2d');
        const datasets = selectedCoins.map(coin => ({
            label: coin.symbol,
            data: [],
            borderColor: '#' + Math.floor(Math.random() * 16777215).toString(16),
            fill: false,
            tension: 0.1
        }));
        const labels = [];
        
        const config = {
            type: 'line',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'top',
                    },
                    title: {
                        display: true,
                        text: 'Live Cryptocurrency Prices'
                    }
                },
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Time'
                        }
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Price (USD)'
                        }
                    }
                }
            },
        };

        liveChartInstance = new Chart(ctx, config);

        liveChartInterval = setInterval(async () => {
            const now = new Date();
            const timeLabel = now.toLocaleTimeString();
            if (labels.length > 20) {
                labels.shift();
            }
            labels.push(timeLabel);

            datasets.forEach(async (dataset, index) => {
                const coin = selectedCoins[index];
                try {
                    const coinPriceData = await getData(`https://rest.coincap.io/v3/assets/${coin.id}`, API_KEY);
                    const price = parseFloat(coinPriceData.data.priceUsd).toFixed(8);
                    dataset.data.push(price);
                    if (dataset.data.length > 20) {
                        dataset.data.shift();
                    }
                } catch (err) {
                    console.error(`Error fetching price for ${coin.symbol}:`, err);
                }
            });
            
            liveChartInstance.update();
        }, 2000);
    };

    try {
        const tokens = await getData('https://rest.coincap.io/v3/assets', API_KEY);
        const coins = tokens.data || tokens;
        AllCoins = coins;
        showAllTokens(AllCoins);
        console.log(tokens);

        document.getElementById('profile-tab').addEventListener('shown.bs.tab', handleLiveReportTab);
        document.getElementById('home-tab').addEventListener('shown.bs.tab', () => {
            if (liveChartInterval) {
                clearInterval(liveChartInterval);
                liveChartInterval = null;
            }
        });
        document.getElementById('contact-tab').addEventListener('shown.bs.tab', () => {
            if (liveChartInterval) {
                clearInterval(liveChartInterval);
                liveChartInterval = null;
            }
        });
        document.getElementById('resetBtn').addEventListener('click', () => {
            document.getElementById('searchInfo').value = '';
            markedCoins = new Set();
            localStorage.setItem('selectedCoins', JSON.stringify([]));
            showAllTokens(AllCoins);
        });
        document.getElementById('searchBtn').addEventListener('click', () => { findCoins(AllCoins) });

    } catch (err) {
        console.log(err);
    }
})();