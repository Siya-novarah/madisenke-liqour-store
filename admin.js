/* ============================================================
   admin.js — Admin Dashboard Logic
   ============================================================ */

(function () {
  "use strict";

  // ── DOM References ──────────────────────────────────────────
  const gate = document.getElementById("admin-gate");
  const denied = document.getElementById("access-denied");
  const dashboard = document.getElementById("admin-dashboard");
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toast-message");

  const productModal = document.getElementById("product-modal-backdrop");
  const pmTitle = document.getElementById("product-modal-title");
  const pmError = document.getElementById("product-modal-error");
  const pmId = document.getElementById("pm-id");
  const pmName = document.getElementById("pm-name");
  const pmDescription = document.getElementById("pm-description");
  const pmPrice = document.getElementById("pm-price");
  const pmStock = document.getElementById("pm-stock");
  const pmCategory = document.getElementById("pm-category");
  const pmShipping = document.getElementById("pm-shipping");
  const pmImage = document.getElementById("pm-image");
  const pmVolume = document.getElementById("pm-volume");
  const pmAlcohol = document.getElementById("pm-alcohol");
  const pmType = document.getElementById("pm-type");
  const pmPackaging = document.getElementById("pm-packaging");
  const pmCountry = document.getElementById("pm-country");
  const bulkTiersContainer = document.getElementById("bulk-tiers-container");
  const btnAddBulkTier = document.getElementById("btn-add-bulk-tier");
  const pmSubmit = document.getElementById("pm-submit");
  const pmCancel = document.getElementById("pm-cancel");

  let editingProductId = null;
  let existingExtraDetails = {};

  // ── Init: Check Admin Access ────────────────────────────────
  checkAccess();

  async function checkAccess() {
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      const user = await getCurrentUser();

      if (!user) {
        showDenied();
        return;
      }

      const profile = await getUserProfile(user.id);

      if (!profile || !profile.is_admin) {
        showDenied();
        return;
      }

      // Authenticated admin — show dashboard
      gate.style.display = "none";
      dashboard.style.display = "block";
      document.getElementById("admin-user-name").textContent =
        profile.full_name || profile.email || "Admin";

      // Load data (Now with all functions present!)
      loadStats();
      loadProducts();
      loadOrders();
      loadUsers();
      loadTopProducts();
      loadRevenueChart();
      initTabs();
      initProductModal();

      document
        .getElementById("admin-signout-btn")
        .addEventListener("click", async () => {
          await authSignOut();
          window.location.href = "index.html";
        });
    } catch (err) {
      console.error("Admin access check failed:", err);
      showDenied();
    }
  }

  function showDenied() {
    gate.style.display = "none";
    denied.style.display = "flex";
  }

  function adminToast(message) {
    toastMsg.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3000);
  }

  function initTabs() {
    const tabs = document.querySelectorAll(".tab-btn");
    const contents = document.querySelectorAll(".tab-content");

    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabs.forEach((t) => t.classList.remove("active"));
        contents.forEach((c) => c.classList.remove("active"));
        btn.classList.add("active");
        document
          .getElementById(`tab-${btn.dataset.tab}`)
          .classList.add("active");
      });
    });
  }

  // ── Load Stats ──────────────────────────────────────────────
  async function loadStats() {
    try {
      const { count: productCount } = await _supabase
        .from("products")
        .select("*", { count: "exact", head: true });
      document.getElementById("stat-products").textContent = productCount || 0;

      const { count: userCount } = await _supabase
        .from("profiles")
        .select("*", { count: "exact", head: true });
      document.getElementById("stat-users").textContent = userCount || 0;

      // FIXED: Using total_amount instead of total
      const { data: orders } = await _supabase
        .from("orders")
        .select("total_amount");
      const orderCount = orders ? orders.length : 0;
      const revenue = orders
        ? orders.reduce((sum, o) => sum + parseFloat(o.total_amount || 0), 0)
        : 0;

      document.getElementById("stat-orders").textContent = orderCount;
      document.getElementById("stat-revenue").textContent =
        `R${revenue.toFixed(0)}`;
    } catch (err) {
      console.error("Failed to load stats:", err);
    }
  }

  // ── Load Orders ─────────────────────────────────────────────
  async function loadOrders() {
    const tbody = document.getElementById("orders-tbody");
    if (!tbody) return;

    tbody.innerHTML =
      '<tr><td colspan="7" style="text-align:center;padding:30px;">Loading…</td></tr>';

    try {
      const { data: orders, error } = await _supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!orders || orders.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center;color:#999;">No orders found.</td></tr>';
        return;
      }

      tbody.innerHTML = orders
        .map((o) => {
          const date = new Date(o.created_at).toLocaleString("en-ZA", {
            dateStyle: "short",
            timeStyle: "short",
          });
          const typeBadge =
            o.fulfillment_type === "Delivery"
              ? '<span class="stock-badge" style="background:#e3f2fd;color:#1565c0;">🚚 Delivery</span>'
              : '<span class="stock-badge" style="background:#e8f5e9;color:#2e7d32;">🏪 Collection</span>';

          const currentStatus = o.status || "Pending";

          return `
          <tr>
            <td><strong>#${o.id.slice(0, 8)}</strong></td>
            <td>${date}</td>
            <td>${o.customer_name || "Guest"}<br><small style="color:#666;">${o.customer_email}</small></td>
            <td>${typeBadge}</td>
            <td><strong>R${parseFloat(o.total_amount).toFixed(2)}</strong></td>
            <td>
              <select class="status-select" onchange="updateOrderStatus('${o.id}', this.value)" style="padding:6px; border-radius:6px; border:1px solid #ccc; font-weight:600;">
                <option value="Pending" ${currentStatus === "Pending" ? "selected" : ""}>Pending</option>
                <option value="Paid" ${currentStatus === "Paid" ? "selected" : ""}>Paid</option>
                <option value="Ready for Collection" ${currentStatus === "Ready for Collection" ? "selected" : ""}>Ready for Collection</option>
                <option value="Out for Delivery" ${currentStatus === "Out for Delivery" ? "selected" : ""}>Out for Delivery</option>
                <option value="Completed" ${currentStatus === "Completed" ? "selected" : ""}>Completed</option>
                <option value="Cancelled" ${currentStatus === "Cancelled" ? "selected" : ""}>Cancelled</option>
              </select>
            </td>
            <td>
              <button class="admin-btn admin-btn-sm admin-btn-primary" onclick="viewOrderDetails('${o.id}')">
                <i class="fas fa-eye"></i> View
              </button>
            </td>
          </tr>`;
        })
        .join("");
    } catch (err) {
      console.error("Failed to load orders:", err);
      tbody.innerHTML =
        '<tr><td colspan="7" style="text-align:center;color:#ff4444;">Failed to load orders.</td></tr>';
    }
  }

  // ── Load Products ───────────────────────────────────────────
  async function loadProducts() {
    const tbody = document.getElementById("products-tbody");
    tbody.innerHTML =
      '<tr><td colspan="6" style="text-align:center;padding:30px;">Loading…</td></tr>';

    try {
      const { data: products, error } = await _supabase
        .from("products")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw error;

      if (!products || products.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" style="text-align:center;padding:30px;color:#999;">No products found. Add some!</td></tr>';
        return;
      }

      tbody.innerHTML = products
        .map((p) => {
          const stockClass =
            p.stock > 50
              ? "stock-high"
              : p.stock > 10
                ? "stock-medium"
                : "stock-low";
          return `
          <tr data-id="${p.id}">
            <td><img src="${p.image || "images/placeholder.jpg"}" alt="${p.name}" class="table-product-img" /></td>
            <td><strong>${p.name}</strong></td>
            <td>${p.category || "—"}</td>
            <td>R${parseFloat(p.price).toFixed(2)}</td>
            <td><span class="stock-badge ${stockClass}">${p.stock}</span></td>
            <td>
              <div class="actions-cell">
                <button class="admin-btn admin-btn-sm admin-btn-edit edit-product-btn" data-id="${p.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="admin-btn admin-btn-sm admin-btn-delete delete-product-btn" data-id="${p.id}" data-name="${p.name}"><i class="fas fa-trash"></i> Delete</button>
              </div>
            </td>
          </tr>`;
        })
        .join("");

      tbody.querySelectorAll(".edit-product-btn").forEach((btn) => {
        btn.addEventListener("click", () =>
          openEditProduct(btn.dataset.id, products),
        );
      });

      tbody.querySelectorAll(".delete-product-btn").forEach((btn) => {
        btn.addEventListener("click", () =>
          deleteProduct(btn.dataset.id, btn.dataset.name),
        );
      });

      const searchInput = document.getElementById("product-search");
      searchInput.addEventListener("input", () => {
        const q = searchInput.value.toLowerCase();
        tbody.querySelectorAll("tr").forEach((row) => {
          row.style.display = row.textContent.toLowerCase().includes(q)
            ? ""
            : "none";
        });
      });
    } catch (err) {
      console.error("Failed to load products:", err);
      tbody.innerHTML =
        '<tr><td colspan="6" style="text-align:center;color:#ff4444;">Failed to load products.</td></tr>';
    }
  }

  // ── Load Users ──────────────────────────────────────────────
  async function loadUsers() {
    const tbody = document.getElementById("users-tbody");
    tbody.innerHTML =
      '<tr><td colspan="5" style="text-align:center;padding:30px;">Loading…</td></tr>';

    try {
      const { data: profiles, error } = await _supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;

      if (!profiles || profiles.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="5" style="text-align:center;color:#999;">No users found.</td></tr>';
        return;
      }

      tbody.innerHTML = profiles
        .map((p) => {
          const adminClass = p.is_admin ? "yes" : "no";
          const adminText = p.is_admin ? "Admin" : "User";
          const toggleText = p.is_admin ? "Revoke Admin" : "Make Admin";
          const created = new Date(p.created_at).toLocaleDateString("en-ZA");

          return `
          <tr>
            <td>${p.email || "—"}</td>
            <td>${p.full_name || "—"}</td>
            <td><span class="admin-badge ${adminClass}">${adminText}</span></td>
            <td>${created}</td>
            <td>
              <button class="admin-btn admin-btn-sm admin-btn-toggle toggle-admin-btn" data-id="${p.id}" data-admin="${p.is_admin}">
                <i class="fas fa-user-shield"></i> ${toggleText}
              </button>
            </td>
          </tr>`;
        })
        .join("");

      tbody.querySelectorAll(".toggle-admin-btn").forEach((btn) => {
        btn.addEventListener("click", () =>
          toggleAdmin(btn.dataset.id, btn.dataset.admin === "true"),
        );
      });
    } catch (err) {
      console.error("Failed to load users:", err);
      tbody.innerHTML =
        '<tr><td colspan="5" style="text-align:center;color:#ff4444;">Failed to load users.</td></tr>';
    }
  }

  // ── Toggle Admin Status ─────────────────────────────────────
  async function toggleAdmin(userId, currentlyAdmin) {
    if (
      !confirm(
        `Are you sure you want to ${currentlyAdmin ? "revoke" : "grant"} admin privileges?`,
      )
    )
      return;

    try {
      const { error } = await _supabase
        .from("profiles")
        .update({ is_admin: !currentlyAdmin })
        .eq("id", userId);
      if (error) throw error;
      adminToast(
        currentlyAdmin
          ? "Admin privileges removed."
          : "Admin privileges granted.",
      );
      loadUsers();
      loadStats();
    } catch (err) {
      alert("Failed to update: " + err.message);
    }
  }

  // ── Load Top Products ───────────────────────────────────────
  async function loadTopProducts() {
    const container = document.getElementById("top-products-container");

    try {
      const { data: orderItems } = await _supabase
        .from("order_items")
        .select("product_id, quantity");
      let topList = [];

      if (orderItems && orderItems.length > 0) {
        const agg = {};
        orderItems.forEach((item) => {
          if (!agg[item.product_id]) agg[item.product_id] = 0;
          agg[item.product_id] += item.quantity;
        });
        topList = Object.entries(agg)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10);
      }

      if (topList.length === 0) {
        const { data: products } = await _supabase
          .from("products")
          .select("id, name, image, stock, price")
          .order("stock", { ascending: true })
          .limit(10);
        if (products && products.length > 0) {
          container.innerHTML =
            `<p style="grid-column:1/-1;color:#888;margin-bottom:10px;"><i class="fas fa-info-circle"></i> No order data yet. Showing lowest stock.</p>` +
            products
              .map((p, i) =>
                renderTopCard(
                  i,
                  p,
                  `${p.stock} in stock`,
                  `R${parseFloat(p.price).toFixed(2)}`,
                ),
              )
              .join("");
        } else {
          container.innerHTML =
            '<p class="placeholder-text">No products available yet.</p>';
        }
        return;
      }

      const topIds = topList.map(([id]) => id);
      const { data: products } = await _supabase
        .from("products")
        .select("id, name, image, price")
        .in("id", topIds);
      const productMap = {};
      if (products)
        products.forEach((p) => {
          productMap[p.id] = p;
        });

      container.innerHTML = topList
        .map(([productId, qty], i) => {
          const p = productMap[productId] || {
            name: productId,
            image: "",
            price: 0,
          };
          return renderTopCard(
            i,
            p,
            `${qty} units sold`,
            `R${parseFloat(p.price).toFixed(2)}`,
          );
        })
        .join("");
    } catch (err) {
      console.error("Failed to load top products:", err);
    }
  }

  function renderTopCard(index, product, stat1, stat2) {
    const rankClass =
      index === 0
        ? "gold"
        : index === 1
          ? "silver"
          : index === 2
            ? "bronze"
            : "";
    return `
      <div class="top-product-card">
        <div class="top-rank ${rankClass}">#${index + 1}</div>
        <img src="${product.image || "images/placeholder.jpg"}" alt="${product.name}" class="top-product-img" />
        <div class="top-product-info">
          <h4>${product.name}</h4>
          <div class="top-stat"><strong>${stat1}</strong></div>
          <div class="top-stat">${stat2}</div>
        </div>
      </div>`;
  }

  // ── Product Modal Functions (Add/Edit) ──────────────────────
  function initProductModal() {
    document
      .getElementById("add-product-btn")
      .addEventListener("click", openAddProduct);
    pmCancel.addEventListener("click", closeProductModal);
    productModal.addEventListener("click", (e) => {
      if (e.target === productModal) closeProductModal();
    });
    pmSubmit.addEventListener("click", saveProduct);

    function updateAutoSlug() {
      if (editingProductId) return;
      const name = pmName.value.trim();
      const vol = pmVolume.value.trim();
      if (!name) {
        pmId.value = "";
        return;
      }
      let combined = name;
      if (vol && !combined.toLowerCase().includes(vol.toLowerCase()))
        combined += " " + vol;
      pmId.value = combined
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    }

    pmName.addEventListener("input", updateAutoSlug);
    pmVolume.addEventListener("input", updateAutoSlug);

    if (btnAddBulkTier)
      btnAddBulkTier.addEventListener("click", () => addBulkTierRow());
  }

  function addBulkTierRow(qty = "", price = "") {
    if (!bulkTiersContainer) return;
    bulkTiersContainer.querySelector(".bulk-tiers-empty")?.remove();
    const row = document.createElement("div");
    row.className = "bulk-tier-row";
    row.innerHTML = `
      <span>Buy</span>
      <input type="number" class="tier-qty" min="1" step="1" placeholder="Qty" value="${qty}">
      <span>or more @ R</span>
      <input type="number" class="tier-price" min="0" step="0.01" placeholder="Price" value="${price}">
      <button type="button" class="btn-remove-tier"><i class="fas fa-trash-alt"></i></button>
    `;
    row.querySelector(".btn-remove-tier").addEventListener("click", () => {
      row.remove();
      if (bulkTiersContainer.querySelectorAll(".bulk-tier-row").length === 0) {
        bulkTiersContainer.innerHTML =
          '<div class="bulk-tiers-empty">No bulk discount tiers added.</div>';
      }
    });
    bulkTiersContainer.appendChild(row);
  }

  function renderBulkTiers(bulkPricingObj = {}) {
    if (!bulkTiersContainer) return;
    bulkTiersContainer.innerHTML = "";
    const entries = Object.entries(bulkPricingObj);
    if (entries.length > 0) {
      entries.sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10));
      for (const [qty, price] of entries) addBulkTierRow(qty, price);
    } else {
      bulkTiersContainer.innerHTML =
        '<div class="bulk-tiers-empty">No bulk discount tiers added.</div>';
    }
  }

  function openAddProduct() {
    editingProductId = null;
    existingExtraDetails = {};
    pmTitle.textContent = "Add Product";
    pmId.value = "";
    pmId.disabled = false;
    pmName.value = "";
    pmDescription.value = "";
    pmPrice.value = "";
    pmStock.value = "100";
    pmCategory.value = "Beer";
    pmShipping.value = "2-4";
    pmImage.value = "";
    pmVolume.value = "";
    pmAlcohol.value = "";
    pmType.value = "";
    pmPackaging.value = "Glass Bottle";
    pmCountry.value = "South Africa";
    renderBulkTiers({});
    pmError.style.display = "none";
    productModal.classList.add("active");
  }

  function openEditProduct(id, products) {
    const p = products.find((x) => x.id === id);
    if (!p) return;

    editingProductId = id;
    pmTitle.textContent = "Edit Product";
    pmId.value = p.id;
    pmId.disabled = true;
    pmName.value = p.name || "";
    pmDescription.value = p.description || "";
    pmPrice.value = p.price || "";
    pmStock.value = p.stock ?? 0;
    pmCategory.value = p.category || "Beer";
    pmShipping.value = p.shipping_days || "2-4";
    pmImage.value = p.image || "";

    const d = p.details || {};
    pmVolume.value = d.Volume || "";
    pmAlcohol.value = d["Alcohol Content"] || "";
    pmType.value = d.Type || "";
    pmPackaging.value = d.Packaging || "";
    pmCountry.value = d.Country || "";

    existingExtraDetails = { ...d };
    delete existingExtraDetails.Volume;
    delete existingExtraDetails["Alcohol Content"];
    delete existingExtraDetails.Type;
    delete existingExtraDetails.Packaging;
    delete existingExtraDetails.Country;

    renderBulkTiers(p.bulk_pricing || {});
    pmError.style.display = "none";
    productModal.classList.add("active");
  }

  function closeProductModal() {
    productModal.classList.remove("active");
    editingProductId = null;
  }

  async function saveProduct() {
    pmError.style.display = "none";
    const id = pmId.value.trim();
    const name = pmName.value.trim();
    const price = parseFloat(pmPrice.value);
    const stock = parseInt(pmStock.value, 10);

    if (!name) {
      pmError.textContent = "Name is required.";
      pmError.style.display = "block";
      return;
    }
    if (!id) {
      pmError.textContent = "ID is required.";
      pmError.style.display = "block";
      return;
    }
    if (isNaN(price) || price < 0) {
      pmError.textContent = "Valid price required.";
      pmError.style.display = "block";
      return;
    }

    const details = { ...existingExtraDetails };
    if (pmVolume.value.trim()) details["Volume"] = pmVolume.value.trim();
    if (pmAlcohol.value.trim())
      details["Alcohol Content"] = pmAlcohol.value.trim();
    if (pmType.value.trim()) details["Type"] = pmType.value.trim();
    if (pmPackaging.value.trim())
      details["Packaging"] = pmPackaging.value.trim();
    if (pmCountry.value.trim()) details["Country"] = pmCountry.value.trim();

    const bulkPricing = {};
    if (bulkTiersContainer) {
      bulkTiersContainer.querySelectorAll(".bulk-tier-row").forEach((row) => {
        const qVal = parseInt(row.querySelector(".tier-qty")?.value, 10);
        const pVal = parseFloat(row.querySelector(".tier-price")?.value);
        if (!isNaN(qVal) && qVal > 0 && !isNaN(pVal) && pVal > 0)
          bulkPricing[qVal.toString()] = pVal;
      });
    }

    const rawCategory = pmCategory.value.trim();
    const formattedCategory = rawCategory
      ? rawCategory.charAt(0).toUpperCase() + rawCategory.slice(1)
      : "Other";

    const productData = {
      id,
      name,
      description: pmDescription.value.trim(),
      price,
      stock: isNaN(stock) ? 0 : stock,
      category: formattedCategory,
      shipping_days: pmShipping.value.trim() || "2-4",
      image: pmImage.value.trim(),
      details,
      bulk_pricing: bulkPricing,
      updated_at: new Date().toISOString(),
    };

    pmSubmit.disabled = true;
    pmSubmit.textContent = "Saving…";

    try {
      if (editingProductId) {
        const { error } = await _supabase
          .from("products")
          .update(productData)
          .eq("id", editingProductId);
        if (error) throw error;
        adminToast("Product updated!");
      } else {
        const { error } = await _supabase.from("products").insert(productData);
        if (error) throw error;
        adminToast("Product added!");
      }
      closeProductModal();
      loadProducts();
      loadStats();
    } catch (err) {
      pmError.textContent = err.message || "Failed to save.";
      pmError.style.display = "block";
    } finally {
      pmSubmit.disabled = false;
      pmSubmit.textContent = "Save Product";
    }
  }

  async function deleteProduct(id, name) {
    if (!confirm(`Delete "${name}"? Cannot be undone.`)) return;
    try {
      const { error } = await _supabase.from("products").delete().eq("id", id);
      if (error) throw error;
      adminToast("Product deleted.");
      loadProducts();
      loadStats();
    } catch (err) {
      alert("Failed to delete: " + err.message);
    }
  }

  // ── Global Functions for Inline HTML onclick ────────────────
  window.updateOrderStatus = async function (orderId, newStatus) {
    try {
      const { error } = await _supabase
        .from("orders")
        .update({ status: newStatus })
        .eq("id", orderId);
      if (error) throw error;
      adminToast(`Order marked as ${newStatus}`);
    } catch (err) {
      alert("Failed to update status: " + err.message);
    }
  };

  window.viewOrderDetails = async function (orderId) {
    try {
      const { data: o, error } = await _supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();
      if (error) throw error;

      let details = `--- ORDER #${o.id.slice(0, 8)} ---\n\n`;
      details += `Name: ${o.customer_name}\nEmail: ${o.customer_email}\nPhone: ${o.phone_number}\nPayment: ${o.payment_method}\n\n`;
      details +=
        o.fulfillment_type === "Delivery"
          ? `Method: 🚚 DELIVERY\nAddress: ${o.delivery_address}`
          : `Method: 🏪 COLLECTION\nBranch: ${o.branch_location}`;
      alert(details);
    } catch (err) {
      alert("Could not load order details.");
    }
  };

  // ── Revenue Chart ───────────────────────────────────────────
  async function loadRevenueChart() {
    const ctx = document.getElementById("revenueChart");
    if (!ctx) return;

    const { data: orders } = await _supabase
      .from("orders")
      .select("total_amount, created_at");
    if (!orders || orders.length === 0) return;

    const revenueByDate = {};
    orders.forEach((order) => {
      const date = new Date(order.created_at).toLocaleDateString("en-ZA", {
        month: "short",
        day: "numeric",
      });
      revenueByDate[date] =
        (revenueByDate[date] || 0) + parseFloat(order.total_amount || 0);
    });

    new Chart(ctx, {
      type: "line",
      data: {
        labels: Object.keys(revenueByDate),
        datasets: [
          {
            label: "Daily Revenue (R)",
            data: Object.values(revenueByDate),
            borderColor: "#1565c0",
            backgroundColor: "rgba(21, 101, 192, 0.1)",
            borderWidth: 3,
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { callback: (v) => "R" + v } },
        },
      },
    });
  }
})();
