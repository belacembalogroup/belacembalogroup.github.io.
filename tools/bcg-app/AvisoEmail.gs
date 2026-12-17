// AvisoEmail.gs - diseño de los emails de AVISO que le llegan al propietario (no a los huéspedes).
// Archivo autocontenido: se pega igual en BCG Panel V1.0 y en CBC Website (script público).
// Solo agrega una versión HTML; el texto plano (cuerpo) no cambia, así que nada que lo lea se rompe.
// Uso: opciones.htmlBody = emailAvisoHtml_({ etiqueta: 'Reserva cancelada', tono: 'rojo', titulo: 'Cancelación...', cuerpo: 'texto plano' })
// Siempre dentro de try/catch en quien lo llama: si este archivo falta, el email sale igual en texto plano.
var AVISO_LOGO = 'https://belacembalogroup.com/atlantida/email-logo-bcg.png';

function emailAvisoHtml_(o) {
  o = o || {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var tonos = { rojo: ['#FCEBEB', '#A32D2D'], ambar: ['#FAEEDA', '#854F0B'], verde: ['#EAF3DE', '#27500A'], gris: ['#EFEFEF', '#444444'] };
  var tono = tonos[o.tono] || tonos.gris;
  var lineas = String(o.cuerpo == null ? '' : o.cuerpo).split('\n');
  var html = '', filas = [], i;
  var cerrar = function () {
    if (!filas.length) return;
    html += '<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-collapse:collapse;margin:6px 0 14px">';
    filas.forEach(function (f) {
      html += '<tr><td valign="top" style="padding:8px 12px 8px 0;color:#6b6b6b;border-top:1px solid #e6e6e6;width:38%">' + esc(f[0]) +
        '</td><td valign="top" style="padding:8px 0;color:#1a1a1a;text-align:right;border-top:1px solid #e6e6e6">' + esc(f[1]) + '</td></tr>';
    });
    html += '</table>';
    filas = [];
  };
  for (i = 0; i < lineas.length; i++) {
    var l = lineas[i].replace(/\s+$/, ''), m;
    if (!l.trim()) { cerrar(); continue; }
    if ((m = /^([^:\n\d\-][^:\n]{1,27}):\s+(\S.{0,400})$/.exec(l)) && !/^ATENCI/i.test(l)) { filas.push([m[1], m[2]]); continue; }
    cerrar();
    if (/^ATENCI/i.test(l)) {
      html += '<div style="background:#FAEEDA;color:#854F0B;font-size:13px;line-height:1.5;padding:10px 12px;border-radius:8px;margin:12px 0 6px">' + esc(l) + '</div>';
    } else if (/:$/.test(l)) {
      html += '<p style="margin:14px 0 6px;font-size:14px;font-weight:bold;color:#1a1a1a">' + esc(l) + '</p>';
    } else if (/^(\d+\)|-)\s/.test(l)) {
      html += '<p style="margin:0 0 6px 8px;font-size:14px;line-height:1.5;color:#1a1a1a">' + esc(l) + '</p>';
    } else {
      html += '<p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:#444">' + esc(l) + '</p>';
    }
  }
  cerrar();
  var boton = '';
  try {
    var url = o.url || PropertiesService.getScriptProperties().getProperty('PANEL_URL') || '';
    if (/^https:\/\//.test(url)) boton = '<p style="margin:18px 0 4px"><a href="' + esc(url) + '" style="display:inline-block;background:#1f7a4d;color:#ffffff;font-size:14px;text-decoration:none;padding:10px 18px;border-radius:8px">' + esc(o.botonTexto || 'Abrir el panel') + '</a></p>';
  } catch (e) {}
  return '<div style="background:#f3f3f1;padding:20px 10px;font-family:Arial,Helvetica,sans-serif">' +
    '<table align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e6e6e6;border-radius:12px;overflow:hidden">' +
    '<tr><td align="center" style="background:#1F2A33;padding:26px 24px"><img src="' + AVISO_LOGO + '" width="260" alt="Bela Cembalo Group" style="display:block;width:260px;max-width:100%;height:auto;border:0"></td></tr>' +
    '<tr><td style="padding:22px 24px">' +
    (o.etiqueta ? '<span style="display:inline-block;background:' + tono[0] + ';color:' + tono[1] + ';font-size:12px;padding:3px 10px;border-radius:8px;margin-bottom:10px">' + esc(o.etiqueta) + '</span>' : '') +
    (o.titulo ? '<div style="font-size:19px;font-weight:bold;color:#1a1a1a;margin-bottom:12px;line-height:1.3">' + esc(o.titulo) + '</div>' : '') +
    html + boton + '</td></tr>' +
    '<tr><td style="background:#f3f3f1;padding:12px 24px;font-size:12px;color:#6b6b6b">Aviso automático · Bela Cembalo Group</td></tr>' +
    '</table></div>';
}

/** Prueba: manda al propietario un ejemplo (no cambia nada). */
function pruebaAvisoEmail() {
  var cuerpo = ['La huésped canceló su reserva desde Mis reservas.', '', 'Huésped: Nombre Apellido', 'Reserva: CBC-2027-XXXX', 'Fechas: 2027-01-10 a 2027-01-15',
    'A devolver: US$ 469,50 · plazo 2026-12-24', '', 'Qué hacer:', '1) Hacé la devolución y marcala hecha en Solicitudes.', '2) Anulá el contrato en Zoho.', '',
    'ATENCIÓN, revisar a mano:', '- Esto es solo una prueba del diseño.'].join('\n');
  GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'BCG: prueba del diseño de avisos', cuerpo,
    { name: 'Bela Cembalo Group', htmlBody: emailAvisoHtml_({ etiqueta: 'Prueba', tono: 'rojo', titulo: 'Cancelación desde Mis reservas', cuerpo: cuerpo }) });
  return 'Email de prueba enviado';
}
