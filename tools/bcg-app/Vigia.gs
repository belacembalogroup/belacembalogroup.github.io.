/**
 * Vigia de disparadores (4/12/2026). Solo avisa al dueno por mail; no toca reservas ni manda nada a huespedes.
 * Cada tarea automatica anota "corri OK" (o el error) en las Propiedades del script. Una vez por hora el vigia
 * revisa: (1) si la ultima corrida fallo; (2) si la tarea no corre hace mas tiempo del esperado.
 * Manda como mucho UN mail por dia (con todo lo que esta mal). Si todo esta bien, no manda nada ni deja registro.
 */
var VIGIA_TAREAS = [
  { id: 'instrucciones', nombre: 'Instrucciones de check-in/check-out (revisarInstrucciones)', maxHoras: 3 },
  { id: 'resenas', nombre: 'Recordatorios de resena', maxHoras: 3 },
  { id: 'firmas', nombre: 'Recordatorios de firma del contrato', maxHoras: 3 },
  { id: 'airbnb', nombre: 'Sincronizacion con Airbnb (airbnbPasada_)', maxHoras: 1 },
  { id: 'respaldo', nombre: 'Respaldo semanal (respaldoSemanal)', maxHoras: 192 },
  { id: 'tipocambio', nombre: 'Tipo de cambio mensual (tipoCambioActualizar)', maxHoras: 840 },
  { id: 'limpieza', nombre: 'Revision de limpiezas y recordatorios (limpiezaRevisar)', maxHoras: 3 },
  { id: 'autofirmado', nombre: 'Contrato firmado automatico (autoFirmadoPasada)', maxHoras: 2 },
  { id: 'resumensemanal', nombre: 'Resumen semanal por email (resumenSemanal)', maxHoras: 192 },
  { id: 'resumenmensual', nombre: 'Resumen mensual por email (resumenMensual)', maxHoras: 840 }
];

function vigiaOk_(id) {
  try {
    var p = PropertiesService.getScriptProperties();
    p.setProperty('VIGIA_OK_' + id, new Date().toISOString());
    p.deleteProperty('VIGIA_ERR_' + id);
  } catch (e) { /* el vigia nunca debe romper la tarea */ }
}

function vigiaError_(id, msg) {
  try {
    PropertiesService.getScriptProperties().setProperty('VIGIA_ERR_' + id, new Date().toISOString() + '|' + String(msg || '').slice(0, 300));
  } catch (e) { /* idem */ }
}

/** Corre una tarea: anota OK si termina bien, o el error (y lo vuelve a lanzar) si falla. */
function vigiaCorrer_(id, fn) {
  try {
    var r = fn();
    vigiaOk_(id);
    return r;
  } catch (e) {
    vigiaError_(id, e && e.message || e);
    throw e;
  }
}

/** Devuelve la lista de problemas actuales (texto). Vacia si todo esta bien. */
function vigiaProblemas_(ahora) {
  var p = PropertiesService.getScriptProperties(), out = [];
  VIGIA_TAREAS.forEach(function (t) {
    var ok = p.getProperty('VIGIA_OK_' + t.id), er = p.getProperty('VIGIA_ERR_' + t.id);
    var okT = ok ? Date.parse(ok) : NaN;
    if (er) {
      var i = er.indexOf('|'), erT = Date.parse(er.slice(0, i));
      if (isNaN(okT) || erT > okT) { out.push('FALLO: ' + t.nombre + '\n   Error: ' + er.slice(i + 1) + '\n   Hora: ' + fechaHora_(er.slice(0, i))); return; }
    }
    if (!ok) return;   // todavia no se instalo el vigia para esta tarea
    var horas = (ahora - okT) / 3600000;
    if (horas > t.maxHoras) {
      out.push('NO CORRE: ' + t.nombre + '\n   Ultima corrida correcta: ' + fechaHora_(ok) + ' (hace ' + (horas < 48 ? Math.round(horas) + ' horas' : Math.round(horas / 24) + ' dias') + ')');
    }
  });
  vigiaCalendario_(ahora).forEach(function (m) { out.push(m); });
  return out;
}

/**
 * Calendario de la web (4/12/2026): la copia de bloqueos y precios que arma sincronizarCalendario (otro proyecto de Apps Script)
 * en la hoja "Calendario CBC". Se mira desde aca: celda E1 = ultima corrida de sincronizarCalendario (maximo 3 h;
 * si todavia esta vacia no avisa) y fila "actualizado" = ultima vez que GitHub renovo calendario.js (maximo 24 h: GitHub corre la tarea de forma irregular, a veces con 9 h entre corridas).
 */
var VIGIA_HOJA_CALENDARIO = '1FiQPa-c3Oa4VEOp6W8G8VpMVtVtwRMpK8dVq9Dbb2f8';
function vigiaCalendario_(ahora) {
  var out = [];
  try {
    var h = SpreadsheetApp.openById(VIGIA_HOJA_CALENDARIO).getSheets()[0];
    var e1 = String(h.getRange('E1').getValue() || '').trim();
    var t1 = e1 ? Date.parse(e1) : NaN;
    if (!isNaN(t1) && (ahora - t1) / 3600000 > 3) {
      out.push('NO CORRE: Calendario de la web (sincronizarCalendario, proyecto WebSite/App CBC)\n   Ultima corrida correcta: ' + fechaHora_(e1) + ' (hace ' + Math.round((ahora - t1) / 3600000) + ' horas)');
    }
    var f = h.getRange('A1:B6').getValues();
    for (var i = 0; i < f.length; i++) {
      if (String(f[i][0]) === 'actualizado') {
        var t2 = Date.parse(String(f[i][1]));
        if (!isNaN(t2) && (ahora - t2) / 3600000 > 24) {
          out.push('NO SE RENUEVA: calendario.js de la web (tarea de GitHub calendario.yml)\n   Ultima actualizacion: ' + fechaHora_(f[i][1]) + ' (hace ' + Math.round((ahora - t2) / 3600000) + ' horas)');
        }
        break;
      }
    }
  } catch (e) {
    out.push('NO SE PUDO REVISAR el calendario de la web: ' + (e && e.message || e));
  }
  return out;
}

/** Disparador horario. */
function vigia() {
  var ahora = new Date(), problemas = vigiaProblemas_(ahora);
  if (!problemas.length) return 'Todo en orden';
  var p = PropertiesService.getScriptProperties();
  var hoy = Utilities.formatDate(ahora, 'America/Montevideo', 'yyyy-MM-dd');
  if (p.getProperty('VIGIA_AVISO') === hoy) return 'Hay problemas, ya se aviso hoy';
  var vgCuerpo = problemas.join('\n\n') +
    '\n\nQue hacer: abri Apps Script (proyecto BCG App) > Ejecuciones y mira la ultima corrida de esa funcion. Si no entendes el error, copiaselo a Claude en la charla del proyecto.' +
    '\n\n(Este aviso llega como maximo una vez por dia mientras el problema siga.)';
  var vgOp = {};
  try { vgOp.htmlBody = emailAvisoHtml_({ etiqueta: 'Atención', tono: 'rojo', titulo: problemas.length + ' tarea(s) automática(s) con problemas', cuerpo: vgCuerpo }); } catch (_) {}
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: ' + problemas.length + ' tarea(s) automatica(s) con problemas', vgCuerpo, vgOp);
  p.setProperty('VIGIA_AVISO', hoy);
  avisoTelefono_('BCG: ' + problemas.length + ' tarea(s) con problemas', 'Mira el mail del Vigia para ver cuales son.', 4, 'warning');
  return 'Aviso enviado';
}

/** Ejecutar UNA vez desde el editor: crea el disparador horario del vigia y toma "ahora" como punto de partida. */
function instalarVigia() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'vigia') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('vigia').timeBased().everyHours(1).create();
  var p = PropertiesService.getScriptProperties(), ahora = new Date().toISOString();
  VIGIA_TAREAS.forEach(function (t) { if (!p.getProperty('VIGIA_OK_' + t.id)) p.setProperty('VIGIA_OK_' + t.id, ahora); });
  return 'Vigia instalado: revisa cada hora y avisa por mail como maximo una vez por dia.';
}

/** Para probar a mano: manda UN mail de prueba con el estado actual (no cambia nada). */
function pruebaVigia() {
  var problemas = vigiaProblemas_(new Date());
  var pvCuerpo = problemas.length ? 'Problemas ahora:\n\n' + problemas.join('\n\n') : 'Prueba del vigia: todas las tareas automaticas estan en orden.';
  var pvOp = {};
  try { pvOp.htmlBody = emailAvisoHtml_({ etiqueta: 'Prueba', tono: problemas.length ? 'rojo' : 'verde', titulo: 'Prueba del vigía', cuerpo: pvCuerpo }); } catch (_) {}
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: prueba del vigia', pvCuerpo, pvOp);
  return problemas.length ? problemas.length + ' problema(s) en el mail de prueba' : 'Todo en orden (mail de prueba enviado)';
}


// ---- Avisos al telefono (bot de Telegram) ----
// Propiedades del script (las carga el dueño, nunca en el chat): TELEGRAM_TOKEN = token del bot (lo da @BotFather). TELEGRAM_CHAT_ID se carga solo al ejecutar telegramConfigurar.
// Opcional: AVISO_CLICK = enlace del panel (se agrega al aviso). Los avisos NO incluyen el texto de los mensajes de los huespedes, solo el nombre. Nunca falla hacia afuera.
function avisoTelefono_(titulo, texto, prioridad, etiqueta) { return avisoEnviar_(titulo, texto, prioridad, etiqueta).ok; }

// Devuelve { ok, code, cuerpo, error } para poder diagnosticar. Nunca lanza error y nunca deja el token en un mensaje de error.
function avisoEnviar_(titulo, texto, prioridad, etiqueta) {
  var tok = String(prop_('TELEGRAM_TOKEN') || '').trim();
  try {
    var chat = String(prop_('TELEGRAM_CHAT_ID') || '').trim();
    if (!tok) return { ok: false, error: 'Falta la propiedad TELEGRAM_TOKEN' };
    if (!chat) return { ok: false, error: 'Falta TELEGRAM_CHAT_ID: ejecuta telegramConfigurar' };
    var click = String(prop_('AVISO_CLICK') || prop_('NTFY_CLICK') || '').trim();
    var msg = String(titulo).slice(0, 120) + '\n' + String(texto).slice(0, 300) + (/^https?:\/\//.test(click) ? '\n' + click : '');
    var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/sendMessage', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ chat_id: chat, text: msg, disable_notification: (prioridad || 3) < 4 }) });
    var code = r.getResponseCode();
    return { ok: code >= 200 && code < 300, code: code, cuerpo: String(r.getContentText()).slice(0, 300) };
  } catch (e) { return { ok: false, error: String(e.message || e).split(tok || '\u0000').join('***').replace(/bot[0-9]+:[A-Za-z0-9_-]+/g, 'bot***').slice(0, 300) }; }
}

/** Ejecutar UNA vez desde el editor, despues de escribirle "hola" a tu bot: busca tu chat, lo guarda (TELEGRAM_CHAT_ID) y te manda un mensaje de confirmacion. */
function telegramConfigurar() {
  var tok = String(prop_('TELEGRAM_TOKEN') || '').trim();
  if (!tok) return 'Falta la propiedad TELEGRAM_TOKEN en el proyecto.';
  try {
    var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/getUpdates', { muteHttpExceptions: true });
    var j = JSON.parse(r.getContentText());
    if (!j.ok) return 'Telegram respondio: ' + String(j.description || r.getResponseCode()).slice(0, 120) + ' (revisa el token)';
    var id = '';
    (j.result || []).forEach(function (u) { var m = u.message; if (m && m.chat && m.chat.type === 'private') id = String(m.chat.id); });
    if (!id) return 'No encuentro mensajes: abri el chat con tu bot en Telegram, escribile "hola" y ejecuta esto de nuevo.';
    PropertiesService.getScriptProperties().setProperty('TELEGRAM_CHAT_ID', id);
    var e = avisoEnviar_('BCG: avisos conectados', 'Si ves este mensaje, el telefono ya recibe los avisos.', 4);
    return e.ok ? 'Listo: chat guardado y mensaje de confirmacion enviado.' : 'Chat guardado, pero no se pudo enviar: ' + (e.error || e.cuerpo);
  } catch (err) { return 'Error: ' + String(err.message || err).split(tok).join('***').slice(0, 200); }
}

/** Disparador cada 5 minutos: avisa de mensajes de WhatsApp nuevos y de solicitudes nuevas (solo lo que llego despues de la ultima revision). */
function avisosNuevos() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 'Ocupado';
  try {
    var p = PropertiesService.getScriptProperties(), n = 0;
    // 1) WhatsApp: filas nuevas de la hoja "Mensajes" (un aviso por huesped)
    var h = waMensajesHoja_(), ult = h.getLastRow(), ya = Number(p.getProperty('NTFY_WA_FILA') || ult);
    if (ult > ya) {
      var v = h.getRange(ya + 1, 1, ult - ya, 7).getDisplayValues(), quien = {};
      v.forEach(function (f) { if (String(f[6]) === 'Nuevo') { var k = String(f[1]); if (!quien[k]) quien[k] = { nombre: f[2] || f[1], n: 0 }; quien[k].n++; } });
      Object.keys(quien).slice(0, 5).forEach(function (k) {
        var q = quien[k];
        avisoTelefono_('WhatsApp: ' + q.nombre, q.n === 1 ? 'Mensaje nuevo.' : q.n + ' mensajes nuevos.', 4, 'speech_balloon'); n++;
      });
    }
    p.setProperty('NTFY_WA_FILA', String(ult));
    // 2) Solicitudes nuevas (filas nuevas de la hoja de solicitudes)
    var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0], us = sh.getLastRow(), ys = Number(p.getProperty('NTFY_SOL_FILA') || us);
    if (us > ys) {
      var w = sh.getRange(ys + 1, 1, us - ys, 9).getDisplayValues();
      w.slice(0, 5).forEach(function (f) {
        if (!String(f[2]).trim()) return;
        avisoTelefono_('Solicitud nueva: ' + f[2], 'Llegada ' + fecha_(String(f[5]).slice(0, 10)) + ', ' + (f[7] || '?') + ' noche(s).', 4, 'house'); n++;
      });
    }
    p.setProperty('NTFY_SOL_FILA', String(us));
    return n ? n + ' aviso(s) enviados' : 'Sin novedades';
  } catch (e) { return 'Error: ' + e.message; }
  finally { lock.releaseLock(); }
}

/** Ejecutar UNA vez desde el editor: crea el disparador de 5 minutos y toma "ahora" como punto de partida (no avisa de lo anterior). */
function instalarAvisos() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'avisosNuevos') ScriptApp.deleteTrigger(t); });
  var p = PropertiesService.getScriptProperties();
  p.setProperty('NTFY_WA_FILA', String(waMensajesHoja_().getLastRow()));
  p.setProperty('NTFY_SOL_FILA', String(SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0].getLastRow()));
  ScriptApp.newTrigger('avisosNuevos').timeBased().everyMinutes(5).create();
  return 'Avisos instalados: se revisa cada 5 minutos.' + (prop_('TELEGRAM_CHAT_ID') ? '' : ' ATENCION: falta configurar Telegram (telegramConfigurar).');
}

/** Para probar a mano: manda UN aviso de prueba al telefono y escribe en el registro la respuesta exacta de Telegram. */
function pruebaAviso() {
  var r = avisoEnviar_('BCG: prueba', 'Si ves esto en el telefono, los avisos funcionan.', 4);
  var out = r.ok ? 'Aviso de prueba enviado (Telegram respondio ' + r.code + ')' : 'NO se pudo enviar: ' + (r.error || ('Telegram respondio ' + r.code + ' ' + r.cuerpo));
  Logger.log(out);
  Logger.log('TELEGRAM_TOKEN cargado: ' + (prop_('TELEGRAM_TOKEN') ? 'si' : 'no') + ' / TELEGRAM_CHAT_ID cargado: ' + (prop_('TELEGRAM_CHAT_ID') ? 'si' : 'no'));
  return out;
}
