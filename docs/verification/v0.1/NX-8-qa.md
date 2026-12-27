## Veredicto: FAIL

**Tarea:** NX-8  
**Revisión:** 1  
**Baseline revisado:** `1b18709a06063a6ab75003fa446274b9bae97139..43c72154a1fcd2757ab13b2fee24998bbb32fd01`  
**Alcance:** `compose.yaml`, `scripts/conformance.sh` y sus pruebas de aceptación. El paquete no proporciona cambios previos entre el baseline y la tarea para distinguir.

### Contexto recibido

- Plan y aceptación: NX-8, conformidad y entorno local; criterios C1 y C2 entregados en el paquete.
- Diff y baseline: diff entregado por el runner; SHA revisado `43c72154a1fcd2757ab13b2fee24998bbb32fd01`.
- Contexto adicional del entorno QA: paquete limpio; no se ejecutaron comandos durante esta revisión.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | `compose.yaml` inicia PostgreSQL 19 con la base de datos, el usuario y el puerto del `DATABASE_URL` predeterminado. | `src/compose.spec.ts`, prueba `runs PostgreSQL 19`: `expect(compose).toMatch(/image:\\s*postgres:19\\b/)`. Prueba `matches the database, user, password and port of the default DATABASE_URL`: obtiene la URL de `prisma.config.ts` y compara `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` y el mapeo de puerto. El diff configura `postgres:19` y esos valores. | PASS | no |
| C2 | `scripts/conformance.sh` acepta la ruta del repositorio de especificación, migra, compila, inicia la aplicación, ejecuta `conformance/run.sh` sin modificarlo, detiene la aplicación y conserva su código de salida. | `src/conformance-script.spec.ts`, prueba `takes the spec repo path and fails without it`: comprueba que falta el argumento produce fallo y menciona `SPEC_REPO_PATH`. Prueba `fails when the spec repo has no conformance/run.sh`: comprueba código 2. Prueba `migrates, builds, starts, runs the suite unchanged, stops and keeps its exit code`: verifica el orden mediante `script.indexOf`, y comprueba `code=$?`, `exit "$code"` y el `trap`. Sin embargo, la prueba no comprueba que el `trap` se ejecute después de la suite ni que un código de salida distinto de cero de la suite se conserve en ejecución; el código termina mediante `exit "$code"` mientras el `trap` realiza la limpieza, pero esta secuencia no queda demostrada por las aserciones. | FAIL | sí |

### Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; el perfil completo figura como cubierto por el runner. |
| `sh scripts/check.sh one src/compose.spec.ts` | 0 | PASS; 1 archivo y 2 pruebas pasaron. |
| `sh scripts/check.sh one src/conformance-script.spec.ts` | 0 | PASS; 1 archivo y 4 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C2.** `src/conformance-script.spec.ts:27` verifica el orden estático de los pasos y la presencia de `code=$?`, `exit "$code"` y el `trap`, pero no ejercita el script ni comprueba la limpieza y propagación del código cuando `conformance/run.sh` falla. La aserción no demuestra que el script conserve el código de salida de la suite en ejecución. **Impacto:** la aceptación de conservar el código de salida no queda probada. **Siguiente acción: el Constructor** debe agregar una prueba de ejecución con dependencias simuladas que haga fallar la suite con un código conocido y compruebe tanto ese código como la detención de la aplicación.

### Observaciones no bloqueantes

- C1 también compara la contraseña del compose con la URL predeterminada, aunque el criterio solo exige base, usuario y puerto. Esa comprobación adicional pasa según la salida adjunta.

### Límites y gates pendientes

- No se ejecutaron comandos en esta revisión. Se registraron las salidas adjuntas del runner; el perfil completo `sh scripts/check.sh` terminó con código 0.
- Gate propuesto: `V01-VERIFY` para comprobar en ejecución que una salida no cero de `conformance/run.sh` se conserva y que el proceso de la aplicación se detiene.

C1: PASS  
C2: FAIL

```json
{
  "dcl": "qa/1",
  "veredicto": "FAIL",
  "criterios": [
    {
      "id": "C1",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/compose.spec.ts:16-25; las pruebas runs PostgreSQL 19 y matches the database, user, password and port of the default DATABASE_URL comprueban la versión y la configuración que coincide con prisma.config.ts.",
      "accion": "ninguna"
    },
    {
      "id": "C2",
      "resultado": "FAIL",
      "responsable": "constructor",
      "evidencia": "src/conformance-script.spec.ts:27-37; la prueba solo comprueba orden textual y presencia de trap/código de salida, no demuestra que una ejecución preserve un código no cero de la suite y detenga la aplicación.",
      "accion": "Agregar una prueba de ejecución con dependencias simuladas que verifique la propagación de un código de salida no cero y la detención de la aplicación."
    }
  ],
  "hallazgos": [
    {
      "id": "H1",
      "criterio": "C2",
      "bloqueante": true,
      "responsable": "constructor",
      "detalle": "src/conformance-script.spec.ts:27-37 no prueba la conservación del código de salida de la suite ni la limpieza en ejecución; agregar comprobación dinámica con dependencias simuladas."
    }
  ]
}
```
