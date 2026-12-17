/* =====================================================================
 * Sincronizacion con Airbnb y el banco, a partir de los mails de casabelacembalo@gmail.com
 *
 *   Mails de Airbnb (automated@airbnb.com):
 *     "Reservación confirmada: ..."   -> agrega la reserva a Estadias
 *     "Cancelada: reservación ..."    -> marca la reserva como Cancelada
 *     "Te enviamos un cobro de ..."   -> completa "Pago Airbnb enviado"
 *     "Reservación actualizada"       -> solo avisa (para revisar a mano)
 *   Mails de PNC (pncalerts@pnc.com, "ACH DEP AIRBNB"):
 *                                     -> completa "Banco acreditado" (cruce por monto y fecha)
 *
 * Por defecto NO toca Estadias: solo escribe lo que haria en la hoja "Revisión Airbnb" de la
 * planilla de clientes. Para que aplique los cambios de verdad hay que poner la propiedad del
 * script AIRBNB_REAL = 1 (es independiente de MODO_PRUEBA, que sigue mandando sobre contratos y mails).
 * Se instala una vez con instalarAirbnbSync() (disparador cada hora).
 * ===================================================================== */

var AB_ANUNCIO = '1327651047403152362';
var AB_HOJA_REV = 'Revisión Airbnb';
var AB_DIAS = 7;            // mails de los ultimos 7 dias en cada pasada
var AB_DIAS_PRUEBA = 60;    // abPrueba() mira los ultimos 60 dias

/* ---------- utilidades de texto (puras, se prueban fuera de Apps Script) ---------- */

var AB_MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

function abMes_(txt) { return AB_MESES[String(txt || '').toLowerCase().slice(0, 3)] || 0; }
function abIso_(y, m, d) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d; }
function abMonto_(s) {
  s = String(s || '').replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  var n = parseFloat(s); return isNaN(n) ? 0 : n;
}
function abMontoTxt_(n) { return n.toFixed(2).replace('.', ','); }              // 452,92
function abMontoSheet_(n) { return '$' + abMontoTxt_(n); }                      // $452,92 (como en Estadias)
function abMontoPunto_(n) { return n.toFixed(2); }                              // 452.92 (textos de pago)
function abNum_(txt) { var m = String(txt || '').match(/-?[\d.,]+/); return m ? abMonto_(m[0]) : 0; }

/** Fecha "dia mes" sin año -> ISO, usando el año del mail (si ya paso hace mas de 2 dias, es del año siguiente). */
function abFechaSinAnio_(dia, mesTxt, fechaMail) {
  var m = abMes_(mesTxt), y = fechaMail.getFullYear();
  var d = new Date(y, m - 1, Number(dia));
  if (d.getTime() < fechaMail.getTime() - 2 * 86400000) y++;
  return abIso_(y, m, Number(dia));
}
function abSumaDias_(iso, n) {
  var p = iso.split('-'), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n);
  return abIso_(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/* ---------- lectores de cada tipo de mail (puros) ---------- */

/** Reserva confirmada. Devuelve null si no es de Casa Bela Cembalo - Atlantida. */
function abLeerConfirmada_(asunto, cuerpo, fechaMail) {
  var t = String(cuerpo || '');
  if (!/CASA BELA CEMBALO - ATLANTIDA/i.test(t)) return null;
  var cod = (t.match(/C[ÓO]DIGO DE CONFIRMACI[ÓO]N\s+(HM[A-Z0-9]{8})/i) || [])[1];
  if (!cod) return { error: 'No pude leer el código de la reserva' };
  var nom = (String(asunto).match(/Reservaci[óo]n confirmada:\s*(.+?)\s+llega el/i) || [])[1] || '';
  // Con año ("dom, 10 ene 2027 dom, 17 ene 2027") o sin año ("lun, 14 dic vie, 18 dic")
  var f = t.match(/Check-in\s+Check-out\s+[^\s\d]+,?\s*(\d{1,2})\s+([a-záéíóú]{3,5})\.?(?:\s+(\d{4}))?\s+[^\s\d]+,?\s*(\d{1,2})\s+([a-záéíóú]{3,5})\.?(?:\s+(\d{4}))?/i);
  if (!f) return { error: 'No pude leer las fechas', codigo: cod, nombre: nom };
  var ci = f[3] ? abIso_(Number(f[3]), abMes_(f[2]), Number(f[1])) : abFechaSinAnio_(f[1], f[2], fechaMail);
  var co = f[6] ? abIso_(Number(f[6]), abMes_(f[5]), Number(f[4])) : abFechaSinAnio_(f[4], f[5], fechaMail);
  if (co <= ci) co = abFechaSinAnio_(f[4], f[5], new Date(Number(ci.slice(0, 4)) + 1, 0, 1));
  var nn = t.match(/x\s*(\d+)\s*noches/i), noches = nn ? Number(nn[1]) : Math.round((new Date(co) - new Date(ci)) / 86400000);
  var v = (t.match(/VIAJEROS\s+([^\n]+)/i) || [])[1] || '', ad = (v.match(/(\d+)\s*adulto/i) || [])[1], ni = (v.match(/(\d+)\s*ni[ñn]o/i) || [])[1], be = (v.match(/(\d+)\s*beb[ée]/i) || [])[1];
  var total = abMonto_((t.match(/TOTAL \(USD\)\s*\$?\s*([\d.,]+)/i) || [])[1]);
  var ganas = abMonto_((t.match(/GANAS\s*\$?\s*([\d.,]+)/i) || [])[1]);
  var com = abMonto_((t.match(/Tarifa de servicio para anfitriones[^\n]*?-\s*\$?\s*([\d.,]+)/i) || [])[1]);
  if (!total || !ganas) return { error: 'No pude leer los montos', codigo: cod, nombre: nom };
  var obs = [];
  if (ad) obs.push(ad + (Number(ad) === 1 ? ' adulto' : ' adultos'));
  if (ni) obs.push(ni + (Number(ni) === 1 ? ' niño' : ' niños'));
  if (be) obs.push(be + (Number(be) === 1 ? ' bebé' : ' bebés'));
  return {
    tipo: 'confirmada', codigo: cod, nombre: nom, ci: ci, co: co, noches: noches,
    huespedes: (Number(ad) || 0) + (Number(ni) || 0), detalleHuespedes: obs.join(' y '),
    total: total, neto: ganas, comision: com || Math.round((total - ganas) * 100) / 100, bruto: Math.round((ganas + (com || 0)) * 100) / 100, fechaReserva: abIso_(fechaMail.getFullYear(), fechaMail.getMonth() + 1, fechaMail.getDate())
  };
}

/** Cancelacion de una reserva. */
function abLeerCancelada_(asunto, cuerpo) {
  var t = String(cuerpo || '');
  if (!/Casa Bela Cembalo - Atlantida|1327651047403152362/i.test(t)) return null;
  var cod = (String(asunto).match(/(HM[A-Z0-9]{8})/) || t.match(/(HM[A-Z0-9]{8})/) || [])[1];
  if (!cod) return { error: 'No pude leer el código de la cancelación' };
  var quien = /el hu[ée]sped\s+.+?\s+tuvo que cancelar/i.test(t) ? 'huésped' : (/cancelaste|cancel[óo] el anfitri/i.test(t) ? 'anfitrión' : 'otro');
  return { tipo: 'cancelada', codigo: cod, reembolsoCompleto: /reembolso completo/i.test(t), quien: quien };
}

/** Cobro enviado por Airbnb. Puede incluir varias reservas. */
function abLeerCobro_(asunto, cuerpo, fechaMail) {
  var t = String(cuerpo || '');
  var total = abMonto_((String(asunto).match(/USD\s*\$?\s*([\d.,]+)/i) || t.match(/tramitamos el pago de USD\s*\$?\s*([\d.,]+)/i) || [])[1]);
  var id = (t.match(/ID de cobro\s+(M-[A-Z0-9]+)/i) || [])[1] || '';
  var env = t.match(/se envi[óo] el\s*(\d{1,2}) de ([a-záéíóú]+)/i);
  var lle = t.match(/m[aá]s tardar el\s*(\d{1,2}) de ([a-záéíóú]+)(?: de (\d{4}))?/i);
  if (!total || !env) return { error: 'No pude leer el cobro' };
  var enviado = abFechaSinAnio_(env[1], env[2], fechaMail), llega = '';
  if (lle) llega = lle[3] ? abIso_(Number(lle[3]), abMes_(lle[2]), Number(lle[1])) : abFechaSinAnio_(lle[1], lle[2], fechaMail);
  var det = [], re = /\$\s*([\d.,]+)\s*USD\s+Alojamiento[^\n]*?\n+[^\n]*\n+(HM[A-Z0-9]{8})/g, m;
  var tt = t.replace(/\r/g, '');
  var seg = tt.slice(tt.search(/Detalles/i));
  while ((m = re.exec(seg)) !== null) det.push({ codigo: m[2], monto: abMonto_(m[1]) });
  // Lineas "Ajuste" (Airbnb descuenta algo de una reserva anterior; por ejemplo una cancelacion nuestra en curso): "Nombre -$245.05 USD / Ajuste • fechas / casa / HM..."
  var reAj = /(-?)\$\s*([\d.,]+)\s*USD\s+Ajuste[^\n]*?\n+[^\n]*\n+(HM[A-Z0-9]{8})/g;
  while ((m = reAj.exec(seg)) !== null) det.push({ codigo: m[3], monto: (m[1] ? -1 : 1) * abMonto_(m[2]), ajuste: true });
  if (!det.length) {
    var cods = seg.match(/HM[A-Z0-9]{8}/g) || [];
    if (cods.length === 1) det.push({ codigo: cods[0], monto: total });
  }
  return { tipo: 'cobro', total: total, id: id, enviado: enviado, llega: llega, detalle: det };
}

/** Aviso de deposito de PNC. */
function abLeerPnc_(asunto, cuerpo) {
  var t = String(cuerpo || '');
  if (!/AIRBNB/i.test(t)) return null;
  var monto = abMonto_((t.match(/Amount:\*?\s*\$\s*([\d.,]+)/i) || String(asunto).match(/\$\s*([\d.,]+)/) || [])[1]);
  var f = t.match(/Date:\*?\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i);
  if (!monto || !f) return { error: 'No pude leer el depósito de PNC' };
  var y = Number(f[3]); if (y < 100) y += 2000;
  return { tipo: 'pnc', monto: monto, fecha: abIso_(y, Number(f[1]), Number(f[2])) };
}

/** Aviso de que Airbnb cambio una reserva (no trae los datos: solo se avisa). */
function abLeerActualizada_(asunto, cuerpo) {
  var t = String(cuerpo || '');
  if (!/Casa Bela Cembalo - Atlantida/i.test(t)) return null;
  var cod = (t.match(/reservations\/details\/(HM[A-Z0-9]{8})/) || t.match(/(HM[A-Z0-9]{8})/) || [])[1];
  return { tipo: 'actualizada', codigo: cod || '' };
}

/* ---------- planificador (puro): decide que hacer con cada mail ---------- */

/**
 * est: filas de Estadias como objetos {fila, cod, nombre, ci, co, noches, neto, enviado, acred, estado, obs}
 * mails: [{id, fecha(Date), tipo, d(datos leidos)}] -> se procesan por fecha.
 * Devuelve lista de acciones. Va actualizando "est" para que los pasos se encadenen (confirmada -> cobro -> banco).
 */
function abPlanificar_(est, mails) {
  var acc = [], porCod = {};
  est.forEach(function (r) { porCod[r.cod] = r; });
  mails.sort(function (a, b) { return a.fecha - b.fecha; });
  var cancReemb = {};
  mails.forEach(function (m) { if (m.tipo === 'cancelada' && m.d && m.d.codigo && m.d.reembolsoCompleto) cancReemb[m.d.codigo] = true; });
  var iso = function (d) { return abIso_(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  var sentOk = function (r) { return /^Enviado Airbnb/i.test(String(r.enviado || '')); };
  var acredOk = function (r) { return /^Sí/i.test(String(r.acred || '')); };
  function add(m, tipo, cod, estado, detalle, extra) {
    var a = { clave: tipo + '|' + (cod || '') + '|' + m.id, fecha: iso(m.fecha), tipo: tipo, codigo: cod || '', estado: estado, detalle: detalle };
    if (extra) for (var k in extra) a[k] = extra[k];
    acc.push(a); return a;
  }

  mails.forEach(function (m) {
    var d = m.d;
    if (!d) return;
    if (d.error) { add(m, 'revisar', d.codigo || '', 'Revisar', 'No se pudo leer el mail "' + (m.asunto || m.tipo) + '": ' + d.error); return; }

    if (m.tipo === 'confirmada') {
      var r = porCod[d.codigo];
      if (r) {
        var dif = [];
        if (r.ci && r.ci !== d.ci) dif.push('ingreso ' + r.ci + ' ≠ ' + d.ci);
        if (r.co && r.co !== d.co) dif.push('salida ' + r.co + ' ≠ ' + d.co);
        if (r.neto && Math.abs(r.neto - d.neto) > 0.01) dif.push('neto ' + abMontoTxt_(r.neto) + ' ≠ ' + abMontoTxt_(d.neto));
        if (dif.length) add(m, 'revisar', d.codigo, 'Revisar', 'Reserva confirmada de ' + d.nombre + ' ya cargada pero no coincide: ' + dif.join(', ') + '. No se modifica.');
        else add(m, 'confirmada', d.codigo, 'Ya cargada', d.nombre + ' ' + d.ci + ' a ' + d.co + ': coincide con Estadias.');
      } else if (cancReemb[d.codigo]) {
        add(m, 'confirmada', d.codigo, 'Omitida', d.nombre + ' ' + d.ci + ' a ' + d.co + ': fue cancelada con reembolso completo, no se carga.');
      } else {
        var fila = { fila: 0, cod: d.codigo, nombre: d.nombre, ci: d.ci, co: d.co, noches: d.noches, neto: d.neto, enviado: 'No confirmado', acred: 'No confirmado', estado: 'Confirmada' };
        est.push(fila); porCod[d.codigo] = fila;
        add(m, 'confirmada', d.codigo, 'Nueva', 'Agregar a Estadias: ' + d.nombre + ', ' + d.ci + ' a ' + d.co + ', ' + d.noches + ' noches, ' + d.huespedes + ' huéspedes, huésped pagó US$ ' + abMontoTxt_(d.total) + ', comisión US$ ' + abMontoTxt_(d.comision) + ', neto US$ ' + abMontoTxt_(d.neto) + '.', { datos: d });
      }
    } else if (m.tipo === 'cancelada') {
      var rc = porCod[d.codigo];
      if (!rc) add(m, 'cancelada', d.codigo, 'Sin fila', 'Cancelación de ' + d.codigo + ': no hay fila en Estadias, no hay nada que cambiar.' + (d.reembolsoCompleto ? ' (Reembolso completo.)' : ''));
      else if (/^Cancelada/i.test(rc.estado)) add(m, 'cancelada', d.codigo, 'Ya cargada', rc.nombre + ': ya figura como Cancelada.');
      else if (d.quien !== 'huésped' || !d.reembolsoCompleto) add(m, 'revisar', d.codigo, 'Revisar', 'Cancelación de ' + rc.nombre + ' (' + d.codigo + ') ' + (d.quien !== 'huésped' ? 'hecha por ' + d.quien : 'sin reembolso completo') + ': puede haber comisión o ajuste. No se modifica.');
      else { rc.estado = 'Cancelada'; add(m, 'cancelada', d.codigo, 'Nueva', rc.nombre + ' (' + d.codigo + '): marcar Cancelada, el huésped canceló con reembolso completo, neto 0.', { filaN: rc.fila, nombre: rc.nombre }); }
    } else if (m.tipo === 'cobro') {
      var suma = 0, faltan = [];
      d.detalle.forEach(function (x) { suma += x.monto; });
      if (!d.detalle.length || Math.abs(suma - d.total) > 0.01) { add(m, 'revisar', '', 'Revisar', 'Cobro ' + d.id + ' de US$ ' + abMontoTxt_(d.total) + ': no pude repartirlo entre reservas. No se modifica.'); return; }
      var ajs = d.detalle.filter(function (x) { return x.ajuste; }), pos = d.detalle.filter(function (x) { return !x.ajuste; });
      // Ajustes: solo se aplican solos si deshacen entera una reserva ya cobrada (cancelacion nuestra en curso). Si no, todo el cobro queda para revisar.
      var ajMal = '';
      ajs.forEach(function (x) {
        var ra2 = porCod[x.codigo];
        if (!ra2) ajMal = 'menciona un ajuste en la reserva ' + x.codigo + ' que no está en Estadias';
        else if (x.monto >= 0 || !sentOk(ra2) || Math.abs(-x.monto - ra2.neto) > 0.01) ajMal = 'trae un ajuste de US$ ' + abMontoTxt_(x.monto) + ' en ' + ra2.nombre + ' (' + x.codigo + ') que no deshace su cobro completo';
      });
      if (ajMal) { add(m, 'revisar', '', 'Revisar', 'Cobro ' + d.id + ' de US$ ' + abMontoTxt_(d.total) + ' ' + ajMal + '. No se modifica.'); return; }
      var ajTxt = ajs.map(function (x) { return x.codigo + ' ' + abMontoPunto_(x.monto); });
      ajs.forEach(function (x) {
        var ra3 = porCod[x.codigo];
        if (/^Cancelada/i.test(ra3.estado)) { add(m, 'cobro', x.codigo, 'Ya cargada', ra3.nombre + ': el ajuste ya figura (' + ra3.estado + ').'); return; }
        ra3.estado = 'Cancelada (anfitrión)';
        add(m, 'ajuste', x.codigo, 'Nueva', ra3.nombre + ' (' + x.codigo + '): Airbnb descontó US$ ' + abMontoTxt_(-x.monto) + ' en el cobro ' + d.id + ' (cancelamos nosotros en curso). Marcar "Cancelada (anfitrión)", ajuste -' + abMontoTxt_(-x.monto) + ', neto con ajustes 0.', { filaN: ra3.fila, monto: -x.monto, cobroId: d.id });
      });
      pos.forEach(function (x, i) {
        var rr = porCod[x.codigo];
        if (!rr) { faltan.push(x.codigo); return; }
        if (sentOk(rr)) { add(m, 'cobro', x.codigo, 'Ya cargada', rr.nombre + ': el envío ya figura (' + rr.enviado + ').'); return; }
        var texto = 'Enviado Airbnb ' + d.enviado + ' · USD ' + abMontoPunto_(x.monto) + ' · ' + d.id + ' · llega a más tardar ' + (d.llega || 's/d') + (i === 0 && ajTxt.length ? ' · ajuste ' + ajTxt.join(' ') : '');
        rr.enviado = texto; rr.cobroId = d.id; rr.cobroMonto = x.monto; rr.cobroEnviado = d.enviado; rr.cobroLlega = d.llega;
        add(m, 'cobro', x.codigo, 'Nueva', rr.nombre + ': Pago Airbnb enviado = "' + texto + '".', { texto: texto, filaN: rr.fila });
      });
      faltan.forEach(function (c) { add(m, 'revisar', c, 'Revisar', 'Cobro ' + d.id + ' menciona la reserva ' + c + ' que no está en Estadias.'); });
    } else if (m.tipo === 'pnc') {
      // grupos de filas con envio confirmado y sin acreditar, por ID de cobro
      var grupos = {};
      est.forEach(function (r) {
        if (!sentOk(r) || acredOk(r)) return;
        var mm = String(r.enviado).match(/Enviado Airbnb (\d{4}-\d{2}-\d{2}) · USD ([\d.]+) · (M-[A-Z0-9]+)(?: · llega(?: a más tardar)? (\d{4}-\d{2}-\d{2}))?(?: · ajuste (HM[A-Z0-9]{8}) (-?[\d.]+))?/);
        if (!mm) return;
        var g = grupos[mm[3]] || (grupos[mm[3]] = { id: mm[3], filas: [], suma: 0, env: mm[1], llega: mm[4] || '' });
        g.filas.push(r); g.suma += Number(mm[2]) + (mm[6] ? Number(mm[6]) : 0);
      });
      var cand = Object.keys(grupos).map(function (k) { return grupos[k]; }).filter(function (g) {
        return Math.abs(g.suma - d.monto) < 0.01 && g.env <= d.fecha && (!g.llega || d.fecha <= abSumaDias_(g.llega, 3));
      });
      if (cand.length === 1) {
        var g = cand[0], txt = 'Sí ' + d.fecha + ' US$ ' + abMontoPunto_(d.monto);
        g.filas.forEach(function (r) { r.acred = txt; });
        add(m, 'pnc', g.filas.map(function (r) { return r.cod; }).join(' '), 'Nueva', 'Depósito PNC ' + d.fecha + ' US$ ' + abMontoTxt_(d.monto) + ' = cobro ' + g.id + ' (' + g.filas.map(function (r) { return r.nombre; }).join(', ') + '): Banco acreditado = "' + txt + '".', { texto: txt, filasN: g.filas.map(function (r) { return r.fila; }) });
      } else {
        var ya = est.filter(function (r) { return acredOk(r) && String(r.acred).indexOf(d.fecha) >= 0 && String(r.acred).indexOf(abMontoPunto_(d.monto)) >= 0; });
        if (ya.length) add(m, 'pnc', ya[0].cod, 'Ya cargada', 'Depósito PNC ' + d.fecha + ' US$ ' + abMontoTxt_(d.monto) + ': ya figura acreditado en ' + ya[0].nombre + '.');
        else add(m, 'revisar', '', 'Revisar', 'Depósito PNC ' + d.fecha + ' US$ ' + abMontoTxt_(d.monto) + ': ' + (cand.length ? 'coincide con más de un cobro' : 'no coincide con ningún cobro de Airbnb conocido') + '. No se modifica.');
      }
    } else if (m.tipo === 'actualizada') {
      var ra = porCod[d.codigo];
      add(m, 'revisar', d.codigo, 'Revisar', 'Airbnb actualizó la reserva ' + d.codigo + (ra ? ' (' + ra.nombre + ')' : '') + '. El mail no dice qué cambió: mirá fechas y huéspedes en Airbnb.');
    }
  });
  return acc;
}

/* ---------- lectura de Estadias y de Gmail (Apps Script) ---------- */

function abLeerEstadias_(sh) {
  var v = sh.getDataRange().getDisplayValues(), h = v[0], ix = function (n) { return h.indexOf(n); };
  var c = { cod: ix('Código Airbnb'), nom: ix('Huésped'), ci: ix('Ingreso'), co: ix('Salida'), no: ix('Noches'), net: ix('Neto anfitrión esperado USD'), env: ix('Pago Airbnb enviado'), acr: ix('Banco acreditado'), est: ix('Estado reserva') };
  var out = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][c.cod]) continue;
    out.push({ fila: i + 1, cod: String(v[i][c.cod]).trim(), nombre: v[i][c.nom], ci: v[i][c.ci], co: v[i][c.co], noches: Number(v[i][c.no]) || 0, neto: abNum_(v[i][c.net]), enviado: v[i][c.env], acred: v[i][c.acr], estado: v[i][c.est] });
  }
  return out;
}

function abLeerMails_(dias) {
  var mails = [], vistos = {};
  function recorrer(q, tipoFn) {
    GmailApp.search(q, 0, 100).forEach(function (th) {
      th.getMessages().forEach(function (msg) {
        var id = msg.getId(); if (vistos[id]) return;
        var asunto = msg.getSubject(), fecha = msg.getDate(), cuerpo = msg.getPlainBody(), t = tipoFn(asunto);
        if (!t) return;
        var d = null;
        try {
          d = t === 'confirmada' ? abLeerConfirmada_(asunto, cuerpo, fecha)
            : t === 'cancelada' ? abLeerCancelada_(asunto, cuerpo)
            : t === 'cobro' ? abLeerCobro_(asunto, cuerpo, fecha)
            : t === 'actualizada' ? abLeerActualizada_(asunto, cuerpo)
            : abLeerPnc_(asunto, cuerpo);
        } catch (e) { d = { error: e.message }; }
        if (d === null) return;   // es de otro anuncio u otro asunto
        vistos[id] = 1;
        mails.push({ id: id, fecha: fecha, tipo: t, asunto: asunto, d: d });
      });
    });
  }
  var rango = ' newer_than:' + dias + 'd';
  recorrer('from:automated@airbnb.com' + rango + ' (subject:"Reservación confirmada" OR subject:"Cancelada: reservación" OR subject:"Te enviamos un cobro" OR subject:"Reservación actualizada")', function (a) {
    return /^Reservaci[óo]n confirmada:/i.test(a) ? 'confirmada' : /^Cancelada: reservaci/i.test(a) ? 'cancelada' : /Te enviamos un cobro/i.test(a) ? 'cobro' : /^Reservaci[óo]n actualizada/i.test(a) ? 'actualizada' : '';
  });
  recorrer('from:pncalerts@pnc.com' + rango + ' AIRBNB', function (a) { return /deposit/i.test(a) ? 'pnc' : ''; });
  return mails;
}

/* ---------- registro en la hoja "Revisión Airbnb" y aplicacion de cambios ---------- */

function abRegistrar_(ss, acciones, modo) {
  var sh = ss.getSheetByName(AB_HOJA_REV);
  if (!sh) { sh = ss.insertSheet(AB_HOJA_REV); sh.getRange(1, 1, 1, 7).setValues([['Fecha del mail', 'Tipo', 'Reserva', 'Estado', 'Qué haría / qué hizo', 'Modo', 'Clave']]); sh.setFrozenRows(1); }
  var claves = {}, last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 6, last - 1, 2).getValues().forEach(function (r) { claves[r[1] + '#' + r[0]] = 1; });
  var nuevas = acciones.filter(function (a) { return !claves[a.clave + '#' + modo]; });
  if (nuevas.length) sh.getRange(last + 1, 1, nuevas.length, 7).setNumberFormat('@').setValues(nuevas.map(function (a) { return [a.fecha, a.tipo, a.codigo, a.estado, a.detalle, modo, a.clave]; }));
  return nuevas;
}

/* ---------- Bloqueos de Airbnb (calendario inmediato de la web y del panel) ---------- */
// Pestaña "Bloqueos Airbnb" (Código, Desde, Hasta, Creado). La leen el panel y la web para mostrar la
// fecha ocupada al instante, sin esperar a que Airbnb actualice su calendario (iCal). NO va al .ics que
// importa Airbnb (para no devolverle sus propias reservas). Cada fila se borra sola a las 48 h o cuando
// pasa la fecha de salida, y al instante si llega la cancelación.
var AB_BLOQ = 'Bloqueos Airbnb';
var AB_BLOQ_HORAS = 48;

function abBloqueoHoja_(ss) {
  var sh = ss.getSheetByName(AB_BLOQ);
  if (!sh) { sh = ss.insertSheet(AB_BLOQ); sh.getRange(1, 1, 1, 4).setValues([['Código', 'Desde', 'Hasta', 'Creado']]); sh.setFrozenRows(1); }
  return sh;
}
function abBloqueoAgregar_(ss, cod, ci, co) {
  var sh = abBloqueoHoja_(ss), n = sh.getLastRow();
  var cods = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues() : [];
  for (var i = 0; i < cods.length; i++) if (String(cods[i][0]).trim() === cod) return false;
  var ahora = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd HH:mm');
  sh.getRange(n + 1, 1, 1, 4).setNumberFormat('@').setValues([[cod, ci, co, ahora]]);
  return true;
}
function abBloqueoQuitar_(ss, cod) {
  var sh = ss.getSheetByName(AB_BLOQ); if (!sh) return 0;
  var n = sh.getLastRow(), v = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues() : [], q = 0;
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]).trim() === cod) { sh.deleteRow(i + 2); q++; }
  return q;
}
function abBloqueoLimpiar_(ss) {
  var sh = ss.getSheetByName(AB_BLOQ); if (!sh) return 0;
  var n = sh.getLastRow(); if (n < 2) return 0;
  var v = sh.getRange(2, 1, n - 1, 4).getDisplayValues(), ahora = new Date(), hoy = Utilities.formatDate(ahora, 'America/Montevideo', 'yyyy-MM-dd'), q = 0;
  for (var i = v.length - 1; i >= 0; i--) {
    var cr = String(v[i][3]).replace(' ', 'T'), vencido = !cr || isNaN(new Date(cr + ':00-03:00').getTime()) || (ahora - new Date(cr + ':00-03:00')) > AB_BLOQ_HORAS * 3600000;
    if (vencido || String(v[i][2]) < hoy) { sh.deleteRow(i + 2); q++; }
  }
  return q;
}

function abEscribirFila_(sh, h, fila, d) {
  var celdas = {};
  Object.keys(d).forEach(function (k) { var c = h.indexOf(k); if (c >= 0) celdas[c + 1] = d[k]; });
  Object.keys(celdas).forEach(function (c) { sh.getRange(fila, Number(c)).setNumberFormat('@').setValue(celdas[c]); });
}

function abAplicar_(ss, acciones) {
  var sh = ss.getSheetByName('Estadias'), h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  acciones.forEach(function (a) {
    if (a.tipo === 'cancelada' && a.estado === 'Sin fila') { abBloqueoQuitar_(ss, a.codigo); return; }   // cancelada sin fila: libera cualquier bloqueo provisorio
    if (a.estado !== 'Nueva') return;
    if (a.tipo === 'confirmada') {
      var d = a.datos, vivo = abLeerEstadias_(sh).filter(function (r) { return r.cod === d.codigo; });
      if (vivo.length) return;
      abBloqueoAgregar_(ss, d.codigo, d.ci, d.co);
      var fila = h.map(function () { return ''; }), dd = {
        'Código Airbnb': d.codigo, 'Huésped': d.nombre, 'Ingreso': d.ci, 'Salida': d.co, 'Noches': String(d.noches), 'Huéspedes': String(d.huespedes),
        'Total pagado huésped USD': abMontoSheet_(d.total), 'Neto anfitrión esperado USD': abMontoSheet_(d.neto),
        'Pago Airbnb enviado': 'No confirmado', 'Banco acreditado': 'No confirmado', 'Estado reserva': 'Confirmada', 'Fuente': 'Gmail Airbnb',
        'Observaciones': d.detalleHuespedes, 'Fecha de reserva': d.fechaReserva, 'Fuente fecha reserva': 'Mail de Airbnb',
        'Ingresos brutos USD': abMontoTxt_(d.bruto).replace(',00', ''), 'Comisión Airbnb USD': abMontoTxt_(d.comision)
      };
      h.forEach(function (n, i) { if (dd[n] !== undefined) fila[i] = dd[n]; });
      sh.getRange(sh.getLastRow() + 1, 1, 1, fila.length).setNumberFormat('@').setValues([fila]);
    } else if (a.tipo === 'cancelada') {
      var r = abLeerEstadias_(sh).filter(function (x) { return x.cod === a.codigo; })[0];
      abBloqueoQuitar_(ss, a.codigo);
      if (r) abEscribirFila_(sh, h, r.fila, { 'Estado reserva': 'Cancelada', 'Pago Airbnb enviado': 'N/A (cancelada)', 'Banco acreditado': 'N/A (cancelada)', 'Neto anfitrión esperado USD': '$0,00' });
    } else if (a.tipo === 'cobro') {
      var r2 = abLeerEstadias_(sh).filter(function (x) { return x.cod === a.codigo; })[0];
      if (r2) abEscribirFila_(sh, h, r2.fila, { 'Pago Airbnb enviado': a.texto });
    } else if (a.tipo === 'ajuste') {
      var r3 = abLeerEstadias_(sh).filter(function (x) { return x.cod === a.codigo; })[0];
      if (r3) {
        var cObs = h.indexOf('Observaciones') + 1, obsAnt = cObs > 0 ? String(sh.getRange(r3.fila, cObs).getDisplayValue() || '') : '';
        abBloqueoQuitar_(ss, a.codigo);
        abEscribirFila_(sh, h, r3.fila, { 'Estado reserva': 'Cancelada (anfitrión)', 'Ajuste resolución USD': '-' + abMontoSheet_(a.monto), 'Neto con ajustes USD': '$0,00',
          'Observaciones': (obsAnt ? obsAnt + '; ' : '') + 'Cancelamos nosotros en curso; Airbnb descontó el pago en el cobro ' + a.cobroId });
      }
    } else if (a.tipo === 'pnc') {
      (a.filasN || []).forEach(function (n) { abEscribirFila_(sh, h, n, { 'Banco acreditado': a.texto }); });
    }
  });
}

/** Una pasada. En MODO_PRUEBA solo anota en la hoja "Revisión Airbnb". */
function airbnbSincronizar(dias) {
  var prueba = prop_('AIRBNB_REAL') !== '1';   // interruptor propio: no depende de MODO_PRUEBA (contratos y mails)
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), est = abLeerEstadias_(ss.getSheetByName('Estadias'));
  try { abResenasPendientes_(ss); } catch (e) { Logger.log('abResenasPendientes_: ' + e.message); }   // recordatorios de Airbnb para dejar la resena del huesped
  var acciones = abPlanificar_(est, abLeerMails_(dias || AB_DIAS));
  var nuevas = abRegistrar_(ss, acciones, prueba ? 'PRUEBA' : 'REAL');
  if (!prueba) {
    abAplicar_(ss, nuevas);
    abBloqueoLimpiar_(ss);
    if (nuevas.some(function (x) { return x.estado === 'Nueva'; })) { try { webCalendarioActualizar_(); } catch (e) {} }   // la web regenera su calendario enseguida
    var rev = nuevas.filter(function (a) { return a.estado === 'Revisar'; });
    if (rev.length) {
      var revAsunto = 'BCG: ' + rev.length + ' mail(s) de Airbnb/PNC para revisar';
      var revCuerpo = rev.map(function (a) { return '- ' + a.detalle; }).join('\n') + '\n\nTambién están en la hoja "Revisión Airbnb" de la planilla de clientes.';
      var revOp = {};
      try { revOp.htmlBody = emailAvisoHtml_({ etiqueta: 'Para revisar', tono: 'ambar', titulo: rev.length + ' mail(s) de Airbnb/PNC para revisar', cuerpo: revCuerpo }); } catch (_) {}
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), revAsunto, revCuerpo, revOp);
    }
  }
  var resumen = nuevas.length + ' novedades (' + (prueba ? 'PRUEBA: no se tocó Estadias' : 'REAL') + ')';
  Logger.log(resumen);
  return resumen;
}

/* ---------- Recordatorios de Airbnb para dejar la resena del huesped ---------- */
// Pestaña "Reseñas Airbnb" (Id de resena, Huesped, Enlace, Fecha del mail). El panel la muestra en "Necesita tu atencion"
// hasta que se marque como hecho u omitido. Un mismo Id nunca se repite aunque Airbnb mande varios recordatorios.
var AB_RESENAS = 'Reseñas Airbnb';
function abResenasPendientes_(ss) {
  var sh = ss.getSheetByName(AB_RESENAS);
  if (!sh) { sh = ss.insertSheet(AB_RESENAS); sh.getRange(1, 1, 1, 4).setValues([['Id de reseña', 'Huésped', 'Enlace', 'Fecha del mail']]); sh.setFrozenRows(1); }
  var n = sh.getLastRow(), ya = {};
  if (n > 1) sh.getRange(2, 1, n - 1, 1).getDisplayValues().forEach(function (r) { ya[String(r[0]).trim()] = 1; });
  var filas = [], papelera = [], reRes = /^Escribe una rese[nñ]a sobre (?:el grupo de )?(.+?)\s*$/i;
  GmailApp.search('from:automated@airbnb.com newer_than:16d subject:"Escribe una reseña sobre"', 0, 50).forEach(function (th) {
    var msgs = th.getMessages(), solo = true, ids = [];
    msgs.forEach(function (msg) {
      var m = reRes.exec(msg.getSubject());
      if (!m) { solo = false; return; }
      var u = /https?:\/\/[^\s\]]*\/hosting\/reviews\/(\d+)\/edit[^\s\]]*/i.exec(msg.getPlainBody());
      if (!u) { solo = false; return; }
      ids.push(u[1]);
      if (!ya[u[1]]) {
        ya[u[1]] = 1;
        filas.push([u[1], m[1], u[0], Utilities.formatDate(msg.getDate(), 'America/Montevideo', 'yyyy-MM-dd HH:mm')]);
      }
    });
    if (solo && ids.length) papelera.push(th);   // el hilo es solo de recordatorios de resena: va a la papelera cuando ya esta en el panel
  });
  if (filas.length) sh.getRange(n + 1, 1, filas.length, 4).setNumberFormat('@').setValues(filas);
  // Recien despues de guardar en la hoja: los emails de Airbnb ya cargados en el panel van a la papelera de Gmail (se recuperan 30 dias)
  papelera.forEach(function (th) { try { th.moveToTrash(); } catch (e) { Logger.log('abResenasPendientes_ papelera: ' + e.message); } });
  return filas.length;
}

/** Firma barata de los mails de Airbnb y PNC del ultimo dia (ids + fecha del ultimo mensaje). Si no cambia, no hay nada nuevo que procesar. */
function airbnbFirmaMails_() {
  var partes = [];
  ['from:automated@airbnb.com newer_than:1d', 'from:pncalerts@pnc.com newer_than:1d AIRBNB'].forEach(function (q) {
    GmailApp.search(q, 0, 50).forEach(function (th) { partes.push(th.getId() + ':' + th.getLastMessageDate().getTime()); });
  });
  var dig = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, partes.sort().join('|'));
  return dig.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/** Corre cada 1 minuto: mira rapido si hay mails nuevos y solo entonces hace la pasada completa. Cada 10 minutos hace la pasada completa igual (por seguridad). */
function airbnbPasada_() {
  return vigiaCorrer_('airbnb', function () {
    var sp = PropertiesService.getScriptProperties(), ahora = Date.now();
    var firma = '';
    try { firma = airbnbFirmaMails_(); } catch (e) { firma = ''; }   // si Gmail falla, pasada completa como antes
    var ult = Number(sp.getProperty('AB_ULTIMA_PASADA') || 0);
    if (firma && firma === sp.getProperty('AB_FIRMA_MAILS') && ahora - ult < 10 * 60000) return 'sin novedades';
    var r = airbnbSincronizar(AB_DIAS);
    sp.setProperty('AB_FIRMA_MAILS', firma);
    sp.setProperty('AB_ULTIMA_PASADA', String(ahora));
    return r;
  });
}
/** Para probar a mano: mira los ultimos 60 dias y anota en "Revisión Airbnb". */
function abPrueba() { return airbnbSincronizar(AB_DIAS_PRUEBA); }

function instalarAirbnbSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'airbnbPasada_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('airbnbPasada_').timeBased().everyMinutes(5).create();
  return abPrueba();
}

/** Ejecutar UNA vez: pasa la revision de mails de Airbnb y PNC a cada 1 minuto (casi inmediato; la pasada completa solo corre si hay mails nuevos o cada 10 minutos). */
function airbnbCada1Min() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'airbnbPasada_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('airbnbPasada_').timeBased().everyMinutes(1).create();
  return 'Revision de mails de Airbnb y PNC cada 1 minuto.';
}

/** Ejecutar UNA vez: pasa la sincronizacion con Airbnb a cada 5 minutos (solo cambia el disparador; no corre nada mas). */
function airbnbCada5Min() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'airbnbPasada_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('airbnbPasada_').timeBased().everyMinutes(5).create();
  return 'Sincronizacion con Airbnb cada 5 minutos.';
}
