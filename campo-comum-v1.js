/* campo-comum-v1.js: um jardim só para todos os instrumentos.
 * Carregar no <head>, antes do script que separa o progresso, depois de campo-nuvem-v1.js:
 *   <script src="campo-comum-v1.js" data-inst="kal"></script>
 * As chaves antigas nunca são alteradas; o jardim comum fica em "campo:*".
 */
(function () {
  'use strict';
  var PREF = { tw: '', mel: 'mel:', kal: 'kal:', lira: 'lira:', td: 'td:', oc: 'oc:' };
  var INST = document.currentScript.getAttribute('data-inst'), P = PREF[INST];
  var R; try { R = window.localStorage; } catch (e) { return; }
  if (!R || P === undefined) return;

  var PLANT = 'tw_plant', FIELD = 'tw_field_v78', ARQ = 'tw_field_archive_v78', MIG = 'tw_field_v78_migrated';
  var JARDIM = [PLANT, FIELD, ARQ, MIG, 'tw_field_antes', 'tw_master_tree_v78', 'tw_cw', 'tw_date_max'];
  var CONQ = ['col', 'her', 'arv', 'evt', 'ren']; // conquistas que nascem do jardim: pagam uma vez só
  var PROG = ('acc adv26 aqd aqt aulas aulas_bk avisos avk avmute avread breath cem chalLv chc chd chp chuva chw conq dia diff ' +
    'eco esc ev fan flauta foco focoCele garden ghost goal hard log mpz noite noitenv pedwon perfil quase rank rec ritmo rpt ' +
    'show sig snow snow3 songs stat trec xp2 z23').split(' ').map(function (k) { return 'tw_' + k; });
  var PROPRIAS = { tw: [], mel: ['mel_teclas'], kal: ['kal_teclas', 'kal_tom'], lira: ['kal_teclas', 'kal_tom', 'kal_maos'], td: ['td_notas', 'td_tom'], oc: ['oc_furos', 'oc_tom'] };

  /* ---------- utilidades ---------- */
  function J(s, d) { try { var o = JSON.parse(s); return o && typeof o === 'object' ? o : d; } catch (e) { return d; } }
  function S(o) { return JSON.stringify(o); }
  function copia(o) { return o === undefined ? o : JSON.parse(JSON.stringify(o)); }
  function mes(ts) { var d = new Date(ts); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function soma(o) { return Object.keys(o || {}).reduce(function (a, k) { return a + (+o[k] || 0); }, 0); }
  function n(v) { return +v || 0; }
  function log(p) { var L = J(R.getItem(p + 'tw_log'), []); return Array.isArray(L) ? L : []; }
  function segundos(p, mk) {
    return log(p).reduce(function (a, e) { return e.k !== 'aquec' && (!mk || mes(e.d) === mk) ? a + (e.sec || 0) : a; }, 0);
  }
  function plantaVazia(o) {
    return !o || (!(o.plantas || []).length && !soma(o.herb) && (o.box || []).length <= 1 && !(o.estoque || []).length &&
      n(o.agata) <= 30 && n(o.gotas) <= 6 && !soma(o.sem) && !Object.keys(o.mus || {}).length && n(o.regador) <= 1);
  }
  function campoVazio(f) { return !f || (!(f.items || []).length && !n(f.flowerCount)); }

  /* ---------- fusão ---------- */
  // somar=true: jardins diferentes (entrada única). somar=false: cópias do mesmo jardim.
  function juntaNum(a, b, somar) { return somar ? n(a) + n(b) : Math.max(n(a), n(b)); }
  function mapaNum(a, b, somar) {
    var o = Object.assign({}, a || {});
    Object.keys(b || {}).forEach(function (k) { o[k] = juntaNum(o[k], b[k], somar); });
    return o;
  }
  function uniao(a, b) { return Object.assign({}, b || {}, a || {}); }
  function permanentes(o, x) { // o que nunca se perde nem se gasta
    o.herb = mapaNum(o.herb, x.herb, false);
    ['unl', 'pago', 'bonusAno', 'perdeuAno', 'pgp', 'pgc', 'avk', 'semRetro'].forEach(function (k) { o[k] = uniao(o[k], x[k]); });
    Object.keys(o.pgp).forEach(function (k) { delete o.pgc[k]; });
    o.evc = o.evc || {};
    Object.keys(x.evc || {}).forEach(function (k) {
      if (!o.evc[k]) o.evc[k] = x.evc[k]; else if (x.evc[k] && !x.evc[k].rec) o.evc[k] = x.evc[k];
    });
    o.hd = o.hd || {};
    Object.keys(x.hd || {}).forEach(function (k) { if (!o.hd[k] || (x.hd[k].d && x.hd[k].d < o.hd[k].d)) o.hd[k] = x.hd[k]; });
    o.mus = o.mus || {};
    Object.keys(x.mus || {}).forEach(function (lv) {
      var a = o.mus[lv], b = x.mus[lv];
      if (!a) { o.mus[lv] = copia(b); return; }
      var L = (a.musicas || (a.musica ? [{ musica: a.musica, data: a.data }] : [])).slice();
      (b.musicas || (b.musica ? [{ musica: b.musica, data: b.data }] : [])).forEach(function (m) {
        if (!L.some(function (y) { return y.musica === m.musica; })) L.push(m);
      });
      a.musicas = L;
    });
    ['nid', 'bid', 'tmax', 'bonus2026'].forEach(function (k) { o[k] = Math.max(n(o[k]), n(x[k])); });
    if (x.pago2026n != null) o.pago2026n = Math.max(n(o.pago2026n), x.pago2026n);
    o.mig76 = o.mig76 || x.mig76;
    return o;
  }

  function juntarPlanta(a, b, somar) {
    var o = copia(a), x = copia(b);
    var nid = Math.max(n(o.nid), n(x.nid), 1), bid = Math.max(n(o.bid), n(x.bid), 2), novosVasos = {}, novosNid = {};
    o.box = o.box || []; o.plantas = o.plantas || []; o.estoque = o.estoque || [];
    permanentes(o, x);
    o.agata = juntaNum(a.agata, x.agata, somar); o.gotas = juntaNum(a.gotas, x.gotas, somar);
    o.regador = Math.max(n(a.regador), n(x.regador), 1);
    var t = a.terr || x.terr, u = x.terr || t;
    if (t) o.terr = { c0: Math.min(t.c0, u.c0), c1: Math.max(t.c1, u.c1), r1: Math.max(t.r1, u.r1) };
    o.sem = mapaNum(a.sem, x.sem, somar);
    if ((a.semGm || '') === (x.semGm || '')) o.semG = mapaNum(a.semG, x.semG, somar);
    else if ((x.semGm || '') > (a.semGm || '')) { o.semG = x.semG; o.semGm = x.semGm; }
    o.semY = uniao(a.semY, x.semY); o.semCusto = uniao(a.semCusto, x.semCusto);
    if (x.perdMes && o.perdMes && o.perdMes.k === x.perdMes.k) o.perdMes = { k: o.perdMes.k, n: juntaNum(o.perdMes.n, x.perdMes.n, somar) };
    else if (x.perdMes && (!o.perdMes || x.perdMes.k > o.perdMes.k)) o.perdMes = x.perdMes;

    var pendurados = {};
    o.box.forEach(function (q) { if (q.hang != null) pendurados[q.hang] = 1; });
    (x.box || []).forEach(function (q) {
      if (!somar && o.box.some(function (y) { return y.id === q.id && y.t === q.t; })) { novosVasos[q.id] = q.id; return; }
      var vaso = copia(q), usado = (x.plantas || []).some(function (p) { return p.bid === q.id; });
      vaso.id = bid++; novosVasos[q.id] = vaso.id;
      if (vaso.hang != null && !pendurados[vaso.hang]) pendurados[vaso.hang] = 1;
      else if (vaso.hang != null && !usado) { o.estoque.push({ t: vaso.t, k: vaso.k }); return; }
      else { // sem posição: a Estufa coloca sozinha no chão
        delete vaso.hang; delete vaso.x; delete vaso.y; delete vaso.on; delete vaso.fl; vaso.c = -99; vaso.r = 0;
      }
      o.box.push(vaso);
    });
    (x.plantas || []).forEach(function (p) {
      if (!somar && o.plantas.some(function (y) { return y.nid === p.nid && y.id === p.id; })) return;
      var q = copia(p); q.nid = nid++; novosNid[p.nid] = q.nid; q.bid = novosVasos[p.bid] !== undefined ? novosVasos[p.bid] : p.bid;
      o.plantas.push(q);
    });
    if (o.comp == null && x.comp != null && novosNid[x.comp]) o.comp = novosNid[x.comp];

    var mur = copia(a.mur || {});
    Object.keys(x.mur || {}).forEach(function (id) {
      var m = x.mur[id], d = mur[id];
      if (!d) { d = mur[id] = copia(m); d.lista = (d.lista || []).map(function (e) { return Object.assign({}, e, { mid: nid++ }); }); return; }
      (m.lista || []).forEach(function (e) {
        if (somar || !d.lista.some(function (y) { return y.mid === e.mid; })) d.lista.push(Object.assign({}, e, { mid: somar ? nid++ : e.mid }));
      });
      d.murchou = juntaNum(d.murchou, m.murchou, somar);
      d.renasceu = Math.max(n(d.renasceu), n(m.renasceu)); d.flor = Math.max(n(d.flor), n(m.flor)); d.dir = d.dir || m.dir;
    });
    o.mur = mur;

    var res = (a.reservatorios || []).slice(), outros = x.reservatorios || [];
    if (somar) res = res.concat(outros); else if (outros.length > res.length) res = outros.slice();
    if (a.reservatorios || x.reservatorios) {
      o.reservatorios = res.map(function (r, i) { return Object.assign({}, r, { id: i + 1 }); });
      o.reserva = o.reservatorios.reduce(function (s, r) { return s + n(r.gotas); }, 0);
    }
    var est = (a.estoque || []).slice();
    (x.estoque || []).forEach(function (q) {
      var mesmo = function (y) { return y.t === q.t && y.k === q.k; };
      if (somar || est.filter(mesmo).length < x.estoque.filter(mesmo).length) est.push(q);
    });
    o.estoque = est.concat(o.estoque.slice((a.estoque || []).length));
    o.nid = nid; o.bid = bid;
    return o;
  }

  function chaveItem(q) {
    if (q.kind === 'music') return 'm|' + q.song;
    if (q.kind === 'master') return 'M';
    if (q.kind === 'advent') return 'a|' + q.n + '|' + q.song;
    return null;
  }
  function igual(a, b) {
    return a.kind === b.kind && a.plantId === b.plantId && a.species === b.species && a.type === b.type &&
      a.col === b.col && a.row === b.row && Math.round(a.x || 0) === Math.round(b.x || 0) && Math.round(a.y || 0) === Math.round(b.y || 0);
  }
  function juntarCampo(a, b, somar, cw, cwb) {
    var o = copia(a), id = Math.max(n(a.nextId), 1);
    o.items = o.items || [];
    o.items.forEach(function (q) { id = Math.max(id, n(q.id) + 1); });
    var ocupa = function (q) { return (q.kind === 'plant' || q.kind === 'music' || q.kind === 'master' || q.kind === 'advent') && q.col != null && q.row != null && !q.free; };
    var bate = function (c, r) { return o.items.some(function (y) { return ocupa(y) && Math.abs(y.col - c) < 2 && Math.abs(y.row - r) < 2; }); };
    ((b && b.items) || []).forEach(function (q) {
      var k = chaveItem(q);
      if (k && o.items.some(function (y) { return chaveItem(y) === k; })) return;
      if ((!somar || q.kind === 'deco') && o.items.some(function (y) { return igual(y, q); })) return;
      var it = copia(q);
      if (ocupa(it) && bate(it.col, it.row)) {
        busca: for (var r = 0; r < 240; r += 2) for (var c = 0; c <= 10; c += 2) if (!bate(c, r)) { it.col = c; it.row = r; break busca; }
      }
      var velho = it.id; it.id = id++;
      if (cw && cwb && cwb[velho] != null) cw[it.id] = cwb[velho];
      o.items.push(it);
    });
    o.nextId = id;
    o.flowerCount = juntaNum(a.flowerCount, b && b.flowerCount, somar);
    o.playedSec = juntaNum(a.playedSec, b && b.playedSec, somar);
    o.bonusN = Math.max(n(a.bonusN), n(b && b.bonusN));
    if (b && b.masterTree) o.masterTree = true;
    return o;
  }
  function paraEstante(f) {
    var items = (f.items || []).filter(function (q) { return q.kind !== 'music' && q.kind !== 'master'; });
    return { month: f.month, items: items, stats: { plants: items.filter(function (q) { return q.kind === 'plant'; }).length, eventCollected: false, flowers: f.flowerCount || 0, playedSec: f.playedSec || 0 } };
  }
  function juntarMes(a, b, somar) {
    var f = juntarCampo(Object.assign({ flowerCount: n(a.stats && a.stats.flowers), playedSec: n(a.stats && a.stats.playedSec) }, a),
      Object.assign({ flowerCount: n(b.stats && b.stats.flowers), playedSec: n(b.stats && b.stats.playedSec) }, b), somar);
    var m = paraEstante(f);
    m.stats.eventCollected = !!((a.stats && a.stats.eventCollected) || (b.stats && b.stats.eventCollected));
    return m;
  }

  /* ---------- entrada única dos jardins antigos ---------- */
  function lerJardim(p) {
    var g = { p: p, plant: J(R.getItem(p + PLANT), null), field: J(R.getItem(p + FIELD), null), arq: J(R.getItem(p + ARQ), {}), cw: J(R.getItem(p + 'tw_cw'), {}), log: log(p) };
    if (g.plant && !g.plant.plantas) g.plant = null;
    if (g.field && !g.field.month) g.field = null;
    g.tem = !(plantaVazia(g.plant) && campoVazio(g.field) && !Object.keys(g.arq).length);
    g.peso = !g.tem ? 0 : 1 + soma(g.plant && g.plant.herb) * 10 + ((g.plant && g.plant.plantas) || []).length * 5 +
      ((g.plant && g.plant.box) || []).length * 3 + ((g.field && g.field.items) || []).length + n(g.plant && g.plant.agata) / 50;
    return g;
  }
  function pareceCopia(g, outros) {
    var sem = function (o) { if (!o) return ''; var c = copia(o); delete c.last; delete c.tmax; delete c._t; return S(c); };
    return outros.some(function (h) {
      if (g.log.length && h.log.length) {
        var d = {}; h.log.forEach(function (e) { d[e.d] = 1; });
        if (g.log.filter(function (e) { return d[e.d]; }).length * 2 >= g.log.length) return true;
      }
      return sem(g.plant) === sem(h.plant) && S(g.field && g.field.items) === S(h.field && h.field.items);
    });
  }
  function juntarConq() {
    var c = J(R.getItem('campo:conq'), { claimed: {}, seen: {} });
    Object.keys(PREF).forEach(function (i) {
      var o = J(R.getItem(PREF[i] + 'tw_conq'), null);
      if (o) ['claimed', 'seen'].forEach(function (t) { CONQ.forEach(function (f) { if (o[t] && o[t][f] != null) c[t][f] = Math.max(n(c[t][f]), o[t][f]); }); });
    });
    if (Object.keys(c.claimed).length || Object.keys(c.seen).length) R.setItem('campo:conq', S(c));
  }

  function migrar() {
    var todos = {}, novos = [];
    Object.keys(PREF).forEach(function (i) {
      todos[i] = lerJardim(PREF[i]);
      if (R.getItem('campo:merged:' + i) !== '1' && todos[i].tem) novos.push(i);
    });
    if (!novos.length) return true;
    // cópia bruta antes de qualquer coisa; a primeira nunca é sobrescrita.
    // Se algo falhar, as cópias criadas agora saem (os originais seguem intactos) para não ocupar o espaço do jogo.
    var criadas = [];
    try {
    novos.forEach(function (i) {
      if (R.getItem('campo:backup:' + i) !== null) return;
      var b = {};
      JARDIM.concat(['tw_conq']).forEach(function (k) { var v = R.getItem(PREF[i] + k); if (v !== null) b[k] = v; });
      R.setItem('campo:backup:' + i, S(b));
      criadas.push('campo:backup:' + i);
    });
    novos.sort(function (a, b) { return todos[b].peso - todos[a].peso; });

    var plant = J(R.getItem('campo:' + PLANT), null), field = J(R.getItem('campo:' + FIELD), null);
    var arq = J(R.getItem('campo:' + ARQ), {}), cw = J(R.getItem('campo:tw_cw'), {});
    var vazio = plantaVazia(plant) && campoVazio(field) && !Object.keys(arq).length;
    if (vazio) { plant = null; field = null; }
    var feitos = Object.keys(PREF).filter(function (i) { return R.getItem('campo:merged:' + i) === '1'; }).map(function (i) { return todos[i]; });
    var atual = mes(Date.now());
    if (field && field.month > atual) atual = field.month;
    novos.forEach(function (i) { var f = todos[i].field; if (f && f.month > atual) atual = f.month; });
    var guardar = function (m, somar) { arq[m.month] = arq[m.month] ? juntarMes(arq[m.month], m, somar) : m; };
    if (field && field.month < atual) { guardar(paraEstante(field), true); field = null; }
    var lasts = {};

    novos.forEach(function (i) {
      var g = todos[i], somar = !pareceCopia(g, feitos);
      feitos.push(g);
      if (g.plant) {
        lasts[i] = g.plant.last != null ? g.plant.last : segundos(g.p);
        var pl = copia(g.plant); delete pl.last;
        plant = plant ? juntarPlanta(plant, pl, somar) : pl;
      }
      Object.keys(g.arq).forEach(function (k) {
        var m = g.arq[k]; if (!m || !m.month) return;
        if (arq[k]) arq[k] = juntarMes(arq[k], m, somar); else arq[k] = copia(m);
      });
      var f = g.field; if (!f) return;
      var meu = Math.max(n(f.playedSec), segundos(g.p, f.month));
      f = Object.assign({}, f, { playedSec: meu });
      if (f.month < atual) { guardar(paraEstante(f), somar); return; }
      var marcas = Object.assign({}, f.playedSecBy || {}); marcas[i] = Math.max(n(marcas[i]), meu);
      if (field && somar) { // tempo que este instrumento já tinha posto no jardim comum
        var ja = Math.min(n((field.playedSecBy || {})[i]), meu);
        f.playedSec = meu - ja; f.flowerCount = Math.max(0, n(f.flowerCount) - Math.floor(ja / 300));
      }
      if (!field) {
        field = copia(f); Object.keys(g.cw).forEach(function (k) { cw[k] = Math.max(n(cw[k]), g.cw[k]); });
      } else {
        var antes = field.playedSecBy || {};
        field = juntarCampo(field, f, somar, cw, g.cw);
        marcas = mapaNum(antes, marcas, false);
      }
      field.playedSecBy = marcas;
    });

    var trocas = {};
    if (plant) { plant._t = Date.now(); trocas['campo:' + PLANT] = S(plant); }
    if (field) { field._t = Date.now(); trocas['campo:' + FIELD] = S(field); }
    if (Object.keys(arq).length) trocas['campo:' + ARQ] = S(arq);
    if (Object.keys(cw).length) trocas['campo:tw_cw'] = S(cw);
    trocas['campo:' + MIG] = '1';
    Object.keys(PREF).forEach(function (i) {
      ['tw_master_tree_v78', 'tw_date_max'].forEach(function (k) {
        var v = R.getItem(PREF[i] + k); if (v !== null && !(n(trocas['campo:' + k] || R.getItem('campo:' + k)) >= n(v))) trocas['campo:' + k] = v;
      });
    });
    Object.keys(lasts).forEach(function (i) { trocas['campo:last:' + i] = String(Math.max(n(lasts[i]), n(R.getItem('campo:last:' + i)))); });
    novos.forEach(function (i) { trocas['campo:merged:' + i] = '1'; });

    var antigo = {};
    try {
      Object.keys(trocas).forEach(function (k) { antigo[k] = R.getItem(k); R.setItem(k, trocas[k]); });
      juntarConq();
    } catch (e) {
      Object.keys(antigo).forEach(function (k) { R.removeItem(k); if (antigo[k] !== null) R.setItem(k, antigo[k]); });
      throw e;
    }
    return true;
    } catch (e) {
      criadas.forEach(function (k) { R.removeItem(k); });
      throw e;
    }
  }

  // Sem espaço ou dado estranho na primeira vez: o site funciona como antes, sem o jardim comum.
  try { migrar(); } catch (e) {
    console.error('não consegui juntar os jardins', e);
    if (R.getItem('campo:' + MIG) !== '1') { // se o jardim comum já existe, continua nele
      if (document.head) { var semNuvem = document.createElement('style'); semNuvem.textContent = '#cloudBox,#pfLogin,#pfOut,#pfWho{display:none!important}'; document.head.appendChild(semNuvem); }
      return;
    }
  }

  /* ---------- armazenamento visto pelo jogo ---------- */
  var visto = {}, nuvem = null, recarregando = false;
  function tocando() { try { return !!((typeof st !== 'undefined' && st && st.running) || (window.SHOW && window.SHOW.on)); } catch (e) { return false; } }
  function recarregar() {
    if (recarregando) return; recarregando = true;
    (function tenta() { if (tocando()) setTimeout(tenta, 3000); else location.reload(); })();
  }
  function conferir() { if (Object.keys(visto).some(function (k) { return R.getItem(k) !== visto[k]; })) recarregar(); }
  function dono(k) { return String(k).indexOf(P) === 0 ? String(k).slice(P.length) : null; }
  function ultimo() { var v = R.getItem('campo:last:' + INST); return v === null ? segundos(P) : +v; }
  function semT(s) { var o = J(s, null); if (!o) return s; delete o._t; return S(o); }
  function ler(k) {
    var d = dono(k);
    if (d === 'tw_conq') {
      var meu = R.getItem(k), c = J(R.getItem('campo:conq'), null);
      if (!c) return meu;
      var o = J(meu, {});
      ['claimed', 'seen'].forEach(function (t) { o[t] = o[t] || {}; Object.keys(c[t] || {}).forEach(function (f) { o[t][f] = Math.max(n(o[t][f]), c[t][f]); }); });
      return S(o);
    }
    if (JARDIM.indexOf(d) < 0) return R.getItem(k);
    var v = R.getItem('campo:' + d); visto['campo:' + d] = v;
    if (d === PLANT && v !== null) { var p = J(v, null); if (p) { p.last = ultimo(); delete p._t; return S(p); } }
    return v;
  }
  function gravar(k, v) {
    var d = dono(k); v = String(v);
    if (JARDIM.indexOf(d) >= 0) {
      var c = 'campo:' + d, agora = R.getItem(c);
      if (c in visto && visto[c] !== agora) { recarregar(); return; } // outra página mudou o jardim: não passar por cima
      var pago = null, marcaPago = function () { if (pago !== null) R.setItem('campo:last:' + INST, pago); };
      if (d === PLANT || d === FIELD) {
        var o = J(v, null);
        if (o) {
          if (d === PLANT) {
            if (o.last != null) pago = String(o.last);
            delete o.last;
            var velho = J(agora, null);
            if (velho && !plantaVazia(velho) && plantaVazia(o)) R.setItem('campo:antes-reinicio', agora);
          }
          delete o._t;
          if (agora !== null && semT(agora) === S(o)) { marcaPago(); visto[c] = agora; if (nuvem) nuvem.marcar(); return; }
          o._t = Date.now(); v = S(o);
        }
      }
      R.setItem(c, v); marcaPago(); visto[c] = v;
    } else {
      R.setItem(k, v);
      if (d === 'tw_conq') { try { juntarConq(); } catch (e) {} }
    }
    if (nuvem && d !== null && d !== 'twc_on') nuvem.marcar();
  }
  function lista() {
    var a = [];
    for (var i = 0; i < R.length; i++) {
      var k = R.key(i);
      if (k && k.indexOf('campo:') !== 0 && k.indexOf('cn_') !== 0 && JARDIM.indexOf(dono(k)) < 0) a.push(k);
    }
    JARDIM.forEach(function (k) { if (R.getItem('campo:' + k) !== null) a.push(P + k); });
    return a;
  }
  var W = {
    getItem: ler, setItem: gravar,
    removeItem: function (k) { var d = dono(k); if (JARDIM.indexOf(d) >= 0) { R.removeItem('campo:' + d); visto['campo:' + d] = null; } else R.removeItem(k); },
    key: function (i) { var a = lista(); return i < a.length ? a[i] : null; },
    clear: function () { lista().forEach(function (k) { if (JARDIM.indexOf(dono(k)) < 0) R.removeItem(k); }); }
  };
  Object.defineProperty(W, 'length', { get: function () { return lista().length; } });
  Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return W; } });
  window.addEventListener('pageshow', conferir);
  window.addEventListener('focus', conferir);
  window.addEventListener('storage', conferir);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') conferir(); });

  window.CAMPO = {
    // tempo tocado: cada instrumento soma só o que ainda não tinha somado
    tocado: function (data, mk, seg) {
      var by = data.playedSecBy || (data.playedSecBy = {}), falta = seg - n(by[INST]);
      if (falta > 0) { data.playedSec = n(data.playedSec) + falta; by[INST] = seg; }
      return n(data.playedSec);
    },
    // importar backup de um instrumento não passa por cima do jardim de todos
    protegida: function (k) {
      return JARDIM.indexOf(k) >= 0 && !(plantaVazia(J(R.getItem('campo:' + PLANT), null)) && campoVazio(J(R.getItem('campo:' + FIELD), null)));
    }
  };

  /* ---------- nuvem ---------- */
  function tamanho(o) {
    return 1 + soma(o.herb) * 10 + (o.plantas || []).length * 5 + (o.box || []).length * 3 + (o.estoque || []).length * 3 + n(o.agata) / 50;
  }
  function maisAvancado(a, b) { // true se a tem tudo o que b tem de permanente, e mais
    var m = function (o) { return [soma(o.herb), Object.keys(o.mus || {}).length, n(o.regador), Object.keys(o.evc || {}).length]; };
    var x = m(a), y = m(b);
    return x.every(function (v, i) { return v >= y[i]; }) && x.some(function (v, i) { return v > y[i]; });
  }
  function fundirGeral(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      var vistos = {}, o = [];
      a.concat(b).forEach(function (x) { var k = S(x); if (!vistos[k]) { vistos[k] = 1; o.push(x); } });
      if (o.length && o[0] && o[0].d && o[0].k) o = o.sort(function (x, y) { return x.d - y.d; }).slice(-1500);
      return o;
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      var r = Object.assign({}, a);
      Object.keys(b).forEach(function (k) { r[k] = k in r ? fundirGeral(r[k], b[k]) : b[k]; });
      return r;
    }
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (typeof a === 'boolean') return a || !!b;
    return a;
  }
  function fundir(chave, local, remoto) {
    var a = J(local, null), b = J(remoto, null);
    if (chave.indexOf('campo:last:') === 0 || chave === 'campo:tw_date_max') return String(Math.max(n(local), n(remoto)));
    if (!a || !b) return local;
    if (chave === 'campo:' + PLANT) {
      if (plantaVazia(a) !== plantaVazia(b)) return plantaVazia(a) ? remoto : local;
      var ta = tamanho(a), tb = tamanho(b), maior = ta >= tb * 2 ? a : tb >= ta * 2 ? b : null;
      var base = maior || (maisAvancado(a, b) ? a : maisAvancado(b, a) ? b : (n(b._t) > n(a._t) ? b : a));
      var outro = base === a ? b : a, junto = permanentes(copia(base), outro); // carteira e vasos: os da base, sem somar
      if (maior) { junto.agata = Math.max(n(a.agata), n(b.agata)); junto.gotas = Math.max(n(a.gotas), n(b.gotas)); }
      return S(junto);
    }
    if (chave === 'campo:' + FIELD) {
      if (campoVazio(a) !== campoVazio(b)) return campoVazio(a) ? remoto : local;
      if (a.month !== b.month) return a.month > b.month ? local : remoto;
      var x = n(b._t) > n(a._t) ? b : a, y = x === a ? b : a, r = copia(x), id = n(r.nextId);
      r.items = r.items || [];
      var mesmo = function (z, q) { // o mesmo item, mesmo que tenha sido movido
        return z.id === q.id && z.kind === q.kind && z.plantId === q.plantId && z.species === q.species && z.type === q.type && z.flIndex === q.flIndex;
      };
      (y.items || []).forEach(function (q) {
        var k = chaveItem(q);
        if (r.items.some(function (z) { return k ? chaveItem(z) === k : mesmo(z, q) || igual(z, q); })) return;
        r.items.push(Object.assign({}, q, { id: id++ }));
      });
      r.nextId = id;
      var ax = x.playedSecBy || {}, ay = y.playedSecBy || {};
      r.playedSec = n(x.playedSec) + Object.keys(ay).reduce(function (s, i) { return s + Math.max(0, n(ay[i]) - n(ax[i])); }, 0);
      r.playedSecBy = mapaNum(ax, ay, false);
      r.flowerCount = Math.max(n(x.flowerCount), n(y.flowerCount));
      return S(r);
    }
    if (chave === 'campo:' + ARQ) {
      var o = copia(a);
      Object.keys(b).forEach(function (k) { o[k] = o[k] ? (S(o[k]) === S(b[k]) ? o[k] : juntarMes(o[k], b[k], false)) : b[k]; });
      return S(o);
    }
    if (chave === 'campo:tw_field_antes') return local;
    return S(fundirGeral(a, b));
  }

  function documentos() {
    var d = { campo: JARDIM.filter(function (k) { return k !== ARQ; }).concat(['conq']).map(function (k) { return 'campo:' + k; }), 'campo-arquivo': ['campo:' + ARQ] };
    d[INST] = PROG.concat(PROPRIAS[INST]).map(function (k) { return P + k; }).concat(['campo:last:' + INST]);
    return d;
  }
  // Documento antigo "progresso": só leitura, só na flauta e só num aparelho sem progresso.
  function trazerAntigo(uid, lerDoc) {
    if (INST !== 'tw' || R.getItem('campo:legado') === '1') return Promise.resolve([]);
    var pronto = function (r) { R.setItem('campo:legado', '1'); return r; };
    if (['tw_log', 'tw_stat', 'tw_rank'].some(function (k) { return R.getItem(k) !== null; })) return Promise.resolve(pronto([]));
    return lerDoc(uid, 'tw').then(function (novo) {
      if (novo) return pronto([]);
      return lerDoc(uid, 'progresso').then(function (antigo) {
        var dados = antigo && J(antigo.json, null), feitas = [];
        if (dados) {
          PROG.concat(JARDIM).forEach(function (k) {
            if (typeof dados[k] === 'string' && R.getItem(k) === null) { R.setItem(k, dados[k]); feitas.push(k); }
          });
          migrar();
          // o que já tinha sido pago no tempo antigo não paga de novo
          var pl = J(dados[PLANT], null), pago = pl && pl.last != null ? n(pl.last) : segundos(P);
          R.setItem('campo:last:' + INST, String(Math.max(pago, n(R.getItem('campo:last:' + INST)))));
          feitas.push('campo:last:' + INST);
        }
        return pronto(feitas);
      });
    });
  }

  function ligarNuvem() {
    var $ = function (i) { return document.getElementById(i); };
    var funciona = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!funciona || !window.CampoNuvem) {
      var e = document.createElement('style'); e.textContent = '#cloudBox,#pfLogin,#pfOut,#pfWho{display:none!important}'; document.head.appendChild(e); return;
    }
    var info = function (t) { var x = $('cloudInfo'); if (x) x.textContent = t; };
    function tela() {
      var u = nuvem && nuvem.usuario(), on = !!u;
      window.twUser = on ? { displayName: u.displayName, email: u.email, photoURL: u.photoURL } : null;
      if ($('bLogin')) $('bLogin').style.display = on ? 'none' : '';
      if ($('bLogout')) $('bLogout').style.display = on ? '' : 'none';
      if ($('bSyncNow')) $('bSyncNow').style.display = on ? '' : 'none';
      if ($('cloudUser')) $('cloudUser').textContent = on ? 'Conta conectada: ' + (u.displayName || u.email || '') : '';
      if (window.twPerfilDraw) window.twPerfilDraw();
    }
    nuvem = window.CampoNuvem.criar({
      config: { apiKey: 'AIzaSyB-YO_H80U12CH0R1YLoncpx3XOw_30XX0', authDomain: 'treino-whistle-4c98e.firebaseapp.com', projectId: 'treino-whistle-4c98e', storageBucket: 'treino-whistle-4c98e.firebasestorage.app', messagingSenderId: '4048560687', appId: '1:4048560687:web:0c997e141c41a0a3479cda' },
      documentos: documentos(), fundir: fundir, armazenamento: R, antes: trazerAntigo, maxCopias: 2,
      aoStatus: function (cod, texto) { info(texto); tela(); if (cod === 'ok') W.setItem(P + 'twc_on', '1'); },
      aoAtualizar: recarregar
    });
    window.twCloudMark = nuvem.marcar;
    if ($('bLogin')) $('bLogin').onclick = function () { nuvem.entrar(); };
    if ($('bLogout')) $('bLogout').onclick = function () {
      nuvem.sair().then(function () { W.setItem(P + 'twc_on', '0'); tela(); info('Você saiu. O progresso continua neste aparelho.'); });
    };
    if ($('bSyncNow')) $('bSyncNow').onclick = function () { nuvem.sincronizar(); };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') nuvem.sincronizar(); });
    nuvem.iniciar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarNuvem); else ligarNuvem();
})();
