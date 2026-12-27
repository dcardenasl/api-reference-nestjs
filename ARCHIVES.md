# api-reference-nestjs: Archivo de entregas

Registro de lo completado, con su evidencia. Se escribe una vez por versión publicada.
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md#2-archivesmd-lo-completado-con-su-evidencia).

## Índice

- [v0.2: contrato e imagen de producción (NX-22 a NX-24; publicada como v0.2.0)](#v02-contrato-e-imagen-de-producción-nx-22-a-nx-24-publicada-como-v020)
- [v0.1: referencia NestJS (NX-1 a NX-21; publicada como v0.1.0)](#v01-referencia-nestjs-nx-1-a-nx-21-publicada-como-v010)

### v0.2: contrato e imagen de producción (NX-22 a NX-24; publicada como v0.2.0)

Plan: `api-reference-spec`, `docs/plan/2026-12-27-v0.2-implementacion.md` · Verificación: [v0.2](docs/verification/v0.2.md) · Tareas integradas: [docs/tareas/v0.2.md](docs/tareas/v0.2.md)

Gates abiertos: ninguno.

- [x] **NX-22: Reglas nuevas del contrato.** → `fix: follow the v0.2 contract rules [NX-22]`
- [x] **NX-23: Imagen de producción.** → `build: add the production image [NX-23]`
- [x] **NX-24: Tamaño del pool por DB_POOL_SIZE.** → `feat: set the database pool size with DB_POOL_SIZE [NX-24]`

### v0.1: referencia NestJS (NX-1 a NX-21; publicada como v0.1.0)

Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md) · ADR: `docs/adr/` (0001 a 0004) · Verificación: [v0.1](docs/verification/v0.1.md) · Tareas integradas: [docs/tareas/v0.1.md](docs/tareas/v0.1.md) · Cierre sin QA de ciclo: [docs/tareas/cierres-verificados.md](docs/tareas/cierres-verificados.md) · Release: pendiente (tag `v0.1.0` sobre `main`, tras el merge del PR de `dev`).

Gates abiertos: ninguno. Los gates `V01-VERIFY-1` y `V01-VERIFY-2` se cerraron con evidencia escrita en la verificación.

Tareas integradas, con su commit de cierre:

- [x] **NX-1: Esquema, configuración y salud.** Commits de la versión en `dev`; ver `docs/tareas/v0.1.md`.
- [x] **NX-2: Errores, validación estricta y listados.**
- [x] **NX-3: Autenticación y admin inicial.**
- [x] **NX-4: Auditoría.**
- [x] **NX-5: Usuarios, perfil y último admin.**
- [x] **NX-6: Categorías y productos.** Integrada sin PASS de QA de tarea por decisión de David: el FAIL era falso (el paquete de QA mostraba el diff escapado en JSON). Pruebas en verde: `sh scripts/check.sh one src/category/category.spec.ts` y `sh scripts/check.sh one src/product/product.spec.ts`. Ver [docs/tareas/cierres-verificados.md](docs/tareas/cierres-verificados.md). Commit: `d58ecb6`.
- [x] **NX-7: Exportación asíncrona.**
- [x] **NX-8: Conformidad y entorno local.** David autorizó corregir en la rama el script de conformidad (faltaba la URL base) y su prueba.
- [x] **NX-9: Documentos públicos.**
- [x] **NX-10: Carácter nulo y README.** U+0000 responde 422 `invalid_format`, nunca 500.
- [x] **NX-20: Recorte de nombres en categorías y productos.** Carril S. Nombres recortados antes de validar y guardar; un nombre en blanco responde 422 y un duplicado con espacios, 409.
- [x] **NX-21: CI de publicación y enlaces públicos.** Carril S. Commit: `ci: add quality and release workflows [NX-21]`.

Hallazgos no bloqueantes de la verificación: `category_id` no UUID en el cuerpo responde `invalid_format` (decisión de contrato pendiente); un cuerpo de 300 KB responde 413, que el Anexo A no enumera; `q` repetido se ignora; `MaxLength` cuenta unidades UTF-16. Detalle en [docs/verification/v0.1.md](docs/verification/v0.1.md).
