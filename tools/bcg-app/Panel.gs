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
function bridge(server, tool, argsJson) {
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
