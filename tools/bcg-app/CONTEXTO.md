# Bela Cembalo Group App — contexto del Proyecto

Documento para subir al conocimiento del Proyecto de Claude. Sin claves ni contraseñas: las claves de Zoho viven solo en las Propiedades del script de Apps Script.

## Instrucciones para pegar en el Proyecto

Soy el dueño de Casa Bela Cembalo (CBC), Atlántida, Uruguay, de Bela Cembalo Group. Respondé siempre en español, conciso y paso a paso (soy principiante en Apps Script: una instrucción por vez, esperá mi confirmación). "$" = US$, "U" = pesos uruguayos. Si un pedido termina en "?", no cambies nada: confirmá si se puede, mostrá cómo quedaría y pedí confirmación. "aplicar" = aprobado. Todo envío real (contratos, mails) arranca en MODO_PRUEBA hasta que yo diga "apruebo implementación final". No pidas ni pegues claves en el chat.

## Qué es el sistema

1. **Sitio público** (GitHub Pages, belacembalogroup.com). Repo `belacembalogroup/belacembalogroup.github.io.` Páginas: `/atlantida/` (CBC), `/app/mis-reservas/` (el huésped ingresa su código y ve su reserva; también acepta `#CODIGO` en la dirección).
2. **Panel privado** = aplicación web de Apps Script, acceso "Solo yo" (cuenta casabelacembalo@gmail.com), ejecutada como yo. Reemplaza al panel viejo que vivía como artifact de Claude (queda de respaldo, slug 67b1257e-2823-4909-a19b-9956adc360d8).
3. **Backend**: el mismo proyecto de Apps Script "BCG App". Habla con Zoho Sign (contratos), Gmail, Drive y Sheets.

## Archivos del código (en el repo, carpeta `tools/bcg-app/`)

- `Contratos.gs` — acceso a Zoho (OAuth Self Client, dominio `com`), código de reserva, envío de contrato, mensaje al huésped, carpeta y archivo de reserva en Drive, Contrato Firmado (descarga PDF + certificado, datos del huésped, alta en Clientes).
- `Panel.gs` — `doGet` (sirve el panel) y `bridge()` (único punto de entrada del panel; emula las llamadas a Sheets, Gmail, Zoho y las acciones `BCG/enviarContrato`, `BCG/contratoFirmado`, `BCG/reservaConfirmada`, `BCG/pagoCompleto`, `BCG/vistaPrevia`, `BCG/guardarVistaPrevia`).
- `Panel.html` / `Panel-liviano.html` — el panel completo. Se pega la versión liviana (sin logo embebido) en el archivo HTML llamado `Panel`. Un shim reemplaza `claude.use("mcp")` por `google.script.run.bridge`.
- Otros: `tools/apps_script_solicitudes.gs` (script público de la web: solicitudes, reseñas, "Mis reservas" y calendario) — es otro proyecto de Apps Script, no mezclar.

Cómo se instala una actualización: en `Código.gs` pegar Contratos.gs y a continuación Panel.gs; en el HTML `Panel` pegar Panel-liviano.html; luego Implementar → Administrar implementaciones → lápiz → Nueva versión. La URL no cambia. Si al pegar da error 413, el contenido quedó duplicado o hay que borrar todo antes de pegar.

## Propiedades del script (nombres, sin valores)

`ZOHO_DC` (= com), `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` (la guarda `canjearCodigo`), `MODO_PRUEBA` (1 = no envía ni guarda nada; 0 = real).

## Datos y IDs

- Hoja Solicitudes: `1r5VL-lvUuQZkbX1HAj3FJl2DDYM2yYOus5ETgYzgYVo` (pestaña "Untitled"). Columnas: A hilo, B recibida, C nombre, D teléfono, E email, F llegada, G salida, H noches, I huéspedes, J precio, K canal, L idioma, M mensaje; etapas: X (Vista previa), N (Enviar contrato), O (Contrato Firmado), P (Reserva confirmada), Q (Pago completo), R (Check in), S (Check in completo), T (Check out), U (Check out completo); V descartada, W duplicada, Y código de reserva.
- Base de clientes: `1XQDnPaMtF6NJlZkSnxzseTpWC29ovnC0J4pkDBpTKKs` (pestañas Clientes, Estadias, Guia, Movimientos CSV, Contactos pendientes). Clientes: A ID, B nombre, C teléfono, D email, E país, F últimos 4, G origen del dato, H observaciones, I fuente país, J estado país, K tipo, L Nacionalidad, M Domicilio.
- Drive: "Contratos De Reservas Directas" `1HhOVfef30eVxVx6SbW-Zs3X4whIkPWmc` (una carpeta por huésped `CBC-AAAA-XXXX - Nombre`), Plantillas `1P6tnAa_NB6CjbowYU9mybmfGzFkdrMa_`, vistas previas "Contratos temporales" `1voUumTxpzB5j5zsYo2H8Om3n1WChA04r`.
- Plantillas Zoho (IDs con prefijo 642859000000): contrato v7 — ES template 080116 (acciones huésped 080129, Erika 080131), PT 080133 (080146/080148), EN 080150 (080163/080165). Guía Ingreso v5 — ES 070055 (070068/070070), PT 070072 (070085/070087), EN 070089 (070102/070104). Guía Egreso v5 — ES 070107 (070120/070122), PT 070124 (070137/070139), EN 070141 (070154/070156).
- Firmantes: huésped primero, después Erika (`casabelacembalo+erika@gmail.com`, "Erika Bela Silveira", firma por mail en Zoho). Vence en 15 días, recordatorio cada 5.
- Campos del contrato: codigo_reserva, fecha_firma, huesped_nombre, huesped_email, huesped_telefono, checkin, checkout, noches, max_personas, precio_estadia, limpieza, precio_total, sena, saldo, deposito, pago_final, ret_0, ret_20, ret_30, ret_50, aclaracion. El huésped completa: Documento, Nacionalidad, Domicilio, Acompanantes 1 y 2, firma y adjuntos de identidad (frente / dorso).

## Reglas de negocio

- Código `CBC-AAAA-XXXX` (4 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`), único en Drive y en Zoho.
- Todo en USD: limpieza 60; total = estadía + 60; seña 50 %; saldo 50 %; depósito 20 % del total; pago final = saldo + depósito; retenciones 0/20/30/50 % de la seña. Formato `US$ 824,00`, fechas DD/MM/AAAA, teléfono `+16672041266`.
- Archivo de reserva `<código>.json` en la carpeta del huésped: `etapas` (solicitud, contrato, sena, pago_final, llegada, salida) con `estado` pendiente/hecho/cancelado y `fecha`. Lo lee Mis reservas.
- Nombres de archivo: `Contrato firmado <código>.pdf`, `Certificado contrato <código>.pdf`, `Documento de identidad <código>.pdf`, `Guia Ingreso firmada …`, `Guia Egreso firmada …`, `<código>.json`. Documentos de Zoho: `Contrato <código> - <Nombre>`, `Guia Ingreso <código> - <Nombre>`, `Guia Egreso <código> - <Nombre>`.
- Etapas del panel (Solicitudes): Vista previa del contrato → Enviar contrato → Contrato Firmado → Reserva confirmada → Pago completo recibido → Check in → Check in completo → Check out → Check out completo. Un día después del check out completo la solicitud pasa a Archivadas y queda solo en Reservas.
- Equivalencias con los comandos de la charla "Contratos CBC" (queda como respaldo): Contrato firmado → etapa contrato; Reserva confirmada → etapa sena (+ bloquear fechas en el calendario); Pago Completo Recibido → pago_final; Check in completo → llegada; Check out completo → salida.

## Estado al 3/12/2026

Hecho y probado:
- Panel dentro de Apps Script (Calendario, Solicitudes, Reservas, Contratos, Clientes, Reseñas, Resumen). Acceso a Zoho OK.
- **Enviar contrato**: ventana con resumen, estadía editable, idioma; genera código, envía por Zoho (probado real, el contrato llega completo), manda mail al huésped con enlace a Mis reservas (`…/app/mis-reservas/#CODIGO`) y crea carpeta + `<código>.json`. Mis reservas muestra la reserva.
- Se corrigió el formato del teléfono (+ y dígitos).
- **Contrato Firmado**: probado contra Zoho real el 2/12/2026 con `CBC-2026-533C`. Zoho entrega el PDF firmado dentro de un ZIP: el 1.er PDF es el contrato y los siguientes son los documentos de identidad que subió el huésped. Se guardan `Contrato firmado <código>.pdf`, `Documento de identidad <código>.pdf` (con `(2)`, `(3)` si hay más), `Certificado contrato <código>.pdf`, se marca la etapa `contrato` en el `.json` y se agrega o actualiza el cliente en Clientes. Los firmantes se leen de `actions` (`action_status`). En modo prueba solo lista los archivos que guardaría.
- **Reserva confirmada** (a mano, botón del panel): exige Contrato Firmado hecho; marca la etapa `sena` en el `.json`, agrega la fila en `Estadias` (Fuente "Contrato directo", Estado "Confirmada", total con limpieza, neto = total) y anota las fechas en la pestaña `Bloqueos directos` de la base de clientes (Código, Desde, Hasta). No duplica si se repite. Probado en real el 2/12/2026 con `CBC-2026-533C`.
- **Calendario de reservas directas (.ics)**: el script público de la web (proyecto "WebSite/App CBC") entrega `…/exec?tipo=ics&n=cbc.ics` desde `Bloqueos directos`, sin nombres. La tarea de GitHub (`calendario.yml`) lo suma al calendario de la web (`--directas` en `actualizar_calendario.py`); si no se puede leer, sigue solo con Airbnb. Deployment ID del script público: el de la URL que usa la web.
- **Pago completo recibido** (a mano, botón del panel): exige Reserva confirmada hecha; marca la etapa `pago_final` en el `.json` y en `Estadias` completa "Banco acreditado" (`Sí <fecha> US$ <total sin depósito>`) y agrega a Observaciones "Pago completo recibido <fecha> (incluye depósito en garantía US$ …)". No duplica. Probado en real el 2/12/2026 con `CBC-2027-MSR6`.
- Funciones de prueba en `Contratos.gs`: `pruebaEnviar`, `pruebaFirmado`, `pruebaFirmadoReal`, `pruebaReservaConfirmada`, `pruebaReservaConfirmadaReal`, `pruebaPagoCompleto` (las "Real" ponen `MODO_PRUEBA` en 0 solo para ese caso y lo restauran), `pruebaDescargas`.
- **Vista previa del contrato** (primer botón de Solicitudes): ventana con el contrato v7 en pantalla (ES/EN/PT), estadía editable, [Guardar PDF en Drive] (Contratos temporales) y [Marcar como revisada]. No envía ni guarda contratos. El texto está duplicado en `TEXTO_CONTRATO` (Contratos.gs) y en las plantillas de Zoho: si cambia una cláusula en Zoho, cambiarla también ahí.
- **Instrucciones de check-in enviado / de check-out enviado** (3/12/2026, reemplazan al Check in / Check out con firma; probado solo con datos simulados): email al huésped con un PDF adjunto (sin firma, sin Zoho). Automático: el disparador `revisarInstrucciones` (se crea una vez con `instalarDisparadorInstrucciones`) corre cada hora y manda el de check-in 48 h antes de la llegada y el de check-out 24 h antes de la salida (desde las 8:00 de Montevideo), solo si el paso anterior está hecho y la etapa no está marcada; marca la hoja Solicitudes (R / T) y `instrucciones.ingreso|egreso` en el `.json`. Manual: botones del panel (`BCG/instruccionesIngreso`, `BCG/instruccionesEgreso`), antes o después de la fecha automática. Orden estricto (panel y script): Pago completo → Instrucciones de check-in enviado → Check in completo → Instrucciones de check-out enviado → Check out completo; si falta el paso anterior, el botón está gris y el automático no hace nada. PDF en la carpeta Plantillas de Drive (ya subidos el 3/12/2026): `Instrucciones check-in ES.pdf` / `EN` / `PT` (guía de la casa + inventario como anexo, sin firmas ni casillas) y `Instrucciones check-out ES.pdf` / `EN` / `PT` (lista de salida); si falta el idioma se usa ES. Disparador `revisarInstrucciones` instalado el 3/12/2026 (corrió en modo prueba sin errores). En MODO_PRUEBA solo registra lo que haría. **Check in completo / Check out completo** no envían nada: solo marcan la etapa (`llegada` / `salida` en el `.json` y columnas S / U de Solicitudes). El disparador las marca solo a las 16:00 (día de llegada) y a las 10:00 (día de salida), hora de Montevideo, si las instrucciones correspondientes ya se enviaron; el botón del panel las marca a mano (`BCG/checkinCompleto`, `BCG/checkoutCompleto`). Quedan sin uso las firmas de Zoho para las guías; el anexo de inventario y los formularios nuevos siguen por definir.
- **Prueba completa real de principio a fin** el 3/12/2026 con `CBC-2027-RAXA` (vista previa → contrato → firma → Reserva confirmada → Pago completo → instrucciones de check-in → Check in completo → instrucciones de check-out → Check out completo): todo OK, emails y PDF recibidos. No probado en real: el envío/marcado automático por hora (solo simulado). Datos de prueba borrados (Solicitudes, Estadias, Clientes, Bloqueos directos, carpeta de Drive); MODO_PRUEBA vuelto a 1.
- **Segunda prueba completa real** el 3/12/2026 con `CBC-2027-XWTP`, empezando desde una solicitud nueva del formulario de la web: todo OK (contrato, firma, reserva confirmada, pago completo, instrucciones y completos, calendarios de web, panel y Airbnb). Datos de prueba borrados; MODO_PRUEBA en 1. Mis reservas ahora muestra un paso "Reservación CONFIRMADA" (se tilda con la seña); el icono de administrador del pie de la web abre `/panel/` en pestaña nueva.
- **Mis reservas** (script público "WebSite/App CBC", `tools/apps_script_solicitudes.gs`, `leerReserva`): las líneas "instrucciones de check-in / check-out" se tildan cuando se enviaron (`instrucciones.ingreso|egreso` del `.json`).
- **Panel**: logo vertical (`logo-bela-cembalo-group-vertical-blanco.svg`) en la barra lateral; en Reservas la columna Estado va antes de Pago Airbnb / banco.
- **Canal**: Fuente "Contrato directo" se muestra como Directa (azul) en Reservas, ficha del cliente y calendario.
- **Prueba completa real** el 2/12/2026 con `CBC-2027-MSR6`: vista previa → enviar → firmar → Contrato firmado → Reserva confirmada → Pago completo recibido, todo OK. Datos de prueba (y los de `CBC-2026-533C`) borrados; MODO_PRUEBA vuelto a 1.

Pendiente:
1. **Reserva confirmada**: verificar con la primera reserva directa real que Airbnb y la web bloqueen las fechas (el `.ics` ya está importado en Airbnb como "Reservas directas").
2. Verificar en real, con la primera reserva real: el envío automático por hora de las instrucciones y el botón "dejar reseña" de Mis reservas (solo aparece con la seña acreditada y la fecha de salida ya pasada; con la reserva de prueba de agosto 2027 no se muestra, es lo esperado). Traducción EN/PT de los PDF: ya revisada.
3. Pasar `MODO_PRUEBA` a 0 de forma definitiva solo cuando yo diga "apruebo implementación final".
4. **Panel dentro de belacembalogroup.com**: opción 1 hecha el 3/12/2026 (página oculta `/panel/` con botón "Entrar" al panel de Apps Script, `noindex`, fuera del sitemap y con Disallow en robots.txt). Opción 3 (más adelante, junto con la plataforma privada) = panel como parte del sitio con inicio de sesión propio y Apps Script solo como motor. Incrustarlo en un iframe no sirve: el inicio de sesión de Google no se puede mostrar dentro de otra página.
5. **WhatsApp con la API de Meta (al final de todo el proyecto)**: si la solicitud llegó por WhatsApp, mandar por WhatsApp los contratos, las instrucciones de check-in/check-out y todo lo relacionado; si llegó por email, por email (como ahora). Requiere cuenta de WhatsApp Business verificada, plantillas aprobadas por Meta, costo por mensaje y el token cargado por el dueño en las Propiedades del script (nunca en el chat). Los contratos de Zoho solo salen por email: habría que sacar el enlace de firma y mandarlo en el mensaje (sin probar). El canal se lee de la columna K de Solicitudes.
6. Auto-envío del contrato: anulado por ahora (3/12/2026); el contrato se envía siempre a mano con el botón Enviar contrato.
7. Escribano: aprobó el contrato (3/12/2026), incluida la cláusula "únicamente en dólares".
8. Otros: pagos online, Bungalows en Jaureguiberry, mensajes automáticos al huésped.

## Sitio web y tareas programadas (resumen de la charla "WebSite CBC", 3/12/2026)

Esa charla se puede borrar: todo está publicado y automatizado.

- Sitio: belacembalogroup.com/atlantida (GitHub Pages; se publica con push a main). Incluye calendario, formulario de consulta (email por Apps Script y WhatsApp), ES/EN/PT, galería, reseñas, FAQ y SEO.
- Calendario Airbnb → web: GitHub Actions cada hora (`.github/workflows/calendario.yml`), lee el iCal de Airbnb (secret `AIRBNB_ICAL_URL`, no compartir el enlace: expone los últimos 4 dígitos del teléfono) y escribe `atlantida/calendario.js`. El día de hoy siempre aparece bloqueado (no se reserva ni hace check-in el mismo día).
- Precios: 290 precios de Airbnb del 26/11/2026 al 31/10/2027 en `atlantida/precios.js`; la web muestra 10 % de descuento por reservar directo. No hay actualización automática: si cambian en Airbnb, mandar capturas nuevas. Falta cargar noviembre y diciembre de 2027.
- Cotizador: noches −10 % + limpieza US$ 60; seña 50 %; depósito 20 % reembolsable. Comisión de Airbnb 15,5 % solo del anfitrión; el huésped no paga fee.
- Search Console verificado con `google9f0fe67fa623ecfa.html` (no borrar); sitemap enviado.
- Web → Airbnb: `atlantida/reservas-directas.ics` ya está pegado en Airbnb. Antes se llenaba con el comando "Contrato Confirmado" del chat; ahora lo llena el botón Reserva confirmada del panel (hoja `Bloqueos directos`).
- **Sincronización inmediata de calendarios** (3/12/2026, probada): al confirmar una reserva directa, el calendario del panel la muestra al instante (lee también la pestaña `Bloqueos directos`) y la web `/atlantida/` la pide en vivo al script público (`?tipo=directas`, solo fechas, sin nombres) y recalcula; el archivo `calendario.js` y la hoja del panel se ponen al día después, por sus horarios. Airbnb lee el `.ics` por su cuenta (no se puede forzar; en la prueba tardó menos de 1 hora).
- **Independencia (regla del propietario, 3/12/2026)**: este proyecto (sitio, panel, contratos, instrucciones, calendario) NO depende de las tareas programadas de Claude ni de ninguna charla. Todo corre solo con Apps Script (disparadores `revisarInstrucciones` y `sincronizarCalendario`), GitHub Actions (`calendario.yml`), Zoho Sign y Gmail. El calendario del panel lo llena `sincronizarCalendario` (script público, cada hora) copiando `calendario.js` y `precios.js` de la web a la hoja `1FiQPa-c3Oa4VEOp6W8G8VpMVtVtwRMpK8dVq9Dbb2f8`; GitHub corre `calendario.yml` cada ~3 h en la práctica y se puede disparar a mano (Actions → Actualizar calendario → Run workflow). Las tareas de Claude (Chequeo CBC, Reservas y Cancelaciones, Control Diario, Reporte Semanal, Vigía) son aparte: reportes de ingresos y control de Airbnb. No las necesita nada del proyecto; el 3/12/2026 estaban desactivadas.
- **Para "apruebo implementación final"**: pasar `MODO_PRUEBA` a 0 de forma definitiva. Si algún día se reactivan las tareas de reportes, ellas deberán ignorar los bloqueos "Not available" de Airbnb que coincidan con reservas directas (si no, cada reserva directa se cuenta dos veces); eso es de esas tareas, no del proyecto.
- Fechas cercanas: Airbnb lee el `.ics` cada pocas horas, conviene bloquear también a mano en Airbnb.
- Home del grupo: archivada; se retoma solo con la palabra clave "Bela Cembalo Group".

## Cómo seguir

Pedime a Claude que retome desde "Estado" y avance con el siguiente pendiente. Antes de cada cambio de código, pedir que lo pruebe con datos simulados y que me entregue los archivos completos para pegar, con pasos cortos.



## Emails HTML al huésped (diseño nuevo)
- Contrato, instrucciones de check-in/check-out y "Reserva confirmada" salen con diseño HTML (logo `atlantida/email-logo.png`, azul #1F2A33, pie "Casa Bela Cembalo - Atlántida", ES/EN/PT). Código en `Contratos.gs`, sección "Diseño de los emails al huesped".
- Emails de instrucciones: botón azul "Abrir las instrucciones (PDF)" (link de Drive "cualquiera con el enlace", se activa solo al enviar) y botón con borde "Ver el estado de mi reserva". El PDF sigue adjunto. Si no se puede compartir el PDF, el email sale sin ese botón.
- Email "Reserva confirmada": se envía solo la primera vez que se marca la seña, nunca en MODO_PRUEBA.
- Email de agradecimiento (ES/EN/PT): se envía una sola vez al marcar Check out completo (botón del panel o marca automática de las 10:00), nunca en MODO_PRUEBA; botón "Dejar mi reseña" → Mis reservas. Si falla el envío, el panel avisa.
- Reseña en Mis reservas: el formulario se muestra con la seña acreditada y (Check out completo marcado **o** fecha de salida pasada). El script público devuelve `checkout` (de `etapas.salida` del `.json`) y `guardarResena` aplica la misma regla.
- Página `/panel/`: el botón Entrar abre directo el panel (/exec). Se probó pasar por AccountChooser y `?authuser=` (3/12/2026) y NO sirven para forzar la cuenta: con varias cuentas en Chrome hay que abrir el panel desde el perfil de Chrome de casabelacembalo@gmail.com o en una ventana de incógnito con solo esa cuenta.
- Panel, sección **Reporte de temporadas** (3/12/2026, v1): selector de temporada (nov–oct, calculado desde Estadias), tarjetas (ingreso final esperado, avance de la meta US$ 15.000, noches reservadas, gastos "Pendiente"), metas 15k/20k/25k, comparación de temporadas, tabla de ingresos por reserva (cobro: Acreditado / Enviado / Por cobrar / Histórica) y perfil de estadías (promedio y mediana de noches, anticipación con la columna Fecha de reserva). Usa solo la hoja Estadias (neto con ajustes o neto esperado); no hay bruto ni comisión en esa hoja. FALTA, por definir con el propietario de dónde sale cada dato: gastos por categoría y estado de resultados (el PDF `Reporte_semanal_CBC_2026-12-03.pdf` de las tareas de Claude es el modelo), demanda y conversión (visitas de Airbnb), recomendaciones de precios, calendario turístico y control de pendientes.
- Reporte de temporadas, gastos (3/12/2026): el propietario indicó que los gastos salen del PDF `Reporte_semanal_CBC_2026-12-03.pdf` y que sus números son correctos. Se cargaron como datos fijos en el panel (constantes `TPDF`, `TCAT`, `TCONC` de Panel.html): estado de resultados, gastos por temporada, conciliación 2026 y gastos por categoría de las temporadas cerradas 2025 y 2026 ($U y US$); el ingreso final de 2025 y 2026 usa el del PDF. La temporada 2027 queda "Pendiente de carga" hasta definir de dónde salen sus gastos (planilla Gastos CBC). Nota: las reservas 2025 de la hoja Estadias suman US$ 8.973,45 y el PDF dice US$ 8.873,45 (US$ 100 de un ajuste que no está en la hoja; el panel lo muestra en una nota).
- **Pendiente (regla del propietario, 3/12/2026):** la recolección de gastos del Reporte de temporadas será AUTOMÁTICA cuando terminemos esa sección (hoy los de 2025 y 2026 son datos fijos del PDF y 2027 está pendiente). Hay que definir la fuente (hoja de gastos del propietario) y armarlo sin depender de tareas de Claude ni de charlas: con Apps Script. Al integrarlo, reemplazar `TPDF`, `TCAT` y `TCONC` por lectura automática.


## Estadias: ingresos cotejados con CSV (2026-12-03)
- Las 38 reservas de airbnb_.csv y airbnb_pending.csv coinciden con Estadias; se agregó CBC-039 (Mikaela, HME5KK43FR, comisión de cancelación −100, 2025) y las columnas S «Ingresos brutos USD» y T «Comisión Airbnb USD»; Huéspedes completados (adultos + niños).
- Reporte de temporadas: bruto, ajustes, comisión e ingreso final salen en vivo de Estadias (2025 = 8.873,45; 2026 = 12.984,19 coinciden con el PDF). Desde ahora cada reserva nueva debe cargar bruto y comisión.
- Make (Tipo-de-Cambio-mensual.xlsx y Casa-Bela-Cembalo.ics): solo los usaban las tareas de Claude desactivadas; no se tocan.
