/* campo-nuvem.js
 * Compartilha chaves do localStorage (o "campo") entre sites e aparelhos, com login Google.
 * O armazenamento local continua sendo a fonte usada offline. Sem configuração, não faz nada.
 *
 * Uso (depois de carregar este arquivo):
 *   var campo = CampoNuvem.criar({
 *     config: CAMPO_CONFIG,            // firebaseConfig; vazio = módulo desligado
 *     documentos: {                    // listas vindas de fora; um documento na nuvem para cada
 *       campo: ['campo:plant', 'campo:field'],
 *       kal: ['kal:tw_rank', 'kal:tw_log']
 *     },                               // (ou chaves: [...], que vira o documento 'campo')
 *     fundir: function (chave, local, remoto) { return textoFundido; },
 *     armazenamento: window.rawLS,     // localStorage SEM o prefixo do site
 *     aoStatus: function (codigo, texto) {},
 *     aoAtualizar: function (chavesAlteradas) {}   // o jogo deve reler ou recarregar
 *   });
 *   campo.iniciar();      // ao abrir a página
 *   campo.entrar();       // no clique do botão
 *   campo.marcar();       // depois de cada gravação do jogo
 */
(function (raiz) {
  'use strict';

  // PLACEHOLDER: preencher com o firebaseConfig do projeto.
  var CONFIG_VAZIA = { apiKey: '', authDomain: '', projectId: '', appId: '' };
  var SDK = 'https://www.gstatic.com/firebasejs/10.14.1/'; // a mesma versão do site da flauta

  function configurada(c) {
    return !!(c && c.apiKey && c.authDomain && c.projectId && c.appId);
  }

  function resumo(s) { // hash curto (FNV-1a) + tamanho
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16) + ':' + s.length;
  }

  function bytes(s) { return new TextEncoder().encode(s).length; }

  // Documentos novos em users/{uid}/dados/. O antigo 'progresso' nunca é gravado.
  function nomeValido(n) { return /^[A-Za-z0-9_-]+$/.test(n) && n !== 'progresso'; }

  function criar(op) {
    op = op || {};
    var config = op.config || CONFIG_VAZIA;
    var documentos = op.documentos || (op.chaves ? { campo: op.chaves } : {});
    var nomes = Object.keys(documentos).filter(function (n) { return documentos[n] && documentos[n].length; });
    if (!nomes.every(nomeValido)) throw new Error('nome de documento inválido');
    var fundir = op.fundir;
    var loja = op.armazenamento || (typeof localStorage !== 'undefined' ? localStorage : null);
    var agora = op.agora || Date.now;
    var maxBytes = op.maxBytes || 900000; // o limite do Firestore é 1 MiB por documento
    var maxCopias = Math.max(2, op.maxCopias || 5);
    var espera = op.espera == null ? 4000 : op.espera;
    var ativo = !!((op.backend || configurada(config)) && loja && nomes.length && typeof fundir === 'function');
    var backend = ativo ? (op.backend || backendFirebase(config, op.sdk || SDK)) : null;
    var usuario = null, timer = null, fila = Promise.resolve(), iniciado = false, parar = null;

    function status(codigo, texto) { if (op.aoStatus) { try { op.aoStatus(codigo, texto); } catch (e) {} } }
    function ler(k) { return loja.getItem(k); }
    function gravar(k, v) { loja.setItem(k, v); }

    // Guarda o valor antigo antes de sobrescrever. A primeira cópia nunca é descartada.
    // Se não couber, lança erro e nada é sobrescrito.
    function copiar(chave, valor) {
      if (valor === null) return;
      var pref = 'cn_copia:' + chave + ':', nomes = [];
      for (var i = 0; i < loja.length; i++) {
        var n = loja.key(i);
        if (n && n.indexOf(pref) === 0) nomes.push(n);
      }
      nomes.sort();
      if (nomes.length && ler(nomes[nomes.length - 1]) === valor) return;
      var ultimo = nomes.length ? Number(nomes[nomes.length - 1].slice(pref.length)) : 0;
      var nome = pref + ('00000000000000' + Math.max(agora(), ultimo + 1)).slice(-14); // sempre em ordem
      gravar(nome, valor);
      if (ler(nome) !== valor) throw new Error('copia_falhou');
      nomes.push(nome);
      while (nomes.length > maxCopias) loja.removeItem(nomes.splice(1, 1)[0]);
    }

    function juntar(chave, local, remoto, base) {
      if (remoto === null) return local;
      if (local === null) return remoto;
      if (local === remoto) return local;
      if (base && resumo(local) === base) return remoto;  // só o outro lado mudou
      if (base && resumo(remoto) === base) return local;  // só este lado mudou
      var r = fundir(chave, local, remoto);
      if (typeof r !== 'string') throw new Error('fusao_invalida');
      return r;
    }

    // Um documento é sincronizado por inteiro: ou todas as chaves dele mudam, ou nenhuma.
    function umDocumento(uid, nome) {
      var chaves = documentos[nome];
      var lido = {}, base = {}, final = {};
      chaves.forEach(function (k) { lido[k] = ler(k); base[k] = ler('cn_base:' + uid + ':' + k); });
      // A função pode ser repetida pelo banco: não grava nada local aqui dentro.
      return backend.transacao(uid, nome, function (doc) {
        var remotos = (doc && doc.valores) || {};
        var valores = Object.assign({}, remotos), mudou = false; // preserva chaves que este site não pediu
        chaves.forEach(function (k) {
          var remoto = typeof remotos[k] === 'string' ? remotos[k] : null;
          final[k] = juntar(k, lido[k], remoto, base[k]);
          if (final[k] !== null && final[k] !== remoto) { valores[k] = final[k]; mudou = true; }
        });
        if (!mudou) return null;
        if (bytes(JSON.stringify(valores)) > maxBytes) throw new Error('grande_demais');
        return { valores: valores, ts: agora() };
      }).then(function () {
        if (!usuario || usuario.uid !== uid) return [];
        var trocas = [], repetir = false;
        chaves.forEach(function (k) {
          if (final[k] === null) return;
          var atual = ler(k), novo = final[k];
          if (atual !== lido[k]) { // o jogo gravou enquanto a rede respondia
            if (atual !== null) novo = juntar(k, atual, final[k], lido[k] === null ? null : resumo(lido[k]));
            if (novo !== final[k]) repetir = true;
          }
          if (novo !== atual) trocas.push({ chave: k, antes: atual, depois: novo });
        });
        trocas.forEach(function (t) { copiar(t.chave, t.antes); }); // todas as cópias antes de qualquer troca
        var feitas = [];
        try {
          trocas.forEach(function (t) { gravar(t.chave, t.depois); feitas.push(t); });
        } catch (e) { // sem espaço no meio: volta o que já foi trocado
          feitas.forEach(function (t) {
            if (t.antes === null) loja.removeItem(t.chave);
            else { loja.removeItem(t.chave); gravar(t.chave, t.antes); }
          });
          throw e;
        }
        chaves.forEach(function (k) { if (final[k] !== null) gravar('cn_base:' + uid + ':' + k, resumo(final[k])); });
        if (repetir) marcar();
        return trocas.map(function (t) { return t.chave; });
      });
    }

    function rodada(aceitarOutraConta) {
      if (!usuario) return Promise.resolve({ ok: false, motivo: 'sem_login' });
      var uid = usuario.uid;
      var alteradas = [], erros = [];
      try {
        var dono = ler('cn_dono');
        if (dono && dono !== uid && !aceitarOutraConta) {
          status('outra_conta', 'Este aparelho tem o campo de outra conta. Nada foi misturado.');
          return Promise.resolve({ ok: false, motivo: 'outra_conta' });
        }
        gravar('cn_dono', uid);
      } catch (e) {
        status('erro', 'Não consegui usar o armazenamento deste aparelho.');
        return Promise.resolve({ ok: false, motivo: 'armazenamento' });
      }
      status('sincronizando', 'Sincronizando o campo...');
      // antes(uid, ler): traz dados de documentos antigos, só com leitura
      var inicio = op.antes ? op.antes(uid, function (u, id) { return backend.ler(u, id); }) : Promise.resolve([]);
      return inicio.then(function (m) { alteradas.push.apply(alteradas, m || []); }, function (e) {
        erros.push({ documento: 'antigo', erro: (e && (e.code || e.message)) || String(e) });
        return Promise.reject(e);
      }).then(function () { return nomes.reduce(function (p, nome) {
        return p.then(function () {
          return umDocumento(uid, nome).then(
            function (m) { alteradas.push.apply(alteradas, m); },
            function (e) { erros.push({ documento: nome, erro: (e && (e.code || e.message)) || String(e) }); });
        });
      }, Promise.resolve()); }).catch(function () {}).then(function () {
        if (erros.length) status('erro', 'Não consegui sincronizar agora (' + erros[0].erro + '). O campo continua salvo neste aparelho.');
        else status('ok', 'Campo sincronizado.');
        if (alteradas.length && op.aoAtualizar) op.aoAtualizar(alteradas);
        return { ok: !erros.length, alteradas: alteradas, erros: erros };
      });
    }

    function sincronizar(o) { // uma rodada por vez
      if (!ativo) return Promise.resolve({ ok: false, motivo: 'desligado' });
      var p = fila.then(function () { return rodada(!!(o && o.aceitarOutraConta)); });
      fila = p.catch(function () {});
      return p;
    }

    function marcar() {
      if (!ativo || !usuario) return;
      clearTimeout(timer);
      timer = setTimeout(function () { sincronizar(); }, espera);
    }

    function iniciar() {
      if (!ativo || iniciado) return Promise.resolve(ativo);
      iniciado = true;
      return backend.preparar().then(function () {
        parar = backend.aoMudarUsuario(function (u) {
          usuario = u || null;
          if (usuario) sincronizar(); else status('desconectado', 'Sem conta conectada.');
        });
        return true;
      }).catch(function () {
        iniciado = false;
        status('sem_conexao', 'Sem conexão com a nuvem. O campo continua neste aparelho.');
        return false;
      });
    }

    function entrar() {
      if (!ativo) return Promise.resolve(false);
      // A janela precisa abrir no próprio clique; por isso o SDK é carregado antes, em iniciar().
      if (!backend.pronto()) {
        iniciar();
        status('carregando', 'Ainda carregando. Toque de novo em alguns segundos.');
        return Promise.resolve(false);
      }
      return backend.entrar().then(function () { return true; }, function (e) {
        var c = (e && e.code) || '';
        status('erro_login',
          c === 'auth/popup-blocked' ? 'O navegador bloqueou a janela de login. Permita pop-ups e tente de novo.' :
          c === 'auth/unauthorized-domain' ? 'Este endereço não está autorizado no Firebase.' :
          c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' ? 'Login cancelado.' :
          'Não consegui entrar (' + (c || (e && e.message) || 'erro') + ').');
        return false;
      });
    }

    function sair() {
      if (!ativo) return Promise.resolve();
      clearTimeout(timer);
      usuario = null;
      return backend.sair(); // não apaga nada do aparelho
    }

    return {
      ativo: ativo,
      iniciar: iniciar, entrar: entrar, sair: sair,
      sincronizar: sincronizar, marcar: marcar,
      usuario: function () { return usuario; },
      desligar: function () { clearTimeout(timer); if (parar) parar(); parar = null; iniciado = false; }
    };
  }

  function backendFirebase(config, base) {
    var f = null, carregando = null;
    return {
      pronto: function () { return !!f; },
      preparar: function () {
        if (!carregando) {
          carregando = Promise.all([
            import(base + 'firebase-app.js'),
            import(base + 'firebase-auth.js'),
            import(base + 'firebase-firestore.js')
          ]).then(function (m) {
            var a = m[0], au = m[1], fs = m[2];
            // reaproveita o app já criado pelo site (a flauta cria o dela)
            var app = a.getApps().length ? a.getApp() : a.initializeApp(config);
            f = { au: au, fs: fs, auth: au.getAuth(app), db: fs.getFirestore(app) };
          }).catch(function (e) { carregando = null; throw e; });
        }
        return carregando;
      },
      aoMudarUsuario: function (cb) { return f.au.onAuthStateChanged(f.auth, cb); },
      entrar: function () { return f.au.signInWithPopup(f.auth, new f.au.GoogleAuthProvider()); },
      sair: function () { return f ? f.au.signOut(f.auth) : Promise.resolve(); },
      ler: function (uid, id) {
        return f.fs.getDoc(f.fs.doc(f.db, 'users', uid, 'dados', id)).then(function (s) { return s.exists() ? s.data() : null; });
      },
      transacao: function (uid, id, fn) {
        var ref = f.fs.doc(f.db, 'users', uid, 'dados', id);
        return f.fs.runTransaction(f.db, function (t) {
          return t.get(ref).then(function (s) {
            var novo = fn(s.exists() ? s.data() : null);
            if (novo) t.set(ref, novo);
          });
        });
      }
    };
  }

  var api = { criar: criar, configurada: configurada, CONFIG_VAZIA: CONFIG_VAZIA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.CampoNuvem = api;
})(typeof window !== 'undefined' ? window : this);
