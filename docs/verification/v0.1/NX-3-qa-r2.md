# Informe de QA de tarea

## Veredicto: PASS

**Tarea:** NX-3  
**Revisión:** 2  
**Baseline revisado:** `e75778d22634be922a386286f0996862f7f4b70f`  
**Alcance:** Autenticación, rotación y revocación de refresh tokens y creación inicial del administrador.

### Contexto recibido

- Plan y aceptación: NX-3, plan [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md).
- Diff y baseline: diff de NX-3 entregado por el runner; SHA revisado `e75778d22634be922a386286f0996862f7f4b70f`.
- Contexto adicional del entorno QA: revisión correctiva de la ronda 1. El hallazgo previo H1 pedía comparar por HTTP los 401 de credenciales desconocidas, incorrectas e inactivas. El diff añade esa comparación en `src/auth/auth.controller.spec.ts`; C2 y C3 permanecen PASS según el informe previo y no se reabren.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Login devuelve ambos tokens; credenciales incorrectas, desconocidas e inactivas dan el mismo 401; 401 incluye `WWW-Authenticate: Bearer`; solo health, login y refresh son públicos; logout requiere token. | `src/auth/auth.controller.spec.ts`, prueba `login returns both tokens`: `expect(response.body).toEqual(pair)`. `unknown, wrong-password and inactive logins give an identical 401 response`: comprueba status 401 y `WWW-Authenticate` para cada caso, y compara `content-type`, cuerpo y texto entre respuestas. `a failed login is a 401 problem with WWW-Authenticate: Bearer`: comprueba status, header y cuerpo problem 401. `health is public`, `refresh is public and returns a new pair` y `every other route needs a token, including logout`: comprueban rutas públicas y protección de logout. Salida adjunta: `sh scripts/check.sh one src/auth/auth.controller.spec.ts`, código 0, 10 pruebas pasaron. | PASS | no |
| C2 | Refresh bloquea la fila y rota el token; la reutilización revoca la familia y confirma la revocación; solo se almacena SHA-256; las contraseñas usan argon2id. | `src/auth/auth.service.spec.ts`, `refresh locks the token row and rotates it inside one transaction`: aserciones sobre hash bloqueado, token nuevo, revocación del anterior y familia compartida. `reusing a rotated token is 401, revokes the whole family and the revocation is committed`: comprueba incremento de commits, cero rollback y revocación de todos los tokens. `login issues a JWT with sub, role and exp, and stores only the SHA-256 of the refresh token` y `hashes passwords with argon2id`: aserciones del hash almacenado y prefijo argon2id. Salida adjunta: `sh scripts/check.sh one src/auth/auth.service.spec.ts`, código 0, 11 pruebas pasaron. | PASS | no |
| C3 | Sin usuarios, la app crea el admin desde `ADMIN_EMAIL` y `ADMIN_PASSWORD`; `JWT_SECRET` menor de 32 caracteres detiene el inicio. | `src/auth/bootstrap.spec.ts`, `creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD when there are no users`: comprueba email normalizado, rol, hash argon2id y verificación con la contraseña configurada. `under 32 characters is rejected by the settings` y `stops the startup of the application module`: comprueban rechazo de secreto corto y fallo al compilar el módulo. Salida adjunta: `sh scripts/check.sh one src/auth/bootstrap.spec.ts`, código 0, 6 pruebas pasaron. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; cubierto por el perfil completo, admitido antes de QA. |
| `sh scripts/check.sh one src/auth/auth.controller.spec.ts` | 0 | PASS; 1 archivo y 10 pruebas pasaron. |
| `sh scripts/check.sh one src/auth/auth.service.spec.ts` | 0 | PASS; 1 archivo y 11 pruebas pasaron. |
| `sh scripts/check.sh one src/auth/bootstrap.spec.ts` | 0 | PASS; 1 archivo y 6 pruebas pasaron. |

### Hallazgos

- Ninguno. El hallazgo previo H1 queda resuelto: la prueba HTTP añadida compara las respuestas 401 para los tres tipos de credencial indicados.

### Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos, pruebas ni `git`; los códigos y resultados de suites son los adjuntos por el runner.
- No se proponen gates pendientes: los tres criterios de aceptación tienen evidencia directa en las pruebas y salidas adjuntas.

C1: PASS  
C2: PASS  
C3: PASS

```dcl.qa/1
{"dcl":"qa/1","veredicto":"PASS","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/auth/auth.controller.spec.ts, pruebas `login returns both tokens`, `unknown, wrong-password and inactive logins give an identical 401 response`, `a failed login is a 401 problem with WWW-Authenticate: Bearer`, `health is public`, `refresh is public and returns a new pair` y `every other route needs a token, including logout`: las aserciones comprueban tokens, igualdad HTTP de los tres fallos, header Bearer, rutas públicas y protección de logout. Salida adjunta: sh scripts/check.sh one src/auth/auth.controller.spec.ts, código 0, 10 pruebas pasaron.","accion":"ninguno"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/auth/auth.service.spec.ts, pruebas `refresh locks the token row and rotates it inside one transaction`, `reusing a rotated token is 401, revokes the whole family and the revocation is committed`, `login issues a JWT with sub, role and exp, and stores only the SHA-256 of the refresh token` y `hashes passwords with argon2id`: las aserciones comprueban bloqueo, rotación, revocación confirmada, SHA-256 y argon2id. Salida adjunta: sh scripts/check.sh one src/auth/auth.service.spec.ts, código 0, 11 pruebas pasaron.","accion":"ninguno"},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/auth/bootstrap.spec.ts, pruebas `creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD when there are no users`, `under 32 characters is rejected by the settings` y `stops the startup of the application module`: las aserciones comprueban creación del admin y rechazo de JWT_SECRET corto. Salida adjunta: sh scripts/check.sh one src/auth/bootstrap.spec.ts, código 0, 6 pruebas pasaron.","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C1","bloqueante":false,"responsable":"ninguno","detalle":"resuelto: la prueba HTTP `unknown, wrong-password and inactive logins give an identical 401 response` compara status, WWW-Authenticate, content-type, cuerpo y texto para los tres casos.","estado":"resuelto"}]}
```
