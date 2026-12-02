import { onRequestPost } from "./functions/api/chat.js";
import { createPayment, paymentCallback, paymentWebhook } from "./functions/api/payment.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/payment/create") return createPayment(request, env);
    if (url.pathname === "/api/payment/callback") return paymentCallback(request, env);
    if (url.pathname === "/api/payment/webhook") return paymentWebhook(request, env);

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return Response.json(
          { error: "Bu adres yalnızca POST isteklerini kabul eder." },
          { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } }
        );
      }

      return onRequestPost({ request, env, ctx });
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "API adresi bulunamadı." }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  }
};
