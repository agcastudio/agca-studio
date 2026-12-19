# Parsel şemasının site kopyası (karar 2026-12-18): ../../deneme/parsel/index.html -> static/parsel/index.html,
# ../../deneme/parsel/pdfjs/ -> static/parsel/pdfjs/ (Mozilla pdf.js, Apache-2.0; özetleri aşağıda sabit, tutmazsa hiçbir şey yazılmaz).
# Kaynak sitenin dışında geliştirilir; buradaki kopya elle düzenlenmez, bu betikle yeniden üretilir.
# Sitede yerel sunucu (sunucu.py) yok: çizim DXF ve PDF olarak tarayıcıda okunur (DWG okunmaz); plan notu PDF'i sitenin Worker'ından (/api/parsel/plan-notu)
# gelir, metni tarayıcıda okunur; kayıtlar giriş yapılınca /api/parsel'deki veri tabanında (worker/parsel.js). Sayfa arama motorlarına kapalıdır.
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

DEGISIM = [
    ('<meta name="viewport" content="width=device-width, initial-scale=1">\n',
     '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex, nofollow, noimageindex, noarchive">\n'),
    # Sitede yerel sunucu yok: DXF, PDF ve plan notu tarayıcıda okunur (sonucu sunucudakiyle aynı), DWG okunmaz; sayfa yazılarını buna göre kendisi değiştirir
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
    for ad, ozet in PDFJS.items():
        with open(os.path.join(os.path.dirname(KAYNAK), 'pdfjs', ad), 'rb') as f:
            kitaplik[ad] = f.read()
        if hashlib.sha256(kitaplik[ad]).hexdigest() != ozet:
            sys.exit(f'pdfjs/{ad} beklenen dosya değil (sha256 tutmuyor)')
    if '--yaz' not in sys.argv:
        print(f'denendi, yazılmadı: {len(DEGISIM)} değişiklik uygun, {len(veri)} bayt; pdfjs {len(kitaplik)} dosya, özetler tuttu')
        return
    os.makedirs(os.path.join(os.path.dirname(HEDEF), 'pdfjs'), exist_ok=True)
    with open(HEDEF, 'wb') as f:
        f.write(veri)
    for ad, bayt in kitaplik.items():
        with open(os.path.join(os.path.dirname(HEDEF), 'pdfjs', ad), 'wb') as f:
            f.write(bayt)
    print(f'yazıldı: static/parsel/index.html, {len(veri)} bayt, sha256 {hashlib.sha256(veri).hexdigest()[:12]}; static/parsel/pdfjs/ {len(kitaplik)} dosya')


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    main()
