# Mi Turno Simple

Turnos online para barberías. Un solo dominio, un link por negocio:

```
https://miturnosimple.com/tijeranegra/
https://miturnosimple.com/otra-barberia/
```

- Vista cliente: elige día y horario, reserva y avisa por WhatsApp.
- Vista barbero (`#/barbero`): agenda, clientes, números, horarios. Se instala como app en el celular.

> Es una **demo**: los datos viven en el navegador de cada uno (localStorage).
> No hay servidor ni base de datos compartida: lo que reserva un cliente no le
> aparece al barbero en su celular. Sirve para mostrar cómo funciona.

## Probar en la compu

Necesita Node 18 o más nuevo. Sin dependencias.

```bash
npm run dev
```

Abre en `http://localhost:8000/tijeranegra/`. Vista barbero: `http://localhost:8000/tijeranegra/#/barbero`.

## Agregar un negocio

1. Sumar un bloque en `negocios.json`:

```json
{
  "slug": "barberia-popular",
  "nombre": "Popular",
  "rubro": "Barbería",
  "dueno": "Carlos",
  "direccion": "Calle 123, X5000 Córdoba",
  "direccionCorta": "Calle 123 · Centro",
  "maps": "https://maps.app.goo.gl/...",
  "whatsapp": "5493510000000",
  "duracion": 45,
  "precio": 9000,
  "franjas": { "manana": ["09:00", "13:00"], "tarde": ["16:00", "20:00"] },
  "semana": { "lun": "cerrado", "mar": "ambas", "mie": "ambas", "jue": "ambas", "vie": "ambas", "sab": "manana", "dom": "cerrado" }
}
```

| Campo | Qué es |
|---|---|
| `slug` | lo que va en el link. Minúsculas, números y guiones |
| `nombre` | nombre corto, se usa en títulos y en el logo |
| `rubro` | opcional, por defecto "Barbería" |
| `dueno` | opcional. Si está, la agenda lo saluda: "Carlos, esta agenda ya es tuya." |
| `direccion` / `direccionCorta` | completa (para el turno) y corta (para la portada) |
| `maps` | link de Google Maps |
| `whatsapp` | 549 + característica sin 0 + número sin 15, solo números |
| `duracion` | minutos por turno: 30, 40, 45 o 60 |
| `precio` | número, sin `$` ni puntos |
| `franjas` | horario de mañana y tarde, `"HH:MM"` |
| `semana` | por día: `cerrado`, `manana`, `tarde` o `ambas` |
| `logo` | opcional, cómo partir el nombre en el logo, ej: `["TIJERA", "NEGRA"]` |

2. Opcional: íconos propios en `public/icons/<slug>/` (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`). Si no hay, usa los genéricos de `public/icons/default/`.

3. `npm run dev` para verlo. Si algo está mal escrito, el build dice qué y dónde.

4. Commit + push a `main`: GitHub Actions lo publica solo (ver [docs/DEPLOY.md](docs/DEPLOY.md)).

## Estructura

```
negocios.json        los negocios
src/                 app (compartida por todos), plantilla HTML, service worker, portada
public/icons/        íconos
scripts/build.mjs    valida negocios.json y arma dist/
scripts/serve.mjs    servidor local para probar
.github/workflows/   build + publicación por SSH
```
