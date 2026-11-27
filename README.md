# Mural — Climate Fresk Multiplayer (fase 1)

Webapp multijugador para construir murales colaborativos en tiempo real. Esta fase contiene la
base del proyecto y un prototipo que valida la arquitectura: un **facilitador** crea la sala y
reparte **5 lotes de tarjetas** en orden; los **participantes** las acomodan sobre un mural de
papel kraft en tiempo real, con presencia y reconexión.

> Estado: prototipo técnico. No incluye todavía avatares, controles de sesión (pausa, fin),
> dibujo, autenticación real ni contenido del Climate Fresk (las 25 tarjetas son genéricas).
> Ver [Limitaciones](#limitaciones-actuales).

## Estructura

```text
mural/                      npm workspaces (sin turborepo/nx: no hace falta todavía)
├── packages/shared/        protocolo realtime (Zod), dominio, códigos de sala, plantilla demo
├── mural-back/             Cloudflare Worker + Durable Object (PartyServer) + esquema Drizzle
├── mural-front/            Vue 3 + Vite + Tailwind 4 + shadcn-vue + PixiJS
├── docs/                   arquitectura y protocolo
└── .github/workflows/      CI
```

`packages/shared` se consume como código fuente TypeScript (sin paso de build): Vite y Wrangler
lo compilan directamente. Así cliente y servidor validan con **los mismos esquemas**.

## Stack

| Capa     | Tecnologías                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| UI       | Vue 3.5, Vite 8, TypeScript 6 (strict), Tailwind CSS 4, shadcn-vue (reka-ui), Lucide, Pinia 4, Vue Router 5 |
| Mural    | PixiJS 8, pixi-viewport 7                                                                                   |
| Realtime | Cloudflare Workers, Durable Objects (SQLite), PartyServer, PartySocket                                      |
| Datos    | Zod 4, Drizzle ORM + drizzle-kit, Supabase (Auth + Postgres, opcional en fase 1)                            |
| Calidad  | Vitest, Vue Test Utils, Playwright, ESLint 10, Prettier                                                     |

**TypeScript está fijado en `~6.0.3`**: TypeScript 7 (compilador nativo) no expone la API JS
clásica que usan `vue-tsc` y `typescript-eslint`, y `typescript-eslint` exige `<6.1`.

## Requisitos

- Node.js ≥ 22 y npm ≥ 10.
- No hace falta cuenta de Cloudflare ni de Supabase para desarrollo local.

## Instalación y desarrollo

```bash
npm install
npm run dev
```

`npm run dev` arranca en paralelo:

- **mural-back** — `wrangler dev` en `http://localhost:8787` (Worker + Durable Object locales; el
  estado se guarda en `mural-back/.wrangler/state`).
- **mural-front** — Vite en `http://localhost:5173`, que hace proxy de `/api` y `/parties`
  (incluido WebSocket) al Worker, así que el cliente siempre habla con su mismo origen.

También se pueden lanzar por separado: `npm run dev -w mural-back` y `npm run dev -w mural-front`.

### Probar con dos clientes

1. Abre `http://localhost:5173`, escribe tu nombre, elige **Facilitar** y pulsa **Crear sala**.
   El mural empieza vacío.
2. Pulsa **Invitar** para copiar el enlace (o anota el código de 6 caracteres).
3. Abre el enlace en otra ventana **de incógnito o de otro navegador** (la clave de facilitador
   y las preferencias se guardan en `localStorage`), o elige **Participar** en la portada y
   únete con el código. Entrar por enlace siempre es como participante.
4. El participante ve "Esperando a que … suelte el primer lote" y al facilitador con una
   corona. El facilitador pulsa **Soltar lote 1**: las 5 tarjetas entran repartidas en una pila
   en el borde izquierdo del mural, en ambas ventanas.
5. Cualquiera arrastra tarjetas y se mueven en la otra ventana; mientras alguien sujeta una,
   aparece con un contorno de su color y nadie más puede cogerla. Repite hasta el lote 5.
6. Para probar la reconexión, detén `wrangler dev` y vuelve a arrancarlo: el indicador pasa a
   _Reconectando…_ y después a _En línea_; se conservan posiciones, lotes y el rol.

### Dibujar y unir tarjetas

La barra de la izquierda tiene **Mover** (`V`), **Crayola** (`C`), **Plumón** (`M`) y
**Borrador** (`E`), y 6 colores. Con una crayola o un plumón:

- Rayar sobre el papel deja un trazo que los demás ven crecer en tiempo real.
- Un trazo que **empieza en una tarjeta y termina en otra** se convierte en una **flecha**
  de la primera a la segunda. La flecha sigue a las tarjetas cuando alguien las mueve.
- Mantén **Espacio** para mover el papel sin cambiar de herramienta; la rueda sigue haciendo zoom.
- El **Borrador** quita trazos o flechas enteros al pasar por encima. Cualquiera puede borrar.

## Comandos

| Comando                             | Qué hace                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Worker + Vite en paralelo                                                                                                                       |
| `npm run build`                     | `vite build` del front y `wrangler deploy --dry-run` del back                                                                                   |
| `npm run typecheck`                 | `tsc` (shared, back) y `vue-tsc` (front)                                                                                                        |
| `npm run lint` / `lint:fix`         | ESLint (flat config en la raíz)                                                                                                                 |
| `npm run format` / `format:check`   | Prettier (4 espacios, `;`, comillas simples)                                                                                                    |
| `npm test`                          | Vitest (proyectos shared, back y front)                                                                                                         |
| `npm run test:e2e`                  | Playwright: arranca ambos servidores y prueba dos navegadores en la misma sala. Primera vez: `npx playwright install chromium` en `mural-front` |
| `npm run db:generate -w mural-back` | Genera migraciones SQL desde el esquema Drizzle (no necesita BD)                                                                                |
| `npm run db:migrate -w mural-back`  | Aplica migraciones (necesita `DATABASE_URL`)                                                                                                    |

## Variables de entorno

| Archivo                                            | Variable                                      | Uso                                                                            |
| -------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| `mural-front/.env` (desde `.env.example`)          | `VITE_REALTIME_HOST`                          | Host del Worker en producción (sin protocolo). Vacío en dev                    |
|                                                    | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Opcionales. Solo clave anon/publishable; **nunca** la service role en el front |
| `mural-back/wrangler.jsonc` → `vars`               | `ALLOWED_ORIGINS`                             | Orígenes permitidos separados por comas. Vacío = cualquiera (solo dev)         |
| `mural-back/.env` (desde `.env.example`)           | `DATABASE_URL`                                | Para `drizzle-kit` (Node), no para el Worker                                   |
| `mural-back/.dev.vars` (desde `.dev.vars.example`) | —                                             | Secretos del Worker en local (reservado para fase 2)                           |

## Despliegue (configurado, no ejecutado en esta fase)

- Realtime: `npm run deploy -w mural-back` (requiere `wrangler login`). Fija `ALLOWED_ORIGINS`.
- Front: `npm run build -w mural-front && npx wrangler deploy` dentro de `mural-front`
  (Workers Static Assets en modo SPA, ver `mural-front/wrangler.jsonc`). Define
  `VITE_REALTIME_HOST` en el build.

## Documentación

- [docs/architecture.md](docs/architecture.md): capas, flujo de datos, tipos de estado, seguridad.
- [docs/protocol.md](docs/protocol.md): mensajes realtime v1 y hoja de ruta del protocolo.

## Limitaciones actuales

- **Identidad anónima**: el id de participante lo genera el cliente por carga de página. El rol
  de facilitador sí se verifica en el servidor, pero depende de una clave guardada en el
  navegador de quien creó la sala: si se pierde (otro dispositivo, borrar datos), se pierde el
  rol. Cualquiera puede mover cualquier tarjeta ya repartida.
- Los lotes solo avanzan; no se pueden retirar ni reordenar.
- Tinta: máximo 1000 puntos por trazo y 60 000 por sala; al llegar al tope no se puede
  dibujar más hasta borrar algo. No hay deshacer ni grosor configurable. Las flechas se
  recalculan de borde a borde y no esquivan otras tarjetas.
- En Chromium headless (e2e) WebGL va por software: cada movimiento del puntero tarda
  ~130 ms, por eso los tests e2e tardan más de un minuto.
- Cualquiera con un código válido de una sala creada puede entrar. `POST /api/rooms` no tiene
  rate limit todavía.
- Supabase y Drizzle están configurados pero no participan en el flujo realtime; R2 solo está
  declarado (comentado) en `wrangler.jsonc`.
- Hibernación de Durable Objects desactivada (más simple; menos eficiente con salas inactivas).
- Una sola plantilla demo (5 lotes × 5 tarjetas genéricas); sin rotación desde la UI (el protocolo ya la soporta).
- El hook de diagnóstico `window.__mural` existe solo en desarrollo, para los tests e2e.

## Próximos pasos

1. Supabase Auth: login (o invitado) en el front y verificación del JWT (JWKS) en
   `onBeforeConnect`; el rol de facilitador pasa a vincularse al usuario en vez de a una clave.
2. Ciclo de sesión del facilitador (`session:start|pause|resume|finish`) y gestión de participantes.
3. Persistir sesiones y snapshots en Postgres (Drizzle vía Hyperdrive) además del storage del DO.
4. Plantillas reales; deshacer, grosores y texto a mano alzada; validar el sentido de las
   flechas causales con el facilitador.
5. Avatares y espacio compartido; activar hibernación con estado en attachments.
