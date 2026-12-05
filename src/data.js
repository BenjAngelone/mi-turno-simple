// =====================================================================
//  Mi Turno Simple · datos de ejemplo y reglas de negocio
//  La configuración de cada barbería sale de negocios.json: el build la
//  inyecta en la página como window.__NEGOCIO__. Nada sale del dispositivo.
// =====================================================================

const DIA_KEYS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

// Por si se abre src/ sin build: datos de Tijera Negra.
const FALLBACK = {
  slug: 'demo',
  nombre: 'Tijera Negra',
  rubro: 'Barbería',
  direccion: 'Av. Sáenz Peña 196, X5105 Villa Allende, Córdoba',
  direccionCorta: 'Av. Sáenz Peña 196 · Villa Allende',
  maps: 'https://maps.app.goo.gl/mTmraLCewuN8GtbZ6',
  whatsapp: '',
  duracion: 45,
  precio: 9000,
  franjas: { manana: ['09:00', '13:30'], tarde: ['16:00', '20:30'] },
  semana: { lun: 'cerrado', mar: 'tarde', mie: 'ambas', jue: 'manana', vie: 'ambas', sab: 'ambas', dom: 'cerrado' },
};

// Todo o nada: si hay negocio inyectado no se mezcla con los datos de ejemplo.
const RAW = globalThis.__NEGOCIO__ || FALLBACK;

export const WHATSAPP_BARBERO = String(RAW.whatsapp || '');

export const NEGOCIO = {
  slug: RAW.slug,
  nombre: RAW.nombre,
  rubro: RAW.rubro || 'Barbería',
  nombreCompleto: `${RAW.rubro || 'Barbería'} ${RAW.nombre}`,
  dueno: RAW.dueno || '',
  direccion: RAW.direccion,
  direccionCorta: RAW.direccionCorta || RAW.direccion,
  maps: RAW.maps,
  whatsappBarbero: WHATSAPP_BARBERO,
  logo: RAW.logo || null,
};

function weekFrom(semana) {
  const out = {};
  DIA_KEYS.forEach((k, i) => {
    const v = semana[k] || 'cerrado';
    out[i] = { m: v === 'manana' || v === 'ambas', t: v === 'tarde' || v === 'ambas' };
  });
  return out;
}

// Semana tipo. Las claves son el número de día de JS (0 = domingo).
export const DEFAULT_CONFIG = {
  duration: Number(RAW.duracion) || 45,
  price: Number(RAW.precio) || 0,
  franjas: {
    m: { from: RAW.franjas.manana[0], to: RAW.franjas.manana[1] },
    t: { from: RAW.franjas.tarde[0], to: RAW.franjas.tarde[1] },
  },
  week: weekFrom(RAW.semana),
  aplica: 'Todo el mes',
};

// ---------------------------------------------------------------------
//  Fechas y horas
// ---------------------------------------------------------------------
export const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // lun a dom

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const dow = (s) => parseYmd(s).getDay();
export const todayStr = () => ymd(new Date());
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);

// '09:00' -> '9', '13:30' -> '13:30'
export const shortTime = (t) => { const [h, m] = t.split(':'); return m === '00' ? String(Number(h)) : `${Number(h)}:${m}`; };

// ---------------------------------------------------------------------
//  Turnos que se ofrecen
// ---------------------------------------------------------------------
export function franjaSlots(config, f) {
  const out = [];
  const from = toMin(config.franjas[f].from);
  const to = toMin(config.franjas[f].to);
  for (let t = from; t + config.duration <= to; t += config.duration) out.push(fromMin(t));
  return out;
}

export function exceptionsFor(state, date) {
  return state.exceptions.filter((e) => e.date === date);
}

// Franjas abiertas ese día, teniendo en cuenta la semana tipo y las excepciones.
export function openFranjas(state, date, config = state.config) {
  const w = config.week[dow(date)];
  const ex = exceptionsFor(state, date);
  if (ex.some((e) => e.type === 'cerrado')) return [];
  const out = [];
  if (w.m) out.push('m');
  if (w.t && !ex.some((e) => e.type === 'manana')) out.push('t');
  // "Solo mañana" en un día que normalmente solo abre de tarde: abre la mañana.
  if (!w.m && ex.some((e) => e.type === 'manana')) out.unshift('m');
  return out;
}

export function slotsFor(state, date, config = state.config) {
  const out = [];
  for (const f of openFranjas(state, date, config)) {
    for (const time of franjaSlots(config, f)) out.push({ time, franja: f });
  }
  return out;
}

export function isBlocked(state, date, time) {
  return state.exceptions.some((e) => e.type === 'hora' && e.date === date && e.time === time);
}

export function weeklySlotCount(config) {
  let n = 0;
  for (const d of Object.keys(config.week)) {
    if (config.week[d].m) n += franjaSlots(config, 'm').length;
    if (config.week[d].t) n += franjaSlots(config, 't').length;
  }
  return n;
}

// Hoy y los 2 días siguientes en que la barbería abre.
export function visibleDays(state, from = todayStr()) {
  const days = [from];
  let d = from;
  for (let i = 0; i < 21 && days.length < 3; i++) {
    d = addDays(d, 1);
    if (slotsFor(state, d).length) days.push(d);
  }
  return days;
}

// ---------------------------------------------------------------------
//  Puntaje del cliente (se calcula solo, nunca se pide calificar)
// ---------------------------------------------------------------------
export const TIERS = {
  riesgo: { n: 1, label: 'Riesgo', color: '#9C3F1B', fg: '#9C3F1B' },
  nuevo: { n: 2, label: 'Nuevo', color: '#B4801F', fg: '#7A5810' },
  regular: { n: 3, label: 'Regular', color: '#1C1A17', fg: '#1C1A17' },
  fiel: { n: 4, label: 'Fiel', color: '#2E5A4F', fg: '#2E5A4F' },
};

export function clientStats(state, clientId) {
  const appts = state.appts
    .filter((a) => a.clientId === clientId)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const marked = appts.filter((a) => a.status);
  const vino = marked.filter((a) => a.status === 'vino').length;
  const tardes = marked.filter((a) => a.status === 'tarde').length;
  const faltas = marked.filter((a) => a.status === 'falto').length;
  const visitsList = marked.filter((a) => a.status !== 'falto');
  const lateMins = marked.filter((a) => a.status === 'tarde' && a.lateMin).map((a) => a.lateMin);
  return {
    appts,
    reservas: appts.length,
    marcadas: marked.length,
    vino,
    tardes,
    faltas,
    visits: vino + tardes,
    lastVisit: visitsList[0] ? visitsList[0].date : null,
    firstDate: appts.length ? appts[appts.length - 1].date : null,
    avgLate: lateMins.length ? Math.round(lateMins.reduce((s, x) => s + x, 0) / lateMins.length) : null,
    faltaDates: marked.filter((a) => a.status === 'falto').map((a) => a.date),
  };
}

export function tierOf(client, s) {
  const contacto = !!client.phone || !!client.sentWhatsapp;
  if (s.faltas >= 2) return 'riesgo';
  if (s.visits === 0) return s.faltas === 0 && contacto ? 'nuevo' : 'riesgo';
  if (s.tardes === 0 && s.faltas === 0) {
    if (s.visits >= 3) return 'fiel';
    return contacto ? 'nuevo' : 'regular';
  }
  return 'regular';
}

const veces = (n) => (n === 1 ? '1 vez' : `${n} veces`);

export function tierNote(client, s, tier) {
  switch (tier) {
    case 'fiel': return `Fiel · ${s.visits} visitas`;
    case 'regular':
      if (s.tardes > 0 && s.tardes >= s.faltas) return 'Regular · suele llegar tarde';
      if (s.faltas > 0) return `Regular · faltó ${veces(s.faltas)}`;
      return `Regular · ${s.visits} ${s.visits === 1 ? 'visita' : 'visitas'}`;
    case 'nuevo':
      if (s.visits > 0) return `Nuevo · ${s.visits} ${s.visits === 1 ? 'visita' : 'visitas'}`;
      return client.sentWhatsapp ? 'Nuevo · mandó WhatsApp' : 'Nuevo · dejó teléfono';
    default:
      if (s.faltas >= 2) return `Riesgo · faltó ${s.faltas} de ${s.marcadas}`;
      if (s.faltas === 1) return 'Riesgo · faltó la 1ª vez';
      return 'Riesgo · 1ª vez, sin datos';
  }
}

export function tierDescription(client, s, tier) {
  switch (tier) {
    case 'fiel': return 'Viene siempre y a horario.';
    case 'regular':
      if (s.tardes > 0 && s.tardes >= s.faltas) return 'Viene siempre, pero suele llegar tarde.';
      if (s.faltas > 0) return 'Viene, pero faltó alguna vez.';
      return 'Vino pocas veces y todavía no dejó teléfono.';
    case 'nuevo': return s.visits > 0 ? 'Viene a horario. Con una visita más pasa a Fiel.' : 'Primera vez, pero dejó sus datos.';
    default:
      if (s.faltas >= 2) return 'Faltó varias veces sin avisar. Se puede liberar el turno.';
      return 'Primera vez y sin datos de contacto. Se puede liberar el turno.';
  }
}

export function clientInfo(state, clientId) {
  const client = state.clients.find((c) => c.id === clientId);
  if (!client) return null;
  const stats = clientStats(state, clientId);
  const tier = tierOf(client, stats);
  return { client, stats, tier, note: tierNote(client, stats, tier) };
}

// ---------------------------------------------------------------------
//  Teléfonos y WhatsApp
// ---------------------------------------------------------------------
export const digits = (s) => String(s || '').replace(/\D/g, '');

// Lleva un teléfono argentino al formato de wa.me (549 + área + número).
export function waNumber(phone) {
  let d = digits(phone);
  if (!d) return '';
  if (d.startsWith('549')) return d;
  if (d.startsWith('54')) return '549' + d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  d = d.replace(/^(\d{2,4})15(\d{6,8})$/, '$1$2'); // saca el 15
  return '549' + d;
}

export function waLink(phone, text) {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function waBarberoLink(text) {
  const n = digits(WHATSAPP_BARBERO);
  const valid = /^\d{10,15}$/.test(n) && !/X/i.test(WHATSAPP_BARBERO);
  return `https://wa.me/${valid ? n : ''}?text=${encodeURIComponent(text)}`;
}

export function maskPhone(phone) {
  const d = digits(phone);
  if (d.length < 7) return d;
  const area = d.startsWith('11') ? '11' : d.slice(0, 3);
  return `${area} •••• ${d.slice(-4)}`;
}

export const samePhone = (a, b) => {
  const x = digits(a), y = digits(b);
  return x.length >= 8 && y.length >= 8 && x.slice(-8) === y.slice(-8);
};

// ---------------------------------------------------------------------
//  Datos de ejemplo
// ---------------------------------------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rep = (v, n) => Array.from({ length: n }, () => v);

// hist: del más reciente al más viejo.
const CLIENTES = [
  { id: 'leo', name: 'Leo D.', phone: '3514125587', sentWhatsapp: true, start: 5, every: 10, pref: ['18:15', '10:30'], hist: rep('vino', 15) },
  { id: 'martin', name: 'Martín G.', phone: '3516320412', email: 'martin.g@mail.com', sentWhatsapp: true, start: 7, every: 12, pref: ['10:30', '11:15'], hist: rep('vino', 12) },
  { id: 'ramon', name: 'Ramón T.', phone: '3517780987', sentWhatsapp: true, start: 13, every: 14, pref: ['09:45', '10:30'], hist: rep('vino', 8) },
  { id: 'santi', name: 'Santi M.', phone: '3515543321', email: 'santi.m@mail.com', sentWhatsapp: true, start: 12, every: 15, pref: ['19:00', '18:15'], hist: rep('vino', 6) },
  { id: 'pablo', name: 'Pablo R.', phone: '3514423310', sentWhatsapp: true, start: 6, every: 14, pref: ['17:30', '18:15'],
    hist: ['tarde', 'vino', 'vino', 'falto', 'tarde', 'vino', 'vino', 'tarde', 'vino', 'vino'] },
  { id: 'nico', name: 'Nico R.', phone: '3516671290', sentWhatsapp: false, start: 9, every: 18, pref: ['09:45', '12:00'], hist: ['vino', 'vino', 'falto', 'vino', 'vino'] },
  { id: 'ramiro', name: 'Ramiro S.', phone: '3512344521', sentWhatsapp: true, hist: [] },
  { id: 'juan', name: 'Juan P.', phone: '', sentWhatsapp: false, hist: [] },
  { id: 'diego', name: 'Diego A.', phone: '3518812233', sentWhatsapp: false, start: 11, every: 20, pref: ['19:45'], hist: ['falto', 'falto', 'vino', 'falto'] },
  { id: 'fede', name: 'Fede L.', phone: '', sentWhatsapp: false, start: 16, every: 24, pref: ['12:45', '19:45'], hist: ['falto', 'vino', 'falto'] },
];

// Agenda de los próximos días: una entrada por turno libre de la grilla.
// null = libre, 'block' = bloqueado por el barbero.
const FUTURO = [
  ['martin', null, 'block', null, 'juan', 'pablo', null, null, 'ramiro', null, null, null],
  ['leo', 'ramon', null, 'diego', null, null, 'fede', null, null, null, 'santi', null],
  [null, 'nico', null, null, null, null, 'martin', null, null, null, null, null],
];

let codeRng = Math.random;
export function newCode(state) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += abc[Math.floor(codeRng() * abc.length)];
    if (!state.appts.some((a) => a.id === c)) return c;
  }
}

export function buildSeed(now = new Date()) {
  const today = ymd(now);
  const nm = now.getHours() * 60 + now.getMinutes();
  const r = rng(Number(today.replace(/-/g, '')));
  codeRng = r;

  const state = {
    version: 2,
    seedDay: today,
    config: JSON.parse(JSON.stringify(DEFAULT_CONFIG)),
    clients: [],
    appts: [],
    exceptions: [],
    me: null,
    review: { forcedShown: false },
  };

  const taken = new Set();
  const key = (d, t) => `${d} ${t}`;
  const add = (a) => {
    const appt = { id: newCode(state), status: null, sobre: false, source: 'cliente', lateMin: null, ...a };
    state.appts.push(appt);
    taken.add(key(appt.date, appt.time));
    return appt;
  };

  for (const c of CLIENTES) {
    state.clients.push({
      id: c.id, name: c.name, phone: c.phone, email: c.email || '',
      sentWhatsapp: c.sentWhatsapp, blocked: false,
      reviewDone: false, reviewShownAt: null,
    });
  }

  // 1) Dos turnos ya pasados y sin marcar (para "Para marcar").
  const past = [];
  for (let back = 0; back < 10 && past.length < 2; back++) {
    const d = addDays(today, -back);
    const sl = slotsFor(state, d).map((s) => s.time).reverse();
    for (const t of sl) {
      if (back === 0 && toMin(t) > nm) continue;
      past.push({ d, t });
      if (past.length === 2) break;
    }
  }
  const pendClients = ['nico', 'santi'];
  past.forEach((p, i) => add({ date: p.d, time: p.t, clientId: pendClients[i] }));

  // 2) Historial de cada cliente, coherente con su categoría.
  for (const c of CLIENTES) {
    let daysAgo = c.start;
    for (const status of c.hist) {
      let placed = false;
      for (let shift = 0; shift < 10 && !placed; shift++) {
        const d = addDays(today, -(daysAgo + shift));
        const sl = slotsFor(state, d).map((s) => s.time);
        if (!sl.length) continue;
        const prefs = (c.pref || []).filter((t) => sl.includes(t));
        const options = [...prefs, ...sl.filter((t) => !prefs.includes(t))];
        const t = options.find((x) => !taken.has(key(d, x)));
        if (!t) continue;
        add({ date: d, time: t, clientId: c.id, status, lateMin: status === 'tarde' ? (r() < 0.5 ? 10 : 15) : null });
        placed = true;
      }
      daysAgo += c.every + Math.floor(r() * 4) - 1;
    }
  }

  // 3) Clientes de paso (sin ficha) para que los números tengan volumen.
  const baseDia = { 2: 0.42, 3: 0.55, 4: 0.5, 5: 0.68, 6: 0.86 };
  for (let back = 0; back <= 120; back++) {
    const d = addDays(today, -back);
    const wd = dow(d);
    for (const { time } of slotsFor(state, d)) {
      if (taken.has(key(d, time))) continue;
      const tm = toMin(time);
      if (back === 0 && tm > nm) continue;
      if (back === 0 && past.some((p) => p.d === d && p.t === time)) continue;
      let p = baseDia[wd] ?? 0.4;
      const h = Math.floor(tm / 60);
      if (h === 9) p -= 0.18;
      if (h >= 18) p += wd === 6 ? -0.25 : 0.18;
      if (h >= 10 && h <= 12 && wd === 6) p += 0.1;
      if (r() > Math.max(0.05, Math.min(0.97, p))) continue;
      const x = r();
      const status = back === 0 ? 'vino' : x < 0.84 ? 'vino' : x < 0.94 ? 'tarde' : 'falto';
      add({ date: d, time, clientId: null, status, lateMin: status === 'tarde' ? 10 : null });
    }
  }

  // 4) Turnos de hoy y los próximos días.
  visibleDays(state, today).forEach((d, i) => {
    const sl = slotsFor(state, d).map((s) => s.time).filter((t) => d !== today || toMin(t) > nm);
    const pattern = FUTURO[i] || [];
    sl.forEach((t, j) => {
      const who = pattern[j];
      if (!who || taken.has(key(d, t))) return;
      if (who === 'block') {
        state.exceptions.push({ id: 'ex-' + d + t, date: d, type: 'hora', time: t });
      } else {
        add({ date: d, time: t, clientId: who, source: who === 'juan' ? 'barbero' : 'cliente' });
      }
    });
  });

  // 5) Excepciones de fin de año.
  const y = now.getFullYear();
  const xmasYear = today > `${y}-12-24` ? y + 1 : y;
  state.exceptions.push({ id: 'ex-nochebuena', date: `${xmasYear}-12-24`, type: 'manana', time: null });
  state.exceptions.push({ id: 'ex-navidad', date: `${xmasYear}-12-25`, type: 'cerrado', time: null });

  codeRng = Math.random;
  return state;
}
