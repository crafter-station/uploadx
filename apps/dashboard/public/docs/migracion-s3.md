# UploadX: migración de MinIO a AWS S3

Plan para quienes usan UploadX en modo hosted (con `UPLOADX_TOKEN`). Última actualización: 4 de diciembre de 2026.

## Resumen

Los archivos de UploadX pasan del MinIO de nuestra VPS a AWS S3, **app por app**. Tu app sigue en MinIO, sin ningún cambio, hasta que actualices el SDK a `@uploadx-sdk/core` 0.4.0. Recién entonces la movemos nosotros.

Lo único que te toca es actualizar el paquete y volver a desplegar. No cambian las variables de entorno, ni el token, ni las URLs que ya sirve tu app.

Por qué lo hacemos:

- **Seguridad.** Hasta la versión 0.3, el SDK recibía del dashboard las credenciales de administración del almacenamiento. La 0.4.0 ya no las recibe: pide al dashboard URLs firmadas solo para tu app.
- **Descargas por CDN.** En S3 los archivos se sirven por CloudFront con URLs firmadas que expiran. Así cargan más rápido lejos del servidor y el bucket sigue privado.
- **Costo y respaldo.** Los archivos borrados se pueden recuperar durante 7 días, y hay límites de gasto que cortan el abuso.

Las apps nuevas nacen directamente en S3 y necesitan la 0.4.0 desde el primer día.

## Fases

Cada app avanza sola por cuatro estados. Ninguna espera a las demás.

```
En MinIO --actualizas el SDK--> Lista para mover --start--> Migrando --verify + 24 h--> En S3
   ^                                                           |
   +------------------------ rollback -------------------------+

Apps nuevas --------------------------------------------------------------------------> En S3
```

El paso de *Migrando* a *En S3* es el único que borra datos de MinIO, y solo ocurre si la verificación pasa.

El orden general:

1. **Preparación (equipo UploadX).** Publicamos `@uploadx-sdk/core` 0.4.0 y `@uploadx-sdk/react` 0.2.2, desplegamos el dashboard nuevo y conectamos S3. Desde ahí, las apps nuevas nacen en S3. *Hecho el 4 de diciembre de 2026.*
2. **Actualización (cada cliente).** Cada equipo actualiza el SDK cuando pueda. Las fechas se acuerdan con cada uno.
3. **Movimiento (equipo UploadX).** Cuando una app pasa la comprobación, la movemos y la cerramos 24 horas después.
4. **Cierre de MinIO.** Cuando la última app está en S3, se cambian las credenciales de MinIO y se apaga.

Las apps que no usan el SDK (solo el CLI o el dashboard) no necesitan actualizar nada y se pueden mover desde el paso 1.

## Qué tiene que hacer cada cliente

Actualizar dos paquetes y volver a desplegar **todas** las instancias que usan el token. Toma unos minutos y es compatible hacia atrás: tu app sigue en MinIO hasta que la movamos.

- [ ] Actualizar los paquetes: `npm install @uploadx-sdk/core@^0.4.0 @uploadx-sdk/react@^0.2.2` (o el equivalente con bun o pnpm). Si no usas los componentes de React, solo el primero.
- [ ] Revisar que el runtime sea Node 18 o superior: el SDK usa `fetch` y `AbortSignal.timeout`.
- [ ] Desplegar en **todos** los entornos que comparten el token: producción, staging, workers, crons y previews. Una instancia vieja que siga viva retrasa la migración.
- [ ] Si tu app tiene Content-Security-Policy, permitir `https://*.cloudfront.net` en `img-src` y `media-src` (descargas) y `https://*.s3.amazonaws.com` en `connect-src` (subidas desde el navegador).
- [ ] Si usas `next/image` con las URLs que devuelve el SDK (no con tu ruta `/api/uploadx/f/...`), agregar `*.cloudfront.net` a `images.remotePatterns`.
- [ ] Probar una subida y una descarga en producción, y avisar al equipo de UploadX que ya actualizaste.

Qué **no** cambia:

- `UPLOADX_TOKEN` y `UPLOADX_URL` quedan igual.
- La API del SDK es la misma: `createRouteHandler`, `createNextFileServeHandler`, `UploadxAPI.create()`, `useUploadX`, `UploadButton` y `UploadDropzone`.
- Las URLs que sirve tu ruta de archivos (`/api/uploadx/f/<key>`) siguen siendo permanentes y devuelven los mismos headers.
- Las URLs `url` y `fileUrl` que devuelve una subida siguen expirando en una hora, como hoy. Guarda el `key`, no la URL.

Si usas el SDK en **modo directo** (con tus propias variables `MINIO_*` y sin token) o te autohospedas UploadX, no te afecta: no hay nada que migrar, y MinIO sigue siendo compatible.

## Cómo comprobamos y movemos cada app

No se borra ningún dato de MinIO sin que S3 tenga una copia verificada de cada archivo. La herramienta `scripts/storage-migration.mjs` del repositorio aplica estas reglas; nadie las evalúa a ojo.

**Lista para mover** (`check`). Se tienen que cumplir las tres:

1. El dashboard recibió al menos una petición del SDK 0.4.0 con el token de la app.
2. Ningún SDK viejo pidió credenciales durante los últimos **7 días**. Cada pedido queda registrado, así que una instancia olvidada reinicia la cuenta.
3. El cliente confirmó que desplegó la 0.4.0 en todos sus entornos.

**Copia anticipada** (`sync`). Mucho antes del movimiento, ya mantenemos en S3 una copia de los archivos de cada app, al día con MinIO. Tu app sigue usando MinIO y nada cambia para ti; los datos simplemente existen en los dos lados hasta que no quede ningún SDK viejo.

**Movimiento** (`start`). Copiamos lo que haya cambiado desde la última copia y pasamos la app a estado *migrando*. Desde ese momento los archivos nuevos van a S3, y las lecturas buscan primero en S3 y después en MinIO. Tu app no ve ningún archivo faltante ni tiene tiempo de corte.

**Verificación** (`verify`). Se repite la copia de lo nuevo y se comprueba que:

- cada objeto de MinIO esté en S3 con el mismo tamaño;
- cada archivo registrado en el dashboard esté en S3;
- nadie haya escrito en MinIO después del `start` (sería señal de una instancia con el SDK viejo);
- ningún SDK viejo haya llamado después del `start`.

Si algo falla, la app sigue migrando y no se borra nada.

**Cierre** (`finalize`). Como mínimo **24 horas** después del `start`, se vuelve a verificar. Si pasa, la app queda en S3 y recién entonces se borra su bucket de MinIO. Te avisamos cuando termina.

Los archivos que ya faltaban antes de la migración (registrados en el dashboard pero inexistentes en MinIO) se reportan aparte y no bloquean el cierre.

## Qué puede fallar y cómo se resuelve

Casi todo lo que puede salir mal viene de una instancia con el SDK viejo que sigue viva. Los controles de arriba la detectan antes de borrar nada.

| Síntoma | Causa | Qué hacer |
| --- | --- | --- |
| `Failed to validate UPLOADX_TOKEN: 410` en los logs de tu app | Una instancia con SDK menor a 0.4.0, en una app que ya está migrando o en S3 | Actualizar y redesplegar esa instancia. Mientras tanto, esa instancia no sube ni sirve archivos. |
| La migración no avanza: «old SDK still calling» | Algún entorno sigue con el SDK viejo (staging, un worker, un preview) | Revisar todos los despliegues que usan el token. La cuenta de 7 días se reinicia con cada pedido viejo. |
| Las imágenes no cargan tras el cierre, con error de CSP en el navegador | La Content-Security-Policy no permite `*.cloudfront.net` | Agregar el dominio a `img-src` y `media-src`. |
| Las subidas desde el navegador fallan con error de CORS o CSP | `connect-src` no permite `*.s3.amazonaws.com` | Agregar el dominio a `connect-src`. |
| Un archivo aparece en el dashboard pero da 404 | Ya faltaba en MinIO antes de migrar | Lo listamos en la verificación; se vuelve a subir o se borra el registro. |

**Rollback.** Mientras la app está migrando, la devolvemos a MinIO en minutos (`rollback`): se copian de vuelta los archivos que subió a S3 y todo queda como antes. Después del cierre, el rollback es manual, pero los archivos siguen en S3 y se pueden recuperar los borrados de los últimos 7 días.
