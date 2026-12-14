import "dotenv/config";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").toLowerCase();
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-secret-before-deployment";
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });
const db = new DatabaseSync(path.join(__dirname, "data", "lamma.sqlite"));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    picture TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL, game TEXT NOT NULL, mode TEXT NOT NULL, prize TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'registration', players INTEGER NOT NULL DEFAULT 0,
    max_players INTEGER NOT NULL DEFAULT 48, starts_at TEXT NOT NULL
  );
`);
/* Add the email/password credential column without replacing existing user records. */
const userCols = db.prepare("PRAGMA table_info(users)").all().map(c => c.name);
if (!userCols.includes("password_hash")) db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
db.exec(`CREATE TABLE IF NOT EXISTS tournament_players (
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament_id, user_id)
);`);
const count = db.prepare("SELECT COUNT(*) AS n FROM tournaments").get().n;
if (count === 0) {
  const add = db.prepare(`INSERT INTO tournaments (title,game,mode,prize,status,players,max_players,starts_at) VALUES (?,?,?,?,?,?,?,?)`);
  add.run("ليلة التحدي","Free Fire","Squad • 4 لاعبين","نقاط LAMMA","registration",18,48,"2026-12-20T20:00:00");
  add.run("ملوك الساحة","PUBG Mobile","Squad • 4 لاعبين","نقاط LAMMA","registration",32,64,"2026-12-22T19:30:00");
  add.run("ديربي الأبطال","eFootball","1 ضد 1","نقاط LAMMA","soon",0,32,"2026-12-25T21:00:00");
}
app.use(express.json({limit:"200kb"}));
app.use(express.static(path.join(__dirname,"public"),{extensions:["html"]}));
function readToken(req){const v=req.headers.authorization||"";return v.startsWith("Bearer ")?v.slice(7):"";}
function signSession(payload){const body=Buffer.from(JSON.stringify(payload)).toString("base64url");const sig=crypto.createHmac("sha256",SESSION_SECRET).update(body).digest("base64url");return `${body}.${sig}`;}
function verifySession(token){if(!token||!token.includes("."))return null;const [body,sig]=token.split(".");const expected=crypto.createHmac("sha256",SESSION_SECRET).update(body).digest("base64url");const a=Buffer.from(sig||""),b=Buffer.from(expected);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;try{const p=JSON.parse(Buffer.from(body,"base64url").toString());return p.exp<Date.now()?null:p;}catch{return null;}}
function requireUser(req,res,next){const s=verifySession(readToken(req));if(!s)return res.status(401).json({error:"سجّل الدخول أولاً."});req.user=s;next();}
function requireAdmin(req,res,next){if(!ADMIN_EMAIL||req.user.email.toLowerCase()!==ADMIN_EMAIL)return res.status(403).json({error:"هذه الصفحة للمشرف فقط."});next();}
function issueSession(user,res){const token=signSession({id:user.id,email:user.email,exp:Date.now()+7*86400000});res.json({token,user:{id:user.id,email:user.email,name:user.name,picture:user.picture||null}});}
app.get("/api/status",(_req,res)=>res.json({ok:true,googleConfigured:Boolean(GOOGLE_CLIENT_ID),storage:"local-sqlite",emailLogin:true}));
app.get("/api/tournaments",(_req,res)=>res.json(db.prepare("SELECT * FROM tournaments ORDER BY starts_at ASC").all()));
app.get("/api/me",requireUser,(req,res)=>res.json(db.prepare("SELECT id,email,name,picture,created_at FROM users WHERE id=?").get(req.user.id)||null));

app.post("/api/auth/register",async(req,res)=>{
  const name=String(req.body?.name||"").trim(),email=String(req.body?.email||"").trim().toLowerCase(),password=String(req.body?.password||"");
  if(name.length<2||name.length>60)return res.status(400).json({error:"الاسم يجب أن يكون بين حرفين و60 حرفاً."});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"أدخل بريداً إلكترونياً صحيحاً."});
  if(password.length<8||password.length>128)return res.status(400).json({error:"كلمة المرور يجب أن تكون 8 أحرف على الأقل."});
  if(db.prepare("SELECT id FROM users WHERE email=?").get(email))return res.status(409).json({error:"هذا البريد مسجل مسبقاً. سجّل الدخول بدلاً من ذلك."});
  const id=crypto.randomUUID(),hash=await bcrypt.hash(password,12);
  try{
    db.prepare("INSERT INTO users(id,google_sub,email,name,picture,password_hash) VALUES(?,?,?,?,NULL,?)")
      .run(id,`email:${email}`,email,name,hash);
    issueSession({id,email,name,picture:null},res);
  }catch{res.status(409).json({error:"تعذر إنشاء الحساب بهذا البريد."});}
});
app.post("/api/auth/login",async(req,res)=>{
  const email=String(req.body?.email||"").trim().toLowerCase(),password=String(req.body?.password||"");
  const user=db.prepare("SELECT id,email,name,picture,password_hash FROM users WHERE email=?").get(email);
  if(!user?.password_hash||!(await bcrypt.compare(password,user.password_hash)))return res.status(401).json({error:"البريد الإلكتروني أو كلمة المرور غير صحيحة."});
  issueSession(user,res);
});
app.post("/api/auth/google",async(req,res)=>{
  if(!GOOGLE_CLIENT_ID)return res.status(503).json({error:"تسجيل Google غير مفعّل. راجع إعدادات .env."});
  const credential=String(req.body?.credential||"");if(!credential)return res.status(400).json({error:"لم يصل رمز Google."});
  try{
    const ticket=await googleClient.verifyIdToken({idToken:credential,audience:GOOGLE_CLIENT_ID});
    const p=ticket.getPayload();if(!p?.sub||!p?.email||!p.email_verified)return res.status(401).json({error:"تعذّر التحقق من حساب Google."});
    let user=db.prepare("SELECT id FROM users WHERE email=?").get(p.email.toLowerCase());
    if(user){
      db.prepare("UPDATE users SET google_sub=?,name=?,picture=? WHERE id=?").run(p.sub,p.name||"LAMMA Player",p.picture||null,user.id);
    }else{
      const id=crypto.randomUUID();
      db.prepare("INSERT INTO users(id,google_sub,email,name,picture) VALUES(?,?,?,?,?)").run(id,p.sub,p.email.toLowerCase(),p.name||"LAMMA Player",p.picture||null);
      user={id};
    }
    const full=db.prepare("SELECT id,email,name,picture FROM users WHERE id=?").get(user.id);
    issueSession(full,res);
  }catch{res.status(401).json({error:"فشل التحقق من تسجيل Google."});}
});
app.post("/api/tournaments/:id/join",requireUser,(req,res)=>{
  const id=Number(req.params.id),t=db.prepare("SELECT * FROM tournaments WHERE id=?").get(id);
  if(!t)return res.status(404).json({error:"البطولة غير موجودة."});
  if(t.status!=="registration")return res.status(400).json({error:"التسجيل غير مفتوح."});
  if(t.players>=t.max_players)return res.status(400).json({error:"اكتمل عدد اللاعبين."});
  try{db.prepare("INSERT INTO tournament_players(tournament_id,user_id) VALUES(?,?)").run(id,req.user.id);db.prepare("UPDATE tournaments SET players=players+1 WHERE id=?").run(id);res.json({ok:true,message:"تم تسجيلك في البطولة."});}
  catch{res.status(409).json({error:"أنت مسجل في هذه البطولة مسبقاً."});}
});
app.get("/api/admin/overview",requireUser,requireAdmin,(_req,res)=>res.json({users:db.prepare("SELECT COUNT(*) AS n FROM users").get().n,tournaments:db.prepare("SELECT COUNT(*) AS n FROM tournaments").get().n,registrations:db.prepare("SELECT COUNT(*) AS n FROM tournament_players").get().n}));
app.post("/api/admin/tournaments",requireUser,requireAdmin,(req,res)=>{
  const {title,game,mode,prize,max_players,starts_at}=req.body||{};
  if(![title,game,mode,prize,starts_at].every(v=>typeof v==="string"&&v.trim())||!Number.isInteger(Number(max_players))||Number(max_players)<2||Number(max_players)>500)return res.status(400).json({error:"تحقق من معلومات البطولة."});
  const r=db.prepare("INSERT INTO tournaments(title,game,mode,prize,max_players,starts_at) VALUES(?,?,?,?,?,?)").run(title.trim(),game.trim(),mode.trim(),prize.trim(),Number(max_players),starts_at);
  res.json({ok:true,id:Number(r.lastInsertRowid)});
});
app.use((req,res,next)=>{if(req.path.startsWith("/api/"))return next();res.sendFile(path.join(__dirname,"public","index.html"));});
app.listen(PORT,"0.0.0.0",()=>console.log(`LAMMA running: http://localhost:${PORT}`));
