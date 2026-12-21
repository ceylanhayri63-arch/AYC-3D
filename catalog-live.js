(()=> {
  async function syncCatalog() {
    try {
      const response = await fetch("/api/products", {headers: {"Accept":"application/json"}});
      if (!response.ok) return;
      const data = await response.json();
      const products = Array.isArray(data.products) ? data.products : [];
      const byName = new Map(products.map(product => [product.name, product]));
      const prices = {};
      document.querySelectorAll(".product-card").forEach(card => {
        const name = card.querySelector("h3")?.textContent.trim();
        const product = byName.get(name);
        if (!product) {
          card.dataset.active = "0";
          card.hidden = true;
          return;
        }
        card.dataset.active = "1";
        const price = Number(product.price_kurus || 0) / 100;
        prices[name] = price;
        const add = card.querySelector(".add-to-cart");
        const priceLabel = card.querySelector(".wholesale-price strong");
        if (add) {
          add.dataset.price = String(price);
          add.disabled = product.track_stock === 1 && product.stock <= 0;
          add.textContent = add.disabled ? "Stokta yok" : "Sepete ekle +";
        }
        if (priceLabel) {
          priceLabel.textContent = price > 0
            ? new Intl.NumberFormat("tr-TR", {style:"currency",currency:"TRY",maximumFractionDigits:0}).format(price)
            : "Teklif al";
          priceLabel.classList.toggle("quote-price", price <= 0);
        }
        const description = card.querySelector(".product-info p");
        if (description && product.description) description.textContent = product.description;
      });
      window.dispatchEvent(new CustomEvent("ayc:catalog-updated", {detail:{prices,activeNames:[...byName.keys()],settings:data.settings||null}}));
    } catch (error) {
      /* Static catalogue remains available when the database is temporarily unavailable. */
    }
  }
  syncCatalog();
})();