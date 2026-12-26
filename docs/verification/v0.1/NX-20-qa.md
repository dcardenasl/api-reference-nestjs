## Veredicto: PASS

**Tarea:** NX-20  
**Revisión:** 1  
**Baseline revisado:** `34a1f66f67eb8da7904f510996de5f13b034187e..ed857396b6fe82162a3f7d3e18395bad26ed5c1f`  
**Alcance:** Recorte de nombres de categorías y productos al crear y actualizar.

### Contexto recibido

- Plan y aceptación: Recortar nombres antes de validar y almacenar; validar nombres vacíos y los casos de duplicado o longitud definidos.
- Diff y baseline: diff recibido contra el baseline indicado; commit revisado `ed857396b6fe82162a3f7d3e18395bad26ed5c1f`.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Category names are trimmed before validation and storage on create and update; blank is 422 and a padded duplicate is 409. | `src/category/category.spec.ts`, “trims the name before validating and storing it; blank is 422; a padded duplicate is 409”: asserts 201 y nombre devuelto/guardado igual a `Monitors`; blank devuelve 422; duplicate devuelve 409. En “trims the name on update; blank is 422; a padded duplicate is 409”: asserts 200 y nombre devuelto/guardado igual a `Boards`; blank devuelve 422 y padded duplicate 409. `src/category/category.dto.ts` aplica `@Trimmed()` a create y update; `src/common/validation.ts` recorta el valor antes de asignarlo al DTO y validarlo. | PASS | no |
| C2 | Product names are trimmed before validation and storage on create and update; blank is 422 and padded 120 letters pass. | `src/product/product.spec.ts`, “trims the name before validating and storing it; blank is 422; padded 120 letters pass”: asserts 201 y nombre devuelto/guardado igual a `Mouse`; blank devuelve 422; nombre de 120 letras acolchado devuelve 201 y el nombre recortado; el caso de 121 letras recortadas produce `too_long`. En “trims the name on update; blank is 422; padded 120 letters pass”: asserts 200 y nombre devuelto/guardado igual a `Trimmed`; blank devuelve 422; 120 letras acolchadas devuelve 200 con el nombre recortado. `src/product/product.dto.ts` aplica `@Trimmed()` a create y update; `src/common/validation.ts` recorta el valor antes de asignarlo al DTO y validarlo. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh && sh scripts/check.sh one src/category/category.spec.ts && sh scripts/check.sh one src/product/product.spec.ts` | 0 | PASS, según el paquete del runner. |
| `sh scripts/check.sh` | 0 | PASS; perfil completo cubierto por el runner antes de QA. |
| `sh scripts/check.sh one src/category/category.spec.ts` | 0 | PASS; 1 archivo y 24 pruebas pasaron. |
| `sh scripts/check.sh one src/product/product.spec.ts` | 0 | PASS; 1 archivo y 51 pruebas pasaron. |

### Hallazgos

Ninguno.

## Observaciones no bloqueantes

Ninguna.

## Límites y gates pendientes

No ejecuté comandos en esta revisión. Las suites y sus resultados se registran como salidas adjuntas del runner, no como ejecuciones propias. No quedan puntos de aceptación sin verificar; no se propone gate.

C1: PASS  
C2: PASS

```json
{"dcl":"qa/1","veredicto":"PASS","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/category/category.spec.ts, pruebas de create y update: comprueban nombre recortado devuelto y almacenado, 422 para nombre vacío y 409 para duplicado acolchado; src/category/category.dto.ts aplica Trimmed en ambos DTO y src/common/validation.ts recorta antes de validar.","accion":"ninguna"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/product/product.spec.ts, pruebas de create y update: comprueban nombre recortado devuelto y almacenado, 422 para nombre vacío, 120 letras acolchadas aceptadas y 121 letras recortadas rechazadas; src/product/product.dto.ts aplica Trimmed en ambos DTO y src/common/validation.ts recorta antes de validar.","accion":"ninguna"}],"hallazgos":[]}
```
