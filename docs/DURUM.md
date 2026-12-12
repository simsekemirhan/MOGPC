# MOG — Özellik Durum Raporu

Bu rapor **dürüst** tutulmuştur: yalnızca bu geliştirme ortamında (Linux, Windows yok) fiilen çalıştırılıp doğrulananlar
"Doğrulandı" sayılır. Windows'a özgü her şey **yazıldı fakat gerçek Windows'ta test edilmedi**; tamamlanmış gösterilmemelidir.

Durum etiketleri
- ✅ **Doğrulandı** – tarayıcı önizlemesinde çalıştırıldı / derleme ve tip denetimi geçti
- 🟡 **Yazıldı, Windows'ta doğrulanmadı** – kod mevcut, gerçek Windows 10/11 üzerinde denenmedi
- ⛔ **Windows'un izin vermediği** – API yok; nedeni kullanıcıya gösterilir ve ilgili Windows ayarı açılır

## Yapı

| Katman | Dosya |
|---|---|
| Arayüz (React + TS + Vite + Tailwind) | `src/**` → `dist/index.html` (tek dosya) |
| Electron ana süreç, pencereler, IPC | `electron/main.cjs`, `electron/preload.cjs` |
| Uygulama/oyun/sistem keşfi | `electron/system.cjs` |
| Yerel Windows yardımcısı (C#) | `native/MogHelper.cs` → `MogHelper.exe` |
| Paketleme | `electron-builder.yml`, `build/installer.nsh`, `scripts/build-helper.cmd` |
| CI / Release | `.github/workflows/release.yml` |

Çalıştırma (Windows): `npm install` → `npm run build` → `npx electron electron/main.cjs`
(güvenli mod: `npx electron electron/main.cjs --safe-mode`).
Setup.exe: `scripts\build-helper.cmd` ardından `npx electron-builder --config electron-builder.yml --win --x64`.
Not: `package.json` değiştirilmediği için `main` alanı `electron-builder.yml > extraMetadata` ile verilir.

## 1–2. Tasarım ve Windows entegrasyonu
| Özellik | Durum |
|---|---|
| Masaüstü / Uygulamalar / Yapay Zekâ ekranları referans görsellere göre (renk, yerleşim, tipografi, boşluk) | ✅ 1672×941'de ekran görüntüsüyle karşılaştırıldı |
| Duvar kâğıdı, tema, vurgu rengi, şeffaflık, bulanıklık, köşe, simge boyutu, ölçek ayarları | ✅ |
| 1080p/2K/4K/ultrawide ölçekleme (`min(w/1672,h/941)` kök font ölçeği) | ✅ mantık; gerçek 4K/ultrawide ekranlarda 🟡 |
| Masaüstü penceresinin WorkerW'ye bağlanıp diğer uygulamaların arkasında kalması | 🟡 |
| Explorer'ı kapatmadan simgeleri + görev çubuğunu gizleme (yalnızca arayüz yüklendikten sonra) ve geri getirme | 🟡 |
| Üç katmanlı bağımsız pencere (masaüstü, üst çubuk, alt çubuk) her monitör için | 🟡 |
| Windows ile başlatma (`setLoginItemSettings`), tek tuşla klasik masaüstü | 🟡 |
| Win+D, Başlat, standart kısayollar bozulmaz (kanca yalnızca Alt+Tab'ı yakalar) | 🟡 |

## 3. Çubuklar ve sistem kontrolleri
| Özellik | Durum |
|---|---|
| Üst çubuk, ortalanmış alt görev çubuğu, otomatik gizleme (kenara gelince açılır) | ✅ önizleme; çok monitörde 🟡 |
| Başlat, Masaüstüne Dön, sabit + çalışan uygulamalar, geri dönüşüm kutusu, medya denetimi | ✅ arayüz; gerçek pencere/medya 🟡 |
| Ses seviyesi / sessiz / çıkış aygıtı listesi — Core Audio COM (`MogHelper.cs`) | 🟡 |
| Çıkış aygıtı **değiştirme**, Wi-Fi/Bluetooth/Rahatsız Etme **açma-kapama** | ⛔ Windows API sunmuyor → neden gösterilir + `ms-settings:` açılır |
| Wi-Fi durumu (`netsh wlan`), pil (`GetSystemPowerStatus`), tarih/saat | 🟡 / ✅ saat |
| Bluetooth durumu okuma | ⛔ uygulanmadı: "Algılanamadı" gösterilir |
| Tam ekran oyunda çubukları gizleme (oyun modu) | 🟡 |

## 4. Pencere yönetimi
| Özellik | Durum |
|---|---|
| Pencere listesi, gruplama, odak/kapat/küçült/büyüt (`EnumWindows`, `SetForegroundWindow`) | 🟡 |
| Gerçek pencere önizlemesi (`desktopCapturer`, yalnızca fare üzerine gelince/Alt+Tab'da) | 🟡 |
| Yetkisi yüksek pencereler (Görev Yöneticisi vb.): UIPI aşılmaz, açıklayıcı hata gösterilir | 🟡 |
| MOG Alt+Tab (WH_KEYBOARD_LL) + ayardan kapatıp standart Windows'a dönme | 🟡 |
| Sayfa geçişi: üst menü + alt alanda sürükleme/tekerlek/yatay kaydırma, animasyon | ✅ |

## 5. Dosya yönetimi
| Özellik | Durum |
|---|---|
| Sınıflandırma (kurulum/uygulama/arşiv/kaynak/proje/belge/medya), proje–ZIP–sürüm ilişkilendirme | ✅ (`src/lib/classify.ts`) |
| Sağ tık menüsü (Görünüm, Sıralama, Yenile, Yeni, Yapıştır, MOG ayarları, Kişiselleştir, Masaüstüne dön) | ✅ |
| Kopyala/kes/yapıştır, yeniden adlandır (F2), toplu seçim (Ctrl/Shift/kutu), sürükle-bırak, sil→geri dönüşüm | ✅ sanal dosya sisteminde; gerçek diskte 🟡 |
| Geri dönüşüm kutusundan geri yükleme | ✅ önizleme; Windows'ta kutu Explorer'da açılır (Windows API'si geri yüklemeye izin vermez) |
| Gerçek Windows dosya simgeleri (`app.getFileIcon`) ve resim önizlemeleri | 🟡 |
| Otomatik düzenleme **sanal gruplama** ile yapılır; dosya taşıma/silme yalnızca onayla | ✅ |
| Yeni Gelenler: kök klasörlerde `fs.watch` ile anlık (yoklama yok) | 🟡 |

## 6. Uygulama ve oyunlar
| Özellik | Durum |
|---|---|
| Başlat menüsü + kayıt defteri + UWP (`Get-StartApps`, önbellekli, günde en çok bir kez) keşfi; kurulum/kaldırıcı süzme; tekrar birleştirme | 🟡 |
| Steam (appmanifest + kütüphane kapağı), Epic (manifest), Riot, Xbox, EA, Ubisoft, Battle.net keşfi | 🟡 (Battle.net yalnızca bilinen klasör adlarıyla; `product.db` ayrıştırılmadı) |
| Platform yöntemiyle başlatma (steam://, Epic URI, Riot Client argümanı…) + gerçek hata nedeni | 🟡 |
| Sabitleme, gizleme, kategori, koleksiyon, toplu seçim, sıralama, simge/kapak değiştirme | ✅ |
| Sahte harf ikonu / boş kategori yok (kategoriler gerçek sayıdan türetilir) | ✅ |

## 7. Çoklu monitör
| Özellik | Durum |
|---|---|
| Monitör algılama, ekran bazlı duvar kâğıdı / uygulama düzeni / sayfa, bağlantı değişince yeniden kurulum | 🟡 (önizlemede tek monitör ✅) |
| Uygulamaları ekranlar arasında taşıma, pencereyi başka monitöre taşıma | 🟡 |

## 8. Gemini
| Özellik | Durum |
|---|---|
| Interactions API (`POST /v1beta/interactions`, `previous_interaction_id`), `generateContent` yedek yolu | ✅ istek biçimi resmi dokümana göre; canlı anahtarla test edilmedi |
| `AIza` / `AQ.` anahtarlar: kısıtlayıcı regex yok | ✅ |
| Modelleri dinamik listeleme, varsayılan `gemini-3.5-flash-lite` (listede varsa), `gemini-2.5-flash` varsayılan değil | ✅ mantık; canlı liste test edilmedi |
| Kota/model hatasında sıradaki flash modele geçiş; anahtar/kota/model/ağ hataları ayrı gösterilir | ✅ |
| Anahtar kaydet/değiştir/sil/test/doğrula | ✅ arayüz; Windows'ta DPAPI (`safeStorage`) 🟡 |
| Güvenli yerel araçlar, onay kuyruğu, işlem geçmişi, geri alma, hassas veri süzme | ✅ (önizleme sanal FS) |
| Mikrofon girişi | tarayıcı konuşma tanıma varsa; yoksa nedeni gösterilir |
| **Önizlemede anahtar tarayıcı deposunda şifresiz saklanır**; şifreleme yalnızca Windows sürümünde | ⚠ |

## 9–10. Performans, kurtarma, paketleme
| Özellik | Durum |
|---|---|
| Gecikmeli yükleme / abonelik bitince yoklamanın durması / dosya izleme / ortak veri önbelleği | ✅ |
| RAM < 500 MB, boşta CPU %0–2 hedefi | 🟡 ölçülmedi |
| Çökme sayacı → güvenli mod, ayrı bekçi süreci (`MogHelper --guard`), Ctrl+Alt+Shift+Esc acil kısayol, hata günlükleri | 🟡 |
| React hata sınırı (siyah ekran yerine kurtarma ekranı) | ✅ |
| NSIS Setup.exe, GitHub Actions, Releases, `electron-updater` | 🟡 hiç derlenmedi |
| **`MogHelper.cs` derlenmedi** (bu ortamda C# derleyicisi yok) — ilk Windows derlemesinde sözdizimi düzeltmesi gerekebilir | ⚠ |

## Bilinen sınırlar
- Tarayıcı önizlemesindeki uygulama/oyun/dosya/pencere/sistem sayıları **örnek çalışma alanıdır** (`src/lib/sample.ts`); Electron sürümünde kullanılmaz. Önizlemede program başlatma bilerek hata verir.
- Hava durumu Open-Meteo'dan (anahtarsız) şehir adıyla alınır; şehir kartta değiştirilebilir.
- Otomatik gizleme varsayılanı yalnızca Windows ilk kurulumunda açılır (üst/alt çubuk uygulama başlıklarını kapatmasın diye).
