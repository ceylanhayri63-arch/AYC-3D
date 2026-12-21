import test from "node:test";
import assert from "node:assert/strict";
import { buildTotals, buildBasketItems, finalizePaidOrder, paymentStatus, refundOrder } from "../functions/api/payment.js";
import { adminApi, products, orderStatus } from "../functions/api/store.js";

const catalogue = {
  "Spinball": { id: "p1", name: "Spinball", price_kurus: 10000, active: 1, stock: 1000, track_stock: 0 },
  "Ahtapot": { id: "p2", name: "Ahtapot", price_kurus: 12345, active: 1, stock: 1000, track_stock: 0 },
  "Anahtarlık": { id: "p3", name: "Anahtarlık", price_kurus: 9999, active: 1, stock: 1000, track_stock: 0 },
  "Tekliflik": { id: "p4", name: "Tekliflik", price_kurus: 0, active: 1, stock: 1000, track_stock: 0 },
  "Pasif": { id: "p5", name: "Pasif", price_kurus: 5000, active: 0, stock: 1000, track_stock: 0 }
};

function catalogueDb() {
  return {
    prepare() {
      return {
        bind(name) {
          return { first: async () => catalogue[name] || null };
        }
      };
    }
  };
}

test("discount boundary is exactly 10 through 50 units", async () => {
  for (const [qty, expectedDiscount] of [[9, 0], [10, 10000], [50, 50000], [51, 0]]) {
    const totals = await buildTotals(catalogueDb(), [{ name: "Spinball", qty }]);
    assert.equal(totals.discountKurus, expectedDiscount, `qty=${qty}`);
  }
});

test("duplicate cart rows are consolidated before price and quantity checks", async () => {
  const totals = await buildTotals(catalogueDb(), [
    { name: "Spinball", qty: 2 },
    { name: "Spinball", qty: 3 }
  ]);
  assert.equal(totals.count, 5);
  assert.equal(totals.lines.length, 1);
  assert.equal(totals.lines[0].qty, 5);
});

test("products without a price or inactive products cannot enter paid checkout", async () => {
  await assert.rejects(() => buildTotals(catalogueDb(), [{ name: "Tekliflik", qty: 1 }]));
  await assert.rejects(() => buildTotals(catalogueDb(), [{ name: "Pasif", qty: 1 }]));
});

test("basket line amounts sum exactly to the discounted order total in kuruş", async () => {
  const cases = [
    [{ name: "Spinball", qty: 4 }, { name: "Ahtapot", qty: 3 }, { name: "Anahtarlık", qty: 3 }],
    [{ name: "Spinball", qty: 17 }, { name: "Ahtapot", qty: 12 }, { name: "Anahtarlık", qty: 21 }],
    [{ name: "Spinball", qty: 51 }, { name: "Ahtapot", qty: 1 }]
  ];
  for (const items of cases) {
    const totals = await buildTotals(catalogueDb(), items);
    const basket = buildBasketItems(totals);
    const basketKurus = basket.reduce((sum, item) => sum + Math.round(Number(item.price) * 100), 0);
    assert.equal(basketKurus, totals.totalKurus);
  }
});

function memoryD1(initialStock) {
  const state = { status: "pending", paymentId: null, paidAt: null, stock: initialStock };
  return {
    state,
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
        first: async () => sql.startsWith("SELECT status") ? { status: state.status } : null,
        run: async function() {
          if (sql.startsWith("UPDATE orders SET status='payment_review'")) {
            state.status = "payment_review";
            state.paymentId = this.args[0];
          }
          return { meta: { changes: 1 } };
        }
      };
    },
    async batch(statements) {
      const claim = statements[0];
      const [paymentId, paidAt] = claim.args;
      const guardBindings = claim.args.slice(4);
      let stockAvailable = true;
      for (let i = 0; i < guardBindings.length; i += 2) {
        if (guardBindings[i] === "stock-product" && state.stock < Number(guardBindings[i + 1])) stockAvailable = false;
      }
      const canClaim = ["pending", "payment_review"].includes(state.status) && stockAvailable;
      if (canClaim) {
        state.status = "paid";
        state.paymentId = paymentId;
        state.paidAt = paidAt;
        for (const statement of statements.slice(1)) {
          const [qty, productId, , orderId, statementPaidAt] = statement.args;
          if (productId === "stock-product" && orderId === "order-1" && statementPaidAt === paidAt) state.stock -= Number(qty);
        }
      }
      return [
        { meta: { changes: canClaim ? 1 : 0 } },
        ...statements.slice(1).map(() => ({ meta: { changes: canClaim ? 1 : 0 } }))
      ];
    }
  };
}

test("verified payment deducts tracked stock once, even if callback repeats", async () => {
  const db = memoryD1(5);
  const order = { id: "order-1", status: "pending", total: 2, items_json: JSON.stringify([{ id: "stock-product", qty: 2 }]) };
  assert.equal(await finalizePaidOrder(db, order, "payment-1", [{ itemId: "stock-product", paymentTransactionId: "tx-1", paidPrice: 2 }]), "paid");
  assert.equal(db.state.stock, 3);
  assert.equal(await finalizePaidOrder(db, order, "payment-1", [{ itemId: "stock-product", paymentTransactionId: "tx-1", paidPrice: 2 }]), "paid");
  assert.equal(db.state.stock, 3);
});

test("captured payment with insufficient stock is held for manual review", async () => {
  const db = memoryD1(1);
  const order = { id: "order-1", status: "pending", total: 2, items_json: JSON.stringify([{ id: "stock-product", qty: 2 }]) };
  assert.equal(await finalizePaidOrder(db, order, "payment-1", [{ itemId: "stock-product", paymentTransactionId: "tx-1", paidPrice: 2 }]), "review");
  assert.equal(db.state.status, "payment_review");
  assert.equal(db.state.paymentId, "payment-1");
  assert.equal(db.state.stock, 1);
});

test("admin API cannot manually mark an order paid or refunded", async () => {
  const db = {
    prepare() {
      return {
        bind() { return this; },
        first: async () => ({ status: "pending", payment_id: null })
      };
    }
  };
  for (const status of ["paid", "refunded"]) {
    const request = new Request("https://store.test/api/admin/orders/status", {
      method: "POST",
      headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "order-1", status })
    });
    const response = await adminApi(request, { DB: db, ADMIN_TOKEN: "test-secret" });
    assert.equal(response.status, 400);
  }
});

test("admin order workflow rejects skipping directly from pending to processing", async () => {
  const db = {
    prepare() {
      return {
        bind() { return this; },
        first: async () => ({ status: "pending", payment_id: null })
      };
    }
  };
  const request = new Request("https://store.test/api/admin/orders/status", {
    method: "POST",
    headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ id: "order-1", status: "processing" })
  });
  const response = await adminApi(request, { DB: db, ADMIN_TOKEN: "test-secret" });
  assert.equal(response.status, 409);
});

test("payment remains disabled until the legal readiness flag is explicit", async () => {
  const db = { prepare: () => ({ first: async () => ({ id: "present" }) }) };
  const withoutFlag = await paymentStatus(new Request("https://store.test/api/payment/status"), {
    DB: db, IYZICO_API_KEY: "test", IYZICO_SECRET_KEY: "test"
  });
  assert.equal((await withoutFlag.json()).ready, false);
  const withFlag = await paymentStatus(new Request("https://store.test/api/payment/status"), {
    DB: db, IYZICO_API_KEY: "test", IYZICO_SECRET_KEY: "test", AYC_LEGAL_READY: "true"
  });
  assert.equal((await withFlag.json()).ready, true);
});

test("public product API rejects non-GET requests", async () => {
  const response = await products(new Request("https://store.test/api/products", { method: "POST" }), { DB: {} });
  assert.equal(response.status, 405);
});

function refundDb() {
  const order = {
    id: "refund-order",
    status: "paid",
    payment_id: "payment-1",
    total: 10,
    payment_items_json: JSON.stringify([
      { itemId: "p1", paymentTransactionId: "tx-1", paidPrice: 6 },
      { itemId: "p2", paymentTransactionId: "tx-2", paidPrice: 4 }
    ]),
    refunds_json: "[]",
    refund_status: "none",
    refunded_total: 0
  };
  return {
    order,
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
        first: async () => sql.startsWith("SELECT id,status,payment_id") ? order : null,
        run: async function() {
          if (sql.startsWith("UPDATE orders SET refund_status='processing'")) {
            if (!["none", "failed"].includes(order.refund_status)) return { meta: { changes: 0 } };
            order.refund_status = "processing";
            order.refunds_json = this.args[0];
          } else if (sql.startsWith("UPDATE orders SET refunds_json=")) {
            order.refunds_json = this.args[0];
            order.refunded_total = this.args[1];
          } else if (sql.startsWith("UPDATE orders SET refund_status='review'")) {
            order.refund_status = "review";
            order.refunds_json = this.args[0];
            order.refunded_total = this.args[1];
          } else if (sql.startsWith("UPDATE orders SET status='refunded'")) {
            order.status = "refunded";
            order.refund_status = "refunded";
            order.refunded_total = this.args[0];
          }
          return { meta: { changes: 1 } };
        }
      };
    }
  };
}

test("admin full refund calls iyzico once per item transaction and records completion", async () => {
  const db = refundDb();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ status: "success", refundHostReference: "mock-refund" }), {
      status: 200, headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const request = new Request("https://store.test/api/admin/orders/refund", {
      method: "POST",
      headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "refund-order", reason: "BUYER_REQUEST" })
    });
    const response = await refundOrder(request, {
      DB: db, ADMIN_TOKEN: "test-secret", IYZICO_API_KEY: "test-key", IYZICO_SECRET_KEY: "test-secret"
    });
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
    assert.equal(db.order.status, "refunded");
    assert.equal(db.order.refund_status, "refunded");
    assert.equal(db.order.refunded_total, 10);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uncertain refund result is locked for reconciliation and cannot be retried automatically", async () => {
  const db = refundDb();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("simulated network timeout");
  };
  try {
    const makeRequest = () => new Request("https://store.test/api/admin/orders/refund", {
      method: "POST",
      headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "refund-order", reason: "BUYER_REQUEST" })
    });
    const env = { DB: db, ADMIN_TOKEN: "test-secret", IYZICO_API_KEY: "test-key", IYZICO_SECRET_KEY: "test-secret" };
    const first = await refundOrder(makeRequest(), env);
    assert.equal(first.status, 502);
    assert.equal(db.order.refund_status, "review");
    const second = await refundOrder(makeRequest(), env);
    assert.equal(second.status, 409);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("admin can save carrier details and move a processing order to shipped", async () => {
  const state = { status: "processing", company: "", trackingNumber: "", trackingUrl: "" };
  const db = {
    prepare(sql) {
      return {
        args: [],
        bind(...args) { this.args = args; return this; },
        first: async () => ({ status: state.status }),
        run: async function() {
          [state.company, state.trackingNumber, state.trackingUrl] = this.args.slice(0, 3);
          if (this.args[3] && state.status === "processing") state.status = "shipped";
          return { meta: { changes: 1 } };
        }
      };
    }
  };
  const request = new Request("https://store.test/api/admin/orders/order-1/shipping", {
    method: "PATCH",
    headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ company: "Yurtiçi Kargo", trackingNumber: "TRK123", trackingUrl: "https://carrier.test/track/TRK123" })
  });
  const response = await adminApi(request, { DB: db, ADMIN_TOKEN: "test-secret" });
  assert.equal(response.status, 200);
  assert.equal(state.status, "shipped");
  assert.equal(state.trackingNumber, "TRK123");
});

test("customer order tracking response includes carrier and tracking link", async () => {
  const db = {
    prepare() {
      return {
        bind() { return this; },
        first: async () => ({
          id: "123e4567-e89b-12d3-a456-426614174000",
          status: "shipped",
          customer_email: "buyer@example.com",
          items_json: "[]",
          total: 100,
          shipping_company: "Yurtiçi Kargo",
          tracking_number: "TRK123",
          tracking_url: "https://carrier.test/track/TRK123",
          created_at: "2026-12-21T00:00:00.000Z",
          paid_at: "2026-12-21T00:00:00.000Z"
        })
      };
    }
  };
  const request = new Request("https://store.test/api/order/status?order=123e4567-e89b-12d3-a456-426614174000&email=buyer%40example.com");
  const response = await orderStatus(request, { DB: db });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.order.shippingCompany, "Yurtiçi Kargo");
  assert.equal(data.order.trackingNumber, "TRK123");
  assert.equal(data.order.trackingUrl, "https://carrier.test/track/TRK123");
});

test("refund endpoint refuses orders without iyzico item transaction IDs", async () => {
  const db = {
    prepare() {
      return {
        bind() { return this; },
        first: async () => ({
          id: "refund-order", status: "paid", payment_id: "payment-1", total: 10,
          payment_items_json: "[]", refunds_json: "[]", refund_status: "none", refunded_total: 0
        })
      };
    }
  };
  const request = new Request("https://store.test/api/admin/orders/refund", {
    method: "POST",
    headers: { Authorization: "Bearer test-secret", "Content-Type": "application/json" },
    body: JSON.stringify({ id: "refund-order" })
  });
  const response = await refundOrder(request, {
    DB: db, ADMIN_TOKEN: "test-secret", IYZICO_API_KEY: "test-key", IYZICO_SECRET_KEY: "test-secret"
  });
  assert.equal(response.status, 409);
});

test("checkout readiness fails closed when a required D1 migration is missing", async () => {
  const db = {
    prepare(sql) {
      return {
        first: async () => {
          if (sql.includes("chat_rate_limits")) throw new Error("no such table");
          return { id: "present" };
        }
      };
    }
  };
  const response = await paymentStatus(new Request("https://store.test/api/payment/status"), {
    DB: db, IYZICO_API_KEY: "test", IYZICO_SECRET_KEY: "test", AYC_LEGAL_READY: "true"
  });
  assert.equal((await response.json()).ready, false);
});
