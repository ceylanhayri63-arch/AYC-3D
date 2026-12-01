(() => {
  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#main-nav");

  if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("open");
      menuButton.setAttribute("aria-expanded", String(isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Menüyü kapat" : "Menüyü aç");
    });
    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Menüyü aç");
      });
    });
  }

  const year = document.querySelector("#year");
  if (year) year.textContent = new Date().getFullYear();

  const form = document.querySelector("#inquiry-form");
  const note = document.querySelector("#form-note");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const config = window.AYC3D_CONFIG || {};
      const phone = String(config.whatsappNumber || "").replace(/\D/g, "");
      const data = new FormData(form);
      const name = String(data.get("name") || "").trim();
      const email = String(data.get("email") || "").trim();
      const topic = String(data.get("topic") || "").trim();
      const message = String(data.get("message") || "").trim();

      if (!name || !message) {
        note.textContent = "Lütfen adınızı ve talebinizi yazın.";
        return;
      }
      if (!phone) {
        note.textContent = "Form hazır; WhatsApp üzerinden gönderim için config.js dosyasına işletme WhatsApp numarası eklenmeli. Şu an hiçbir veri gönderilmiyor.";
        return;
      }

      const body = [
        "Merhaba AYC 3D Teknoloji,",
        "",
        "Ad / Firma: " + name,
        "E-posta: " + (email || "Belirtilmedi"),
        "Talep türü: " + topic,
        "Talep: " + message
      ].join("\n");
      const url = "https://wa.me/" + phone + "?text=" + encodeURIComponent(body);
      window.open(url, "_blank", "noopener,noreferrer");
      note.textContent = "WhatsApp mesajı yeni sekmede hazırlandı. Göndermek için WhatsApp ekranından onay verin.";
    });
  }
})();