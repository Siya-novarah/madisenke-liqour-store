// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const STORE_OWNER_EMAIL =
  Deno.env.get("STORE_OWNER_EMAIL") || "siyabongavilakazi64@gmail.com";
const FROM_EMAIL =
  Deno.env.get("RESEND_FROM_EMAIL") ||
  "Madisenke Liquor Store <onboarding@resend.dev>";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatCurrency(value: unknown): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? `R${num.toFixed(2)}` : "R0.00";
}

function formatDate(isoDate: string | null | undefined): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(date.getTime())) return String(isoDate ?? "");
  return date.toLocaleString("en-ZA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface OrderItemRecord {
  product_id: string;
  quantity: number;
  unit_price: number;
  total: number;
  notes?: string | null;
  products?: { id?: string; name?: string } | null;
}

interface OrderRecord {
  id: string;
  user_id: string;
  created_at?: string;
  status?: string;
  customer_name?: string | null;
  customer_email?: string | null;
  phone_number?: string | null;
  fulfillment_type?: string | null;
  delivery_address?: string | null;
  branch_location?: string | null;
  payment_method?: string | null;
  notes?: string | null;
  subtotal?: number | null;
  shipping?: number | null;
  total?: number | null;
  total_amount?: number | null;
  order_items?: OrderItemRecord[];
}

async function getAuthenticatedUser(
  authHeader: string,
): Promise<{ id: string; email?: string } | null> {
  if (!authHeader || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: authHeader,
    },
  });
  if (!res.ok) return null;
  return await res.json();
}

async function fetchOrderWithItems(orderId: string): Promise<OrderRecord | null> {
  const url = `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(
    orderId,
  )}&select=*,order_items(*,products:product_id(id,name))`;

  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to fetch order (${res.status}): ${text}`);
  }

  const rows = (await res.json()) as OrderRecord[];
  return rows[0] ?? null;
}

async function fetchProfile(
  userId: string,
): Promise<{ email?: string; full_name?: string; phone?: string; is_admin?: boolean } | null> {
  const url = `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(
    userId,
  )}&select=email,full_name,phone,is_admin`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return rows[0] ?? null;
}

function buildInvoiceHtml(
  order: OrderRecord,
  customer: { name: string; email: string; phone: string },
  options: { isOwnerCopy: boolean; notice?: string },
): string {
  const shortOrderNo = order.id.slice(0, 8).toUpperCase();
  const isDelivery = order.fulfillment_type === "Delivery";
  const items = Array.isArray(order.order_items) ? order.order_items : [];
  const computedSubtotal = items.reduce(
    (sum, item) =>
      sum + Number(item.total ?? Number(item.unit_price ?? 0) * Number(item.quantity ?? 1)),
    0,
  );
  const subtotal = Number(order.subtotal ?? computedSubtotal);
  const shipping = Number(order.shipping ?? 0);
  const grandTotal = Number(order.total ?? order.total_amount ?? subtotal + shipping);

  const itemRowsHtml =
    items.length > 0
      ? items
          .map((item) => {
            const productName =
              item.products?.name || item.product_id || "Item";
            const qty = Number(item.quantity ?? 1);
            const unitPrice = Number(item.unit_price ?? 0);
            const lineTotal = Number(item.total ?? unitPrice * qty);
            const itemNote = item.notes
              ? `<div style="font-size:12px;color:#666;margin-top:2px;">Note: ${escapeHtml(item.notes)}</div>`
              : "";
            return `
              <tr>
                <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">
                  ${escapeHtml(productName)}${itemNote}
                </td>
                <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center;color:#374151;">
                  ${qty}
                </td>
                <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;color:#374151;">
                  ${formatCurrency(unitPrice)}
                </td>
                <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;color:#111827;">
                  ${formatCurrency(lineTotal)}
                </td>
              </tr>
            `;
          })
          .join("")
      : `
        <tr>
          <td colspan="4" style="padding:14px;text-align:center;color:#6b7280;border-bottom:1px solid #e5e7eb;">
            No line items recorded for this order.
          </td>
        </tr>
      `;

  const fulfillmentBlock = isDelivery
    ? `
      <div style="background:#eff6ff;padding:14px;border-radius:8px;border-left:4px solid #1565c0;">
        <p style="margin:0 0 6px;"><strong>Method:</strong> Delivery</p>
        <p style="margin:0 0 6px;"><strong>Delivery Address:</strong> ${escapeHtml(order.delivery_address || "Not provided")}</p>
        <p style="margin:0;"><strong>Payment Method:</strong> ${escapeHtml(order.payment_method || "Not specified")}</p>
      </div>
    `
    : `
      <div style="background:#ecfdf5;padding:14px;border-radius:8px;border-left:4px solid #2e7d32;">
        <p style="margin:0 0 6px;"><strong>Method:</strong> Collection in Store</p>
        <p style="margin:0 0 6px;"><strong>Branch:</strong> ${escapeHtml(order.branch_location || "Not specified")}</p>
        <p style="margin:0;"><strong>Payment Method:</strong> ${escapeHtml(order.payment_method || "Not specified")}</p>
      </div>
    `;

  const notesBlock = order.notes
    ? `
      <div style="margin-top:16px;padding:12px;background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">
        <strong>Order Notes:</strong><br/>
        <span style="color:#374151;">${escapeHtml(order.notes)}</span>
      </div>
    `
    : "";

  const ownerNoticeBlock =
    options.isOwnerCopy && options.notice
      ? `
      <div style="margin-bottom:18px;padding:12px 14px;background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;color:#92400e;font-size:13px;">
        <strong>Store Notice:</strong> ${escapeHtml(options.notice)}
      </div>
    `
      : "";

  const titleText = options.isOwnerCopy
    ? `New Order Received – Invoice #${shortOrderNo}`
    : `Thank you for your order! Invoice #${shortOrderNo}`;

  const subtitleText = options.isOwnerCopy
    ? "Store copy of the customer's order invoice."
    : "Here is a copy of your invoice from Madisenke Liquor Store.";

  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;color:#1f2937;">
      <div style="background:#0d47a1;color:#ffffff;padding:24px 28px;">
        <h1 style="margin:0;font-size:22px;">Madisenke Liquor Store</h1>
        <p style="margin:6px 0 0;font-size:14px;opacity:0.9;">${escapeHtml(titleText)}</p>
      </div>

      <div style="padding:24px 28px;">
        ${ownerNoticeBlock}
        <p style="margin:0 0 18px;font-size:15px;color:#374151;">${escapeHtml(subtitleText)}</p>

        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;background:#f9fafb;border-radius:8px;">
          <tr>
            <td style="padding:10px 14px;font-size:13px;"><strong>Order Number:</strong> #${escapeHtml(shortOrderNo)}</td>
            <td style="padding:10px 14px;font-size:13px;text-align:right;"><strong>Date:</strong> ${escapeHtml(formatDate(order.created_at))}</td>
          </tr>
          <tr>
            <td style="padding:0 14px 10px;font-size:12px;color:#6b7280;" colspan="2">
              <strong>Order Reference ID:</strong> ${escapeHtml(order.id)} &nbsp;|&nbsp;
              <strong>Status:</strong> ${escapeHtml(order.status || "pending")}
            </td>
          </tr>
        </table>

        <h3 style="margin:0 0 10px;font-size:15px;color:#111827;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">Customer Information</h3>
        <p style="margin:0 0 4px;font-size:14px;"><strong>Name:</strong> ${escapeHtml(customer.name)}</p>
        <p style="margin:0 0 4px;font-size:14px;"><strong>Email:</strong> ${escapeHtml(customer.email || "Not provided")}</p>
        <p style="margin:0 0 18px;font-size:14px;"><strong>Phone:</strong> ${escapeHtml(customer.phone || "Not provided")}</p>

        <h3 style="margin:0 0 10px;font-size:15px;color:#111827;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">Fulfillment &amp; Payment</h3>
        ${fulfillmentBlock}
        ${notesBlock}

        <h3 style="margin:22px 0 10px;font-size:15px;color:#111827;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">Order Invoice Items</h3>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:10px 12px;text-align:left;color:#374151;">Product</th>
              <th style="padding:10px 12px;text-align:center;color:#374151;">Qty</th>
              <th style="padding:10px 12px;text-align:right;color:#374151;">Unit Price</th>
              <th style="padding:10px 12px;text-align:right;color:#374151;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemRowsHtml}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3" style="padding:10px 12px;text-align:right;color:#4b5563;">Subtotal:</td>
              <td style="padding:10px 12px;text-align:right;color:#111827;">${formatCurrency(subtotal)}</td>
            </tr>
            ${
              shipping > 0
                ? `<tr>
                    <td colspan="3" style="padding:6px 12px;text-align:right;color:#4b5563;">Delivery / Shipping:</td>
                    <td style="padding:6px 12px;text-align:right;color:#111827;">${formatCurrency(shipping)}</td>
                  </tr>`
                : ""
            }
            <tr>
              <td colspan="3" style="padding:12px;text-align:right;font-size:16px;font-weight:700;border-top:2px solid #e5e7eb;color:#111827;">Total:</td>
              <td style="padding:12px;text-align:right;font-size:16px;font-weight:700;border-top:2px solid #e5e7eb;color:#0d47a1;">${formatCurrency(grandTotal)}</td>
            </tr>
          </tfoot>
        </table>

        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 16px;" />
        <p style="margin:0 0 8px;color:#b91c1c;font-weight:700;font-size:13px;">
          Age Verification Required (18+): Valid ID must be presented upon delivery or collection.
        </p>
        <p style="margin:0;color:#6b7280;font-size:12px;">
          Madisenke Liquor Store &bull; Questions? Contact us at info@madisenke.co.za
        </p>
      </div>
    </div>
  `;
}

async function sendViaResend(payload: {
  to: string[];
  subject: string;
  html: string;
  reply_to?: string;
}): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      ...payload,
    }),
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!RESEND_API_KEY) {
      return jsonResponse({ error: "RESEND_API_KEY is not configured" }, 500);
    }
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return jsonResponse({ error: "Supabase service configuration missing" }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const orderId: string | undefined = body?.orderId || body?.record?.id;

    if (!orderId) {
      return jsonResponse({ error: "Missing orderId in request payload" }, 400);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const isServiceCaller =
      authHeader === `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;

    const caller = isServiceCaller
      ? null
      : await getAuthenticatedUser(authHeader);

    if (!isServiceCaller && !caller) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const order = await fetchOrderWithItems(orderId);
    if (!order) {
      return jsonResponse({ error: "Order not found" }, 404);
    }

    if (!isServiceCaller && caller && order.user_id !== caller.id) {
      const callerProfile = await fetchProfile(caller.id);
      if (!callerProfile?.is_admin) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
    }

    const profile = order.user_id ? await fetchProfile(order.user_id) : null;
    const customerEmail = (
      order.customer_email ||
      profile?.email ||
      caller?.email ||
      ""
    ).trim();
    const customerName = (
      order.customer_name ||
      profile?.full_name ||
      customerEmail.split("@")[0] ||
      "Customer"
    ).trim();
    const customerPhone = (
      order.phone_number ||
      profile?.phone ||
      "Not provided"
    ).trim();

    const shortOrderNo = order.id.slice(0, 8).toUpperCase();
    const grandTotal = formatCurrency(
      order.total ?? order.total_amount ?? order.subtotal ?? 0,
    );

    let customerResult: { ok: boolean; status: number; data: unknown } | null =
      null;
    let ownerNotice: string | undefined;

    if (customerEmail) {
      const customerHtml = buildInvoiceHtml(
        order,
        { name: customerName, email: customerEmail, phone: customerPhone },
        { isOwnerCopy: false },
      );

      customerResult = await sendViaResend({
        to: [customerEmail],
        subject: `Madisenke Order Invoice #${shortOrderNo}`,
        html: customerHtml,
        reply_to: STORE_OWNER_EMAIL,
      });

      if (!customerResult.ok) {
        console.warn("Customer email send rejected:", customerResult);
        ownerNotice =
          `Customer email (${customerEmail}) could not be delivered via Resend (${customerResult.status}). ` +
          `If using onboarding@resend.dev, verify madisenke.co.za in Resend and set RESEND_FROM_EMAIL to send to customers.`;
      }
    } else {
      ownerNotice = "No customer email address was present on this order.";
    }

    const ownerHtml = buildInvoiceHtml(
      order,
      { name: customerName, email: customerEmail, phone: customerPhone },
      { isOwnerCopy: true, notice: ownerNotice },
    );

    const ownerResult = await sendViaResend({
      to: [STORE_OWNER_EMAIL],
      subject: `[Store Copy] Order #${shortOrderNo} (${order.fulfillment_type || "Order"}) – ${grandTotal}`,
      html: ownerHtml,
      ...(customerEmail ? { reply_to: customerEmail } : {}),
    });

    if (!ownerResult.ok) {
      console.error("Owner email send failed:", ownerResult);
      return jsonResponse(
        {
          error: "Failed to send store copy email",
          ownerResult,
          customerResult,
        },
        502,
      );
    }

    return jsonResponse({
      success: true,
      orderId: order.id,
      shortOrderNo,
      customerEmailSent: Boolean(customerResult?.ok),
      ownerEmailSent: ownerResult.ok,
      customerResult,
      ownerResult,
    });
  } catch (error) {
    console.error("send-order-email error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return jsonResponse({ error: errorMessage }, 500);
  }
});
