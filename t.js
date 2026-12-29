/* Inclysi ziyaret sinyali: cookie yok, form içeriği okunmaz, kişisel veri gönderilmez. */
(function () {
  if (navigator.webdriver || !window.fetch || !window.crypto) return;
  // Kendi ziyaretlerini sayma: bir kez ?notrack=1 ile aç (geri almak için ?notrack=0).
  try {
    var nt = new URLSearchParams(location.search).get("notrack");
    if (nt === "1") localStorage.setItem("_tx", "1");
    if (nt === "0") localStorage.removeItem("_tx");
    if (localStorage.getItem("_tx")) return;
  } catch (e) {}
  var d = document, ss = null, sid = "", started = false, active = 0, lastPing = 0, maxScroll = 0, sentScroll = 0;
  var queue = [], seen = {}, firstPing = false, formStarted = false;
  try { ss = window.sessionStorage; sid = ss.getItem("_ts") || ""; } catch (e) {}
  if (!/^[a-z0-9]{16,32}$/.test(sid)) {
    var a = new Uint8Array(12); crypto.getRandomValues(a); sid = "";
    for (var i = 0; i < a.length; i++) sid += ("0" + a[i].toString(16)).slice(-2);
    try { ss && ss.setItem("_ts", sid); } catch (e) {}
  }
  try { active = parseInt((ss && ss.getItem("_ta")) || "0", 10) || 0; } catch (e) {}
  var resumed = false;
  try { resumed = !!(ss && ss.getItem("_tb")); } catch (e) {}

  function post(o) {
    o.s = sid;
    try { fetch("/_t", { method: "POST", body: JSON.stringify(o), keepalive: true, credentials: "omit" }).catch(function () {}); } catch (e) {}
  }
  function send(o) { started ? post(o) : queue.length < 20 && queue.push(o); }

  function begin() {
    if (started) return;
    started = true;
    if (resumed) {
      post({ e: "section", v: "sayfa " + location.pathname.slice(0, 40) });
    } else {
      var q = new URLSearchParams(location.search);
      var utm = ["utm_source", "utm_medium", "utm_campaign"].map(function (k) { return q.get(k) || ""; })
        .filter(Boolean).join("/");
      post({
        e: "start", r: d.referrer || "", u: utm, p: location.pathname, l: navigator.language || "",
        w: screen.width + "x" + screen.height, t: "ontouchstart" in window || navigator.maxTouchPoints > 0
      });
      try { ss && ss.setItem("_tb", "1"); } catch (e) {}
    }
    for (var i = 0; i < queue.length; i++) post(queue[i]);
    queue = [];
  }

  // İnsan sinyali: ilk etkileşim ya da 8 sn görünür kalma.
  ["scroll", "mousemove", "touchstart", "keydown", "click"].forEach(function (ev) {
    window.addEventListener(ev, begin, { once: true, passive: true, capture: true });
  });

  // Aktif süre (yalnızca sekme görünürken sayılır).
  setInterval(function () {
    if (d.visibilityState !== "visible") return;
    active++;
    if (!started && active >= 8) begin();
    if (started && (active - lastPing >= 15 || (active >= 5 && !firstPing))) {
      firstPing = true; lastPing = active; post({ e: "ping", n: active });
    }
    if (active % 5 === 0) { try { ss && ss.setItem("_ta", String(active)); } catch (e) {} }
  }, 1000);

  // Scroll derinliği: %25'lik eşikler.
  window.addEventListener("scroll", function () {
    var h = d.documentElement.scrollHeight;
    if (h <= 0) return;
    var pct = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / h) * 100));
    if (pct > maxScroll) maxScroll = pct;
    var step = Math.floor(maxScroll / 25) * 25;
    if (step > sentScroll) { sentScroll = step; send({ e: "scroll", n: step }); }
  }, { passive: true });

  // Görülen bölümler: menüdeki #hedefler ve id'li section'lar.
  function watch() {
    if (!("IntersectionObserver" in window)) return;
    var ids = {};
    d.querySelectorAll('a[href^="#"]').forEach(function (l) {
      var id = l.getAttribute("href").slice(1); if (id) ids[id] = 1;
    });
    d.querySelectorAll("section[id]").forEach(function (el) { ids[el.id] = 1; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting || seen[en.target.id]) return;
        seen[en.target.id] = 1;
        send({ e: "section", v: en.target.id.slice(0, 40) });
      });
    }, { threshold: 0.3 });
    Object.keys(ids).forEach(function (id) { var el = d.getElementById(id); if (el) io.observe(el); });
  }
  d.readyState === "loading" ? d.addEventListener("DOMContentLoaded", watch) : watch();

  // Tıklamalar: yalnızca buton/link etiketi. Form alanları asla okunmaz.
  d.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest && ev.target.closest("a,button,[role=button],input[type=submit]");
    if (!el) return;
    var label = (el.getAttribute("data-t") || el.innerText || el.value || el.getAttribute("aria-label") || "")
      .replace(/\s+/g, " ").trim().slice(0, 60);
    if (!label) return;
    // Form gönder butonu: tıklama yerine submit olayı raporlanır.
    if (el.closest("form") && (el.type === "submit" || (el.tagName === "BUTTON" && el.type !== "button"))) return;
    var href = el.getAttribute("href") || "", kind = "";
    if (/^mailto:|email-protection/.test(href)) kind = "mailto";
    else if (/^tel:/.test(href)) kind = "tel";
    begin();
    post({ e: "click", v: label, h: kind });
  }, true);
  // Forma yazmaya başlama: yalnızca "başladı" bilgisi, alan içeriği okunmaz.
  d.addEventListener("focusin", function (ev) {
    var el = ev.target;
    if (formStarted || !el || !el.closest || !el.closest("form")) return;
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    formStarted = true; begin(); post({ e: "form" });
  }, true);
  d.addEventListener("submit", function () { begin(); post({ e: "click", v: "Form gönderildi", h: "form" }); }, true);

  d.addEventListener("visibilitychange", function () {
    if (started && d.visibilityState === "hidden") { lastPing = active; post({ e: "ping", n: active }); }
  });
  window.addEventListener("pagehide", function () {
    try { ss && ss.setItem("_ta", String(active)); } catch (e) {}
    if (started) post({ e: "end", n: active });
  });
})();
