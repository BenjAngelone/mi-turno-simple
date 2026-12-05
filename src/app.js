// =====================================================================
//  Mi Turno Simple · router y vistas (SPA por hash, sin compilar)
// =====================================================================
import {
  NEGOCIO, TIERS, DIAS, DIAS_LARGOS, MESES, WEEK_ORDER,
  ymd, parseYmd, addDays, toMin, fromMin, dow, todayStr, nowMin, shortTime,
  slotsFor, openFranjas, isBlocked, weeklySlotCount, visibleDays, franjaSlots,
  clientInfo, tierDescription, buildSeed, newCode,
  waLink, waBarberoLink, maskPhone, samePhone, digits,
} from './data.js';

// Cada negocio guarda sus datos aparte, así dos demos en el mismo celular no se mezclan.
const STORE_KEY = `mts-${NEGOCIO.slug}`;
const DISMISS_INSTALL = `mts-${NEGOCIO.slug}-install-off`;
const DISMISS_WELCOME = `mts-${NEGOCIO.slug}-welcome-off`;
const NOMBRE = NEGOCIO.nombre;
const NOMBRE_UP = NOMBRE.toUpperCase();

// ---------------------------------------------------------------------
//  Estado
// ---------------------------------------------------------------------
let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    // Los datos de ejemplo se arman relativos a hoy: un día nuevo, demo nueva.
    if (s && s.version === 2 && s.seedDay === todayStr()) return s;
  } catch { /* datos rotos: se regeneran */ }
  const s = buildSeed(new Date());
  persist(s);
  return s;
}
function persist(s) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* sin espacio: sigue en memoria */ }
}
const save = () => persist(state);

// Estado efímero de la interfaz (no se guarda).
const ui = {
  cDay: null,
  aDay: null,
  marked: new Set(),
  clFilter: 'todos',
  clQuery: '',
  period: 'semana',
  nt: null,
  hd: null,
  exc: null,
  histAll: false,
  demoOpen: false,
  toast: '',
  reviewDismissed: false,
  installEvt: null,
  routeKey: '',
  prevPath: '',
};

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (n) => '$ ' + Math.round(n).toLocaleString('es-AR');
const kMoney = (n) => '$' + (n / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + 'k';
const num = (d) => parseYmd(d).getDate();
const mon = (d) => MESES[parseYmd(d).getMonth()];
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

function rel(d) {
  const t = todayStr();
  if (d === t) return 'hoy';
  if (d === addDays(t, 1)) return 'mañana';
  if (d === addDays(t, -1)) return 'ayer';
  return '';
}
// "hoy vie 4", "mañana sáb 5", "lun 7"
function dayLabel(d) {
  const r = rel(d);
  const base = `${DIAS[dow(d)]} ${num(d)}`;
  return r === 'hoy' || r === 'mañana' ? `${r} ${base}` : base;
}
const shortDate = (d) => `${cap(DIAS[dow(d)])} ${num(d)} ${mon(d)}`;
function lastLabel(d) {
  if (!d) return '—';
  const r = rel(d);
  return r === 'hoy' || r === 'ayer' ? r : `${num(d)} ${mon(d)}`;
}
function shortName(full) {
  const p = full.trim().split(/\s+/);
  if (p.length < 2) return cap(p[0] || '');
  const last = p[p.length - 1];
  if (/^[A-ZÁÉÍÓÚÑ]\.?$/i.test(last)) return `${cap(p[0])} ${last.charAt(0).toUpperCase()}.`;
  return `${cap(p[0])} ${last.charAt(0).toUpperCase()}.`;
}
const isPast = (d, t) => d < todayStr() || (d === todayStr() && toMin(t) <= nowMin());
const apptAt = (d, t) => state.appts.find((a) => a.date === d && a.time === t);
const clientById = (id) => state.clients.find((c) => c.id === id);
const apptName = (a) => (a.clientId ? clientById(a.clientId)?.name : null) || 'Sin ficha';
const turnoLink = (id) => `${location.origin}${location.pathname}#/confirmado/${id}`;

function toast(msg) {
  ui.toast = msg;
  const live = $('#live');
  if (live) live.textContent = msg;
  renderOverlay();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { ui.toast = ''; renderOverlay(); }, 2600);
}

// ---------------------------------------------------------------------
//  Íconos (trazo simple, sin emojis)
// ---------------------------------------------------------------------
const svg = (w, body, { stroke = 'currentColor', sw = 1.8, fill = 'none' } = {}) =>
  `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const IC = {
  chat: (w = 20, c) => svg(w, '<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/>', { stroke: c }),
  pin: (w = 14, c) => svg(w, '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', { stroke: c, sw: 2 }),
  clock: (w = 18, c, sw = 2) => svg(w, '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', { stroke: c, sw }),
  check: (w = 16, c) => svg(w, '<path d="M5 12l5 5 9-10"/>', { stroke: c, sw: 2.4 }),
  x: (w = 16, c, sw = 2.4) => svg(w, '<path d="M6 6l12 12M18 6L6 18"/>', { stroke: c, sw }),
  ban: (w = 18, c) => svg(w, '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', { stroke: c }),
  trash: (w = 18, c) => svg(w, '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', { stroke: c }),
  copy: (w = 16, c) => svg(w, '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', { stroke: c, sw: 2 }),
  cal: (w = 22, c) => svg(w, '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', { stroke: c }),
  users: (w = 22, c) => svg(w, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/>', { stroke: c }),
  bars: (w = 22, c) => svg(w, '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', { stroke: c }),
  scissors: (w = 40, c) => svg(w, '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.2 8.2L20 20M8.2 15.8L20 4M13.5 12h.01"/>', { stroke: c, sw: 1.6 }),
  search: (w = 18, c) => svg(w, '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', { stroke: c, sw: 2 }),
  star: (w = 30) => `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="#B4801F" stroke="#1C1A17" stroke-width="1.4" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
  home: (w = 18, c) => svg(w, '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5"/>', { stroke: c, sw: 2 }),
};

// Nombre en el encabezado del cliente: 1ª palabra grande, el resto espaciado abajo
// (como TIJERA / NEGRA). Se achica solo si el nombre es largo.
function brandTitle() {
  const words = (NEGOCIO.logo || NOMBRE_UP.split(/\s+/)).map((w) => String(w).toUpperCase());
  // Sin "logo" en negocios.json: corta donde las dos líneas queden más parejas.
  let cut = 1;
  if (!NEGOCIO.logo && words.length > 2) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (diff < best) { best = diff; cut = i; }
    }
  }
  const l1 = words.slice(0, cut).join(' ');
  const l2 = words.slice(cut).join(' ');
  const s1 = Math.min(44, Math.floor(330 / (l1.length * 0.8)));
  const s2 = Math.min(30, Math.floor(330 / (Math.max(l2.length, 1) * 1.06)));
  return `<h1 aria-label="${esc(NOMBRE)}"><span style="font-size:${s1}px;letter-spacing:.03em;padding:0">${esc(l1)}</span>${l2 ? `<span style="font-size:${s2}px">${esc(l2)}</span>` : ''}</h1>`;
}

function segs(tier) {
  const t = TIERS[tier];
  return `<span class="segs" aria-hidden="true">${[0, 1, 2, 3]
    .map((i) => (i < t.n ? `<span class="seg" style="background:${t.color}"></span>` : '<span class="seg empty"></span>'))
    .join('')}</span>`;
}
const tierChip = (info, text) =>
  `<span class="tier" style="color:${TIERS[info.tier].fg}">${segs(info.tier)}${esc(text ?? info.note)}</span>`;

const NAV = (active) => {
  const items = [
    ['agenda', '#/barbero', 'Agenda', IC.cal],
    ['clientes', '#/barbero/clientes', 'Clientes', IC.users],
    ['numeros', '#/barbero/numeros', 'Números', IC.bars],
    ['horarios', '#/barbero/horarios', 'Horarios', (w, c) => IC.clock(w, c, 1.8)],
  ];
  return `<nav class="bnav" aria-label="Secciones">${items
    .map(([k, href, label, ic]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ''}>${ic(22)}${label}</a>`)
    .join('')}</nav>`;
};

// ---------------------------------------------------------------------
//  Reglas de agenda
// ---------------------------------------------------------------------
// Turnos de la grilla que ve el cliente (nunca los pasados ni sobreturnos).
function clientSlots(d) {
  return slotsFor(state, d)
    .filter((s) => !(d === todayStr() && toMin(s.time) <= nowMin()))
    .map((s) => ({ ...s, free: !apptAt(d, s.time) && !isBlocked(state, d, s.time) }));
}
const freeForClient = (d, t) => clientSlots(d).some((s) => s.time === t && s.free);

function franjaOf(t) {
  return toMin(t) < toMin(state.config.franjas.t.from) - 60 ? 'm' : 't';
}

// Ítems futuros de la agenda del barbero para un día.
function agendaItems(d) {
  const today = d === todayStr();
  const nm = nowMin();
  const slots = slotsFor(state, d);
  const slotTimes = new Set(slots.map((s) => s.time));
  const out = { m: [], t: [] };
  for (const s of slots) out[s.franja].push({ time: s.time });
  for (const a of state.appts) {
    if (a.date === d && !slotTimes.has(a.time)) out[franjaOf(a.time)].push({ time: a.time });
  }
  for (const f of ['m', 't']) {
    out[f] = out[f]
      .filter((it) => !today || toMin(it.time) > nm)
      .sort((a, b) => toMin(a.time) - toMin(b.time))
      .map((it) => {
        const appt = apptAt(d, it.time);
        if (appt) return { ...it, kind: 'booked', appt };
        if (isBlocked(state, d, it.time)) return { ...it, kind: 'blocked' };
        return { ...it, kind: 'free' };
      });
  }
  return out;
}

function pendingList() {
  const list = state.appts.filter((a) => (a.status == null && isPast(a.date, a.time)) || ui.marked.has(a.id));
  return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

function setBlock(d, t, on) {
  state.exceptions = state.exceptions.filter((e) => !(e.type === 'hora' && e.date === d && e.time === t));
  if (on) state.exceptions.push({ id: 'ex-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: d, type: 'hora', time: t });
}

// ---------------------------------------------------------------------
//  Router
// ---------------------------------------------------------------------
function parseRoute() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path, parts, q };
}

function onRouteEnter(r) {
  const p = r.parts;
  if (p[0] === 'barbero' && p[1] === 'nuevo') initNuevo(r.q);
  if (p[0] === 'barbero' && p[1] === 'horarios') { ui.hd = JSON.parse(JSON.stringify(state.config)); ui.exc = null; }
  if (p[0] === 'barbero' && p[1] === 'cliente') ui.histAll = false;
  if (p[0] === 'confirmado') ui.cancelArm = false;
}

function render() {
  const r = parseRoute();
  const p = r.parts;
  const key = r.path + '?' + new URLSearchParams(r.q).toString();
  const changed = key !== ui.routeKey;
  const prevPath = ui.routeKey.split('?')[0];
  if (changed) {
    ui.prevPath = prevPath;
    onRouteEnter(r);
  }

  let html;
  let title = `${NEGOCIO.nombreCompleto} · Turnos`;
  let barbero = false;
  let nav = false;
  if (p[0] === 'barbero') {
    barbero = true;
    nav = true;
    switch (p[1]) {
      case 'nuevo': html = viewNuevo(); nav = false; title = 'Nuevo turno · ' + NOMBRE; break;
      case 'agendado': html = viewAgendado(p[2]); nav = false; title = 'Turno agendado · ' + NOMBRE; break;
      case 'cliente': html = viewFicha(p[2]); nav = false; title = 'Ficha del cliente · ' + NOMBRE; break;
      case 'clientes': html = viewClientes(); title = 'Clientes · ' + NOMBRE; break;
      case 'numeros': html = viewNumeros(); title = 'Números · ' + NOMBRE; break;
      case 'horarios': html = viewHorarios(); title = 'Horarios · ' + NOMBRE; break;
      default: html = viewAgenda(); title = 'Agenda · ' + NOMBRE;
    }
  } else if (p[0] === 'reservar') {
    html = viewTurnos(r.q.d);
    title = 'Reservar turno · ' + NOMBRE;
  } else if (p[0] === 'confirmado') {
    html = viewConfirmado(p[1]);
    title = 'Turno reservado · ' + NOMBRE;
  } else {
    html = viewTurnos();
  }
  document.title = title;
  $('#app').innerHTML = html;
  ui.view = { barbero, nav };
  renderOverlay();

  const sheetRoutes = ['/', '', 'reservar'];
  const both = sheetRoutes.includes(p[0] ?? '') && sheetRoutes.includes(prevPath.split('/').filter(Boolean)[0] ?? '');
  if (changed && !both) window.scrollTo(0, 0);
  ui.routeKey = key;

  if (changed && p[0] === 'reservar') $('#rs-t')?.focus({ preventScroll: true });
}

function renderOverlay() {
  const r = parseRoute();
  const p = r.parts;
  let html = '';
  if (p[0] === 'reservar') html += sheetReserva(p[1], r.q.d);
  else if (!p[0]) html += reviewOverlay();
  const v = ui.view || {};
  const modal = p[0] === 'reservar' || html.includes('class="review');
  if (!modal) html += demoPill(v.barbero, v.nav);
  if (ui.toast) html += `<div class="toast" role="status">${esc(ui.toast)}</div>`;
  $('#overlay').innerHTML = html;
  document.body.style.overflow = p[0] === 'reservar' || $('.review') ? 'hidden' : '';
}

// ---------------------------------------------------------------------
//  Vistas · Cliente
// ---------------------------------------------------------------------
function viewTurnos(forceDay) {
  const days = visibleDays(state);
  if (forceDay && days.includes(forceDay)) ui.cDay = forceDay;
  if (!days.includes(ui.cDay)) ui.cDay = days[0];
  const d = ui.cDay;

  const tabs = days.map((day, i) => {
    const open = slotsFor(state, day).length > 0;
    const free = clientSlots(day).filter((s) => s.free).length;
    const sub = open ? `${i === 0 ? DIAS[dow(day)] + ' · ' : ''}${plural(free, 'libre', 'libres')}` : `${i === 0 ? DIAS[dow(day)] + ' · ' : ''}cerrado`;
    return `<button role="tab" class="daytab" aria-selected="${day === d}" data-act="cday" data-d="${day}">
      <span class="d1">${i === 0 ? 'Hoy' : cap(DIAS[dow(day)])}</span><span class="d2">${num(day)}</span><span class="d3">${sub}</span></button>`;
  }).join('');

  const slots = clientSlots(d);
  let body = '';
  if (!slotsFor(state, d).length) {
    body = '<p class="empty-card">Ese día la barbería está cerrada. Mirá los otros días.</p>';
  } else if (!slots.length) {
    body = '<p class="empty-card">Por hoy ya no quedan turnos. Mirá los próximos días.</p>';
  } else {
    for (const f of ['m', 't']) {
      const list = slots.filter((s) => s.franja === f);
      if (!list.length) continue;
      const free = list.filter((s) => s.free).length;
      body += `<section style="display:flex;flex-direction:column;gap:10px" aria-label="${f === 'm' ? 'Mañana' : 'Tarde'}">
        <div class="secthead"><h2>${f === 'm' ? 'Mañana' : 'Tarde'}</h2><span class="line"></span><span class="meta">${plural(free, 'libre', 'libres')}</span></div>
        <div class="slotgrid">${list.map((s) => s.free
          ? `<a class="slot free" href="#/reservar/${s.time}?d=${d}" aria-label="Reservar ${dayLabel(d)} a las ${s.time}"><span class="t">${s.time}</span><span class="s">Libre · reservar →</span></a>`
          : `<div class="slot busy taken"><span class="t">${s.time}</span><span class="s">Ocupado</span></div>`).join('')}</div>
      </section>`;
    }
  }

  return `
  <header class="brand rays">
    <p class="pre">★ ${esc(NEGOCIO.rubro)} ★</p>
    ${brandTitle()}
    <p class="addr">${esc(NEGOCIO.direccionCorta)}
      <a href="${NEGOCIO.maps}" target="_blank" rel="noopener">${IC.pin(14, '#EDE4D0')}Cómo llegar</a></p>
    <div class="rule"><span>Pedí tu turno</span></div>
  </header>
  <main class="cmain">
    <div role="tablist" aria-label="Día" class="daytabs">${tabs}</div>
    <div class="legend" aria-hidden="true"><span><i></i>Libre</span><span><i class="taken"></i>Ocupado</span></div>
    ${body}
    <p class="note">${IC.chat(18, '#1C1A17')}Después de reservar, le avisás al barbero por WhatsApp.</p>
  </main>`;
}

function sheetReserva(time, d) {
  if (!d || !time) return '';
  const ok = freeForClient(d, time);
  const inner = ok
    ? `<div class="head">
        <span class="k">Tu turno</span>
        <h1 id="rs-t" tabindex="-1">${cap(dayLabel(d))} · ${esc(time)}</h1>
        <span style="font-size:14px;color:#4A443B">${NEGOCIO.nombreCompleto} · ${state.config.duration} min</span>
      </div>
      <form id="f-reserva" novalidate>
        <label class="field"><span>Tu nombre <span style="color:#9C3F1B">*</span></span>
          <input class="input strong" name="name" type="text" required autocomplete="given-name" placeholder="Ej: Martín" aria-describedby="err-name"></label>
        <p class="err" id="err-name" hidden>Poné tu nombre así el barbero sabe quién viene.</p>
        <div class="divider-txt"><span style="font-size:12px;color:#5E574B">Opcional · suma confianza</span></div>
        <label class="field"><span>Teléfono / WhatsApp</span>
          <input class="input" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="351 234 5678"></label>
        <label class="field"><span>Email</span>
          <input class="input" name="email" type="email" autocomplete="email" placeholder="vos@mail.com"></label>
        <button type="submit" class="btn-main" style="margin-top:4px">Reservar turno</button>
      </form>`
    : `<div class="head"><span class="k">Tu turno</span><h1 id="rs-t" tabindex="-1">Ese turno ya no está</h1></div>
       <p style="font-size:15px;color:#4A443B">Alguien lo reservó recién o ya pasó la hora. Elegí otro horario.</p>`;
  return `<div class="scrim" data-act="close-sheet" aria-hidden="true"></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="rs-t">
      <span class="grabber" aria-hidden="true"></span>
      ${inner}
      <a href="#/" class="btn-link" style="align-self:center;text-decoration:none">Elegir otro horario</a>
    </section>`;
}

function submitReserva(form) {
  const r = parseRoute();
  const time = r.parts[1];
  const d = r.q.d;
  const name = form.name.value.trim().replace(/\s+/g, ' ');
  const phone = form.phone.value.trim();
  const email = form.email.value.trim();
  const err = $('#err-name');
  if (!name) {
    err.hidden = false;
    form.name.setAttribute('aria-invalid', 'true');
    form.name.focus();
    return;
  }
  if (!freeForClient(d, time)) { toast('Ese turno se acaba de ocupar. Elegí otro.'); location.hash = '#/'; return; }

  let client = phone ? state.clients.find((c) => samePhone(c.phone, phone)) : null;
  if (!client && state.me) {
    const me = clientById(state.me);
    if (me && firstName(me.name).toLowerCase() === firstName(name).toLowerCase()) client = me;
  }
  if (client && client.blocked) {
    toast('No pudimos tomar la reserva. Escribile al barbero por WhatsApp.');
    return;
  }
  if (!client) {
    client = {
      id: 'c' + Date.now().toString(36), name: shortName(name), phone, email,
      sentWhatsapp: false, blocked: false, reviewDone: false, reviewShownAt: null,
    };
    state.clients.push(client);
  } else {
    if (!client.phone && phone) client.phone = phone;
    if (!client.email && email) client.email = email;
  }
  const appt = { id: newCode(state), date: d, time, clientId: client.id, status: null, sobre: false, source: 'cliente', lateMin: null, name };
  state.appts.push(appt);
  state.me = client.id;
  save();
  location.hash = '#/confirmado/' + appt.id;
}

// En el celular, abrir WhatsApp/Maps en una pestaña nueva deja esa pestaña en blanco
// cuando el link salta a la app. Ahí se abre en la misma pestaña: al volver, sigue la demo.
const isMobile = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const msgCliente = (name, d, t) => `Hola! Soy ${name}. Reservé el turno de ${dayLabel(d)} a las ${t}. ¡Nos vemos!`;

function viewConfirmado(id) {
  const a = state.appts.find((x) => x.id === id);
  if (!a) {
    return `<main class="center-page rays-light" style="justify-content:center;text-align:center">
      <h1 class="slab" style="font-size:30px">No encontramos ese turno</h1>
      <p style="font-size:15px;color:#4A443B;max-width:300px">En esta demo cada turno vive en el celular donde se cargó, o ya se canceló.</p>
      <a class="btn-main" href="#/">Ver turnos libres</a></main>`;
  }
  const name = a.name || apptName(a);
  const fromClient = a.source === 'cliente';
  const future = !isPast(a.date, a.time);
  const msg = msgCliente(a.name || firstName(name), a.date, a.time);
  return `<main class="center-page rays-light">
    <div class="stamp" aria-hidden="true" style="width:112px;height:112px;border:3px solid #2E5A4F;outline:1.5px solid #2E5A4F;outline-offset:4px;color:#2E5A4F">
      <div><span class="cond" style="font-size:11px;letter-spacing:.25em">★ TURNO ★</span>
      <span class="slab" style="font-size:19px;letter-spacing:.04em">RESERVADO</span>
      <span class="cond" style="font-size:10px;letter-spacing:.12em">${esc(NOMBRE_UP)}</span></div>
    </div>
    <div style="text-align:center;display:flex;flex-direction:column;gap:6px;align-items:center">
      <h1 class="slab" style="font-size:34px;line-height:1.1">¡Listo, ${esc(firstName(name))}!</h1>
      <p style="font-size:15px;color:#4A443B;max-width:300px">${fromClient
        ? (a.waSent ? 'Tu lugar quedó guardado y el barbero ya tiene tu aviso. ¡Nos vemos!' : 'Tu lugar quedó guardado. Ahora avisale al barbero por WhatsApp para asentar la reserva.')
        : 'El barbero te guardó este turno. Si no podés venir, cancelalo desde acá.'}</p>
    </div>
    <div class="ticket">
      <div style="padding:16px 20px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
        <div style="display:flex;flex-direction:column"><span class="lbl">Día</span><span class="val">${shortDate(a.date)}</span></div>
        <div style="display:flex;flex-direction:column"><span class="lbl">Hora</span><span class="val">${a.time}</span></div>
      </div>
      <div class="cut" aria-hidden="true"></div>
      <div style="padding:12px 12px 12px 20px;font-size:14px;color:#4A443B;display:flex;justify-content:space-between;align-items:center;gap:10px">
        <span style="display:flex;flex-direction:column"><span style="color:#1C1A17;font-weight:600">${NEGOCIO.nombreCompleto}</span><span>${NEGOCIO.direccionCorta}</span></span>
        <a href="${NEGOCIO.maps}" target="_blank" rel="noopener" class="btn-line" style="height:44px;min-height:44px;border-radius:10px;font-size:13px;flex:none">${IC.pin(16, '#1C1A17')}Cómo llegar</a>
      </div>
    </div>
    ${fromClient ? `<div style="width:100%;display:flex;flex-direction:column;gap:8px">
      <span style="font-size:12px;color:#5E574B;font-weight:600;letter-spacing:.04em">MENSAJE QUE SE ENVÍA</span>
      <div class="bubble">${esc(msg)}</div></div>` : ''}
    <div style="width:100%;margin-top:auto;display:flex;flex-direction:column;gap:10px">
      <a class="btn-main" href="${waBarberoLink(fromClient ? msg : `Hola! Soy ${firstName(name)}. Tengo turno el ${dayLabel(a.date)} a las ${a.time}.`)}" target="_blank" rel="noopener"${fromClient ? ` data-act="wa-sent" data-id="${a.id}"` : ''}>${IC.chat(20, '#EDE4D0')}${fromClient ? (a.waSent ? 'Volver a enviar por WhatsApp' : 'Enviar reserva por WhatsApp') : 'Escribirle al barbero'}</a>
      ${future ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
        <button class="btn-line" data-act="ics" data-id="${a.id}">Al calendario</button>
        <button class="btn-line" data-act="cancel-appt" data-id="${a.id}">Cancelar turno</button>
      </div>` : ''}
      <a href="#/" class="btn-link" style="align-self:center;text-decoration:none">Volver a los turnos</a>
    </div>
  </main>`;
}

function reviewTarget() {
  if (ui.reviewDismissed) return null;
  const forced = new URLSearchParams(location.search).get('demo') === 'resena';
  if (forced) {
    let info = state.me ? clientInfo(state, state.me) : null;
    if (!info || info.tier !== 'fiel') info = clientInfo(state, 'martin');
    if (!info || info.client.reviewDone) return null;
    return info;
  }
  if (!state.me) return null;
  const info = clientInfo(state, state.me);
  if (!info || info.tier !== 'fiel' || info.client.reviewDone) return null;
  const lastMarked = info.stats.appts.find((a) => a.status);
  if (!lastMarked || lastMarked.status !== 'vino') return null;
  const shown = info.client.reviewShownAt;
  if (shown != null && info.stats.visits - shown < 5) return null; // como mucho 1 vez cada 5 visitas
  return info;
}

function reviewOverlay() {
  const info = reviewTarget();
  if (!info) return '';
  return `<div class="scrim" aria-hidden="true" style="background:rgba(20,18,15,.66)"></div>
  <section class="review rays-card" role="dialog" aria-modal="true" aria-labelledby="resena-t">
    <span class="badge">★ CLIENTE DE LA CASA ★</span>
    <div class="medal" aria-hidden="true">${IC.scissors(40, '#1C1A17')}</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      <span style="font-size:14px;color:#4A443B">Visita nº ${info.stats.visits} · ¡gracias, ${esc(firstName(info.client.name))}!</span>
      <h1 id="resena-t">Contanos qué te pareció</h1>
    </div>
    <div role="img" aria-label="Cinco estrellas" style="display:flex;gap:6px">${IC.star().repeat(5)}</div>
    <p style="font-size:15px;line-height:1.45;color:#2E2A24;max-width:290px">Una reseña en Google Maps nos ayuda un montón a que más gente encuentre la ${esc(NEGOCIO.rubro.toLowerCase())}. Te lleva un minuto.</p>
    <a class="btn-main" href="${NEGOCIO.maps}" target="_blank" rel="noopener" data-act="review-go" data-id="${info.client.id}" style="margin-top:4px;border-radius:12px;font-size:15px;letter-spacing:.06em;white-space:nowrap;padding:0 10px">${IC.pin(18, '#EDE4D0')}Dejar reseña en Google Maps</a>
    <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
      <button class="btn-link" style="text-decoration:none;padding:12px 10px" data-act="review-later" data-id="${info.client.id}">Ahora no</button>
      <span aria-hidden="true" style="padding:12px 0;color:#5E574B">·</span>
      <button class="btn-link" style="text-decoration:none;padding:12px 10px;color:#4A443B" data-act="review-done" data-id="${info.client.id}">Ya dejé una</button>
    </div>
  </section>`;
}

// ---------------------------------------------------------------------
//  Vistas · Barbero
// ---------------------------------------------------------------------
function viewAgenda() {
  const days = visibleDays(state);
  if (!days.includes(ui.aDay)) ui.aDay = days[0];
  const d = ui.aDay;
  const today = todayStr();
  const isToday = d === today;
  const price = state.config.price;

  const tabs = days.map((day, i) => {
    const total = slotsFor(state, day).length;
    const booked = state.appts.filter((a) => a.date === day).length;
    return `<button role="tab" class="ag-tab" aria-selected="${day === d}" data-act="aday" data-d="${day}">
      <span class="a">${i === 0 ? 'Hoy' : DIAS[dow(day)]} ${num(day)}</span><span class="b">${total ? `${booked} de ${total}` : 'cerrado'}</span></button>`;
  }).join('');

  const dayAppts = state.appts.filter((a) => a.date === d);
  const items = agendaItems(d);
  const libres = [...items.m, ...items.t].filter((x) => x.kind === 'free' && slotsFor(state, d).some((s) => s.time === x.time)).length;

  // Para marcar
  let pend = '';
  if (isToday) {
    const list = pendingList();
    const left = list.filter((a) => a.status == null).length;
    if (list.length) {
      const labels = { vino: 'Vino', tarde: 'Llegó tarde', falto: 'Faltó' };
      pend = `<section class="pend" aria-label="Turnos pasados para marcar">
        <div style="display:flex;align-items:center;justify-content:space-between"><h2>PARA MARCAR · ${left}</h2><span style="font-size:12px;color:#4A443B">¿Vinieron?</span></div>
        ${list.map((a) => `<div class="row">
          <div class="who"><span class="t">${a.date === today ? a.time : `${rel(a.date) === 'ayer' ? 'Ayer' : cap(DIAS[dow(a.date)]) + ' ' + num(a.date)} · ${a.time}`}</span>
            ${a.clientId ? `<a href="#/barbero/cliente/${a.clientId}">${esc(apptName(a))}</a>` : `<span style="font-weight:600">${esc(apptName(a))}</span>`}</div>
          ${a.status == null
            ? `<div class="marks" role="group" aria-label="Marcar a ${esc(apptName(a))}">
                <button class="mark vino" data-act="mark" data-v="vino" data-id="${a.id}">${IC.check(16, '#F4EDDD')}Vino</button>
                <button class="mark" data-act="mark" data-v="tarde" data-id="${a.id}">${IC.clock(16, '#1C1A17')}Tarde</button>
                <button class="mark falto" data-act="mark" data-v="falto" data-id="${a.id}">${IC.x(16, '#9C3F1B')}Faltó</button></div>`
            : `<div class="marked"><span>Marcado: ${labels[a.status]}</span><button data-act="unmark" data-id="${a.id}">Deshacer</button></div>`}
        </div>`).join('')}
      </section>`;
    }
  }

  const nowLine = isToday ? `<div class="nowline"><i></i><span>AHORA · ${fromMin(nowMin())}</span><b></b></div>` : '';

  const franjasOpen = openFranjas(state, d);
  let sections = '';
  for (const f of ['m', 't']) {
    const list = items[f];
    if (!list.length) continue;
    const fr = state.config.franjas[f];
    const freeGrid = list.filter((x) => x.kind === 'free');
    const blocked = list.filter((x) => x.kind === 'blocked');
    const franjaBtn = freeGrid.length
      ? `<button class="btn-u" data-act="block-franja" data-d="${d}" data-f="${f}" data-on="1">Bloquear franja</button>`
      : blocked.length ? `<button class="btn-u" data-act="block-franja" data-d="${d}" data-f="${f}" data-on="0">Desbloquear franja</button>` : '';
    let rows = '';
    list.forEach((it, i) => {
      rows += agendaRow(d, it);
      const next = list[i + 1];
      if (it.kind === 'booked' && next) {
        const t = fromMin(Math.max(toMin(it.time) + 5, toMin(next.time) - 15));
        rows += `<a class="sobre-link" href="#/barbero/nuevo?modo=sobre&d=${d}&h=${t}" aria-label="Agregar sobreturno después de las ${it.time}"><span>+ Sobreturno</span></a>`;
      }
    });
    sections += `<section class="franja" aria-label="${f === 'm' ? 'Mañana' : 'Tarde'}">
      <div class="secthead"><h2>${f === 'm' ? 'Mañana' : 'Tarde'}</h2>
        <span class="meta">${franjasOpen.includes(f) ? `${shortTime(fr.from)} a ${shortTime(fr.to)}` : 'fuera de horario'}</span>
        <span class="line"></span>${franjaBtn}</div>
      ${rows}</section>`;
  }
  if (!sections) {
    sections = slotsFor(state, d).length
      ? '<p class="empty-card">No quedan turnos por delante hoy. Mañana más.</p>'
      : '<p class="empty-card">Este día la barbería está cerrada.</p>';
  }

  const welcome = NEGOCIO.dueno && !localStorage.getItem(DISMISS_WELCOME)
    ? `<section class="welcome" aria-label="Bienvenida">
        <div style="display:flex;flex-direction:column;gap:4px;flex:1">
          <span class="cond" style="font-size:12px;letter-spacing:.22em;color:#9C3F1B">★ HECHA PARA ${esc(NOMBRE_UP)} ★</span>
          <p style="font-family:'Alfa Slab One',Georgia,serif;font-size:22px;line-height:1.15">${esc(NEGOCIO.dueno)}, esta agenda ya es tuya.</p>
          <p style="font-size:14px;line-height:1.4;color:#4A443B">Probala como en un día de trabajo: marcá quién vino, agendá, bloqueá horarios. Los clientes y turnos son de ejemplo y lo que cargues queda solo en tu celular.</p>
        </div>
        <button class="icon-btn soft" data-act="welcome-off" aria-label="Cerrar bienvenida" style="align-self:flex-start">${IC.x(16, '#1C1A17', 2)}</button>
      </section>` : '';

  const install = ui.installEvt && !localStorage.getItem(DISMISS_INSTALL)
    ? `<div class="install"><p><b>Tené la agenda a mano.</b><br>Instalala en el celular, abre sin conexión.</p>
        <button class="go" data-act="install">Agregar a inicio</button>
        <button class="x" data-act="install-off" aria-label="No mostrar más">${IC.x(16, '#EDE4D0', 2)}</button></div>` : '';

  return `
  <header class="top rays-low" style="gap:16px">
    <div style="display:flex;align-items:flex-end;justify-content:space-between">
      <div style="display:flex;flex-direction:column">
        <span class="kicker">${esc(NOMBRE)} · ${DIAS[dow(today)]} ${num(today)} ${mon(today)}</span>
        <h1>Agenda</h1>
      </div>
      <a href="#/barbero/horarios" class="icon-btn light" aria-label="Configurar horarios" style="color:#EDE4D0">${IC.clock(20, '#EDE4D0', 1.8)}</a>
    </div>
    <div role="tablist" aria-label="Día" class="ag-tabs">${tabs}</div>
  </header>
  <div class="statbar">
    <div><span class="l">Turnos</span><span class="v">${dayAppts.length}</span></div>
    <div><span class="l">Libres</span><span class="v">${libres}</span></div>
    <div><span class="l">Estimado</span><span class="v">${money(dayAppts.length * price)}</span></div>
  </div>
  <main class="bmain">
    ${welcome}${install}${pend}${nowLine}${sections}
  </main>
  <a class="fab" href="#/barbero/nuevo?d=${d}">+ TURNO</a>
  ${NAV('agenda')}`;
}

function agendaRow(d, it) {
  const dur = state.config.duration;
  if (it.kind === 'free') {
    return `<article class="appt free">
      <div class="tm"><span class="t">${it.time}</span></div>
      <span class="lib">Libre</span>
      <a class="agendar" href="#/barbero/nuevo?d=${d}&h=${it.time}">+ Agendar</a>
      <button class="icon-btn soft" data-act="block" data-d="${d}" data-t="${it.time}" aria-label="Bloquear ${it.time}">${IC.ban(18, '#1C1A17')}</button>
    </article>`;
  }
  if (it.kind === 'blocked') {
    return `<article class="appt blocked taken-dark">
      <div class="tm"><span class="t">${it.time}</span></div>
      <span class="lib">Bloqueado por vos</span>
      <button class="unblock" data-act="unblock" data-d="${d}" data-t="${it.time}" aria-label="Desbloquear ${it.time}">Desbloquear</button>
    </article>`;
  }
  const a = it.appt;
  const info = a.clientId ? clientInfo(state, a.clientId) : null;
  const risk = info && info.tier === 'riesgo';
  const name = apptName(a);
  let action = '';
  if (risk) {
    action = `<button class="icon-btn rust" data-act="free-appt" data-id="${a.id}" aria-label="Liberar turno de ${esc(firstName(name))}">${IC.trash(18, '#9C3F1B')}</button>`;
  } else if (info && info.client.phone) {
    const txt = `Hola ${firstName(name)}! Te espero ${dayLabel(d)} a las ${a.time} en ${NEGOCIO.nombreCompleto}.`;
    action = `<a class="icon-btn" href="${waLink(info.client.phone, txt)}" target="_blank" rel="noopener" aria-label="WhatsApp a ${esc(firstName(name))}">${IC.chat(20, '#1C1A17')}</a>`;
  }
  return `<article class="appt ${risk ? 'risk' : 'booked'}">
    <div class="tm"><span class="t">${a.time}</span><span class="d">${a.sobre ? 'sobret.' : dur + ' min'}</span></div>
    <div class="body">
      ${info ? `<a class="nm" href="#/barbero/cliente/${a.clientId}">${esc(name)}${a.sobre ? '<span class="tag">SOBRETURNO</span>' : ''}</a>${tierChip(info)}` : `<span class="nm">${esc(name)}</span>`}
    </div>
    ${action}
  </article>`;
}

// ---------- Nuevo turno / sobreturno ----------
function initNuevo(q) {
  const days = visibleDays(state);
  const d = days.includes(q.d) ? q.d : (ui.aDay && days.includes(ui.aDay) ? ui.aDay : days[0]);
  const mode = q.modo === 'sobre' ? 'sobre' : 'turno';
  const c = q.c ? clientById(q.c) : null;
  ui.nt = {
    mode, d,
    time: mode === 'turno' && q.h && freeGridForBarber(d).includes(q.h) ? q.h : null,
    sobreTime: mode === 'sobre' && q.h ? q.h : defaultSobre(d),
    clientId: c ? c.id : null,
    newName: '',
    query: '',
    phone: c ? c.phone : '',
    err: '',
  };
}
function freeGridForBarber(d) {
  return slotsFor(state, d)
    .map((s) => s.time)
    .filter((t) => !(d === todayStr() && toMin(t) <= nowMin()) && !apptAt(d, t) && !isBlocked(state, d, t));
}
function defaultSobre(d) {
  const nm = d === todayStr() ? nowMin() : 0;
  const s = slotsFor(state, d).find((x) => toMin(x.time) - 15 > nm);
  return s ? fromMin(toMin(s.time) + 15) : '';
}
function betweenText(d, t) {
  if (!t) return 'Elegí la hora del sobreturno. No se ofrece a clientes.';
  if (apptAt(d, t)) return '<b style="color:#9C3F1B">Ya hay un turno a esa hora.</b>';
  const tm = toMin(t);
  const items = [...new Set([...slotsFor(state, d).map((s) => s.time), ...state.appts.filter((a) => a.date === d).map((a) => a.time)])].sort();
  const prev = [...items].reverse().find((x) => toMin(x) < tm);
  const next = items.find((x) => toMin(x) > tm);
  const who = (x) => { const a = apptAt(d, x); return a ? ` (${esc(firstName(apptName(a)))})` : ''; };
  if (prev && next) return `Se mete entre <b>${prev}</b>${who(prev)} y <b>${next}</b>${who(next)}. No se ofrece a clientes.`;
  if (prev) return `Va después de <b>${prev}</b>${who(prev)}. No se ofrece a clientes.`;
  if (next) return `Va antes de <b>${next}</b>${who(next)}. No se ofrece a clientes.`;
  return 'No se ofrece a clientes.';
}

function ntResults() {
  const nt = ui.nt;
  const q = nt.query.trim().toLowerCase();
  if (!q) return '';
  const qd = digits(q);
  const matches = state.clients
    .filter((c) => c.name.toLowerCase().includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd)))
    .slice(0, 4);
  return `<div class="results" role="listbox" aria-label="Clientes encontrados">
    ${matches.map((c, i) => {
      const info = clientInfo(state, c.id);
      const sub = `${c.phone ? maskPhone(c.phone) : 'Sin teléfono'} · ${info.stats.visits ? plural(info.stats.visits, 'visita', 'visitas') : plural(info.stats.reservas, 'reserva', 'reservas')}`;
      return `<button role="option" aria-selected="${i === 0}" data-act="nt-pick" data-id="${c.id}">
        <span style="display:flex;flex-direction:column;gap:3px"><span style="font-weight:600">${esc(c.name)}</span><span style="font-size:12px;color:#4A443B">${sub}</span></span>
        ${tierChip(info, TIERS[info.tier].label)}</button>`;
    }).join('')}
    <button role="option" aria-selected="false" class="new" data-act="nt-new">+ Cliente nuevo “${esc(nt.query.trim())}”</button>
  </div>`;
}

function ntCta() {
  const nt = ui.nt;
  const t = nt.mode === 'turno' ? nt.time : nt.sobreTime;
  return nt.mode === 'sobre' ? `AGENDAR SOBRETURNO${t ? ' · ' + t : ''}` : `AGENDAR TURNO${t ? ' · ' + t : ''}`;
}

function viewNuevo() {
  const nt = ui.nt;
  const days = visibleDays(state);
  const isSobre = nt.mode === 'sobre';
  const dayChips = days.map((day, i) => `<button role="tab" class="chip sm" aria-selected="${day === nt.d}" data-act="nt-day" data-d="${day}">${i === 0 ? 'HOY' : DIAS[dow(day)].toUpperCase()} · ${num(day)}</button>`).join('');
  const free = freeGridForBarber(nt.d);
  const times = isSobre
    ? `<div class="sobrebox">
        <label style="display:flex;flex-direction:column;gap:2px;flex:none"><span style="font-size:12px;color:#4A443B">Hora</span>
          <input type="time" id="nt-sobre" data-in="nt-sobre" value="${nt.sobreTime}" step="300"></label>
        <span id="nt-between" style="font-size:13px;color:#4A443B;line-height:1.35">${betweenText(nt.d, nt.sobreTime)}</span>
      </div>`
    : free.length
      ? `<div class="chips" role="group" aria-label="Horarios libres">${free.map((t) => `<button class="chip" aria-pressed="${t === nt.time}" data-act="nt-time" data-t="${t}">${t}</button>`).join('')}</div>`
      : '<p class="empty-card" style="text-align:left">No quedan horarios libres este día. Probá con un sobreturno.</p>';

  let clientBox;
  if (nt.clientId) {
    const info = nt.clientId === '__new' ? null : clientInfo(state, nt.clientId);
    clientBox = `<div class="picked">
      <span style="display:flex;flex-direction:column;gap:3px"><span style="font-weight:600;font-size:16px">${esc(info ? info.client.name : shortName(nt.newName))}</span>
      ${info ? tierChip(info) : '<span style="font-size:12px;color:#4A443B">Cliente nuevo</span>'}</span>
      <button class="btn-link" style="padding:10px" data-act="nt-clear">Cambiar</button></div>`;
  } else {
    clientBox = `<input id="cli" class="input strong" type="text" data-in="nt-q" value="${esc(nt.query)}" autocomplete="off" placeholder="Nombre o teléfono">
      <div id="nt-res">${ntResults()}</div>`;
  }

  return `<div class="nt-bg">
    <div class="nt-ghost" aria-hidden="true">Agenda</div>
    <section class="nt" aria-labelledby="nt-t">
      <span class="grabber" aria-hidden="true"></span>
      <div style="display:flex;align-items:center;justify-content:space-between">
        <h1 id="nt-t" class="slab" style="font-size:28px">${isSobre ? 'Sobreturno' : 'Nuevo turno'}</h1>
        <a href="#/barbero" class="icon-btn soft" aria-label="Cerrar">${IC.x(18, '#1C1A17', 2)}</a>
      </div>
      <div role="tablist" aria-label="Tipo" class="seg2">
        <button role="tab" aria-selected="${!isSobre}" data-act="nt-mode" data-v="turno">TURNO</button>
        <button role="tab" class="sobre" aria-selected="${isSobre}" data-act="nt-mode" data-v="sobre">SOBRETURNO</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <div role="tablist" aria-label="Día" class="chips">${dayChips}</div>
        ${times}
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        <label for="cli" class="lbl-c">Cliente</label>
        ${clientBox}
      </div>
      <label class="field"><span class="lbl-c" style="font-size:13px;letter-spacing:.16em">Teléfono <span style="font-family:Inter,sans-serif;letter-spacing:0;font-size:12px;color:#5E574B;text-transform:none">· opcional</span></span>
        <input id="nt-phone" class="input" type="tel" inputmode="tel" data-in="nt-phone" value="${esc(nt.phone)}" placeholder="351 234 5678">
        <span style="font-size:12px;color:#4A443B">Con teléfono te damos el botón de WhatsApp directo.</span></label>
      <p class="err" id="nt-err" role="alert">${esc(nt.err)}</p>
      <button class="btn-main" id="nt-cta" data-act="nt-save" style="margin-top:auto;font-size:18px;letter-spacing:.1em">${ntCta()}</button>
    </section>
  </div>`;
}

function saveNuevo() {
  const nt = ui.nt;
  const t = nt.mode === 'turno' ? nt.time : nt.sobreTime;
  const fail = (m) => { nt.err = m; const e = $('#nt-err'); if (e) e.textContent = m; };
  if (!t) return fail(nt.mode === 'turno' ? 'Elegí un horario libre.' : 'Poné la hora del sobreturno.');
  if (nt.d === todayStr() && toMin(t) <= nowMin()) return fail('Esa hora ya pasó.');
  if (apptAt(nt.d, t)) return fail('Ya hay un turno a esa hora.');
  if (nt.mode === 'turno' && !freeGridForBarber(nt.d).includes(t)) return fail('Ese horario ya no está libre.');
  let client = nt.clientId && nt.clientId !== '__new' ? clientById(nt.clientId) : null;
  const typed = (nt.clientId === '__new' ? nt.newName : nt.query).trim();
  if (!client && !typed) return fail('Escribí el nombre del cliente.');
  const phone = nt.phone.trim();
  if (!client && phone) client = state.clients.find((c) => samePhone(c.phone, phone)) || null;
  if (!client) {
    client = { id: 'c' + Date.now().toString(36), name: shortName(typed), phone, email: '', sentWhatsapp: false, blocked: false, reviewDone: false, reviewShownAt: null };
    state.clients.push(client);
  } else if (phone && !client.phone) {
    client.phone = phone;
  }
  const slotTimes = slotsFor(state, nt.d).map((s) => s.time);
  const appt = {
    id: newCode(state), date: nt.d, time: t, clientId: client.id, status: null,
    sobre: nt.mode === 'sobre' || !slotTimes.includes(t), source: 'barbero', lateMin: null,
  };
  state.appts.push(appt);
  save();
  ui.aDay = nt.d;
  location.hash = '#/barbero/agendado/' + appt.id;
}

function viewAgendado(id) {
  const a = state.appts.find((x) => x.id === id);
  if (!a) return `<main class="center-page"><h1 class="slab" style="font-size:28px">Ese turno ya no existe</h1><a class="btn-line" href="#/barbero" style="width:100%">Volver a la agenda</a></main>`;
  const c = clientById(a.clientId);
  const link = turnoLink(a.id);
  const msg = `Hola ${firstName(c?.name)}! Te agendé un turno en ${NEGOCIO.nombreCompleto} para ${dayLabel(a.date)} a las ${a.time}. Acá tenés el detalle: ${link}`;
  return `<main class="center-page rays-light-top" style="padding:40px 22px 96px;gap:20px">
    <div class="stamp" aria-hidden="true" style="width:128px;height:128px;border:3px solid #9C3F1B;outline:1.5px solid #9C3F1B;outline-offset:5px;transform:rotate(-9deg);color:#9C3F1B">
      <div><span class="cond" style="font-size:10px;letter-spacing:.12em">${esc(NOMBRE_UP)}</span>
      <span class="slab" style="font-size:21px">AGENDADO</span>
      <span class="cond" style="font-size:11px;letter-spacing:.26em">${DIAS[dow(a.date)].toUpperCase()} ${num(a.date)} · ${a.time}</span></div>
    </div>
    <div style="text-align:center;display:flex;flex-direction:column;gap:4px">
      <h1 class="slab" style="font-size:30px">Turno agendado</h1>
      <p style="font-size:15px;color:#4A443B">Ya figura en tu agenda.</p>
    </div>
    <div class="ticket">
      <div style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div style="display:flex;flex-direction:column"><span style="font-size:12px;color:#5E574B">Cliente</span><span style="font-size:18px;font-weight:700">${esc(c?.name || 'Sin ficha')}</span></div>
        <span style="padding:4px 10px;border-radius:999px;background:${a.sobre ? '#9C3F1B' : '#1C1A17'};color:#F8F3E8;font-family:Oswald,sans-serif;font-size:12px;letter-spacing:.14em">${a.sobre ? 'SOBRETURNO' : 'TURNO'}</span>
      </div>
      <div class="cut" aria-hidden="true" style="margin:0 12px"></div>
      <div style="padding:12px 18px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))">
        <span class="cond" style="font-size:22px">${cap(dayLabel(a.date))}</span>
        <span class="cond" style="font-size:22px;text-align:right">${a.time}</span>
      </div>
    </div>
    <div style="width:100%;display:flex;flex-direction:column;gap:6px">
      <label for="lnk" class="lbl-c">Link del turno para el cliente</label>
      <div style="display:flex;gap:8px">
        <input id="lnk" type="text" readonly value="${esc(link)}" class="input" style="flex:1;min-width:0;font:500 14px Inter,sans-serif;padding:0 12px">
        <button class="btn-line" data-act="copy-link" style="border-width:2px;font-weight:700;flex:none">${IC.copy(16, '#1C1A17')}Copiar</button>
      </div>
      <span style="font-size:12px;color:#4A443B">El cliente ve día, hora y puede cancelar desde ahí.</span>
    </div>
    <div style="width:100%;margin-top:auto;display:flex;flex-direction:column;gap:10px">
      ${c && c.phone
        ? `<a class="btn-main" href="${waLink(c.phone, msg)}" target="_blank" rel="noopener">${IC.chat(20, '#EDE4D0')}Enviar por WhatsApp a ${esc(firstName(c.name))}</a>`
        : '<p style="padding:12px 14px;border-radius:12px;border:1.5px dashed rgba(28,26,23,.45);font-size:13px;color:#4A443B">Sin teléfono cargado: copiá el link y mandalo por donde quieras.</p>'}
      <a class="btn-line" href="#/barbero" style="font-size:15px">Volver a la agenda</a>
    </div>
  </main>`;
}

// ---------- Ficha del cliente ----------
function viewFicha(id) {
  const info = clientInfo(state, id);
  if (!info) return `<main class="center-page"><h1 class="slab" style="font-size:28px">No encontramos ese cliente</h1><a class="btn-line" href="#/barbero/clientes" style="width:100%">Ver clientes</a></main>`;
  const { client: c, stats: s, tier } = info;
  const t = TIERS[tier];
  const fromClientes = ui.prevPath.startsWith('/barbero/clientes');
  const back = fromClientes ? ['#/barbero/clientes', '← Clientes'] : ['#/barbero', '← Agenda'];
  const since = s.firstDate ? `cliente desde ${mon(s.firstDate)} ${parseYmd(s.firstDate).getFullYear()}` : 'todavía sin turnos';

  const sig = [];
  const ok = (txt) => sig.push(`<li>${IC.check(18, '#2E5A4F')}${txt}</li>`);
  const bad = (txt) => sig.push(`<li>${IC.x(18, '#9C3F1B')}${txt}</li>`);
  const meh = (txt) => sig.push(`<li>${IC.clock(18, '#1C1A17')}${txt}</li>`);
  c.phone ? ok('Dejó teléfono') : bad('No dejó teléfono');
  c.sentWhatsapp ? ok('Manda WhatsApp cuando reserva') : meh('No mandó WhatsApp al reservar');
  if (c.email) ok('Dejó mail');
  if (s.tardes) meh(s.avgLate ? `Llega en promedio ${s.avgLate} min tarde (${s.tardes === 1 ? '1 vez' : s.tardes + ' veces'})` : `Llegó tarde ${s.tardes === 1 ? '1 vez' : s.tardes + ' veces'}`);
  if (s.faltas) {
    const months = [...new Set(s.faltaDates.map(mon))].slice(0, 3).join(', ');
    bad(`Faltó sin avisar ${s.faltas === 1 ? '1 vez' : s.faltas + ' veces'} (${months})`);
  }
  if (s.visits >= 3 && !s.tardes && !s.faltas) ok('Siempre viene y a horario');
  if (c.blocked) bad('Bloqueado: no puede reservar online');

  const rows = s.appts.map((a) => {
    let badge;
    if (!a.status) badge = isPast(a.date, a.time) ? '<span class="badge pend">SIN MARCAR</span>' : '<span class="badge prox">PRÓXIMO</span>';
    else if (a.status === 'vino') badge = '<span class="badge vino">VINO</span>';
    else if (a.status === 'tarde') badge = `<span class="badge tarde">TARDE${a.lateMin ? ` +${a.lateMin}'` : ''}</span>`;
    else badge = '<span class="badge falto">FALTÓ</span>';
    return `<div class="r"><span>${shortDate(a.date)} · ${a.time}${a.sobre ? ' · sobret.' : ''}</span>${badge}</div>`;
  });
  const shown = ui.histAll ? rows : rows.slice(0, 5);

  const how = [
    ['riesgo', '<b style="color:#9C3F1B">Riesgo</b> · 1ª vez sin teléfono ni WhatsApp, o faltó 2+ veces. Se puede liberar.'],
    ['nuevo', '<b style="color:#7A5810">Nuevo</b> · 1ª vez, pero dejó teléfono o mandó el WhatsApp.'],
    ['regular', '<b>Regular</b> · viene, pero llega tarde o faltó alguna vez.'],
    ['fiel', '<b style="color:#2E5A4F">Fiel</b> · 3+ visitas, siempre viene y a horario.'],
  ];

  return `
  <header class="top rays-side" style="padding:14px 18px 22px;gap:14px">
    <a href="${back[0]}" style="align-self:flex-start;color:#EDE4D0;text-decoration:none;font-size:14px;font-weight:600;padding:12px 0">${back[1]}</a>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
        <h1 style="font-size:32px">${esc(c.name)}</h1>
        <span style="font-size:14px;color:#CFC4AC">${c.phone ? maskPhone(c.phone) : 'Sin teléfono'} · ${since}</span>
      </div>
      <div class="poles" role="img" aria-label="Puntaje ${t.n} de 4: ${t.label}">${[0, 1, 2, 3].map((i) => `<span class="pole ${i < t.n ? 'on' : 'empty'}"></span>`).join('')}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:2px">
      <span class="cond" style="font-size:20px;font-weight:600;letter-spacing:.14em">${t.label.toUpperCase()} · ${t.n} DE 4</span>
      <span style="font-size:14px;color:#CFC4AC">${tierDescription(c, s, tier)}</span>
    </div>
  </header>
  <main class="bmain" style="padding-bottom:96px">
    <div class="stats4">
      <div><span class="v">${s.reservas}</span><span class="l">Reservas</span></div>
      <div><span class="v" style="color:#2E5A4F">${s.vino}</span><span class="l">A horario</span></div>
      <div><span class="v">${s.tardes}</span><span class="l">Tarde</span></div>
      <div><span class="v" style="color:#9C3F1B">${s.faltas}</span><span class="l">Faltó</span></div>
    </div>
    <section style="display:flex;flex-direction:column;gap:8px"><h2 class="h-sec">Señales</h2><ul class="signals">${sig.join('')}</ul></section>
    <section style="display:flex;flex-direction:column;gap:8px"><h2 class="h-sec">Historial</h2>
      <div class="hist">${shown.join('') || '<div class="r"><span>Todavía no tiene turnos.</span></div>'}
        ${rows.length > 5 ? `<button data-act="hist-all">${ui.histAll ? 'Ver menos' : `Ver las ${rows.length} reservas`}</button>` : ''}</div>
    </section>
    <section class="howto"><h2 class="h-sec">Cómo se arma el puntaje</h2>
      ${how.map(([k, txt]) => `<div class="i">${segs(k)}<span>${txt}</span></div>`).join('')}
    </section>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
      ${c.phone
        ? `<a class="btn-ink" href="${waLink(c.phone, `Hola ${firstName(c.name)}! Te escribo de ${NEGOCIO.nombreCompleto}.`)}" target="_blank" rel="noopener">${IC.chat(18, '#EDE4D0')}WhatsApp</a>`
        : '<span class="btn-ink" aria-disabled="true" style="opacity:.5;cursor:default">Sin teléfono</span>'}
      <a class="btn-line" href="#/barbero/nuevo?c=${c.id}" style="height:52px;border-width:2px;font-size:15px">+ Agendar turno</a>
    </div>
    <button class="btn-link" style="align-self:center" data-act="toggle-block-client" data-id="${c.id}">${c.blocked ? 'Desbloquear a este cliente' : 'Bloquear a este cliente'}</button>
  </main>`;
}

// ---------- Clientes ----------
function allInfos() {
  return state.clients.map((c) => clientInfo(state, c.id));
}

function clientesList() {
  const f = ui.clFilter;
  const q = ui.clQuery.trim().toLowerCase();
  const qd = digits(q);
  const rows = allInfos()
    .filter((i) => f === 'todos' || i.tier === f)
    .filter((i) => !q || i.client.name.toLowerCase().includes(q) || (qd.length >= 3 && digits(i.client.phone).includes(qd)))
    .sort((a, b) => b.stats.visits - a.stats.visits || a.client.name.localeCompare(b.client.name));
  if (!rows.length) return '<p style="padding:14px;border-top:1px solid rgba(28,26,23,.16);font-size:14px;color:#4A443B">Nadie con ese filtro.</p>';
  return rows.map((i) => `<a href="#/barbero/cliente/${i.client.id}">
    <span style="display:flex;flex-direction:column;gap:3px;min-width:0"><span class="nm">${esc(i.client.name)}${i.client.blocked ? '<span class="tag ink">BLOQ.</span>' : ''}</span>${tierChip(i, TIERS[i.tier].label)}</span>
    <span class="cond" style="text-align:right;font-size:18px">${i.stats.visits}</span>
    <span style="text-align:right;font-size:12px;color:#4A443B">${lastLabel(i.stats.lastVisit)}</span></a>`).join('');
}

function viewClientes() {
  const infos = allInfos();
  const top = [...infos].sort((a, b) => b.stats.visits - a.stats.visits).slice(0, 3);
  const podiumOrder = [top[1], top[0], top[2]].filter(Boolean);
  const podium = podiumOrder.map((i) => {
    const first = i === top[0];
    const pos = top.indexOf(i) + 1;
    return `<a href="#/barbero/cliente/${i.client.id}" class="${first ? 'first' : ''}">
      <span class="pos">${first ? '★ 1º ★' : pos + 'º'}</span><span class="nm">${esc(i.client.name)}</span>
      <span class="n">${i.stats.visits}</span><span class="vl">visitas</span></a>`;
  }).join('');
  const fallan = infos.filter((i) => i.stats.faltas > 0)
    .sort((a, b) => b.stats.faltas / b.stats.marcadas - a.stats.faltas / a.stats.marcadas)
    .slice(0, 3);
  const filters = [['todos', 'Todos'], ['fiel', 'Fieles'], ['nuevo', 'Nuevos'], ['riesgo', 'Riesgo']]
    .map(([k, l]) => `<button role="tab" aria-selected="${ui.clFilter === k}" data-act="cl-filter" data-v="${k}">${l}</button>`).join('');

  return `
  <header class="top rays-low">
    <div style="display:flex;flex-direction:column"><span class="kicker">${esc(NOMBRE)} · Back office</span><h1>Clientes</h1></div>
    <label class="searchbox">${IC.search(18, '#1C1A17')}
      <input type="search" aria-label="Buscar cliente" placeholder="Buscar por nombre o teléfono" data-in="cl-q" value="${esc(ui.clQuery)}"></label>
  </header>
  <main class="bmain" style="padding-bottom:150px">
    <section style="display:flex;flex-direction:column;gap:10px"><h2 class="h-sec">Los mejores</h2><div class="podium">${podium}</div></section>
    ${fallan.length ? `<section class="fallan"><h2 class="h-sec" style="color:#9C3F1B">Los que fallan</h2>
      ${fallan.map((i) => `<div class="r"><a href="#/barbero/cliente/${i.client.id}">${esc(i.client.name)}</a>
        <span style="font-weight:${i.tier === 'riesgo' ? 700 : 600};color:${i.tier === 'riesgo' ? '#9C3F1B' : '#1C1A17'}">faltó ${i.stats.faltas} de ${i.stats.marcadas}</span></div>`).join('')}
    </section>` : ''}
    <section style="display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:baseline;justify-content:space-between"><h2 class="h-sec">Registro</h2><span style="font-size:12px;color:#4A443B">${infos.length} clientes</span></div>
      <div role="tablist" aria-label="Filtro" class="filters">${filters}</div>
      <div class="table"><div class="th" aria-hidden="true"><span>CLIENTE</span><span style="text-align:right">VISITAS</span><span style="text-align:right">ÚLTIMA</span></div>
        <div id="cl-list">${clientesList()}</div></div>
    </section>
  </main>
  ${NAV('clientes')}`;
}

// ---------- Números ----------
function income(dates) {
  const set = new Set(dates);
  return state.appts.filter((a) => set.has(a.date) && (a.status === 'vino' || a.status === 'tarde')).length * state.config.price;
}
const range = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)));

function viewNumeros() {
  const T = todayStr();
  const price = state.config.price;
  const P = ui.period;

  // Hoy
  const todays = state.appts.filter((a) => a.date === T).sort((a, b) => a.time.localeCompare(b.time));
  const attended = todays.filter((a) => a.status === 'vino' || a.status === 'tarde').length;
  const est = todays.length * price;
  const sameDays = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => addDays(T, -7 * k)).filter((d) => state.appts.some((a) => a.date === d));
  const avgSame = sameDays.length ? sameDays.reduce((s, d) => s + income([d]), 0) / sameDays.length : 0;

  // Período
  const len = P === 'hoy' ? 1 : P === 'semana' ? 7 : 30;
  const cur = range(T, len);
  const prev = range(addDays(T, -len), len);
  const curInc = income(cur);
  const prevInc = income(prev);
  const pct = prevInc ? Math.round(((curInc - prevInc) / prevInc) * 100) : 0;
  const openDays = cur.filter((d) => slotsFor(state, d).length).length || 1;
  const cortes = curInc / price;
  const pLabel = { hoy: 'Hoy', semana: 'Semana', mes: 'Últimos 30 días' }[P];
  const vsLabel = { hoy: 'vs. mismo día anterior', semana: 'vs. anterior', mes: 'vs. mes anterior' }[P];

  // Barras por día (semana: últimos 7 días; mes: promedio por día de la semana)
  const wdOpen = WEEK_ORDER.filter((wd) => state.config.week[wd].m || state.config.week[wd].t);
  let bars;
  if (P === 'mes') {
    bars = wdOpen.map((wd) => {
      const ds = range(T, 28).filter((d) => dow(d) === wd);
      return { wd, v: ds.length ? income(ds) / ds.length : 0 };
    });
  } else {
    bars = wdOpen.map((wd) => ({ wd, v: income(range(T, 7).filter((d) => dow(d) === wd)) }));
  }
  const max = Math.max(...bars.map((b) => b.v), 1);
  const best = bars.reduce((a, b) => (b.v > a.v ? b : a), bars[0]);
  const worst = bars.reduce((a, b) => (b.v < a.v ? b : a), bars[0]);
  const cols = `grid-template-columns:repeat(${bars.length},minmax(0,1fr))`;

  // Mapa de calor: últimos 90 días
  const hours = [...new Set(['m', 't'].flatMap((f) => franjaSlots(state.config, f).map((t) => Math.floor(toMin(t) / 60))))].sort((a, b) => a - b);
  const cell = {};
  for (const d of range(addDays(T, -1), 90)) {
    const wd = dow(d);
    for (const s of slotsFor(state, d)) {
      const k = `${wd}-${Math.floor(toMin(s.time) / 60)}`;
      cell[k] = cell[k] || { avail: 0, booked: 0 };
      cell[k].avail++;
      if (apptAt(d, s.time)) cell[k].booked++;
    }
  }
  const shades = ['#E5DAC3', '#CDBFA3', '#9C8F78', '#5A5246', '#1C1A17'];
  let pico = null;
  let floja = null;
  const heatRows = hours.map((h) => `<span class="h">${h}h</span>${wdOpen.map((wd) => {
    const c = cell[`${wd}-${h}`];
    if (!c || !c.avail) return '<span class="c off" style="border:1px solid rgba(28,26,23,.15)"></span>';
    const r = c.booked / c.avail;
    if (!pico || r > pico.r) pico = { wd, h, r };
    if (!floja || r < floja.r) floja = { wd, h, r };
    return `<span class="c" style="background:${shades[Math.min(4, Math.floor(r * 5))]}"></span>`;
  }).join('')}`).join('');

  // Asistencia del período
  const marked = state.appts.filter((a) => cur.includes(a.date) && a.status);
  const nV = marked.filter((a) => a.status === 'vino').length;
  const nT = marked.filter((a) => a.status === 'tarde').length;
  const nF = marked.filter((a) => a.status === 'falto').length;
  const tot = marked.length || 1;
  const pV = Math.round((nV / tot) * 100);
  const pF = Math.round((nF / tot) * 100);
  const pT = marked.length ? 100 - pV - pF : 0;
  const attTitle = { hoy: 'Asistencia de hoy', semana: 'Asistencia de la semana', mes: 'Asistencia del mes' }[P];
  const attWhen = { hoy: 'hoy', semana: 'esta semana', mes: 'este mes' }[P];

  const ptabs = [['hoy', 'HOY'], ['semana', 'SEMANA'], ['mes', 'MES']]
    .map(([k, l]) => `<button role="tab" aria-selected="${P === k}" data-act="period" data-v="${k}">${l}</button>`).join('');

  return `
  <header class="top rays-low">
    <div style="display:flex;flex-direction:column"><span class="kicker">${esc(NOMBRE)} · Back office</span><h1>Números</h1></div>
    <div role="tablist" aria-label="Período" class="ptabs">${ptabs}</div>
  </header>
  <main class="bmain" style="gap:16px;padding-bottom:150px">
    <section class="bigcard">
      <span class="cond" style="font-size:13px;letter-spacing:.2em">INGRESO DE HOY</span>
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
        <span class="slab" style="font-size:40px;line-height:1">${money(attended * price)}</span>
        <span style="font-size:14px;color:#4A443B">de ${money(est)} estimado</span>
      </div>
      ${todays.length ? `<div class="ticks" role="img" aria-label="${attended} de ${todays.length} turnos atendidos" style="grid-template-columns:repeat(${todays.length},minmax(0,1fr))">
        ${todays.map((a) => `<span class="${a.status === 'vino' || a.status === 'tarde' ? 'on' : ''}"></span>`).join('')}</div>` : ''}
      <span style="font-size:13px;color:#4A443B">${attended} de ${todays.length} atendidos · ${money(price)} por corte${avgSame ? ` · un ${DIAS_LARGOS[dow(T)]} promedio deja ${money(avgSame)}` : ''}</span>
    </section>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
      <div class="minicard"><span style="font-size:12px;color:#4A443B">${pLabel}</span><span class="v">${money(curInc)}</span>
        ${prevInc ? `<span style="font-size:12px;font-weight:600;color:${pct >= 0 ? '#2E5A4F' : '#9C3F1B'}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% ${vsLabel}</span>` : '<span style="font-size:12px;color:#4A443B">Sin datos para comparar</span>'}</div>
      <div class="minicard"><span style="font-size:12px;color:#4A443B">Promedio por día</span><span class="v">${money(curInc / openDays)}</span>
        <span style="font-size:12px;color:#4A443B">${plural(cortes, 'corte', 'cortes')} ${P === 'hoy' ? 'hoy' : P === 'semana' ? 'en la semana' : 'en el mes'}</span></div>
    </div>
    <section style="display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:baseline;justify-content:space-between"><h2 class="h-sec">Ingreso por día</h2><span style="font-size:12px;color:#4A443B">${P === 'mes' ? 'promedio del mes' : 'últimos 7 días'}</span></div>
      <div class="bars" role="img" aria-label="${bars.map((b) => `${DIAS_LARGOS[b.wd]} ${money(b.v)}`).join(', ')}" style="${cols}">
        ${bars.map((b) => `<div><span class="k">${kMoney(b.v)}</span><div class="b${b === best && b.v > 0 ? ' best' : ''}" style="height:${Math.round((b.v / max) * 130)}px"></div></div>`).join('')}
      </div>
      <div class="barlbl" aria-hidden="true" style="${cols}">${bars.map((b) => `<span>${DIAS[b.wd]}</span>`).join('')}</div>
      ${best && best.v > 0 ? `<p style="font-size:13px;color:#4A443B">El ${DIAS_LARGOS[best.wd]} es tu mejor día. El ${DIAS_LARGOS[worst.wd]}, el más flojo.</p>` : ''}
    </section>
    <section style="display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:baseline;justify-content:space-between"><h2 class="h-sec">Horarios más pedidos</h2><span style="font-size:12px;color:#4A443B">últimos 3 meses</span></div>
      <div class="heat" role="img" aria-label="Mapa de ocupación por hora y día" style="grid-template-columns:40px repeat(${wdOpen.length},minmax(0,1fr))">
        <span></span>${wdOpen.map((wd) => `<span class="dh">${DIAS[wd]}</span>`).join('')}
        ${heatRows}
      </div>
      <div class="scale" aria-hidden="true"><span>Poco</span>${shades.map((s, i) => `<i style="background:${s};${i === 0 ? 'border:1px solid rgba(28,26,23,.2)' : ''}"></i>`).join('')}<span>Lleno</span></div>
    </section>
    ${pico ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
      <div style="border-radius:14px;background:#1C1A17;color:#EDE4D0;padding:14px;display:flex;flex-direction:column;gap:4px">
        <span class="cond" style="font-size:12px;letter-spacing:.2em;color:#CFC4AC">HORA PICO</span>
        <span class="cond" style="font-size:20px;font-weight:500">${cap(DIAS[pico.wd])} ${pico.h} a ${pico.h + 1}</span>
        <span style="font-size:12px;color:#CFC4AC">Lleno el ${Math.round(pico.r * 100)}% de las veces</span>
      </div>
      <div style="border-radius:14px;border:2px solid #9C3F1B;padding:14px;display:flex;flex-direction:column;gap:4px">
        <span class="cond" style="font-size:12px;letter-spacing:.2em;color:#9C3F1B">HORA FLOJA</span>
        <span class="cond" style="font-size:20px;font-weight:500">${cap(DIAS[floja.wd])} ${floja.h} a ${floja.h + 1}</span>
        <a href="#/barbero/horarios" style="font-size:12px;font-weight:600;padding:14px 0;margin:-10px 0">¿La cerrás? →</a>
      </div>
    </div>` : ''}
    <section style="display:flex;flex-direction:column;gap:10px">
      <h2 class="h-sec">${attTitle}</h2>
      ${marked.length ? `<div class="att" role="img" aria-label="${pV}% a horario, ${pT}% tarde, ${pF}% faltó">
          ${pV ? `<span style="width:${pV}%;background:#2E5A4F"></span>` : ''}${pT ? `<span style="width:${pT}%;background:#CDBFA3"></span>` : ''}${pF ? `<span style="width:${pF}%;background:#9C3F1B"></span>` : ''}
        </div>
        <div class="att-leg">
          <span><i style="background:#2E5A4F"></i>A horario ${pV}%</span>
          <span><i style="background:#CDBFA3;border:1px solid #1C1A17"></i>Tarde ${pT}%</span>
          <span><i style="background:#9C3F1B"></i>Faltó ${pF}%</span>
        </div>
        <span style="font-size:13px;color:#4A443B">${nF ? `Las faltas te costaron ${money(nF * price)} ${attWhen} (${plural(nF, 'turno', 'turnos')}).` : `Nadie faltó ${attWhen}.`}</span>`
      : '<p style="font-size:13px;color:#4A443B">Todavía no hay turnos marcados en este período.</p>'}
    </section>
    <a class="rowlink" href="#/barbero/clientes">Ranking de clientes<span aria-hidden="true">→</span></a>
  </main>
  ${NAV('numeros')}`;
}

// ---------- Horarios ----------
function viewHorarios() {
  const h = ui.hd;
  const dirty = JSON.stringify(h) !== JSON.stringify(state.config);
  const lbl = (f) => `${shortTime(h.franjas[f].from)} a ${shortTime(h.franjas[f].to)}`;
  const week = WEEK_ORDER.map((wd) => {
    const w = h.week[wd];
    const b = (f) => `<button class="wbtn ${w[f] ? '' : 'off'}" aria-pressed="${w[f]}" data-act="h-toggle" data-d="${wd}" data-f="${f}"
      aria-label="${DIAS_LARGOS[wd]} ${f === 'm' ? 'mañana' : 'tarde'}: ${w[f] ? 'abierto' : 'cerrado'}">${w[f] ? lbl(f) : 'Cerrado'}</button>`;
    return `<span class="dn">${DIAS[wd]}</span>${b('m')}${b('t')}`;
  }).join('');

  const T = todayStr();
  const exList = state.exceptions.filter((e) => e.date >= T).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const exTypes = { hora: 'Hora bloqueada', manana: 'Solo mañana', cerrado: 'Cerrado todo el día' };
  const exRows = exList.map((e) => `<div class="r">
    <span><b>${shortDate(e.date)}${e.time ? ' · ' + e.time : ''}</b><span style="font-size:12px;${e.type === 'cerrado' ? 'color:#9C3F1B;font-weight:600' : 'color:#4A443B'}">${exTypes[e.type]}</span></span>
    <button class="icon-btn" style="border:0" data-act="exc-del" data-id="${e.id}" aria-label="Quitar excepción ${shortDate(e.date)}">${IC.x(16, '#1C1A17', 2)}</button></div>`).join('');

  let form = '';
  if (ui.exc) {
    const x = ui.exc;
    const times = x.date ? slotsFor(state, x.date).map((s) => s.time) : [];
    form = `<div class="excform">
      <div class="rowf">
        <label>Día<input type="date" min="${T}" value="${x.date}" data-ch="exc-date"></label>
        <label>Tipo<select data-ch="exc-type">
          ${Object.entries(exTypes).map(([k, l]) => `<option value="${k}"${x.type === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      ${x.type === 'hora' ? `<label>Hora<select data-ch="exc-time" ${times.length ? '' : 'disabled'}>
        ${times.length ? times.map((t) => `<option${x.time === t ? ' selected' : ''}>${t}</option>`).join('') : '<option>Elegí un día abierto</option>'}</select></label>` : ''}
      <div class="rowf"><button class="btn-line" data-act="exc-cancel">Cancelar</button><button class="btn-ink" style="height:48px" data-act="exc-add">Agregar</button></div>
    </div>`;
  }

  return `
  <header class="top rays-low" style="gap:4px">
    <span class="kicker">${esc(NOMBRE)} · Back office</span>
    <h1>Horarios</h1>
    <span style="font-size:14px;color:#CFC4AC">Tocá una franja para abrirla o cerrarla.</span>
  </header>
  <main class="bmain" style="padding-bottom:150px">
    <section style="display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <h2 class="h-sec">Semana tipo</h2>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px"><span style="color:#4A443B">Aplica a</span>
          <select data-ch="h-aplica" style="height:44px;border-radius:8px;border:1.5px solid #1C1A17;background:#F8F3E8;font:600 13px Inter,sans-serif;color:#1C1A17;padding:0 8px">
            ${['Todo el mes', 'Todos los meses', 'Solo esta semana'].map((o) => `<option${h.aplica === o ? ' selected' : ''}>${o}</option>`).join('')}
          </select></label>
      </div>
      <div class="wgrid"><span></span><span class="hd">MAÑANA</span><span class="hd">TARDE</span>${week}</div>
      <p style="padding:10px 12px;border-radius:10px;background:#E5DAC3;font-size:13px">Así quedan <b>${weeklySlotCount(h)} turnos</b> por semana para reservar.</p>
    </section>
    <section style="display:flex;flex-direction:column;gap:10px">
      <h2 class="h-sec">Franjas</h2>
      <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px">
        ${['m', 't'].map((f) => `<div class="tbox" style="flex-direction:row;align-items:center;justify-content:space-between"><span style="font-size:14px;font-weight:600;width:64px">${f === 'm' ? 'Mañana' : 'Tarde'}</span>
          <div style="display:flex;align-items:center;gap:8px;flex:1">
            <input type="time" aria-label="${f === 'm' ? 'Mañana' : 'Tarde'} desde" value="${h.franjas[f].from}" data-ch="h-time" data-f="${f}" data-k="from">
            <span>a</span>
            <input type="time" aria-label="${f === 'm' ? 'Mañana' : 'Tarde'} hasta" value="${h.franjas[f].to}" data-ch="h-time" data-f="${f}" data-k="to">
          </div></div>`).join('')}
      </div>
    </section>
    <section style="display:flex;flex-direction:column;gap:10px">
      <h2 class="h-sec">Duración del turno</h2>
      <div class="dur">${[30, 40, 45, 60].map((m) => `<button aria-pressed="${h.duration === m}" data-act="h-dur" data-v="${m}" aria-label="${m} minutos">${m}'</button>`).join('')}</div>
      <label class="price"><span style="display:flex;flex-direction:column"><span style="font-weight:600;font-size:14px">Precio por corte</span><span style="font-size:12px;color:#4A443B">Se usa para calcular ingresos</span></span>
        <input type="text" inputmode="numeric" value="${money(h.price)}" data-ch="h-price"></label>
    </section>
    <section style="display:flex;flex-direction:column;gap:10px">
      <h2 class="h-sec">Excepciones</h2>
      <div class="exc">${exRows}${form || `<button class="add" data-act="exc-open">+ Agregar excepción</button>`}</div>
    </section>
    ${dirty ? '<p class="dirty" role="status">Tenés cambios sin guardar.</p>' : ''}
    <button class="btn-main" data-act="h-save" style="font-size:18px;letter-spacing:.1em">GUARDAR HORARIOS</button>
  </main>
  ${NAV('horarios')}`;
}

// ---------------------------------------------------------------------
//  Pastilla de demo
// ---------------------------------------------------------------------
function demoPill(barbero, nav) {
  const cls = `demo${nav ? ' up' : ''}`;
  if (!ui.demoOpen) {
    return `<div class="${cls}"><button class="tog" data-act="demo-toggle" aria-expanded="false" aria-label="Menú de la demo: vista ${barbero ? 'barbero' : 'cliente'}">DEMO · ${barbero ? 'BARBERO' : 'CLIENTE'}</button></div>`;
  }
  return `<div class="${cls}" role="group" aria-label="Menú de la demo">
    <a href="#/" class="${barbero ? '' : 'on'}" data-act="demo-go">Vista cliente</a>
    <a href="#/barbero" class="${barbero ? 'on' : ''}" data-act="demo-go">Vista barbero</a>
    <span class="sep" aria-hidden="true"></span>
    <button data-act="reset">Reiniciar demo</button>
    <button data-act="demo-toggle" aria-expanded="true" aria-label="Cerrar menú de la demo">${IC.x(14, '#EDE4D0', 2.4)}</button>
  </div>`;
}

// ---------------------------------------------------------------------
//  Acciones
// ---------------------------------------------------------------------
const go = (h) => { location.hash = h; };

const ACT = {
  cday: (el) => { ui.cDay = el.dataset.d; render(); },
  aday: (el) => { ui.aDay = el.dataset.d; render(); },
  'close-sheet': () => go('#/'),

  'cancel-appt': (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (!a) return;
    if (!confirm(`¿Cancelar el turno del ${dayLabel(a.date)} a las ${a.time}?`)) return;
    state.appts = state.appts.filter((x) => x.id !== a.id);
    save();
    toast('Turno cancelado. El horario quedó libre.');
    go('#/');
  },
  'wa-sent': (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (!a) return;
    a.waSent = true;
    const c = clientById(a.clientId);
    if (c) c.sentWhatsapp = true; // cuenta para el puntaje: "mandó el WhatsApp"
    save();
    setTimeout(render, 0); // después de que el link se abra
  },
  ics: (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (a) downloadIcs(a);
  },

  'review-go': (el) => { reviewSeen(el.dataset.id); },
  'review-later': (el) => { reviewSeen(el.dataset.id); },
  'review-done': (el) => {
    const c = clientById(el.dataset.id);
    if (c) c.reviewDone = true;
    save();
    ui.reviewDismissed = true;
    renderOverlay();
    toast('¡Gracias! No te lo volvemos a pedir.');
  },

  mark: (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (!a) return;
    a.status = el.dataset.v;
    a.lateMin = null;
    ui.marked.add(a.id);
    save();
    render();
    const live = $('#live');
    if (live) live.textContent = `${apptName(a)}: ${{ vino: 'vino', tarde: 'llegó tarde', falto: 'faltó' }[a.status]}`;
  },
  unmark: (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (!a) return;
    a.status = null;
    ui.marked.delete(a.id);
    save();
    render();
  },
  block: (el) => { setBlock(el.dataset.d, el.dataset.t, true); save(); render(); toast(`${el.dataset.t} bloqueado. Los clientes ya no lo ven.`); },
  unblock: (el) => { setBlock(el.dataset.d, el.dataset.t, false); save(); render(); },
  'block-franja': (el) => {
    const { d, f, on } = el.dataset;
    const items = agendaItems(d)[f];
    for (const it of items) {
      if (on === '1' && it.kind === 'free' && slotsFor(state, d).some((s) => s.time === it.time)) setBlock(d, it.time, true);
      if (on === '0' && it.kind === 'blocked') setBlock(d, it.time, false);
    }
    save();
    render();
    toast(on === '1' ? `Franja de la ${f === 'm' ? 'mañana' : 'tarde'} bloqueada.` : 'Franja desbloqueada.');
  },
  'free-appt': (el) => {
    const a = state.appts.find((x) => x.id === el.dataset.id);
    if (!a) return;
    if (!confirm(`¿Liberar el turno de ${apptName(a)} a las ${a.time}? Vuelve a quedar libre para otros.`)) return;
    state.appts = state.appts.filter((x) => x.id !== a.id);
    save();
    render();
    toast('Turno liberado.');
  },

  'nt-mode': (el) => {
    ui.nt.mode = el.dataset.v;
    if (ui.nt.mode === 'sobre' && !ui.nt.sobreTime) ui.nt.sobreTime = defaultSobre(ui.nt.d);
    ui.nt.err = '';
    render();
  },
  'nt-day': (el) => {
    ui.nt.d = el.dataset.d;
    ui.nt.time = null;
    ui.nt.sobreTime = defaultSobre(ui.nt.d);
    ui.nt.err = '';
    render();
  },
  'nt-time': (el) => { ui.nt.time = el.dataset.t; ui.nt.err = ''; render(); },
  'nt-pick': (el) => {
    const c = clientById(el.dataset.id);
    ui.nt.clientId = c.id;
    ui.nt.phone = c.phone || ui.nt.phone;
    ui.nt.err = '';
    render();
  },
  'nt-new': () => {
    ui.nt.newName = ui.nt.query.trim();
    ui.nt.clientId = '__new';
    render();
    $('#nt-phone')?.focus();
  },
  'nt-clear': () => {
    ui.nt.clientId = null;
    ui.nt.query = '';
    ui.nt.newName = '';
    render();
    $('#cli')?.focus();
  },
  'nt-save': () => saveNuevo(),

  'copy-link': async () => {
    const input = $('#lnk');
    let ok = false;
    try { await navigator.clipboard.writeText(input.value); ok = true; } catch {
      input.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    toast(ok ? 'Link copiado.' : 'No se pudo copiar: mantené apretado el link.');
  },

  'hist-all': () => { ui.histAll = !ui.histAll; render(); },
  'toggle-block-client': (el) => {
    const c = clientById(el.dataset.id);
    if (!c) return;
    if (!c.blocked && !confirm(`¿Bloquear a ${c.name}? No va a poder reservar online.`)) return;
    c.blocked = !c.blocked;
    save();
    render();
    toast(c.blocked ? `${c.name} bloqueado.` : `${c.name} desbloqueado.`);
  },

  'cl-filter': (el) => {
    ui.clFilter = el.dataset.v;
    document.querySelectorAll('.filters button').forEach((b) => b.setAttribute('aria-selected', String(b === el)));
    $('#cl-list').innerHTML = clientesList();
  },
  period: (el) => { ui.period = el.dataset.v; render(); },

  'h-toggle': (el) => {
    const w = ui.hd.week[el.dataset.d];
    w[el.dataset.f] = !w[el.dataset.f];
    render();
  },
  'h-dur': (el) => { ui.hd.duration = Number(el.dataset.v); render(); },
  'h-save': () => {
    const { m, t } = ui.hd.franjas;
    if (toMin(m.from) >= toMin(m.to) || toMin(t.from) >= toMin(t.to)) { toast('Revisá las franjas: el inicio tiene que ser antes del cierre.'); return; }
    if (toMin(m.to) > toMin(t.from)) { toast('La mañana tiene que terminar antes de que empiece la tarde.'); return; }
    state.config = JSON.parse(JSON.stringify(ui.hd));
    save();
    render();
    toast('Horarios guardados.');
  },
  'exc-open': () => { ui.exc = { date: '', type: 'hora', time: '' }; render(); },
  'exc-cancel': () => { ui.exc = null; render(); },
  'exc-add': () => {
    const x = ui.exc;
    if (!x.date) { toast('Elegí el día.'); return; }
    if (x.type === 'hora') {
      const times = slotsFor(state, x.date).map((s) => s.time);
      if (!times.length) { toast('Ese día ya está cerrado.'); return; }
      setBlock(x.date, x.time && times.includes(x.time) ? x.time : times[0], true);
    } else {
      state.exceptions = state.exceptions.filter((e) => !(e.date === x.date && e.type !== 'hora'));
      state.exceptions.push({ id: 'ex-' + Date.now().toString(36), date: x.date, type: x.type, time: null });
    }
    ui.exc = null;
    save();
    render();
    toast('Excepción agregada.');
  },
  'exc-del': (el) => {
    state.exceptions = state.exceptions.filter((e) => e.id !== el.dataset.id);
    save();
    render();
  },

  install: async () => {
    const e = ui.installEvt;
    if (!e) return;
    e.prompt();
    try { await e.userChoice; } catch { /* nada */ }
    ui.installEvt = null;
    render();
  },
  'install-off': () => { localStorage.setItem(DISMISS_INSTALL, '1'); render(); },
  'welcome-off': () => { localStorage.setItem(DISMISS_WELCOME, '1'); render(); },

  'demo-toggle': () => { ui.demoOpen = !ui.demoOpen; renderOverlay(); $('.demo button')?.focus(); },
  'demo-go': () => { ui.demoOpen = false; },
  reset: () => {
    if (!confirm('¿Reiniciar la demo? Se borra todo lo que cargaste y vuelven los datos de ejemplo.')) return;
    localStorage.removeItem(STORE_KEY);
    localStorage.removeItem(DISMISS_INSTALL);
    localStorage.removeItem(DISMISS_WELCOME);
    state = buildSeed(new Date());
    save();
    Object.assign(ui, { marked: new Set(), demoOpen: false, reviewDismissed: false, cDay: null, aDay: null, routeKey: '' });
    if (location.hash === '#/' || location.hash === '') render(); else go('#/');
    toast('Demo reiniciada.');
  },
};

function reviewSeen(id) {
  const c = clientById(id);
  if (c) c.reviewShownAt = clientInfo(state, id).stats.visits;
  save();
  ui.reviewDismissed = true;
  setTimeout(renderOverlay, 0);
}

// Entradas que no re-dibujan toda la pantalla (para no perder el foco).
const IN = {
  'nt-q': (el) => {
    ui.nt.query = el.value;
    $('#nt-res').innerHTML = ntResults();
  },
  'nt-phone': (el) => { ui.nt.phone = el.value; },
  'nt-sobre': (el) => {
    ui.nt.sobreTime = el.value;
    $('#nt-between').innerHTML = betweenText(ui.nt.d, el.value);
    $('#nt-cta').textContent = ntCta();
  },
  'cl-q': (el) => {
    ui.clQuery = el.value;
    $('#cl-list').innerHTML = clientesList();
  },
};

const CH = {
  'h-time': (el) => { if (el.value) { ui.hd.franjas[el.dataset.f][el.dataset.k] = el.value; render(); } },
  'h-price': (el) => {
    const n = Number(digits(el.value));
    if (n > 0) ui.hd.price = n;
    render();
  },
  'h-aplica': (el) => { ui.hd.aplica = el.value; render(); },
  'exc-date': (el) => { ui.exc.date = el.value; ui.exc.time = ''; render(); },
  'exc-type': (el) => { ui.exc.type = el.value; render(); },
  'exc-time': (el) => { ui.exc.time = el.value; },
};

function downloadIcs(a) {
  const stamp = (d, t) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
  const end = fromMin(toMin(a.time) + state.config.duration);
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi Turno Simple//Turnero//ES', 'BEGIN:VEVENT',
    `UID:${a.id}@${NEGOCIO.slug}.miturnosimple`, `DTSTAMP:${now}`, `DTSTART:${stamp(a.date, a.time)}`, `DTEND:${stamp(a.date, end)}`,
    `SUMMARY:Turno en ${NEGOCIO.nombreCompleto}`,
    `LOCATION:${NEGOCIO.direccion.replace(/,/g, '\\,')}`,
    `DESCRIPTION:${NEGOCIO.maps}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `turno-${NEGOCIO.slug}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------
//  Arranque
// ---------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  const fn = el && ACT[el.dataset.act];
  if (fn) {
    if (el.tagName === 'BUTTON') e.preventDefault();
    fn(el, e);
  }
  const ext = e.target.closest('a[target="_blank"]');
  if (ext && !e.defaultPrevented && isMobile()) {
    e.preventDefault();
    location.href = ext.href;
  }
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-in]');
  if (el && IN[el.dataset.in]) IN[el.dataset.in](el, e);
  if (e.target.name === 'name' && e.target.value.trim()) {
    e.target.removeAttribute('aria-invalid');
    const err = $('#err-name');
    if (err) err.hidden = true;
  }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-ch]');
  if (el && CH[el.dataset.ch]) CH[el.dataset.ch](el, e);
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'f-reserva') { e.preventDefault(); submitReserva(e.target); }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (parseRoute().parts[0] === 'reservar') go('#/');
  else if (ui.demoOpen) { ui.demoOpen = false; renderOverlay(); }
});

window.addEventListener('hashchange', render);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ui.installEvt = e;
  if (parseRoute().parts[0] === 'barbero') render();
});
window.addEventListener('appinstalled', () => { ui.installEvt = null; render(); });

// Refresca la línea "Ahora" y los turnos que van pasando.
setInterval(() => {
  const active = document.activeElement;
  const typing = active && /INPUT|SELECT|TEXTAREA/.test(active.tagName);
  if (!typing && !document.hidden) render();
}, 60000);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

render();
