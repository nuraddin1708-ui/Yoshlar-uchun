# Yo'l qoidasi bot: yangi sessiya uchun eslatma

Ushbu faylni yangi Claude sessiyasiga qo'shib yuboring va quyidagini yozing:
"DAVOM.md ni o'qi va 1-vazifadan boshla".

## Loyiha
- Telegram bot **@YolqoidasiAI_bot**, mini ilova: https://yoshlar-uchun.nuraddin1708.workers.dev/
- Repo: `nuraddin1708-ui/Yoshlar-uchun`, papka `prava-bot/`. Ish branchi `claude/nimala-qilib-bera-olasan-6r2x8f`; har bir o'zgarish PR va merge orqali `main`ga tushadi. Cloudflare Workers `main`dan avtomatik deploy qiladi.
- Server: `prava-bot/worker/src/index.js` (Worker va Durable Object, SQLite), `course.js` (darslar), `wrangler.toml` (cron soat 20:00 Toshkent).
- Ilova: `prava-bot/webapp/` ichida:
  - `index.html`: butun UI, test, admin panel;
  - `avtodrom3d.js`: 3D avtodrom, Three.js;
  - `vaziyat.js`: 3D vaziyatlar;
  - `rasmli.js`: SVG chorraha va belgi rasmlari;
  - `belgilar.js`: yo'l belgilari;
  - `animatsiya.js`;
  - `ikonkalar.js`: Lucide ikonkalari;
  - `voice/`: ElevenLabs ovozlari.
- Savollar: `prava-bot/questions.json`. 1160 ta savol, ulardan 50 tasi rasmli (`R-001…R-050`, `pic` maydoni bilan).
- Lokal sinov: `cd prava-bot/worker && npx wrangler dev --port 8787`. `.dev.vars` faylida `BOT_TOKEN=123456:TESTtokenTEST` va `DEV=1` bo'ladi. Ilova `http://localhost:8787/?dev` manzilida ochiladi. Ekranni Playwright bilan tekshiriladi.

## Qoidalar
- Boshqa ilovalardan (OsonPrava, ExpressPrava) rasm va savol **ko'chirilmaydi**. Ulardan faqat g'oya olinadi, rasmlarni o'zimiz yasaymiz.
- Har bir savol javobi YHQ bandiga tayanadi va bazadagi rasmiy iqtibos (`iq`) bilan tekshiriladi.
- ElevenLabs'da har doim **1 ta variant** yaratiladi (`generations_count: 1`).
- Bot tokeni va shaxsiy ma'lumotlar kodga yozilmaydi.
- Foydalanuvchi o'zbek tilida yozadi, javoblar ham o'zbek tilida bo'ladi.

## 1-vazifa (navbatdagi): mashinali savollarni hayotiy 3D rasmga o'tkazish
- `R-` savollaridagi `pic.t` qiymati `"x"` (chorraha) yoki `"road"` (yo'l) bo'lganlari uchun 3D sahna quriladi. Buning uchun `avtodrom3d.js`dagi Three.js, mashina modellari (`webapp/models`), asfalt, trotuar, daraxtlar, soyalar ishlatiladi. Kerak bo'lsa burilish chiroqlari va strelkalar ham qo'shiladi.
- Har bir sahna yuqoridan qiya burchakda bir marta render qilinib, `webapp/pics/R-xxx.webp` sifatida saqlanadi (taxminan 800×560).
- Savolga `"img": "pics/R-xxx.webp"` maydoni qo'shiladi. `index.html` test ekranida `q.img` bo'lsa rasm ko'rsatiladi, bo'lmasa avvalgidek SVG `PIC`.
- Mashina ranglari, yo'nalishlar va belgilar `pic` maydonidagi bilan aynan bir xil bo'lishi shart, aks holda javob o'zgarib qoladi.

## Keyin qilinadiganlar
- Zaxira: admin panelda CSV yuklab olish.
- GitHub Actions orqali avtomatik tekshiruv.
- Telegram'da qo'lda sinov ro'yxati: Stars to'lovi, eslatma, taklif, aksiya, savolga Reply.
- Click/Payme orqali to'lov va tariflar. Buning uchun foydalanuvchida YaTT yoki MChJ bo'lishi kerak.
- Rus tili.

## Foydalanuvchi bajarishi kerak bo'lgan ishlar
- @BotFather'da `/revoke` qilish, yangi tokenni Cloudflare'dagi `BOT_TOKEN`ga qo'yish, keyin `/setup` ni ochish.
- Admin panelda hujjatlar uchun loyiha egasi va aloqa ma'lumotini kiritish, kanal aksiyasini sozlash.
- Rasmli savollarni instruktorga ko'rsatib tekshirtirish.
