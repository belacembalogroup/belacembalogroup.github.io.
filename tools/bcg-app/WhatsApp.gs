/**
 * Bela Cembalo Group - WhatsApp (API de Meta). Paso 8: SOLO prueba manual.
 * Propiedades del script (Configuracion del proyecto > Propiedades de la secuencia de comandos):
 *   WHATSAPP_TOKEN      token permanente del usuario del sistema (nunca en el chat ni en el codigo)
 *   WHATSAPP_PHONE_ID   Phone number ID del numero del negocio
 *   WHATSAPP_WABA_ID    ID de la cuenta de WhatsApp Business
 *   WHATSAPP_PRUEBA_A   numero del dueño para la prueba, con codigo de pais y sin signos (ej. 15551234567)
 *   WHATSAPP_API_VERSION (opcional) version de la API; por defecto v23.0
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
