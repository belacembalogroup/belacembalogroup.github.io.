// Casa Bela Cembalo, Atlántida - recibe las solicitudes de la página web
// y las envía por email a casabelacembalo@gmail.com desde la misma cuenta.
const DESTINO = 'casabelacembalo@gmail.com';

const HOJA_RESENAS = '1CP8ytn7LVs9Z_UZ6b5k4tW8JiMzGnp-_1rnl4c5WE3s';   // "Reseñas CBC - Casa Bela Cembalo"

// AAAA-MM-DD -> «01 Mar 2027» (español, dia de 2 digitos, mes abreviado). Solo para textos de email.
function fechaEmailAviso_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  var MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return m[3] + ' ' + (MES[parseInt(m[2], 10) - 1] || m[2]) + ' ' + m[1];
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.tipo === 'actualizar') return actualizarCalendario_(p);   // CAMBIO 1 (ver abajo): lo llama el panel
  if (p.web) return listo();                       // trampa anti-spam
  if (p.tipo === 'resena') return guardarResena(p);
  const t = v => String(v || '').trim().slice(0, 1000);
  const ci = t(p.ci), co = t(p.co), nombre = t(p.nombre), tel = t(p.tel), email = t(p.email);
  // Medio de pago elegido (valores exactos, no se traducen). Cualquier otro valor (o ninguno, formulario viejo) queda vacio.
  const pago = ['Prex Uruguay', 'Zelle USA', 'Internacional Banco BROU'].indexOf(t(p.pago)) >= 0 ? t(p.pago) : '';
  const fecha = /^\d{4}-\d{2}-\d{2}$/;
  if (!fecha.test(ci) || !fecha.test(co) || !nombre || !tel) return listo();

  // Formato unico de fecha para quien lo lee: «01 Mar 2027» (sin dia de la semana). El POST y las hojas siguen en AAAA-MM-DD.
  const ciTxt = fechaEmailAviso_(ci), coTxt = fechaEmailAviso_(co);
  const asunto = 'Solicitud de reserva directa - Casa Bela Cembalo, Atlántida: ' + ciTxt + ' a ' + coTxt;
  const cuerpo = [
    'Solicitud de reserva directa - Casa Bela Cembalo, Atlántida',
    'Canal elegido por el huésped: ' + (t(p.canal) || '-'),
    'Idioma: ' + ({ es: 'Español', en: 'English', pt: 'Português' }[t(p.idioma)] || 'Español'),
    '',
    'Llegada: ' + ciTxt,
    'Salida: ' + coTxt,
    'Noches: ' + t(p.noches),
    'Huéspedes: ' + t(p.huespedes),
    t(p.precio) || 'Precio noches: a confirmar',
    '',
    'Nombre: ' + nombre,
    'Teléfono: ' + tel,
    'Email: ' + (email || '-'),
    // Consentimiento de WhatsApp (formulario nuevo). Sin esta linea (formulario viejo) el panel envia igual.
    ({ si: 'Acepta WhatsApp: Sí', no: 'Acepta WhatsApp: No' }[t(p.acepta)] || null),
    (pago ? 'Pago elegido: ' + pago : null),
    '',
    'Mensaje: ' + (t(p.mensaje) || '-'),
    '',
    'Enviado desde belacembalogroup.com/atlantida'
  ].filter(function (l) { return l !== null; }).join('\n');

  const opciones = { name: 'Web Casa Bela Cembalo' };
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) opciones.replyTo = email;
  try { opciones.htmlBody = emailAvisoHtml_({ etiqueta: 'Nueva solicitud', tono: 'verde', titulo: 'Solicitud de reserva directa', cuerpo: cuerpo }); } catch (_) {}   // AvisoEmail.gs: solo suma el diseño; el texto plano no cambia
  MailApp.sendEmail(DESTINO, asunto, cuerpo, opciones);
  // CAMBIO 2 (ver abajo): ademas del email, la solicitud queda como fila en la hoja Solicitudes.
  // Va DESPUES del email y aislada: si falla, el email ya salio y el huesped no ve ningun error.
  let fila = '';
  try {
    fila = agregarFilaSolicitud_({
      ci: ci, co: co, nombre: nombre, tel: tel, email: email, noches: t(p.noches), huespedes: t(p.huespedes),
      precio: t(p.precio) || 'Precio noches: a confirmar', canal: t(p.canal),
      idioma: { es: 'Español', en: 'English', pt: 'Português' }[t(p.idioma)] || 'Español', mensaje: t(p.mensaje), pago: pago
    });
  } catch (err) {
    try {
      var avCuerpo = 'La solicitud de ' + nombre + ' (' + ciTxt + ' a ' + coTxt + ') llego por email pero no se agrego a la hoja Solicitudes.\nError: ' + err +
        '\nEl panel la va a tomar igual con "Actualizar datos".';
      var avOp = {};
      try { avOp.htmlBody = emailAvisoHtml_({ etiqueta: 'Atención', tono: 'ambar', titulo: 'No se pudo agregar la solicitud a la hoja', cuerpo: avCuerpo }); } catch (_) {}
      MailApp.sendEmail(DESTINO, 'Aviso: no se pudo agregar la solicitud a la hoja Solicitudes', avCuerpo, avOp);
    } catch (_) {}
  }
  // CAMBIO 3: email de "solicitud recibida" al huesped, SOLO si eligio Email (no WhatsApp) y la fila se agrego.
  // Lo define el archivo SolicitudEmail (proyecto del panel, pegado aqui). Sigue en PRUEBA hasta SOLICITUD_EMAIL_REAL=1.
  // Aislado: nunca rompe la respuesta al huesped ni el email al dueño.
  try {
    if (fila === 'agregada' && t(p.canal).toLowerCase() === 'email' && typeof enviarEmailSolicitud_ === 'function') {
      enviarEmailSolicitud_({
        nombre: nombre, email: email, idioma: ({ es: 1, en: 1, pt: 1 }[t(p.idioma)] ? t(p.idioma) : 'es'),
        llegada: ci, salida: co, noches: Number(t(p.noches)) || 0, huespedes: Number(t(p.huespedes)) || 0,
        tel: tel
      });
    }
  } catch (_) {}
  return listo();
}

function listo() {
  return ContentService.createTextOutput('ok');
}

// ---- Reseñas propias ----------------------------------------------------
// Solo opina quien tiene un código de reserva real (existe /app/r/<CODIGO>.json)
// y ya terminó su estadía. Una reseña por código. Queda en estado "Pendiente"
// hasta que se publica desde el panel.
function guardarResena(p) {
  const t = (v, n) => String(v || '').trim().slice(0, n || 1000);
  const codigo = t(p.codigo, 24).toUpperCase();
  const estrellas = Math.round(Number(p.estrellas));
  const comentario = t(p.comentario, 1500);
  if (!/^[A-Z0-9-]{4,24}$/.test(codigo) || !(estrellas >= 1 && estrellas <= 5) || comentario.length < 5) return listo();

  const reserva = leerReserva(codigo);
  if (!reserva || reserva.cancelada) return listo();
  const hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
  if (!reserva.checkout && (!reserva.salida || reserva.salida > hoy)) return listo();      // todavía no terminó la estadía (ni se marcó Check out completo)

  const hoja = SpreadsheetApp.openById(HOJA_RESENAS).getSheets()[0];
  const codigos = hoja.getRange(2, 2, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().map(f => f[0]);
  if (codigos.indexOf(codigo) !== -1) return listo();              // ya opinó

  const nombre = t(p.nombre, 60), pais = t(p.pais, 60), mostrar = p.mostrar === 'si' ? 'Sí' : 'No';
  const mes = reserva.salida.slice(0, 7);
  hoja.appendRow([hoy, codigo, nombre, pais, estrellas, comentario, t(p.idioma, 2) || 'es', mostrar, mes, 'Pendiente']);
  const rsCuerpo = ['Nueva reseña pendiente de publicar.', '', 'Código: ' + codigo, 'Nombre: ' + (nombre || '-') + (pais ? ' · ' + pais : ''),
     'Estrellas: ' + estrellas, 'Comentario: ' + comentario, '', 'Se publica desde el panel (Reseñas).'].join('\n');
  const rsOp = { name: 'Web Casa Bela Cembalo' };
  try { rsOp.htmlBody = emailAvisoHtml_({ etiqueta: estrellas + ' estrellas', tono: 'verde', titulo: 'Nueva reseña ' + codigo, cuerpo: rsCuerpo }); } catch (_) {}
  MailApp.sendEmail(DESTINO, 'Nueva reseña (' + estrellas + ' estrellas) - ' + codigo, rsCuerpo, rsOp);
  return listo();
}

// La web pide las reseñas publicadas: .../exec?tipo=resenas
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.tipo === 'actualizar') return actualizarCalendario_(p);   // CAMBIO 1 (ver abajo)
  if (p.tipo === 'reserva') return verReserva(p);
  if (p.tipo === 'ics') return calendarioDirectas_();
  if (p.tipo === 'directas') return directasJson_();
  if (p.tipo === 'ajustes') return ajustesJson_();
  if (p.tipo === 'recurrente') return recurrenteJson_(p);        // descuento por huésped recurrente (la web lo muestra)
  if (p.tipo !== 'resenas') return ContentService.createTextOutput('ok');
  const hoja = SpreadsheetApp.openById(HOJA_RESENAS).getSheets()[0];
  const filas = hoja.getLastRow() > 1 ? hoja.getRange(2, 1, hoja.getLastRow() - 1, 10).getValues() : [];
  const lista = filas.filter(f => String(f[9]).toLowerCase() === 'publicada').map(f => ({
    n: f[7] === 'Sí' ? String(f[2]).split(' ')[0] : '',
    l: f[7] === 'Sí' ? String(f[3]) : '',
    m: String(f[8]),
    s: Number(f[4]),
    t: String(f[5]),
    i: String(f[6])
  })).reverse();
  return ContentService.createTextOutput(JSON.stringify(lista)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Descuento por huésped recurrente -----------------------------------
// La web pregunta: .../exec?tipo=recurrente&tel=+598...&email=...&n=NOCHES
// Responde solo el porcentaje {d:0|5|10} (3 a 6 noches = 5, 7 o más = 10, no se acumulan); nunca datos del cliente.
// Usa esHuespedRecurrente_ (archivo Recurrente.gs del mismo proyecto). Ante cualquier error responde {d:0}.
// Tope de consultas: más de REC_TOPE en 10 minutos (todas juntas) y responde {d:0} hasta que pase la ventana,
// para que nadie pueda probar teléfonos o emails y saber quién se alojó antes. Un huésped real consulta muy pocas veces.
const REC_TOPE = 60, REC_VENTANA_MS = 10 * 60 * 1000;
function recurrenteLimite_() {
  try {
    const c = CacheService.getScriptCache(), ahora = Date.now();
    let w = null;
    try { w = JSON.parse(c.get('rec_ventana') || 'null'); } catch (_) { w = null; }
    if (!w || ahora - w.t > REC_VENTANA_MS) w = { n: 0, t: ahora };
    w.n++;
    c.put('rec_ventana', JSON.stringify(w), 600);
    return w.n > REC_TOPE;
  } catch (_) { return false; }
}
function recurrenteJson_(p) {
  let d = 0;
  try {
    const n = parseInt(p.n, 10);
    if (!recurrenteLimite_() && n >= 3 && esHuespedRecurrente_(p.tel, p.email)) d = n >= 7 ? 10 : 5;
  } catch (_) { d = 0; }
  return ContentService.createTextOutput(JSON.stringify({ d: d })).setMimeType(ContentService.MimeType.JSON);
}

// ---- Ajustes del calendario hechos desde el panel -----------------------
// Pestaña "Ajustes calendario" de la base de clientes: Tipo (bloqueo | precio | minima), Desde, Hasta (exclusivo), Valor, Nota, Creado.
// bloqueo: noches cerradas (salen en el .ics y en ?tipo=directas); precio: precio de referencia por noche para la web;
// minima: estadía mínima (noches) para las llegadas de ese rango.
function ajustesCal_() {
  const out = { bloqueos: [], precios: [], minimas: [], abrir: [] };
  try {
    const sh = SpreadsheetApp.openById(HOJA_BASE_CLIENTES).getSheetByName('Ajustes calendario');
    if (!sh || sh.getLastRow() < 2) return out;
    const dia = x => x instanceof Date ? Utilities.formatDate(x, 'America/Montevideo', 'yyyy-MM-dd') : String(x).trim();
    sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(function (r, i) {
      const t = String(r[0]).trim().toLowerCase(), a = dia(r[1]), b = dia(r[2]), v = Number(r[3]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b) || b <= a) return;
      if (t === 'bloqueo') out.bloqueos.push([a, b, i + 2]);
      else if (t === 'desbloqueo') out.abrir.push([a, b]);
      else if (t === 'precio' && v > 0) out.precios.push([a, b, v]);
      else if (t === 'minima' && v > 0) out.minimas.push([a, b, v]);
    });
  } catch (e) {}
  out.bloqueos = restarRangos_(out.bloqueos, out.abrir);
  return out;
}

// Quita de los rangos [desde, hasta) los días de los rangos 'cuts'.
function restarRangos_(rs, cuts) {
  const cut = {};
  const sig = s => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  cuts.forEach(c => { for (let k = c[0]; k < c[1]; k = sig(k)) cut[k] = 1; });
  const out = [];
  rs.forEach(r => { let ini = null; for (let k = r[0]; k <= r[1]; k = sig(k)) { if (k >= r[1] || cut[k]) { if (ini) { out.push([ini, k].concat(r.slice(2))); ini = null; } } else if (!ini) ini = k; } });
  return out;
}

// La web pide precios y estadías mínimas puestos en el panel: .../exec?tipo=ajustes -> {"precios":[[desde,hasta,US$]],"minimas":[[desde,hasta,noches]]}
function ajustesJson_() {
  const a = ajustesCal_();
  return ContentService.createTextOutput(JSON.stringify({ precios: a.precios, minimas: a.minimas, abrir: a.abrir })).setMimeType(ContentService.MimeType.JSON);
}

// ---- Calendario de reservas directas (.ics) -----------------------------
// Lo importa Airbnb y lo lee la tarea de GitHub que arma el calendario de la web.
// Sale de la pestaña "Bloqueos directos" (Código, Desde, Hasta). No lleva nombres.
// Direccion: .../exec?tipo=ics&n=cbc.ics   (el final "n=cbc.ics" es solo para que termine en .ics)
const HOJA_BASE_CLIENTES = '1XQDnPaMtF6NJlZkSnxzseTpWC29ovnC0J4pkDBpTKKs';   // pestaña "Bloqueos directos"

function calendarioDirectas_() {
  const sh = SpreadsheetApp.openById(HOJA_BASE_CLIENTES).getSheetByName('Bloqueos directos');
  const filas = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues() : [];
  const dia = x => x instanceof Date ? Utilities.formatDate(x, 'America/Montevideo', 'yyyyMMdd') : String(x).trim().replace(/-/g, '');
  const stamp = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bela Cembalo Group//Reservas directas//ES', 'CALSCALE:GREGORIAN'];
  filas.forEach(function (r) {
    const a = dia(r[1]), b = dia(r[2]);
    if (!/^\d{8}$/.test(a) || !/^\d{8}$/.test(b) || b <= a) return;
    L.push('BEGIN:VEVENT', 'UID:' + String(r[0]).trim() + '@belacembalogroup.com', 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + a, 'DTEND;VALUE=DATE:' + b, 'SUMMARY:Reservado', 'END:VEVENT');
  });
  ajustesCal_().bloqueos.forEach(function (r) {
    const a = r[0].replace(/-/g, ''), b = r[1].replace(/-/g, '');
    L.push('BEGIN:VEVENT', 'UID:ajuste-' + a + '-' + b + '@belacembalogroup.com', 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + a, 'DTEND;VALUE=DATE:' + b, 'SUMMARY:Reservado', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return ContentService.createTextOutput(L.join('\r\n')).setMimeType(ContentService.MimeType.ICAL);
}

// La web pide los bloqueos directos en vivo: .../exec?tipo=directas  ->  [["2027-09-12","2027-09-19"], ...]  (sin nombres ni códigos)
function directasJson_() {
  // Reservas directas + bloqueos provisorios de reservas nuevas de Airbnb (pestaña "Bloqueos Airbnb";
  // estos NO salen en el .ics, para no devolverle a Airbnb sus propias reservas).
  const libro = SpreadsheetApp.openById(HOJA_BASE_CLIENTES);
  let filas = [];
  ['Bloqueos directos', 'Bloqueos Airbnb'].forEach(function (nombre) {
    const sh = libro.getSheetByName(nombre);
    if (sh && sh.getLastRow() > 1) filas = filas.concat(sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues());
  });
  const dia = x => x instanceof Date ? Utilities.formatDate(x, 'America/Montevideo', 'yyyy-MM-dd') : String(x).trim();
  const out = [];
  filas.forEach(function (r) {
    const a = dia(r[1]), b = dia(r[2]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b) && b > a) out.push([a, b]);
  });
  ajustesCal_().bloqueos.forEach(function (r) { out.push([r[0], r[1]]); });
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Mis reservas -------------------------------------------------------
// El archivo CBC-AAAA-NNNN.json vive en la carpeta del huésped en Drive
// ("Contratos De Reservas Directas/<Huésped>"). Se busca por nombre y se
// devuelven solo los campos que la web necesita (nunca datos personales).
function leerReserva(codigo) {
  if (!/^[A-Z0-9-]{4,24}$/.test(codigo)) return null;
  const it = DriveApp.getFilesByName(codigo + '.json');
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed()) continue;
    try {
      const d = JSON.parse(f.getBlob().getDataAsString());
      const fecha = /^\d{4}-\d{2}-\d{2}$/;
      if (!fecha.test(d.llegada) || !fecha.test(d.salida)) return null;
      // Formato de la charla del contrato: etapas.<paso>.estado = pendiente | hecho | cancelado
      // (también se acepta el formato simple: pasos.<paso> = ok | now | no).
      const orden = ['solicitud', 'contrato', 'sena', 'pago_final', 'llegada', 'salida'];
      const claves = ['solicitud', 'contrato', 'sena', 'final', 'llegada', 'salida'];
      const pasos = {};
      let cancelada = false, hayHecho = true;
      orden.forEach((k, i) => {
        let v = 'no';
        const et = d.etapas && d.etapas[k];
        if (et) {
          const e = String(et.estado || 'pendiente').toLowerCase();
          if (e === 'cancelado') cancelada = true;
          else if (e === 'hecho') v = 'ok';
        } else if (d.pasos) {
          const o = String(d.pasos[claves[i]] || 'no');
          v = (o === 'ok' || o === 'now') ? o : 'no';
        }
        // Instrucciones de llegada / salida: se marcan cuando el panel envía el email con el PDF
        // (instrucciones.ingreso / instrucciones.egreso), no con Check in / Check out completo.
        if (d.etapas && (k === 'llegada' || k === 'salida')) {
          const ins = d.instrucciones && d.instrucciones[k === 'llegada' ? 'ingreso' : 'egreso'];
          v = ins ? 'ok' : 'no';
        }
        pasos[claves[i]] = v;
      });
      // El primer paso pendiente, si el anterior está hecho, es el "actual".
      for (let i = 1; i < claves.length; i++) {
        if (pasos[claves[i]] === 'no' && pasos[claves[i - 1]] === 'ok') { pasos[claves[i]] = 'now'; break; }
      }
      // Deposito de garantia devuelto: lo marca el panel (etapas.deposito.estado = hecho). Es el ultimo paso y nunca es "now".
      const dep = d.etapas && d.etapas.deposito;
      pasos.deposito = (dep ? String(dep.estado).toLowerCase() === 'hecho' : !!(d.pasos && String(d.pasos.deposito) === 'ok')) ? 'ok' : 'no';
      let limite = fecha.test(d.pago_final_hasta) ? d.pago_final_hasta : '';
      if (!limite) {                                   // saldo: 48 h antes del check-in
        const [y, m, dd] = d.llegada.split('-').map(Number);
        limite = Utilities.formatDate(new Date(y, m - 1, dd - 2), 'America/Montevideo', 'yyyy-MM-dd');
      }
      return {
        codigo: codigo, llegada: d.llegada, salida: d.salida,
        noches: Number(d.noches) || 0, huespedes: Number(d.huespedes) || 0,
        pago_final_hasta: limite, cancelada: cancelada, pasos: pasos,
        devolucion: devolucionPublica_(d, cancelada, fecha),   // estado de la devolucion (solo reservas canceladas)
        contratoEnviado: !!(d.firma && d.firma.request_id),   // el contrato ya se envio a firmar (permite cancelar la solicitud antes de la seña)
        idioma: ({ es: 1, en: 1, pt: 1 }[String(d.idioma || '').toLowerCase()] ? String(d.idioma).toLowerCase() : ''),   // idioma de la reserva: Mis reservas se abre en este
        checkout: !!(d.etapas && d.etapas.salida && String(d.etapas.salida.estado).toLowerCase() === 'hecho')   // Check out completo marcado
      };
    } catch (err) { return null; }
  }
  return null;
}

// Estado de la devolucion para Mis reservas: etapas.devolucion = {estado pendiente|hecho, monto, retencion, pct, plazo, fecha}.
// Solo se devuelve si la reserva esta cancelada y hay algo para devolver; si no, null y no se muestra nada.
function devolucionPublica_(d, cancelada, fecha) {
  try {
    const v = d && d.etapas && d.etapas.devolucion;
    if (!cancelada || !v) return null;
    const estado = String(v.estado || '').toLowerCase();
    const monto = Number(v.monto);
    if ((estado !== 'pendiente' && estado !== 'hecho') || !(monto > 0)) return null;
    return {
      estado: estado, monto: monto, retencion: Number(v.retencion) > 0 ? Number(v.retencion) : 0,
      pct: Number(v.pct) > 0 ? Number(v.pct) : 0,
      plazo: fecha.test(v.plazo) ? v.plazo : '', fecha: estado === 'hecho' && fecha.test(v.fecha) ? v.fecha : ''
    };
  } catch (e) { return null; }
}

// La dirección exacta solo se envía desde 24 horas antes de la llegada (el día anterior, hora de Uruguay)
// hasta el día de salida, y solo si la reserva no está cancelada y la seña está acreditada.
// Antes de eso NO viaja al navegador. Coincide con el email de instrucciones, que sale 24 h antes.
const DIRECCION_CASA = 'Calle 9 54, 15200 Atlántida, Canelones, Uruguay';

function verReserva(p) {
  const r = leerReserva(String(p.codigo || '').trim().toUpperCase());
  if (r && !r.cancelada && r.pasos && r.pasos.sena === 'ok' && r.llegada && r.salida) {
    const hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    const ll = new Date(r.llegada + 'T12:00:00Z');
    ll.setUTCDate(ll.getUTCDate() - 1);
    const desde = Utilities.formatDate(ll, 'UTC', 'yyyy-MM-dd');
    if (hoy >= desde && hoy <= r.salida) r.direccion = DIRECCION_CASA;
  }
  return ContentService.createTextOutput(JSON.stringify(r || { error: 'nf' })).setMimeType(ContentService.MimeType.JSON);
}

// ───────── Calendario para el panel ─────────
// Copia los bloqueos y precios publicados en la web a una hoja que el panel puede leer.
// Se ejecuta sola cada hora (ver instalarSync). No necesita nueva implementación.
const HOJA_CALENDARIO = '1FiQPa-c3Oa4VEOp6W8G8VpMVtVtwRMpK8dVq9Dbb2f8';   // "Calendario CBC - Casa Bela Cembalo"

function leerJs_(archivo) {
  const t = UrlFetchApp.fetch('https://belacembalogroup.com/atlantida/' + archivo + '?t=' + Date.now(), { muteHttpExceptions: true }).getContentText();
  const m = /=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(t.trim());
  if (!m) throw new Error('No se pudo leer ' + archivo);
  return JSON.parse(m[1]);
}

function sincronizarCalendario() {
  const cal = leerJs_('calendario.js'), pre = leerJs_('precios.js');
  const filas = [['tipo', 'dato1', 'dato2'],
    ['actualizado', cal.updated, ''],
    ['precios_al', pre.updated, ''],
    ['descuento', pre.discount, '']];
  cal.busy.forEach(function (r) { filas.push(['bloqueo', r[0], r[1]]); });
  Object.keys(pre.airbnb).sort().forEach(function (k) { filas.push(['precio', k, pre.airbnb[k]]); });
  const hoja = SpreadsheetApp.openById(HOJA_CALENDARIO).getSheets()[0];
  hoja.clearContents();
  hoja.getRange(1, 1, filas.length, 3).setNumberFormat('@').setValues(filas);
  hoja.getRange('E1').setNumberFormat('@').setValue(new Date().toISOString());   // latido para el vigia del proyecto BCG App
}

function instalarSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sincronizarCalendario') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sincronizarCalendario').timeBased().everyHours(1).create();
  sincronizarCalendario();
}


// ═════════ CAMBIO 1: actualizar el calendario de la web al instante ═════════
// El panel llama a este acceso cada vez que guarda un cambio de calendario (reserva, bloqueo, cancelacion).
// Que hace: pide a GitHub que corra YA el trabajo "Actualizar calendario" (el mismo que corre cada hora),
// que vuelve a leer Airbnb y las hojas (Bloqueos directos, Ajustes) y regenera atlantida/calendario.js.
// Nota: los bloqueos y precios de las hojas la web ya los lee en vivo; esto sirve sobre todo para
// las cancelaciones y para lo que viene de Airbnb. Tarda ~1 a 2 minutos en verse en la web.
//
// Pedido (mejor por POST, asi la clave no queda en la direccion):
//   POST <URL del script>   cuerpo: tipo=actualizar&clave=LA_CLAVE
//   GET  <URL del script>?tipo=actualizar&clave=LA_CLAVE      (tambien funciona)
// Respuesta (JSON): {"ok":true,"estado":"disparado"}  o  {"error":"clave" | "sin_clave_configurada" | "sin_token" | "github_NNN" | "..."}
//
// Propiedades del script (Configuracion del proyecto > Propiedades del script; las carga el dueño, NUNCA en el chat):
//   ACTUALIZAR_CLAVE = una clave larga inventada; el panel guarda la misma en sus propiedades.
//   GITHUB_TOKEN     = token fine-grained de GitHub, solo para el repo belacembalogroup.github.io., permiso "Actions: Read and write".
const REPO_CALENDARIO = 'belacembalogroup/belacembalogroup.github.io.';
const WORKFLOW_CALENDARIO = 'calendario.yml';

function jsonOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function actualizarCalendario_(p) {
  try {
    const pr = PropertiesService.getScriptProperties();
    const clave = pr.getProperty('ACTUALIZAR_CLAVE'), token = pr.getProperty('GITHUB_TOKEN');
    if (!clave) return jsonOut_({ error: 'sin_clave_configurada' });
    if (String((p && p.clave) || '') !== clave) return jsonOut_({ error: 'clave' });
    if (!token) return jsonOut_({ error: 'sin_token' });
    const r = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO_CALENDARIO + '/actions/workflows/' + WORKFLOW_CALENDARIO + '/dispatches', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      payload: JSON.stringify({ ref: 'main' })
    });
    const code = r.getResponseCode();
    if (code === 204) return jsonOut_({ ok: true, estado: 'disparado' });
    return jsonOut_({ error: 'github_' + code, detalle: String(r.getContentText()).slice(0, 160) });
  } catch (err) {
    return jsonOut_({ error: 'fallo: ' + String(err).slice(0, 160) });
  }
}

// ═════════ CAMBIO 2: la solicitud directa tambien entra en la hoja Solicitudes ═════════
// Misma fila que arma el panel con "Actualizar datos": A hilo, B recibida, C nombre, D telefono, E email,
// F llegada, G salida, H noches, I huespedes, J precio, K canal, L idioma, M mensaje (N a X las completa el panel).
// AE (31) = «Pago elegido» (Prex Uruguay / Zelle USA / Internacional Banco BROU), como texto; el panel lo lee y lo tilda en «Revisar contrato».
// Fechas y telefono van como texto. No duplica: si ya hay una fila con el mismo nombre y fechas (como hace el panel), no agrega otra.
// El "hilo" es "web-..." porque el email todavia no existe como hilo de Gmail: despues el panel lee el email
// y, al ver mismo huesped y fechas, lo marca como duplicado.
const HOJA_SOLICITUDES = '1r5VL-lvUuQZkbX1HAj3FJl2DDYM2yYOus5ETgYzgYVo';   // pestaña "Untitled"

function agregarFilaSolicitud_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const libro = SpreadsheetApp.openById(HOJA_SOLICITUDES);
    const sh = libro.getSheetByName('Untitled') || libro.getSheets()[0];
    const dia = x => x instanceof Date ? Utilities.formatDate(x, 'America/Montevideo', 'yyyy-MM-dd') : String(x).trim().replace(/^'/, '');
    const clave = (n, a, b) => (String(n).trim() + '|' + dia(a) + '|' + dia(b)).toLowerCase();
    const n = sh.getLastRow();
    const filas = n >= 2 ? sh.getRange(2, 1, n - 1, 23).getValues() : [];
    let ultima = 1;
    const vistas = {};
    filas.forEach(function (r, i) {
      if (!String(r[0]).trim()) return;
      ultima = i + 2;
      if (!String(r[22]).trim()) vistas[clave(r[2], r[5], r[6])] = 1;     // W = duplicada
    });
    if (vistas[clave(d.nombre, d.ci, d.co)]) return 'duplicada';
    const fila = ultima + 1;
    const hilo = 'web-' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHHmmss') + '-' + Utilities.getUuid().slice(0, 4);
    const rec = new Date().toISOString();
    const rango = sh.getRange(fila, 1, 1, 13);
    rango.setNumberFormat('@');
    sh.getRange(fila, 8).setNumberFormat('0');
    rango.setValues([[hilo, rec, d.nombre, d.tel, d.email === '-' ? '' : d.email, d.ci, d.co,
      Number(d.noches) || 0, d.huespedes, d.precio, d.canal === '-' ? '' : d.canal, d.idioma,
      String(d.mensaje || '').replace(/^-$/, '').replace(/\s*\n\s*/g, ' ')]]);
    // Pago elegido en AE (columna 31), como texto; el encabezado se pone solo si falta.
    try {
      const ae = sh.getRange(fila, 31);
      ae.setNumberFormat('@');
      ae.setValue(d.pago || '');
      const enc = sh.getRange(1, 31);
      if (!String(enc.getValue()).trim()) enc.setValue('Pago elegido');
    } catch (_) {}
    return 'agregada';
  } finally {
    lock.releaseLock();
  }
}
