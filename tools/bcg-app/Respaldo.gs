/* ===== Respaldo semanal de la planilla de clientes (Hoy + Respaldos) =====
   Copia la planilla de clientes a la carpeta "Respaldos BCG" de Drive cada domingo,
   conserva las ultimas 8 copias y anota cada intento en la pestana "Respaldos".
   Si falla, manda un mail al duenio. Se instala una vez con instalarRespaldo(). */
var RESP_CARPETA = 'Respaldos BCG';
var RESP_HOJA = 'Respaldos';
var RESP_MAX = 8;
var RESP_PREFIJO = 'Respaldo Clientes ';
var RESP_PREFIJO_GASTOS = 'Respaldo Gastos CBC ';

function respaldoCarpeta_() {
  var it = DriveApp.getFoldersByName(RESP_CARPETA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(RESP_CARPETA);
}

function respaldoHoja_(ss) {
  var sh = ss.getSheetByName(RESP_HOJA);
  if (!sh) {
    sh = ss.insertSheet(RESP_HOJA);
    sh.getRange(1, 1, 1, 4).setValues([['Fecha', 'Estado', 'Archivo', 'Detalle']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function respaldoRegistrar_(estado, archivo, detalle) {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET);
  var sh = respaldoHoja_(ss);
  var f = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd HH:mm');
  sh.appendRow(["'" + f, estado, archivo || '', detalle || '']);
  var n = sh.getLastRow();
  if (n > 61) sh.deleteRows(2, n - 61);
}

function respaldoLimpiar_(carpeta, prefijo) {
  var lista = [], it = carpeta.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf(prefijo || RESP_PREFIJO) === 0) lista.push(f);
  }
  lista.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  var borradas = 0;
  for (var i = RESP_MAX; i < lista.length; i++) { lista[i].setTrashed(true); borradas++; }
  return borradas;
}

function respaldoSemanal() {
  var nombre = '';
  try {
    var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    var carpeta = respaldoCarpeta_();
    var lista = [{ id: CLIENTES_SHEET, pre: RESP_PREFIJO }, { id: GASTOS_SHEET, pre: RESP_PREFIJO_GASTOS }], fallas = [];
    lista.forEach(function (it) {
      nombre = it.pre + hoy;
      try {
        if (carpeta.getFilesByName(nombre).hasNext()) { respaldoRegistrar_('OK', nombre, 'Ya existia la copia de hoy'); return; }
        DriveApp.getFileById(it.id).makeCopy(nombre, carpeta);
        var borradas = respaldoLimpiar_(carpeta, it.pre);
        respaldoRegistrar_('OK', nombre, borradas ? 'Se borraron ' + borradas + ' copia(s) vieja(s)' : '');
      } catch (e1) {
        fallas.push(nombre + ': ' + String(e1 && e1.message || e1));
        try { respaldoRegistrar_('Error', nombre, String(e1 && e1.message || e1)); } catch (_) {}
      }
    });
    if (fallas.length) throw new Error(fallas.join(' | '));
    vigiaOk_('respaldo');
  } catch (e) {
    vigiaError_('respaldo', e && e.message || e);
    var rsCuerpo = 'No se pudo copiar una planilla a Drive.\n\nDetalle: ' + String(e && e.message || e) +
      '\n\nPodes volver a probar ejecutando respaldoSemanal desde Apps Script.';
    var rsOp = {};
    try { rsOp.htmlBody = emailAvisoHtml_({ etiqueta: 'Falló', tono: 'rojo', titulo: 'Falló el respaldo semanal', cuerpo: rsCuerpo }); } catch (_) {}
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: fallo el respaldo semanal', rsCuerpo, rsOp);
  }
}

function instalarRespaldo() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'respaldoSemanal') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('respaldoSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  respaldoSemanal();
  return 'Respaldo semanal instalado (domingos 1:00 hora de Nueva York) y primera copia hecha de clientes y gastos';
}
