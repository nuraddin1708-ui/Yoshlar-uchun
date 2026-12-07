// Foydalanuvchilar qayerda to'xtab qolishini kuzatish (churn analitikasi).
// 1) Ev — ekranlar va asosiy qadamlarni partiyalab /api/ev ga yuboradi (faqat hodisa nomi va qisqa parametr; matn yo'q).
// 2) Churn — admin paneldagi "Foydalanuvchilar qayerda ketadi" bo'limi (/api/admin/analytics).
// index.html dagi asosiy skriptdan keyin yuklanadi: Nav, Test, Learn, Admin va boshqalarni o'rab (wrap) oladi, ularning kodini o'zgartirmaydi.
(() => {
  if (typeof INIT === "undefined" || !INIT) return;
  const Q = [], MAX = 500;                     // bitta ochilishda ko'pi bilan 500 ta hodisa
  let scr = "open", timer = null, sent = 0, last = "", gone = false;
  function flush(beacon) {
    clearTimeout(timer); timer = null;
    while (Q.length) {
      const body = JSON.stringify({ i: INIT, e: Q.splice(0, 30) });
      if (beacon && navigator.sendBeacon && navigator.sendBeacon("/api/ev", new Blob([body], { type: "text/plain" }))) continue;
      fetch("/api/ev", { method: "POST", headers: { "Content-Type": "text/plain" }, body, keepalive: true }).catch(() => {});
    }
  }
  function ev(name, p) {
    p = p == null ? "" : String(p).slice(0, 40);
    const k = name + ":" + p; if (k === last && name !== "leave") return; last = k;   // ketma-ket bir xil hodisa bir marta
    if (sent++ >= MAX) return;
    Q.push([name, p, Date.now()]);
    if (Q.length >= 20) flush(); else if (!timer) timer = setTimeout(() => flush(), 8000);
  }
  const screen = s => { if (s && s !== scr) { scr = s; ev("screen", s); } };
  window.Ev = { ev, screen, flush, get scr() { return scr; } };

  // ilovadan chiqish: oxirgi ekran bilan "leave" va darhol yuborish (sendBeacon sahifa yopilganda ham yetib boradi)
  const leave = () => { if (gone) return; gone = true; ev("leave", scr); flush(true); };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
    else if (gone) { gone = false; ev("resume", scr); }
  });
  addEventListener("pagehide", leave);
  addEventListener("beforeunload", leave);

  // funksiyani o'rash: asl funksiya o'z ishini qiladi, oldidan/keyin hodisa yoziladi (xato bo'lsa ham ilova ishlashda davom etadi)
  const wrap = (obj, key, before, after) => {
    const o = obj && obj[key]; if (typeof o !== "function" || o.__ev) return;
    const w = function (...a) { try { before && before.apply(this, a); } catch (e) {}
      const r = o.apply(this, a); try { after && after.apply(this, a); } catch (e) {} return r; };
    w.__ev = 1; obj[key] = w;
  };
  const locked = () => typeof ME !== "undefined" && ME && !ME.paid && ME.paymode !== "optional";
  const modId = () => { const D = window.Drive; return (D && D.course && D.course.mods && D.course.mods[D.mi] && D.course.mods[D.mi].id) || ""; };

  ev("open", ((tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || "").replace(/[^\w-]/g, "").slice(0, 32));

  // asosiy menyu va ekranlar
  wrap(Nav, "go", t => { scr = t; ev("tab", t); });
  wrap(Legal, "consent", () => screen("consent_page"));
  wrap(Legal, "accept", () => ev("consent"));
  wrap(Legal, "show", kind => screen("legal_" + kind));
  wrap(Tickets, "show", () => screen("tickets"));
  wrap(Stats, "show", () => screen("stats"));
  wrap(Mist, "show", () => screen("mistakes"));
  wrap(Cert, "show", () => screen("cert"));
  wrap(Contact, "show", kind => screen("contact_" + kind));
  wrap(Admin, "open", () => screen("admin"));
  wrap(Test, "topics", () => screen("topics"));
  // testlar, biletlar, darslar
  wrap(Test, "start", (mode, topic) => { if (mode !== "exam" && topic !== undefined) { scr = "test"; ev("test_start", mode); } });
  wrap(Test, "startExam", (list, n) => { scr = n !== undefined ? "ticket" : "test"; n !== undefined ? ev("ticket_start", n + 1) : ev("test_start", "exam"); });
  wrap(Test, "finish", function () { const s = Test.st; if (!s || s.done || s.mode === "lesson") return;
    ev(s.ticket !== undefined ? "ticket_finish" : "test_finish", `${s.mode}:${s.ok}/${s.list.length}`); scr = "test_result"; });
  wrap(Learn, "start", key => { scr = "lesson"; ev("lesson_start", key); });
  wrap(Learn, "finish", s => { ev("lesson_finish", `${s.ok}/${s.list.length}`); scr = "lesson_result"; });
  wrap(Learn, "tap", key => { const f = Learn.find(key); if (f && Learn.state(f.u, f.i) === "prem") ev("paywall", "lesson"); });
  // to'lov
  wrap(window, "buy", () => ev("buy_click", scr));
  if (tg && typeof tg.openInvoice === "function") { const oi = tg.openInvoice;
    tg.openInvoice = (url, cb) => oi.call(tg, url, st => { ev("pay_status", st); flush(); cb && cb(st); }); }
  // 3D avtodrom va vaziyatlar (fayllar keyin yuklanadi — o'rash ochilganda qilinadi)
  const hook3D = () => {
    const D = window.Drive;
    if (D) {
      wrap(D, "start", id => { scr = "drive"; ev("drive_start", `${D.opts && D.opts.only || "full"}:${id || ""}`); });
      wrap(D, "stop", () => { if (D.run) ev("drive_quit", modId()); });
    }
    if (window.Vz) wrap(Vz, "play", i => { scr = "situation"; ev("situation", +i + 1); });
  };
  wrap(window, "showDriveResult", passed => {
    const practice = window.Drive && Drive.result && Drive.result.practice;
    passed ? ev(practice ? "drive_ok" : "drive_pass", practice ? modId() : "full") : ev("drive_fail", modId()); scr = "drive_result"; });
  wrap(window, "carSelect", null, () => { if (window.Drive) { hook3D(); screen("car_select"); } });
  wrap(window, "openSituations", null, () => { if (window.Vz) { hook3D(); screen("situations"); if (locked()) ev("paywall", "vaziyat"); } });
  wrap(Feed, "open", null, () => { if (window.Vz) { hook3D(); screen("video");
    if (Feed.items.some((_, k) => Feed.locked(k))) ev("paywall", "video"); } });
})();

// ================= ADMIN: Foydalanuvchilar qayerda ketadi =================
const Churn = {
  days: 7,
  TAB: { practice: "Menyu", learn: "Darslar", video: "Video", rating: "Reyting", profile: "Profil" },
  SCR: { consent_page: "Rozilik sahifasi", car_select: "Mashina tanlash", tickets: "Biletlar ro'yxati", stats: "Tahlil", mistakes: "Xatolar daftari",
    cert: "Sertifikat", situations: "3D vaziyatlar ro'yxati", video: "Video lenta", topics: "Mavzular ro'yxati", admin: "Admin panel",
    legal_privacy: "Maxfiylik siyosati", legal_terms: "Foydalanish shartlari", contact_q: "Savol yuborish", contact_biz: "Hamkorlik" },
  MOD: { start: "START", zebra: "Piyodalar o'tish joyi", ramp: "Estakada", turn90: "90° burilishlar", box: "Boks", cross1: "Chorraha", cross2: "Svetoforli chorraha",
    snake: "Ilon izi", park: "Parallel parkovka", rail: "Temir yo'l kesishmasi", accel: "Tezlashish bo'lagi", emerg: "Avariya holatda to'xtash", finish: "FINISH" },
  EV: { open: "Ilovani ochdi", consent: "Rozilik berdi", drive_start: "Avtodromni boshladi", drive_pass: "Avtodromdan o'tdi", drive_ok: "Alohida mashqni bajardi",
    drive_fail: "Avtodromda yiqildi", drive_quit: "Avtodromdan chiqib ketdi", test_start: "Testni boshladi", test_finish: "Testni tugatdi",
    ticket_start: "Biletni boshladi", ticket_finish: "Biletni tugatdi", lesson_start: "Darsni boshladi", lesson_finish: "Darsni tugatdi",
    paywall: "Yopiq (pullik) qismni ko'rdi", buy_click: "Sotib olish tugmasini bosdi", pay_status: "To'lov oynasi", situation: "3D vaziyatni ochdi",
    start: "Faqat /start bosdi", msg: "Botga yozdi", paid: "To'ladi" },
  label(code) {
    const [e, p] = String(code || "").split(":");
    if (e === "tab") return "Ekran: " + (this.TAB[p] || p);
    if (e === "screen") return "Ekran: " + (this.SCR[p] || p);
    const name = this.EV[e] || e;
    if (!p) return name;
    if (e === "drive_fail" || e === "drive_quit") return `${name} — ${this.MOD[p] || p}`;
    if (e === "pay_status") return `${name}: ${{ paid: "to'landi", cancelled: "bekor qildi", failed: "xato", pending: "kutilmoqda" }[p] || p}`;
    return `${name} (${p})`;
  },
  async open(days) {
    if (days) this.days = days;
    app.innerHTML = `<h1>📉 Foydalanuvchilar qayerda ketadi</h1><p>Yuklanmoqda...</p>`; scrollTo(0, 0);
    let d; try { d = await api("/api/admin/analytics?d=" + this.days); }
    catch (e) { app.innerHTML = `<h1>📉 Foydalanuvchilar qayerda ketadi</h1><p>Yuklanmadi: ${esc(e.message)}</p><button class="btn ghost" onclick="Admin.open()">Orqaga</button>`; return; }
    const F = d.funnel, D = d.dropoff, pct = v => v == null ? "—" : v + "%";
    const bar = (v, c) => `<div style="height:8px;border-radius:4px;background:var(--border,#e5e7eb);margin:4px 0 2px"><div style="height:8px;border-radius:4px;width:${Math.min(100, v)}%;background:${c}"></div></div>`;
    const steps = F.steps.map((s, i) => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${i + 1}. ${esc(s.name)}</span><b>${s.n}</b></div>
      ${bar(s.pct, "#2563eb")}<small>${s.pct}% ${i && s.drop ? `· <span style="color:var(--bad)">−${s.drop}% oldingi qadamdan</span>` : ""}</small></div>`).join("");
    const rank = (R, color) => R.total ? R.top.map(r => `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(this.label(r.ev))}</span><b>${r.n}</b></div>
      ${bar(r.n / R.total * 100, color)}</div>`).join("") + (R.unknown ? `<small>Ma'lumot yo'q (kuzatuv yoqilishidan oldingi): ${R.unknown}</small>` : "") : "<small>Hozircha yo'q</small>";
    const th = "padding:6px 4px;text-align:right", td = "padding:6px 4px;text-align:right;border-top:1px solid var(--border,#e5e7eb)";
    const ret = d.retention.length ? `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px">
      <tr><th style="${th};text-align:left">Hafta</th><th style="${th}">Kelgan</th><th style="${th}">D1</th><th style="${th}">D7</th><th style="${th}">D30</th></tr>
      ${d.retention.map(r => `<tr><td style="${td};text-align:left">${new Date((r.week + 18000) * 1000).toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}</td>
        <td style="${td}">${r.n}</td><td style="${td}">${pct(r.d1)}</td><td style="${td}">${pct(r.d7)}</td><td style="${td}">${pct(r.d30)}</td></tr>`).join("")}</table></div>` : "<small>Hozircha yo'q</small>";
    const bl = d.blocked.length ? d.blocked.map(u => `<div class="urow"><div><b class="noalif">${esc(u.name || "—")}</b> ${u.username ? `<span class="noalif">@${esc(u.username)}</span>` : ""} <small>· ID ${u.id}</small></div>
      <small>Bloklagan: ${dt(u.blocked_at)} · kelgan: ${dt(u.created_at)} · oxirgi qadam: ${u.last_ev ? esc(this.label(u.last_ev)) : "—"}</small></div>`).join("") : "<small>Hech kim bloklamagan</small>";
    app.innerHTML = `<h1>📉 Foydalanuvchilar qayerda ketadi</h1>
      <div class="alif" style="margin:6px 0 10px"><button class="${this.days === 7 ? "on" : ""}" onclick="Churn.open(7)">7 kun</button><button class="${this.days === 30 ? "on" : ""}" onclick="Churn.open(30)">30 kun</button></div>
      <div class="explain"><b>🔻 Voronka — oxirgi ${F.days} kunda kelgan ${F.total} ta yangi foydalanuvchi</b><br><small>Har bir qadamga nechtasi yetdi va oldingi qadamdan qanchasi to'xtab qoldi.</small>
        ${steps}
        ${F.sources.length ? `<small>Qayerdan kelishdi (/start parametri): ${F.sources.map(s => `<span class="noalif">${esc(s.s)}</span> — ${s.n}`).join(", ")}</small>` : ""}</div>
      <div class="explain"><b>🚪 Qayerda to'xtab qolishadi</b><br><small>${d.days} kun ichida jim bo'lib qolgan (3 kundan beri kirmagan) foydalanuvchilarning oxirgi qadami.</small>
        <h3 style="margin:10px 0 4px">😴 3+ kun kirmaganlar: ${D.quiet.total}</h3>${rank(D.quiet, "#f59e0b")}
        <h3 style="margin:14px 0 4px">⛔ Botni bloklaganlar: ${D.blocked.total}</h3>${rank(D.blocked, "#dc2626")}</div>
      <div class="explain"><b>🔁 Qaytib kelish (retention)</b><br><small>Ro'yxatdan o'tgan haftasi bo'yicha: 1, 7 va 30 kundan keyin ham ilovaga yoki botga qaytganlar ulushi. "—" — hali shuncha kun o'tmagan.</small>${ret}</div>
      <div class="explain"><b>⛔ Botni bloklaganlar ro'yxati</b>${bl}</div>
      <small>Saqlangan hodisalar: ${d.events} (90 kundan eskilari avtomatik o'chiriladi). Xabar matnlari saqlanmaydi — faqat ekran va qadam nomlari.</small>
      <button class="btn ghost" onclick="Admin.open()">Admin panelga qaytish</button>`;
  },
};
window.Churn = Churn;
