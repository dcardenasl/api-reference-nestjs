## Veredicto: PASS

**Tarea:** NX-7  
**Revisión:** 2  
**Baseline revisado:** `b6626ae6a8486081c0c9726084582af8a541b1b6..6d9d2e11ecf47e5d21cc694acf471d26e73da1d7`  
**Alcance:** Exportación asíncrona: creación y visibilidad de jobs, procesamiento y recuperación, y formato CSV.

### Contexto recibido

- Plan y aceptación: `docs/plan/2026-12-22-v0.1-implementacion.md`; criterios C1–C3 del paquete DCL.
- Diff y baseline: diff entregado para NX-7, del baseline inicial `b6626ae6a8486081c0c9726084582af8a541b1b6` al SHA revisado `6d9d2e11ecf47e5d21cc694acf471d26e73da1d7`.
- Contexto adicional del entorno QA: revisión previa r1 registró C1 y C3 como PASS y C2 como FAIL. La corrección de C2 conserva y propaga el cursor con precisión de microsegundos y añade cobertura específica. Los criterios C1 y C3 no tienen cambios visibles en sus archivos o conducta en el diff recibido; se conserva su PASS previo.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | POST `products/exports` responde 202 con Location; un job solo es visible para su propietario o un admin; el resultado responde 409 hasta que el job tenga éxito. | `src/export/export.controller.spec.ts:72-79` (`createProductExport: 202 with the pending job and Location`) comprueba status 202 y Location; `src/export/export.controller.spec.ts:122-154` comprueba acceso por propietario/admin y 404 para otro usuario; `src/export/export.controller.spec.ts:157-166` comprueba 409 para pending, running y failed. La salida adjunta de `sh scripts/check.sh one src/export/export.controller.spec.ts` indica código 0 y 7 pruebas pasadas. Criterio PASS previo conservado: `docs/verification/v0.1/NX-7-qa.md`, C1. | PASS | no |
| C2 | Un worker programado reclama jobs con SKIP LOCKED, pagina productos por `(created_at, id)` sin offset, falla jobs running obsoletos y procesa jobs pending que quedaron antes de un reinicio. | `src/export/export.worker.spec.ts:147-157` comprueba `FOR UPDATE SKIP LOCKED` y pending; `src/export/export.worker.spec.ts:160-171` comprueba orden por `(created_at, id)` y ausencia de OFFSET. `src/export/export.worker.spec.ts:185-219` comprueba que el cursor conserva los microsegundos y vuelve a enviarse sin convertirlo a `Date`; `src/export/export.repository.ts:106-139` obtiene y devuelve `cursor_at` con seis dígitos fraccionarios. `src/export/export.worker.spec.ts:47-60` comprueba que se fallan jobs obsoletos antes de reclamar; `src/export/export.worker.spec.ts:62-78` comprueba que se procesan jobs pendientes durante el arranque. La salida adjunta de `sh scripts/check.sh one src/export/export.worker.spec.ts` indica código 0 y 9 pruebas pasadas. | PASS | no |
| C3 | CSV sigue RFC 4180 y A.6, anteponiendo una comilla simple a texto que empieza con `=`, `+`, `-`, `@`, tab o CR. | `src/export/csv.spec.ts:39-46` comprueba quoting de comillas, comas y saltos de línea; `src/export/csv.spec.ts:48-54` comprueba prefijo para `=`, `+`, `-`, `@` y tab; `src/export/csv.spec.ts:56-59` comprueba CR y quoting. La salida adjunta de `sh scripts/check.sh one src/export/csv.spec.ts` indica código 0 y 11 pruebas pasadas. Criterio PASS previo conservado: `docs/verification/v0.1/NX-7-qa.md`, C3. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; el runner indica que el perfil completo cubrió la aceptación. |
| `sh scripts/check.sh one src/export/export.controller.spec.ts` | 0 | PASS; 1 archivo y 7 pruebas pasadas. |
| `sh scripts/check.sh one src/export/export.worker.spec.ts` | 0 | PASS; 1 archivo y 9 pruebas pasadas. |
| `sh scripts/check.sh one src/export/csv.spec.ts` | 0 | PASS; 1 archivo y 11 pruebas pasadas. |

### Hallazgos

- Hallazgo previo H1, C2: resuelto. `src/export/export.repository.ts:106-139` conserva la clave temporal con microsegundos en `cursor_at`; `src/export/export.worker.spec.ts:185-219` comprueba que la clave se conserva y se devuelve a la consulta siguiente. Siguiente acción: ninguna.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No se ejecutaron comandos en esta revisión. Se registran las salidas adjuntas del runner, sin atribuirlas a esta revisión.
- No quedan puntos de aceptación sin verificar; no se propone un gate Vxx-VERIFY.

C1: PASS  
C2: PASS  
C3: PASS

```json
{"dcl":"qa/1","veredicto":"PASS","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/export/export.controller.spec.ts:72-79 comprueba 202 y Location; :122-154 comprueba propietario/admin y 404 para otro usuario; :157-166 comprueba 409 hasta succeeded. El runner adjunta código 0 y 7 pruebas pasadas. Se conserva el PASS previo de docs/verification/v0.1/NX-7-qa.md.","accion":"ninguno"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/export/export.worker.spec.ts:147-171 comprueba SKIP LOCKED, orden por (created_at, id) y ausencia de OFFSET; :185-219 comprueba cursor con microsegundos. src/export/export.repository.ts:106-139 conserva cursor_at con precisión completa. :47-78 comprueba fallo de jobs obsoletos y procesamiento al arranque. El runner adjunta código 0 y 9 pruebas pasadas.","accion":"ninguno"},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/export/csv.spec.ts:39-59 comprueba quoting RFC 4180 y prefijo para =, +, -, @, tab y CR. El runner adjunta código 0 y 11 pruebas pasadas. Se conserva el PASS previo de docs/verification/v0.1/NX-7-qa.md.","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C2","bloqueante":true,"responsable":"constructor","detalle":"Resuelto: src/export/export.repository.ts:106-139 conserva la precisión temporal de cursor_at; src/export/export.worker.spec.ts:185-219 comprueba que el cursor con microsegundos se devuelve sin pérdida." ,"estado":"resuelto"}]}
```
