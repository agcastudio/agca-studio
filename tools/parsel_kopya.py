# Parsel şemasının site kopyası (karar 2026-12-18): ../../deneme/parsel/index.html -> static/parsel/index.html,
# ../../deneme/parsel/pdfjs/ -> static/parsel/pdfjs/ (Mozilla pdf.js, Apache-2.0) ve ../../deneme/parsel/dwg/ -> static/parsel/dwg/ (LibreDWG'nin
# WebAssembly derlemesi, GPL-3.0, lisans metni ve KAYNAK.md ile); özetleri aşağıda sabit, tutmazsa hiçbir şey yazılmaz.
# Kaynak sitenin dışında geliştirilir; buradaki kopya elle düzenlenmez, bu betikle yeniden üretilir.
# Sitede yerel sunucu (sunucu.py) yok: çizim (DWG, DXF, PDF) tarayıcıda okunur; plan notu PDF'i sitenin Worker'ından (/api/parsel/plan-notu)
# gelir, metni tarayıcıda okunur; kayıtlar giriş yapılınca /api/parsel'deki veri tabanında (worker/parsel.js). Sayfa arama motorlarına kapalıdır;
# paylaşılan linkin önizlemesinde (Open Graph) başlık "Parsel şeması · agca·studio" ve sitenin varsayılan görseli (logo) çıkar.
# Her değişiklik kaynakta tam bir kez bulunmalı; bulunmazsa hiçbir şey yazılmaz.
# Kullanım: python tools/parsel_kopya.py          (yalnız dener)
#           python tools/parsel_kopya.py --yaz    (static/parsel/ altını yazar; sonra commit ve push)
import hashlib, io, os, sys

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KAYNAK = os.path.normpath(os.path.join(KOK, '..', '..', 'deneme', 'parsel', 'index.html'))
HEDEF = os.path.join(KOK, 'static', 'parsel', 'index.html')
PDFJS = {                                    # pdfjs-dist 6.5.438 (npm), build/ ve LICENSE; sayfa PDF'i bunlarla okur
    'pdf.min.mjs': '3a88402882cfa3e7e72c2c9b5149f52f0f88baf1c5b62aa11a41abdbc2072440',
    'pdf.worker.min.mjs': '1e64c8240e54735ec5913b37acd5134747799cb8c6bb3777c70adbc01232d2aa',
    'LICENSE': '0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594',
}
DWG = {                                      # npm @mlightcad/libredwg-web 0.9.15, wasm/ (değiştirilmeden), GPL-3.0 metni ve kaynak notu; sayfa DWG'yi bunlarla çevirir
    'libredwg-web.js': 'd8149b65fd46a9d453323efe4c8df31423f0cbfe0aa34c80518d369213396545',
    'libredwg-web.wasm': 'fb3e5f85df09ee219137413eef0bc2be27b68b32718fbd7cc02422eb0f635577',
    'LICENSE': '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986',
    'KAYNAK.md': 'b57ae676c638ec2b9f3f55f1719823352d839cb693eb052ecc06514dd6d86c4f',
}

DEGISIM = [
    # Arama motorlarına kapalı; paylaşılan linkin önizlemesi (Open Graph) sitenin öbür sayfaları gibi: başlık "… · agca·studio", sitenin varsayılan görseli
    ('<meta name="viewport" content="width=device-width, initial-scale=1">\n',
     '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex, nofollow, noimageindex, noarchive">\n'
     '<meta property="og:type" content="website">\n'
     '<meta property="og:site_name" content="agca·studio">\n'
     '<meta property="og:locale" content="tr_TR">\n'
     '<meta property="og:title" content="Parsel şeması · agca·studio">\n'
     '<meta property="og:description" content="Ada ve parselden ya da çizimden parsel şeması, oturum, kütle ve kat planı.">\n'
     '<meta property="og:url" content="https://agca.studio/parsel/">\n'
     '<meta property="og:image" content="https://agca.studio/img/og-default.jpg">\n'
     '<meta property="og:image:width" content="1200">\n'
     '<meta property="og:image:height" content="630">\n'
     '<meta property="og:image:alt" content="agca·studio">\n'
     '<meta name="twitter:card" content="summary_large_image">\n'),
    # og:title kaynağın başlığıyla aynı kalsın: başlık değişirse betik durur, yukarısı da güncellenmeli
    ('<title>Parsel şeması · agca·studio</title>\n', '<title>Parsel şeması · agca·studio</title>\n'),
    # Sitede yerel sunucu yok: DWG (dwg/ ile), DXF, PDF ve plan notu tarayıcıda okunur (sonucu sunucudakiyle aynı); sayfa yazılarını buna göre kendisi değiştirir
    ("  const YEREL_SUNUCU = location.protocol !== 'file:';", "  const YEREL_SUNUCU = false;"),
]


def main():
    t = io.open(KAYNAK, encoding='utf-8').read()
    for a, b in DEGISIM:
        k = t.count(a)
        if k != 1:
            sys.exit(f'BULUNAMADI ({k} kez): {a[:90]!r}')
        t = t.replace(a, b)
    if 'sunucu.py' in t.split('<script>', 1)[0]:
        sys.exit('sayfanın görünen kısmında hâlâ sunucu.py geçiyor')
    veri = t.encode('utf-8')
    kitaplik = {}
    for klasor, liste in (('pdfjs', PDFJS), ('dwg', DWG)):
        for ad, ozet in liste.items():
            with open(os.path.join(os.path.dirname(KAYNAK), klasor, ad), 'rb') as f:
                kitaplik[(klasor, ad)] = f.read()
            if hashlib.sha256(kitaplik[(klasor, ad)]).hexdigest() != ozet:
                sys.exit(f'{klasor}/{ad} beklenen dosya değil (sha256 tutmuyor)')
    if '--yaz' not in sys.argv:
        print(f'denendi, yazılmadı: {len(DEGISIM)} değişiklik uygun, {len(veri)} bayt; pdfjs ve dwg {len(kitaplik)} dosya, özetler tuttu')
        return
    for klasor in ('pdfjs', 'dwg'):
        os.makedirs(os.path.join(os.path.dirname(HEDEF), klasor), exist_ok=True)
    with open(HEDEF, 'wb') as f:
        f.write(veri)
    for (klasor, ad), bayt in kitaplik.items():
        with open(os.path.join(os.path.dirname(HEDEF), klasor, ad), 'wb') as f:
            f.write(bayt)
    print(f'yazıldı: static/parsel/index.html, {len(veri)} bayt, sha256 {hashlib.sha256(veri).hexdigest()[:12]}; static/parsel/pdfjs/ ve dwg/ {len(kitaplik)} dosya')


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    main()
