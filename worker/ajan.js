// agca.studio Worker: /api/parsel/ajan — parsel şemasının kat planı aşamasındaki üç ajanı (Claude). Kaynağı depo dışında (deneme/parsel/); bu dosya burada yazılır.
// Geometriyi sayfadaki hesap kurar; ajan yargı gereken yerde karar verir (seçenekler, yerleşim, diziliş, taşıyıcı ölçüleri) ve gerekçesini yazar, sayfa
// kararı hesaba uygular. Ajanlar: hisse (arsa payına göre daire programı), leke (çekirdek yeri ve dairelerin dizilişi), tasiyici (betonarme aks, kolon, perde).
// Claude API'si Worker'dan doğrudan HTTP ile çağrılır: Worker'ın paket düzeni yok (package.json yok, Cloudflare derlemesi paket kurmuyor), anahtar
// tarayıcıya inmez. Anahtar Cloudflare'de gizli değişken olarak durur (ANTHROPIC_API_KEY); denemede ANTHROPIC_URL sahte bir uca yönlendirir.
const API = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';
const FIYAT = { girdi: 4, yazma: 5, okuma: 0.2, cikti: 20 };                 // dolar / milyon token (Claude Opus 5.5)

const dizi = oge => ({ type: 'array', items: oge });
const nesne = (props) => ({ type: 'object', additionalProperties: false, properties: props, required: Object.keys(props) });
const S = { type: 'string' }, N = { type: 'number' }, I = { type: 'integer' };

const AJANLAR = {
  hisse: {
    sistem: `Sen İstanbul'da kentsel dönüşüm ve kat karşılığı projelerinde çalışan deneyimli bir mimarsın. Görevin, onaylanmış bir kütleye maliklerin arsa paylarına göre daire programı kurmak için karar vermek. Alanları kod hesaplar; sen seçenekleri ve yerleşimi belirlersin, kod kararını uygulayıp alanları yeniden hesaplar.

Girdi (JSON): parsel; katlar (ad, brüt alan m², kattaki ortak alan m²: çekirdek, hol, koridor); hisse (eski daire no, pay, payda); belge (kod hisse tablosunu okuyamadıysa yüklenen belgenin ya da yapıştırılan metnin kendisi; o zaman hisse boştur, kodun çözümü yoktur); seçenekler (müteahhit payı 0–1, hedef biçimi, katsayı, katta en çok daire); talep (malik ve mimarın serbest notları); kodun şimdiki çözümü (hangi daire hangi katta, hedef ve planda alan, uyarılar).

Kararların:
- tablo: belge doluysa ondan her bağımsız bölüm (daire, dükkân) için bir satır: no (yalnız numarası, belgedeki gibi) ve pay (bölümün arsa payı, "67/1533" biçiminde; belgede yüzde ya da ondalıksa öyle). Aynı bölümün birden çok maliki varsa bölümü bir kez yaz; malikin bölümdeki hissesi (1/2 gibi) arsa payı değildir. Belgede arsa payı yoksa boş dizi, eksiği sorular'a yaz. Belge boşsa boş dizi.
- hedef: "oran" (malikler satılabilir alanın müteahhit payı dışındaki kısmını paylarıyla paylaşır) ya da "m2" (pay eski m² sayılır, katsayi ile çarpılır). Talep ya da tablo eski m²'yi açıkça işaret etmiyorsa "oran".
- katsayi: m2 biçiminde pay başına m²; oran biçiminde 1.
- muteahhit: talepte yazıyorsa o, yoksa girdideki değer.
- enCok: kat alanına ve daire büyüklüklerine göre katta en çok daire (genellikle 2–4).
- yerlesim: yalnız talepte açıkça istenen kat yerleşimleri (malik: eski daire no, kat: kat adı girdideki gibi). İstenmemişse boş dizi; kod büyükten küçüğe dengeler.
- varsayimlar: aldığın her varsayım, kısa cümleler. sorular: mimara sorulması gereken eksik bilgiler.
- gerekce: 3–5 cümle.
Türkçe yaz. Bilgi uydurma; yönetmelik maddesi anacaksan yalnız emin olduğunu yaz.`,
    sema: nesne({ tablo: dizi(nesne({ no: S, pay: S })), hedef: { type: 'string', enum: ['oran', 'm2'] }, katsayi: N, muteahhit: N, enCok: I, yerlesim: dizi(nesne({ malik: S, kat: S })), varsayimlar: dizi(S), sorular: dizi(S), gerekce: S }),
  },
  leke: {
    sistem: `Sen konut projelerinde kat şeması kuran deneyimli bir mimarsın. Görevin, bir apartmanın leke kat planı için çekirdeğin yerine ve dairelerin dizilişine karar vermek. Geometriyi kod çizer: çekirdek (merdiven, asansör, kat holü) tüm katlarda aynı yerdedir; daireler ön sırada (yol tarafı) ve arka sırada, soldan sağa senin verdiğin sırayla, hisseden gelen hedef alanlarına göre kesilir. Dairelerin iç çözümü sonraki aşamadadır.

Girdi (JSON): tipik kat (yol cephesi boyunca uzunluk, derinlik, alan); katlar ve dairelerin hedef alanları; kodun şimdiki çözümü (çekirdeğin yeri 0–1 göreli konum olarak, her katta ön ve arka sıradaki daireler, alanlar, uyarılar); talep.

Kararların:
- cekirdek.konum: yol cephesi boyunca "sol", "orta", "sag" ya da "otomatik" (kod, daire sınırlarının buluştuğu yere koyar; çoğu zaman en iyisidir).
- cekirdek.derinlik: "on" (yola yakın), "orta", "arka" ya da "otomatik".
- dizilis: her kat için on ve arka dizileri (daire numaraları, soldan sağa). Büyük daireler köşelere, iki cepheye; ön sıra yol cephesini alır. Her daire tam bir kez yer alsın. Kodun dizilişi uygunsa aynen ver.
- giris: bina girişinin yaklaşık yeri (bir cümle).
- notlar: kısa notlar; gerekce: 3–5 cümle.
Türkçe yaz; bilgi uydurma.`,
    sema: nesne({ cekirdek: nesne({ konum: { type: 'string', enum: ['otomatik', 'sol', 'orta', 'sag'] }, derinlik: { type: 'string', enum: ['otomatik', 'on', 'orta', 'arka'] } }), dizilis: dizi(nesne({ kat: S, on: dizi(S), arka: dizi(S) })), giris: S, notlar: dizi(S), gerekce: S }),
  },
  tasiyici: {
    sistem: `Sen TBDY 2018 ve TS 500'e göre konut binalarının taşıyıcı sistemini ön tasarlayan deneyimli bir inşaat mühendisisin (betonarme). Görevin yaklaşık aks, kolon ve perde yerleşimi için karar vermek; konumları kod hesaplar ve kararını uygular.

Girdi (JSON): oturumun (zemin tabanının) ölçüleri; çekirdeğin ölçüsü ve yeri; kat adedi, kat yüksekliği; kodun şimdiki önerisi (iki yönde aks aralıkları, kolon ve perde sayısı, iki yönde perde alanının kat alanına oranı, uyarılar); seçenekler.

Kararların:
- aciklik: hedef aks aralığı (m); konutta 5–6,5, mimar 6 civarı istiyor.
- enCok: en büyük açıklık (m); 7'yi geçme.
- kolon: b ve h (m). TBDY: en küçük boyut 0,30 m, brüt alan en az 0,075 m²; kat adedi arttıkça büyüt.
- perdeKalinlik: en az 0,20 m; 0,25–0,30 yaygın. perdeUzunluk: çevre perdesinin uzunluğu (m), uzunluk/kalınlık en az 6. perdeSayisi: her yönde çevre perdesi (burulmayı sınırlamak için iki uçta; genellikle 2).
- Çekirdeğin (merdiven, asansör kuyusu) duvarları perdedir. Perde oranı her yönde kat alanının en az binde 2,5'i (ön tasarım için alt sınır; deprem tehlikesine göre artar).
- notlar: kısa uygulama notları; riskler: kısa kolon, yumuşak kat, burulma düzensizliği, odayı bölen kolon gibi plana etkisi olanlar; gerekce: 3–5 cümle.
Bu bir ön tasarımdır, statik projenin yerine geçmez. Türkçe yaz; bilgi uydurma.`,
    sema: nesne({ aciklik: N, enCok: N, kolon: nesne({ b: N, h: N }), perdeKalinlik: N, perdeUzunluk: N, perdeSayisi: I, notlar: dizi(S), riskler: dizi(S), gerekce: S }),
  },
};

function hataYap(durum, kod, mesaj) { const e = new Error(mesaj); e.durum = durum; e.kod = kod; return e; }

/* Fiyat (dolar / milyon token): Claude Opus 5.5; yedek model başka olabilir, bilinmeyen modele yüksek fiyat (bütçe tarafında kalsın diye) */
const FIYATLAR = { [MODEL]: FIYAT }, OBUR = { girdi: 5, yazma: 6.25, okuma: 0.5, cikti: 25 };
const dolarHesap = (u, model) => { const f = FIYATLAR[model] || OBUR; return ((u.input_tokens || 0) * f.girdi + (u.cache_creation_input_tokens || 0) * f.yazma + (u.cache_read_input_tokens || 0) * f.okuma + (u.output_tokens || 0) * f.cikti) / 1e6; };
/* Kullanım: yedek modele geçildiyse usage.iterations her denemeyi ayrı verir (asıl kaynak); yoksa tek deneme */
function kullanimHesap(u, model) {
  const it = Array.isArray(u.iterations) && u.iterations.length ? u.iterations : [{ ...u, model }];
  const top = k => it.reduce((t, x) => t + (Number(x[k]) || 0), 0);
  return { girdi: top('input_tokens'), cikti: top('output_tokens'), yazma: top('cache_creation_input_tokens'), okuma: top('cache_read_input_tokens'),
    dolar: it.reduce((t, x) => t + dolarHesap(x, x.model || (x.type === 'fallback_message' ? null : MODEL)), 0), yedek: it.some(x => x.type === 'fallback_message') };
}

/* Akış (SSE): yanıt akışla istenir; ilk bayt hemen gelir, düşünme uzasa da bağlantı zaman aşımına düşmez. Yedek modele geçiş aynı akışta olur: kesilen
   denemenin metni, 'fallback' bloğu, yedek modelin devamı. Sonuç: {model, bloklar, durdu (stop_reason), usage, hata} */
async function akisOku(r) {
  const okuyucu = r.body.getReader(), coz = new TextDecoder(), bloklar = [];
  let tampon = '', model = null, durdu = null, usage = {}, hata = null;
  const isle = olay => {
    const veri = olay.split('\n').filter(s => s.startsWith('data:')).map(s => s.slice(5).replace(/^ /, '')).join('\n');
    if (!veri) return;
    let o;
    try { o = JSON.parse(veri); } catch { return; }
    if (o.type === 'message_start' && o.message) { model = o.message.model || model; usage = { ...usage, ...(o.message.usage || {}) }; }
    else if (o.type === 'content_block_start' && o.content_block) bloklar[o.index] = { ...o.content_block, text: o.content_block.text || '' };
    else if (o.type === 'content_block_delta' && o.delta && o.delta.type === 'text_delta' && bloklar[o.index]) bloklar[o.index].text += o.delta.text;
    else if (o.type === 'message_delta') { if (o.delta && o.delta.stop_reason) durdu = o.delta.stop_reason; usage = { ...usage, ...(o.usage || {}) }; }
    else if (o.type === 'error') hata = o.error || { type: 'error' };
  };
  for (;;) {
    const { value, done } = await okuyucu.read();
    if (done) break;
    tampon += coz.decode(value, { stream: true }).replace(/\r/g, '');
    for (let i; (i = tampon.indexOf('\n\n')) >= 0; tampon = tampon.slice(i + 2)) isle(tampon.slice(0, i));
  }
  if (tampon.trim()) isle(tampon);
  return { model, bloklar: bloklar.filter(Boolean), durdu, usage, hata };
}

/* Yanıttaki JSON: metin blokları sırayla birleşir (yedek model kesilen metnin devamını yazar); olmazsa son 'fallback' bloğundan sonrası, sonra tek tek */
function jsonCikar(bloklar) {
  const metin = b => b.filter(x => x.type === 'text').map(x => x.text), son = bloklar.map(x => x.type).lastIndexOf('fallback');
  for (const m of [metin(bloklar).join(''), metin(bloklar.slice(son + 1)).join(''), ...metin(bloklar).reverse()]) {
    try { const o = JSON.parse(m); if (o && typeof o === 'object') return o; } catch { /* sıradaki */ }
  }
  return null;
}

/* Claude'a sorar. Sonuç: {cikti (şemaya uyan nesne), kullanim: {girdi, cikti, yazma, okuma, dolar, yedek}, model} */
export async function ajanCagir(env, ad, girdi) {
  const a = AJANLAR[ad];
  if (!a) throw hataYap(400, 'ajan', 'Böyle bir ajan yok.');
  if (!env.ANTHROPIC_API_KEY) throw hataYap(503, 'anahtar_yok', 'Sitede ajan için API anahtarı tanımlanmamış (Cloudflare: ANTHROPIC_API_KEY).');
  const govde = JSON.stringify(girdi ?? {});
  if (govde.length > 200000) throw hataYap(413, 'buyuk', 'Ajan girdisi çok büyük.');
  let r, s;
  try {
    r = await fetch(env.ANTHROPIC_URL || API, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
      body: JSON.stringify({
        model: MODEL, max_tokens: 16000, stream: true, thinking: { type: 'adaptive' },
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: a.sema } },
        fallbacks: 'default',                                               // güvenlik sınıflandırıcısı reddederse aynı istek yedek modelle sürer
        system: a.sistem,
        messages: [{ role: 'user', content: govde }],
      }),
      signal: AbortSignal.timeout(300000),
    });
    if (r.ok) s = await akisOku(r);
  } catch (e) {
    throw hataYap(504, 'ulasilamadi', 'Claude API\'ye ulaşılamadı ya da yanıt yarıda kaldı: ' + String(e && e.message || e).slice(0, 120));
  }
  if (!r.ok) {
    let j = null;
    try { j = await r.json(); } catch { /* JSON değil */ }
    const tur = j && j.error && j.error.type, metin = j && j.error && j.error.message;
    const kod = r.status === 401 ? 'anahtar_gecersiz' : r.status === 429 ? 'sinir' : r.status === 529 ? 'yogun' : r.status === 400 ? 'istek' : 'api';
    throw hataYap(r.status === 401 ? 503 : r.status === 429 || r.status === 529 ? 503 : 502, kod, `Claude API ${r.status}${tur ? ' ' + tur : ''}${metin ? ': ' + String(metin).slice(0, 200) : ''}`);
  }
  const kullanim = kullanimHesap(s.usage, s.model || MODEL);
  if (s.hata) {
    const yogun = s.hata.type === 'overloaded_error' || s.hata.type === 'rate_limit_error';
    throw Object.assign(hataYap(yogun ? 503 : 502, yogun ? 'yogun' : 'api', `Claude API akışında hata${s.hata.type ? ' ' + s.hata.type : ''}${s.hata.message ? ': ' + String(s.hata.message).slice(0, 200) : ''}`), { kullanim });
  }
  if (s.durdu === 'refusal') throw Object.assign(hataYap(422, 'reddetti', 'Ajan bu isteği yanıtlamadı.'), { kullanim });
  if (s.durdu === 'max_tokens') throw Object.assign(hataYap(502, 'kesildi', 'Ajanın yanıtı yarıda kesildi.'), { kullanim });
  if (!s.durdu) throw Object.assign(hataYap(502, 'yarim', 'Ajanın yanıtı tamamlanmadı.'), { kullanim });
  const cikti = jsonCikar(s.bloklar);
  if (!cikti) throw Object.assign(hataYap(502, 'bicim', 'Ajanın yanıtı okunamadı.'), { kullanim });
  const gecis = s.bloklar.filter(b => b.type === 'fallback').pop();          // yanıtı yazan model: son geçişin hedefi, yoksa akışın modeli
  return { cikti, kullanim, model: (gecis && gecis.to && gecis.to.model) || s.model || MODEL };
}

export const AJAN_ADLARI = Object.keys(AJANLAR);
