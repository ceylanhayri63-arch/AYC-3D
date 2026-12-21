(() => {
  const pay = document.getElementById("order-pay");
  const status = document.getElementById("order-status");
  if (!pay) return;
  pay.disabled = true;
  pay.textContent = "Ödeme bağlantısı hazırlanıyor";
  fetch("/api/payment/status").then(r => r.json()).then(s => {
    pay.disabled = !s.ready;
    pay.textContent = s.ready ? "Kartla güvenli ödeme" : "Kartla ödeme yakında";
    if (!s.ready && status) status.textContent = s.message;
  }).catch(() => { if (status) status.textContent = "Ödeme altyapısı henüz hazır değil."; });
  pay.addEventListener("click", async () => {
    let cart = [];
    try { cart = JSON.parse(localStorage.getItem("ayc3d_cart_v1") || "[]"); } catch {}
    const items = cart.map(([name, item]) => ({name, qty:Number(item.qty)}));
    const name = document.getElementById("checkout-name")?.value.trim() || "";
    const phone = document.getElementById("checkout-phone")?.value.trim() || "";
    const email = document.getElementById("checkout-email")?.value.trim() || "";
    const city = document.getElementById("checkout-location")?.value.trim() || "";
    const address = document.getElementById("checkout-address")?.value.trim() || "";
    const identityNumber = document.getElementById("checkout-identity")?.value.replace(/[^0-9]/g, "") || "";
    const quoteOnly = cart.some(([, item]) => !Number.isFinite(Number(item?.price)) || Number(item.price) <= 0);
    if (quoteOnly) {
      if (status) status.textContent = "Sepetinizde fiyatı henüz belirlenmemiş ürün var. Kartla ödeme için bu ürünü kaldırın veya WhatsApp'tan teklif isteyin. Kargo ücretsizdir.";
      return;
    }
    if (!items.length || !name || !phone || !email || !city || address.length < 10 || identityNumber.length !== 11) {
      if (status) status.textContent = "Sepet, ad soyad, telefon, e-posta, il, açık adres ve 11 haneli kimlik numarası gereklidir.";
      return;
    }
    pay.disabled = true;
    pay.textContent = "Ödeme hazırlanıyor…";
    try {
      const result = await fetch("/api/payment/create", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({items,name,phone,email,city,address,identityNumber})
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || "Ödeme başlatılamadı.");
      if (data.paymentPageUrl) {
        location.href = data.paymentPageUrl;
        return;
      }
      if (data.checkoutFormContent) {
        const binary = atob(data.checkoutFormContent);
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
        const checkoutHtml = new TextDecoder().decode(bytes);
        document.open();
        document.write(checkoutHtml);
        document.close();
        return;
      }
      throw new Error("iyzico ödeme sayfası bağlantısı veya form içeriği alınamadı.");
    } catch (error) {
      if (status) status.textContent = error.message;
      pay.disabled = false;
      pay.textContent = "Kartla güvenli ödeme";
    }
  });
})();