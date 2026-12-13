require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const Database = require("better-sqlite3");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || "development-only-change-me";
const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "cinemax.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS movies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  synopsis TEXT NOT NULL DEFAULT '',
  year INTEGER,
  genre TEXT NOT NULL DEFAULT 'Diğer',
  type TEXT NOT NULL DEFAULT 'movie' CHECK(type IN ('movie','series')),
  poster TEXT NOT NULL DEFAULT '',
  backdrop TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  trailer_url TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, movie_id)
);
CREATE TABLE IF NOT EXISTS watch_history (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, movie_id)
);
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const count = db.prepare("SELECT COUNT(*) AS n FROM movies").get().n;
if (!count) {
  const seed = db.prepare(`INSERT INTO movies
    (title,synopsis,year,genre,type,poster,backdrop,video_url,trailer_url,duration,featured)
    VALUES (@title,@synopsis,@year,@genre,@type,@poster,@backdrop,@video_url,@trailer_url,@duration,@featured)`);
  const demo = [
    ["Yıldızların Ötesinde","Uzak bir galakside geçen, cesaret ve keşif üzerine bilim kurgu macerası.",2025,"Bilim Kurgu","movie","https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=600","https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","2 sa 08 dk",1],
    ["Son Perde","Bir tiyatro oyuncusunun geçmişiyle yüzleştiği sürükleyici dram.",2024,"Dram","movie","https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600","https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","1 sa 52 dk",1],
    ["Karanlık Dosya","Şehrin en karmaşık vakasını çözmeye çalışan dedektifin hikâyesi.",2025,"Gerilim","series","https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600","https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","8 bölüm",1],
    ["Kayıp Ada","Issız bir adada mahsur kalan ekip, hayatta kalmak için birleşir.",2023,"Macera","movie","https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=600","https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","1 sa 46 dk",0],
    ["Gülümse","Beklenmedik karşılaşmalarla değişen bir hayatın sıcak öyküsü.",2024,"Komedi","movie","https://images.unsplash.com/photo-1485846234645-a62644f84728?w=600","https://images.unsplash.com/photo-1485846234645-a62644f84728?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","1 sa 35 dk",0],
    ["Kızıl Gezegen","Mars'taki ilk koloni, büyük bir sırla karşı karşıya kalır.",2025,"Bilim Kurgu","series","https://images.unsplash.com/photo-1614728263952-84ea256f9679?w=600","https://images.unsplash.com/photo-1614728263952-84ea256f9679?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","6 bölüm",0],
    ["Gece Yarısı","Bir kasabada aynı gece yaşanan esrarengiz olaylar.",2022,"Gizem","movie","https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=600","https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","1 sa 58 dk",0],
    ["Son Şans","Zamanla yarışan iki arkadaşın aksiyon dolu yolculuğu.",2024,"Aksiyon","movie","https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=600","https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1600","","https://www.youtube.com/embed/aqz-KE-bpKQ","2 sa 01 dk",0]
  ];
  const insert = db.transaction(rows => rows.forEach(r => seed.run({
    title:r[0],synopsis:r[1],year:r[2],genre:r[3],type:r[4],poster:r[5],
    backdrop:r[6],video_url:r[7],trailer_url:r[8],duration:r[9],featured:r[10]
  })));
  insert(demo);
}

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail && adminPassword && !db.prepare("SELECT id FROM users WHERE email=?").get(adminEmail)) {
  const hash = bcrypt.hashSync(adminPassword, 12);
  db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')")
    .run("CINEMAX Admin", adminEmail, hash);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 }));

function tokenFor(user) {
  return jwt.sign({ id:user.id, role:user.role, name:user.name }, JWT_SECRET, { expiresIn:"7d" });
}
function setAuthCookie(res, user) {
  res.cookie("cinemax_token", tokenFor(user), {
    httpOnly:true, sameSite:"lax", secure:process.env.NODE_ENV === "production",
    maxAge:7*24*60*60*1000
  });
}
function auth(req,res,next) {
  try {
    const token = req.cookies.cinemax_token;
    if (!token) return res.status(401).json({error:"Giriş yapmalısın."});
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch { return res.status(401).json({error:"Oturum geçersiz veya süresi dolmuş."}); }
}
function admin(req,res,next) {
  if (req.user?.role !== "admin") return res.status(403).json({error:"Bu işlem için yönetici yetkisi gerekli."});
  next();
}
function cleanMovie(m) {
  return { ...m, featured:!!m.featured };
}
function validHttpUrl(value) {
  if (!value) return true;
  try { const u = new URL(value); return ["http:","https:"].includes(u.protocol); }
  catch { return false; }
}

app.get("/api/health", (req,res) => res.json({ok:true, service:"CINEMAX API"}));
app.post("/api/auth/register", (req,res) => {
  const {name,email,password} = req.body || {};
  if (!name?.trim() || !email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 8)
    return res.status(400).json({error:"Ad, geçerli e-posta ve en az 8 karakterli şifre gerekli."});
  try {
    const hash = bcrypt.hashSync(password, 12);
    const info = db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)")
      .run(name.trim().slice(0,60), email.trim().toLowerCase(), hash);
    const user = db.prepare("SELECT id,name,email,role FROM users WHERE id=?").get(info.lastInsertRowid);
    setAuthCookie(res,user); res.status(201).json({user});
  } catch { res.status(409).json({error:"Bu e-posta zaten kayıtlı."}); }
});
app.post("/api/auth/login", (req,res) => {
  const {email,password} = req.body || {};
  const user = db.prepare("SELECT * FROM users WHERE email=?").get(String(email||"").trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password||""),user.password_hash))
    return res.status(401).json({error:"E-posta veya şifre hatalı."});
  setAuthCookie(res,user);
  res.json({user:{id:user.id,name:user.name,email:user.email,role:user.role}});
});
app.post("/api/auth/logout", (req,res) => { res.clearCookie("cinemax_token"); res.json({ok:true}); });
app.get("/api/auth/me", (req,res) => {
  try {
    const payload = jwt.verify(req.cookies.cinemax_token || "", JWT_SECRET);
    const user = db.prepare("SELECT id,name,email,role FROM users WHERE id=?").get(payload.id);
    return user ? res.json({user}) : res.status(401).json({error:"Oturum bulunamadı."});
  } catch { return res.status(401).json({error:"Giriş yapılmamış."}); }
});

app.get("/api/movies", (req,res) => {
  const {q="",genre="",type="",featured=""} = req.query;
  let sql = "SELECT m.*, ROUND(AVG(c.rating),1) AS rating, COUNT(c.id) AS rating_count FROM movies m LEFT JOIN comments c ON c.movie_id=m.id WHERE 1=1";
  const args = [];
  if (q) { sql += " AND (m.title LIKE ? OR m.synopsis LIKE ?)"; args.push(`%${q}%`,`%${q}%`); }
  if (genre) { sql += " AND m.genre=?"; args.push(genre); }
  if (type) { sql += " AND m.type=?"; args.push(type); }
  if (featured === "1") sql += " AND m.featured=1";
  sql += " GROUP BY m.id ORDER BY m.featured DESC, m.created_at DESC, m.id DESC";
  res.json({movies:db.prepare(sql).all(...args).map(cleanMovie)});
});
app.get("/api/movies/:id", (req,res) => {
  const movie = db.prepare(`SELECT m.*, ROUND(AVG(c.rating),1) AS rating, COUNT(c.id) AS rating_count
    FROM movies m LEFT JOIN comments c ON c.movie_id=m.id WHERE m.id=? GROUP BY m.id`).get(req.params.id);
  if (!movie) return res.status(404).json({error:"İçerik bulunamadı."});
  const comments = db.prepare(`SELECT c.id,c.rating,c.body,c.created_at,u.name
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.movie_id=? ORDER BY c.created_at DESC LIMIT 30`).all(req.params.id);
  res.json({movie:cleanMovie(movie),comments});
});
app.get("/api/genres", (req,res) => res.json({genres:db.prepare("SELECT DISTINCT genre FROM movies ORDER BY genre").all().map(x=>x.genre)}));

app.post("/api/movies", auth, admin, (req,res) => {
  const m = req.body || {};
  if (!m.title?.trim()) return res.status(400).json({error:"Film adı zorunludur."});
  for (const key of ["poster","backdrop","video_url","trailer_url"]) if (!validHttpUrl(m[key]||""))
    return res.status(400).json({error:"Bağlantılar http veya https olmalıdır."});
  const info = db.prepare(`INSERT INTO movies(title,synopsis,year,genre,type,poster,backdrop,video_url,trailer_url,duration,featured)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
    m.title.trim(),String(m.synopsis||""),Number(m.year)||null,String(m.genre||"Diğer"),
    m.type==="series"?"series":"movie",m.poster||"",m.backdrop||"",m.video_url||"",
    m.trailer_url||"",String(m.duration||""),m.featured?1:0
  );
  res.status(201).json({movie:db.prepare("SELECT * FROM movies WHERE id=?").get(info.lastInsertRowid)});
});
app.put("/api/movies/:id", auth, admin, (req,res) => {
  const m=req.body||{};
  if (!m.title?.trim()) return res.status(400).json({error:"Film adı zorunludur."});
  for (const key of ["poster","backdrop","video_url","trailer_url"]) if (!validHttpUrl(m[key]||""))
    return res.status(400).json({error:"Bağlantılar http veya https olmalıdır."});
  const result=db.prepare(`UPDATE movies SET title=?,synopsis=?,year=?,genre=?,type=?,poster=?,backdrop=?,video_url=?,trailer_url=?,duration=?,featured=? WHERE id=?`)
    .run(m.title.trim(),String(m.synopsis||""),Number(m.year)||null,String(m.genre||"Diğer"),m.type==="series"?"series":"movie",
      m.poster||"",m.backdrop||"",m.video_url||"",m.trailer_url||"",String(m.duration||""),m.featured?1:0,req.params.id);
  if (!result.changes) return res.status(404).json({error:"İçerik bulunamadı."});
  res.json({movie:db.prepare("SELECT * FROM movies WHERE id=?").get(req.params.id)});
});
app.delete("/api/movies/:id", auth, admin, (req,res) => {
  const result=db.prepare("DELETE FROM movies WHERE id=?").run(req.params.id);
  if (!result.changes) return res.status(404).json({error:"İçerik bulunamadı."});
  res.json({ok:true});
});

app.get("/api/favorites", auth, (req,res) => {
  const movies=db.prepare(`SELECT m.* FROM favorites f JOIN movies m ON m.id=f.movie_id WHERE f.user_id=? ORDER BY f.created_at DESC`).all(req.user.id);
  res.json({movies:movies.map(cleanMovie)});
});
app.post("/api/favorites/:movieId", auth, (req,res) => {
  const id=Number(req.params.movieId);
  if (!db.prepare("SELECT id FROM movies WHERE id=?").get(id)) return res.status(404).json({error:"İçerik bulunamadı."});
  db.prepare("INSERT OR IGNORE INTO favorites(user_id,movie_id) VALUES(?,?)").run(req.user.id,id);
  res.json({ok:true});
});
app.delete("/api/favorites/:movieId", auth, (req,res) => {
  db.prepare("DELETE FROM favorites WHERE user_id=? AND movie_id=?").run(req.user.id,req.params.movieId);
  res.json({ok:true});
});
app.get("/api/history", auth, (req,res) => {
  const rows=db.prepare(`SELECT m.*,h.progress,h.updated_at FROM watch_history h JOIN movies m ON m.id=h.movie_id
    WHERE h.user_id=? ORDER BY h.updated_at DESC LIMIT 30`).all(req.user.id);
  res.json({movies:rows.map(cleanMovie)});
});
app.post("/api/history/:movieId", auth, (req,res) => {
  const id=Number(req.params.movieId), progress=Math.max(0,Math.min(100,Number(req.body?.progress)||0));
  if (!db.prepare("SELECT id FROM movies WHERE id=?").get(id)) return res.status(404).json({error:"İçerik bulunamadı."});
  db.prepare(`INSERT INTO watch_history(user_id,movie_id,progress) VALUES(?,?,?)
    ON CONFLICT(user_id,movie_id) DO UPDATE SET progress=excluded.progress,updated_at=CURRENT_TIMESTAMP`)
    .run(req.user.id,id,progress);
  res.json({ok:true});
});
app.post("/api/movies/:id/comments", auth, (req,res) => {
  const rating=Number(req.body?.rating), body=String(req.body?.body||"").trim();
  if (!Number.isInteger(rating)||rating<1||rating>5||body.length<2||body.length>1000)
    return res.status(400).json({error:"1-5 arası puan ve 2-1000 karakter yorum gerekli."});
  try {
    db.prepare("INSERT INTO comments(user_id,movie_id,rating,body) VALUES(?,?,?,?)").run(req.user.id,req.params.id,rating,body);
    res.status(201).json({ok:true});
  } catch { res.status(404).json({error:"İçerik bulunamadı."}); }
});

app.get("/api/admin/stats", auth, admin, (req,res) => {
  res.json({
    users:db.prepare("SELECT COUNT(*) n FROM users").get().n,
    movies:db.prepare("SELECT COUNT(*) n FROM movies WHERE type='movie'").get().n,
    series:db.prepare("SELECT COUNT(*) n FROM movies WHERE type='series'").get().n,
    comments:db.prepare("SELECT COUNT(*) n FROM comments").get().n
  });
});
app.get("*", (req,res) => res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT, () => console.log(`CINEMAX çalışıyor: http://localhost:${PORT}`));
