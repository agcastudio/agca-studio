# dwg/ — tarayıcıda DWG okuyucu (LibreDWG, WebAssembly)

Parsel şeması sitede DWG'yi bu klasördeki kitaplıkla tarayıcıda DXF'e çevirir; çıkan DXF sayfanın kendi DXF okuyucusuna gider.
Çizim bilgisayardan çıkmaz. Kitaplık yalnız DWG açılınca yüklenir. Stüdyodaki yerel kopya DWG'yi bunun yerine AutoCAD'le çevirir.

| Dosya | Ne | sha256 |
|---|---|---|
| `libredwg-web.js` | Emscripten yükleyicisi (ES modülü, 110 KB) | `d8149b65fd46a9d453323efe4c8df31423f0cbfe0aa34c80518d369213396545` |
| `libredwg-web.wasm` | LibreDWG'nin WebAssembly derlemesi (7,9 MB) | `fb3e5f85df09ee219137413eef0bc2be27b68b32718fbd7cc02422eb0f635577` |
| `LICENSE` | GNU General Public License, sürüm 3 (gnu.org'dan) | `3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986` |

## Kaynak

- Paket: npm `@mlightcad/libredwg-web` 0.9.15 (yazarı MLight Lee), dosyalar paketin `wasm/` klasöründen değiştirilmeden alındı.
  Paketin sha256 özeti: `c553fde618adc6bd030cc2d951c403e6a2602d60a48f08f39b3fe7bfa744903b` (mlightcad-libredwg-web-0.9.15.tgz).
- Bu derlemenin kaynak kodu: https://github.com/mlightcad/libredwg-web (sürüm 0.9.15)
- LibreDWG (GNU projesi): https://www.gnu.org/software/libredwg/ — kaynak: https://github.com/LibreDWG/libredwg

## Lisans

LibreDWG ve bu derleme GNU GPL sürüm 3 ile dağıtılır (metni `LICENSE`). Kaynak kodu yukarıdaki bağlantılardadır.
Bu klasördeki dosyalar değiştirilmemiştir.
