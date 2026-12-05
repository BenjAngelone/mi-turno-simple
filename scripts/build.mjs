// Arma la carpeta dist/ lista para publicar, sin dependencias (solo Node 18+).
//
//   dist/
//     index.html                 portada de Mi Turno Simple (no lista los negocios)
//     assets/                    app.js, data.js, styles.css (compartidos)
//     icons/<slug|default>/      íconos
//     <slug>/index.html          la app de cada negocio, con sus datos adentro
//     <slug>/manifest.webmanifest
//     <slug>/sw.js
//
// Cada negocio queda en su propia carpeta, así funciona en cualquier hosting
// estático (nginx, Apache, GitHub Pages, Netlify) sin configurar redirecciones.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'dist');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// ---------------------------------------------------------------------
//  Validación de negocios.json (mensajes claros: corta el deploy si algo falla)
// ---------------------------------------------------------------------
let cfg;
try {
  cfg = JSON.parse(read('negocios.json'));
} catch (e) {
  fail([`negocios.json no es un JSON válido: ${e.message}`]);
}

const DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
const MODOS = ['cerrado', 'manana', 'tarde', 'ambas'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const RESERVADOS = ['assets', 'icons', 'index.html'];
const errors = [];
const slugs = new Set();

if (!Array.isArray(cfg.negocios) || !cfg.negocios.length) errors.push('negocios.json necesita una lista "negocios" con al menos un negocio.');
if (cfg.sitio && !/^https?:\/\/[^/]+$/.test(cfg.sitio)) errors.push('"sitio" tiene que ser el dominio sin barra final, ej: "https://miturnosimple.com".');

for (const [i, n] of (cfg.negocios || []).entries()) {
  const at = `Negocio #${i + 1}${n.slug ? ` (${n.slug})` : ''}`;
  const need = (k) => { if (n[k] === undefined || n[k] === '') errors.push(`${at}: falta "${k}".`); };
  ['slug', 'nombre', 'direccion', 'maps', 'whatsapp', 'duracion', 'precio', 'franjas', 'semana'].forEach(need);
  if (n.slug !== undefined) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n.slug)) errors.push(`${at}: "slug" solo puede tener minúsculas, números y guiones (ej: "barberia-popular").`);
    if (RESERVADOS.includes(n.slug)) errors.push(`${at}: "${n.slug}" es un nombre reservado.`);
    if (slugs.has(n.slug)) errors.push(`${at}: el slug "${n.slug}" está repetido.`);
    slugs.add(n.slug);
  }
  if (n.whatsapp !== undefined && !/^549\d{10}$/.test(String(n.whatsapp))) errors.push(`${at}: "whatsapp" tiene que ser 549 + característica + número, solo números (ej: "5493517584779").`);
  if (n.maps && !/^https:\/\//.test(n.maps)) errors.push(`${at}: "maps" tiene que ser un link https.`);
  if (n.duracion !== undefined && ![30, 40, 45, 60].includes(Number(n.duracion))) errors.push(`${at}: "duracion" tiene que ser 30, 40, 45 o 60.`);
  if (n.precio !== undefined && !(Number(n.precio) > 0)) errors.push(`${at}: "precio" tiene que ser un número mayor a 0, sin $ ni puntos (ej: 9000).`);
  if (n.franjas) {
    for (const f of ['manana', 'tarde']) {
      const v = n.franjas[f];
      if (!Array.isArray(v) || v.length !== 2 || !HORA.test(v[0]) || !HORA.test(v[1]) || v[0] >= v[1]) {
        errors.push(`${at}: "franjas.${f}" tiene que ser ["HH:MM", "HH:MM"] con inicio antes del cierre.`);
      }
    }
    if (n.franjas.manana && n.franjas.tarde && n.franjas.manana[1] > n.franjas.tarde[0]) errors.push(`${at}: la mañana tiene que terminar antes de que empiece la tarde.`);
  }
  if (n.semana) {
    for (const d of DIAS) if (!MODOS.includes(n.semana[d])) errors.push(`${at}: "semana.${d}" tiene que ser uno de: ${MODOS.join(', ')}.`);
    if (DIAS.every((d) => n.semana[d] === 'cerrado')) errors.push(`${at}: la semana está toda cerrada.`);
  }
  if (n.logo !== undefined && (!Array.isArray(n.logo) || !n.logo.length)) errors.push(`${at}: "logo" es opcional, pero si está tiene que ser una lista de palabras, ej: ["TIJERA", "NEGRA"].`);
}
if (errors.length) fail(errors);

function fail(list) {
  console.error('\n✖ No se pudo publicar. Revisá negocios.json:\n');
  for (const e of list) console.error('  - ' + e);
  console.error('');
  process.exit(1);
}

// ---------------------------------------------------------------------
//  Armado
// ---------------------------------------------------------------------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonInline = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
// Nombre bajo el ícono del celular: entra ~12 caracteres. Corta por palabras enteras.
function shortName(nombre) {
  if (nombre.length <= 12) return nombre;
  let out = '';
  for (const w of nombre.split(/\s+/)) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > 12) break;
    out = next;
  }
  return out.length >= 4 ? out : nombre.slice(0, 12);
}

const appJs = read('src/app.js');
const dataJs = read('src/data.js');
const css = read('src/styles.css');
const V = createHash('sha256').update(appJs + dataJs + css).digest('hex').slice(0, 10);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'assets'), { recursive: true });
writeFileSync(join(OUT, 'assets/app.js'), appJs.replace("from './data.js'", `from './data.js?v=${V}'`));
writeFileSync(join(OUT, 'assets/data.js'), dataJs);
writeFileSync(join(OUT, 'assets/styles.css'), css);
cpSync(join(ROOT, 'public'), OUT, { recursive: true });

const shell = read('src/shell.html');
const swTpl = read('src/sw.js');

for (const n of cfg.negocios) {
  const dir = join(OUT, n.slug);
  mkdirSync(dir, { recursive: true });
  const rubro = n.rubro || 'Barbería';
  const full = `${rubro} ${n.nombre}`;
  const iconSet = existsSync(join(ROOT, 'public/icons', n.slug, 'icon-512.png')) ? n.slug : 'default';
  const icons = `../icons/${iconSet}`;
  const title = `${full} · Pedí tu turno`;
  const desc = `Reservá tu turno en ${full}. ${n.direccionCorta || n.direccion}.`;
  const og = cfg.sitio
    ? [
        `  <meta property="og:url" content="${esc(`${cfg.sitio}/${n.slug}/`)}">`,
        `  <meta property="og:image" content="${esc(`${cfg.sitio}/icons/${iconSet}/icon-512.png`)}">`,
      ].join('\n')
    : '';
  const negocio = { ...n, rubro };
  const NV = createHash('sha256').update(V + JSON.stringify(negocio)).digest('hex').slice(0, 10);

  const html = shell
    .replaceAll('%TITLE%', esc(title))
    .replaceAll('%DESC%', esc(desc))
    .replaceAll('%SHORT%', esc(n.nombre))
    .replaceAll('%ICONS%', icons)
    .replaceAll('%V%', V)
    .replace('%OG_EXTRA%', og)
    .replace('%NEGOCIO_JSON%', jsonInline(negocio));
  writeFileSync(join(dir, 'index.html'), html);

  // App instalable propia: nombre del negocio y abre directo en su agenda.
  const manifest = {
    name: `${n.nombre} · Agenda`,
    short_name: shortName(n.nombre),
    description: `Agenda de turnos de ${full}.`,
    lang: 'es-AR',
    id: `./#/barbero`,
    start_url: './#/barbero',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#EDE4D0',
    theme_color: '#1C1A17',
    icons: [
      { src: `${icons}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${icons}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${icons}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

  const shellFiles = [
    './', './manifest.webmanifest',
    `../assets/app.js?v=${V}`, `../assets/data.js?v=${V}`, `../assets/styles.css?v=${V}`,
    `${icons}/icon-192.png`, `${icons}/icon-512.png`, `${icons}/icon-maskable-512.png`,
  ];
  const sw = swTpl.replace("'__VERSION__'", JSON.stringify(`mts-${n.slug}:${NV}`)).replace('= __SHELL__;', `= ${JSON.stringify(shellFiles)};`);
  if (sw.includes('__VERSION__') || sw.includes('__SHELL__')) fail(['src/sw.js: no se encontraron los marcadores __VERSION__ / __SHELL__.']);
  writeFileSync(join(dir, 'sw.js'), sw);
}

writeFileSync(join(OUT, 'index.html'), read('src/landing.html'));
writeFileSync(join(OUT, '404.html'), read('src/landing.html'));

console.log(`✔ Listo: ${cfg.negocios.length} negocio(s) en dist/ (versión ${V})`);
for (const n of cfg.negocios) console.log(`  ${cfg.sitio || ''}/${n.slug}/`);
