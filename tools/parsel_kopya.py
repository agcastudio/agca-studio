# Parsel şemasının site kopyası (karar 2026-12-18): ../../deneme/parsel/index.html -> static/parsel/index.html
# Kaynak sitenin dışında geliştirilir; buradaki kopya elle düzenlenmez, bu betikle yeniden üretilir.
# Sitede yerel sunucu (sunucu.py) yok: çizim yalnız DXF olarak tarayıcıda okunur, plan notu metni gelmez; sayfa arama motorlarına kapalıdır.
# Her değişiklik kaynakta tam bir kez bulunmalı; bulunmazsa hiçbir şey yazılmaz.
# Kullanım: python tools/parsel_kopya.py          (yalnız dener)
#           python tools/parsel_kopya.py --yaz    (static/parsel/index.html'i yazar; sonra commit ve push)
import hashlib, io, os, sys

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KAYNAK = os.path.normpath(os.path.join(KOK, '..', '..', 'deneme', 'parsel', 'index.html'))
HEDEF = os.path.join(KOK, 'static', 'parsel', 'index.html')

DEGISIM = [
    ('<meta name="viewport" content="width=device-width, initial-scale=1">\n',
     '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex, nofollow, noimageindex, noarchive">\n'),
    # Sitede yerel sunucu yok: DXF tarayıcıda okunur (sonucu sunucudakiyle aynı), DWG ve PDF okunmaz, plan notu metni gelmez; sayfa yazılarını buna göre kendisi değiştirir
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
    if '--yaz' not in sys.argv:
        print(f'denendi, yazılmadı: {len(DEGISIM)} değişiklik uygun, {len(veri)} bayt')
        return
    os.makedirs(os.path.dirname(HEDEF), exist_ok=True)
    with open(HEDEF, 'wb') as f:
        f.write(veri)
    print(f'yazıldı: static/parsel/index.html, {len(veri)} bayt, sha256 {hashlib.sha256(veri).hexdigest()[:12]}')


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    main()
