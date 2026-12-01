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

The inquiry form does not send data to a server. Once the number is configured, it opens a pre-filled WhatsApp message for the visitor to review and send. Until then, the form clearly explains that sending is not configured.

## Deploy with Cloudflare Pages

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Choose **Create application** → **Pages** → **Connect to Git**.
3. Authorize GitHub and select `ceylanhayri63-arch/AYC-3D`.
4. Use branch `main`.
5. For this plain static site, leave the build command empty and set the build output directory to `/` (repository root).
6. Deploy. Cloudflare will provide a temporary `*.pages.dev` address.
7. Connect a custom domain only after registering and controlling that domain.

No build framework or paid hosting feature is required for this static starter.

## Important before launch

- The GitHub repository is public. Everything committed here is publicly readable.
- Never commit passwords, access tokens, API keys, customer data, or private credentials.
- Replace the CSS-made sample artwork with real product photography when available.
- Add verified business contact details, shipping/return terms, privacy notice, and distance-sales disclosures before accepting online orders.
- No product prices, stock, delivery promises, customer reviews, certificates, or production-capacity claims are fabricated in this starter.
- This version is a company presentation and inquiry website, not a payment-enabled online store. E-commerce checkout should be added only after product, pricing, shipping, tax, and payment-provider details are confirmed.

## Repository

https://github.com/ceylanhayri63-arch/AYC-3D
