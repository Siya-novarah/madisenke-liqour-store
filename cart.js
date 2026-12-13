/* ============================================================
   cart.js — Cart Page Logic
   ============================================================ */
(function () {
  "use strict";

  const CART_KEY = "madisenke_cart";
  const ORDER_NOTES_KEY = "madisenke_order_notes";

  const itemsContainer = document.getElementById("cart-items-container");
  const summaryPanel = document.getElementById("cart-summary");
  const emptyMsg = document.getElementById("empty-cart-message");
  const subtotalEl = document.getElementById("cart-subtotal");
  const totalEl = document.getElementById("cart-total");
  const checkoutBtn = document.getElementById("checkout-btn");
  const orderNotesInput = document.getElementById("order-notes");

  document.addEventListener("DOMContentLoaded", async () => {
    if (orderNotesInput) {
      orderNotesInput.value = localStorage.getItem(ORDER_NOTES_KEY) || "";
      orderNotesInput.addEventListener("input", () => {
        localStorage.setItem(ORDER_NOTES_KEY, orderNotesInput.value);
      });
    }
    await renderCartPage();
  });

  async function renderCartPage() {
    const cart = getLocalCart();
    if (cart.length === 0) {
      showEmpty();
      return;
    }
    showItems(cart);
  }

  function getLocalCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  }

  function saveLocalCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    if (typeof window.updateCartBadge === "function") window.updateCartBadge();
  }

  function showEmpty() {
    itemsContainer.innerHTML = "";
    summaryPanel.style.display = "none";
    emptyMsg.style.display = "flex";
  }

  function showItems(cart) {
    emptyMsg.style.display = "none";
    summaryPanel.style.display = "block";

    let html = "";
    let subtotal = 0;
    cart.forEach((item, idx) => {
      const line = parseFloat(item.unitPrice) * (item.quantity || 1);
      subtotal += line;
      html += `
        <div class="cart-item" data-idx="${idx}">
          <div class="ci-image-wrap">
            <img src="${item.image || "images/placeholder.jpg"}" alt="${item.name}" class="ci-img">
          </div>
          <div class="ci-details">
            <h3 class="ci-name">${item.name}</h3>
            <div class="ci-price">R${parseFloat(item.unitPrice).toFixed(2)} per unit</div>
            ${item.notes ? `<div class="ci-notes"><i class="fas fa-sticky-note"></i> ${item.notes}</div>` : ""}
          </div>
          <div class="ci-qty">
            <button class="qty-dec" data-idx="${idx}"><i class="fas fa-minus"></i></button>
            <span class="qty-val">${item.quantity}</span>
            <button class="qty-inc" data-idx="${idx}"><i class="fas fa-plus"></i></button>
          </div>
          <div class="ci-line-total">R${line.toFixed(2)}</div>
          <button class="ci-remove" data-idx="${idx}" title="Remove"><i class="fas fa-trash-alt"></i></button>
        </div>`;
    });

    itemsContainer.innerHTML = html;
    subtotalEl.textContent = `R${subtotal.toFixed(2)}`;
    totalEl.textContent = `R${subtotal.toFixed(2)}`;

    itemsContainer.querySelectorAll(".qty-dec").forEach((btn) => {
      btn.addEventListener("click", () =>
        adjustQty(parseInt(btn.dataset.idx), -1),
      );
    });
    itemsContainer.querySelectorAll(".qty-inc").forEach((btn) => {
      btn.addEventListener("click", () =>
        adjustQty(parseInt(btn.dataset.idx), +1),
      );
    });
    itemsContainer.querySelectorAll(".ci-remove").forEach((btn) => {
      btn.addEventListener("click", () =>
        removeItem(parseInt(btn.dataset.idx)),
      );
    });
  }

  function adjustQty(idx, delta) {
    const cart = getLocalCart();
    if (!cart[idx]) return;
    cart[idx].quantity = Math.max(1, (cart[idx].quantity || 1) + delta);
    cart[idx].total = (
      parseFloat(cart[idx].unitPrice) * cart[idx].quantity
    ).toFixed(2);
    saveLocalCart(cart);
    showItems(cart);
    cartToast(delta > 0 ? "Quantity increased" : "Quantity decreased");
  }

  function removeItem(idx) {
    const cart = getLocalCart();
    const removed = cart.splice(idx, 1)[0];
    saveLocalCart(cart);
    if (cart.length === 0) showEmpty();
    else showItems(cart);
    cartToast(`${removed.name} removed`);
  }

  checkoutBtn?.addEventListener("click", () => {
    if (getLocalCart().length === 0) return;
    window.location.href = "check-out.html";
  });

  function cartToast(msg, type = "success") {
    const toast = document.getElementById("toast");
    const toastMsg = document.getElementById("toast-message");
    if (!toast || !toastMsg) return;
    toastMsg.textContent = msg;
    toast.className = `toast ${type === "warn" ? "toast-warn" : type === "error" ? "toast-error" : ""}`;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 2500);
  }
})();
