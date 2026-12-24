/*
 * Pannello "Calore" per Home Assistant: pagina principale + una pagina per
 * contabilizzatore, pensato per smartphone. Nessuna dipendenza esterna.
 *
 * Installazione: vedi README ("Pannello per smartphone").
 * Aggiungendo ?demo all'indirizzo mostra dati di esempio.
 */

const SUFFIX = {
  energy: "energia",
  power: "potenza",
  flow: "portata",
  t_in: "temperatura_mandata",
  t_out: "temperatura_ritorno",
  // ingressi impulsi del contabilizzatore (contatori acqua dell'appartamento)
  water_hot: "acqua_calda",
  water_cold: "acqua_fredda",
};

const WEATHER = {
  "clear-night": ["🌙", "Sereno"], cloudy: ["☁️", "Nuvoloso"], fog: ["🌫️", "Nebbia"],
  hail: ["🌨️", "Grandine"], lightning: ["🌩️", "Temporale"],
  "lightning-rainy": ["⛈️", "Temporale"], partlycloudy: ["⛅", "Poco nuvoloso"],
  pouring: ["🌧️", "Pioggia forte"], rainy: ["🌦️", "Pioggia"], snowy: ["❄️", "Neve"],
  "snowy-rainy": ["🌨️", "Nevischio"], sunny: ["☀️", "Sereno"], windy: ["💨", "Ventoso"],
  "windy-variant": ["💨", "Ventoso"], exceptional: ["⚠️", "Allerta"],
};

const ICON = {
  home: '<path d="M3 11.2 12 3l9 8.2V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="currentColor" stroke="none"/>',
  building: '<path d="M5 21V8l7-4 7 4v13M3 21h18M9 11h2M13 11h2M9 15h2M13 15h2M11 21v-3h2v3"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  bolt: '<path d="M13 3 5 13.5h6L10.5 21 19 10h-6z"/>',
  battery: '<path d="M3 8h15v8H3zM18 10.5h2.5v3H18"/>',
  alert: '<path d="M12 4 2.5 20h19zM12 10v5M12 17.6v.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  heat: '<path d="M7 4c-2 3 2 5 0 8s2 5 0 8M12 4c-2 3 2 5 0 8s2 5 0 8M17 4c-2 3 2 5 0 8s2 5 0 8"/>',
  flow: '<path d="M3 8c3-3 5 3 9 0s6 3 9 0M3 13c3-3 5 3 9 0s6 3 9 0M3 18c3-3 5 3 9 0s6 3 9 0"/>',
  thermo: '<path d="M12 3a2 2 0 0 0-2 2v9.5a4 4 0 1 0 4 0V5a2 2 0 0 0-2-2z"/><circle cx="12" cy="17" r="1.6" fill="currentColor"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  lock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/>',
  chart: '<path d="M4 20h16M7 16v-5M12 16V7M17 16v-8"/>',
  drop: '<path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11z"/>',
};
const icon = (name, cls = "") =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (v, digits = 0) =>
  v == null || Number.isNaN(v)
    ? "—"
    : v.toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "always" });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MONTHS = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 3, 4, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}


// ---- pompa di calore: costo del kWh termico prodotto
// Fasce ARERA: F1 lun-ven 8-19; F2 lun-ven 7-8 e 19-23, sab 7-23;
// F3 lun-sab 23-7, domenica e festivi nazionali tutto il giorno.
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
function isHoliday(d) {
  const md = `${d.getMonth() + 1}-${d.getDate()}`;
  if (["1-1", "1-6", "4-25", "5-1", "6-2", "8-15", "11-1", "12-8", "12-25", "12-26"].includes(md)) return true;
  const em = easter(d.getFullYear());
  em.setDate(em.getDate() + 1); // lunedì dell'Angelo
  return d.getMonth() === em.getMonth() && d.getDate() === em.getDate();
}
function band(d) {
  const wd = d.getDay(), h = d.getHours();
  if (wd === 0 || isHoliday(d)) return "F3";
  if (h < 7 || h >= 23) return "F3";
  if (wd === 6) return "F2";
  return h >= 8 && h < 19 ? "F1" : "F2";
}
const BAND_COLOR = { F1: "#ef6b4a", F2: "#f5b53f", F3: "#3fb37f", F0: "#5b8def", PUN: "#0e9aa7" };

// Galletti MCP 032 H0 (R407C). COP dalle tabelle di resa del manuale tecnico
// (cap. 5.1 e 5.2: potenza resa / potenza assorbita totale inclusa pompa),
// con interpolazione bilineare tra temperatura dell'aria e dell'acqua prodotta.
// In riscaldamento si applicano i coefficienti di sbrinamento del cap. 5.4
// (-5 °C 0,91; 0 °C 0,90; 5 °C 0,94; oltre 5 °C 1). Fuori tabella si usa il bordo.
const HP_DEFAULT = { name: "Galletti MCP 032 H0", water_heat: 40, water_cool: 7, min_cop: 1 };
const HP_TABLE = {
  heat: {
    air: [-10, -5, 0, 7, 15, 20, 25, 30, 35],
    water: [30, 35, 40, 45, 50, 55, 60], // temperatura acqua in uscita, salto 5 K
    cop: [[3.188, 3.389, 3.701, 4.274, 4.875, 5.077, 5.144, 5.138, 5.202], [2.922, 3.099, 3.374, 3.886, 4.423, 4.608, 4.672, 4.663, 4.726], [2.677, 2.834, 3.077, 3.524, 4.003, 4.171, 4.23, 4.221, 4.28], [2.455, 2.592, 2.801, 3.191, 3.613, 3.77, 3.822, 3.815, 3.868], [2.249, 2.369, 2.551, 2.885, 3.255, 3.397, 3.446, 3.44, 3.489], [2.06, 2.164, 2.319, 2.606, 2.927, 3.057, 3.1, 3.097, 3.143], [1.886, 1.975, 2.107, 2.351, 2.631, 2.745, 2.786, 2.782, 2.824]],
  },
  cool: {
    air: [20, 25, 30, 35, 40, 45],
    water: [5, 6, 7, 8, 9, 10, 11, 18],
    cop: [[3.996, 3.565, 3.156, 2.778, 2.43, 2.107], [4.073, 3.635, 3.218, 2.832, 2.475, 2.147], [4.149, 3.702, 3.278, 2.886, 2.52, 2.187], [4.227, 3.772, 3.339, 2.94, 2.568, 2.226], [4.3, 3.837, 3.399, 2.99, 2.612, 2.264], [4.374, 3.902, 3.458, 3.042, 2.657, 2.304], [4.444, 3.965, 3.513, 3.093, 2.701, 2.343], [4.648, 4.146, 3.677, 3.238, 2.835, 2.462]],
  },
  defrost: { air: [-5, 0, 5, 5.01], k: [0.91, 0.9, 0.94, 1] },
};
function interp1(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  }
  return ys[ys.length - 1];
}
function hpCop(hp, air, mode) {
  const t = HP_TABLE[mode === "cool" ? "cool" : "heat"];
  const water = mode === "cool" ? hp.water_cool : hp.water_heat;
  const col = t.water.map((_, r) => interp1(t.air, t.cop[r], air));
  let cop = interp1(t.water, col, water);
  if (mode !== "cool") cop *= interp1(HP_TABLE.defrost.air, HP_TABLE.defrost.k, air);
  return Math.max(hp.min_cop, cop);
}

const STYLE = `
:host{display:block;height:100vh;height:100dvh;overflow-y:auto;box-sizing:border-box;
  background:linear-gradient(180deg,#dcefff 0%,#eaf5ff 45%,#dbeeff 100%);
  color:#0f1b3d;font-family:Roboto,"Segoe UI",system-ui,sans-serif;
  -webkit-tap-highlight-color:transparent;
  padding:calc(env(safe-area-inset-top) + 4px) 12px calc(env(safe-area-inset-bottom) + 12px)}
*{box-sizing:border-box}
#root{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.card{background:#fff;border-radius:20px;padding:16px 18px;box-shadow:0 2px 10px rgba(40,90,150,.10)}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.ic{width:26px;height:26px;flex:none}
h1{font-size:26px;margin:0;font-weight:800;display:flex;align-items:center;gap:10px}
h1 .ic{width:34px;height:34px;color:#3d6f9e}
h2{font-size:21px;margin:4px 4px -2px;font-weight:800}
.muted{color:#55617a}
.center{text-align:center}
.date{font-size:15px;font-weight:500}
.clock{font-size:44px;font-weight:800;line-height:1.1;margin-top:4px}
.weather{display:flex;align-items:center;justify-content:center;gap:10px}
.weather .emo{font-size:40px;line-height:1}
.weather .t{font-size:25px;font-weight:800;line-height:1.15;white-space:nowrap}
.small{font-size:13px}
.big{font-size:52px;font-weight:800;line-height:1.1;margin:4px 0}
.label{font-size:19px;font-weight:700}
.status{display:flex;align-items:center;gap:8px;font-weight:700;font-size:17px}
.heat{color:#f97316}.cool{color:#2b8cf0}.idle{color:#7a869c}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.tile{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;
  padding:10px 3px 8px;border-radius:14px;cursor:pointer;border:0;font:inherit;color:inherit;
  width:100%;min-width:0}
.tile:active{transform:scale(.96)}
.tile .ic.b{width:28px;height:28px;color:#3d5f80}
.tile .n{font-size:13px;font-weight:800;text-align:center;line-height:1.15;
  overflow-wrap:anywhere;min-height:30px;display:flex;align-items:center}
.tile.off{background:rgba(255,255,255,.35);border:1.5px dashed #a9b7c9;box-shadow:none;color:#7b8798;cursor:default}
.tile.off .ic.b{color:#7b8798}
.tile .pw{font-size:11.5px;color:#55617a;white-space:nowrap}
.tile{position:relative}
.tile .st{position:absolute;top:4px;right:4px;display:flex}
.tile .st .ic{width:15px;height:15px;stroke-width:2.6}
.tile.ok{background:#22c55e;box-shadow:0 2px 10px rgba(40,90,150,.18)}
.tile.warn{background:#fbbf24;box-shadow:0 2px 10px rgba(40,90,150,.18)}
.tile.ok,.tile.warn,.tile.ok .pw,.tile.warn .pw,.tile.ok .ic.b,.tile.warn .ic.b{color:#0b1530}
.tile.err{background:#b91c1c;box-shadow:0 2px 10px rgba(40,90,150,.18)}
.tile.err,.tile.err .pw,.tile.err .ic.b{color:#fff}
.keys{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;font-size:12px;color:#55617a}
.keys i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-2px}
.keys .ic{width:13px;height:13px;margin-right:3px;vertical-align:-2px;stroke-width:2.4;color:#0f1b3d}
.health{display:flex;flex-direction:column;gap:10px;margin-top:10px}
.health>div{display:flex;align-items:center;gap:12px}
.health .ic{width:26px;height:26px}
.health .k{font-size:13.5px;color:#55617a;line-height:1.2}
.health .v{font-size:17px;font-weight:700;line-height:1.25}
.c-ok{color:#15803d}.c-warn{color:#a16207}.c-err{color:#b91c1c}.c-off{color:#7a869c}
.head{display:flex;align-items:center;gap:12px}
.head button{background:none;border:0;padding:6px;color:inherit;cursor:pointer;display:flex}
.head .ic{width:30px;height:30px}
.head button.hb{background:#fff;border-radius:14px;padding:9px;color:#3d6f9e;box-shadow:0 2px 10px rgba(40,90,150,.14)}
.head button.hb:active{transform:scale(.94)}
.head .t{font-size:26px;font-weight:800;line-height:1.1}
.badge{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:16px}
.dot{width:10px;height:10px;border-radius:50%;background:#22c55e}
.dot.off{background:#ef4444}
.datebar{display:flex;align-items:center;gap:14px;font-size:18px}
.datebar .ic{color:#3d5f80}
.datebar .h{margin-left:auto;font-size:24px;font-weight:800;padding-left:16px;border-left:1.5px solid #d5dce6}
.metric{display:flex;align-items:center;gap:12px;padding:14px}
.metric .ic{width:32px;height:32px;color:#3d5f80}
.metric .sep{align-self:stretch;width:1.5px;background:#d5dce6}
.metric .k{font-size:14.5px;line-height:1.2}
.metric .v{font-size:22px;font-weight:800;margin-top:4px;white-space:nowrap}
.energy{display:grid;grid-template-columns:1fr 1fr;margin-top:12px}
.energy.one{grid-template-columns:1fr}
.energy>div{display:flex;align-items:center;gap:12px}
.energy>div+div{border-left:1.5px solid #d5dce6;padding-left:14px}
.energy .ic{width:34px;height:34px}
.energy .v{font-size:22px;font-weight:800;white-space:nowrap}
.chart{width:100%;height:auto;display:block;margin-top:6px}
.chart text{font-size:11px;fill:#55617a;font-family:inherit}
.legend{display:flex;justify-content:center;gap:22px;font-size:13px;margin-top:4px}
.legend i{display:inline-block;width:14px;height:10px;border-radius:2px;margin-right:6px}
.empty{padding:26px 0;text-align:center;color:#7a869c;font-size:14px}
.homebtn{position:sticky;bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:2;box-shadow:0 4px 14px rgba(20,45,80,.35);background:#2f4a6b;color:#fff;border:0;border-radius:16px;padding:13px;font:inherit;
  font-size:20px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer}
.foot{text-align:center;font-size:13px;color:#55617a}
.total{display:flex;align-items:center;gap:12px}
.total>div{flex:1;min-width:0}
.yearbtn{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;border:0;cursor:pointer;
  background:#eaf3fd;color:#2f4a6b;border-radius:16px;padding:12px 12px 10px;font:inherit;font-size:13px;font-weight:700}
.yearbtn .ic{width:30px;height:30px}
.yearbtn:active{transform:scale(.96)}
.mini{padding:12px 14px}
.mini .k{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:700}
.mini .k .ic{width:22px;height:22px}
.mini .k .mo{font-weight:500;color:#55617a}
.mini .v{font-size:24px;font-weight:800;margin-top:4px;white-space:nowrap}
.water{color:#0ea5b7}
.yearnav{display:flex;align-items:center;justify-content:center;gap:18px;font-size:22px;font-weight:800}
.yearnav button{background:#fff;border:0;border-radius:12px;width:40px;height:40px;cursor:pointer;
  display:flex;align-items:center;justify-content:center;color:#2f4a6b;box-shadow:0 2px 8px rgba(40,90,150,.10)}
.yearnav button:disabled{opacity:.35;cursor:default}
.ych{min-height:262px}
.yearnav .ic{width:24px;height:24px}
.flip{transform:scaleX(-1)}
.sum{font-size:14px;margin-top:2px}
.hp .head2{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.elnow{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:8px;font-size:14.5px;color:#55617a;
  background:#eef4fb;border:0;border-radius:11px;padding:7px 10px;font-family:inherit;cursor:pointer;text-align:left}
.elnow:active{transform:scale(.98)}
.elnow .go{margin-left:2px;color:#3d6f9e}
.pnav{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:8px;font-size:15px;font-weight:800}
.pnav span{min-width:150px;text-align:center}
.pnav button{background:#eef4fb;border:0;border-radius:10px;width:34px;height:34px;cursor:pointer;color:#0f1b3d;display:flex;align-items:center;justify-content:center}
.pnav button:disabled{opacity:.35;cursor:default}
.pnav .ic{width:20px;height:20px}
.pnav .ic.flip{transform:scaleX(-1)}
.perf .warn{display:flex;gap:8px;align-items:flex-start;background:#fff4d6;box-shadow:inset 0 0 0 1.5px #f0bf45;border-radius:12px;padding:8px 10px;margin:6px 0;font-size:12.5px;line-height:1.35;color:#5b4300}
.perf .warn .ic{width:20px;height:20px;color:#a16207;flex:none;margin-top:1px}
.row3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.cost .hint{display:flex;gap:8px;align-items:flex-start;border-radius:12px;padding:8px 10px;margin-top:10px;font-size:13.5px;line-height:1.35}
.cost .hint .ic{width:20px;height:20px;flex:none;margin-top:1px}
.cost .hint.good{background:#e8f8ee;color:#14532d}.cost .hint.good .ic{color:#15803d}
.cost .hint.bad{background:#fff4d6;color:#5b4300}.cost .hint.bad .ic{color:#a16207}
.cost .hint.same{background:#eef4fb;color:#33415c}.cost .hint.same .ic{color:#3d6f9e}
.cost .note{font-size:12px;color:#7a869c;margin-top:8px;line-height:1.35}
.cost .energy .v{font-size:21px}
.bill .tot{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:2px}
.bill .tot .big{font-size:40px;margin:0}
.bill .now{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0 6px;text-align:center}
.bill .now .k{font-size:12px;color:#55617a}
.bill .now .v{font-size:19px;font-weight:800;white-space:nowrap}
.bill .parts{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:center;font-size:13.5px;color:#55617a;border-top:1.5px solid #e3e9f1;padding-top:8px}
.bill .parts b{color:#0f1b3d}
.bill .note{font-size:12px;color:#7a869c;margin-top:6px;line-height:1.35}
.row3 .mini{padding:12px 6px}.row3 .v{font-size:19px;font-weight:800;white-space:nowrap}.row3 .k{font-size:12.5px;color:#55617a}
.elnow .ic{width:17px;height:17px;color:#3b82d6}
.elnow b{color:#0f1b3d}
.perf .peak{font-size:13.5px;color:#55617a;margin:2px 0 6px;text-align:center}
.perf .peak b{color:#0f1b3d}
.seg{display:inline-flex;background:#e6eef8;border-radius:11px;padding:3px;gap:2px}
.seg button{border:0;background:none;font:inherit;font-size:13px;font-weight:700;color:#55617a;padding:6px 11px;border-radius:9px;cursor:pointer;white-space:nowrap}
.seg button.on{background:#fff;color:#0f1b3d;box-shadow:0 1px 4px rgba(40,90,150,.22)}
.perf .now{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0 4px;text-align:center}
.perf .now .k{font-size:12px;color:#55617a}
.perf .now .v{font-size:20px;font-weight:800;white-space:nowrap}
.perf .note{font-size:12px;color:#7a869c;margin-top:6px;line-height:1.35}
.hp .now{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0 4px;text-align:center}
.hp .now .k{font-size:12px;color:#55617a}
.hp .now .v{font-size:20px;font-weight:800;white-space:nowrap}
.hp .bandtag{display:inline-block;padding:1px 7px;border-radius:8px;font-size:12px;font-weight:800;color:#0b1530}
.hp .chart rect[data-hp]{cursor:pointer}
.hp .legend{gap:14px;flex-wrap:wrap}.hp .legend span{white-space:nowrap}
.hp .note{font-size:12px;color:#7a869c;margin-top:6px;line-height:1.35}
@media(max-width:360px){.clock{font-size:38px}.big{font-size:44px}.metric .v,.energy .v,.mini .v{font-size:19px}}
`;

class CalorePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div id="root"></div>`;
    this._root = this.shadowRoot.getElementById("root");
    this._config = {};
    this._page = null;
    this._charts = {};
    this._month = {};
    this._years = {};
    this._myears = {};
    this._year = new Date().getFullYear();
    this._sig = "";
    this._wx = {};
    this._hpSel = null;
    this._perf = {};
    // scelte di chi guarda, ricordate su questo dispositivo
    this._tariffSel = this._saved("tariff");
    this._perfSel = this._saved("perf") || "day";
    this._perfOff = 0;
    this._elp = {};
    this._bill = {};
    this._pun = {};
    this._cost = {};
    this._demo = new URLSearchParams(window.location.search).has("demo");
    this._root.addEventListener("click", (ev) => {
      const yr = ev.target.closest("[data-year]");
      if (yr && !yr.disabled) {
        this._year = parseInt(yr.dataset.year, 10);
        this._update(true);
        return;
      }
      const tf = ev.target.closest("[data-tariff]");
      if (tf) {
        this._tariffSel = tf.dataset.tariff;
        this._hpSel = null;
        this._save("tariff", this._tariffSel);
        this._update(true);
        return;
      }
      const po = ev.target.closest("[data-poff]");
      if (po && !po.disabled) {
        this._perfOff = Math.min(0, (this._perfOff || 0) + parseInt(po.dataset.poff, 10));
        this._update(true);
        return;
      }
      const pf = ev.target.closest("[data-perf]");
      if (pf) {
        this._perfSel = pf.dataset.perf;
        this._perfOff = 0;
        this._save("perf", this._perfSel);
        this._update(true);
        return;
      }
      const hp = ev.target.closest("[data-hp]");
      if (hp) {
        const i = parseInt(hp.dataset.hp, 10);
        this._hpSel = this._hpSel === i ? null : i;
        this._update(true);
        return;
      }
      const el = ev.target.closest("[data-go]");
      if (el) this._go(el.dataset.go);
    });
  }

  _saved(key) {
    try { return window.localStorage.getItem(`calore.${key}`); } catch (e) { return null; }
  }
  _save(key, value) {
    try { window.localStorage.setItem(`calore.${key}`, value); } catch (e) { /* non indispensabile */ }
  }

  // ---- proprietà impostate da Home Assistant
  set panel(p) {
    this._panel = p;
    this._config = (p && p.config) || {};
    if (this._config.demo) this._demo = true;
    this._update();
  }
  set route(r) {
    const page = ((r && r.path) || "").replace(/^\/+|\/+$/g, "") || "";
    if (page !== (this._page || "")) {
      this._page = page || null;
      this.scrollTop = 0;
      this._update();
    }
  }
  set hass(h) {
    this._hass = h;
    this._update();
  }
  set narrow(_) {}

  connectedCallback() {
    this._timer = setInterval(() => this._update(), 20000);
    this._update();
  }
  disconnectedCallback() {
    clearInterval(this._timer);
  }

  // ---- dati
  get _meters() {
    return this._config.meters || [];
  }
  _entity(m, key) {
    if (m.entities && m.entities[key]) return m.entities[key];
    if (key === "cooling") {
      // presente solo sui contatori caldo/freddo
      const id = `sensor.${m.id}_energia_raffrescamento`;
      return this._hass && this._hass.states[id] ? id : null;
    }
    return SUFFIX[key] ? `sensor.${m.id}_${SUFFIX[key]}` : null;
  }
  _state(m, key) {
    const id = this._entity(m, key);
    return id && this._hass ? this._hass.states[id] : undefined;
  }
  _num(m, key) {
    if (this._demo) return this._demoValue(m, key);
    const st = this._state(m, key);
    if (!st) return null;
    let v = parseFloat(st.state);
    if (Number.isNaN(v)) return null;
    if (key === "power" && (st.attributes.unit_of_measurement || "W") === "W") v /= 1000;
    return v;
  }
  _online(m) {
    if (this._demo) return true;
    const st = this._state(m, "power");
    return !!st && st.state !== "unavailable";
  }
  // stato di salute: "off" non collegato, "ok", "warn" batteria scarica, "err" errore
  _health(m) {
    const i = Math.max(0, this._meters.indexOf(m));
    if (this._demo) {
      const battery = i === 3 || i === 6, errors = i === 6 ? ["Errore temporaneo"] : [];
      return { level: errors.length ? "err" : battery ? "warn" : "ok", battery, days: 3650 + i * 40, errors };
    }
    const hs = (this._hass && this._hass.states) || {};
    const on = (suffix) => (hs[`binary_sensor.${m.id}_${suffix}`] || {}).state === "on";
    const num = (suffix) => {
      const st = hs[`sensor.${m.id}_${suffix}`];
      const v = st ? parseFloat(st.state) : NaN;
      return Number.isNaN(v) ? null : v;
    };
    const known = !!hs[`binary_sensor.${m.id}_batteria_scarica`];
    const errors = [];
    if (on("errore_permanente")) errors.push("Errore permanente");
    if (on("errore_temporaneo")) errors.push("Errore temporaneo");
    const flags = num("flag_di_errore");
    if (flags) errors.push(`Codice errore ${flags}`);
    const battery = known ? on("batteria_scarica") : null;
    const level = !this._online(m) ? "off" : errors.length ? "err" : battery ? "warn" : "ok";
    return { level, battery, days: num("tempo_di_accensione"), errors };
  }
  _demoValue(m, key) {
    const i = Math.max(0, this._meters.indexOf(m));
    const wob = Math.sin(Date.now() / 60000 + i);
    return {
      power: [3.2, 2.4, 1.9, 4.1, 2.8, 3.2, 1.0][i % 7] + wob * 0.1,
      flow: 0.42 - i * 0.03,
      t_in: 42.5 + i,
      t_out: 35.9 + i * 0.6,
      energy: 1248 + i * 310,
      cooling: 386 + i * 45,
      water_hot: 41.27 + i * 3.1,
      water_cold: 96.84 + i * 5.7,
    }[key];
  }
  // lettura del contatore meccanico = totale impulsi + scostamento iniziale (config)
  _waterReading(m, key) {
    // lettura allineata al contatore fisico, se il servizio la pubblica
    const aligned = !this._demo && this._hass && this._hass.states[`number.${m.id}_${SUFFIX[key]}_lettura_reale`];
    if (aligned && !Number.isNaN(parseFloat(aligned.state))) return parseFloat(aligned.state);
    const v = this._num(m, key);
    if (v == null) return null;
    const off = (m.water_offset || {})[key === "water_hot" ? "hot" : "cold"] || 0;
    return v + off;
  }
  _mode(m) {
    const p = Math.abs(this._num(m, "power") || 0);
    if (p < 0.05) return "idle";
    const a = this._num(m, "t_in"), b = this._num(m, "t_out");
    return a != null && b != null && a < b ? "cool" : "heat";
  }

  _go(page) {
    this._page = page || null;
    this.scrollTop = 0;
    if (this._panel && this._panel.url_path) {
      const base = `/${this._panel.url_path}`;
      window.history.pushState(null, "", (page ? `${base}/${page}` : base) + window.location.search);
      window.dispatchEvent(new CustomEvent("location-changed"));
    }
    this._update();
  }

  // ---- grafici (statistiche a lungo termine di Home Assistant)
  // energia delle ultime 24 ore, un valore per ora
  async _loadCharts(m) {
    const slot = (this._charts[m.id] = this._charts[m.id] || {});
    if (slot.loading || (slot.at && Date.now() - slot.at < 300000)) return;
    slot.loading = true;
    try {
      const now = new Date();
      const hours = [];
      const h0 = new Date(now); h0.setMinutes(0, 0, 0);
      for (let k = 23; k >= 0; k--) hours.push(new Date(h0.getTime() - k * 3600000));
      const hkey = (d) => Math.floor(d.getTime() / 3600000);
      const hourly = { heat: {}, cool: {} };
      if (this._demo) {
        hours.forEach((d) => {
          const hr = d.getHours();
          const bump = (c0, w, a) => a * Math.exp(-((hr - c0) ** 2) / (2 * w * w));
          hourly.heat[hkey(d)] = 0.5 + bump(7, 1.5, 3.5) + bump(19, 2, 4.2);
        });
      } else if (this._hass) {
        const ids = { heat: this._entity(m, "energy"), cool: this._entity(m, "cooling") };
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period", start_time: hours[0].toISOString(),
          statistic_ids: Object.values(ids).filter(Boolean), period: "hour", types: ["change"],
          units: { energy: "kWh" },
        });
        for (const name of Object.keys(ids)) {
          for (const r of (ids[name] && res[ids[name]]) || []) {
            hourly[name][hkey(new Date(r.start))] = Math.max(0, r.change || 0);
          }
        }
      }
      const pick = (map) => hours.map((d) => map[hkey(d)] || 0);
      slot.data = { hours, hourHeat: pick(hourly.heat), hourCool: pick(hourly.cool) };
      slot.at = Date.now();
    } catch (err) {
      console.error("calore-panel: statistiche non disponibili", err);
      slot.at = Date.now() - 240000; // riprova tra un minuto
    } finally {
      slot.loading = false;
      this._update(true);
    }
  }

  // consumi mese per mese di un anno, per un solo contatore
  async _loadMeterYear(m, year) {
    const id = `${m.id}|${year}`;
    const s = (this._myears[id] = this._myears[id] || {});
    const current = year === new Date().getFullYear();
    if (s.loading || (s.at && (!current || Date.now() - s.at < 600000))) return;
    s.loading = true;
    try {
      const out = { heat: Array(12).fill(0), cool: Array(12).fill(0), hot: Array(12).fill(0), cold: Array(12).fill(0) };
      if (this._demo) {
        out.heat = [610, 520, 380, 150, 20, 0, 0, 0, 0, 90, 340, 250];
        out.cool = [0, 0, 0, 0, 40, 210, 330, 300, 120, 0, 0, 0];
        out.hot = [2.1, 2.0, 2.2, 1.9, 1.7, 1.4, 1.2, 1.0, 1.5, 1.8, 2.0, 1.6];
        out.cold = [4.3, 4.1, 4.4, 4.2, 4.6, 5.2, 5.8, 4.9, 4.5, 4.2, 4.1, 3.3];
      } else {
        const map = { energy: "heat", cooling: "cool", water_hot: "hot", water_cold: "cold" };
        const pairs = Object.keys(map).map((k) => [this._entity(m, k), map[k]]).filter(([e]) => e);
        const res = await this._stats(pairs.map(([e]) => e), new Date(year, 0, 1), new Date(year + 1, 0, 1));
        for (const [e, series] of pairs) {
          for (const r of res[e] || []) {
            const d = new Date(r.start);
            if (d.getFullYear() === year) out[series][d.getMonth()] += Math.max(0, r.change || 0);
          }
        }
      }
      s.data = out;
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: consumi annuali del contatore non disponibili", err);
      s.at = Date.now() - 540000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  async _stats(ids, start, end) {
    ids = ids.filter(Boolean);
    if (!ids.length || !this._hass) return {};
    const msg = {
      type: "recorder/statistics_during_period", start_time: start.toISOString(),
      statistic_ids: ids, period: "month", types: ["change"],
      units: { energy: "kWh", volume: "m³" },
    };
    if (end) msg.end_time = end.toISOString();
    return this._hass.callWS(msg);
  }

  // consumi del mese in corso, per contatore
  async _loadMonth() {
    const s = this._month;
    if (s.loading || (s.at && Date.now() - s.at < 300000)) return;
    s.loading = true;
    try {
      const now = new Date();
      const keys = ["energy", "cooling", "water_hot", "water_cold"];
      const per = {};
      if (this._demo) {
        this._meters.forEach((m, i) => {
          per[m.id] = { energy: 180 + i * 25, cooling: 0, water_hot: 1.8 + i * 0.2, water_cold: 3.9 + i * 0.4 };
        });
      } else {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const ids = this._meters.flatMap((m) => keys.map((k) => this._entity(m, k)));
        const res = await this._stats(ids, start);
        for (const m of this._meters) {
          per[m.id] = {};
          for (const k of keys) {
            const rows = res[this._entity(m, k)];
            per[m.id][k] = rows && rows.length ? rows.reduce((t, r) => t + Math.max(0, r.change || 0), 0) : null;
          }
        }
      }
      s.data = per;
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: consumi mensili non disponibili", err);
      s.at = Date.now() - 240000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  // consumi mese per mese di un anno, sommati su tutti i contatori
  async _loadYear(year) {
    const s = (this._years[year] = this._years[year] || {});
    const current = year === new Date().getFullYear();
    if (s.loading || (s.at && (!current || Date.now() - s.at < 600000))) return;
    s.loading = true;
    try {
      const out = { heat: Array(12).fill(0), cool: Array(12).fill(0), hot: Array(12).fill(0), cold: Array(12).fill(0) };
      const has = { heat: false, cool: false, hot: false, cold: false };
      if (this._demo) {
        out.heat = [610, 520, 380, 150, 20, 0, 0, 0, 0, 90, 340, 560];
        out.cool = [0, 0, 0, 0, 40, 210, 330, 300, 120, 0, 0, 0];
        out.hot = [14, 13, 14, 12, 11, 9, 8, 6, 10, 12, 13, 15];
        out.cold = [30, 28, 31, 30, 33, 38, 42, 35, 32, 30, 29, 31];
        Object.keys(has).forEach((k) => (has[k] = true));
      } else {
        const map = { energy: "heat", cooling: "cool", water_hot: "hot", water_cold: "cold" };
        const pairs = this._meters.flatMap((m) => Object.keys(map).map((k) => [this._entity(m, k), map[k]]))
          .filter(([id]) => id);
        const res = await this._stats(pairs.map(([id]) => id), new Date(year, 0, 1), new Date(year + 1, 0, 1));
        for (const [id, series] of pairs) {
          for (const r of res[id] || []) {
            const d = new Date(r.start);
            if (d.getFullYear() !== year) continue;
            out[series][d.getMonth()] += Math.max(0, r.change || 0);
            has[series] = true;
          }
        }
      }
      s.data = { ...out, has };
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: consumi annuali non disponibili", err);
      s.at = Date.now() - 540000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  // istogramma di 12 mesi, serie impilate
  _yearChart(series, unit, digits = 0) {
    const tot = Array.from({ length: 12 }, (_, i) => series.reduce((t, s) => t + (s.values[i] || 0), 0));
    const top = Math.max(...tot);
    if (!(top > 0)) return `<div class="empty">Nessun consumo registrato in questo anno</div>`;
    const W = 340, H = 160, L = 32, R = 4, T = 10, B = 22;
    const max = niceMax(top);
    const y = (v) => T + (1 - v / max) * (H - T - B);
    const slotW = (W - L - R) / 12, bw = slotW * 0.62;
    let out = "";
    for (let k = 0; k <= 4; k++) {
      const v = (max * k) / 4;
      out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e9f1"/>` +
        `<text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${fmt(v, Number.isInteger(max / 4) ? 0 : 1)}</text>`;
    }
    for (let i = 0; i < 12; i++) {
      const cx = L + slotW * (i + 0.5);
      let base = 0;
      for (const s of series) {
        const v = s.values[i] || 0;
        if (v > 0) {
          const y0 = y(base), y1 = y(base + v);
          out += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, y0 - y1).toFixed(1)}" rx="1.5" fill="${s.color}"/>`;
        }
        base += v;
      }
      out += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${MONTHS[i].charAt(0)}</text>`;
    }
    const legend = series.length > 1
      ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join("")}</div>`
      : "";
    const sum = tot.reduce((a, b) => a + b, 0);
    return `<div class="sum muted">Totale anno: <b>${fmt(sum, digits)} ${unit}</b></div>
      <div class="small muted">${unit}</div><svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>${legend}`;
  }

  // istogramma generico: serie impilate oppure affiancate
  _bars(labels, series, { unit, digits = 0, stacked = false, empty = "Nessun consumo registrato finora" }) {
    const n = labels.length;
    const tops = labels.map((_, i) => stacked
      ? series.reduce((t, sr) => t + (sr.values[i] || 0), 0)
      : Math.max(...series.map((sr) => sr.values[i] || 0)));
    const top = Math.max(...tops);
    if (!(top > 0)) return `<div class="empty">${empty}</div>`;
    const W = 340, H = 160, L = 32, R = 4, T = 10, B = 22;
    const max = niceMax(top), step = max / 4;
    const dec = Number.isInteger(step) ? 0 : step >= 1 ? 1 : step >= 0.1 ? 2 : 3;
    const y = (v) => T + (1 - v / max) * (H - T - B);
    const slotW = (W - L - R) / n;
    const bw = stacked ? slotW * 0.66 : (slotW * 0.8) / series.length;
    let out = "";
    for (let k = 0; k <= 4; k++) {
      const v = step * k;
      out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e9f1"/>` +
        `<text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${fmt(v, dec)}</text>`;
    }
    for (let i = 0; i < n; i++) {
      const cx = L + slotW * (i + 0.5);
      let base = 0;
      series.forEach((sr, k) => {
        const v = sr.values[i] || 0;
        if (v > 0) {
          const x0 = stacked ? cx - bw / 2 : cx - (bw * series.length) / 2 + k * bw;
          const y0 = y(stacked ? base : 0), y1 = y((stacked ? base : 0) + v);
          out += `<rect x="${x0.toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw - (stacked ? 0 : 0.8)).toFixed(1)}" height="${Math.max(1.5, y0 - y1).toFixed(1)}" rx="1.5" fill="${sr.color}"/>`;
        }
        base += v;
      });
      if (labels[i]) out += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${labels[i]}</text>`;
    }
    const legend = series.length > 1
      ? `<div class="legend">${series.map((sr) => `<span><i style="background:${sr.color}"></i>${sr.name}</span>`).join("")}</div>`
      : "";
    const sum = tops.reduce((a, b) => a + b, 0);
    const total = stacked || series.length === 1 ? sum : series.reduce((t, sr) => t + sr.values.reduce((a, b) => a + (b || 0), 0), 0);
    return `<div class="sum muted">Totale: <b>${fmt(total, digits)} ${unit}</b></div>
      <div class="small muted">${unit}</div><svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>${legend}`;
  }


  // ---- pompa di calore
  // previsioni orarie di oggi e domani da Open-Meteo (gratuito, senza chiave)
  async _loadForecast() {
    const s = this._wx;
    if (s.loading || (s.at && Date.now() - s.at < 1800000)) return;
    const c = (this._hass && this._hass.config) || {};
    const lat = this._config.latitude ?? c.latitude, lon = this._config.longitude ?? c.longitude;
    if ((lat == null || lon == null) && !this._demo) return; // si riprova quando arriva hass
    s.loading = true;
    try {
      if (lat == null || lon == null) throw new Error("posizione non disponibile");
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        "&hourly=temperature_2m,relative_humidity_2m&forecast_days=2&timezone=auto";
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
      const j = await r.json();
      s.data = j.hourly.time.map((t, i) => {
        const [d, h] = t.split("T");
        const [y, mo, da] = d.split("-").map(Number);
        return { at: new Date(y, mo - 1, da, parseInt(h, 10)), temp: j.hourly.temperature_2m[i], rh: j.hourly.relative_humidity_2m[i] };
      });
      s.source = "Open-Meteo";
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: previsioni meteo non disponibili", err);
      // ripiego: previsione oraria dell'entità meteo di Home Assistant
      const wid = this._config.weather || (this._hass && Object.keys(this._hass.states).find((k) => k.startsWith("weather.")));
      if (!this._demo && wid) {
        try {
          const res = await this._hass.callWS({
            type: "call_service", domain: "weather", service: "get_forecasts",
            service_data: { type: "hourly" }, target: { entity_id: wid }, return_response: true,
          });
          const fc = ((res.response || {})[wid] || {}).forecast || [];
          if (fc.length) {
            s.data = fc.map((f) => {
              const at = new Date(f.datetime); at.setMinutes(0, 0, 0);
              return { at, temp: f.temperature, rh: f.humidity };
            });
            s.source = (this._hass.states[wid].attributes.friendly_name || wid) + " (Open-Meteo non disponibile)";
          }
        } catch (e2) {
          console.error("calore-panel: previsione dell'entità meteo non disponibile", e2);
        }
      }
      if (this._demo) {
        const d0 = new Date(); d0.setHours(0, 0, 0, 0);
        s.data = Array.from({ length: 48 }, (_, i) => {
          const h = i % 24;
          return { at: new Date(d0.getTime() + i * 3600000), temp: 4 + (i >= 24 ? 1.5 : 0) + 5 * Math.sin(((h - 9) / 24) * 2 * Math.PI), rh: 85 - 20 * Math.sin(((h - 9) / 24) * 2 * Math.PI) };
        });
        s.source = "dati di esempio";
      }
      s.at = Date.now() - 1740000; // riprova Open-Meteo tra un minuto
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  // valore in kW di un'entità di potenza (in W o in kW), null se non disponibile
  _kw(entity) {
    const st = entity && this._hass ? this._hass.states[entity] : null;
    const v = st ? parseFloat(st.state) : NaN;
    if (Number.isNaN(v)) return null;
    return (st.attributes.unit_of_measurement || "kW") === "W" ? v / 1000 : v;
  }

  // tariffa mostrata: scelta di chi guarda, altrimenti tariff.default, altrimenti a fasce
  _tariffMode() {
    const sel = this._tariffSel || (this._config.tariff || {}).default;
    return sel === "mono" ? "mono" : sel === "pun" ? "pun" : "bands";
  }

  // Rendimento reale della pompa di calore: energia termica misurata dai
  // contabilizzatori divisa per l'energia elettrica assorbita (heat_pump.energy).
  // intervalli mostrati nel riquadro del rendimento.
  // view: "hour" (24 ore), "day" (30 giorni / mese), "year" (gen-dic).
  // off = 0 periodo corrente; -1, -2... periodi precedenti (giorno, mese, anno).
  _perfWindow(view, off, now) {
    const H = 3600000;
    if (view === "hour") {
      let slots, label;
      if (off === 0) {
        const h0 = new Date(now); h0.setMinutes(0, 0, 0);
        slots = Array.from({ length: 24 }, (_, k) => new Date(h0.getTime() - (23 - k) * H));
        label = "Ultime 24 ore";
      } else {
        const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off);
        slots = Array.from({ length: 24 }, (_, k) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), k));
        label = cap(d0.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "long" }));
      }
      return { slots, label, stat: "hour", key: (d) => Math.floor(d.getTime() / H),
        end: (d) => new Date(d.getTime() + H), tick: (d) => (d.getHours() % 4 ? "" : String(d.getHours()).padStart(2, "0")),
        name: (d) => `${String(d.getHours()).padStart(2, "0")}:00` };
    }
    if (view === "day") {
      let slots, label;
      if (off === 0) {
        slots = Array.from({ length: 30 }, (_, k) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (29 - k)));
        label = "Ultimi 30 giorni";
      } else {
        const m0 = new Date(now.getFullYear(), now.getMonth() + off, 1);
        const n = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
        slots = Array.from({ length: n }, (_, k) => new Date(m0.getFullYear(), m0.getMonth(), k + 1));
        label = cap(m0.toLocaleDateString("it-IT", { month: "long", year: "numeric" }));
      }
      return { slots, label, stat: "day", key: (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        end: (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1),
        tick: (d, k) => (off === 0 ? (k % 5 === 4 ? String(d.getDate()) : "") : (d.getDate() === 1 || d.getDate() % 5 === 0 ? String(d.getDate()) : "")),
        name: (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}` };
    }
    const y = now.getFullYear() + off;
    return { slots: Array.from({ length: 12 }, (_, k) => new Date(y, k, 1)), label: String(y), stat: "month",
      key: (d) => `${d.getFullYear()}-${d.getMonth()}`, end: (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
      tick: (d) => MONTHS[d.getMonth()], name: (d) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
  }

  async _loadPerf(view, off) {
    const id = `${view}|${off}`;
    const s = (this._perf[id] = this._perf[id] || {});
    // i periodi passati non cambiano più: si rileggono di rado
    if (s.loading || (s.at && Date.now() - s.at < (off === 0 ? 600000 : 3600000))) return;
    const eEl = (this._config.heat_pump || {}).energy;
    if (!this._demo && (!eEl || !this._hass)) return;
    s.loading = true;
    try {
      const now = new Date();
      const w = this._perfWindow(view, off, now);
      const slots = w.slots, H = 3600000;
      // per la media mobile servono anche le 24 ore prima del primo intervallo
      const lead = view === "hour" ? Array.from({ length: 24 }, (_, k) => new Date(slots[0].getTime() - (24 - k) * H)) : [];
      const all = [...lead, ...slots];
      const el = {}, th = {}, known = {}, rows = {};
      const base = this._demo ? 0 : parseFloat((this._config.heat_pump || {}).base_load) || 0;
      const meters = this._meters;
      if (this._demo) {
        all.forEach((d, i) => {
          if (d > now) return;
          const wv = view === "hour" ? 0.25 + 0.9 * Math.max(0, Math.sin(((d.getHours() - 4) / 24) * 2 * Math.PI)) ** 2 + (d.getHours() > 17 ? 0.6 : 0)
            : view === "day" ? 0.7 + 0.3 * Math.sin(i / 3) : [1, 0.9, 0.7, 0.35, 0.1, 0.25, 0.4, 0.38, 0.15, 0.3, 0.7, 0.95][d.getMonth()];
          const e = (view === "hour" ? 2.4 : view === "day" ? 46 : 1250) * wv;
          el[w.key(d)] = e; known[w.key(d)] = true;
          th[w.key(d)] = e * (3.3 + 0.5 * Math.sin(i / 2.3 + 1));
        });
        meters.forEach((m) => { rows[m.id] = all.length; });
      } else {
        const ids = meters.map((m) => [m, [this._entity(m, "energy"), this._entity(m, "cooling")].filter(Boolean)]);
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period", start_time: all[0].toISOString(),
          end_time: w.end(slots[slots.length - 1]).toISOString(),
          statistic_ids: [eEl, ...ids.flatMap(([, e]) => e)], period: w.stat, types: ["change"], units: { energy: "kWh" },
        });
        for (const r of res[eEl] || []) {
          const k = w.key(new Date(r.start));
          el[k] = (el[k] || 0) + Math.max(0, r.change || 0);
          known[k] = true;
        }
        for (const [m, list] of ids) {
          const seen = {};
          for (const e of list) {
            for (const r of res[e] || []) {
              const k = w.key(new Date(r.start));
              th[k] = (th[k] || 0) + Math.max(0, r.change || 0);
              seen[k] = true;
            }
          }
          rows[m.id] = seen; // intervalli in cui il contabilizzatore ha trasmesso
        }
      }
      // base_load (W): carichi fissi sullo stesso contatore ma estranei
      // all'impianto (luci scale ecc.), tolti in proporzione alle ore trascorse
      const net = (d) => {
        const e = el[w.key(d)] || 0;
        if (!(e > 0) || !(base > 0)) return e;
        const end = Math.min(now.getTime(), w.end(d).getTime());
        return Math.max(0, e - (base / 1000) * Math.max(0, (end - d.getTime()) / H));
      };
      const pack = (list) => ({
        el: list.map(net), th: list.map((d) => th[w.key(d)] || 0), known: list.map((d) => !!known[w.key(d)]),
      });
      const cur = pack(slots);
      // contabilizzatori che non hanno trasmesso per tutto il periodo utile
      const useful = slots.filter((d, i) => cur.known[i] && d <= now);
      const missing = this._demo ? [] : meters.filter((m) => {
        const seen = rows[m.id] || {};
        const got = useful.filter((d) => seen[w.key(d)]).length;
        return useful.length > 0 && got < useful.length * 0.9;
      }).map((m) => m.name);
      s.data = { ...cur, slots, lead: pack(lead), label: w.label, missing, sending: meters.length - missing.length, win: w };
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: rendimento della pompa di calore non disponibile", err);
      s.at = Date.now() - (off === 0 ? 540000 : 3540000);
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  _perfCard(now) {
    const view = ["hour", "day", "year"].includes(this._perfSel) ? this._perfSel : "day";
    const off = this._perfOff || 0;
    const eEl = (this._config.heat_pump || {}).energy;
    const w = this._perfWindow(view, off, now);
    const head = `<div class="head2"><div class="label">Rendimento e consumo elettrico</div>
      <div class="seg" role="group" aria-label="Periodo">
        <button data-perf="hour" class="${view === "hour" ? "on" : ""}">24 ore</button>
        <button data-perf="day" class="${view === "day" ? "on" : ""}">30 giorni</button>
        <button data-perf="year" class="${view === "year" ? "on" : ""}">Anno</button>
      </div></div>
      <div class="pnav">
        <button data-poff="-1" aria-label="Periodo precedente">${icon("chevron", "flip")}</button>
        <span>${esc(w.label)}</span>
        <button data-poff="1" aria-label="Periodo successivo" ${off >= 0 ? "disabled" : ""}>${icon("chevron")}</button>
      </div>`;
    if (!this._demo && !eEl) {
      return `<div class="card hp perf">${head}<div class="empty">In attesa del contatore elettrico della pompa di calore.<br>
        Quando è installato, indica la sua entità di energia in <i>heat_pump.energy</i>.</div></div>`;
    }
    this._loadPerf(view, off);
    const d = (this._perf[`${view}|${off}`] || {}).data;
    if (!d) return `<div class="card hp perf">${head}<div class="empty">Caricamento…</div></div>`;
    // Tutto si calcola da quando esiste la misura elettrica: il calore
    // misurato prima non ha un consumo con cui confrontarlo.
    let first = d.known.indexOf(true);
    if (first < 0) first = d.slots.length;
    const sumFrom = (a) => a.reduce((t, v, i) => (i >= first ? t + v : t), 0);
    const totEl = sumFrom(d.el), totTh = sumFrom(d.th);
    const periodName = view === "hour" ? (off ? "in questo giorno" : "nelle ultime 24 ore") : view === "day" ? (off ? "in questo mese" : "negli ultimi 30 giorni") : "in questo anno";
    if (!(totEl > 0)) {
      return `<div class="card hp perf">${head}<div class="empty">Nessun consumo elettrico registrato ${periodName}</div></div>`;
    }
    // Linea del rendimento: quello di ciascun intervallo (ora, giorno o mese).
    // Nella vista 24 ore ogni punto è il rendimento di quell'ora: con
    // l'accumulo può oscillare molto, e il valore di riferimento resta il
    // "Rendimento medio" in alto, calcolato su tutte le 24 ore.
    const minEl = view === "hour" ? 0.2 : view === "day" ? 1 : 10;
    const cop = d.el.map((e, i) => (i >= first && d.slots[i] <= now && e >= minEl ? d.th[i] / e : null));
    // picco di potenza media sul quarto d'ora nel mese (quota potenza in bolletta)
    const peakId = (this._config.heat_pump || {}).peak;
    const peak = this._demo ? 9.8 : this._kw(peakId);
    const peakAt = this._demo ? "12/12/2026 07:15" : ((this._hass && this._hass.states[peakId]) || { attributes: {} }).attributes.raggiunto_il;
    const peakLine = peak != null && off === 0
      ? `<div class="peak">Picco del mese nel quarto d'ora: <b>${fmt(peak, 2)} kW</b>${peakAt && peakAt !== "None" ? ` (${esc(peakAt)})` : ""}</div>` : "";
    const warn = d.missing.length
      ? `<div class="warn">${icon("alert")}<div><b>Rendimento non attendibile:</b> alcuni contabilizzatori offline.</div></div>` : "";
    const W = 340, H = 170, L = 30, R = 26, T = 12, B = 24;
    const n = d.slots.length, slotW = (W - L - R) / n, bw = Math.max(2, slotW * 0.7);
    const emax = niceMax(Math.max(...d.el) / 4) * 4;
    const cmax = Math.min(8, Math.max(4, Math.ceil(Math.max(0, ...cop.filter((c) => c != null)))));
    const y = (v) => T + (1 - v / emax) * (H - T - B);
    const yc = (c) => T + (1 - c / cmax) * (H - T - B);
    const estep = emax / 4, edec = Number.isInteger(estep) ? 0 : estep >= 1 ? 1 : 2;
    const C_EL = "#3b82d6", C_COP = "#c2410c";
    let out = "";
    for (let k = 0; k <= 4; k++) {
      const v = estep * k, c = (cmax * k) / 4;
      out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e9f1"/>` +
        `<text x="${L - 4}" y="${y(v) + 4}" text-anchor="end">${fmt(v, edec)}</text>` +
        `<text x="${W - R + 4}" y="${y(v) + 4}" style="fill:${C_COP}">${fmt(c, Number.isInteger(c) ? 0 : 1)}</text>`;
    }
    d.slots.forEach((t, i) => {
      const cx = L + slotW * (i + 0.5), e = d.el[i];
      if (e > 0) {
        out += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y(e).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, H - B - y(e)).toFixed(1)}" rx="1" fill="${C_EL}"><title>${d.win.name(t)} · ${fmt(e, 1)} kWh elettrici · ${fmt(d.th[i], 1)} kWh termici${cop[i] != null ? ` · rendimento ${fmt(cop[i], 2)}` : ""}</title></rect>`;
      }
      const label = d.win.tick(t, i);
      if (label) out += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle">${label}</text>`;
    });
    // linea del rendimento, interrotta dove manca il dato
    let seg = [];
    const flush = () => {
      if (seg.length > 1) out += `<polyline points="${seg.join(" ")}" fill="none" stroke="${C_COP}" stroke-width="2" stroke-linejoin="round"/>`;
      seg = [];
    };
    cop.forEach((c, i) => {
      if (c == null) { flush(); return; }
      const cx = (L + slotW * (i + 0.5)).toFixed(1), cy = yc(Math.min(c, cmax)).toFixed(1);
      seg.push(`${cx},${cy}`);
      out += `<circle cx="${cx}" cy="${cy}" r="${view === "hour" ? 2.2 : 2}" fill="${C_COP}"/>`;
    });
    flush();
    const lineName = view === "hour" ? "di ogni ora" : view === "day" ? "di ogni giorno" : "di ogni mese";
    const startNote = first > 0 && first < d.slots.length
      ? ` Dati elettrici disponibili da ${view === "hour" ? `le ${d.win.name(d.slots[first])}` : d.win.name(d.slots[first])}: totali e rendimento medio partono da lì.` : "";
    const baseLoad = parseFloat((this._config.heat_pump || {}).base_load);
    return `<div class="card hp perf">${head}
      <div class="now">
        <div><div class="k">Consumo elettrico</div><div class="v">${fmt(totEl, totEl < 100 ? 1 : 0)} kWh</div></div>
        <div><div class="k">Energia termica</div><div class="v">${fmt(totTh, totTh < 100 ? 1 : 0)} kWh</div></div>
        <div><div class="k">Rendimento medio${view === "hour" ? " 24 ore" : ""}</div><div class="v" style="color:${C_COP}">${totEl >= 1 && totTh > 0 ? fmt(totTh / totEl, 2) : "—"}</div></div>
      </div>
      ${peakLine}
      ${warn}
      <div class="small muted"><span style="color:${C_EL}">kWh elettrici (scala a sinistra)</span> · <span style="color:${C_COP}">rendimento ${lineName} (scala a destra)</span></div>
      <svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>
      <div class="legend"><span><i style="background:${C_EL}"></i>Consumo elettrico</span><span><i style="background:${C_COP};height:3px;vertical-align:3px"></i>Rendimento</span></div>
      <div class="note">Rendimento = energia termica misurata da ${d.sending} contabilizzatori su ${this._meters.length} ÷ energia elettrica della pompa di calore e dei circolatori. ${view === "hour" ? "La linea è il rendimento di ogni singola ora: con l'accumulo può oscillare molto, perché il calore prelevato in un'ora non coincide con quello prodotto. Il rendimento medio in alto è calcolato su tutte le 24 ore." : `La linea è il rendimento ${lineName}.`}${startNote}${baseLoad > 0 ? ` Tolti ${fmt(baseLoad)} W di carichi fissi estranei all'impianto.` : ""}${this._demo ? " Dati di esempio." : ""}</div>
    </div>`;
  }

  // potenza elettrica assorbita nelle ultime 12 ore, un valore ogni 30 secondi
  // (media pesata sul tempo dei valori registrati da Home Assistant)
  async _loadElPower() {
    const s = this._elp;
    if (s.loading || (s.at && Date.now() - s.at < 60000)) return;
    const ePow = (this._config.heat_pump || {}).power;
    if (!this._demo && (!ePow || !this._hass)) return;
    s.loading = true;
    const STEP = 30000;
    try {
      const now = Date.now(), t0 = Math.floor((now - 12 * 3600000) / STEP) * STEP;
      let changes = []; // [istante, kW oppure null se non disponibile]
      if (this._demo) {
        for (let t = t0; t <= now; t += 10000) {
          const ph = ((t / 60000) % 95) / 95;
          changes.push([t, ph < 0.42 ? 5.2 + 0.5 * Math.sin(t / 4e5) + 0.15 * Math.sin(t / 3e4) : 0.12]);
        }
      } else {
        const res = await this._hass.callWS({
          type: "history/history_during_period", start_time: new Date(t0).toISOString(),
          end_time: new Date(now).toISOString(), entity_ids: [ePow],
          minimal_response: true, no_attributes: true, significant_changes_only: false,
        });
        const st = this._hass.states[ePow];
        const k = st && (st.attributes.unit_of_measurement || "kW") === "W" ? 0.001 : 1;
        changes = (res[ePow] || []).map((r) => {
          const v = parseFloat(r.s);
          return [Math.max(t0, (r.lu || r.lc) * 1000), Number.isNaN(v) ? null : v * k];
        });
      }
      // ricampionamento: ogni valore resta valido fino al successivo
      const pts = [];
      let i = 0, cur = null, peak = null;
      for (let t = t0; t < now; t += STEP) {
        const end = Math.min(now, t + STEP);
        let sum = 0, dur = 0, pos = t;
        while (i < changes.length && changes[i][0] <= t) cur = changes[i++][1];
        let k2 = i, v = cur;
        while (pos < end) {
          const next = k2 < changes.length && changes[k2][0] < end ? changes[k2][0] : end;
          if (v != null) { sum += v * (next - pos); dur += next - pos; if (peak == null || v > peak) peak = v; }
          pos = next;
          if (k2 < changes.length && changes[k2][0] < end) v = changes[k2++][1];
        }
        pts.push([t, dur > 0 ? sum / dur : null]);
      }
      s.data = { pts, peak, step: STEP };
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: potenza elettrica non disponibile", err);
      s.at = Date.now() - 30000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  _elPage(now) {
    this._loadElPower();
    const hpc = this._config.heat_pump || {};
    const cur = this._demo ? 5.6 : this._kw(hpc.power);
    const ed = this._elp.data;
    const pts = ed ? ed.pts.filter((q) => q[1] != null) : null;
    let body = `<div class="empty">Caricamento…</div>`, stats = "";
    if (pts && pts.length < 2) body = `<div class="empty">Nessun dato nelle ultime 12 ore</div>`;
    if (pts && pts.length >= 2) {
      const W = 340, H = 200, L = 30, R = 8, T = 12, B = 24, STEP = ed.step;
      const t1 = now.getTime(), t0 = t1 - 12 * 3600000;
      const top = Math.max(...pts.map((q) => q[1]));
      const max = niceMax(top / 4) * 4, step = max / 4;
      const dec = Number.isInteger(step) ? 0 : step >= 1 ? 1 : 2;
      const x = (t) => Math.min(W - R, Math.max(L, L + ((t - t0) / (t1 - t0)) * (W - L - R)));
      const y = (v) => T + (1 - v / max) * (H - T - B);
      let out = "";
      for (let k = 0; k <= 4; k++) {
        out += `<line x1="${L}" x2="${W - R}" y1="${y(step * k)}" y2="${y(step * k)}" stroke="#e3e9f1"/>` +
          `<text x="${L - 4}" y="${y(step * k) + 4}" text-anchor="end">${fmt(step * k, dec)}</text>`;
      }
      const tick = new Date(t0); tick.setMinutes(0, 0, 0); tick.setHours(tick.getHours() + 1);
      for (; tick.getTime() <= t1; tick.setHours(tick.getHours() + 1)) {
        if (tick.getHours() % 2) continue;
        const tx = x(tick.getTime());
        out += `<line x1="${tx}" x2="${tx}" y1="${T}" y2="${H - B}" stroke="#eef2f7"/>` +
          `<text x="${tx}" y="${H - 8}" text-anchor="middle">${String(tick.getHours()).padStart(2, "0")}</text>`;
      }
      // linea a gradini, interrotta dove il dato manca
      let line = "", area = "", prev = null, startX = null;
      const close = () => {
        if (startX != null) area += `L${x(prev + STEP).toFixed(1)},${H - B} L${startX},${H - B} Z `;
        startX = null;
      };
      for (const [t, v] of pts) {
        const xa = x(t).toFixed(1), xb = x(t + STEP).toFixed(1), yy = y(Math.min(v, max)).toFixed(1);
        const joined = prev != null && t - prev <= STEP;
        if (!joined) { close(); startX = xa; area += `M${xa},${yy} `; }
        line += `${joined ? "L" : "M"}${xa},${yy} L${xb},${yy} `;
        area += `L${xa},${yy} L${xb},${yy} `;
        prev = t;
      }
      close();
      out += `<path d="${area}" fill="rgba(59,130,214,.18)"/>` +
        `<path d="${line}" fill="none" stroke="#3b82d6" stroke-width="1.3" stroke-linejoin="round"/>`;
      body = `<div class="small muted">kW · un valore ogni 30 secondi</div><svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>`;
      const mean = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      const onShare = pts.filter((q) => q[1] > 1).length / pts.length;
      stats = `<div class="row3">
          <div class="card mini center"><div class="k">Adesso</div><div class="v">${fmt(cur, 1)} kW</div></div>
          <div class="card mini center"><div class="k">Media 12 ore</div><div class="v">${fmt(mean, 1)} kW</div></div>
          <div class="card mini center"><div class="k">Massimo</div><div class="v">${fmt(ed.peak, 1)} kW</div></div>
        </div>
        <div class="card"><div class="small muted">Sopra 1 kW per il <b>${fmt(onShare * 100)}%</b> del tempo: è la quota in cui la pompa di calore era in funzione. Energia nelle 12 ore: <b>${fmt((mean * pts.length * STEP) / 3600000, 1)} kWh</b>.</div></div>`;
    }
    const peakId = hpc.peak, pk = this._demo ? 9.8 : this._kw(peakId);
    const pkAt = this._demo ? "12/12/2026 07:15" : ((this._hass && this._hass.states[peakId]) || { attributes: {} }).attributes.raggiunto_il;
    return `<div class="head"><button class="hb" data-go="" aria-label="Home">${icon("home")}</button>
        <div><div class="t">Assorbimento elettrico</div><div class="muted">Ultime 12 ore</div></div></div>
      ${stats}
      <div class="card"><div class="label">Potenza assorbita</div>${body}</div>
      ${pk != null ? `<div class="card"><div class="small muted">Picco del mese nel quarto d'ora: <b>${fmt(pk, 2)} kW</b>${pkAt && pkAt !== "None" ? ` (${esc(pkAt)})` : ""}. È il valore su cui si calcola la quota potenza.</div></div>` : ""}
      <div class="foot">Valore pieno del contatore, carichi fissi compresi${this._demo ? " · Dati di esempio" : ""}</div>`;
  }

  // ---- costo del calore per ciascun condomino, dal 1° del mese
  // temperatura esterna ora per ora del mese in corso (Open-Meteo)
  async _pastTemps(now) {
    const c = (this._hass && this._hass.config) || {};
    const lat = this._config.latitude ?? c.latitude, lon = this._config.longitude ?? c.longitude;
    if (lat == null || lon == null) throw new Error("posizione non disponibile");
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&hourly=temperature_2m&past_days=${now.getDate()}&forecast_days=1&timezone=auto`);
    if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    const j = await r.json(), out = new Map();
    j.hourly.time.forEach((t, i) => {
      const [d, h] = t.split("T");
      const [y, mo, da] = d.split("-").map(Number);
      const v = j.hourly.temperature_2m[i];
      if (v != null) out.set(new Date(y, mo - 1, da, parseInt(h, 10)).getTime(), v);
    });
    return out;
  }

  // Per ogni contabilizzatore: kWh del mese e loro costo ora per ora, cioè
  // kWh × prezzo dell'energia in quell'ora ÷ rendimento effettivo
  // dell'impianto misurato in quell'ora. Chi consuma quando l'energia è
  // meno cara e l'impianto rende di più paga meno per ogni kWh. Il rendimento
  // stimato dal costruttore resta solo nel grafico "Costo del kWh termico",
  // che serve a scegliere le ore in cui accendere.
  async _loadCost() {
    const s = this._cost;
    if (s.loading || (s.at && Date.now() - s.at < 900000)) return;
    if (!this._demo && !this._hass) return;
    s.loading = true;
    try {
      const now = new Date(), H = 3600000;
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const per = {};
      let allK = 0, allC = 0;
      if (this._demo) {
        this._meters.forEach((m, i) => {
          const kwh = 310 + i * 55, each = 0.094 + 0.006 * Math.sin(i * 1.7);
          per[m.id] = { kwh, cost: kwh * each };
          allK += kwh; allC += kwh * each;
        });
      } else {
        const hp = { ...HP_DEFAULT, ...(this._config.heat_pump || {}) }, tariff = this._config.tariff || {};
        const val = (v) => {
          if (typeof v === "number") return v;
          const st = typeof v === "string" ? this._hass.states[v] : null;
          const n = st ? parseFloat(st.state) : NaN;
          return Number.isNaN(n) ? null : n;
        };
        const extra = val(tariff.extra) || 0, vat = (val(tariff.vat) || 0) / 100, losses = (val(tariff.losses) || 0) / 100;
        const bandBase = { F1: val(tariff.f1) ?? 0.3, F2: val(tariff.f2) ?? 0.28, F3: val(tariff.f3) ?? 0.25 };
        const list = this._meters.map((m) => [m, this._entity(m, "energy"), this._entity(m, "cooling")]);
        // un giorno in più all'indietro: serve alla finestra di 24 ore del rendimento
        const from = new Date(start.getTime() - 24 * H);
        const stats = (ids, types, units) => this._hass.callWS({
          type: "recorder/statistics_during_period", start_time: from.toISOString(),
          statistic_ids: ids, period: "hour", types, ...(units ? { units } : {}),
        });
        const punEnt = this._punEntity();
        const eEl = (this._config.heat_pump || {}).energy;
        const baseKw = (parseFloat((this._config.heat_pump || {}).base_load) || 0) / 1000;
        const [res, punRes, elRes, temps] = await Promise.all([
          stats(list.flatMap(([, a, b]) => [a, b]).filter(Boolean), ["change"], { energy: "kWh" }),
          punEnt ? stats([punEnt], ["mean"]).catch(() => ({})) : {},
          eEl ? stats([eEl], ["change"], { energy: "kWh" }).catch(() => ({})) : {},
          this._pastTemps(now).catch(() => null), // serve solo dove manca il rendimento misurato
        ]);
        const hk = (r) => Math.floor(new Date(r.start).getTime() / H) * H;
        // PUN di ogni ora: storico del sensore, più le ore di oggi dai suoi attributi
        const pun = new Map();
        for (const r of (punEnt && punRes[punEnt]) || []) if (r.mean != null) pun.set(hk(r), r.mean);
        if (punEnt && this._hass.states[punEnt]) for (const [t, v] of this._punFromAttrs(this._hass.states[punEnt].attributes, now)) pun.set(t, v);
        const sorted = [...pun.values()].sort((a, b) => a - b);
        const scale = sorted.length && sorted[Math.floor(sorted.length / 2)] > 5 ? 0.001 : 1; // €/MWh
        const priceAt = (t) => {
          const p0 = pun.has(t) ? pun.get(t) * scale : bandBase[band(new Date(t))];
          return (p0 * (1 + losses) + extra) * (1 + vat);
        };
        // Rendimento effettivo dell'impianto in ciascuna ora: calore misurato
        // da tutti i contabilizzatori ÷ elettricità assorbita in quell'ora, lo
        // stesso valore della linea nel grafico "Rendimento" a 24 ore.
        const thAll = new Map(), el = new Map();
        for (const [, eHeat, eCool] of list) {
          for (const ent of [eHeat, eCool]) {
            for (const r of (ent && res[ent]) || []) thAll.set(hk(r), (thAll.get(hk(r)) || 0) + Math.max(0, r.change || 0));
          }
        }
        for (const r of (eEl && elRes[eEl]) || []) el.set(hk(r), Math.max(0, Math.max(0, r.change || 0) - baseKw));
        const hourly = (t) => {
          const e = el.get(t), h = thAll.get(t) || 0;
          // tra 1 e 8, come la scala del grafico: evita valori senza senso
          return e >= 0.2 && h > 0 ? Math.min(8, Math.max(1, h / e)) : null;
        };
        // Nelle ore in cui la pompa non ha assorbito (il calore viene
        // dall'accumulo) il rendimento orario non esiste: si usa quello delle
        // 24 ore che terminano in quell'ora.
        const daily = (t) => {
          let e = 0, h = 0, n = 0;
          for (let x = t - 23 * H; x <= t; x += H) if (el.has(x)) { e += el.get(x); h += thAll.get(x) || 0; n++; }
          return n >= 6 && e >= 2 && h > 0 ? h / e : null;
        };
        const measured = (t) => hourly(t) ?? daily(t);
        let lastT = null;
        const tempAt = (t) => { if (temps && temps.has(t)) lastT = temps.get(t); return lastT; };
        let kMeasured = 0, kEstimated = 0;
        for (const [m, eHeat, eCool] of list) {
          let kwh = 0, cost = 0;
          for (const [ent, mode] of [[eHeat, "heat"], [eCool, "cool"]]) {
            for (const r of (ent && res[ent]) || []) {
              const k = Math.max(0, r.change || 0), t = hk(r);
              if (!(k > 0) || t < start.getTime()) continue;
              let cop = measured(t);
              if (cop != null) kMeasured += k;
              else {
                // prima dell'installazione del contatore elettrico: rendimento
                // stimato dalla temperatura esterna
                const air = tempAt(t);
                if (air == null) continue;
                cop = hpCop(hp, air, mode);
                kEstimated += k;
              }
              kwh += k; cost += (k * priceAt(t)) / cop;
            }
          }
          per[m.id] = { kwh, cost };
          allK += kwh; allC += cost;
        }
        s.estimated = kMeasured + kEstimated > 0 ? kEstimated / (kMeasured + kEstimated) : 0;
        if (!(kMeasured + kEstimated > 0) && !temps && !el.size) throw new Error("né rendimento misurato né temperature disponibili");
      }
      s.data = { per, allK, allC, month: now.getMonth() };
      s.error = null;
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: costo per contabilizzatore non disponibile", err);
      s.error = String(err && err.message ? err.message : err);
      s.at = Date.now() - 840000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  _costCard(m, now) {
    this._loadCost();
    const month = now.toLocaleDateString("it-IT", { month: "long" });
    const head = `<div class="label">Costo stimato · ${month}</div><div class="muted">Dal 1° del mese a oggi, IVA inclusa</div>`;
    const d = this._cost.data;
    if (!d || d.month !== now.getMonth()) {
      return `<div class="card cost">${head}<div class="empty">${this._cost.error ? "Stima non disponibile: temperature o consumi orari non raggiungibili" : "Caricamento…"}</div></div>`;
    }
    const me = d.per[m.id];
    if (!me || !(me.kwh > 0)) return `<div class="card cost">${head}<div class="empty">Nessun consumo registrato questo mese</div></div>`;
    const own = me.cost / me.kwh, avg = d.allK > 0 ? d.allC / d.allK : null;
    // quota della bolletta: totale ÷ calore di tutti × il proprio consumo
    const ids = this._billIds(), bst = this._hass && this._hass.states[ids.total];
    const billTot = this._demo ? 374.4 : bst ? parseFloat(bst.state) : NaN;
    const hasBill = !Number.isNaN(billTot) && d.allK > 0;
    const billEach = hasBill ? billTot / d.allK : null;
    const diff = avg ? (own / avg - 1) * 100 : 0;
    const cls = Math.abs(diff) < 1 ? "same" : diff < 0 ? "good" : "bad";
    const hint = {
      same: `${icon("check")}<div>Le tue ore di consumo costano quanto la media del condominio.</div>`,
      good: `${icon("check")}<div>Consumi nelle ore più convenienti: ogni kWh ti costa il <b>${fmt(-diff, 1)}% in meno</b> della media del condominio (${fmt(avg * 100, 1)} c€/kWh).</div>`,
      bad: `${icon("alert")}<div>Ogni kWh ti costa il <b>${fmt(diff, 1)}% in più</b> della media del condominio (${fmt(avg * 100, 1)} c€/kWh). Costa meno scaldare quando l'energia è meno cara e l'aria esterna è più calda: il grafico "Costo del kWh termico" nella pagina iniziale mostra le ore migliori.</div>`,
    }[cls];
    const sending = this._meters.filter((x) => d.per[x.id] && d.per[x.id].kwh > 0).length;
    return `<div class="card cost">${head}
      <div class="energy ${hasBill ? "" : "one"}">
        <div><span class="heat">${icon("bolt")}</span><div><div class="muted">Sulle tue ore di consumo</div><div class="v">${fmt(me.cost, 2)} €</div><div class="small muted">${fmt(own * 100, 1)} c€/kWh</div></div></div>
        ${hasBill ? `<div><span class="cool">${icon("building")}</span><div><div class="muted">Quota della bolletta</div><div class="v">${fmt(billEach * me.kwh, 2)} €</div><div class="small muted">${fmt(billEach * 100, 1)} c€/kWh</div></div></div>` : ""}
      </div>
      <div class="hint ${cls}">${hint}</div>
      <div class="note"><b>Sulle tue ore di consumo</b>: ogni kWh di calore è valutato al prezzo dell'energia di quell'ora diviso il rendimento effettivo dell'impianto in quell'ora (calore misurato ÷ elettricità assorbita).${!this._demo && this._cost.estimated > 0.005 ? ` Il ${fmt(this._cost.estimated * 100)}% dei consumi è precedente al contatore elettrico: lì si usa il rendimento stimato dalla temperatura esterna.` : ""}${sending < this._meters.length ? ` Con solo ${sending} contabilizzatori su ${this._meters.length} che trasmettono, il rendimento misurato è più basso del reale e i costi risultano più alti.` : ""}${hasBill ? ` <b>Quota della bolletta</b>: totale della bolletta elettrica diviso il calore di tutti i contabilizzatori, per i tuoi ${fmt(me.kwh)} kWh; comprende quote fisse e potenza.` : ""} Sono stime indicative, non una ripartizione.${this._demo ? " Dati di esempio." : ""}</div>
    </div>`;
  }

  // ---- bolletta elettrica del mese in corso, fino a questo momento
  // kWh prelevati dall'inizio del mese, suddivisi per fascia
  async _loadBill() {
    const s = this._bill;
    if (s.loading || (s.at && Date.now() - s.at < 600000)) return;
    const eEl = (this._config.heat_pump || {}).energy;
    if (!this._demo && (!eEl || !this._hass)) return;
    s.loading = true;
    try {
      const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), 1);
      const kwh = { F1: 0, F2: 0, F3: 0 };
      let first = null;
      if (this._demo) {
        const days = (now - start) / 86400000;
        kwh.F1 = 11.5 * days; kwh.F2 = 8.4 * days; kwh.F3 = 8.6 * days;
        first = start;
      } else {
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period", start_time: start.toISOString(),
          statistic_ids: [eEl], period: "hour", types: ["change"], units: { energy: "kWh" },
        });
        for (const r of res[eEl] || []) {
          const at = new Date(r.start);
          if (first == null) first = at;
          kwh[band(at)] += Math.max(0, r.change || 0);
        }
      }
      s.data = { kwh, first, month: start.getMonth() };
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: consumi per la bolletta non disponibili", err);
      s.at = Date.now() - 540000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  // Entità del calcolo della bolletta fatto in Home Assistant (sensori "pdc_").
  // Si possono cambiare con la sezione bill: della configurazione.
  _billIds() {
    return {
      total: "sensor.pdc_totale_bolletta", kwh: "sensor.pdc_contatore_mese",
      sale: "sensor.pdc_vendita_consumi", grid: "sensor.pdc_rete_consumi",
      power: "sensor.pdc_quota_potenza", fixed: "sensor.pdc_quota_fissa",
      excise: "sensor.pdc_accise", vat: "sensor.pdc_iva_bolletta",
      previous: "sensor.pdc_totale_mese_precedente",
      ...(this._config.bill || {}),
    };
  }

  // Sezione costruita sui sensori della bolletta: solo gli elementi essenziali,
  // i dettagli delle singole voci restano nella plancia dedicata.
  _billFromSensors(head) {
    const ids = this._billIds(), hs = (this._hass && this._hass.states) || {};
    const st = (k) => hs[ids[k]];
    const num = (k) => {
      const v = st(k) ? parseFloat(st(k).state) : NaN;
      return Number.isNaN(v) ? null : v;
    };
    const attr = (k, a) => {
      const v = st(k) ? parseFloat(st(k).attributes[a]) : NaN;
      return Number.isNaN(v) ? null : v;
    };
    if (this._demo || !st("total")) return null;
    const total = num("total");
    if (total == null) {
      return `<div class="card hp bill">${head}<div class="empty">In attesa della prima lettura del calcolo della bolletta</div></div>`;
    }
    const kwh = num("kwh"), peak = attr("power", "kw");
    const sum = (...v) => (v.every((x) => x == null) ? null : v.reduce((t, x) => t + (x || 0), 0));
    const euro = (v) => (v == null ? "—" : `${fmt(v, 2)} €`);
    const use = sum(num("sale"), num("grid")), taxes = sum(num("excise"), num("vat"));
    const est = attr("kwh", "kwh_stimati");
    const prev = num("previous"), prevMonth = st("previous") ? st("previous").attributes.mese : null;
    const notes = [];
    if (est > 0) notes.push(`${fmt(est)} kWh del mese sono precedenti all'avvio del calcolo: il loro costo è stimato.`);
    if (prev != null) notes.push(`Mese precedente${prevMonth ? ` (${esc(prevMonth)})` : ""}: <b>${fmt(prev, 2)} €</b>.`);
    return `<div class="card hp bill">${head}
      <div class="tot"><div class="big">${fmt(total, 2)} €</div><div class="muted">IVA inclusa</div></div>
      <div class="now">
        <div><div class="k">Consumo</div><div class="v">${kwh == null ? "—" : `${fmt(kwh, kwh < 100 ? 1 : 0)} kWh`}</div></div>
        <div><div class="k">Costo al kWh</div><div class="v">${kwh >= 1 ? `${fmt(total / kwh, 3)} €` : "—"}</div></div>
        <div><div class="k">Picco del mese</div><div class="v">${peak == null ? "—" : `${fmt(peak, 1)} kW`}</div></div>
      </div>
      <div class="parts"><span>Consumi <b>${euro(use)}</b></span><span>Potenza <b>${euro(num("power"))}</b></span><span>Quote fisse <b>${euro(num("fixed"))}</b></span><span>Accise e IVA <b>${euro(taxes)}</b></span></div>
      ${notes.length ? `<div class="note">${notes.join(" ")}</div>` : ""}
    </div>`;
  }

  // Elementi essenziali della bolletta maturata finora, senza proiezioni:
  // energia consumata ai prezzi delle fasce, quota potenza sul picco raggiunto
  // e quote fisse, queste ultime in proporzione ai giorni trascorsi.
  _billCard(now) {
    const hpc = this._config.heat_pump || {}, tariff = this._config.tariff || {};
    const month = now.toLocaleDateString("it-IT", { month: "long" });
    const head = `<div class="head2"><div class="label">Bolletta elettrica · ${month}</div>
      <div class="small muted">fino a oggi</div></div>`;
    const fromSensors = this._billFromSensors(head);
    if (fromSensors) return fromSensors;
    if (!this._demo && !hpc.energy) return "";
    this._loadBill();
    const d = this._bill.data;
    if (!d || d.month !== now.getMonth()) return `<div class="card hp bill">${head}<div class="empty">Caricamento…</div></div>`;
    const val = (v) => {
      if (typeof v === "number") return v;
      const st = typeof v === "string" && this._hass ? this._hass.states[v] : null;
      const n = st ? parseFloat(st.state) : NaN;
      return Number.isNaN(n) ? null : n;
    };
    // stessi prezzi del grafico del costo: (PUN × (1 + perdite) + extra) × (1 + IVA)
    const base = { F1: val(tariff.f1), F2: val(tariff.f2), F3: val(tariff.f3) };
    const priced = base.F1 != null && base.F2 != null && base.F3 != null;
    const fallback = { F1: 0.3, F2: 0.28, F3: 0.25 };
    const extra = val(tariff.extra) || 0, vat = (val(tariff.vat) || 0) / 100, losses = (val(tariff.losses) || 0) / 100;
    const price = (b) => ((base[b] ?? fallback[b]) * (1 + losses) + extra) * (1 + vat);
    const kwh = d.kwh.F1 + d.kwh.F2 + d.kwh.F3;
    const energy = ["F1", "F2", "F3"].reduce((t, b) => t + d.kwh[b] * price(b), 0);
    // quote mensili: maturano in proporzione ai giorni trascorsi nel mese
    const start = new Date(now.getFullYear(), now.getMonth(), 1), end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const share = Math.min(1, (now - start) / (end - start));
    const fixedFee = val(tariff.fixed) ?? 14.24;      // €/mese: vendita + rete + oneri
    const powerFee = val(tariff.power_fee) ?? 4.2667; // €/kW al mese sul picco del quarto d'ora
    const peak = this._demo ? 9.8 : this._kw(hpc.peak);
    const fixed = fixedFee * share * (1 + vat);
    const power = peak != null ? powerFee * peak * share * (1 + vat) : null;
    const total = energy + fixed + (power || 0);
    const firstDay = d.first && d.first.getDate() > 1 ? d.first : null;
    return `<div class="card hp bill">${head}
      <div class="tot"><div class="big">${fmt(total, 2)} €</div><div class="muted">IVA inclusa</div></div>
      <div class="now">
        <div><div class="k">Consumo</div><div class="v">${fmt(kwh, kwh < 100 ? 1 : 0)} kWh</div></div>
        <div><div class="k">Costo al kWh</div><div class="v">${kwh >= 1 ? `${fmt(total / kwh, 3)} €` : "—"}</div></div>
        <div><div class="k">Picco del mese</div><div class="v">${peak != null ? `${fmt(peak, 1)} kW` : "—"}</div></div>
      </div>
      <div class="parts"><span>Energia <b>${fmt(energy, 2)} €</b></span><span>Potenza <b>${power != null ? `${fmt(power, 2)} €` : "—"}</b></span><span>Quote fisse <b>${fmt(fixed, 2)} €</b></span></div>
      <div class="note"><b>Stima del pannello</b>, in assenza dei sensori del calcolo della bolletta. Importo maturato dal 1° del mese a questo momento, senza proiezioni. Quota potenza e quote fisse sono contate per i ${fmt(share * 100)}% del mese già trascorso.${firstDay ? ` <b>Consumi disponibili solo dal ${firstDay.getDate()} ${MONTHS[firstDay.getMonth()]}</b>: l'energia dei giorni precedenti non è compresa.` : ""}${priced ? "" : " <b>Prezzi delle fasce di esempio</b>: imposta <i>tariff.f1</i>, <i>f2</i>, <i>f3</i>."}${this._demo ? " Dati di esempio." : ""}</div>
    </div>`;
  }

  _hpMode(now) {
    const forced = (this._config.heat_pump || {}).mode;
    if (forced === "heat" || forced === "cool") return forced;
    const modes = this._meters.map((m) => this._mode(m));
    const heat = modes.filter((x) => x === "heat").length, cool = modes.filter((x) => x === "cool").length;
    if (heat + cool) return heat >= cool ? "heat" : "cool";
    const mo = now.getMonth() + 1;
    return mo >= 5 && mo <= 9 ? "cool" : "heat";
  }

  // entità con il PUN dell'ora corrente (tariff.pun, altrimenti le più comuni)
  _punEntity() {
    const t = this._config.tariff || {}, hs = (this._hass && this._hass.states) || {};
    if (t.pun) return t.pun;
    return ["sensor.pun_orario_2", "sensor.pun_orario"].find((e) => hs[e]) || null;
  }

  // Prezzi orari letti dagli attributi di un'entità. Le integrazioni li
  // espongono in modi diversi: un attributo per ora con la data come nome
  // (sensor.pun_orario), elenchi "oggi"/"domani" (o today/tomorrow),
  // elenchi di oggetti con ora e prezzo, oppure un attributo per ogni ora
  // (es. oggi_h_08, domani_h_17). Restituisce Map: inizio dell'ora -> prezzo.
  _punFromAttrs(attrs, now) {
    const H = 3600000, out = new Map();
    const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const hourOf = (base, h) => new Date(base.getFullYear(), base.getMonth(), base.getDate(), h);
    const put = (date, v) => {
      const x = typeof v === "string" ? parseFloat(v.replace(",", ".")) : v;
      if (date && typeof x === "number" && !Number.isNaN(x)) out.set(Math.floor(date.getTime() / H) * H, x);
    };
    const list = (items, base) => items.forEach((it, i) => {
      if (it && typeof it === "object") {
        const t = it.start ?? it.start_time ?? it.datetime ?? it.time ?? it.from ?? it.date ?? it.hour ?? it.ora;
        const v = it.value ?? it.price ?? it.pun ?? it.prezzo ?? it.val;
        let date = null;
        if (typeof t === "number" && t < 48) date = hourOf(base, t);
        else if (t != null) { const pd = new Date(t); if (!Number.isNaN(pd.getTime())) date = pd; }
        put(date || hourOf(base, i), v);
      } else put(hourOf(base, i), it);
    });
    for (const [k, v] of Object.entries(attrs || {})) {
      // un attributo per ogni ora, con la data come nome:
      // '2026-12-24 08:00:00+01:00': 0.228 (vuoto finché il prezzo non è pubblicato)
      if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(k)) {
        const at = new Date(k.replace(" ", "T"));
        if (!Number.isNaN(at.getTime())) put(at, v);
        continue;
      }
      const key = k.toLowerCase();
      const tomorrow = /tomorrow|domani/.test(key), today = /today|oggi/.test(key);
      if (Array.isArray(v)) {
        if (tomorrow) list(v, d1);
        else if (today || /price|prezz|forecast|hourly|orar|^data$/.test(key)) list(v, d0);
      } else if (v && typeof v === "object") {
        if (tomorrow || today) {
          for (const [hk, hv] of Object.entries(v)) {
            const m = String(hk).match(/(\d{1,2})/);
            if (m && +m[1] < 24) put(hourOf(tomorrow ? d1 : d0, +m[1]), hv);
          }
        }
      } else if (tomorrow || today) {
        const m = key.match(/(\d{1,2})(?!.*\d)/);
        if (m && +m[1] < 24) put(hourOf(tomorrow ? d1 : d0, +m[1]), v);
      }
    }
    return out;
  }

  // ore già trascorse di oggi: dallo storico dell'entità del PUN orario
  async _loadPun() {
    const s = this._pun, ent = this._punEntity();
    if (s.loading || (s.at && Date.now() - s.at < 600000)) return;
    if (this._demo || !ent || !this._hass) return;
    s.loading = true;
    try {
      const now = new Date(), H = 3600000;
      const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const res = await this._hass.callWS({
        type: "history/history_during_period", start_time: d0.toISOString(), end_time: now.toISOString(),
        entity_ids: [ent], minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      const hist = new Map();
      for (const r of res[ent] || []) {
        const v = parseFloat(r.s);
        if (Number.isNaN(v)) continue;
        const t = Math.max(d0.getTime(), (r.lu || r.lc) * 1000);
        // il valore vale dall'ora in cui è comparso (arrotondata) in poi
        hist.set(Math.round(t / H) * H, v);
      }
      // riempie le ore senza cambi di valore con l'ultimo prezzo noto
      let last = null;
      for (let t = d0.getTime(); t <= now.getTime(); t += H) {
        if (hist.has(t)) last = hist.get(t);
        else if (last != null) hist.set(t, last);
      }
      s.hist = hist;
      s.at = Date.now();
    } catch (err) {
      console.error("calore-panel: storico del PUN orario non disponibile", err);
      s.at = Date.now() - 540000;
    } finally {
      s.loading = false;
      this._update(true);
    }
  }

  // PUN di ogni ora di oggi e, quando pubblicato, di domani (in €/kWh)
  _punHours(now) {
    const H = 3600000, out = new Map();
    if (this._demo) {
      const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const hours = now.getHours() >= 14 ? 48 : 24;
      for (let i = 0; i < hours; i++) {
        const h = i % 24;
        out.set(d0 + i * H, 0.105 + 0.03 * Math.exp(-((h - 8.5) ** 2) / 6) + 0.05 * Math.exp(-((h - 19) ** 2) / 5) - 0.025 * Math.exp(-((h - 13.5) ** 2) / 8) + (i >= 24 ? 0.008 : 0));
      }
      return out;
    }
    const ent = this._punEntity(), st = ent && this._hass ? this._hass.states[ent] : null;
    if (!st) return out;
    this._loadPun();
    for (const [t, v] of this._pun.hist || []) out.set(t, v);
    for (const [t, v] of this._punFromAttrs(st.attributes, now)) out.set(t, v);
    const cur = parseFloat(st.state);
    if (!Number.isNaN(cur)) out.set(Math.floor(now.getTime() / H) * H, cur);
    // alcune integrazioni danno il prezzo in €/MWh
    const vals = [...out.values()].sort((a, b) => a - b);
    if (vals.length && vals[Math.floor(vals.length / 2)] > 5) for (const [t, v] of out) out.set(t, v / 1000);
    return out;
  }

  // tmode: "bands" (fasce F1-F3), "mono" (fascia unica, tariff.mono) oppure
  // "pun" (PUN di ogni ora, come nella bolletta a prezzo dinamico)
  _hpCard(now, tmode = "bands") {
    const mono = tmode === "mono", pun = tmode === "pun";
    this._loadForecast();
    const hpc = this._config.heat_pump || {};
    const hp = { ...HP_DEFAULT, ...hpc };
    const tariff = this._config.tariff || {};
    // ogni fascia: numero in €/kWh oppure entità (es. sensor.pun_fascia_f1);
    // extra = €/kWh aggiunti (spread, oneri, trasporto), vat = IVA in % (es. 10)
    const val = (v) => {
      if (typeof v === "number") return v;
      const st = typeof v === "string" && this._hass ? this._hass.states[v] : null;
      const n = st ? parseFloat(st.state) : NaN;
      return Number.isNaN(n) ? null : n;
    };
    const base = { F1: val(tariff.f1), F2: val(tariff.f2), F3: val(tariff.f3), F0: val(tariff.mono) };
    const punMap = pun ? this._punHours(now) : null;
    const priced = pun ? punMap.size > 0 : mono ? base.F0 != null : base.F1 != null && base.F2 != null && base.F3 != null;
    const fallback = { F1: 0.3, F2: 0.28, F3: 0.25, F0: 0.28 };
    // losses = perdite di rete in % applicate all'indice (lambda del contratto)
    const extra = val(tariff.extra) || 0, vat = val(tariff.vat) || 0, losses = val(tariff.losses) || 0;
    const price = {};
    for (const b of ["F1", "F2", "F3", "F0"]) price[b] = ((base[b] ?? fallback[b]) * (1 + losses / 100) + extra) * (1 + vat / 100);
    const mode = this._hpMode(now);
    const wx = this._wx.data;
    const title = `<div class="head2"><div class="label">Costo del kWh ${mode === "cool" ? "frigorifero" : "termico"}</div>
      <div class="seg" role="group" aria-label="Tipo di tariffa">
        <button data-tariff="mono" class="${mono ? "on" : ""}">Mono oraria</button>
        <button data-tariff="bands" class="${mono || pun ? "" : "on"}">A fasce</button>
        <button data-tariff="pun" class="${pun ? "on" : ""}">PUN</button>
      </div></div>`;
    if (!wx) {
      return `<div class="card hp">${title}<div class="empty">${this._wx.at ? "Previsioni meteo non disponibili" : "Caricamento previsioni…"}</div></div>`;
    }
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const rows = wx.filter((r) => r.at >= d0 && r.at < new Date(d0.getTime() + 48 * 3600000)).slice(0, 48).map((r) => {
      const cop = hpCop(hp, r.temp, mode);
      if (pun) {
        // prezzo dell'ora: stesso calcolo delle fasce, con il PUN di quell'ora
        const raw = punMap.get(Math.floor(r.at.getTime() / 3600000) * 3600000);
        const pr = raw == null ? null : (raw * (1 + losses / 100) + extra) * (1 + vat / 100);
        return { ...r, band: "PUN", pun: raw, price: pr, cop, cost: pr == null ? null : pr / cop };
      }
      const b = mono ? "F0" : band(r.at);
      return { ...r, band: b, price: price[b], cop, cost: price[b] / cop };
    });
    if (!rows.length) return `<div class="card hp">${title}<div class="empty">Previsioni meteo non disponibili</div></div>`;
    const known = rows.filter((r) => r.cost != null);
    if (!known.length) {
      const ent = this._punEntity();
      return `<div class="card hp">${title}<div class="empty">Prezzi PUN orari non disponibili.<br>${ent ? `Nessun prezzo trovato in <i>${esc(ent)}</i>.` : "Indica l'entità del PUN orario in <i>tariff.pun</i>."}</div></div>`;
    }
    const nowIdx = rows.findIndex((r) => r.at.getTime() === new Date(now).setMinutes(0, 0, 0));
    const firstKnown = rows.findIndex((r) => r.cost != null);
    let sel = this._hpSel != null && rows[this._hpSel] ? this._hpSel : nowIdx >= 0 ? nowIdx : 0;
    if (rows[sel].cost == null) sel = nowIdx >= 0 && rows[nowIdx].cost != null ? nowIdx : firstKnown;
    const cur = rows[sel];
    const ahead = known.filter((r) => rows.indexOf(r) >= Math.max(0, nowIdx));
    const best = (ahead.length ? ahead : known).reduce((a, r) => (r.cost < a.cost ? r : a));
    const tomorrowKnown = rows.some((r, i) => i >= 24 && r.cost != null);
    // il sensore dà solo l'ora corrente: mancano anche le prossime ore di oggi
    const todayPartial = pun && rows.some((r, i) => i < 24 && i > nowIdx && r.cost == null);

    // grafico: barre = costo (c€/kWh) colorate per fascia, linea = temperatura esterna
    const W = 340, H = 170, L = 30, R = 28, T = 12, B = 24;
    const n = rows.length, slotW = (W - L - R) / n, bw = Math.max(2, slotW * 0.74);
    const cmax = niceMax(Math.max(...known.map((r) => r.cost * 100)) / 4) * 4;
    const tmin = Math.floor(Math.min(...rows.map((r) => r.temp)) / 5) * 5, tmax = Math.ceil(Math.max(...rows.map((r) => r.temp)) / 5) * 5 || tmin + 5;
    const y = (v) => T + (1 - v / cmax) * (H - T - B);
    const yt = (t) => T + (1 - (t - tmin) / Math.max(1, tmax - tmin)) * (H - T - B);
    let out = "";
    for (let k = 0; k <= 4; k++) {
      const v = (cmax * k) / 4, t = tmin + ((tmax - tmin) * k) / 4;
      out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e9f1"/>` +
        `<text x="${L - 4}" y="${y(v) + 4}" text-anchor="end">${fmt(v, Number.isInteger(cmax / 4) ? 0 : 1)}</text>` +
        `<text x="${W - R + 4}" y="${y(v) + 4}" style="fill:#7c5cc4">${fmt(t, Number.isInteger(t) ? 0 : 1)}°</text>`;
    }
    rows.forEach((r, i) => {
      const h = r.at.getHours();
      if (h % 6 === 0) out += `<text x="${(L + slotW * (i + 0.5)).toFixed(1)}" y="${H - 8}" text-anchor="middle">${String(h).padStart(2, "0")}</text>`;
      if (r.cost == null) return; // prezzo non ancora pubblicato
      const x = L + slotW * i + (slotW - bw) / 2, y1 = y(r.cost * 100);
      out += `<rect data-hp="${i}" x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - y1).toFixed(1)}" rx="1" fill="${BAND_COLOR[r.band]}" opacity="${i < nowIdx ? 0.45 : 1}"${i === sel ? ' stroke="#0f1b3d" stroke-width="1.2"' : ""}><title>${r.at.getHours()}:00 · ${r.band}${r.pun != null ? ` ${fmt(r.pun * 100, 1)} c€` : ""} · ${fmt(r.cost * 100, 1)} c€/kWh · COP ${fmt(r.cop, 2)} · ${fmt(r.temp, 1)} °C</title></rect>`;
    });
    const line = rows.map((r, i) => `${(L + slotW * (i + 0.5)).toFixed(1)},${yt(r.temp).toFixed(1)}`).join(" ");
    out += `<polyline points="${line}" fill="none" stroke="#7c5cc4" stroke-width="1.8" stroke-linejoin="round"/>`;
    if (n > 24) {
      const xm = L + slotW * 24;
      out += `<line x1="${xm}" x2="${xm}" y1="${T - 4}" y2="${H - B}" stroke="#94a3b8" stroke-dasharray="3 3"/>`;
    }
    out += `<text x="${L + 2}" y="${T - 2}" style="font-weight:700">Oggi</text>`;
    if (n > 24) out += `<text x="${L + slotW * 24 + 3}" y="${T - 2}" style="font-weight:700">Domani</text>`;
    if (nowIdx >= 0) {
      const xn = L + slotW * (nowIdx + 0.5);
      out += `<line x1="${xn}" x2="${xn}" y1="${T}" y2="${H - B}" stroke="#0f1b3d" stroke-width="1"/>`;
    }
    const when = sel === nowIdx ? "Adesso" : `${sel >= 24 ? "Domani" : "Oggi"} ${String(cur.at.getHours()).padStart(2, "0")}:00`;
    const bestWhen = `${best.at.getDate() !== now.getDate() ? "domani" : "oggi"} alle ${String(best.at.getHours()).padStart(2, "0")}`;
    const tag = (b) => `<span class="bandtag" style="background:${BAND_COLOR[b]}">${b}</span>`;
    return `<div class="card hp">${title}
      <div class="now">
        <div><div class="k">${when} ${tag(cur.band)}</div><div class="v">${fmt(cur.cost * 100, 1)} c€</div></div>
        <div><div class="k">${mode === "cool" ? "EER" : "COP"} stimato</div><div class="v">${fmt(cur.cop, 2)}</div></div>
        <div><div class="k">Aria esterna</div><div class="v">${fmt(cur.temp, 1)} °C</div></div>
      </div>
      <div class="small muted">c€ per kWh ${mode === "cool" ? "frigorifero" : "termico"} · <span style="color:#7c5cc4">temperatura °C</span></div>
      <svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>
      <div class="legend">${pun
        ? `<span><i style="background:${BAND_COLOR.PUN}"></i>PUN orario: adesso ${cur.pun != null ? fmt(cur.pun * 100, 1) : "—"} c€ · da ${fmt(Math.min(...known.map((r) => r.pun)) * 100, 1)} a ${fmt(Math.max(...known.map((r) => r.pun)) * 100, 1)} c€</span>`
        : (mono ? ["F0"] : ["F1", "F2", "F3"]).map((b) => `<span><i style="background:${BAND_COLOR[b]}"></i>${b} ${fmt(price[b] * 100, 1)} c€</span>`).join("")}</div>
      <div class="note">Ora più conveniente: <b>${bestWhen}</b>, ${fmt(best.cost * 100, 1)} c€/kWh (${best.band}, ${fmt(best.temp, 1)} °C).
        ${esc(hp.name)}, acqua a ${fmt(mode === "cool" ? hp.water_cool : hp.water_heat)} °C. Meteo: ${esc(this._wx.source || "")}.
        ${pun ? `Prezzi: PUN di ogni ora${extra || vat ? " più perdite, spread, oneri, accise e IVA" : ""}, come nella bolletta.${todayPartial ? ` <b>Il sensore ${esc(this._punEntity() || "")} non espone i prezzi delle prossime ore</b>: sono mostrate solo quelle già trascorse.` : tomorrowKnown ? "" : " <b>I prezzi di domani vengono pubblicati verso le 14</b>: fino ad allora il grafico mostra solo oggi."}` : priced ? (typeof tariff[mono ? "mono" : "f1"] === "string" ? `Prezzi: PUN da Home Assistant${extra || vat ? " più spread, oneri, accise e IVA" : ""}.` : "") : `<b>${mono ? "Prezzo mono orario" : "Prezzi delle fasce"} di esempio</b>: imposta ${mono ? "<i>tariff.mono</i>" : "<i>tariff.f1</i>, <i>f2</i>, <i>f3</i>"}.`} Tocca una barra per i dettagli.</div>
    </div>`;
  }

  // ---- pagine
  _home(now) {
    const hass = this._hass, cfg = this._config;
    const date = cap(now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    const time = now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    const wid = cfg.weather || (hass && Object.keys(hass.states).find((k) => k.startsWith("weather.")));
    const w = hass && wid ? hass.states[wid] : null;
    let weather = "";
    if (this._demo || w) {
      const [emo, text] = this._demo ? WEATHER.sunny : WEATHER[w.state] || ["🌡️", w.state];
      const a = this._demo ? { temperature: 15.2, humidity: 80, wind_speed: 18, wind_speed_unit: "km/h" } : w.attributes;
      const extra = [
        a.humidity != null ? `Umidità ${fmt(a.humidity)}%` : "",
        a.wind_speed != null ? `Vento ${fmt(a.wind_speed)} ${a.wind_speed_unit || "km/h"}` : "",
      ].filter(Boolean).join(" · ");
      weather = `<div class="card"><div class="weather"><div class="emo">${emo}</div><div>
        <div class="label" style="font-size:17px">${esc(text)}</div>
        <div class="t">${fmt(a.temperature, 1)} °C</div></div></div>
        <div class="small muted center" style="margin-top:6px">${esc(extra)}</div></div>`;
    }
    const total = this._meters.reduce((s, m) => s + Math.abs(this._num(m, "power") || 0), 0);
    const modes = this._meters.map((m) => this._mode(m));
    const heat = modes.filter((x) => x === "heat").length, cool = modes.filter((x) => x === "cool").length;
    const mode = heat + cool === 0 ? "idle" : heat >= cool ? "heat" : "cool";
    const label = { heat: "Riscaldamento attivo totale", cool: "Raffrescamento attivo totale", idle: "Impianto fermo" }[mode];
    // assorbimento elettrico della pompa di calore e rendimento in questo momento
    const hpc = cfg.heat_pump || {};
    // Solo l'assorbimento: con l'accumulo la pompa di calore si accende e si
    // spegne indipendentemente dal calore prelevato in quel momento, quindi un
    // rendimento istantaneo non avrebbe significato.
    const elNow = this._demo ? 5.6 : this._kw(hpc.power);
    let elLine = "";
    if (elNow != null) {
      elLine = `<button class="elnow" data-go="elettrico" aria-label="Grafico della potenza assorbita">${icon("bolt")}Assorbimento elettrico istantaneo <b>${fmt(elNow, 1)} kW</b>${icon("chevron", "go")}</button>`;
    }
    this._loadMonth();
    const md = this._month.data;
    const sumOf = (k) => {
      if (!md) return null;
      const v = this._meters.map((m) => (md[m.id] || {})[k]).filter((x) => x != null);
      return v.length ? v.reduce((a, b) => a + b, 0) : null;
    };
    const eHeat = sumOf("energy"), eCool = sumOf("cooling");
    const wHot = sumOf("water_hot"), wCold = sumOf("water_cold");
    const wTot = wHot == null && wCold == null ? null : (wHot || 0) + (wCold || 0);
    const month = now.toLocaleDateString("it-IT", { month: "short" }).replace(".", "");
    const wait = md ? "—" : "…";
    const tiles = this._meters.map((m) => {
      const p = this._num(m, "power");
      const level = this._health(m).level;
      // lo stato non è affidato al solo colore: ogni riquadro ha anche un simbolo
      const mark = { ok: "check", warn: "battery", err: "alert" }[level];
      return `<button class="card tile ${level === "off" ? "" : level}" data-go="${esc(m.id)}">${mark ? `<span class="st">${icon(mark)}</span>` : ""}${icon("building", "b")}
        <div class="n">${esc(m.name)}</div>
        <div class="pw">${this._online(m) ? (p == null ? "—" : `${fmt(Math.abs(p), 1)} kW`) : "n.d."}</div></button>`;
    });
    while (tiles.length % 4) tiles.push(`<div class="card tile off">${icon("lock", "b")}<div class="n">Non attivo</div><div class="pw">&nbsp;</div></div>`);
    return `<h1>${icon("home")}${esc(cfg.title || "Home")}</h1>
      <div class="${weather ? "row" : ""}">
        <div class="card center"><div class="date">${date}</div><div class="clock">${time}</div></div>${weather}
      </div>
      <div class="card total"><div><div class="label">Potenza termica totale</div>
        <div class="big">${fmt(total, 1)} kW</div>
        <div class="status ${mode}">${icon(mode === "cool" ? "snow" : "heat")}${label}</div>
        ${elLine}</div>
        <button class="yearbtn" data-go="annuale" aria-label="Consumi annuali">${icon("chart")}Annuale</button></div>
      <div class="row">
        <div class="card mini"><div class="k"><span class="heat">${icon("heat")}</span>Energia<span class="mo">· ${month}</span></div>
          <div class="v">${eHeat == null ? wait : `${fmt(eHeat)} kWh`}</div>
          ${eCool > 0 ? `<div class="small muted">Raffrescamento ${fmt(eCool)} kWh</div>` : `<div class="small muted">Riscaldamento</div>`}</div>
        <div class="card mini"><div class="k"><span class="water">${icon("drop")}</span>Acqua<span class="mo">· ${month}</span></div>
          <div class="v">${wTot == null ? wait : `${fmt(wTot, 2)} m³`}</div>
          <div class="small muted">Calda ${fmt(wHot, 2)} · Fredda ${fmt(wCold, 2)} m³</div></div>
      </div>
      <h2>${esc(cfg.group_title || "Condomini")}</h2>
      <div class="tiles">${tiles.join("")}</div>
      <div class="keys"><span><i style="background:#22c55e"></i>${icon("check")}Regolare</span><span><i style="background:#fbbf24"></i>${icon("battery")}Batteria scarica</span><span><i style="background:#b91c1c"></i>${icon("alert")}Errore</span><span><i style="background:#fff;box-shadow:inset 0 0 0 1px #c3cedb"></i>Non collegato</span></div>
      ${this._billCard(now)}
      ${this._perfCard(now)}
      ${this._hpCard(now, this._tariffMode())}
      <div class="foot">Aggiornato alle ${time}${this._demo ? " · Dati di esempio" : ""}</div>`;
  }

  _healthCard(m) {
    const h = this._health(m);
    const row = (ic, cls, k, v) => `<div><span class="${cls}">${icon(ic)}</span><div><div class="k">${k}</div><div class="v ${cls}">${v}</div></div></div>`;
    const battery = h.battery == null
      ? row("battery", "c-off", "Batteria", "Stato non disponibile")
      : h.battery ? row("battery", "c-warn", "Batteria", "Scarica")
        : row("battery", "c-ok", "Batteria", "Regolare");
    let age = "";
    if (h.days != null) {
      const years = Math.floor(h.days / 365.25), months = Math.floor((h.days - years * 365.25) / 30.44);
      const span = [years ? `${years} ${years === 1 ? "anno" : "anni"}` : "", months ? `${months} ${months === 1 ? "mese" : "mesi"}` : ""].filter(Boolean).join(" e ");
      age = row("calendar", "", "In funzione da", `${fmt(h.days)} giorni${span ? ` (${span})` : ""}`);
    }
    const errors = h.level === "off" && !h.errors.length
      ? row("alert", "c-off", "Errori", "Contabilizzatore non collegato")
      : h.errors.length ? row("alert", "c-err", "Errori", h.errors.map(esc).join("<br>"))
        : row("check", "c-ok", "Errori", "Nessuno");
    return `<div class="card"><div class="label">Stato del contabilizzatore</div><div class="health">${battery}${age}${errors}</div></div>`;
  }

  _detail(m, now) {
    const year = this._year, thisYear = now.getFullYear();
    this._loadCharts(m);
    this._loadMonth();
    this._loadMeterYear(m, year);
    const yd = (this._myears[`${m.id}|${year}`] || {}).data;
    const date = cap(now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    const time = now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    const online = this._online(m);
    const metric = (ic, k, v) => `<div class="card metric">${icon(ic)}<div class="sep"></div><div><div class="k">${k}</div><div class="v">${v}</div></div></div>`;
    const p = this._num(m, "power");
    const hasCool = this._demo || !!this._entity(m, "cooling");
    const energy = this._num(m, "energy"), cooling = hasCool ? this._num(m, "cooling") : null;
    const data = (this._charts[m.id] || {}).data;
    const st = this._state(m, "power");
    // ora dell'ultima lettura M-Bus: la pubblica il servizio; in sua assenza si
    // usa la variazione più recente tra i valori del contatore
    const hs = (this._hass && this._hass.states) || {};
    const readSt = hs[`sensor.${m.id}_ultima_lettura`];
    let last = readSt && !Number.isNaN(Date.parse(readSt.state)) ? Date.parse(readSt.state) : 0;
    if (!last) {
      for (const k of ["power", "flow", "t_in", "t_out", "energy", "cooling", "water_hot", "water_cold"]) {
        const e = this._state(m, k);
        if (e && e.state !== "unavailable") last = Math.max(last, Date.parse(e.last_updated) || 0);
      }
    }
    const upd = this._demo || !last ? time : new Date(last).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    const heatS = { name: "Riscaldamento", color: "#fb923c" }, coolS = { name: "Raffrescamento", color: "#2b8cf0" };
    const energySeries = (heat, cool) => hasCool
      ? [{ ...heatS, values: heat }, { ...coolS, values: cool }] : [{ ...heatS, values: heat }];
    const hourLabels = data ? data.hours.map((d) => (d.getHours() % 4 ? "" : String(d.getHours()).padStart(2, "0"))) : [];
    const wait = `<div class="empty">Caricamento…</div>`;
    return `<div class="head"><button class="hb" data-go="" aria-label="Home">${icon("home")}</button>
        <div><div class="t">${esc(m.name)}</div><div class="muted">Contabilizzatore</div></div>
        <div class="badge"><span class="dot ${online ? "" : "off"}"></span>${online ? "Online" : "Offline"}</div></div>
      <div class="card datebar">${icon("calendar")}<span>${date}</span><span class="h">${time}</span></div>
      <div class="row">
        ${metric("flow", "Portata", `${fmt(this._num(m, "flow"), 2)} m³/h`)}
        ${metric("heat", "Potenza istantanea", `${fmt(p == null ? null : Math.abs(p), 1)} kW`)}
        ${metric("thermo", "Temperatura ingresso", `${fmt(this._num(m, "t_in"), 1)} °C`)}
        ${metric("thermo", "Temperatura uscita", `${fmt(this._num(m, "t_out"), 1)} °C`)}
      </div>
      <div class="card"><div class="label">Energia consumata</div><div class="muted">Letture cumulative</div>
        <div class="energy ${hasCool ? "" : "one"}">
          <div><span class="heat">${icon("heat")}</span><div><div class="muted">Riscaldamento</div><div class="v">${fmt(energy)} kWh</div></div></div>
          ${hasCool ? `<div><span class="cool">${icon("snow")}</span><div><div class="muted">Raffrescamento</div><div class="v">${fmt(cooling)} kWh</div></div></div>` : ""}
        </div></div>
      ${this._costCard(m, now)}
      <div class="card"><div class="label">Acqua · ${now.toLocaleDateString("it-IT", { month: "long" })}</div>
        <div class="muted">Consumo del mese e lettura del contatore</div>
        <div class="energy">
          ${["water_hot", "water_cold"].map((k) => {
            const md = (this._month.data || {})[m.id] || {};
            const r = this._waterReading(m, k);
            return `<div><span class="${k === "water_hot" ? "heat" : "water"}">${icon("drop")}</span><div>
              <div class="muted">${k === "water_hot" ? "Calda" : "Fredda"}</div>
              <div class="v">${fmt(md[k], 2)} m³</div>
              <div class="small muted">Contatore ${fmt(r, 2)} m³</div></div></div>`;
          }).join("")}
        </div></div>
      <div class="card"><div class="label">Energia · ultime 24 ore</div>
        ${data ? this._bars(hourLabels, energySeries(data.hourHeat, data.hourCool),
          { unit: "kWh", digits: 1, stacked: true, empty: "Nessun consumo nelle ultime 24 ore" }) : wait}</div>
      <div class="yearnav">
        <button data-year="${year - 1}" aria-label="Anno precedente">${icon("chevron", "flip")}</button>
        <span>${year}</span>
        <button data-year="${year + 1}" aria-label="Anno successivo" ${year >= thisYear ? "disabled" : ""}>${icon("chevron")}</button>
      </div>
      <div class="card ych"><div class="label">Energia · ${year}</div>
        ${yd ? this._bars(MONTHS, energySeries(yd.heat, yd.cool),
          { unit: "kWh", empty: "Nessun consumo registrato in questo anno" }) : wait}</div>
      <div class="card ych"><div class="label">Acqua · ${year}</div>
        ${yd ? this._bars(MONTHS, [
          { name: "Calda", color: "#fb923c", values: yd.hot },
          { name: "Fredda", color: "#0ea5b7", values: yd.cold },
        ], { unit: "m³", digits: 2, stacked: true, empty: "Nessun consumo registrato in questo anno" }) : wait}</div>
      ${this._healthCard(m)}
      <div class="foot">Ultimo aggiornamento ${upd}${this._demo ? " · Dati di esempio" : ""}</div>`;
  }

  _yearPage(now) {
    const year = this._year, thisYear = now.getFullYear();
    this._loadYear(year);
    const d = (this._years[year] || {}).data;
    const card = (title, body) => `<div class="card"><div class="label">${title}</div>${body}</div>`;
    const loading = `<div class="empty">Caricamento…</div>`;
    let charts = loading + loading + loading;
    if (d) {
      charts =
        card(`<span class="heat">Riscaldamento</span> · energia`,
          this._yearChart([{ name: "Riscaldamento", color: "#fb923c", values: d.heat }], "kWh")) +
        card(`<span class="cool">Raffrescamento</span> · energia`,
          d.has.cool || this._demo
            ? this._yearChart([{ name: "Raffrescamento", color: "#2b8cf0", values: d.cool }], "kWh")
            : `<div class="empty">Nessun dato di raffrescamento</div>`) +
        card(`<span class="water">Acqua</span> · consumo`,
          this._yearChart([
            { name: "Calda", color: "#fb923c", values: d.hot },
            { name: "Fredda", color: "#0ea5b7", values: d.cold },
          ], "m³", 1));
    }
    return `<div class="head"><button class="hb" data-go="" aria-label="Home">${icon("home")}</button>
        <div><div class="t">Consumi annuali</div><div class="muted">Totale dei ${this._meters.length} contabilizzatori</div></div></div>
      <div class="yearnav">
        <button data-year="${year - 1}" aria-label="Anno precedente">${icon("chevron", "flip")}</button>
        <span>${year}</span>
        <button data-year="${year + 1}" aria-label="Anno successivo" ${year >= thisYear ? "disabled" : ""}>${icon("chevron")}</button>
      </div>
      ${charts}
      <div class="foot">Valori mensili dalle statistiche di Home Assistant${this._demo ? " · Dati di esempio" : ""}</div>`;
  }

  _update(force) {
    if (!this.isConnected) return;
    const now = new Date();
    const m = this._page && this._meters.find((x) => x.id === this._page);
    // ridisegna solo se cambia qualcosa che si vede
    let sig = `${this._page}|${this._year}|${now.getHours()}:${now.getMinutes()}|${this._demo}|${this._meters.length}`;
    if (this._hass && !this._demo) {
      const ids = [];
      for (const x of m ? [m] : this._meters)
        for (const k of ["power", "flow", "t_in", "t_out", "energy", "cooling", "water_hot", "water_cold"]) ids.push(this._entity(x, k));
      for (const x of this._meters) {
        for (const k of ["batteria_scarica", "errore_permanente", "errore_temporaneo"]) ids.push(`binary_sensor.${x.id}_${k}`);
        ids.push(`sensor.${x.id}_flag_di_errore`, `sensor.${x.id}_tempo_di_accensione`, `sensor.${x.id}_ultima_lettura`);
      }
      const wid = this._config.weather || Object.keys(this._hass.states).find((k) => k.startsWith("weather."));
      if (!m && wid) ids.push(wid);
      for (const id of ids) {
        const st = id && this._hass.states[id];
        sig += `|${st ? st.state + st.last_updated : ""}`;
      }
    }
    for (const id of Object.values(this._billIds())) {
      const bs = this._hass && this._hass.states[id];
      if (bs) sig += `|${bs.state}`;
    }
    const hpCfg = this._config.heat_pump || {};
    for (const k of ["power", "peak"]) {
      const st = hpCfg[k] && this._hass && this._hass.states[hpCfg[k]];
      if (st) sig += `|${st.state}`;
    }
    const tf = this._config.tariff || {};
    const punEnt = this._punEntity(), punSt = punEnt && this._hass && this._hass.states[punEnt];
    if (punSt) sig += `|${punSt.state}|${punSt.last_updated}`;
    for (const k of ["f1", "f2", "f3", "mono", "extra", "vat", "losses"]) {
      const st = typeof tf[k] === "string" && this._hass && this._hass.states[tf[k]];
      if (st) sig += `|${st.state}`;
    }
    if (!force && sig === this._sig) return;
    this._sig = sig;
    if (!this._meters.length) {
      this._root.innerHTML = `<div class="card">Nessun contabilizzatore configurato: aggiungi <b>meters</b> alla configurazione del pannello.</div>`;
      return;
    }
    this._root.innerHTML = this._page === "annuale" ? this._yearPage(now)
      : this._page === "elettrico" ? this._elPage(now) : m ? this._detail(m, now) : this._home(now);
  }
}

if (!customElements.get("calore-panel")) customElements.define("calore-panel", CalorePanel);
