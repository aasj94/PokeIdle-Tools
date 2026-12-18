/*
 * PokeIdle Tools by Ateforp - compra de Pokémon no Mercado (RMT) (mundo da página).
 *
 * Duas funções, separadas da compra de itens:
 *   1) Compra automática por filtros (regras): P (potência), IV (soma), Q (qualidade), N (nota), preço máximo,
 *      espécie e shiny. Cada regra pode exigir TODOS os critérios (E) ou QUALQUER UM (OU). O preço máximo
 *      vale sempre. Anúncio que bate numa regra e ainda está em retenção é agendado para o instante da liberação.
 *   2) Compra Imediata: o usuário escolhe um anúncio específico que está em retenção; a extensão acompanha o
 *      tempo e manda o pedido no instante em que ele é liberado.
 *
 * Protocolo observado no jogo (somente o que o jogador já faz pela tela):
 *   lista:    {"t":"market.listar","tipo":"pokemon","moeda":"gold","ordem":"recentes","pagina":0 (a primeira página é 0),"precoMax":"..",...}
 *   resposta: {"t":"market","aba":"vitrine","total":N,"pagina":P,"porPagina":24,"linhas":[ {id, vendedor, pokemonId, qtd,
 *             ficha:{nome,level,shiny,ivTotal,quality,nota,potencia,speciesId,...}, preco, moeda, estado:"aberto",
 *             criadoEm, compravelEm (fim da retenção), expiraEm } ]}
 *   comprar:  {"t":"market.comprar","id":<anuncio>,"qtd":1,"preco":<preco>,"moeda":"gold","sorteioUi":1}
 * Q e N chegam como decimais (1.717 / 3.694) e o painel usa milésimos (1717 / 3694), como na Venda automática.
 * Desligado por padrão. Não tenta contornar o anti-bot: se o jogo pedir verificação, desliga e avisa.
 */
(() => {
  'use strict';
  if (window.__ateforpRmtPoke) return;
  window.__ateforpRmtPoke = true;

  const RMT_VERSAO = '2.4.18'; // atualizado a cada versão; a tela compara com a dela e avisa se a aba do jogo ficou com o script antigo
  const CH = 'ateforp-rmtpoke';
  const CHAVE = 'ateforp_rmtpoke';
  const BUS = window.__PM_BUS;
  const getWs = () => (BUS && BUS.ws ? BUS.ws() : null);

  const INTERVALO_CONSULTA = 2.5;     // s entre páginas da Consulta/Compra Imediata feita pela pessoa (se o jogo reclamar, a penalidade automática aumenta)
  const INTERVALO_MIN = 4;            // s entre consultas (o jogo recusa pedidos muito seguidos)
  const COOLDOWN_ANUNCIO = 20000;     // não pede o mesmo anúncio de novo antes disso
  const CONFIRMA_MS = 14000;          // espera pela confirmação da compra
  const RETENTA_MS = 350;             // intervalo entre novas tentativas se o jogo recusar na hora da liberação
  const MAX_TENTATIVAS = 4;
  const REFRESCO_MS = 9000;           // antes da liberação, confere de novo o preço do anúncio escolhido

  // ---------- configuração ----------
  const PADRAO = { manter: { regras: false, regrasAtivo: false, imed: false, imedAtivo: false, imedLimite: 5 }, intervaloS: 5, antecipaMs: 0, regras: [], renova: [], renAtivo: false, renTotal: 0, limpaFav: { ativo: false, intervaloMin: 30, permanece: true }, agenda: { ativo: false, dias: 7, renovarAoPostar: true, permanece: true, fila: [] }, apoiar: { ativo: false, permanece: true, nicks: [], intervaloMin: 2, paginas: 15, feitos: [] }, simular: false };
  let cfg = JSON.parse(JSON.stringify(PADRAO));
  // (pesoShiny: opção removida da tela; o shiny segue o anúncio e regras antigas com 'com'/'sem' voltam ao normal)
  const notaPeso = (v) => { const n = num(v); return n == null ? null : (n > 10 ? n / 1000 : n); }; // aceita 4.1 ou 4100 (milésimos, como o campo Nota do servidor)
  const num = (v) => (v === null || v === '' || v === undefined || !isFinite(Number(v)) ? null : Number(v));
  function normRegra(r) {
    r = r || {};
    return {
      id: String(r.id || 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1000)),
      nome: String(r.nome || '').slice(0, 40),
      ativo: r.ativo !== false,
      especie: String(r.especie || '').slice(0, 40),
      modo: r.modo === 'ou' ? 'ou' : 'e',
      outland: r.outland === 'incluir' || r.outland === 'so' ? r.outland : 'omitir',
      p: num(r.p), iv: num(r.iv), q: num(r.q), n: num(r.n), nivMin: num(r.nivMin), nivMax: num(r.nivMax),
      ivs: { hp: num(r.ivs && r.ivs.hp), atk: num(r.ivs && r.ivs.atk), def: num(r.ivs && r.ivs.def), spAtk: num(r.ivs && r.ivs.spAtk), spDef: num(r.ivs && r.ivs.spDef), speed: num(r.ivs && r.ivs.speed) },
      pMax: num(r.pMax), ivMax: num(r.ivMax), qMax: num(r.qMax), nMax: num(r.nMax), bstMin: num(r.bstMin), bstMax: num(r.bstMax),
      ivsMax: { hp: num(r.ivsMax && r.ivsMax.hp), atk: num(r.ivsMax && r.ivsMax.atk), def: num(r.ivsMax && r.ivsMax.def), spAtk: num(r.ivsMax && r.ivsMax.spAtk), spDef: num(r.ivsMax && r.ivsMax.spDef), speed: num(r.ivsMax && r.ivsMax.speed) },
      pesoMin: { hp: num(r.pesoMin && r.pesoMin.hp), atk: num(r.pesoMin && r.pesoMin.atk), def: num(r.pesoMin && r.pesoMin.def), spAtk: num(r.pesoMin && r.pesoMin.spAtk), spDef: num(r.pesoMin && r.pesoMin.spDef), speed: num(r.pesoMin && r.pesoMin.speed) },
      pesoMax: { hp: num(r.pesoMax && r.pesoMax.hp), atk: num(r.pesoMax && r.pesoMax.atk), def: num(r.pesoMax && r.pesoMax.def), spAtk: num(r.pesoMax && r.pesoMax.spAtk), spDef: num(r.pesoMax && r.pesoMax.spDef), speed: num(r.pesoMax && r.pesoMax.speed) },
      pesoValMin: { hp: num(r.pesoValMin && r.pesoValMin.hp), atk: num(r.pesoValMin && r.pesoValMin.atk), def: num(r.pesoValMin && r.pesoValMin.def), spAtk: num(r.pesoValMin && r.pesoValMin.spAtk), spDef: num(r.pesoValMin && r.pesoValMin.spDef), speed: num(r.pesoValMin && r.pesoValMin.speed) },
      pesoValMax: { hp: num(r.pesoValMax && r.pesoValMax.hp), atk: num(r.pesoValMax && r.pesoValMax.atk), def: num(r.pesoValMax && r.pesoValMax.def), spAtk: num(r.pesoValMax && r.pesoValMax.spAtk), spDef: num(r.pesoValMax && r.pesoValMax.spDef), speed: num(r.pesoValMax && r.pesoValMax.speed) },
      pesoLider: ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'].includes(r.pesoLider) ? r.pesoLider : '', pesoFase: ['atual', 'final', 'qualquer'].includes(r.pesoFase) ? r.pesoFase : (r.pesoEvo ? 'final' : 'atual'), pesoShiny: '', pesoSemMega: !!r.pesoSemMega, pesoNotaMin: notaPeso(r.pesoNotaMin), pesoNotaMax: notaPeso(r.pesoNotaMax), pesoEtMin: num(r.pesoEtMin), pesoEtMax: num(r.pesoEtMax),
      precoMin: Math.max(0, Math.floor(num(r.precoMin) || 0)), precoMinOrb: Math.max(0, Math.floor(num(r.precoMinOrb) || 0)),
      shiny: !!r.shiny, mega: !!r.mega, lendario: !!r.lendario, zmove: !!r.zmove, tmAoe: !!r.tmAoe,
      usaGold: r.usaGold !== false, usaOrb: !!r.usaOrb,
      precoMax: Math.max(0, Math.floor(num(r.precoMax) || 0)),
      precoMaxOrb: Math.max(0, Math.floor(num(r.precoMaxOrb) || 0)),
      qtd: Math.max(1, Math.min(999, Math.floor(num(r.qtd) || 1))),
      comprados: Math.max(0, Math.floor(num(r.comprados) || 0))
    };
  }
  function normRen(r) {
    r = r || {};
    const i = (v) => { const n = num(v); return n == null ? 0 : Math.floor(n); };
    return {
      id: i(r.id), nome: String(r.nome || '').slice(0, 40), a: i(r.a), b: i(r.b),
      intervaloMin: Math.max(30, Math.min(1440, i(r.intervaloMin) || 30)), ativo: r.ativo !== false,
      renovacoes: Math.max(0, i(r.renovacoes)), ultima: Math.max(0, i(r.ultima))
    };
  }
  const renValida = (r) => r.ativo && r.id > 0 && r.a >= 2 && r.b >= 2 && r.a !== r.b;
  function normAgenda(a) {
    a = a || {};
    const i = (v) => { const n = num(v); return n == null ? 0 : Math.floor(n); };
    const fila = [];
    for (const x of Array.isArray(a.fila) ? a.fila : []) {
      const pid = i(x && x.pid); if (!pid || fila.some((y) => y.pid === pid)) continue;
      fila.push({ pid, nome: String((x && x.nome) || '').slice(0, 60), level: i(x.level), pronto: x.pronto ? 1 : 0, iv: i(x.iv), q: Number(x.q) || 0, n: Number(x.n) || 0, p: i(x.p), sh: x.sh ? 1 : 0, moeda: x.moeda === 'orb' ? 'orb' : 'gold', preco: i(x.preco) >= (x.moeda === 'orb' ? 1 : 2) ? i(x.preco) : 0, a: i(x.a), b: i(x.b), intervaloMin: Math.max(30, Math.min(1440, i(x.intervaloMin) || 30)), estado: ['fila', 'postado', 'recusado'].includes(x.estado) ? x.estado : 'fila', msg: String(x.msg || '').slice(0, 160), em: i(x.em), tent: Math.min(3, i(x.tent)) });
      if (fila.length >= 300) break;
    }
    const dias = i(a.dias);
    const esp = i(a.espera);
    return { ativo: !!a.ativo, dias: dias >= 1 && dias <= 30 ? dias : 7, espera: esp >= 5 && esp <= 600 ? esp : 30, renovarAoPostar: a.renovarAoPostar !== false, permanece: a.permanece !== false, fila };
  }
  function normApoiar(a) {
    a = a || {};
    const nicks = []; for (const n of Array.isArray(a.nicks) ? a.nicks : []) { const s = String(n || '').trim().slice(0, 40); if (s && !nicks.some((x) => x.toLowerCase() === s.toLowerCase())) nicks.push(s); if (nicks.length >= 100) break; }
    const im = num(a.intervaloMin), pg = num(a.paginas);
    return { ativo: !!a.ativo, permanece: a.permanece !== false, nicks, intervaloMin: im >= 1 && im <= 120 ? im : 2, paginas: pg >= 1 && pg <= 15 ? Math.floor(pg) : 15, feitos: (Array.isArray(a.feitos) ? a.feitos : []).map(Number).filter((x) => x > 0).slice(-1500) };
  }
  function normLimpaFav(a) {
    a = a || {}; const im = num(a.intervaloMin);
    return { ativo: !!a.ativo, intervaloMin: im >= 5 && im <= 1440 ? Math.floor(im) : 30, permanece: a.permanece !== false };
  }
  function normCfg(c) {
    const o = JSON.parse(JSON.stringify(PADRAO));
    c = c || {};
    if (num(c.intervaloS) >= INTERVALO_MIN && num(c.intervaloS) <= 600) o.intervaloS = num(c.intervaloS);
    if (num(c.antecipaMs) >= 0 && num(c.antecipaMs) <= 1000) o.antecipaMs = Math.floor(num(c.antecipaMs));
    if (Array.isArray(c.regras)) o.regras = c.regras.slice(0, 20).map(normRegra);
    if (Array.isArray(c.renova)) o.renova = c.renova.slice(0, 200).map(normRen);
    o.renAtivo = !!c.renAtivo;
    o.renTotal = Math.max(0, Math.floor(Number(c.renTotal) || 0));
    o.apoiar = normApoiar(c.apoiar);
    o.limpaFav = normLimpaFav(c.limpaFav);
    o.agenda = normAgenda(c.agenda);
    { const mt = c.manter || {}; o.manter = { regras: !!mt.regras, regrasAtivo: !!mt.regrasAtivo, imed: !!mt.imed, imedAtivo: !!mt.imedAtivo, imedLimite: Math.max(1, Math.min(100, Math.floor(num(mt.imedLimite) || 5))) }; }
    return o;
  }
  try { const c = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (c) cfg = normCfg(c); } catch (e) { /* ignora */ }
  const precarregaPeso = () => { try { if (cfg.regras.some((x) => x.ativo && temPeso(x))) PESO.carregar(); } catch (e) { /* ignora */ } };
  // grava a configuração no máximo uma vez a cada 300 ms (antes, cada clique/edição serializava tudo na hora) e ao fechar a página
  let salvarT = 0;
  const salvarAgora = () => { if (salvarT) { clearTimeout(salvarT); salvarT = 0; } try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch (e) { /* ignora */ } };
  const salvar = () => { if (!salvarT) salvarT = setTimeout(salvarAgora, 300); };
  window.addEventListener('pagehide', () => { if (salvarT) salvarAgora(); });

  // ---------- estado ----------
  // por padrão fica desligado depois de recarregar a página; com "manter ligada" (Regras / Compra Imediata) volta como estava
  let ativo = !!(cfg.manter && cfg.manter.regras && cfg.manter.regrasAtivo);
  let lider = true;
  const S = { msg: 'Desligado.', consultas: 0, vistos: 0, pedidos: 0, comprados: 0, falhas: 0, ultConsulta: 0, limites: 0 };
  let hist = [];                      // compras tentadas (guardadas no navegador)
  try { const h = JSON.parse(localStorage.getItem(CHAVE + '_hist') || '[]'); if (Array.isArray(h)) hist = h.slice(0, 100); } catch (e) { /* ignora */ }
  const salvarHist = () => { try { localStorage.setItem(CHAVE + '_hist', JSON.stringify(hist.slice(0, 100))); } catch (e) { /* ignora */ } };
  let logs = [];                      // registro detalhado (guardado no navegador)
  try { const l = JSON.parse(localStorage.getItem(CHAVE + '_log') || '[]'); if (Array.isArray(l)) logs = l.slice(-200); } catch (e) { /* ignora */ }
  let logSujo = false;
  // cada consulta vira uma linha própria, com o horário
  function logConsulta(msg, lvl) { log(msg, lvl); }
  function log(msg, lvl) {
    logs.push({ t: Date.now(), lvl: lvl || 'info', msg: String(msg).slice(0, 400) });
    if (logs.length > 200) logs.shift();
    logSujo = true; sujo = true;
  }
  setInterval(() => { if (logSujo) { logSujo = false; try { localStorage.setItem(CHAVE + '_log', JSON.stringify(logs)); } catch (e) { /* ignora */ } } }, 3000);
  const alvos = new Map();            // id do anúncio -> alvo agendado (Compra Imediata ou regra)
  const simVistos = new Set();
  const tentado = new Map();          // id do anúncio -> quando foi pedido
  let busca = { rows: [], em: 0, carregando: false, total: 0, msg: '' };
  let cons = { rows: [], carregando: false, total: 0, msg: '', em: 0, regra: null, pag: 0, pags: 0, extra: null, voo: new Map(), feitas: new Set(), refaz: [], tentP: {}, perdidas: 0, prox: 0, lote: 5 };
  let fila = [];                      // consultas pendentes da busca da tela
  let rotor = 0;
  let ultReq = 0, penalidade = 0, limitesRec = [], pausaRl = 0, pausasRl = [];
  let offsetAmostras = [], offset = 0;
  let sujo = true, ultEmit = 0;
  let pendConsulta = null;            // { tipo:'regra'|'busca'|'refresco', em }

  const agora = () => Date.now() + offset;       // relógio do servidor
  const eng = () => (window.__pokeAuto && window.__pokeAuto.S) || null;
  const milesimos = (v) => Math.round((Number(v) || 0) * 1000);
  const nomeNorm = (n) => String(n || '').toLowerCase().replace(/[-_]/g, ' ').trim();
  const fmtN = (n) => Number(n || 0).toLocaleString('pt-BR');

  function ln(l) {
    const f = l.ficha || {};
    const o = {
      id: l.id, pokemonId: l.pokemonId, nome: f.nome || '?', level: f.level || 0, shiny: !!f.shiny, speciesId: f.speciesId || 0,
      vendedor: l.vendedor || '', preco: Number(l.preco) || 0, moeda: l.moeda || 'gold', estado: l.estado || '', mega: f.mega == null && f.isMega == null ? null : !!(f.mega || f.isMega), lendario: f.lendario == null && f.legendary == null && f.isLendario == null ? null : !!(f.lendario || f.legendary || f.isLendario),
      compravelEm: Number(l.compravelEm) || 0, expiraEm: Number(l.expiraEm) || 0, criadoEm: Number(l.criadoEm) || 0,
      ivs: { hp: Number(f.ivs && f.ivs.hp), atk: Number(f.ivs && f.ivs.atk), def: Number(f.ivs && f.ivs.def), spAtk: Number(f.ivs && f.ivs.spAtk), spDef: Number(f.ivs && f.ivs.spDef), speed: Number(f.ivs && f.ivs.speed) },
      p: Number(f.potencia) || 0, iv: Number(f.ivTotal) || 0, q: milesimos(f.quality), n: milesimos(f.nota),
      zmove: f.tmElemental == null ? null : !!f.tmElemental, tmAoe: f.tmAoe == null ? null : !!f.tmAoe
    };
    Object.defineProperty(o, '_f', { value: f, enumerable: false }); // ficha original, para o cálculo do peso (não vai para a tela)
    return o;
  }

  const ordemOk = (v) => (v === 'baratos' || v === 'caros' ? v : 'recentes');
  const IMED = { ativo: !!(cfg.manter && cfg.manter.imed && cfg.manter.imedAtivo), limite: (cfg.manter && cfg.manter.imed && cfg.manter.imedLimite) || 5, comprados: 0 };

  // ---------- regras ----------
  const IVS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  // <PESO>
  // "Peso stat": fatia de cada stat na "soma de nascimento" do Pokémon (a mesma conta da Calculadora do jogo). O anúncio não traz isso e o servidor
  // não filtra por isso: a extensão calcula aqui, usando o próprio código (/shared/*.mjs) e o catálogo de espécies (/assets/creatures*.json) do jogo,
  // então o resultado é idêntico ao da Calculadora e acompanha as atualizações do jogo. Se o carregamento falhar, a regra com peso não compra (e avisa no registro).
  const PESO = (() => {
    const st = { estado: 'novo', erro: '', M: null, formas: new Map(), memo: new Map() };
    const carregador = () => {
      const O = location.origin;
      const imp = (n) => import(O + '/shared/' + n + '.mjs');
      const get = (u) => fetch(O + '/assets/' + u + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      return Promise.all([imp('nota-pokemon'), imp('potencial-nota'), imp('megas'), imp('refino-stats'), imp('linhagem-nota'), get('creatures'), get('creatures-novos'), get('creatures-outland-novos'), get('creatures-formas')]).then(([nota, pot, megas, ref, lin, a, b, c, d]) => {
        if (!a || !Array.isArray(a.creatures)) throw new Error('catálogo de espécies indisponível');
        const lista = [];
        for (const j of [a, b, c, d]) if (j && Array.isArray(j.creatures)) for (const x of j.creatures) lista.push(Object.assign({}, x));
        const mapa = new Map(); for (const x of lista) mapa.set(x.pokeId, x);
        for (const e of megas.criarEspeciesMega(lista)) { lista.push(e); mapa.set(e.pokeId, e); }
        lin.anotarLinhagemDaNota(lista, (id) => mapa.get(id), megas.elosMegaDaNota(lista));
        return { nota, pot, megas, ref, mapa };
      });
    };
    function carregar() {
      if (st.estado !== 'novo') return;
      st.estado = 'carregando';
      Promise.resolve().then(() => (window.__ateforpPesoCarregador || carregador)()).then((m) => { st.M = m; st.estado = 'ok'; }).catch((e) => { st.estado = 'erro'; st.erro = String((e && e.message) || e).slice(0, 120); });
    }
    // linha evolutiva do Pokémon: antecessores, a espécie atual e os descendentes (seguindo evolvesToId), mais formas finais ramificadas e Megas
    function linha(sid, semMega) {
      const k = sid + (semMega ? 's' : ''); let r = st.formas.get(k); if (r) return r;
      const { mapa, pot, megas } = st.M; const cur = mapa.get(sid);
      r = null;
      if (cur) {
        if (!st.pais) { st.pais = new Map(); for (const x of mapa.values()) if (x.evolvesToId && !st.pais.has(x.evolvesToId) && !megas.isMegaPokeId(x.pokeId)) st.pais.set(x.evolvesToId, x); }
        const antes = []; for (let x = st.pais.get(sid), n = 0; x && n < 6; x = st.pais.get(x.pokeId), n++) antes.unshift(x);
        const depois = []; for (let x = mapa.get(cur.evolvesToId), n = 0; x && n < 6; x = mapa.get(x.evolvesToId), n++) depois.push(x);
        let fin = []; try { fin = pot.formasFinaisDaEspecie(cur, (id) => mapa.get(id)) || []; } catch (e) { fin = []; }
        const temMega = fin.some((x) => megas.isMegaPokeId(x.pokeId));
        if (semMega) fin = fin.filter((x) => !megas.isMegaPokeId(x.pokeId));
        if (!fin.length) fin = depois.length ? [depois[depois.length - 1]] : [cur];
        const estagios = antes.concat([cur], depois); const ia = antes.length;
        for (const x of fin) if (!estagios.includes(x)) estagios.push(x);
        r = { estagios, ia, fin: fin.map((x) => estagios.indexOf(x)), etapas: Math.max(depois.length, fin.some((x) => x !== cur && !megas.isMegaPokeId(x.pokeId)) ? 1 : 0) + (temMega && !semMega ? 1 : 0) };
      }
      st.formas.set(k, r || { vazio: true }); return r || { vazio: true };
    }
    // f = "ficha" do anúncio; o = { semMega: ignorar Mega, shiny: '' (como está) | 'com' | 'sem' }. Calcula o peso em cada fase da linha evolutiva.
    function calcular(f, o) {
      if (st.estado !== 'ok' || !f) return null;
      const mk = (f.id != null ? f.id : '') + ':' + (o.semMega ? 1 : 0) + (o.shiny || '');
      if (f.id != null && st.memo.has(mk)) return st.memo.get(mk);
      let res = null;
      try {
        const { nota, ref, megas } = st.M; const L = linha(Number(f.speciesId), !!o.semMega);
        if (!L.vazio) {
          const g = o.shiny ? Object.assign({}, f, { shiny: o.shiny === 'com' }) : f;
          const est = L.estagios.map((x) => {
            const n = nota.notaDePokemon(g, x);
            const fat = nota.fatiasNascimentoPorStat({ ivs: g.ivs, qualidade: Number(g.quality) || 1, potencia: g.potencia, shiny: !!g.shiny, bases: ref.basesComRefino(x, g.refino) });
            const pct = {}; for (const y of fat) pct[y.key] = Math.round(y.pct * 1000) / 10;
            const val = {}; for (const y of fat) val[y.key] = Math.round(Number(y.valor)); return { forma: x.name, mega: !!megas.isMegaPokeId(x.pokeId), nota: n, pct, val, lider: fat[0].key };
          });
          let fi = L.fin[0]; for (const i of L.fin) if (est[i].nota != null && (est[fi].nota == null || est[i].nota > est[fi].nota)) fi = i;
          const qual = []; for (let i = L.ia; i < est.length; i++) qual.push(i);
          res = { est, atual: L.ia, final: fi, qualquer: qual, etapas: L.etapas };
        }
      } catch (e) { res = null; }
      if (f.id != null) { if (st.memo.size > 3000) st.memo.clear(); st.memo.set(mk, res); }
      return res;
    }
    return { carregar, calcular, estado: () => st.estado, erro: () => st.erro };
  })();
  // </PESO>
  const temPeso = (r) => !!(r.pesoLider || r.pesoEtMin != null || r.pesoEtMax != null || r.pesoNotaMin != null || r.pesoNotaMax != null || IVS.some((k) => (r.pesoMin && r.pesoMin[k] != null) || (r.pesoMax && r.pesoMax[k] != null) || (r.pesoValMin && r.pesoValMin[k] != null) || (r.pesoValMax && r.pesoValMax[k] != null)));
  // consulta/regra com peso espera o carregamento dos dados do jogo (se falhar, segue: nada com peso passa e o registro avisa)
  const aguardaPeso = (r) => { if (!r || !temPeso(r)) return false; const e = PESO.estado(); if (e === 'novo') PESO.carregar(); return e === 'novo' || e === 'carregando'; };
  precarregaPeso();
  const temFiltro = (r) => temPeso(r) || IVS.some((k) => (r.ivs && r.ivs[k] != null) || (r.ivsMax && r.ivsMax[k] != null)) || r.p != null || r.iv != null || r.q != null || r.n != null || r.pMax != null || r.ivMax != null || r.qMax != null || r.nMax != null || r.bstMin != null || r.bstMax != null || r.precoMin > 0 || r.precoMinOrb > 0 || r.nivMin != null || r.nivMax != null || !!r.especie || r.shiny || r.mega || r.lendario || r.zmove || r.tmAoe;
  const ROT_STAT = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SP.ATK', spDef: 'SP.DEF', speed: 'SPD' };
  let ultAvisoPeso = 0;
  function avisoPeso() { if (Date.now() - ultAvisoPeso < 60000) return; ultAvisoPeso = Date.now(); const e = PESO.estado(); log(e === 'erro' ? 'Peso stat indisponível (' + PESO.erro() + '): regras com peso não compram até carregar' : 'Peso stat: carregando os dados do jogo…', e === 'erro' ? 'warn' : 'info'); }
  const precoMinDe = (r, moeda) => (moeda === 'orb' ? r.precoMinOrb : r.precoMin) || 0;
  // moedas da regra: coins ('gold') e/ou gemas ('orb'), cada uma com o seu preço máximo; nenhuma é obrigatória
  const moedasDe = (r) => { const m = []; if (r.usaGold && r.precoMax > 0) m.push('gold'); if (r.usaOrb && r.precoMaxOrb > 0) m.push('orb'); return m; };
  const limiteDe = (r, moeda) => (moeda === 'orb' ? (r.usaOrb ? r.precoMaxOrb : 0) : (r.usaGold ? r.precoMax : 0));
  const rotMoeda = (m) => (m === 'orb' ? 'gemas' : 'coins');
  const regraValida = (r) => r.ativo && moedasDe(r).length > 0 && temFiltro(r) && r.comprados < r.qtd;
  function casa(r, a) {
    const lim = limiteDe(r, a.moeda);
    if ((a.moeda !== 'gold' && a.moeda !== 'orb') || !(lim > 0) || a.preco <= 0 || a.preco > lim) return false;
    if (precoMinDe(r, a.moeda) > 0 && a.preco < precoMinDe(r, a.moeda)) return false;
    if (r.zmove && a.zmove === false) return false;
    if (r.tmAoe && a.tmAoe === false) return false;
    if (r.especie && nomeNorm(a.nome).indexOf(nomeNorm(r.especie)) === -1) return false;
    if (r.shiny && !a.shiny) return false;
    if (r.mega && a.mega === false) return false; // o servidor já filtra (soMega); se a ficha disser que não é, descarto
    if (r.lendario && a.lendario === false) return false;
    if (r.nivMin != null && !(a.level >= r.nivMin)) return false;
    if (r.nivMax != null && !(a.level <= r.nivMax)) return false;
    if (r.outland === 'so' && a.speciesId < 2001) return false;
    if (r.outland === 'omitir' && a.speciesId >= 2001) return false;
    const testes = [];
    const faixa = (v, mn, mx) => (mn == null || v >= mn) && (mx == null || v <= mx);
    if (r.p != null || r.pMax != null) testes.push(faixa(a.p, r.p, r.pMax));
    if (r.iv != null || r.ivMax != null) testes.push(faixa(a.iv, r.iv, r.ivMax));
    if (r.q != null || r.qMax != null) testes.push(faixa(a.q, r.q, r.qMax));
    if (r.n != null || r.nMax != null) testes.push(faixa(a.n, r.n, r.nMax));
    for (const k of IVS) { const mn = r.ivs && r.ivs[k], mx = r.ivsMax && r.ivsMax[k]; if (mn != null || mx != null) testes.push(faixa(a.ivs ? a.ivs[k] : NaN, mn == null ? null : mn, mx == null ? null : mx)); }
    if (temPeso(r)) {
      let w = null;
      if (PESO.estado() === 'ok') w = PESO.calcular(a._f, { semMega: r.pesoSemMega, shiny: r.pesoShiny });
      else { PESO.carregar(); avisoPeso(); }
      if (r.pesoEtMin != null || r.pesoEtMax != null) testes.push(!!w && faixa(w.etapas, r.pesoEtMin, r.pesoEtMax));
      if (r.pesoLider || r.pesoNotaMin != null || r.pesoNotaMax != null || IVS.some((k) => (r.pesoMin && r.pesoMin[k] != null) || (r.pesoMax && r.pesoMax[k] != null) || (r.pesoValMin && r.pesoValMin[k] != null) || (r.pesoValMax && r.pesoValMax[k] != null))) {
        const cand = !w ? [] : r.pesoFase === 'final' ? [w.final] : r.pesoFase === 'qualquer' ? w.qualquer : [w.atual];
        const passa = (e) => IVS.every((k) => { const mn = r.pesoMin && r.pesoMin[k], mx = r.pesoMax && r.pesoMax[k]; const vn = r.pesoValMin && r.pesoValMin[k], vx = r.pesoValMax && r.pesoValMax[k]; return ((mn == null && mx == null) || faixa(e.pct[k], mn == null ? null : mn, mx == null ? null : mx)) && ((vn == null && vx == null) || faixa(e.val[k], vn == null ? null : vn, vx == null ? null : vx)); }) && (!r.pesoLider || e.lider === r.pesoLider) && ((r.pesoNotaMin == null && r.pesoNotaMax == null) || (e.nota != null && faixa(e.nota, r.pesoNotaMin, r.pesoNotaMax)));
        const ok = cand.find((i) => passa(w.est[i]));
        if (!w && PESO.estado() === 'ok' && cons.regra === r && cons.carregando) cons.semPeso = (cons.semPeso || 0) + 1;
        if (w && cons.regra === r && cons.carregando) { const nm = Math.max(...cand.map((i) => w.est[i].nota || 0)); if (nm > (cons.notaMelhor || 0)) { cons.notaMelhor = nm; cons.melhorTxt = w.est.map((e, i) => e.forma + ' ' + (e.nota == null ? '?' : (Math.round(e.nota * 1000) / 1000)) + (cand.includes(i) ? '' : ' (fora da fase)')).join(' → '); } }
        testes.push(ok != null);
        if (w) a.pesoIdx = ok != null ? ok : cand[0];
      }
      if (w) a.pesoTxt = 'peso por fase: ' + w.est.map((e, i) => e.forma + ' ' + ROT_STAT[e.lider] + ' ' + e.pct[e.lider] + '%' + (i === a.pesoIdx ? '*' : '')).join(' → ') + (w.etapas ? ' | ' + w.etapas + ' evolução(ões) restante(s)' : '');
    }
    if (!testes.length) return true;
    return r.modo === 'ou' ? testes.some(Boolean) : testes.every(Boolean);
  }
  const resumoRegra = (r) => (r.nome || r.especie || 'regra') + ' ≤ ' + moedasDe(r).map((m) => fmtN(limiteDe(r, m)) + ' ' + rotMoeda(m)).join(' / ');

  // ---------- envio ----------
  function enviar(obj) {
    const ws = getWs();
    if (!ws || ws.readyState !== 1) return false;
    try {
      Object.getPrototypeOf(ws).send.call(ws, JSON.stringify(obj));
      const aba = { 'market.listar': 'vitrine', 'market.favoritos': 'favoritos', 'market.meus': 'meus' }[obj && obj.t];
      if (aba && BUS && BUS.mark) BUS.mark(aba); // a resposta não vai para a tela do jogo (ver engine.js)
      return true;
    } catch (e) { return false; }
  }
  let esperaJogo = 0;
  function podeConsultar(usuario, paginando) {
    if (Date.now() < pausaRl) return false; // pausa de segurança após vários "Devagar aí"
    // a pessoa está navegando no mercado: não cruzo meu pedido com o dela (a resposta trocava a tela dela). No máximo 15 s de espera seguida.
    if (BUS && BUS.jogoOcupado && BUS.jogoOcupado()) { if (!esperaJogo) esperaJogo = Date.now(); if (Date.now() - esperaJogo < 15000) return false; } else esperaJogo = 0;
    const e = eng();
    if (usuario) { // busca pedida na tela: respeita só o meu intervalo e uma folga curta após o motor de itens
      const agoraMs = Date.now();
      return agoraMs - ultReq >= (paginando ? INTERVALO_CONSULTA : INTERVALO_MIN) * 1000 + penalidade && agoraMs - (e ? e.lastReq || 0 : 0) >= 1200;
    }
    const base = Math.max(INTERVALO_MIN, cfg.intervaloS) * 1000;
    // o ritmo das regras conta só os MEUS pedidos (antes contava também os do motor de compra de itens, que pedem a cada poucos
    // segundos e deixavam as regras sem vez); do motor só respeito uma folga curta, para os pedidos não saírem colados
    const pen = penalidade + (e ? e.penalty || 0 : 0);
    return Date.now() - ultReq >= base + pen && Date.now() - (e ? e.lastReq || 0 : 0) >= 1200;
  }
  function marcarReq() { ultReq = Date.now(); const e = eng(); if (e) e.lastReq = ultReq; }
  function pedidoLista(extra) {
    return Object.assign({
      t: 'market.listar', tipo: 'pokemon', moeda: 'gold', busca: '', ordem: 'recentes', criterios: [], elementos: [], tiposUnidos: true,
      categoria: '', soShiny: false, soP5: false, soMega: false, soLendario: false, soTmElemental: false, soTmAoe: false, semOutland: true,
      nivelMin: '', nivelMax: '', potenciaMin: '', potenciaMax: '', qualidadeMin: '', qualidadeMax: '', notaMin: '', notaMax: '',
      precoMin: '', precoMax: '', ivHpMin: '', ivHpMax: '', ivAtkMin: '', ivAtkMax: '', ivDefMin: '', ivDefMax: '', ivSpAtkMin: '', ivSpAtkMax: '',
      ivSpDefMin: '', ivSpDefMax: '', ivSpdMin: '', ivSpdMax: '', pagina: 0, especieId: 0
    }, extra || {});
  }

  // ---------- registro de compras ----------
  function registrar(a, status, motivo) {
    const x = { em: Date.now(), id: a.id, nome: a.nome, level: a.level, preco: a.preco, moeda: a.moeda === 'orb' ? 'orb' : 'gold', vendedor: a.vendedor, origem: a.origem, regra: a.regraNome || '', status, motivo: motivo || '', p: a.p, iv: a.iv, q: a.q, n: a.n, shiny: !!a.shiny };
    hist.unshift(x); hist = hist.slice(0, 100); salvarHist(); sujo = true;
    return x;
  }

  // ---------- compra ----------
  const emVoo = new Map();            // id -> { alvo, em, tentativas, reg }
  function dispararCompra(alvo, motivo) {
    if (!ativoOuImediata(alvo)) return;
    const ja = emVoo.get(alvo.id);
    const tent = ja ? ja.tentativas + 1 : 1;
    if (!enviar({ t: 'market.comprar', id: alvo.id, qtd: 1, preco: alvo.preco, moeda: alvo.moeda === 'orb' ? 'orb' : 'gold', sorteioUi: 1 })) {
      alvo.status = 'erro'; alvo.msg = 'sem conexão com o jogo'; sujo = true; return;
    }
    marcarReq();
    S.pedidos++;
    if (tentado.size > 300) { const lim = Date.now() - 3600000; for (const [k, v] of tentado) if (v < lim) tentado.delete(k); if (tentado.size > 2000) tentado.clear(); }
    tentado.set(alvo.id, Date.now());
    const reg = ja ? ja.reg : registrar(alvo, 'pendente', 'pedido enviado' + (motivo ? ' (' + motivo + ')' : ''));
    emVoo.set(alvo.id, { alvo, em: Date.now(), tentativas: tent, reg });
    log('Pedido de compra enviado: ' + alvo.nome + ' Nv ' + alvo.level + ' (anúncio ' + alvo.id + ') por ' + fmtN(alvo.preco) + ' ' + rotMoeda(alvo.moeda) + ' — ' + (alvo.origem === 'regra' ? 'regra ' + (alvo.regraNome || '') : 'Compra Imediata') + (tent > 1 ? ', tentativa ' + tent : '') + (motivo ? ' [' + motivo + ']' : ''), 'info');
    alvo.status = 'pedido'; alvo.msg = 'pedido enviado' + (tent > 1 ? ' (tentativa ' + tent + ')' : '') + ', aguardando o resultado';
    alvo.enviadoEm = Date.now();
    sujo = true;
  }
  const ativoOuImediata = (alvo) => alvo.origem === 'imediata' || ativo;

  function resolver(id, status, motivo) {
    const v = emVoo.get(id);
    if (!v) return;
    emVoo.delete(id);
    v.reg.status = status; v.reg.motivo = motivo || ''; v.reg.ms = Date.now() - v.reg.em;
    log((status === 'comprado' ? 'COMPRADO: ' : 'Compra não concluída: ') + v.alvo.nome + ' Nv ' + v.alvo.level + ' (anúncio ' + id + ') — ' + (motivo || status), status === 'comprado' ? 'ok' : 'erro');
    const a = v.alvo;
    a.status = status === 'comprado' ? 'comprado' : 'falhou'; a.msg = motivo || (status === 'comprado' ? 'comprado!' : '');
    if (status === 'comprado') {
      S.comprados++; if (a.origem === 'imediata') IMED.comprados++;
      if (a.regraId) { const r = cfg.regras.find((x) => x.id === a.regraId); if (r) { r.comprados++; salvar(); } }
    } else S.falhas++;
    salvarHist(); sujo = true;
  }

  // ---------- agendamento (retenção) ----------
  function agendar(a, origem, extra) {
    if (alvos.has(a.id)) return alvos.get(a.id);
    const alvo = Object.assign({}, a, extra || {}, { origem, status: 'agendado', msg: '', refrescado: false, criadoLocal: Date.now() });
    alvo.precoMax = alvo.precoMax > 0 ? alvo.precoMax : a.preco;
    alvos.set(alvo.id, alvo); sujo = true;
    log((origem === 'regra' ? 'Regra ' + (alvo.regraNome || '') + ' bateu: ' : 'Compra Imediata armada: ') + alvo.nome + ' Nv ' + alvo.level + ' P' + alvo.p + ' IV ' + alvo.iv + (alvo.ivs ? ' [' + IVS.map((k) => alvo.ivs[k]).join('/') + ']' : '') + ' Q ' + alvo.q + ' N ' + alvo.n + ' — ' + fmtN(alvo.preco) + ' (máx. ' + fmtN(alvo.precoMax) + ') de ' + (alvo.vendedor || '?') + (alvo.compravelEm - agora() > 0 ? '; libera em ' + Math.round((alvo.compravelEm - agora()) / 1000) + ' s' : '; já liberado'), 'info');
    return alvo;
  }
  function pump() {
    const t = agora();
    for (const alvo of alvos.values()) {
      if (alvo.status === 'agendado') {
        if (alvo.estado && alvo.estado !== 'aberto') { alvo.status = 'falhou'; alvo.msg = 'anúncio não está mais aberto'; log('Cancelado ' + alvo.nome + ' (anúncio ' + alvo.id + '): não está mais aberto (' + alvo.estado + ')', 'erro'); sujo = true; continue; }
        const falta = alvo.compravelEm - t;
        if (alvo.origem === 'imediata' && IMED.ativo && alvo.msg === 'Compra Imediata desligada: não vou comprar') { alvo.msg = ''; sujo = true; }
        if (alvo.origem === 'imediata' && !IMED.ativo) { if (alvo.msg !== 'Compra Imediata desligada: não vou comprar') { alvo.msg = 'Compra Imediata desligada: não vou comprar'; sujo = true; } continue; }
        if (alvo.origem === 'imediata' && IMED.comprados >= IMED.limite) { alvo.status = 'falhou'; alvo.msg = 'limite de ' + IMED.limite + ' compra(s) atingido'; log('Cancelado ' + alvo.nome + ' (anúncio ' + alvo.id + '): ' + alvo.msg, 'info'); sujo = true; continue; }
        if (falta <= cfg.antecipaMs) {
          if (alvo.preco > alvo.precoMax) { alvo.status = 'falhou'; alvo.msg = 'preço subiu acima do máximo (' + fmtN(alvo.preco) + ')'; log('Cancelado ' + alvo.nome + ' (anúncio ' + alvo.id + '): ' + alvo.msg, 'erro'); sujo = true; continue; }
          dispararCompra(alvo, falta > 0 ? 'liberação em ' + Math.max(0, Math.round(falta)) + ' ms' : 'liberado');
        } else if (!alvo.refrescado && falta <= REFRESCO_MS && podeConsultar() && getWs() && getWs().readyState === 1) {
          alvo.refrescado = true;
          if (enviar(pedidoLista({ busca: alvo.nome, precoMax: String(alvo.precoMax), moeda: alvo.moeda === 'orb' ? 'orb' : 'gold' }))) { marcarReq(); pendConsulta = { tipo: 'refresco', em: Date.now() }; S.consultas++; }
        }
      } else if (alvo.status === 'pedido') {
        const v = emVoo.get(alvo.id);
        if (v && Date.now() - v.em > CONFIRMA_MS) resolver(alvo.id, 'sem-confirmacao', 'sem confirmação: outro jogador pode ter levado, ou o anúncio saiu do ar');
      }
    }
    // limpeza
    for (const [id, a] of alvos) if ((a.status === 'comprado' || a.status === 'falhou') && Date.now() - (a.enviadoEm || a.criadoLocal) > 120000) { alvos.delete(id); sujo = true; }
  }

  // ---------- quadros do jogo ----------
  // Resposta de um pedido DO JOGO (a pessoa navegando no mercado) não é resposta a nenhuma consulta nossa e não passou pelos filtros da regra:
  // não consome consulta pendente e só pode disparar compra de regras que a ficha do anúncio consegue conferir por inteiro.
  // (Regras com Mega/Lendário/Z-Move/TM AoE/BST dependem do filtro do servidor; a ficha não traz esses dados.)
  const soServidor = (r) => !!(r.mega || r.lendario || r.zmove || r.tmAoe || r.bstMin != null || r.bstMax != null);
  // origem: 'minha' (resposta a pedido da extensão), 'jogo' (pedido da pessoa) ou undefined (não deu para saber: trata como não-minha para as regras de servidor)
  function tratarLista(m, origem) {
    if (origem !== 'jogo') return tratarListaIn(m, origem !== 'minha');
    const salvo = pendConsulta; pendConsulta = null;
    try { return tratarListaIn(m, true); } finally { if (pendConsulta === null) pendConsulta = salvo; }
  }
  function tratarListaIn(m, externa) {
    const linhas = (m.linhas || []).filter((l) => l && l.ficha && l.pokemonId != null && l.tipo !== 'item').map(ln);
    S.vistos += linhas.length; S.ultConsulta = Date.now();
    if (pendConsulta && pendConsulta.tipo === 'busca') log('Busca: ' + linhas.length + ' anúncio(s) na página ' + (m.pagina || '?') + ' (total ' + (m.total || 0) + ')', 'info');
    if (penalidade > 0) penalidade = Math.max(0, penalidade - 500);
    const t = agora();
    // atualiza os anúncios já agendados (o vendedor pode ter mexido no preço)
    for (const a of linhas) {
      const alvo = alvos.get(a.id);
      if (alvo && alvo.status === 'agendado') {
        if (alvo.preco !== a.preco) { alvo.msg = 'preço mudou: ' + fmtN(alvo.preco) + ' → ' + fmtN(a.preco); log('Preço mudou no anúncio ' + a.id + ' (' + alvo.nome + '): ' + fmtN(alvo.preco) + ' → ' + fmtN(a.preco) + (a.preco > alvo.precoMax ? ' — acima do máximo, não vou comprar' : ''), 'erro'); alvo.preco = a.preco; sujo = true; }
        alvo.compravelEm = a.compravelEm || alvo.compravelEm; alvo.estado = a.estado;
      }
    }
    // consulta de disponibilidade (aba Consulta): lista tudo que bate nos filtros, sem comprar
    if (cons.carregando && cons.voo && cons.voo.size && (m.ordem === undefined || m.ordem === cons.extra.ordem)) {
      const pg = m.pagina === undefined ? Math.min(...cons.voo.keys()) : Number(m.pagina);
      if (cons.voo.has(pg)) {
      cons.voo.delete(pg); cons.tent = 0;
      const tp0 = Math.ceil((Number(m.total) || cons.totAnuncios || 0) / (Number(m.porPagina) || 24));
      if (!linhas.length && !cons.feitas.has(pg) && pg < tp0 - 1) {
        // página vazia no meio da lista = o jogo respondeu "vazio" por limite/atraso, não é o fim: pede de novo (até 3x) e, se insistir, pula
        cons.tentP[pg] = (cons.tentP[pg] || 0) + 1;
        if (cons.tentP[pg] <= 3) { cons.refaz.push(pg); log('Consulta: página ' + (pg + 1) + ' veio vazia (total ' + tp0 + ' págs), pedindo de novo (' + cons.tentP[pg] + '/3)', 'info'); }
        else { cons.feitas.add(pg); cons.vazias = (cons.vazias || 0) + 1; log('Consulta: página ' + (pg + 1) + ' continua vazia; pulo.', 'erro'); }
        if (Number(m.total)) { cons.totPags = tp0; cons.totAnuncios = Number(m.total); }
      } else if (!cons.feitas.has(pg)) {
        cons.feitas.add(pg); cons.pag = cons.feitas.size;
        const ids = new Set(cons.rows.map((r) => r.id));
        for (const a of linhas) { if (ids.has(a.id)) continue; if (a.estado === 'aberto') { if (casa(cons.regra, a)) { a.moeda = cons.extra.moeda || 'gold'; cons.rows.push(a); ids.add(a.id); } } else { a.moeda = cons.extra.moeda || 'gold'; if (casa(cons.regra, a)) cons.retidos = (cons.retidos || 0) + 1; } }
        cons.total += linhas.length;
        const tot0 = Number(m.total) || 0, pp0 = Number(m.porPagina) || 24; if (tot0) { cons.totPags = Math.ceil(tot0 / pp0); cons.totAnuncios = tot0; }
        if (!linhas.length && pg >= tp0 - 1) cons.fim = Math.min(cons.fim == null ? 1e9 : cons.fim, pg); // página vazia: não há mais depois dela
      }
      if (cons.extra.ordem === 'caros') cons.rows.sort((x, y) => y.preco - x.preco); else if (cons.extra.ordem === 'baratos') cons.rows.sort((x, y) => x.preco - y.preco);
      const cheio = cons.rows.length >= cons.limite; if (cheio) cons.rows.length = cons.limite;
      const ultima = Math.min(cons.pags, cons.totPags || 1, cons.fim == null ? 1e9 : cons.fim);
      const acabou = cheio || (cons.voo.size === 0 && !cons.refaz.length && cons.prox >= ultima);
      if (!acabou) cons.msg = 'Consultando… ' + cons.feitas.size + ' de ' + ultima + ' página(s) · ' + cons.rows.length + ' encontrado(s).';
      else fimConsulta(cheio);
      sujo = true; return;
      }
    }
    // resultados da busca da tela
    if (pendConsulta && pendConsulta.tipo === 'busca' && Date.now() - pendConsulta.em < 8000) {
      pendConsulta = null;
      const ret = linhas.filter((a) => { a.moeda = busca.moeda || 'gold'; return a.estado === 'aberto' && a.compravelEm > t && (!busca.regra || casa(busca.regra, a)); });
      const ids = new Set(busca.rows.map((r) => r.id));
      for (const a of ret) if (!ids.has(a.id) && busca.rows.length < busca.limite) { a.moeda = busca.moeda || 'gold'; busca.rows.push(a); }
      if (busca.rows.length >= busca.limite) fila = [];
      busca.total = (busca.total || 0) + linhas.length;
      if (fila.length) busca.msg = 'Buscando… ' + busca.rows.length + ' em retenção até agora.';
      else { busca.carregando = false; busca.em = Date.now(); busca.msg = busca.rows.length ? busca.rows.length + ' anúncio(s) em retenção (de ' + busca.total + ' vistos).' : 'Nenhum anúncio em retenção nas páginas olhadas (' + busca.total + ' vistos).'; }
    } else if (pendConsulta && pendConsulta.tipo === 'regra' && Date.now() - pendConsulta.em < 8000) {
      const rr = pendConsulta.regra; pendConsulta = null;
      const abertos = linhas.filter((a) => a.estado === 'aberto'); const casam = rr ? abertos.filter((a) => casa(rr, a)).length : 0; const tot = Number(m.total);
      logConsulta('Consulta · ' + (rr ? (rr.nome || rr.especie || 'regra') : 'regra') + ': ' + (abertos.length ? abertos.length + ' anúncio(s) vistos' + (Number.isFinite(tot) && tot > abertos.length ? ' (de ' + tot + ' no mercado)' : '') + ', ' + (casam ? casam + ' batem na regra' : 'nenhum bate na regra') : 'nenhum anúncio com esses filtros no mercado agora'), casam ? 'ok' : 'info');
    }
    else if (pendConsulta && pendConsulta.tipo === 'refresco' && Date.now() - pendConsulta.em < 8000) pendConsulta = null;
    else if (pendConsulta && pendConsulta.tipo === 'apoiar' && Date.now() - pendConsulta.em < 8000) apTratar(m);
    // compra automática por regras
    if (ativo && lider) {
      for (const a of linhas) {
        if (a.estado !== 'aberto' || alvos.has(a.id) || (tentado.get(a.id) || 0) > Date.now() - COOLDOWN_ANUNCIO || simVistos.has(a.id)) continue;
        const r = cfg.regras.find((x) => regraValida(x) && !(externa && soServidor(x)) && casa(x, a));
        if (!r) continue;
        const pendentes = [...alvos.values()].filter((x) => x.regraId === r.id && (x.status === 'agendado' || x.status === 'pedido')).length;
        if (r.comprados + pendentes >= r.qtd) continue;
        if (cfg.simular) {
          if (simVistos.size > 2000) simVistos.clear();
          simVistos.add(a.id);
          log('SIMULAÇÃO (não comprei): a regra ' + (r.nome || r.especie || 'sem nome') + ' compraria ' + a.nome + ' Nv ' + a.level + ' P' + a.p + ' IV ' + a.iv + ' [' + IVS.map((k) => a.ivs[k]).join('/') + '] Q ' + a.q + ' N ' + a.n + ' por ' + fmtN(a.preco) + ' (máx. ' + fmtN(r.precoMax) + ')', 'ok');
          S.simulados = (S.simulados || 0) + 1; S.msg = 'SIMULAÇÃO: acharia ' + a.nome + ' por ' + fmtN(a.preco) + ' (nada foi comprado)'; sujo = true; continue;
        }
        const alvo = agendar(a, 'regra', { regraId: r.id, regraNome: r.nome || r.especie || 'regra', precoMax: limiteDe(r, a.moeda) });
        alvo.msg = a.compravelEm > t ? 'bateu na regra; compra na liberação' : 'bateu na regra';
        S.msg = 'Achei: ' + a.nome + ' Nv ' + a.level + ' por ' + fmtN(a.preco) + ' ' + rotMoeda(a.moeda) + ' (' + resumoRegra(r) + ')';
      }
    }
    sujo = true;
  }

  function aoMensagem(d, origem) {
    if (typeof d !== 'string') return;
    // relógio do servidor
    const mo = d.length < 400000 && d.indexOf('servidorAgora') !== -1 ? /"servidorAgora":(\d+)/.exec(d) : null;
    if (mo) { offsetAmostras.push(Number(mo[1]) - Date.now()); if (offsetAmostras.length > 12) offsetAmostras.shift(); offset = Math.max.apply(null, offsetAmostras); }
    if (d.charCodeAt(0) !== 123) return;
    const m6 = d.slice(0, 24);
    if (m6.indexOf('"t":"welcome"') === 1) agLerWelcome(d);
    else if (m6.indexOf('"t":"estado"') === 1 && (d.indexOf('"pkMud"') !== -1 || d.indexOf('"pkFora"') !== -1 || d.indexOf('"pokemons":[') !== -1 || d.indexOf('"activeId"') !== -1)) { try { agAplicarEstado(JSON.parse(d).estado); } catch (e) { /* ignora */ } }
    else if (ag.voo && /"t":"erro"/.test(d.slice(0, 40)) && !/devagar|muitas mensagens/i.test(d)) agErro(d);
    else if (ag.voo && /tfa|2fa|verifica/i.test(d.slice(0, 120)) && d.indexOf('"t":"market"') !== 1) { const f = ag.voo.item; ag.voo = null; f.estado = 'recusado'; f.msg = 'o jogo pediu código de verificação (2FA)'; cfg.agenda.ativo = false; salvar(); log('Agendamento DESLIGADO: o jogo pediu o código de verificação (2FA) para anunciar. Isso não dá para automatizar.', 'erro'); sujo = true; }
    if (m6.indexOf('"t":"market"') === 1 || d.indexOf('"t":"market"') === 1) {
      if (d.slice(0, 90).indexOf('"aba":"favoritos"') !== -1) { lfResposta(d); return; }
      if (/turnstile|captcha/i.test(d)) { ativo = false; S.msg = 'O jogo pediu verificação (anti-bot). Compra automática DESLIGADA — resolva no jogo e ligue de novo.'; log(S.msg, 'erro'); sujo = true; return; }
      if (d.indexOf('"aba":"meus"') !== -1) { try { aoMeus(JSON.parse(d)); } catch (e) { /* ignora */ } return; }
      if (d.indexOf('"linhas"') !== -1 && (d.indexOf('"pokemonId"') !== -1 || d.indexOf('"linhas":[]') !== -1)) { try { tratarLista(JSON.parse(d), origem); } catch (e) { /* ignora */ } }
      else if (emVoo.size) for (const v of emVoo.values()) { if (d.indexOf(String(v.alvo.id)) !== -1) v.alvo.frame = d.slice(0, 200); }
      return;
    }
    if (ren.voo.size && (d.indexOf('"t":"erro"') === 1 || /"t":"erro"/.test(d.slice(0, 40))) && !/devagar|muitas mensagens/i.test(d)) renErro(d);
    if (d.indexOf('"t":"erro"') === 1 && /devagar|muitas mensagens/i.test(d.slice(0, 200))) { aoLimite(); return; } // vale para qualquer pedido (consulta, renovação, itens), não só com compra em andamento
    if (emVoo.size) {
      // confirmação: o Pokémon comprado aparece no estado do jogador
      if (d.indexOf('"estado"') !== -1 || d.indexOf('"pkMud"') !== -1 || d.indexOf('"pokemons"') !== -1) {
        for (const [id, v] of emVoo) {
          const pid = v.alvo.pokemonId;
          if (pid != null && (d.indexOf('"id":' + pid + ',') !== -1 || d.indexOf('"id":' + pid + '}') !== -1) && Date.now() - v.em > 80) { resolver(id, 'comprado', 'o Pokémon entrou na sua conta'); }
        }
      }
      if (/"t":"erro"|"erro":/.test(d.slice(0, 40)) || d.indexOf('"t":"erro"') === 1) {
        if (/devagar|muitas mensagens/i.test(d)) { aoLimite(); return; }
        let txt = d.slice(0, 160); try { const j = JSON.parse(d); txt = j.msg || j.erro || j.mensagem || txt; } catch (e) { /* ignora */ }
        log('Jogo respondeu erro: ' + String(txt).slice(0, 200), 'erro');
        // o erro é do pedido de compra mais recente
        let ult = null; for (const v of emVoo.values()) if (!ult || v.em > ult.em) ult = v;
        if (ult && Date.now() - ult.em < 5000) {
          const a = ult.alvo;
          const cedo = /ret|libera|aguard|cedo|ainda|espera|dispon/i.test(String(txt)) && !/vendid|inexist|n[aã]o encontr|indispon/i.test(String(txt));
          if (cedo && ult.tentativas < MAX_TENTATIVAS && a.compravelEm - agora() < 5000) {
            a.msg = 'o jogo recusou (' + String(txt).slice(0, 80) + '); tentando de novo…'; ult.reg.motivo = a.msg;
            ult.em = Date.now() + RETENTA_MS; log('Recusado por estar cedo; nova tentativa em ' + RETENTA_MS + ' ms', 'info');
            setTimeout(() => { const v = emVoo.get(a.id); if (v) { dispararCompra(a, 'nova tentativa'); } }, RETENTA_MS);
          } else resolver(a.id, 'recusado', 'o jogo recusou: ' + String(txt).slice(0, 140));
        }
      }
    }
  }
  function aoLimite() {
    S.limites++; limitesRec = limitesRec.filter((t) => Date.now() - t < 60000); limitesRec.push(Date.now());
    penalidade = Math.min(15000, penalidade + 2000); ultReq = Date.now();
    if (cons.carregando && cons.voo && cons.voo.size) { cons.refaz.push(...cons.voo.keys()); cons.voo.clear(); if (cons.lote > 1) { cons.lote = Math.max(1, Math.floor(cons.lote / 2)); log('Consulta: o jogo pediu calma; passo a pedir ' + cons.lote + ' página(s) por vez.', 'info'); } }
    S.msg = 'O jogo avisou "Devagar aí". Aumentei o intervalo em ' + (penalidade / 1000) + ' s.'; log(S.msg, 'erro');
    if (limitesRec.length >= 6 && ativo) {
      // antes isso desligava a compra de vez, o que parecia "desligar sozinho". Agora pausa por 2 min e volta sozinha;
      // só desliga se a pausa se repetir 3 vezes em 15 min (aí o intervalo está mesmo curto demais)
      limitesRec = []; const agora = Date.now(); pausasRl = pausasRl.filter((t) => agora - t < 900000); pausasRl.push(agora);
      if (pausasRl.length >= 3) { ativo = false; S.msg = 'O jogo avisou "Devagar aí" demais (3 pausas em 15 min). Compra de Pokémon DESLIGADA por segurança — aumente o intervalo e ligue de novo.'; log(S.msg, 'erro'); }
      else { pausaRl = agora + 120000; S.msg = 'O jogo avisou 6 vezes em 1 minuto. Pausei as consultas por 2 minutos e volto sozinho (a compra continua ligada).'; log(S.msg, 'erro'); }
    }
    sujo = true;
  }

  // filtros que o próprio servidor aplica (como no front-end do jogo): evita varrer páginas inteiras.
  // Só valem no modo "todos os critérios (E)"; a conferência final continua sendo feita aqui (casa).
  // BST e preço mínimo o servidor aplica sempre (a ficha do anúncio não traz BST); no modo "ou" só estes e os de nível/raridade valem.
  // Unidades confirmadas no mercado real: potência/IV/BST/preço em número inteiro; qualidadeMin em milésimos (1700 = 1,7); nota em decimal (3.5).
  // qualidadeMax o servidor ignora: o limite de qualidade máxima é conferido aqui (casa).
  function filtrosServidor(r, moeda) {
    const x = {};
    const mn = { hp: 'ivHpMin', atk: 'ivAtkMin', def: 'ivDefMin', spAtk: 'ivSpAtkMin', spDef: 'ivSpDefMin', speed: 'ivSpdMin' };
    const mx = { hp: 'ivHpMax', atk: 'ivAtkMax', def: 'ivDefMax', spAtk: 'ivSpAtkMax', spDef: 'ivSpDefMax', speed: 'ivSpdMax' };
    if (r.modo !== 'ou') {
      if (r.p != null && r.p > 0) x.potenciaMin = String(Math.floor(r.p));
      if (r.pMax != null) x.potenciaMax = String(Math.floor(r.pMax));
      if (r.q != null && r.q > 0) x.qualidadeMin = String(Math.floor(r.q));
      if (r.n != null && r.n > 0) x.notaMin = String(Math.round(r.n) / 1000);
      if (r.nMax != null) x.notaMax = String(Math.round(r.nMax) / 1000);
      for (const k of IVS) {
        if (r.ivs && r.ivs[k] != null && r.ivs[k] > 0) x[mn[k]] = String(Math.floor(r.ivs[k]));
        if (r.ivsMax && r.ivsMax[k] != null) x[mx[k]] = String(Math.floor(r.ivsMax[k]));
      }
    }
    if (r.bstMin != null && r.bstMin > 0) x.bstMin = String(Math.floor(r.bstMin));
    if (r.bstMax != null) x.bstMax = String(Math.floor(r.bstMax));
    const pm = precoMinDe(r, moeda);
    if (pm > 0) x.precoMin = String(pm);
    if (r.mega) x.soMega = true;
    if (r.lendario) x.soLendario = true;
    if (r.zmove) x.soTmElemental = true; // "Possui Z-Move" do jogo
    if (r.tmAoe) x.soTmAoe = true;
    if (r.nivMin != null) x.nivelMin = String(r.nivMin);
    if (r.nivMax != null) x.nivelMax = String(r.nivMax);
    return x;
  }
  // ---------- agendamento: posta Pokémon da fila quando há vaga (limite de anúncios do jogo) ----------
  // Usa o mesmo pedido que a tela do jogo envia: market.criar {tipo:'pokemon', pokemonId, preco, moeda, dias}. Cobra a pensão diária do jogo.
  if (!cfg.agenda.permanece) cfg.agenda.ativo = false; // sem "permanecer ativo": ao logar começa desligado (a fila continua salva)
  const ag = { ordem: 'level', armado: null, colecao: [], diasMin: 1, diasMax: 30, taxaDia: 100000, ativoId: null, minNivel: 50, minNota: 3.5, max: 10, voo: null, pausaAte: 0, ultPost: 0, msg: '', gold: null };
  // Coleção: o jogo manda o estado completo no login e, depois, só mudanças ("pokemons" = lista nova, "pkMud" = novos/alterados,
  // "pkFora" = ids que saíram). Aplico igual ao jogo, então a lista de aptos acompanha capturas, evoluções, vendas e trocas sem F5.
  ag.pk = new Map(); ag.visAte = 0; ag.ultCol = 0; ag.colSuja = false; ag.busca = ''; ag.limite = 150; ag.sigCol = '';
  const agIv = (p) => { const v = p.iv != null ? p.iv : p.ivTotal != null ? p.ivTotal : (p.ivs && typeof p.ivs === 'object' ? Object.values(p.ivs).reduce((s, x) => s + (Number(x) || 0), 0) : 0); return Math.round(Number(v) || 0); };
  const agNorm = (p) => ({ id: p.id, nome: p.nome || '?', apelido: p.apelido || '', level: Number(p.level) || 0, shiny: !!p.shiny, potencia: Number(p.potencia) || 0, nota: Number(p.nota) || 0, speciesId: p.speciesId || 0, slot: p.slot == null ? null : p.slot, iv: agIv(p), q: Number(p.quality != null ? p.quality : p.qualidade) || 0, starter: !!p.starter, xpshare: Number(p.heldItemId) === 70050, skin: !!p.skin });
  function agAplicarEstado(eu) {
    if (!eu || typeof eu !== 'object') return;
    if (eu.activeId !== undefined) ag.ativoId = eu.activeId != null ? eu.activeId : null;
    if (eu.gold != null) ag.gold = Number(eu.gold);
    if (Array.isArray(eu.pokemons)) { ag.pk = new Map(); for (const p of eu.pokemons) if (p && p.id != null) ag.pk.set(p.id, agNorm(p)); ag.colSuja = true; }
    if (Array.isArray(eu.pkMud)) { for (const p of eu.pkMud) if (p && p.id != null) ag.pk.set(p.id, agNorm(p)); ag.colSuja = true; }
    if (Array.isArray(eu.pkFora)) { for (const id of eu.pkFora) ag.pk.delete(id); ag.colSuja = true; }
    if (ag.colSuja) ag.colecao = [...ag.pk.values()];
  }
  function agTirar(id) { ag.pk.delete(id); ag.colecao = [...ag.pk.values()]; ag.colSuja = true; }
  function agLerWelcome(d) {
    try {
      const w = JSON.parse(d); const eu = w.estado || {};
      const mk = w.mercado || {}; if (mk.pokemonMin) { ag.minNivel = Number(mk.pokemonMin.level) || 50; ag.minNota = Number(mk.pokemonMin.nota) || 3.5; } if (mk.maxAnunciosPokemon) ag.max = Number(mk.maxAnunciosPokemon) || 10;
      if (mk.diasMin) ag.diasMin = Number(mk.diasMin) || 1; if (mk.diasMax) ag.diasMax = Number(mk.diasMax) || 30; if (mk.taxaDiaria != null) ag.taxaDia = Number(mk.taxaDiaria) || 0;
      agAplicarEstado(Object.assign({}, eu, { pokemons: Array.isArray(eu.pokemons) ? eu.pokemons : [] }));
      for (const x of cfg.agenda.fila) { const c = ag.pk.get(x.pid); if (c && x.estado === 'fila') { x.iv = c.iv; x.q = c.q; x.n = c.nota; x.p = c.potencia; x.sh = c.shiny ? 1 : 0; x.level = c.level; } }
      sujo = true;
    } catch (e) { /* ignora */ }
  }
  // mesmo critério do botão Anunciar > Pokémon do jogo: fora o ativo, inicial, XP Share equipado e skin vestida; e shiny, P5, lendário/mítico
  // ou nível e nota mínimos. A equipe PODE ser anunciada.
  const agApto = (p) => p.id !== ag.ativoId && !p.starter && !p.xpshare && !p.skin && (p.shiny || p.potencia === 5 || (p.level >= ag.minNivel && p.nota >= ag.minNota));
  function agDisponiveis() {
    const meus = new Set(ren.meus.map((l) => l.pokemonId)); const fila = new Set(cfg.agenda.fila.map((x) => x.pid));
    return ag.colecao.filter((p) => agApto(p) && !meus.has(p.id) && !fila.has(p.id)).sort((x, y) => y.level - x.level);
  }
  // Só monta e envia a lista quando a tela do Agendamento está aberta (visAte) e só as linhas que ela mostra (filtro + limite).
  // Não reenvia se nada que aparece mudou.
  function agEnviarColecao(forcar) {
    ag.ultCol = Date.now(); ag.colSuja = false;
    const q = ag.busca; let todos = agDisponiveis();
    { const o = ag.ordem, v = (p) => o === 'p' ? p.potencia : o === 'iv' ? p.iv : o === 'q' ? p.q : o === 'n' ? p.nota : p.level;
      if (o === 'nome') todos.sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt-BR') || y.level - x.level);
      else if (o === 'recente') todos.sort((x, y) => y.id - x.id);
      else if (o !== 'level') todos.sort((x, y) => (v(y) || 0) - (v(x) || 0) || y.level - x.level); }
    if (q) todos = todos.filter((p) => (p.nome + ' ' + p.apelido).toLowerCase().includes(q));
    const linhas = todos.slice(0, ag.limite);
    const sig = linhas.map((p) => p.id + ':' + p.level).join(',') + '|' + todos.length + '|' + ag.colecao.length + '|' + ag.minNivel + '|' + ag.minNota + '|' + ag.ordem;
    if (!forcar && sig === ag.sigCol) return;
    ag.sigCol = sig;
    window.postMessage({ ch: CH, from: 'rmtpoke', type: 'agenda-colecao', busca: q, n: todos.length, lista: linhas.map((p) => [p.id, p.nome + (p.apelido ? ' (' + p.apelido + ')' : ''), p.level, p.shiny ? 1 : 0, p.potencia, Math.round(p.nota * 1000) / 1000, p.iv, Math.round(p.q * 1000) / 1000]), total: ag.colecao.length, regra: { nivel: ag.minNivel, nota: ag.minNota } }, '*');
  }
  function agResolverMeus() {
    if (!ag.voo) return;
    const f = ag.voo.item; const l = ren.meus.find((x) => x.pokemonId === f.pid);
    if (l) {
      f.estado = 'postado'; f.msg = ''; f.em = Date.now(); ag.voo = null; ag.ultPost = Date.now(); agTirar(f.pid);
      let extra = '';
      if (cfg.agenda.renovarAoPostar && f.a >= 2 && f.b >= 2 && f.a !== f.b) {
        const ex = cfg.renova.find((x) => x.id === l.id);
        if (ex) { ex.a = f.a; ex.b = f.b; ex.intervaloMin = f.intervaloMin; ex.ativo = true; ex.nome = f.nome; } else cfg.renova.push({ id: l.id, nome: f.nome, a: f.a, b: f.b, intervaloMin: f.intervaloMin, ativo: true, renovacoes: 0, ultima: 0 });
        extra = ' · entrou na renovação automática (A ' + fmtN(f.a) + ' / B ' + fmtN(f.b) + ', a cada ' + f.intervaloMin + ' min)';
      }
      salvar(); log('Agendamento: ' + f.nome + ' anunciado por ' + fmtN(f.preco) + ' ' + rotMoeda(f.moeda) + ' (anúncio ' + l.id + ')' + extra, 'ok'); sujo = true;
    }
  }
  function agErro(d) {
    if (!ag.voo || Date.now() - ag.voo.em > 8000) return false;
    let txt = d.slice(0, 160); try { const j = JSON.parse(d); txt = j.msg || j.erro || j.mensagem || txt; } catch (e) { /* ignora */ }
    const f = ag.voo.item; ag.voo = null; f.estado = 'recusado'; f.msg = String(txt).slice(0, 150); ag.pausaAte = Date.now() + 30000; salvar();
    log('Agendamento: o jogo recusou anunciar ' + f.nome + ': ' + f.msg, 'erro'); sujo = true; return true;
  }
  function agTick() {
    const mantem = ag.armado; ag.armado = null; if (mantem) sujo = true; // cada saída antecipada cancela a contagem; ela só segue se chegar até o ponto de armar
    if (!cfg.agenda.ativo || !lider) return;
    const ws = getWs(); if (!ws || ws.readyState !== 1) { ag.msg = 'Sem conexão com o jogo.'; return; }
    const pend = cfg.agenda.fila.filter((x) => x.estado === 'fila');
    if (ag.voo) {
      agResolverMeus();
      if (ag.voo && Date.now() - ag.voo.em > 15000) { const f = ag.voo.item; ag.voo = null; f.tent++; f.pronto = 0; if (f.tent >= 2) { f.estado = 'recusado'; f.msg = 'sem confirmação do jogo'; log('Agendamento: sem confirmação para ' + f.nome + ' (não vou tentar de novo)', 'erro'); } else log('Agendamento: sem confirmação para ' + f.nome + ', vou conferir de novo', 'info'); salvar(); sujo = true; }
      else if (ag.voo && Date.now() - ren.em >= 2500 && !ren.pend && podeConsultar(true)) { if (enviar({ t: 'market.meus' })) { marcarReq(); ren.pend = Date.now(); } }
      return;
    }
    if (!pend.length) { ag.msg = 'Fila vazia.'; return; }
    const stale = Date.now() - ren.em > 45000;
    if (stale || !ren.meus) { if (!ren.pend && podeConsultar(true)) { if (enviar({ t: 'market.meus' })) { marcarReq(); ren.pend = Date.now(); } } if (mantem && ren.meus) ag.armado = mantem; else ag.msg = 'Conferindo seus anúncios…'; return; }
    if (ren.pend && Date.now() - ren.pend > 12000) ren.pend = 0;
    const n = ren.meus.filter((l) => l.estado === 'aberto' || !l.estado).length;
    if (n >= ag.max) { ag.msg = n + ' de ' + ag.max + ' anúncios: sem vaga, aguardando.'; return; }
    if (Date.now() < ag.pausaAte) { if (mantem) ag.armado = mantem; ag.msg = 'Pausa curta depois de uma recusa.'; return; }
    if (Date.now() - ag.ultPost < 4000 || !podeConsultar(true)) { if (mantem) ag.armado = mantem; return; }
    // só anuncia o que VOCÊ liberou (botão "Liberar para anunciar"); rascunho nunca é enviado
    const prontos = pend.filter((x) => x.pronto && x.preco > 0);
    if (!prontos.length) { ag.msg = pend.length ? 'Nenhum Pokémon na fila: preencha o preço e clique em ✓ para enviar para a fila.' : 'Fila vazia.'; return; }
    const f = prontos[0];
    if (!mantem || mantem.pid !== f.pid) { ag.armado = { pid: f.pid, ate: Date.now() + cfg.agenda.espera * 1000 }; ag.msg = 'Anunciando ' + f.nome + ' em ' + cfg.agenda.espera + 's (cancele em "Em fila" se não quiser).'; log('Agendamento: ' + f.nome + ' será anunciado por ' + fmtN(f.preco) + ' ' + rotMoeda(f.moeda) + ' em ' + cfg.agenda.espera + 's', 'info'); sujo = true; return; }
    if (Date.now() < mantem.ate) { ag.armado = mantem; return; }
    if (!ag.colecao.some((p) => p.id === f.pid)) { f.estado = 'recusado'; f.msg = 'não está mais na sua coleção'; salvar(); log('Agendamento: ' + f.nome + ' não está mais na coleção; pulado', 'erro'); sujo = true; return; }
    if (enviar({ t: 'market.criar', tipo: 'pokemon', itemId: null, pokemonId: f.pid, casaId: null, bicicletaId: null, qtd: 1, preco: f.preco, moeda: f.moeda === 'orb' ? 'orb' : 'gold', dias: cfg.agenda.dias })) {
      marcarReq(); ag.voo = { item: f, em: Date.now() }; ren.em = 0; ag.msg = 'Anunciando ' + f.nome + '…';
      log('Agendamento: anunciando ' + f.nome + ' Nv ' + f.level + ' por ' + fmtN(f.preco) + ' ' + rotMoeda(f.moeda) + ' (' + cfg.agenda.dias + ' dia(s))', 'info');
    }
  }
  // ---------- apoiar amigo: favorita os Pokémon à venda dos amigos cadastrados ----------
  // O jogo recebe {"t":"market.favoritar","id":<anúncio>,"ativo":true} (não alterna: sempre favorita). Favoritou, não desfaz.
  if (!cfg.apoiar.permanece) cfg.apoiar.ativo = false; // sem "permanecer ativo": começa desligado ao logar (a lista de amigos fica)
  const ap = { ciclo: null, proxEm: 0, alt: false, fila: [], ultFav: 0, ultCiclo: 0, favoritados: 0, vistos: 0, msg: '' };
  const apFeitos = new Set(cfg.apoiar.feitos);
  const apNick = (n) => cfg.apoiar.nicks.some((x) => x.toLowerCase() === String(n || '').toLowerCase());
  function apDevido() {
    if (!cfg.apoiar.ativo || !cfg.apoiar.nicks.length) return false;
    if (ap.ciclo) return true;
    return Date.now() >= ap.proxEm;
  }
  function apConsulta() {
    if (!ap.ciclo) ap.ciclo = { moedas: ['gold', 'orb'], mi: 0, pag: 0, pags: cfg.apoiar.paginas, vistos: 0, achou: 0 };
    const c = ap.ciclo;
    if (!enviar(pedidoLista({ moeda: c.moedas[c.mi], pagina: c.pag, semOutland: false }))) return false;
    marcarReq(); S.consultas++; pendConsulta = { tipo: 'apoiar', em: Date.now(), moeda: c.moedas[c.mi], pag: c.pag };
    return true;
  }
  function apTratar(m) {
    const c = ap.ciclo; const pc = pendConsulta; pendConsulta = null;
    if (!c) return;
    const rows = (m.linhas || []).filter((l) => l && l.tipo !== 'item' && l.pokemonId != null);
    c.vistos += rows.length; ap.vistos += rows.length;
    for (const l of rows) {
      if (!apNick(l.vendedor) || apFeitos.has(l.id)) continue;
      apFeitos.add(l.id); c.achou++;
      ap.fila.push({ id: l.id, desc: ((l.ficha && l.ficha.nome) || 'Pokémon') + (l.ficha && l.ficha.level ? ' Nv ' + l.ficha.level : '') + ' de ' + l.vendedor });
    }
    const tot = Number(m.total) || 0, pp = Number(m.porPagina) || 24;
    const ultimaPag = !rows.length || (pc ? pc.pag + 1 : c.pag + 1) * pp >= tot || c.pag + 1 >= c.pags;
    if (!ultimaPag) c.pag++;
    else if (c.mi + 1 < c.moedas.length) { c.mi++; c.pag = 0; }
    else {
      ap.ultCiclo = Date.now(); ap.proxEm = Date.now() + cfg.apoiar.intervaloMin * 60000;
      ap.msg = 'Última varredura: ' + c.vistos + ' anúncio(s) vistos' + (c.achou ? ', ' + c.achou + ' de amigo(s) favoritado(s)' : ', nenhum de amigo') + '.';
      log('Apoiar amigo · varredura: ' + c.vistos + ' anúncio(s) vistos, ' + (c.achou ? c.achou + ' de amigo(s)' : 'nenhum de amigo'), c.achou ? 'ok' : 'info');
      ap.ciclo = null;
    }
    sujo = true;
  }
  function apFavoritar() {
    if (!ap.fila.length || Date.now() - ap.ultFav < 1500) return;
    const f = ap.fila.shift();
    if (enviar({ t: 'market.favoritar', id: f.id, ativo: true })) {
      ap.ultFav = Date.now(); ap.favoritados++;
      cfg.apoiar.feitos = [...apFeitos].slice(-1500); salvar();
      log('Apoiar amigo · favoritei ' + f.desc + ' (anúncio ' + f.id + ')', 'ok'); sujo = true;
    } else apFeitos.delete(f.id);
  }
  // ---------- limpeza automática de favoritos ----------
  // É o que o botão "Limpar" de Mercado > Meus favoritos faz: pede a lista de favoritos ({"t":"market.favoritos"}) e, para cada anúncio
  // que já não está "aberto" (vendido, expirado ou retirado), manda {"t":"market.favoritar","id":<anúncio>,"ativo":false}.
  // Tudo por mensagem, sem abrir tela: o jogo ignora a resposta de favoritos quando você não está olhando essa grade.
  if (!cfg.limpaFav.permanece) cfg.limpaFav.ativo = false;
  const lf = { voo: 0, fila: [], ultEnv: 0, prox: 0, msg: '', ult: 0, removidos: 0, ultQtd: 0 };
  function lfConsulta() {
    if (!cfg.limpaFav.ativo || lf.voo || lf.fila.length || Date.now() < lf.prox) return;
    if (!podeConsultar(true)) return;
    if (!enviar({ t: 'market.favoritos' })) return;
    marcarReq(); lf.voo = Date.now(); lf.prox = Date.now() + cfg.limpaFav.intervaloMin * 60000;
  }
  function lfResposta(d) {
    if (!lf.voo) return; // resposta de uma tela aberta pelo jogador: não é minha
    lf.voo = 0;
    let m; try { m = JSON.parse(d); } catch (e) { return; }
    const fechados = (Array.isArray(m.linhas) ? m.linhas : []).filter((a) => a && a.id != null && a.estado && a.estado !== 'aberto');
    lf.ult = Date.now(); lf.ultQtd = fechados.length;
    lf.fila = fechados.map((a) => ({ id: a.id, estado: a.estado, nome: (a.ficha && a.ficha.nome) || (a.tipo || 'anúncio') }));
    lf.msg = fechados.length ? 'Removendo ' + fechados.length + ' favorito(s) que saíram do mercado…' : 'Nenhum favorito para limpar.';
    log('Limpeza de favoritos · ' + (Array.isArray(m.linhas) ? m.linhas.length : 0) + ' favorito(s) consultado(s), ' + fechados.length + ' para limpar', fechados.length ? 'ok' : 'info');
    sujo = true;
  }
  function lfTick() {
    if (lf.voo && Date.now() - lf.voo > 12000) { lf.voo = 0; lf.msg = 'A lista de favoritos não respondeu; tento de novo no próximo ciclo.'; sujo = true; }
    if (lf.fila.length && Date.now() - lf.ultEnv >= 1500) {
      const f = lf.fila.shift();
      if (enviar({ t: 'market.favoritar', id: f.id, ativo: false })) {
        lf.ultEnv = Date.now(); lf.removidos++;
        log('Limpeza de favoritos · removi ' + f.nome + ' (' + f.estado + ', anúncio ' + f.id + ')', 'ok');
        if (!lf.fila.length) { lf.msg = 'Limpei ' + lf.ultQtd + ' favorito(s) às ' + new Date().toLocaleTimeString('pt-BR') + '.'; }
        sujo = true;
      } else lf.fila.unshift(f);
    }
    lfConsulta();
  }
  // ---------- laço principal ----------
  function consultaRegra() {
    const regras = cfg.regras.filter(regraValida);
    if (!regras.length) return false;
    const pares = []; for (const x of regras) for (const m of moedasDe(x)) pares.push([x, m]); // cada regra consulta cada moeda marcada
    const [r, moeda] = pares[rotor % pares.length];
    if (aguardaPeso(r)) return false;
    rotor++;
    const extra = { precoMax: String(limiteDe(r, moeda)), moeda };
    if (r.shiny) extra.soShiny = true;
    Object.assign(extra, filtrosServidor(r, moeda));
    extra.semOutland = r.outland === 'omitir';
    if (r.especie) extra.busca = r.especie;
    if (!enviar(pedidoLista(extra))) return false;
    marcarReq(); S.consultas++; pendConsulta = { tipo: 'regra', em: Date.now(), regra: r };
    return true;
  }
  function tick() {
    { const mt = cfg.manter; if (mt && (mt.regrasAtivo !== ativo || mt.imedAtivo !== IMED.ativo || mt.imedLimite !== IMED.limite)) { mt.regrasAtivo = ativo; mt.imedAtivo = IMED.ativo; mt.imedLimite = IMED.limite; salvar(); } } // lembra se estava ligada, para o "manter ligada"
    const ws = getWs(); const aberto = !!(ws && ws.readyState === 1);
    pump(); renTick(); if (aberto && lider) { apFavoritar(); lfTick(); } agTick();
    if (ag.colSuja && Date.now() < ag.visAte && Date.now() - ag.ultCol > 3000) agEnviarColecao(false);
    if (busca.carregando && !fila.length && (!pendConsulta || pendConsulta.tipo !== 'busca' || Date.now() - pendConsulta.em > 10000)) { busca.carregando = false; busca.msg = busca.rows.length + ' anúncio(s) em retenção (algumas páginas não responderam).'; pendConsulta = null; sujo = true; }
    if (cons.carregando && cons.voo && cons.voo.size) {
      // o jogo às vezes ignora em silêncio um pedido de uma rajada: refaz só as páginas que não vieram (até 3 vezes cada)
      for (const [pg, t] of [...cons.voo]) {
        if (Date.now() - t <= 6000) continue;
        cons.voo.delete(pg); cons.tentP[pg] = (cons.tentP[pg] || 0) + 1;
        if (cons.tentP[pg] <= 3) { cons.refaz.push(pg); log('Consulta: página ' + (pg + 1) + ' sem resposta, pedindo de novo (' + cons.tentP[pg] + '/3)', 'info'); }
        else { cons.perdidas++; log('Consulta: o jogo não respondeu a página ' + (pg + 1) + '; sigo sem ela.', 'erro'); }
        sujo = true;
      }
      if (cons.carregando && (cons.perdidas >= 3 || (cons.perdidas && !cons.totPags))) { cons.carregando = false; cons.voo.clear(); cons.refaz = []; cons.msg = 'O jogo não respondeu à consulta (' + cons.perdidas + ' página(s) sem resposta). ' + (cons.rows.length ? cons.rows.length + ' encontrado(s) até aqui. ' : '') + 'Tente de novo em instantes; se persistir, veja o Registro.'; log(cons.msg, 'erro'); sujo = true; return; }
      if (cons.carregando && !cons.voo.size && !cons.refaz.length && cons.prox >= Math.min(cons.pags, cons.totPags || 1, cons.fim == null ? 1e9 : cons.fim)) fimConsulta(false);
    }
    const ultimaCons = cons.carregando ? Math.min(cons.pags, cons.totPags || 1, cons.fim == null ? 1e9 : cons.fim) : 0;
    if (aberto && lider && cons.carregando && !fila.length && cons.voo.size === 0 && (cons.refaz.length || cons.prox < ultimaCons) && !aguardaPeso(cons.regra) && podeConsultar(true, true)) {
      // a 1ª página vai sozinha (descobre o total); depois saem várias de uma vez (rajada), com uma folga curta entre elas
      const pgs = []; while (cons.refaz.length && pgs.length < cons.lote) { const pg = cons.refaz.shift(); if (!cons.feitas.has(pg)) pgs.push(pg); }
      const qtdNovas = cons.prox === 0 ? 1 : Math.max(0, Math.min(cons.lote - pgs.length, ultimaCons - cons.prox));
      for (let n = 0; n < qtdNovas; n++) { const pg = cons.prox++; if (!cons.feitas.has(pg)) pgs.push(pg); }
      marcarReq();
      pgs.forEach((pg, n) => {
        cons.voo.set(pg, Date.now() + n * 250); S.consultas++;
        setTimeout(() => { if (cons.carregando && cons.voo.has(pg)) enviar(pedidoLista(Object.assign({}, cons.extra, { pagina: pg }))); }, n * 250);
      });
      if (!pgs.length && !cons.voo.size && !cons.refaz.length) fimConsulta(false);
    } else if (aberto && lider && fila.length && podeConsultar(true)) {
      const q = fila.shift();
      if (enviar(q)) { marcarReq(); S.consultas++; pendConsulta = { tipo: 'busca', em: Date.now() }; }
    } else if (aberto && lider && podeConsultar()) {
      if (fila.length) {
        const q = fila.shift();
        if (enviar(q)) { marcarReq(); S.consultas++; pendConsulta = { tipo: 'busca', em: Date.now() }; }
      } else if (apDevido() && (!ativo || ap.alt || ap.ciclo)) {
        ap.alt = false; apConsulta();
      } else if (ativo) {
        ap.alt = true;
        const ocupado = [...alvos.values()].some((a) => a.status === 'agendado' && a.compravelEm - agora() < 3000);
        if (!ocupado) consultaRegra();
      }
    }
    if (ativo && !cfg.regras.some(regraValida)) S.msg = cfg.regras.some((x) => x.ativo && x.comprados >= x.qtd) ? 'Ligado, mas as regras já atingiram a quantidade (' + cfg.regras.filter((x) => x.ativo && x.comprados >= x.qtd).map((x) => x.comprados + '/' + x.qtd).join(', ') + '). Zere a contagem ou aumente a quantidade.' : 'Ligado, mas nenhuma regra válida (precisa de preço máximo e de pelo menos um filtro).';
    else if (ativo && !aberto) S.msg = 'Sem conexão com o jogo.';
    else if (ativo && S.msg.indexOf('Pausei') === 0 && Date.now() >= pausaRl) S.msg = 'Procurando… ' + cfg.regras.filter(regraValida).length + ' regra(s) ativa(s).';
    else if (ativo && S.msg.indexOf('Achei') !== 0 && S.msg.indexOf('Devagar') === -1 && S.msg.indexOf('avisou') === -1) S.msg = 'Procurando… ' + cfg.regras.filter(regraValida).length + ' regra(s) ativa(s).';
    if (Date.now() - ultEmit > 2000) sujo = true;
    if (sujo && Date.now() - ultEmit > 400) emitir();
  }

  // ---------- renovação automática de anúncios (Meus anúncios) ----------
  // O jogo só deixa mudar o preço de novo 30 min depois; a edição leva o anúncio ao topo dos recentes.
  const ren = { ativo: !!cfg.renAtivo, meus: [], em: 0, pend: 0, forcar: !!cfg.renAtivo, msg: cfg.renAtivo ? 'Ligada · carregando seus anúncios…' : 'Desligada.', voo: new Map(), renovadas: cfg.renTotal || 0 };
  function aoMeus(m) {
    ren.pend = 0; ren.em = Date.now();
    const linhas = (m.linhas || []).filter((l) => l && l.tipo === 'pokemon').map((l) => Object.assign(ln(l), { editavelEm: Number(l.editavelEm) || 0, qtd: l.qtd || 1 }));
    ren.meus = linhas;
    agResolverMeus();
    const ids = new Set(linhas.map((l) => l.id));
    // confirmações e anúncios que sumiram
    for (const [id, v] of [...ren.voo]) {
      const l = linhas.find((x) => x.id === id);
      if (l && l.preco === v.preco) {
        ren.voo.delete(id);
        const r = cfg.renova.find((x) => x.id === id);
        if (r) { r.renovacoes++; r.ultima = Date.now(); salvar(); }
        ren.renovadas++; cfg.renTotal = ren.renovadas; salvar();
        log('Anúncio renovado: ' + l.nome + ' Nv ' + l.level + ' (' + id + ') agora por ' + fmtN(l.preco) + (r ? ' · renovações: ' + r.renovacoes : ''), 'ok');
      }
    }
    // regras de anúncios que não são mais seus (vendidos, removidos, expirados): saem da lista depois de 2 consultas seguidas sem eles
    { const antes = cfg.renova.length;
      for (const r of cfg.renova) { if (ids.has(r.id)) r.faltas = 0; else r.faltas = (r.faltas || 0) + 1; }
      const saem = linhas.length ? cfg.renova.filter((r) => (r.faltas || 0) >= 2 && !ren.voo.has(r.id)) : [];
      if (saem.length) { cfg.renova = cfg.renova.filter((r) => !saem.includes(r)); salvar(); log('Renovação: ' + saem.length + ' anúncio(s) que não estão mais com você foram tirados da lista (' + saem.map((x) => x.nome || x.id).slice(0, 5).join(', ') + (saem.length > 5 ? '…' : '') + ')', 'info'); }
      void antes; }
    for (const r of cfg.renova) {
      if (r.ativo && r.id && !ids.has(r.id) && !r.sumiu) { r.sumiu = true; log('Anúncio ' + (r.nome || r.id) + ' não está mais em "Meus anúncios" (vendido, removido ou expirou). Renovação encerrada para ele.', 'info'); }
    }
    sujo = true;
  }
  function renTick() {
    if (!ren.ativo || !lider) return;
    const ws = getWs(); if (!ws || ws.readyState !== 1) { ren.msg = 'Sem conexão com o jogo.'; return; }
    const regras = cfg.renova.filter((r) => renValida(r) && !r.sumiu);
    if (!regras.length) { ren.msg = 'Ligada, mas nenhum anúncio configurado (precisa de Preço A e Preço B diferentes, mínimo 2).'; return; }
    const agoraSrv = agora();
    // 1) renova o que já pode
    for (const r of regras) {
      const l = ren.meus.find((x) => x.id === r.id);
      if (!l || l.estado !== 'aberto') continue;
      const v = ren.voo.get(r.id);
      if (v && Date.now() - v.em < 25000) continue;
      const devido = Math.max(l.editavelEm, (l.criadoEm || 0) + r.intervaloMin * 60000) + 1500;
      if (agoraSrv < devido) continue;
      if (!podeConsultar(true)) continue;
      const alvoPreco = l.preco === r.a ? r.b : r.a;
      if (alvoPreco < 2) continue;
      if (enviar({ t: 'market.editar', id: r.id, preco: alvoPreco, moeda: l.moeda || 'gold' })) {
        marcarReq(); ren.voo.set(r.id, { em: Date.now(), preco: alvoPreco });
        log('Renovando ' + l.nome + ' Nv ' + l.level + ' (' + r.id + '): ' + fmtN(l.preco) + ' → ' + fmtN(alvoPreco), 'info');
        ren.em = 0; // pede a lista de novo logo em seguida para confirmar
        return;
      }
    }
    // 2) mantém a lista de anúncios atualizada
    const proximo = regras.map((r) => { const l = ren.meus.find((x) => x.id === r.id); return l ? Math.max(l.editavelEm, (l.criadoEm || 0) + r.intervaloMin * 60000) - agoraSrv : 0; });
    const urgente = ren.voo.size > 0 || proximo.some((p) => p <= 0 && !ren.meus.length);
    const espera = ren.forcar || urgente ? 3000 : 60000;
    if (!ren.pend && Date.now() - ren.em >= espera && podeConsultar(true)) {
      if (enviar({ t: 'market.meus' })) { marcarReq(); ren.pend = Date.now(); ren.forcar = false; }
    } else if (ren.pend && Date.now() - ren.pend > 12000) ren.pend = 0;
    const minP = Math.min.apply(null, proximo.concat([Infinity]));
    ren.msg = ren.meus.length ? 'Ligada · próxima renovação em ' + (minP <= 0 ? 'instantes' : Math.ceil(minP / 60000) + ' min') + ' · renovados: ' + ren.renovadas : 'Ligada · carregando seus anúncios…';
  }
  function renErro(d) {
    if (!ren.voo.size) return false;
    let txt = d.slice(0, 160); try { const j = JSON.parse(d); txt = j.msg || j.erro || j.mensagem || txt; } catch (e) { /* ignora */ }
    let ult = null; for (const [id, v] of ren.voo) if (!ult || v.em > ult.v.em) ult = { id, v };
    if (!ult || Date.now() - ult.v.em > 8000) return false;
    ren.voo.delete(ult.id);
    log('O jogo recusou a renovação do anúncio ' + ult.id + ': ' + String(txt).slice(0, 200), 'erro');
    ren.em = 0; ren.forcar = true;
    return true;
  }

  // ---------- painel ----------
  // a tela não usa a fila do agendamento dentro de cfg (ela vem em state.agenda) nem a lista de favoritos já feitos do Apoiar: não duplico
  function cfgParaTela() { const c = Object.assign({}, cfg); delete c.agenda; c.apoiar = Object.assign({}, cfg.apoiar, { feitos: [] }); return c; }
  function emitir() {
    sujo = false; ultEmit = Date.now();
    window.postMessage({
      ch: CH, from: 'rmtpoke', type: 'state', state: {
        versao: RMT_VERSAO,
        agenda: { ativo: cfg.agenda.ativo, dias: cfg.agenda.dias, espera: cfg.agenda.espera, armado: ag.armado, renovarAoPostar: cfg.agenda.renovarAoPostar, permanece: cfg.agenda.permanece, fila: cfg.agenda.fila, msg: ag.msg, max: ag.max, voo: ag.voo ? ag.voo.item.pid : 0, taxaDia: ag.taxaDia, diasMax: ag.diasMax, anuncios: ren.meus ? ren.meus.filter((l) => l.estado === 'aberto' || !l.estado).length : null, colecao: ag.colecao.length },
        limpaFav: { ativo: cfg.limpaFav.ativo, intervaloMin: cfg.limpaFav.intervaloMin, permanece: cfg.limpaFav.permanece, msg: lf.msg, ult: lf.ult, prox: cfg.limpaFav.ativo ? lf.prox : 0, removidos: lf.removidos, pendentes: lf.fila.length, consultando: !!lf.voo },
        apoiar: { ativo: cfg.apoiar.ativo, msg: ap.msg, favoritados: ap.favoritados, fila: ap.fila.length, varrendo: !!ap.ciclo, ultCiclo: ap.ultCiclo, proxEm: ap.proxEm, vistos: ap.vistos, feitos: apFeitos.size },
        ativo, lider, conectado: !!(getWs() && getWs().readyState === 1), offset, cfg: cfgParaTela(), msg: S.msg, stats: S,
        hist: hist.slice(0, 40), log: logs.slice(-80), busca, imed: { ativo: IMED.ativo, limite: IMED.limite, comprados: IMED.comprados }, manter: cfg.manter, ren: { ativo: ren.ativo, msg: ren.msg, em: ren.em, meus: ren.meus.slice(0, 60), renovadas: ren.renovadas }, cons: { rows: cons.rows.slice(0, 500), carregando: cons.carregando, msg: cons.msg, total: cons.total },
        alvos: [...alvos.values()].map((a) => ({ id: a.id, moeda: a.moeda === 'orb' ? 'orb' : 'gold', nome: a.nome, level: a.level, shiny: a.shiny, vendedor: a.vendedor, preco: a.preco, precoMax: a.precoMax, compravelEm: a.compravelEm, p: a.p, iv: a.iv, q: a.q, n: a.n, origem: a.origem, regraNome: a.regraNome || '', status: a.status, msg: a.msg || '' }))
      }
    }, '*');
  }
  function fimConsulta(cheio) {
    cons.carregando = false; cons.voo.clear(); cons.refaz = []; const tot = cons.totAnuncios || 0;
    cons.msg = !cons.rows.length ? (tot === 0 ? 'Nenhum Pokémon disponível com esses filtros no mercado agora.' : 'Nenhum Pokémon disponível com esses filtros (olhei ' + cons.total + ' anúncios' + (tot > cons.total ? ' de ' + tot : '') + ').' + (cons.notaMelhor ? ' Maior nota na fase escolhida entre os que olhei: ' + (Math.round(cons.notaMelhor * 1000) / 1000) + (cons.melhorTxt ? ' (' + cons.melhorTxt + ')' : '') + '.' : '')) : cons.rows.length + ' Pokémon encontrado(s)' + (cheio ? ' (limite de ' + cons.limite + ' atingido)' : '') + (cons.totAnuncios > cons.total ? ' · olhei ' + cons.total + ' de ' + cons.totAnuncios + ' anúncios' + (cheio ? '' : ' (aumente "Páginas" para ver mais)') : '') + '.';
    if (!cons.rows.length) {
      if (cons.retidos) cons.msg += ' Atenção: ' + cons.retidos + ' anúncio(s) bate(m) nos filtros mas não está(ão) aberto(s) para compra (em retenção/vendido).';
      if (cons.semPeso) cons.msg += ' Não consegui calcular o peso/nota de ' + cons.semPeso + ' anúncio(s) (espécie fora do catálogo do jogo?).';
    }
    if (cons.perdidas) cons.msg += ' ' + cons.perdidas + ' página(s) não responderam.';
    log('Consulta concluída: ' + cons.rows.length + ' encontrado(s), ' + cons.total + ' anúncio(s) vistos em ' + cons.feitas.size + ' página(s).', 'info');
    sujo = true;
  }
  function consultar(o) {
    o = o || {};
    if (cons.carregando) return;
    const orb = o.moeda === 'orb', lim0 = num(o.precoMax) > 0 ? Math.floor(num(o.precoMax)) : 9007199254740991;
    // a conferência (casa) lê o limite da moeda da consulta: sem isso toda linha em gemas era descartada
    const r = normRegra(Object.assign({}, o, { id: 'consulta', ativo: true, qtd: 1, usaGold: !orb, usaOrb: orb, precoMax: orb ? 0 : lim0, precoMaxOrb: orb ? lim0 : 0, precoMin: orb ? 0 : o.precoMin, precoMinOrb: orb ? o.precoMin : 0 }));
    if (temPeso(r)) PESO.carregar();
    const extra = { moeda: orb ? 'orb' : 'gold' };
    if (r.especie) extra.busca = r.especie;
    if (lim0 < 9007199254740991) extra.precoMax = String(lim0);
    if (r.shiny) extra.soShiny = true;
    Object.assign(extra, filtrosServidor(r, extra.moeda));
    extra.semOutland = r.outland === 'omitir'; extra.ordem = ordemOk(o.ordem);
    cons = { rows: [], carregando: true, total: 0, msg: 'Consultando…', em: Date.now(), regra: r, pag: 0, prox: 0, voo: new Map(), feitas: new Set(), refaz: [], tentP: {}, perdidas: 0, lote: Math.max(1, Math.min(10, Math.floor(num(o.lote) || 5))), totPags: 0, pags: Math.max(1, Math.min(400, Math.floor(num(o.paginas) || 400))), limite: Math.max(1, Math.min(500, Math.floor(num(o.limite) || 20))), extra };
    pendConsulta = null; fila = [];
    log('Consulta iniciada: ' + (r.especie || 'todas as espécies') + (lim0 < 9007199254740991 ? ' até ' + fmtN(lim0) : '') + ' em ' + (extra.moeda === 'orb' ? 'gemas' : 'coins') + ', até ' + cons.pags + ' página(s)', 'info');
    sujo = true;
  }
  function buscar(o) {
    o = o || {};
    if (busca.carregando) return;
    busca = { rows: [], em: Date.now(), carregando: true, total: 0, msg: 'Buscando…' };
    busca.limite = Math.max(1, Math.min(100, Math.floor(num(o.limite) || 5))); IMED.comprados = 0; IMED.limite = busca.limite;
    busca.moeda = o.moeda === 'orb' ? 'orb' : 'gold';
    fila = []; busca.outland = o.outland === 'incluir' || o.outland === 'so' ? o.outland : 'omitir';
    // mesmos filtros das regras e da consulta (P, IV, Q, N, nível, IVs, shiny, mega, lendário); a conferência final é o casa()
    const lim = num(o.precoMax) > 0 ? Math.floor(num(o.precoMax)) : 9007199254740991, orb = busca.moeda === 'orb';
    const rg = normRegra(Object.assign({}, o, { id: 'imed', especie: o.nome || '', ativo: true, modo: 'e', outland: busca.outland, qtd: 1, usaGold: !orb, usaOrb: orb, precoMax: orb ? 0 : lim, precoMaxOrb: orb ? lim : 0, precoMin: orb ? 0 : o.precoMin, precoMinOrb: orb ? o.precoMin : 0 }));
    if (temPeso(rg)) PESO.carregar();
    busca.regra = rg;
    const pags = Math.max(1, Math.min(4, Math.floor(num(o.paginas) || 2)));
    for (let p = 0; p < pags; p++) {
      const extra = { pagina: p, moeda: busca.moeda };
      if (o.nome) extra.busca = String(o.nome).slice(0, 40);
      if (lim < 9007199254740991) extra.precoMax = String(lim);
      if (rg.shiny) extra.soShiny = true;
      Object.assign(extra, filtrosServidor(rg, busca.moeda));
      extra.semOutland = o.outland !== 'incluir' && o.outland !== 'so'; extra.ordem = ordemOk(o.ordem);
      fila.push(pedidoLista(extra));
    }
    sujo = true;
  }
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.ch !== CH || m.from !== 'ui') return;
    if (m.type !== 'agenda-colecao' && m.type !== 'agenda-visivel') queueMicrotask(() => { if (sujo) { try { emitir(); } catch (e) { /* ignora */ } } }); // responde na hora (sem esperar o próximo ciclo)
    if (m.type === 'hello') { sujo = true; }
    else if (m.type === 'ativo') {
      ativo = !!m.value; S.msg = ativo ? 'Ligado.' : 'Desligado.'; log(ativo ? 'Compra automática de Pokémon LIGADA (' + cfg.regras.filter(regraValida).length + ' regra(s) válida(s))' : 'Compra automática de Pokémon desligada', 'info'); if (ativo) ultReq = 0; sujo = true;
    } else if (m.type === 'cfg') {
      { const mtv = cfg.manter, rv = cfg.renova, sm = cfg.simular, ra = cfg.renAtivo, ap = cfg.apoiar, lfc = cfg.limpaFav, rt = cfg.renTotal, ag = cfg.agenda; cfg = normCfg(m.cfg); precarregaPeso(); cfg.manter = mtv; cfg.renAtivo = ra; cfg.apoiar = ap; cfg.limpaFav = lfc; cfg.renTotal = rt; cfg.agenda = ag; if (!m.cfg || !Array.isArray(m.cfg.renova)) cfg.renova = rv; if (!m.cfg || m.cfg.simular === undefined) cfg.simular = sm; for (const r of cfg.renova) { const o = (rv || []).find((x) => x.id === r.id); if (o) { r.renovacoes = o.renovacoes; r.ultima = o.ultima; } } }
      // preserva a contagem de comprados que a tela não conhece
      salvar(); sujo = true;
    } else if (m.type === 'zerar-contagens') { cfg.regras.forEach((r) => { r.comprados = 0; }); salvar(); sujo = true; }
    else if (m.type === 'buscar') buscar(m);
    else if (m.type === 'consultar') consultar(m.filtros);
    else if (m.type === 'consulta-cancelar') { if (cons.carregando) { cons.carregando = false; cons.voo.clear(); cons.msg = 'Consulta cancelada após ' + cons.feitas.size + ' página(s)' + ' (' + cons.rows.length + ' encontrado(s) até aqui).'; log('Consulta cancelada pela pessoa.'); sujo = true; } }
    else if (m.type === 'imed-ativo') { IMED.ativo = !!m.value; if (num(m.limite) > 0) IMED.limite = Math.floor(num(m.limite)); log(IMED.ativo ? 'Compra Imediata LIGADA (até ' + IMED.limite + ' compra(s))' : 'Compra Imediata desligada', 'info'); sujo = true; }
    else if (m.type === 'manter') { if (m.regras !== undefined) cfg.manter.regras = !!m.regras; if (m.imed !== undefined) cfg.manter.imed = !!m.imed; salvar(); sujo = true; }
    else if (m.type === 'imed-limite') { if (num(m.limite) > 0) IMED.limite = Math.floor(num(m.limite)); sujo = true; }
    else if (m.type === 'simular') { /* modo simulação removido */ }
    else if (m.type === 'simular-antigo') { cfg.simular = !!m.value; salvar(); log(cfg.simular ? 'Modo SIMULAÇÃO ligado: as regras só avisam, não compram' : 'Modo SIMULAÇÃO desligado: as regras COMPRAM de verdade', 'info'); sujo = true; }
    else if (m.type === 'ren-ativo') { ren.ativo = !!m.value; cfg.renAtivo = ren.ativo; salvar(); ren.msg = ren.ativo ? 'Ligada.' : 'Desligada.'; if (ren.ativo) { ren.forcar = true; cfg.renova.forEach((r) => { r.sumiu = false; }); } log(ren.ativo ? 'Renovação automática LIGADA (' + cfg.renova.filter(renValida).length + ' anúncio(s))' : 'Renovação automática desligada', 'info'); sujo = true; }
    else if (m.type === 'ren-carregar') { ren.forcar = true; ren.em = 0; if (!ren.ativo) { const ws = getWs(); if (ws && ws.readyState === 1 && podeConsultar(true) && enviar({ t: 'market.meus' })) { marcarReq(); ren.pend = Date.now(); } } sujo = true; }
    else if (m.type === 'agenda-ativo') { cfg.agenda.ativo = !!m.value; ag.voo = null; ag.pausaAte = 0; if (cfg.agenda.ativo) { ren.em = 0; for (const x of cfg.agenda.fila) if (x.estado === 'recusado') { x.estado = 'fila'; x.msg = ''; x.tent = 0; } } salvar(); log(cfg.agenda.ativo ? 'Agendamento LIGADO (' + cfg.agenda.fila.filter((x) => x.estado === 'fila').length + ' na fila, ' + cfg.agenda.dias + ' dia(s) por anúncio)' : 'Agendamento desligado', 'info'); sujo = true; }
    else if (m.type === 'agenda-cfg') { const n = normAgenda(Object.assign({}, cfg.agenda, { dias: m.dias, espera: m.espera, renovarAoPostar: m.renovarAoPostar, permanece: m.permanece })); cfg.agenda.dias = n.dias; cfg.agenda.espera = n.espera; cfg.agenda.permanece = n.permanece; cfg.agenda.renovarAoPostar = n.renovarAoPostar; salvar(); sujo = true; }
    else if (m.type === 'agenda-add') {
      const novos = normAgenda({ fila: (Array.isArray(m.itens) ? m.itens : []).map((x) => Object.assign({}, x, { estado: 'fila' })) }).fila;
      for (const n of novos) { const c = ag.colecao.find((p) => p.id === n.pid); if (!c || cfg.agenda.fila.some((x) => x.pid === n.pid)) continue; n.nome = n.nome || (c.nome + ' Nv ' + c.level); n.pronto = 0; n.level = c.level; n.iv = c.iv; n.q = c.q; n.n = c.nota; n.p = c.potencia; n.sh = c.shiny ? 1 : 0; cfg.agenda.fila.push(n); }
      cfg.agenda.fila = cfg.agenda.fila.slice(0, 300); ag.colSuja = true; if (Date.now() < ag.visAte) agEnviarColecao(false); salvar(); sujo = true;
    }
    else if (m.type === 'agenda-edit') { const x = cfg.agenda.fila.find((y) => y.pid === Number(m.pid)); if (x) { const n = normAgenda({ fila: [Object.assign({}, x, m.campos || {}, { pid: x.pid })] }).fila[0]; if (n) Object.assign(x, n, { estado: x.estado, msg: x.msg, em: x.em, tent: x.tent, pronto: 0 }); salvar(); sujo = true; } }
    else if (m.type === 'agenda-retry') { const x = cfg.agenda.fila.find((y) => y.pid === Number(m.pid)); if (x && x.estado === 'recusado') { x.estado = 'fila'; x.msg = ''; x.tent = 0; x.pronto = 0; salvar(); sujo = true; } }
    else if (m.type === 'agenda-pronto') { const x = cfg.agenda.fila.find((y) => y.pid === Number(m.pid)); if (x && x.estado === 'fila') { x.pronto = m.value && x.preco > 0 ? 1 : 0; if (x.pronto) log('Agendamento: ' + x.nome + ' foi para a fila por ' + fmtN(x.preco) + ' (aguarda vaga)', 'info'); else log('Agendamento: ' + x.nome + ' voltou para pendentes', 'info'); salvar(); sujo = true; } }
    else if (m.type === 'agenda-remover') { const ids = new Set((Array.isArray(m.pids) ? m.pids : [m.pid]).map(Number)); cfg.agenda.fila = cfg.agenda.fila.filter((x) => !ids.has(x.pid)); ag.colSuja = true; if (Date.now() < ag.visAte) agEnviarColecao(false); salvar(); sujo = true; }
    else if (m.type === 'agenda-mover') { const k = cfg.agenda.fila.findIndex((y) => y.pid === Number(m.pid)); const d = m.dir === 'cima' ? -1 : 1; let k2 = k + d; while (k >= 0 && k2 >= 0 && k2 < cfg.agenda.fila.length && (cfg.agenda.fila[k2].estado === 'postado' || !!cfg.agenda.fila[k2].pronto !== !!cfg.agenda.fila[k].pronto)) k2 += d; /* pula anunciados e itens de outro grupo (pendentes x em fila) */ if (k >= 0 && k2 >= 0 && k2 < cfg.agenda.fila.length) { const [x] = cfg.agenda.fila.splice(k, 1); cfg.agenda.fila.splice(k2, 0, x); salvar(); sujo = true; } }
    else if (m.type === 'agenda-limpar') { cfg.agenda.fila = cfg.agenda.fila.filter((x) => x.estado !== 'postado'); ag.colSuja = true; if (Date.now() < ag.visAte) agEnviarColecao(false); salvar(); sujo = true; }
    else if (m.type === 'agenda-colecao') { ag.visAte = Date.now() + 15000; ag.busca = String(m.busca || '').trim().toLowerCase().slice(0, 40); if (['level', 'nome', 'p', 'iv', 'q', 'n', 'recente'].includes(m.ordem)) ag.ordem = m.ordem; agEnviarColecao(!!m.forcar); }
    else if (m.type === 'agenda-visivel') { ag.visAte = m.value ? Date.now() + 15000 : 0; if (m.value && ag.colSuja) agEnviarColecao(false); }
    else if (m.type === 'limpafav-cfg') { const at = cfg.limpaFav.ativo; cfg.limpaFav = normLimpaFav(Object.assign({}, m.limpaFav, { ativo: m.limpaFav && m.limpaFav.ativo != null ? m.limpaFav.ativo : at })); if (cfg.limpaFav.ativo && !at) { lf.prox = 0; log('Limpeza automática de favoritos LIGADA (a cada ' + cfg.limpaFav.intervaloMin + ' min)', 'info'); } else if (!cfg.limpaFav.ativo && at) log('Limpeza automática de favoritos desligada', 'info'); salvar(); sujo = true; }
    else if (m.type === 'limpafav-agora') { lf.prox = 0; lf.msg = 'Consultando seus favoritos…'; if (!lf.voo && !lf.fila.length && podeConsultar(true) && enviar({ t: 'market.favoritos' })) { marcarReq(); lf.voo = Date.now(); lf.prox = Date.now() + cfg.limpaFav.intervaloMin * 60000; } else lf.msg = 'Já estou consultando ou aguardando o limite do jogo; tente de novo em instantes.'; sujo = true; }
    else if (m.type === 'apoiar-ativo') { cfg.apoiar.ativo = !!m.value; if (cfg.apoiar.ativo) ap.proxEm = 0; ap.ciclo = null; ap.fila = []; salvar(); log(cfg.apoiar.ativo ? 'Apoiar amigo LIGADO (' + cfg.apoiar.nicks.length + ' amigo(s))' : 'Apoiar amigo desligado', 'info'); sujo = true; }
    else if (m.type === 'apoiar-cfg') { const f = cfg.apoiar.feitos, at = cfg.apoiar.ativo; cfg.apoiar = normApoiar(Object.assign({}, m.apoiar, { ativo: at, feitos: f })); if (!cfg.apoiar.permanece) log('Apoiar amigo: ao logar de novo ele começa desligado (a lista de amigos continua salva)', 'info'); salvar(); sujo = true; }
    else if (m.type === 'ren-limpar') {
      if (!ren.em || !ren.meus) { log('Limpar anúncios: carregue seus anúncios primeiro', 'info'); }
      else { const ids = new Set(ren.meus.map((l) => l.id)); const n = cfg.renova.length; cfg.renova = cfg.renova.filter((x) => ids.has(x.id)); salvar(); log('Limpar anúncios: ' + (n - cfg.renova.length) + ' regra(s) de anúncios que não são mais seus removida(s); ' + cfg.renova.length + ' mantida(s)', 'ok'); }
      sujo = true;
    }
    else if (m.type === 'ren-cfg') {
      const novas = (Array.isArray(m.regras) ? m.regras : []).slice(0, 200).map(normRen).filter((x) => x.id);
      const mapa = new Map(cfg.renova.map((x) => [x.id, x]));
      for (const n of novas) { const o = mapa.get(n.id); if (o) { n.renovacoes = Math.max(n.renovacoes, o.renovacoes); n.ultima = Math.max(n.ultima, o.ultima); } mapa.set(n.id, n); }
      cfg.renova = [...mapa.values()].slice(0, 200); salvar(); sujo = true;
    }
    else if (m.type === 'armar') {
      const a = busca.rows.find((r) => r.id === m.id);
      if (!a) return;
      const pm = num(m.precoMax);
      agendar(a, 'imediata', { precoMax: pm > 0 ? Math.floor(pm) : a.preco });
      S.msg = 'Compra Imediata armada: ' + a.nome + ' Nv ' + a.level;
      sujo = true;
    } else if (m.type === 'desarmar') { const a = alvos.get(m.id); if (a && a.status === 'agendado') { alvos.delete(m.id); log('Compra cancelada pelo usuário: ' + a.nome + ' (anúncio ' + a.id + ')', 'info'); } sujo = true; }
    else if (m.type === 'limpar-hist') { hist = []; salvarHist(); sujo = true; }
    else if (m.type === 'limpar-log') { logs = []; logSujo = true; sujo = true; }
  });

  // ---------- ligação com o jogo ----------
  if (BUS && BUS.on) BUS.on(aoMensagem);
  try {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      lider = false;
      navigator.locks.request('ateforp-rmtpoke', { ifAvailable: true }, (lock) => { if (!lock) return; lider = true; sujo = true; return new Promise(() => {}); });
    }
  } catch (e) { lider = true; }

  // O relógio roda também num Worker: abas em segundo plano seguram os temporizadores da página, o Worker não.
  let usouWorker = false;
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(1)},20)'], { type: 'text/javascript' })));
    w.onmessage = () => { try { pump(); } catch (e) { /* ignora */ } };
    usouWorker = true;
  } catch (e) { /* o jogo pode bloquear Workers: fica só o setInterval abaixo */ }
  setInterval(() => { try { tick(); } catch (e) { /* ignora */ } }, usouWorker ? 250 : 50);
  window.__ateforpRmtPokeDbg = { cfg: () => cfg, alvos, emVoo, tick, pump, casa, ln, mem: () => ({ heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, logs: logs.length, hist: hist.length, alvos: alvos.size, tentado: tentado.size, simVistos: simVistos.size, emVoo: emVoo.size, fila: fila.length, filaWs: window.__PM_BUS && window.__PM_BUS.q ? Object.fromEntries(Object.entries(window.__PM_BUS.q).map(([k, v]) => [k, v.length])) : null }) };
})();
