# AYC 3D mağaza — kurulum ve yayın kontrol listesi

## Eklenen uygulama bileşenleri

- \`/api/products\`: D1 veritabanındaki aktif ürünleri döndürür.
- \`/api/payment/create\`: sunucuda fiyatı ve stoğu kontrol ederek iyzico Checkout Form oturumu açar.
- \`/api/payment/callback\`: iyzico token'ını sunucudan sorgular; yalnızca başarılı ve fraudStatus=1 işlemi ödenmiş sayar.
- \`/api/payment/webhook\`: iyzico V3 imzasını doğrular ve ödeme sonucunu tekrar sorgular.
- \`/api/admin/*\`: ADMIN_TOKEN ile korunan ürün, stok, sipariş ve özet yönetim API'leri.
- \`/admin.html\`: yönetici girişi, ürün/fiyat/stok/sipariş yönetimi ve indirim ayarları.
- \`/account.html\`: müşteri kayıt/giriş, yalnızca kendi hesabına bağlı sipariş geçmişi ve kargo takibi.
- \`schema.sql\`: D1 tablo şeması.
- \`seed.sql\`: mevcut 26 ürünün ilk katalog kaydı. Yalnızca dört doğrulanmış fiyat tanımlıdır; diğerleri teklif ürünüdür.
- \`checkout.js\`: sepetten güvenli ödeme sağlayıcısına yönlendirme.
- \`catalog-live.js\`: veritabanından ürün fiyatı ve stok bilgisini sayfaya aktarır.

## Canlıya geçmeden önce zorunlu bağlantılar

Bu GitHub deposunda D1 veritabanı, iyzico işyeri hesabı ve gizli anahtarlar bulunmaz. Bunlar işletme hesabında oluşturulmalıdır. Kod, eksik bağlantı varsa ödeme başlatmaz.

### 1. Cloudflare D1

1. Cloudflare hesabında Workers & Pages içinden D1 veritabanı oluştur.
2. Veritabanı binding adını **DB** yapıp mevcut Worker'a bağla.
3. \`schema.sql\` dosyasını çalıştır.
4. Ardından \`seed.sql\` dosyasını çalıştır.
5. Worker'ı yeniden yayınla.

D1 binding adı tam olarak \`DB\` olmalıdır. Cloudflare D1 belgeleri: https://developers.cloudflare.com/d1/

### 2. Worker gizli değişkenleri

Worker > Settings > Variables and Secrets bölümünde:

- \`ADMIN_TOKEN\` — uzun, tahmin edilmesi zor yönetici anahtarı (Secret).
- \`IYZICO_API_KEY\` — iyzico API anahtarı (Secret).
- \`IYZICO_SECRET_KEY\` — iyzico gizli anahtarı (Secret).
- \`IYZICO_BASE_URL\` — test için \`https://sandbox-api.iyzipay.com\`; canlı onayından sonra \`https://api.iyzipay.com\`.
- `AYC_LEGAL_READY` — satıcı bilgileri, KVKK aydınlatması, ön bilgilendirme ve mesafeli satış metinleri tamamlanıp kontrol edilmeden `true` yapılmamalıdır. Bu değişken yoksa ödeme kapalı kalır.

Gizli anahtarları GitHub dosyalarına veya \`config.js\` içine yazma. Sandbox anahtarlarıyla test etmeden canlı anahtar kullanma.

### 3. iyzico hesabı

- İşletme/şahıs şirketi ve iyzico işyeri başvurusu/onayı tamamlanmalı.
- Checkout Form callback adresi \`https://SİTENİN-ADRESİ/api/payment/callback\` olmalı.
- Webhook adresi \`https://SİTENİN-ADRESİ/api/payment/webhook\` olarak kaydedilmeli; V3 imza doğrulaması etkin olmalı.
- Resmî Checkout Form API'sinin BuyerCF şemasında \`identityNumber\` zorunlu alan olarak listelenir. Bu nedenle ödeme formunda kimlik numarası alanı vardır. Müşteri verisini yalnızca gerekli amaçla ve uygun aydınlatma/metinlerle işle.
- Test kartları ve sandbox senaryoları ile başarılı, başarısız, incelemede ve tekrar callback testleri yapılmalı.

Resmî belgeler:
- Checkout Form: https://docs.iyzico.com/en/getting-started/preliminaries/api-reference-beta/payment-methods/checkoutform
- Kimlik doğrulama: https://docs.iyzico.com/en/getting-started/preliminaries/authentication/hmacsha256-auth
- Webhook: https://docs.iyzico.com/ek-servisler/webhook

## Cloudflare Worker bağları ve değişkenleri

Worker ayarlarında D1 veritabanı binding adı tam olarak `DB` olmalı ve mevcut mağaza veritabanına bağlanmalıdır. `wrangler.jsonc` içindeki Workers AI binding adı `AI` olarak tanımlıdır.

Worker secrets:
- `ADMIN_TOKEN`: güçlü ve benzersiz yönetici anahtarı.
- `IYZICO_API_KEY` ve `IYZICO_SECRET_KEY`: iyzico sandbox anahtarları (canlı anahtarları yayın öncesi ayrıca ve kontrollü biçimde girilir).

Worker variables:
- `AYC_LEGAL_READY`: yayın öncesi tüm yasal belgeler ve satıcı bilgileri doğrulanmadan `true` yapılmaz.
- `IYZICO_BASE_URL`: testte `https://sandbox-api.iyzipay.com`; canlıya geçişte yalnızca onaylı iyzico canlı adresi.

Gizli anahtarlar sohbet mesajına, Git deposuna veya istemci tarafı JavaScript'e yazılmamalıdır. Cloudflare Worker secrets olarak saklanmalıdır.

iyzico Merchant Panel'de webhook adresi `https://<site-domain>/api/payment/webhook` olarak tanımlanmalı ve HPP V3 imza özelliği etkinleştirilmelidir. Ödeme callback adresi Worker tarafından otomatik olarak `/api/payment/callback` olarak gönderilir.

## Veritabanı kurulumu

İlk kurulumda `schema.sql` dosyasının tamamı Cloudflare D1 üzerinde çalıştırılmalıdır. Mevcut D1 veritabanında yükseltme yaparken sırasıyla `migrations/0002_chat_rate_limits.sql`, `migrations/0003_payment_refund_tracking.sql` ve `migrations/0004_shipping_tracking.sql` ve `migrations/0005_customer_accounts_and_store_settings.sql` dosyaları çalıştırılmalıdır. Bu migration'lar sohbet hız sınırını, iyzico ödeme kırılımlarını/iade kayıtlarını, kargo takibini, müşteri hesaplarını, oturumları, giriş denemesi sınırını ve fiyat ayarlarını ekler.

## İş kuralları

- Kargo müşteriye ücretsizdir; ödeme API'si kargo tutarını sıfır olarak kaydeder. Yönetim panelinden kargo firması, takip numarası ve HTTPS takip bağlantısı elle girilebilir; müşteri sipariş takip ekranında bu bilgileri görür.
- 10–50 toplam adet arası %10 indirim; 9 ve altında indirim yok; 50 üzeri otomatik indirim yoktur.
- Ürün fiyatları sunucuda D1'den okunur; tarayıcıdan gelen fiyat kabul edilmez.
- Yönetim paneli bir siparişi elle "ödendi" veya "iade edildi" yapamaz. Ödeme iyzico tarafından doğrulanır; tam iade de iyzico API'sine gönderilir ve işlem kırılımı bazında kaydedilir.
- İade çağrısının sonucu belirsiz kalırsa çift iade riskine karşı sipariş otomatik tekrar denenmez; iyzico panelinden mutabakat gerekir.
- İade şu an tam sipariş tutarı için uygulanır; kısmi iade akışı ayrıca geliştirilmelidir.
- iyzico HPP V3 webhook imzası `secret + eventType + iyziPaymentId + token + conversationId + status` sırasıyla doğrulanır.
- Checkout, `AYC_LEGAL_READY=true` olmadan açılmaz.
- AI sohbeti IP adresini saklamaz; SHA-256 özetiyle IP başına dakikada 20 istek sınırı uygular.

## İlk kurulum sonrası testler

- D1 ürün API'si 26 ürünü döndürüyor mu?
- Yönetim ekranı \`/admin.html\` doğru yönetici anahtarıyla açılıyor mu?
- Ürün fiyatı ve stok değişikliği mağazada görünüyor mu?
- Fiyatı 0 olan ürün ödeme adımını engelleyip teklif kanalına yönlendiriyor mu?
- 1–9 adet indirim almıyor mu?
- 10–50 adet karışık ürün toplamında %10 indirim alıyor mu?
- Yönetim panelinde indirim oranı ve adet aralığı değiştirildiğinde hem sepet hem ödeme API aynı ayarı kullanıyor mu?\n- Müşteri hesabı açma/giriş/çıkış ve yalnızca kendi hesabıyla ilişkilendirilmiş siparişleri görme test edildi mi?\n- 51+ adette otomatik indirim olmuyor mu?
- Tarayıcıdan gönderilen sahte fiyat yerine sunucu fiyatı kullanılıyor mu?
- Ödeme callback'i sorgulanmadan sipariş ödenmiş sayılmıyor mu?
- Stok yetersizse ödeme başlatılmıyor mu?

## Şu an tamamlanmamış üretim özellikleri

Bu ilk sürümde yönetim paneli ve API iskeleti oluşturuldu; aşağıdaki işler canlı kullanım öncesinde ayrıca tamamlanıp test edilmelidir:
- D1 bağlantısı ve şema/seed çalıştırılması.
- Kargo firması API entegrasyonu, otomatik etiket ve takip numarası.
- E-posta doğrulama ve parola sıfırlama akışı (e-posta sağlayıcısı bağlandıktan sonra).
- Kupon/indirim kodu, e-posta/SMS bildirimleri.
- İade/iptal ve iyzico iade API akışları.
- Gerçek şirket bilgileriyle KVKK, mesafeli satış, ön bilgilendirme, iade ve teslimat metinlerinin hukukî kontrolü.
- Yedekleme, rate limit, yönetici oturum güvenliği ve denetim kayıtları.

## Güvenlik

- Kart numarası, CVV ve son kullanma tarihi AYC sunucusunda tutulmaz; iyzico'nun barındırdığı ödeme sayfasında girilir.
- Yönetici API'si \`ADMIN_TOKEN\` ister.
- Ürün fiyatı tarayıcıdan kabul edilmez; D1 ürün tablosundan alınır.
- Ürün fiyatı onaylanmamışsa çevrimiçi tahsilat engellenir.
