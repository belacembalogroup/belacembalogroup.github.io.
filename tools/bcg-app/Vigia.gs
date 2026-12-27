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
 * si todavia esta vacia no avisa) y fila "actualizado" = ultima vez que GitHub renovo calendario.js (maximo 9 h).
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
        if (!isNaN(t2) && (ahora - t2) / 3600000 > 9) {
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
