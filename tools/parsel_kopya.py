# Parsel şemasının site kopyası (karar 2026-12-18): ../../deneme/parsel/index.html -> static/parsel/index.html
# Kaynak sitenin dışında geliştirilir; buradaki kopya elle düzenlenmez, bu betikle yeniden üretilir.
# Sitede yerel sunucu (sunucu.py) yok: çizimden sınır okuma ve plan notu metni kapanır, sayfa arama motorlarına kapalıdır.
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
    ('<button type="button" class="d" id="cizimAc" title="DWG, DXF ya da PDF; sayfanın üstüne de bırakabilirsin">Çizim aç</button>',
     '<button type="button" class="d" id="cizimAc" hidden>Çizim aç</button>'),
    (' Ya da çizimini aç (DWG, DXF, PDF): sınır çizimden alınır, çevresi belediyeden gelir.</p>', '</p>'),
    ("body.birak::after { content: 'Çizimi bırak: DWG, DXF ya da PDF';", "body.birak::after { content: 'Çizim bu adreste okunmuyor';"),
    ("    if (location.protocol === 'file:') return durum('Çizim okumak için ekranı sunucu.py ile aç.', true);",
     "    return durum('Çizim (DWG, DXF, PDF) bu adreste okunmuyor; yalnız stüdyodaki yerel kopyada çalışır.', true);"),
    ("    if (location.protocol !== 'file:') {\n      try {\n        const r = await fetch('plan-notu?plan='",
     "    if (false) {\n      try {\n        const r = await fetch('plan-notu?plan='"),
    ("'Not metnini burada okumak için ekranı sunucu.py ile aç. Belgenin kendisi: '", "'Not metni bu sayfada okunmuyor. Belgenin kendisi: '"),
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
