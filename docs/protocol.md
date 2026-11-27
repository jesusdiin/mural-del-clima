# Protocolo realtime v1

Transporte: WebSocket a `/parties/mural-room/:CODE?_pk=<connectionId>` (PartySocket).
Formato: JSON. Todos los mensajes llevan `v: 1` y `type`. Esquemas en
`packages/shared/src/protocol.ts`; cliente y servidor usan los mismos.

## Cliente → servidor

| type            | payload                            | Autorización                                                                                     |
| --------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| `room:hello`    | `name`, `color`, `facilitatorKey?` | cualquiera; obligatorio antes del resto. Con clave válida el servidor asigna `role: facilitator` |
| `batch:release` | `batch`                            | solo `facilitator`; debe ser el siguiente lote (`batch === releasedBatches`)                     |
| `card:grab`     | `cardId`                           | tarjeta libre o propia                                                                           |
| `card:move`     | `cardId`, `x`, `y`                 | dueño del lock. Efímero, ≤ 20 Hz                                                                 |
| `card:release`  | `cardId`, `x`, `y`, `rotation`     | dueño del lock. Persiste                                                                         |
| `player:cursor` | `x`, `y` (mundo)                   | presentado. Efímero, ≤ 20 Hz                                                                     |

## Servidor → cliente

| type             | payload                                                                                         | Destinatarios                                 |
| ---------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `room:state`     | `seq`, `selfId`, `cards[]` (solo repartidas), `participants[]`, `releasedBatches`, `batchCount` | quien conecta / reconecta                     |
| `room:presence`  | `event: joined\|left\|updated`, `participant` (con `role`)                                      | todos                                         |
| `batch:released` | `seq`, `batch`, `cards[]`                                                                       | todos                                         |
| `card:updated`   | `seq`, `by`, `card`                                                                             | todos (en `card:move`, todos menos el emisor) |
| `player:cursor`  | `id`, `x`, `y`                                                                                  | todos menos el emisor                         |
| `error`          | `code`, `ref?`                                                                                  | el emisor                                     |

Códigos de error: `bad_message`, `too_large`, `rate_limited`, `not_found`, `locked`,
`not_owner`, `room_full`, `forbidden` (acción de facilitador sin el rol, o clave inválida),
`out_of_order` (lote que no es el siguiente). Ante un rechazo sobre una tarjeta, el servidor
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
`card:rotate`, `card:place`, `connection:create|remove`, `drawing:start|update|end`, `player:move`.
Cada uno se añadirá al esquema compartido junto con su regla de autorización en el servidor.
