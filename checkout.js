(() => {
  "use strict";

  const CART_KEY = "madisenke_cart";
  const form = document.getElementById("checkout-form");
  const summaryContainer = document.getElementById("checkout-summary-items");
  const totalContainer = document.getElementById("checkout-total-price");
  const submitButton = document.getElementById("place-order-btn");
  const errorContainer = document.getElementById("checkout-error");
  const deliveryFields = document.getElementById("delivery-fields");
  const collectionFields = document.getElementById("collection-fields");
  const deliveryAddress = document.getElementById("checkout-address");
  const deliveryPayment = document.getElementById("checkout-payment-delivery");
  const branchSelect = document.getElementById("checkout-branch");
  const collectionPayment = document.getElementById(
    "checkout-payment-collection",
  );

  function showError(message) {
    errorContainer.textContent = message;
  }

  function readCart() {
    let cart;
    try {
      cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    } catch (error) {
      throw new Error("Your saved cart could not be read. Please return to your cart.");
    }

    if (!Array.isArray(cart)) {
      throw new Error("Your saved cart is invalid. Please return to your cart.");
    }

    return cart.map((item) => {
      const quantity = Number(item?.quantity ?? 1);
      const unitPrice = Number(item?.unitPrice);
      if (
        !item ||
        item.id === undefined ||
        item.id === null ||
        String(item.id).trim() === "" ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0
      ) {
        throw new Error("Your cart contains an invalid item. Please return to your cart.");
      }

      return {
        id: item.id,
        name: typeof item.name === "string" ? item.name : "Product",
        quantity,
        unitPrice,
        notes: typeof item.notes === "string" ? item.notes : "",
      };
    });
  }

  function calculateTotal(cart) {
    return cart.reduce(
      (total, item) => total + item.unitPrice * item.quantity,
      0,
    );
  }

  function displayCheckoutSummary() {
    summaryContainer.replaceChildren();

    let cart;
    try {
      cart = readCart();
    } catch (error) {
      showError(error.message);
      submitButton.disabled = true;
      return;
    }

    if (cart.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.textContent = "Your cart is empty. Add items before checkout.";
      summaryContainer.append(emptyMessage);
      totalContainer.textContent = "R0.00";
      submitButton.disabled = true;
      return;
    }

    for (const item of cart) {
      const row = document.createElement("div");
      row.className = "summary-item";

      const description = document.createElement("span");
      description.textContent = `${item.name} × ${item.quantity}`;

      const lineTotal = document.createElement("span");
      lineTotal.textContent = `R${(item.unitPrice * item.quantity).toFixed(2)}`;

      row.append(description, lineTotal);
      summaryContainer.append(row);
    }

    totalContainer.textContent = `R${calculateTotal(cart).toFixed(2)}`;
    submitButton.disabled = false;
  }

  function toggleFulfillment() {
    const selectedFulfillment = document.querySelector(
      'input[name="fulfillment"]:checked',
    );
    if (!selectedFulfillment) return;

    const isDelivery = selectedFulfillment.value === "Delivery";
    deliveryFields.style.display = isDelivery ? "block" : "none";
    collectionFields.style.display = isDelivery ? "none" : "block";
    deliveryAddress.required = isDelivery;
    deliveryPayment.required = isDelivery;
    branchSelect.required = !isDelivery;
    collectionPayment.required = !isDelivery;
  }

  async function placeOrder(event) {
    event.preventDefault();
    showError("");

    let cart;
    try {
      cart = readCart();
    } catch (error) {
      showError(error.message);
      return;
    }

    if (cart.length === 0) {
      showError("Your cart is empty. Add items before placing an order.");
      return;
    }

    const fulfillment = document.querySelector(
      'input[name="fulfillment"]:checked',
    );
    if (!fulfillment) {
      showError("Choose delivery or collection to continue.");
      return;
    }

    const phone = document.getElementById("checkout-phone").value.trim();
    const address = fulfillment.value === "Delivery"
      ? deliveryAddress.value.trim()
      : null;
    const branch = fulfillment.value === "Collection"
      ? branchSelect.value
      : null;
    const paymentMethod = fulfillment.value === "Delivery"
      ? deliveryPayment.value
      : collectionPayment.value;
    const total = calculateTotal(cart);
    const originalButtonText = submitButton.textContent;
    let orderCreated = false;

    submitButton.disabled = true;
    submitButton.textContent = "Placing order…";

    try {
      if (typeof getCurrentUser !== "function" || typeof _supabase === "undefined") {
        throw new Error("Checkout service is unavailable. Please refresh and try again.");
      }

      const user = await getCurrentUser();
      if (!user) {
        showError("Please sign in before placing your order.");
        if (typeof openAuthModal === "function") openAuthModal();
        return;
      }

      const customerName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Customer";

      const { data: order, error: orderError } = await _supabase
        .from("orders")
        .insert({
          user_id: user.id,
          customer_email: user.email,
          customer_name: customerName,
          status: "pending",
          subtotal: total,
          total,
          total_amount: total,
          phone_number: phone,
          fulfillment_type: fulfillment.value,
          delivery_address: address,
          branch_location: branch,
          payment_method: paymentMethod,
          notes: localStorage.getItem("madisenke_order_notes") || null,
        })
        .select("id")
        .single();

      if (orderError) throw orderError;
      if (!order?.id) throw new Error("The order was saved without an order number.");
      orderCreated = true;

      const orderItems = cart.map((item) => ({
        order_id: order.id,
        product_id: item.id,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        total: item.unitPrice * item.quantity,
        notes: item.notes || null,
      }));
      const { error: itemsError } = await _supabase
        .from("order_items")
        .insert(orderItems);

      if (itemsError) {
        console.error("Could not save order items:", itemsError);
        showError(
          `Order ${order.id} was created, but its items were not saved. Please contact the store before trying again.`,
        );
        return;
      }

      if (typeof _supabase.rpc === "function") {
        for (const item of cart) {
          const { error: stockError } = await _supabase.rpc("decrement_stock", {
            product_id: item.id,
            quantity: item.quantity,
          });
          if (stockError) {
            console.warn("Stock decrement failed for", item.id, stockError);
          }
        }
      }

      if (typeof _supabase.functions?.invoke === "function") {
        try {
          const { error: emailError } = await _supabase.functions.invoke(
            "send-order-email",
            { body: { orderId: order.id } },
          );
          if (emailError) {
            console.warn("Order email could not be sent:", emailError);
          }
        } catch (emailErr) {
          console.warn("Order email invocation failed:", emailErr);
        }
      }

      if (typeof window.clearCart === "function") {
        window.clearCart();
      } else {
        localStorage.removeItem(CART_KEY);
      }
      localStorage.removeItem("madisenke_order_notes");

      window.location.href =
        `order-confirmation.html?orderId=${encodeURIComponent(order.id)}`;
    } catch (error) {
      console.error("Checkout failed:", error);
      const message = error instanceof Error ? error.message : String(error);
      showError(
        orderCreated
          ? "Your order was started but could not be completed. Please contact the store before retrying."
          : `Your order could not be placed: ${message}`,
      );
    } finally {
      if (!orderCreated) {
        submitButton.disabled = false;
        submitButton.textContent = originalButtonText;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document
      .querySelectorAll('input[name="fulfillment"]')
      .forEach((input) => input.addEventListener("change", toggleFulfillment));
    form.addEventListener("submit", placeOrder);
    toggleFulfillment();
    displayCheckoutSummary();
  });
})();
