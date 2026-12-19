// agca.studio Worker: /api/parsel — parsel şemasının (/parsel/) sunucu tarafı. Kaynağı depo dışında (deneme/parsel/); bu dosya burada yazılır.
// 1) GET /api/parsel/plan-notu?ad=<planın adı>: Üsküdar Belediyesi'nin plan notu PDF'i (cbs.uskudar.bel.tr/eharitafiles/). Belediye dosyayı tarayıcıya
//    açmadığı (CORS yok) için buradan aracılıkla verilir; metni sayfa okur. Yalnız o klasörden, yalnız PDF; değiştirilmez; Cloudflare önbelleğinde 6 saat.
//    Ad, stüdyodaki yerel sunucu (sunucu.py) gibi iki yazımla denenir: "09.06.2006 T.T Lİ" ve "09 06 2006 TT Lİ".
// 2) Kayıtlar: stüdyonun tek hesabı. İlk giriş şifreyi belirler (/duzentakip/ gibi); şifre tarayıcıda PBKDF2 ile anahtara çevrilir, buraya anahtarın
//    tuzlu özeti yazılır. Kayıt türleri: onay (mimar onayı ve onaylanan bina), kat (kat girdisi, katlara özel taban, çatı), ayar (90° / Serbest).
//    Her kayıt {tur, anahtar, govde, zaman}; zamanı yeni olan kazanır. SQLite destekli tek Durable Object (ParselStore); üçüncü taraf servis yok.
//    Yerel sayfa (127.0.0.1:8745) da aynı kayıtları kullanır: o köken için CORS açık. Tür plan: kat planı aşamasının girdileri (hisse, talep, ajan kararları).
// 3) Ajanlar (ajan.js): GET /ajan durum (anahtar var mı, bugünkü harcama), POST /ajan {ajan, girdi}: Claude'a sorar. Yalnız girişliyken; günlük bütçe
//    AJAN_GUNLUK_DOLAR (varsayılan 5 $), harcama bu Durable Object'te gün gün tutulur. Anahtar Cloudflare'de gizli değişken: ANTHROPIC_API_KEY.
import { ajanCagir, AJAN_ADLARI } from './ajan.js';
const ON_EK = '/api/parsel';
const PLAN_DOSYA = 'https://cbs.uskudar.bel.tr/eharitafiles/';
const KOKENLER = new Set(['https://agca.studio', 'https://www.agca.studio', 'http://127.0.0.1:8745', 'http://localhost:8745']);
const TURLER = new Set(['onay', 'kat', 'ayar', 'plan']);
const EN_COK_GOVDE = 300000, EN_COK_ISTEK = 4000000, EN_COK_KAYIT = 600, EN_COK_TOPLAM = 20000, EN_COK_OTURUM = 20, EN_COK_PDF = 30 * 1024 * 1024;
const GIRIS_PENCERE = 15 * 60 * 1000, GIRIS_EN_COK = 12, OTURUM_GUN = 400;

export async function parselIstegi(request, env) {
  const url = new URL(request.url), yol = url.pathname.slice(ON_EK.length) || '/', koken = request.headers.get('origin');
  const izinli = !!koken && (KOKENLER.has(koken) || String(env.EK_KOKEN || '').split(',').includes(koken));     // EK_KOKEN: yalnız denemede
  const cors = new Headers();
  if (izinli) {
    cors.set('Access-Control-Allow-Origin', koken);
    cors.set('Vary', 'Origin');
    cors.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    cors.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    cors.set('Access-Control-Expose-Headers', 'X-Plan-Adres, Last-Modified');
    cors.set('Access-Control-Max-Age', '600');
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: izinli ? 204 : 403, headers: cors });
  let yanit;
  try {
    if (yol === '/plan-notu' && request.method === 'GET') yanit = await planNotu(url.searchParams.get('ad'));
    else if (!env.PARSEL) yanit = hata(500, 'depo_yok', 'Depolama bağlı değil.');
    else yanit = await env.PARSEL.get(env.PARSEL.idFromName('studyo')).fetch(request);
  } catch (e) {
    yanit = hata(500, 'sunucu', 'Sunucu hatası: ' + String(e && e.message || e).slice(0, 200));
  }
  const h = new Headers(yanit.headers);
  cors.forEach((v, k) => h.set(k, v));
  h.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(yanit.body, { status: yanit.status, statusText: yanit.statusText, headers: h });
}

function json(veri, durum) {
  return new Response(JSON.stringify(veri), {
    status: durum || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
}
function hata(durum, kod, mesaj) { return json({ hata: kod, mesaj }, durum); }
function httpHata(durum, kod, mesaj) { const e = new Error(mesaj); e.durum = durum; e.kod = kod; return e; }
const simdi = () => new Date().toISOString();
const onaltilik = b => Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');
function rastgeleJeton() { let s = ''; crypto.getRandomValues(new Uint8Array(32)).forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function sha256(s) { return onaltilik(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))); }
function esit(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const anahtarMi = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

/* ---------- Plan notu ---------- */
/* Python urllib.parse.quote(s, safe=''): UTF-8, yalnız harf, rakam ve _.-~ açık kalır */
const kodla = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
/* sunucu.py adaylar(): aynı plan kayıtlarda iki yazımla geçebiliyor */
function adaylar(plan) {
  const bosluklu = plan.replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/u, '$1 $2 $3').replace(/(?<![\p{L}\p{N}_])T\.\s?T(?![\p{L}\p{N}_])\.?/gu, 'TT');
  return bosluklu !== plan ? [plan, bosluklu] : [plan];
}
async function planNotu(ad) {
  if (typeof ad !== 'string' || !ad.trim() || ad.length > 300 || /[\u0000-\u001f\u007f]/.test(ad)) return hata(400, 'ad', 'Planın adı geçersiz.');
  for (const a of adaylar(ad)) {
    const adres = PLAN_DOSYA + kodla(a + '.pdf');
    let y;
    try { y = await fetch(adres, { signal: AbortSignal.timeout(40000), cf: { cacheTtl: 21600, cacheEverything: true } }); }
    catch (e) { return hata(502, 'belediye', 'Belediyenin dosya sunucusu yanıt vermedi.'); }
    if (y.status === 404) continue;
    if (!y.ok) return hata(502, 'belediye', `Belediyenin dosya sunucusu ${y.status} döndürdü.`);
    if (Number(y.headers.get('content-length') || 0) > EN_COK_PDF) return hata(413, 'buyuk', 'Not dosyası çok büyük.');
    const veri = new Uint8Array(await y.arrayBuffer());
    if (veri.length > EN_COK_PDF) return hata(413, 'buyuk', 'Not dosyası çok büyük.');
    if (String.fromCharCode(...veri.slice(0, 5)) !== '%PDF-') continue;     // belediye, olmayan dosya için de 200 ile bir sayfa döndürüyor
    const h = { 'Content-Type': 'application/pdf', 'X-Plan-Adres': adres, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' };
    const d = y.headers.get('last-modified');
    if (d) h['Last-Modified'] = d;
    return new Response(veri, { status: 200, headers: h });
  }
  return hata(404, 'yok', 'Belediye bu planın not dosyasını yayımlamamış.');
}

/* ---------- Kayıtlar ---------- */
export class ParselStore {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql; this.hazir = false; }
  kur() {
    if (this.hazir) return;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS oturum (th TEXT PRIMARY KEY, cihaz TEXT NOT NULL, kurulus TEXT NOT NULL, son TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS deneme (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, ilk_ms INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kayit (tur TEXT NOT NULL, anahtar TEXT NOT NULL, govde TEXT, zaman INTEGER NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY (tur, anahtar))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS kayit_rev ON kayit (rev)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS harcama (gun TEXT PRIMARY KEY, dolar REAL NOT NULL, istek INTEGER NOT NULL)');
    this.hazir = true;
  }
  meta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray(); return r.length ? r[0].v : null; }
  metaYaz(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v); }
  rev() { return Number(this.meta('rev') || 0); }
  yeniRev() { const r = this.rev() + 1; this.metaYaz('rev', String(r)); return r; }
  sifreVar() { return !!this.meta('sifre_ozet'); }
  ajanDurum() {
    const gun = simdi().slice(0, 10), r = this.sql.exec('SELECT dolar, istek FROM harcama WHERE gun = ?', gun).toArray();
    return { anahtar: !!this.env.ANTHROPIC_API_KEY, gunluk: Number(this.env.AJAN_GUNLUK_DOLAR) || 5, harcanan: r.length ? Math.round(r[0].dolar * 1e4) / 1e4 : 0, istek: r.length ? r[0].istek : 0, gun };
  }
  harca(dolar) { this.sql.exec('INSERT INTO harcama (gun, dolar, istek) VALUES (?, ?, 1) ON CONFLICT(gun) DO UPDATE SET dolar = dolar + excluded.dolar, istek = istek + 1', simdi().slice(0, 10), Number(dolar) || 0); }
  async sifreYaz(anahtar) {
    const tuz = onaltilik(crypto.getRandomValues(new Uint8Array(16)));
    this.metaYaz('sifre_tuz', tuz); this.metaYaz('sifre_ozet', await sha256(tuz + ':' + anahtar)); this.metaYaz('sifre_zaman', simdi());
  }
  async sifreDogru(anahtar) { const tuz = this.meta('sifre_tuz'), ozet = this.meta('sifre_ozet'); return !!tuz && !!ozet && esit(await sha256(tuz + ':' + anahtar), ozet); }
  async yeniOturum(cihaz) {
    const jeton = rastgeleJeton(), th = await sha256(jeton), t = simdi();
    this.sql.exec('INSERT INTO oturum (th, cihaz, kurulus, son) VALUES (?, ?, ?, ?)', th, cihaz, t, t);
    for (const r of this.sql.exec('SELECT th FROM oturum ORDER BY son DESC LIMIT -1 OFFSET ?', EN_COK_OTURUM).toArray()) this.sql.exec('DELETE FROM oturum WHERE th = ?', r.th);
    return jeton;
  }
  async oturumBul(request) {
    const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('authorization') || '');
    if (!m) return null;
    const th = await sha256(m[1]), r = this.sql.exec('SELECT th, cihaz, kurulus, son FROM oturum WHERE th = ?', th).toArray();
    if (!r.length) return null;
    if (Date.now() - Date.parse(r[0].kurulus) > OTURUM_GUN * 86400000) { this.sql.exec('DELETE FROM oturum WHERE th = ?', th); return null; }
    if (Date.now() - Date.parse(r[0].son) > 60000) this.sql.exec('UPDATE oturum SET son = ? WHERE th = ?', simdi(), th);
    return r[0];
  }
  denemeSay(ip) {
    const t = Date.now(), r = this.sql.exec('SELECT n, ilk_ms FROM deneme WHERE ip = ?', ip).toArray();
    if (!r.length || t - r[0].ilk_ms > GIRIS_PENCERE) { this.sql.exec('INSERT INTO deneme (ip, n, ilk_ms) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = 1, ilk_ms = excluded.ilk_ms', ip, t); return true; }
    if (r[0].n >= GIRIS_EN_COK) return false;
    this.sql.exec('UPDATE deneme SET n = n + 1 WHERE ip = ?', ip);
    return true;
  }
  async jsonOku(request) {
    if (Number(request.headers.get('content-length') || 0) > EN_COK_ISTEK) throw httpHata(413, 'buyuk', 'İstek çok büyük.');
    const t = await request.text();
    if (t.length > EN_COK_ISTEK) throw httpHata(413, 'buyuk', 'İstek çok büyük.');
    try { const v = JSON.parse(t || '{}'); return v && typeof v === 'object' ? v : {}; } catch { throw httpHata(400, 'json', 'Geçersiz JSON.'); }
  }
  degisenler(rev) {
    return this.sql.exec('SELECT tur, anahtar, govde, zaman, rev FROM kayit WHERE rev > ? ORDER BY rev', rev).toArray()
      .map(r => ({ tur: r.tur, anahtar: r.anahtar, govde: r.govde === null ? null : JSON.parse(r.govde), zaman: r.zaman, rev: r.rev }));
  }
  /* Gelen kayıtlar: zamanı saklanandan yeniyse yazılır (govde null: silindi) */
  yaz(kayitlar) {
    const uygulanan = [], reddedilen = [];
    let toplam = Number(this.sql.exec('SELECT COUNT(*) AS n FROM kayit').toArray()[0].n);
    for (const k of kayitlar) {
      const tur = String(k && k.tur || ''), anahtar = String(k && k.anahtar || ''), zaman = Math.floor(Number(k && k.zaman));
      const ad = tur + '/' + anahtar.slice(0, 80);
      if (!TURLER.has(tur) || !anahtar || anahtar.length > 400 || !Number.isFinite(zaman) || zaman <= 0 || zaman > Date.now() + 86400000) { reddedilen.push(ad); continue; }
      const govde = k.govde === null || k.govde === undefined ? null : JSON.stringify(k.govde);
      if (govde !== null && (typeof k.govde !== 'object' || govde.length > EN_COK_GOVDE)) { reddedilen.push(ad); continue; }
      const eski = this.sql.exec('SELECT zaman FROM kayit WHERE tur = ? AND anahtar = ?', tur, anahtar).toArray();
      if (eski.length && eski[0].zaman >= zaman) { reddedilen.push(ad); continue; }
      if (!eski.length) { if (toplam >= EN_COK_TOPLAM) { reddedilen.push(ad); continue; } toplam++; }
      this.sql.exec('INSERT INTO kayit (tur, anahtar, govde, zaman, rev) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tur, anahtar) DO UPDATE SET govde = excluded.govde, zaman = excluded.zaman, rev = excluded.rev',
        tur, anahtar, govde, zaman, this.yeniRev());
      uygulanan.push(ad);
    }
    return { uygulanan, reddedilen };
  }

  async fetch(request) {
    try { this.kur(); return await this.yol(request); }
    catch (e) {
      if (e && e.durum) return hata(e.durum, e.kod || 'hata', e.message);
      return hata(500, 'sunucu', 'Sunucu hatası: ' + String(e && e.message || e).slice(0, 200));
    }
  }
  async yol(request) {
    const url = new URL(request.url), yol = url.pathname.slice(ON_EK.length) || '/', yontem = request.method.toUpperCase();
    const ip = request.headers.get('cf-connecting-ip') || 'yerel';
    if (yol === '/durum' && yontem === 'GET') return json({ tamam: true, sifreVar: this.sifreVar(), rev: this.rev(), zaman: simdi() });
    if (yol === '/giris' && yontem === 'POST') {
      if (!this.denemeSay(ip)) return hata(429, 'cok', 'Çok fazla deneme; 15 dakika sonra yeniden dene.');
      const b = await this.jsonOku(request);
      if (!anahtarMi(b.anahtar)) return hata(400, 'anahtar', 'Geçersiz anahtar.');
      let ilk = false;
      if (!this.sifreVar()) { await this.sifreYaz(b.anahtar); ilk = true; }
      else if (!(await this.sifreDogru(b.anahtar))) return hata(401, 'sifre', 'Şifre yanlış.');
      this.sql.exec('DELETE FROM deneme WHERE ip = ?', ip);
      const jeton = await this.yeniOturum(String(b.cihaz || 'cihaz').slice(0, 60));
      return json({ jeton, ilk, rev: this.rev(), zaman: simdi() });
    }
    const o = await this.oturumBul(request);
    if (!o) return hata(401, 'giris', 'Giriş gerekli.');
    if (yol === '/cikis' && yontem === 'POST') { this.sql.exec('DELETE FROM oturum WHERE th = ?', o.th); return json({ tamam: true }); }
    if (yol === '/sifre' && yontem === 'POST') {
      const b = await this.jsonOku(request);
      if (!anahtarMi(b.eski) || !anahtarMi(b.yeni)) return hata(400, 'anahtar', 'Geçersiz anahtar.');
      if (!(await this.sifreDogru(b.eski))) return hata(401, 'sifre', 'Şimdiki şifre yanlış.');
      await this.sifreYaz(b.yeni);
      this.sql.exec('DELETE FROM oturum');
      return json({ jeton: await this.yeniOturum(o.cihaz), zaman: simdi() });
    }
    if (yol === '/ajan' && yontem === 'GET') return json(this.ajanDurum());
    if (yol === '/ajan' && yontem === 'POST') {
      const b = await this.jsonOku(request), d = this.ajanDurum();
      if (!AJAN_ADLARI.includes(b.ajan)) return hata(400, 'ajan', 'Böyle bir ajan yok.');
      if (d.harcanan >= d.gunluk) return hata(429, 'butce', `Bugünkü ajan bütçesi (${d.gunluk} $) doldu; yarın yeniden dene ya da AJAN_GUNLUK_DOLAR'ı artır.`);
      try {
        const r = await ajanCagir(this.env, b.ajan, b.girdi);
        this.harca(r.kullanim.dolar);
        return json({ ...r, durum: this.ajanDurum() });
      } catch (e) { if (e && e.kullanim) this.harca(e.kullanim.dolar); throw e; }
    }
    if (yol === '/kayit' && yontem === 'GET') {
      const rev = Math.max(0, Number(url.searchParams.get('rev')) || 0);
      return json({ rev: this.rev(), kayitlar: this.degisenler(rev), zaman: simdi() });
    }
    if (yol === '/kayit' && yontem === 'POST') {
      const b = await this.jsonOku(request), rev = Math.max(0, Number(b.rev) || 0);
      const r = this.yaz(Array.isArray(b.kayitlar) ? b.kayitlar.slice(0, EN_COK_KAYIT) : []);
      return json({ rev: this.rev(), kayitlar: this.degisenler(rev), ...r, zaman: simdi() });
    }
    return hata(404, 'yok', 'Böyle bir uç yok.');
  }
}
