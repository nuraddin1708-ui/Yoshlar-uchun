# Yo'l qoidasi | Biz bilan osonroq — Telegram bot

Telegram bot va uning ichida ochiladigan Mini App: **3D avtodrom** va **yo'l harakati qoidalari testi**.

## 3D avtodrom

Avtodrom **IIV vazirining 2024-yil 18-yanvardagi 27-son buyrug'i** bilan tasdiqlangan "O'quv avtodromiga qo'yiladigan talablar" (Adliya vazirligida 01.02.2024 da 3494-son bilan ro'yxatga olingan) asosida qurilgan: mashqlar ketma-ketligi 3-bandga, o'lchamlar 4-ilovaning 2-bobiga ("B" toifa) mos. Sxemalardagi kabi yo'laklar tanlangan mashinaning kengligi (V) va uzunligiga (D) qarab hisoblanadi.

![Avtodrom sxemasi](avtodrom-sxema.png)

| № | Mashq | Rasmiy o'lcham va talablar |
|---|---|---|
| 1 | Harakatni boshlash (START) | START chizig'i 0,4 m; 10 m dan keyin 3.24 "20 km/soat" belgisi |
| 2 | Piyodalar o'tish joyi | 1.14.1 chizig'i, 5.16 belgilari; piyoda yo'lni kesib o'tadi |
| 3 | Estakada | qiyalik 16 %, L1 = 6 m, L2 = 4 m; 0,4 m li to'xtash chizig'i cho'qqidan 1,0 m oldin; 0,5 m to'siqlar; 1.14 va 1.13 belgilari |
| 4 | 90° burilishlar | 11,5 m, ichki burchak radiusi 1 m, yo'lak 2÷2,5·V |
| 5 | Tor joyda qayrilib olish (boks) | boks chuqurligi D+1, kengligi 2÷2,5·V, R 1 m |
| 6 | Svetoforli chorraha | burilish radiusi > 4 m (4,5 m), to'xtash chizig'i 0,4 m, piyodalar yo'lagidan 1 m oldin |
| 7 | Ilon izi | tashqi radius 7,65 m, ikki 135° yoy, yo'lak 2÷2,5·V |
| 8 | Parallel parkovka | cho'ntak uzunligi 1,8÷2,2·D (2,0·D), chuqurligi V+1 |
| 9 | Temir yo'l kesishmasi | to'xtash chizig'i relsdan ≥ 2,0 m oldin; 1.2, 1.3.1, 2.5 belgilari; 1520 mm koleya |
| 10 | Tezlashish bo'lagi | 40 m; 4.7 "Eng kam tezlik 20" (buyruqda eski raqami 4.6), 3.24 "40", oxirida 3.24 "20" |
| 11 | Avariya holatda to'xtash | signal yonganda darhol to'xtash |
| 12 | Harakatni yakunlash (FINISH) | finish maydoni 10 m, undan keyin to'xtab turish joyi |

- **Mashinalar:** Gentra, Cobalt, Malibu, Spark, Damas. O'lchamlari (uzunlik, kenglik, g'ildirak bazasi) ishlab chiqaruvchi ma'lumotlaridan olingan. Gentra, Malibu va Damas — 3D modellar (CC BY 4.0, mualliflar `webapp/models/CREDITS.md` da), Cobalt va Spark — oddiy modellar.
- **Boshqaruv (haqiqiy mashinadek):** rul g'ildiragi barmoq bilan aylantiriladi (±1,5 aylanish, harakatda o'zi qaytadi); GAZ va TORMOZ pedallari bosish kuchiga sezgir; avtomat uzatma P-R-N-D (almashtirish faqat to'xtab, tormoz bosilganda); D va R da mashina gazsiz ham sekin yuradi; burilish chiroqlari rul qaytganda o'zi o'chadi (YHQ 46-band); signal (gudok).
- **Kabina:** haydovchi o'rnidan ko'rinish, kapot, spidometr, uzatma va povorotnik ko'rsatkichlari, salon ko'zgusi va ikki yon ko'zgu. Kamera: kabina / orqadan / tepadan.
- **Grafika va ovoz:** osmon, soyalar, 3D bordyurlar, 2 m panjara (talablarning 9-bandi), chiroq ustunlari; dvigatel ovozi (tezlik va gazga qarab), povorotnik chiqillashi, signal, bordyurga urilish ovozi va telefon titrashi.
- **Fizika:** velosiped modeli. Mashina orqa o'q atrofida buriladi, rulning eng katta burchagi 38°. Qiyalikda tormozni qo'yib yuborsangiz, mashina orqaga ketadi.
- **Tekshiriladi:** xavfsizlik kamari (YHQ 9-band: harakatdan oldin taqilgan bo'lishi), burilish chirog'i (YHQ 45-band: START'da harakatni boshlash, chorrahada burilish, parkovkaga kirish va chiqish), chegara chizig'i va bordyurga tegish, avtodromda 20 km/soatdan oshish, piyodaga yo'l bermaslik, estakadada va temir yo'l oldida to'xtamaslik, estakadada orqaga ketish, svetoforning qizil ishorasi, parkovkada bordyurga yaqin turmaslik, tezlashish bo'lagidagi tezliklar, avariya signaliga kech javob va to'liq to'xtamaslik, qarama-qarshi harakat tasmasiga chiqish.
- **O'yin shartlari** (buyruqda yo'q, o'yin uchun tanlangan): 100 balldan boshlanadi, har xato uchun jarima ball ayriladi (jiddiy −20, o'rtacha −10, yengil −5), o'tish uchun kamida 70 ball kerak; qo'pol xatoda (qizil chiroq, piyodaga yo'l bermaslik, boks yoki parkovka mashqini bajarmaslik, yo'ldan chiqib ketish) imtihon darhol to'xtaydi; to'xtash kamida 0,5 soniya (temir yo'l oldida 1 soniya) to'liq to'xtab turish bilan hisoblanadi; estakadada orqaga 0,3 m dan ko'p ketish xato; avariya mashqida tormoz 1 soniya ichida bosilishi va tezlik kamida 15 km/soat bo'lishi kerak; boks va parkovkadagi nazorat chizig'i sxemadagi joyiga yaqin chizilgan (sxemada aniq raqam berilmagan); vaqt — 15 daqiqa.
- **Tekshiruv:** avtopilot testi 5 ta mashinaning har biri bilan 12 ta mashqni xatosiz o'tdi.
- **Kompyuterda** (Telegram Desktop, macOS, Web) alohida interfeys ochiladi: sensorli pedal va rul o'rniga ekrandagi klaviatura paneli (tugmalarni sichqoncha bilan ham bosish mumkin), yuqori sifatli soyalar, "telefonni o'giring" ekrani chiqmaydi. Tugmalar: W/↑ gaz, S/↓/probel tormoz (bosib turilsa asta kuchayadi), A D/← → rul, P R N uzatma, F — D (drive), Q/E povorotnik, X avariya, B kamar, H signal, C kamera, M ko'zgular.
- 3D grafika Three.js (MIT litsenziyasi) yordamida chiziladi. Kutubxona `webapp/vendor/` ichida, internetdan yuklanmaydi.

![3D avtodrom](avtodrom-3d.png)

> ⚠️ Mashina nomlari (Gentra, Cobalt, Malibu, Spark, Damas) GM va UzAuto Motors'ning savdo belgilari. Pullik mahsulotda ishlatishdan oldin huquqiy maslahat oling yoki nomlarni umumiy nomlarga almashtiring (`webapp/avtodrom3d.js` dagi `CARS`).

## Imkoniyatlar

| Qism | Bepul | To'liq versiya |
|---|---|---|
| Avtodrom | ✅ | ✅ |
| Darslar va mavzuli mashqlar (30 mavzu) | ✅ | ✅ |
| Avtotest biletlari (139 bilet, 1 383 savol) | ✅ | ✅ |
| Nazariy imtihon mashqi (20 ta savol, 25 daqiqa, 18 ta to'g'ri javob) | ✅ | ✅ |
| 3D vaziyatli savollar | 3 ta vaziyat | Barcha vaziyatlar |

903 ta savol rasm bilan beriladi. Rasmi yetishmagan 24 ta savol biletlar ichida belgilangan. Tasodifiy nazariy imtihon to'liq rasmli va matnli savollardan tuziladi.

Darslar, mavzuli mashqlar, aqlli mashq, biletlar, nazariy imtihon va Video bo'limidagi test kartalari shu bazadan foydalanadi. Avtotest savollari bepul va Premium hisoblarda ochiq.

- To'lov **Telegram Stars** orqali qabul qilinadi (narx: `.env` dagi `PRICE_STARS`).
- To'lov foydalanuvchining Telegram akkauntiga bog'lanadi. Havolani boshqa odamga yuborsa ham, u odam to'lamagan bo'lsa, to'liq versiya ochilmaydi.
- Server har bir so'rovda Telegram imzosini (initData) tekshiradi, shuning uchun to'lov holatini soxtalashtirib bo'lmaydi.

## Nega Telegram Stars?

Telegram qoidalariga ko'ra, bot ichida sotiladigan raqamli mahsulot va xizmatlar (test, kurs, o'yin) uchun to'lov faqat **Telegram Stars** orqali olinadi. Buning qulay tomoni: Click yoki Payme bilan shartnoma, YaTT yoki firma talab qilinmaydi. Yig'ilgan Stars'ni Fragment orqali yechib olish mumkin (Telegram shartlariga qarang).

> 5 000 so'm taxminan 25–30 Stars'ga to'g'ri keladi. Stars narxi o'zgarib turadi, shuning uchun `PRICE_STARS` ni o'zingiz sozlang.

## Ishga tushirish (Cloudflare — bepul)

Bot, Mini App va baza bitta **Cloudflare Worker**da ishlaydi (`worker/` papkasi). Kod GitHub'da turadi, Cloudflare uni har bir o'zgarishdan keyin o'zi yangilaydi. Bepul tarifda bot doim yoqiq, karta talab qilinmaydi.

- `worker/src/index.js` — Telegram bot (webhook), Mini App API, to'lovlar (Stars)
- Baza — Durable Object (SQLite), bepul tarifda mavjud
- Mini App fayllari — `webapp/` papkasi, Worker o'zi beradi

**Bir martalik sozlash:**

1. **Bot yarating:** Telegram'da @BotFather → `/newbot` → tokenni oling. Tokenni hech kimga yubormang.
2. **Cloudflare:** [dash.cloudflare.com](https://dash.cloudflare.com) da email bilan ro'yxatdan o'ting.
3. *Workers & Pages* → *Create* → *Import a repository* → GitHub'ni ulang → `Yoshlar-uchun` reposini tanlang.
4. Sozlamalar:
   - *Project name*: `yoshlar-uchun` (`worker/wrangler.toml` dagi `name` bilan bir xil bo'lishi shart);
   - *Advanced settings → Root directory*: `prava-bot/worker`;
   - *Deploy command*: `npx wrangler deploy` (odatiy qiymat).
   *Deploy* ni bosing.
5. Worker → *Settings → Variables and Secrets* → *Add* → turi **Secret**, nomi `BOT_TOKEN`, qiymati — token → *Deploy*.
6. Brauzerda bir marta oching: `https://yoshlar-uchun.<sizning-subdomeningiz>.workers.dev/setup`. "✅ Tayyor!" chiqsa, webhook, menyu tugmasi va buyruqlar o'rnatildi.
7. Telegram'da botga `/start` yozing.
8. **Instagram:** profil "bio"siga `https://t.me/BOT_NOMI` havolasini qo'ying.

**Admin panel:** botga `/myid` yozing — Telegram ID'ingiz keladi. Cloudflare → Worker → *Settings → Variables and Secrets → Add* → turi **Secret**, nomi `ADMIN_IDS`, qiymati — ID (bir nechta bo'lsa vergul bilan). Keyin botga `/admin` yozing yoki ilova bosh sahifasidagi "🛠 Admin panel" tugmasini bosing. Panelda: statistika (foydalanuvchilar, faollik, to'lovlar, Stars tushumi), foydalanuvchini qidirish, to'liq versiyani sovg'a qilish yoki olib qo'yish, Stars'ni qaytarish (refund), bitta foydalanuvchiga yoki hammaga xabar yuborish (partiyalab), narxni o'zgartirish. Yangi to'lov bo'lsa, adminlarga bot xabar yuboradi.

**Foydalanuvchilar qayerda ketadi (churn):** Admin panel → "Foydalanuvchilar qayerda ketadi": voronka (yangi foydalanuvchi → ilova → rozilik → test/dars → avtodrom → to'lov oynasi → to'lov, 7/30 kun), 3+ kun kirmaganlar va botni bloklaganlarning oxirgi ekrani, haftalik retention (D1/D7/D30), botni bloklaganlar ro'yxati. Ma'lumot `events` jadvalida (faqat hodisa nomi va qisqa parametr, xabar matni yo'q), 90 kundan eskilari o'chiriladi. Kod: `worker/src/analytics.js`, `webapp/kuzatuv.js`. Yangilangandan keyin `/setup` ni bir marta qayta oching — bot bloklanganini darhol bilishi uchun (`my_chat_member`).

**Narxni o'zgartirish:** admin panelda (yoki standart qiymat — `worker/wrangler.toml` dagi `PRICE_STARS`).

**Lokal sinov:** `cd worker && npm install`, `.dev.vars` faylga `BOT_TOKEN=...` va `DEV=1` yozing, `npx wrangler dev`, keyin `http://localhost:8787/?dev=1`.

`app.py` va `Dockerfile` — o'z serveringiz (VPS) uchun muqobil variant: `docker run -d --restart=always -v prava-data:/data -e BOT_TOKEN=... -e WEBAPP_URL=https://domen/ -p 8080:8080 ...` va oldiga HTTPS.

## Savollar bazasi

Faol baza `webapp/avtotest/questions.json` faylida. Savollar bilet tartibida saqlanadi:

```json
{"id": "CP-001-01", "number": 1, "t": "Mavzu", "q": "Savol matni", "o": ["Javob 1", "Javob 2"], "a": 1, "page": 2}
```

- `a` — to'g'ri javobning raqami (0 dan boshlanadi).
- `number` — biletdagi savol raqami, `page` — PDF'dagi sahifa.
- `img` — savol rasmi, `imageWidth` va `imageHeight` — JPEG o'lchamlari.
- Mavzuli mashqda tanlangan mavzudan 20 tagacha savol beriladi.
- **3D vaziyatli savollar** (`webapp/vaziyat.js`): 9 ta vaziyat — teng chorraha (105), asosiy yo'l (104), chapga burilish (107), uch avtomobil (105), tramvay (105, 2-xatboshi), tez yordam (26), piyoda (109), aylanma chorraha (98), temir yo'l kesishmasi (118). 10 soniyali taymer; noto'g'ri javobda transport vositalari to'qnashadi (piyoda vaziyatida — keskin tormoz), keyin to'g'ri tartib yashil yo'nalish bilan va YHQ iqtibosi ko'rsatiladi. Bepul versiyada birinchi 3 tasi.
- **Alifbo:** Mini App interfeysi uchun alifboni tanlash mumkin. Import qilingan savol va javob matnlari PDF'dagi yozuvda ko'rsatiladi.

## Fayllar

- `app.py` — o'z serveringiz uchun muqobil server (Python)
- `webapp/index.html` — Mini App: bosh sahifa va test
- `webapp/avtodrom3d.js` — 3D avtodrom
- `webapp/avtotest/questions.json` — faol avtotest bazasi
- `questions.json` — arxivdagi savollar bazasi
- `users.db` — foydalanuvchilar va to'lovlar (avtomatik yaratiladi, joyi `DB_PATH` bilan beriladi; zaxira nusxasini saqlang)
- `worker/` — Cloudflare Worker (asosiy server)
- `Dockerfile` (repo ildizida) — VPS uchun muqobil
