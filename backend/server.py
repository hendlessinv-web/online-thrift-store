#!/usr/bin/env python3
"""Online Thrift Store clone — backend.

Stdlib-only Python server (no pip installs): serves the static frontend,
a JSON API backed by SQLite, checkout order creation, and an admin area.

Run:  py backend\\server.py            (port 8000, or $PORT)
Admin: /admin  — first run seeds an admin user from ADMIN_USER / ADMIN_PASSWORD
       (defaults: admin / admin123 — CHANGE THIS, ideally via environment variables).
"""
import hashlib, json, os, re, secrets, sqlite3, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # clone root
DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "store.db")
PORT = int(os.environ.get("PORT", "8000"))
SESSION_TTL = 12 * 3600
FLAT_SHIPPING = 100.0

def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def init_db():
    con = db()
    con.executescript("""
    CREATE TABLE IF NOT EXISTS products(
      id INTEGER PRIMARY KEY, name TEXT, price REAL, regular_price REAL, sale_price REAL,
      on_sale INTEGER DEFAULT 0, in_stock INTEGER DEFAULT 1, currency TEXT DEFAULT 'ZAR',
      type TEXT DEFAULT 'simple', permalink TEXT, categories TEXT DEFAULT '[]',
      images TEXT DEFAULT '[]', description TEXT DEFAULT '', short_description TEXT DEFAULT '',
      stock_qty INTEGER, sold_individually INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS orders(
      id TEXT PRIMARY KEY, created_at TEXT, customer TEXT, items TEXT,
      subtotal REAL, shipping REAL, total REAL, payment_method TEXT, shipping_method TEXT,
      status TEXT DEFAULT 'pending-payment');
    CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, salt TEXT, passhash TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT, expires REAL);
    """)
    if con.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
        src = os.path.join(ROOT, "data", "products.json")
        if os.path.exists(src):
            rows = json.load(open(src, encoding="utf-8"))
            con.executemany(
                "INSERT OR REPLACE INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [(p["id"], p.get("name",""), p.get("price") or 0, p.get("regular_price") or 0,
                  p.get("sale_price") or 0, 1 if p.get("on_sale") else 0, 1 if p.get("in_stock") else 0,
                  p.get("currency") or "ZAR", p.get("type") or "simple", p.get("permalink") or "",
                  json.dumps(p.get("categories") or []), json.dumps(p.get("images") or []),
                  p.get("description") or "", p.get("short_description") or "",
                  p.get("stock_qty"), 1 if p.get("sold_individually") else 0) for p in rows])
            print(f"Seeded {len(rows)} products from data/products.json")
    # Migration for DBs created before stock limits existed
    cols = [r[1] for r in con.execute("PRAGMA table_info(products)")]
    if "stock_qty" not in cols:
        con.execute("ALTER TABLE products ADD COLUMN stock_qty INTEGER")
        con.execute("ALTER TABLE products ADD COLUMN sold_individually INTEGER DEFAULT 0")
        src = os.path.join(ROOT, "data", "products.json")
        if os.path.exists(src):
            for p in json.load(open(src, encoding="utf-8")):
                con.execute("UPDATE products SET stock_qty=?, sold_individually=? WHERE id=?",
                            (p.get("stock_qty"), 1 if p.get("sold_individually") else 0, p["id"]))
            print("Migrated product stock limits from data/products.json")
    if con.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        user = os.environ.get("ADMIN_USER", "admin")
        pw = os.environ.get("ADMIN_PASSWORD", "admin123")
        salt = secrets.token_hex(16)
        h = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 120_000).hex()
        con.execute("INSERT INTO users VALUES (?,?,?)", (user, salt, h))
        print(f"Seeded admin user '{user}'" + ("  (default password — change it!)" if pw == "admin123" else ""))
    con.commit(); con.close()

def product_dict(r):
    return {"id": r["id"], "name": r["name"], "price": r["price"], "regular_price": r["regular_price"],
            "sale_price": r["sale_price"], "on_sale": bool(r["on_sale"]), "in_stock": bool(r["in_stock"]),
            "currency": r["currency"], "type": r["type"], "permalink": r["permalink"],
            "categories": json.loads(r["categories"] or "[]"), "images": json.loads(r["images"] or "[]"),
            "description": r["description"], "short_description": r["short_description"],
            "stock_qty": r["stock_qty"], "sold_individually": bool(r["sold_individually"])}

def max_per_order(r):
    """Qty limit for one product row: 0 out of stock, 1 if sold individually
    (single thrift piece), stock_qty if known, else unlimited (99)."""
    if not r["in_stock"]: return 0
    if r["sold_individually"]: return 1
    return r["stock_qty"] if r["stock_qty"] is not None else 99

def categories():
    con = db(); counts = {}
    for r in con.execute("SELECT categories FROM products"):
        for c in json.loads(r[0] or "[]"):
            e = counts.setdefault(c.get("slug"), {"id": c.get("id"), "name": c.get("name"), "slug": c.get("slug"), "count": 0})
            e["count"] += 1
    con.close(); return sorted(counts.values(), key=lambda x: x["name"] or "")

MIME = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
        ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon", ".md": "text/markdown; charset=utf-8"}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    # -- helpers
    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def body_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n: return {}
        try: return json.loads(self.rfile.read(n).decode("utf-8") or "{}")
        except Exception: return {}
    def session_user(self):
        token = None
        for part in (self.headers.get("Cookie") or "").split(";"):
            if part.strip().startswith("ots_session="): token = part.strip().split("=", 1)[1]
        if not token: return None
        con = db(); r = con.execute("SELECT * FROM sessions WHERE token=?", (token,)).fetchone(); con.close()
        return r["username"] if r and r["expires"] > time.time() else None
    def require_admin(self):
        u = self.session_user()
        if not u: self.send_json(401, {"error": "admin login required"})
        return u

    # -- routing
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/products":
            con = db(); rows = [product_dict(r) for r in con.execute("SELECT * FROM products ORDER BY id DESC")]; con.close()
            return self.send_json(200, rows)
        if path == "/api/categories": return self.send_json(200, categories())
        if path == "/api/admin/me":
            u = self.session_user(); return self.send_json(200, {"user": u} if u else {"error": "not logged in"}) if u else self.send_json(401, {"error": "not logged in"})
        if path == "/api/admin/orders":
            if not self.require_admin(): return
            con = db(); rows = [dict(r) for r in con.execute("SELECT * FROM orders ORDER BY created_at DESC")]; con.close()
            for r in rows: r["customer"] = json.loads(r["customer"] or "{}"); r["items"] = json.loads(r["items"] or "[]")
            return self.send_json(200, rows)
        if path == "/admin":
            p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "admin.html")
            return self.serve_file(p)
        m = re.match(r"^/api/products/(\d+)$", path)
        if m:
            con = db(); r = con.execute("SELECT * FROM products WHERE id=?", (int(m.group(1)),)).fetchone(); con.close()
            return self.send_json(200, product_dict(r)) if r else self.send_json(404, {"error": "product not found"})
        if path.startswith("/api/"): return self.send_json(404, {"error": "unknown endpoint"})
        self.serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/orders": return self.create_order()
        if path == "/api/admin/login": return self.login()
        if path == "/api/admin/logout":
            token = next((p.strip().split("=",1)[1] for p in (self.headers.get("Cookie") or "").split(";") if p.strip().startswith("ots_session=")), None)
            if token:
                con = db(); con.execute("DELETE FROM sessions WHERE token=?", (token,)); con.commit(); con.close()
            self.send_response(200); self.send_header("Set-Cookie", "ots_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax")
            self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b'{"ok":true}')
            return
        if path == "/api/admin/products":
            if not self.require_admin(): return
            return self.save_product(None)
        m = re.match(r"^/api/admin/products/(\d+)$", path)
        if m:
            if not self.require_admin(): return
            return self.save_product(int(m.group(1)))
        return self.send_json(404, {"error": "unknown endpoint"})

    def do_DELETE(self):
        m = re.match(r"^/api/admin/products/(\d+)$", urlparse(self.path).path)
        if m:
            if not self.require_admin(): return
            con = db(); con.execute("DELETE FROM products WHERE id=?", (int(m.group(1)),)); con.commit(); con.close()
            return self.send_json(200, {"ok": True})
        return self.send_json(404, {"error": "unknown endpoint"})

    # -- handlers
    def login(self):
        d = self.body_json(); con = db()
        r = con.execute("SELECT * FROM users WHERE username=?", (d.get("username") or "",)).fetchone()
        ok = r and hashlib.pbkdf2_hmac("sha256", (d.get("password") or "").encode(), bytes.fromhex(r["salt"]), 120_000).hex() == r["passhash"]
        if not ok: con.close(); return self.send_json(401, {"error": "invalid username or password"})
        token = secrets.token_urlsafe(32)
        con.execute("INSERT INTO sessions VALUES (?,?,?)", (token, r["username"], time.time() + SESSION_TTL)); con.commit(); con.close()
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Set-Cookie", f"ots_session={token}; Path=/; Max-Age={SESSION_TTL}; HttpOnly; SameSite=Lax")
        self.end_headers(); self.wfile.write(json.dumps({"ok": True, "user": r["username"]}).encode())

    def create_order(self):
        d = self.body_json(); items = d.get("items") or []
        if d.get("payment_method") != "bacs": return self.send_json(400, {"error": "only direct bank transfer (bacs) is accepted"})
        if not items: return self.send_json(400, {"error": "cart is empty"})
        cust = d.get("customer") or {}
        for f in ("billing_first_name", "billing_last_name", "billing_address_1", "billing_city", "billing_state", "billing_postcode", "billing_phone", "billing_email"):
            if not str(cust.get(f) or "").strip(): return self.send_json(400, {"error": f"missing {f}"})
        # Aggregate duplicate lines, then enforce each product's stock limit server-side
        wanted = {}
        for it in items: wanted[int(it.get("id") or 0)] = wanted.get(int(it.get("id") or 0), 0) + max(1, int(it.get("qty") or 1))
        con = db(); lines = []; sub = 0.0
        for pid, qty in wanted.items():
            r = con.execute("SELECT * FROM products WHERE id=?", (pid,)).fetchone()
            if not r: con.close(); return self.send_json(400, {"error": f"product {pid} not found"})
            mx = max_per_order(r)
            if qty > mx:
                con.close()
                return self.send_json(400, {"error": f"Only {mx} available of \"{r['name']}\" — you cannot order {qty}. This is a single thrift piece." if mx == 1 else f"Only {mx} available of \"{r['name']}\" — you tried to order {qty}."})
            sub += r["price"] * qty
            lines.append({"id": r["id"], "name": r["name"], "qty": qty, "price": r["price"]})
        ship_method = "pickup" if d.get("shipping_method") == "pickup" else "flat"
        ship = 0.0 if (ship_method == "pickup" or sub == 0) else FLAT_SHIPPING
        oid = "OTS-" + str(secrets.randbelow(900000) + 100000)
        con.execute("INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (oid, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), json.dumps(cust), json.dumps(lines), sub, ship, sub + ship, "bacs", ship_method, "pending-payment"))
        con.commit(); con.close()
        return self.send_json(201, {"id": oid, "total": sub + ship, "subtotal": sub, "shipping": ship, "status": "pending-payment", "payment_method": "bacs"})

    def save_product(self, pid):
        d = self.body_json(); con = db()
        if pid is None:
            pid = int((con.execute("SELECT MAX(id) FROM products").fetchone()[0] or 0)) + 1
        fields = {"name": d.get("name", "Untitled"), "price": float(d.get("price") or 0),
                  "regular_price": float(d.get("regular_price") or d.get("price") or 0),
                  "sale_price": float(d.get("sale_price") or d.get("price") or 0),
                  "on_sale": 1 if d.get("on_sale") else 0, "in_stock": 0 if d.get("in_stock") in (0, False, "0") else 1,
                  "currency": d.get("currency") or "ZAR", "type": d.get("type") or "simple",
                  "permalink": d.get("permalink") or "", "categories": json.dumps(d.get("categories") or []),
                  "images": json.dumps(d.get("images") or []), "description": d.get("description") or "",
                  "short_description": d.get("short_description") or "",
                  "stock_qty": (int(d["stock_qty"]) if str(d.get("stock_qty") or "") not in ("", "None") else None),
                  "sold_individually": 1 if d.get("sold_individually") else 0}
        cols = ",".join(fields); vals = ",".join("?" * len(fields))
        con.execute(f"INSERT OR REPLACE INTO products(id,{cols}) VALUES (?,{vals})", [pid, *fields.values()])
        con.commit(); r = con.execute("SELECT * FROM products WHERE id=?", (pid,)).fetchone(); con.close()
        return self.send_json(200, product_dict(r))

    def serve_file(self, p):
        if not os.path.isfile(p): return self.send_json(404, {"error": "not found"})
        data = open(p, "rb").read(); ext = os.path.splitext(p)[1]
        self.send_response(200); self.send_header("Content-Type", MIME.get(ext, "application/octet-stream"))
        if ext in (".html", ".js", ".css"): self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)

    def serve_static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        full = os.path.normpath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT) or "/backend/" in full.replace("\\", "/"): return self.send_json(403, {"error": "forbidden"})
        self.serve_file(full)

if __name__ == "__main__":
    init_db()
    print(f"Online Thrift Store backend on http://localhost:{PORT}/  (admin: /admin)")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
