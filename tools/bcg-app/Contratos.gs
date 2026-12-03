/**
 * Bela Cembalo Group - App de contratos (Etapa 1)
 * Corre en la cuenta casabelacembalo@gmail.com (Apps Script).
 *
 * Propiedades del script (Configuración del proyecto > Propiedades del script):
 *   ZOHO_DC             com | eu | com.au | in | jp   (la terminacion de tu Zoho)
 *   ZOHO_CLIENT_ID      (del Self Client)
 *   ZOHO_CLIENT_SECRET  (del Self Client)
 *   ZOHO_CODE           (codigo temporal del Self Client, solo para canjearCodigo)
 *   ZOHO_REFRESH_TOKEN  (lo guarda canjearCodigo solo)
 *   MODO_PRUEBA         1 = no envia nada, solo muestra lo que haria | 0 = envia de verdad
 */

var CONTRATOS_ROOT = '1HhOVfef30eVxVx6SbW-Zs3X4whIkPWmc';
var PLANTILLAS = {
  es: { id: '642859000000080116', huesped: '642859000000080129', erika: '642859000000080131' },
  pt: { id: '642859000000080133', huesped: '642859000000080146', erika: '642859000000080148' },
  en: { id: '642859000000080150', huesped: '642859000000080163', erika: '642859000000080165' }
};
var ERIKA = { nombre: 'Erika Bela Silveira', email: 'casabelacembalo+erika@gmail.com' };
var ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

/* ---------- Acceso a Zoho ---------- */

// Ejecutar UNA vez despues de pegar ZOHO_CODE en las propiedades.
function canjearCodigo() {
  var dc = prop_('ZOHO_DC');
  var r = UrlFetchApp.fetch('https://accounts.zoho.' + dc + '/oauth/v2/token', {
    method: 'post', muteHttpExceptions: true,
    payload: {
      grant_type: 'authorization_code',
      client_id: prop_('ZOHO_CLIENT_ID'),
      client_secret: prop_('ZOHO_CLIENT_SECRET'),
      code: prop_('ZOHO_CODE')
    }
  });
  var j = JSON.parse(r.getContentText());
  if (!j.refresh_token) throw new Error('Zoho respondio: ' + r.getContentText());
  PropertiesService.getScriptProperties().setProperty('ZOHO_REFRESH_TOKEN', j.refresh_token);
  PropertiesService.getScriptProperties().deleteProperty('ZOHO_CODE');
  return 'Listo: acceso a Zoho guardado.';
}

function zohoToken_() {
  var cache = CacheService.getScriptCache();
  var t = cache.get('zoho_at');
  if (t) return t;
  var r = UrlFetchApp.fetch('https://accounts.zoho.' + prop_('ZOHO_DC') + '/oauth/v2/token', {
    method: 'post', muteHttpExceptions: true,
    payload: {
      grant_type: 'refresh_token',
      client_id: prop_('ZOHO_CLIENT_ID'),
      client_secret: prop_('ZOHO_CLIENT_SECRET'),
      refresh_token: prop_('ZOHO_REFRESH_TOKEN')
    }
  });
  var j = JSON.parse(r.getContentText());
  if (!j.access_token) throw new Error('Token Zoho: ' + r.getContentText());
  cache.put('zoho_at', j.access_token, 3000);
  return j.access_token;
}

function zoho_(path, method, payload) {
  var opt = { method: method || 'get', muteHttpExceptions: true,
    headers: { Authorization: 'Zoho-oauthtoken ' + zohoToken_() } };
  if (payload) opt.payload = payload;
  var r = UrlFetchApp.fetch('https://sign.zoho.' + prop_('ZOHO_DC') + '/api/v1/' + path, opt);
  return JSON.parse(r.getContentText());
}

// Prueba rapida: lista los ultimos pedidos. Sirve para verificar que el acceso funciona.
function probarZoho() {
  var j = zoho_('requests?data=' + encodeURIComponent(JSON.stringify({ page_context: { row_count: 3, start_index: 1 } })));
  Logger.log(JSON.stringify(j).slice(0, 800));
}

/* ---------- Codigo de reserva ---------- */

function codigoExiste_(cod) {
  var it = DriveApp.getFolderById(CONTRATOS_ROOT).searchFolders("title contains '" + cod + "'");
  if (it.hasNext()) return true;
  var q = 'requests?data=' + encodeURIComponent(JSON.stringify({
    page_context: { row_count: 10, start_index: 1, search_columns: { request_name: cod } } }));
  var j = zoho_(q);
  return !!(j.requests && j.requests.length);
}

function generarCodigo_(anio) {
  for (var i = 0; i < 20; i++) {
    var s = '';
    for (var k = 0; k < 4; k++) s += ALFABETO.charAt(Math.floor(Math.random() * ALFABETO.length));
    var cod = 'CBC-' + anio + '-' + s;
    if (!codigoExiste_(cod)) return cod;
  }
  throw new Error('No se pudo generar un codigo unico');
}

/* ---------- Montos y formato ---------- */

// Telefono con + y solo digitos (ej. +16672041266)
function telFmt_(t) {
  var d = String(t || '').replace(/[^\d]/g, '');
  return d ? '+' + d : '';
}

function usd_(n) { return 'US$ ' + n.toFixed(2).replace('.', ','); }
function fecha_(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

function montos_(estadia) {
  var limpieza = 60, total = estadia + limpieza, sena = total / 2, saldo = total / 2, deposito = total * 0.2;
  return { estadia: estadia, limpieza: limpieza, total: total, sena: sena, saldo: saldo,
    deposito: deposito, pagoFinal: saldo + deposito,
    ret0: 0, ret20: sena * 0.2, ret30: sena * 0.3, ret50: sena * 0.5 };
}

/* ---------- Enviar contrato ---------- */
/**
 * s = { nombre, email, tel, idioma:'es'|'en'|'pt', ci:'AAAA-MM-DD', co:'AAAA-MM-DD',
 *       noches, huespedes, estadia (numero en USD, sin limpieza) }
 */
function enviarContrato(s) {
  var prueba = prop_('MODO_PRUEBA') !== '0';
  var pl = PLANTILLAS[s.idioma] || PLANTILLAS.es;
  var cod = generarCodigo_(s.ci.slice(0, 4));
  var m = montos_(Number(s.estadia));
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');

  var campos = {
    codigo_reserva: cod, fecha_firma: fecha_(hoy),
    huesped_nombre: s.nombre, huesped_email: s.email, huesped_telefono: telFmt_(s.tel),
    checkin: fecha_(s.ci), checkout: fecha_(s.co), noches: String(s.noches),
    max_personas: String(s.huespedes),
    precio_estadia: usd_(m.estadia), limpieza: usd_(m.limpieza), precio_total: usd_(m.total),
    sena: usd_(m.sena), saldo: usd_(m.saldo), deposito: usd_(m.deposito), pago_final: usd_(m.pagoFinal),
    ret_0: usd_(m.ret0), ret_20: usd_(m.ret20), ret_30: usd_(m.ret30), ret_50: usd_(m.ret50),
    aclaracion: ''
  };

  var data = { templates: {
    request_name: 'Contrato ' + cod + ' - ' + s.nombre,
    notes: '', expiration_days: 15, reminder_period: 5, email_reminders: true,
    field_data: { field_text_data: campos },
    actions: [
      { action_id: pl.huesped, recipient_name: s.nombre, recipient_email: s.email,
        language: s.idioma, verify_recipient: false },
      { action_id: pl.erika, recipient_name: ERIKA.nombre, recipient_email: ERIKA.email,
        language: 'es', verify_recipient: false }
    ]
  } };

  if (prueba) return { modo: 'PRUEBA (no se envio nada)', codigo: cod, campos: campos, data: data };

  var r = zoho_('templates/' + pl.id + '/createdocument', 'post',
    { data: JSON.stringify(data), is_quicksend: 'true' });
  return { modo: 'REAL', codigo: cod, zoho: r };
}

/* ---------- Mensaje al huesped (con enlace a Mis reservas) ---------- */

function mensajeHuesped_(s, cod) {
  var link = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  var t = {
    es: 'Hola ' + s.nombre + ', te enviamos el contrato de tu reserva ' + cod + '. Podes ver el estado en: ' + link,
    en: 'Hi ' + s.nombre + ', we sent you the contract for your booking ' + cod + '. You can follow its status here: ' + link,
    pt: 'Ola ' + s.nombre + ', enviamos o contrato da sua reserva ' + cod + '. Voce pode acompanhar o estado aqui: ' + link
  };
  return t[s.idioma] || t.es;
}

// Prueba sin tocar nada: ejecutar desde el editor y mirar el registro.
function pruebaEnviar() {
  var r = enviarContrato({ nombre: 'Prueba Huesped', email: 'casabelacembalo@gmail.com', tel: '+59899000000',
    idioma: 'es', ci: '2027-08-10', co: '2027-08-15', noches: 5, huespedes: 4, estadia: 824 });
  Logger.log(JSON.stringify(r, null, 2));
}

/* ---------- Envio desde el panel ---------- */
function accionEnviarContrato_(s) {
  var r = enviarContrato(s);
  var real = r.modo === 'REAL';
  var ok = !real || (r.zoho && r.zoho.code === 0);
  var asunto = { es: 'Tu contrato - Casa Bela Cembalo', en: 'Your contract - Casa Bela Cembalo', pt: 'Seu contrato - Casa Bela Cembalo' };
  if (real && ok) {
    guardarReserva_(r.codigo, s);
    GmailApp.sendEmail(s.email, asunto[s.idioma] || asunto.es, mensajeHuesped_(s, r.codigo),
      { name: 'Casa Bela Cembalo - Atlantida' });
  }
  return { ok: ok, modo: r.modo, codigo: r.codigo,
    mensajeHuesped: mensajeHuesped_(s, r.codigo), zoho: real ? r.zoho : undefined };
}

/* ---------- Carpeta del huesped y archivo de la reserva (lo lee Mis reservas) ---------- */
function guardarReserva_(cod, s) {
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  var raiz = DriveApp.getFolderById(CONTRATOS_ROOT);
  var nombreCarpeta = cod + ' - ' + s.nombre;
  var it = raiz.getFoldersByName(nombreCarpeta);
  var carpeta = it.hasNext() ? it.next() : raiz.createFolder(nombreCarpeta);
  var pend = { estado: 'pendiente', fecha: '' };
  var datos = {
    codigo: cod, llegada: s.ci, salida: s.co, noches: Number(s.noches), huespedes: Number(s.huespedes),
    nombre: s.nombre, email: s.email, telefono: telFmt_(s.tel), idioma: s.idioma, estadia: Number(s.estadia),
    etapas: {
      solicitud: { estado: 'hecho', fecha: hoy },
      contrato: pend, sena: pend, pago_final: pend, llegada: pend, salida: pend
    }
  };
  var existentes = carpeta.getFilesByName(cod + '.json');
  if (existentes.hasNext()) existentes.next().setContent(JSON.stringify(datos, null, 2));
  else carpeta.createFile(cod + '.json', JSON.stringify(datos, null, 2), MimeType.PLAIN_TEXT);
  return carpeta.getUrl();
}

/* ---------- Contrato Firmado ---------- */
var CLIENTES_SHEET = '1XQDnPaMtF6NJlZkSnxzseTpWC29ovnC0J4pkDBpTKKs';

function buscarContratoZoho_(cod) {
  var q = 'requests?data=' + encodeURIComponent(JSON.stringify({
    page_context: { row_count: 10, start_index: 1, search_columns: { request_name: 'Contrato ' + cod } } }));
  var j = zoho_(q);
  var l = (j.requests || []).filter(function (r) { return String(r.request_name).indexOf(cod) >= 0; });
  return l[0] || null;
}

// Devuelve la lista de PDFs que entrega Zoho (si viene un ZIP, los PDFs de adentro ordenados por nombre).
function descargarPdfsZoho_(path) {
  var r = UrlFetchApp.fetch('https://sign.zoho.' + prop_('ZOHO_DC') + '/api/v1/' + path,
    { headers: { Authorization: 'Zoho-oauthtoken ' + zohoToken_() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Zoho no entrego el archivo (' + path + '): HTTP ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
  var b = r.getBlob(), by = b.getBytes();
  if (by.length > 3 && by[0] === 0x50 && by[1] === 0x4B) {   // "PK" = ZIP
    var pdfs = Utilities.unzip(b.setContentType('application/zip')).filter(function (x) { return /\.pdf$/i.test(x.getName()); });
    pdfs.sort(function (a, c) { return a.getName() < c.getName() ? -1 : a.getName() > c.getName() ? 1 : 0; });
    if (!pdfs.length) throw new Error('El ZIP de Zoho no trae ningun PDF (' + path + ')');
    return pdfs;
  }
  if (String.fromCharCode(by[0], by[1], by[2], by[3]) !== '%PDF')
    throw new Error('Zoho no entrego un PDF (' + path + '): ' + r.getContentText().slice(0, 200));
  return [b];
}

function descargarZoho_(path, nombre) { return descargarPdfsZoho_(path)[0].setName(nombre); }

function carpetaDe_(cod) {
  var it = DriveApp.getFolderById(CONTRATOS_ROOT).searchFolders("title contains '" + cod + "'");
  return it.hasNext() ? it.next() : null;
}

function guardarCliente_(d, cod) {
  var sh = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Clientes');
  var v = sh.getDataRange().getValues(), email = String(d.email || '').toLowerCase(), fila = -1, max = 0;
  for (var i = 1; i < v.length; i++) {
    var m = /^CBC-(\d+)$/.exec(String(v[i][0])); if (m) max = Math.max(max, Number(m[1]));
    if (email && String(v[i][3]).toLowerCase() === email) fila = i + 1;
  }
  if (fila > 0) { sh.getRange(fila, 12, 1, 2).setValues([[d.nacionalidad || '', d.domicilio || '']]); return 'actualizado'; }
  var tel = telFmt_(d.telefono), id = 'CBC-' + ('000' + (max + 1)).slice(-3);
  var nueva = [id, d.nombre || '', "'" + tel, d.email || '', '', tel.slice(-4), 'Contrato directo ' + cod, '', '', '', 'Futuro', d.nacionalidad || '', d.domicilio || ''];
  sh.getRange(v.length + 1, 1, 1, nueva.length).setNumberFormat('@').setValues([nueva]);
  return 'agregado como ' + id;
}

/** a = { codigo }. En modo prueba solo lee Zoho y informa; no guarda nada. */
function contratoFirmado(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var rq = buscarContratoZoho_(cod);
  if (!rq) return { ok: false, error: 'No encontre el contrato ' + cod + ' en Zoho.' };
  var firmantes = (rq.actions || rq.recipients || []).map(function (x) { return { nombre: x.recipient_name, estado: x.action_status || x.status }; });
  if (rq.request_status !== 'completed') return { ok: true, firmado: false, estado: rq.request_status, firmantes: firmantes };

  var fd = zoho_('requests/' + rq.request_id + '/fielddata');
  var acts = (fd.document_form_data && fd.document_form_data.actions) || [], datos = {};
  acts.forEach(function (ac) { (ac.fields || []).forEach(function (f) {
    if (f.field_label === 'Documento') datos.documento = f.field_value;
    if (f.field_label === 'Nacionalidad') datos.nacionalidad = f.field_value;
    if (f.field_label === 'Domicilio') datos.domicilio = f.field_value;
  }); });
  var out = { ok: true, firmado: true, modo: prueba ? 'PRUEBA' : 'REAL', firmantes: firmantes, datos: datos, guardado: false };

  // PDFs del ZIP de Zoho: el 1ro es el contrato; los siguientes son los documentos de identidad que subio el huesped.
  var pdfs = descargarPdfsZoho_('requests/' + rq.request_id + '/pdf');
  var nContrato = 'Contrato firmado ' + cod + '.pdf', nCert = 'Certificado contrato ' + cod + '.pdf';
  var previstos = [nContrato];
  for (var k = 1; k < pdfs.length; k++)
    previstos.push('Documento de identidad ' + cod + (k > 1 ? ' (' + k + ')' : '') + '.pdf');
  previstos.push(nCert);
  out.archivos = previstos;
  if (prueba) return out;

  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  pdfs.forEach(function (blob, idx) {
    var nom = previstos[idx];
    if (!carpeta.getFilesByName(nom).hasNext()) carpeta.createFile(blob.setName(nom));
  });
  if (!carpeta.getFilesByName(nCert).hasNext())
    carpeta.createFile(descargarZoho_('requests/' + rq.request_id + '/completioncertificate', nCert));
  var it = carpeta.getFilesByName(cod + '.json'), cli = '';
  if (it.hasNext()) {
    var f = it.next(), j = JSON.parse(f.getBlob().getDataAsString());
    j.etapas = j.etapas || {}; j.etapas.contrato = { estado: 'hecho', fecha: hoy };
    j.huesped = datos; f.setContent(JSON.stringify(j, null, 2));
    cli = guardarCliente_({ nombre: j.nombre, email: j.email, telefono: j.telefono, nacionalidad: datos.nacionalidad, domicilio: datos.domicilio }, cod);
  }
  out.guardado = true; out.cliente = cli;
  return out;
}

// Prueba de descargas: baja el PDF firmado y el certificado, informa tamano y NO los guarda en Drive.
function pruebaDescargas() {
  var cod = 'CBC-2026-533C', rq = buscarContratoZoho_(cod);
  if (!rq) { Logger.log('No encontre el contrato'); return; }
  var a = descargarZoho_('requests/' + rq.request_id + '/pdf', 'x.pdf');
  Logger.log('PDF firmado: ' + a.getBytes().length + ' bytes');
  var b = descargarZoho_('requests/' + rq.request_id + '/completioncertificate', 'y.pdf');
  Logger.log('Certificado: ' + b.getBytes().length + ' bytes');
}

/* ---------- Reserva confirmada (a mano desde el panel) ---------- */

function idClientePorEmail_(ss, email) {
  var v = ss.getSheetByName('Clientes').getDataRange().getValues(), h = v[0], ie = h.indexOf('Email'), ii = h.indexOf('ID cliente');
  email = String(email || '').toLowerCase();
  for (var i = 1; i < v.length; i++) if (email && String(v[i][ie]).toLowerCase() === email) return String(v[i][ii]);
  return '';
}

function filaEnColumna_(sh, col, valor) {
  var n = sh.getLastRow(); if (n < 1) return 0;
  var v = sh.getRange(1, col, n, 1).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][0]) === valor) return i + 1;
  return 0;
}

/** a = { codigo }. Requiere Contrato Firmado hecho. En modo prueba solo informa; no escribe nada. */
function reservaConfirmada(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName(cod + '.json');
  if (!it.hasNext()) return { ok: false, error: 'No encontre ' + cod + '.json en la carpeta.' };
  var f = it.next(), j = JSON.parse(f.getBlob().getDataAsString()), et = j.etapas || {};
  if (!et.contrato || et.contrato.estado !== 'hecho')
    return { ok: false, error: 'Primero hay que marcar Contrato Firmado: el contrato de ' + cod + ' todavia no figura como firmado.' };

  var total = Number(j.estadia) + 60;
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET);
  var est = ss.getSheetByName('Estadias'), bl = ss.getSheetByName('Bloqueos directos');
  var yaSena = !!(et.sena && et.sena.estado === 'hecho');
  var yaEst = filaEnColumna_(est, 1, cod) > 0;
  var yaBl = !!bl && filaEnColumna_(bl, 1, cod) > 0;

  var previstos = [];
  previstos.push(yaSena ? 'Seña: ya estaba marcada en ' + cod + '.json' : 'Marcar la seña como hecha en ' + cod + '.json (Mis reservas)');
  previstos.push(yaEst ? 'Reservas (Estadias): ya existe la fila de ' + cod
    : 'Agregar a Reservas (Estadias): ' + j.nombre + ', ' + fecha_(j.llegada) + ' a ' + fecha_(j.salida) + ', ' + j.noches + ' noches, total ' + usd_(total) + ', Confirmada');
  previstos.push(yaBl ? 'Bloqueos directos: ya estaba ' + cod
    : 'Anotar el bloqueo ' + fecha_(j.llegada) + ' a ' + fecha_(j.salida) + ' en la pestaña "Bloqueos directos"');
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;

  if (!yaEst) {
    var h = est.getRange(1, 1, 1, est.getLastColumn()).getValues()[0];
    var d = {
      'Código Airbnb': cod, 'ID cliente': idClientePorEmail_(ss, j.email), 'Huésped': j.nombre,
      'Ingreso': j.llegada, 'Salida': j.salida, 'Noches': String(j.noches), 'Huéspedes': String(j.huespedes),
      'Total pagado huésped USD': '$' + total.toFixed(2).replace('.', ','),
      'Neto anfitrión esperado USD': '$' + total.toFixed(2).replace('.', ','),
      'Estado reserva': 'Confirmada', 'Fuente': 'Contrato directo', 'Observaciones': 'Contrato ' + cod,
      'Fecha de reserva': hoy, 'Fuente fecha reserva': 'Reserva confirmada en el panel'
    };
    var fila = h.map(function (n) { return d[n] !== undefined ? d[n] : ''; });
    est.getRange(est.getLastRow() + 1, 1, 1, fila.length).setNumberFormat('@').setValues([fila]);
  }
  if (!yaBl) {
    if (!bl) { bl = ss.insertSheet('Bloqueos directos'); bl.getRange(1, 1, 1, 3).setValues([['Código', 'Desde', 'Hasta']]); }
    bl.getRange(bl.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[cod, j.llegada, j.salida]]);
  }
  if (!yaSena) {
    j.etapas = et; j.etapas.sena = { estado: 'hecho', fecha: hoy };
    f.setContent(JSON.stringify(j, null, 2));
  }
  out.guardado = true;
  return out;
}

/* ---------- Pago completo recibido (a mano desde el panel) ---------- */

/** a = { codigo }. Requiere Reserva confirmada hecha. En modo prueba solo informa; no escribe nada. */
function pagoCompleto(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName(cod + '.json');
  if (!it.hasNext()) return { ok: false, error: 'No encontre ' + cod + '.json en la carpeta.' };
  var f = it.next(), j = JSON.parse(f.getBlob().getDataAsString()), et = j.etapas || {};
  if (!et.sena || et.sena.estado !== 'hecho')
    return { ok: false, error: 'Primero hay que marcar Reserva confirmada: la seña de ' + cod + ' todavia no figura como recibida.' };

  var total = Number(j.estadia) + 60, deposito = total * 0.2;
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  var est = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Estadias');
  var fila = filaEnColumna_(est, 1, cod);
  if (!fila) return { ok: false, error: 'No encuentro la fila de ' + cod + ' en Estadias. Confirmá la reserva primero.' };
  var h = est.getRange(1, 1, 1, est.getLastColumn()).getValues()[0];
  var cBanco = h.indexOf('Banco acreditado') + 1, cObs = h.indexOf('Observaciones') + 1;
  if (!cBanco || !cObs) return { ok: false, error: 'No encuentro las columnas Banco acreditado / Observaciones en Estadias.' };
  var banco = String(est.getRange(fila, cBanco).getValue()), obs = String(est.getRange(fila, cObs).getValue());

  var yaPago = !!(et.pago_final && et.pago_final.estado === 'hecho');
  var yaBanco = /^s[ií]/i.test(banco);
  var yaObs = obs.indexOf('Pago completo recibido') >= 0;
  var textoBanco = 'Sí ' + hoy + ' US$ ' + total.toFixed(2);
  var textoObs = 'Pago completo recibido ' + hoy + ' (incluye depósito en garantía ' + usd_(deposito) + ')';

  var previstos = [];
  previstos.push(yaPago ? 'Pago final: ya estaba marcado en ' + cod + '.json' : 'Marcar el pago final como hecho en ' + cod + '.json (Mis reservas)');
  previstos.push(yaBanco ? 'Estadias: "Banco acreditado" ya dice "' + banco + '"' : 'Estadias: completar "Banco acreditado" con "' + textoBanco + '"');
  previstos.push(yaObs ? 'Estadias: la nota de pago ya estaba en Observaciones' : 'Estadias: agregar en Observaciones "' + textoObs + '"');
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;

  if (!yaBanco) est.getRange(fila, cBanco).setNumberFormat('@').setValue(textoBanco);
  if (!yaObs) est.getRange(fila, cObs).setNumberFormat('@').setValue(obs ? obs + ' · ' + textoObs : textoObs);
  if (!yaPago) {
    j.etapas = et; j.etapas.pago_final = { estado: 'hecho', fecha: hoy };
    f.setContent(JSON.stringify(j, null, 2));
  }
  out.guardado = true;
  return out;
}

// Pruebas desde el editor (usar solo con un contrato ya firmado).
function pruebaFirmado() {
  Logger.log(JSON.stringify(contratoFirmado({ codigo: 'CBC-2026-533C' }), null, 2));
}

// Corre Contrato Firmado en REAL solo para este caso y restaura MODO_PRUEBA al terminar.
function pruebaFirmadoReal() {
  var props = PropertiesService.getScriptProperties();
  var anterior = props.getProperty('MODO_PRUEBA');
  try {
    props.setProperty('MODO_PRUEBA', '0');
    Logger.log(JSON.stringify(contratoFirmado({ codigo: 'CBC-2026-533C' }), null, 2));
  } finally {
    if (anterior === null) props.deleteProperty('MODO_PRUEBA');
    else props.setProperty('MODO_PRUEBA', anterior);
  }
}

function pruebaReservaConfirmada() {
  Logger.log(JSON.stringify(reservaConfirmada({ codigo: 'CBC-2026-533C' }), null, 2));
}

// Corre Reserva confirmada en REAL solo para este caso y restaura MODO_PRUEBA al terminar.
function pruebaReservaConfirmadaReal() {
  var props = PropertiesService.getScriptProperties();
  var anterior = props.getProperty('MODO_PRUEBA');
  try {
    props.setProperty('MODO_PRUEBA', '0');
    Logger.log(JSON.stringify(reservaConfirmada({ codigo: 'CBC-2026-533C' }), null, 2));
  } finally {
    if (anterior === null) props.deleteProperty('MODO_PRUEBA');
    else props.setProperty('MODO_PRUEBA', anterior);
  }
}

function pruebaPagoCompleto() {
  Logger.log(JSON.stringify(pagoCompleto({ codigo: 'CBC-2026-533C' }), null, 2));
}
