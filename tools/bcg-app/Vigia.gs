/**
 * Vigia de disparadores (4/12/2026). Solo avisa al dueno por mail; no toca reservas ni manda nada a huespedes.
 * Cada tarea automatica anota "corri OK" (o el error) en las Propiedades del script. Una vez por hora el vigia
 * revisa: (1) si la ultima corrida fallo; (2) si la tarea no corre hace mas tiempo del esperado.
 * Manda como mucho UN mail por dia (con todo lo que esta mal). Si todo esta bien, no manda nada ni deja registro.
 */
var VIGIA_TAREAS = [
  { id: 'instrucciones', nombre: 'Instrucciones de check-in/check-out (revisarInstrucciones)', maxHoras: 3 },
  { id: 'resenas', nombre: 'Recordatorios de resena', maxHoras: 3 },
  { id: 'airbnb', nombre: 'Sincronizacion con Airbnb (airbnbPasada_)', maxHoras: 1 },
  { id: 'respaldo', nombre: 'Respaldo semanal (respaldoSemanal)', maxHoras: 192 },
  { id: 'tipocambio', nombre: 'Tipo de cambio mensual (tipoCambioActualizar)', maxHoras: 840 }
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
      if (isNaN(okT) || erT > okT) { out.push('FALLO: ' + t.nombre + '\n   Error: ' + er.slice(i + 1) + '\n   Hora: ' + er.slice(0, i)); return; }
    }
    if (!ok) return;   // todavia no se instalo el vigia para esta tarea
    var horas = (ahora - okT) / 3600000;
    if (horas > t.maxHoras) {
      out.push('NO CORRE: ' + t.nombre + '\n   Ultima corrida correcta: ' + ok + ' (hace ' + (horas < 48 ? Math.round(horas) + ' horas' : Math.round(horas / 24) + ' dias') + ')');
    }
  });
  return out;
}

/** Disparador horario. */
function vigia() {
  var ahora = new Date(), problemas = vigiaProblemas_(ahora);
  if (!problemas.length) return 'Todo en orden';
  var p = PropertiesService.getScriptProperties();
  var hoy = Utilities.formatDate(ahora, 'America/Montevideo', 'yyyy-MM-dd');
  if (p.getProperty('VIGIA_AVISO') === hoy) return 'Hay problemas, ya se aviso hoy';
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: ' + problemas.length + ' tarea(s) automatica(s) con problemas',
    problemas.join('\n\n') +
    '\n\nQue hacer: abri Apps Script (proyecto BCG App) > Ejecuciones y mira la ultima corrida de esa funcion. Si no entendes el error, copiaselo a Claude en la charla del proyecto.' +
    '\n\n(Este aviso llega como maximo una vez por dia mientras el problema siga.)');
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
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: prueba del vigia',
    problemas.length ? 'Problemas ahora:\n\n' + problemas.join('\n\n') : 'Prueba del vigia: todas las tareas automaticas estan en orden.');
  return problemas.length ? problemas.length + ' problema(s) en el mail de prueba' : 'Todo en orden (mail de prueba enviado)';
}
