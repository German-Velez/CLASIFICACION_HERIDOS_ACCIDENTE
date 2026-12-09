/* Asistente de consultas del simulador "¿Este accidente dejará heridos?"
 * Funciona 100 % en el navegador: entiende preguntas en español, ejecuta el
 * mismo Random Forest del simulador (window.MODELO) y responde con los datos
 * del curso (window.DATOS). No envía nada a ningún servidor.
 */
(() => {
  'use strict';
  const D = window.DATOS, M = window.MODELO;
  if (!D || !M) { console.warn('Asistente: faltan DATOS o MODELO'); return; }
  const W = D.web, AVG = D.p_heridos, UMB = W.umbral;

  /* ---------- utilidades ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const pc = (v, d = 0) => (v * 100).toFixed(d).replace('.', ',') + ' %';
  const f3 = v => v.toFixed(3).replace('.', ',');
  const nf = n => n.toLocaleString('es-CO');
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const km = a => `k${Math.floor(a / 1000)}+${String(a % 1000).padStart(3, '0')}`;
  const hh = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
  const DIAS_TXT = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const LARGO = Object.fromEntries(D.vias.map(v => [v[0], v[3]]));
  const NVIA = Object.fromEntries(D.vias.map(v => [v[0], v[2]]));
  const PVIA = Object.fromEntries(D.vias.map(v => [v[0], v[1]]));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dowOf = isoStr => { const [y, m, d] = isoStr.split('-').map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7; };
  const fechaTxt = isoStr => { const [y, m, d] = isoStr.split('-').map(Number); return `${DIAS_TXT[dowOf(isoStr)]} ${d} de ${MESES[m - 1]} de ${y}`; };

  /* ---------- modelo (misma lógica que el simulador) ---------- */
  function features(sc) {
    const {via, sentido, abs, min, fecha} = sc;
    const [, mo] = fecha.split('-').map(Number);
    const dow = dowOf(fecha), h = min / 60;
    const pts = M.coords[via]; let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] - abs) < Math.abs(best[0] - abs)) best = p;
    const x = {hora_num: h, hora_sin: Math.sin(2 * Math.PI * h / 24), hora_cos: Math.cos(2 * Math.PI * h / 24), mes: mo, abscisa: abs,
      latitud: best[1], longitud: best[2], fin_de_semana: dow >= 5 ? 1 : 0, noche: (h >= 18 || h < 6) ? 1 : 0};
    x['via_' + via] = 1; x['sentido_' + sentido] = 1; x['dia_semana_' + dow] = 1;
    return M.cols.map(c => x[c] ?? 0);
  }
  function predict(sc) {
    const row = features(sc);
    const votes = M.trees.map(T => { let i = 0; while (T.f[i] >= 0) i = row[T.f[i]] <= T.t[i] ? T.l[i] : T.r[i]; return T.v[i]; });
    return votes.reduce((a, b) => a + b, 0) / votes.length;
  }

  /* ---------- lectura de la pregunta ---------- */
  const VIA_ALIAS = [
    ['Variante La Ceja', /\bvariante (de )?la ceja\b/],
    ['Variante Yegüerizo', /\byeguerizo\b/],
    ['El Santuario - Cano Alegre'.replace('Cano', 'Caño'), /\bcano alegre\b/],
    ['Rionegro - El Carmen de Viboral', /\b(carmen|viboral)\b/],
    ['La Fe - El Retiro', /\b(la fe|el retiro|retiro)\b/],
    ['Don Diego - Marinilla', /\b(don diego|marinilla)\b/],
    ['T Aeropuerto - Llanogrande', /\b(aeropuerto|llanogrande)\b/],
    ['Palmas - La Union'.replace('Union', 'Unión'), /\b(palmas|la union)\b/],
    ['La Ceja - Rionegro', /\b(la ceja|ceja)\b/],
    ['Medellín - El Santuario', /\b(medellin|santuario|autopista|guarne)\b/],
  ];
  function leerVia(t) { for (const [v, re] of VIA_ALIAS) if (re.test(t)) return v; return null; }

  function leerSentido(t, via) {
    if (!via) return null;
    const ops = D.sentidos[via];
    for (const s of ops) if (t.includes(norm(s))) return s;
    const m = /\b(hacia|a|para|rumbo a|direccion|sentido)\s+([a-z ]{3,30})/.exec(t);
    if (m) {
      const dest = m[2].trim();
      const cand = ops.filter(s => s.includes(' - ')).find(s => { const d = norm(s.split(' - ')[1]); return dest.startsWith(d) || d.startsWith(dest.split(' ')[0]) && dest.split(' ')[0].length > 3; });
      if (cand) return cand;
    }
    if (/\bambos\b/.test(t) && ops.includes('Ambos')) return 'Ambos';
    return null;
  }

  function leerAbs(t, via) {
    let a = null, m;
    if ((m = /\bk\s*(\d{1,3})\s*\+\s*(\d{1,3})\b/.exec(t))) a = +m[1] * 1000 + +m[2];
    else if ((m = /\b(?:km|kilometro|kilómetro|k)\.?\s*(\d{1,3})(?:[.,](\d{1,3}))?\b/.exec(t))) a = Math.round((+m[1] + (m[2] ? +('0.' + m[2]) : 0)) * 1000);
    if (a === null) return null;
    if (via) a = Math.min(a, Math.ceil(LARGO[via] / 100) * 100);
    return Math.round(a / 10) * 10;
  }

  function limpiar(t) {
    return t.replace(/\bk\s*\d{1,3}\s*\+\s*\d{1,3}\b/g, ' ').replace(/\b(?:km|kilometro|k)\.?\s*\d{1,3}(?:[.,]\d{1,3})?\b/g, ' ')
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ').replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
      .replace(new RegExp(`\\b\\d{1,2} de (${MESES.join('|')})( de \\d{4})?`, 'g'), ' ');
  }

  function leerHora(t0) {
    const t = limpiar(t0);
    let m, h = null, mi = 0, suf = '';
    if ((m = /\b(\d{1,2})[:h](\d{2})\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/.exec(t))) { h = +m[1]; mi = +m[2]; suf = m[3] || ''; }
    else if ((m = /\b(\d{1,2})\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?=\W|$)/.exec(t))) { h = +m[1]; suf = m[2]; }
    else if ((m = /\b(?:a|de|hacia|tipo|sobre|como a) las? (\d{1,2})(?:\s*y\s*(media|cuarto|\d{1,2}))?/.exec(t))) { h = +m[1]; mi = m[2] === 'media' ? 30 : m[2] === 'cuarto' ? 15 : m[2] ? +m[2] : 0; }
    else if ((m = /\b(?:las|la) (\d{1,2})\b(?=.*\b(?:de la (?:manana|tarde|noche|madrugada)|am|pm)\b)/.exec(t))) h = +m[1];
    if (h !== null) {
      const pm = /^p/.test(suf) || /\bde la (tarde|noche)\b/.test(t), am = /^a/.test(suf) || /\bde la (manana|madrugada)\b/.test(t);
      if (pm && h < 12) h += 12;
      if (am && h === 12) h = 0;
      if (h > 23 || mi > 59) return null;
      return {min: Math.round((h * 60 + mi) / 5) * 5};
    }
    if (/\bmadrugada\b/.test(t)) return {min: 180, aprox: 'madrugada'};
    if (/\bhora pico\b/.test(t)) return {min: 420, aprox: 'hora pico'};
    if (/\b(mediodia|medio dia)\b/.test(t)) return {min: 720, aprox: 'mediodía'};
    if (/\b(en|por|de) la manana\b/.test(t)) return {min: 540, aprox: 'mañana'};
    if (/\b(en|por|de) la tarde\b|\btarde\b/.test(t)) return {min: 1050, aprox: 'tarde'};
    if (/\b(en|por|de) la noche\b|\bnoche\b/.test(t)) return {min: 1350, aprox: 'noche'};
    if (/\bmedianoche\b/.test(t)) return {min: 0, aprox: 'medianoche'};
    return null;
  }

  function leerFecha(t) {
    const hoy = new Date(); let m;
    if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) return iso(new Date(+m[1], +m[2] - 1, +m[3]));
    if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t))) { let y = m[3] ? +m[3] : hoy.getFullYear(); if (y < 100) y += 2000; return iso(new Date(y, +m[2] - 1, +m[1])); }
    if ((m = new RegExp(`\\b(\\d{1,2}) de (${MESES.join('|')})(?: de (\\d{4}))?`).exec(t))) return iso(new Date(m[3] ? +m[3] : hoy.getFullYear(), MESES.indexOf(m[2]), +m[1]));
    if (/\bpasado manana\b/.test(t)) return iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 2));
    if (/\bmanana\b/.test(t.replace(/\b(la|las|en la|por la|de la) manana\b/g, ''))) return iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1));
    if (/\bhoy\b/.test(t)) return iso(hoy);
    if (/\bfin de semana\b/.test(t)) { const k = (5 - (hoy.getDay() + 6) % 7 + 7) % 7; return iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + k)); }
    for (let i = 0; i < 7; i++) if (new RegExp(`\\b${DIAS[i]}\\b`).test(t)) { const k = (i - (hoy.getDay() + 6) % 7 + 7) % 7; return iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + k)); }
    return null;
  }

  /* ---------- estado de la conversación ---------- */
  let ultimo = null;

  function escenario(t) {
    const via = leerVia(t), hora = leerHora(t), fecha = leerFecha(t);
    const viaUsada = via || (ultimo && ultimo.via);
    const abs = leerAbs(t, viaUsada), sentido = leerSentido(t, viaUsada);
    const algo = via || hora || abs !== null || fecha || sentido;
    if (!algo) return null;
    if (!viaUsada) return {falta: 'via', hora, fecha};
    const supuestos = [];
    const base = (ultimo && !via) || (ultimo && via === ultimo.via) ? ultimo : null;
    const sc = {via: viaUsada};
    sc.sentido = sentido || (base && base.sentido) || D.sentidos[viaUsada][0];
    if (!sentido && !base) supuestos.push(`sentido ${sc.sentido}`);
    if (abs !== null) sc.abs = abs;
    else if (base && base.via === viaUsada) sc.abs = base.abs;
    else { sc.abs = Math.round(LARGO[viaUsada] / 2 / 100) * 100; supuestos.push(`abscisa ${km(sc.abs)} (mitad de la vía)`); }
    if (hora) sc.min = hora.min;
    else if (base) sc.min = base.min;
    else { const n = new Date(); sc.min = Math.round((n.getHours() * 60 + n.getMinutes()) / 5) * 5; supuestos.push(`hora actual (${hh(sc.min)})`); }
    if (fecha) sc.fecha = fecha;
    else if (base) sc.fecha = base.fecha;
    else { sc.fecha = iso(new Date()); supuestos.push('fecha de hoy'); }
    if (hora && hora.aprox) supuestos.push(`"${hora.aprox}" como las ${hh(sc.min)}`);
    sc.supuestos = supuestos;
    return sc;
  }

  /* ---------- respuestas ---------- */
  function tramoInfo(via, abs) {
    const b = D.tramos[via].find(x => x[0] === Math.floor(abs / 1000));
    if (!b) return `En el km ${Math.floor(abs / 1000)} de esta vía no hay accidentes registrados.`;
    if (b[2] < 5) return `En el km ${b[0]} solo hay ${b[2]} accidente(s) registrados: muy pocos para sacar conclusiones.`;
    return `Histórico del km ${b[0]}: ${pc(b[1])} de ${nf(b[2])} accidentes tuvieron heridos (promedio general ${pc(AVG)}).`;
  }

  function respuestaEscenario(sc) {
    const p = predict(sc), si = p >= UMB, si50 = p >= .5;
    const hr = D.horas[Math.floor(sc.min / 60)];
    const cls = si ? 'ag-si' : 'ag-no';
    let html = `<div class="ag-res ${cls}"><div class="ag-pct">${pc(p)}</div><div><b>${si ? 'Con heridos' : 'Sin heridos'}</b><br><small>con el umbral sugerido ${f3(UMB)}</small></div></div>`;
    html += `<p><b>${esc(sc.via)}</b>, sentido ${esc(sc.sentido)}, ${km(sc.abs)}, ${fechaTxt(sc.fecha)} a las ${hh(sc.min)}.</p>`;
    html += `<ul><li>Con el umbral 0,50 el modelo diría <b>${si50 ? '"con heridos"' : '"sin heridos"'}</b>.</li>`;
    html += `<li>A las ${hr[0]}:00, históricamente, ${pc(hr[1])} de los accidentes dejan heridos.</li>`;
    html += `<li>${tramoInfo(sc.via, sc.abs)}</li></ul>`;
    if (sc.supuestos.length) html += `<p class="ag-sup">Supuse: ${esc(sc.supuestos.join('; '))}. Puede precisarlo, por ejemplo: "k12+300 a las 3 a. m. el sábado".</p>`;
    html += `<p class="ag-sup">Es un apoyo para priorizar (ROC-AUC ${f3(W.auc)}), no una decisión automática.</p>`;
    return {html, accion: sc};
  }

  function mejorPeorHora(sc) {
    const r = [];
    for (let h = 0; h < 24; h++) r.push([h, predict({...sc, min: h * 60 + 30})]);
    const s = [...r].sort((a, b) => b[1] - a[1]);
    const fila = ([h, p]) => `${h}:30 → ${pc(p)}`;
    return `<p>Probabilidad estimada por el modelo en <b>${esc(sc.via)}</b> ${km(sc.abs)}, ${fechaTxt(sc.fecha)}:</p>
      <p><b>Horas con más riesgo de heridos:</b><br>${s.slice(0, 3).map(fila).join('<br>')}</p>
      <p><b>Horas con menos riesgo:</b><br>${s.slice(-3).reverse().map(fila).join('<br>')}</p>
      <div class="ag-spark">${r.map(([h, p]) => `<i title="${h}:30 ${pc(p)}" style="height:${Math.max(4, (p - .2) / .8 * 100)}%;background:${p >= UMB ? 'var(--ag-red)' : 'var(--ag-green)'}"></i>`).join('')}</div>
      <p class="ag-sup">Barras de 0:00 a 23:00. Rojo: supera el umbral sugerido ${f3(UMB)}.</p>`;
  }

  const FAQ = [
    {re: /\b(hola|buenas|buenos dias|buenas tardes|hey|saludos)\b/, r: () => `¡Hola! Puedo estimar si un accidente dejará heridos y explicar el modelo. Pruebe: <i>"Palmas k12+300 a las 3 a. m. el sábado"</i>.`},
    {re: /\b(ayuda|que puedes|que sabes|como (te )?uso|instrucciones|que haces)\b/, r: () => ayuda()},
    {re: /\b(gracias|muchas gracias)\b/, r: () => 'Con gusto. Si quiere, pruebe otro punto de la vía u otra hora.'},
    {re: /\b(leak|fuga|tipo de accidente|solo latas|latas|por que no (usa|se usa|incluye))\b/, r: () => `El <b>tipo de accidente</b> se dejó por fuera a propósito: es fuga de información (data leakage). "Colisión solo latas" significa, por definición, que no hubo heridos. Con esa variable el ROC-AUC sube a 0,95, pero el modelo no serviría al recibir el reporte, cuando el tipo aún no se conoce.`},
    {re: /\b(ano|anio|year)\b/, r: () => 'El <b>año</b> no se usa: solo indica cuándo se registró el accidente y el modelo tendría que predecir años que nunca vio.'},
    {re: /\b(umbral|corte|threshold|0[,.]395|0[,.]5)\b/, r: () => `El <b>umbral</b> es el punto de corte: si la probabilidad lo supera, el accidente se trata como "con heridos".<ul>
      <li><b>${f3(UMB)} (sugerido)</b>: detecta ${pc(W.test[String(UMB)].recall)} de los accidentes con heridos, pero solo reconoce ${pc(W.test[String(UMB)].spec)} de los sin heridos (${nf(W.test[String(UMB)].fp)} falsas alarmas en la prueba).</li>
      <li><b>0,50</b>: detecta ${pc(W.test['0.5'].recall)} con heridos y reconoce ${pc(W.test['0.5'].spec)} sin heridos.</li></ul>
      El sugerido se eligió con validación cruzada para un recall de al menos 90 %: en ambulancias, perder un herido cuesta más que una falsa alarma.`},
    {re: /\b(auc|roc|precision|exactitud|accuracy|recall|especificidad|metrica|que tan bueno|confiable|confianza|desempeno|rendimiento|funciona bien|acierta)\b/, r: () => `En los ${nf(D.n_test)} accidentes de prueba:<ul>
      <li>Random Forest del notebook: <b>ROC-AUC 0,640</b> (0,5 es azar, 1 es perfecto).</li>
      <li>Versión del simulador (${W.arboles} árboles): ROC-AUC ${f3(W.auc)}.</li>
      <li>Ojo con la exactitud: responder siempre "hay heridos" da 75 % porque 3 de cada 4 accidentes los tienen, sin aprender nada.</li></ul>
      Conclusión: con solo lugar y hora el modelo anticipa <b>parcialmente</b> si habrá heridos. Sirve para priorizar, no para decidir solo.`},
    {re: /\b(modelos? (comparados|probados)|otros modelos|knn|logistic|regresion|arbol de decision|que modelo|cual modelo)\b/, r: () => `Se compararon (ROC-AUC en prueba): Random Forest con hojas ≥ 5 <b>0,640</b>; Random Forest 0,626; regresión logística 0,596; KNN 0,582; árbol sin límites 0,544. Ganó el Random Forest, elegido por ROC-AUC y equilibrio recall/especificidad, no por exactitud.`},
    {re: /\b(random forest|bosque|arboles|como funciona|como decide|votan|votacion)\b/, r: () => `El simulador usa un <b>Random Forest</b> de ${W.arboles} árboles. Cada árbol hace preguntas sobre la hora, la vía, la abscisa, el día… y llega a una hoja con la proporción de accidentes con heridos. La probabilidad final es el promedio de los ${W.arboles} árboles. Todo se calcula en su navegador.`},
    {re: /\b(variables|que usa|que datos usa|entradas|features|caracteristicas|predictores)\b/, r: () => `Variables del modelo: hora (también como seno y coseno), día de la semana, mes, noche, fin de semana, vía, sentido, abscisa y coordenadas. Vía, sentido y día se codifican con One-Hot (12 variables → 48 columnas). <b>No</b> se usan año, tipo de accidente, lesionados ni víctimas.`},
    {re: /\b(datos|dataset|cuantos accidentes|muestra|entrenamiento|entrenado|smote|balanceo|pipeline|proceso)\b/, r: () => `Datos: ${nf(D.n_total)} accidentes de la concesión del Oriente antioqueño (2021–2026); se excluyen ${D.n_total - D.n} sin coordenadas y quedan <b>${nf(D.n)}</b>. El ${pc(AVG, 1)} tuvo heridos. División estratificada 80/20 (${nf(D.n_train)} entrenamiento / ${nf(D.n_test)} prueba), StandardScaler y SMOTE + submuestreo solo en entrenamiento.`},
    {re: /\b(limitacion|limitaciones|mejorar|debilidad|falta|que le falta)\b/, r: () => `Limitaciones: solo usa lugar y hora, así que el poder predictivo es moderado (ROC-AUC 0,64). Para detectar ~90 % de los heridos hay que tratar como "con heridos" a 3 de cada 4 accidentes que no los tienen. Mejorarían el modelo datos conocidos al recibir el reporte: tipo de vehículos, presencia de motos o peatones.`},
  ];

  function ayuda() {
    return `Puedo:<ul>
      <li><b>Estimar</b> la probabilidad de heridos: <i>"Autopista Medellín k25+400 hoy a las 7 a. m."</i></li>
      <li>Seguir la conversación: <i>"¿y a las 3 de la madrugada?"</i>, <i>"¿y en el k10?"</i></li>
      <li>Buscar la <b>hora</b> más y menos riesgosa en un punto: <i>"peor hora en Palmas k12"</i></li>
      <li>Comparar <b>vías</b>, <b>kilómetros</b> y <b>horas</b> con el histórico.</li>
      <li>Explicar el modelo: métricas, umbral, variables, por qué no se usa el tipo de accidente.</li></ul>
      Vías: ${D.vias.map(v => esc(v[0])).join(', ')}.`;
  }

  function ranking(t, via) {
    const quiereMenos = /\b(menos|mas segura|mas seguro|segur|menor|baja)\b/.test(t);
    if (via && /\b(km|kilometro|tramo|punto|sector|abscisa)s?\b/.test(t)) {
      const b = D.tramos[via].filter(x => x[2] >= 20).sort((a, c) => quiereMenos ? a[1] - c[1] : c[1] - a[1]).slice(0, 5);
      if (!b.length) return `En ${esc(via)} no hay kilómetros con al menos 20 accidentes.`;
      return `Kilómetros de <b>${esc(via)}</b> con ${quiereMenos ? 'menos' : 'más'} % de accidentes con heridos (mínimo 20 accidentes):<br>${b.map(x => `km ${x[0]}: ${pc(x[1])} (${nf(x[2])} accidentes)`).join('<br>')}<p class="ag-sup">Promedio general ${pc(AVG)}.</p>`;
    }
    if (/\b(hora|horas|horario)\b/.test(t)) {
      const s = [...D.horas].sort((a, b) => quiereMenos ? a[1] - b[1] : b[1] - a[1]).slice(0, 5);
      return `Horas con ${quiereMenos ? 'menos' : 'más'} % de accidentes con heridos (histórico):<br>${s.map(h => `${h[0]}:00 – ${pc(h[1])} (${nf(h[2])} accidentes)`).join('<br>')}<p>La señal más clara del dataset: de madrugada (0:00–4:59) apenas la mitad de los accidentes deja heridos; a cualquier otra hora, 3 de cada 4.</p>`;
    }
    const s = D.vias.filter(v => v[2] >= 30).sort((a, b) => quiereMenos ? a[1] - b[1] : b[1] - a[1]);
    return `Vías ordenadas por % de accidentes con heridos (mínimo 30 accidentes):<br>${s.map(v => `${esc(v[0])}: ${pc(v[1])} (${nf(v[2])})`).join('<br>')}<p class="ag-sup">La Variante La Ceja marca 100 % pero solo tiene 7 accidentes: no es confiable.</p>`;
  }

  function responder(texto) {
    const t = norm(texto);
    if (!t) return {html: 'Escriba una pregunta.'};
    const esRanking = /\b(mas peligros|menos peligros|peligros[ao]s?|mas heridos|menos heridos|mas riesgo|menos riesgo|mas segur|cual (es la )?via|que via|ranking|top)\b/.test(t);
    const viaTxt = leerVia(t);
    const pideHoraModelo = /\b(peor|mejor|mas riesgosa|menos riesgosa|mas peligrosa|menos peligrosa) hora\b|\bhora (mas|menos) (riesgosa|peligrosa)\b/.test(t);

    if (pideHoraModelo && (viaTxt || ultimo)) {
      const sc = escenario(t) || ultimo;
      if (sc && !sc.falta) { ultimo = sc; return {html: mejorPeorHora(sc), accion: sc}; }
    }
    if (esRanking && !leerHora(t) && !/\bk\s*\d+\s*\+/.test(t)) return {html: ranking(t, viaTxt)};

    const sc = escenario(t);
    if (sc && sc.falta === 'via') return {html: `¿En qué vía? Opciones: ${D.vias.map(v => esc(v[0])).join(', ')}.<br>Ejemplo: <i>"Palmas k12+300${sc.hora ? '' : ' a las 3 a. m.'}"</i>.`};
    if (sc) { ultimo = sc; return respuestaEscenario(sc); }

    for (const f of FAQ) if (f.re.test(t)) return {html: f.r()};
    if (/\b(probabilidad|heridos|lesionados|ambulancia|predic|estima|simula|calcula)\b/.test(t)) return {html: `Para estimar necesito al menos la vía. Ejemplo: <i>"Don Diego - Marinilla k8+200 el viernes a las 6 p. m."</i>`};
    return {html: `No entendí la pregunta. ${ayuda()}`};
  }

  /* ---------- llevar el escenario al simulador ---------- */
  function aplicar(sc) {
    const $ = id => document.getElementById(id);
    if (!$('via')) return;
    const fire = (el, ev = 'input') => el.dispatchEvent(new Event(ev, {bubbles: true}));
    $('via').value = sc.via; fire($('via'));
    $('sen').value = sc.sentido; fire($('sen'));
    $('fec').value = sc.fecha; fire($('fec'));
    $('hor').value = sc.min; fire($('hor'));
    $('absT').value = km(sc.abs); fire($('absT')); fire($('absT'), 'blur');
    ($('f') || $('via')).scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  /* ---------- interfaz ---------- */
  const css = `
  #ag-btn{position:fixed;right:18px;bottom:18px;z-index:9999;border:2.5px solid var(--ink,#1d2024);background:var(--sign,#ffc72c);color:#1d2024;font:800 15px/1 Overpass,system-ui,sans-serif;padding:13px 18px;border-radius:999px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}
  #ag-btn:focus-visible,#ag-panel button:focus-visible,#ag-in:focus-visible{outline:3px solid var(--blue,#1f63b0);outline-offset:2px}
  #ag-panel{--ag-red:var(--red,#d62718);--ag-green:var(--green,#1e8a3e);position:fixed;right:18px;bottom:78px;z-index:9999;width:min(400px,calc(100vw - 24px));height:min(580px,calc(100vh - 110px));display:none;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1d2024);border:2.5px solid var(--ink,#1d2024);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:15px/1.45 Overpass,system-ui,sans-serif;overflow:hidden}
  #ag-panel.open{display:flex}
  #ag-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:var(--sign,#ffc72c);color:#1d2024;border-bottom:2.5px solid var(--ink,#1d2024)}
  #ag-head b{font-size:16px}#ag-head small{display:block;font-size:12px}
  #ag-x{background:none;border:0;font-size:22px;cursor:pointer;color:#1d2024;line-height:1}
  #ag-log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
  .ag-m{max-width:92%;padding:9px 12px;border-radius:12px}
  .ag-m p{margin:.4em 0}.ag-m ul{margin:.3em 0;padding-left:1.2em}
  .ag-bot{background:var(--panel,#f5f4f0);align-self:flex-start;border:1px solid var(--line,#ddd)}
  .ag-user{background:var(--ink,#1d2024);color:var(--bg,#fff);align-self:flex-end}
  .ag-res{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:10px;color:#fff}
  .ag-res.ag-si{background:var(--ag-red)}.ag-res.ag-no{background:var(--ag-green)}
  .ag-pct{font-size:30px;font-weight:800}
  .ag-sup{font-size:12.5px;color:var(--mut,#585e66)}
  .ag-go{margin-top:6px;border:2px solid var(--ink,#1d2024);background:var(--card,#fff);color:var(--ink,#1d2024);border-radius:8px;padding:5px 10px;font:600 13px Overpass,system-ui,sans-serif;cursor:pointer}
  .ag-spark{display:flex;align-items:flex-end;gap:2px;height:60px;margin:6px 0}.ag-spark i{flex:1;border-radius:2px 2px 0 0}
  #ag-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 12px 8px;scrollbar-width:thin}
  #ag-chips button{border:1.5px solid var(--line,#ccc);background:var(--card,#fff);color:var(--ink,#1d2024);border-radius:999px;padding:4px 10px;font:13px Overpass,system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:none}
  #ag-form{display:flex;gap:6px;padding:10px;border-top:1.5px solid var(--line,#ddd)}
  #ag-in{flex:1;border:2px solid var(--ink,#1d2024);border-radius:8px;padding:8px 10px;font:15px Overpass,system-ui,sans-serif;background:var(--bg,#fff);color:var(--ink,#1d2024)}
  #ag-send{border:2px solid var(--ink,#1d2024);background:var(--ink,#1d2024);color:var(--bg,#fff);border-radius:8px;padding:0 14px;font:700 14px Overpass,system-ui,sans-serif;cursor:pointer}
  @media print{#ag-btn,#ag-panel{display:none!important}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const btn = document.createElement('button');
  btn.id = 'ag-btn'; btn.type = 'button'; btn.setAttribute('aria-controls', 'ag-panel'); btn.setAttribute('aria-expanded', 'false');
  btn.textContent = '💬 Pregúntele al asistente';
  const panel = document.createElement('section');
  panel.id = 'ag-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Asistente del simulador');
  panel.innerHTML = `<div id="ag-head"><div><b>Asistente de heridos viales</b><small>Responde con el modelo del curso, en su navegador</small></div><button id="ag-x" type="button" aria-label="Cerrar">×</button></div>
    <div id="ag-log" aria-live="polite"></div>
    <div id="ag-chips"></div>
    <form id="ag-form" autocomplete="off"><input id="ag-in" type="text" placeholder="Ej.: Palmas k12+300 a las 3 a. m." aria-label="Su pregunta"><button id="ag-send" type="submit">Enviar</button></form>`;
  document.body.append(btn, panel);
  const log = panel.querySelector('#ag-log'), inp = panel.querySelector('#ag-in');

  function msg(html, quien, accion) {
    const d = document.createElement('div');
    d.className = 'ag-m ' + (quien === 'user' ? 'ag-user' : 'ag-bot');
    if (quien === 'user') d.textContent = html; else d.innerHTML = html;
    if (accion && document.getElementById('via')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ag-go'; b.textContent = 'Ver este caso en el simulador ↑';
      b.addEventListener('click', () => { aplicar(accion); if (innerWidth < 700) abrir(false); }); d.appendChild(b);
    }
    log.appendChild(d); log.scrollTop = log.scrollHeight;
  }
  function preguntar(q) {
    msg(q, 'user');
    let r; try { r = responder(q); } catch (e) { console.error(e); r = {html: 'Tuve un problema con esa pregunta. Intente reformularla, por ejemplo: "Palmas k12+300 a las 3 a. m."'}; }
    setTimeout(() => msg(r.html, 'bot', r.accion), 150);
  }
  const chips = ['Palmas k12+300 a las 3 a. m. el sábado', '¿y a las 6 p. m.?', 'Peor hora en Medellín - El Santuario k25', '¿Qué tan bueno es el modelo?', '¿Qué umbral usar?', '¿Qué vía tiene más heridos?', '¿Por qué no se usa el tipo de accidente?'];
  panel.querySelector('#ag-chips').innerHTML = chips.map(c => `<button type="button">${esc(c)}</button>`).join('');
  panel.querySelector('#ag-chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) preguntar(b.textContent); });
  panel.querySelector('#ag-form').addEventListener('submit', e => { e.preventDefault(); const q = inp.value.trim(); if (!q) return; inp.value = ''; preguntar(q); });
  const abrir = v => { panel.classList.toggle('open', v); btn.setAttribute('aria-expanded', v); if (v) inp.focus(); };
  btn.addEventListener('click', () => abrir(!panel.classList.contains('open')));
  panel.querySelector('#ag-x').addEventListener('click', () => { abrir(false); btn.focus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) { abrir(false); btn.focus(); } });

  msg(`Hola. Pregúnteme por un accidente (vía, abscisa, día y hora) y le estimo la probabilidad de heridos con el modelo del curso. También explico las métricas, el umbral y los datos.`, 'bot');
  if (location.hash === '#asistente') abrir(true);
  window.AsistenteHeridos = {responder, abrir};
})();
