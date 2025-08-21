(async () => {
    const coins = await fetchCoins(); // Limit to first 20 coins for display
    displayCoins(coins.slice(0, 100));
    handleUserInteractions()

    async function fetchCoins() {
        try {
            const apiUrl = "https://api.coingecko.com/api/v3/coins/list";
            const response = await fetch(apiUrl);
            const coins = await response.json();
            return coins;

        } catch (error) {
            // אם משהו השתבש (למשל, אין אינטרנט), הקוד כאן ירוץ
            console.error("אופס, משהו השתבש:", error);
        }
    }


    function displayCoins(coins) {
        const content = document.getElementById("content");
        content.innerHTML = "";
        const allCardsHTML = coins.map(coin => {
            const collapseId = `collapse-${coin.id}`;
            return `<div class="col-md-4 col-lg-3 mb-4">
            <div class="card">
                <div class="card-body">
                    <div class="form-check form-switch float-end">
                        <input class="form-check-input" type="checkbox" role="switch">
                    </div>
                    
                    <h5 class="card-title">${coin.symbol.toUpperCase()}</h5>
                    <p class="card-text">${coin.name}</p>

                    <button
                        class="btn btn-primary more-info-btn" 
                        data-coin-id="${coin.id}"
                    >
                        More Info
                    </button>
                    <div class="collapse" id="${collapseId}">
                            <div class="mt-3 more-info-content">
                                <!-- המידע הנוסף יופיע כאן -->
                                <!-- נוסיף ספינר שיוצג בזמן ההמתנה למידע -->
                                <div class="spinner-border spinner-border-sm" role="status">
                                    <span class="visually-hidden">Loading...</span>
                            </div>
                        </div>
                    </div>        
                </div>
            </div>
        </div>
    `}).join("");
        content.innerHTML += allCardsHTML;
    }


    function handleUserInteractions() {
        const contentDiv = document.getElementById("content");
        contentDiv.addEventListener("click", (event) => {
            const clickedElement = event.target;
            if (clickedElement.classList.contains("more-info-btn")) {
                const coinId = clickedElement.dataset.coinId;
                console.log(`זוהתה לחיצה על כפתור! המטבע הוא: ${coinId}`);

            }
        });
    }

})()
