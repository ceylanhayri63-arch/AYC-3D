(() => {
  const menuButton=document.querySelector(".menu-toggle"),nav=document.querySelector("#main-nav");
  if(menuButton&&nav){menuButton.addEventListener("click",()=>{const open=nav.classList.toggle("open");menuButton.setAttribute("aria-expanded",String(open));});nav.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");menuButton.setAttribute("aria-expanded","false");}));}
  const config=window.AYC3D_CONFIG||{},phone=String(config.whatsappNumber||"").replace(/\D/g,"");
  if(phone&&!document.querySelector(".whatsapp-float")){const a=document.createElement("a");a.className="whatsapp-float";a.href="https://wa.me/"+phone+"?text="+encodeURIComponent("Merhaba AYC 3D Teknoloji, ürünleriniz hakkında bilgi almak istiyorum.");a.target="_blank";a.rel="noopener noreferrer";a.innerHTML='<span class="whatsapp-icon">✆</span><span>WhatsApp ile ulaşın</span>';document.body.appendChild(a);}
  const year=document.querySelector("#year");if(year)year.textContent=new Date().getFullYear();
  const searchInput=document.querySelector("#catalog-search"),categoryFilter=document.querySelector("#catalog-filter"),resultCount=document.querySelector("#catalog-result-count");
  function filterCatalog(){
    const query=String(searchInput?.value||"").trim().toLocaleLowerCase("tr-TR");
    const category=categoryFilter?.value||"all";let visible=0;
    document.querySelectorAll(".product-card").forEach(card=>{
      const haystack=(card.dataset.search||card.innerText||"").toLocaleLowerCase("tr-TR");
      const show=card.dataset.active!=="0"&&(!query||haystack.includes(query))&&(category==="all"||card.dataset.category===category);
      card.hidden=!show;if(show)visible++;
    });
    if(resultCount)resultCount.textContent=visible+" ürün listeleniyor";
  }
  searchInput?.addEventListener("input",filterCatalog);
  categoryFilter?.addEventListener("change",()=>{filterCatalog();document.querySelectorAll(".category-chip").forEach(b=>b.classList.toggle("is-active",b.dataset.category===categoryFilter.value));});
  document.querySelectorAll(".category-chip").forEach(button=>button.addEventListener("click",()=>{if(categoryFilter)categoryFilter.value=button.dataset.category;document.querySelectorAll(".category-chip").forEach(b=>b.classList.toggle("is-active",b===button));filterCatalog();document.querySelector("#urunler")?.scrollIntoView({behavior:"smooth",block:"start"});}));
  const cart=new Map(),itemsEl=document.querySelector("#cart-items"),countEl=document.querySelector("#order-count"),totalEl=document.querySelector("#order-total"),sendBtn=document.querySelector("#order-whatsapp"),pref=document.querySelector("#order-preference"),status=document.querySelector("#order-status");
  const CART_STORAGE_KEY="ayc3d_cart_v1";
  try{
    const saved=JSON.parse(localStorage.getItem(CART_STORAGE_KEY)||"[]");
    if(Array.isArray(saved))saved.forEach(entry=>{
      if(Array.isArray(entry)&&typeof entry[0]==="string"&&Number.isFinite(entry[1]?.price)&&entry[1].price>=0&&Number.isInteger(entry[1]?.qty)&&entry[1].qty>0)cart.set(entry[0],{price:entry[1].price,qty:entry[1].qty});
    });
  }catch(_){/* storage unavailable; start with an empty cart */}
  const fmt=n=>new Intl.NumberFormat("tr-TR",{maximumFractionDigits:0}).format(n)+" TL";
  let storeSettings={discountEnabled:true,discountMinQty:10,discountMaxQty:50,discountPercent:10};\n  const discountRate=count=>storeSettings.discountEnabled&&count>=storeSettings.discountMinQty&&count<=storeSettings.discountMaxQty?storeSettings.discountPercent/100:0;
  function renderCart(){
    let count=0,subtotal=0;
    if(itemsEl)itemsEl.replaceChildren();
    if(!cart.size&&itemsEl){const p=document.createElement("p");p.className="cart-empty";p.textContent="Sepetin şu an boş. Ürünlerden “Sepete ekle” butonuna basarak başlayabilirsin.";itemsEl.append(p);}
    cart.forEach((item,name)=>{
      count+=item.qty;if(item.price>0)subtotal+=item.qty*item.price;
      const row=document.createElement("div");row.className="cart-line";
      const info=document.createElement("div");info.className="cart-product";
      const title=document.createElement("b");title.textContent=name;
      const price=document.createElement("small");price.textContent=item.price>0?"Birim fiyat: "+fmt(item.price):"Birim fiyat: Sipariş talebinde netleşecek";info.append(title,price);
      const controls=document.createElement("div");controls.className="cart-controls";
      const minus=document.createElement("button");minus.type="button";minus.textContent="−";minus.setAttribute("aria-label",name+" adedini azalt");
      const qty=document.createElement("input");qty.type="number";qty.min="1";qty.step="1";qty.inputMode="numeric";qty.value=item.qty;qty.setAttribute("aria-label",name+" adedi");
      const plus=document.createElement("button");plus.type="button";plus.textContent="+";plus.setAttribute("aria-label",name+" adedini artır");
      const remove=document.createElement("button");remove.type="button";remove.className="cart-remove";remove.textContent="Kaldır";
      minus.addEventListener("click",()=>{if(item.qty<=1)cart.delete(name);else item.qty--;renderCart();});
      plus.addEventListener("click",()=>{item.qty++;renderCart();});
      qty.addEventListener("change",()=>{const n=Math.floor(Number(qty.value));if(!Number.isFinite(n)||n<1)cart.delete(name);else item.qty=n;renderCart();});
      remove.addEventListener("click",()=>{cart.delete(name);renderCart();});
      controls.append(minus,qty,plus,remove);
      const subtotal=document.createElement("strong");subtotal.className="cart-subtotal";subtotal.textContent=item.price>0?fmt(item.qty*item.price):"Teklif";
      row.append(info,controls,subtotal);itemsEl.append(row);
    });
    try{localStorage.setItem(CART_STORAGE_KEY,JSON.stringify([...cart.entries()]));}catch(_){/* storage limits do not block cart use */}
    if(countEl)countEl.textContent=count+" adet";
    const rate=discountRate(count),discount=subtotal*rate,total=subtotal-discount;
    let floatingCart=document.querySelector(".cart-float");
    if(!floatingCart){floatingCart=document.createElement("a");floatingCart.className="cart-float";floatingCart.href="#cart";floatingCart.setAttribute("aria-label","Sepete git");document.body.appendChild(floatingCart);}
    floatingCart.textContent=count?("Sepet · "+count+" ürün · "+fmt(total)+"  →"):"Sepet boş";
    floatingCart.classList.toggle("has-items",count>0);
    const navCartCount=document.querySelector("#nav-cart-count");if(navCartCount)navCartCount.textContent=count;
    if(totalEl)totalEl.textContent=fmt(total);
    const discountEl=document.querySelector("#order-discount");
    if(discountEl)discountEl.textContent=discount?("-"+fmt(discount)+" (%"+Math.round(rate*100)+")"):"Yok";
    const subtotalEl=document.querySelector("#order-subtotal");
    if(subtotalEl)subtotalEl.textContent=fmt(subtotal);
    const discountNote=document.querySelector("#order-discount-note");
    if(discountNote)discountNote.textContent=count>storeSettings.discountMaxQty?"İndirim üst sınırı aşıldı; özel teklif için bizimle görüşün.":count>=storeSettings.discountMinQty&&discount>0?storeSettings.discountMinQty+"–"+storeSettings.discountMaxQty+" adet arası %"+storeSettings.discountPercent+" indirim uygulandı.":storeSettings.discountMinQty+" adedin altında indirim uygulanmaz.";
    if(sendBtn)sendBtn.disabled=!cart.size||!phone;
    if(status)status.textContent=cart.size?"Sepetin hazır. Son kontrolü yapıp WhatsApp'tan teklif isteyebilirsin.":"Sepet boş. Önce ürün ekle.";
    return {count,total,subtotal,discount,rate};
  }
  window.addEventListener("ayc:catalog-updated",event=>{
    const prices=event.detail?.prices||{},activeNames=new Set(event.detail?.activeNames||[]);\n    if(event.detail?.settings)storeSettings=event.detail.settings;
    cart.forEach((item,name)=>{
      if(!activeNames.has(name))cart.delete(name);
      else item.price=Number(prices[name]??item.price);
    });
    renderCart();
  });
  document.querySelectorAll(".catalog-quote").forEach(button=>button.addEventListener("click",()=>{
    const card=button.closest(".product-card"),name=button.dataset.product;
    const qty=Math.max(1,Math.floor(Number(card?.querySelector(".product-quantity")?.value||1)));
    if(!phone){if(status)status.textContent="WhatsApp iletişim numarası ayarlanmamış.";return;}
    const message=["Merhaba AYC 3D Teknoloji, şu ürün için fiyat teklifi istiyorum.","Ürün: "+name,"Adet: "+qty,"Renk/model tercihi: "+(pref?.value?.trim()||"Belirtilmedi"),"Lütfen fiyat ve tahmini üretim süresini iletin."].join("\n");
    window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");
  }));
  document.querySelectorAll(".add-to-cart").forEach(button=>button.addEventListener("click",()=>{
    const name=button.dataset.product,price=Number(button.dataset.price),existing=cart.get(name);
    const qtyInput=button.parentElement.querySelector(".product-quantity");
    const requestedQty=Math.floor(Number(qtyInput?.value||1));
    if(!name||!Number.isFinite(price)||price<0||!Number.isFinite(requestedQty)||requestedQty<1){if(qtyInput){qtyInput.setCustomValidity("Lütfen 1 veya daha büyük bir adet girin.");qtyInput.reportValidity();}return;}
    if(qtyInput)qtyInput.setCustomValidity("");
    if(existing){existing.qty+=requestedQty;if(existing.price===0&&price>0)existing.price=price;}else cart.set(name,{price,qty:requestedQty});
    renderCart();
    const old=button.textContent;button.textContent="Eklendi ✓";button.setAttribute("aria-label",name+" sepete eklendi");
    window.setTimeout(()=>{button.textContent=old;button.removeAttribute("aria-label");},1100);
    const cartSection=document.querySelector("#hizli-siparis");
    if(cartSection&&window.matchMedia("(max-width: 700px)").matches)cartSection.scrollIntoView({behavior:"smooth",block:"start"});
  }));
  if(sendBtn)sendBtn.addEventListener("click",()=>{
    const summary=renderCart();if(!summary.count||!phone)return;
    const rows=[...cart.entries()].map(([name,item])=>item.price>0?name+": "+item.qty+" adet × "+fmt(item.price)+" = "+fmt(item.qty*item.price):name+": "+item.qty+" adet — fiyat teklifi bekliyor");
    const customerName=document.querySelector("#checkout-name")?.value.trim()||"";
    const customerPhone=document.querySelector("#checkout-phone")?.value.trim()||"";
    if(!customerName||!customerPhone){
      status.textContent="Teklif mesajı için ad/firma ve telefon bilgilerini girin.";
      document.querySelector(!customerName?"#checkout-name":"#checkout-phone")?.focus();
      return;
    }
    const message=["Merhaba AYC 3D Teknoloji, sepetim için sipariş teklifi almak istiyorum.","","Ad / Firma: "+customerName,"Telefon: "+customerPhone,"E-posta: "+(document.querySelector("#checkout-email")?.value.trim()||"Belirtilmedi"),"İl / İlçe: "+(document.querySelector("#checkout-location")?.value.trim()||"Belirtilmedi"),...rows,"","Toplam ürün: "+summary.count+" adet","Ara toplam: "+fmt(summary.subtotal),"İndirim: "+(summary.discount?fmt(summary.discount)+" (%"+Math.round(summary.rate*100)+")":"Yok"),"Kargo: Ücretsiz","Ödenecek ön toplam: "+fmt(summary.total),"Renk/model tercihi: "+(pref.value.trim()||"Belirtilmedi"),"Sipariş notu: "+(document.querySelector("#checkout-note")?.value.trim()||"Yok"),"","Fiyatı belirtilmeyen ürünler için ayrıca teklif rica ederim.","Bu mesaj sipariş onayı veya ödeme değildir. Güncel fiyat, üretim ve teslimat teyidi rica ederim."].join("\n");
    window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");
    if(status)status.textContent="WhatsApp mesajı hazırlandı. Göndermek için WhatsApp ekranından onay verin.";
  });
  const form=document.querySelector("#inquiry-form"),note=document.querySelector("#form-note");
  if(form)form.addEventListener("submit",e=>{e.preventDefault();const d=new FormData(form),name=String(d.get("name")||"").trim(),message=String(d.get("message")||"").trim();if(!name||!message){note.textContent="Lütfen adınızı ve talebinizi yazın.";return;}if(!phone){note.textContent="WhatsApp numarası yapılandırılmamış.";return;}const body=["Merhaba AYC 3D Teknoloji,","Ad / Firma: "+name,"E-posta: "+(d.get("email")||"Belirtilmedi"),"Talep türü: "+d.get("topic"),"Talep: "+message].join("\n");window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(body),"_blank","noopener,noreferrer");note.textContent="WhatsApp mesajı hazırlandı. Göndermek için WhatsApp ekranından onay verin.";});
  renderCart();
})();