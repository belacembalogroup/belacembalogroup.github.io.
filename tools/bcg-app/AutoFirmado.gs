/**
 * AutoFirmado.gs - Contrato firmado AUTOMATICO.
 * Cada 5 minutos revisa las solicitudes con contrato enviado y sin firma registrada.
 * Si Zoho ya lo tiene firmado, hace lo mismo que el boton "Contrato Firmado" del panel:
 * guarda PDFs y certificado, guarda al cliente, avisa al huesped (una sola vez) y marca el paso.
 * Usa contratoFirmado() de CBC Codigo.gs. Solo actua si MODO_PRUEBA = 0.
 *
 * Funciones para ejecutar a mano:
 *   vistaAutoFirmado()      -> solo mira y lista lo que haria (no cambia nada)
 *   activarAutoFirmado()    -> crea la tarea de cada 5 minutos (una sola vez)
 *   desactivarAutoFirmado() -> la apaga
 */

function afPendientes_() {
  var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0];
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    var cod = String(v[i][24] || '').trim().toUpperCase();
    if (!cod) continue;
    if (v[i][21] || v[i][22]) continue;          // descartada o duplicada
    if (!v[i][13]) continue;                      // contrato todavia no enviado
    if (v[i][14]) continue;                       // contrato firmado ya registrado
    out.push({ fila: i + 1, cod: cod, nombre: String(v[i][2] || '') });
  }
  return { sh: sh, lista: out };
}

function vistaAutoFirmado() {
  var p = afPendientes_();
  Logger.log('MODO_PRUEBA=' + PropertiesService.getScriptProperties().getProperty('MODO_PRUEBA'));
  Logger.log('Pendientes de firma: ' + p.lista.length);
  p.lista.forEach(function (x) {
    var rq = buscarContratoZoho_(x.cod);
    Logger.log('Fila ' + x.fila + ' · ' + x.cod + ' · ' + x.nombre + ' · Zoho: ' + (rq ? rq.request_status : 'no encontrado'));
  });
}

function autoFirmadoPasada() { return vigiaCorrer_('autofirmado', autoFirmadoPasadaCore_); }
function autoFirmadoPasadaCore_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('MODO_PRUEBA') !== '0') return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var p = afPendientes_();
    if (!p.lista.length) return;
    var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    p.lista.forEach(function (x) {
      try {
        var r = contratoFirmado({ codigo: x.cod });
        if (!r.ok) { afAvisarUnaVez_(x.cod, 'No se pudo procesar el contrato firmado de ' + x.nombre + ' (' + x.cod + '): ' + (r.error || 'error')); return; }
        if (!r.firmado || !r.guardado) return;   // todavia sin firmar
        var celda = p.sh.getRange(x.fila, 15);
        celda.setNumberFormat('@'); celda.setValue(hoy);
        if (r.aviso && r.aviso.atencion) afAvisarUnaVez_(x.cod + '-aviso', 'Contrato firmado de ' + x.nombre + ' (' + x.cod + '): ' + r.aviso.atencion);
      } catch (e) { afAvisarUnaVez_(x.cod, 'Error en firma automatica de ' + x.nombre + ' (' + x.cod + '): ' + e.message); }
    });
  } finally { lock.releaseLock(); }
}

// Avisa al dueno por email una sola vez por problema (no cada 5 minutos).
function afAvisarUnaVez_(clave, texto) {
  var props = PropertiesService.getScriptProperties(), k = 'AF_AVISO_' + clave;
  if (props.getProperty(k)) return;
  props.setProperty(k, '1');
  try { GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'ATENCION - Contrato firmado automatico', texto); } catch (e) {}
  Logger.log('ATENCION: ' + texto);
}

function activarAutoFirmado() {
  desactivarAutoFirmado();
  ScriptApp.newTrigger('autoFirmadoPasada').timeBased().everyMinutes(5).create();
  Logger.log('Tarea creada: autoFirmadoPasada cada 5 minutos.');
}

function desactivarAutoFirmado() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'autoFirmadoPasada') ScriptApp.deleteTrigger(t);
  });
}
