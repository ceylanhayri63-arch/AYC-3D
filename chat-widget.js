(() => {
  const config = window.AYC3D_CONFIG || {};
  const phone = String(config.whatsappNumber || "").replace(/\D/g, "");
  const root = document.createElement("section");
  root.className = "ayc-chat";
  root.innerHTML = `
    <button class="ayc-chat-launch" type="button" aria-expanded="false" aria-controls="ayc-chat-panel">
      <span class="ayc-chat-launch-icon" aria-hidden="true">✦</span>
      <span>AYC Asistan</span>
      <span class="ayc-chat-online" aria-hidden="true"></span>
    </button>
    <div class="ayc-chat-panel" id="ayc-chat-panel" hidden>
      <header class="ayc-chat-head">
        <div class="ayc-chat-avatar" aria-hidden="true">AYC</div>
        <div><strong>AYC 3D Asistan</strong><small>Ürünler ve sipariş talepleri</small></div>
        <button class="ayc-chat-close" type="button" aria-label="Sohbeti kapat">×</button>
      </header>
      <div class="ayc-chat-messages" role="log" aria-live="polite" aria-relevant="additions">
        <div class="ayc-chat-bubble assistant">Merhaba! Ben AYC 3D'nin dijital asistanıyım. Ürünler, toptan fiyatlar ve özel üretim hakkında yardımcı olabilirim. Ne öğrenmek istersiniz?</div>
      </div>
      <div class="ayc-chat-suggestions">
        <button type="button" data-question="Ürünleriniz ve toptan fiyatlarınız neler?">Ürünler ve fiyatlar</button>
        <button type="button" data-question="Toptan sipariş nasıl verebilirim?">Toptan sipariş</button>
        <button type="button" data-question="Özel tasarım yapıyor musunuz?">Özel üretim</button>
      </div>
      <form class="ayc-chat-form">
        <label class="ayc-chat-sr" for="ayc-chat-input">Mesajınız</label>
        <input id="ayc-chat-input" name="message" maxlength="1200" autocomplete="off" placeholder="Mesajınızı yazın..." required>
        <button type="submit" aria-label="Mesajı gönder">➤</button>
      </form>
      <div class="ayc-chat-foot">Yapay zekâ yanıtları hata içerebilir. Kesin fiyat ve sipariş teyidi için ekibimizle görüşün.</div>
      <a class="ayc-chat-whatsapp" href="${phone ? "https://wa.me/" + phone + "?text=" + encodeURIComponent("Merhaba AYC 3D, asistan üzerinden ulaşıyorum. Ürünleriniz hakkında bilgi almak istiyorum.") : "#iletisim"}" target="_blank" rel="noopener noreferrer">Sipariş için WhatsApp\u2019a geç ↗</a>
    </div>`;
  document.body.appendChild(root);

  const launch = root.querySelector(".ayc-chat-launch");
  const panel = root.querySelector(".ayc-chat-panel");
  const close = root.querySelector(".ayc-chat-close");
  const form = root.querySelector(".ayc-chat-form");
  const input = root.querySelector("#ayc-chat-input");
  const messages = root.querySelector(".ayc-chat-messages");
  const suggestions = root.querySelector(".ayc-chat-suggestions");
  const history = [];
  const whatsapp = root.querySelector(".ayc-chat-whatsapp");
  const defaultWhatsappText = "Merhaba AYC 3D, ürünleriniz hakkında bilgi almak istiyorum.";
  let busy = false;

  function updateWhatsAppLink() {
    if (!phone) return;
    const conversation = history
      .filter((item) => item.role === "user" || item.role === "assistant")
      .slice(-8)
      .map((item) => (item.role === "user" ? "Müşteri" : "AYC Asistan") + ": " + item.content)
      .join("\n");
    const message = conversation
      ? "Merhaba AYC 3D, web sitenizdeki asistanla görüştüm. Sipariş talebim ve görüşme özeti:\n\n" + conversation + "\n\nLütfen fiyat ve sipariş teyidi konusunda yardımcı olur musunuz?"
      : defaultWhatsappText;
    whatsapp.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent(message);
  }

  function toggle(open) {
    panel.hidden = !open;
    launch.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  }
  function addMessage(text, who) {
    const bubble = document.createElement("div");
    bubble.className = "ayc-chat-bubble " + who;
    bubble.textContent = text;
    messages.appendChild(bubble);
    messages.scrollTop = messages.scrollHeight;
    return bubble;
  }

  function addWhatsAppAction(container) {
    if (!phone || container.querySelector(".ayc-chat-inline-whatsapp")) return;
    const link = document.createElement("a");
    link.className = "ayc-chat-inline-whatsapp";
    link.href = whatsapp.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "WhatsApp'tan şimdi iletişime geç ↗";
    container.appendChild(link);
    messages.scrollTop = messages.scrollHeight;
  }

  function wantsWhatsApp(text) {
    return /whats\s*app|whatsapp|wp('|’)?den|whatsapptan|iletişime geçmek istiyorum|ekiple görüşmek istiyorum/i.test(text);
  }
  async function send(text) {
    const clean = String(text || "").trim();
    if (!clean || busy) return;
    busy = true;
    suggestions.hidden = true;
    addMessage(clean, "user");
    history.push({ role: "user", content: clean });
    updateWhatsAppLink();
    if (wantsWhatsApp(clean)) {
      const handoff = addMessage("Elbette efendim. AYC 3D ekibine doğrudan WhatsApp üzerinden ulaşabilirsiniz. Görüşme özetinizi de mesajınıza ekledim.", "assistant");
      addWhatsAppAction(handoff);
      history.push({ role: "assistant", content: "Müşteriyi doğrudan WhatsApp bağlantısına yönlendirdim." });
      updateWhatsAppLink();
      busy = false;
      return;
    }
    const waiting = addMessage("Yanıt hazırlanıyor…", "assistant waiting");
    input.disabled = true;
    form.querySelector("button").disabled = true;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-8) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Asistan şu anda yanıt veremiyor.");
      const answer = String(payload.reply || "").trim();
      if (!answer) throw new Error("Boş yanıt alındı.");
      waiting.textContent = answer;
      waiting.classList.remove("waiting");
      history.push({ role: "assistant", content: answer });
      if (wantsWhatsApp(answer)) addWhatsAppAction(waiting);
      updateWhatsAppLink();
    } catch (error) {
      waiting.textContent = error.message === "Failed to fetch"
        ? "Bağlantı kurulamadı. Dilerseniz WhatsApp üzerinden ekibimize ulaşabilirsiniz."
        : error.message;
      waiting.classList.remove("waiting");
      whatsapp.classList.add("attention");
    } finally {
      busy = false;
      input.disabled = false;
      form.querySelector("button").disabled = false;
      input.focus();
    }
  }

  updateWhatsAppLink();
  launch.addEventListener("click", () => toggle(panel.hidden));
  close.addEventListener("click", () => toggle(false));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = "";
    send(value);
  });
  suggestions.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-question]");
    if (button) send(button.dataset.question);
  });
})();
