/**
 * Bela Cembalo Group - WhatsApp (API de Meta).
 * Propiedades del script (Configuracion del proyecto > Propiedades de la secuencia de comandos):
 *   WHATSAPP_TOKEN      token permanente del usuario del sistema (nunca en el chat ni en el codigo)
 *   WHATSAPP_PHONE_ID   Phone number ID del numero del negocio
 *   WHATSAPP_WABA_ID    ID de la cuenta de WhatsApp Business
 *   WHATSAPP_PRUEBA_A   numero del dueño para la prueba, con codigo de pais y sin signos (ej. 15551234567)
 *   WHATSAPP_API_VERSION (opcional) version de la API; por defecto v23.0
 *   WHATSAPP_REAL       (opcional) 1 = envia de verdad; sin esta propiedad queda APAGADO (solo simula)
 * Esta prueba no esta conectada a contratos ni instrucciones.
 */

function waProp_(nombre) {
  return String(PropertiesService.getScriptProperties().getProperty(nombre) || '').trim();
}

// Manda una plantilla de Meta. variables = lista de textos para {{1}}, {{2}}... del cuerpo (opcional). Devuelve { ok, estado, id, error } sin exponer el token.
function waEnviarPlantilla_(para, plantilla, idioma, variables, botonUrl) {
  var token = waProp_('WHATSAPP_TOKEN'), phoneId = waProp_('WHATSAPP_PHONE_ID'), ver = waProp_('WHATSAPP_API_VERSION') || 'v23.0';
  if (!token) return { ok: false, error: 'Falta la propiedad WHATSAPP_TOKEN' };
  if (!phoneId) return { ok: false, error: 'Falta la propiedad WHATSAPP_PHONE_ID' };
  var destino = String(para || '').replace(/[^0-9]/g, '');
  if (destino.length < 8) return { ok: false, error: 'Numero de destino invalido' };
  var opciones = {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      messaging_product: 'whatsapp',
      to: destino,
      type: 'template',
      template: waPlantilla_(plantilla, idioma, variables, botonUrl)
    })
  };
  var url = 'https://graph.facebook.com/' + ver + '/' + phoneId + '/messages', resp = null;
  // Un solo reintento si Meta contesta con error de servidor o limite (429, 500, 502, 503, 504) o si la conexion falla.
  for (var intento = 1; intento <= 2 && !resp; intento++) {
    try {
      var r1 = UrlFetchApp.fetch(url, opciones), c1 = r1.getResponseCode();
      if (intento === 1 && (c1 === 429 || c1 === 500 || c1 === 502 || c1 === 503 || c1 === 504)) { Utilities.sleep(2000); continue; }
      resp = r1;
    } catch (ex) {
      if (intento === 2) return { ok: false, error: 'No se pudo conectar con WhatsApp: ' + String(ex && ex.message || ex).slice(0, 200) };
      Utilities.sleep(2000);
    }
  }
  if (!resp) return { ok: false, error: 'WhatsApp no respondio' };
  var codigo = resp.getResponseCode(), cuerpo = {};
  try { cuerpo = JSON.parse(resp.getContentText()); } catch (e) {}
  if (codigo >= 200 && codigo < 300) {
    return { ok: true, estado: codigo, id: (cuerpo.messages && cuerpo.messages[0] && cuerpo.messages[0].id) || '' };
  }
  var err = cuerpo.error || {};
  return { ok: false, estado: codigo, error: (err.message || resp.getContentText().slice(0, 300)) + (err.code ? ' (codigo ' + err.code + ')' : '') };
}

// Meta rechaza variables con saltos de linea, tabuladores, mas de 4 espacios seguidos o vacias: se juntan los espacios y lo vacio pasa a «-».
function waVariable_(v) {
  var s = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  return s || '-';
}

function waPlantilla_(nombre, idioma, variables, botonUrl) {
  var t = { name: nombre, language: { code: idioma } }, comp = [];
  if (variables && variables.length) {
    comp.push({ type: 'body', parameters: variables.map(function (v) { return { type: 'text', text: waVariable_(v) }; }) });
  }
  // botonUrl = texto que se agrega al final del link del boton de la plantilla (codigo de reserva o id del PDF)
  if (botonUrl) comp.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: String(botonUrl) }] });
  if (comp.length) t.components = comp;
  return t;
}

// Ejecutar a mano desde el editor: manda la plantilla propia "reserva_confirmada" (ya aprobada por Meta) a WHATSAPP_PRUEBA_A, con datos de ejemplo.
function probarReservaConfirmada() {
  var para = waProp_('WHATSAPP_PRUEBA_A');
  if (!para) { Logger.log('Falta la propiedad WHATSAPP_PRUEBA_A (tu numero con codigo de pais, sin signos).'); return; }
  var r = waEnviarPlantilla_(para, 'reserva_confirmada', 'es_AR', ['Ana', '15/12/2026', '20/12/2026']);
  Logger.log(r.ok ? 'Enviado. Id del mensaje: ' + r.id : 'No se pudo enviar: ' + r.error);
}

// Ejecutar a mano desde el editor: manda el mensaje de ejemplo "hello_world" al numero WHATSAPP_PRUEBA_A.
function probarWhatsApp() {
  var para = waProp_('WHATSAPP_PRUEBA_A');
  if (!para) { Logger.log('Falta la propiedad WHATSAPP_PRUEBA_A (tu numero con codigo de pais, sin signos).'); return; }
  var r = waEnviarPlantilla_(para, 'hello_world', 'en_US');
  Logger.log(r.ok ? 'Enviado. Id del mensaje: ' + r.id : 'No se pudo enviar: ' + r.error);
}

// ===== Paso 9: interruptor WHATSAPP_REAL =====
// Sin la propiedad WHATSAPP_REAL = 1 queda APAGADO: solo simula y anota en el registro.
// Nunca lanza error: siempre devuelve un objeto { ok, simulado, ... } para que el panel lo muestre.

var WA_IDIOMAS_ = { es: 'es_AR', en: 'en', pt: 'pt_BR' };   // idioma del huesped -> codigo de idioma de la plantilla en Meta
var WA_MESES_ = {
  es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  pt: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
};

// Fechas del mensaje (formato unico, sin dia de la semana): ES "05 Dic 2026", PT "05 Dez 2026", EN "Dec 05 2026".
// Entra dd/mm/aaaa (texto) o Date. Si no se puede leer la fecha, se deja como vino.
function waFecha_(f, idioma) {
  var s = f instanceof Date ? Utilities.formatDate(f, 'America/Montevideo', 'dd/MM/yyyy') : String(f || '').trim();
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  var mes = m && WA_MESES_[idioma] && WA_MESES_[idioma][Number(m[2]) - 1];
  if (!mes) return s;
  var d = ('0' + Number(m[1])).slice(-2);
  return idioma === 'en' ? mes + ' ' + d + ' ' + m[3] : d + ' ' + mes + ' ' + m[3];
}

// Igual que waFecha_ pero la fecha entra como aaaa-mm-dd (lo que guarda el panel). Si no se entiende, se deja como vino.
function waFechaIso_(iso, idioma) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
  return m ? waFecha_(m[3] + '/' + m[2] + '/' + m[1], idioma) : String(iso || '');
}

// datos = { nombre, telefono, entrada, salida, idioma }  (entrada/salida: Date o texto dd/mm/aaaa; idioma: es | en | pt, por defecto es)
function waReservaConfirmada_(datos) {
  var real = false;
  try {
    real = waProp_('WHATSAPP_REAL') === '1';
    datos = datos || {};
    var idioma = WA_IDIOMAS_[String(datos.idioma || '').toLowerCase()] ? String(datos.idioma).toLowerCase() : 'es';
    var nombre = String(datos.nombre || '').trim().split(/\s+/)[0] || 'huesped';
    var para = String(datos.telefono || '').replace(/[^0-9]/g, '');
    var entrada = waFecha_(datos.entrada, idioma), salida = waFecha_(datos.salida, idioma);
    if (!para) return { ok: false, simulado: !real, error: 'Falta el telefono del huesped' };
    if (!entrada || !salida) return { ok: false, simulado: !real, error: 'Faltan las fechas de la reserva' };

    var variables = [nombre, entrada, salida];
    if (!real) {
      Logger.log('WHATSAPP_REAL apagado. Se enviaria reserva_confirmada (' + WA_IDIOMAS_[idioma] + ') a ...' + para.slice(-4) + ' con ' + variables.join(' | '));
      return { ok: true, simulado: true, idioma: WA_IDIOMAS_[idioma], variables: variables };
    }
    var r = waEnviarPlantilla_(para, 'reserva_confirmada', WA_IDIOMAS_[idioma], variables);
    r.simulado = false;
    return r;
  } catch (e) {
    return { ok: false, simulado: !real, error: 'WhatsApp: ' + e.message };
  }
}

// Ejecutar a mano: con WHATSAPP_REAL apagado NO envia nada, solo simula.
function probarSimulacionReserva() {
  var r = waReservaConfirmada_({
    nombre: 'Ana Prueba',
    telefono: waProp_('WHATSAPP_PRUEBA_A'),
    entrada: '15/12/2026',
    salida: '20/12/2026'
  });
  Logger.log(JSON.stringify(r));
}

// ===== Paso 10: canal de la solicitud (columna K de Solicitudes) =====
// Devuelve true si la solicitud de ese codigo llego por WhatsApp. Nunca lanza error: ante cualquier duda devuelve false.
// Usa SOLICITUDES_SHEET y filaEnColumna_ de Codigo.gs (columna Y = codigo, columna K = canal).
function waCanalEsWhatsApp_(cod) {
  try {
    var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0];
    var fila = filaEnColumna_(sh, 25, cod);
    if (!fila) return false;
    return /whats/i.test(String(sh.getRange(fila, 11).getDisplayValue() || ''));
  } catch (e) {
    Logger.log('waCanalEsWhatsApp_: ' + e.message);
    return false;
  }
}

// Ejecutar a mano: SOLO LECTURA. Cuenta que valores hay en la columna K de las ultimas 50 solicitudes (sin nombres ni telefonos).
function probarCanalSolicitud() {
  var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0];
  var n = sh.getLastRow();
  if (n < 2) { Logger.log('Solicitudes sin filas'); return; }
  var desde = Math.max(2, n - 49);
  var v = sh.getRange(desde, 11, n - desde + 1, 1).getDisplayValues();
  var cuenta = {};
  v.forEach(function (f) {
    var k = String(f[0] || '').trim() || '(vacio)';
    cuenta[k] = (cuenta[k] || 0) + 1;
  });
  Logger.log('Columna K (ultimas ' + v.length + ' filas): ' + JSON.stringify(cuenta));
}

// Ejecutar a mano: simula ES, EN y PT. NO envia nada; si WHATSAPP_REAL esta encendido, se niega a correr.
function probarSimulacionIdiomas() {
  if (waProp_('WHATSAPP_REAL') === '1') { Logger.log('WHATSAPP_REAL esta encendido: esta prueba no corre para no enviar mensajes.'); return; }
  ['es', 'en', 'pt'].forEach(function (id) {
    var r = waReservaConfirmada_({ nombre: 'Ana Prueba', telefono: waProp_('WHATSAPP_PRUEBA_A'), entrada: '05/12/2026', salida: '20/12/2026', idioma: id });
    Logger.log(id + ': ' + JSON.stringify(r));
  });
}

// Ejecutar a mano: ENVIA DE VERDAD las 3 plantillas (ES, EN, PT) al numero WHATSAPP_PRUEBA_A, con las fechas formateadas por idioma.
// No depende de WHATSAPP_REAL (solo manda a tu numero de prueba). Mira el registro y tu celular.
function probarRealIdiomas() {
  var para = waProp_('WHATSAPP_PRUEBA_A');
  if (!para) { Logger.log('Falta la propiedad WHATSAPP_PRUEBA_A (tu numero con codigo de pais, sin signos).'); return; }
  ['es', 'en', 'pt'].forEach(function (id) {
    var vars = ['Ana', waFecha_('05/12/2026', id), waFecha_('20/12/2026', id)];
    var r = waEnviarPlantilla_(para, 'reserva_confirmada', WA_IDIOMAS_[id], vars);
    Logger.log(id + ' (' + WA_IDIOMAS_[id] + '): ' + (r.ok ? 'Enviado. Id: ' + r.id : 'No se pudo enviar: ' + r.error) + '  vars=' + JSON.stringify(vars));
  });
}


// ===== Avisos al huesped por UN solo canal (WhatsApp o email) =====
// Si la solicitud llego por WhatsApp y WHATSAPP_REAL = 1, el aviso va SOLO por WhatsApp. Si falla, sale el email de respaldo y se avisa.
// En cualquier otro caso (solicitud por email/Airbnb, o WhatsApp apagado) va solo por email, como siempre.

var WA_PLANTILLA_AVISO = { confirmada: 'reserva_confirmada_v2', pago: 'pago_completo', checkin: 'instrucciones_checkin', checkout: 'instrucciones_checkout',
  gracias: 'gracias_estadia', resena1: 'resena_recordatorio_1', resena2: 'resena_recordatorio_2', firma: 'recordatorio_firma', contrato: 'contrato_enviado', firmado: 'contrato_firmado_v2', devuelto: 'deposito_devuelto', cancelada: 'reserva_cancelada_v2', devolucion: 'devolucion_reserva_v3' };   // v2/v3: con boton «Ver mi reserva» (aprobadas por Meta el 15/12)
var WA_AVISO_PAGO = {
  es: { p2: '24 horas antes de tu llegada te enviamos las instrucciones de check-in. Si tenés dudas, respondé este mensaje.', p2hoy: 'Como llegás hoy, en la próxima hora te enviamos las instrucciones de check-in. Si tenés dudas, respondé este mensaje.' },
  en: { p2: 'We will send you the check-in instructions 24 hours before you arrive. If you have any questions, just reply to this message.', p2hoy: 'Since you arrive today, we will send you the check-in instructions within the next hour. If you have any questions, just reply to this message.' },
  pt: { p2: '24 horas antes da chegada enviamos as instruções de check-in. Se tiver dúvidas, responda esta mensagem.', p2hoy: 'Como você chega hoje, enviaremos as instruções de check-in na próxima hora. Se tiver dúvidas, responda esta mensagem.' } };

/** 'whatsapp' si este aviso iria por WhatsApp (solicitud por WhatsApp + WHATSAPP_REAL=1 + hay telefono); si no, 'email'. Nunca lanza error. */
function canalAviso_(j, cod) {
  try {
    if (waProp_('WHATSAPP_REAL') !== '1') return 'email';
    if (!String((j && j.telefono) || '').replace(/[^0-9]/g, '')) return 'email';
    if (j && j.canal) return /whats/i.test(String(j.canal)) ? 'whatsapp' : 'email';   // canal de la solicitud, pasado por el panel (el codigo todavia no esta en la hoja)
    return waCanalEsWhatsApp_(cod) ? 'whatsapp' : 'email';
  } catch (e) { return 'email'; }
}

/** Variables de la plantilla {nombre, variables, boton} segun el tipo de aviso. opt.pdfId = id del PDF de Drive (check-in / check-out). */
function waDatosAviso_(tipo, j, cod, opt) {
  var idioma = WA_IDIOMAS_[String(j.idioma || '')] ? String(j.idioma) : 'es';
  var v = [String(j.nombre || '').trim().split(/\s+/)[0] || 'huesped', cod, waFechaIso_(j.llegada, idioma), waFechaIso_(j.salida, idioma), String(j.noches)];
  var boton = cod;
  if (tipo === 'confirmada') {
    var m = montos_(Number(j.estadia)), p = String(j.llegada).split('-'), lim = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] - 2));
    var limIso = lim.getUTCFullYear() + '-' + ('0' + (lim.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + lim.getUTCDate()).slice(-2);
    v.push(usdEmail_(m.sena, idioma), usdEmail_(m.pagoFinal, idioma), waFechaIso_(limIso, idioma));
  } else if (tipo === 'firmado') {
    v.push(usdEmail_(montos_(Number(j.estadia)).sena, idioma));
  } else if (tipo === 'cancelada') {
    v = [String(j.nombre || '').trim().split(/\s+/)[0] || 'huesped', cod, waFechaIso_(j.llegada, idioma), waFechaIso_(j.salida, idioma)];   // el boton lleva el codigo de reserva (boton = cod)
  } else if (tipo === 'devolucion') {
    var mt = Number((j.devolucion || {}).monto) || 0, mtxt = mt.toFixed(2);
    v = [String(j.nombre || '').trim().split(/\s+/)[0] || 'huesped', idioma === 'en' ? mtxt : mtxt.replace('.', ','), cod];   // devolucion_reserva_v3: {{1}} nombre, {{2}} monto (la plantilla ya dice "US$"), {{3}} codigo; el boton lleva el codigo
  } else if (tipo === 'devuelto') {
    v = [String(j.nombre || '').trim().split(/\s+/)[0] || 'huesped', cod, usdEmail_((Number(j.estadia) + 60) * 0.2, idioma)];
  } else if (tipo === 'pago') {
    var total = Number(j.estadia) + 60, hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    v.push(usdEmail_(total, idioma), usdEmail_(total * 0.2, idioma), String(j.llegada) <= hoy ? WA_AVISO_PAGO[idioma].p2hoy : WA_AVISO_PAGO[idioma].p2);
  } else if (tipo === 'checkin' || tipo === 'checkout') {
    boton = String((opt && opt.pdfId) || '');
    if (!boton) throw new Error('no hay link del PDF de instrucciones');
  }
  var plantilla = (tipo === 'confirmada' && idioma === 'en') ? 'reserva_confirmada_v3' : WA_PLANTILLA_AVISO[tipo];   // ingles corregido (booking deposit / security deposit)
  return { nombre: plantilla, idioma: WA_IDIOMAS_[idioma], variables: v, boton: boton };
}

/**
 * Manda un aviso por un solo canal. tipo: confirmada | pago | checkin | checkout | gracias | resena1 | resena2.
 * opt.email = function() que envia el email (el de siempre); opt.pdfId = id del PDF (check-in / check-out).
 * Devuelve { ok, canal: 'whatsapp' | 'email' | 'email (respaldo)', detalle, atencion }.  atencion = texto para avisar al dueño en el panel.
 */
function enviarAviso_(tipo, j, cod, opt) {
  opt = opt || {};
  var canal = (tipo === 'devolucion' && waProp_('WHATSAPP_DEVOLUCION') !== '1') ? 'email' : canalAviso_(j, cod), fallo = '';   // devolucion: por WhatsApp solo con la plantilla aprobada y WHATSAPP_DEVOLUCION=1
  if (canal === 'whatsapp') {
    try {
      var d = waDatosAviso_(tipo, j, cod, opt);
      var r = waEnviarPlantilla_(j.telefono, d.nombre, d.idioma, d.variables, d.boton);
      if (r.ok) return { ok: true, canal: 'whatsapp', detalle: 'WhatsApp enviado a ' + j.telefono };
      fallo = r.error || 'error desconocido';
    } catch (e) { fallo = e.message; }
  }
  try {
    opt.email();
    var resp = canal === 'whatsapp';
    return { ok: true, canal: resp ? 'email (respaldo)' : 'email', detalle: 'email enviado a ' + j.email,
      atencion: resp ? 'No se pudo enviar el WhatsApp (' + fallo + '). Se envió el email de respaldo.' : '' };
  } catch (e2) {
    return { ok: false, canal: canal, detalle: 'No se pudo enviar: ' + e2.message, atencion: (fallo ? 'WhatsApp falló (' + fallo + ') y ' : '') + 'no se pudo enviar el email (' + e2.message + '). Avisale al huésped a mano.' };
  }
}
