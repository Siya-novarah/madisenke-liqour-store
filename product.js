/* ============================================================
   product.js — Dynamic Product Page Logic + Real‑time Stock
   ============================================================ */

(function () {
  "use strict";

  if (!document.getElementById("product-page")) return;

  const CART_KEY = "madisenke_cart";
  const SMALL_VOLUMES = [275, 330, 335, 375, 500];

  const page = document.getElementById("product-page");
  const loadingState = document.getElementById("loading-state");
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toast-message");

  let currentProduct = null;
  let allProducts = [];
  let currentPrice = 0;

  init();

  async function init() {
    try {
      const products = await fetchProducts();
      allProducts = products;
      const id = getProductIdFromURL();

      if (!id) {
        showError(
          "No Product Selected",
          "Please select a product from our catalogue.",
        );
        return;
      }

      currentProduct = allProducts.find((p) => p.id === id);
      if (!currentProduct) {
        showError("Product Not Found", `No product with ID "${id}".`);
        return;
      }

      currentPrice = currentProduct.price;
      document.title = `${currentProduct.name} – Madisenke Liquor Store`;
      renderProduct();
    } catch (err) {
      console.error("Error loading product:", err);
      showError("Something Went Wrong", "Please refresh the page.");
    }
  }

  async function fetchProducts() {
    if (typeof _supabase !== "undefined") {
      try {
        const { data, error } = await _supabase.from("products").select("*");
        if (!error && data && data.length > 0) {
          return data.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: parseFloat(p.price),
            image: p.image,
            category: p.category,
            stock: p.stock,
            shippingDays: p.shipping_days,
            details: p.details || {},
            bulkPricing: p.bulk_pricing || {},
          }));
        }
      } catch (e) {
        console.warn(
          "Supabase fetch failed, falling back to products.json:",
          e,
        );
      }
    }
    const res = await fetch("products.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.products;
  }

  function getProductIdFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get("id");
  }

  function getFallbackBackUrl() {
    if (document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if (ref.origin === window.location.origin && !ref.pathname.endsWith("product.html")) {
          return document.referrer;
        }
      } catch {}
    }
    return "index.html";
  }

  function showError(title, message) {
    loadingState.style.display = "none";
    const backHref = getFallbackBackUrl();
    page.innerHTML += `
      <div class="error-state fade-in">
        <div class="error-icon"><i class="fas fa-wine-bottle"></i></div>
        <h2>${title}</h2>
        <p>${message}</p>
        <a href="${backHref}" class="back-btn"><i class="fas fa-arrow-left"></i> Back to Products</a>
      </div>`;
  }

  function isSixPackEligible() {
    const volStr =
      (currentProduct.details && currentProduct.details.Volume) || "";
    const volume = parseInt(volStr) || 0;
    return SMALL_VOLUMES.includes(volume);
  }

  function getUnitPrice(qty) {
    const bp = currentProduct.bulkPricing || {};
    const tiers = Object.keys(bp)
      .map(Number)
      .sort((a, b) => a - b);
    let price = currentPrice;
    for (const tier of tiers) {
      if (qty >= tier) price = bp[tier];
    }
    return parseFloat(price);
  }

  function updateQuantityUI() {
    const qtyInput = document.getElementById("qty-input");
    let qty = parseInt(qtyInput.value);
    if (isNaN(qty) || qty < 1) qty = 1;
    qtyInput.value = qty;

    const unitPrice = getUnitPrice(qty);
    const total = unitPrice * qty;

    const unitPriceSpan = document.getElementById("unit-price-display");
    const totalSpan = document.getElementById("total-price-display");
    if (unitPriceSpan) unitPriceSpan.textContent = `R${unitPrice.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `R${total.toFixed(2)}`;

    const badge = document.getElementById("sixpack-badge");
    if (badge) {
      if (isSixPackEligible() && qty === 6) badge.style.display = "flex";
      else badge.style.display = "none";
    }
  }

  function renderProduct() {
    const p = currentProduct;
    loadingState.style.display = "none";

    const stockStatus = getStockStatus(p.stock);
    const specsHTML = renderSpecs(p.details);
    const relatedHTML = renderRelated(p);

    const categoryPage = getCategoryPage(p.category);
    const backLabel = categoryPage === "index.html" ? "Back to Products" : `Back to ${p.category}`;

    page.innerHTML = `
      <nav class="breadcrumb fade-in" aria-label="Breadcrumb">
        <a href="index.html"><i class="fas fa-home"></i> Home</a>
        <span class="separator"><i class="fas fa-chevron-right"></i></span>
        <a href="${categoryPage}">${p.category}</a>
        <span class="separator"><i class="fas fa-chevron-right"></i></span>
        <span class="current">${p.name}</span>
      </nav>

      <div class="top-actions fade-in">
        <a href="${categoryPage}" class="back-btn"><i class="fas fa-arrow-left"></i> ${backLabel}</a>
        <div class="action-buttons">
          <div class="share-wrapper">
            <button class="share-btn" id="share-btn"><i class="fas fa-share-alt"></i> Share</button>
            <div class="share-dropdown" id="share-dropdown">
              <button class="share-option" data-action="copy"><i class="fas fa-link"></i> Copy Link</button>
              <button class="share-option" data-action="whatsapp"><i class="fab fa-whatsapp"></i> WhatsApp</button>
              <button class="share-option" data-action="facebook"><i class="fab fa-facebook-f"></i> Facebook</button>
              <button class="share-option" data-action="twitter"><i class="fab fa-twitter"></i> Twitter</button>
            </div>
          </div>
          <a href="cart.html" class="cart-icon-btn"><i class="fas fa-shopping-cart"></i><span class="cart-count-badge">0</span></a>
        </div>
      </div>

      <section class="product-hero">
        <div class="product-image-section fade-in-delay-1">
          <div class="product-image-wrapper">
            <span class="category-tag">${p.category}</span>
            <span class="stock-badge ${stockStatus.class}">${stockStatus.label}</span>
            <img src="${p.image}" alt="${p.name}">
          </div>
        </div>
        <div class="product-info-section fade-in-delay-2">
          <h1 class="product-title">${p.name}</h1>
          <div class="price-display">
            <span class="price-current" id="price-display">R${currentPrice.toFixed(2)}</span>
            <span class="price-label">per unit (base price)</span>
          </div>
          <div class="description-box">
            <h3><i class="fas fa-align-left"></i> Product Description</h3>
            <p class="description-text">${p.description}</p>
          </div>
          <div class="shipping-info">
            <div class="info-chip"><i class="fas fa-truck"></i> Est. ${p.shippingDays || "3-5"} business days</div>
            <div class="info-chip"><i class="fas fa-box"></i> ${p.stock} in stock</div>
            <div class="info-chip"><i class="fas fa-shield-alt"></i> Quality guaranteed</div>
          </div>
          <div class="special-instructions">
            <label for="special-notes"><i class="fas fa-sticky-note"></i> Special Instructions / Notes</label>
            <textarea id="special-notes" placeholder="e.g. Gift wrapping, ice packs, delivery instructions…"></textarea>
          </div>
          <div class="quantity-selector">
            <div class="selector-control">
              <label for="qty-input">Quantity:</label>
              <div class="qty-input-group">
                <button class="qty-btn qty-minus" type="button">−</button>
                <input type="number" id="qty-input" value="1" min="1" step="1">
                <button class="qty-btn qty-plus" type="button">+</button>
              </div>
            </div>
            <div class="price-breakdown">
              <div class="unit-price-info"><span>Price per unit:</span><strong id="unit-price-display">R${currentPrice.toFixed(2)}</strong></div>
              <div class="total-price-info"><span>Total:</span><strong id="total-price-display">R${currentPrice.toFixed(2)}</strong></div>
            </div>
            <div id="sixpack-badge" class="sixpack-badge" style="display: none;"><i class="fas fa-boxes"></i> 6‑pack pricing applied!</div>
            <button class="add-cart-btn-main" id="main-add-cart-btn"><i class="fas fa-cart-plus"></i> Add to Cart</button>
          </div>
        </div>
      </section>

      <section class="specs-section fade-in-delay-3">
        <h2 class="section-heading"><i class="fas fa-list-ul"></i> Product Specifications</h2>
        <div class="specs-grid">${specsHTML}</div>
      </section>

      ${relatedHTML}
    `;

    bindEvents();
    updateCartCountBadge();

    // Real‑time stock update
    if (typeof _supabase !== "undefined") {
      const productChannel = _supabase
        .channel(`product-${currentProduct.id}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "products",
            filter: `id=eq.${currentProduct.id}`,
          },
          (payload) => {
            const newStock = payload.new.stock;
            const stockBadge = document.querySelector(".stock-badge");
            const shippingInfo = document.querySelector(
              ".shipping-info .info-chip:nth-child(2)",
            );
            if (stockBadge) {
              if (newStock <= 0) {
                stockBadge.textContent = "Out of Stock";
                stockBadge.className = "stock-badge out-of-stock";
                document.getElementById("main-add-cart-btn").disabled = true;
              } else if (newStock <= 20) {
                stockBadge.textContent = "Low Stock";
                stockBadge.className = "stock-badge low-stock";
              } else {
                stockBadge.textContent = "In Stock";
                stockBadge.className = "stock-badge in-stock";
              }
            }
            if (shippingInfo)
              shippingInfo.innerHTML = `<i class="fas fa-box"></i> ${newStock} in stock`;
          },
        )
        .subscribe();
    }
  }

  function getStockStatus(stock) {
    if (stock <= 0) return { label: "Out of Stock", class: "out-of-stock" };
    if (stock <= 20) return { label: "Low Stock", class: "low-stock" };
    return { label: "In Stock", class: "in-stock" };
  }

  function renderSpecs(details) {
    if (!details) return "<p>No specifications available.</p>";
    return Object.entries(details)
      .map(
        ([key, val]) => `
      <div class="spec-item"><div class="spec-label">${key}</div><div class="spec-value">${val}</div></div>
    `,
      )
      .join("");
  }

  function renderRelated(product) {
    const related = allProducts.filter(
      (p) => p.category === product.category && p.id !== product.id,
    );
    if (related.length === 0) return "";
    const cards = related
      .slice(0, 4)
      .map(
        (r) => `
      <a href="product.html?id=${r.id}" class="related-card">
        <img src="${r.image}" alt="${r.name}" />
        <h4>${r.name}</h4>
        <span class="related-price">R${r.price.toFixed(2)}</span>
      </a>
    `,
      )
      .join("");
    return `
      <section class="related-section fade-in-delay-3">
        <h2 class="section-heading"><i class="fas fa-wine-glass-alt"></i> More from ${product.category}</h2>
        <div class="related-grid">${cards}</div>
      </section>`;
  }

  function getCategoryPage(category) {
    if (!category) return "index.html";
    const map = {
      beer: "beer.html",
      cider: "cider.html",
      whiskey: "whiskey.html",
      vodka: "vodka.html",
      gin: "gin.html",
      brandy: "brandy.html",
      cognac: "cognac.html",
      liqueur: "Liqueur.html",
      "pre mixed drinks": "rtd.html",
      wines: "wines.html",
    };
    return map[category.trim().toLowerCase()] || "index.html";
  }

  function updateCartCountBadge() {
    const cart = getCart();
    const totalItems = cart.reduce(
      (sum, item) => sum + (item.quantity || 1),
      0,
    );
    const badge = document.getElementById("cart-count-badge");
    if (badge) badge.textContent = totalItems;
  }

  function getCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  }

  function addToCart(item) {
    const cart = getCart();
    const existing = cart.find((c) => c.id === item.id);
    if (existing) {
      existing.quantity += item.quantity;
      existing.total = (existing.unitPrice * existing.quantity).toFixed(2);
    } else {
      cart.push(item);
    }
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartCountBadge();
  }

  function bindEvents() {
    // Share logic (same as before)
    const shareBtn = document.getElementById("share-btn");
    const shareDropdown = document.getElementById("share-dropdown");
    if (shareBtn && shareDropdown) {
      shareBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        shareDropdown.classList.toggle("active");
      });
      document.addEventListener("click", () =>
        shareDropdown.classList.remove("active"),
      );
      shareDropdown.addEventListener("click", (e) => e.stopPropagation());
      shareDropdown.querySelectorAll(".share-option").forEach((opt) => {
        opt.addEventListener("click", () => {
          const action = opt.dataset.action;
          const url = window.location.href;
          const text = `Check out ${currentProduct.name} at Madisenke Liquor Store!`;
          if (action === "copy")
            navigator.clipboard
              .writeText(url)
              .then(() => showToast("Link copied!"));
          else if (action === "whatsapp")
            window.open(
              `https://wa.me/?text=${encodeURIComponent(text + " " + url)}`,
              "_blank",
            );
          else if (action === "facebook")
            window.open(
              `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
              "_blank",
            );
          else if (action === "twitter")
            window.open(
              `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
              "_blank",
            );
          shareDropdown.classList.remove("active");
        });
      });
    }

    // Quantity selector
    const minusBtn = document.querySelector(".qty-minus");
    const plusBtn = document.querySelector(".qty-plus");
    const qtyInput = document.getElementById("qty-input");
    if (minusBtn && plusBtn && qtyInput) {
      const update = () => updateQuantityUI();
      minusBtn.addEventListener("click", () => {
        let val = parseInt(qtyInput.value);
        if (val > 1) qtyInput.value = val - 1;
        update();
      });
      plusBtn.addEventListener("click", () => {
        let val = parseInt(qtyInput.value);
        qtyInput.value = val + 1;
        update();
      });
      qtyInput.addEventListener("input", update);
      updateQuantityUI();
    }

    // Add to Cart button
    const mainCartBtn = document.getElementById("main-add-cart-btn");
    if (mainCartBtn) {
      mainCartBtn.addEventListener("click", () => {
        const qty = parseInt(qtyInput.value) || 1;
        const unitPrice = getUnitPrice(qty);
        const notes = document.getElementById("special-notes")?.value || "";
        addToCart({
          id: currentProduct.id,
          name: currentProduct.name,
          image: currentProduct.image,
          unitPrice: unitPrice,
          quantity: qty,
          total: (unitPrice * qty).toFixed(2),
          notes: notes,
          addedAt: new Date().toISOString(),
        });
        showToast(`${qty}× ${currentProduct.name} added to cart!`);
        updateCartCountBadge();
        mainCartBtn.innerHTML = '<i class="fas fa-check"></i> Added!';
        mainCartBtn.style.background =
          "linear-gradient(135deg, #43a047, #66bb6a)";
        setTimeout(() => {
          mainCartBtn.innerHTML =
            '<i class="fas fa-cart-plus"></i> Add to Cart';
          mainCartBtn.style.background = "";
        }, 1500);
      });
    }
  }

  function showToast(message) {
    toastMsg.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3000);
  }
})();
