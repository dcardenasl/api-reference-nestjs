# Informe de QA de tarea

## Veredicto: FAIL

**Tarea:** NX-3  
**Revisión:** 1  
**Baseline revisado:** `b64e3361b8dd16249564422df39a018be448d9e3..fa71c1a8c951a1524b712241cfbd18f819d1bee4`  
**Alcance:** Autenticación, rotación y revocación de refresh tokens, y creación inicial del administrador.

### Contexto recibido

- Plan y aceptación: [plan v0.1](docs/plan/2026-12-22-v0.1-implementacion.md); criterios C1–C3 del paquete.
- Diff y baseline: diff recibido para `fa71c1a8c951a1524b712241cfbd18f819d1bee4`, desde el baseline indicado arriba. El paquete identifica NX-3 como alcance.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Login devuelve ambos tokens; credenciales incorrectas, desconocidas o inactivas producen el mismo 401; 401 incluye `WWW-Authenticate: Bearer`; solo health, login y refresh son públicos; logout requiere token. | `src/auth/auth.controller.spec.ts`, `login returns both tokens`: `expect(response.body).toEqual(pair)`; `a failed login is a 401 problem with WWW-Authenticate: Bearer`: comprueba status 401 y header; `every other route needs a token, including logout`: comprueba 401 en logout y ruta probe; `health is public` y `refresh is public and returns a new pair`. Sin embargo, el caso de credenciales de `src/auth/auth.service.spec.ts`, `login rejects %s with the same 401`, solo compara excepciones, y C1 no tiene una prueba que demuestre igualdad de la respuesta HTTP para credenciales desconocidas, incorrectas e inactivas. `src/auth/auth.service.ts:41` contiene la lógica común, pero no sustituye la comprobación de respuesta HTTP prometida por C1. | FAIL | sí |
| C2 | Refresh bloquea la fila del token y lo rota; la reutilización revoca la familia y queda confirmada; solo se almacena SHA-256; las contraseñas usan argon2id. | `src/auth/auth.service.spec.ts`, `refresh locks the token row and rotates it inside one transaction`: comprueba el hash pasado a `locked`, el token nuevo y la revocación del anterior; `reusing a rotated token is 401, revokes the whole family and the revocation is committed`: comprueba incremento de commits y revocación familiar; `login issues a JWT ... stores only the SHA-256 ...`: compara el hash almacenado con `sha256Hex` y verifica que no contiene el token; `hashes passwords with argon2id`: comprueba el prefijo `$argon2id$`. El diff implementa el bloqueo SQL `FOR UPDATE` en `src/auth/auth.repository.ts:48` y el hash SHA-256 en `src/auth/auth.service.ts:15`. | PASS | no |
| C3 | Sin usuarios, la app crea el admin con `ADMIN_EMAIL` y `ADMIN_PASSWORD`; un `JWT_SECRET` menor de 32 caracteres detiene el inicio. | `src/auth/bootstrap.spec.ts`, `creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD when there are no users`: comprueba usuario, email, rol y hash argon2id verificable; `under 32 characters is rejected by the settings`: comprueba longitudes de 6 y 31 rechazadas y 32 aceptada; `stops the startup of the application module`: espera que compile falle con secreto corto. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; el perfil completo aparece cubierto por el runner. |
| `sh scripts/check.sh one src/auth/auth.controller.spec.ts` | 0 | PASS; 1 archivo y 9 pruebas pasaron. |
| `sh scripts/check.sh one src/auth/auth.service.spec.ts` | 0 | PASS; 1 archivo y 11 pruebas pasaron. |
| `sh scripts/check.sh one src/auth/bootstrap.spec.ts` | 0 | PASS; 1 archivo y 6 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C1.** Evidencia: `src/auth/auth.service.spec.ts`, prueba `login rejects %s with the same 401`, comprueba igualdad de excepciones, pero no compara las respuestas HTTP de credenciales desconocidas, incorrectas e inactivas. La prueba de controller solo cubre un login fallido. Impacto: la aceptación exige que esos tres casos den la misma respuesta 401 y la evidencia recibida no lo comprueba en el límite HTTP. **Siguiente acción: el Constructor** debe añadir cobertura HTTP para los tres casos y verificar que status, headers y cuerpo son iguales.

### Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos, pruebas ni `git`; los códigos y resultados de Suites son los adjuntos por el runner.
- Gate propuesto: `V01-VERIFY` para verificar la equivalencia de respuestas HTTP entre credenciales incorrectas, desconocidas e inactivas.

C1: FAIL  
C2: PASS  
C3: PASS

```dcl.qa/1
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"FAIL","responsable":"constructor","evidencia":"src/auth/auth.service.spec.ts, prueba `login rejects %s with the same 401`, solo compara excepciones; no hay prueba HTTP que compare incorrectas, desconocidas e inactivas. La prueba de controller `a failed login is a 401 problem with WWW-Authenticate: Bearer` cubre un único caso.","accion":"Añadir cobertura HTTP para los tres tipos de credencial y comprobar que sus respuestas 401 son iguales."},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/auth/auth.service.spec.ts: las pruebas `refresh locks the token row and rotates it inside one transaction`, `reusing a rotated token is 401, revokes the whole family and the revocation is committed`, `login issues a JWT with sub, role and exp, and stores only the SHA-256 of the refresh token` y `hashes passwords with argon2id` comprueban las propiedades indicadas.","accion":"ninguno"},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/auth/bootstrap.spec.ts: `creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD when there are no users`, `under 32 characters is rejected by the settings` y `stops the startup of the application module` comprueban el bootstrap y el rechazo de secreto corto.","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C1","bloqueante":true,"responsable":"constructor","detalle":"La aceptación requiere comprobar que credenciales incorrectas, desconocidas e inactivas producen la misma respuesta HTTP 401. La cobertura recibida solo compara excepciones para esos casos y prueba una respuesta HTTP fallida."}]}
```
