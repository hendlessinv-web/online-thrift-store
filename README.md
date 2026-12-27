# Online Thrift Store — Clone

A faithful, runnable rebuild of https://onlinethriftstore.co.za/ based on
`../onlinethriftstore-reverse-engineering.md` (25 Dec 2026).

**Assumption (chosen simplest option):** a modern static equivalent of the
WordPress/WooCommerce original, rather than reinstalling WordPress + The7 +
Elementor. Frontend behaviour, layout and catalogue match the original;
products and orders are stored server-side in SQLite via `backend/server.py`
(see “Backend” below); cart/wishlist/accounts remain browser-local. The
frontend still falls back to the static snapshot if no backend is running.

## Run

Double-click **`start-store.bat`** (Windows), or from this folder:

```bash
py backend\server.py
# then open http://localhost:8000/   (admin panel: http://localhost:8000/admin)
```

### Backend (`backend/server.py`, stdlib-only Python + SQLite)

- Serves the frontend **and** a JSON API from the same port (8000). No pip installs.
- Database `backend/store.db` (auto-created, seeded with all 550 products from
  `data/products.json` on first run). Delete the file to re-seed.
- API: `GET /api/products`, `GET /api/products/<id>`, `GET /api/categories`,
  `POST /api/orders` (checkout — server recomputes totals from DB prices,
  BACS only, flat shipping R100 / free local pickup).
- Admin (`/admin`): login, add/edit/delete products, view orders.
  First-run credentials come from env vars `ADMIN_USER` / `ADMIN_PASSWORD`
  (defaults `admin` / `admin123` — **change them**). Passwords are hashed
  (PBKDF2), sessions are HttpOnly cookies.
- The frontend prefers `/api/products`; if the API is unreachable (e.g. opened
  via `file://` or a static host) it falls back to `data/products.json` and
  the previous browser-local checkout behaviour.

## Deploy on RegisterDomain.co.za — Basic Web Hosting (R59/mo, PHP/MySQL)

The project now also runs on plain shared cPanel hosting (no Laravel/Composer):

1. In cPanel → **MySQL® Databases**: create a database + user, set a strong password, grant ALL on that database. (Set PHP 8.2+ in MultiPHP Manager if needed.)
2. Upload the project files to `public_html` — **except** `.git/`, `backend\store.db` and any `api\config.php`/`api\store.sqlite` (never upload credentials/DB files). The Python `backend\` folder is only for local/Python-hosting use; the PHP `api\` backend is used on cPanel.
3. Copy `api\config.sample.php` → `api\config.php`; fill DB_DRIVER=`mysql`, DB name/user/password, a strong `ADMIN_PASS`, and a random `INSTALL_KEY`.
4. Visit `https://YOURDOMAIN/api/install.php?key=YOUR_INSTALL_KEY` once — creates tables, seeds all 550 products, creates the admin — **then delete `api\install.php`**.
5. Open `https://YOURDOMAIN/admin.html` and log in. `.htaccess` routes `/api/*` to `api\index.php` and `/admin` to the panel.

## What's inside

| File | Original equivalent |
|---|---|
| `index.html` | Homepage (page-id 3855): Revolution-Slider-style hero, 3 promo tiles, NEW ARRIVALS, banners, BESTSELLERS, newsletter |
| `shop.html` | `/products/shop/` — category sidebar + counts, search, sort, pagination |
| `product.html?id=<woo-id>` | `/product/<slug>/` — gallery, price, stock, qty, add-to-cart, wishlist, related |
| `cart.html` | `/shop-2/cart/` — incl. Flat Rate R100 / Local pickup |
| `checkout.html` | `/shop-2/checkout/` — SA billing form, provinces, terms, **BACS only** payment with proof-of-payment instructions |
| `wishlist.html` | `/wishlist/` (TI WooCommerce Wishlist) |
| `account.html` | `/my-account/` (demo-only, browser-stored) |
| `info.html?page=contact\|about-us\|faqs\|…` | `/info/*` + root policy pages |
| `data/products.json`, `data/categories.json` | Live catalogue snapshot from `/wp-json/wc/store/v1/products` + `/products/categories` (550 products, 33 categories). Images hot-link the original site's uploads. |
| `assets/app.js`, `assets/style.css` | The7/Elementor-style header (beige nav, logo, phone 074 377 2021), footer, WhatsApp float |

## Behaviour matched to the original (observed)

- ZAR pricing formatted `R 1 000.00`; Sale!/Out Of Stock states; out-of-stock shows "Read more" instead of Add to cart.
- Add-to-cart with toast + cart badge; mini totals; cart persists across pages.
- Shipping: Flat Rate **R100** or Local pickup; totals update live.
- Checkout: defaults to South Africa, 9 provinces, optional account creation /
  ship-to-different-address, order notes, terms checkbox, nonce-equivalent
  client validation. **No card payment** — direct bank transfer (BACS) only,
  order-ID reference, proof to thethriftgiv001@gmail.com / WhatsApp 074 377 2021.
- Contact channels, footer structure and policy page set as on the original.

## Not included (original-only / unknown)

WordPress admin, server-side accounts/orders/emails, real BACS reconciliation,
Elementor/Revolution-Slider editors, donation/Stripe leftovers pages, analytics.
To go live for real, port this frontend onto WooCommerce (the `data/*.json`
shape already mirrors the WC Store API) or wire checkout to a backend + email/WhatsApp notifications.
