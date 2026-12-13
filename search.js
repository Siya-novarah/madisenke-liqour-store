/* ============================================================
   search.js — Search Page Logic
   ============================================================ */

(async function() {
  const params = new URLSearchParams(window.location.search);
  const queryParam = params.get('q');
  const queryDisplay = document.getElementById('search-query-display');
  const resultsContainer = document.getElementById('search-results');
  const searchInput = document.getElementById('searchInput');

  if (searchInput && queryParam) {
    searchInput.value = queryParam;
  }

  if (!queryParam) {
    queryDisplay.textContent = "Please enter a search query in the bar above.";
    resultsContainer.innerHTML = "";
    return;
  }

  queryDisplay.innerHTML = `Showing results for: <strong>"${queryParam}"</strong>`;
  resultsContainer.innerHTML = '<p style="text-align:center;width:100%;font-size:1.2rem;">Loading products... <i class="fas fa-spinner fa-spin"></i></p>';

  async function fetchProducts() {
    // Try Supabase first
    if (typeof _supabase !== 'undefined') {
      try {
        const { data, error } = await _supabase
          .from('products')
          .select('*');

        if (!error && data && data.length > 0) {
          // Map snake_case DB columns to camelCase for compatibility
          return data.map(p => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: parseFloat(p.price),
            image: p.image,
            category: p.category,
            stock: p.stock,
            shippingDays: p.shipping_days,
            details: p.details || {},
            bulkPricing: p.bulk_pricing || {}
          }));
        }
      } catch (e) {
        console.warn('Supabase fetch failed, falling back to products.json:', e);
      }
    }

    // Fallback to local JSON
    const res = await fetch("products.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.products;
  }

  try {
    const products = await fetchProducts();
    const lowerQuery = queryParam.toLowerCase();
    
    const matchedProducts = products.filter(p => {
      const nameMatch = p.name && p.name.toLowerCase().includes(lowerQuery);
      const catMatch = p.category && p.category.toLowerCase().includes(lowerQuery);
      const descMatch = p.description && p.description.toLowerCase().includes(lowerQuery);
      return nameMatch || catMatch || descMatch;
    });

    if (matchedProducts.length === 0) {
      resultsContainer.innerHTML = '<p style="text-align:center;width:100%;font-size:1.2rem;">No products found matching your search.</p>';
      return;
    }

    resultsContainer.innerHTML = matchedProducts.map(p => `
      <div class="card">
        <a href="product.html?id=${p.id}">
          <img src="${p.image}" alt="${p.name}" />
          <h2>${p.name}</h2>
        </a>
        <button
          class="add-to-cart-btn"
          data-product="${p.name}"
          data-price="${p.price}"
          data-id="${p.id}"
          data-image="${p.image}"
        >
          Add to Cart
        </button>
      </div>
    `).join('');

    // Note: The cart-global.js MutationObserver will automatically bind the Add to Cart buttons.

  } catch (err) {
    console.error("Error fetching products:", err);
    resultsContainer.innerHTML = '<p style="text-align:center;width:100%;color:red;font-size:1.2rem;">Error loading results. Please try again later.</p>';
  }
})();
