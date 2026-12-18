/**
 * Recurrente.gs — archivo NUEVO de Apps Script (se pega entero, sin tocar los demas).
 * Dice si quien manda una solicitud ya es un huesped que volvio ("recurrente").
 * Se usa para elegir la plantilla de WhatsApp (solicitud_recurrente) y el email de "tenerte de vuelta".
 * Autocontenido: el mismo archivo sirve en el proyecto del panel y en el de CBC Website (solo lee la planilla de clientes).
 *
 * Definicion aprobada por el propietario (16/12/2026): recurrente = el telefono (ultimos 8 digitos) o el email
 * coincide con un cliente de la hoja Clientes que tenga AL MENOS UNA estadia en Estadias que ya se hizo
 * (Salida hasta hoy, sea de Airbnb, directa o historica) o que cancelamos nosotros ("Cancelada (anfitrión)").
 * Tambien es recurrente un cliente cargado a mano con Tipo de cliente = Anterior (ya se alojo antes de usar el panel).
 * No cuentan: una solicitud anterior sin estadia, una reserva futura todavia no hecha ni una cancelada por el huesped.
 */
var REC_CLIENTES_SHEET = '1XQDnPaMtF6NJlZkSnxzseTpWC29ovnC0J4pkDBpTKKs';

function recDigitos_(t) {
  var d = String(t || '').replace(/\D/g, '');
  return d.length >= 8 ? d.slice(-8) : '';
}

/** true / false. Nunca lanza error: ante cualquier duda devuelve false (se manda la version de siempre). */
function esHuespedRecurrente_(telefono, email) {
  try {
    var t8 = recDigitos_(telefono), mail = String(email || '').trim().toLowerCase();
    if (!t8 && mail.indexOf('@') < 1) return false;
    var ss = SpreadsheetApp.openById(REC_CLIENTES_SHEET);
    var cv = ss.getSheetByName('Clientes').getDataRange().getDisplayValues(), ch = cv[0];
    var iId = ch.indexOf('ID cliente'), iTel = ch.indexOf('Teléfono completo'), iMail = ch.indexOf('Email');
    if (iId < 0) return false;
    var ids = {}, iTipo = ch.indexOf('Tipo de cliente');
    for (var i = 1; i < cv.length; i++) {
      var okTel = t8 && iTel >= 0 && recDigitos_(cv[i][iTel]) === t8;
      var okMail = mail && iMail >= 0 && String(cv[i][iMail]).trim().toLowerCase() === mail;
      if ((okTel || okMail) && cv[i][iId]) {
        if (iTipo >= 0 && /^anterior$/i.test(String(cv[i][iTipo]).trim())) return true;   // cliente anterior cargado a mano: ya estuvo en la casa
        ids[String(cv[i][iId]).trim()] = true;
      }
    }
    if (!Object.keys(ids).length) return false;
    var ev = ss.getSheetByName('Estadias').getDataRange().getDisplayValues(), eh = ev[0];
    var eId = eh.indexOf('ID cliente'), eSal = eh.indexOf('Salida'), eEst = eh.indexOf('Estado reserva');
    if (eId < 0 || eSal < 0 || eEst < 0) return false;
    var hoy = Utilities.formatDate(new Date(), 'America/Montevideo', 'yyyy-MM-dd');
    for (var j = 1; j < ev.length; j++) {
      if (!ids[String(ev[j][eId]).trim()]) continue;
      var est = String(ev[j][eEst] || '');
      if (/^cancel/i.test(est)) { if (/anfitri/i.test(est)) return true; continue; }   // cancelada por el huesped: no cuenta; por nosotros: si
      var sal = String(ev[j][eSal] || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(sal) && sal <= hoy) return true;                  // estadia ya hecha
    }
    return false;
  } catch (e) {
    Logger.log('esHuespedRecurrente_: ' + e.message);
    return false;
  }
}

/** Para probar a mano (SOLO LECTURA, no muestra datos personales): cuenta cuantos clientes de la hoja Clientes serian recurrentes. */
function probarRecurrente() {
  var ss = SpreadsheetApp.openById(REC_CLIENTES_SHEET), cv = ss.getSheetByName('Clientes').getDataRange().getDisplayValues(), ch = cv[0];
  var iTel = ch.indexOf('Teléfono completo'), iMail = ch.indexOf('Email'), si = 0, total = 0;
  for (var i = 1; i < cv.length; i++) { if (!cv[i][iTel] && !cv[i][iMail]) continue; total++; if (esHuespedRecurrente_(cv[i][iTel], cv[i][iMail])) si++; }
  var msg = si + ' de ' + total + ' clientes con teléfono o email figuran como recurrentes.';
  Logger.log(msg); return msg;
}
