# Rasmli savollar uchun 3D rasmlar

`questions.json` dagi `pic` (t: "x" yoki "road") spec'idan `webapp/pics/R-xxx.webp` (800×560) chiziladi.
Mashinalar — `webapp/models` (CC BY 4.0, CREDITS.md), belgilar — `webapp/belgilar.js`. Tashqi rasm ishlatilmaydi.

    python3 tools/rasm-render/run.py            # hammasi
    python3 tools/rasm-render/run.py R-051      # bittasi

Yangi savol qo'shilganda unga `"img": "pics/R-xxx.webp"` yozing; ilova rasmni ko'rsatadi, bo'lmasa SVG `PIC` ishlaydi.
