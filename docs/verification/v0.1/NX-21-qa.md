## Veredicto: FAIL

**Tarea:** NX-21  
**Revisión:** 1  
**Baseline revisado:** `bd8124adcfac3a1ed75b044d1b46509220f949ae..6ca5b906f6b6f728a0bc8ca40a8cfac26f954ddd`  
**Alcance:** CI de calidad, flujo de publicación y enlaces del README incluidos en el diff recibido.

### Contexto recibido

- Plan y aceptación: NX-21, CI de publicación y enlaces públicos; criterios C1 y C2.
- Diff y baseline: diff recibido en el paquete, desde `bd8124adcfac3a1ed75b044d1b46509220f949ae` hasta el SHA revisado `6ca5b906f6b6f728a0bc8ca40a8cfac26f954ddd`.
- Contexto adicional del entorno QA: paquete limpio; no se recibió un archivo de pruebas ni una aserción con nombre y línea. No se verificó el checkout ni el origen o destino del commit.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | `quality.yml` corre en pull requests a `main` y manualmente; `release.yml` corre en tags `v*` y manualmente con entrada `tag`, y crea el GitHub Release desde el CHANGELOG. | El runner reporta `python3 .dcl/dcl.py workflow-check` con código 0 y la salida `workflow-check: el CI solo corre en PR a main y en tags`; reporta `grep -q 'tag:' .github/workflows/release.yml` con código 0. En el diff, `.github/workflows/quality.yml:3-7` define PR a `main` y `workflow_dispatch`; `.github/workflows/release.yml:3-10` define tags `v*` y entrada manual `tag`; `.github/workflows/release.yml:22-39` extrae notas de `CHANGELOG.md` y crea el release con `--notes-file notes.md`. | PASS | no |
| C2 | `quality.yml` corre el gate completo (`verify`), y los enlaces del README apuntan a `https://github.com/dcardenasl/api-reference-spec`, sin URLs relativas ni placeholder. | El runner reporta `grep -q 'check.sh verify' .github/workflows/quality.yml` con código 0; el diff muestra `.github/workflows/quality.yml:26` ejecutando `sh scripts/check.sh verify`. El diff del README muestra el enlace solicitado en `README.md:4` y enlaces absolutos al repositorio en las secciones de documentación; sin embargo, `README.md:16` contiene `cd api-reference-nestjs`, precedido por un `git clone` absoluto, y no es una URL relativa ni placeholder. Las salidas adjuntas no incluyen una prueba que compruebe todos los enlaces del README. | FAIL | sí |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh && python3 .dcl/dcl.py workflow-check && grep -q 'tag:' .github/workflows/release.yml && grep -q 'check.sh verify' .github/workflows/quality.yml` | no adjuntado | El paquete registra las comprobaciones individuales debajo; no atribuyo un código a este comando compuesto. |
| `sh scripts/check.sh` | 0 | PASS; cubierto por el perfil completo, admitido antes de QA. |
| `python3 .dcl/dcl.py workflow-check` | 0 | `workflow-check: el CI solo corre en PR a main y en tags`. |
| `grep -q tag: .github/workflows/release.yml` | 0 | Sin salida. |
| `grep -q 'check.sh verify' .github/workflows/quality.yml` | 0 | Sin salida. |
| `sh scripts/check.sh` (perfil completo, ejecutado por el runner) | 0 | El runner adjunta solo el código de salida; no adjunta un resumen adicional. |

### Hallazgos

- **Bloqueante, C2.** Evidencia: `README.md:4` y `README.md:16` junto con las demás referencias del README. El único grep adjunto comprueba la invocación del gate en `quality.yml`; no comprueba que los enlaces del README apunten al URL contractual ni que no haya enlaces relativos o placeholder. El criterio no queda demostrado por esa prueba. **Impacto:** la aceptación de los enlaces puede pasar sin comprobarlos. **Siguiente acción: el Constructor** debe añadir una comprobación que valide los enlaces del README conforme al criterio y corregir cualquier enlace que no cumpla.

## Observaciones no bloqueantes

- El diff recibido cambia los enlaces documentales del README a URLs absolutas del repositorio y cambia el comando de clonación a una URL explícita.
- No se recibió una prueba nombrada con una aserción y línea para las afirmaciones del criterio. La evidencia directa disponible es la salida de comandos del runner y las ubicaciones del diff.

## Límites y gates pendientes

- No se ejecutaron comandos en esta revisión. Las salidas de suites arriba son las adjuntas por el runner.
- No se adjuntó prueba negativa o de enlaces que demuestre la ausencia de URLs relativas o placeholder en README. Proponer gate `V01-VERIFY`: validar automáticamente los enlaces del README para C2 antes del cierre de versión.

C1: PASS  
C2: FAIL

```dcl.qa/1
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"python3 .dcl/dcl.py workflow-check, código 0 y salida `workflow-check: el CI solo corre en PR a main y en tags`; grep -q tag: .github/workflows/release.yml, código 0; el diff define los eventos, la entrada tag y la creación del release desde CHANGELOG.md.","accion":"Ninguna."},{"id":"C2","resultado":"FAIL","responsable":"constructor","evidencia":"README.md:4 y README.md:16; la prueba adjunta grep -q 'check.sh verify' .github/workflows/quality.yml solo comprueba el comando del gate y no valida los enlaces del README.","accion":"Añadir una comprobación de los enlaces del README conforme al criterio y corregir cualquier enlace que no cumpla."}],"hallazgos":[{"id":"H1","criterio":"C2","bloqueante":true,"responsable":"constructor","detalle":"La prueba adjunta no comprueba que todos los enlaces del README apunten al URL contractual ni que no haya URLs relativas o placeholder; debe añadirse esa comprobación."}]}
```
