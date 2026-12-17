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
  'Limpiezas': ['Código', 'Salida', 'Entra', 'Huéspedes que entran', 'Estado', 'Token', 'Avance', 'Hechas', 'Tareas', 'Fotos', 'Notas', 'Creada', 'Lista', 'Aprobada', 'Carpeta', 'Responsable', 'Enviada'],
  'Incidencias': ['ID', 'Fecha', 'Limpieza', 'Área', 'Descripción', 'Prioridad', 'Estado', 'Costo U', 'Fotos', 'Resuelta', 'Nota', 'Responsable', 'Enviada'],
  'Consumibles': ['Consumible', 'Stock %', 'Mínimo %', 'Última reposición', 'Nota'],
  'Encargadas': ['Nombre', 'Teléfono', 'Activa'],
  'Preventivo': ['Tarea', 'Cada (días)', 'Última vez', 'Vence', 'Nota', 'Responsable', 'Enviada'],
  'Encargados': ['Nombre', 'Teléfono', 'Especialidad', 'Activa']
};
var LIM_ESTADOS = ['Pendiente', 'En limpieza', 'Lista para inspección', 'Aprobada', 'Cancelada'];
var LIM_LINK = 'https://belacembalogroup.com/app/limpieza/#';
var LIM_DIAS_ADELANTE = 45;
var LIM_DIAS_VISTA = 30;   // la pestaña Limpieza muestra hasta 30 días adelante (el servidor genera 45)
var MANT_WA_PLANTILLA = 'mantenimiento_solicitud';   // plantilla de Meta (UTILITY, es_AR), solo texto: {{1}} nombre, {{2}} tarea, {{3}} lugar, {{4}} prioridad
var LIM_WA_PLANTILLA = 'limpieza_solicitud';   // plantilla de Meta (UTILITY, es_AR) con botón URL «Abrir checklist» -> LIM_LINK + token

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
function limTexto_(s, max) { s = String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').trim(); return s.length > max ? s.slice(0, max) : s; }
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
  if (enc.length > 1 && String(sh.getRange(1, 1).getValue() || '')) {   // hoja existente: completa los encabezados que falten (columnas nuevas al final)
    for (var c = 1; c < enc.length; c++) if (!String(sh.getRange(1, c + 1).getValue() || '')) sh.getRange(1, c + 1).setValue(enc[c]).setFontWeight('bold');
  }
  if (!String(sh.getRange(1, 1).getValue() || '')) {
    sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold'); sh.setFrozenRows(1);
    if (nombre === 'Limpieza plantilla') { limSembrarPlantilla_(sh); if (migrada) limPreventivoNuevo_(); }
    if (nombre === 'Consumibles') sh.getRange(2, 1, LIM_CONSUMIBLES.length, 5).setValues(LIM_CONSUMIBLES.map(function (c) { return [c, 100, 30, '', '']; }));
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
    creada: String(r[11] || ''), lista: String(r[12] || ''), aprobada: String(r[13] || ''), carpeta: String(r[14] || ''), responsable: String(r[15] || ''), enviada: String(r[16] || '') };
}
function limEsManual_(o) { return /^LIM-M/.test(String(o && o.codigo || '')); }
function limMotivo_(o) { var n = (o.notas || []).filter(function (x) { return x.de === 'Motivo'; })[0]; return n ? String(n.txt || '') : ''; }
function limGuardar_(sh, o) {
  var enc = LIM_ENC['Limpiezas'], av = o.tareas.length ? Math.round(o.hechas.length * 100 / o.tareas.length) : 0; o.avance = av;
  var fila = [o.codigo, o.salida, o.entra, o.hu || '', o.estado, o.token, av, o.hechas.join(','), JSON.stringify(o.tareas), JSON.stringify(o.fotos), JSON.stringify(o.notas), o.creada, o.lista, o.aprobada, o.carpeta, o.responsable || '', o.enviada || ''];
  sh.getRange(o.fila, 1, 1, enc.length).setNumberFormat('@').setValues([fila.map(String)]);
}
function limBuscarCodigo_(codigo) {
  var d = limFilasLimpiezas_();
  for (var i = 0; i < d.filas.length; i++) if (String(d.filas[i].v[0]) === String(codigo)) return { sh: d.sh, o: limObj_(d.filas[i]) };
  return null;
}
function limBuscarToken_(t) {
  t = String(t || '');
  if (!/^[A-Za-z0-9]{24}$/.test(t)) return null;
  var d = limFilasLimpiezas_();
  for (var i = 0; i < d.filas.length; i++) if (String(d.filas[i].v[5]) === t) return { sh: d.sh, o: limObj_(d.filas[i]) };
  return null;
}
function limEmailDueno_(asunto, cuerpo) {
  try { GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, cuerpo, { name: 'Bela Cembalo Group' }); } catch (e) {}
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
  d.filas.forEach(function (f) { if (!/^LIM-M/.test(String(f.v[0]))) por[limYmd_(f.v[1])] = f; });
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
    if (!limEsManual_(o) && o.salida >= hoy && !salidas[o.salida] && (o.estado === 'Pendiente')) { o.estado = 'Cancelada'; limGuardar_(d.sh, o); }
  });
  return creadas;
}

// ---------------- resumenes ----------------
function limResumen_(o) {
  var cam = limCamas_(o.hu);
  return { codigo: o.codigo, salida: o.salida, entra: o.entra, hu: o.hu, estado: o.estado, avance: o.avance, total: o.tareas.length, hechas: o.hechas.length,
    mismoDia: !!o.entra && o.entra === o.salida, camas: cam.texto, fotos: o.fotos.length, lista: o.lista, aprobada: o.aprobada, reporte: o.carpeta, responsable: o.responsable || '', enviada: limJson_(o.enviada, null), manual: limEsManual_(o), motivo: limMotivo_(o) };
}
function limIncidencias_() {
  var sh = limHoja_('Incidencias'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, LIM_ENC['Incidencias'].length).getValues(), out = [];
  v.forEach(function (r, i) {
    if (!r[0]) return;
    out.push({ fila: i + 2, id: String(r[0]), fecha: String(r[1]), limpieza: String(r[2]), area: String(r[3]), txt: String(r[4]), prio: String(r[5]), estado: String(r[6]), costo: String(r[7]), fotos: limJson_(r[8], []), resuelta: String(r[9]), nota: String(r[10]), resp: String(r[11] || ''), enviada: limJson_(r[12], null) });
  });
  return out;
}
function limConsumibles_() {
  var sh = limHoja_('Consumibles'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 5).getValues(), out = [];
  v.forEach(function (r, i) { if (r[0]) out.push({ fila: i + 2, nombre: String(r[0]), pct: limAbs_(r[1], 100), min: limAbs_(r[2], 30), rep: limYmd_(r[3]) || String(r[3] || ''), nota: String(r[4] || '') }); });
  return out;
}
function limPreventivo_() {
  var sh = limHoja_('Preventivo'), n = sh.getLastRow(); if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 7).getValues(), out = [], hoy = limHoy_();
  v.forEach(function (r, i) {
    if (!r[0]) return;
    var cada = limAbs_(r[1], 90), ult = limYmd_(r[2]), vence = ult ? limSumaDias_(ult, cada) : '';
    out.push({ fila: i + 2, nombre: String(r[0]), cada: cada, ultima: ult, vence: vence, dias: vence ? limDiasEntre_(hoy, vence) : null, resp: String(r[5] || ''), enviada: limJson_(r[6], null) });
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
    d.filas.forEach(function (f) { var o = limObj_(f); if (o.estado !== 'Cancelada' && (o.salida >= limSumaDias_(hoy, -14)) && o.salida <= limSumaDias_(hoy, LIM_DIAS_VISTA)) sal.push(limResumen_(o)); });
    sal.sort(function (x, y) { return x.salida < y.salida ? -1 : 1; });
    return { ok: true, hoy: hoy, salidas: sal, incidencias: limIncidencias_(), consumibles: limConsumibles_(), preventivo: limPreventivo_(), encargadas: limEncargadas_(), wa: limWaEstado_(), encargados: mantEncargados_(), wam: mantWaEstado_() };
  });
}
function limpiezaDetalle(a) {
  var r = limBuscarCodigo_(a.codigo);
  if (!r) return { error: 'nf' };
  var o = r.o, cam = limCamas_(o.hu), areas = [], idx = {}, hechas = {};
  o.hechas.forEach(function (k) { hechas[k] = 1; });
  o.tareas.forEach(function (t) { if (idx[t.a] == null) { idx[t.a] = areas.length; areas.push({ area: t.a, tareas: [] }); } areas[idx[t.a]].tareas.push({ id: t.id, t: t.t, ok: !!hechas[t.id] }); });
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
    limEmailDueno_('Limpieza lista para aprobar: salida del ' + r.o.salida, 'La limpieza de la salida del ' + r.o.salida + ' quedó lista para inspección (' + r.o.avance + ' % de las tareas). Abrí el panel > Limpieza para revisarla y aprobarla.');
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
/** Borra una limpieza no programada (solo las manuales, código LIM-M…). El link público deja de funcionar. */
function limpiezaBorrar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    if (!limEsManual_(r.o)) return { error: 'noManual', msg: 'Solo se pueden borrar las limpiezas no programadas.' };
    r.sh.deleteRow(r.o.fila);
    return { ok: true };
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
var LIM_MESES_ = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
function limFechaLarga_(ymd) {
  var p = String(ymd || '').split('-'); if (p.length !== 3) return '';
  return (+p[2]) + ' ' + LIM_MESES_[(+p[1]) - 1] + ' ' + p[0];
}
/** Elige a la encargada (queda como Responsable) y, con enviar, le manda el WhatsApp con la plantilla. En MODO_PRUEBA solo sale al número de prueba del dueño. */
function limpiezaEnviar(a) {
  return limLock_(function () {
    var r = limBuscarCodigo_(a.codigo); if (!r) return { error: 'nf' };
    var o = r.o;
    if (o.estado === 'Aprobada' || o.estado === 'Cancelada') return { error: 'cerrada', msg: 'Esta limpieza ya está cerrada.' };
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
    var ingreso = o.entra ? limFechaLarga_(o.entra) + ' a las 16:00' + (o.entra === o.salida ? ' (¡el mismo día, urgente!)' : '') : 'Sin ingreso próximo';
    var vars = [enc.nombre.split(/\s+/)[0], limFechaLarga_(o.salida), ingreso, o.hu ? String(o.hu) : 'Ninguno por ahora'];
    var env = waEnviarPlantilla_(para, LIM_WA_PLANTILLA, 'es_AR', vars, o.token);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), resumen: limResumen_(o) };
    o.enviada = JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' });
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
    var cr = inc ? 12 : 6, ce = inc ? 13 : 7, row = sh.getRange(fila, 1, 1, ce).getValues()[0];
    if (String(row[0]) !== String(a.ref || '')) return { error: 'cambio', msg: 'La lista cambió de lugar. Actualizá los datos.' };
    if (inc && String(row[6]) === 'Resuelta') return { error: 'cerrada', msg: 'Este problema ya está resuelto.' };
    var enc = null; mantEncargados_().forEach(function (e) { if (e.fila === parseInt(a.enc, 10) && e.nombre === String(a.nombre || '').trim()) enc = e; });
    if (!enc) return { error: 'encargado', msg: 'No encontré a esa persona. Actualizá los datos.' };
    sh.getRange(fila, cr).setNumberFormat('@').setValue(limTexto_(enc.nombre, 60));
    function res() { return { fila: fila, resp: limTexto_(enc.nombre, 60), enviada: limJson_(sh.getRange(fila, ce).getValue(), null) }; }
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
    var env = waEnviarPlantilla_(para, MANT_WA_PLANTILLA, 'es_AR', [enc.nombre.split(/\s+/)[0], tarea || 'Tarea', lugar, prio]);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), tarea: res() };
    sh.getRange(fila, ce).setNumberFormat('@').setValue(JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' }));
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
    var vals = sh.getRange(2, 1, n - 1, 7).getValues(), filas = [];
    for (var i = 0; i < vals.length; i++) if (String(vals[i][0]).trim() && limAbs_(vals[i][1], 90) === cada) filas.push({ fila: i + 2, row: vals[i] });
    if (!filas.length) return { error: 'nf' };
    var enc = null; mantEncargados_().forEach(function (e) { if (e.fila === parseInt(a.enc, 10) && e.nombre === String(a.nombre || '').trim()) enc = e; });
    if (!enc) return { error: 'encargado', msg: 'No encontré a esa persona. Actualizá los datos.' };
    filas.forEach(function (f) { sh.getRange(f.fila, 6).setNumberFormat('@').setValue(limTexto_(enc.nombre, 60)); });
    function res() {
      return filas.map(function (f) { return { fila: f.fila, resp: limTexto_(enc.nombre, 60), enviada: limJson_(sh.getRange(f.fila, 7).getValue(), null) }; });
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
    var env = waEnviarPlantilla_(para, MANT_WA_PLANTILLA, 'es_AR', [enc.nombre.split(/\s+/)[0], tarea, 'Casa', 'Revisión periódica']);
    if (!env.ok) return { error: 'meta', msg: 'No se pudo enviar el WhatsApp: ' + limTexto_(env.error, 200), tareas: res() };
    var reg = JSON.stringify({ n: enc.nombre, ts: limAhora_(), m: wa.prueba ? 'prueba' : 'real' });
    filas.forEach(function (f) { sh.getRange(f.fila, 7).setNumberFormat('@').setValue(reg); });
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
function limFechaLarga_(ymd) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(ymd || ''); }
function limReporteHtml_(o, h) {
  var cam = limCamas_(o.hu), hechas = {}, inc = limIncidencias_().filter(function (x) { return x.limpieza === o.codigo; });
  o.hechas.forEach(function (id) { hechas[id] = 1; });
  var faltan = o.tareas.filter(function (t) { return !hechas[t.id]; });
  var f = function (a, b) { return '<tr><td class="k">' + limEsc_(a) + '</td><td>' + limEsc_(b) + '</td></tr>'; };
  var x = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:12px;color:#222}h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}table{border-collapse:collapse;width:100%}td{padding:3px 6px;vertical-align:top}td.k{width:34%;color:#555}li{margin:2px 0}.m{color:#666}</style></head><body>';
  x += '<h1>Reporte de limpieza</h1><div class="m">Casa Bela Cembalo - Atlántida · ' + limEsc_(o.codigo) + '</div>';
  x += '<h2>Datos</h2><table>' + (limEsManual_(o) ? f('Tipo', 'Limpieza no programada' + (limMotivo_(o) ? ': ' + limMotivo_(o) : '')) + f('Fecha', limFechaLarga_(o.salida)) : f('Salida', limFechaLarga_(o.salida)) + f('Huésped que salió', h && h.cod ? (h.nombre ? h.nombre + ' · ' : '') + h.cod : 'Sin huésped registrado'))
    + f('Responsable', o.responsable || 'Sin asignar') + f('Próximo ingreso', o.entra ? limFechaLarga_(o.entra) + ' a las 16:00' + (o.hu ? ' · ' + o.hu + ' huésped' + (o.hu === 1 ? '' : 'es') : '') : 'Sin ingreso próximo registrado')
    + f('Huéspedes a atender', cam.texto) + f('Estado', o.estado) + f('Lista para inspección', o.lista || '-') + f('Aprobada', o.aprobada || '-')
    + f('Tareas hechas', o.hechas.length + ' de ' + o.tareas.length + ' (' + o.avance + ' %)') + f('Fotos', String(o.fotos.length)) + '</table>';
  if (faltan.length) { x += '<h2>Tareas sin tildar (' + faltan.length + ')</h2><ul>' + faltan.map(function (t) { return '<li>' + limEsc_(t.a) + ': ' + limEsc_(t.t) + '</li>'; }).join('') + '</ul>'; }
  if (o.notas.length) { x += '<h2>Notas</h2><ul>' + o.notas.map(function (n) { return '<li>' + limEsc_(n.ts) + ' · ' + limEsc_(n.de) + ': ' + limEsc_(n.txt) + '</li>'; }).join('') + '</ul>'; }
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
  if (o.estado === 'Cancelada') return { error: 'cancelada' };
  if (limHoy_() > tope) return { error: 'vencido' };
  return { r: r };
}
function limPublicoVista_(o) {
  var areas = [], idx = {}, hechas = {}, fotos = {}, cam = limCamas_(o.hu);
  o.hechas.forEach(function (k) { hechas[k] = 1; });
  o.fotos.forEach(function (f) { fotos[f.area] = (fotos[f.area] || 0) + 1; });
  o.tareas.forEach(function (t) { if (idx[t.a] == null) { idx[t.a] = areas.length; areas.push({ area: t.a, fotos: 0, tareas: [] }); } var q = { id: t.id, t: t.t, ok: !!hechas[t.id] }; if (t.g && t.g.length) q.g = t.g; areas[idx[t.a]].tareas.push(q); });
  var conGuia = o.tareas.some(function (t) { return t.g && t.g.length; });
  areas.forEach(function (a) { a.fotos = fotos[a.area] || 0; a.foto = !conGuia || LIM_AREAS_FOTO.indexOf(a.area) >= 0; });
  return { ok: true, codigo: o.codigo, salida: o.salida, entra: o.entra, huespedes: o.hu, mismoDia: !!o.entra && o.entra === o.salida, camas: cam.corto, dorm: cam.dorm,
    estado: o.estado, manual: limEsManual_(o), motivo: limMotivo_(o), avance: o.avance, total: o.tareas.length, hechas: o.hechas.length, areas: areas, bloqueada: o.estado === 'Aprobada', notas: o.notas.filter(function (n) { return n.de === 'Propietario'; }).slice(-3) };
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
/** POST JSON (texto) {tipo:'limpieza_marcar'|'limpieza_listo'|'limpieza_problema'|'limpieza_foto', t, ...} */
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
    if (tipo === 'limpieza_listo') {
      o.estado = 'Lista para inspección'; o.lista = limAhora_(); limGuardar_(r.sh, o);
      limEmailDueno_('Limpieza lista para aprobar: salida del ' + o.salida, 'La persona de limpieza marcó como lista la salida del ' + o.salida + ' (' + o.avance + ' % de las tareas). Abrí el panel > Limpieza para revisarla y aprobarla.');
      return limPublicoVista_(o);
    }
    if (tipo === 'limpieza_problema') {
      var txt = limTexto_(b.txt, 500); if (!txt) return { error: 'vacio' };
      var urg = b.prio === 'Urgente', sh = limHoja_('Incidencias'), id = 'INC-' + Utilities.formatDate(new Date(), limTz_(), 'yyMMddHHmmss');
      sh.getRange(sh.getLastRow() + 1, 1, 1, 11).setNumberFormat('@').setValues([[id, limHoy_(), o.codigo, limTexto_(b.area, 60), txt, urg ? 'Urgente' : 'Media', 'Abierta', '', '[]', '', '']]);
      if (urg) limEmailDueno_('Problema URGENTE en la casa', 'Área: ' + limTexto_(b.area, 60) + '\n' + txt + '\n\nSalida del ' + o.salida + '. Abrí el panel > Mantenimiento.');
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
function limpiezaRevisar() {
  limLock_(function () { limSincronizar_(); });
  var d = limFilasLimpiezas_(), hoy = limHoy_(), hora = parseInt(Utilities.formatDate(new Date(), limTz_(), 'H'), 10), p = PropertiesService.getScriptProperties();
  d.filas.forEach(function (f) {
    var o = limObj_(f);
    if (o.estado === 'Cancelada' || o.estado === 'Aprobada' || o.estado === 'Lista para inspección') return;
    var clave = 'LIM_AL_' + o.codigo;
    if (o.entra === hoy && hora >= 13 && !p.getProperty(clave)) {
      p.setProperty(clave, '1');
      limEmailDueno_('ATENCIÓN: hoy entra un huésped y la limpieza no está lista', 'Hoy hay ingreso a las 16:00 y la limpieza de la salida del ' + o.salida + ' está en estado "' + o.estado + '" (' + o.avance + ' %). Abrí el panel > Limpieza.');
    }
  });
}
function instalarDisparadorLimpieza() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'limpiezaRevisar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('limpiezaRevisar').timeBased().everyHours(1).create();
  Logger.log('Disparador limpiezaRevisar instalado (cada hora).');
}
/** Solo lectura: muestra que limpiezas se crearian. Ejecutar para probar. */
function probarLimpieza() {
  var est = limEstadias_(), hoy = limHoy_();
  Logger.log('Estadias vivas: ' + est.length + ' | proximas salidas: ' + est.filter(function (s) { return s.co >= hoy; }).map(function (s) { return s.co; }).sort().slice(0, 5).join(', '));
  Logger.log('Plantilla: ' + LIM_PLANTILLA.reduce(function (n, a) { return n + a[1].length; }, 0) + ' tareas en ' + LIM_PLANTILLA.length + ' areas');
}
