# Informe de QA de tarea

## Veredicto: FAIL

**Tarea:** NX-7  
**Revisión:** 1  
**Baseline revisado:** `b6626ae6a8486081c0c9726084582af8a541b1b6..3afbd46d26fe1325e90b7e38c9cc28ccbc66f433`  
**Alcance:** Exportación asíncrona: creación y visibilidad de jobs, procesamiento y recuperación, y formato CSV.

### Contexto recibido

- Plan y aceptación: NX-7, [plan v0.1](docs/plan/2026-12-22-v0.1-implementacion.md); criterios C1–C3 según la matriz del runner.
- Diff y baseline: cambios de `src/` incluidos en el paquete; SHA revisado `3afbd46d26fe1325e90b7e38c9cc28ccbc66f433`, baseline `b6626ae6a8486081c0c9726084582af8a541b1b6`.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | POST `products/exports` responde 202 con Location; un job solo es visible para su propietario o un admin; el resultado responde 409 hasta que el job tenga éxito. | `src/export/export.controller.spec.ts`, prueba `createProductExport: 202 with the pending job and Location`: aserciones `expect(response.status).toBe(202)` y `expect(response.headers['location'])...`. Pruebas `getJob and getJobResult: another user gets 404, as for an unknown job` y `getJobResult: 409 until succeeded`: aserciones de 404 para otro usuario y 409 para estados `pending`, `running` y `failed`. El servicio aplica la visibilidad en `src/export/export.service.ts:48-53`. | PASS | no |
| C2 | Worker programado reclama jobs con SKIP LOCKED, pagina productos por `(created_at, id)` sin offset, falla jobs running obsoletos y procesa jobs pending que quedaron antes de un reinicio. | `src/export/export.worker.spec.ts`, pruebas `claims with FOR UPDATE SKIP LOCKED`, `pages products by (created_at, id) and has no OFFSET`, `fails stale running jobs before claiming, using the stale threshold` y `finishes every job left pending, one after another, and stops when none is left`; las aserciones inspeccionan SQL, orden de llamadas y jobs finalizados. Defecto visible: `src/export/export.repository.ts:137-139` construye la siguiente página con `created_at` e `id` del último producto, pero `cursor_at` se obtiene como texto sin precisión explícita en `src/export/export.repository.ts:106`. La prueba usa timestamps con precisión de segundos (`src/export/export.worker.spec.ts:39-40`) y no comprueba productos cuyos `created_at` difieran solo en microsegundos; la conversión de la fila a `Date` en `src/export/export.repository.ts:142-151` también descarta esa precisión al generar el CSV. | FAIL | sí |
| C3 | CSV sigue RFC 4180 y A.6, anteponiendo una comilla simple a texto que empieza con `=`, `+`, `-`, `@`, tab o CR. | `src/export/csv.spec.ts`, prueba `quotes fields with quotes, commas and line breaks, doubling the quotes`: aserciones de comas, comillas y saltos de línea; pruebas `prefixes a single quote to %j`, `prefixes a value starting with CR and then quotes it for the line break` y `prefixes before quoting when the value also needs quotes`: aserciones de prefijo y quoting. `csvRows` termina cada fila con CRLF en `src/export/csv.ts:42-60`. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; perfil completo de integración, según la salida del runner. |
| `sh scripts/check.sh one src/export/export.controller.spec.ts` | 0 | PASS; 1 archivo y 7 pruebas pasaron. |
| `sh scripts/check.sh one src/export/export.worker.spec.ts` | 0 | PASS; 1 archivo y 8 pruebas pasaron. |
| `sh scripts/check.sh one src/export/csv.spec.ts` | 0 | PASS; 1 archivo y 11 pruebas pasaron. |

### Hallazgos

- **Bloqueante — C2.** Evidencia: `src/export/export.repository.ts:106`, `src/export/export.repository.ts:137-139` y `src/export/export.repository.ts:142-151`. La paginación puede omitir productos cuando varios tienen `created_at` distintos dentro de la misma precisión de milisegundos: el cursor se toma de texto de base de datos, pero el CSV convierte el timestamp a `Date` y pierde precisión; además no hay una prueba que cubra esa condición. El Constructor debe conservar y usar la precisión completa de la clave `(created_at, id)` para avanzar páginas y agregar una prueba con timestamps de microsegundos distintos. **Siguiente acción: el Constructor corrige C2.**

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No se ejecutaron comandos en esta revisión. Se registran las salidas adjuntas por el runner; no se atribuyen a esta revisión.
- Gate propuesto: `Vxx-VERIFY` para confirmar paginación sin omisiones cuando `created_at` difiere en microsegundos, una vez corregido C2.

C1: PASS  
C2: FAIL  
C3: PASS

```json
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/export/export.controller.spec.ts:72-79, 122-154; pruebas de creación 202/Location, acceso por propietario/admin y 409 hasta succeeded; el runner adjunta la suite con código 0 y 7 pruebas pasadas.","accion":"ninguno"},{"id":"C2","resultado":"FAIL","responsable":"constructor","evidencia":"src/export/export.repository.ts:106,137-151: el cursor conserva texto de base de datos, pero la salida de producto convierte created_at a Date y pierde precisión de microsegundos; las pruebas worker usan timestamps con precisión de segundos (src/export/export.worker.spec.ts:39-40).","accion":"Conservar y usar la precisión completa de (created_at, id) para paginar y añadir una prueba con timestamps que difieran en microsegundos."},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/export/csv.spec.ts:39-60 comprueba quoting RFC 4180 y prefijo de fórmula para =, +, -, @, tab y CR; el runner adjunta la suite con código 0 y 11 pruebas pasadas.","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C2","bloqueante":true,"responsable":"constructor","detalle":"src/export/export.repository.ts:106,137-151: la precisión temporal usada al avanzar páginas no se conserva de extremo a extremo y la prueba no cubre diferencias de microsegundos; corregir la clave de paginación y añadir cobertura."}]}
```
