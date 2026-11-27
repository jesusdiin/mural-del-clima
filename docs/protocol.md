# Protocolo realtime v1

Transporte: WebSocket a `/parties/mural-room/:CODE?_pk=<connectionId>` (PartySocket).
Formato: JSON. Todos los mensajes llevan `v: 1` y `type`. Esquemas en
`packages/shared/src/protocol.ts`; cliente y servidor usan los mismos.

## Cliente → servidor

| type                | payload                                                    | Autorización                                                                                      |
| ------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `room:hello`        | `name`, `color`, `facilitatorKey?`                         | cualquiera; obligatorio antes del resto. Con clave válida el servidor asigna `role: facilitator`  |
| `batch:release`     | `batch`                                                    | solo `facilitator`; debe ser el siguiente lote (`batch === releasedBatches`)                      |
| `card:grab`         | `cardId`                                                   | tarjeta libre o propia                                                                            |
| `card:move`         | `cardId`, `x`, `y`                                         | dueño del lock. Efímero, ≤ 20 Hz                                                                  |
| `card:release`      | `cardId`, `x`, `y`, `rotation`                             | dueño del lock. Persiste                                                                          |
| `player:cursor`     | `x`, `y` (mundo)                                           | presentado. Efímero, ≤ 20 Hz                                                                      |
| `drawing:start`     | `strokeId`, `tool` (`crayon`\|`marker`), `color`, `x`, `y` | presentado. Un trazo en curso por persona; si empieza otro, el anterior se descarta               |
| `drawing:update`    | `strokeId`, `points[]` (enteros `x,y,…`, ≤ 60 puntos)      | dueño del trazo. Efímero, ≤ 20 Hz. Se recorta a 1000 puntos por trazo y al presupuesto de la sala |
| `drawing:end`       | `strokeId`                                                 | dueño del trazo. Si empieza y termina en tarjetas distintas, se convierte en conexión             |
| `drawing:remove`    | `strokeId`                                                 | presentado (cualquiera puede borrar)                                                              |
| `connection:remove` | `connectionId`                                             | presentado (cualquiera puede borrar)                                                              |

## Servidor → cliente

| type                                     | payload                                                                                                                       | Destinatarios                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `room:state`                             | `seq`, `selfId`, `cards[]` (solo repartidas), `participants[]`, `releasedBatches`, `batchCount`, `strokes[]`, `connections[]` | quien conecta / reconecta                                       |
| `room:presence`                          | `event: joined\|left\|updated`, `participant` (con `role`)                                                                    | todos                                                           |
| `batch:released`                         | `seq`, `batch`, `cards[]`                                                                                                     | todos                                                           |
| `card:updated`                           | `seq`, `by`, `card`                                                                                                           | todos (en `card:move`, todos menos el emisor)                   |
| `player:cursor`                          | `id`, `x`, `y`                                                                                                                | todos menos el emisor                                           |
| `error`                                  | `code`, `ref?`                                                                                                                | el emisor                                                       |
| `drawing:started` / `drawing:updated`    | trazo en curso (`by`, `tool`, `color`, primer punto) / puntos nuevos                                                          | todos menos quien dibuja                                        |
| `drawing:committed`                      | `stroke` completo                                                                                                             | todos                                                           |
| `drawing:discarded`                      | `strokeId`                                                                                                                    | todos (trazo vacío, duplicado, o autor desconectado a medias)   |
| `connection:created`                     | `connection { id, by, from, to, color }`, `fromStroke`                                                                        | todos; el cliente sustituye el trazo `fromStroke` por la flecha |
| `drawing:removed` / `connection:removed` | `strokeId` / `connectionId`, `by`                                                                                             | todos                                                           |

Códigos de error: `bad_message`, `too_large`, `rate_limited`, `not_found`, `locked`,
`not_owner`, `room_full`, `forbidden` (acción de facilitador sin el rol, o clave inválida),
`out_of_order` (lote que no es el siguiente), `limit_reached` (trazo o sala sin presupuesto
de puntos). Ante un rechazo sobre una tarjeta, el servidor
reenvía su estado real al emisor para corregir su vista optimista.

Cierres de aplicación: `4404` sala inexistente, `4429` sala llena, `4409` conexión reemplazada
por otra con el mismo id.

## HTTP

| Método y ruta          | Respuesta                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| `POST /api/rooms`      | `201 { code, facilitatorKey }` — crea la sala; quien la crea es el facilitador |
| `GET /api/rooms/:code` | `204` existe · `404` no existe                                                 |
| `GET /api/health`      | `200 { ok: true }`                                                             |

## Evolución

- Cambios compatibles (campos opcionales, mensajes nuevos) mantienen `v: 1`.
- Cambios incompatibles suben `PROTOCOL_VERSION`; el servidor rechaza versiones que no conoce.
- `seq` crece con cada cambio autoritativo; servirá para detectar huecos y pedir resync.

Previstos (no implementados): `session:start|pause|resume|finish` (facilitador),
`card:rotate`, `card:place`, `player:move`. Las conexiones no tienen mensaje de creación propio:
nacen de un trazo entre dos tarjetas.
Cada uno se añadirá al esquema compartido junto con su regla de autorización en el servidor.
