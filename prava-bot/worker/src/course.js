// Savollar mavzu bo'yicha bo'limlarga va taxminan 10 savollik darslarga bo'linadi.
// Bo'limdagi darslar ketma-ket ochiladi (oldingisidan 80% olinsa). Har bo'limning 1-darsi bepul.
export const LESSON_SIZE = 10;
export const PASS = 0.8;

const UNITS = [
  { id: "u1", icon: "🚦", color: "#2563eb", title: "Yo'lga ilk qadam", desc: "Asosiy tushunchalar, haydovchi, piyoda va yo'lovchi vazifalari",
    topics: ["Umumiy qoidalar", "Haydovchilarning umumiy vazifalari", "Xavfsizlik", "Individual harakatlanish vositalari", "Yo'l-transport hodisasi", "YTH",
      "Piyodalarning majburiyatlari", "Yo'lovchilarning majburiyatlari", "Birinchi yordam"] },
  { id: "u2", icon: "🚨", color: "#dc2626", title: "Ishoralar va maxsus transport", desc: "Svetofor, tartibga soluvchi, ogohlantiruvchi ishoralar",
    topics: ["Maxsus transport vositalari", "Maxsus transport", "Svetofor va tartibga soluvchi ishoralari", "Svetofor", "Tartibga soluvchi",
      "Ogohlantiruvchi va avariya ishoralari", "Signallar"] },
  { id: "u3", icon: "🛣", color: "#7c3aed", title: "Harakatlanish", desc: "Manyovr, joylashuv, tezlik, quvib o'tish, to'xtash",
    topics: ["Harakatlanishni boshlash va manyovr", "Manyovr", "Qatnov qismida joylashuv", "Harakatlanish tezligi", "Tezlik", "Quvib o'tish", "To'xtash va to'xtab turish"] },
  { id: "u4", icon: "✖️", color: "#ea580c", title: "Chorrahalar va o'tish joylari", desc: "Kim birinchi o'tadi? Piyodalar va temir yo'l",
    topics: ["Chorrahalarda harakatlanish", "Chorrahalar", "Tartibga solingan chorrahalar", "Tartibga solinmagan chorrahalar", "Piyodalar o'tish joylari va bekatlar", "Piyodalar",
      "Yo'nalishli transport tasmasi", "Temir yo'l kesishmalari", "Temir yo'l", "Rasmli: chorrahalar", "Piyodalar va o'tish joylari", "Jamoat transporti va tramvay"] },
  { id: "u5", icon: "🌙", color: "#0891b2", title: "Maxsus sharoitlar", desc: "Magistral, dahalar, tunda yurish, shatak, odam va yuk tashish",
    topics: ["Avtomagistrallarda harakatlanish", "Magistral", "Turar joy dahalarida harakatlanish", "Tik balandlik va nishabliklar", "Yo'l sharoiti",
      "Yo'nalishli transport vositalarining imtiyozlari", "Tashqi yoritish asboblari", "Chiroqlar", "Shatakka olish", "Boshqarishni o'rgatish", "Odam tashish", "Yuk tashish",
      "Velosiped, moped, aravalar va hayvonlar", "Rasmli: yo'l holatlari", "Mansabdor shaxslar majburiyatlari", "Raqam va taniqlik belgilari", "Avtomagistrallar va turar joy dahalari"] },
  { id: "u6", icon: "⚠️", color: "#ca8a04", title: "Yo'l belgilari", desc: "Ogohlantiruvchi, taqiqlovchi, buyuruvchi va boshqa belgilar",
    topics: ["Belgilar", "Ogohlantiruvchi belgilar", "Imtiyoz belgilari", "Taqiqlovchi belgilar", "Buyuruvchi belgilar", "Axborot-ko'rsatgich belgilari", "Servis belgilari",
      "Qo'shimcha axborot belgilari", "Rasmli: belgilar", "Yo'l belgilari"] },
  { id: "u7", icon: "〰️", color: "#16a34a", title: "Yo'l chiziqlari", desc: "Gorizontal va tik chiziqlar",
    topics: ["Yo'l chiziqlari", "Tik chiziqlar"] },
  { id: "u8", icon: "🔧", color: "#475569", title: "Texnik holat", desc: "Nosozliklar, transport toifalari",
    topics: ["Texnik holat", "Tormoz tizimi", "Boshqaruv qurilmasi", "Tashqi yoritgichlar", "Oyna tozalagichlar", "G'ildiraklar va shinalar", "Dvigatel", "Boshqa qismlar",
      "Transport toifalari", "Texnik holat va nosozliklar", "Transport toifalari va hujjatlar"] },
];

export function buildCourse(questions, { keyPrefix = "", allFree = false } = {}) {
  const byTopic = new Map();
  questions.forEach(q => { if (!byTopic.has(q.t)) byTopic.set(q.t, []); byTopic.get(q.t).push(q); });
  const used = new Set(), units = [];
  for (const u of UNITS) {
    const list = [];
    for (const t of u.topics) if (byTopic.has(t)) { list.push(...byTopic.get(t)); used.add(t); }
    units.push({ ...u, list });
  }
  // ro'yxatda yo'q mavzu qolsa — oxirgi bo'limga (hech bir savol yo'qolmasin)
  for (const [t, qs] of byTopic) if (!used.has(t)) units[units.length - 1].list.push(...qs);
  return units.map(u => {
    const n = Math.max(1, Math.round(u.list.length / LESSON_SIZE)), lessons = [];
    for (let i = 0; i < n; i++) {
      const part = u.list.slice(Math.round(i * u.list.length / n), Math.round((i + 1) * u.list.length / n));
      const cnt = new Map(); part.forEach(q => cnt.set(q.t, (cnt.get(q.t) || 0) + 1));
      const title = [...cnt].sort((a, b) => b[1] - a[1])[0][0];
      lessons.push({ key: `${keyPrefix}${u.id}-${i + 1}`, title, ids: part.map(q => String(q.id)), free: allFree || i === 0 });
    }
    return { id: u.id, icon: u.icon, color: u.color, title: u.title, desc: u.desc, lessons };
  });
}
