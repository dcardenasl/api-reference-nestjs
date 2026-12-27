# Informe de QA de tarea

## Veredicto: PASS

**Tarea:** NX-5  
**Revisión:** 2  
**Baseline revisado:** `3ace6f6c8d2c64646027fb8276ba973a30e2fd35`  
**Alcance:** Usuarios, perfil y último administrador en `src/` y `test/`.

### Contexto recibido

- Plan y aceptación: NX-5, plan [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md), criterios C1 y C2.
- Diff y baseline: diff entregado para el commit revisado `3ace6f6c8d2c64646027fb8276ba973a30e2fd35`; el paquete informa como baseline inicial `aaaae2dea59024e58d05c20dff1a3f4f87b0fa7f`.
- Contexto adicional del entorno QA: revisión correctiva 2. La revisión previa registró H1 (C1) y H2 (C2). El diff recibido contiene la revocación de refresh tokens al cambiar la contraseña propia y una barrera de bloqueo PostgreSQL en el e2e concurrente; ambos puntos quedan resueltos.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Admin user operations follow A.6: no self demote, disable or delete; 409 rather than leave no active admin, locking admin rows `FOR NO KEY UPDATE`; blank email is 422; writes are audited. | `src/user/user.service.spec.ts`, pruebas `self protection`, `the last active admin`, `audit`: aserciones de `ConflictException`, estado del usuario sin cambios, locks ordenados, y auditoría de create/update/delete. `src/user/user.controller.spec.ts`, prueba `updateUser: a blank email is 422...`: aserciones 422 y servicio no invocado. El bloqueo está implementado en `src/user/user.repository.ts` en `lockAdminsAnd`, que usa `FOR NO KEY UPDATE`. El runner adjunta PASS para el perfil y el spec de servicio. | PASS | no |
| C2 | `users/me` lee y actualiza el perfil propio; `role`, `email` y `active` son campos desconocidos; contraseña actual incorrecta devuelve 422; un usuario recibe 403 en rutas admin; hay e2e de dos degradaciones mutuas concurrentes. | `src/user/user.controller.spec.ts`, pruebas `getCurrentUser...`, `updateCurrentUser...`, `%s is an unknown field...` y `a user gets 403...`: aserciones de perfil propio, ID del caller, 422 `unknown_field` y 403 sin invocar el servicio. `src/user/user.service.spec.ts`, prueba `a wrong current_password is 422...`: aserción de `ValidationException`, campo y código. `test/user.e2e-spec.ts`, prueba `two concurrent mutual demotions leave exactly one active admin`: mantiene ambas solicitudes bloqueadas hasta que las dos estén en vuelo y luego aserta respuestas 200/409 y un admin activo. El cambio de contraseña propia revoca tokens en la misma transacción (`src/user/user.service.ts`, `updateMe`); el spec de servicio lo aserta en `changing the own password revokes...`. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; perfil completo cubierto por el runner. |
| `sh scripts/check.sh one src/user/user.service.spec.ts` | 0 | PASS; 1 archivo, 30 pruebas aprobadas. |
| `sh scripts/check.sh one src/user/user.controller.spec.ts` | 0 | PASS; 1 archivo, 19 pruebas aprobadas. |

### Hallazgos

- **H1 — resuelto, C1.** `src/user/user.service.ts`, `updateMe`: al cambiar la contraseña propia, revoca los refresh tokens dentro de la transacción. La prueba `changing the own password revokes that user refresh tokens only; a rename does not` lo comprueba.
- **H2 — resuelto, C2.** `test/user.e2e-spec.ts`, `two concurrent mutual demotions leave exactly one active admin`: una transacción mantiene bloqueadas las filas admin mientras se lanzan ambas solicitudes; el test espera a que ambas estén bloqueadas antes de liberar la barrera y aserta 200, 409 y un admin activo.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No se ejecutaron comandos durante esta revisión. Los códigos y resultados de Suites son los adjuntos por el runner.
- El perfil completo adjunto tiene código 0. El paquete no adjunta una salida separada del spec e2e; el perfil completo cubre la aceptación de acuerdo con la salida del runner. No se atribuye una ejecución independiente de ese spec.
- No se propone un gate adicional: los puntos H1 y H2 de la revisión anterior quedaron resueltos.

C1: PASS  
C2: PASS

```json
{"dcl":"qa/1","veredicto":"PASS","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/user/user.service.spec.ts: las pruebas de self protection, the last active admin y audit asertan rechazo de auto degradación/desactivación/borrado, preservación del último admin, locks ordenados y auditoría; src/user/user.controller.spec.ts, updateUser: a blank email is 422..., aserta 422 y que update no se invoca. El runner adjunta PASS para perfil y spec de servicio.","accion":"ninguno"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/user/user.controller.spec.ts: getCurrentUser..., updateCurrentUser..., %s is an unknown field... y a user gets 403... asertan perfil propio, campos desconocidos y 403; src/user/user.service.spec.ts, a wrong current_password is 422..., aserta ValidationException con current_password/invalid_value. test/user.e2e-spec.ts, two concurrent mutual demotions leave exactly one active admin, coordina dos solicitudes bloqueadas y aserta 200/409 y un admin activo. El runner adjunta PASS para perfil y specs de aceptación.","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C1","bloqueante":true,"responsable":"constructor","detalle":"resuelto: src/user/user.service.ts, updateMe revoca los refresh tokens en la transacción al cambiar la contraseña propia; el spec de servicio lo aserta en changing the own password revokes that user refresh tokens only; a rename does not.","estado":"resuelto"},{"id":"H2","criterio":"C2","bloqueante":true,"responsable":"constructor","detalle":"resuelto: test/user.e2e-spec.ts, two concurrent mutual demotions leave exactly one active admin, espera a que ambas solicitudes estén bloqueadas antes de liberar la transacción y aserta una respuesta 200, una 409 y un admin activo.","estado":"resuelto"}]}
```
