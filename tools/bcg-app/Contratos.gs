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
  // v10 (18/12/2026): la fila «Datos para el pago» se llena con los campos medios_pago_1..4 (antes la línea de Prex era fija en el PDF; v9 = 080116 / 080133 / 080150)
  es: { id: '642859000000126177', huesped: '642859000000126190', erika: '642859000000128015' },
  pt: { id: '642859000000126233', huesped: '642859000000126246', erika: '642859000000129127' },
  en: { id: '642859000000126207', huesped: '642859000000126220', erika: '642859000000128027' }
};
var ERIKA = { nombre: 'Erika Bela Silveira', email: 'casabelacembalo+erika@gmail.com' };
// Mail de contacto que ve el huesped (pie de los emails, Reply-To y contrato): reservas@ en espanol y portugues, reservations@ en ingles.
// Son alias de info@. Los envios siguen saliendo de casabelacembalo@gmail.com.
var EMAIL_CONTACTO = 'reservas@belacembalogroup.com';
var EMAIL_CONTACTO_EN = 'reservations@belacembalogroup.com';
function emailContacto_(idioma) { return idioma === 'en' ? EMAIL_CONTACTO_EN : EMAIL_CONTACTO; }
var EMAIL_WA_TEL = '16672041266';
var EMAIL_ICONO_MAIL = 'https://belacembalogroup.com/atlantida/email-icon-mail.png';
var EMAIL_ICONO_WA = 'https://belacembalogroup.com/atlantida/email-icon-wa.png';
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
/** Fecha para textos internos del dueño: mismo formato unico que el huesped, en español (05 Dic 2026). */
function fecha_(iso) { return fechaEmail_(iso, 'es'); }
/** Fecha y hora de un texto o ISO (ej. de la hoja o de una propiedad) como «05 Dic 2026 18:22» en hora de Montevideo; si no se entiende, devuelve el texto tal cual. */
function fechaHora_(txt) {
  var x = String(txt || '').replace(/^'/, ''), m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(x);
  if (m && !/Z$/.test(x)) return fechaEmail_(m[1], 'es') + (m[2] ? ' ' + m[2] : '');   // ya viene en hora local: solo se reescribe
  var t = Date.parse(x);
  if (isNaN(t)) return String(txt || '');
  var d = new Date(t);
  return fechaEmail_(Utilities.formatDate(d, 'America/Montevideo', 'yyyy-MM-dd'), 'es') + ' ' + Utilities.formatDate(d, 'America/Montevideo', 'HH:mm');
}
/** Fecha en el formato unico del huesped (05 Dic 2026 / 05 Dez 2026 / Dec 05 2026), en el idioma del contrato. fecha_ queda para textos internos del dueño. */
function fechaContrato_(iso, idioma) { return fechaEmail_(iso, TEXTO_CONTRATO[idioma] ? idioma : 'es'); }

function montos_(estadia) {
  var limpieza = 60, total = estadia + limpieza, sena = total / 2, saldo = total / 2, deposito = total * 0.2;
  return { estadia: estadia, limpieza: limpieza, total: total, sena: sena, saldo: saldo,
    deposito: deposito, pagoFinal: saldo + deposito,
    ret0: 0, ret20: sena * 0.2, ret30: sena * 0.3, ret50: sena * 0.5 };
}

/* ---------- Campos del contrato (los usan el envio y la vista previa) ---------- */
function camposContrato_(s, cod) {
  var m = montos_(Number(s.estadia));
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  return {
    codigo_reserva: cod, fecha_firma: fechaContrato_(hoy, s.idioma),
    huesped_nombre: s.nombre, huesped_email: s.email, huesped_telefono: telFmt_(s.tel),
    checkin: fechaContrato_(s.ci, s.idioma), checkout: fechaContrato_(s.co, s.idioma), noches: String(s.noches),
    max_personas: String(s.huespedes),
    precio_estadia: usd_(m.estadia), limpieza: usd_(m.limpieza), precio_total: usd_(m.total),
    sena: usd_(m.sena), saldo: usd_(m.saldo), deposito: usd_(m.deposito), pago_final: usd_(m.pagoFinal),
    ret_0: usd_(m.ret0), ret_20: usd_(m.ret20), ret_30: usd_(m.ret30), ret_50: usd_(m.ret50),
    aclaracion: ''
  };
}

/* ---------- Medios de pago del contrato (hoja «Medios de pago» de la planilla de clientes) ---------- */
// Tipos: «Prex Uruguay» (nombre, cuenta), «Zelle USA» (nombre, telefono y/o email), «Internacional Banco BROU» (banco, nombre, direccion, cuenta, swift, telefono, email).
// Hasta el 18/12/2026 se llamaban Prex / Zelle / Transferencia: mpFilas_ renombra las filas viejas de la hoja. La web guarda en Solicitudes col. AE «Pago elegido» uno de estos tres nombres.
// Los datos viven solo en la planilla; se escriben en el contrato cuando se eligen al revisarlo o enviarlo.
var MP_HOJA = 'Medios de pago';
var MP_PREX = 'Prex Uruguay', MP_ZELLE = 'Zelle USA', MP_TX = 'Internacional Banco BROU';
var MP_VIEJOS = { 'Prex': MP_PREX, 'Zelle': MP_ZELLE, 'Transferencia': MP_TX };
var MP_ENC = ['ID', 'Tipo', 'Nombre', 'Cuenta o número', 'Dirección', 'Swift', 'Teléfono', 'Email', 'Activo', 'Banco'];
function mpHoja_() {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), sh = ss.getSheetByName(MP_HOJA);
  if (!sh) { sh = ss.insertSheet(MP_HOJA); sh.getRange(1, 1, 1, MP_ENC.length).setValues([MP_ENC]).setFontWeight('bold'); sh.setFrozenRows(1); }
  else if (!String(sh.getRange(1, 10).getValue()).trim()) sh.getRange(1, 10).setValue('Banco').setFontWeight('bold');
  return sh;
}
function mpFilas_() {
  var sh = mpHoja_(), n = sh.getLastRow(), out = [];
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, MP_ENC.length).getDisplayValues().forEach(function (r, i) {
    if (MP_VIEJOS[String(r[1]).trim()]) { r[1] = MP_VIEJOS[String(r[1]).trim()]; sh.getRange(i + 2, 2).setNumberFormat('@').setValue(r[1]); }   // migra los nombres viejos
    if (!r[0] || /^no$/i.test(String(r[8]).trim())) return;
    out.push({ fila: i + 2, id: r[0], tipo: r[1], nombre: r[2], cuenta: r[3], dir: r[4], swift: r[5], tel: r[6], email: r[7], banco: r[9] || '' });
  });
  return out;
}
var MPE_HOJA = 'Medios elegidos';
function mpElegidosHoja_() {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), sh = ss.getSheetByName(MPE_HOJA);
  if (!sh) { sh = ss.insertSheet(MPE_HOJA); sh.getRange(1, 1, 1, 3).setValues([['Solicitud (ingreso|email)', 'IDs de medios de pago', 'Fecha']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
/** Medios de pago que quedaron elegidos al revisar cada solicitud: { 'AAAA-MM-DD|email': [ids] } (solo los que siguen activos). */
function mpElegidos_() {
  var sh = mpElegidosHoja_(), n = sh.getLastRow(), out = {}, vivos = {};
  mpFilas_().forEach(function (m) { vivos[m.id] = true; });
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, 2).getDisplayValues().forEach(function (r) {
    var ids = String(r[1]).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return vivos[x]; });
    if (r[0] && ids.length) out[r[0]] = ids;
  });
  return out;
}
function mediosPagoLista() { return { ok: true, medios: mpFilas_(), elegidos: mpElegidos_() }; }
/** Guarda los medios elegidos al revisar el contrato de una solicitud (clave = ingreso|email en minúsculas). */
function mediosPagoElegir(a) {
  var clave = String(a.clave || '').trim().toLowerCase(), ids = (a.ids || []).map(String);
  if (!/^\d{4}-\d{2}-\d{2}\|.+/.test(clave)) return { ok: false, error: 'Falta el ingreso o el email de la solicitud.' };
  var vivos = {}; mpFilas_().forEach(function (m) { vivos[m.id] = true; });
  ids = ids.filter(function (x) { return vivos[x]; });
  if (!ids.length) return { ok: false, error: 'Tildá al menos un medio de pago.' };
  try { ['es', 'en', 'pt'].forEach(function (i) { mpWrap_(mpLineas_(ids, i)); }); } catch (e) { return { ok: false, error: e.message }; }
  return limLock_(function () {
    var sh = mpElegidosHoja_(), n = sh.getLastRow(), fila = 0;
    if (n > 1) sh.getRange(2, 1, n - 1, 1).getDisplayValues().forEach(function (r, i) { if (String(r[0]).toLowerCase() === clave) fila = i + 2; });
    if (!fila) fila = n + 1;
    sh.getRange(fila, 1, 1, 3).setNumberFormat('@').setValues([[clave, ids.join(','), Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd HH:mm')]]);
    return { ok: true, elegidos: mpElegidos_() };
  });
}
function mediosPagoGuardar(a) {
  var tipo = String(a.tipo || '').trim(), t = function (k, m) { return String(a[k] || '').trim().slice(0, m || 120); };
  if ([MP_PREX, MP_ZELLE, MP_TX].indexOf(tipo) < 0) return { ok: false, error: 'Elegí el tipo de pago.' };
  var banco = t('banco'), nombre = t('nombre'), cuenta = t('cuenta'), dir = t('dir', 200), swift = t('swift', 20), tel = t('tel', 40), email = t('email');
  if (!nombre) return { ok: false, error: 'Falta el nombre.' };
  if (tipo === MP_PREX && !cuenta) return { ok: false, error: 'Falta el número de cuenta de Prex.' };
  if (tipo === MP_ZELLE && !tel && !email) return { ok: false, error: 'En Zelle poné el teléfono, el email o los dos.' };
  if (tipo === MP_TX && !banco) return { ok: false, error: 'Falta el nombre del banco.' };
  if (tipo === MP_TX && (!cuenta || !swift)) return { ok: false, error: 'En la transferencia faltan el número de cuenta y el Swift.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'El email no parece válido.' };
  if (tipo === MP_PREX) { dir = ''; swift = ''; tel = ''; email = ''; banco = ''; }
  if (tipo === MP_ZELLE) { cuenta = ''; dir = ''; swift = ''; banco = ''; }
  return limLock_(function () {
    var sh = mpHoja_(), fila = parseInt(a.fila, 10), id;
    if (fila >= 2 && fila <= sh.getLastRow() && String(sh.getRange(fila, 1).getValue()) === String(a.id)) id = String(a.id);
    else { fila = sh.getLastRow() + 1; id = 'MP-' + Utilities.getUuid().slice(0, 6).toUpperCase(); }
    sh.getRange(fila, 1, 1, MP_ENC.length).setNumberFormat('@').setValues([[id, tipo, nombre, cuenta, dir, swift, tel, email, 'Sí', banco]]);
    return { ok: true, medios: mpFilas_() };
  });
}
function mediosPagoQuitar(a) {
  return limLock_(function () {
    var sh = mpHoja_(), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow()) || String(sh.getRange(fila, 1).getValue()) !== String(a.id)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' };
    sh.getRange(fila, 9).setNumberFormat('@').setValue('No');
    return { ok: true, medios: mpFilas_() };
  });
}
/** Una línea de contrato por medio de pago, en el idioma del contrato. */
function mpLinea_(m, idioma) {
  var TX = { es: ['Datos para el pago', 'Datos para transferencia bancaria', 'dirección', 'cuenta', 'tel.', 'Banco'],
             en: ['Payment details', 'Payment details bank transfer', 'address', 'account', 'phone', 'Bank'],
             pt: ['Dados para pagamento', 'Dados para transferência bancária', 'endereço', 'conta', 'tel.', 'Banco'] };
  var L = TX[idioma] || TX.es;
  if (m.tipo === MP_PREX) return L[0] + ' ' + m.tipo + ': ' + m.cuenta + ' - ' + m.nombre;
  if (m.tipo === MP_ZELLE) return L[0] + ' ' + m.tipo + ': ' + m.nombre + ' - ' + [m.tel, m.email].filter(Boolean).join(' / ');
  var p = [m.banco ? L[5] + ' ' + m.banco : '', m.nombre, m.dir ? L[2] + ' ' + m.dir : '', L[3] + ' ' + m.cuenta, 'Swift ' + m.swift, m.tel ? L[4] + ' ' + m.tel : '', m.email].filter(Boolean);
  return L[0] + ' ' + m.tipo + ': ' + p.join('; ');
}
/** ids = lista de IDs elegidos (o vacia). Devuelve las lineas del contrato; vacio = se usa la línea de siempre (Prex fijo). */
function mpLineas_(ids, idioma) {
  if (!ids || !ids.length) return [];
  var set = {}; ids.forEach(function (i) { set[String(i)] = true; });
  return mpFilas_().filter(function (m) { return set[m.id]; }).map(function (m) { return mpLinea_(m, idioma); });
}

/** Parte las líneas de medios de pago en renglones de a lo sumo MP_ANCHO caracteres (la fila de la plantilla de Zoho tiene MP_RENGLONES renglones). Si no entran, avisa. */
var MP_RENGLONES = 4, MP_ANCHO = 74;
function mpWrap_(lineas) {
  var out = [];
  (lineas || []).forEach(function (l) {
    var cur = '';
    String(l).split(' ').forEach(function (w) {
      if (cur && (cur + ' ' + w).length > MP_ANCHO) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
    });
    if (cur) out.push(cur);
  });
  if (out.length > MP_RENGLONES) throw new Error('Los medios de pago elegidos no entran en el contrato (máximo ' + MP_RENGLONES + ' renglones). Elegí menos medios.');
  return out;
}

/* ---------- Entrada temprana / salida tarde de una reserva (hoja «Extras reserva», clave = código de la reserva) ---------- */
var EXT_HOJA = 'Extras reserva';
var EXT_ENC = ['Reserva', 'Entrada temprana', 'Hora de entrada', 'Salida tarde', 'Hora de salida', 'Costo US$', 'Actualizado'];
function extHoja_() {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), sh = ss.getSheetByName(EXT_HOJA);
  if (!sh) { sh = ss.insertSheet(EXT_HOJA); sh.getRange(1, 1, 1, EXT_ENC.length).setValues([EXT_ENC]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
/** { ok, extras: { codigo: { et: bool, he: 'HH:MM', st: bool, hs: 'HH:MM', costo: '' } } } */
function extrasReservaLista() {
  var sh = extHoja_(), n = sh.getLastRow(), out = {};
  if (n < 2) return { ok: true, extras: out };
  sh.getRange(2, 1, n - 1, EXT_ENC.length).getDisplayValues().forEach(function (r) {
    var cod = String(r[0]).trim();
    if (!cod) return;
    out[cod] = { et: /^s[ií]/i.test(r[1]), he: r[2], st: /^s[ií]/i.test(r[3]), hs: r[4], costo: r[5] };
  });
  return { ok: true, extras: out };
}
/** a = { cod, et, he, st, hs, costo }. Sin entrada temprana, sin salida tarde y sin costo: borra la fila. */
function extrasReservaGuardar(a) {
  var cod = String(a.cod || '').trim(), et = !!a.et, st = !!a.st;
  var he = String(a.he || '').trim(), hs = String(a.hs || '').trim(), costo = String(a.costo == null ? '' : a.costo).trim().replace(',', '.');
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cod)) return { ok: false, error: 'Falta el código de la reserva.' };
  if (et && !/^([01]\d|2[0-3]):[0-5]\d$/.test(he)) return { ok: false, error: 'Poné la hora de la entrada temprana (HH:MM).' };
  if (st && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hs)) return { ok: false, error: 'Poné la hora de la salida tarde (HH:MM).' };
  if (costo !== '' && !(/^\d{1,4}(\.\d{1,2})?$/.test(costo))) return { ok: false, error: 'El costo no es válido (número en US$, por ejemplo 25).' };
  if (!et) he = '';
  if (!st) hs = '';
  return limLock_(function () {
    var sh = extHoja_(), n = sh.getLastRow(), fila = 0;
    if (n > 1) sh.getRange(2, 1, n - 1, 1).getDisplayValues().forEach(function (r, i) { if (String(r[0]).trim() === cod) fila = i + 2; });
    if (!et && !st && costo === '') {
      if (fila) sh.deleteRow(fila);
      return { ok: true, extras: extrasReservaLista().extras };
    }
    if (!fila) fila = n + 1;
    sh.getRange(fila, 1, 1, EXT_ENC.length).setNumberFormat('@').setValues([[cod, et ? 'Sí' : 'No', he, st ? 'Sí' : 'No', hs, costo, Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd HH:mm')]]);
    return { ok: true, extras: extrasReservaLista().extras };
  });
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
  var campos = camposContrato_(s, cod);
  var mpl = mpLineas_(s.medios, s.idioma);
  if (!mpl.length) throw new Error('Elegí al menos un medio de pago para el contrato.');
  var mpw = mpWrap_(mpl);   // la fila «Datos para el pago» de la plantilla v10 tiene 4 renglones
  for (var q = 0; q < MP_RENGLONES; q++) campos['medios_pago_' + (q + 1)] = mpw[q] || '';

  var embebida = prop_('FIRMA_EMBEBIDA') === '1';   // 1 = el huesped firma desde Mis reservas (Zoho no le manda su email)
  var accHuesped = { action_id: pl.huesped, recipient_name: s.nombre, recipient_email: s.email, language: s.idioma, verify_recipient: false };
  if (embebida) { accHuesped.action_type = 'SIGN'; accHuesped.is_embedded = true; }
  var data = { templates: {
    request_name: 'Contrato ' + cod + ' - ' + s.nombre,
    notes: '', expiration_days: 15, reminder_period: 5, email_reminders: true,
    field_data: { field_text_data: campos },
    actions: [
      accHuesped,
      { action_id: pl.erika, recipient_name: ERIKA.nombre, recipient_email: ERIKA.email,
        language: 'es', verify_recipient: false }
    ]
  } };

  if (prueba) return { modo: 'PRUEBA (no se envio nada)', codigo: cod, campos: campos, data: data, embebida: embebida };

  var r = zoho_('templates/' + pl.id + '/createdocument', 'post',
    { data: JSON.stringify(data), is_quicksend: 'true' });
  return { modo: 'REAL', codigo: cod, zoho: r, embebida: embebida };
}

/* ---------- Diseño de los emails al huesped ---------- */
// El logo es un PNG publicado en la web (los correos no muestran bien los SVG): atlantida/email-logo.png
var EMAIL_LOGO = 'https://belacembalogroup.com/atlantida/email-logo.png';
var EMAIL_L = {
  es: { reserva: 'Reserva', llegada: 'Llegada', salida: 'Salida', noches: 'Noches', desde: 'desde las 16:00', hasta: 'hasta las 10:00',
    dias: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], meses: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    boton: 'Ver el estado de mi reserva', pdf: 'Abrir las instrucciones (PDF)', hola: 'Hola ' },
  en: { reserva: 'Booking', llegada: 'Check-in', salida: 'Check-out', noches: 'Nights', desde: 'from 4:00 PM', hasta: 'until 10:00 AM',
    dias: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], meses: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    boton: 'Check my booking status', pdf: 'Open the instructions (PDF)', hola: 'Hi ' },
  pt: { reserva: 'Reserva', llegada: 'Check-in', salida: 'Check-out', noches: 'Noites', desde: 'a partir das 16:00', hasta: 'até as 10:00',
    dias: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], meses: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    boton: 'Ver o estado da minha reserva', pdf: 'Abrir as instruções (PDF)', hola: 'Olá ' }
};

function htmlEsc_(x) {
  return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fechaEmail_(iso, idioma) {
  // Formato unico de fecha para todo lo que ve el huesped (pedido del dueño, 21/12/2026), sin dia de la semana y con dia de 2 digitos:
  // es '05 Dic 2026', pt '05 Dez 2026', en 'Dec 05 2026'. (El 3.er parametro «letras» que tenia antes ya no existe: WhatsApp usa waFecha_.)
  var p = String(iso).split('-'), t = EMAIL_L[idioma] || EMAIL_L.es;
  if (p.length < 3) return String(iso);
  var dd = ('0' + (+p[2])).slice(-2), mes = t.meses[(+p[1]) - 1];
  if (!mes) return String(iso);
  return idioma === 'en' ? mes + ' ' + dd + ' ' + p[0] : dd + ' ' + mes + ' ' + p[0];
}

/** Datos del resumen: cod, llegada, salida, noches (llegada/salida AAAA-MM-DD). */
function filasEmail_(idioma, cod, llegada, salida, noches) {
  var t = EMAIL_L[idioma] || EMAIL_L.es;
  return [[t.reserva, cod], [t.llegada, fechaEmail_(llegada, idioma) + ', ' + t.desde],
    [t.salida, fechaEmail_(salida, idioma) + ', ' + t.hasta], [t.noches, String(noches)]];
}

/** Arma el HTML del email (tablas e estilos en linea, para que lo vea bien cualquier programa de correo). */
function emailHtml_(o) {
  var t = EMAIL_L[o.idioma] || EMAIL_L.es;
  var parrafos = (o.parrafos || []).map(function (x) {
    return '<p style="margin:0 0 12px;font:14px/1.7 Arial,Helvetica,sans-serif;color:#3d4650">' + htmlEsc_(x) + '</p>';
  }).join('');
  var filas = (o.filas || []).map(function (f) {
    return '<tr><td style="padding:5px 0;font:13px Arial,Helvetica,sans-serif;color:#6b7078">' + htmlEsc_(f[0]) +
      '</td><td align="right" style="padding:5px 0;font:13px Arial,Helvetica,sans-serif;color:#1F2A33">' + htmlEsc_(f[1]) + '</td></tr>';
  }).join('');
  return '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f6f3ee">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f3ee"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden">' +
    '<tr><td align="center" style="background:#1F2A33;padding:30px 24px"><img src="' + EMAIL_LOGO + '" width="300" alt="Casa Bela Cembalo - Atlántida" style="display:block;width:300px;max-width:100%;height:auto;border:0"></td></tr>' +
    '<tr><td style="padding:30px 32px 8px"><h1 style="margin:0 0 14px;font:normal 24px/1.25 Georgia,\'Times New Roman\',serif;color:#1F2A33">' + htmlEsc_(o.titulo) + '</h1>' + parrafos + '</td></tr>' +
    '<tr><td style="padding:8px 32px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #B9AD9B;border-radius:8px"><tr><td style="padding:12px 16px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + filas + '</table></td></tr></table></td></tr>' +
    (o.pdfUrl ? '<tr><td align="center" style="padding:20px 32px 0"><a href="' + htmlEsc_(o.pdfUrl) + '" style="display:inline-block;background:#1F2A33;color:#ffffff;text-decoration:none;font:14px Arial,Helvetica,sans-serif;padding:13px 30px;border-radius:999px">' + htmlEsc_(t.pdf) + '</a></td></tr>' : '') +
    (o.sinBoton ? '<tr><td style="padding:0 0 24px"></td></tr>' : '<tr><td align="center" style="padding:' + (o.pdfUrl ? '12' : '20') + 'px 32px 30px"><a href="' + htmlEsc_(o.url) + '" style="display:inline-block;' + (o.pdfUrl ? 'background:#ffffff;color:#1F2A33;border:1px solid #1F2A33;padding:12px 30px' : 'background:#1F2A33;color:#ffffff;padding:13px 30px') + ';text-decoration:none;font:14px Arial,Helvetica,sans-serif;border-radius:999px">' + htmlEsc_(o.boton || t.boton) + '</a></td></tr>') +
    '<tr><td align="center" style="background:#f6f3ee;padding:18px 24px;font:12px/1.6 Arial,Helvetica,sans-serif;color:#6b7078">Casa Bela Cembalo - Atlántida<br>' +
    '<a href="mailto:' + emailContacto_(o.idioma) + '" style="color:#6b7078;text-decoration:none"><img src="' + EMAIL_ICONO_MAIL + '" width="14" height="14" alt="" style="vertical-align:middle;border:0;margin-right:5px">' + emailContacto_(o.idioma) + '</a><br>' +
    '<a href="https://wa.me/' + EMAIL_WA_TEL + '" style="color:#6b7078;text-decoration:none"><img src="' + EMAIL_ICONO_WA + '" width="14" height="14" alt="" style="vertical-align:middle;border:0;margin-right:5px">WhatsApp +1 667 204 1266</a></td></tr>' +
    '</table></td></tr></table></body></html>';
}

var EMAIL_CONTRATO = {
  es: { titulo: 'Hola NOMBRE, ya tenés tu contrato', parrafos: ['Te enviamos el contrato de tu reserva para firmarlo online. Revisalo con calma y, si tenés dudas, escribinos.', 'El contrato te llega en otro email, enviado por Zoho Sign. Si no lo ves en unos minutos, revisá la carpeta de spam.'] },
  en: { titulo: 'Hi NOMBRE, your contract is ready', parrafos: ['We sent you the contract for your booking so you can sign it online. Take your time to read it and, if you have any questions, write to us.', 'The contract arrives in a separate email, sent by Zoho Sign. If you don\'t see it in a few minutes, check your spam folder.'] },
  pt: { titulo: 'Olá NOMBRE, seu contrato está pronto', parrafos: ['Enviamos o contrato da sua reserva para você assinar online. Leia com calma e, se tiver dúvidas, escreva para nós.', 'O contrato chega em outro email, enviado pelo Zoho Sign. Se não aparecer em alguns minutos, verifique a pasta de spam.'] }
};

var EMAIL_CONTRATO_FIRMA = {
  es: { titulo: 'Hola NOMBRE, ya tenés tu contrato', parrafos: ['El contrato de tu reserva está listo para firmarlo online. Revisalo con calma y, si tenés dudas, escribinos.', 'Para firmarlo, entrá a Mis reservas con el botón de abajo y tocá «Firmar contrato».'] },
  en: { titulo: 'Hi NOMBRE, your contract is ready', parrafos: ['The contract for your booking is ready to sign online. Take your time to read it and, if you have any questions, write to us.', 'To sign it, open My bookings with the button below and tap "Sign contract".'] },
  pt: { titulo: 'Olá NOMBRE, seu contrato está pronto', parrafos: ['O contrato da sua reserva está pronto para assinar online. Leia com calma e, se tiver dúvidas, escreva para nós.', 'Para assinar, abra Minhas reservas com o botão abaixo e toque em «Assinar contrato».'] }
};

/** {html} del email del contrato. s = datos del panel (nombre, idioma, ci, co, noches). firmaEmbebida = true: se firma desde Mis reservas. */
function htmlContrato_(s, cod, firmaEmbebida) {
  var idioma = EMAIL_CONTRATO[s.idioma] ? s.idioma : 'es', c = (firmaEmbebida ? EMAIL_CONTRATO_FIRMA : EMAIL_CONTRATO)[idioma];
  var nombre = String(s.nombre || '').split(' ')[0];
  return emailHtml_({ idioma: idioma, titulo: c.titulo.replace('NOMBRE', nombre), parrafos: c.parrafos, boton: firmaEmbebida ? { es: 'Firmar contrato', en: 'Sign contract', pt: 'Assinar contrato' }[idioma] : '',
    filas: filasEmail_(idioma, cod, s.ci, s.co, s.noches), url: 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod) });
}

var EMAIL_INSTR = {
  ingreso: {
    es: { titulo: 'Hola NOMBRE, tus instrucciones de check-in', parrafos: ['Te enviamos adjuntas (en PDF) las instrucciones de check-in de tu reserva. Cualquier duda, respondé este mail.', '¡Te esperamos!'] },
    en: { titulo: 'Hi NOMBRE, your check-in instructions', parrafos: ['Attached (PDF) are the check-in instructions for your booking. If you have any questions, just reply to this email.', 'We look forward to hosting you!'] },
    pt: { titulo: 'Olá NOMBRE, suas instruções de check-in', parrafos: ['Enviamos em anexo (PDF) as instruções de check-in da sua reserva. Qualquer dúvida, responda este email.', 'Esperamos você!'] } },
  egreso: {
    es: { titulo: 'Hola NOMBRE, tus instrucciones de check-out', parrafos: ['Te enviamos adjuntas (en PDF) las instrucciones de check-out de tu reserva.', '¡Gracias por elegirnos!'] },
    en: { titulo: 'Hi NOMBRE, your check-out instructions', parrafos: ['Attached (PDF) are the check-out instructions for your booking.', 'Thank you for staying with us!'] },
    pt: { titulo: 'Olá NOMBRE, suas instruções de check-out', parrafos: ['Enviamos em anexo (PDF) as instruções de check-out da sua reserva.', 'Obrigado por nos escolher!'] } }
};

/** HTML del email de instrucciones. tipo = 'ingreso' | 'egreso'. j = archivo de la reserva. */
function htmlInstrucciones_(j, cod, tipo, idioma, pdfUrl) {
  var c = EMAIL_INSTR[tipo][idioma] || EMAIL_INSTR[tipo].es;
  var nombre = String(j.nombre || '').split(' ')[0];
  return emailHtml_({ idioma: idioma, titulo: c.titulo.replace('NOMBRE', nombre), parrafos: c.parrafos,
    filas: filasEmail_(idioma, cod, j.llegada, j.salida, j.noches), url: 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod), pdfUrl: pdfUrl || '' });
}

var EMAIL_CONFIRMADA = {
  es: { asunto: 'Reserva confirmada - Casa Bela Cembalo', titulo: 'Hola NOMBRE, ¡tu reserva está confirmada!',
    parrafos: ['Recibimos tu seña (MONTO) y el contrato firmado. Tu casa en Atlántida ya está reservada para esas fechas.',
      'Falta el pago final (saldo más depósito de garantía reembolsable), que debe hacerse hasta 48 horas antes de tu llegada. Los datos de pago están en tu contrato. 24 horas antes de tu llegada te enviamos las instrucciones de check-in.'],
    sena: 'Seña recibida', final: 'Pago final (saldo + depósito)', hasta: 'hasta el' },
  en: { asunto: 'Booking confirmed - Casa Bela Cembalo', titulo: 'Hi NOMBRE, your booking is confirmed!',
    parrafos: ['We received your booking deposit (MONTO) and the signed contract. Your house in Atlántida is now reserved for those dates.',
      'The final payment (balance plus refundable security deposit) is due up to 48 hours before your arrival. The payment details are in your contract. We will send you the check-in instructions 24 hours before you arrive.'],
    sena: 'Booking deposit received', final: 'Final payment (balance + security deposit)', hasta: 'by' },
  pt: { asunto: 'Reserva confirmada - Casa Bela Cembalo', titulo: 'Olá NOMBRE, sua reserva está confirmada!',
    parrafos: ['Recebemos seu sinal (MONTO) e o contrato assinado. Sua casa em Atlántida já está reservada para essas datas.',
      'Falta o pagamento final (saldo mais depósito de garantia reembolsável), que deve ser feito até 48 horas antes da sua chegada. Os dados de pagamento estão no seu contrato. 24 horas antes da chegada enviamos as instruções de check-in.'],
    sena: 'Sinal recebido', final: 'Pagamento final (saldo + depósito)', hasta: 'até' }
};

function usdEmail_(n, idioma) {
  var x = n.toFixed(2);
  return 'US$ ' + (idioma === 'en' ? x : x.replace('.', ','));
}

/** Email de reserva confirmada. j = archivo de la reserva. Devuelve { asunto, html, texto }. */
function emailConfirmada_(j, cod) {
  var idioma = EMAIL_CONFIRMADA[j.idioma] ? j.idioma : 'es', c = EMAIL_CONFIRMADA[idioma], m = montos_(Number(j.estadia));
  var p = String(j.llegada).split('-');
  var limite = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] - 2));
  var limiteIso = limite.getUTCFullYear() + '-' + ('0' + (limite.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + limite.getUTCDate()).slice(-2);
  var filas = filasEmail_(idioma, cod, j.llegada, j.salida, j.noches);
  filas.push([c.sena, usdEmail_(m.sena, idioma)]);
  filas.push([c.final, usdEmail_(m.pagoFinal, idioma) + ', ' + c.hasta + ' ' + fechaEmail_(limiteIso, idioma)]);
  var nombre = String(j.nombre || '').split(' ')[0];
  var titulo = c.titulo.replace('NOMBRE', nombre);
  var montoSena = usdEmail_(m.sena, idioma);
  c = { asunto: c.asunto, parrafos: c.parrafos.map(function (t) { return t.replace('MONTO', montoSena); }) };
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.parrafos.join('\n\n') + '\n\nhttps://belacembalogroup.com/app/mis-reservas/#' + cod,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: c.parrafos, filas: filas, url: 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod) }) };
}

var EMAIL_FIRMADO = {
  es: { asunto: 'Recibimos tu contrato firmado - Casa Bela Cembalo', titulo: 'Hola NOMBRE, recibimos tu contrato firmado',
    parrafos: ['Tu reserva queda confirmada una vez que recibamos la seña (MONTO). Los datos de pago están en tu contrato.', 'Cualquier duda, respondé este email.'], sena: 'Seña a pagar' },
  en: { asunto: 'We received your signed contract - Casa Bela Cembalo', titulo: 'Hi NOMBRE, we received your signed contract',
    parrafos: ['Your booking is confirmed once we receive the booking deposit (MONTO). The payment details are in your contract.', 'If you have any questions, just reply to this email.'], sena: 'Booking deposit due' },
  pt: { asunto: 'Recebemos seu contrato assinado - Casa Bela Cembalo', titulo: 'Olá NOMBRE, recebemos seu contrato assinado',
    parrafos: ['Sua reserva fica confirmada assim que recebermos o sinal (MONTO). Os dados de pagamento estão no seu contrato.', 'Qualquer dúvida, responda este email.'], sena: 'Sinal a pagar' }
};

/** Email "recibimos tu contrato firmado" (falta la sena). j = archivo de la reserva. Devuelve { asunto, html, texto }. */
function emailFirmado_(j, cod) {
  var idioma = EMAIL_FIRMADO[j.idioma] ? j.idioma : 'es', c = EMAIL_FIRMADO[idioma], monto = usdEmail_(montos_(Number(j.estadia)).sena, idioma);
  var nombre = String(j.nombre || '').split(' ')[0], titulo = c.titulo.replace('NOMBRE', nombre);
  var parrafos = c.parrafos.map(function (t) { return t.replace('MONTO', monto); });
  var filas = filasEmail_(idioma, cod, j.llegada, j.salida, j.noches);
  filas.push([c.sena, monto]);
  return { asunto: c.asunto, texto: titulo + '\n\n' + parrafos.join('\n\n') + '\n\nhttps://belacembalogroup.com/app/mis-reservas/#' + cod,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: parrafos, filas: filas, url: 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod) }) };
}

var EMAIL_GRACIAS = {
  es: { asunto: 'Gracias por tu estadía - Casa Bela Cembalo', titulo: 'Gracias por tu estadía, NOMBRE',
    parrafos: ['Fue un placer recibirte en Casa Bela Cembalo. Esperamos que hayas disfrutado de Atlántida y que la casa te haya hecho sentir como en la tuya.',
      'Si tenés un minuto, tu reseña nos ayuda muchísimo a seguir mejorando y a que otros viajeros nos encuentren.',
      'Las puertas de la casa quedan abiertas para tu próxima visita. ¡Esperamos verte pronto!'], boton: 'Dejar mi reseña' },
  en: { asunto: 'Thank you for staying with us - Casa Bela Cembalo', titulo: 'Thank you for your stay, NOMBRE',
    parrafos: ['It was a pleasure to host you at Casa Bela Cembalo. We hope you enjoyed Atlántida and that the house made you feel at home.',
      'If you have a minute, your review helps us a lot to keep improving and to help other travelers find us.',
      'The doors of the house are always open for your next visit. We hope to see you soon!'], boton: 'Leave my review' },
  pt: { asunto: 'Obrigado pela sua estadia - Casa Bela Cembalo', titulo: 'Obrigado pela sua estadia, NOMBRE',
    parrafos: ['Foi um prazer receber você na Casa Bela Cembalo. Esperamos que tenha aproveitado Atlántida e que a casa tenha feito você se sentir em casa.',
      'Se tiver um minuto, sua avaliação nos ajuda muito a continuar melhorando e a que outros viajantes nos encontrem.',
      'As portas da casa estão sempre abertas para a sua próxima visita. Esperamos ver você em breve!'], boton: 'Deixar minha avaliação' }
};

/** Email de agradecimiento al marcar Check out completo. Devuelve { asunto, texto, html }. */
function emailGracias_(j, cod) {
  var idioma = EMAIL_GRACIAS[j.idioma] ? j.idioma : 'es', c = EMAIL_GRACIAS[idioma];
  var nombre = String(j.nombre || '').split(' ')[0];
  var titulo = c.titulo.replace('NOMBRE', nombre);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  var html = emailHtml_({ idioma: idioma, titulo: titulo, parrafos: c.parrafos, filas: filasEmail_(idioma, cod, j.llegada, j.salida, j.noches), url: url });
  var t = EMAIL_L[idioma];
  html = html.replace('>' + htmlEsc_(t.boton) + '</a>', '>' + htmlEsc_(c.boton) + '</a>');
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.parrafos.join('\n\n') + '\n\n' + url, html: html };
}

/* ---------- Recordatorios de resena (dia 3 y dia 10 despues de la salida) ---------- */
var RESENAS_SHEET = '1CP8ytn7LVs9Z_UZ6b5k4tW8JiMzGnp-_1rnl4c5WE3s';   // "Reseñas CBC" (la llena el script publico)
var EMAIL_RESENA = {
  es: { r1: { asunto: '¿Nos dejás tu reseña? - Casa Bela Cembalo', titulo: 'Hola NOMBRE, ¡esperamos que estés muy bien!',
      parrafos: ['Fue un verdadero placer recibirte en Casa Bela Cembalo y esperamos que te hayas llevado lindos recuerdos de Atlántida.',
        'Si tenés un minuto, nos encantaría conocer tu opinión: tu reseña nos ayuda muchísimo a seguir mejorando y a que otros viajeros nos encuentren.',
        '¡Muchas gracias de antemano y un abrazo grande de parte de todos en Casa Bela Cembalo!'] },
    r2: { asunto: 'Último recordatorio: tu reseña - Casa Bela Cembalo', titulo: 'NOMBRE, un último saludo',
      parrafos: ['Queremos agradecerte nuevamente por habernos elegido. Si ya dejaste tu reseña, ¡mil gracias!',
        'Si todavía no lo hiciste y te queda un minuto, será muy valiosa para nosotros. Si preferís no hacerlo, no hay ningún problema: no te enviaremos más mensajes.',
        'Las puertas de la casa quedan abiertas para tu próxima visita. ¡Un abrazo grande!'] }, boton: 'Dejar mi reseña' },
  en: { r1: { asunto: 'Would you leave us a review? - Casa Bela Cembalo', titulo: 'Hi NOMBRE, we hope you are doing well!',
      parrafos: ['It was a real pleasure to host you at Casa Bela Cembalo, and we hope you took home some lovely memories of Atlántida.',
        'If you have a minute, we would love to hear your thoughts: your review helps us a lot to keep improving and to help other travelers find us.',
        'Thank you so much in advance, and warm regards from everyone at Casa Bela Cembalo!'] },
    r2: { asunto: 'Last reminder: your review - Casa Bela Cembalo', titulo: 'NOMBRE, one last hello',
      parrafos: ['We would like to thank you once more for choosing us. If you have already left your review, thank you so much!',
        'If you have not yet and you have a minute, it would mean a lot to us. If you would rather not, that is perfectly fine: we will not send any more messages.',
        'The doors of the house are always open for your next visit. Warm regards!'] }, boton: 'Leave my review' },
  pt: { r1: { asunto: 'Pode deixar sua avaliação? - Casa Bela Cembalo', titulo: 'Olá NOMBRE, esperamos que esteja muito bem!',
      parrafos: ['Foi um verdadeiro prazer receber você na Casa Bela Cembalo e esperamos que tenha levado boas lembranças de Atlántida.',
        'Se tiver um minuto, adoraríamos saber a sua opinião: sua avaliação nos ajuda muito a continuar melhorando e a que outros viajantes nos encontrem.',
        'Muito obrigado desde já e um abraço grande de todos na Casa Bela Cembalo!'] },
    r2: { asunto: 'Último lembrete: sua avaliação - Casa Bela Cembalo', titulo: 'NOMBRE, um último abraço',
      parrafos: ['Queremos agradecer novamente por ter nos escolhido. Se você já deixou a sua avaliação, muito obrigado!',
        'Se ainda não deixou e tiver um minuto, será muito valiosa para nós. Se preferir não deixar, tudo bem: não enviaremos mais mensagens.',
        'As portas da casa estão sempre abertas para a sua próxima visita. Um abraço grande!'] }, boton: 'Deixar minha avaliação' }
};

/** Email de recordatorio de resena. k = 'r1' | 'r2'. Devuelve { asunto, texto, html }. */
function emailResena_(j, cod, k) {
  var idioma = EMAIL_RESENA[j.idioma] ? j.idioma : 'es', c = EMAIL_RESENA[idioma], m = c[k];
  var titulo = m.titulo.replace('NOMBRE', String(j.nombre || '').split(' ')[0]);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  var html = emailHtml_({ idioma: idioma, titulo: titulo, parrafos: m.parrafos, filas: filasEmail_(idioma, cod, j.llegada, j.salida, j.noches), url: url });
  html = html.replace('>' + htmlEsc_(EMAIL_L[idioma].boton) + '</a>', '>' + htmlEsc_(c.boton) + '</a>');
  return { asunto: m.asunto, texto: titulo + '\n\n' + m.parrafos.join('\n\n') + '\n\n' + url, html: html };
}

/**
 * Lo corre revisarInstrucciones cada hora (desde las 8:00 de Montevideo). Con la etapa "salida" hecha y sin resena en la hoja de resenas:
 * recordatorio 1 a los 3 dias de la salida (hasta el dia 9); recordatorio final 7 dias despues del primero. Despues no se manda nada mas.
 * Unico registro: resena_rec { r1, r2 } dentro de <codigo>.json (invisible en el panel). En MODO_PRUEBA solo anota lo que haria.
 */
function revisarResenas_(ahora, hora, prueba) {
  var hechos = [];
  if (hora < 8) return hechos;
  var v = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0].getDataRange().getValues();
  var con = null, DIA = 86400000;
  for (var i = 1; i < v.length; i++) {
    var cod = String(v[i][24] || '').trim();
    if (!cod || v[i][21] || v[i][22]) continue;
    var fecha = v[i][6], d = fecha instanceof Date ? fecha : new Date(String(fecha).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) continue;
    var sal = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 3, 0, 0);   // 00:00 de Montevideo (UTC-3)
    var dias = (ahora.getTime() - sal) / DIA;
    if (dias < 3 || dias > 30) continue;
    var r = leerReserva_(cod);
    if (r.error) continue;
    var j = r.j, et = j.etapas || {}, rec = j.resena_rec || {};
    if (!et.salida || et.salida.estado !== 'hecho' || rec.r2 || !j.email) continue;
    var k = '';
    if (!rec.r1) { if (dias <= 9) k = 'r1'; }
    else if (ahora.getTime() >= Date.parse(rec.r1 + 'T03:00:00Z') + 7 * DIA) k = 'r2';
    if (!k) continue;
    if (!con) {   // codigos con resena (se lee una sola vez)
      con = {};
      SpreadsheetApp.openById(RESENAS_SHEET).getSheets()[0].getDataRange().getValues().slice(1).forEach(function (f) { if (f[1]) con[String(f[1]).trim()] = 1; });
    }
    if (con[cod]) continue;   // ya dejo la resena: no se manda nada
    if (prueba) { hechos.push(cod + ' resena ' + k + ': PRUEBA, no se envia'); continue; }
    try {
      var av = enviarAviso_(k === 'r1' ? 'resena1' : 'resena2', j, cod, { email: function () { var em = emailResena_(j, cod, k); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
      if (!av.ok) { hechos.push(cod + ' resena ' + k + ': ' + av.detalle); continue; }
      rec[k] = Utilities.formatDate(ahora, 'America/Montevideo', 'yyyy-MM-dd');
      j.resena_rec = rec; r.f.setContent(JSON.stringify(j, null, 2));
      hechos.push(cod + ' resena ' + k + ': enviado por ' + av.canal + (av.atencion ? ' · ' + av.atencion : ''));
    } catch (e) { hechos.push(cod + ' resena ' + k + ': ' + e.message); }
  }
  return hechos;
}


/* ---------- Recordatorios de firma del contrato (solo contratos con firma embebida) ---------- */
var EMAIL_FIRMA_REC = {
  es: { asunto: 'Recordatorio: falta firmar tu contrato - Casa Bela Cembalo', titulo: 'Hola NOMBRE, falta firmar tu contrato',
    parrafos: ['Te recordamos que el contrato de tu reserva todavía está sin firmar. Para avanzar con tu reserva necesitamos tu firma.',
      'Es rápido: entrá a Mis reservas con el botón de abajo y tocá «Firmar contrato». Si tenés dudas, escribinos.'], boton: 'Firmar contrato' },
  en: { asunto: 'Reminder: your contract is waiting for your signature - Casa Bela Cembalo', titulo: 'Hi NOMBRE, your contract still needs your signature',
    parrafos: ['This is a reminder that the contract for your booking is still unsigned. To move forward with your booking we need your signature.',
      'It only takes a minute: open My bookings with the button below and tap "Sign contract". If you have any questions, write to us.'], boton: 'Sign contract' },
  pt: { asunto: 'Lembrete: falta assinar seu contrato - Casa Bela Cembalo', titulo: 'Olá NOMBRE, falta assinar seu contrato',
    parrafos: ['Lembramos que o contrato da sua reserva ainda não foi assinado. Para avançar com a sua reserva precisamos da sua assinatura.',
      'É rápido: abra Minhas reservas com o botão abaixo e toque em «Assinar contrato». Se tiver dúvidas, escreva para nós.'], boton: 'Assinar contrato' }
};

/** Email de recordatorio de firma. j = archivo de la reserva. Devuelve { asunto, texto, html }. */
function emailFirmaRec_(j, cod) {
  var idioma = EMAIL_FIRMA_REC[j.idioma] ? j.idioma : 'es', c = EMAIL_FIRMA_REC[idioma];
  var titulo = c.titulo.replace('NOMBRE', String(j.nombre || '').split(' ')[0]);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  var html = emailHtml_({ idioma: idioma, titulo: titulo, parrafos: c.parrafos, filas: filasEmail_(idioma, cod, j.llegada, j.salida, j.noches), url: url });
  html = html.replace('>' + htmlEsc_(EMAIL_L[idioma].boton) + '</a>', '>' + htmlEsc_(c.boton) + '</a>');
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.parrafos.join('\n\n') + '\n\n' + url, html: html };
}

/**
 * Lo corre revisarInstrucciones cada hora (desde las 8:00 de Montevideo). Solo contratos con firma embebida (el huesped firma en Mis reservas,
 * Zoho no le manda recordatorios) enviados y sin firmar: recordatorio 1 a los 2 dias del envio; recordatorio 2 cinco dias despues del primero.
 * Hasta el dia 14 del envio (el contrato vence a los 15). Un solo canal (WhatsApp o email, con respaldo). Registro: firma_rec { r1, r2 } en <codigo>.json.
 * En MODO_PRUEBA solo anota lo que haria.
 */
function revisarFirmas_(ahora, hora, prueba) {
  var hechos = [];
  if (hora < 8) return hechos;
  var v = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0].getDataRange().getValues(), DIA = 86400000;
  for (var i = 1; i < v.length; i++) {
    var cod = String(v[i][24] || '').trim();
    if (!cod || v[i][21] || v[i][22]) continue;
    var r = leerReserva_(cod);
    if (r.error) continue;
    var j = r.j, et = j.etapas || {}, rec = j.firma_rec || {};
    if (!j.firma || !j.firma.request_id || (et.contrato && et.contrato.estado === 'hecho') || rec.r2) continue;
    var env = et.solicitud && et.solicitud.fecha;
    if (!env) continue;
    var dias = (ahora.getTime() - Date.parse(env + 'T03:00:00Z')) / DIA;
    if (dias < 2 || dias > 14) continue;
    var k = '';
    if (!rec.r1) k = 'r1';
    else if (ahora.getTime() >= Date.parse(rec.r1 + 'T03:00:00Z') + 5 * DIA) k = 'r2';
    if (!k) continue;
    if (prueba) { hechos.push(cod + ' recordatorio de firma ' + k + ': PRUEBA, no se envia'); continue; }
    try {
      var av = enviarAviso_('firma', j, cod, { email: function () { var em = emailFirmaRec_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
      if (!av.ok) { hechos.push(cod + ' recordatorio de firma ' + k + ': ' + av.detalle); continue; }
      rec[k] = Utilities.formatDate(ahora, 'America/Montevideo', 'yyyy-MM-dd');
      j.firma_rec = rec; r.f.setContent(JSON.stringify(j, null, 2));
      hechos.push(cod + ' recordatorio de firma ' + k + ': enviado por ' + av.canal + (av.atencion ? ' · ' + av.atencion : ''));
    } catch (e) { hechos.push(cod + ' recordatorio de firma ' + k + ': ' + e.message); }
  }
  return hechos;
}

/* ---------- Mensaje al huesped (con enlace a Mis reservas) ---------- */

function mensajeHuesped_(s, cod, firmaEmbebida) {
  var link = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  var t = {
    es: 'Hola ' + s.nombre + ', te enviamos el contrato de tu reserva ' + cod + '. Podes ver el estado en: ' + link,
    en: 'Hi ' + s.nombre + ', we sent you the contract for your booking ' + cod + '. You can follow its status here: ' + link,
    pt: 'Ola ' + s.nombre + ', enviamos o contrato da sua reserva ' + cod + '. Voce pode acompanhar o estado aqui: ' + link
  };
  if (firmaEmbebida) t = {
    es: 'Hola ' + s.nombre + ', tu contrato de la reserva ' + cod + ' esta listo para firmar. Entra a Mis reservas y toca "Firmar contrato": ' + link,
    en: 'Hi ' + s.nombre + ', the contract for your booking ' + cod + ' is ready to sign. Open My bookings and tap "Sign contract": ' + link,
    pt: 'Ola ' + s.nombre + ', o contrato da sua reserva ' + cod + ' esta pronto para assinar. Abra Minhas reservas e toque em "Assinar contrato": ' + link };
  return t[s.idioma] || t.es;
}

// Prueba sin tocar nada: ejecutar desde el editor y mirar el registro.
function pruebaEnviar() {
  var r = enviarContrato({ nombre: 'Prueba Huesped', email: 'casabelacembalo@gmail.com', tel: '+59899000000',
    idioma: 'es', ci: '2027-08-10', co: '2027-08-15', noches: 5, huespedes: 4, estadia: 824,
    medios: mpFilas_().slice(0, 1).map(function (m) { return m.id; }) });
  Logger.log(JSON.stringify(r, null, 2));
}

/* ---------- Envio desde el panel ---------- */
function accionEnviarContrato_(s) {
  if (!(s.medios && s.medios.length)) s.medios = mpElegidos_()[String(s.ci || '') + '|' + String(s.email || '').toLowerCase()] || [];   // los que se eligieron al revisar
  if (!mpLineas_(s.medios, s.idioma).length) return { ok: false, error: 'Elegí al menos un medio de pago para el contrato.' };
  var r = enviarContrato(s);
  var real = r.modo === 'REAL';
  var ok = !real || (r.zoho && r.zoho.code === 0);
  var asunto = { es: 'Tu contrato - Casa Bela Cembalo', en: 'Your contract - Casa Bela Cembalo', pt: 'Seu contrato - Casa Bela Cembalo' };
  var firma = null, aviso = null;
  if (real && ok && r.embebida) {
    try {
      var rq = (r.zoho && r.zoho.requests) || {}, acs = rq.actions || [];
      var mio = acs.filter(function (a) { return String(a.recipient_email || '').toLowerCase() === String(s.email || '').toLowerCase(); })[0];
      if (rq.request_id && mio && mio.action_id) firma = { request_id: String(rq.request_id), action_id: String(mio.action_id) };
    } catch (e) { firma = null; }
    if (!firma) ok = false;   // el contrato quedo creado pero sin firma embebida utilizable: se avisa en el panel
  }
  if (real && ok) {
    guardarReserva_(r.codigo, s, firma);
    var enviarEmail = function () {
      GmailApp.sendEmail(s.email, asunto[s.idioma] || asunto.es, mensajeHuesped_(s, r.codigo, !!firma),
        { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(s.idioma), htmlBody: htmlContrato_(s, r.codigo, !!firma) });
    };
    if (firma) {
      // Firma desde Mis reservas: el aviso "tu contrato esta listo" sale por UN solo canal (WhatsApp si la solicitud vino por WhatsApp, si no email; email de respaldo si WhatsApp falla)
      var j = { nombre: s.nombre, idioma: s.idioma, llegada: s.ci, salida: s.co, noches: s.noches, telefono: telFmt_(s.tel), email: s.email, canal: s.canal };
      var av = enviarAviso_('contrato', j, r.codigo, { email: enviarEmail });
      aviso = { canal: av.canal, atencion: av.atencion || '', ok: av.ok };
    } else enviarEmail();
  }
  return { ok: ok, modo: r.modo, codigo: r.codigo, firmaEmbebida: !!firma, aviso: aviso,
    error: (real && r.embebida && !firma) ? 'El contrato se creo en Zoho pero no se pudo preparar la firma desde Mis reservas. Anulalo en Zoho y reenvialo, o apagá FIRMA_EMBEBIDA.' : undefined,
    mensajeHuesped: mensajeHuesped_(s, r.codigo, !!firma), zoho: (real && !(r.embebida && !firma)) ? r.zoho : undefined };
}

/* ---------- Carpeta del huesped y archivo de la reserva (lo lee Mis reservas) ---------- */
function guardarReserva_(cod, s, firma) {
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
  var mpl = mpLineas_(s.medios, s.idioma);
  if (mpl.length) datos.medios_pago = mpl;
  if (firma) datos.firma = firma;   // ids de Zoho para pedir el link de firma desde Mis reservas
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

// Pais de origen a partir del pais de residencia (o, en contratos v8 antiguos, la nacionalidad) que el huesped escribe en el contrato (ES/EN/PT, libre).
// Si no la reconoce, devuelve el texto tal cual lo escribio (con la primera letra en mayuscula).
var PAISES_NAC = [
  ['Uruguay', 'uruguay uruguayo uruguaya uruguayan uruguaio uruguaia oriental'],
  ['Argentina', 'argentina argentino argentine argentinian argentinean'],
  ['Brasil', 'brasil brazil brasileno brasilena brasilero brasileira brasileiro brazilian'],
  ['Chile', 'chile chileno chilena chilean'],
  ['Paraguay', 'paraguay paraguayo paraguaya paraguayan paraguaio paraguaia'],
  ['Bolivia', 'bolivia boliviano boliviana bolivian'],
  ['Perú', 'peru peruano peruana peruvian'],
  ['Colombia', 'colombia colombiano colombiana colombian'],
  ['Venezuela', 'venezuela venezolano venezolana venezuelan venezuelano'],
  ['Ecuador', 'ecuador ecuatoriano ecuatoriana ecuadorian equatoriano equatoriana'],
  ['México', 'mexico mexicano mexicana mexican'],
  ['Estados Unidos', 'estadounidense norteamericano norteamericana americano americana american usa us eeuu united states america estadunidense'],
  ['Canadá', 'canada canadiense canadian canadense'],
  ['España', 'espana espanol espanola spanish spain espanhol espanhola'],
  ['Portugal', 'portugal portugues portuguesa portuguese'],
  ['Italia', 'italia italiano italiana italian italy'],
  ['Francia', 'francia frances francesa french france franca'],
  ['Alemania', 'alemania aleman alemana german germany alemao alema alemanha'],
  ['Reino Unido', 'britanico britanica british english ingles inglesa uk inglaterra england reino unido'],
  ['Suiza', 'suiza suizo suiza swiss switzerland suico suica'],
  ['Chipre', 'chipre chipriota cypriot cyprus cipriota'],
  ['Países Bajos', 'holanda holandes holandesa dutch netherlands neerlandes paises bajos'],
  ['Bélgica', 'belgica belga belgian'],
  ['Israel', 'israel israeli israelense'],
  ['Costa Rica', 'costarricense costa rica costarriquenho'],
  ['Panamá', 'panama panameno panamena panamanian panamenho'],
  ['Cuba', 'cuba cubano cubana cuban'],
  ['República Dominicana', 'dominicano dominicana dominican dominicana republica']
];
function paisDeNacionalidad_(txt) {
  var t = String(txt || '').trim();
  if (!t) return '';
  var min = t.toLowerCase(), norm = (min.normalize ? min.normalize('NFD') : min).replace(/[̀-ͯ]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  var buscar = function (w) {
    for (var i = 0; i < PAISES_NAC.length; i++) if (PAISES_NAC[i][1].split(' ').indexOf(w) >= 0) return PAISES_NAC[i][0];
    return '';
  };
  var frases = { 'estados unidos': 'Estados Unidos', 'united states': 'Estados Unidos', 'reino unido': 'Reino Unido', 'paises bajos': 'Países Bajos', 'costa rica': 'Costa Rica', 'republica dominicana': 'República Dominicana', 'united kingdom': 'Reino Unido', 'great britain': 'Reino Unido' };
  for (var f in frases) if (norm.indexOf(f) >= 0) return frases[f];
  var toks = norm.split(' '), r = '';
  for (var k = 0; k < toks.length && !r; k++) r = buscar(toks[k]);
  return r || (t.charAt(0).toUpperCase() + t.slice(1));
}

function etiquetaNorm_(t) {
  var m = String(t || '').toLowerCase();
  return (m.normalize ? m.normalize('NFD') : m).replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function guardarCliente_(d, cod) {
  var sh = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Clientes');
  var v = sh.getDataRange().getValues(), email = String(d.email || '').toLowerCase(), fila = -1, max = 0, filaCons = -1;
  var t8 = String(d.telefono || '').replace(/\D/g, ''); t8 = t8.length >= 8 ? t8.slice(-8) : '';
  for (var i = 1; i < v.length; i++) {
    var m = /^CBC-(\d+)$/.exec(String(v[i][0])); if (m) max = Math.max(max, Number(m[1]));
    if (email && String(v[i][3]).toLowerCase() === email) fila = i + 1;
    // Una «Consulta» (cargada sola desde WhatsApp) no tiene email: se reconoce por los ultimos 8 digitos del telefono.
    if (t8 && /^consulta$/i.test(String(v[i][10]).trim()) && String(v[i][2]).replace(/\D/g, '').slice(-8) === t8) filaCons = i + 1;
  }
  if (fila < 0 && filaCons > 0) {
    // Completa la fila «Consulta» en vez de crear un cliente duplicado y la pasa a «Futuro».
    fila = filaCons;
    sh.getRange(fila, 2).setValue(d.nombre || v[fila - 1][1]);
    if (email) sh.getRange(fila, 4).setValue(d.email);
    sh.getRange(fila, 11).setValue('Futuro');
  } else if (fila > 0 && /^consulta$/i.test(String(v[fila - 1][10]).trim())) {
    sh.getRange(fila, 11).setValue('Futuro');
  }
  // El ID nuevo tambien tiene en cuenta Estadias: puede haber estadias (p. ej. canceladas) con ID de cliente que no tiene ficha en Clientes.
  try {
    var ve = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Estadias').getDataRange().getValues(), ice = ve[0].indexOf('ID cliente');
    if (ice >= 0) for (var j = 1; j < ve.length; j++) { var me = /^CBC-(\d+)$/.exec(String(ve[j][ice])); if (me) max = Math.max(max, Number(me[1])); }
  } catch (_) {}
  var pais = paisDeNacionalidad_(d.paisResidencia || d.nacionalidad), fuentePais = 'Contrato firmado ' + cod + (d.paisResidencia ? ' (país de residencia declarado)' : ' (nacionalidad declarada)'), estadoPais = 'Declarado por el huésped en el contrato';
  if (fila > 0) {
    if (d.nacionalidad) sh.getRange(fila, 12).setValue(d.nacionalidad);
    sh.getRange(fila, 13).setValue(d.domicilio || '');
    if (pais) sh.getRange(fila, 5).setValue(pais), sh.getRange(fila, 9, 1, 2).setValues([[fuentePais, estadoPais]]);
    return 'actualizado';
  }
  var tel = telFmt_(d.telefono), id = 'CBC-' + ('000' + (max + 1)).slice(-3);
  var nueva = [id, d.nombre || '', "'" + tel, d.email || '', pais, tel.slice(-4), 'Contrato directo ' + cod, '', pais ? fuentePais : '', pais ? estadoPais : '', 'Futuro', d.nacionalidad || '', d.domicilio || ''];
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
    var etiq = etiquetaNorm_(f.field_label);   // sin tildes ni mayusculas: 'Pais de residencia' = 'País de residencia'
    if (etiq === 'documento' || etiq === 'id document') datos.documento = f.field_value;
    if (etiq === 'pais de residencia' || etiq === 'country of residence') datos.paisResidencia = f.field_value;
    if (etiq === 'nacionalidad') datos.nacionalidad = f.field_value;   // contratos v8 (anteriores al cambio a pais de residencia)
    if (etiq === 'domicilio' || etiq === 'home address' || etiq === 'endereco residencial') datos.domicilio = f.field_value;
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
    cli = guardarCliente_({ nombre: j.nombre, email: j.email, telefono: j.telefono, paisResidencia: datos.paisResidencia, nacionalidad: datos.nacionalidad, domicilio: datos.domicilio }, cod);
    // Aviso al huesped: recibimos el contrato firmado; la reserva queda confirmada al recibir la sena. Una sola vez por reserva, por un solo canal.
    if (!j.aviso_firmado) {
      try {
        var av = enviarAviso_('firmado', j, cod, { email: function () { var em = emailFirmado_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
        out.aviso = { canal: av.canal, atencion: av.atencion || '', ok: av.ok };
        if (av.ok) { j.aviso_firmado = hoy; f.setContent(JSON.stringify(j, null, 2)); }
      } catch (e) { out.aviso = { canal: '', atencion: 'No se pudo avisar al huésped: ' + e.message, ok: false }; }
    }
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
/** Texto de "lo que se va a hacer" para un aviso: por que canal sale. */
function textoAviso_(nombre, j, cod) {
  return canalAviso_(j, cod) === 'whatsapp'
    ? 'Enviar el WhatsApp de ' + nombre + ' (' + String(j.idioma || 'es').toUpperCase() + ') a ' + j.telefono + ' (solo por WhatsApp; si falla, va el email de respaldo)'
    : 'Enviar el email de ' + nombre + ' a ' + j.email;
}

/** Anota en la respuesta del panel por que canal salio el aviso y deja la ATENCIÓN si hubo que usar el respaldo o fallo todo. */
function anotarAviso_(out, av, nombre) {
  out.canal = av.canal;
  if (av.canal === 'whatsapp') out.whatsapp = 'enviado';
  else out.email = av.ok ? 'enviado a ' + (av.detalle || '').replace('email enviado a ', '') : av.detalle;
  if (av.atencion) out.previstos.push('ATENCIÓN (' + nombre + '): ' + av.atencion);
}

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
  if (!yaSena) previstos.push(textoAviso_('reserva confirmada', j, cod));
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
    var av = enviarAviso_('confirmada', j, cod, { email: function () { var em = emailConfirmada_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'reserva confirmada');
  }
  out.guardado = true;
  return out;
}

var EMAIL_PAGO = {
  es: { asunto: 'Pago completo recibido - Casa Bela Cembalo', titulo: 'Hola NOMBRE, ¡recibimos tu pago completo!',
    p1: 'Tu reserva está al día: recibimos el pago final (saldo más depósito de garantía reembolsable).',
    p2: '24 horas antes de tu llegada te enviamos las instrucciones de check-in. Si tenés dudas, respondé este mail.',
    p2hoy: 'Como llegás hoy, en la próxima hora te enviamos las instrucciones de check-in. Si tenés dudas, respondé este mail.',
    pago: 'Pago completo recibido', dep: 'Incluye depósito de garantía (reembolsable)' },
  en: { asunto: 'Full payment received - Casa Bela Cembalo', titulo: 'Hi NOMBRE, we received your full payment!',
    p1: 'Your booking is all set: we received the final payment (balance plus refundable security deposit).',
    p2: 'We will send you the check-in instructions 24 hours before you arrive. If you have any questions, just reply to this email.',
    p2hoy: 'Since you arrive today, we will send you the check-in instructions within the next hour. If you have any questions, just reply to this email.',
    pago: 'Full payment received', dep: 'Includes security deposit (refundable)' },
  pt: { asunto: 'Pagamento completo recebido - Casa Bela Cembalo', titulo: 'Olá NOMBRE, recebemos seu pagamento completo!',
    p1: 'Sua reserva está em dia: recebemos o pagamento final (saldo mais depósito de garantia reembolsável).',
    p2: '24 horas antes da chegada enviamos as instruções de check-in. Se tiver dúvidas, responda este email.',
    p2hoy: 'Como você chega hoje, enviaremos as instruções de check-in na próxima hora. Se tiver dúvidas, responda este email.',
    pago: 'Pagamento completo recebido', dep: 'Inclui depósito de garantia (reembolsável)' }
};

/** Email de pago completo recibido. j = archivo de la reserva. Devuelve { asunto, html, texto }. */
function emailPagoCompleto_(j, cod) {
  var idioma = EMAIL_PAGO[j.idioma] ? j.idioma : 'es', c = EMAIL_PAGO[idioma];
  var total = Number(j.estadia) + 60, deposito = total * 0.2;
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  var p2 = String(j.llegada) <= hoy ? c.p2hoy : c.p2;
  var filas = filasEmail_(idioma, cod, j.llegada, j.salida, j.noches);
  filas.push([c.pago, usdEmail_(total, idioma)]);
  filas.push([c.dep, usdEmail_(deposito, idioma)]);
  var nombre = String(j.nombre || '').split(' ')[0];
  var titulo = c.titulo.replace('NOMBRE', nombre);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.p1 + '\n\n' + p2 + '\n\n' + url,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: [c.p1, p2], filas: filas, url: url }) };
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
  if (!yaPago) previstos.push(textoAviso_('pago completo recibido', j, cod));
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;

  if (!yaBanco) est.getRange(fila, cBanco).setNumberFormat('@').setValue(textoBanco);
  if (!yaObs) est.getRange(fila, cObs).setNumberFormat('@').setValue(obs ? obs + ' · ' + textoObs : textoObs);
  if (!yaPago) {
    j.etapas = et; j.etapas.pago_final = { estado: 'hecho', fecha: hoy };
    f.setContent(JSON.stringify(j, null, 2));
    var av = enviarAviso_('pago', j, cod, { email: function () { var em = emailPagoCompleto_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'pago completo');
  }
  out.guardado = true;
  return out;
}

var EMAIL_DEVUELTO = {
  es: { asunto: 'Depósito devuelto - Casa Bela Cembalo', titulo: 'Hola NOMBRE, te devolvimos tu depósito',
    p1: 'Ya realizamos la devolución del depósito de garantía de tu reserva. ¡Gracias por alojarte en Casa Bela Cembalo!',
    p2: 'Si tenés alguna duda sobre la devolución, respondé este mail.', fila: 'Depósito devuelto' },
  en: { asunto: 'Deposit returned - Casa Bela Cembalo', titulo: 'Hi NOMBRE, we returned your deposit',
    p1: 'We have returned the security deposit for your booking. Thank you for staying at Casa Bela Cembalo!',
    p2: 'If you have any questions about the refund, just reply to this email.', fila: 'Deposit returned' },
  pt: { asunto: 'Depósito devolvido - Casa Bela Cembalo', titulo: 'Olá NOMBRE, devolvemos seu depósito',
    p1: 'Já devolvemos o depósito de garantia da sua reserva. Obrigado por se hospedar na Casa Bela Cembalo!',
    p2: 'Se tiver dúvidas sobre a devolução, responda este email.', fila: 'Depósito devolvido' }
};
function emailDevuelto_(j, cod) {
  var idioma = EMAIL_DEVUELTO[j.idioma] ? j.idioma : 'es', c = EMAIL_DEVUELTO[idioma];
  var deposito = (Number(j.estadia) + 60) * 0.2;
  var filas = filasEmail_(idioma, cod, j.llegada, j.salida, j.noches);
  filas.push([c.fila, usdEmail_(deposito, idioma)]);
  var nombre = String(j.nombre || '').split(' ')[0];
  var titulo = c.titulo.replace('NOMBRE', nombre);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.p1 + '\n\n' + c.p2 + '\n\n' + url,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: [c.p1, c.p2], filas: filas, url: url }) };
}

/** a = { codigo }. Requiere Pago completo hecho. En modo prueba solo informa. Avisa al huesped una sola vez por reserva; la fecha del paso la anota el panel. */
function depositoDevuelto(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName(cod + '.json');
  if (!it.hasNext()) return { ok: false, error: 'No encontre ' + cod + '.json en la carpeta.' };
  var f = it.next(), j = JSON.parse(f.getBlob().getDataAsString()), et = j.etapas || {};
  if (!et.pago_final || et.pago_final.estado !== 'hecho')
    return { ok: false, error: 'El pago completo de ' + cod + ' todavia no figura como recibido: no hay deposito para devolver.' };
  var deposito = (Number(j.estadia) + 60) * 0.2;
  var previstos = ['Marcar "Depósito devuelto" (' + usd_(deposito) + ')'];
  if (!j.aviso_devuelto) previstos.push(textoAviso_('depósito devuelto', j, cod));
  else previstos.push('El aviso de depósito devuelto ya se había enviado antes (no se repite)');
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  j.etapas = et;
  if (!et.deposito || et.deposito.estado !== 'hecho') { et.deposito = { estado: 'hecho', fecha: hoy }; f.setContent(JSON.stringify(j, null, 2)); }   // Mis reservas lo lee de aca
  if (!j.aviso_devuelto) {
    var av = enviarAviso_('devuelto', j, cod, { email: function () { var em = emailDevuelto_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'depósito devuelto');
    if (av.ok) { j.aviso_devuelto = hoy; f.setContent(JSON.stringify(j, null, 2)); }
  }
  out.guardado = true;
  return out;
}

var EMAIL_CANCELADA = {
  es: { asunto: 'Reserva cancelada - Casa Bela Cembalo', titulo: 'Hola NOMBRE, tu reserva fue cancelada',
    p: ['Te confirmamos que la reserva que figura abajo fue cancelada.', 'Si corresponde algún pago a devolver, te escribimos por este medio con los detalles, según lo previsto en tu contrato. Si tenés alguna duda, respondé este mail.'] },
  en: { asunto: 'Booking cancelled - Casa Bela Cembalo', titulo: 'Hi NOMBRE, your booking was cancelled',
    p: ['We confirm that the booking below has been cancelled.', 'If any payment is due back to you, we will write to you here with the details, as set out in your contract. If you have any questions, just reply to this email.'] },
  pt: { asunto: 'Reserva cancelada - Casa Bela Cembalo', titulo: 'Olá NOMBRE, sua reserva foi cancelada',
    p: ['Confirmamos que a reserva abaixo foi cancelada.', 'Se houver algum valor a ser devolvido, escreveremos por aqui com os detalhes, conforme previsto no seu contrato. Se tiver dúvidas, responda este email.'] }
};
function emailCancelada_(j, cod) {
  var idioma = EMAIL_CANCELADA[j.idioma] ? j.idioma : 'es', c = EMAIL_CANCELADA[idioma];
  var titulo = c.titulo.replace('NOMBRE', String(j.nombre || '').split(' ')[0]);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  return { asunto: c.asunto, texto: titulo + '\n\n' + c.p.join('\n\n') + '\n\n' + url,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: c.p, filas: filasEmail_(idioma, cod, j.llegada, j.salida, j.noches), url: url }) };
}

/** Fila de la reserva directa en Estadias: al cancelar pasa a "Cancelada" (la cancela el huesped) o "Cancelada (anfitrión)" (cancelamos nosotros: sigue contando como visita del huesped recurrente). Al restaurar vuelve a "Confirmada". Devuelve un texto corto con lo hecho. */
function estadiaMarcarCancelada_(cod, nosotros, restaurar, hoy) {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), sh = ss.getSheetByName('Estadias');
  if (!sh) return 'No encontré la hoja Estadias';
  var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var r = abLeerEstadias_(sh).filter(function (x) { return x.cod === cod; })[0];
  if (!r) return 'La reserva ' + cod + ' todavía no tiene fila en Estadias (no hay nada que cambiar)';
  var cObs = h.indexOf('Observaciones') + 1, obs = cObs > 0 ? String(sh.getRange(r.fila, cObs).getDisplayValue() || '') : '';
  var reMarca = /;?\s*Cancelada el \d{4}-\d{2}-\d{2} \((?:por nosotros|por el huésped)\)/g;
  if (restaurar) {
    if (!/^Cancelada/i.test(String(r.estado))) return 'La fila de ' + cod + ' en Estadias ya estaba activa';
    abEscribirFila_(sh, h, r.fila, { 'Estado reserva': 'Confirmada', 'Observaciones': obs.replace(reMarca, '').replace(/^;\s*/, '') });
    return 'Estadias: ' + cod + ' vuelve a Confirmada';
  }
  if (/^Cancelada/i.test(String(r.estado))) return 'La fila de ' + cod + ' en Estadias ya figuraba como ' + r.estado;
  var est = nosotros ? 'Cancelada (anfitrión)' : 'Cancelada';
  abEscribirFila_(sh, h, r.fila, { 'Estado reserva': est, 'Observaciones': (obs.replace(reMarca, '') ? obs.replace(reMarca, '') + '; ' : '') + 'Cancelada el ' + hoy + (nosotros ? ' (por nosotros)' : ' (por el huésped)') });
  return 'Estadias: ' + cod + ' marcada ' + est;
}

/** a = { codigo, accion: 'cancelar' | 'restaurar', avisar }. Marca la reserva como cancelada (Mis reservas la muestra asi) y, si avisar, le escribe al huesped una sola vez. En modo prueba solo informa. La fecha en la hoja la anota el panel. */
function reservaCancelada(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var accion = a.accion === 'restaurar' ? 'restaurar' : 'cancelar', avisar = a.avisar === true || a.avisar === 'true' || a.avisar === '1';
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName(cod + '.json');
  if (!it.hasNext()) return { ok: false, error: 'No encontre ' + cod + '.json en la carpeta.' };
  var f = it.next(), j = JSON.parse(f.getBlob().getDataAsString()), et = j.etapas = j.etapas || {};
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  var previstos = [], out;
  if (accion === 'restaurar') {
    previstos.push('Quitar la marca de cancelada de ' + cod + ' (Mis reservas vuelve a mostrarla activa)');
    previstos.push('Estadias: la fila de ' + cod + ' vuelve a Confirmada');
    previstos.push('Bloqueos directos: las fechas de ' + cod + ' se vuelven a bloquear en la web');
    out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
    if (prueba) return out;
    var s0 = et.solicitud || {};
    et.solicitud = { fecha: s0.fecha, estado: s0.antes || 'hecho' };
    if (j.devolucion && j.devolucion.estado === 'pendiente') delete j.devolucion;
    if (et.devolucion && et.devolucion.estado === 'pendiente') delete et.devolucion;
    f.setContent(JSON.stringify(j, null, 2));
    try { out.estadias = estadiaMarcarCancelada_(cod, false, true, hoy); } catch (e) { out.estadias = 'No pude actualizar Estadias: ' + e.message; }
    try { out.bloqueo = bloqueoDirectoMarcar_(cod, true, j); } catch (e) { out.bloqueo = 'No pude actualizar Bloqueos directos: ' + e.message; }
    try { webCalendarioActualizar_(); } catch (e) {}
    out.guardado = true; return out;
  }
  var nosotros = a.nosotros === true || a.nosotros === 'true' || a.nosotros === '1';
  previstos.push('Marcar ' + cod + ' como cancelada en Mis reservas');
  previstos.push('Estadias: marcar la fila de ' + cod + ' como ' + (nosotros ? 'Cancelada (anfitrión): sigue contando como visita del huésped' : 'Cancelada: no cuenta como visita'));
  previstos.push('Bloqueos directos: liberar las fechas de ' + cod + ' en la web y en el calendario que recibe Airbnb');
  var calcDev = calcularDevolucion_(j, nosotros);
  if (calcDev.aDevolver > 0) previstos.push('Devolución a hacer: ' + usd_(calcDev.aDevolver) + ' (pagado ' + usd_(calcDev.pagado) + (calcDev.retencion > 0 ? ', retención ' + Math.round(calcDev.pct * 100) + ' % de la seña = ' + usd_(calcDev.retencion) : ', sin retención') + '), plazo ' + fecha_(calcDev.plazo));
  previstos.push(avisar ? (j.aviso_cancelada ? 'El aviso de cancelación ya se había enviado antes (no se repite)' : textoAviso_('cancelación', j, cod)) : 'No se avisa al huésped (lo decidiste vos)');
  out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false, devolucion: calcDev };
  if (prueba) return out;
  var s1 = et.solicitud || {};
  if (s1.estado !== 'cancelado') et.solicitud = { fecha: s1.fecha, estado: 'cancelado', antes: s1.estado || 'hecho', cancelada: hoy };
  calcDev = calcularDevolucion_(j, nosotros);   // ya con la fecha de cancelacion guardada
  out.devolucion = calcDev;
  if (!(et.devolucion && et.devolucion.estado === 'hecho')) {
    j.devolucion = { estado: 'pendiente', aDevolver: calcDev.aDevolver, retencion: calcDev.retencion, pct: calcDev.pct, plazo: calcDev.plazo, nosotros: nosotros };
    if (calcDev.aDevolver > 0) et.devolucion = { estado: 'pendiente', monto: calcDev.aDevolver, retencion: calcDev.retencion, pct: calcDev.pct, plazo: calcDev.plazo, pagado: calcDev.pagado };   // Mis reservas lo lee de aca
    else delete et.devolucion;
  }
  f.setContent(JSON.stringify(j, null, 2));
  try { out.estadias = estadiaMarcarCancelada_(cod, nosotros, false, hoy); } catch (e) { out.estadias = 'No pude actualizar Estadias: ' + e.message; }
  try { out.bloqueo = bloqueoDirectoMarcar_(cod, false, j); } catch (e) { out.bloqueo = 'No pude actualizar Bloqueos directos: ' + e.message; }
  try { webCalendarioActualizar_(); } catch (e) {}
  if (avisar && !j.aviso_cancelada) {
    var av = enviarAviso_('cancelada', j, cod, { email: function () { var em = emailCancelada_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'cancelación');
    if (av.ok) { j.aviso_cancelada = hoy; f.setContent(JSON.stringify(j, null, 2)); }
  }
  out.guardado = true;
  return out;
}

/** Libera (restaurar = false) o vuelve a bloquear (restaurar = true) las fechas de una reserva directa en la pestaña "Bloqueos directos" (la web y el calendario que recibe Airbnb salen de ahi). Devuelve un texto. */
function bloqueoDirectoMarcar_(cod, restaurar, j) {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), bl = ss.getSheetByName('Bloqueos directos');
  var fila = bl ? filaEnColumna_(bl, 1, cod) : 0;
  if (!restaurar) {
    if (fila > 0) { bl.deleteRow(fila); return 'Bloqueos directos: fechas liberadas'; }
    return 'Bloqueos directos: no había bloqueo de ' + cod;
  }
  if (fila > 0) return 'Bloqueos directos: ya estaba bloqueado';
  if (!bl) { bl = ss.insertSheet('Bloqueos directos'); bl.getRange(1, 1, 1, 3).setValues([['Código', 'Desde', 'Hasta']]); }
  bl.getRange(bl.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[cod, j.llegada, j.salida]]);
  return 'Bloqueos directos: fechas bloqueadas de nuevo';
}

/* ---------- Cancelacion pedida por el huesped desde Mis reservas (publica: codigo + verificacion) ---------- */
// La llama doGet (Panel.gs):  ?tipo=cancelar_info&codigo=CBC-...        -> informa que pasaria (no cambia nada)
//                              ?tipo=cancelar&codigo=CBC-...&v=XXXX      -> cancela (v = ultimos 4 digitos del telefono; si no hay telefono, el email)
// Se puede con la sena recibida o, sin sena, con el contrato ya enviado (cancela la solicitud); siempre antes del check-in. Es lo mismo que "Cancelar y avisar" del panel (sin "Cancelamos nosotros").
function cancelarContexto_(cod) {
  var cache = CacheService.getScriptCache();
  cod = String(cod || '').toUpperCase().trim();
  if (parseInt(cache.get('canc_fallos') || '0', 10) >= 20) return { error: 'espera' };
  var fallo = function (e) { cache.put('canc_fallos', String(parseInt(cache.get('canc_fallos') || '0', 10) + 1), 600); return { error: e }; };
  if (!/^CBC-\d{4}-[A-Z0-9]{4}$/.test(cod)) return fallo('nf');
  var r = leerReserva_(cod);
  if (r.error) return fallo('nf');
  if (prop_('MODO_PRUEBA') !== '0') return { error: 'prueba' };
  var j = r.j, et = j.etapas || {}, hoy = hoyMontevideo_();
  if (et.solicitud && et.solicitud.estado === 'cancelado') return { error: 'cancelada' };
  var conSena = !!(et.sena && et.sena.estado === 'hecho'), enviado = !!(j.firma && j.firma.request_id);   // sin sena se puede cancelar la SOLICITUD si el contrato ya fue enviado
  if (!conSena && !enviado) return { error: 'sin_sena' };
  if ((et.llegada && et.llegada.estado === 'hecho') || diasEntre_(hoy, j.llegada) <= 0) return { error: 'en_curso' };
  return { cod: cod, j: j, et: et, hoy: hoy, cache: cache, conSena: conSena };
}

function cancelarInfoPublico_(cod) {
  var c = cancelarContexto_(cod);
  if (c.error) return c;
  var calc = calcularDevolucion_(c.j, false), m = montos_(Number(c.j.estadia));
  var tel = String(c.j.telefono || '').replace(/\D/g, '');
  if (!c.conSena) return { ok: true, conSena: false, dias: calc.dias, pct: 0, sena: 0, retencion: 0, pagado: 0, aDevolver: 0, plazo: '', deposito: 0, verif: tel.length >= 4 ? 'tel' : 'email' };
  return { ok: true, conSena: true, dias: calc.dias, pct: Math.round(calc.pct * 100), sena: calc.sena, retencion: calc.retencion, pagado: calc.pagado,
    aDevolver: calc.aDevolver, plazo: calc.plazo, deposito: (c.et.pago_final && c.et.pago_final.estado === 'hecho') ? redondear2_(m.deposito) : 0,
    verif: tel.length >= 4 ? 'tel' : 'email' };
}

function cancelarPublico_(cod, verif) {
  var c = cancelarContexto_(cod);
  if (c.error) return c;
  var j = c.j, clave = 'canc_v_' + c.cod;
  if (parseInt(c.cache.get(clave) || '0', 10) >= 5) return { error: 'espera' };
  var tel = String(j.telefono || '').replace(/\D/g, ''), v = String(verif || '').trim(), ok;
  if (tel.length >= 4) ok = v.replace(/\s/g, '') === tel.slice(-4);
  else ok = v !== '' && v.toLowerCase() === String(j.email || '').trim().toLowerCase();
  if (!ok) { c.cache.put(clave, String(parseInt(c.cache.get(clave) || '0', 10) + 1), 3600); return { error: 'verif' }; }
  var res = reservaCancelada({ codigo: c.cod, accion: 'cancelar', avisar: true, nosotros: false });
  if (!res || !res.ok || res.modo !== 'REAL') return { error: 'fallo' };
  var dv = res.devolucion || {}, notas = [];
  try { solicitudMarcarCancelada_(c.cod, c.hoy, dv); } catch (e) { notas.push('No pude actualizar la hoja Solicitudes: ' + e.message); }
  if (res.estadias && /^No pude/.test(String(res.estadias))) notas.push(res.estadias);
  if (res.bloqueo && /^No pude/.test(String(res.bloqueo))) notas.push(res.bloqueo);
  try {
    var cuerpo;
    if (c.conSena) {
      cuerpo = ['El huésped canceló la reserva desde Mis reservas.', '',
        'Huésped: ' + j.nombre, 'Reserva: ' + c.cod, 'Fechas: ' + fecha_(j.llegada) + ' a ' + fecha_(j.salida), 'Cancelada el: ' + fecha_(c.hoy),
        'Retención: ' + Math.round((dv.pct || 0) * 100) + ' % de la seña (' + usd_(dv.retencion || 0) + ')',
        'A devolver: ' + usd_(dv.aDevolver || 0) + (dv.aDevolver > 0 ? ' · plazo ' + fecha_(dv.plazo) : ''), '',
        'Qué hacer:', '1) La devolución aparece en Hoy → Necesita tu atención. Hacela y marcala hecha en Solicitudes → Archivadas.',
        '2) Anulá el contrato en Zoho.', '3) Las fechas ya quedaron libres en la web.'];
    } else {
      cuerpo = ['El huésped canceló la SOLICITUD desde Mis reservas (todavía no había pagado la seña).', '',
        'Huésped: ' + j.nombre, 'Solicitud: ' + c.cod, 'Fechas: ' + fecha_(j.llegada) + ' a ' + fecha_(j.salida), 'Cancelada el: ' + fecha_(c.hoy), '',
        'Qué hacer:', '1) Anulá el contrato en Zoho (ya estaba enviado).', '2) No hay devolución: no se había recibido seña.',
        '3) La solicitud pasó a Solicitudes → Archivadas.'];
    }
    if (notas.length) { cuerpo.push('', 'ATENCIÓN, revisar a mano:'); notas.forEach(function (n) { cuerpo.push('- ' + n); }); }
    var cnAsunto = (c.conSena ? 'Cancelación desde Mis reservas: ' : 'Solicitud cancelada desde Mis reservas: ') + j.nombre + ' (' + c.cod + ')';
    var cnOp = { name: 'BCG Panel' };
    try { cnOp.htmlBody = emailAvisoHtml_({ etiqueta: c.conSena ? 'Reserva cancelada' : 'Solicitud cancelada', tono: 'rojo', titulo: cnAsunto, cuerpo: cuerpo.join('\n') }); } catch (_) {}
    GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), cnAsunto, cuerpo.join('\n'), cnOp);
  } catch (e) {}
  return { ok: true, conSena: c.conSena, aDevolver: dv.aDevolver || 0, retencion: dv.retencion || 0, pct: Math.round((dv.pct || 0) * 100), plazo: dv.aDevolver > 0 ? (dv.plazo || '') : '' };
}

/** Anota la cancelacion en la hoja Solicitudes (col. V = fecha; AA y AB = devolucion a hacer y plazo), igual que hace el panel al cancelar a mano. */
function solicitudMarcarCancelada_(cod, hoy, dv) {
  var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0], v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][24] || '').trim().toUpperCase() !== cod) continue;
    sh.getRange(i + 1, 22).setNumberFormat('@').setValue(hoy);
    if (dv && dv.aDevolver > 0) sh.getRange(i + 1, 27, 1, 2).setNumberFormat('@').setValues([[Number(dv.aDevolver).toFixed(2), dv.plazo]]);
    return true;
  }
  throw new Error('no encontré la fila de ' + cod);
}

/* ---------- Devoluciones de reservas canceladas (clausula CUARTA del contrato) ---------- */
// Se retiene de la sena segun los dias entre la cancelacion y el check-in: 14 o mas 0 %, 13 a 7 20 %, 6 a 3 30 %, 2 o menos 50 %.
// Lo demas que se haya pagado (pago final) se devuelve entero, dentro de 7 dias. Si cancelamos nosotros: 100 %.
function pctRetencion_(dias) { return dias >= 14 ? 0 : dias >= 7 ? 0.2 : dias >= 3 ? 0.3 : 0.5; }
function diasEntre_(a, b) {
  var x = String(a).split('-'), y = String(b).split('-');
  return Math.round((Date.UTC(+y[0], +y[1] - 1, +y[2]) - Date.UTC(+x[0], +x[1] - 1, +x[2])) / 86400000);
}
function sumarDias_(iso, n) {
  var p = String(iso).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
function redondear2_(n) { return Math.round(n * 100) / 100; }
function hoyMontevideo_() { return Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd'); }

/** j = archivo de la reserva. nosotros = true si cancelamos nosotros (100 %). Devuelve el calculo; no escribe nada. */
function calcularDevolucion_(j, nosotros) {
  var et = j.etapas || {}, m = montos_(Number(j.estadia));
  var sena = (et.sena && et.sena.estado === 'hecho') ? m.sena : 0;
  var final = (et.pago_final && et.pago_final.estado === 'hecho') ? m.pagoFinal : 0;
  var canc = (et.solicitud && et.solicitud.cancelada) || hoyMontevideo_();
  var dias = diasEntre_(canc, j.llegada);
  var pct = nosotros ? 0 : pctRetencion_(dias);
  var ret = redondear2_(sena * pct);
  return { pagado: redondear2_(sena + final), sena: redondear2_(sena), pagoFinal: redondear2_(final), cancelada: canc, dias: dias,
    pct: pct, retencion: ret, aDevolver: redondear2_(sena + final - ret), plazo: sumarDias_(canc, 7), nosotros: !!nosotros };
}

var EMAIL_DEVOLUCION = {
  es: { asunto: 'Devolución realizada - Casa Bela Cembalo', titulo: 'Hola NOMBRE, realizamos tu devolución',
    p1: 'Ya realizamos la devolución de MONTO de tu reserva cancelada.',
    ret: 'Según la cláusula de cancelación de tu contrato, se retuvo RET (PCT % de la seña).',
    p2: 'Según el medio de pago, puede demorar unos días en verse reflejada. Si tenés alguna duda, respondé este mail.', fila: 'Devolución' },
  en: { asunto: 'Refund sent - Casa Bela Cembalo', titulo: 'Hi NOMBRE, we sent your refund',
    p1: 'We have refunded MONTO for your cancelled booking.',
    ret: 'As set out in the cancellation clause of your contract, RET (PCT % of the booking deposit) was retained.',
    p2: 'Depending on your payment method, it may take a few days to show up. If you have any questions, just reply to this email.', fila: 'Refund' },
  pt: { asunto: 'Devolução realizada - Casa Bela Cembalo', titulo: 'Olá NOMBRE, realizamos sua devolução',
    p1: 'Já realizamos a devolução de MONTO da sua reserva cancelada.',
    ret: 'Conforme a cláusula de cancelamento do seu contrato, foi retido RET (PCT % do sinal).',
    p2: 'Dependendo do meio de pagamento, pode levar alguns dias para aparecer. Se tiver dúvidas, responda este email.', fila: 'Devolução' }
};
function emailDevolucion_(j, cod) {
  var idioma = EMAIL_DEVOLUCION[j.idioma] ? j.idioma : 'es', c = EMAIL_DEVOLUCION[idioma], d = j.devolucion || {};
  var titulo = c.titulo.replace('NOMBRE', String(j.nombre || '').split(' ')[0]);
  var parrafos = [c.p1.replace('MONTO', usdEmail_(Number(d.monto) || 0, idioma))];
  if (Number(d.retencion) > 0) parrafos.push(c.ret.replace('RET', usdEmail_(Number(d.retencion), idioma)).replace('PCT', String(Math.round((Number(d.pct) || 0) * 100))));
  parrafos.push(c.p2);
  var filas = filasEmail_(idioma, cod, j.llegada, j.salida, j.noches);
  filas.push([c.fila, usdEmail_(Number(d.monto) || 0, idioma)]);
  var url = 'https://belacembalogroup.com/app/mis-reservas/#' + encodeURIComponent(cod);
  return { asunto: c.asunto, texto: titulo + '\n\n' + parrafos.join('\n\n') + '\n\n' + url,
    html: emailHtml_({ idioma: idioma, titulo: titulo, parrafos: parrafos, filas: filas, url: url }) };
}

/** a = { codigo, accion: 'calcular' | 'ajustar' | 'hecha', nosotros, monto, fecha, nota }. 'calcular' no escribe nada; 'ajustar' cambia el monto pendiente. 'hecha' marca la devolucion (Mis reservas la lee de etapas.devolucion) y avisa al huesped una sola vez. En modo prueba solo informa. La hoja la actualiza el panel. */
function devolucionReserva(a) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cod = String(a.codigo || '').toUpperCase();
  var r = leerReserva_(cod);
  if (r.error) return { ok: false, error: r.error };
  var j = r.j, f = r.f, et = j.etapas = j.etapas || {};
  if (!et.solicitud || et.solicitud.estado !== 'cancelado') return { ok: false, error: 'La reserva ' + cod + ' no figura como cancelada.' };
  var nosotros = a.nosotros === true || a.nosotros === 'true' || a.nosotros === '1';
  var calc = calcularDevolucion_(j, nosotros);
  if (a.accion === 'ajustar') {   // el propietario cambia el monto (o marca que cancelamos nosotros): se actualiza lo que ve el huesped
    if (et.devolucion && et.devolucion.estado === 'hecho') return { ok: false, error: 'La devolución de ' + cod + ' ya figura como hecha.' };
    var mAj = redondear2_(Number(String(a.monto).replace(',', '.')));
    if (!(mAj >= 0)) return { ok: false, error: 'El monto a devolver no es válido.' };
    var outAj = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, devolucion: calc, previstos: ['Actualizar la devolución pendiente a ' + usd_(mAj)], guardado: false };
    if (prueba) return outAj;
    j.devolucion = { estado: 'pendiente', aDevolver: mAj, retencion: calc.retencion, pct: calc.pct, plazo: calc.plazo, nosotros: nosotros };
    if (mAj > 0) et.devolucion = { estado: 'pendiente', monto: mAj, retencion: calc.retencion, pct: calc.pct, plazo: calc.plazo, pagado: calc.pagado };
    else delete et.devolucion;
    f.setContent(JSON.stringify(j, null, 2));
    outAj.guardado = true; return outAj;
  }
  if (a.accion !== 'hecha') return { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, devolucion: calc, previstos: [] };
  if (et.devolucion && et.devolucion.estado === 'hecho') return { ok: false, error: 'La devolución de ' + cod + ' ya figura como hecha el ' + fecha_(et.devolucion.fecha) + '.' };
  var monto = Number(String(a.monto).replace(',', '.'));
  if (!(monto >= 0)) return { ok: false, error: 'El monto a devolver no es válido.' };
  monto = redondear2_(monto);
  var hoy = hoyMontevideo_(), fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(a.fecha || '')) ? String(a.fecha) : hoy;
  var nota = String(a.nota || '').slice(0, 200);
  var previstos = ['Marcar la devolución de ' + usd_(monto) + ' como hecha el ' + fecha_(fecha) + ' (Mis reservas muestra «Devolución enviada»)'];
  var porWa = waProp_('WHATSAPP_DEVOLUCION') === '1' && canalAviso_(j, cod) === 'whatsapp';
  if (!j.aviso_devolucion) previstos.push(porWa
    ? 'Enviar el WhatsApp de devolución (' + String(j.idioma || 'es').toUpperCase() + ') a ' + j.telefono + ' (si falla, va el email de respaldo)'
    : 'Enviar el email de devolución a ' + j.email);
  else previstos.push('El aviso de devolución ya se había enviado antes (no se repite)');
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false, devolucion: calc };
  if (prueba) return out;
  j.devolucion = { estado: 'hecho', fecha: fecha, monto: monto, retencion: calc.retencion, pct: calc.pct, nota: nota };
  et.devolucion = { estado: 'hecho', fecha: fecha, monto: monto, retencion: calc.retencion, pct: calc.pct, plazo: calc.plazo, pagado: calc.pagado };
  f.setContent(JSON.stringify(j, null, 2));
  if (!j.aviso_devolucion) {
    var av = enviarAviso_('devolucion', j, cod, { email: function () { var em = emailDevolucion_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'devolución');
    if (av.ok) { j.aviso_devolucion = hoy; f.setContent(JSON.stringify(j, null, 2)); }
  }
  out.guardado = true;
  return out;
}

function leerReserva_(cod) {
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName(cod + '.json');
  if (!it.hasNext()) return { error: 'No encontre ' + cod + '.json en la carpeta.' };
  var f = it.next();
  return { carpeta: carpeta, f: f, j: JSON.parse(f.getBlob().getDataAsString()) };
}

/* ---------- Instrucciones de check-in / check-out por email (PDF adjunto, sin firma) ---------- */
// Los PDF viven en la carpeta Plantillas de Drive, con estos nombres (ES obligatorio; EN y PT opcionales, si faltan se usa el ES):
//   "Instrucciones check-in ES.pdf" / "... EN.pdf" / "... PT.pdf"   y   "Instrucciones check-out ES.pdf" / EN / PT
var PLANTILLAS_DRIVE = '1P6tnAa_NB6CjbowYU9mybmfGzFkdrMa_';
var SOLICITUDES_SHEET = '1r5VL-lvUuQZkbX1HAj3FJl2DDYM2yYOus5ETgYzgYVo';
var INSTR = {
  ingreso: { pdf: 'Instrucciones check-in', clave: 'ingreso', col: 18, horas: 24, campo: 'llegada',
    asunto: { es: 'Instrucciones de check-in - Casa Bela Cembalo', en: 'Check-in instructions - Casa Bela Cembalo', pt: 'Instrucoes de check-in - Casa Bela Cembalo' },
    texto: {
      es: 'Hola NOMBRE, te enviamos adjuntas las instrucciones de check-in de tu reserva CODIGO. Cualquier duda, respondé este mail. ¡Te esperamos!',
      en: 'Hi NOMBRE, attached are the check-in instructions for your booking CODIGO. If you have any questions, just reply to this email. We look forward to hosting you!',
      pt: 'Ola NOMBRE, enviamos em anexo as instrucoes de check-in da sua reserva CODIGO. Qualquer duvida, responda este email. Esperamos voce!' } },
  egreso: { pdf: 'Instrucciones check-out', clave: 'egreso', col: 20, horas: 24, campo: 'salida',
    asunto: { es: 'Instrucciones de check-out - Casa Bela Cembalo', en: 'Check-out instructions - Casa Bela Cembalo', pt: 'Instrucoes de check-out - Casa Bela Cembalo' },
    texto: {
      es: 'Hola NOMBRE, te enviamos adjuntas las instrucciones de check-out de tu reserva CODIGO. ¡Gracias por elegirnos!',
      en: 'Hi NOMBRE, attached are the check-out instructions for your booking CODIGO. Thank you for staying with us!',
      pt: 'Ola NOMBRE, enviamos em anexo as instrucoes de check-out da sua reserva CODIGO. Obrigado por nos escolher!' } }
};

function pdfInstrucciones_(tipo, idioma) {
  var carp = DriveApp.getFolderById(PLANTILLAS_DRIVE), orden = [idioma, 'es'];
  for (var i = 0; i < orden.length; i++) {
    var it = carp.getFilesByName(INSTR[tipo].pdf + ' ' + orden[i].toUpperCase() + '.pdf');
    if (it.hasNext()) return it.next();
  }
  return null;
}

/** Marca la etapa en la hoja Solicitudes (solo cuando lo manda el automatico; el panel marca el suyo). */
function marcarSolicitud_(cod, col, hoy) {
  var sh = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0];
  var fila = filaEnColumna_(sh, 25, cod);
  if (fila) sh.getRange(fila, col).setNumberFormat('@').setValue(hoy);
  return !!fila;
}

/** Envia el email con el PDF. tipo = 'ingreso' | 'egreso'. auto = true cuando lo manda el disparador. */
function enviarInstrucciones_(cod, tipo, auto) {
  var prueba = prop_('MODO_PRUEBA') !== '0', cfg = INSTR[tipo];
  var r = leerReserva_(cod);
  if (r.error) return { ok: false, error: r.error };
  var j = r.j, et = j.etapas || {};
  if (tipo === 'ingreso' && (!et.pago_final || et.pago_final.estado !== 'hecho'))
    return { ok: false, error: 'Primero hay que marcar Pago completo recibido de ' + cod + '.' };
  if (tipo === 'egreso' && (!et.llegada || et.llegada.estado !== 'hecho'))
    return { ok: false, error: 'Primero hay que marcar Check in completo de ' + cod + '.' };
  var ya = j.instrucciones && j.instrucciones[cfg.clave];
  if (auto && ya) return { ok: false, error: 'Ya enviado el ' + ya + '.' };
  var idioma = ['es', 'en', 'pt'].indexOf(j.idioma) >= 0 ? j.idioma : 'es';
  var pdf = pdfInstrucciones_(tipo, idioma);
  if (!pdf) return { ok: false, error: 'No encontre "' + cfg.pdf + ' ES.pdf" en la carpeta Plantillas de Drive. Subilo con ese nombre.' };
  var nombreCorto = String(j.nombre || '').split(' ')[0];
  var cuerpo = cfg.texto[idioma].replace('NOMBRE', nombreCorto).replace('CODIGO', cod);
  var previstos = [
    (canalAviso_(j, cod) === 'whatsapp' ? 'Enviar por WhatsApp a ' + j.telefono : 'Enviar a ' + j.email) + ' (' + idioma.toUpperCase() + ') con el PDF "' + pdf.getName() + '"',
    'Anotar la fecha de envio en ' + cod + '.json' + (auto ? ' y marcar la etapa en la hoja Solicitudes' : '')
  ];
  if (ya && !auto) previstos.unshift('OJO: ya se habia enviado el ' + ya + '; esto lo manda otra vez');
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;
  // Boton "Abrir el PDF": el PDF queda con link de Drive (cualquiera con el enlace puede verlo). Si falla, el email sale igual sin el boton.
  var pdfUrl = '', pdfId = '';
  try { pdf.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); pdfUrl = pdf.getUrl(); pdfId = pdf.getId(); } catch (e) { pdfUrl = ''; pdfId = ''; }
  var av = enviarAviso_(tipo === 'ingreso' ? 'checkin' : 'checkout', j, cod, { pdfId: pdfId, email: function () {
    GmailApp.sendEmail(j.email, cfg.asunto[idioma], cuerpo,
      { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(idioma), attachments: [pdf.getBlob()], htmlBody: htmlInstrucciones_(j, cod, tipo, idioma, pdfUrl) }); } });
  if (!av.ok) return { ok: false, error: av.atencion };
  out.canal = av.canal; if (av.atencion) out.previstos.push('ATENCIÓN: ' + av.atencion);
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  j.instrucciones = j.instrucciones || {};
  j.instrucciones[cfg.clave] = hoy;
  r.f.setContent(JSON.stringify(j, null, 2));
  if (auto) marcarSolicitud_(cod, cfg.col, hoy);
  out.guardado = true;
  return out;
}

/** a = { codigo }. Botones del panel (se pueden usar antes o despues de la fecha automatica). */
function instruccionesIngreso(a) { return enviarInstrucciones_(String(a.codigo || '').toUpperCase(), 'ingreso', false); }
function instruccionesEgreso(a) { return enviarInstrucciones_(String(a.codigo || '').toUpperCase(), 'egreso', false); }

/**
 * Disparador automatico (cada hora). Check-in: 24 h antes de la fecha de llegada; check-out: 24 h antes de la salida.
 * Respeta el orden: check-in solo con Pago completo recibido; check-out solo con Check in completo; los "completo" solo despues de las instrucciones enviadas. No manda emails antes de las 8:00 (Montevideo).
 * Ademas marca Check in completo (16:00 del dia de llegada) y Check out completo (10:00 del dia de salida) si el paso anterior ya esta hecho.
 * En MODO_PRUEBA solo anota en el registro lo que haria.
 */
function revisarInstrucciones() { return vigiaCorrer_('instrucciones', revisarInstruccionesCore_); }

function revisarInstruccionesCore_() {
  var ahora = new Date(), prueba = prop_('MODO_PRUEBA') !== '0';
  var hora = Number(Utilities.formatDate(ahora, 'America/Montevideo', 'H'));
  var v = SpreadsheetApp.openById(SOLICITUDES_SHEET).getSheets()[0].getDataRange().getValues();
  var hechos = [];
  for (var i = 1; i < v.length; i++) {
    var cod = String(v[i][24] || '').trim();
    if (!cod || v[i][21] || v[i][22]) continue;   // sin codigo, descartada o duplicada
    ['ingreso', 'egreso'].forEach(function (tipo) {
      var cfg = INSTR[tipo];
      if (hora < 8) return;                                  // no mandar emails de madrugada
      if (String(v[i][cfg.col - 1] || '').trim()) return;   // ya marcado en el panel
      var fecha = tipo === 'ingreso' ? v[i][5] : v[i][6];   // F llegada / G salida
      var d = fecha instanceof Date ? fecha : new Date(String(fecha).slice(0, 10) + 'T00:00:00');
      if (isNaN(d.getTime())) return;
      var inicio = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 3, 0, 0));  // 00:00 de Montevideo (UTC-3)
      var limite = new Date(inicio.getTime() - cfg.horas * 3600000);
      var fin = new Date(inicio.getTime() + (tipo === 'ingreso' ? 24 : 12) * 3600000);        // no mandar si ya paso la fecha
      if (ahora < limite || ahora > fin) return;
      var r = enviarInstrucciones_(cod, tipo, true);
      hechos.push(cod + ' ' + tipo + ': ' + (r.ok ? (r.modo === 'REAL' ? 'enviado' : 'PRUEBA, no se envia') : r.error));
    });
  }
  // Check in completo (16:00) y Check out completo (10:00): solo marcan, no envian nada.
  for (var k = 1; k < v.length; k++) {
    var c2 = String(v[k][24] || '').trim();
    if (!c2 || v[k][21] || v[k][22]) continue;
    ['ingreso', 'egreso'].forEach(function (tipo) {
      var m = MARCA[tipo];
      if (String(v[k][m.col - 1] || '').trim()) return;
      var f2 = tipo === 'ingreso' ? v[k][5] : v[k][6];
      var d2 = f2 instanceof Date ? f2 : new Date(String(f2).slice(0, 10) + 'T00:00:00');
      if (isNaN(d2.getTime())) return;
      var desde = new Date(Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate(), HORA_MARCA[tipo] + 3, 0, 0));   // hora de Montevideo (UTC-3)
      if (ahora < desde || ahora > new Date(desde.getTime() + 3 * 86400000)) return;
      var r2 = marcarEtapaFinal_(c2, tipo, true);
      hechos.push(c2 + ' ' + m.nombre + ': ' + (r2.ok ? (r2.modo === 'REAL' ? 'marcado' : 'PRUEBA, no se marca') : r2.error));
    });
  }
  try { hechos = hechos.concat(revisarResenas_(ahora, hora, prueba)); vigiaOk_('resenas'); } catch (e) { hechos.push('Resenas: ' + e.message); vigiaError_('resenas', e.message); }
  try { hechos = hechos.concat(revisarFirmas_(ahora, hora, prueba)); vigiaOk_('firmas'); } catch (e) { hechos.push('Firmas: ' + e.message); vigiaError_('firmas', e.message); }
  Logger.log(prueba ? 'MODO PRUEBA. ' + JSON.stringify(hechos) : JSON.stringify(hechos));
}

/** Ejecutar UNA vez desde el editor: crea el disparador que corre revisarInstrucciones cada hora. */
function instalarDisparadorInstrucciones() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'revisarInstrucciones') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('revisarInstrucciones').timeBased().everyHours(1).create();
  Logger.log('Disparador instalado: revisarInstrucciones cada hora.');
}

/* ---------- Check in completo / Check out completo: solo marcan la etapa (no envian nada) ---------- */
// Hora de Montevideo en que se marcan solas: check-in 16:00, check-out 10:00.
var HORA_MARCA = { ingreso: 16, egreso: 10 };
var MARCA = { ingreso: { etapa: 'llegada', col: 19, nombre: 'Check in completo' }, egreso: { etapa: 'salida', col: 21, nombre: 'Check out completo' } };

function marcarEtapaFinal_(cod, tipo, auto) {
  var prueba = prop_('MODO_PRUEBA') !== '0', m = MARCA[tipo];
  var r = leerReserva_(cod);
  if (r.error) return { ok: false, error: r.error };
  var j = r.j, et = j.etapas || {};
  var previa = tipo === 'ingreso' ? 'ingreso' : 'egreso';
  if (!(j.instrucciones && j.instrucciones[previa]))
    return { ok: false, error: 'Primero hay que marcar Instrucciones de ' + (tipo === 'ingreso' ? 'check-in' : 'check-out') + ' enviado de ' + cod + '.' };
  var ya = et[m.etapa] && et[m.etapa].estado === 'hecho';
  if (auto && ya) return { ok: false, error: 'Ya marcado.' };
  var previstos = [ya ? m.nombre + ' ya figuraba como hecho en ' + cod + '.json'
    : 'Marcar ' + m.nombre + ' como hecho en ' + cod + '.json (Mis reservas)' + (auto ? ' y en la hoja Solicitudes' : '')];
  if (tipo === 'egreso' && !ya) previstos.push(textoAviso_('agradecimiento', j, cod));
  var out = { ok: true, modo: prueba ? 'PRUEBA' : 'REAL', codigo: cod, previstos: previstos, guardado: false };
  if (prueba) return out;
  var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  j.etapas = et; et[m.etapa] = { estado: 'hecho', fecha: hoy };
  r.f.setContent(JSON.stringify(j, null, 2));
  if (auto) marcarSolicitud_(cod, m.col, hoy);
  if (tipo === 'egreso' && !ya) {   // agradecimiento: solo la primera vez que se marca
    var av = enviarAviso_('gracias', j, cod, { email: function () { var em = emailGracias_(j, cod); GmailApp.sendEmail(j.email, em.asunto, em.texto, { name: 'Casa Bela Cembalo - Atlantida', replyTo: emailContacto_(j.idioma), htmlBody: em.html }); } });
    anotarAviso_(out, av, 'agradecimiento');
  }
  out.guardado = true;
  return out;
}
function checkinCompleto(a) { return marcarEtapaFinal_(String(a.codigo || '').toUpperCase(), 'ingreso', false); }
function checkoutCompleto(a) { return marcarEtapaFinal_(String(a.codigo || '').toUpperCase(), 'egreso', false); }

/* ---------- Vista previa del contrato (texto v7: ES / EN / PT) ---------- */
var TEMPORALES = '1voUumTxpzB5j5zsYo2H8Om3n1WChA04r';   // carpeta "Contratos temporales" en Drive

// Texto del contrato v7: el mismo que las plantillas de Zoho.
// Si cambia una clausula en Zoho, hay que cambiarla tambien aqui para que la vista previa coincida.
var TEXTO_CONTRATO = {
 "es": {
  "titulo": "Contrato de arrendamiento por temporada",
  "dir": "Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay",
  "grupo": "Bela Cembalo Group",
  "contrN": "Contrato N.º:",
  "h1": "CONTRATO DE ARRENDAMIENTO POR TEMPORADA",
  "sub": "Con fines turísticos – Casa Bela Cembalo, Atlántida",
  "intro": [
   "En Atlántida, en la fecha de firma indicada en el cuadro Datos del Arrendatario y de la reserva, comparecen:",
   "POR UNA PARTE (Arrendadora): Erika Analia Bela Silveira, cédula de identidad 3.507.051-1, con domicilio en Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay, titular de Casa Bela Cembalo – Atlántida, integrante de Bela Cembalo Group. Contacto para la reserva y la estadía: Ezequiel Cembalo, WhatsApp +1 667 204 1266, email reservas@belacembalogroup.com.",
   "POR OTRA PARTE (Arrendatario): la persona identificada en el cuadro siguiente."
  ],
  "cuadroTit": "DATOS DEL ARRENDATARIO Y DE LA RESERVA",
  "labels": [
   "Fecha de firma",
   "Nombre completo",
   "Documento (tipo y n.º)",
   "Domicilio",
   "País de residencia",
   "Email",
   "Teléfono",
   "Check-in (desde las 16:00 h)",
   "Check-out (hasta las 10:00 h)",
   "Noches",
   "Máximo de personas",
   "Acompañantes (nombres)",
   "Precio de la estadía",
   "Limpieza final",
   "Precio total",
   "Seña 50 % (al reservar)",
   "Saldo 50 %",
   "Depósito de garantía 20 % (reembolsable)",
   "Pago final: saldo + depósito"
  ],
  "prex": "Datos para el pago Prex: 24837601 - Ezequiel Cembalo",
  "pre": "Ambas partes, mayores de edad, celebran este contrato de arrendamiento por temporada con fines turísticos, según las siguientes cláusulas. \"Datos de la reserva\" remite al cuadro anterior.",
  "clTit": "CLÁUSULAS",
  "cl": [
   {
    "t": "PRIMERA – Objeto y marco legal.",
    "p": "El Arrendador da en arrendamiento por temporada al Arrendatario la vivienda Casa Bela Cembalo, Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay, amueblada y equipada según el inventario que se entrega al check-in, con destino exclusivo de vivienda turística transitoria. Es un arrendamiento por temporada en zona turística, comprendido en el artículo 28 literal A del Decreto-Ley 14.219 y sus modificativas, con plazo inferior a 120 días; no se aplican los plazos, prórrogas ni beneficios de los arrendamientos urbanos comunes."
   },
   {
    "t": "SEGUNDA – Plazo y ocupantes.",
    "p": "El arrendamiento rige desde el check-in (16:00 h) hasta el check-out (10:00 h) indicados en Datos de la reserva y vence de pleno derecho, sin necesidad de aviso. La entrada anticipada o salida tardía se acuerda por escrito, con costo adicional. La casa será ocupada como máximo por las personas indicadas en Datos de la reserva. No se permiten personas adicionales ni visitas a pernoctar sin autorización escrita, ni subarrendar o ceder este contrato."
   },
   {
    "t": "TERCERA – Precio, pago y depósito.",
    "p": "El precio total indicado en Datos de la reserva incluye la estadía, la limpieza final (US$ 60), ropa de cama y toallas, incluidas las de playa; en estadías largas las limpiezas extra se cobran aparte. Se paga por transferencia a la cuenta de pago indicada, en dos partes: (a) seña del 50 % al reservar; la reserva queda confirmada solo con la seña acreditada y este contrato firmado; (b) hasta 48 horas antes del check-in, el saldo del 50 % más un depósito de garantía reembolsable del 20 % del precio total. Si este pago no se realiza en plazo, el Arrendador puede cancelar la reserva y aplicar la cláusula cuarta. El depósito garantiza daños, faltantes, consumos, limpieza extraordinaria y multas; se devuelve dentro de 7 días del check-out, descontando los importes justificados con detalle y fotos. Si los daños lo superan, el Arrendatario abona la diferencia."
   },
   {
    "t": "CUARTA – Cancelación.",
    "p": "Si el Arrendatario cancela, se retiene sobre la seña según la anticipación al check-in:",
    "tabla": true,
    "p2": "El resto se devuelve dentro de 7 días. La cancelación se comunica por email o WhatsApp. No hay devolución por noches no usadas si el Arrendatario se retira antes. Si el Arrendador no puede entregar la casa por causa propia o fuerza mayor, devuelve el 100 % de lo pagado, sin otra indemnización."
   },
   {
    "t": "QUINTA – Entrega y reglas de la casa.",
    "p": "La casa se entrega limpia y en buen estado, conforme al inventario, con las llaves y el control remoto en cajas de seguridad. El Arrendatario se obliga a no llevar mascotas, no hacer fiestas ni eventos, no usar drones ni realizar filmaciones, sesiones fotográficas o grabaciones con fines comerciales, publicitarios o promocionales (incluidos contenidos para redes sociales con marcas o patrocinios) sin autorización escrita previa del Arrendador, respetar el descanso de los vecinos, no fumar dentro de la casa, mantener en reserva los códigos de acceso, alarma y wifi, cuidar la vivienda y su equipamiento, y cumplir la Guía de la casa e instrucciones de check-out que el Arrendador le envía antes del check-in, que forman parte de este contrato. El incumplimiento grave permite al Arrendador rescindir el contrato y pedir la desocupación inmediata, sin devolución del precio. Si la casa requiere una limpieza extraordinaria, se cobran US$ 60 del depósito. La pérdida o rotura de llaves o controles se cobra a costo de reposición."
   },
   {
    "t": "SEXTA – No desocupación.",
    "p": "Si el Arrendatario se retira más de 2 horas después del check-out sin autorización escrita, paga como multa un día completo de estadía por cada día o fracción de demora, que puede descontarse del depósito. Si hay otro check-in ese día, debe retirarse a la hora indicada sin excepción y responde además por los perjuicios causados a la reserva siguiente, sin perjuicio del desalojo previsto por la ley."
   },
   {
    "t": "SÉPTIMA – Responsabilidad y servicios.",
    "p": "El Arrendatario responde por los daños causados por él, sus acompañantes o invitados, y por los menores a su cargo. El Arrendador no responde por pérdida o robo de objetos personales, accidentes por mal uso de la vivienda o su equipamiento, ni cortes de servicios públicos. Se incluyen luz, agua, wifi y gas (primera garrafa; las adicionales son a cargo del Arrendatario)."
   },
   {
    "t": "OCTAVA – Disposiciones generales.",
    "p": "El Arrendador puede ingresar con aviso previo para reparaciones urgentes o para verificar el cumplimiento del contrato, y sin aviso en caso de emergencia. La mora se produce de pleno derecho, sin necesidad de intimación. Son válidas las comunicaciones por email y WhatsApp a los datos de la comparecencia. Este contrato se rige por la ley uruguaya, con jurisdicción de los tribunales de Canelones, y las partes aceptan firmarlo en forma electrónica, con igual validez que el original."
   },
   {
    "t": "NOVENA – Documento de identidad.",
    "p": "Al firmar, el Arrendatario adjunta una imagen de su documento vigente (cédula o DNI del Mercosur, o pasaporte). La Arrendadora la usará solo para identificarlo, en forma confidencial, sin compartirla con terceros salvo obligación legal."
   }
  ],
  "cab": [
   "Aviso antes del check-in",
   "Se retiene de la seña",
   "Monto retenido"
  ],
  "rows": [
   [
    "14 días o más",
    "0 % (sin costo)"
   ],
   [
    "13 a 7 días",
    "20 %"
   ],
   [
    "6 a 3 días",
    "30 %"
   ],
   [
    "2 días o menos",
    "50 %"
   ]
  ],
  "docs": [
   "Frente del documento (obligatorio):",
   "Dorso del documento (opcional):"
  ],
  "firmas": "FIRMAS",
  "firmasTxt": "En prueba de conformidad, las partes firman dos ejemplares de igual tenor en el lugar y fecha indicados.",
  "f1": "Firma – ARRENDADORA",
  "erika": "Erika Analia Bela Silveira",
  "f2": "Firma – ARRENDATARIO",
  "ac": "Aclaración:"
 },
 "en": {
  "titulo": "Seasonal lease agreement",
  "dir": "Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay",
  "grupo": "Bela Cembalo Group",
  "contrN": "Contract No.:",
  "h1": "SEASONAL LEASE AGREEMENT",
  "sub": "For tourist purposes – Casa Bela Cembalo, Atlántida",
  "intro": [
   "In Atlántida, on the signing date shown in the Tenant and Booking Details table, the following parties appear:",
   "ON THE ONE HAND (Landlord): Erika Analia Bela Silveira, Uruguayan identity card 3.507.051-1, domiciled at Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay, owner of Casa Bela Cembalo – Atlántida, a member of Bela Cembalo Group. Contact for the booking and the stay: Ezequiel Cembalo, WhatsApp +1 667 204 1266, email reservations@belacembalogroup.com.",
   "ON THE OTHER HAND (Tenant): the person identified in the following table."
  ],
  "cuadroTit": "TENANT AND BOOKING DETAILS",
  "labels": [
   "Signing date",
   "Full name",
   "ID document (type and no.)",
   "Home address",
   "Country of residence",
   "Email",
   "Phone",
   "Check-in (from 4:00 p.m.)",
   "Check-out (by 10:00 a.m.)",
   "Nights",
   "Maximum number of guests",
   "Other guests (names)",
   "Price of the stay",
   "Final cleaning",
   "Total price",
   "50% deposit (upon booking)",
   "50% balance",
   "20% security deposit (refundable)",
   "Final payment: balance + security deposit"
  ],
  "prex": "Payment details Prex: 24837601 - Ezequiel Cembalo",
  "pre": "Both parties, being of legal age, enter into this seasonal lease agreement for tourist purposes, under the following clauses. \"Booking Details\" refers to the table above.",
  "clTit": "CLAUSES",
  "cl": [
   {
    "t": "FIRST – Purpose and legal framework.",
    "p": "The Landlord leases to the Tenant, for the season, the house Casa Bela Cembalo, Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay, furnished and equipped according to the inventory delivered at check-in, to be used exclusively as temporary tourist accommodation. This is a seasonal lease in a tourist area, covered by article 28, item A, of Decree-Law 14.219 and its amendments, for a term of less than 120 days; the terms, extensions and benefits of ordinary urban leases do not apply."
   },
   {
    "t": "SECOND – Term and occupants.",
    "p": "The lease runs from check-in (4:00 p.m.) to check-out (10:00 a.m.) as shown in Booking Details and ends automatically, without any notice being required. Early check-in or late check-out must be agreed in writing, at an additional cost. The house may be occupied by no more than the number of people shown in Booking Details. Additional people or overnight visitors are not allowed without written authorization, nor may this agreement be sublet or assigned."
   },
   {
    "t": "THIRD – Price, payment and security deposit.",
    "p": "The total price shown in Booking Details includes the stay, the final cleaning (US$ 60), bed linen and towels, beach towels included; for long stays, extra cleanings are charged separately. Payment is made by transfer to the account shown, in two parts: (a) a 50% deposit upon booking; the booking is confirmed only once the deposit has been received and this agreement has been signed; (b) no later than 48 hours before check-in, the 50% balance plus a refundable security deposit of 20% of the total price. If this payment is not made on time, the Landlord may cancel the booking and apply the fourth clause. The security deposit covers damage, missing items, consumption, extraordinary cleaning and penalties; it is refunded within 7 days after check-out, less any amounts justified with details and photos. If the damage exceeds it, the Tenant pays the difference."
   },
   {
    "t": "FOURTH – Cancellation.",
    "p": "If the Tenant cancels, the following is retained from the deposit, depending on the notice given before check-in:",
    "tabla": true,
    "p2": "The rest is refunded within 7 days. Cancellations must be notified by email or WhatsApp. There is no refund for unused nights if the Tenant leaves early. If the Landlord cannot deliver the house for its own reasons or force majeure, it refunds 100% of the amount paid, with no further compensation."
   },
   {
    "t": "FIFTH – Handover and house rules.",
    "p": "The house is delivered clean and in good condition, according to the inventory, with the keys and the remote control in lockboxes. The Tenant undertakes not to bring pets, not to hold parties or events, not to use drones or carry out filming, photo shoots or recordings for commercial, advertising or promotional purposes (including social media content with brands or sponsorships) without the Landlord's prior written authorization, to respect the neighbours' rest, not to smoke inside the house, to keep the access, alarm and wifi codes confidential, to take care of the house and its equipment, and to follow the House Guide and check-out instructions that the Landlord sends before check-in, which form part of this agreement. A serious breach allows the Landlord to terminate the agreement and require the house to be vacated immediately, with no refund of the price. If the house requires extraordinary cleaning, US$ 60 is charged from the security deposit. Lost or broken keys or remote controls are charged at replacement cost."
   },
   {
    "t": "SIXTH – Failure to vacate.",
    "p": "If the Tenant leaves more than 2 hours after check-out without written authorization, they pay as a penalty one full day of the stay for each day or part of a day of delay, which may be deducted from the security deposit. If there is another check-in that day, the Tenant must leave at the stated time without exception and is also liable for any harm caused to the next booking, without prejudice to eviction as provided by law."
   },
   {
    "t": "SEVENTH – Liability and utilities.",
    "p": "The Tenant is liable for damage caused by them, their companions or guests, and for the minors in their care. The Landlord is not liable for the loss or theft of personal belongings, accidents due to misuse of the house or its equipment, or public utility outages. Electricity, water, wifi and gas are included (first gas cylinder; additional cylinders are paid by the Tenant)."
   },
   {
    "t": "EIGHTH – General provisions.",
    "p": "The Landlord may enter with prior notice for urgent repairs or to check compliance with this agreement, and without notice in an emergency. Default occurs automatically, without the need for formal notice. Communications by email and WhatsApp to the details given above are valid. This agreement is governed by Uruguayan law, under the jurisdiction of the courts of Canelones, and the parties agree to sign it electronically, with the same validity as the original."
   },
   {
    "t": "NINTH – ID document.",
    "p": "When signing, the Tenant attaches an image of their valid ID (Mercosur identity card or DNI, or passport). The Landlord will use it only to identify the Tenant, confidentially, without sharing it with third parties unless required by law."
   }
  ],
  "cab": [
   "Notice before check-in",
   "Retained from the deposit",
   "Amount retained"
  ],
  "rows": [
   [
    "14 days or more",
    "0% (free of charge)"
   ],
   [
    "13 to 7 days",
    "20%"
   ],
   [
    "6 to 3 days",
    "30%"
   ],
   [
    "2 days or less",
    "50%"
   ]
  ],
  "docs": [
   "Front of the document (required):",
   "Back of the document (optional):"
  ],
  "firmas": "SIGNATURES",
  "firmasTxt": "In witness whereof, the parties sign two identical copies at the place and on the date indicated.",
  "f1": "Signature – LANDLORD",
  "erika": "Erika Analia Bela Silveira",
  "f2": "Signature – TENANT",
  "ac": "Printed name:"
 },
 "pt": {
  "titulo": "Contrato de locação por temporada",
  "dir": "Calle 9 54 y Rambla, Atlántida, Canelones, Uruguay",
  "grupo": "Bela Cembalo Group",
  "contrN": "Contrato N.º:",
  "h1": "CONTRATO DE LOCAÇÃO POR TEMPORADA",
  "sub": "Para fins turísticos – Casa Bela Cembalo, Atlántida",
  "intro": [
   "Em Atlántida, na data de assinatura indicada no quadro Dados do Locatário e da reserva, comparecem:",
   "DE UM LADO (Locadora): Erika Analia Bela Silveira, cédula de identidade uruguaia 3.507.051-1, com domicílio em Calle 9 54 y Rambla, Atlántida, Canelones, Uruguai, titular da Casa Bela Cembalo – Atlántida, integrante do Bela Cembalo Group. Contato para a reserva e a estadia: Ezequiel Cembalo, WhatsApp +1 667 204 1266, e-mail reservas@belacembalogroup.com.",
   "DE OUTRO LADO (Locatário): a pessoa identificada no quadro a seguir."
  ],
  "cuadroTit": "DADOS DO LOCATÁRIO E DA RESERVA",
  "labels": [
   "Data de assinatura",
   "Nome completo",
   "Documento (tipo e n.º)",
   "Endereço residencial",
   "País de residência",
   "E-mail",
   "Telefone",
   "Check-in (a partir das 16h)",
   "Check-out (até as 10h)",
   "Noites",
   "Número máximo de pessoas",
   "Acompanhantes (nomes)",
   "Preço da estadia",
   "Limpeza final",
   "Preço total",
   "Sinal de 50% (ao reservar)",
   "Saldo de 50%",
   "Caução de 20% (reembolsável)",
   "Pagamento final: saldo + caução"
  ],
  "prex": "Dados para pagamento Prex: 24837601 - Ezequiel Cembalo",
  "pre": "Ambas as partes, maiores de idade, celebram este contrato de locação por temporada para fins turísticos, conforme as cláusulas a seguir. \"Dados da reserva\" remete ao quadro anterior.",
  "clTit": "CLÁUSULAS",
  "cl": [
   {
    "t": "PRIMEIRA – Objeto e marco legal.",
    "p": "O Locador dá em locação por temporada ao Locatário o imóvel Casa Bela Cembalo, Calle 9 54 y Rambla, Atlántida, Canelones, Uruguai, mobiliado e equipado conforme o inventário entregue no check-in, destinado exclusivamente à hospedagem turística temporária. Trata-se de locação por temporada em zona turística, compreendida no artigo 28, alínea A, do Decreto-Lei 14.219 e suas alterações, com prazo inferior a 120 dias; não se aplicam os prazos, prorrogações nem benefícios das locações urbanas comuns."
   },
   {
    "t": "SEGUNDA – Prazo e ocupantes.",
    "p": "A locação vigora do check-in (16h) ao check-out (10h) indicados em Dados da reserva e termina de pleno direito, sem necessidade de aviso. A entrada antecipada ou saída tardia é combinada por escrito, com custo adicional. A casa será ocupada no máximo pelo número de pessoas indicado em Dados da reserva. Não são permitidas pessoas adicionais nem visitas para pernoitar sem autorização por escrito, nem sublocar ou ceder este contrato."
   },
   {
    "t": "TERCEIRA – Preço, pagamento e caução.",
    "p": "O preço total indicado em Dados da reserva inclui a estadia, a limpeza final (US$ 60), roupa de cama e toalhas, incluídas as de praia; em estadias longas, as limpezas extras são cobradas à parte. O pagamento é feito por transferência para a conta indicada, em duas partes: (a) sinal de 50% ao reservar; a reserva só fica confirmada com o sinal creditado e este contrato assinado; (b) até 48 horas antes do check-in, o saldo de 50% mais uma caução reembolsável de 20% do preço total. Se esse pagamento não for feito no prazo, o Locador pode cancelar a reserva e aplicar a cláusula quarta. A caução garante danos, faltas, consumos, limpeza extraordinária e multas; é devolvida em até 7 dias após o check-out, descontados os valores justificados com detalhes e fotos. Se os danos a superarem, o Locatário paga a diferença."
   },
   {
    "t": "QUARTA – Cancelamento.",
    "p": "Se o Locatário cancelar, retém-se do sinal conforme a antecedência em relação ao check-in:",
    "tabla": true,
    "p2": "O restante é devolvido em até 7 dias. O cancelamento é comunicado por email ou WhatsApp. Não há devolução pelas noites não utilizadas se o Locatário sair antes. Se o Locador não puder entregar a casa por causa própria ou força maior, devolve 100% do valor pago, sem outra indenização."
   },
   {
    "t": "QUINTA – Entrega e regras da casa.",
    "p": "A casa é entregue limpa e em bom estado, conforme o inventário, com as chaves e o controle remoto em cofres de segurança. O Locatário se obriga a não levar animais de estimação, não fazer festas nem eventos, não usar drones nem realizar filmagens, ensaios fotográficos ou gravações com fins comerciais, publicitários ou promocionais (incluindo conteúdo para redes sociais com marcas ou patrocínios) sem autorização escrita prévia do Locador, respeitar o descanso dos vizinhos, não fumar dentro da casa, manter em sigilo os códigos de acesso, alarme e wifi, cuidar do imóvel e de seus equipamentos e cumprir o Guia da casa e as instruções de check-out que o Locador envia antes do check-in, que fazem parte deste contrato. O descumprimento grave permite ao Locador rescindir o contrato e exigir a desocupação imediata, sem devolução do preço. Se a casa exigir limpeza extraordinária, cobram-se US$ 60 da caução. A perda ou quebra de chaves ou controles é cobrada pelo custo de reposição."
   },
   {
    "t": "SEXTA – Não desocupação.",
    "p": "Se o Locatário sair mais de 2 horas após o check-out sem autorização por escrito, paga como multa um dia completo de estadia por cada dia ou fração de atraso, que pode ser descontado da caução. Se houver outro check-in nesse dia, deve sair no horário indicado sem exceção e responde também pelos prejuízos causados à reserva seguinte, sem prejuízo do despejo previsto em lei."
   },
   {
    "t": "SÉTIMA – Responsabilidade e serviços.",
    "p": "O Locatário responde pelos danos causados por ele, seus acompanhantes ou convidados, e pelos menores sob sua responsabilidade. O Locador não responde por perda ou roubo de objetos pessoais, acidentes por mau uso do imóvel ou de seus equipamentos, nem por cortes de serviços públicos. Estão incluídos luz, água, wifi e gás (primeiro botijão; os adicionais ficam a cargo do Locatário)."
   },
   {
    "t": "OITAVA – Disposições gerais.",
    "p": "O Locador pode entrar com aviso prévio para reparos urgentes ou para verificar o cumprimento do contrato, e sem aviso em caso de emergência. A mora ocorre de pleno direito, sem necessidade de notificação. São válidas as comunicações por email e WhatsApp para os dados da qualificação das partes. Este contrato rege-se pela lei uruguaia, com foro nos tribunais de Canelones, e as partes aceitam assiná-lo de forma eletrônica, com a mesma validade do original."
   },
   {
    "t": "NONA – Documento de identidade.",
    "p": "Ao assinar, o Locatário anexa uma imagem de seu documento válido (cédula ou DNI do Mercosul, ou passaporte). A Locadora a usará apenas para identificá-lo, de forma confidencial, sem compartilhá-la com terceiros, salvo obrigação legal."
   }
  ],
  "cab": [
   "Aviso antes do check-in",
   "Retido do sinal",
   "Valor retido"
  ],
  "rows": [
   [
    "14 dias ou mais",
    "0% (sem custo)"
   ],
   [
    "13 a 7 dias",
    "20%"
   ],
   [
    "6 a 3 dias",
    "30%"
   ],
   [
    "2 dias ou menos",
    "50%"
   ]
  ],
  "docs": [
   "Frente do documento (obrigatório):",
   "Verso do documento (opcional):"
  ],
  "firmas": "ASSINATURAS",
  "firmasTxt": "E, por estarem de acordo, as partes assinam duas vias de igual teor, no local e na data indicados.",
  "f1": "Assinatura – LOCADORA",
  "erika": "Erika Analia Bela Silveira",
  "f2": "Assinatura – LOCATÁRIO",
  "ac": "Nome legível:"
 }
};

// Orden de las filas del cuadro de datos -> campo que se completa ('' = lo completa el huesped al firmar)
var FILAS_CUADRO = ['fecha_firma', 'huesped_nombre', '', '', '', 'huesped_email', 'huesped_telefono', 'checkin', 'checkout',
  'noches', 'max_personas', '', 'precio_estadia', 'limpieza', 'precio_total', 'sena', 'saldo', 'deposito', 'pago_final'];

function esc_(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function contratoHtml_(idioma, c, numero, mpLineas) {
  var T = TEXTO_CONTRATO[idioma] || TEXTO_CONTRATO.es;
  var td = 'border:1px solid #999;padding:4px 6px;font-size:10pt;vertical-align:top;';
  var h = [];
  h.push('<html><head><meta charset="utf-8"><title>' + esc_(T.titulo) + '</title></head>');
  h.push('<body style="font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#111;line-height:1.35;margin:18px">');
  h.push('<div style="background:#fff3cd;border:1px solid #e0b100;padding:6px 10px;margin-bottom:12px;font-size:9pt"><b>VISTA PREVIA</b> – este documento no está firmado ni enviado.</div>');
  h.push('<table style="width:100%;border-bottom:1px solid #999;margin-bottom:10px"><tr><td style="font-size:9pt;color:#555">' + esc_(T.titulo) + '<br>' + esc_(T.dir) + '<br>' + esc_(T.grupo) + '</td>'
    + '<td style="text-align:right;font-size:9pt"><b>' + esc_(T.contrN) + '</b> ' + esc_(numero) + '</td></tr></table>');
  h.push('<h2 style="text-align:center;margin:8px 0 2px">' + esc_(T.h1) + '</h2>');
  h.push('<p style="text-align:center;margin:0 0 10px">' + esc_(T.sub) + '</p>');
  T.intro.forEach(function (p) { h.push('<p style="margin:6px 0">' + esc_(p) + '</p>'); });
  h.push('<p style="margin:12px 0 4px"><b>' + esc_(T.cuadroTit) + '</b></p>');
  h.push('<table style="width:100%;border-collapse:collapse">');
  T.labels.forEach(function (lab, i) {
    var k = FILAS_CUADRO[i], v = k ? c[k] : '';
    h.push('<tr><td style="' + td + 'width:46%;background:#f1f1f1">' + esc_(lab) + '</td><td style="' + td + '">' + esc_(v) + '</td></tr>');
  });
  h.push('<tr><td colspan="2" style="' + td + 'background:#f1f1f1">' + (mpLineas && mpLineas.length ? mpLineas.map(esc_).join('<br>') : esc_(T.prex)) + '</td></tr></table>');
  h.push('<p style="margin:10px 0">' + esc_(T.pre) + '</p>');
  h.push('<div style="page-break-before:always"></div><h3 style="margin:6px 0">' + esc_(T.clTit) + '</h3>');
  var ret = ['ret_0', 'ret_20', 'ret_30', 'ret_50'];
  T.cl.forEach(function (cl, n) {
    if (n === T.cl.length - 1) h.push('<div style="page-break-before:always"></div>');
    var m = /^([^.]*\.)\s*(.*)$/.exec(cl.t);
    h.push('<p style="margin:7px 0;text-align:justify"><b>' + esc_(cl.t) + '</b> ' + esc_(cl.p) + '</p>');
    if (cl.tabla) {
      h.push('<table style="width:100%;border-collapse:collapse;margin:4px 0"><tr>'
        + T.cab.map(function (x) { return '<td style="' + td + 'background:#f1f1f1"><b>' + esc_(x) + '</b></td>'; }).join('') + '</tr>');
      T.rows.forEach(function (r, i) {
        h.push('<tr><td style="' + td + '">' + esc_(r[0]) + '</td><td style="' + td + '">' + esc_(r[1]) + '</td><td style="' + td + '">' + esc_(c[ret[i]]) + '</td></tr>');
      });
      h.push('</table><p style="margin:7px 0;text-align:justify">' + esc_(cl.p2) + '</p>');
    }
  });
  var box = 'border:1px dashed #999;height:46px;margin:2px 0 8px;font-size:8pt;color:#888;padding:4px';
  h.push('<p style="margin:6px 0 2px">' + esc_(T.docs[0]) + '</p><div style="' + box + '">&nbsp;</div>');
  h.push('<p style="margin:6px 0 2px">' + esc_(T.docs[1]) + '</p><div style="' + box + '">&nbsp;</div>');
  h.push('<h3 style="margin:14px 0 4px">' + esc_(T.firmas) + '</h3><p style="margin:4px 0 26px">' + esc_(T.firmasTxt) + '</p>');
  h.push('<table style="width:100%"><tr><td style="width:50%;padding-right:20px"><div style="border-top:1px solid #111;padding-top:4px;font-size:10pt"><b>' + esc_(T.f1) + '</b><br>' + esc_(T.erika) + '</div></td>'
    + '<td style="width:50%;padding-left:20px"><div style="border-top:1px solid #111;padding-top:4px;font-size:10pt"><b>' + esc_(T.f2) + '</b><br>' + esc_(T.ac) + '</div></td></tr></table>');
  h.push('</body></html>');
  return h.join('\n');
}

/** s = { nombre, email, tel, idioma, ci, co, noches, huespedes, estadia }. No guarda ni envia nada. */
function vistaPreviaContrato(s) {
  if (!s || !s.ci || !s.co || !s.nombre || !(Number(s.estadia) > 0)) return { ok: false, error: 'Faltan datos: nombre, fechas o precio de la estadia.' };
  var idioma = TEXTO_CONTRATO[s.idioma] ? s.idioma : 'es';
  var cod = 'CBC-' + String(s.ci).slice(0, 4) + '-XXXX';
  var c = camposContrato_(s, cod);
  return { ok: true, idioma: idioma, codigo: cod, html: contratoHtml_(idioma, c, cod + ' (se asigna al enviar)', mpLineas_(s.medios, idioma)) };
}

/** Guarda la vista previa como PDF en "Contratos temporales" (Drive). Es un archivo temporal, no un contrato. */
function guardarVistaPrevia(s) {
  var r = vistaPreviaContrato(s);
  if (!r.ok) return r;
  var hora = Utilities.formatDate(new Date(), 'America/Montevideo', 'HHmm');
  var nombre = 'Contrato VISTA PREVIA - ' + s.nombre + ' ' + s.ci + ' (' + hora + ').pdf';
  var pdf = Utilities.newBlob(r.html, 'text/html', 'vista.html').getAs('application/pdf').setName(nombre);
  var f = DriveApp.getFolderById(TEMPORALES).createFile(pdf);
  return { ok: true, nombre: nombre, url: f.getUrl() };
}

function pruebaVistaPrevia() {
  var r = vistaPreviaContrato({ nombre: 'Prueba Huesped', email: 'x@y.com', tel: '+59899000000', idioma: 'es',
    ci: '2027-08-10', co: '2027-08-15', noches: 5, huespedes: 4, estadia: 824 });
  Logger.log(r.ok ? 'OK, HTML de ' + r.html.length + ' caracteres' : r.error);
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


// Enlace al contrato firmado guardado en la carpeta del huesped (Drive). Solo lee; no cambia nada.
function verContrato(a) {
  var cod = String((a && a.codigo) || '').trim();
  if (!/^CBC-\d{4}-[A-Z0-9]{4}$/.test(cod)) return { ok: false, error: 'Codigo de reserva no valido.' };
  var carpeta = carpetaDe_(cod);
  if (!carpeta) return { ok: false, error: 'No encontre la carpeta de ' + cod + ' en Drive.' };
  var it = carpeta.getFilesByName('Contrato firmado ' + cod + '.pdf');
  if (!it.hasNext()) return { ok: false, error: 'Todavia no hay contrato firmado guardado para ' + cod + '.' };
  return { ok: true, url: it.next().getUrl() };
}


/* ---------- Firma embebida: link de firma para Mis reservas (implementacion publica) ---------- */
/**
 * Lo llama doGet con ?tipo=firma&codigo=CBC-AAAA-XXXX. Devuelve { ok, url } o { error }.
 * Solo da el link si la reserva existe, tiene firma embebida preparada y el contrato todavia no esta firmado.
 * Limita intentos: 20 codigos inexistentes cada 10 minutos (en total) y 10 pedidos por codigo por hora.
 * El link de Zoho dura 2 minutos y se usa una sola vez: se pide uno nuevo cada vez que el huesped toca el boton.
 */
function firmaLinkPublico_(cod) {
  var cache = CacheService.getScriptCache();
  cod = String(cod || '').toUpperCase().trim();
  var fallos = parseInt(cache.get('firma_fallos') || '0', 10);
  if (fallos >= 20) return { error: 'espera' };
  var fallo = function (e) { cache.put('firma_fallos', String(fallos + 1), 600); return { error: e }; };
  if (!/^CBC-\d{4}-[A-Z0-9]{4}$/.test(cod)) return fallo('nf');
  var usos = parseInt(cache.get('firma_' + cod) || '0', 10);
  if (usos >= 10) return { error: 'espera' };
  var r = leerReserva_(cod);
  if (r.error) return fallo('nf');
  var j = r.j, et = j.etapas || {};
  if (et.contrato && et.contrato.estado === 'hecho') return { error: 'firmado' };
  if (!j.firma || !j.firma.request_id || !j.firma.action_id) return { error: 'por_email' };
  cache.put('firma_' + cod, String(usos + 1), 3600);
  var t = zoho_('requests/' + j.firma.request_id + '/actions/' + j.firma.action_id + '/embedtoken', 'post');
  if (t && t.sign_url) return { ok: true, url: t.sign_url };
  return { error: 'zoho' };
}
