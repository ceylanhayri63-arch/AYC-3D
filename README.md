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

The chat interface and AYC-specific assistant prompt are included in the repository. The Worker entry point in `worker.js` routes `POST /api/chat` to `functions/api/chat.js` and serves the static site through the `ASSETS` binding. The model is `@cf/zai-org/glm-4.7-flash`; confirm model availability and pricing in Cloudflare's current catalog before changing it.

### Existing Worker deployment

The `wrangler.jsonc` file targets the existing Worker name `ayc3dteknoloji`, configures static assets from the repository root, excludes server source/configuration from public assets via `.assetsignore`, and declares the Workers AI binding named `AI`.

To deploy from a trusted local checkout after authenticating Wrangler with the correct Cloudflare account:

```bash
npx wrangler deploy
```

This command publishes a new Worker version and static assets. Do not run it against a different Worker name or Cloudflare account. A GitHub commit alone does not deploy the Worker. After deployment, test the home page and send a test POST to `/api/chat`; confirm the AI binding is enabled in the deployed Worker.

Cloudflare's documentation:
- Workers Static Assets and Worker routing: https://developers.cloudflare.com/workers/static-assets/
- Workers AI bindings: https://developers.cloudflare.com/workers-ai/configuration/bindings/
- Workers AI model catalog: https://developers.cloudflare.com/workers-ai/models/

Workers AI usage and pricing can change. Check the current pricing page and account usage before scaling: https://developers.cloudflare.com/workers-ai/platform/pricing/

Before public launch, configure Cloudflare rate limiting for `POST /api/chat`, test the endpoint, and monitor AI usage. The chat is an assistant, not an order-confirmation or payment system. It only uses the business facts explicitly listed in its prompt and must refer unknown stock, delivery, shipping, or terms questions to a human.

## Important before launch

- The GitHub repository is public. Everything committed here is publicly readable.
- Never commit passwords, access tokens, API keys, customer data, or private credentials.
- Replace the CSS-made sample artwork with real product photography when available.
- Add verified business contact details, shipping/return terms, privacy notice, and distance-sales disclosures before accepting online orders.
- No product prices, stock, delivery promises, customer reviews, certificates, or production-capacity claims are fabricated in this starter.
- `_headers` adds browser security headers to static asset responses. It also marks the temporary workers.dev host as noindex; remove that host-specific noindex rule only after a verified custom domain is connected.
- The repository contains a D1-backed cart and iyzico checkout flow. It is intentionally blocked from accepting payment until legal seller/customer documents are complete and `AYC_LEGAL_READY=true` is explicitly set. Shipping is free in the current business rules.

## Repository

https://github.com/ceylanhayri63-arch/AYC-3D


## E-commerce store and admin

The repository now includes an initial D1-backed store layer:
- `functions/api/store.js`: public product API and protected admin API.
- `functions/api/payment.js`: iyzico Checkout Form initialize/retrieve and V3 webhook verification.
- `schema.sql` and `seed.sql`: database schema and the current 26-product catalog.
- `admin.html`: private management screen at `/admin.html`.
- `checkout.js`: hosted checkout handoff; `catalog-live.js`: database price/stock sync.
- `yasal-bilgilendirme.html`: legal information draft with fields that must be completed.

**Not yet production-ready:** D1 has to be created and bound as `DB`; schema and seed scripts must be run; `ADMIN_TOKEN`, iyzico keys, and the legal-readiness flag must be configured as Worker secrets/variables. Payment remains unavailable until these are set. See [STORE_SETUP.md](STORE_SETUP.md).

The iyzico BuyerCF schema marks `identityNumber` as required. The checkout form therefore asks the customer for it. Confirm the correct data-protection/legal basis and customer notice before production.
