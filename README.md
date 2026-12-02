# AYC 3D Teknoloji — Website

A lightweight, responsive Turkish-language website for AYC 3D Teknoloji.

## Files

- `index.html` — homepage and content sections
- `styles.css` — responsive visual system (electric blue, black, metallic silver)
- `script.js` — mobile navigation and inquiry form behavior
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
