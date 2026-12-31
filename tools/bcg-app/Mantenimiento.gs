/**
 * Bela Cembalo Group - Limpieza y Mantenimiento (Casa Bela Cembalo - Atlántida).
 * Archivo NUEVO de Apps Script del proyecto "BCG Panel V1.0" (nombre del archivo: Mantenimiento.gs).
 * No pisa nada: solo agrega funciones. Las usan Panel.gs (doGet, doPost y bridge).
 *
 * Que hace:
 *  - Cada salida (Airbnb o directa) genera su checklist de limpieza (8 bloques y 11 toques, con la guía de cada uno; editable en la hoja "Limpieza plantilla").
 *  - La persona de limpieza lo completa desde un link privado en el celular (token largo por salida, sin datos del huésped).
 *  - Incidencias con prioridad y foto, consumibles con aviso de compra y mantenimiento preventivo con vencimientos.
 * Hojas (en la planilla de Clientes): Limpieza plantilla, Limpiezas, Incidencias, Consumibles, Preventivo. Se crean solas.
 * Fotos: carpeta "Limpiezas CBC" del Drive (privadas, solo las ve el propietario).
 */

var LIM_ENC = {
  'Limpieza plantilla': ['ID', 'Área', 'Orden', 'Tarea', 'Activa', 'Guía'],
  'Limpiezas': ['Código', 'Salida', 'Entra', 'Huéspedes que entran', 'Estado', 'Token', 'Avance', 'Hechas', 'Tareas', 'Fotos', 'Notas', 'Creada', 'Lista', 'Aprobada', 'Carpeta', 'Responsable', 'Enviada', 'Visita'],
  'Incidencias': ['ID', 'Fecha', 'Limpieza', 'Área', 'Descripción', 'Prioridad', 'Estado', 'Costo U', 'Fotos', 'Resuelta', 'Nota', 'Responsable', 'Enviada', 'Token', 'Visita'],
  'Consumibles': ['Consumible', 'Stock %', 'Mínimo %', 'Última reposición', 'Nota', 'Unidad', 'Inventario', 'Máximo'],
  'Movimientos consumibles': ['Fecha', 'Consumible', 'Tipo', 'Cambio', 'Inventario', 'Unidad', 'Detalle', 'Costo US$'],
  'Encargadas': ['Nombre', 'Teléfono', 'Activa'],
  'Preventivo': ['Tarea', 'Cada (días)', 'Última vez', 'Vence', 'Nota', 'Responsable', 'Enviada', 'Token', 'Visita'],
  'Encargados': ['Nombre', 'Teléfono', 'Especialidad', 'Activa']
};
var LIM_LINK = 'https://belacembalogroup.com/app/limpieza/#';
var LIM_DIAS_ADELANTE = 45;
var LIM_DIAS_VISTA = 30;   // la pestaña Limpieza muestra hasta 30 días adelante (el servidor genera 45)
var MANT_WA_PLANTILLA = 'mantenimiento_solicitud_v2';   // plantilla de Meta (UTILITY, es_AR) con botón «Confirmar y Presupuesto»: {{1}} nombre, {{2}} tarea, {{3}} lugar, {{4}} prioridad; botón -> /app/mantenimiento/ + token
var LIM_WA_PLANTILLA = 'limpieza_solicitud_v2';   // plantilla de Meta (UTILITY, es_AR) con botón «Confirmar» -> /app/limpieza/confirmar/ + token: {{1}} nombre, {{2}} fecha requerida

// Checklist de limpieza de Casa Bela Cembalo (sale de la guia de la casa, el inventario y la web).
// Un toque por tarea; cada tarea trae su guia (lo que incluye) que la persona consulta sin tildar. Formato: [bloque, [[tarea, [guia...]], ...]]
// Equipos e inventario ya no van en cada limpieza: se revisan cada tanto desde "Preventivo".
var LIM_AREAS_FOTO = ['Llegada', 'Cierre'];
var LIM_PLANTILLA = [
  ['Llegada', [
    ['Llegada revisada y fotografiada', [
      'Recorrer toda la casa y sacar las fotos iniciales de cada ambiente tal como quedó (botón «Sacar foto» de esta sección)',
      'Buscar objetos olvidados y registrarlos con foto',
      'Comparar con el inventario: cualquier daño o faltante se reporta con el botón «Problema»',
      'Verificar que estén completas las llaves (portón peatonal, rosada, naranja y amarilla) y el control del portón',
      'Anotar si la alarma estaba activada o desactivada al llegar',
      'Abrir ventanas para ventilar y correr las cortinas',
      'Sacar la basura de toda la casa y dejar bolsas nuevas']]]],
  ['Cocina', [
    ['Cocina lista', [
      'Heladera: vaciar, limpiar por dentro, desinfectar y dejarla encendida',
      'Horno y microondas: limpiar por dentro y por fuera',
      'Anafe, hornalla doble y campana: desengrasar',
      'Parrillero interior de la cocina: retirar cenizas y limpiar',
      'Cafeteras (filtro y espresso), jarra eléctrica, tostadora, licuadora y mixer: limpias y completas',
      'Pileta, canillas y mesada desinfectadas',
      'Vajilla completa y limpia: 8 platos llanos, 8 hondos, 8 de postre, 8 tazas, 8 vasos, 4 vasos capuccino, 4 pocillos con plato y 6 copas de vino',
      'Cubiertos completos: 8 tenedores, 8 cuchillos, 8 cucharas grandes y 8 chicas',
      'Ollas (3), sartenes (2), paellera, asaderas (5), fuentes (3) y tuppers (6): completos y limpios',
      'Reponer: sal, aceite, azúcar, café, té, detergente, esponjas y repasadores',
      'Gabinetes y cajones por dentro, sin restos',
      'Piso lavado y desinfectado']]]],
  ['Comedor y estar', [
    ['Comedor y estar listos', [
      'Aire acondicionado del comedor: limpiar por fuera y comprobar el control con pilas',
      'Mesa, sillas y muebles sin polvo ni manchas',
      'Aspirar y lavar pisos; sacudir alfombras',
      'Vidrios, espejos y mosquiteros limpios',
      'Aparatos para mosquitos (3): comprobar que funcionan y reponer el repuesto']]]],
  ['Dormitorios', [
    ['Dormitorio I listo (1 cama doble)', [
      'Cambiar la ropa de cama completa de la cama doble',
      'Colchón y protector sin manchas; aspirar y dar vuelta si hace falta',
      'Almohadas y cubrecama limpios y en su lugar',
      'Aspirar debajo de la cama, mesa de luz y placard',
      'Perchas del placard completas',
      'Aire acondicionado: limpiar por fuera y comprobar el control con pilas',
      'TV: enciende y el control tiene pilas',
      'Piso, vidrios y mosquiteros limpios']],
    ['Dormitorio II listo (1 cama doble y 1 individual)', [
      'Cambiar la ropa de cama completa de la cama doble',
      'Cambiar la ropa de cama completa de la cama individual',
      'Colchones y protectores sin manchas; aspirar y dar vuelta si hace falta',
      'Almohadas y cubrecamas limpios y en su lugar',
      'Aspirar debajo de las camas, mesas de luz y placard',
      'Aire acondicionado: limpiar por fuera y comprobar el control con pilas',
      'TV: enciende y el control tiene pilas',
      'Piso, vidrios y mosquiteros limpios']],
    ['Dormitorio III listo (1 cama doble y 1 individual)', [
      'Cambiar la ropa de cama completa de la cama doble',
      'Cambiar la ropa de cama completa de la cama individual',
      'Colchones y protectores sin manchas; aspirar y dar vuelta si hace falta',
      'Almohadas y cubrecamas limpios y en su lugar',
      'Aspirar debajo de las camas, mesas de luz y placard',
      'Aire acondicionado: limpiar por fuera y comprobar el control con pilas',
      'Piso, vidrios y mosquiteros limpios']]]],
  ['Baños y lavandería', [
    ['Baño de planta baja y lavandería listos', [
      'Inodoro, ducha y juntas desinfectados',
      'Espejo y mueble sin marcas',
      'Piso lavado y desinfectado',
      'Extractor: comprobar que funciona',
      'Lavarropas y secadora: limpiar filtros y revisar que no queden prendas',
      'Desagüe de la ducha sin pelos y escurre bien',
      'Reponer: papel higiénico y jabón de manos',
      'Basurero vacío y con bolsa nueva']],
    ['Baño de planta alta listo', [
      'Inodoro, ducha y juntas desinfectados',
      'Espejo y mueble sin marcas',
      'Piso lavado y desinfectado',
      'Extractor: comprobar que funciona',
      'Desagüe de la ducha sin pelos y escurre bien',
      'Reponer: papel higiénico y jabón de manos',
      'Basurero vacío y con bolsa nueva']]]],
  ['Terraza, parrilleros y exterior', [
    ['Terraza, parrilleros y exterior listos', [
      'Terraza: sillones (7), almohadones de asiento, de respaldo y decorativos limpios y en su lugar',
      'Terraza: mesa ratona limpia y piso barrido y lavado',
      'Cerramiento: limpiar los vidrios y comprobar que sube y baja sin trabarse; ganchos del piso en su lugar',
      'Cerramiento: revisar salitre y óxido en los herrajes',
      'Parrillero exterior: retirar cenizas y limpiar la parrilla',
      'Braseros (2), juegos de palo, gancho y pala (2) y tabla parrillera: limpios y completos; provoleteras (2) limpias',
      'Comprobar que no queden brasas ni cenizas calientes',
      'Candado debajo del parrillero: cierra bien y guarda las sombrillas y la conservadora',
      'Retirar la leña o el carbón que hayan dejado los huéspedes',
      'Ducha exterior limpia y sin pérdidas; manguera con accesorios enrollada y guardada',
      'Mesa redonda, 4 sillas plegables, 6 bancos apilables y 2 mesas plegables: limpios',
      'Vajilla exterior completa: 8 platos llanos grandes, 8 chicos, 6 hondos, 8 de postre, 4 vasos azules y 3 fuentes',
      'Playa: 2 sombrillas, 2 sillas de playa, 3 reposeras, hielera y bolso de playa completos',
      'Patio, entrada y estacionamiento (3 autos) barridos y sin residuos']]]],
  ['Ropa blanca', [
    ['Ropa blanca lista', [
      'Retirar toda la ropa sucia y lavarla',
      'Secar y planchar',
      'Toallas completas: 4 de mano, 8 de ducha y 8 de playa',
      'Almohadas (16) y cubrecamas (5): estado y limpieza',
      'Guardar la ropa limpia en su lugar']]]],
  ['Cierre', [
    ['Cierre de la casa hecho', [
      'Recorrido final y fotos de cada ambiente listo para recibir (botón «Sacar foto» de esta sección)',
      'Casa ventilada, sin olores y con temperatura agradable',
      'Todas las ventanas cerradas y las cortinas ordenadas',
      'Reposición de consumibles registrada',
      'Problemas abiertos informados con el botón «Problema»',
      'Llaves y control del portón guardados en sus cajas',
      'Alarma activada y casa cerrada con la llave naranja']]]]
];
var LIM_CONSUMIBLES = ['Café', 'Té', 'Azúcar', 'Sal', 'Aceite', 'Detergente de vajilla', 'Esponjas', 'Repasadores', 'Papel higiénico', 'Jabón de manos', 'Bolsas de residuos', 'Repuesto antimosquitos', 'Garrafa de gas 13 kg (repuesto)'];
var LIM_PREVENTIVO = [
  ['Limpiar los filtros de los 4 aires acondicionados', 90],
  ['Revisar ganchos, herrajes y salitre del cerramiento de la terraza', 30],
  ['Revisar sensores y baterías de la alarma', 90],
  ['Portón motorizado y llave de emergencia', 90],
  ['Extractores de ambos baños', 90],
  ['Revisar desagües, canillas y pérdidas', 60],
  ['Control de la garrafa y la válvula de gas', 30],
  ['Fumigación general', 365],
  ['Retoques de pintura y salitre en exteriores', 180],
  ['Revisar luces, TV con sus controles, módem y Wi-Fi', 30],
  ['Control de inventario de la casa (vajilla, equipos y ropa blanca)', 30]
];
var LIM_PREVENTIVO_NUEVO = ['Revisar luces, TV con sus controles, módem y Wi-Fi', 'Control de inventario de la casa (vajilla, equipos y ropa blanca)'];

// ---------------- utilidades ----------------
function limTz_() { return 'America/Montevideo'; }
function limHoy_() { return Utilities.formatDate(new Date(), limTz_(), 'yyyy-MM-dd'); }
function limYmd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, limTz_(), 'yyyy-MM-dd');
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}
function limSumaDias_(ymd, n) { var p = ymd.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n); return Utilities.formatDate(d, limTz_(), 'yyyy-MM-dd'); }
function limDiasEntre_(a, b) { var pa = a.split('-'), pb = b.split('-'); return Math.round((new Date(+pb[0], +pb[1] - 1, +pb[2]) - new Date(+pa[0], +pa[1] - 1, +pa[2])) / 86400000); }
function limAhora_() { return Utilities.formatDate(new Date(), limTz_(), 'yyyy-MM-dd HH:mm'); }
function limTexto_(s, max) { s = String(s == null ? '' : s).replace(/[\u0000-\u001f\s]+/g, ' ').trim(); return s.length > max ? s.slice(0, max).trim() : s; }   // une espacios y saltos en uno solo: Meta rechaza variables de plantilla con saltos de línea, tabulaciones o más de 4 espacios seguidos
function limToken_() {
  // 24 caracteres alfanumericos sacados de UUID aleatorios (mas seguro que Math.random)
  var h = (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), a = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', t = '';
  for (var i = 0; i < 24; i++) t += a.charAt(parseInt(h.substr(i * 3, 3), 16) % a.length);
  return t;
}
function limJson_(s, def) { try { var o = JSON.parse(s); return o == null ? def : o; } catch (e) { return def; } }
function limAbs_(v, def) { v = parseFloat(String(v).replace(',', '.')); return isNaN(v) ? def : v; }

function limHoja_(nombre) {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), enc = LIM_ENC[nombre], migrada = false;
  if (nombre === 'Limpieza plantilla') migrada = limMigrarPlantilla_(ss);
  var sh = ss.getSheetByName(nombre);
  if (!sh) { sh = ss.insertSheet(nombre); }
  if (enc.length > 1 && String(sh.getRange(1, 1).getValue() || '')) {   // hoja existente: completa los encabezados que falten (columnas nuevas al final); una sola lectura de la fila 1
    var hdr = sh.getRange(1, 1, 1, enc.length).getValues()[0];
    for (var c = 1; c < enc.length; c++) if (!String(hdr[c] || '')) sh.getRange(1, c + 1).setValue(enc[c]).setFontWeight('bold');
  }
  if (!String(sh.getRange(1, 1).getValue() || '')) {
    sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold'); sh.setFrozenRows(1);
    if (nombre === 'Limpieza plantilla') { limSembrarPlantilla_(sh); if (migrada) limPreventivoNuevo_(); }
    if (nombre === 'Consumibles') sh.getRange(2, 1, LIM_CONSUMIBLES.length, 7).setValues(LIM_CONSUMIBLES.map(function (c) { return [c, 100, 25, '', '', '%', '']; }));
    if (nombre === 'Preventivo') {
      sh.getRange(2, 1, LIM_PREVENTIVO.length, 5).setNumberFormat('@').setValues(LIM_PREVENTIVO.map(function (p) { return [p[0], p[1], '', '', 'Sin registrar']; }));
    }
  }
  return sh;
}
/** Plantilla vieja (110 tareas, sin columna "Guía"): se guarda como "Limpieza plantilla (anterior)" y se crea la nueva. */
function limMigrarPlantilla_(ss) {
  var sh = ss.getSheetByName('Limpieza plantilla');
  if (!sh || !String(sh.getRange(1, 1).getValue() || '') || String(sh.getRange(1, 6).getValue() || '')) return false;
  var base = 'Limpieza plantilla (anterior)', nom = base, n = 1;
  while (ss.getSheetByName(nom)) { n++; nom = base + ' ' + n; }
  sh.setName(nom);
  return true;
}
/** Agrega a "Preventivo" las revisiones que salieron de la limpieza (equipos e inventario), sin repetir las que ya están. */
function limPreventivoNuevo_() {
  var sh = limHoja_('Preventivo'), n = sh.getLastRow(), ya = {};
  if (n > 1) sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (r) { ya[String(r[0])] = 1; });
  var nuevas = LIM_PREVENTIVO.filter(function (p) { return LIM_PREVENTIVO_NUEVO.indexOf(p[0]) >= 0 && !ya[p[0]]; });
  if (nuevas.length) sh.getRange(n + 1, 1, nuevas.length, 5).setNumberFormat('@').setValues(nuevas.map(function (p) { return [p[0], p[1], '', '', 'Sin registrar']; }));
}
function limSembrarPlantilla_(sh) {
  var filas = [], n = 0;
  LIM_PLANTILLA.forEach(function (a, ai) { a[1].forEach(function (t, ti) { n++; filas.push(['L' + ('0' + n).slice(-2), a[0], (ai + 1) * 100 + ti + 1, t[0], 'Sí', t[1].join('\n')]); }); });
  sh.getRange(2, 1, filas.length, 6).setNumberFormat('@').setValues(filas);
}
function limPlantillaActiva_() {
  var sh = limHoja_('Limpieza plantilla'), v = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    var id = String(v[i][0] || '').trim(), t = String(v[i][3] || '').trim();
    if (!id || !t || /^no$/i.test(String(v[i][4] || '').trim())) continue;
    var g = String(v[i][5] || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(String);
    out.push({ id: id, area: String(v[i][1] || 'General'), orden: +v[i][2] || 0, t: t, g: g });
  }
  out.sort(function (a, b) { return a.orden - b.orden; });
  return out;
}
function limTareasDe_(pl) {
  return pl.map(function (t) { var x = { id: t.id, a: t.area, t: t.t }; if (t.g && t.g.length) x.g = t.g; return x; });
}
function limFilasLimpiezas_() {
  var sh = limHoja_('Limpiezas'), n = sh.getLastRow(), enc = LIM_ENC['Limpiezas'];
  if (n < 2) return { sh: sh, filas: [] };
  var v = sh.getRange(2, 1, n - 1, enc.length).getValues(), out = [];
  v.forEach(function (r, i) { out.push({ fila: i + 2, v: r }); });
  return { sh: sh, filas: out };
}
function limObj_(f) {
  var r = f.v;
  return { fila: f.fila, codigo: String(r[0]), salida: limYmd_(r[1]), entra: limYmd_(r[2]), hu: +r[3] || 0, estado: String(r[4] || 'Pendiente'), token: String(r[5] || ''),
    avance: +r[6] || 0, hechas: String(r[7] || '').split(',').filter(String), tareas: limJson_(r[8], []), fotos: limJson_(r[9], []), notas: limJson_(r[10], []),
    creada: String(r[11] || ''), lista: String(r[12] || ''), aprobada: String(r[13] || ''), carpeta: String(r[14] || ''), responsable: String(r[15] || ''), enviada: String(r[16] || ''), visita: fljVis_(r[17]) };
}
function limEditada_(o) { return (o.notas || []).some(function (n) { return n.de === 'Editada'; }); }
function limEsManual_(o) { return /^LIM-M/.test(String(o && o.codigo || '')); }
var LIM_LLEGADA_ = ['Muy sucia', 'Sucia', 'Normal', 'Bien', 'Super bien'];
/** Cómo encontró la casa la persona de limpieza al llegar (se guarda como nota de tipo «Llegada»; vacío si todavía no lo marcó). */
function limLlegada_(o) { var n = (o.notas || []).filter(function (x) { return x.de === 'Llegada'; }).pop(); return n ? String(n.txt || '') : ''; }
function limMotivo_(o) { var n = (o.notas || []).filter(function (x) { return x.de === 'Motivo'; })[0]; return n ? String(n.txt || '') : ''; }
function limGuardar_(sh, o) {
  var enc = LIM_ENC['Limpiezas'], av = o.tareas.length ? Math.round(o.hechas.length * 100 / o.tareas.length) : 0; o.avance = av;
  var fila = [o.codigo, o.salida, o.entra, o.hu || '', o.estado, o.token, av, o.hechas.join(','), JSON.stringify(o.tareas), JSON.stringify(o.fotos), JSON.stringify(o.notas), o.creada, o.lista, o.aprobada, o.carpeta, o.responsable || '', o.enviada || '', o.visita ? JSON.stringify(o.visita) : ''];
  sh.getRange(o.fila, 1, 1, enc.length).setNumberFormat('@').setValues([fila.map(String)]);
}
/** Busca una limpieza por el valor de una columna (1 = Código, 6 = Token): lee solo esa columna y después solo la fila encontrada (mucho más rápido que leer toda la hoja con fotos y tareas). */
function limBuscarEn_(col, valor) {
  var sh = limHoja_('Limpiezas'), n = sh.getLastRow(), enc = LIM_ENC['Limpiezas'];
  if (n < 2) return null;
  var c = sh.getRange(2, col, n - 1, 1).getValues();
  for (var i = 0; i < c.length; i++) {
    if (String(c[i][0]) === String(valor)) return { sh: sh, o: limObj_({ fila: i + 2, v: sh.getRange(i + 2, 1, 1, enc.length).getValues()[0] }) };
  }
  return null;
}
function limBuscarCodigo_(codigo) { return limBuscarEn_(1, codigo); }
function limBuscarToken_(t) {
  t = String(t || '');
  if (!/^[A-Za-z0-9]{24}$/.test(t)) return null;
  return limBuscarEn_(6, t);
}
function limEmailDueno_(asunto, cuerpo) {
  var op = { name: 'Bela Cembalo Group' };
  try { op.htmlBody = emailAvisoHtml_({ etiqueta: 'Limpieza', tono: 'ambar', titulo: asunto, cuerpo: cuerpo }); } catch (e) {}
  try { GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, cuerpo, op); } catch (e) {}
}
function limCamas_(hu) {
  hu = +hu || 0;
  var dorm = ['I', 'II', 'III'];
  if (!hu) return { texto: 'Preparar todos los dormitorios', corto: 'Preparar todos los dormitorios', dorm: dorm };
  var corto = 'Preparar todos los dormitorios. Dejar toallas para ' + hu + '.';
  return { texto: hu + ' huésped' + (hu === 1 ? '' : 'es') + '. ' + corto, corto: corto, dorm: dorm };
}

// ---------------- sincronizar salidas -> limpiezas ----------------
function limEstadias_() {
  var sh = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Estadias');
  if (!sh) return [];
  var v = sh.getDataRange().getValues(), H = v[0] || [], ix = function (n) { return H.indexOf(n); };
  var iI = ix('Ingreso'), iS = ix('Salida'), iH = ix('Huésped'), iG = ix('Huéspedes'), iE = ix('Estado reserva');
  if (iI < 0 || iS < 0) return [];
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var ci = limYmd_(v[i][iI]), co = limYmd_(v[i][iS]);
    if (!ci || !co) continue;
    if (/cancel/i.test(String(v[i][iE] || ''))) continue;
    out.push({ ci: ci, co: co, hu: parseInt(v[i][iG], 10) || 0 });
  }
  return out;
}
function limSincronizar_() {
  var est = limEstadias_(), hoy = limHoy_(), lim = limSumaDias_(hoy, LIM_DIAS_ADELANTE);
  var d = limFilasLimpiezas_(), por = {};
  d.filas.forEach(function (f) { var cd = String(f.v[0]); if (!/^LIM-M/.test(cd)) { var m = /^LIM-(\d{4})(\d{2})(\d{2})$/.exec(cd); por[m ? m[1] + '-' + m[2] + '-' + m[3] : limYmd_(f.v[1])] = f; } });
  var plantilla = null, creadas = 0, tz = limTz_();
  var salidas = {};
  est.forEach(function (s) { if (s.co >= hoy && s.co <= lim) salidas[s.co] = s; });
  Object.keys(salidas).sort().forEach(function (co) {
    var sig = null;
    est.forEach(function (s) { if (s.ci >= co && !(s.co === co) && (!sig || s.ci < sig.ci)) sig = s; });
    var entra = sig ? sig.ci : '', hu = sig ? sig.hu : 0, f = por[co];
    if (!f) {
      if (!plantilla) plantilla = limPlantillaActiva_();
      var o = { fila: d.sh.getLastRow() + 1, codigo: 'LIM-' + co.replace(/-/g, ''), salida: co, entra: entra, hu: hu, estado: 'Pendiente', token: limToken_(), avance: 0, hechas: [],
        tareas: limTareasDe_(plantilla), fotos: [], notas: [], creada: limAhora_(), lista: '', aprobada: '', carpeta: '', responsable: '', enviada: '' };
      limGuardar_(d.sh, o); creadas++;
    } else {
      var o2 = limObj_(f), rehacer = false;
      if (o2.estado === 'Descartada' || limEditada_(o2)) return;
      if (o2.estado === 'Cancelada') { o2.estado = 'Pendiente'; }
      // limpieza todavia sin tildes con el checklist viejo (110 tareas): pasa al nuevo
      if ((o2.estado === 'Pendiente' || o2.estado === 'En limpieza') && !o2.hechas.length && !o2.tareas.some(function (t) { return t.g; })) {
        if (!plantilla) plantilla = limPlantillaActiva_();
        if (plantilla.some(function (t) { return t.g && t.g.length; })) { o2.tareas = limTareasDe_(plantilla); rehacer = true; }
      }
      if (rehacer || (o2.estado !== 'Aprobada' && (o2.entra !== entra || o2.hu !== hu))) { o2.entra = entra; o2.hu = hu; limGuardar_(d.sh, o2); }
      else if (o2.estado === 'Pendiente' && o2.estado !== f.v[4]) limGuardar_(d.sh, o2);
    }
  });
  // salidas que ya no existen (reserva cancelada): marcar Cancelada si no empezaron
  d.filas.forEach(function (f) {
    var o = limObj_(f);
    if (!limEsManual_(o) && !limEditada_(o) && o.salida >= hoy && !salidas[o.salida] && (o.estado === 'Pendiente')) { o.estado = 'Cancelada'; limGuardar_(d.sh, o); }
  });
  return creadas;
}

// ---------------- resumenes ----------------
function limResumen_(o) {
  var cam = limCamas_(o.hu);
  return { codigo: o.codigo, salida: o.salida, entra: o.entra, hu: o.hu, estado: o.estado, avance: o.avance, total: o.tareas.length, hechas: o.hechas.length,
    mismoDia: !!o.entra && o.entra === o.salida, camas: cam.texto, fotos: o.fotos.length, lista: o.lista, aprobada: o.aprobada, reporte: o.carpeta, responsable: o.responsable || '', enviada: limJson_(o.enviada, null), vis: fljVisPanel_(o.visita), borrable: limDescartable_(o), editada: limEditada_(o), manual: limEsManual_(o), motivo: limMotivo_(o), llegada: limLlegada_(o) };
}
function limIncidencias_() {
  var sh = limHoja_('Incidencias'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, LIM_ENC['Incidencias'].length).getValues(), out = [];
  v.forEach(function (r, i) {
    if (!r[0]) return;
    out.push({ fila: i + 2, id: String(r[0]), fecha: String(r[1]), limpieza: String(r[2]), area: String(r[3]), txt: String(r[4]), prio: String(r[5]), estado: String(r[6]), costo: String(r[7]), fotos: limJson_(r[8], []), resuelta: String(r[9]), nota: String(r[10]), resp: String(r[11] || ''), enviada: limJson_(r[12], null), vis: fljVisPanel_(fljVis_(r[14])) });
  });
  return out;
}
/** Consumibles: nivel en la casa (pct, lo marca la limpieza), inventario guardado (inv, lo maneja el dueño), unidad ('%' o 'u') y estado de compra. */
function limConsU_(v) { return String(v || '').trim().toLowerCase() === 'u' ? 'u' : '%'; }
function limConsInv_(v) {
  if (v === '' || v == null) return null;
  var x = limAbs_(v, NaN); return isNaN(x) ? null : Math.max(0, Math.round(x * 100) / 100);
}
function limConsumibles_() {
  var sh = limHoja_('Consumibles'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 8).getValues(), out = [];
  v.forEach(function (r, i) {
    if (!r[0]) return;
    var u = limConsU_(r[5]), inv = limConsInv_(r[6]), min = limAbs_(r[2], u === 'u' ? 4 : 100), estado = 'Sin cargar';
    if (inv !== null) estado = inv <= 0 ? 'Sin inventario' : (inv <= min ? 'Comprar' : 'Hay');
    out.push({ fila: i + 2, nombre: String(r[0]), pct: limAbs_(r[1], 100), min: min, rep: limYmd_(r[3]) || String(r[3] || ''), nota: String(r[4] || ''), u: u, inv: inv, max: limConsInv_(r[7]), estado: estado, comprar: estado === 'Comprar' || estado === 'Sin inventario' });
  });
  return out;
}
/** Movimientos de inventario (compras, ajustes y descuentos por limpieza). */
function limConsMov_(nombre, tipo, cambio, inv, u, detalle, costo) {
  try {
    var sh = limHoja_('Movimientos consumibles');
    var fila = sh.getLastRow() + 1;
    sh.getRange(fila, 1, 1, 7).setNumberFormat('@').setValues([[limHoy_(), nombre, tipo, cambio, inv === null ? '' : inv, u, detalle || '']]);
    if (costo > 0) sh.getRange(fila, 8).setNumberFormat('0.00').setValue(costo);
  } catch (e) { }
}
function limConsMovs_() {
  try {
    var sh = limHoja_('Movimientos consumibles'), n = sh.getLastRow(); if (n < 2) return [];
    var ini = Math.max(2, n - 299), v = sh.getRange(ini, 1, n - ini + 1, 8).getValues(), out = [];
    v.forEach(function (r) { out.push({ f: String(r[0]), n: String(r[1]), t: String(r[2]), c: limAbs_(r[3], 0), inv: r[4] === '' ? null : limAbs_(r[4], 0), u: limConsU_(r[5]), d: String(r[6] || ''), k: Number(r[7]) || 0 }); });
    return out.reverse();
  } catch (e) { return []; }
}
function limPreventivo_() {
  var sh = limHoja_('Preventivo'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 9).getValues(), out = [], hoy = limHoy_();
  v.forEach(function (r, i) {
    if (!r[0]) return;
    var cada = limAbs_(r[1], 90), ult = limYmd_(r[2]), vence = ult ? limSumaDias_(ult, cada) : '';
    out.push({ fila: i + 2, nombre: String(r[0]), cada: cada, ultima: ult, vence: vence, dias: vence ? limDiasEntre_(hoy, vence) : null, resp: String(r[5] || ''), enviada: limJson_(r[6], null), vis: fljVisPanel_(fljVis_(r[8])) });
  });
  return out;
}

// ---------------- acciones del panel (bridge) ----------------
function limLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function limpiezaLista(a) {
  return limLock_(function () {
    limSincronizar_();
    var d = limFilasLimpiezas_(), hoy = limHoy_(), sal = [];
    var desc = 0;
    d.filas.forEach(function (f) { var o = limObj_(f); if (o.estado === 'Descartada') { if (o.salida >= limSumaDias_(hoy, -14)) desc++; return; } if (o.estado !== 'Cancelada' && (o.salida >= limSumaDias_(hoy, -14)) && o.salida <= limSumaDias_(hoy, LIM_DIAS_VISTA)) sal.push(limResumen_(o)); });
    sal.sort(function (x, y) { return x.salida < y.salida ? -1 : 1; });
    return { ok: true, hoy: hoy, salidas: sal, descartadas: desc, incidencias: limIncidencias_(), consumibles: limConsumibles_(), movs: limConsMovs_(), preventivo: limPreventivo_(), encargadas: limEncargadas_(), wa: limWaEstado_(), encargados: mantEncargados_(), wam: mantWaEstado_() };
  });
}
function limpiezaDetalle(a) {
  var r = limBuscarCodigo_(a.codigo);
  if (!r) return { error: 'nf' };
  return limDetalleDe_(r.o);
}
function limDetalleDe_(o) {
  var cam = limCamas_(o.hu), areas = [], idx = {}, hechas = {};
  o.hechas.forEach(function (k) { hechas[k] = 1; });
  o.tareas.forEach(function (t) { if (idx[t.a] == null) { idx[t.a] = areas.length; areas.push({ area: t.a, tareas: [] }); } var q = { id: t.id, t: t.t, ok: !!hechas[t.id] }; if (t.x) q.x = 1; areas[idx[t.a]].tareas.push(q); });
  return { ok: true, resumen: limResumen_(o), areas: areas, fotos: o.fotos, notas: o.notas, camasDorm: cam.dorm, link: LIM_LINK + o.token, incidencias: limIncidencias_().filter(function (x) { return x.limpieza === o.codigo; }) };
}
function limMarcar_(o, ids, v) {
  var valid = {}, set = {};
  o.tareas.forEach(function (t) { valid[t.id] = 1; });
  o.hechas.forEach(function (k) { set[k] = 1; });
  ids.forEach(function (k) { k = String(k); if (!valid[k]) return; if (v) set[k] = 1; else delete set[k]; });
  o.hechas = Object.keys(set);
  if (o.estado === 'Pendiente' && o.hechas.length) o.estado = 'En limpieza';
  if (o.estado === 'Lista para inspección' && !v) o.estado = 'En limpieza';
}
function limpiezaMarcar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    if (r.o.estado === 'Aprobada') return { error: 'aprobada' };
    limMarcar_(r.o, (a.ids || []).slice(0, 200), !!a.v); limGuardar_(r.sh, r.o);
    return { ok: true, resumen: limResumen_(r.o) };
  });
}
function limpiezaListo(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    if (r.o.estado === 'Aprobada') return { error: 'aprobada' };
    r.o.estado = 'Lista para inspección'; r.o.lista = limAhora_(); limGuardar_(r.sh, r.o);
    limEmailDueno_('Limpieza lista para aprobar: salida del ' + limFechaLarga_(r.o.salida), 'La limpieza de la salida del ' + limFechaLarga_(r.o.salida) + ' quedó lista para inspección (' + r.o.avance + ' % de las tareas). Abrí el panel > Limpieza para revisarla y aprobarla.');
    return { ok: true, resumen: limResumen_(r.o) };
  });
}
/** Limpieza no programada (manual): fecha, motivo y responsable opcional. El sincronizador no la toca. */
function limpiezaManual(a) {
  return limLock_(function () {
    var fecha = limYmd_(a.fecha), hoy = limHoy_();
    if (!fecha || fecha < limSumaDias_(hoy, -14) || fecha > limSumaDias_(hoy, LIM_DIAS_VISTA)) return { error: 'fecha', msg: 'Elegí una fecha entre 14 días atrás y 30 días adelante.' };
    var motivo = limTexto_(a.motivo, 100);
    var sh = limHoja_('Limpiezas'), plantilla = limPlantillaActiva_();
    var o = { fila: sh.getLastRow() + 1, codigo: 'LIM-M' + Utilities.formatDate(new Date(), limTz_(), 'yyMMddHHmmss'), salida: fecha, entra: '', hu: 0, estado: 'Pendiente', token: limToken_(), avance: 0, hechas: [],
      tareas: limTareasDe_(plantilla), fotos: [], notas: motivo ? [{ ts: limAhora_(), de: 'Motivo', txt: motivo }] : [], creada: limAhora_(), lista: '', aprobada: '', carpeta: '', responsable: limTexto_(a.responsable, 60), enviada: '' };
    limGuardar_(sh, o);
    return { ok: true, resumen: limResumen_(o) };
  });
}
/** Edita fecha de salida, de ingreso, huéspedes y (solo manuales) el motivo. En una automática queda marcada «Editada»: la sincronización con las reservas ya no la toca. */
function limpiezaEditar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    var o = r.o;
    if (o.estado === 'Aprobada' || o.estado === 'Cancelada' || o.estado === 'Descartada') return { error: 'estado', msg: 'Esta limpieza ya está cerrada: no se puede editar.' };
    var sal = limYmd_(a.salida); if (!sal) return { error: 'fecha', msg: 'Elegí la fecha de salida.' };
    var ent = a.entra ? limYmd_(a.entra) : ''; if (a.entra && !ent) return { error: 'fecha', msg: 'La fecha de ingreso no es válida.' };
    if (ent && ent < sal) return { error: 'fecha', msg: 'El ingreso no puede ser antes de la salida.' };
    var hu = parseInt(a.hu, 10); if (isNaN(hu)) hu = 0; if (hu < 0 || hu > 30) return { error: 'hu', msg: 'Los huéspedes deben ser entre 0 y 30.' };
    var cambio = sal !== o.salida || ent !== o.entra || hu !== o.hu;
    o.salida = sal; o.entra = ent; o.hu = hu;
    if (limEsManual_(o)) {
      var mot = limTexto_(a.motivo, 100);
      o.notas = o.notas.filter(function (n) { return n.de !== 'Motivo'; });
      if (mot) o.notas.unshift({ ts: limAhora_(), de: 'Motivo', txt: mot });
    } else if (cambio && !limEditada_(o)) {
      o.notas.push({ ts: limAhora_(), de: 'Editada', txt: 'Datos editados a mano' });
    }
    limGuardar_(r.sh, o);
    return { ok: true, resumen: limResumen_(o) };
  });
}
/** ¿Se puede borrar? Solo si está Pendiente y sin ninguna huella: nada tildado, sin fotos, sin notas de la encargada, sin responsable, sin envío ni visita. */
function limDescartable_(o) {
  return o.estado === 'Pendiente' && !o.hechas.length && !o.fotos.length && !o.responsable && !o.enviada && !o.visita
    && !o.notas.some(function (n) { return n.de !== 'Motivo' && n.de !== 'Editada'; });
}
/** Borra una limpieza. No programada (LIM-M…): borra la fila. Automática (de una reserva): pasa a «Descartada» (la sincronización no la vuelve a crear; se trae de vuelta con limpiezaRestaurar). El link público deja de funcionar. */
function limpiezaBorrar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    if (limEsManual_(r.o)) { r.sh.deleteRow(r.o.fila); return { ok: true }; }
    if (!limDescartable_(r.o)) return { error: 'estado', msg: 'Solo se pueden borrar limpiezas Pendientes sin nada hecho, sin responsable y sin envío por WhatsApp.' };
    r.o.estado = 'Descartada'; limGuardar_(r.sh, r.o);
    return { ok: true };
  });
}
/** Borra (descarta) TODAS las limpiezas Pendientes sin huella, programadas o manuales. Se traen de vuelta con limpiezaRestaurar. */
function limpiezaDescartarTodas() {
  return limLock_(function () {
    var d = limFilasLimpiezas_(), n = 0;
    d.filas.forEach(function (f) { var o = limObj_(f); if (limDescartable_(o)) { o.estado = 'Descartada'; limGuardar_(d.sh, o); n++; } });
    return { ok: true, n: n };
  });
}
/** Trae de vuelta todas las limpiezas descartadas (quedan Pendientes; si su reserva ya no existe, la sincronización las cancela sola). */
function limpiezaRestaurar() {
  return limLock_(function () {
    var d = limFilasLimpiezas_(), n = 0;
    d.filas.forEach(function (f) { var o = limObj_(f); if (o.estado === 'Descartada') { o.estado = 'Pendiente'; limGuardar_(d.sh, o); n++; } });
    return { ok: true, n: n };
  });
}
function limpiezaResponsable(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    r.o.responsable = limTexto_(a.nombre, 60); limGuardar_(r.sh, r.o);
    return { ok: true, resumen: limResumen_(r.o) };
  });
}
// ---------------- encargadas de limpieza y envío por WhatsApp ----------------
function limEncargadas_() {
  var sh = limHoja_('Encargadas'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 3).getValues(), out = [];
  v.forEach(function (r, i) { if (String(r[0]).trim() && !/^no$/i.test(String(r[2] || '').trim())) out.push({ fila: i + 2, nombre: String(r[0]).trim(), tel: String(r[1]).trim() }); });
  return out;
}
/** Teléfono con código de país: devuelve '+<dígitos>' o '' si no sirve (10 a 15 dígitos, sin 0 inicial). */
function limTelNormal_(t) {
  var d = String(t == null ? '' : t).replace(/[^0-9]/g, '');
  if (d.slice(0, 2) === '00') d = d.slice(2);
  return (d.length >= 10 && d.length <= 15 && d.charAt(0) !== '0') ? '+' + d : '';
}
function limWaEstado_() {
  return { activo: waProp_('WHATSAPP_LIMPIEZA') === '1', prueba: waProp_('MODO_PRUEBA') !== '0' };
}
function limpiezaEncargadaGuardar(a) {
  return limLock_(function () {
    var nombre = limTexto_(a.nombre, 60), tel = limTelNormal_(a.tel);
    if (!nombre) return { error: 'nombre', msg: 'Escribí el nombre.' };
    if (!tel) return { error: 'tel', msg: 'Escribí el teléfono con el código de país, por ejemplo +598 99 123 456 (sin 0 al principio).' };
    var sh = limHoja_('Encargadas'), fila = parseInt(a.fila, 10) || 0;
    if (fila) {
      if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
      sh.getRange(fila, 1, 1, 3).setNumberFormat('@').setValues([[nombre, tel, 'Sí']]);
    } else {
      fila = sh.getLastRow() + 1;
      sh.getRange(fila, 1, 1, 3).setNumberFormat('@').setValues([[nombre, tel, 'Sí']]);
    }
    return { ok: true, encargadas: limEncargadas_() };
  });
}
function limpiezaEncargadaBorrar(a) {
  return limLock_(function () {
    var sh = limHoja_('Encargadas'), fila = parseInt(a.fila, 10) || 0;
    if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.deleteRow(fila);
    return { ok: true, encargadas: limEncargadas_() };
  });
}
/** Elige a la encargada (queda como Responsable) y, con enviar, le manda el WhatsApp con la plantilla. En MODO_PRUEBA solo sale al número de prueba del dueño. */
function limpiezaEnviar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    var o = r.o;
    if (o.estado === 'Aprobada' || o.estado === 'Cancelada' || o.estado === 'Descartada') return { error: 'cerrada', msg: 'Esta limpieza ya está cerrada.' };
    var enc = null; limEncargadas_().forEach(function (e) { if (e.fila === parseInt(a.fila, 10) && e.nombre === String(a.nombre || '').trim()) enc = e; });
    if (!enc) return { error: 'encargada', msg: 'No encontré a esa persona. Actualizá los datos.' };
    o.responsable = limTexto_(enc.nombre, 60);
    if (!a.enviar) { limGuardar_(r.sh, o); return { ok: true, resumen: limResumen_(o) }; }
    limGuardar_(r.sh, o);
    var wa = limWaEstado_();
    if (!wa.activo) return { error: 'apagado', msg: 'El envío por WhatsApp está apagado (falta la propiedad WHATSAPP_LIMPIEZA=1). La persona quedó como responsable.', resumen: limResumen_(o) };
    if (o.enviada && !a.forzar) return { error: 'ya', msg: 'Ya se envió.', resumen: limResumen_(o) };
    var para = wa.prueba ? waProp_('WHATSAPP_PRUEBA_A') : enc.tel;
    if (!para) return { error: 'prueba', msg: 'Falta la propiedad WHATSAPP_PRUEBA_A (tu número de prueba).', resumen: limResumen_(o) };
    var vars = [enc.nombre.split(/\s+/)[0], limFechaLarga_(o.salida)];
    var env = waEnviarPlantilla_(para, LIM_WA_PLANTILLA, 'es_AR', vars, o.token);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), resumen: limResumen_(o) };
    o.enviada = JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' });
    if (!o.visita) o.visita = { e: 'Pendiente', n: enc.nombre, hist: [{ ts: limAhora_(), de: 'panel', acc: 'envió la solicitud' }] };
    limGuardar_(r.sh, o);
    return { ok: true, modo: wa.prueba ? 'prueba' : 'real', resumen: limResumen_(o) };
  });
}
// ---------------- mantenimiento: encargados y envío por WhatsApp ----------------
function mantEncargados_() {
  var sh = limHoja_('Encargados'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 4).getValues(), out = [];
  v.forEach(function (r, i) { if (String(r[0]).trim() && !/^no$/i.test(String(r[3] || '').trim())) out.push({ fila: i + 2, nombre: String(r[0]).trim(), tel: String(r[1]).trim(), esp: String(r[2] || '').trim() }); });
  return out;
}
function mantWaEstado_() {
  return { activo: waProp_('WHATSAPP_MANTENIMIENTO') === '1', prueba: waProp_('MODO_PRUEBA') !== '0' };
}
function mantEncargadoGuardar(a) {
  return limLock_(function () {
    var nombre = limTexto_(a.nombre, 60), tel = limTelNormal_(a.tel), esp = limTexto_(a.esp, 40);
    if (!nombre) return { error: 'nombre', msg: 'Escribí el nombre.' };
    if (!tel) return { error: 'tel', msg: 'Escribí el teléfono con el código de país, por ejemplo +598 99 123 456 (sin 0 al principio).' };
    var sh = limHoja_('Encargados'), fila = parseInt(a.fila, 10) || 0;
    if (fila) { if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' }; } else fila = sh.getLastRow() + 1;
    sh.getRange(fila, 1, 1, 4).setNumberFormat('@').setValues([[nombre, tel, esp, 'Sí']]);
    return { ok: true, encargados: mantEncargados_() };
  });
}
function mantEncargadoBorrar(a) {
  return limLock_(function () {
    var sh = limHoja_('Encargados'), fila = parseInt(a.fila, 10) || 0;
    if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.deleteRow(fila);
    return { ok: true, encargados: mantEncargados_() };
  });
}
/** Elige al encargado de un problema (tipo 'inc') o de una revisión periódica (tipo 'prev') y, con enviar, le manda el WhatsApp. En MODO_PRUEBA sale solo al número de prueba del dueño. */
function mantEnviar(a) {
  return limLock_(function () {
    var inc = a.tipo === 'inc', fila = parseInt(a.fila, 10) || 0;
    var sh = limHoja_(inc ? 'Incidencias' : 'Preventivo');
    if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
    var cr = inc ? 12 : 6, ce = inc ? 13 : 7, ct = inc ? 14 : 8, cv = inc ? 15 : 9, row = sh.getRange(fila, 1, 1, cv).getValues()[0];
    if (String(row[0]) !== String(a.ref || '')) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    if (inc && String(row[6]) === 'Resuelta') return { error: 'cerrada', msg: 'Este problema ya está resuelto.' };
    var enc = null; mantEncargados_().forEach(function (e) { if (e.fila === parseInt(a.enc, 10) && e.nombre === String(a.nombre || '').trim()) enc = e; });
    if (!enc) return { error: 'encargado', msg: 'No encontré a esa persona. Actualizá los datos.' };
    sh.getRange(fila, cr).setNumberFormat('@').setValue(limTexto_(enc.nombre, 60));
    function res() { return { fila: fila, resp: limTexto_(enc.nombre, 60), enviada: limJson_(sh.getRange(fila, ce).getValue(), null), vis: fljVisPanel_(fljVis_(sh.getRange(fila, cv).getValue())) }; }
    if (!a.enviar) return { ok: true, tarea: res() };
    var wa = mantWaEstado_();
    if (!wa.activo) return { error: 'apagado', msg: 'El envío por WhatsApp de Mantenimiento está apagado (falta la propiedad WHATSAPP_MANTENIMIENTO=1). La persona quedó como responsable.', tarea: res() };
    if (limJson_(row[ce - 1], null) && !a.forzar) return { error: 'ya', msg: 'Ya se envió.', tarea: res() };
    var para = wa.prueba ? waProp_('WHATSAPP_PRUEBA_A') : enc.tel;
    if (!para) return { error: 'prueba', msg: 'Falta la propiedad WHATSAPP_PRUEBA_A (tu número de prueba).', tarea: res() };
    var tarea, lugar, prio;
    if (inc) { tarea = limTexto_(row[4], 200); lugar = limTexto_(row[3], 60) || 'General'; prio = String(row[5] || 'Media'); }
    else {
      var cada = limAbs_(row[1], 90), ult = limYmd_(row[2]), vence = ult ? limSumaDias_(ult, cada) : '', dias = vence ? limDiasEntre_(limHoy_(), vence) : null;
      tarea = limTexto_(row[0], 200); lugar = 'Casa';
      prio = dias == null ? 'Revisión periódica' : dias < 0 ? 'Vencida hace ' + (-dias) + (dias === -1 ? ' día' : ' días') : 'Vence en ' + dias + (dias === 1 ? ' día' : ' días');
    }
    var tok = String(row[ct - 1] || '') || limToken_();
    var env = waEnviarPlantilla_(para, MANT_WA_PLANTILLA, 'es_AR', [enc.nombre.split(/\s+/)[0], tarea || 'Tarea', lugar, prio], tok);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), tarea: res() };
    sh.getRange(fila, ce).setNumberFormat('@').setValue(JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' }));
    sh.getRange(fila, ct).setNumberFormat('@').setValue(tok);
    if (!fljVis_(row[cv - 1])) sh.getRange(fila, cv).setNumberFormat('@').setValue(JSON.stringify({ e: 'Pendiente', n: enc.nombre, hist: [{ ts: limAhora_(), de: 'panel', acc: 'envió la solicitud' }] }));
    var out = { ok: true, modo: wa.prueba ? 'prueba' : 'real', tarea: res() };
    return out;
  });
}
function mantEnviarGrupo(a) {
  return limLock_(function () {
    var cada = parseInt(a.cada, 10) || 0;
    if (cada < 1) return { error: 'nf' };
    var sh = limHoja_('Preventivo'), n = sh.getLastRow();
    if (n < 2) return { error: 'nf' };
    var vals = sh.getRange(2, 1, n - 1, 9).getValues(), filas = [];
    for (var i = 0; i < vals.length; i++) if (String(vals[i][0]).trim() && limAbs_(vals[i][1], 90) === cada) filas.push({ fila: i + 2, row: vals[i] });
    if (!filas.length) return { error: 'nf' };
    var enc = null; mantEncargados_().forEach(function (e) { if (e.fila === parseInt(a.enc, 10) && e.nombre === String(a.nombre || '').trim()) enc = e; });
    if (!enc) return { error: 'encargado', msg: 'No encontré a esa persona. Actualizá los datos.' };
    filas.forEach(function (f) { sh.getRange(f.fila, 6).setNumberFormat('@').setValue(limTexto_(enc.nombre, 60)); });
    function res() {
      return filas.map(function (f) { return { fila: f.fila, resp: limTexto_(enc.nombre, 60), enviada: limJson_(sh.getRange(f.fila, 7).getValue(), null), vis: fljVisPanel_(fljVis_(sh.getRange(f.fila, 9).getValue())) }; });
    }
    if (!a.enviar) return { ok: true, tareas: res() };
    var wa = mantWaEstado_();
    if (!wa.activo) return { error: 'apagado', msg: 'El envío por WhatsApp de Mantenimiento está apagado (falta la propiedad WHATSAPP_MANTENIMIENTO=1). La persona quedó como responsable.', tareas: res() };
    var todas = filas.every(function (f) { return !!limJson_(f.row[6], null); });
    if (todas && !a.forzar) return { error: 'ya', msg: 'Ya se envió.', tareas: res() };
    var para = wa.prueba ? waProp_('WHATSAPP_PRUEBA_A') : enc.tel;
    if (!para) return { error: 'prueba', msg: 'Falta la propiedad WHATSAPP_PRUEBA_A (tu número de prueba).', tareas: res() };
    var lista = filas.map(function (f) { return limTexto_(f.row[0], 80); }).join(', ');
    var tarea = limTexto_('Revisión cada ' + cada + (cada === 1 ? ' día' : ' días') + ' (' + filas.length + '): ' + lista, 700);
    var tok = '';   // el grupo comparte un solo token (el de la primera fila que ya lo tenga); si no hay, uno nuevo
    filas.forEach(function (f) { if (!tok && String(f.row[7] || '')) tok = String(f.row[7]); });
    if (!tok) tok = limToken_();
    var env = waEnviarPlantilla_(para, MANT_WA_PLANTILLA, 'es_AR', [enc.nombre.split(/\s+/)[0], tarea, 'Casa', 'Revisión periódica'], tok);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), tareas: res() };
    var reg = JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' });
    var vis0 = null; filas.forEach(function (f) { if (!vis0) vis0 = fljVis_(f.row[8]); });
    var regVis = JSON.stringify(vis0 || { e: 'Pendiente', n: enc.nombre, hist: [{ ts: limAhora_(), de: 'panel', acc: 'envió la solicitud' }] });
    filas.forEach(function (f) { sh.getRange(f.fila, 7).setNumberFormat('@').setValue(reg); sh.getRange(f.fila, 8, 1, 2).setNumberFormat('@').setValues([[tok, regVis]]); });
    return { ok: true, modo: wa.prueba ? 'prueba' : 'real', tareas: res() };
  });
}
function limpiezaAprobar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    r.o.estado = 'Aprobada'; r.o.aprobada = limAhora_(); limGuardar_(r.sh, r.o);
    var out = { ok: true }, rep = null;
    try { rep = limReporte_(r.o); r.o.carpeta = rep.url; limGuardar_(r.sh, r.o); out.reporte = { url: rep.url, donde: rep.donde }; }
    catch (e) { out.aviso = 'La limpieza quedó aprobada, pero no se pudo guardar el reporte en el Drive: ' + limTexto_(e && e.message, 140); }
    out.resumen = limResumen_(r.o);
    return out;
  });
}

/* ---------- Reporte de limpieza aprobada (PDF) en la carpeta del huésped que salió ---------- */
function limHuespedSalida_(salida) {
  var sh = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Estadias');
  if (!sh) return null;
  var v = sh.getDataRange().getValues(), H = v[0] || [], ix = function (n) { return H.indexOf(n); };
  var iC = ix('Código Airbnb'), iS = ix('Salida'), iH = ix('Huésped'), iE = ix('Estado reserva');
  if (iC < 0 || iS < 0) return null;
  for (var i = 1; i < v.length; i++) {
    if (limYmd_(v[i][iS]) !== salida) continue;
    if (iE >= 0 && /cancel/i.test(String(v[i][iE] || ''))) continue;
    return { cod: limTexto_(v[i][iC], 40), nombre: limTexto_(iH >= 0 ? v[i][iH] : '', 80) };
  }
  return null;
}
function limNombreCarpeta_(s) { return limTexto_(String(s).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' '), 90); }
function limSubcarpeta_(padre, nombre) { var it = padre.getFoldersByName(nombre); return it.hasNext() ? it.next() : padre.createFolder(nombre); }
function limPadreReservas_() {
  try { var p = DriveApp.getFolderById(CONTRATOS_ROOT).getParents(); if (p.hasNext()) return p.next(); } catch (e) { /* sin carpeta madre: se usa la raíz */ }
  return DriveApp.getRootFolder();
}
function limCarpetaReporte_(h) {
  var padre = limPadreReservas_();
  if (h && h.cod) {
    if (/^CBC-/i.test(h.cod)) {
      var c = null; try { c = carpetaDe_(h.cod); } catch (e) { c = null; }
      if (c) return { carpeta: c, donde: 'Reserva Directa' };
    } else {
      var air = limSubcarpeta_(padre, 'Reserva Airbnb');
      return { carpeta: limSubcarpeta_(air, limNombreCarpeta_(h.cod + (h.nombre ? ' - ' + h.nombre : ''))), donde: 'Reserva Airbnb' };
    }
  }
  return { carpeta: limSubcarpeta_(padre, 'Limpieza temporal'), donde: 'Limpieza temporal' };
}
function limEsc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/** Formato único de fecha (21/12/2026): «05 Dic 2026» (día de 2 dígitos, mes abreviado, sin día de la semana) para WhatsApp, emails y PDF. Definida una sola vez. */
var LIM_MES_ABR_ = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function limFechaLarga_(ymd) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m && +m[2] >= 1 && +m[2] <= 12 ? m[3] + ' ' + LIM_MES_ABR_[+m[2] - 1] + ' ' + m[1] : String(ymd || ''); }
function limReporteHtml_(o, h) {
  var cam = limCamas_(o.hu), hechas = {}, inc = limIncidencias_().filter(function (x) { return x.limpieza === o.codigo; });
  o.hechas.forEach(function (id) { hechas[id] = 1; });
  var faltan = o.tareas.filter(function (t) { return !hechas[t.id]; });
  var f = function (a, b) { return '<tr><td class="k">' + limEsc_(a) + '</td><td>' + limEsc_(b) + '</td></tr>'; };
  var x = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:12px;color:#222}h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}table{border-collapse:collapse;width:100%}td{padding:3px 6px;vertical-align:top}td.k{width:34%;color:#555}li{margin:2px 0}.m{color:#666}</style></head><body>';
  x += '<h1>Reporte de limpieza</h1><div class="m">Casa Bela Cembalo - Atlántida · ' + limEsc_(o.codigo) + '</div>';
  x += '<h2>Datos</h2><table>' + (limEsManual_(o) ? f('Tipo', 'Limpieza no programada' + (limMotivo_(o) ? ': ' + limMotivo_(o) : '')) + f('Fecha', limFechaLarga_(o.salida)) : f('Salida', limFechaLarga_(o.salida)) + f('Huésped que salió', h && h.cod ? (h.nombre ? h.nombre + ' · ' : '') + h.cod : 'Sin huésped registrado'))
    + f('Responsable', o.responsable || 'Sin asignar') + f('Próximo ingreso', o.entra ? limFechaLarga_(o.entra) + ' a las 16:00' + (o.hu ? ' · ' + o.hu + ' huésped' + (o.hu === 1 ? '' : 'es') : '') : 'Sin ingreso próximo registrado')
    + f('Huéspedes a atender', cam.texto) + f('Cómo encontró la casa', limLlegada_(o) || 'No registrado') + f('Estado', o.estado) + f('Lista para inspección', o.lista || '-') + f('Aprobada', o.aprobada || '-')
    + f('Tareas hechas', o.hechas.length + ' de ' + o.tareas.length + ' (' + o.avance + ' %)') + f('Fotos', String(o.fotos.length)) + '</table>';
  if (faltan.length) { x += '<h2>Tareas sin tildar (' + faltan.length + ')</h2><ul>' + faltan.map(function (t) { return '<li>' + limEsc_(t.a) + ': ' + limEsc_(t.t) + '</li>'; }).join('') + '</ul>'; }
  var notasR = o.notas.filter(function (n) { return n.de !== 'Llegada' && n.de !== 'Editada'; });
  if (notasR.length) { x += '<h2>Notas</h2><ul>' + notasR.map(function (n) { return '<li>' + limEsc_(n.ts) + ' · ' + limEsc_(n.de) + ': ' + limEsc_(n.txt) + '</li>'; }).join('') + '</ul>'; }
  x += '<h2>Problemas reportados (' + inc.length + ')</h2>' + (inc.length ? '<ul>' + inc.map(function (i) { return '<li>' + limEsc_(i.prio) + ' · ' + limEsc_(i.area || 'General') + ': ' + limEsc_(i.txt) + ' (' + limEsc_(i.estado) + ')' + (Array.isArray(i.fotos) ? i.fotos.filter(function (q) { return /^https:\/\/(drive|docs)\.google\.com\/[^\s]/.test(q.url || ''); }).map(function (q, k) { return ' · <a href="' + limEsc_(q.url) + '">Foto ' + (k + 1) + '</a>'; }).join('') : '') + '</li>'; }).join('') + '</ul>' : '<div class="m">Ninguno.</div>');
  var fo = o.fotos.filter(function (q) { return /^https:\/\/(drive|docs)\.google\.com\/[^\s]/.test(q.url || ''); });
  x += '<h2>Fotos (' + fo.length + ')</h2>' + (fo.length ? '<ul>' + fo.map(function (q, i) { return '<li>' + limEsc_(q.area) + ' · ' + limEsc_(q.ts) + ' · <a href="' + limEsc_(q.url) + '">Foto ' + (i + 1) + '</a></li>'; }).join('') + '</ul>' : '<div class="m">Sin fotos.</div>');
  return x + '</body></html>';
}
function limReporte_(o) {
  var h = limEsManual_(o) ? null : limHuespedSalida_(o.salida), d = limCarpetaReporte_(h), nombre = 'Reporte limpieza salida ' + limFechaLarga_(o.salida) + '.pdf';
  var pdf = Utilities.newBlob(limReporteHtml_(o, h), 'text/html', 'reporte.html').getAs('application/pdf').setName(nombre);
  var it = d.carpeta.getFilesByName(nombre); while (it.hasNext()) it.next().setTrashed(true);
  var file = d.carpeta.createFile(pdf);
  return { url: file.getUrl(), donde: d.donde };
}
function limpiezaDevolver(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    r.o.estado = 'En limpieza'; r.o.aprobada = ''; r.o.lista = '';
    var nota = limTexto_(a.nota, 300); if (nota) r.o.notas.push({ ts: limAhora_(), de: 'Propietario', txt: nota });
    limGuardar_(r.sh, r.o);
    return { ok: true, resumen: limResumen_(r.o) };
  });
}
function limpiezaLink(a) {
  var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
  if (a.renovar) { r.o.token = limToken_(); limGuardar_(r.sh, r.o); }
  return { ok: true, link: LIM_LINK + r.o.token };
}
function limpiezaIncidencia(a) {
  return limLock_(function () {
    var sh = limHoja_('Incidencias');
    if (a.accion === 'estado') {
      var fila = parseInt(a.fila, 10); if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf' };
      var est = ['Abierta', 'En seguimiento', 'Resuelta'].indexOf(a.estado) >= 0 ? a.estado : 'Abierta';
      sh.getRange(fila, 7).setValue(est);
      if (a.costo != null) sh.getRange(fila, 8).setNumberFormat('@').setValue(limTexto_(a.costo, 20));
      if (a.nota != null) sh.getRange(fila, 11).setValue(limTexto_(a.nota, 300));
      sh.getRange(fila, 10).setNumberFormat('@').setValue(est === 'Resuelta' ? limHoy_() : '');
      return { ok: true };
    }
    var prio = ['Urgente', 'Media', 'Baja'].indexOf(a.prio) >= 0 ? a.prio : 'Media';
    var id = 'INC-' + Utilities.formatDate(new Date(), limTz_(), 'yyMMddHHmmss');
    sh.getRange(sh.getLastRow() + 1, 1, 1, 11).setNumberFormat('@').setValues([[id, limHoy_(), limTexto_(a.limpieza, 20), limTexto_(a.area, 60), limTexto_(a.txt, 500), prio, 'Abierta', '', '[]', '', '']]);
    return { ok: true, id: id };
  });
}
/** Borra un problema o incidencia de la lista (fila + código para no borrar otro si la lista se movió). */
function limpiezaIncidenciaBorrar(a) {
  return limLock_(function () {
    var sh = limHoja_('Incidencias'), fila = parseInt(a.fila, 10) || 0;
    if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
    if (String(sh.getRange(fila, 1).getValue()) !== String(a.id || '')) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.deleteRow(fila);
    return { ok: true };
  });
}
function limpiezaConsumible(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf' };
    var pct = Math.max(0, Math.min(100, Math.round(limAbs_(a.pct, 0))));
    sh.getRange(fila, 2).setValue(pct);
    if (a.repuesto) sh.getRange(fila, 4).setNumberFormat('@').setValue(limHoy_());
    return { ok: true };
  });
}
/** Consumibles: agrega un consumible nuevo (nivel 100 %, unidad '%' o 'u', mínimo e inventario opcionales, sin repetir nombre). Devuelve la lista completa. */
function limConsAgregar(a) {
  return limLock_(function () {
    var nombre = limTexto_(a.nombre, 60), sh = limHoja_('Consumibles');
    if (!nombre) return { error: 'nf', msg: 'Escribí el nombre del consumible.' };
    var u = limConsU_(a.u), min = a.min === '' || a.min == null ? (u === 'u' ? 4 : 100) : Math.max(0, Math.min(100000, limAbs_(a.min, u === 'u' ? 4 : 100)));
    var inv = limConsInv_(a.inv), mx = limConsInv_(a.max);
    var n = sh.getLastRow(), existe = false;
    if (n >= 2) sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (r) { if (String(r[0]).trim().toLowerCase() === nombre.toLowerCase()) existe = true; });
    if (existe) return { error: 'nf', msg: 'Ese consumible ya está en la lista.' };
    sh.getRange(n + 1, 1, 1, 7).setNumberFormat('@').setValues([[nombre, 100, min, '', '', u, inv === null ? '' : inv]]);
    sh.getRange(n + 1, 2, 1, 2).setNumberFormat('0.##'); sh.getRange(n + 1, 2, 1, 2).setValues([[100, min]]);
    sh.getRange(n + 1, 7).setNumberFormat('0.##'); if (inv !== null) sh.getRange(n + 1, 7).setValue(inv);
    if (mx !== null) sh.getRange(n + 1, 8).setNumberFormat('0.##').setValue(mx);
    if (inv !== null && inv > 0) limConsMov_(nombre, 'Ajuste', inv, inv, u, 'Inventario inicial');
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Consumibles: quita un consumible (verifica que la fila siga siendo ese nombre). */
function limConsQuitar(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf', msg: 'No encontré ese consumible. Actualizá los datos.' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.deleteRow(fila);
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Consumibles: cambia el mínimo de inventario (aviso de compra) de un consumible. */
function limConsMinimo(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf', msg: 'No encontré ese consumible. Actualizá los datos.' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.getRange(fila, 3).setValue(Math.max(0, Math.min(100000, limAbs_(a.min, 25))));
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Consumibles: sube (dir -1) o baja (dir 1) un consumible en la lista. Intercambia las dos filas completas. */
function limConsMover(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10), dir = parseInt(a.dir, 10) < 0 ? -1 : 1, otra = fila + dir;
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf', msg: 'No encontré ese consumible. Actualizá los datos.' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    if (otra < 2 || otra > sh.getLastRow()) return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
    var r1 = sh.getRange(fila, 1, 1, 8), r2 = sh.getRange(otra, 1, 1, 8), v1 = r1.getValues(), v2 = r2.getValues();
    r1.setValues(v2); r2.setValues(v1);
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Consumibles: suma una compra al inventario. cant = unidades compradas (en consumibles que se cuentan en %, cada unidad vale 100 %). */
function limConsCompra(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf', msg: 'No encontré ese consumible. Actualizá los datos.' };
    var r = sh.getRange(fila, 1, 1, 7).getValues()[0];
    if (String(r[0]).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    var cant = limAbs_(a.cant, NaN);
    if (isNaN(cant) || cant <= 0 || cant > 100000) return { error: 'nf', msg: 'Escribí una cantidad mayor que 0.' };
    var u = limConsU_(r[5]), delta = u === 'u' ? cant : cant * 100, inv = Math.round(((limConsInv_(r[6]) || 0) + delta) * 100) / 100;
    sh.getRange(fila, 7).setNumberFormat('0.##').setValue(inv);
    var costo = Number(a.costo); costo = costo > 0 && costo <= 1000000 ? Math.round(costo * 100) / 100 : 0;
    limConsMov_(String(r[0]).trim(), 'Compra', delta, inv, u, (a.lista ? 'Compra de la lista: ' : 'Compra de ') + cant + (u === 'u' ? '' : ' (cada unidad = 100 %)'), costo);
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Consumibles: cambia la unidad ('%' o 'u'), el mínimo y/o el inventario de un consumible (los campos vacíos no se tocan). */
function limConsConfig(a) {
  return limLock_(function () {
    var sh = limHoja_('Consumibles'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf', msg: 'No encontré ese consumible. Actualizá los datos.' };
    var r = sh.getRange(fila, 1, 1, 8).getValues()[0];
    if (String(r[0]).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    var u = a.u === '' || a.u == null ? limConsU_(r[5]) : limConsU_(a.u);
    var uAntes = limConsU_(r[5]);
    sh.getRange(fila, 6).setNumberFormat('@').setValue(u);
    if (a.min !== '' && a.min != null) sh.getRange(fila, 3).setNumberFormat('0.##').setValue(Math.max(0, Math.min(100000, limAbs_(a.min, u === 'u' ? 4 : 100))));
    else if (u !== uAntes) sh.getRange(fila, 3).setNumberFormat('0.##').setValue(u === 'u' ? 4 : 100);   // al cambiar de unidad, el mínimo de inventario vuelve al predeterminado (100 % = 1 envase, o 4 unidades)
    if (a.max !== '' && a.max != null) {
      var mx = limConsInv_(a.max); if (mx === null) return { error: 'nf', msg: 'El máximo tiene que ser un número.' };
      sh.getRange(fila, 8).setNumberFormat('0.##').setValue(mx);
    } else if (u !== uAntes) sh.getRange(fila, 8).clearContent();   // al cambiar de unidad el máximo viejo ya no sirve
    if (a.inv !== '' && a.inv != null) {
      var inv = limConsInv_(a.inv); if (inv === null) return { error: 'nf', msg: 'El inventario tiene que ser un número.' };
      var antes = limConsInv_(r[6]);
      sh.getRange(fila, 7).setNumberFormat('0.##').setValue(inv);
      if (antes === null || Math.abs(inv - antes) > 0.0001) limConsMov_(String(r[0]).trim(), 'Ajuste', inv - (antes || 0), inv, u, 'Inventario corregido');
    }
    return { ok: true, consumibles: limConsumibles_(), movs: limConsMovs_() };
  });
}
/** Revisiones periódicas: agrega una tarea nueva a "Preventivo" (sin repetir nombre y frecuencia). Devuelve la lista completa. */
function mantPrevAgregar(a) {
  return limLock_(function () {
    var nombre = limTexto_(a.nombre, 80), cada = parseInt(a.cada, 10) || 0;
    if (!nombre) return { error: 'nf', msg: 'Escribí el nombre de la tarea.' };
    if (cada < 1 || cada > 730) return { error: 'nf', msg: 'Escribí cada cuántos días (entre 1 y 730).' };
    var sh = limHoja_('Preventivo'), n = sh.getLastRow();
    if (n > 1) {
      var v = sh.getRange(2, 1, n - 1, 2).getValues();
      for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim().toLowerCase() === nombre.toLowerCase() && limAbs_(v[i][1], 90) === cada) return { error: 'nf', msg: 'Esa tarea ya está en la lista cada ' + cada + ' días.' };
    }
    sh.getRange(n + 1, 1, 1, 5).setNumberFormat('@').setValues([[nombre, cada, '', '', 'Sin registrar']]);
    return { ok: true, preventivo: limPreventivo_() };
  });
}
/** Revisiones periódicas: quita una tarea de "Preventivo". Verifica el nombre por si la lista cambió de lugar. */
function mantPrevQuitar(a) {
  return limLock_(function () {
    var sh = limHoja_('Preventivo'), fila = parseInt(a.fila, 10) || 0;
    if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf', msg: 'No encontré esa tarea. Actualizá los datos.' };
    if (String(sh.getRange(fila, 1).getValue()).trim() !== String(a.nombre || '').trim()) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    sh.deleteRow(fila);
    return { ok: true, preventivo: limPreventivo_() };
  });
}
/** Tarea solo para UNA limpieza (no toca la plantilla). accion: agregar (area, t) | quitar (id). No se puede en limpiezas aprobadas. */
function limpiezaTareaExtra(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    var o = r.o;
    if (o.estado === 'Aprobada' || o.estado === 'Cancelada' || o.estado === 'Descartada') return { error: 'estado', msg: 'Esta limpieza ya está ' + (o.estado === 'Aprobada' ? 'aprobada' : 'cancelada') + ': no se pueden cambiar sus tareas.' };
    if (String(a.accion) === 'quitar') {
      var id = String(a.id || ''), antes = o.tareas.length;
      o.tareas = o.tareas.filter(function (t) { return !(t.id === id && t.x); });
      if (o.tareas.length === antes) return { error: 'nf', msg: 'No encontré esa tarea. Actualizá los datos.' };
      o.hechas = o.hechas.filter(function (k) { return k !== id; });
    } else {
      var t = limTexto_(a.t, 120), area = limTexto_(a.area, 40);
      if (!t) return { error: 'nf', msg: 'Escribí la tarea.' };
      if (!area) return { error: 'nf', msg: 'Elegí o escribí el área.' };
      var n = 0;
      o.tareas.forEach(function (x) { var m = /^X(\d+)$/.exec(x.id); if (m) n = Math.max(n, +m[1]); if (x.a.toLowerCase() === area.toLowerCase()) area = x.a; });
      o.tareas.push({ id: 'X' + (n + 1), a: area, t: t, x: 1 });
      if (o.estado === 'Lista para inspección') o.estado = 'En limpieza';
    }
    limGuardar_(r.sh, o);
    return { ok: true, detalle: limDetalleDe_(o) };
  });
}
/** Tareas de la limpiadora ("Limpieza plantilla"): lista completa, con las desactivadas. */
function limPlantillaTodas_() {
  var sh = limHoja_('Limpieza plantilla'), v = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    var id = String(v[i][0] || '').trim(); if (!id) continue;
    out.push({ fila: i + 1, id: id, area: String(v[i][1] || 'General'), orden: +v[i][2] || 0, t: String(v[i][3] || ''), activa: !/^no$/i.test(String(v[i][4] || '').trim()),
      g: String(v[i][5] || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(String) });
  }
  out.sort(function (a, b) { return a.orden - b.orden; });
  return out;
}
/** Limpiezas Pendientes, futuras y sin nada tildado: son las únicas a las que se puede aplicar un cambio de la plantilla. */
function limPendientesLibres_() {
  var d = limFilasLimpiezas_(), hoy = limHoy_(), out = [];
  d.filas.forEach(function (f) { var o = limObj_(f); if (o.estado === 'Pendiente' && !o.hechas.length && o.salida >= hoy) out.push(o); });
  return { sh: d.sh, lista: out };
}
function limPlantillaResp_(aplicadas) {
  var p = limPendientesLibres_();
  return { ok: true, plantilla: limPlantillaTodas_(), pend: p.lista.map(function (o) { return { codigo: o.codigo, salida: o.salida }; }), aplicadas: aplicadas || 0 };
}
function limPlantillaLista() { return limPlantillaResp_(0); }
function limAreaFija_(n) { return LIM_AREAS_FOTO.some(function (x) { return x.toLowerCase() === String(n).toLowerCase(); }); }
/** Áreas en orden (por la primera tarea de cada una) con sus tareas ordenadas. */
function limPlantillaAreas_(todas) {
  var ar = [], idx = {};
  todas.forEach(function (x) { var k = x.area.toLowerCase(); if (idx[k] == null) { idx[k] = ar.length; ar.push({ area: x.area, tareas: [] }); } ar[idx[k]].tareas.push(x); });
  return ar;
}
/** Guía: una línea por viñeta (máx. 12 líneas de 200 letras). */
function limGuiaTexto_(g) {
  return String(g == null ? '' : g).split(/\r?\n/).map(function (x) { return limTexto_(x, 200); }).filter(String).slice(0, 12).join('\n');
}
/** Orden para una tarea que va al final de un área (si el área no existe, queda como área nueva al final). */
function limPlantillaOrden_(todas, area) {
  var mx = 0, blk = 0;
  todas.forEach(function (x) {
    blk = Math.max(blk, Math.floor(x.orden / 100));
    if (x.area.toLowerCase() === area.toLowerCase()) mx = Math.max(mx, x.orden);
  });
  return mx ? mx + 1 : (blk + 1) * 100 + 1;
}
function limPlantillaArea_(todas, area) {
  for (var i = 0; i < todas.length; i++) if (todas[i].area.toLowerCase() === area.toLowerCase()) return todas[i].area;
  return area;
}
/** Después de guardar: si el dueño lo pidió, rehace la lista de las limpiezas Pendientes sin tildes (conserva las tareas «solo esta vez»). */
function limPlantillaFin_(a) {
  var n = 0;
  if (a.aplicar) {
    var p = limPendientesLibres_(), pl = limPlantillaActiva_();
    p.lista.forEach(function (o) {
      o.tareas = limTareasDe_(pl).concat(o.tareas.filter(function (t) { return t.x; }));
      limGuardar_(p.sh, o); n++;
    });
  }
  return limPlantillaResp_(n);
}
/** Renombrar un área o moverla de lugar (las áreas de fotos, Llegada y Cierre, quedan fijas). */
function limPlantillaAreaAccion_(sh, todas, a) {
  var ar = limPlantillaAreas_(todas), nom = limTexto_(a.area, 40), i = -1;
  ar.forEach(function (x, k) { if (x.area.toLowerCase() === nom.toLowerCase()) i = k; });
  if (i < 0) return { error: 'nf', msg: 'No encontré esa área. Actualizá los datos.' };
  if (limAreaFija_(ar[i].area)) return { error: 'nf', msg: 'El área «' + ar[i].area + '» es fija (pide fotos): no se cambia.' };
  if (String(a.accion) === 'areaRenombrar') {
    var nuevo = limTexto_(a.nuevo, 40);
    if (!nuevo) return { error: 'nf', msg: 'Escribí el nombre nuevo del área.' };
    if (ar.some(function (x, k) { return k !== i && x.area.toLowerCase() === nuevo.toLowerCase(); }) || limAreaFija_(nuevo)) return { error: 'nf', msg: 'Ya hay un área con ese nombre.' };
    var rng = sh.getRange(2, 2, sh.getLastRow() - 1, 1), v = rng.getValues();
    ar[i].tareas.forEach(function (x) { v[x.fila - 2][0] = nuevo; });
    rng.setNumberFormat('@').setValues(v);
  } else {
    var dir = +a.dir < 0 ? -1 : 1, j = i + dir;
    if (j < 0 || j >= ar.length) return limPlantillaFin_(a);
    if (limAreaFija_(ar[j].area)) return { error: 'nf', msg: 'No se puede pasar por encima del área «' + ar[j].area + '».' };
    var t = ar[i]; ar[i] = ar[j]; ar[j] = t;
    var rg = sh.getRange(2, 3, sh.getLastRow() - 1, 1), w = rg.getValues();
    ar.forEach(function (x, k) { x.tareas.forEach(function (y, m) { w[y.fila - 2][0] = (k + 1) * 100 + m + 1; }); });
    rg.setNumberFormat('@').setValues(w);
  }
  return limPlantillaFin_(a);
}
/** Editor de tareas de la limpiadora. accion: agregar | editar | quitar | mover. Vale para las limpiezas nuevas (las ya creadas guardan su copia). */
function limPlantillaGuardar(a) {
  return limLock_(function () {
    var sh = limHoja_('Limpieza plantilla'), todas = limPlantillaTodas_(), accion = String(a.accion || '');
    var x = null;
    if (accion !== 'agregar' && accion !== 'areaRenombrar' && accion !== 'areaMover') {
      todas.forEach(function (y) { if (y.id === String(a.id || '').trim()) x = y; });
      if (!x) return { error: 'nf', msg: 'No encontré esa tarea. Actualizá los datos.' };
    }
    var activas = todas.filter(function (y) { return y.activa; }).length;
    if (accion === 'agregar' || accion === 'editar') {
      var t = limTexto_(a.t, 120), area = limTexto_(a.area, 40);
      if (!t) return { error: 'nf', msg: 'Escribí la tarea.' };
      if (!area) return { error: 'nf', msg: 'Elegí o escribí el área.' };
      var guia = limGuiaTexto_(a.g), act = a.activa === false || a.activa === 'No' ? false : true;
      area = limPlantillaArea_(todas, area);
      if (accion === 'agregar') {
        var n = 0; todas.forEach(function (y) { var m = /^L(\d+)$/.exec(y.id); if (m) n = Math.max(n, +m[1]); });
        sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setNumberFormat('@').setValues([['L' + ('0' + (n + 1)).slice(-2), area, limPlantillaOrden_(todas, area), t, 'Sí', guia]]);
      } else {
        if (!act && x.activa && activas <= 1) return { error: 'nf', msg: 'Tiene que quedar al menos una tarea activa.' };
        var ord = area.toLowerCase() === x.area.toLowerCase() ? x.orden : limPlantillaOrden_(todas, area);
        sh.getRange(x.fila, 2, 1, 5).setNumberFormat('@').setValues([[area, ord, t, act ? 'Sí' : 'No', guia]]);
      }
    } else if (accion === 'quitar') {
      if (x.activa && activas <= 1) return { error: 'nf', msg: 'Tiene que quedar al menos una tarea activa.' };
      sh.deleteRow(x.fila);
    } else if (accion === 'mover') {
      var dir = +a.dir < 0 ? -1 : 1, mis = todas.filter(function (y) { return y.area.toLowerCase() === x.area.toLowerCase(); }), k = mis.indexOf(x), o = mis[k + dir];
      if (o) { sh.getRange(x.fila, 3).setNumberFormat('@').setValue(o.orden); sh.getRange(o.fila, 3).setNumberFormat('@').setValue(x.orden); }
    } else if (accion === 'areaRenombrar' || accion === 'areaMover') {
      return limPlantillaAreaAccion_(sh, todas, a);
    } else return { error: 'nf', msg: 'Acción no válida.' };
    return limPlantillaFin_(a);
  });
}
function limpiezaPreventivoHecho(a) {
  return limLock_(function () {
    var sh = limHoja_('Preventivo'), fila = parseInt(a.fila, 10);
    if (!(fila >= 2 && fila <= sh.getLastRow())) return { error: 'nf' };
    var f = limYmd_(a.fecha) || limHoy_(), cada = limAbs_(sh.getRange(fila, 2).getValue(), 90);
    sh.getRange(fila, 3, 1, 3).setNumberFormat('@').setValues([[f, limSumaDias_(f, cada), 'Hecho el ' + f]]);
    return { ok: true };
  });
}

// ---------------- link publico de la persona de limpieza ----------------
function limFallo_() {
  var c = CacheService.getScriptCache(), n = parseInt(c.get('lim_fallos') || '0', 10) + 1;
  c.put('lim_fallos', String(n), 600); return n;
}
function limEspera_() { return parseInt(CacheService.getScriptCache().get('lim_fallos') || '0', 10) >= 30; }
function limTokenValido_(t) {
  if (limEspera_()) return { error: 'espera' };
  var r = limBuscarToken_(t);
  if (!r) { limFallo_(); return { error: 'nf' }; }
  var o = r.o, tope = limSumaDias_(o.entra && o.entra > o.salida ? o.entra : o.salida, 2);
  if (o.estado === 'Cancelada' || o.estado === 'Descartada') return { error: 'cancelada' };
  if (limHoy_() > tope) return { error: 'vencido' };
  return { r: r };
}
/** Consumibles para la persona de limpieza: solo nombre y porcentaje actual (sin mínimo ni fechas). */
function limConsPublico_() {
  try { return limConsumibles_().map(function (c) { return { n: c.nombre, p: c.pct, u: c.u }; }); } catch (e) { return []; }
}
function limPublicoVista_(o) {
  var areas = [], idx = {}, hechas = {}, fotos = {}, cam = limCamas_(o.hu);
  o.hechas.forEach(function (k) { hechas[k] = 1; });
  o.fotos.forEach(function (f) { fotos[f.area] = (fotos[f.area] || 0) + 1; });
  o.tareas.forEach(function (t) { if (idx[t.a] == null) { idx[t.a] = areas.length; areas.push({ area: t.a, fotos: 0, tareas: [] }); } var q = { id: t.id, t: t.t, ok: !!hechas[t.id] }; if (t.g && t.g.length) q.g = t.g; areas[idx[t.a]].tareas.push(q); });
  var conGuia = o.tareas.some(function (t) { return t.g && t.g.length; });
  areas.forEach(function (a) { a.fotos = fotos[a.area] || 0; a.foto = !conGuia || LIM_AREAS_FOTO.indexOf(a.area) >= 0; });
  return { ok: true, codigo: o.codigo, salida: o.salida, entra: o.entra, huespedes: o.hu, mismoDia: !!o.entra && o.entra === o.salida, camas: cam.corto, dorm: cam.dorm,
    consumibles: limConsPublico_(), estado: o.estado, manual: limEsManual_(o), motivo: limMotivo_(o), llegada: limLlegada_(o), avance: o.avance, total: o.tareas.length, hechas: o.hechas.length, areas: areas, bloqueada: o.estado === 'Aprobada', notas: o.notas.filter(function (n) { return n.de === 'Propietario'; }).slice(-3) };
}
/** GET ?tipo=limpieza&t=TOKEN -> estado del checklist (sin datos del huésped). */
function limpiezaPublico_(t) {
  var v = limTokenValido_(t); if (v.error) return v;
  return limPublicoVista_(v.r.o);
}
/** Agrega la URL de una foto a la columna Fotos de un problema de esta limpieza (maximo 5 por problema). */
function limFotoIncidencia_(codigo, id, url) {
  var sh = limHoja_('Incidencias'), n = sh.getLastRow(); if (n < 2) return false;
  var v = sh.getRange(2, 1, n - 1, 9).getValues();
  for (var i = 0; i < v.length; i++) {
    if (String(v[i][0]) !== id || String(v[i][2]) !== codigo) continue;
    var fotos = limJson_(v[i][8], []); if (!Array.isArray(fotos)) fotos = [];
    if (fotos.length >= 5) return false;
    fotos.push({ url: url, ts: limAhora_() });
    sh.getRange(i + 2, 9).setNumberFormat('@').setValue(JSON.stringify(fotos));
    return true;
  }
  return false;
}
/** POST JSON (texto) {tipo:'limpieza_marcar'|'limpieza_listo'|'limpieza_problema'|'limpieza_foto'|'limpieza_consumibles', t, ...} */
function limpiezaPublicoPost_(b) {
  var v = limTokenValido_(b.t); if (v.error) return v;
  return limLock_(function () {
    var r = limBuscarToken_(b.t); if (!r) return { error: 'nf' };
    var o = r.o;
    if (o.estado === 'Aprobada') return { error: 'aprobada' };
    var tipo = String(b.tipo || '');
    if (tipo === 'limpieza_marcar') {
      var ids = (b.ids || []).slice(0, 200); limMarcar_(o, ids, !!b.v); limGuardar_(r.sh, o); return limPublicoVista_(o);
    }
    if (tipo === 'limpieza_llegada') {
      var ll = String(b.v || '');
      if (LIM_LLEGADA_.indexOf(ll) < 0) return { error: 'llegada' };
      o.notas = o.notas.filter(function (x) { return x.de !== 'Llegada'; }); o.notas.push({ ts: limAhora_(), de: 'Llegada', txt: ll });
      if (o.estado === 'Pendiente') o.estado = 'En limpieza';
      limGuardar_(r.sh, o); return limPublicoVista_(o);
    }
    if (tipo === 'limpieza_listo') {
      if (!limLlegada_(o)) return { error: 'llegada' };
      o.estado = 'Lista para inspección'; o.lista = limAhora_(); limGuardar_(r.sh, o);
      limEmailDueno_('Limpieza lista para aprobar: salida del ' + limFechaLarga_(o.salida), 'La persona de limpieza marcó como lista la salida del ' + limFechaLarga_(o.salida) + ' (' + o.avance + ' % de las tareas). Abrí el panel > Limpieza para revisarla y aprobarla.');
      return limPublicoVista_(o);
    }
    if (tipo === 'limpieza_consumibles') {
      var sh2 = limHoja_('Consumibles'), n2 = sh2.getLastRow(), mapa = {};
      if (n2 >= 2) sh2.getRange(2, 1, n2 - 1, 1).getValues().forEach(function (x, i) { mapa[String(x[0]).trim()] = i + 2; });
      (Array.isArray(b.v) ? b.v : []).slice(0, 60).forEach(function (c) {
        var fila = mapa[String(c && c.n || '').trim()], p = Math.round(Number(c && c.p));
        if (!fila || !(p >= 0 && p <= 100)) return;
        var rw = sh2.getRange(fila, 1, 1, 7).getValues()[0], u = limConsU_(rw[5]), e = Math.round(Number(c.e));
        if (!(e >= 0 && e <= 100)) e = Math.round(limAbs_(rw[1], p));
        sh2.getRange(fila, 2).setValue(p);                       // nivel en la casa = lo que dejó
        if (p > e) {                                             // repuso: se descuenta del inventario
          var delta = Math.round((u === 'u' ? (p - e) / 25 : (p - e)) * 100) / 100, inv0 = limConsInv_(rw[6]), inv = inv0 === null ? null : Math.max(0, Math.round((inv0 - delta) * 100) / 100);
          sh2.getRange(fila, 4).setNumberFormat('@').setValue(limHoy_());
          if (inv !== null) sh2.getRange(fila, 7).setNumberFormat('0.##').setValue(inv);
          limConsMov_(String(rw[0]).trim(), 'Limpieza', -delta, inv, u, 'Encontró ' + e + ' %, dejó ' + p + ' % (salida del ' + o.salida + ')');
        }
      });
      return limPublicoVista_(o);
    }
    if (tipo === 'limpieza_problema') {
      var txt = limTexto_(b.txt, 500); if (!txt) return { error: 'vacio' };
      var urg = b.prio === 'Urgente', sh = limHoja_('Incidencias'), id = 'INC-' + Utilities.formatDate(new Date(), limTz_(), 'yyMMddHHmmss');
      sh.getRange(sh.getLastRow() + 1, 1, 1, 11).setNumberFormat('@').setValues([[id, limHoy_(), o.codigo, limTexto_(b.area, 60), txt, urg ? 'Urgente' : 'Media', 'Abierta', '', '[]', '', '']]);
      if (urg) limEmailDueno_('Problema URGENTE en la casa', 'Área: ' + limTexto_(b.area, 60) + '\n' + txt + '\n\nSalida del ' + limFechaLarga_(o.salida) + '. Abrí el panel > Mantenimiento.');
      return { ok: true, id: id };
    }
    if (tipo === 'limpieza_foto') {
      var mime = String(b.mime || ''), b64 = String(b.b64 || '');
      if (!/^image\/(jpeg|png|webp)$/.test(mime) || !b64 || b64.length > 6000000) return { error: 'foto' };
      if (o.fotos.length >= 120) return { error: 'limite' };
      var carp = limCarpetaLimpieza_(o), area = limTexto_(b.area, 60) || 'General';
      var blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, area.replace(/[^\w\- ]+/g, '') + ' ' + limAhora_().replace(/[: ]/g, '-') + (mime === 'image/png' ? '.png' : '.jpg'));
      var file = carp.createFile(blob);
      o.fotos.push({ area: area, url: file.getUrl(), ts: limAhora_() });
      limGuardar_(r.sh, o);
      var incOk = false, incId = limTexto_(b.inc, 30);
      if (incId) { try { incOk = limFotoIncidencia_(o.codigo, incId, file.getUrl()); } catch (e) { incOk = false; } }
      return { ok: true, fotos: o.fotos.filter(function (f) { return f.area === area; }).length, inc: incOk };
    }
    return { error: 'tipo' };
  });
}
function limCarpetaLimpieza_(o) {
  var raiz = prop_('LIM_CARPETA'), carp;
  try { carp = raiz ? DriveApp.getFolderById(raiz) : null; } catch (e) { carp = null; }
  if (!carp) { carp = DriveApp.createFolder('Limpiezas CBC'); PropertiesService.getScriptProperties().setProperty('LIM_CARPETA', carp.getId()); }
  var nombre = o.codigo + ' (salida ' + o.salida + ')', it = carp.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : carp.createFolder(nombre);
}

// ---------------- disparador (cada hora) ----------------
/** Crea las limpiezas de las proximas salidas y avisa por email si un ingreso del dia no tiene la casa lista. */
function limpiezaRevisar() { return vigiaCorrer_('limpieza', limpiezaRevisarCore_); }
function limpiezaRevisarCore_() {
  limLock_(function () { limSincronizar_(); });
  try { limLock_(function () { fljRecordatorios_(); }); } catch (e) { Logger.log('fljRecordatorios_: ' + (e && e.message)); }
  var d = limFilasLimpiezas_(), hoy = limHoy_(), hora = parseInt(Utilities.formatDate(new Date(), limTz_(), 'H'), 10), p = PropertiesService.getScriptProperties();
  d.filas.forEach(function (f) {
    var o = limObj_(f);
    if (o.estado === 'Cancelada' || o.estado === 'Descartada' || o.estado === 'Aprobada' || o.estado === 'Lista para inspección') return;
    var clave = 'LIM_AL_' + o.codigo;
    if (o.entra === hoy && hora >= 13 && !p.getProperty(clave)) {
      p.setProperty(clave, '1');
      limEmailDueno_('ATENCIÓN: hoy entra un huésped y la limpieza no está lista', 'Hoy hay ingreso a las 16:00 y la limpieza de la salida del ' + limFechaLarga_(o.salida) + ' está en estado "' + o.estado + '" (' + o.avance + ' %). Abrí el panel > Limpieza.');
    }
  });
}
function instalarDisparadorLimpieza() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'limpiezaRevisar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('limpiezaRevisar').timeBased().everyHours(1).create();
  Logger.log('Disparador limpiezaRevisar instalado (cada hora).');
}
// ---------------- resumen semanal por email al dueño ----------------
/** Arma el texto del resumen: consumibles para comprar y tareas de mantenimiento vencidas o que vencen en 7 días. Devuelve '' si no hay nada. */
/** Unidades a comprar: máximo − inventario (sin máximo, el doble del mínimo); en % cada 100 % = 1 unidad. Mínimo 1. */
function limConsComprar_(c) {
  var mx = c.max === null || c.max === undefined ? c.min * 2 : c.max, falta = Math.max(0, mx - (c.inv || 0)), q = c.u === 'u' ? falta : falta / 100;
  return Math.max(1, Math.ceil(Math.round(q * 1000) / 1000));
}
/** Rangos [desde, hasta) ocupados o bloqueados: estadías, bloqueos directos y de Airbnb, cierres y ajustes manuales del calendario. */
function limOcupados_() {
  var ss = SpreadsheetApp.openById(CLIENTES_SHEET), r = [], minimas = {};
  limEstadias_().forEach(function (s) { r.push([s.ci, s.co]); });
  ['Bloqueos directos', 'Bloqueos Airbnb'].forEach(function (n) {
    var sh = ss.getSheetByName(n); if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().forEach(function (f) { var a = limYmd_(f[0]), b = limYmd_(f[1]); if (a && b && b > a) r.push([a, b]); });
  });
  r.push(['2027-01-19', '2027-01-21']);
  var aj = ss.getSheetByName('Ajustes calendario'), abrir = [];
  if (aj && aj.getLastRow() > 1) aj.getRange(2, 1, aj.getLastRow() - 1, 4).getValues().forEach(function (f) {
    var t = String(f[0] || '').trim().toLowerCase(), a = limYmd_(f[1]), b = limYmd_(f[2]), n = Number(f[3]);
    if (!a || !b || b <= a) return;
    if (t === 'bloqueo') r.push([a, b]); else if (t === 'desbloqueo') abrir.push([a, b]);
    else if (t === 'minima' && n > 0) for (var d = a; d < b; d = limSumaDias_(d, 1)) minimas[d] = n;
  });
  return { r: r, abrir: abrir, minimas: minimas };
}
/** Estadía mínima de una noche (misma regla del calendario del panel). */
function limMinima_(k, g, minimas) {
  if (minimas[k]) return minimas[k];
  var m = k.slice(5, 7);
  if (m === '01' || m === '02' || m === '03') return g >= 6 ? 5 : g === 5 ? 4 : 2;
  if (m === '11' || m === '12') return 2;
  if (m >= '04' && m <= '10') return 3;
  return 1;
}
/** Huecos libres y reservables (al menos la estadía mínima) en los próximos «dias» días. [{desde, hasta, noches}] */
function limHuecos_(dias) {
  var o = limOcupados_(), hoy = limHoy_(), ext = limSumaDias_(hoy, dias + 14), run = [], out = [];
  var ocupada = function (k) {
    if (o.abrir.some(function (x) { return k >= x[0] && k < x[1]; })) return false;
    return o.r.some(function (x) { return k >= x[0] && k < x[1]; });
  };
  var cerrar = function () {
    if (run.length >= 2 && run.length >= limMinima_(run[0], 1, o.minimas)) {
      var util = run.filter(function (k) { return k < limSumaDias_(hoy, dias); });
      if (util.length >= 2) out.push({ desde: util[0], hasta: limSumaDias_(util[util.length - 1], 1), noches: util.length });
    }
    run = [];
  };
  for (var k = hoy; k < ext; k = limSumaDias_(k, 1)) { if (ocupada(k)) cerrar(); else run.push(k); }
  cerrar();
  return out;
}
function resumenSemanalArmar_() {
  var cons = limConsumibles_().filter(function (c) { return c.comprar; });
  var prev = limPreventivo_().filter(function (p) { return p.dias !== null && p.dias <= 7; }).sort(function (a, b) { return a.dias - b.dias; });
  var t = [];
  if (cons.length) {
    t.push('Consumibles para comprar (' + cons.length + '):');
    cons.forEach(function (c) {
      var q = limConsComprar_(c);
      t.push(c.nombre + ': ' + (c.estado === 'Sin inventario' ? 'sin inventario' : 'inventario ' + c.inv + (c.u === 'u' ? ' U' : ' %')) + ' · comprar ' + q + (q === 1 ? ' unidad' : ' unidades'));
    });
    t.push('');
  }
  if (prev.length) {
    t.push('Mantenimiento por vencer o vencido (' + prev.length + '):');
    prev.forEach(function (p) {
      t.push(p.nombre + ': ' + (p.dias < 0 ? 'vencida hace ' + (-p.dias) + (p.dias === -1 ? ' día' : ' días') : p.dias === 0 ? 'vence hoy' : 'vence en ' + p.dias + (p.dias === 1 ? ' día' : ' días')));
    });
    t.push('');
  }
  var hz = []; try { hz = limHuecos_(21); } catch (e) { Logger.log('limHuecos_: ' + (e && e.message)); }
  if (hz.length) {
    t.push('Fechas libres en los próximos 21 días (' + hz.length + '):');
    hz.forEach(function (x) { t.push(limFechaCorta_(x.desde) + ' → ' + limFechaCorta_(x.hasta) + ' · ' + x.noches + ' noches'); });
    t.push('');
  }
  if (t.length) t.push('Abrí el panel para ver el detalle.');
  return t.join('\n');
}
/** Datos del resumen en forma de tablas: consumibles para comprar y mantenimiento vencido o por vencer (7 días). */
function resumenSemanalDatos_() {
  var f = function (v, u) { return v === null || v === undefined ? '—' : v + (u === 'u' ? ' U' : ' %'); };
  var cons = limConsumibles_().filter(function (c) { return c.comprar; }).map(function (c) {
    var q = limConsComprar_(c);
    return [c.nombre, f(c.inv, c.u), f(c.min, c.u), f(c.max, c.u), q + (q === 1 ? ' unidad' : ' unidades')];
  });
  var prev = limPreventivo_().filter(function (p) { return p.dias !== null && p.dias <= 7; }).sort(function (a, b) { return a.dias - b.dias; }).map(function (p) {
    var v = p.vence ? limFechaLarga_(p.vence) : '—';
    return [p.nombre, p.dias < 0 ? 'vencida hace ' + (-p.dias) + (p.dias === -1 ? ' día' : ' días') : p.dias === 0 ? 'vence hoy' : 'vence en ' + p.dias + (p.dias === 1 ? ' día' : ' días'), v];
  });
  var huecos = []; try { huecos = limHuecos_(21).map(function (x) { return [limFechaCorta_(x.desde), limFechaCorta_(x.hasta), x.noches + ' noches']; }); } catch (e) { }
  return { cons: cons, prev: prev, huecos: huecos };
}
function limFechaCorta_(y) { return limFechaLarga_(y); }
/** HTML de una tabla estilo planilla (encabezado sombreado, líneas, letra grande). La última columna de consumibles va en negrita. */
function limPdfTabla_(titulo, cols, filas, negritaUltima) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var h = '<h2 style="font-size:20px;margin:26px 0 8px;color:#333">' + esc(titulo) + '</h2><table border="1" cellpadding="9" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:16px;border:1px solid #888"><tr>';
  cols.forEach(function (c) { h += '<th align="left" bgcolor="#efe7d6" style="font-size:15px;border:1px solid #888">' + esc(c) + '</th>'; });
  h += '</tr>';
  filas.forEach(function (r) {
    h += '<tr>';
    r.forEach(function (c, i) { h += '<td style="border:1px solid #888">' + (negritaUltima && i === r.length - 1 ? '<b>' + esc(c) + '</b>' : esc(c)) + '</td>'; });
    h += '</tr>';
  });
  return h + '</table>';
}
function limPdfDoc_(subtitulo, cuerpo, nombre) {
  var f = limHoy_().split('-'), fecha = f[2] + '/' + f[1] + '/' + f[0];
  var html = '<html><body style="font-family:Arial,sans-serif;color:#222;font-size:16px"><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:34px;color:#a8875b;margin:0">Bela Cembalo Group</h1>' +
    '<p style="font-size:17px;margin:4px 0 6px;color:#555">' + subtitulo + ' · ' + fecha + '</p>' + cuerpo + '</body></html>';
  return Utilities.newBlob(html, 'text/html', 'doc.html').getAs('application/pdf').setName(nombre + '-' + limHoy_() + '.pdf');
}
/** PDF del resumen semanal: tablas estilo planilla (mismo diseño que el botón «Imprimir / PDF» del panel). */
function resumenSemanalPdf_() {
  var d = resumenSemanalDatos_(), c = '';
  if (d.cons.length) c += limPdfTabla_('Consumibles para comprar (' + d.cons.length + ')', ['Consumible', 'Inventario', 'Mínimo', 'Máximo', 'Comprar'], d.cons, true);
  if (d.prev.length) c += limPdfTabla_('Mantenimiento por vencer o vencido (' + d.prev.length + ')', ['Tarea', 'Estado', 'Vence'], d.prev, false);
  if (d.huecos.length) c += limPdfTabla_('Fechas libres en los próximos 21 días (' + d.huecos.length + ')', ['Desde', 'Hasta', 'Noches'], d.huecos, false);
  if (!c) c = '<p style="font-size:18px;margin-top:24px">Todo en orden: no hay consumibles para comprar ni tareas de mantenimiento por vencer.</p>';
  return limPdfDoc_('Resumen semanal de la casa', c, 'Resumen-semanal');
}
/** Panel: genera el PDF de la lista de compras (tabla) y lo devuelve en base64 para descargarlo. */
function limListaComprasPdf(a) {
  var d = resumenSemanalDatos_();
  if (!d.cons.length) return { error: 'nf', msg: 'No hay nada para comprar.' };
  var filas = d.cons.map(function (r) { return [r[0], r[1], r[3], r[4]]; });
  var blob = limPdfDoc_('Lista de compras · Casa Bela Cembalo', limPdfTabla_('Para comprar (' + filas.length + ')', ['Consumible', 'Inventario', 'Máximo', 'Comprar'], filas, true), 'Lista-de-compras');
  return { ok: true, nombre: blob.getName(), b64: Utilities.base64Encode(blob.getBytes()) };
}
function resumenSemanalEnviar_(prueba) {
  var cuerpo = resumenSemanalArmar_();
  if (!cuerpo) {
    if (!prueba) return 'Nada para avisar esta semana (no se envía email).';
    cuerpo = 'Todo en orden: no hay consumibles para comprar ni tareas de mantenimiento por vencer.';
  }
  var asunto = (prueba ? '[PRUEBA] ' : '') + 'BCG: resumen semanal de la casa';
  var op = { name: 'Bela Cembalo Group' };
  try { op.attachments = [resumenSemanalPdf_()]; } catch (e) { Logger.log('resumenSemanalPdf_: ' + (e && e.message)); }
  try { op.htmlBody = emailAvisoHtml_({ etiqueta: 'Resumen semanal', tono: 'ambar', titulo: 'Resumen semanal de la casa', cuerpo: cuerpo }); } catch (e) { }
  GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, cuerpo, op);
  return 'Resumen enviado a ' + Session.getEffectiveUser().getEmail();
}
/** Disparador de los lunes: manda el resumen solo si hay algo para avisar. */
function resumenSemanal() {
  try { resumenSemanalEnviar_(false); vigiaOk_('resumensemanal'); } catch (e) { vigiaError_('resumensemanal', e && e.message); Logger.log('resumenSemanal: ' + (e && e.message)); }
}
/** Prueba: manda el resumen AHORA al email del dueño (con [PRUEBA] en el asunto), aunque no haya nada para avisar. No instala nada. */
function probarResumenSemanal() { return resumenSemanalEnviar_(true); }
/** Instala el disparador: lunes 8:00 hora de Nueva York (10:00 de Montevideo, que es la zona del script). Ejecutar una sola vez, después de probar. */
function instalarResumenSemanal() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'resumenSemanal') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('resumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(10).create();
  return 'Resumen semanal instalado: lunes 8:00 hora de Nueva York.';
}
// ======================================================================
// Resumen mensual por email (día 1 de cada mes, con el mes anterior): ingresos, gastos, resultado, ocupación,
// compras de consumibles e incidencias. Solo se envía al email del dueño. PDF tamaño Letter adjunto.
// ======================================================================
function limNum_(v) {
  if (typeof v === 'number') return v;
  var t = String(v == null ? '' : v).replace(/[^\d,.\-]/g, ''); if (!t) return 0;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  return parseFloat(t) || 0;
}
var MENSUAL_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Mes anterior al de hoy: {y, m (0-11), ini 'yyyy-mm-01', fin 'yyyy-mm-01' del mes siguiente, dias}. */
function mensualPeriodo_(y, m) {
  if (y == null) { var p = limHoy_().split('-'); y = +p[0]; m = +p[1] - 2; if (m < 0) { m = 11; y--; } }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var y2 = m === 11 ? y + 1 : y, m2 = m === 11 ? 0 : m + 1;
  return { y: y, m: m, ini: y + '-' + pad(m + 1) + '-01', fin: y2 + '-' + pad(m2 + 1) + '-01', dias: new Date(y, m + 1, 0).getDate(), nombre: MENSUAL_MESES[m] + ' ' + y };
}
/** Noches de una estadía [ci, co) que caen dentro del mes. */
function mensualNoches_(ci, co, per) {
  var a = ci > per.ini ? ci : per.ini, b = co < per.fin ? co : per.fin;
  return b > a ? limDiasEntre_(a, b) : 0;
}
function mensualTipoCambio_(y, m) {
  var v = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Tipo de cambio'); if (!v || v.getLastRow() < 2) return 0;
  var f = v.getRange(2, 1, v.getLastRow() - 1, 3).getValues(), exacto = 0, ultimo = 0, ultK = 0;
  f.forEach(function (r) {
    var yy = +r[0], mm = +r[1] - 1, t = limNum_(r[2]); if (!(t > 0) || yy < 2000 || mm < 0 || mm > 11) return;
    if (yy === y && mm === m) exacto = t;
    var k = yy * 12 + mm; if (k <= y * 12 + m && k > ultK) { ultK = k; ultimo = t; }
  });
  return exacto || ultimo;
}
function mensualDatos_(per) {
  var out = { per: per, ingresos: 0, noches: 0, reservas: 0, gastosU: 0, gastosUsd: 0, tc: 0, gcat: [], cons: [], consCosto: 0, inc: [], incCostoU: 0, gastosCargados: false };
  var sh = SpreadsheetApp.openById(CLIENTES_SHEET).getSheetByName('Estadias');
  if (sh && sh.getLastRow() > 1) {
    var v = sh.getDataRange().getValues(), H = v[0], ix = function (n) { return H.indexOf(n); };
    var iI = ix('Ingreso'), iS = ix('Salida'), iN = ix('Noches'), iE = ix('Estado reserva'), iA = ix('Neto con ajustes USD'), iB = ix('Neto anfitrión esperado USD');
    for (var i = 1; i < v.length; i++) {
      var ci = limYmd_(v[i][iI]), co = limYmd_(v[i][iS]); if (!ci || !co) continue;
      var est = String(v[i][iE] || ''), net = String(v[i][iA] == null ? '' : v[i][iA]).trim() !== '' ? limNum_(v[i][iA]) : limNum_(v[i][iB]);
      var valida = !/cancel|no contratada|pendiente/i.test(est), cancConNeto = /cancel/i.test(est) && net !== 0;
      if (!valida && !cancConNeto) continue;
      var n = limNum_(v[i][iN]) || limDiasEntre_(ci, co), en = mensualNoches_(ci, co, per);
      if (en > 0 && n > 0) { out.ingresos += net * en / n; if (valida) out.noches += en; }
      if (valida && ci >= per.ini && ci < per.fin) out.reservas++;
    }
  }
  out.tc = mensualTipoCambio_(per.y, per.m);
  try {
    var g = SpreadsheetApp.openById(GASTOS_SHEET).getSheetByName(String(per.y));
    if (g) {
      var t = g.getRange(1, 1, 60, 15).getValues(), col = per.m < 6 ? 1 + per.m : 9 + (per.m - 6), ti = -1;
      for (var r = 0; r < t.length; r++) if (String(t[r][0] || '').trim().toUpperCase() === 'TOTALES') { ti = r; break; }
      if (ti < 0) ti = 22;
      for (var r2 = 3; r2 < ti; r2++) { var nm = String(t[r2][0] || '').trim(), val = limNum_(t[r2][col]); if (nm && val) out.gcat.push([nm, val]); }
      out.gastosU = limNum_(t[ti][col]) || out.gcat.reduce(function (s, x) { return s + x[1]; }, 0);
      out.gastosCargados = out.gastosU > 0;
      out.gastosUsd = out.tc > 0 ? out.gastosU / out.tc : 0;
    }
  } catch (e) { Logger.log('mensual gastos: ' + (e && e.message)); }
  try {
    var ms = limHoja_('Movimientos consumibles'), nn = ms.getLastRow();
    if (nn > 1) ms.getRange(2, 1, nn - 1, 8).getValues().forEach(function (r) {
      var f = limYmd_(r[0]); if (String(r[2]) !== 'Compra' || f < per.ini || f >= per.fin) return;
      var k = Number(r[7]) || 0; out.consCosto += k; out.cons.push([String(r[1]), limFechaCorta_(f), String(r[6] || ''), k > 0 ? 'US$ ' + k.toFixed(2) : '—']);
    });
  } catch (e) { }
  try {
    var si = limHoja_('Incidencias'), ni = si.getLastRow();
    if (ni > 1) si.getRange(2, 1, ni - 1, 10).getValues().forEach(function (r) {
      var f = limYmd_(r[1]), res = limYmd_(r[9]); if (!r[0]) return;
      var nueva = f >= per.ini && f < per.fin, resuelta = res >= per.ini && res < per.fin; if (!nueva && !resuelta) return;
      var c = limNum_(r[7]); if (resuelta) out.incCostoU += c;
      out.inc.push([String(r[3] || ''), String(r[4] || '').slice(0, 70), String(r[6] || ''), c > 0 ? '$U ' + Math.round(c) : '—']);
    });
  } catch (e) { }
  return out;
}
function mensualPesos_(n) { return '$U ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function mensualUsd_(n) { return 'US$ ' + n.toFixed(2).replace('.', ','); }
function mensualTexto_(d) {
  var t = [], res = d.ingresos - d.gastosUsd, oc = d.per.dias ? Math.round(d.noches * 100 / d.per.dias) : 0;
  t.push('Ingresos netos de ' + d.per.nombre + ': ' + mensualUsd_(d.ingresos));
  t.push(d.gastosCargados ? 'Gastos: ' + mensualPesos_(d.gastosU) + (d.tc > 0 ? ' (' + mensualUsd_(d.gastosUsd) + ')' : '') : 'Gastos: todavía sin cargar en la planilla');
  if (d.gastosCargados && d.tc > 0) t.push('Resultado del mes: ' + mensualUsd_(res));
  t.push('Ocupación: ' + oc + ' % (' + d.noches + ' de ' + d.per.dias + ' noches) · ' + d.reservas + (d.reservas === 1 ? ' reserva nueva' : ' reservas con entrada en el mes'));
  if (d.cons.length) t.push('Consumibles comprados: ' + d.cons.length + (d.consCosto > 0 ? ' · ' + mensualUsd_(d.consCosto) : ''));
  if (d.inc.length) t.push('Incidencias del mes: ' + d.inc.length);
  t.push('', 'Abrí el panel (Resumen e ingresos) para ver el detalle.');
  return t.join('\n');
}
function mensualPdf_(d) {
  var res = d.ingresos - d.gastosUsd, oc = d.per.dias ? Math.round(d.noches * 100 / d.per.dias) : 0, c = '';
  var fila = [['Ingresos netos', mensualUsd_(d.ingresos)], ['Gastos', d.gastosCargados ? mensualPesos_(d.gastosU) + (d.tc > 0 ? ' · ' + mensualUsd_(d.gastosUsd) : '') : 'sin cargar'],
    ['Resultado', d.gastosCargados && d.tc > 0 ? mensualUsd_(res) : '—'], ['Ocupación', oc + ' % · ' + d.noches + ' de ' + d.per.dias + ' noches'], ['Reservas con entrada en el mes', String(d.reservas)]];
  if (d.tc > 0) fila.push(['Tipo de cambio usado', '$U ' + d.tc.toFixed(2).replace('.', ',') + ' por US$']);
  c += limPdfTabla_('Resumen de ' + d.per.nombre, ['Concepto', 'Valor'], fila, false);
  if (d.gcat.length) c += limPdfTabla_('Gastos por categoría', ['Categoría', 'Monto'], d.gcat.map(function (x) { return [x[0], mensualPesos_(x[1])]; }), false);
  if (d.cons.length) c += limPdfTabla_('Consumibles comprados (' + d.cons.length + ')', ['Consumible', 'Fecha', 'Detalle', 'Costo'], d.cons, false);
  if (d.inc.length) c += limPdfTabla_('Incidencias (' + d.inc.length + ')', ['Área', 'Descripción', 'Estado', 'Costo'], d.inc, false);
  return limPdfDoc_('Resumen mensual · ' + d.per.nombre, c, 'Resumen-mensual-' + d.per.y + '-' + (d.per.m < 9 ? '0' : '') + (d.per.m + 1));
}
function resumenMensualEnviar_(prueba, y, m) {
  var d = mensualDatos_(mensualPeriodo_(y, m)), cuerpo = mensualTexto_(d), op = { name: 'Bela Cembalo Group' };
  try { op.attachments = [mensualPdf_(d)]; } catch (e) { Logger.log('mensualPdf_: ' + (e && e.message)); }
  try { op.htmlBody = emailAvisoHtml_({ etiqueta: 'Resumen mensual', tono: 'ambar', titulo: 'Resumen de ' + d.per.nombre, cuerpo: cuerpo }); } catch (e) { }
  GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), (prueba ? '[PRUEBA] ' : '') + 'BCG: resumen mensual de ' + d.per.nombre, cuerpo, op);
  return 'Resumen mensual enviado a ' + Session.getEffectiveUser().getEmail();
}
/** Disparador del día 1: manda el resumen del mes anterior. */
function resumenMensual() { try { resumenMensualEnviar_(false); vigiaOk_('resumenmensual'); } catch (e) { vigiaError_('resumenmensual', e && e.message); Logger.log('resumenMensual: ' + (e && e.message)); } }
/** Prueba: manda AHORA el resumen del mes anterior al email del dueño (con [PRUEBA]). No instala nada. */
function probarResumenMensual() { return resumenMensualEnviar_(true); }
/** Instala el disparador: día 1 de cada mes, 8:00 hora de Nueva York (10:00 de Montevideo). Ejecutar una sola vez, después de probar. */
function instalarResumenMensual() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'resumenMensual') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('resumenMensual').timeBased().onMonthDay(1).atHour(10).create();
  return 'Resumen mensual instalado: día 1 de cada mes, 8:00 hora de Nueva York.';
}
/** Solo lectura: muestra que limpiezas se crearian. Ejecutar para probar. */
function probarLimpieza() {
  var est = limEstadias_(), hoy = limHoy_();
  Logger.log('Estadias vivas: ' + est.length + ' | proximas salidas: ' + est.filter(function (s) { return s.co >= hoy; }).map(function (s) { return s.co; }).sort().slice(0, 5).join(', '));
  Logger.log('Plantilla: ' + LIM_PLANTILLA.reduce(function (n, a) { return n + a[1].length; }, 0) + ' tareas en ' + LIM_PLANTILLA.length + ' areas');
}

// ======================================================================
// Flujo de confirmación por WhatsApp (Limpieza y Mantenimiento).
// Documento: claude/BCG-Flujo-Confirmacion-Limpieza-Mantenimiento.md
// APAGADO hasta que BCG META avise APPROVED de las plantillas: los envíos solo salen con WHATSAPP_LIMPIEZA=1 / WHATSAPP_MANTENIMIENTO=1
// (y en MODO_PRUEBA solo al número WHATSAPP_PRUEBA_A). Los estados se guardan igual aunque el envío esté apagado.
// Limpieza: columna "Visita" de Limpiezas (JSON). Mantenimiento: columnas Token y Visita de Incidencias y de Preventivo.
// Visita = {e: estado, f: 'AAAA-MM-DD', h: 'HH:MM' o '10:00-16:00', p: pesos (solo mantenimiento), de: 'persona'|'panel', rec: '' | 'omitido' | JSON del recordatorio, hist: [...]}
// ======================================================================
var FLJ = {
  limSolicitud: 'limpieza_solicitud_v2', limAprobada: 'limpieza_aprobada', limNoAprobada: 'limpieza_no_aprobada', limRecordatorio: 'limpieza_recordatorio',
  mantSolicitud: 'mantenimiento_solicitud_v2', mantAprobada: 'mantenimiento_aprobada', mantNoAprobada: 'mantenimiento_no_aprobada',
  mantNueva: 'mantenimiento_nueva_propuesta', mantRecordatorio: 'mantenimiento_recordatorio'
};
var FLJ_VENTANA = '10:00-16:00';
var FLJ_VENTANA_TXT = '10:00 a 16:00';

function fljPesos_(n) { return '$U ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function fljHoraTxt_(h) { return h === FLJ_VENTANA ? FLJ_VENTANA_TXT : String(h || ''); }
function fljFechaOk_(f) {
  f = String(f || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  var p = f.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
  if (d.getFullYear() !== +p[0] || d.getMonth() !== +p[1] - 1 || d.getDate() !== +p[2]) return false;
  return f >= limHoy_() && f <= limSumaDias_(limHoy_(), 365);
}
function fljHoraOk_(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || '')); }
/** Momento de inicio (ms) de una visita en hora de Montevideo; la ventana «10:00-16:00» empieza a las 10:00. */
function fljInicio_(f, h) {
  var hm = String(h || '').split('-')[0]; if (!fljHoraOk_(hm)) hm = '10:00';
  return Utilities.parseDate(f + ' ' + hm, limTz_(), 'yyyy-MM-dd HH:mm').getTime();
}
function fljVis_(v) {
  var o = limJson_(v, null);
  return (o && typeof o === 'object' && o.e) ? o : null;
}
function fljHist_(vis, de, acc, extra) {
  vis.hist = (vis.hist || []).slice(-9);
  var h = { ts: limAhora_(), de: de, acc: acc }; if (extra) for (var k in extra) h[k] = extra[k];
  vis.hist.push(h);
}
/** Vista corta de la visita para el panel (sin historial largo). */
function fljVisPanel_(vis) {
  if (!vis) return null;
  return { e: vis.e, f: vis.f || '', h: vis.h || '', p: vis.p || 0, de: vis.de || '', rec: vis.rec ? (vis.rec === 'omitido' ? 'omitido' : 'enviado') : '', rf: (!vis.rec && (+vis.fx || 0) >= 3) ? 1 : 0, n: vis.n || '' };
}
/** Manda una plantilla del flujo a una persona (por nombre). Devuelve {ok,modo} | {off:true,motivo} | {error}. En MODO_PRUEBA sale solo al número de prueba. */
function fljEnviar_(area, nombre, plantilla, vars, token) {
  var wa = area === 'lim' ? limWaEstado_() : mantWaEstado_();
  if (!wa.activo) return { off: true, motivo: 'El envío por WhatsApp está apagado; el cambio quedó guardado.' };
  var lista = area === 'lim' ? limEncargadas_() : mantEncargados_(), tel = '';
  lista.forEach(function (e) { if (e.nombre === nombre) tel = e.tel; });
  var para = wa.prueba ? waProp_('WHATSAPP_PRUEBA_A') : tel;
  if (!para) return { error: wa.prueba ? 'Falta la propiedad WHATSAPP_PRUEBA_A (tu número de prueba).' : 'No encontré el teléfono de ' + nombre + '.' };
  var env = waEnviarPlantilla_(para, plantilla, 'es_AR', vars, token);
  if (!env.ok) return { error: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200) };
  return { ok: true, modo: wa.prueba ? 'prueba' : 'real' };
}
function fljPrimerNombre_(n) { return String(n || '').trim().split(/\s+/)[0] || 'Hola'; }
function fljAviso_(env) { return env && env.off ? env.motivo : (env && env.error) ? env.error : ''; }

// ---------------- Limpieza ----------------
function fljLimEstado_(o) { return o.visita ? o.visita.e : 'Pendiente'; }
function fljLimVista_(o) {
  var v = o.visita, prop = v && v.f ? { fecha: v.f, hora: fljHoraTxt_(v.h) === FLJ_VENTANA_TXT ? FLJ_VENTANA : v.h } : null;
  return { ok: true, nombre: fljPrimerNombre_(o.responsable) === 'Hola' ? '' : fljPrimerNombre_(o.responsable), salida: o.salida, fechaReq: o.salida, ventana: FLJ_VENTANA, estado: fljLimEstado_(o), propuesta: prop };
}
function fljLimValido_(t) {
  if (limEspera_()) return { error: 'espera' };
  var r = limBuscarToken_(t);
  if (!r) { limFallo_(); return { error: 'nf' }; }
  var o = r.o;
  if (o.estado === 'Cancelada' || o.estado === 'Descartada') return { error: 'cancelada' };
  if (limHoy_() > limSumaDias_(o.salida, 2)) return { error: 'vencido' };
  return { r: r };
}
/** GET ?tipo=limpieza_conf&t=TOKEN */
function fljLimPublico_(t) { var v = fljLimValido_(t); return v.error ? v : fljLimVista_(v.r.o); }
/** POST {tipo:'limpieza_confirmar', t} | {tipo:'limpieza_proponer', t, fecha, hora}  (la persona de limpieza). */
function fljLimPost_(b) {
  var v = fljLimValido_(b.t); if (v.error) return v;
  return limLock_(function () {
    var r = limBuscarToken_(b.t); if (!r) return { error: 'nf' };
    var o = r.o, est = fljLimEstado_(o), tipo = String(b.tipo || '');
    if (est === 'Aprobada') return { error: 'aprobada' };
    var vis = o.visita || { e: 'Pendiente', n: o.responsable || '' };
    if (tipo === 'limpieza_confirmar') {
      if (est !== 'Pendiente') return { error: 'estado' };
      vis.e = 'Aprobada'; vis.f = o.salida; vis.h = FLJ_VENTANA; vis.de = 'persona'; fljHist_(vis, 'persona', 'confirmó tal cual');
      fljLimAprobada_(o, vis);
      o.visita = vis; limGuardar_(r.sh, o);
      fljLimMensajeAprobada_(o, vis);
      limEmailDueno_('Limpieza confirmada: salida del ' + limFechaLarga_(o.salida), (o.responsable || 'La persona de limpieza') + ' confirmó la limpieza de la salida del ' + limFechaLarga_(o.salida) + ' (ventana ' + FLJ_VENTANA_TXT + ').');
      return fljLimVista_(o);
    }
    if (tipo === 'limpieza_proponer') {
      if (!fljFechaOk_(b.fecha)) return { error: 'fecha' };
      if (!fljHoraOk_(b.hora)) return { error: 'hora' };
      vis.e = 'Propuesta'; vis.f = String(b.fecha); vis.h = String(b.hora); vis.de = 'persona'; vis.rec = ''; fljHist_(vis, 'persona', 'propuso', { f: vis.f, h: vis.h });
      o.visita = vis; limGuardar_(r.sh, o);
      limEmailDueno_('Propuesta de limpieza para aprobar', (o.responsable || 'La persona de limpieza') + ' propuso limpiar el ' + limFechaLarga_(vis.f) + ' a las ' + vis.h + ' (salida del ' + limFechaLarga_(o.salida) + '). Abrí el panel > Limpieza para aprobarla o rechazarla.');
      return fljLimVista_(o);
    }
    return { error: 'tipo' };
  });
}
/** Al quedar aprobada: sin recordatorio si faltan menos de 24 h para el inicio (decisión del dueño). */
function fljLimAprobada_(o, vis) {
  var falta = fljInicio_(vis.f, vis.h) - new Date().getTime();
  vis.rec = falta < 24 * 3600000 ? 'omitido' : '';
}
function fljLimMensajeAprobada_(o, vis) {
  return fljEnviar_('lim', o.responsable, FLJ.limAprobada, [fljPrimerNombre_(o.responsable), limFechaLarga_(vis.f), fljHoraTxt_(vis.h)], o.token);
}
/** Panel: aprobar o rechazar la propuesta de la persona de limpieza. */
function limpiezaVisita(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    var o = r.o, vis = o.visita;
    if (!vis || vis.e !== 'Propuesta') return { error: 'estado', msg: 'No hay una propuesta para responder.', resumen: limResumen_(o) };
    var env;
    if (a.accion === 'aprobar') {
      vis.e = 'Aprobada'; vis.de = 'panel'; fljHist_(vis, 'panel', 'aprobó', { f: vis.f, h: vis.h }); fljLimAprobada_(o, vis);
      o.visita = vis; limGuardar_(r.sh, o);
      env = fljLimMensajeAprobada_(o, vis);
    } else if (a.accion === 'rechazar') {
      var f = vis.f, h = vis.h;
      vis.e = 'Rechazada'; vis.de = 'panel'; vis.rec = ''; fljHist_(vis, 'panel', 'rechazó', { f: f, h: h });
      o.visita = vis; limGuardar_(r.sh, o);
      env = fljEnviar_('lim', o.responsable, FLJ.limNoAprobada, [fljPrimerNombre_(o.responsable), limFechaLarga_(f), fljHoraTxt_(h)], o.token);
    } else return { error: 'tipo' };
    var out = { ok: true, resumen: limResumen_(o) }, av = fljAviso_(env); if (av) out.aviso = av;
    return out;
  });
}

// ---------------- Mantenimiento ----------------
/** Ubica una tarea de mantenimiento por token: un problema (inc) o un grupo de revisiones periódicas con el mismo token (prev). */
function fljMantBuscar_(t) {
  t = String(t || ''); if (!/^[A-Za-z0-9]{24}$/.test(t)) return null;
  var si = limHoja_('Incidencias'), ni = si.getLastRow();
  if (ni >= 2) {
    var vi = si.getRange(2, 1, ni - 1, 15).getValues();
    for (var i = 0; i < vi.length; i++) if (String(vi[i][13]) === t) return { kind: 'inc', sh: si, filas: [i + 2], rows: [vi[i]], cTok: 14, cVis: 15 };
  }
  var sp = limHoja_('Preventivo'), np = sp.getLastRow();
  if (np >= 2) {
    var vp = sp.getRange(2, 1, np - 1, 9).getValues(), filas = [], rows = [];
    for (var j = 0; j < vp.length; j++) if (String(vp[j][7]) === t) { filas.push(j + 2); rows.push(vp[j]); }
    if (filas.length) return { kind: 'prev', sh: sp, filas: filas, rows: rows, cTok: 8, cVis: 9 };
  }
  return null;
}
/** Ubica la tarea por fila (como hace el panel); en revisiones toma todas las del mismo token. */
function fljMantPorFila_(tipo, fila, ref) {
  var inc = tipo === 'inc', sh = limHoja_(inc ? 'Incidencias' : 'Preventivo'); fila = parseInt(fila, 10) || 0;
  if (fila < 2 || fila > sh.getLastRow()) return { error: 'nf' };
  var ncol = inc ? 15 : 9, row = sh.getRange(fila, 1, 1, ncol).getValues()[0];
  if (String(row[0]) !== String(ref || '')) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
  var tok = String(row[inc ? 13 : 7] || '');
  if (!tok) return { error: 'estado', msg: 'Todavía no se envió esta tarea por WhatsApp.' };
  return { b: fljMantBuscar_(tok), tok: tok };
}
function fljMantDatos_(b) {
  var r0 = b.rows[0], vis = fljVis_(r0[b.cVis - 1]);
  if (b.kind === 'inc') return { tarea: limTexto_(r0[4], 200) || 'Tarea', lugar: limTexto_(r0[3], 60) || 'General', prio: String(r0[5] || 'Media'), resp: String(r0[11] || ''), vis: vis, tok: String(r0[13]), resuelta: String(r0[6]) === 'Resuelta' };
  var tarea, prio = 'Revisión periódica';
  if (b.rows.length > 1) {
    var cada = limAbs_(r0[1], 90);
    tarea = limTexto_('Revisión cada ' + cada + (cada === 1 ? ' día' : ' días') + ' (' + b.rows.length + '): ' + b.rows.map(function (r) { return limTexto_(r[0], 80); }).join(', '), 700);
  } else tarea = limTexto_(r0[0], 200);
  return { tarea: tarea, lugar: 'Casa', prio: prio, resp: String(r0[5] || ''), vis: vis, tok: String(r0[7]), resuelta: false };
}
function fljMantGuardarVis_(b, vis) {
  var s = JSON.stringify(vis);
  b.filas.forEach(function (f) { b.sh.getRange(f, b.cVis).setNumberFormat('@').setValue(s); });
  b.rows.forEach(function (r) { r[b.cVis - 1] = s; });
}
function fljMantVista_(d) {
  var v = d.vis, prop = v && v.f ? { fecha: v.f, hora: v.h, presupuesto: +v.p || 0, de: v.de || 'persona' } : null;
  return { ok: true, nombre: fljPrimerNombre_(d.resp) === 'Hola' ? '' : fljPrimerNombre_(d.resp), tarea: d.tarea, lugar: d.lugar, prioridad: d.prio, estado: v ? v.e : 'Pendiente', propuesta: prop };
}
function fljMantValido_(t) {
  if (limEspera_()) return { error: 'espera' };
  var b = fljMantBuscar_(t);
  if (!b) { limFallo_(); return { error: 'nf' }; }
  var d = fljMantDatos_(b);
  if (d.resuelta) return { error: 'cancelada' };
  return { b: b, d: d };
}
/** GET ?tipo=mant_conf&t=TOKEN */
function fljMantPublico_(t) { var v = fljMantValido_(t); return v.error ? v : fljMantVista_(v.d); }
/** POST {tipo:'mant_proponer', t, fecha, hora, presupuesto} | {tipo:'mant_aceptar', t} (acepta la contrapropuesta del panel). */
function fljMantPost_(b0) {
  var v = fljMantValido_(b0.t); if (v.error) return v;
  return limLock_(function () {
    var b = fljMantBuscar_(b0.t); if (!b) return { error: 'nf' };
    var d = fljMantDatos_(b), vis = d.vis || { e: 'Pendiente', n: d.resp }, est = vis.e, tipo = String(b0.tipo || '');
    if (est === 'Aprobada') return { error: 'aprobada' };
    if (tipo === 'mant_proponer') {
      if (est === 'Propuesta') return { error: 'estado' };
      if (!fljFechaOk_(b0.fecha)) return { error: 'fecha' };
      if (!fljHoraOk_(b0.hora)) return { error: 'hora' };
      var p = Math.round(+b0.presupuesto); if (!(p >= 1 && p <= 99999999) || p !== +b0.presupuesto) return { error: 'presupuesto' };
      vis.e = 'Propuesta'; vis.f = String(b0.fecha); vis.h = String(b0.hora); vis.p = p; vis.de = 'persona'; vis.rec = ''; fljHist_(vis, 'persona', 'propuso', { f: vis.f, h: vis.h, p: p });
      fljMantGuardarVis_(b, vis); d.vis = vis;
      limEmailDueno_('Propuesta de mantenimiento para aprobar', (d.resp || 'El encargado') + ' propuso para «' + d.tarea + '»: ' + limFechaLarga_(vis.f) + ' a las ' + vis.h + ', presupuesto ' + fljPesos_(p) + '. Abrí el panel > Mantenimiento para aprobarla, rechazarla o contraproponer.');
      return fljMantVista_(d);
    }
    if (tipo === 'mant_aceptar') {
      if (est !== 'Contrapropuesta') return { error: 'estado' };
      vis.e = 'Aprobada'; vis.de = 'persona'; fljHist_(vis, 'persona', 'aceptó', { f: vis.f, h: vis.h, p: vis.p }); fljMantAprobada_(vis);
      fljMantGuardarVis_(b, vis); d.vis = vis;
      fljEnviar_('mant', d.resp, FLJ.mantAprobada, [fljPrimerNombre_(d.resp), d.tarea, limFechaLarga_(vis.f), vis.h, fljPesos_(vis.p)], null);
      limEmailDueno_('Contrapropuesta aceptada: ' + limTexto_(d.tarea, 60), (d.resp || 'El encargado') + ' aceptó ' + limFechaLarga_(vis.f) + ' a las ' + vis.h + ', presupuesto ' + fljPesos_(vis.p) + '.');
      return fljMantVista_(d);
    }
    return { error: 'tipo' };
  });
}
function fljMantAprobada_(vis) {
  var falta = fljInicio_(vis.f, vis.h) - new Date().getTime();
  vis.rec = falta < 24 * 3600000 ? 'omitido' : '';
}
/** Panel: aprobar, rechazar o contraproponer (a.fecha, a.hora, a.pesos) la propuesta del encargado. a: {tipo:'inc'|'prev', fila, ref, accion}. */
function mantVisita(a) {
  return limLock_(function () {
    var u = fljMantPorFila_(a.tipo === 'inc' ? 'inc' : 'prev', a.fila, a.ref); if (u.error) return u;
    var b = u.b; if (!b) return { error: 'nf' };
    var d = fljMantDatos_(b), vis = d.vis;
    function res() { return b.filas.map(function (f, i) { var r = b.rows[i]; return { fila: f, resp: b.kind === 'inc' ? String(r[11] || '') : String(r[5] || ''), vis: fljVisPanel_(fljVis_(r[b.cVis - 1])) }; }); }
    var env, acc = String(a.accion || '');
    if (acc === 'aprobar' || acc === 'rechazar') {
      if (!vis || vis.e !== 'Propuesta') return { error: 'estado', msg: 'No hay una propuesta para responder.', tareas: res() };
      if (acc === 'aprobar') {
        vis.e = 'Aprobada'; vis.de = 'panel'; fljHist_(vis, 'panel', 'aprobó', { f: vis.f, h: vis.h, p: vis.p }); fljMantAprobada_(vis);
        fljMantGuardarVis_(b, vis);
        env = fljEnviar_('mant', d.resp, FLJ.mantAprobada, [fljPrimerNombre_(d.resp), d.tarea, limFechaLarga_(vis.f), vis.h, fljPesos_(vis.p)], null);
      } else {
        vis.e = 'Rechazada'; vis.de = 'panel'; vis.rec = ''; fljHist_(vis, 'panel', 'rechazó', { f: vis.f, h: vis.h, p: vis.p });
        fljMantGuardarVis_(b, vis);
        env = fljEnviar_('mant', d.resp, FLJ.mantNoAprobada, [fljPrimerNombre_(d.resp), d.tarea], d.tok);
      }
    } else if (acc === 'contraproponer') {
      if (!vis || (vis.e !== 'Propuesta' && vis.e !== 'Rechazada' && vis.e !== 'Pendiente')) return { error: 'estado', msg: 'Ahora no se puede contraproponer.', tareas: res() };
      if (!fljFechaOk_(a.fecha)) return { error: 'fecha', msg: 'La fecha no es válida (tiene que ser de hoy en adelante).', tareas: res() };
      if (!fljHoraOk_(a.hora)) return { error: 'hora', msg: 'La hora no es válida (HH:MM).', tareas: res() };
      var p = Math.round(+a.pesos); if (!(p >= 1 && p <= 99999999)) return { error: 'presupuesto', msg: 'El presupuesto tiene que ser un número de pesos mayor a 0.', tareas: res() };
      vis.e = 'Contrapropuesta'; vis.f = String(a.fecha); vis.h = String(a.hora); vis.p = p; vis.de = 'panel'; vis.rec = ''; fljHist_(vis, 'panel', 'contrapropuso', { f: vis.f, h: vis.h, p: p });
      fljMantGuardarVis_(b, vis);
      env = fljEnviar_('mant', d.resp, FLJ.mantNueva, [fljPrimerNombre_(d.resp), d.tarea, limFechaLarga_(vis.f), vis.h, fljPesos_(p)], d.tok);
    } else return { error: 'tipo' };
    var out = { ok: true, tareas: res() }, av = fljAviso_(env); if (av) out.aviso = av;
    return out;
  });
}

// ---------------- recordatorio 24 h antes (se llama desde el chequeo horario) ----------------
/** Cuenta un fallo del recordatorio (vis.fx). A la 3.ª vez seguida (el envío y 2 reintentos horarios) avisa UNA sola vez al dueño (vis.fxa). El panel muestra el aviso en Hoy mientras vis.fx >= 3 y no se haya enviado. */
function fljRecFallo_(vis, que, error) {
  vis.fx = (+vis.fx || 0) + 1;
  if (vis.fx >= 3 && !vis.fxa) {
    vis.fxa = 1;
    try { limEmailDueno_('ATENCIÓN: recordatorio de 24 h no enviado', 'No se pudo mandar el WhatsApp de recordatorio de ' + que + ' (falló ' + vis.fx + ' veces).\nMotivo: ' + limTexto_(error, 200) + '\n\nAvisale vos a la persona o revisá el panel > Hoy. Se sigue reintentando cada hora hasta la hora de inicio.'); } catch (e) { Logger.log('fljRecFallo_: ' + (e && e.message)); }
  }
}
/** Manda UNA vez el recordatorio de lo aprobado que empieza dentro de 24 h. Sin envío (apagado) no marca nada, así sale cuando se encienda. */
function fljRecordatorios_() {
  var ahora = new Date().getTime(), enviados = 0;
  function marcar(vis, env) { vis.rec = JSON.stringify({ ts: limAhora_(), m: env.modo || 'prueba' }); }
  // limpieza
  var d = limFilasLimpiezas_();
  d.filas.forEach(function (f) {
    var o = limObj_(f), vis = o.visita;
    if (!vis || vis.e !== 'Aprobada' || vis.rec || o.estado === 'Cancelada' || o.estado === 'Descartada' || o.estado === 'Aprobada' || !vis.f) return;
    var falta = fljInicio_(vis.f, vis.h) - ahora;
    if (falta <= 0) { vis.rec = 'omitido'; o.visita = vis; limGuardar_(d.sh, o); return; }
    if (falta > 24 * 3600000) return;
    var env = fljEnviar_('lim', o.responsable, FLJ.limRecordatorio, [fljPrimerNombre_(o.responsable), limFechaLarga_(vis.f), fljHoraTxt_(vis.h)], o.token);
    if (env.ok) { marcar(vis, env); o.visita = vis; limGuardar_(d.sh, o); enviados++; }
    else if (env.error) { fljRecFallo_(vis, 'limpieza del ' + o.salida + (o.responsable ? ' (' + o.responsable + ')' : ''), env.error); o.visita = vis; limGuardar_(d.sh, o); }
  });
  // mantenimiento: problemas y revisiones (un grupo se recuerda una sola vez)
  ['Incidencias', 'Preventivo'].forEach(function (nombre) {
    var sh = limHoja_(nombre), n = sh.getLastRow(); if (n < 2) return;
    var inc = nombre === 'Incidencias', ncol = inc ? 15 : 9, vals = sh.getRange(2, 1, n - 1, ncol).getValues(), vistos = {};
    vals.forEach(function (row) {
      var tok = String(row[inc ? 13 : 7] || ''); if (!tok || vistos[tok]) return; vistos[tok] = 1;
      var vis = fljVis_(row[ncol - 1]); if (!vis || vis.e !== 'Aprobada' || vis.rec || !vis.f) return;
      if (inc && String(row[6]) === 'Resuelta') return;
      var falta = fljInicio_(vis.f, vis.h) - ahora, b = fljMantBuscar_(tok); if (!b) return;
      if (falta <= 0) { vis.rec = 'omitido'; fljMantGuardarVis_(b, vis); return; }
      if (falta > 24 * 3600000) return;
      var dd = fljMantDatos_(b);
      var env = fljEnviar_('mant', dd.resp, FLJ.mantRecordatorio, [fljPrimerNombre_(dd.resp), dd.tarea, dd.lugar, limFechaLarga_(vis.f), vis.h, fljPesos_(vis.p)], null);
      if (env.ok) { marcar(vis, env); fljMantGuardarVis_(b, vis); enviados++; }
      else if (env.error) { fljRecFallo_(vis, 'mantenimiento «' + limTexto_(dd.tarea, 60) + '»' + (dd.resp ? ' (' + dd.resp + ')' : ''), env.error); fljMantGuardarVis_(b, vis); }
    });
  });
  return enviados;
}

// ---------------- links de prueba del flujo de confirmación (se corren a mano desde el editor) ----------------
var FLJ_PAGINA_LIM = 'https://belacembalogroup.com/app/limpieza/confirmar/#';
var FLJ_PAGINA_MANT = 'https://belacembalogroup.com/app/mantenimiento/#';
/** Crea 2 limpiezas manuales y 2 tareas de mantenimiento de PRUEBA en estado Pendiente y deja los 4 links en el registro de ejecución. No manda ningún WhatsApp. */
function fljPrueba() {
  fljPruebaBorrar();
  return limLock_(function () {
    var hoy = limHoy_(), out = [], shL = limHoja_('Limpiezas'), plantilla = limPlantillaActiva_();
    [['A', 3], ['B', 4]].forEach(function (p) {
      var o = { fila: shL.getLastRow() + 1, codigo: 'LIM-MPRUEBA' + p[0], salida: limSumaDias_(hoy, p[1]), entra: '', hu: 0, estado: 'Pendiente', token: limToken_(), avance: 0, hechas: [],
        tareas: limTareasDe_(plantilla), fotos: [], notas: [{ ts: limAhora_(), de: 'Motivo', txt: 'Prueba confirmación ' + p[0] }], creada: limAhora_(), lista: '', aprobada: '', carpeta: '', responsable: 'Prueba', enviada: '',
        visita: { e: 'Pendiente', n: 'Prueba', hist: [{ ts: limAhora_(), de: 'panel', acc: 'link de prueba' }] } };
      limGuardar_(shL, o);
      out.push('LIMPIEZA ' + p[0] + ' (salida ' + o.salida + '): ' + FLJ_PAGINA_LIM + o.token);
    });
    var shI = limHoja_('Incidencias');
    [['A', 'Pérdida en la canilla de prueba', 'Media'], ['B', 'Puerta que no cierra de prueba', 'Urgente']].forEach(function (p) {
      var tok = limToken_(), vis = { e: 'Pendiente', n: 'Prueba', hist: [{ ts: limAhora_(), de: 'panel', acc: 'link de prueba' }] };
      shI.getRange(shI.getLastRow() + 1, 1, 1, 15).setNumberFormat('@').setValues([['INC-PRUEBA' + p[0], hoy, '', 'Cocina', 'PRUEBA confirmación: ' + p[1], p[2], 'Abierta', '', '[]', '', '', 'Prueba', '', tok, JSON.stringify(vis)]]);
      out.push('MANTENIMIENTO ' + p[0] + ' (' + p[1] + '): ' + FLJ_PAGINA_MANT + tok);
    });
    Logger.log(out.join('\n'));
    return { ok: true, links: out };
  });
}
/** Borra las limpiezas manuales y las tareas de PRUEBA creadas por fljPrueba. */
function fljPruebaBorrar() {
  return limLock_(function () {
    var n = 0, sh = limHoja_('Limpiezas'), i;
    for (i = sh.getLastRow(); i >= 2; i--) { if (String(sh.getRange(i, 1).getValue()).indexOf('LIM-MPRUEBA') === 0) { sh.deleteRow(i); n++; } }
    sh = limHoja_('Incidencias');
    for (i = sh.getLastRow(); i >= 2; i--) { if (String(sh.getRange(i, 1).getValue()).indexOf('INC-PRUEBA') === 0) { sh.deleteRow(i); n++; } }
    Logger.log('Pruebas borradas: ' + n);
    return { ok: true, borradas: n };
  });
}

/** Se corre a mano desde el editor, después de fljPruebaBorrar. Deja en cero (Pendiente, sin tildes, fotos, notas, responsable, envío ni visita, y con link nuevo) las limpiezas programadas de hoy en adelante que quedaron con huellas de las pruebas. No toca las manuales, las de fechas pasadas ni las que ya están en cero. Escribe en el registro cuáles reinició. */
function fljLimpiezasReiniciar() {
  return limLock_(function () {
    var hoy = limHoy_(), d = limFilasLimpiezas_(), out = [];
    d.filas.forEach(function (f) {
      var o = limObj_(f);
      if (limEsManual_(o) || o.salida < hoy || o.estado === 'Descartada') return;
      var huella = o.estado !== 'Pendiente' && o.estado !== 'Cancelada' || o.hechas.length || o.fotos.length || o.notas.length || o.responsable || o.enviada || o.visita || o.lista || o.aprobada || o.carpeta;
      if (!huella) return;
      o.estado = 'Pendiente'; o.hechas = []; o.fotos = []; o.notas = []; o.lista = ''; o.aprobada = ''; o.carpeta = ''; o.responsable = ''; o.enviada = ''; o.visita = null; o.token = limToken_();
      limGuardar_(d.sh, o); out.push(o.codigo + ' (salida ' + o.salida + ')');
    });
    Logger.log('Limpiezas reiniciadas: ' + out.length + (out.length ? '\n' + out.join('\n') : ''));
    return { ok: true, reiniciadas: out };
  });
}

/** Una sola vez: el mínimo ahora es de INVENTARIO. Pasa a 100 % (1 envase) los consumibles en % con mínimo 25 o 30, y a 4 los de unidades con mínimo 1, 2, 25 o 30. */
function limConsMinimoInventario() {
  var sh = limHoja_('Consumibles'), n = sh.getLastRow(), cambios = 0; if (n < 2) return 0;
  var v = sh.getRange(2, 1, n - 1, 6).getValues();
  v.forEach(function (r, i) {
    if (!r[0]) return;
    var u = limConsU_(r[5]), m = limAbs_(r[2], 25);
    if (u === 'u' && (m === 1 || m === 2 || m === 25 || m === 30)) { sh.getRange(i + 2, 3).setValue(4); cambios++; }
    else if (u !== 'u' && (m === 25 || m === 30)) { sh.getRange(i + 2, 3).setValue(100); cambios++; }
  });
  return cambios;
}
