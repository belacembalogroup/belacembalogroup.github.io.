/**
 * Bela Cembalo Group - Servidor del panel (aplicacion web de Apps Script).
 * Implementar > Aplicacion web: Ejecutar como "Yo", Acceso "Solo yo".
 * El panel (Panel.html) habla con este codigo por google.script.run -> bridge().
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Panel')
    .setTitle('Bela Cembalo Group - Panel')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Unico punto de entrada del panel. Devuelve siempre un texto JSON.
function bridge(server, tool, argsJson, token) {
  pinVerificar_(token);
  var a = JSON.parse(argsJson || '{}');
  var out;
  if (server === 'Google Sheets' && tool === 'get_values') out = sheetGet_(a);
  else if (server === 'Google Sheets' && tool === 'update_values') out = sheetSet_(a);
  else if (server === 'Gmail' && tool === 'search_threads') out = gmailSearch_(a);
  else if (server === 'Gmail' && tool === 'get_thread') out = gmailThread_(a);
  else if (server === 'Zoho Sign' && tool === 'ZohoMCP_executeTool') out = zohoLista_();
  else if (server === 'BCG' && tool === 'enviarContrato') out = accionEnviarContrato_(a);
  else if (server === 'BCG' && tool === 'contratoFirmado') out = contratoFirmado(a);
  else if (server === 'BCG' && tool === 'reservaConfirmada') out = reservaConfirmada(a);
  else if (server === 'BCG' && tool === 'pagoCompleto') out = pagoCompleto(a);
  else if (server === 'BCG' && tool === 'instruccionesIngreso') out = instruccionesIngreso(a);
  else if (server === 'BCG' && tool === 'instruccionesEgreso') out = instruccionesEgreso(a);
  else if (server === 'BCG' && tool === 'checkinCompleto') out = checkinCompleto(a);
  else if (server === 'BCG' && tool === 'checkoutCompleto') out = checkoutCompleto(a);
  else if (server === 'BCG' && tool === 'vistaPrevia') out = vistaPreviaContrato(a);
  else if (server === 'BCG' && tool === 'guardarVistaPrevia') out = guardarVistaPrevia(a);
  else throw new Error('Operacion no disponible: ' + server + '/' + tool);
  return JSON.stringify(out);
}

// ---- Codigo de acceso (PIN de 8 digitos) ----
// Se define en Configuracion del proyecto > Propiedades del script: PANEL_PIN = 8 digitos.
// Sin PANEL_PIN el panel entra como siempre. La sesion dura 6 h (limite de CacheService).
var PIN_MAX_FALLOS = 5, PIN_BLOQUEO_SEG = 900, PIN_SESION_SEG = 21600;

function pinConfig_() { return PropertiesService.getScriptProperties().getProperty('PANEL_PIN'); }

function pinEstado() { return { requerido: !!pinConfig_() }; }

function pinVerificar_(token) {
  if (!pinConfig_()) return;
  if (!token || !CacheService.getScriptCache().get('pt_' + token)) throw new Error('PIN_REQUERIDO');
}

function pinEntrar(codigo) {
  var pin = pinConfig_();
  if (!pin) return { ok: true, token: '' };
  var c = CacheService.getScriptCache();
  var fallos = parseInt(c.get('pin_fallos') || '0', 10);
  if (fallos >= PIN_MAX_FALLOS) return { ok: false, bloqueado: true, msg: 'Demasiados intentos. Probá de nuevo en 15 minutos.' };
  if (!/^\d{8}$/.test(pin)) return { ok: false, msg: 'PANEL_PIN debe tener exactamente 8 dígitos.' };
  if (String(codigo || '') !== String(pin)) {
    fallos++;
    c.put('pin_fallos', String(fallos), PIN_BLOQUEO_SEG);
    var q = PIN_MAX_FALLOS - fallos;
    return q > 0 ? { ok: false, msg: 'Código incorrecto. Te quedan ' + q + ' intento' + (q === 1 ? '' : 's') + '.' }
                 : { ok: false, bloqueado: true, msg: 'Demasiados intentos. Probá de nuevo en 15 minutos.' };
  }
  c.remove('pin_fallos');
  var t = Utilities.getUuid() + Utilities.getUuid();
  c.put('pt_' + t, '1', PIN_SESION_SEG);
  return { ok: true, token: t };
}

function rango_(a) {
  var ss = SpreadsheetApp.openById(a.spreadsheetId), r = String(a.range), sh, ref = r;
  var i = r.lastIndexOf('!');
  if (i >= 0) {
    var nombre = r.slice(0, i).replace(/^'|'$/g, '').replace(/''/g, "'");
    sh = ss.getSheetByName(nombre); ref = r.slice(i + 1);
  }
  if (!sh) sh = ss.getSheets()[0];  // la hoja "Untitled" de Solicitudes y las de una sola pestana
  return sh.getRange(ref);
}

function sheetGet_(a) {
  var v = rango_(a).getDisplayValues();
  while (v.length && v[v.length - 1].every(function (c) { return c === ''; })) v.pop();
  return { values: v };
}

// Texto con apostrofe inicial = texto literal (igual que al tipearlo en la hoja).
function sheetSet_(a) {
  var rg = rango_(a), vals = a.values;
  var txt = vals.map(function (f) { return f.map(function (c) { return String(c).charAt(0) === "'"; }); });
  var limpio = vals.map(function (f) { return f.map(function (c) { c = String(c); return c.charAt(0) === "'" ? c.slice(1) : c; }); });
  rg = rg.offset(0, 0, limpio.length, limpio[0].length);
  rg.setNumberFormat('@').setValues(limpio);  // primero todo como texto...
  // ...y los que no llevaban apostrofe vuelven al formato automatico
  for (var r = 0; r < txt.length; r++) for (var c = 0; c < txt[r].length; c++) {
    if (!txt[r][c]) {
      var cel = rg.getCell(r + 1, c + 1);
      cel.setNumberFormat('General'); cel.setValue(limpio[r][c]);
    }
  }
  return { updatedCells: limpio.length * limpio[0].length };
}

function gmailSearch_(a) {
  var th = GmailApp.search(a.query, 0, a.pageSize || 50);
  return { threads: th.map(function (t) { return { id: t.getId() }; }) };
}

function gmailThread_(a) {
  var t = GmailApp.getThreadById(a.threadId);
  return { messages: t.getMessages().map(function (m) {
    return { id: m.getId(), date: m.getDate().toISOString(), subject: m.getSubject(), plaintextBody: m.getPlainBody() };
  }) };
}

function zohoLista_() {
  var j = zoho_('requests?data=' + encodeURIComponent(JSON.stringify({
    page_context: { row_count: 50, start_index: 1, sort_column: 'created_time', sort_order: 'DESC' } })));
  return { requests: j.requests || [] };
}


/* ===== Tipo de cambio mensual automatico (fuente: INALE) =====
 * Baja Tipo-de-Cambio-mensual.xlsx, lee el promedio de cada mes y lo guarda en la
 * pestana "Tipo de cambio" de la planilla de clientes. El panel lee de ahi.
 * Una sola vez: ejecutar instalarTipoCambio() (programa el dia 5 de cada mes).
 * Para probar a mano: ejecutar tipoCambioActualizar(). */
var TC_LIBRO = '1XQDnPaMtF6NJlZkSnxzseTpWC29ovnC0J4pkDBpTKKs';
var TC_HOJA = 'Tipo de cambio';
var TC_BASE = 'https://www.inale.org/wp-content/uploads/';
var TC_ARCHIVO = 'Tipo-de-Cambio-mensual.xlsx';

// Lee el XML de la primera hoja: columna B = año, C..N = enero..diciembre.
function tcParseHoja_(xml) {
  var out = [], filas = xml.match(/<row [^>]*>[\s\S]*?<\/row>/g) || [];
  var cols = 'CDEFGHIJKLMN';
  filas.forEach(function (f) {
    var celdas = {}, re = /<c r="([A-Z]+)\d+"([^>]*?)>(?:<f[^>]*\/>|<f[^>]*>[\s\S]*?<\/f>)?<v>([^<]*)<\/v><\/c>/g, m;
    while ((m = re.exec(f)) !== null) { if (!/ t="(s|str|inlineStr)"/.test(m[2])) celdas[m[1]] = parseFloat(m[3]); }
    var anio = celdas['B'];
    if (!(anio >= 2000 && anio <= 2100)) return;
    for (var i = 0; i < 12; i++) {
      var v = celdas[cols.charAt(i)];
      if (v > 0 && v < 1000) out.push({ a: anio, m: i + 1, v: v });
    }
  });
  return out;
}

function tcDescargar_() {
  var hoy = new Date(), probados = [];
  for (var k = 0; k < 5; k++) {
    var d = new Date(hoy.getFullYear(), hoy.getMonth() - k, 1);
    var url = TC_BASE + d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + TC_ARCHIVO;
    probados.push(url);
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() === 200) {
        var arch = Utilities.unzip(r.getBlob().setContentType('application/zip'));
        for (var i = 0; i < arch.length; i++) {
          if (arch[i].getName() === 'xl/worksheets/sheet1.xml') return { url: url, datos: tcParseHoja_(arch[i].getDataAsString()) };
        }
      }
    } catch (e) { /* prueba la ruta anterior */ }
  }
  throw new Error('No se pudo bajar el archivo. Rutas probadas: ' + probados.join(' | '));
}

function tipoCambioActualizar() {
  try {
    var r = tcDescargar_();
    var datos = r.datos.filter(function (x) { return x.a >= 2025; });
    if (datos.length < 12) throw new Error('El archivo tiene menos datos de los esperados (' + datos.length + ' meses desde 2025).');
    datos.sort(function (a, b) { return a.a - b.a || a.m - b.m; });
    var filas = [['Año', 'Mes', 'Promedio $U por US$', 'Fuente']].concat(datos.map(function (x) { return [x.a, x.m, x.v, 'INALE ' + TC_ARCHIVO]; }));
    var ss = SpreadsheetApp.openById(TC_LIBRO), sh = ss.getSheetByName(TC_HOJA) || ss.insertSheet(TC_HOJA);
    sh.getRange(1, 1, Math.max(sh.getLastRow(), filas.length), 4).clearContent();
    sh.getRange(1, 1, filas.length, 4).setValues(filas);
    var u = datos[datos.length - 1];
    Logger.log('Tipo de cambio actualizado hasta ' + u.m + '/' + u.a + ' (' + u.v + ') desde ' + r.url);
    return 'Actualizado hasta ' + u.m + '/' + u.a;
  } catch (e) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: no se pudo actualizar el tipo de cambio',
      'El panel sigue usando el ultimo valor cargado.\n\n' + e.message + '\n\nSi INALE cambio el archivo, avisale a Claude en la charla del proyecto.');
    throw e;
  }
}

function instalarTipoCambio() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tipoCambioActualizar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tipoCambioActualizar').timeBased().onMonthDay(5).atHour(8).create();
  return tipoCambioActualizar();
}
