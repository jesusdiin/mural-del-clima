# Mural — Climate Fresk Multiplayer (fase 1)

Webapp multijugador para construir murales colaborativos en tiempo real. Esta fase contiene la
base del proyecto y un prototipo que valida la arquitectura: dos o más clientes en una sala,
moviendo las mismas tarjetas sobre un mural de papel kraft, con presencia y reconexión.

> Estado: prototipo técnico. No incluye todavía avatares, facilitación, dibujo, autenticación
> real ni contenido del Climate Fresk. Ver [Limitaciones](#limitaciones-actuales).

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

1. Abre `http://localhost:5173`, escribe tu nombre y pulsa **Crear sala**.
2. Pulsa **Invitar** para copiar el enlace (o anota el código de 6 caracteres).
3. Abre el enlace en otra ventana **de incógnito o de otro navegador** (las preferencias se
   guardan en `localStorage`), o únete con el código desde la portada.
4. Verás el contador de participantes en 2 y el cursor del otro participante. Arrastra una
   tarjeta en una ventana y se moverá en la otra; mientras alguien la sujeta aparece con un
   contorno de su color y nadie más puede cogerla.
5. Para probar la reconexión, detén `wrangler dev` y vuelve a arrancarlo: el indicador pasa a
   _Reconectando…_ y después a _En línea_, y las posiciones se conservan.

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

- **Identidad anónima y no verificada**: el id de participante lo genera el cliente por carga de
  página. No hay roles; cualquiera en la sala puede mover cualquier tarjeta libre.
- Cualquiera con un código válido de una sala creada puede entrar. `POST /api/rooms` no tiene
  rate limit todavía.
- Supabase y Drizzle están configurados pero no participan en el flujo realtime; R2 solo está
  declarado (comentado) en `wrangler.jsonc`.
- Hibernación de Durable Objects desactivada (más simple; menos eficiente con salas inactivas).
- Una sola plantilla demo con tarjetas genéricas; sin rotación desde la UI (el protocolo ya la soporta).
- El hook de diagnóstico `window.__mural` existe solo en desarrollo, para los tests e2e.

## Próximos pasos

1. Supabase Auth: login (o invitado) en el front y verificación del JWT (JWKS) en `onBeforeConnect`.
2. Roles facilitador/participante validados en el servidor; ciclo de sesión (`session:*`).
3. Persistir sesiones y snapshots en Postgres (Drizzle vía Hyperdrive) además del storage del DO.
4. Plantillas reales y lotes (`batch:*`), conexiones causales, dibujo.
5. Avatares y espacio compartido; activar hibernación con estado en attachments.
