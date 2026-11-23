// Rasmli savollar uchun o'zimiz chizadigan rasmlar (SVG). Hech qanday tashqi rasm ishlatilmaydi.
// window.PIC(spec):
//   { t: "x", main: "h"|"v"|null, tram: true, stop: "S", cars: [{ c: "red", from: "S", go: "straight"|"left"|"right", kind: "car"|"amb"|"tram" }], signs: { S: "2.4", W: "2.1" } }
//   { t: "signs", list: ["2.1", "2.4", ...] }   — raqamlangan belgilar qatori
//   { t: "sign", code: "3.24" }                  — bitta katta belgi
(() => {
  const W = 400, H = 300, CX = 200, CY = 150, R = 42;            // R — yo'l yarim kengligi
  const COL = { red: "#e53935", blue: "#1e63d6", green: "#22b14c", yellow: "#f5c400", white: "#f4f4f4", black: "#222", orange: "#f57c00" };
  const ANG = { S: 0, W: 90, N: 180, E: 270 };
  const rot = (x, y, a) => { const r = a * Math.PI / 180, dx = x - CX, dy = y - CY; return [CX + dx * Math.cos(r) - dy * Math.sin(r), CY + dx * Math.sin(r) + dy * Math.cos(r)]; };
  const sign = (code, x, y, s) => { const g = window.ROADSIGN && ROADSIGN(code); return g ? g.replace("<svg", `<svg x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}"`) : ""; };

  function car(c, x, y, a) {
    const col = COL[c.c] || c.c || "#888", amb = c.kind === "amb";
    const body = amb ? "#fafafa" : col, L = amb ? 44 : 38, Wd = 21;
    const blink = side => `<circle cx="${side * (Wd / 2 - 2)}" cy="${-L / 2 + 3}" r="3.2" fill="#ffb300"><animate attributeName="opacity" values="1;1;0;0" dur="0.8s" repeatCount="indefinite"/></circle>
      <circle cx="${side * (Wd / 2 - 2)}" cy="${L / 2 - 3}" r="2.6" fill="#ffb300"><animate attributeName="opacity" values="1;1;0;0" dur="0.8s" repeatCount="indefinite"/></circle>`;
    return `<g transform="translate(${x} ${y}) rotate(${a}) scale(1.25)">
      <rect x="${-Wd / 2 + 1.5}" y="${-L / 2 + 3}" width="${Wd}" height="${L}" rx="6" fill="rgba(0,0,0,.25)"/>
      <rect x="${-Wd / 2}" y="${-L / 2}" width="${Wd}" height="${L}" rx="6" fill="${body}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
      <rect x="${-Wd / 2 + 3}" y="${-L / 2 + 8}" width="${Wd - 6}" height="7" rx="2" fill="#1d2733"/>
      <rect x="${-Wd / 2 + 3.5}" y="${-L / 2 + 16}" width="${Wd - 7}" height="${L - 28}" rx="3" fill="rgba(255,255,255,.18)"/>
      <rect x="${-Wd / 2 + 3}" y="${L / 2 - 9}" width="${Wd - 6}" height="5" rx="2" fill="#1d2733"/>
      <circle cx="-6" cy="${-L / 2 + 1}" r="2.4" fill="#fff8c4"/><circle cx="6" cy="${-L / 2 + 1}" r="2.4" fill="#fff8c4"/>
      ${amb ? `<rect x="-3" y="${-4}" width="6" height="14" fill="#e53935"/><rect x="-7" y="0" width="14" height="6" fill="#e53935"/>
        <rect x="-7" y="${-L / 2 + 16}" width="14" height="4" rx="2" fill="#1e63d6"><animate attributeName="fill" values="#1e63d6;#9ec5ff;#1e63d6" dur="0.5s" repeatCount="indefinite"/></rect>` : ""}
      ${c.go === "left" ? blink(-1) : c.go === "right" ? blink(1) : ""}
    </g>`;
  }
  function tram(x, y, a) {
    return `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-13" y="-60" width="26" height="120" rx="8" fill="#f2c200" stroke="#9a7a00"/>
      ${[-44, -24, -4, 16, 36].map(v => `<rect x="-10" y="${v}" width="20" height="12" rx="2" fill="#2b3440"/>`).join("")}
      <rect x="-9" y="-58" width="18" height="6" rx="2" fill="#2b3440"/><circle cx="-6" cy="-60" r="2.4" fill="#fff8c4"/><circle cx="6" cy="-60" r="2.4" fill="#fff8c4"/></g>`;
  }
  // yo'nalish strelkasi: janubdan kelayotgan (shimolga ketayotgan) mashina uchun chiziladi va burab qo'yiladi
  function arrow(go, a, col, x = CX + R / 2) {
    const y0 = CY + R + 4;
    const d = go === "right" ? `M${x} ${y0 + 20} L${x} ${CY + R / 2 + 12} Q${x} ${CY + R / 2} ${x + 14} ${CY + R / 2} L${CX + R + 40} ${CY + R / 2}`
      : go === "left" ? `M${x} ${y0 + 20} L${x} ${CY} Q${x} ${CY - R / 2} ${x - 22} ${CY - R / 2} L${CX - R - 40} ${CY - R / 2}`
      : `M${x} ${y0 + 20} L${x} ${CY - R - 40}`;
    return `<path d="${d}" transform="rotate(${a} ${CX} ${CY})" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".55" marker-end="url(#ah-${col.slice(1)})"/>`;
  }

  function cross(s) {
    const cols = new Set((s.cars || []).map(c => COL[c.c] || "#888"));
    let o = `<defs>${[...cols, "#f2c200", "#fafafa"].map(c => `<marker id="ah-${c.slice(1)}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="${c}"/></marker>`).join("")}</defs>`;
    o += `<rect width="${W}" height="${H}" fill="#7cb342"/>`;
    // trotuarlar va yo'llar
    o += `<rect x="0" y="${CY - R - 8}" width="${W}" height="${2 * R + 16}" fill="#cfd3d6"/><rect x="${CX - R - 8}" y="0" width="${2 * R + 16}" height="${H}" fill="#cfd3d6"/>`;
    o += `<rect x="0" y="${CY - R}" width="${W}" height="${2 * R}" fill="#5b6168"/><rect x="${CX - R}" y="0" width="${2 * R}" height="${H}" fill="#5b6168"/>`;
    // o'rta chiziqlar (chorrahadan tashqarida) va to'xtash chiziqlari
    const dash = (x1, y1, x2, y2, solid) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="2.5" ${solid ? "" : `stroke-dasharray="12 10"`}/>`;
    const solidH = s.main === "h", solidV = s.main === "v";
    o += dash(0, CY, CX - R - 6, CY, solidH) + dash(CX + R + 6, CY, W, CY, solidH) + dash(CX, 0, CX, CY - R - 6, solidV) + dash(CX, CY + R + 6, CX, H, solidV);
    for (const d of ["S", "W", "N", "E"]) { const a = ANG[d], [x1, y1] = rot(CX, CY + R + 6, a), [x2, y2] = rot(CX + R, CY + R + 6, a); o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="3"/>`; }
    if (s.tram) for (const off of [-10, 10]) o += `<line x1="0" y1="${CY + off - 3}" x2="${W}" y2="${CY + off - 3}" stroke="#9aa0a6" stroke-width="1.6"/><line x1="0" y1="${CY + off + 3}" x2="${W}" y2="${CY + off + 3}" stroke="#9aa0a6" stroke-width="1.6"/>`;
    // strelkalar, transport, belgilar
    for (const c of s.cars || []) if (c.kind !== "tram") o += arrow(c.go || "straight", ANG[c.from], COL[c.c] || "#888");
    for (const c of s.cars || []) {
      const a = ANG[c.from];
      if (c.kind === "tram") { const [x, y] = rot(CX, CY + R + 78, a); o += arrow("straight", a, "#f2c200", CX + 10) + tram(...rot(CX + 10, CY + R + 70, a), a); continue; }
      const [x, y] = rot(CX + R / 2, CY + R + 33, a); o += car(c, x, y, a);
    }
    for (const [d, code] of Object.entries(s.signs || {})) { const [x, y] = rot(CX + R + 24, CY + R + 26, ANG[d]); o += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 18}" stroke="#555" stroke-width="2"/>` + sign(code, x, y, 34); }
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="pic">${o}</svg>`;
  }
  function signs(list) {
    const n = list.length, cw = 110, w = n * cw + 20;
    return `<svg viewBox="0 0 ${w} 150" xmlns="http://www.w3.org/2000/svg" class="pic"><rect width="${w}" height="150" rx="12" fill="#fff"/>` +
      list.map((c, i) => sign(c, 20 + i * cw + cw / 2 - 10, 62, 86) + `<text x="${20 + i * cw + cw / 2 - 10}" y="138" text-anchor="middle" font-family="Arial" font-size="24" font-weight="800" fill="#222">${i + 1}</text>`).join("") + `</svg>`;
  }
  window.PIC = s => !s ? "" : s.t === "x" ? cross(s) : s.t === "signs" ? signs(s.list) : s.t === "sign"
    ? `<svg viewBox="0 0 300 200" xmlns="http://www.w3.org/2000/svg" class="pic"><rect width="300" height="200" rx="12" fill="#fff"/>${sign(s.code, 150, 100, 160)}</svg>` : "";
})();
