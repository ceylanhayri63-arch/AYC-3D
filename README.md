# AYC 3D Teknoloji — Website

A lightweight, responsive Turkish-language website for AYC 3D Teknoloji.

## Files

- `index.html` — homepage and content sections
- `styles.css` — responsive visual system (electric blue, black, metallic silver)
- `script.js` — mobile navigation and inquiry form behavior
- `chat-widget.js` — floating AI customer assistant interface
- `functions/api/chat.js` — Cloudflare Pages Functions AI chat endpoint
- `config.js` — public contact configuration
- `assets/favicon.svg` — site icon

## Local preview

Open `index.html` in a browser. For a more reliable local preview, run a simple static server from this folder, for example:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Configure WhatsApp

Edit `config.js` and set `whatsappNumber` to the business number in international digits-only format.

For Türkiye, use `90` followed by the mobile number, without a plus sign, spaces, or the leading zero. Example format only: `905xxxxxxxxx`.

The inquiry form does not currently send data to a server, save leads, or send email. It validates the required fields in the browser and opens a pre-filled WhatsApp message for the visitor to review and send. The visitor must press Send in WhatsApp. Do not describe this as a server-side form backend.

## Hosting and deployment

The currently shared public address is a Cloudflare Worker URL. The repository contains the static website source; changes committed to the connected deployment source can be picked up by the hosting pipeline. The live deployment must be checked separately after each commit.

This project has no framework build step. If you intentionally create a separate Cloudflare Pages project, use the repository root as the build output directory and leave the build command empty. Do not create a second production project unless that is the intended hosting architecture.

The temporary `workers.dev` address is not a substitute for a registered business domain. Once a domain is registered and connected, update the site's canonical/social metadata and publish a sitemap for that domain.

## AI customer assistant setup

The chat interface and AYC-specific assistant prompt are included in the repository. The server endpoint uses Cloudflare Workers AI through an `AI` binding and the `@cf/meta/llama-3.1-8b-instruct` model.

Important: adding these source files to GitHub does not, by itself, activate AI on the existing `workers.dev` deployment. The host must deploy the `functions/api/chat.js` file as a Cloudflare Pages Function (or the same handler must be wired into the existing Worker router), and the deployed runtime must have a Workers AI binding named `AI`. Cloudflare documents the binding setup here: https://developers.cloudflare.com/workers-ai/configuration/bindings/

Workers AI currently documents a free allocation of 10,000 Neurons per day; model usage and availability vary, and requests stop when free limits are exceeded. Check current usage and pricing before scaling: https://developers.cloudflare.com/workers-ai/platform/pricing/

Before public launch, configure Cloudflare rate limiting for `POST /api/chat`, test the endpoint, and monitor AI usage. The chat is an assistant, not an order-confirmation or payment system. It only uses the business facts explicitly listed in its prompt and must refer unknown stock, delivery, shipping, or terms questions to a human.

## Important before launch

- The GitHub repository is public. Everything committed here is publicly readable.
- Never commit passwords, access tokens, API keys, customer data, or private credentials.
- Replace the CSS-made sample artwork with real product photography when available.
- Add verified business contact details, shipping/return terms, privacy notice, and distance-sales disclosures before accepting online orders.
- No product prices, stock, delivery promises, customer reviews, certificates, or production-capacity claims are fabricated in this starter.
- `_headers` adds browser security headers to static asset responses. It also marks the temporary workers.dev host as noindex; remove that host-specific noindex rule only after a verified custom domain is connected.
- This version is a company presentation and inquiry website, not a payment-enabled online store. E-commerce checkout should be added only after product, pricing, shipping, tax, and payment-provider details are confirmed.

## Repository

https://github.com/ceylanhayri63-arch/AYC-3D
