# Rasmli savollar uchun 3D rasmlar

`questions.json` dagi `pic` (t: "x" yoki "road") spec'idan `webapp/pics/R-xxx.webp` (800×560) chiziladi.
Mashinalar — `webapp/models` (CC BY 4.0, CREDITS.md), belgilar — `webapp/belgilar.js`. Tashqi rasm ishlatilmaydi.

    python3 tools/rasm-render/run.py            # hammasi
    python3 tools/rasm-render/run.py R-051      # bittasi

Yangi savol qo'shilganda unga `"img": "pics/R-xxx.webp"` yozing; ilova rasmni ko'rsatadi, bo'lmasa SVG `PIC` ishlaydi.

## Blender: yuqori sifatli original sahna (sinov)

Blender 4.3 va Node.js bilan, alohida AI rasm yaratish xizmatlarisiz:

    blender -b -t 8 --python tools/rasm-render/blender_cross.py -- R-010 /tmp/R-010.png

Generator `questions.json` dagi mavjud `pic` ma'lumotlari va repozitoriydagi
Malibu modelidan foydalanadi (muallif va litsenziya: `webapp/models/CREDITS.md`).
Hozircha ikki tasmali to'rt tomonli chorraha, yengil avtomobillar, gorizontal
tramvay relslari va 2.1, 2.4, 2.5 imtiyoz belgilari qo'llab-quvvatlanadi.
To'g'ri yo'l sahnalarida ikki yoki uch tasma, bir tomonlama harakat, uzluksiz
chiziq, piyodalar o'tish joyi, 5.16 belgisi va orqaga harakat yo'nalishi ham bor.
Boshqa maketlar va tartibga solinadigan chorrahalar ataylab rad etiladi: ular
uchun alohida sahna shabloni kerak. Belgilar o'qilishi uchun kamera tomonga
qaratilgan, joylashuvi esa tegishli yo'l yondashuvida.

Mos savollarni ro'yxatlash va ommaviy sinov renderi (asl rasmlar o'zgarmaydi):

    python3 tools/rasm-render/batch_blender.py --out /tmp/rasm-review --list
    python3 tools/rasm-render/batch_blender.py --out /tmp/rasm-review --jobs 2

Har bir yangi shablonni qoida bilan vizual solishtirgandan keyin rasmlarni
ommaviy almashtirish tavsiya etiladi.
