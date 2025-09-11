"use strict";

(async () => {
  const getData = (url) => fetch(url).then((res) => res.json());
  let allCoins = [];
  let pinnedCoins = JSON.parse(localStorage.getItem("pinnedCoins")) || [];

  const fetchCoin = async () =>
    await getData(`https://api.coingecko.com/api/v3/coins/list`);

const getCoin = (coins) => {
  return coins
    .map(({ id, name }) => `
      <div class="value" data-id="${id}">
        <div class="left">
          <h5 title="${name}">${name}</h5>

          <div class="button-row">
            <label class="pin-label" style="margin-right:8px;">
              <input type="checkbox" class="coin-checkbox" ${pinnedCoins.includes(id) ? "checked" : ""}>
              Pin
            </label>

            <button class="more-info">More info</button>
          </div>
          <p class="coin-id">${id}</p>
        </div>

        <div class="reserved">
          <div class="logo" aria-hidden="true"></div>
          <div class="rates" aria-hidden="true"></div>
        </div>
      </div>
    `)
    .join("");
};


  const renderHTML = (coinsToRender) => {
    const pinned = coinsToRender.filter((c) => pinnedCoins.includes(c.id));
    const rest = coinsToRender.filter((c) => !pinnedCoins.includes(c.id));
    const ordered = [...pinned, ...rest];

    document.getElementById("coins").innerHTML = getCoin(ordered);
    setupMoreInfoButtons();
    setupCheckboxes();
  };

const setupMoreInfoButtons = () => {
  document.querySelectorAll(".more-info").forEach((btn) => {
    btn.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const parentDiv = button.closest(".value");
      const coinId = parentDiv.getAttribute("data-id");

      const reserved = parentDiv.querySelector(".reserved");
      let logoBox = reserved.querySelector(".logo");
      let ratesBox = reserved.querySelector(".rates");

      if (!logoBox) {
        logoBox = document.createElement("div");
        logoBox.className = "logo";
        reserved.insertBefore(logoBox, reserved.firstChild);
      }
      if (!ratesBox) {
        ratesBox = document.createElement("div");
        ratesBox.className = "rates";
        reserved.appendChild(ratesBox);
      }

      if (ratesBox.classList && ratesBox.classList.contains("show")) {
        ratesBox.classList.remove("show");
        button.textContent = "More info";
        return;
      }

      let cachedRaw = localStorage.getItem(`coin_${coinId}`);
      let usedCache = false;
      if (cachedRaw) {
        try {
          const parsed = JSON.parse(cachedRaw);
          if (parsed && parsed.image && parsed.prices) {
            logoBox.innerHTML = parsed.image
              ? `<img src="${parsed.image}" alt="${parsed.name}" width="40" height="40" style="object-fit:contain;display:block;">`
              : "";
            ratesBox.innerHTML = `
                <div class="line">USD: ${parsed.symbols?.usd || "$"}${parsed.prices.usd}</div>
                <div class="line">EUR: ${parsed.symbols?.eur || "€"}${parsed.prices.eur}</div>
                <div class="line">ILS: ${parsed.symbols?.ils || "₪"}${parsed.prices.ils}</div>
              `;
              
            usedCache = true;
          }
        } catch (e) {
          localStorage.removeItem(`coin_${coinId}`);
        }
      }

      if (!usedCache) {

        ratesBox.innerHTML = `<div class="line">Loading…</div>`;
        logoBox.innerHTML = "";
        try {
          const data = await getData(`https://api.coingecko.com/api/v3/coins/${coinId}`);
          const image = data.image?.large || data.image?.thumb || "";
          const prices = data.market_data?.current_price || {};
          const symbols = { usd: "$", eur: "€", ils: "₪" };


          if (!prices || prices.usd === undefined || prices.eur === undefined || prices.ils === undefined) {
            throw new Error("couldn't retrieve price");
          }

          logoBox.innerHTML = image
            ? `<img src="${image}" alt="${data.name}" width="40" height="40" style="object-fit:contain;display:block;">`
            : "";
          ratesBox.innerHTML = `
            <div class="line">USD: ${symbols.usd}${prices.usd}</div>
            <div class="line">EUR: ${symbols.eur}${prices.eur}</div>
            <div class="line">ILS: ${symbols.ils}${prices.ils}</div>
          `;

          localStorage.setItem(
            `coin_${coinId}`,
            JSON.stringify({
              name: data.name,
              image,
              prices: { usd: prices.usd, eur: prices.eur, ils: prices.ils },
              symbols,
              time: Date.now(),
            })
          );
        } catch (err) {
          ratesBox.innerHTML = `<div class="line" style="color:red">${err.message}</div>`;
        }
      }


      requestAnimationFrame(() => {
        ratesBox.classList.add("show");
        button.textContent = "Less info";
      });
    });
  });
};


  const setupCheckboxes = () => {
    document.querySelectorAll(".coin-checkbox").forEach((checkbox) => {
      checkbox.addEventListener("change", (e) => {
        const coinId = e.target.closest(".value").getAttribute("data-id");

        if (e.target.checked) {
          if (pinnedCoins.length >= 5) {
            alert("You can only pin up to 5 coins.");
            e.target.checked = false;
            return;
          }
          if (!pinnedCoins.includes(coinId)) pinnedCoins.push(coinId);
        } else {
          pinnedCoins = pinnedCoins.filter((id) => id !== coinId);
        }

        localStorage.setItem("pinnedCoins", JSON.stringify(pinnedCoins));

        renderHTML(allCoins.slice(0, 100));
      });
    });
  };


  const setupSearch = () => {
    const searchBar = document.getElementById("searchBar");
    const suggestions = document.getElementById("suggestions");

    searchBar.addEventListener("input", () => {
      const query = searchBar.value.toLowerCase();
      if (!query) {
        suggestions.classList.add("hidden");
        suggestions.innerHTML = "";
        return;
      }

      const matches = allCoins
        .filter(
          (c) =>
            c.name.toLowerCase().includes(query) ||
            c.id.toLowerCase().includes(query)
        )
        .slice(0, 10);

      if (matches.length === 0) {
        suggestions.innerHTML = "<div>No results</div>";
      } else {
        suggestions.innerHTML = matches
          .map((c) => `<div data-id="${c.id}">${c.name} (${c.id})</div>`)
          .join("");
      }

      suggestions.classList.remove("hidden");

      suggestions.querySelectorAll("div").forEach((div) => {
        div.addEventListener("click", () => {
          const coinId = div.getAttribute("data-id");
          const coin = allCoins.find((c) => c.id === coinId);
          renderHTML([coin]);
          suggestions.classList.add("hidden");
          searchBar.value = "";
        });
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#navbar")) {
        suggestions.classList.add("hidden");
      }
    });
  };

  allCoins = await fetchCoin();
  renderHTML(allCoins.slice(0, 100));
  setupSearch();
})();
