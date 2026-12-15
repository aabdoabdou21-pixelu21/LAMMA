import "dotenv/config";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").toLowerCase();
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-secret-before-deployment";

fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });
const db = new DatabaseSync(path.join(__dirname, "data", "lamma.sqlite"));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    picture TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    game TEXT NOT NULL,
    mode TEXT NOT NULL,
    prize TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'registration',
    players INTEGER NOT NULL DEFAULT 0,
    max_players INTEGER NOT NULL DEFAULT 48,
    starts_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tournament_players (
    tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tournament_id, user_id)
  );
`);

// Safe schema migration: preserve existing users and add username only if missing.
const userColumns = db.prepare("PRAGMA table_info(users)").all().map(column => column.name);
if (!userColumns.includes("username")) db.exec("ALTER TABLE users ADD COLUMN username TEXT");
if (!userColumns.includes("password_hash")) db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username COLLATE NOCASE) WHERE username IS NOT NULL");

const count = db.prepare("SELECT COUNT(*) AS n FROM tournaments").get().n;
if (count === 0) {
  const add = db.prepare(`INSERT INTO tournaments
    (title, game, mode, prize, status, players, max_players, starts_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  add.run("ليلة التحدي", "Free Fire", "Squad • 4 لاعبين", "نقاط LAMMA", "registration", 18, 48, "2026-12-20T20:00:00");
  add.run("ملوك الساحة", "PUBG Mobile", "Squad • 4 لاعبين", "نقاط LAMMA", "registration", 32, 64, "2026-12-22T19:30:00");
  add.run("ديربي الأبطال", "eFootball", "1 ضد 1", "نقاط LAMMA", "soon", 0, 32, "2026-12-25T21:00:00");
}

app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

function readToken(req) {
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}
function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}
function verifySession(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig || "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch { return null; }
}
function requireUser(req, res, next) {
  const session = verifySession(readToken(req));
  if (!session) return res.status(401).json({ error: "سجّل الدخول أولاً." });
  req.user = session;
  next();
}
function requireAdmin(req, res, next) {
  if (!ADMIN_EMAIL || req.user.email.toLowerCase() !== ADMIN_EMAIL) {
    return res.status(403).json({ error: "هذه الصفحة للمشرف فقط." });
  }
  next();
}

app.get("/api/status", (_req, res) => {
  res.json({ ok: true, auth: "email-password", storage: "local-sqlite" });
});
app.get("/api/tournaments", (_req, res) => {
  const rows = db.prepare("SELECT * FROM tournaments ORDER BY starts_at ASC").all();
  res.json(rows);
});
app.get("/api/me", requireUser, (req, res) => {
  const user = db.prepare("SELECT id,email,name,username,picture,created_at FROM users WHERE id=?").get(req.user.id);
  res.json(user || null);
});
app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (name.length < 3 || name.length > 30) return res.status(400).json({ error: "الاسم يجب أن يكون بين 3 و30 حرفاً." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "أدخل بريداً إلكترونياً صحيحاً." });
  if (password.length < 8) return res.status(400).json({ error: "كلمة السر يجب أن تكون 8 أحرف على الأقل." });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const existing = db.prepare("SELECT id,password_hash FROM users WHERE email=?").get(email);
    let id;
    if (existing) {
      if (existing.password_hash) return res.status(409).json({ error: "هذا البريد مسجل مسبقاً. سجّل الدخول بدلاً من إنشاء حساب." });
      id = existing.id;
      db.prepare("UPDATE users SET name=?,username=?,password_hash=? WHERE id=?")
        .run(name, name, passwordHash, id);
    } else {
      id = crypto.randomUUID();
      db.prepare("INSERT INTO users (id,email,name,username,password_hash) VALUES (?,?,?,?,?)")
        .run(id, email, name, name, passwordHash);
    }
    const user = db.prepare("SELECT id,email,name,username,picture,created_at FROM users WHERE id=?").get(id);
    const token = signSession({ id, email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    res.status(201).json({ token, user });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) return res.status(409).json({ error: "الاسم مستخدم بالفعل، جرّب اسماً آخر." });
    res.status(500).json({ error: "تعذّر إنشاء الحساب. حاول مجدداً." });
  }
});
app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const userRow = db.prepare("SELECT * FROM users WHERE email=?").get(email);
  if (!userRow?.password_hash || !(await bcrypt.compare(password, userRow.password_hash))) {
    return res.status(401).json({ error: "البريد الإلكتروني أو كلمة السر غير صحيحة." });
  }
  const user = db.prepare("SELECT id,email,name,username,picture,created_at FROM users WHERE id=?").get(userRow.id);
  const token = signSession({ id: user.id, email: user.email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  res.json({ token, user });
});

app.post("/api/tournaments/:id/join", requireUser, (req, res) => {
  const id = Number(req.params.id);
  const tournament = db.prepare("SELECT * FROM tournaments WHERE id=?").get(id);
  if (!tournament) return res.status(404).json({ error: "البطولة غير موجودة." });
  if (tournament.status !== "registration") return res.status(400).json({ error: "التسجيل غير مفتوح." });
  if (tournament.players >= tournament.max_players) return res.status(400).json({ error: "اكتمل عدد اللاعبين." });
  try {
    db.prepare("INSERT INTO tournament_players (tournament_id,user_id) VALUES (?,?)").run(id, req.user.id);
    db.prepare("UPDATE tournaments SET players=players+1 WHERE id=?").run(id);
    res.json({ ok: true, message: "تم تسجيلك في البطولة." });
  } catch {
    res.status(409).json({ error: "أنت مسجل في هذه البطولة مسبقاً." });
  }
});
app.get("/api/admin/overview", requireUser, requireAdmin, (_req, res) => {
  res.json({
    users: db.prepare("SELECT COUNT(*) AS n FROM users").get().n,
    tournaments: db.prepare("SELECT COUNT(*) AS n FROM tournaments").get().n,
    registrations: db.prepare("SELECT COUNT(*) AS n FROM tournament_players").get().n
  });
});
app.get("/api/admin/users", requireUser, requireAdmin, (_req, res) => {
  const rows = db.prepare(`SELECT id, name, username, email, created_at
    FROM users ORDER BY created_at DESC`).all();
  res.json(rows);
});
app.get("/api/admin/tournaments", requireUser, requireAdmin, (_req, res) => {
  const rows = db.prepare(`SELECT t.*,
    (SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id=t.id) AS registered_count
    FROM tournaments t ORDER BY starts_at ASC`).all();
  res.json(rows);
});
app.get("/api/admin/tournaments/:id/players", requireUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "معرّف البطولة غير صحيح." });
  const rows = db.prepare(`SELECT u.id, u.name, u.email, p.joined_at
    FROM tournament_players p JOIN users u ON u.id=p.user_id
    WHERE p.tournament_id=? ORDER BY p.joined_at ASC`).all(id);
  res.json(rows);
});
app.patch("/api/admin/tournaments/:id/status", requireUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || "");
  if (!Number.isInteger(id) || id < 1 || !["registration", "soon", "live", "finished"].includes(status)) {
    return res.status(400).json({ error: "حالة البطولة غير صحيحة." });
  }
  const result = db.prepare("UPDATE tournaments SET status=? WHERE id=?").run(status, id);
  if (!result.changes) return res.status(404).json({ error: "البطولة غير موجودة." });
  res.json({ ok: true });
});

app.post("/api/admin/tournaments", requireUser, requireAdmin, (req, res) => {
  const { title, game, mode, prize, max_players, starts_at } = req.body || {};
  if (![title, game, mode, prize, starts_at].every(v => typeof v === "string" && v.trim()) ||
      !Number.isInteger(Number(max_players)) || Number(max_players) < 2 || Number(max_players) > 500) {
    return res.status(400).json({ error: "تحقق من معلومات البطولة." });
  }
  const result = db.prepare(`INSERT INTO tournaments (title,game,mode,prize,max_players,starts_at)
    VALUES (?,?,?,?,?,?)`).run(title.trim(), game.trim(), mode.trim(), prize.trim(), Number(max_players), starts_at);
  res.json({ ok: true, id: Number(result.lastInsertRowid) });
});

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
app.listen(PORT, "0.0.0.0", () => {
  console.log(`LAMMA running: http://localhost:${PORT}`);
});
