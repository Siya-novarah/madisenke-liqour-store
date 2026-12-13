/* ============================================================
   cart-global.js — Global Cart Engine for Madisenke
   Loaded on EVERY page. Provides:
     - addToCart(item)        → adds item, updates badge, shows mini toast
     - removeFromCart(id)     → removes by product id
     - getCart()              → returns cart array
     - clearCart()            → empties cart
     - updateCartBadge()      → syncs all .cart-count-badge elements
   Cart lives in localStorage (works for guests).
   When user signs in, cart merges into Supabase.
   ============================================================ */

(function () {
  'use strict';

  const CART_KEY = 'madisenke_cart';

  /* ── Core localStorage helpers ─────────────────────────── */
  window.getCart = function () {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
    catch { return []; }
  };

  window.saveCartLocal = function (cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    window.updateCartBadge();
  };

  window.clearCart = function () {
    localStorage.removeItem(CART_KEY);
    window.updateCartBadge();
  };

  /* ── Badge updater ─────────────────────────────────────── */
  window.updateCartBadge = function () {
    const cart = window.getCart();
    const total = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    document.querySelectorAll('.cart-count-badge').forEach(el => {
      el.textContent = total;
      // Animate the badge when count changes
      el.classList.remove('cart-badge-pop');
      void el.offsetWidth; // reflow trick
      if (total > 0) el.classList.add('cart-badge-pop');
    });
  };

  /* ── Add to cart ───────────────────────────────────────── */
  window.addToCart = function (item) {
    const cart = window.getCart();
    // If item already in cart, increment quantity
    const existing = cart.find(c => c.id === item.id);
    if (existing) {
      existing.quantity = (existing.quantity || 1) + (item.quantity || 1);
      existing.total = (existing.unitPrice * existing.quantity).toFixed(2);
    } else {
      cart.push({
        id: item.id,
        name: item.name,
        image: item.image || '',
        unitPrice: parseFloat(item.unitPrice || item.price || 0),
        quantity: item.quantity || 1,
        total: ((parseFloat(item.unitPrice || item.price || 0)) * (item.quantity || 1)).toFixed(2),
        notes: item.notes || '',
        addedAt: new Date().toISOString(),
      });
    }
    window.saveCartLocal(cart);
    showCartToast(item.name, item.quantity || 1);
  };

  /* ── Remove from cart ──────────────────────────────────── */
  window.removeFromCart = function (productId) {
    const cart = window.getCart().filter(c => c.id !== productId);
    window.saveCartLocal(cart);
  };

  /* ── Mini toast (works on any page without existing toast) */
  function showCartToast(name, qty) {
    // Reuse existing toast if on a page that has one
    const existingToast = document.getElementById('toast');
    const existingMsg = document.getElementById('toast-message');
    if (existingToast && existingMsg) {
      existingMsg.textContent = `${qty}× ${name} added to cart!`;
      existingToast.classList.add('show');
      setTimeout(() => existingToast.classList.remove('show'), 2500);
      return;
    }

    // Create a floating mini toast
    let mini = document.getElementById('cart-mini-toast');
    if (!mini) {
      mini = document.createElement('div');
      mini.id = 'cart-mini-toast';
      mini.style.cssText = `
        position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
        background:linear-gradient(135deg,#1565c0,#0d47a1);
        color:#fff; padding:12px 22px; border-radius:50px;
        font-size:0.95rem; font-weight:600; z-index:99999;
        box-shadow:0 4px 20px rgba(21,101,192,0.4);
        display:flex; align-items:center; gap:10px;
        opacity:0; transition:opacity 0.3s ease;
        pointer-events:none;
      `;
      document.body.appendChild(mini);
    }
    mini.innerHTML = `<i class="fas fa-cart-plus"></i> ${qty}× <strong>${name}</strong> added!`;
    mini.style.opacity = '1';
    clearTimeout(mini._timer);
    mini._timer = setTimeout(() => { mini.style.opacity = '0'; }, 2500);
  }

  /* ── Wire up ALL .add-to-cart-btn buttons on the page ──── */
  function bindAddToCartButtons() {
    document.querySelectorAll('.add-to-cart-btn').forEach(btn => {
      if (btn.dataset.cartBound) return; // don't double-bind
      btn.dataset.cartBound = 'true';

      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();

        // Gather product info from data attributes & nearest card
        const card = btn.closest('.card') || btn.closest('[data-product-id]');
        const productId = btn.dataset.id
          || btn.dataset.productId
          || card?.querySelector('a[href*="product.html"]')?.href
              ?.match(/[?&]id=([^&]+)/)?.[1]
          || ('item-' + Date.now());

        const name = btn.dataset.name
          || card?.querySelector('h2')?.textContent?.trim()
          || btn.dataset.product
          || 'Product';

        const price = parseFloat(btn.dataset.price) || 0;
        const image = card?.querySelector('img')?.src || '';

        window.addToCart({ id: productId, name, unitPrice: price, image, quantity: 1 });

        // Visual feedback on the button
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check"></i> Added!';
        btn.style.background = 'linear-gradient(135deg,#43a047,#66bb6a)';
        btn.disabled = true;
        setTimeout(() => {
          btn.innerHTML = original;
          btn.style.background = '';
          btn.disabled = false;
        }, 1500);
      });
    });
  }

  /* ── Supabase cart merge on sign-in ────────────────────── */
  // Called by auth.js after SIGNED_IN event
  window.mergeGuestCartToSupabase = async function (userId) {
    const localCart = window.getCart();
    if (!localCart.length) return;
    if (typeof _supabase === 'undefined') return;

    try {
      // Find or create a pending order for this user
      let { data: orders } = await _supabase
        .from('orders')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'pending')
        .limit(1);

      let orderId;
      if (orders && orders.length > 0) {
        orderId = orders[0].id;
      } else {
        const subtotal = localCart.reduce((s, i) => s + parseFloat(i.total || 0), 0);
        const { data: newOrder, error: orderErr } = await _supabase
          .from('orders')
          .insert({ user_id: userId, status: 'pending', subtotal, total: subtotal })
          .select('id')
          .single();
        if (orderErr) { console.warn('Cart merge: could not create order', orderErr); return; }
        orderId = newOrder.id;
      }

      // Upsert each local cart item into order_items
      for (const item of localCart) {
        await _supabase.from('order_items').insert({
          order_id: orderId,
          product_id: item.id,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          total: parseFloat(item.total || 0),
          notes: item.notes || null,
        });
      }
      console.log('✅ Guest cart merged into Supabase order', orderId);
    } catch (err) {
      console.warn('Cart merge failed (non-critical):', err);
    }
  };

  /* ── Init on DOM ready ─────────────────────────────────── */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.updateCartBadge();
      bindAddToCartButtons();
    });
  } else {
    window.updateCartBadge();
    bindAddToCartButtons();
  }

  // Also observe for dynamically added cards (product.js renders async)
  const observer = new MutationObserver(() => bindAddToCartButtons());
  observer.observe(document.body, { childList: true, subtree: true });

  // Sync badge across tabs
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) window.updateCartBadge();
  });

  // Add pop animation style
  const s = document.createElement('style');
  s.textContent = `
    @keyframes cartBadgePop {
      0%   { transform: scale(1); }
      50%  { transform: scale(1.5); }
      100% { transform: scale(1); }
    }
    .cart-badge-pop { animation: cartBadgePop 0.35s ease; }
  `;
  document.head.appendChild(s);

})();
