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
function waEnviarPlantilla_(para, plantilla, idioma, variables) {
  var token = waProp_('WHATSAPP_TOKEN'), phoneId = waProp_('WHATSAPP_PHONE_ID'), ver = waProp_('WHATSAPP_API_VERSION') || 'v23.0';
  if (!token) return { ok: false, error: 'Falta la propiedad WHATSAPP_TOKEN' };
  if (!phoneId) return { ok: false, error: 'Falta la propiedad WHATSAPP_PHONE_ID' };
  var destino = String(para || '').replace(/[^0-9]/g, '');
  if (destino.length < 8) return { ok: false, error: 'Numero de destino invalido' };
  var resp = UrlFetchApp.fetch('https://graph.facebook.com/' + ver + '/' + phoneId + '/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      messaging_product: 'whatsapp',
      to: destino,
      type: 'template',
      template: waPlantilla_(plantilla, idioma, variables)
    })
  });
  var codigo = resp.getResponseCode(), cuerpo = {};
  try { cuerpo = JSON.parse(resp.getContentText()); } catch (e) {}
  if (codigo >= 200 && codigo < 300) {
    return { ok: true, estado: codigo, id: (cuerpo.messages && cuerpo.messages[0] && cuerpo.messages[0].id) || '' };
  }
  var err = cuerpo.error || {};
  return { ok: false, estado: codigo, error: (err.message || resp.getContentText().slice(0, 300)) + (err.code ? ' (codigo ' + err.code + ')' : '') };
}

function waPlantilla_(nombre, idioma, variables) {
  var t = { name: nombre, language: { code: idioma } };
  if (variables && variables.length) {
    t.components = [{ type: 'body', parameters: variables.map(function (v) { return { type: 'text', text: String(v) }; }) }];
  }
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

var WA_IDIOMAS_ = { es: 'es_AR', en: 'en_US', pt: 'pt_BR' };   // idioma del huesped -> codigo de idioma de la plantilla en Meta
var WA_MESES_ = {
  es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  pt: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
};

// Fechas del mensaje: ES "5 Dic 2026", EN "Dec 5, 2026", PT "5 Dez 2026". Si no se puede leer la fecha, se deja como vino.
function waFecha_(f, idioma) {
  var s = f instanceof Date ? Utilities.formatDate(f, 'America/Montevideo', 'dd/MM/yyyy') : String(f || '').trim();
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  var mes = m && WA_MESES_[idioma] && WA_MESES_[idioma][Number(m[2]) - 1];
  if (!mes) return s;
  var d = Number(m[1]);
  return idioma === 'en' ? mes + ' ' + d + ', ' + m[3] : d + ' ' + mes + ' ' + m[3];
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
