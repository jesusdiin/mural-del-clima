# Arquitectura — fase 1

## Capas y responsabilidades

```text
┌────────────────────────── mural-front ───────────────────────────┐
│  Vue (UI)                    PixiJS (escena)                     │
│  features/landing            mural/MuralEngine  ← sin Vue        │
│  features/room (HUD)         mural/CardView, CursorLayer          │
│  stores/ (Pinia: UI)              ▲ eventos de intención          │
│        ▲                          │ (cardGrab/Drag/Drop, pointer) │
│        │      multiplayer/useRoom (puente)                        │
│        └───────────── multiplayer/RoomClient (PartySocket + Zod)  │
└───────────────────────────────┬──────────────────────────────────┘
                                │ WebSocket /parties/mural-room/:CODE
┌───────────────────────────────▼──────────── mural-back ──────────┐
│  Worker (src/index.ts): /api/rooms, /api/health, routing          │
│  Durable Object MuralRoom (1 por sala, PartyServer)               │
│     └─ RoomState (lógica pura: locks, clamp, seq)                 │
│  DO storage (SQLite): snapshot de tarjetas                        │
└──────────────────────────────────────────────────────────────────┘
                     packages/shared: protocolo Zod, dominio, códigos
```

- **Vue** gestiona interfaz y navegación. Pinia guarda solo lo que el HUD necesita
  (`room-ui`: estado de conexión, participantes) y preferencias locales (`preferences`).
  **Pinia no es la fuente de verdad** de la sala.
- **PixiJS** (`src/mural/`) no importa Vue ni conoce la red. Recibe estado
  (`setCards`, `applyPlacement`, `setCursor`) y emite intenciones. El motor se guarda en un
  `shallowRef` para que Vue no haga reactivos los objetos de Pixi, y se destruye al desmontar
  (`composables/useMuralEngine.ts`).
- **RoomClient** encapsula PartySocket: reconexión automática, validación Zod de todo mensaje
  entrante y throttling (~20 Hz) de los flujos de alta frecuencia.
- **useRoom** es el único lugar que conoce las tres piezas y las conecta.
- **MuralRoom** (Durable Object) es la autoridad: valida, autoriza, aplica y difunde. La lógica
  de negocio vive en `RoomState`, que es pura y se testea sin Workers.

## Roles y lotes

- **Facilitador = quien crea la sala.** `POST /api/rooms` genera una clave aleatoria de 32 bytes;
  el DO guarda solo su hash SHA-256 y devuelve la clave una única vez. El cliente la guarda en
  `localStorage` por sala y la envía en `room:hello` (no en la URL, para que no quede en logs).
  El servidor compara hashes en tiempo constante y asigna `role`; el cliente nunca elige su rol.
- La verificación es asíncrona, así que los mensajes de cada conexión se procesan en una cola
  (cadena de promesas): ningún mensaje se adelanta a su `hello`.
- **Lotes**: la plantilla define 5 lotes de 5 tarjetas. `RoomState` solo contiene las tarjetas
  repartidas: las de lotes futuros no se envían, no se pueden coger y no ocupan el mural.
  `batch:release` exige rol facilitador y que sea el siguiente lote; las tarjetas se apilan en
  abanico en una ranura por lote en el borde izquierdo y se difunden con `batch:released`. El
  cliente las anima entrando desde fuera del mural.
- El HUD (`BatchPanel`) muestra el progreso a todos y el botón de soltar solo al facilitador;
  esa visibilidad es cosmética: la autorización está en el servidor.

## Tinta: crayolas, plumones y flechas

- Herramientas (store `tools`, solo UI): mano, crayola, plumón y borrador, con 6 colores.
  Atajos `V`/`C`/`M`/`E`; con `Espacio` pulsado la mano queda activa para hacer pan.
- El motor dibuja en una capa de tinta (`mural/ink/`) encima de las tarjetas, con
  `eventMode: 'none'` para no interferir con el arrastre. Plumón: trazo sólido de 8 u.
  Crayola: 16 u, semitransparente, con textura de grano procedural.
- **Trazo en vivo**: el cliente lo pinta al instante y envía los puntos (enteros, con al
  menos 2 u de distancia) en lotes de ≤ 60 cada ~50 ms. El servidor los reenvía a los demás.
- **Commit**: en `drawing:end`, `DrawingState` mira la tarjeta superior bajo el primer y el
  último punto (`RoomState.cardAt`, que respeta la rotación). Si son tarjetas distintas el
  trazo se convierte en **conexión dirigida A→B** (no se duplica la misma dirección; la inversa
  sí se permite); si no, se guarda como trazo.
- **Flechas**: `ConnectionView` las dibuja de borde a borde de tarjeta con una curva leve y
  punta abierta, y se recalculan cuando sus tarjetas se mueven, así que siguen a las tarjetas.
- **Borrador**: hit-test local (distancia a la polilínea o a la curva, con radio constante en
  pantalla), borrado optimista y `drawing:remove` / `connection:remove`.
- **Límites**: 1000 puntos por trazo y 60 000 por sala (trazos guardados + en curso), 500
  conexiones. Mantienen pequeños el snapshot y `room:state`.

## Tipos de estado

| Tipo         | Ejemplos                                                                                         | Dónde vive                                 | Durabilidad |
| ------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------ | ----------- |
| Efímero      | cursores, posiciones intermedias de un arrastre, trazos en curso                                 | solo se difunde                            | ninguna     |
| Autoritativo | lotes repartidos, posición/rotación/z de tarjetas, locks, participantes y roles                  | memoria del DO                             | vida del DO |
| Persistente  | `{ releasedBatches, cards, strokes, connections }` (sin locks) y hash de la clave de facilitador | storage SQLite del DO, con debounce de 1 s | permanente  |

Postgres (Drizzle) será la capa persistente de sesiones, participantes y snapshots en fases
siguientes; el esquema inicial está en `mural-back/src/db/schema.ts`.

## Flujo de un arrastre

1. `pointerdown` en una tarjeta → el motor pausa el pan del viewport, empieza un arrastre
   optimista y emite `cardGrab` → `card:grab`.
2. El servidor concede el lock (o responde `error: locked` y reenvía la tarjeta real; el motor
   cancela el arrastre al ver que la tiene otro).
3. `pointermove` → `card:move` a ≤ 20 Hz. El servidor comprueba que el emisor tiene el lock,
   recorta al mural y lo difunde **a los demás**; los clientes remotos interpolan hacia el destino.
4. `pointerup` → `card:release` con la posición final; se cancela cualquier `move` pendiente.
   El servidor libera el lock, difunde a todos y programa la persistencia.

## Reconexión

- El id de conexión (`_pk`) es fijo durante la vida de la página, así que una reconexión es el
  mismo participante. Si llega una conexión con un id ya presente, la antigua se cierra.
- Al conectar, el servidor envía siempre `room:state` completo; el cliente reemplaza su escena.
  Si el snapshot trae tarjetas aún bloqueadas por él, las libera.
- Al cerrarse la última conexión de un participante se liberan sus locks y se emite `left`.
- Cierres terminales (4404 sala inexistente, 4429 sala llena) detienen los reintentos.

## Seguridad en esta fase

- Todos los mensajes se validan con Zod en el servidor (unión discriminada, `v` de protocolo,
  ids con alfabeto restringido, números finitos). Los mensajes de servidor nunca son aceptados
  desde el cliente.
- Tamaño máximo de mensaje 4 KB; rate limit por conexión (token bucket 80 / 50 por segundo).
- El emisor (`by`) lo pone el servidor a partir de la conexión, nunca del payload.
- Solo el dueño del lock puede mover/soltar una tarjeta; coordenadas recortadas al mural.
- Solo el facilitador (clave verificada por hash) puede repartir lotes, y solo en orden.
- Códigos de sala generados en el servidor con CSPRNG; formato validado en router, landing,
  Worker y DO. Unirse a un código no creado se rechaza.
- `ALLOWED_ORIGINS` restringe orígenes del navegador en producción.
- El front solo podrá usar la clave anon de Supabase. Pendiente: verificación de JWT y vincular el rol a un usuario autenticado.

## Decisiones

- **npm workspaces** sin herramientas de monorepo: tres paquetes, scripts simples.
- **Un Durable Object por sala** vía PartyServer: estado en memoria de un solo hilo, sin
  condiciones de carrera entre clientes y sin backend Express.
- **Sin Yjs**: el modelo es de autoridad del servidor con locks por tarjeta, suficiente para
  mover tarjetas. El dibujo tampoco lo necesita: cada trazo tiene un único autor y solo se
  añade o se borra entero. Se reevaluará para texto colaborativo.
- **Textura kraft procedural**: sin assets de terceros.
