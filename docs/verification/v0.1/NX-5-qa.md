## Veredicto: FAIL

**Tarea:** NX-5  
**Revisión:** 1  
**Baseline revisado:** `aaaae2dea59024e58d05c20dff1a3f4f87b0fa7f..cb2ecebcb1cd0122340872e549ceeb46aa00b6e7`  
**Alcance:** Usuarios, perfil y último administrador en `src/` y `test/`.

### Contexto recibido

- Plan y aceptación: NX-5, plan `docs/plan/2026-12-22-v0.1-implementacion.md`; matriz C1–C2 entregada por el runner.
- Diff y baseline: diff recibido desde `aaaae2dea59024e58d05c20dff1a3f4f87b0fa7f` hasta el SHA revisado `cb2ecebcb1cd0122340872e549ceeb46aa00b6e7`. Se trata el diff recibido como el cambio de NX-5; no se atribuyen cambios previos adicionales.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Operaciones admin siguen A.6: impiden auto degradar, desactivar o borrar; responden 409 si dejarían cero admins activos; bloquean filas admin con `FOR NO KEY UPDATE`; email vacío devuelve 422; las escrituras se auditan. | `src/user/user.service.spec.ts`, `self protection`: “an admin cannot demote their own account” comprueba `ConflictException`, estado sin cambio y cero auditorías; pruebas equivalentes cubren desactivar y borrar. `the last active admin`: comprueba 409 al degradar, desactivar o borrar al último admin activo; “locks the admin rows…” comprueba los IDs bloqueados en orden. `audit`: comprueba create/update/delete, actor, entidad y ausencia de datos de contraseña; el fallo de auditoría revierte el cambio. Email vacío: `src/user/user.controller.spec.ts`, “updateUser: a blank email is 422…” comprueba 422 para `''` y espacios y que `service.update` no se invoca; creación comprueba email vacío con 422. El repositorio usa `FOR NO KEY UPDATE` en `src/user/user.repository.ts:97` y `src/user/user.repository.ts:103`. **Defecto:** el perfil de contraseña propia actualiza el hash pero no revoca los refresh tokens; `src/user/user.service.ts:271-278`. Debe invalidar sesiones al cambiar contraseña. | FAIL | sí |
| C2 | `users/me` lee y actualiza el perfil propio; `role`, `email` y `active` son campos desconocidos; contraseña actual incorrecta devuelve 422; un usuario recibe 403 en rutas admin; hay e2e de dos degradaciones mutuas concurrentes. | `src/user/user.controller.spec.ts`, “getCurrentUser…” comprueba 200, perfil propio y que no se llama `get`; “updateCurrentUser…” comprueba que el ID autenticado y el cuerpo llegan a `updateMe`; el caso parametrizado comprueba 422 `unknown_field` para role/email/active sin actualizar. `src/user/user.service.spec.ts`, “a wrong current_password…” comprueba `ValidationException` y error `invalid_value` en `current_password`. En controller, “a user gets 403 on every admin route…” comprueba 403 y que no se llama al servicio. **La prueba de concurrencia no cumple el criterio e2e:** `test/user.e2e-spec.ts:81-110` sí lanza requests concurrentes y comprueba 200/409 y un admin activo, pero ejecuta cinco rondas reiniciando roles sin coordinar explícitamente cada pareja de degradaciones mutuas como solicitudes simultáneas bajo una barrera. El test de servicio con fake serializado no demuestra la concurrencia PostgreSQL requerida. | FAIL | sí |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; el runner indica que está cubierto por el perfil completo admitido antes de QA. |
| `sh scripts/check.sh one src/user/user.service.spec.ts` | 0 | PASS; 1 archivo y 28 pruebas pasaron. |
| `sh scripts/check.sh one src/user/user.controller.spec.ts` | 0 | PASS; 1 archivo y 19 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C1.** Evidencia: `src/user/user.service.ts:271-278`; `updateMe` escribe `passwordHash` y registra auditoría, pero no revoca los refresh tokens. Impacto: sesiones existentes pueden seguir utilizándose después de que el usuario cambie su contraseña, en contradicción con la invalidación aplicada a cambios de contraseña admin. **Siguiente acción: el Constructor** debe revocar los refresh tokens del usuario dentro de la misma transacción cuando `newHash` esté presente y añadir una aserción que lo compruebe.
- **Bloqueante, C2.** Evidencia: `test/user.e2e-spec.ts:81-110`; el test concurrente no establece una coordinación/barreira que asegure que ambas solicitudes de cada ronda estén en vuelo antes de que la primera pueda completar. Impacto: la prueba no demuestra de forma fiable la aceptación de dos degradaciones mutuas concurrentes contra PostgreSQL. **Siguiente acción: el Constructor** debe hacer determinista esa concurrencia en el e2e y conservar aserciones de una respuesta 200, una 409 y exactamente un admin activo.

### Observaciones no bloqueantes

- `src/user/user.service.ts:251-252` cambia la contraseña propia, pero no actualiza `updatedAt`? El flujo sí llama `tx.update` con `new Date()`, así que el timestamp se actualiza. Sin observación adicional.

### Límites y gates pendientes

- No se ejecutaron comandos en esta revisión. Las salidas de suites son las adjuntas por el runner; no se presentan como ejecución de QA.
- Gate propuesto: `V01-VERIFY` para confirmar en una prueba que el cambio de contraseña propia revoca refresh tokens y para verificar el e2e concurrente corregido contra PostgreSQL.

C1: FAIL  
C2: FAIL

```json
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"FAIL","responsable":"constructor","evidencia":"src/user/user.service.ts:271-278 — updateMe actualiza el hash y audita, pero no revoca refresh tokens al cambiar la contraseña propia.","accion":"Revocar los refresh tokens del usuario dentro de la misma transacción cuando newHash esté presente y añadir una aserción que lo compruebe."},{"id":"C2","resultado":"FAIL","responsable":"constructor","evidencia":"test/user.e2e-spec.ts:81-110 — el e2e no coordina ambas solicitudes para asegurar que cada pareja de degradaciones mutuas esté concurrentemente en vuelo.","accion":"Hacer determinista la concurrencia en el e2e y comprobar una respuesta 200, una 409 y exactamente un admin activo."}],"hallazgos":[{"id":"H1","criterio":"C1","bloqueante":true,"responsable":"constructor","detalle":"El cambio de contraseña propia no revoca los refresh tokens; src/user/user.service.ts:271-278. Revocarlos en la transacción y cubrirlo con una aserción."},{"id":"H2","criterio":"C2","bloqueante":true,"responsable":"constructor","detalle":"El e2e no asegura que las solicitudes mutuas estén en vuelo simultáneamente; test/user.e2e-spec.ts:81-110. Coordinar la concurrencia y mantener las aserciones de respuesta y estado final."}]}
```
