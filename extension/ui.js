'use strict';
/*
 * Interface do painel (roda no mundo isolado da extensão, dentro de um Shadow DOM criado pelo panel.js).
 * Lê/grava a configuração no chrome.storage; o motor (engine.js) e a ponte (bridge.js) fazem o resto.
 */

// Itens do mercado já mapeados: id -> [nome, categoria]. Itens novos são aprendidos automaticamente
// (o motor procura no mercado do jogo) e aparecem na categoria "Outros".
const SEED = {
  2: ['Ancient Stone', 'stone'], 23: ['Cocoon Stone', 'stone'], 31: ['Darkness Stone', 'stone'],
  40: ['Earth Stone', 'stone'], 45: ['Enigma Stone', 'stone'], 49: ['Feather Stone', 'stone'],
  53: ['Fire Stone', 'stone'], 66: ['Heart Stone', 'stone'], 71: ['Ice Stone', 'stone'],
  76: ['Leaf Stone', 'stone'], 87: ['Metal Stone', 'stone'], 106: ['Punch Stone', 'stone'],
  109: ['Rock Stone', 'stone'], 133: ['Thunder Stone', 'stone'], 139: ['Venom Stone', 'stone'],
  142: ['Water Stone', 'stone'], 209: ['Sun Stone', 'stone'],
  40530: ['AoE TM Disk Piece', 'fragment'], 59194: ['TM Disk Piece', 'fragment'],
  70011: ['Key Fragment', 'fragment'], 70012: ['Shiny Stone Fragment', 'fragment'],
  70013: ['', 'fragment'], 70014: ['Mega Stone Fragment', 'fragment'],
  70015: ['Mega Shiny Stone Fragment', 'fragment'], 70017: ['', 'fragment'],
  70000: ['Bronze Boss Token', 'boss'],
  70040: ['Common House', 'casa'], 70041: ['', 'casa'], 70042: ['', 'casa'],
  70080: ['', 'bicicleta'], 70081: ['Uncommon Bicycle', 'bicicleta'], 70082: ['', 'bicicleta'],
  70095: ['Safari Ticket', 'ticket']
};
const CATS = [['stone', 'Pedras'], ['fragment', 'Fragmentos'], ['boss', 'Boss Tokens'], ['casa', 'Casas'],
  ['bicicleta', 'Bicicletas'], ['ticket', 'Tickets'], ['outros', 'Outros']];

const mil = (v) => { v = Number(v) || 0; return Math.round(v < 50 ? v * 1000 : v).toLocaleString('pt-BR'); };   // Q/N em milésimos, como o jogo mostra
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
function short(n) {
  n = Number(n || 0);
  const f = (v, s) => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + s;
  if (n >= 1e9) return f(n / 1e9, 'B');
  if (n >= 1e6) return f(n / 1e6, 'M');
  if (n >= 1e4) return f(n / 1e3, 'k');
  return fmt(n);
}
const when = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function parseNum(s) {
  s = String(s).trim().toLowerCase().replace(/\s/g, '');
  let mult = 1;
  const suf = s.slice(-1);
  if (suf === 'k' || suf === 'm' || suf === 'b') {
    mult = { k: 1e3, m: 1e6, b: 1e9 }[suf];
    s = s.slice(0, -1).replace(',', '.');
  } else {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  const v = parseFloat(s);
  return Number.isFinite(v) ? Math.round(v * mult) : 0;
}

// Campo de dinheiro: põe os pontos de milhar ENQUANTO você digita (1234567 -> 1.234.567), mantendo o cursor no lugar.
// Se você usar atalho (50m, 1,5b, 300k) o campo não mexe no que está sendo escrito.
function dinheiroAoDigitar(input) {
  input.setAttribute('inputmode', 'numeric'); input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => {
    const v = input.value;
    if (/[a-z,]/i.test(v)) return;
    const pos = input.selectionStart == null ? v.length : input.selectionStart;
    const digitosAntes = v.slice(0, pos).replace(/\D/g, '').length;
    const dig = v.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const novo = dig.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (novo === v) return;
    input.value = novo;
    let n = 0, p = 0;
    while (p < novo.length && n < digitosAntes) { if (/\d/.test(novo[p])) n++; p++; }
    try { input.setSelectionRange(p, p); } catch (e) { /* ignora */ }
  });
  return input;
}

function createUI(root) {
  const $ = (id) => root.getElementById(id);

  // ---------- ícones das moedas (coins e gemas) ----------
  // Em vez de mexer em cada texto que cita a moeda, um observador troca as palavras "coins"/"gemas" por ícone + palavra
  // em qualquer lugar do painel (tentativas, logs, histórico, resumos, listas), inclusive no que for criado depois.
  const SVGNS = 'http://www.w3.org/2000/svg';
  const iconeMoeda = (tipo) => {
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'mi ' + tipo); s.setAttribute('aria-hidden', 'true');
    const f = (tag, at) => { const n = document.createElementNS(SVGNS, tag); for (const k in at) n.setAttribute(k, at[k]); s.appendChild(n); };
    if (tipo === 'gem') { f('path', { d: 'M4 7.5 7.5 3h5L16 7.5 10 17z', fill: '#e86fc2', stroke: '#9a2f7a', 'stroke-width': '1.2', 'stroke-linejoin': 'round' }); f('path', { d: 'M4 7.5h12M7.5 3 10 7.5 12.5 3M10 7.5V17', fill: 'none', stroke: '#ffd0f0', 'stroke-width': '.9', 'stroke-linejoin': 'round' }); }
    else { f('circle', { cx: 10, cy: 10, r: 8.2, fill: '#f2c230', stroke: '#9b6b00', 'stroke-width': '1.3' }); f('circle', { cx: 10, cy: 10, r: 5.3, fill: 'none', stroke: '#c58a00', 'stroke-width': '1.2' }); f('path', { d: 'M7.2 5.2a6 6 0 0 1 4-1', fill: 'none', stroke: '#fff3b0', 'stroke-width': '1.2', 'stroke-linecap': 'round' }); }
    return s;
  };
  // ícones das categorias do Mercado, no estilo do jogo: Mega Evolução (DNA rosa) e Lendários (coroa dourada)
  const iconeTipo = (tipo) => {
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'ti ' + tipo); s.setAttribute('aria-hidden', 'true');
    const f = (tag, at) => { const n = document.createElementNS(SVGNS, tag); for (const k in at) n.setAttribute(k, at[k]); s.appendChild(n); };
    if (tipo === 'mega') { for (const d of ['M6 2c0 4 8 4 8 8s-8 4-8 8', 'M14 2c0 4-8 4-8 8s8 4 8 8']) f('path', { d, fill: 'none', stroke: '#e86fc2', 'stroke-width': '1.7', 'stroke-linecap': 'round' }); for (const y of [5.2, 10, 14.8]) f('path', { d: 'M7 ' + y + 'h6', stroke: '#f7a8dc', 'stroke-width': '1.3', 'stroke-linecap': 'round' }); }
    else { f('path', { d: 'M2.5 15.5 3.5 6l4.2 4.2L10 4l2.3 6.2L16.5 6l1 9.5z', fill: '#f2b52a', stroke: '#a56a00', 'stroke-width': '1.1', 'stroke-linejoin': 'round' }); f('path', { d: 'M3 17.4h14', stroke: '#a56a00', 'stroke-width': '1.3', 'stroke-linecap': 'round' }); }
    return s;
  };
  document.querySelectorAll && root.querySelectorAll('[data-ti]').forEach((n) => n.replaceWith(iconeTipo(n.dataset.ti)));
  // número + ícone da moeda (listas compactas: tentativas, histórico). moeda 'orb' = gemas; o resto = coins
  const pv = (v, moeda) => { const w = document.createElement('span'); w.className = 'mi-w'; w.append(fmt(v) + ' ', iconeMoeda(moeda === 'orb' || moeda === 'gem' ? 'gem' : 'coin')); return w; };
  const RE_MOEDA = /\b(coins?|gemas?|gems?)\b/gi;
  const PULA = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'SVG', 'svg']);
  let iconizando = false;
  function iconizarTexto(n) {
    const p = n.parentNode; if (!p || PULA.has(p.nodeName) || (p.classList && p.classList.contains('mi-w'))) return;
    const t = n.nodeValue; if (!t || t.length > 600) return; RE_MOEDA.lastIndex = 0; if (!RE_MOEDA.test(t)) return;
    RE_MOEDA.lastIndex = 0;
    const fr = document.createElement('span'); fr.className = 'mi-t'; let ult = 0, m;
    while ((m = RE_MOEDA.exec(t))) {
      if (m.index > ult) fr.append(t.slice(ult, m.index));
      const w = document.createElement('span'); w.className = 'mi-w'; w.append(iconeMoeda(/^g[ae]|^gem/i.test(m[1]) ? 'gem' : 'coin'), m[1]); fr.append(w); ult = m.index + m[0].length;
    }
    if (ult < t.length) fr.append(t.slice(ult));
    p.replaceChild(fr, n);
  }
  function iconizar(no) {
    if (no.nodeType === 3) { iconizarTexto(no); return; }
    if ((no.nodeType !== 1 && no.nodeType !== 11) || PULA.has(no.nodeName) || (no.classList && no.classList.contains('mi-w'))) return;
    const w = document.createTreeWalker(no, NodeFilter.SHOW_TEXT, { acceptNode: (x) => (x.parentNode && (PULA.has(x.parentNode.nodeName) || (x.parentNode.classList && x.parentNode.classList.contains('mi-w'))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const lista = []; while (w.nextNode()) lista.push(w.currentNode); lista.forEach(iconizarTexto);
  }
  { let fila = new Set(), agendado = 0;
    const roda = () => { agendado = 0; const l = fila; fila = new Set(); iconizando = true; try { l.forEach((n) => { if (n.isConnected) iconizar(n); }); } finally { iconizando = false; } };
    const obs = new MutationObserver((muts) => {
      if (iconizando) return;
      for (const mu of muts) { if (mu.type === 'characterData') fila.add(mu.target); else mu.addedNodes.forEach((n) => fila.add(n)); }
      if (fila.size && !agendado) agendado = requestAnimationFrame(roda);
    });
    obs.observe(root, { subtree: true, childList: true, characterData: true });
    fila.add(root); agendado = requestAnimationFrame(roda);
  }
  let cfg = { enabled: false, intervalMs: 5000, rules: [] };
  let estado = null;
  let saveTimer = null;
  let storageDead = false;
  let mismatchSince = 0;
  let tab = 'captura';
  let sub = 'compras';
  let cs = null;            // estado do módulo de captura/estoque (catch.js)
  const listeners = [];
  const catchCmd = (o) => window.postMessage(Object.assign({ ch: 'ateforp', from: 'ui' }, o), '*');

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { chrome.storage.local.set({ cfg }); storageDead = false; } catch (err) { storageDead = true; renderStatus(); }
    }, 250);
  }
  const cmd = (o) => chrome.storage.local.set({ cmd: Object.assign({ ts: Date.now() }, o) });

  // ---------- catálogo ----------
  function itemInfo(id) {
    const learned = (estado && estado.catalog && estado.catalog[id] && estado.catalog[id].nome) || '';
    const seed = SEED[id];
    return { nome: learned || (seed && seed[0]) || '', cat: seed ? seed[1] : 'outros' };
  }
  const itemName = (id) => itemInfo(id).nome || ('Item #' + id);
  const marketOf = (id) => (estado && estado.market && estado.market[id]) || null;

  function allItemIds() {
    const ids = new Set(Object.keys(SEED).map(Number));
    if (estado) {
      Object.keys(estado.catalog || {}).forEach((i) => ids.add(Number(i)));
      Object.keys(estado.market || {}).forEach((i) => ids.add(Number(i)));
    }
    return [...ids];
  }

  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    Object.assign(e, props || {});
    for (const k of kids) if (k != null && k !== false) e.append(k);
    return e;
  }

  // ---------- regras ----------
  function infoText(itemId) {
    const m = marketOf(itemId);
    if (!m) return 'sem dados do mercado ainda (abra o jogo)';
    const orbT = m.minOrb != null ? ' · gemas: menor agora ' + fmt(m.minOrb) : '';
    if (m.minGold == null) return 'sem anúncios em coins agora' + (m.minOrb != null ? ' · só em gemas: menor agora ' + fmt(m.minOrb) : '');
    return 'coins: menor agora ' + fmt(m.minGold) + (m.mediaGold ? ' · média 7 dias ' + fmt(m.mediaGold) : '') + ' · ' + fmt(m.anuncios) + ' anúncios' + orbT;
  }

  function numField(label, value, onChange, opts) {
    const input = el('input', { type: 'text', value: opts && opts.raw ? String(value) : fmt(value) });
    if (!(opts && opts.raw)) dinheiroAoDigitar(input);
    input.addEventListener('change', () => {
      const v = parseNum(input.value);
      onChange(v);
      input.value = opts && opts.raw ? String(v) : fmt(v);
      save();
    });
    return el('label', {}, label, input);
  }

  const cur = (id) => cfg.rules.find((x) => x.id === id);
  // itens recolhidos: só o resumo do que está sendo comprado (lembra entre aberturas do painel)
  const recolhidos = new Set(); try { JSON.parse(localStorage.getItem('ateforp_rcol') || '[]').forEach((x) => recolhidos.add(x)); } catch (e) { /* ignora */ }
  const salvaRecolhidos = () => { try { localStorage.setItem('ateforp_rcol', JSON.stringify([...recolhidos])); } catch (e) { /* ignora */ } };

  function renderRules() {
    const box = $('rules');
    box.textContent = '';
    if (cfg.rules.length > 1) {
      const todos = (rec) => { cfg.rules.forEach((x) => { if (rec) recolhidos.add(x.id); else recolhidos.delete(x.id); }); salvaRecolhidos(); cfg.rules.forEach((x) => { const c = $('rule-' + x.id); if (c) { c.classList.toggle('min', rec); const b = c.querySelector('.rtog'); if (b) b.textContent = rec ? '▸' : '▾'; } }); };
      box.append(el('div', { className: 'rtodos' }, el('button', { className: 'link', textContent: '▸ Recolher todos', onclick: () => todos(true) }), el('button', { className: 'link', textContent: '▾ Expandir todos', onclick: () => todos(false) })));
    }
    if (!cfg.rules.length) {
      box.append(el('div', { className: 'empty', textContent: 'Nenhum item configurado. Use "+ Adicionar item" abaixo.' }));
      return;
    }
    for (const r of cfg.rules) {
      const card = el('div', { className: 'rule', id: 'rule-' + r.id });
      const act = el('input', { type: 'checkbox', checked: r.ativo !== false, title: 'Ativar este item' });
      act.addEventListener('change', () => { const c = cur(r.id); if (c) c.ativo = act.checked; save(); });
      const reset = el('button', { className: 'icon', textContent: '↺', title: 'Zerar contagem deste item' });
      reset.addEventListener('click', () => cmd({ type: 'reset', ruleId: r.id }));
      const del = el('button', { className: 'icon', textContent: '✕', title: 'Remover item' });
      del.addEventListener('click', () => { cfg.rules = cfg.rules.filter((x) => x.id !== r.id); save(); renderRules(); renderPicker(); });

      const name = el('span', { className: 'name' }, itemName(r.itemId), el('small', { textContent: '  #' + r.itemId }));
      const tog = el('button', { className: 'icon rtog', title: 'Recolher/expandir este item' });
      const aplicaRec = () => { const c = recolhidos.has(r.id); card.classList.toggle('min', c); tog.textContent = c ? '▸' : '▾'; };
      tog.addEventListener('click', () => { if (recolhidos.has(r.id)) recolhidos.delete(r.id); else recolhidos.add(r.id); salvaRecolhidos(); aplicaRec(); });
      aplicaRec();
      card.append(el('div', { className: 'top' }, tog, act, name, reset, del));
      card.append(el('div', { className: 'res1 mut' }));
      card.append(el('div', { className: 'grid' },
        numField('Coins: preço mín.', r.min, (v) => { const c = cur(r.id); if (c) c.min = v; refreshRules(); }),
        numField('Coins: preço máx.', r.max, (v) => { const c = cur(r.id); if (c) c.max = v; refreshRules(); }),
        numField('Coins: quantidade', r.qtd, (v) => { const c = cur(r.id); if (c) c.qtd = v; refreshRules(); }),
        numField('Coins: sorteios simult. (0 = todos)', r.simult || 0, (v) => { const c = cur(r.id); if (c) { c.simult = Math.max(0, v); c.v = 2; } }, { raw: true })
      ));
      // moeda de compra: coins e/ou gemas, nenhuma obrigatória; a faixa de preço é separada por moeda
      const usaG = el('input', { type: 'checkbox', checked: r.usaGold !== false }), usaO = el('input', { type: 'checkbox', checked: !!r.usaOrb });
      usaG.addEventListener('change', () => { const c = cur(r.id); if (c) c.usaGold = usaG.checked; save(); renderRules(); });
      usaO.addEventListener('change', () => { const c = cur(r.id); if (c) { c.usaOrb = usaO.checked; if (c.usaOrb && !(c.qtdOrb > 0)) c.qtdOrb = 1; } save(); renderRules(); });
      card.append(el('div', { className: 'moedas' }, el('span', { className: 'mut', textContent: 'Comprar com: ' }), el('label', { className: 'chk' }, usaG, ' Coins'), el('label', { className: 'chk' }, usaO, ' Gemas')));
      if (r.usaGold === false) card.querySelector('.grid').querySelectorAll('input').forEach((i) => { i.disabled = true; });
      if (r.usaOrb) card.append(el('div', { className: 'grid' },
        numField('Gemas: preço mín.', r.minOrb || 0, (v) => { const c = cur(r.id); if (c) c.minOrb = v; refreshRules(); }),
        numField('Gemas: preço máx.', r.maxOrb || 0, (v) => { const c = cur(r.id); if (c) c.maxOrb = v; refreshRules(); }),
        numField('Gemas: quantidade', r.qtdOrb || 0, (v) => { const c = cur(r.id); if (c) c.qtdOrb = v; refreshRules(); }),
        numField('Gemas: sorteios simult. (0 = todos)', r.simultOrb || 0, (v) => { const c = cur(r.id); if (c) { c.simultOrb = Math.max(0, v); c.v = 2; } }, { raw: true })));
      card.append(el('div', { className: 'info', textContent: infoText(r.itemId) }));
      card.append(el('div', { className: 'bar' }, el('i', { className: 'fill' })));
      card.append(el('div', { className: 'prog' }, el('span', { className: 'got' }), el('span', { className: 'range' })));
      box.append(card);
    }
    refreshRules();
  }

  // atualiza barras, contagens e textos sem recriar os campos (não tira o foco de quem está digitando)
  function refreshRules() {
    const progress = (estado && estado.progress) || {};
    for (const r of cfg.rules) {
      const card = $('rule-' + r.id);
      if (!card) continue;
      const gG = progress[r.id] || 0, gO = progress[r.id + ':orb'] || 0;
      const useG = r.usaGold !== false, useO = !!r.usaOrb;
      const got = (useG ? gG : 0) + (useO ? gO : 0), meta = (useG ? r.qtd : 0) + (useO ? (r.qtdOrb || 0) : 0);
      const pct = meta > 0 ? Math.min(100, Math.round((got / meta) * 100)) : 0;
      card.classList.toggle('done', meta > 0 && (!useG || gG >= r.qtd) && (!useO || gO >= (r.qtdOrb || 0)));
      card.querySelector('.fill').style.width = pct + '%';
      card.querySelector('.got').textContent = useO ? 'comprado ' + [useG ? gG + '/' + r.qtd + ' em coins' : '', gO + '/' + (r.qtdOrb || 0) + ' em gemas'].filter(Boolean).join('\n') : 'comprado ' + gG + ' / ' + r.qtd;
      const fg = r.usaGold !== false && r.max > 0, fo = !!r.usaOrb && r.maxOrb > 0;
      card.querySelector('.range').textContent = fg || fo ? 'faixa ' + [fg ? fmt(r.min) + ' – ' + fmt(r.max) + ' coins' : '', fo ? fmt(r.minOrb || 0) + ' – ' + fmt(r.maxOrb) + ' gemas' : ''].filter(Boolean).join('\n') : 'defina o preço máximo';
      card.querySelector('.info').textContent = infoText(r.itemId);
      const lin = [];
      if (useG) lin.push('coins: ' + gG + '/' + r.qtd + (fg ? ' · ' + fmt(r.min) + ' – ' + fmt(r.max) : ' · defina o preço máx.'));
      if (useO) lin.push('gemas: ' + gO + '/' + (r.qtdOrb || 0) + (fo ? ' · ' + fmt(r.minOrb || 0) + ' – ' + fmt(r.maxOrb) : ' · defina o preço máx.'));
      const rs = card.querySelector('.res1'); if (rs) { const t = (r.ativo === false ? 'desligado' : lin.length ? lin.join('\n') : 'nenhuma moeda marcada'); if (rs.textContent !== t) rs.textContent = t; }
    }
  }

  // ---------- seletor de itens ----------
  function addRule(itemId) {
    if (!itemId || cfg.rules.some((r) => r.itemId === itemId)) return;
    cfg.rules.push({ id: 'r' + Date.now().toString(36) + itemId, itemId, nome: itemInfo(itemId).nome, min: 0, max: 0, usaGold: true, usaOrb: false, minOrb: 0, maxOrb: 0, qtdOrb: 0, simultOrb: 0, qtd: 1, simult: 0, v: 2, ativo: true });
    save(); renderRules(); renderPicker();
  }

  function renderPicker() {
    const q = $('search').value.trim().toLowerCase();
    const box = $('pickList');
    const keepScroll = box.scrollTop;
    box.textContent = '';
    const ids = allItemIds().filter((id) => !q || itemName(id).toLowerCase().includes(q) || String(id).includes(q));
    $('pickerCount').textContent = '(' + allItemIds().length + ' itens no mercado)';
    const added = new Set(cfg.rules.map((r) => r.itemId));
    for (const [cat, label] of CATS) {
      const inCat = ids.filter((id) => itemInfo(id).cat === cat).sort((a, b) => itemName(a).localeCompare(itemName(b)));
      if (!inCat.length) continue;
      box.append(el('div', { className: 'grp', textContent: label }));
      for (const id of inCat) {
        const m = marketOf(id);
        const gems = m && m.minGold == null;
        const btn = el('button', { className: 'it' + (added.has(id) ? ' added' : '') + (gems ? ' gems' : ''), type: 'button' },
          el('span', { textContent: itemName(id) }),
          el('span', { textContent: added.has(id) ? 'já adicionado' : m ? (gems ? 'só em gemas' : 'menor ' + short(m.minGold) + (m.mediaGold ? ' · média ' + short(m.mediaGold) : '')) : '#' + id }));
        btn.addEventListener('click', () => { if (!added.has(id)) addRule(id); });
        box.append(btn);
      }
    }
    if (!box.children.length) box.append(el('div', { className: 'empty', textContent: 'Nenhum item encontrado.' }));
    box.scrollTop = keepScroll;
  }

  // ---------- captura e estoque (módulo catch.js, por postMessage) ----------
  const fmtNum = (n) => {
    if (!Number.isFinite(n)) return '—';
    const f = (v, s) => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + s;
    if (n >= 1e9) return f(n / 1e9, ' bi');
    if (n >= 1e6) return f(n / 1e6, ' mi');
    if (n >= 1e4) return f(n / 1e3, ' mil');
    return Math.round(n).toLocaleString('pt-BR');
  };
  let estSig = '';

  function renderCatch() {
    if (!cs) return;
    $('capOn').checked = !!cs.ativo;
    $('capAuto').checked = !!cs.autoLigar;
    if (root.activeElement !== $('capBolaTela')) $('capBolaTela').value = String(cs.capBolaTela || 0);
    $('capHud').checked = cs.capHud !== false;
    root.querySelectorAll('#hudSec input').forEach((i) => { i.checked = !cs.capHudSec || cs.capHudSec[i.dataset.hs] !== false; });
    $('capTelaInfo').textContent = cs.capSemTela ? 'Capturas feitas sem a lista da tela: ' + cs.capSemTela : '';
    $('ocultarSorteio').checked = !!cs.ocultarSorteio;
    $('capHint').textContent = cs.ativo ? 'ligada' : 'desligada';
    $('conHint').textContent = cs.conectado ? (cs.pronto ? 'conectado' : 'conectado, carregando…') : 'sem conexão';
    const e = cs.estoque;
    $('estOn').checked = !!e.ativo;
    $('estHint').textContent = e.ativo ? 'ligado — confere a cada ' + e.intervaloMin + ' min' : 'desligado';
    if (root.activeElement !== $('estInt')) $('estInt').value = String(e.intervaloMin);
    $('estStatus').textContent = e.status || 'Parado.';
    $('beastPk').textContent = cs.beastPorPacote; $('beastMax').textContent = cs.beastMax;
    $('beastOn').checked = !!e.beast.ativo;
    $('beastTem').textContent = cs.beastTem != null ? '(' + fmtNum(cs.beastTem) + ')' : '';
    for (const [id, v] of [['beastBelow', e.beast.abaixo], ['beastUp', e.beast.ate]]) {
      if (root.activeElement !== $(id)) $(id).value = v ? String(v) : '';
    }
    // lista de itens: reconstrói só quando a lista muda (não pode roubar o foco de quem está digitando)
    const sig = (cs.lista || []).map((i) => i.chave).join(',');
    const box = $('estList');
    if (sig !== estSig) {
      estSig = sig;
      box.textContent = '';
      if (!cs.lista.length) box.append(el('div', { className: 'mut', textContent: 'A lista de itens aparece quando o jogo conectar.' }));
      let grupo = '';
      const ORDEM = ['Bolas', 'Poções', 'Revives'];
      const ordenada = cs.lista.map((x, i) => [x, i]).sort((a, b) => (ORDEM.indexOf(a[0].grupo) - ORDEM.indexOf(b[0].grupo)) || (a[1] - b[1])).map((x) => x[0]);
      for (const it of ordenada) {
        if (it.grupo !== grupo) {
          grupo = it.grupo;
          box.append(el('div', { className: 'grp', textContent: grupo }));
          box.append(el('div', { className: 'est3 head' }, el('span'), el('span', { textContent: 'abaixo de' }), el('span', { textContent: 'compra até' })));
        }
        const c = e.itens[it.chave] || { abaixo: 0, ate: 0 };
        const img = el('img', { alt: '' });
        if (it.icone) { img.src = it.icone; img.addEventListener('error', () => { img.style.visibility = 'hidden'; }); } else img.style.visibility = 'hidden';
        const below = el('input', { type: 'number', min: '0', max: '9999', step: '1', placeholder: '0', value: c.abaixo ? String(c.abaixo) : '' });
        const up = el('input', { type: 'number', min: '0', max: '9999', step: '1', placeholder: '0', value: c.ate ? String(c.ate) : '' });
        const lim = (inp) => { if (inp.value === '') return; const n = Math.min(9999, Math.max(0, Math.floor(Number(inp.value) || 0))); inp.value = String(n); };   // máximo 9999 por campo
        const send = () => { lim(below); lim(up); catchCmd({ type: 'estoque-item', chave: it.chave, abaixo: below.value, ate: up.value }); };
        below.addEventListener('change', send); up.addEventListener('change', send);
        for (const inp of [below, up]) inp.addEventListener('input', () => { if (Number(inp.value) > 9999) inp.value = '9999'; });   // passou de 9999: já fica no máximo na hora
        box.append(el('div', { className: 'est3' },
          el('span', { className: 'nm' }, img, el('span', { textContent: it.nome }), el('small', { className: 'q', id: 'q-' + it.chave.replace(/\W/g, '_') })),
          below, up));
      }
    }
    for (const it of cs.lista) {
      const q = root.getElementById('q-' + it.chave.replace(/\W/g, '_'));
      if (q) q.textContent = it.tem != null ? '  (' + fmtNum(it.tem) + ')' : '';
    }
    listeners.forEach((f) => f());
  }

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.ch !== 'ateforp' || m.from !== 'catch' || m.type !== 'state') return;
    cs = m.state;
    renderCatch();
  });
  catchCmd({ type: 'hello' });

  $('ocultarSorteio').addEventListener('change', (e) => catchCmd({ type: 'sorteio-ocultar', value: e.target.checked }));
  root.querySelectorAll('#hudSec input').forEach((i) => i.addEventListener('change', () => catchCmd({ type: 'cap-hud-sec', chave: i.dataset.hs, value: i.checked })));
  $('capHud').addEventListener('change', (e) => catchCmd({ type: 'cap-hud', value: e.target.checked }));
  $('capBolaTela').addEventListener('change', (e) => catchCmd({ type: 'cap-bola', value: Number(e.target.value) }));
  $('capAuto').addEventListener('change', (e) => catchCmd({ type: 'auto-ligar', value: e.target.checked }));
  $('capOn').addEventListener('change', (e) => catchCmd({ type: 'captura', value: e.target.checked }));
  $('estOn').addEventListener('change', (e) => catchCmd({ type: 'estoque-ativo', value: e.target.checked }));
  $('estInt').addEventListener('change', (e) => catchCmd({ type: 'estoque-intervalo', value: e.target.value }));
  $('estRun').addEventListener('click', () => catchCmd({ type: 'estoque-run' }));
  $('beastOn').addEventListener('change', (e) => {
    if (e.target.checked) { e.target.checked = false; $('beastWarn').hidden = false; return; }   // pede confirmação aqui mesmo
    catchCmd({ type: 'beast-ativo', value: false });
  });
  $('beastYes').addEventListener('click', () => { catchCmd({ type: 'beast-ativo', value: true }); $('beastWarn').hidden = true; $('beastOn').checked = true; });
  $('beastNo').addEventListener('click', () => { $('beastWarn').hidden = true; });
  const beastSend = () => { for (const id of ['beastBelow', 'beastUp']) { const i = $(id); if (i.value !== '') i.value = String(Math.min(9999, Math.max(0, Math.floor(Number(i.value) || 0)))); } catchCmd({ type: 'beast-cfg', abaixo: $('beastBelow').value, ate: $('beastUp').value }); };
  for (const id of ['beastBelow', 'beastUp']) $(id).addEventListener('input', (e) => { if (Number(e.target.value) > 9999) e.target.value = '9999'; });
  $('beastBelow').addEventListener('change', beastSend);
  $('beastUp').addEventListener('change', beastSend);

  // ---------- tentativas ----------
  const ST = { pendente: ['⏳', 'aguardando sorteio', 'pend'], ganhou: ['✔', 'GANHOU', 'win'], perdeu: ['✖', 'perdeu', 'lose'], erro: ['⚠', 'erro', 'err'] };
  const openDet = new Set();   // tentativas com "detalhes" abertos (só o usuário abre/fecha)
  let tentSig = '';
  function renderTentativas() {
    const list = ((estado && estado.tentativas) || []).slice().reverse();
    // nada mudou: não redesenha (não fecha detalhes, não pula a rolagem)
    const sig = JSON.stringify(list.map((a) => [a.n, a.status, a.motivo, a.vencedor, (a.frames || []).length]));
    if (sig === tentSig && $('tentList').childElementCount === list.length) return;
    tentSig = sig;
    const c = { ganhou: 0, perdeu: 0, erro: 0, pendente: 0 };
    list.forEach((a) => { c[a.status] = (c[a.status] || 0) + 1; });
    const sum = $('tentSummary');
    sum.textContent = '';
    sum.append(list.length
      ? el('span', {}, el('b', { textContent: list.length + (list.length === 1 ? ' tentativa' : ' tentativas') }), ' · ',
          el('b', { textContent: c.ganhou + (c.ganhou === 1 ? ' ganha' : ' ganhas') }), ' · ' + c.perdeu + ' perdidas · ' + c.erro + ' com erro' + (c.pendente ? ' · ' + c.pendente + ' aguardando' : ''))
      : el('span', { textContent: 'Nenhuma tentativa ainda. Cada vez que a extensão entrar num sorteio, aparece aqui com o resultado e o motivo.' }));
    const box = $('tentList');
    const rolagem = box.scrollTop;
    box.textContent = '';
    for (const a of list) {
      const s = ST[a.status] || ST.pendente;
      const det = el('details', { className: 's' }, el('summary', { textContent: 'detalhes' }),
        el('div', { textContent: 'anúncio #' + a.anuncio + ' · enviado ' + new Date(a.t).toLocaleTimeString('pt-BR') + (a.fim ? ' · resolvido em ' + ((a.fim - a.t) / 1000).toFixed(1) + ' s' : '') }));
      (a.frames || []).forEach((f) => det.append(el('div', { className: 'fr', textContent: '+' + (f.ms / 1000).toFixed(1) + ' s  ' + f.txt })));
      if (!(a.frames || []).length) det.append(el('div', { className: 'fr', textContent: 'o jogo não mandou nenhuma mensagem de resultado além do estoque' }));
      det.open = openDet.has(a.n);
      det.addEventListener('toggle', () => { if (det.open) openDet.add(a.n); else openDet.delete(a.n); });
      box.append(el('div', { className: 'r att ' + s[2] },
        el('time', { textContent: when(a.t) }),
        el('div', {}, a.qtd + '× ' + a.nome + ' a ', pv(a.preco, a.moeda),
          el('div', { className: 's', textContent: 'vendedor ' + (a.vendedor || '?') + ' — ' + a.motivo }), det),
        el('div', { className: 'v b ' + s[2], textContent: s[0] + ' ' + s[1] })));
    }
    box.scrollTop = rolagem;
  }
  $('clearTent').addEventListener('click', () => { openDet.clear(); tentSig = ''; cmd({ type: 'clearTentativas' }); });

  // ---------- histórico ----------
  function renderHistory() {
    const compras = ((estado && estado.compras) || []).slice().reverse();
    const totalGasto = compras.reduce((a, c) => a + (c.moeda === 'orb' ? 0 : (c.total || 0)), 0), totalGemas = compras.reduce((a, c) => a + (c.moeda === 'orb' ? (c.total || 0) : 0), 0);
    const unid = compras.reduce((a, c) => a + (c.qtd || 0), 0);
    const sum = $('summary');
    sum.textContent = '';
    sum.append(compras.length
      ? el('span', {}, el('b', { textContent: unid + ' unidades' }), ' em ' + compras.length + ' compras · gasto total ', el('b', { textContent: [totalGasto || !totalGemas ? fmt(totalGasto) + ' coins' : '', totalGemas ? fmt(totalGemas) + ' gemas' : ''].filter(Boolean).join(' + ') }))
      : el('span', { textContent: 'Nenhuma compra feita pela extensão ainda.' }));

    const cl = $('comprasList');
    cl.textContent = '';
    if (!compras.length) cl.append(el('div', { className: 'none', textContent: 'Quando a extensão ganhar um sorteio, aparece aqui.' }));
    for (const c of compras) {
      cl.append(el('div', { className: 'r' },
        el('time', { textContent: when(c.t) }),
        el('div', {}, c.qtd + '× ' + c.nome, el('div', { className: 's' }, 'de ' + (c.vendedor || '?') + ' · ', pv(c.preco, c.moeda), ' cada')),
        el('div', { className: 'v' }, pv(c.total, c.moeda))));
    }

    const h = (estado && estado.history) || { pages: {}, total: 0, porPagina: 30 };
    const rows = [];
    Object.keys(h.pages || {}).forEach((p) => rows.push(...h.pages[p]));
    rows.sort((a, b) => (b.em || 0) - (a.em || 0));
    const gl = $('gameHist');
    gl.textContent = '';
    if (!rows.length) gl.append(el('div', { className: 'none', textContent: h.updated ? 'Você ainda não tem compras no jogo.' : 'Ainda não carregou — clique em Atualizar.' }));
    for (const r of rows) {
      gl.append(el('div', { className: 'r' },
        el('time', { textContent: when(r.em) }),
        el('div', {}, r.desc || '', el('div', { className: 's', textContent: 'de ' + (r.vendedor || '?') })),
        el('div', { className: 'v' }, pv(r.pago, r.moeda === 'gold' ? 'gold' : 'orb'))));
    }
    let info = rows.length ? 'mostrando ' + rows.length + ' de ' + (h.total || rows.length) : '';
    if (hWait && (h.updated || 0) > hWait) hWait = 0;
    const esperando = !!hWait && Date.now() - hWait < 10000;
    if (hWait && !esperando) { hWait = 0; info = 'sem resposta do jogo — tente de novo' + (info ? ' · ' + info : ''); }
    else if (esperando) info = 'carregando…' + (info ? ' · ' + info : '');
    $('hInfo').textContent = info;
    $('hRefresh').disabled = esperando;
    $('hMore').disabled = esperando || !(h.total && rows.length < h.total);
  }

  // ---------- status / registro / topo ----------
  // o que o motor está usando de fato, comparado ao que o painel mostra
  function appliedDiff() {
    const a = estado && estado.aplicado;
    if (!a) return '';
    if (!!a.enabled !== !!cfg.enabled) return 'chave de ligar';
    for (const r of cfg.rules) {
      const x = (a.rules || []).find((y) => y.id === r.id);
      if (!x) return 'item ' + itemName(r.itemId) + ' não chegou ao motor';
      if (x.min !== r.min || x.max !== r.max || (x.usaGold !== false) !== (r.usaGold !== false) || !!x.usaOrb !== !!r.usaOrb || (x.minOrb || 0) !== (r.minOrb || 0) || (x.maxOrb || 0) !== (r.maxOrb || 0) || x.qtd !== r.qtd || (x.qtdOrb || 0) !== (r.qtdOrb || 0) || (x.ativo !== false) !== (r.ativo !== false)) {
        return itemName(r.itemId) + ': motor usa ' + fmt(x.min) + '–' + fmt(x.max) + ' qtd ' + x.qtd;
      }
    }
    return '';
  }

  function renderStatus() {
    const s = $('status');
    let diff = appliedDiff();
    if (diff && !saveTimer) { if (!mismatchSince) mismatchSince = Date.now(); } else mismatchSince = 0;
    if (storageDead || (diff && Date.now() - mismatchSince > 5000)) {
      s.className = 'pill warn';
      s.textContent = 'NÃO APLICADO — recarregue a página (F5)';
      s.title = storageDead ? 'A extensão foi atualizada: recarregue a aba do jogo.' : 'O motor está usando outra configuração: ' + diff;
      root.host.dataset.status = 'warn';
      listeners.forEach((f) => f());
      return;
    }
    s.title = '';
    const fresh = !!(estado && Date.now() - estado.updated < 6000);
    const connected = fresh && estado.conectado;
    if (!fresh) { s.className = 'pill off'; s.textContent = 'aguardando o jogo'; }
    else if (!estado.conectado) { s.className = 'pill warn'; s.textContent = 'jogo desconectado'; }
    else { s.className = 'pill on'; s.textContent = cfg.enabled ? 'ativo · comprando' : 'conectado · desligado'; }
    root.host.dataset.status = cfg.enabled ? (connected ? 'on' : 'warn') : 'off';
    listeners.forEach((f) => f());
  }

  function renderLog() {
    const box = $('log');
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 8;
    box.textContent = '';
    for (const l of ((estado && estado.log) || []).slice(-60)) {
      box.append(el('div', { className: l.lvl }, el('time', { textContent: new Date(l.t).toLocaleTimeString('pt-BR') }), l.msg));
    }
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  function renderMaster() {
    $('enabled').checked = !!cfg.enabled;
    $('intervalS').value = String((cfg.intervalMs || 5000) / 1000);
    $('enabledHint').textContent = cfg.enabled ? 'ligada — comprando de verdade' : 'desligada';
  }

  let navTop = 'compras', navPk = 'auto', navAu = 'cons', navAn = 'agenda';
  const calcSub = () => (navTop === 'pokemon' ? (navPk === 'ren' ? 'ren' : navAu) : navTop);
  function renderMercadoSub() {
    sub = calcSub();
    root.querySelectorAll('#subtabs button').forEach((b) => b.classList.toggle('on', b.dataset.sub === navTop));
    root.querySelectorAll('#pknav button').forEach((b) => b.classList.toggle('on', b.dataset.pk === navPk));
    root.querySelectorAll('#autonav button').forEach((b) => b.classList.toggle('on', b.dataset.au === navAu));
    $('sub-compras').hidden = navTop !== 'compras';
    $('sub-pokemon').hidden = navTop !== 'pokemon';
    $('pk-auto').hidden = navPk !== 'auto';
    $('sub-poke').hidden = sub !== 'poke';
    $('sub-imed').hidden = sub !== 'imed';
    $('sub-cons').hidden = sub !== 'cons';
    $('sub-ren').hidden = sub !== 'ren';
    if (sub === 'poke') renderPoke(true);
    if (sub === 'imed') renderImed();
    if (sub === 'cons') renderCons();
    if (sub === 'ren') renderAnuncios(true);
  }
  const agVisivel = () => !!(rp && sub === 'ren' && navAn === 'agenda' && !$('panel').hidden && !$('tab-itens').hidden);
  let agVisAnt = false;
  function agSinal() { const v = agVisivel(); if (v) { if (!agVisAnt) agCmd({ type: 'agenda-colecao', busca: $('agBusca').value, ordem: $('agOrdem').value, forcar: true }); else agCmd({ type: 'agenda-visivel', value: true }); } else if (agVisAnt) agCmd({ type: 'agenda-visivel', value: false }); agVisAnt = v; }
  setInterval(agSinal, 5000);
  function renderAnuncios(force) {
    root.querySelectorAll('#annav button').forEach((b) => b.classList.toggle('on', b.dataset.an === navAn));
    $('an-agenda').hidden = navAn !== 'agenda'; $('an-renov').hidden = navAn !== 'renov'; $('an-apoiar').hidden = navAn !== 'apoiar';
    if (navAn === 'renov') renderRen(force); else if (navAn === 'apoiar') renderApoiar(); else renderAgenda(force);
    agSinal();
  }
  root.querySelectorAll('#annav button').forEach((b) => b.addEventListener('click', () => { navAn = b.dataset.an; renderAnuncios(true); }));

  // ---------- Compra de Pokémon no Mercado (rmtpoke.js) ----------
  const rpCmd = (o) => window.postMessage(Object.assign({ ch: 'ateforp-rmtpoke', from: 'ui' }, o), '*');
  let rp = null;                    // estado vindo do módulo
  let rpRegras = null;              // cópia editável das regras
  let rpSig = '';
  let rpEnvio = null;
  const emFocoRp = () => { const a = root.activeElement; return !!(a && a.closest && a.closest('#pkRegras')); };
  const sigRegras = (rs) => JSON.stringify((rs || []).map((r) => Object.assign({}, r, { comprados: 0 })));
  function rpEnviarCfg() {
    clearTimeout(rpEnvio);
    rpEnvio = setTimeout(() => {
      rpEnvio = null;
      rpCmd({ type: 'cfg', cfg: { intervaloS: Number($('pkInt').value) || 5, antecipaMs: Number($('imAnte').value) || 0, regras: rpRegras } });
    }, 300);
  }
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const infoPoke = (a) => 'Nv ' + a.level + (a.shiny ? ' ✨' : '') + ' · P' + a.p + ' · IV ' + a.iv + ' · Q ' + fmt(a.q) + ' · N ' + fmt(a.n);
  function campoNum(r, k, rotulo, ph) {
    const inp = el('input', { type: 'number', step: '1', min: '0', placeholder: ph || '—', value: r[k] == null ? '' : String(r[k]) });
    inp.addEventListener('input', () => { r[k] = inp.value.trim() === '' ? null : Number(inp.value); rpEnviarCfg(); });
    return [el('span', { textContent: rotulo }), inp];
  }
  function resumoDe(r) {
    const rotIv = { hp: 'HP', atk: 'Atk', def: 'Def', spAtk: 'SpAtk', spDef: 'SpDef', speed: 'Spd' };
    const crit = [];
    if (r.p != null) crit.push('Potência ≥ ' + r.p);
    if (r.iv != null) crit.push('IV total ≥ ' + r.iv);
    for (const k of Object.keys(rotIv)) if (r.ivs[k] != null) crit.push('IV ' + rotIv[k] + ' ≥ ' + r.ivs[k]);
    if (r.q != null) crit.push('Qualidade ≥ ' + fmt(r.q));
    if (r.n != null) crit.push('Nota ≥ ' + fmt(r.n));
    const lvT = (r.nivMin != null || r.nivMax != null) ? ' Nível ' + (r.nivMin != null && r.nivMax != null ? 'entre ' + r.nivMin + ' e ' + r.nivMax : r.nivMin != null ? 'a partir de ' + r.nivMin : 'até ' + r.nivMax) + ' (obrigatório).' : '';
    const outT = r.outland === 'so' ? 'somente Outland' : r.outland === 'incluir' ? 'com ou sem Outland' : 'sem Outland';
    const gOk = r.usaGold !== false && r.precoMax > 0, oOk = !!r.usaOrb && r.precoMaxOrb > 0;
    const moedaT = gOk && oOk ? 'em coins ou em gemas' : oOk ? 'só gemas' : 'só coins';
    const txt = !(gOk || oOk) ? 'Marque coins e/ou gemas e defina o preço máximo.' : !(crit.length || r.especie || r.shiny || r.mega || r.lendario || lvT) ? 'Falta pelo menos um filtro.' :
      'Vai comprar até ' + (r.qtd || 1) + ' ' + (r.especie || 'Pokémon de qualquer espécie') + (r.shiny ? ' shiny' : '') + (r.mega ? ' mega' : '') + (r.lendario ? ' lendário' : '') + ' (' + outT + ', ' + moedaT + ') ' +
      (crit.length ? (r.modo === 'ou' ? 'quando QUALQUER UM destes bater: ' : 'quando TODOS estes critérios baterem: ') + crit.join(' · ') + ' ' : '') +
      'por no máximo ' + [gOk ? fmt(r.precoMax) + ' coins' : '', oOk ? fmt(r.precoMaxOrb) + ' gemas' : ''].filter(Boolean).join(' ou ') + ' cada.' + lvT + ' Gasto máximo: ' + [gOk ? fmt(r.precoMax * (r.qtd || 1)) + ' coins' : '', oOk ? fmt(r.precoMaxOrb * (r.qtd || 1)) + ' gemas' : ''].filter(Boolean).join(' ou ') + '.';
    return { txt, ok: (gOk || oOk) && (crit.length > 0 || !!r.especie || !!r.shiny || !!r.mega || !!r.lendario || !!lvT) };
  }
  let rpCol = {}; try { rpCol = JSON.parse(localStorage.getItem('ateforp-rp-col') || '{}') || {}; } catch (e) { rpCol = {}; }
  function cartaoRegra(r, i) {
    const nome = el('input', { type: 'text', placeholder: 'ex.: Snorlax perfeito', value: r.nome || '' });
    nome.addEventListener('input', () => { r.nome = nome.value; rpEnviarCfg(); });
    const ativo = el('input', { type: 'checkbox', checked: r.ativo !== false });
    ativo.addEventListener('change', () => { r.ativo = ativo.checked; if (ativo.checked && (r.comprados || 0) >= (r.qtd || 1)) { r.comprados = 0; } rpEnviarCfg(); textoComp(); }); // religar uma regra que já bateu a meta recomeça a contagem
    const esp = el('input', { type: 'text', placeholder: 'ex.: Dragonite', value: r.especie || '' });
    esp.addEventListener('input', () => { r.especie = esp.value; rpEnviarCfg(); });
    const modo = el('select', {}, el('option', { value: 'e', textContent: 'todos os critérios (E)' }), el('option', { value: 'ou', textContent: 'qualquer um dos critérios (OU)' }));
    modo.value = r.modo === 'ou' ? 'ou' : 'e';
    modo.addEventListener('change', () => { r.modo = modo.value; rpEnviarCfg(); });
    const outl = el('select', {}, el('option', { value: 'omitir', textContent: 'omitir Outland' }), el('option', { value: 'incluir', textContent: 'incluir Outland' }), el('option', { value: 'so', textContent: 'somente Outland' }));
    outl.value = r.outland || 'omitir';
    outl.addEventListener('change', () => { r.outland = outl.value; rpEnviarCfg(); });
    const shiny = el('input', { type: 'checkbox', checked: !!r.shiny });
    shiny.addEventListener('change', () => { r.shiny = shiny.checked; rpEnviarCfg(); });
    const mega = el('input', { type: 'checkbox', checked: !!r.mega }); mega.addEventListener('change', () => { r.mega = mega.checked; rpEnviarCfg(); });
    const lend = el('input', { type: 'checkbox', checked: !!r.lendario }); lend.addEventListener('change', () => { r.lendario = lend.checked; rpEnviarCfg(); });
    const preco = el('input', { type: 'text', placeholder: 'ex.: 30M', value: r.precoMax ? short(r.precoMax) : '' });
    preco.addEventListener('change', () => { r.precoMax = parseNum(preco.value); preco.value = r.precoMax ? short(r.precoMax) : ''; rpEnviarCfg(); });
    const precoO = el('input', { type: 'text', placeholder: 'ex.: 500', value: r.precoMaxOrb ? short(r.precoMaxOrb) : '' });
    precoO.addEventListener('change', () => { r.precoMaxOrb = parseNum(precoO.value); precoO.value = r.precoMaxOrb ? short(r.precoMaxOrb) : ''; rpEnviarCfg(); });
    const usaG = el('input', { type: 'checkbox', checked: r.usaGold !== false }), usaO = el('input', { type: 'checkbox', checked: !!r.usaOrb });
    const aplicaMoeda = () => { preco.disabled = !usaG.checked; precoO.disabled = !usaO.checked; };
    usaG.addEventListener('change', () => { r.usaGold = usaG.checked; aplicaMoeda(); rpEnviarCfg(); });
    usaO.addEventListener('change', () => { r.usaOrb = usaO.checked; aplicaMoeda(); rpEnviarCfg(); });
    aplicaMoeda();
    const qtd = el('input', { type: 'number', min: '1', max: '999', step: '1', value: String(r.qtd || 1) });
    qtd.addEventListener('input', () => { r.qtd = Math.max(1, Number(qtd.value) || 1); rpEnviarCfg(); });
    const est = el('div', { className: 'est4' });
    for (const [k, rot, ph] of [['p', 'P ≥', '1–5'], ['iv', 'IV ≥', '0–192'], ['q', 'Q ≥', '1700'], ['n', 'N ≥', '3500']]) for (const x of campoNum(r, k, rot, ph)) est.append(x);
    const estLv = el('div', { className: 'est4' });
    for (const [k, rot, ph] of [['nivMin', 'Nível ≥', 'mín.'], ['nivMax', 'Nível ≤', 'máx.']]) for (const x of campoNum(r, k, rot, ph)) estLv.append(x);
    r.ivs = r.ivs || {};
    const estIv = el('div', { className: 'est4' });
    for (const [k, rot] of [['hp', 'HP ≥'], ['atk', 'Atk ≥'], ['def', 'Def ≥'], ['spAtk', 'SpAtk ≥'], ['spDef', 'SpDef ≥'], ['speed', 'Spd ≥']]) {
      const inp = el('input', { type: 'number', step: '1', min: '0', max: '31', placeholder: '0–31', value: r.ivs[k] == null ? '' : String(r.ivs[k]) });
      inp.addEventListener('input', () => { r.ivs[k] = inp.value.trim() === '' ? null : Math.max(0, Math.min(31, Number(inp.value))); rpEnviarCfg(); });
      estIv.append(el('span', { textContent: rot }), inp);
    }
    const rem = el('button', { className: 'link', textContent: 'remover', onclick: () => { rpRegras.splice(i, 1); rpSig = ''; renderPoke(true); rpEnviarCfg(); } });
    const valida = ((r.usaGold !== false && r.precoMax > 0) || (r.usaOrb && r.precoMaxOrb > 0)) && (['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'].some((k) => r.ivs[k] != null) || r.p != null || r.iv != null || r.q != null || r.n != null || r.nivMin != null || r.nivMax != null || r.especie || r.shiny || r.mega || r.lendario);
    const rs0 = resumoDe(r); const resumoEl = el('div', { className: 'resumo' + (rs0.ok ? '' : ' bad'), textContent: rs0.txt });
    const compEl = el('div', { className: 'mut' });
    const zerarBtn = el('button', { className: 'icon', textContent: '↺ Zerar contagem', onclick: () => { r.comprados = 0; rpSig = ''; rpEnviarCfg(); refaz(); } });
    const textoComp = () => { const feito = (r.comprados || 0) >= (r.qtd || 1); compEl.textContent = 'Comprados: ' + (r.comprados || 0) + '/' + (r.qtd || 1) + (feito ? ' — quantidade atingida, não compra mais. ' : ' '); compEl.append(zerarBtn); compEl.classList.toggle('bad', feito); };
    compEl.className = 'mut compn'; compEl.refresh = textoComp; textoComp();
    const fld = (rot, ...x) => el('div', { className: 'fld' }, el('label', {}, rot), ...x);
    const titulo = () => (r.nome || r.especie || 'Regra sem nome') + (r.especie && r.nome && r.nome !== r.especie ? ' · ' + r.especie : '');
    const tituloEl = el('b', { className: 'rtit', textContent: titulo() });
    const corpo = el('div', { className: 'rcorpo' },
      fld('Nome da regra (opcional)', nome),
      fld('Pokémon (vazio = qualquer espécie)', esp),
      fld('Comprar quando bater', modo),
      fld('Outland', outl),
      est, estLv,
      el('div', { className: 'mut', textContent: 'IV individual (31 = perfeito):' }), estIv,
      el('div', { className: 'fld' }, el('label', {}, shiny, ' ✨ só shiny'), el('label', {}, mega, ' ', iconeTipo('mega'), ' só mega evolução'), el('label', {}, lend, ' ', iconeTipo('lend'), ' só lendários')),
      el('div', { className: 'mut', textContent: 'Moeda de compra (marque uma ou as duas; cada uma com o seu preço máximo):' }),
      el('div', { className: 'fld' }, el('label', {}, usaG, ' Coins · preço máximo por Pokémon'), preco),
      el('div', { className: 'fld' }, el('label', {}, usaO, ' Gemas · preço máximo por Pokémon'), precoO),
      fld('Quantidade máxima a comprar', qtd),
      el('div', { className: 'btns' }, rem));
    const colapsada = () => (rpCol[r.id] === undefined ? valida : !!rpCol[r.id]);
    const seta = el('button', { className: 'icon rseta', title: 'Abrir/fechar os detalhes da regra' });
    const aplicaCol = () => { const c = colapsada(); corpo.hidden = c; seta.textContent = c ? '▸ editar' : '▾ fechar'; };
    seta.addEventListener('click', () => { rpCol[r.id] = !colapsada(); try { localStorage.setItem('ateforp-rp-col', JSON.stringify(rpCol)); } catch (e) { /* ignora */ } aplicaCol(); });
    aplicaCol();
    const ver = el('button', { className: 'icon', textContent: '🔍 Consultar Pokémon disponíveis', title: 'Faz uma consulta (sem comprar nada) com os filtros desta regra e mostra os anúncios que ela compraria', onclick: () => {
      const iv = {}; for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) iv[k] = r.ivs[k] == null ? null : r.ivs[k];
      navTop = 'pokemon'; navPk = 'auto'; navAu = 'cons'; renderMercadoSub();
      const set = (id, v) => { const x = $(id); if (x) x.value = v == null ? '' : String(v); };
      const mo = r.usaGold !== false && r.precoMax > 0 ? 'gold' : (r.usaOrb && r.precoMaxOrb > 0 ? 'orb' : 'gold'), pmx = mo === 'orb' ? r.precoMaxOrb : r.precoMax;
      set('csMoeda', mo); set('csEsp', r.especie || ''); set('csPreco', pmx ? short(pmx) : ''); set('csOutl', r.outland || 'omitir'); set('csLim', 50);
      if ($('csShiny')) $('csShiny').checked = !!r.shiny; if ($('csMega')) $('csMega').checked = !!r.mega; if ($('csLend')) $('csLend').checked = !!r.lendario;
      for (const k of ['p', 'iv', 'q', 'n']) set('cs_' + k, r[k]); set('cs_nivMin', r.nivMin); set('cs_nivMax', r.nivMax);
      for (const k of Object.keys(iv)) set('csiv_' + k, iv[k]);
      csSig = '';
      rpCmd({ type: 'consultar', filtros: { ordem: 'baratos', limite: 50, especie: r.especie || '', moeda: mo, precoMax: pmx || 0, shiny: !!r.shiny, mega: !!r.mega, lendario: !!r.lendario, outland: r.outland || 'omitir', modo: r.modo === 'ou' ? 'ou' : 'e', nivMin: r.nivMin, nivMax: r.nivMax, p: r.p, iv: r.iv, q: r.q, n: r.n, ivs: iv, paginas: 30 } });
    } });
    const cardEl = el('div', { className: 'card' + (valida ? '' : ' warn') },
      el('div', { className: 'row inline rcab' }, el('label', {}, ativo, ' ligada'), tituloEl, seta),
      resumoEl,
      compEl,
      el('div', { className: 'btns' }, ver),
      corpo);
    const refaz = () => { textoComp(); tituloEl.textContent = titulo(); const x = resumoDe(r); resumoEl.textContent = x.txt; resumoEl.className = 'resumo' + (x.ok ? '' : ' bad'); };
    cardEl.addEventListener('input', refaz); cardEl.addEventListener('change', refaz);
    return cardEl;
  }
  function renderPoke(force) {
    if (!rp && !rpRegras) return;
    if (rp) {
      $('pkOn').checked = !!rp.ativo;
      if (rp.manter) { $('pkManter').checked = !!rp.manter.regras; $('imManter').checked = !!rp.manter.imed; }
      $('pkHint').textContent = rp.ativo ? 'ligada — comprando de verdade' : 'desligada — nada é avaliado';
      $('pkInfo').textContent = !rp.conectado ? 'Sem conexão com o jogo.' : !rp.lider ? 'Outra aba do jogo está cuidando das compras.' : (rp.msg || '') + (rp.stats && rp.stats.consultas ? ' · consultas: ' + fmt(rp.stats.consultas) + (rp.stats.ultConsulta ? ' (última há ' + Math.max(0, Math.round((Date.now() - rp.stats.ultConsulta) / 1000)) + ' s)' : '') : '') + (rp.stats && rp.stats.comprados ? ' · comprados: ' + rp.stats.comprados : '') + (rp.stats && rp.stats.falhas ? ' · falhas: ' + rp.stats.falhas : '');
      if (!emFocoRp() && root.activeElement !== $('pkInt')) $('pkInt').value = String(rp.cfg.intervaloS || 5);
      if (root.activeElement !== $('imAnte')) $('imAnte').value = String(rp.cfg.antecipaMs || 0);
      if (!rpRegras) rpRegras = JSON.parse(JSON.stringify(rp.cfg.regras || []));
      // quando o usuário não está editando e a configuração mudou por fora, adota a do módulo
      const sig = sigRegras(rp.cfg.regras);
      if (force !== true && !emFocoRp() && !rpEnvio && sig !== sigRegras(rpRegras)) rpRegras = JSON.parse(JSON.stringify(rp.cfg.regras || []));
      else if (rpRegras) rpRegras.forEach((r) => { const m = (rp.cfg.regras || []).find((x) => x.id === r.id); if (m) r.comprados = m.comprados; });
      root.querySelectorAll('.compn').forEach((e) => e.refresh && e.refresh()); // o contador 'Comprados' acompanha o módulo mesmo sem redesenhar o card
    }
    if (force === true || (!emFocoRp() && rpSig !== sigRegras(rpRegras))) {
      const box = $('pkRegras'); box.textContent = '';
      rpRegras.forEach((r, i) => box.append(cartaoRegra(r, i)));
      if (!rpRegras.length) box.append(el('div', { className: 'mut', textContent: 'Nenhuma regra. Clique em "+ Nova regra".' }));
      rpSig = sigRegras(rpRegras);
    }
  }
  function renderImed() {
    if (!rp) return;
    const off = rp.offset || 0;
    const agoraSrv = Date.now() + off;
    const b = rp.busca || { rows: [] };
    $('imMsg').textContent = b.msg || 'Clique em "Buscar em retenção" para listar os anúncios que ainda aguardam a liberação.';
    $('imBuscar').disabled = !!b.carregando || !rp.conectado;
    if (rp.imed) { $('imOn').checked = !!rp.imed.ativo; $('imHint').textContent = rp.imed.ativo ? 'LIGADA — compra de verdade · compradas: ' + rp.imed.comprados + '/' + rp.imed.limite : 'desligada — nada será comprado'; }
    const lista = $('imLista'); lista.textContent = '';
    const armados = new Set((rp.alvos || []).map((a) => a.id));
    for (const a of (b.rows || []).slice().sort((x, y) => x.compravelEm - y.compravelEm)) {
      const falta = a.compravelEm - agoraSrv;
      const btn = el('button', { className: 'icon', textContent: armados.has(a.id) ? 'armada' : 'Comprar ao liberar', disabled: armados.has(a.id) || falta <= -2000, onclick: () => {
        const pm = parseNum($('imPreco').value);
        rpCmd({ type: 'armar', id: a.id, precoMax: pm > 0 ? pm : a.preco });
      } });
      lista.append(el('div', { className: 'row-poke' },
        el('b', { textContent: a.nome }), el('span', { className: 'mut', textContent: ' ' + infoPoke(a) }),
        el('div', { textContent: fmt(a.preco) + ' coins · ' + (a.vendedor || '?') + ' · libera em ' + (falta > 0 ? mmss(falta) : 'agora') }), btn));
    }
    if (!(b.rows || []).length) lista.append(el('div', { className: 'mut', textContent: 'Nada listado.' }));
    const arm = $('imArmadas'); arm.textContent = '';
    const alvos = (rp.alvos || []).slice().sort((x, y) => x.compravelEm - y.compravelEm);
    $('imArmN').textContent = alvos.length ? '(' + alvos.length + ')' : '';
    for (const a of alvos) {
      const falta = a.compravelEm - agoraSrv;
      const st = a.status === 'agendado' ? (falta > 0 ? 'libera em ' + mmss(falta) + (falta < 10000 ? ' (' + (Math.max(0, falta) / 1000).toFixed(1) + ' s)' : '') : 'enviando…') : a.status === 'pedido' ? 'pedido enviado…' : a.status === 'comprado' ? 'COMPRADO ✔' : 'falhou';
      arm.append(el('div', { className: 'row-poke ' + (a.status === 'comprado' ? 'ok' : a.status === 'falhou' ? 'bad' : '') },
        el('b', { textContent: a.nome }), el('span', { className: 'mut', textContent: ' ' + infoPoke(a) + ' · ' + (a.origem === 'regra' ? 'regra: ' + a.regraNome : 'imediata') }),
        el('div', { textContent: fmt(a.preco) + (a.moeda === 'orb' ? ' gemas' : ' coins') + ' (máx. ' + fmt(a.precoMax) + ') · ' + st + (a.msg ? ' · ' + a.msg : '') }),
        a.status === 'agendado' ? el('button', { className: 'link', textContent: 'cancelar', onclick: () => rpCmd({ type: 'desarmar', id: a.id }) }) : ''));
    }
    if (!alvos.length) arm.append(el('div', { className: 'mut', textContent: 'Nenhuma compra armada.' }));
    if (alvos.some((a) => a.status === 'agendado')) $('imHint').textContent += ' · armada';
  }
  let rnRegras = null, rnSig = '', rnEnvio = null; const rnPend = new Set();
  const rnEnviar = () => { for (const x of rnRegras || []) rnPend.add(x.id); clearTimeout(rnEnvio); rnEnvio = setTimeout(() => { rpCmd({ type: 'ren-cfg', regras: rnRegras }); setTimeout(() => rnPend.clear(), 1500); }, 300); };
  const emFocoRn = () => { const a = root.activeElement; return !!(a && a.closest && a.closest('#rnLista')); };
  let rnCarga = null, rnFeito = 0;
  // ---------- Agendamento (rmtpoke.js) ----------
  let agGiraIni = 0;
  let agCol = null, agColFeito = 0, agFilaSig = '', agEstSig = '', agDispSig = '';
  const agCmd = (o) => rpCmd(o);
  const agNum = (v) => Math.floor(parseNum(v)) || 0;
  const agFocoInfo = () => { const e = root.activeElement; if (!e || e.tagName !== 'INPUT' || !e.closest || !e.closest('#agFila') || !e.dataset.pid) return null; return { pid: e.dataset.pid, k: e.dataset.k, valor: e.value, ini: e.selectionStart, fim: e.selectionEnd }; };
  const agContagem = (ate) => 'anunciando em ' + Math.max(0, Math.ceil((ate - Date.now()) / 1000)) + 's…';
  setInterval(() => root.querySelectorAll('.agcont').forEach((c) => { c.textContent = agContagem(Number(c.dataset.ate)); }), 1000);
  const agAbertos = new Set(); // renovações abertas (detalhes) que o usuário expandiu
  const fmt3 = (v) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  // Cores dos selos = as do jogo: 5 degraus (cinza, verde, azul, roxo, dourado) com os mesmos cortes de P, IV, Q e N.
  const AG_BANDAS_Q = [[0.8, 0.9, 5], [0.9, 1.0, 5], [1.0, 1.1, 34.03846], [1.1, 1.2, 20], [1.2, 1.3, 10], [1.3, 1.4, 10], [1.4, 1.5, 10], [1.5, 1.6, 5], [1.7, 1.8, 0.67308], [1.8, 1.8, 0.28846]];
  const agPercQ = (q) => { const v = Math.min(1.8, Math.max(0.8, Number(q) || 0.8)); let ac = 0; for (const b of AG_BANDAS_Q) { if (v < b[0]) break; if (v > b[1]) { ac += b[2]; continue; } ac += b[2] * ((v - b[0]) / (b[1] - b[0])); break; } return Math.min(1, Math.max(0, ac / 100)); };
  const agDegrau = (v, cortes) => cortes.reduce((n, c) => (v > c ? n + 1 : n), 1);
  const agChips = (p, iv, q, n, sh) => el('span', { className: 'agst' },
    el('i', { className: 't' + Math.max(1, Math.min(5, Number(p) || 1)), textContent: 'P' + Math.max(1, Math.min(5, Number(p) || 1)) }),
    el('i', { className: 't' + agDegrau(((iv || 0) - 6) / (192 - 6), [0.5, 0.7, 0.85, 0.95]), textContent: 'IV ' + (iv || 0) }),
    el('i', { className: 't' + agDegrau(agPercQ(q), [0.44, 0.74, 0.94, 0.99]), textContent: 'Q ' + fmt3(q) }),
    el('i', { className: 't' + agDegrau(Number(n) || 0, [3.5, 5.5, 7, 8.5]), textContent: 'N ' + fmt3(n) }),
    sh ? el('i', { className: 'sh', textContent: '✨ SHINY' }) : null);
  function renderAgenda(force) {
    if (!rp || !rp.agenda) return;
    const a = rp.agenda;
    $('agOn').checked = !!a.ativo; $('agMax').textContent = a.max || 10;
    $('agHint').textContent = a.ativo ? 'ligado' : 'desligado';
    const pend = a.fila.filter((x) => x.estado === 'fila').length;
    $('agInfo').textContent = (a.anuncios != null ? a.anuncios + ' de ' + (a.max || 10) + ' anúncios · ' : '') + 'na fila: ' + pend + (a.ativo && a.msg ? ' · ' + a.msg : '');
    if (root.activeElement !== $('agDias')) $('agDias').value = String(a.dias);
    $('agRenov').checked = !!a.renovarAoPostar; $('agPerm').checked = a.permanece !== false; if (root.activeElement !== $('agEspera')) $('agEspera').value = String(a.espera || 30);
    { const taxa = Number(a.taxaDia) || 0, dd = Number(a.dias) || 1; $('agTaxa').textContent = fmt(taxa); $('agDias').max = String(a.diasMax || 30); $('agCusto').textContent = taxa ? '= ' + fmt(taxa * dd) + ' coins por anúncio' : ''; }
    // pokémon disponíveis: o módulo manda só as linhas que cabem na tela (filtro e limite feitos lá) e só quando esta tela está aberta
    const q = $('agBusca').value.trim().toLowerCase();
    const lista = agCol ? agCol.lista : [];
    const dsig = (agCol ? agColFeito : 0) + '|' + a.fila.length;
    if (force || dsig !== agDispSig) {
      agDispSig = dsig; const box = $('agDisp'); const frag = document.createDocumentFragment();
      $('agDispN').textContent = agCol ? '(' + agCol.n + ')' : '';
      $('agDispInfo').textContent = !agCol ? 'Carregando sua coleção…' : agCol.total ? 'Regra do jogo: Nv ' + agCol.regra.nivel + '+ e nota ' + agCol.regra.nota + '+ (shiny, P5 e lendários sempre podem). Fora o Pokémon ativo. A lista se atualiza sozinha.' : 'O jogo ainda não mandou sua coleção: recarregue a página (F5) e abra de novo.';
      if (agCol && agCol.total && !lista.length) frag.append(el('div', { className: 'mut', textContent: q ? 'Nenhum Pokémon com esse nome.' : 'Nenhum Pokémon apto disponível (ou todos já estão na fila / anunciados).' }));
      for (const x of lista) {
        frag.append(el('div', { className: 'agpk' },
          el('div', { style: 'display:grid;gap:3px' }, el('div', {}, el('b', { textContent: x[1] }), el('span', { className: 'mut', textContent: '  Nv ' + x[2] }) ), agChips(x[4], x[6], x[7], x[5], x[3])),
          el('button', { className: 'icon', textContent: '+ Adicionar', onclick: () => agCmd({ type: 'agenda-add', itens: [{ pid: x[0], nome: x[1] + ' Nv ' + x[2], level: x[2], preco: 0, a: 0, b: 0, intervaloMin: 30 }] }) })));
      }
      if (agCol && agCol.n > lista.length) frag.append(el('div', { className: 'mut', textContent: 'Mostrando ' + lista.length + ' de ' + agCol.n + '. Use o filtro por nome para achar os outros.' }));
      box.textContent = ''; box.append(frag);
    }
    // Pendentes (preenchendo) -> Em fila (aguardando vaga) -> Anunciados
    const sigE = a.fila.map((x) => x.pid + ':' + x.estado + ':' + (x.pronto ? 1 : 0) + ':' + (x.msg || '')).join('|') + '#' + (a.armado ? a.armado.pid : '') + '#' + (a.voo || 0) + '#' + (a.ativo ? 1 : 0);
    const sigV = JSON.stringify(a.fila) + sigE;
    const foco = agFocoInfo();
    if (sigV !== agFilaSig && (!foco || sigE !== agEstSig)) { // com o cursor num campo só redesenho se mudou o ESTADO de algum item; digitando valores, não mexo
      agFilaSig = sigV; agEstSig = sigE; const box = $('agFila'), prontos = $('agProntos'), feitos = $('agFeitos'); box.textContent = ''; prontos.textContent = ''; feitos.textContent = '';
      const emFila = a.fila.filter((x) => x.estado === 'fila' && x.pronto), anunciados = a.fila.filter((x) => x.estado === 'postado').reverse();
      const pendentes = a.fila.filter((x) => x.estado !== 'postado' && !(x.estado === 'fila' && x.pronto));
      $('agFilaN').textContent = '(' + pendentes.length + ')'; $('agProntosN').textContent = '(' + emFila.length + ')'; $('agFeitosN').textContent = '(' + anunciados.length + ')';
      if (!pendentes.length) box.append(el('div', { className: 'mut', textContent: 'Nenhum Pokémon sendo preenchido. Use "+ Adicionar" na lista acima.' }));
      if (!emFila.length) prontos.append(el('div', { className: 'mut', textContent: 'Nada na fila. Preencha o preço em Pendentes e clique em ✓.' }));
      if (!anunciados.length) feitos.append(el('div', { className: 'mut', textContent: 'Nenhum anúncio feito pelo agendamento ainda.' }));
      const remover = (x) => el('button', { className: 'link rm', textContent: 'remover', onclick: (ev) => { const cartao = ev.currentTarget.closest('.agit'); if (cartao) cartao.remove(); if (rp && rp.agenda) { rp.agenda.fila = rp.agenda.fila.filter((y) => y.pid !== x.pid); agFilaSig = JSON.stringify(rp.agenda.fila); } agCmd({ type: 'agenda-remover', pid: x.pid }); } });
      const mover = (x) => [el('button', { className: 'link', textContent: '▲', title: 'Subir na fila', onclick: () => agCmd({ type: 'agenda-mover', pid: x.pid, dir: 'cima' }) }), el('button', { className: 'link', textContent: '▼', title: 'Descer na fila', onclick: () => agCmd({ type: 'agenda-mover', pid: x.pid, dir: 'baixo' }) })];
      for (const x of anunciados) {
        feitos.append(el('div', { className: 'agit ok' },
          el('div', { className: 'agh' }, el('b', { textContent: x.nome }), el('span', { className: 'mut' }, 'anunciado ' + when(x.em) + ' por ', pv(x.preco, x.moeda)),
            el('button', { className: 'link rm', textContent: 'remover', onclick: () => agCmd({ type: 'agenda-remover', pid: x.pid }) })),
          el('div', {}, agChips(x.p, x.iv, x.q, x.n, x.sh))));
      }
      for (const x of emFila) { // compacto: Pokémon, nível, P/IV/Q/N e preço inicial
        const voo = a.voo === x.pid, armado = !!(a.armado && a.armado.pid === x.pid);
        const status = armado ? null : voo ? 'enviado ao jogo, aguardando confirmação…' : a.ativo ? 'aguardando vaga' : 'agendamento desligado';
        prontos.append(el('div', { className: 'agit fila' },
          el('div', { className: 'agh' }, ...mover(x), el('b', { textContent: x.nome }), agChips(x.p, x.iv, x.q, x.n, x.sh),
            voo ? null : el('button', { className: 'link', textContent: armado ? 'cancelar' : 'editar', title: 'Volta para Pendentes e não anuncia', onclick: () => agCmd({ type: 'agenda-pronto', pid: x.pid, value: false }) }),
            voo ? null : remover(x)),
          el('div', { className: 'mut' }, 'Preço inicial ', pv(x.preco, x.moeda), (x.a >= 2 && x.b >= 2 ? ' · renova A ' + fmt(x.a) + ' / B ' + fmt(x.b) + ' a cada ' + x.intervaloMin + ' min' : '') + ' · ') , armado ? (() => { const c = el('b', { className: 'agcont' }); c.dataset.ate = String(a.armado.ate); c.textContent = agContagem(a.armado.ate); return c; })() : status));
      }
      for (const x of pendentes) {
        const recusado = x.estado === 'recusado';
        const campo = (k, ph) => {
          const i = el('input', { type: 'text', placeholder: ph, value: x[k] ? (k === 'intervaloMin' ? String(x[k]) : fmt(x[k])) : '' });
          i.dataset.pid = String(x.pid); i.dataset.k = k;
          if (k !== 'intervaloMin') dinheiroAoDigitar(i);
          if (k === 'preco' && !(x.preco > 0)) i.className = 'pend';
          i.addEventListener('change', () => agCmd({ type: 'agenda-edit', pid: x.pid, campos: { [k]: k === 'intervaloMin' ? Number(i.value) || 30 : agNum(i.value) } }));
          return i;
        };
        const det = el('details', {}, el('summary', { textContent: 'Renovação automática (opcional)' }),
          el('div', { className: 'agf' }, el('label', {}, 'Preço A', campo('a', 'opcional')), el('label', {}, 'Preço B', campo('b', 'opcional')), el('label', {}, 'Intervalo (min)', campo('intervaloMin', '30'))));
        if (agAbertos.has(x.pid) || x.a || x.b) det.open = true;
        det.addEventListener('toggle', () => { if (det.open) agAbertos.add(x.pid); else agAbertos.delete(x.pid); });
        const ok = el('button', { className: 'icon ok', textContent: '✓ Enviar para a fila', disabled: !(x.preco > 0), title: x.preco > 0 ? 'Confirma o preço e coloca na fila de anúncio' : 'Defina o preço inicial primeiro', onclick: () => agEnviarFila(x) });
        box.append(el('div', { className: 'agit ' + (recusado ? 'bad' : 'pen') },
          el('div', { className: 'agh' }, ...mover(x), el('b', { textContent: x.nome }), remover(x)),
          el('div', {}, agChips(x.p, x.iv, x.q, x.n, x.sh)),
          recusado ? el('div', { className: 'mut', textContent: 'recusado: ' + x.msg }) : null,
          el('div', { className: 'agpreco' }, el('label', {}, 'Preço inicial', campo('preco', 'obrigatório')), el('label', { className: 'agmoeda' }, 'Moeda', (() => { const sel = el('select', {}, el('option', { value: 'gold', textContent: 'Coins' }), el('option', { value: 'orb', textContent: 'Gemas' })); sel.value = x.moeda === 'orb' ? 'orb' : 'gold'; sel.addEventListener('change', () => agCmd({ type: 'agenda-edit', pid: x.pid, campos: { moeda: sel.value } })); return el('span', { className: 'agmsel' }, iconeMoeda(sel.value === 'orb' ? 'gem' : 'coin'), sel); })()), recusado ? el('button', { className: 'icon', textContent: 'Tentar de novo', onclick: () => agCmd({ type: 'agenda-retry', pid: x.pid }) }) : ok),
          det));
      }
      if (foco) { const n = box.querySelector('input[data-pid="' + foco.pid + '"][data-k="' + foco.k + '"]'); if (n) { n.value = foco.valor; n.focus(); try { n.setSelectionRange(foco.ini, foco.fim); } catch (e) { /* ignora */ } } }
    }
  }
  const agEnviarFila = (x) => agCmd({ type: 'agenda-pronto', pid: x.pid, value: true });
  $('agOn').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (on) {
      e.target.checked = false;
      const ok = await confirmar('O Agendamento vai ANUNCIAR sozinho os Pokémon da fila sempre que houver vaga, e cada anúncio paga a pensão do jogo (100.000 coins × dias, não volta se você cancelar). Ligar?');
      if (!ok) return;
    }
    agCmd({ type: 'agenda-ativo', value: on });
  });
  const agCfg = () => agCmd({ type: 'agenda-cfg', dias: Number($('agDias').value) || 7, espera: Number($('agEspera').value) || 30, renovarAoPostar: $('agRenov').checked, permanece: $('agPerm').checked });
  $('agDias').addEventListener('change', agCfg); $('agEspera').addEventListener('change', agCfg); $('agRenov').addEventListener('change', agCfg); $('agPerm').addEventListener('change', agCfg);
  $('agOrdem').addEventListener('change', () => agCmd({ type: 'agenda-colecao', busca: $('agBusca').value, ordem: $('agOrdem').value, forcar: true }));
  const agGira = (on) => { const b = $('agCarregar'); b.disabled = on; b.classList.toggle('gira', on); b.textContent = ''; b.append(el('span', { className: 'giro', textContent: '↻' }), on ? ' atualizando…' : ' atualizar'); };
  let agGiraT = 0;
  $('agCarregar').addEventListener('click', () => { agGira(true); agGiraT = setTimeout(() => agGira(false), 5000); agGiraIni = Date.now(); agCmd({ type: 'agenda-colecao', busca: $('agBusca').value, ordem: $('agOrdem').value, forcar: true }); });
  let agBuscaT = 0; $('agBusca').addEventListener('input', () => { clearTimeout(agBuscaT); agBuscaT = setTimeout(() => agCmd({ type: 'agenda-colecao', busca: $('agBusca').value, ordem: $('agOrdem').value, forcar: true }), 250); });
  $('agLimpar').addEventListener('click', () => agCmd({ type: 'agenda-limpar' }));
  $('agFila').addEventListener('focusout', () => setTimeout(() => { if (sub === 'ren' && navAn === 'agenda') renderAgenda(false); }, 120));

  // ---------- Apoiar amigo ----------
  let apNicks = null, apSig = '';
  let lfInit = false;
  const lfEnviar = () => rpCmd({ type: 'limpafav-cfg', limpaFav: { permanece: $('lfPerm').checked, intervaloMin: Number($('lfInt').value) || 30 } });
  const apEnviar = () => rpCmd({ type: 'apoiar-cfg', apoiar: { permanece: $('apPerm').checked, nicks: apNicks || [], intervaloMin: Number($('apInt').value) || 2, paginas: Number($('apPag').value) || 15 } });
  function renderApoiar() {
    if (!rp || !rp.apoiar) return;
    const a = rp.apoiar, c = (rp.cfg && rp.cfg.apoiar) || { nicks: [] };
    if (!apNicks) { apNicks = (c.nicks || []).slice(); $('apPerm').checked = c.permanece !== false; $('apInt').value = c.intervaloMin || 2; $('apPag').value = c.paginas || 15; }
    $('apOn').checked = !!a.ativo;
    { const l = rp.limpaFav || {}, lc = (rp.cfg && rp.cfg.limpaFav) || {};
      if (!lfInit) { lfInit = true; $('lfPerm').checked = lc.permanece !== false; $('lfInt').value = lc.intervaloMin || 30; }
      $('lfOn').checked = !!l.ativo; $('lfHint').textContent = l.ativo ? 'ligada' : 'desligada';
      $('lfInfo').textContent = (l.consultando ? 'Consultando favoritos… ' : '') + (l.msg || '') + (l.removidos ? ' · removidos: ' + l.removidos : '') + (l.ativo && l.prox ? ' · próxima: ' + when(l.prox) : '');
    }
    $('apHint').textContent = a.ativo ? 'ligado' : 'desligado';
    $('apInfo').textContent = !a.ativo ? '' : (a.varrendo ? 'Varrendo o mercado… ' : '') + (a.ultCiclo ? a.msg + ' ' : '') + 'Favoritados: ' + a.feitos + (a.fila ? ' · na fila: ' + a.fila : '');
    const sig = JSON.stringify(apNicks);
    if (sig !== apSig) {
      apSig = sig; const box = $('apLista'); box.textContent = '';
      if (!apNicks.length) box.append(el('div', { className: 'mut', textContent: 'Nenhum amigo cadastrado.' }));
      apNicks.forEach((n, i) => box.append(el('div', { className: 'row-poke' }, el('b', { textContent: n }), ' ', el('button', { className: 'link', textContent: 'remover', onclick: () => { apNicks.splice(i, 1); apEnviar(); renderApoiar(); } }))));
    }
  }
  $('apOn').addEventListener('change', (e) => rpCmd({ type: 'apoiar-ativo', value: e.target.checked }));
  $('apAdd').addEventListener('click', () => { const v = $('apNick').value.trim(); if (!v || (apNicks || []).some((x) => x.toLowerCase() === v.toLowerCase())) return; (apNicks = apNicks || []).push(v); $('apNick').value = ''; apEnviar(); renderApoiar(); });
  $('apNick').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('apAdd').click(); });
  $('lfOn').addEventListener('change', (e) => rpCmd({ type: 'limpafav-cfg', limpaFav: { ativo: e.target.checked, permanece: $('lfPerm').checked, intervaloMin: Number($('lfInt').value) || 30 } }));
  $('lfPerm').addEventListener('change', lfEnviar); $('lfInt').addEventListener('change', lfEnviar); $('lfAgora').addEventListener('click', () => rpCmd({ type: 'limpafav-agora' }));
  $('apPerm').addEventListener('change', apEnviar); $('apInt').addEventListener('change', apEnviar); $('apPag').addEventListener('change', apEnviar);
  const rnExp = {};
  const rnTodosAbertos = () => !!(rp && rp.ren && rp.ren.meus.length) && rp.ren.meus.every((l) => rnExp[l.id]);
  function renderRen(force) {
    if (!rp || !rp.ren) return;
    $('rnOn').checked = !!rp.ren.ativo;
    $('rnHint').textContent = rp.ren.ativo ? 'ligada' : 'desligada';
    // botão "Carregar meus anúncios": mostra que está carregando até a lista chegar (ou dar 12 s)
    if (rnCarga) {
      if (rp.ren.em !== rnCarga.emAntes) { rnCarga = null; rnFeito = Date.now(); }
      else if (Date.now() - rnCarga.desde > 12000) { rnCarga = null; rnFeito = -Date.now(); }
    }
    $('rnCarregar').disabled = !!rnCarga;
    $('rnCarregar').classList.toggle('girando', !!rnCarga);
    $('rnCarregar').textContent = rnCarga ? '↻ Carregando…' : '↻ Carregar meus anúncios';
    $('rnInfo').textContent = rnCarga ? 'Carregando seus anúncios…' : rnFeito > 0 && Date.now() - rnFeito < 5000 ? rp.ren.meus.length + ' anúncio(s) carregado(s).' : rnFeito < 0 && Date.now() + rnFeito < 6000 ? 'O jogo não respondeu a tempo. Tente de novo em alguns segundos.' : (rp.ren.msg || '');
    if (!rnRegras) rnRegras = JSON.parse(JSON.stringify((rp.cfg && rp.cfg.renova) || []));
    for (const x of ((rp.cfg && rp.cfg.renova) || [])) if (!rnRegras.some((y) => y.id === x.id)) rnRegras.push(JSON.parse(JSON.stringify(x)));
    { const vivos = new Set(((rp.cfg && rp.cfg.renova) || []).map((x) => x.id)); const sobra = rnRegras.filter((x) => !vivos.has(x.id) && !rnPend.has(x.id)); if (sobra.length) rnRegras = rnRegras.filter((x) => !sobra.includes(x)); }
    // a contagem de renovações é do módulo: traz para a cópia da tela
    for (const r of rnRegras) { const m = ((rp.cfg && rp.cfg.renova) || []).find((x) => x.id === r.id); if (m) { r.renovacoes = m.renovacoes; r.ultima = m.ultima; } }
    const sig = JSON.stringify(rp.ren.meus.map((l) => [l.id, l.preco, l.editavelEm, l.criadoEm])) + JSON.stringify(rnRegras.map((r) => [r.id, r.renovacoes]));
    if (!force && (emFocoRn() || sig === rnSig)) { rnTempos(); return; }
    rnSig = sig;
    const box = $('rnLista'); box.textContent = '';
    if (!rp.ren.meus.length) box.append(el('div', { className: 'card' }, el('div', { className: 'mut', textContent: 'Nenhum anúncio de Pokémon carregado. Clique em "Carregar meus anúncios".' })));
    const regraOk = (r) => r && r.ativo && r.a >= 2 && r.b >= 2 && r.a !== r.b;
    const criaRegra = (l) => { let r = rnRegras.find((x) => x.id === l.id); if (!r) { r = { id: l.id, nome: l.nome + ' Nv ' + l.level, a: l.preco, b: Math.max(2, l.preco - 1), intervaloMin: 30, ativo: true, renovacoes: 0 }; rnRegras.push(r); } return r; };
    const marcarTodos = (v) => { for (const l of rp.ren.meus) { if (v) { const r = criaRegra(l); r.ativo = true; if (!(r.a >= 2 && r.b >= 2 && r.a !== r.b)) { r.a = l.preco; r.b = Math.max(2, l.preco - 1); } } else { const r = rnRegras.find((x) => x.id === l.id); if (r) r.ativo = false; } } rnEnviar(); renderRen(true); };
    if (rp.ren.meus.length) {
      box.append(el('div', { className: 'card' },
        el('div', { id: 'rnResumo', className: 'mut' }),
        el('div', { className: 'btns' },
          el('button', { className: 'icon', textContent: 'Selecionar todos', onclick: () => marcarTodos(true) }),
          el('button', { className: 'icon', textContent: 'Desmarcar todos', onclick: () => marcarTodos(false) }),
          el('button', { className: 'icon', textContent: 'Limpar vendidos', title: 'Tira da lista as regras de anúncios que não estão mais com você (vendidos, removidos ou expirados)', onclick: () => { rpCmd({ type: 'ren-limpar' }); } }),
          el('button', { className: 'icon', textContent: rnTodosAbertos() ? 'Recolher todos' : 'Expandir todos', onclick: () => { const ab = !rnTodosAbertos(); for (const l of rp.ren.meus) rnExp[l.id] = ab; renderRen(true); } }))));
    }
    for (const l of rp.ren.meus) {
      let r = rnRegras.find((x) => x.id === l.id);
      const on = el('input', { type: 'checkbox', checked: !!(r && r.ativo) });
      const a = dinheiroAoDigitar(el('input', { type: 'text', placeholder: 'Preço A', value: r && r.a ? fmt(r.a) : '' }));
      const b = dinheiroAoDigitar(el('input', { type: 'text', placeholder: 'Preço B', value: r && r.b ? fmt(r.b) : '' }));
      const iv = el('input', { type: 'number', min: '30', max: '1440', step: '5', value: String(r ? r.intervaloMin : 30) });
      const set = () => {
        if (!r) { r = criaRegra(l); a.value = fmt(r.a); b.value = fmt(r.b); }
        r.ativo = on.checked; r.a = Math.floor(parseNum(a.value)) || 0; r.b = Math.floor(parseNum(b.value)) || 0; r.intervaloMin = Math.max(30, Math.floor(Number(iv.value) || 30)); r.nome = l.nome + ' Nv ' + l.level;
        rnEnviar(); rnTempos();
      };
      on.addEventListener('change', set); for (const x of [a, b, iv]) x.addEventListener('input', () => { if (r) set(); });
      const ok = regraOk(r);
      const corpo = el('div', { hidden: !rnExp[l.id] },
        el('div', { className: 'row inline' }, el('label', {}, 'Preço A ', a), el('label', {}, 'Preço B ', b), el('label', {}, 'Intervalo (min) ', iv)),
        el('div', { className: 'mut', textContent: r && r.ativo && !ok ? 'Preencha Preço A e Preço B (diferentes, mínimo 2).' : 'Renovações feitas: ' + (r ? r.renovacoes || 0 : 0) }));
      const seta = el('button', { className: 'link', textContent: rnExp[l.id] ? '▾' : '▸', title: 'Mostrar ou esconder os preços e o intervalo', onclick: () => { rnExp[l.id] = !rnExp[l.id]; corpo.hidden = !rnExp[l.id]; seta.textContent = rnExp[l.id] ? '▾' : '▸'; } });
      box.append(el('div', { className: 'card' + (r && r.ativo && !ok ? ' warn' : '') },
        el('div', { className: 'rnh' }, seta, el('label', { className: 'rnl' }, on, ' renovar'), el('b', { textContent: l.nome.replace(/ ?✨/g, '') + (l.shiny ? ' ✨' : '') }), el('span', { className: 'mut', textContent: ' ' + infoPoke(l) + ' · ' + fmt(l.preco) + (l.moeda === 'gold' ? ' coins' : ' ' + l.moeda) })),
        el('div', { className: 'mut', id: 'rnT_' + l.id, 'data-id': String(l.id) }),
        corpo));
    }
    rnTempos();
  }
  function rnTempos() {
    if (!rp || !rp.ren) return;
    const agoraSrv = Date.now() + (rp.offset || 0);
    { const rs = $('rnResumo'); if (rs) {
      let sel = 0, prox = Infinity;
      for (const l of rp.ren.meus) { const r = rnRegras && rnRegras.find((x) => x.id === l.id); if (r && r.ativo && r.a >= 2 && r.b >= 2 && r.a !== r.b) { sel++; const dev = Math.max(l.editavelEm, (l.criadoEm || 0) + (r.intervaloMin || 30) * 60000); prox = Math.min(prox, dev); } }
      rs.textContent = rp.ren.meus.length + ' anúncio(s) · ' + sel + ' com renovação' + (sel ? ' · próxima ' + (prox > agoraSrv ? 'em ' + mmss(prox - agoraSrv) : 'agora') : '') + (rp.ren.ativo ? ' · renovados: ' + (rp.ren.renovadas || 0) : '');
    } }
    for (const l of rp.ren.meus) {
      const t = root.getElementById ? root.getElementById('rnT_' + l.id) : $('rnT_' + l.id); if (!t) continue;
      const r = rnRegras && rnRegras.find((x) => x.id === l.id);
      const iv = r ? r.intervaloMin : 30;
      const dev = Math.max(l.editavelEm, (l.criadoEm || 0) + iv * 60000);
      t.textContent = (l.compravelEm > agoraSrv ? 'Em retenção (' + mmss(l.compravelEm - agoraSrv) + ') · ' : '') + (dev > agoraSrv ? 'próxima renovação em ' + mmss(dev - agoraSrv) : 'pode ser renovado agora');
    }
  }
  let csInit = false, csSig = '';
  function montaCampos() {
    if ($('csEst').childElementCount) return;
    for (const pre of ['cs', 'im']) {
      for (const [k, rot, ph] of [['p', 'P ≥', '1–5'], ['iv', 'IV total ≥', '0–192'], ['q', 'Q ≥', '1700'], ['n', 'N ≥', '3500'], ['nivMin', 'Nível ≥', 'mín.'], ['nivMax', 'Nível ≤', 'máx.']]) {
        $(pre + 'Est').append(el('span', { textContent: rot }), el('input', { type: 'number', step: '1', min: '0', placeholder: ph, id: pre + '_' + k }));
      }
      for (const [k, rot] of [['hp', 'HP ≥'], ['atk', 'Atk ≥'], ['def', 'Def ≥'], ['spAtk', 'SpAtk ≥'], ['spDef', 'SpDef ≥'], ['speed', 'Spd ≥']]) {
        $(pre + 'Iv').append(el('span', { textContent: rot }), el('input', { type: 'number', step: '1', min: '0', max: '31', placeholder: '0–31', id: pre + 'iv_' + k }));
      }
    }
  }
  function renderCons() {
    if (!csInit) {
      csInit = true;
      montaCampos();
      $('csRegra').addEventListener('click', async () => {
        const v = (id) => { const x = $(id).value.trim(); return x === '' ? null : Number(x); };
        const pm = parseNum($('csPreco').value) || 0;
        if (!(pm > 0)) { $('csMsg').textContent = 'Para criar a regra, defina o preço máximo (na moeda escolhida).'; return; }
        const ivs = {}; for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) ivs[k] = v('csiv_' + k);
        if (!rpRegras) rpRegras = JSON.parse(JSON.stringify((rp && rp.cfg && rp.cfg.regras) || []));
        const esp = $('csEsp').value.trim();
        const filtros = { modo: 'e', outland: $('csOutl').value, nivMin: v('cs_nivMin'), nivMax: v('cs_nivMax'), p: v('cs_p'), iv: v('cs_iv'), q: v('cs_q'), n: v('cs_n'), ivs, shiny: $('csShiny').checked, mega: $('csMega').checked, lendario: $('csLend').checked, usaGold: $('csMoeda').value !== 'orb', usaOrb: $('csMoeda').value === 'orb', precoMax: $('csMoeda').value === 'orb' ? 0 : pm, precoMaxOrb: $('csMoeda').value === 'orb' ? pm : 0, qtd: Math.max(1, Math.min(999, Number($('csLim').value) || 1)) };
        const norm = (t) => String(t || '').trim().toLowerCase();
        const velha = esp ? rpRegras.find((x) => norm(x.especie) === norm(esp)) : null;
        let nome = esp, substitui = null, atualiza = null;
        if (velha) {
          for (;;) {
            const r1 = await escolher('Você já tem uma regra para ' + esp + ': "' + (velha.nome || velha.especie) + '". O que fazer com a nova?', 'Já existe uma regra',
              [{ k: 'atualizar', t: 'Atualizar a regra existente com estes filtros' }, { k: 'descartar', t: 'Descartar a regra antiga e criar uma nova' }, { k: 'cancelar', t: 'Cancelar a criação' }]);
            if (r1.k === 'atualizar') { atualiza = velha; break; }
            if (r1.k === 'descartar') {
              const r2 = await escolher('A regra antiga "' + (velha.nome || velha.especie) + '" será removida. Dê um nome para a nova regra:', 'Novo nome da regra',
                [{ k: 'ok', t: 'Descartar a antiga e criar' }, { k: 'voltar', t: 'Voltar' }], { nome: '' });
              if (r2.k === 'ok') { substitui = velha; nome = r2.nome; break; }
              continue;
            }
            const r3 = await escolher('Se cancelar, os filtros da consulta serão ZERADOS (Pokémon, preço, níveis, IVs…). Deseja mesmo zerar ou prefere editar o filtro?', 'Cancelar e zerar o filtro?',
              [{ k: 'zerar', t: 'Sim, zerar o filtro' }, { k: 'editar', t: 'Não, quero editar o filtro' }]);
            if (r3.k === 'zerar') {
              for (const el0 of root.querySelectorAll('#sub-cons input, #sub-cons select')) { if (el0.type === 'checkbox') el0.checked = false; else if (el0.tagName === 'SELECT') el0.selectedIndex = 0; else el0.value = el0.id === 'csLim' ? '20' : ''; }
              csSig = ''; $('csLista').textContent = ''; $('csMsg').textContent = 'Criação cancelada; filtros zerados.';
            } else $('csMsg').textContent = 'Criação cancelada. Edite o filtro e tente de novo.';
            return;
          }
        }
        if (atualiza) { Object.assign(atualiza, filtros, { comprados: atualiza.comprados || 0 }); rpCol[atualiza.id] = false; }
        else {
          if (substitui) rpRegras.splice(rpRegras.indexOf(substitui), 1);
          const nid2 = 'r' + Date.now().toString(36); rpCol[nid2] = false;
          rpRegras.push(Object.assign({ id: nid2, nome, ativo: true, especie: esp, comprados: 0 }, filtros));
        }
        rpSig = ''; rpEnviarCfg(); navTop = 'pokemon'; navPk = 'auto'; navAu = 'poke'; renderMercadoSub();
        $('pkInfo').textContent = atualiza ? 'Regra "' + (atualiza.nome || atualiza.especie) + '" atualizada com os filtros da consulta. Confira com o botão Consultar Pokémon disponíveis antes de ligar a compra.' : 'Regra criada a partir da consulta. Confira com o botão Consultar Pokémon disponíveis antes de ligar a compra.';
      });
      $('csGo').addEventListener('click', () => {
        const v = (id) => { const x = $(id).value.trim(); return x === '' ? null : Number(x); };
        const ivs = {}; for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) ivs[k] = v('csiv_' + k);
        rpCmd({ type: 'consultar', filtros: { ordem: $('csOrdem').value, limite: Number($('csLim').value) || 20, especie: $('csEsp').value.trim(), moeda: $('csMoeda').value, precoMax: parseNum($('csPreco').value) || 0, shiny: $('csShiny').checked, mega: $('csMega').checked, lendario: $('csLend').checked, outland: $('csOutl').value, modo: 'e', nivMin: v('cs_nivMin'), nivMax: v('cs_nivMax'), p: v('cs_p'), iv: v('cs_iv'), q: v('cs_q'), n: v('cs_n'), ivs, paginas: 30 } });
      });
    }
    const c = rp && rp.cons; if (!c) return;
    $('csGo').disabled = !!c.carregando || !rp.conectado;
    $('csMsg').textContent = c.msg || '';
    const sig = c.rows.map((r) => r.id + ':' + r.preco).join(',') + c.carregando;
    if (sig === csSig) return; csSig = sig;
    const box = $('csLista'); box.textContent = '';
    for (const a of c.rows) {
      const iv = a.ivs ? ' · IV ' + ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'].map((k) => a.ivs[k]).join('/') : '';
      box.append(el('div', { className: 'row-poke' }, el('b', { textContent: a.nome + (a.shiny ? ' ✨' : '') }), el('span', { className: 'mut', textContent: ' ' + infoPoke(a) + iv }), el('div', {}, pv(a.preco, a.moeda), ' · ' + (a.vendedor || '?') + (a.compravelEm > Date.now() + (rp.offset || 0) ? ' · em retenção' : ''))));
    }
    if (!c.rows.length) box.append(el('div', { className: 'mut', textContent: c.carregando ? 'Consultando…' : 'Nada encontrado.' }));
  }
  function renderPkLog() {
    for (const id of ['pkLog']) {
      const box = $(id); if (!box) continue;
      const lg = (rp && rp.log) || [];
      const sig = lg.length + ':' + (lg.length ? lg[lg.length - 1].t : 0);
      if (box.dataset.sig === sig) continue;
      box.dataset.sig = sig;
      const fim = box.scrollTop + box.clientHeight >= box.scrollHeight - 8;
      box.textContent = '';
      for (const l of lg) box.append(el('div', { className: l.lvl }, el('time', { textContent: new Date(l.t).toLocaleTimeString('pt-BR') }), l.msg));
      if (!lg.length) box.append(el('div', { className: 'mut', textContent: 'Sem registros ainda.' }));
      if (fim) box.scrollTop = box.scrollHeight;
    }
  }
  function copiarLogPk() {
    const t = ((rp && rp.log) || []).map((l) => new Date(l.t).toLocaleTimeString('pt-BR') + ' [' + l.lvl + '] ' + l.msg).join('\n');
    try { navigator.clipboard.writeText(t); } catch (e) { /* ignora */ }
  }
  function renderPkHist() {
    const box = $('pkHist'); if (!box) return;
    box.textContent = '';
    for (const x of ((rp && rp.hist) || [])) {
      box.append(el('div', { className: 'row-poke ' + (x.status === 'comprado' ? 'ok' : x.status === 'pendente' ? '' : 'bad') },
        el('time', { textContent: when(x.em) + ' ' }), el('b', { textContent: x.nome + ' Nv ' + x.level }),
        el('span', { className: 'mut', textContent: ' P' + x.p + ' · IV ' + x.iv + ' · Q ' + fmt(x.q) + ' · N ' + fmt(x.n) + (x.shiny ? ' ✨' : '') }),
        el('div', { textContent: fmt(x.preco) + (x.moeda === 'orb' ? ' gemas' : ' coins') + ' · ' + (x.vendedor || '?') + ' · ' + (x.origem === 'regra' ? 'regra ' + x.regra : 'imediata') + ' · ' + x.status + (x.motivo ? ' — ' + x.motivo : '') })));
    }
    if (!box.firstChild) box.append(el('div', { className: 'mut', textContent: 'Nenhuma compra de Pokémon ainda.' }));
  }
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source === window && m && m.ch === 'ateforp-rmtpoke' && m.from === 'rmtpoke' && m.type === 'agenda-colecao') { agCol = m; agColFeito = Date.now(); if ($('agCarregar').disabled) { clearTimeout(agGiraT); agGiraT = setTimeout(() => agGira(false), Math.max(0, 700 - (Date.now() - agGiraIni))); } if (agVisivel()) renderAgenda(true); return; }
    if (ev.source !== window || !m || m.ch !== 'ateforp-rmtpoke' || m.from !== 'rmtpoke' || m.type !== 'state') return;
    rp = m.state; listeners.forEach((f) => { try { f(); } catch (e2) { /* ignora */ } });
    if (agVisivel() !== agVisAnt) agSinal();
    if (sub === 'poke') renderPoke(false);
    if (sub === 'imed') renderImed();
    if (tab === 'registro' && navHs === 'compras') { renderPkHist(); renderPkLog(); }
    if (sub === 'cons') renderCons();
    if (sub === 'ren') renderAnuncios(false);
  });
  rpCmd({ type: 'hello' });
  $('rnOn').addEventListener('change', (e) => rpCmd({ type: 'ren-ativo', value: e.target.checked }));
  $('rnCarregar').addEventListener('click', () => {
    if (rnCarga) return;
    rnCarga = { desde: Date.now(), emAntes: rp && rp.ren ? rp.ren.em : 0 }; rnFeito = 0;
    rpCmd({ type: 'ren-carregar' }); renderRen(true);
    const t = setInterval(() => { if (!rnCarga) { clearInterval(t); return; } renderRen(true); }, 500);
    setTimeout(() => { renderRen(true); }, 5200);
  });
  $('pkManter').addEventListener('change', (e) => rpCmd({ type: 'manter', regras: e.target.checked }));
  $('imManter').addEventListener('change', (e) => rpCmd({ type: 'manter', imed: e.target.checked }));
  $('pkOn').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (on) {
      const regs = (rpRegras || []).filter((r) => r.ativo !== false && ((r.usaGold !== false && r.precoMax > 0) || (r.usaOrb && r.precoMaxOrb > 0)));
      if (!regs.length) { e.target.checked = false; $('pkInfo').textContent = 'Crie ao menos uma regra com preço máximo e um filtro antes de ligar.'; return; }
      const totalG = regs.reduce((s, r) => s + (r.usaGold !== false ? r.precoMax : 0) * (r.qtd || 1), 0), totalO = regs.reduce((s, r) => s + (r.usaOrb ? r.precoMaxOrb : 0) * (r.qtd || 1), 0);
      const total = [totalG ? fmt(totalG) + ' coins' : '', totalO ? fmt(totalO) + ' gemas' : ''].filter(Boolean).join(' + ');
      const ok = await confirmar(regs.length + ' regra(s) ativa(s). Vou COMPRAR DE VERDADE Pokémon que atendam às regras. Gasto máximo possível: ' + total + '.', 'Ligar compra automática', 'Ligar');
      if (!ok) { e.target.checked = false; return; }
    }
    rpCmd({ type: 'ativo', value: on });
  });
  $('pkInt').addEventListener('change', rpEnviarCfg);
  $('imAnte').addEventListener('change', rpEnviarCfg);
  $('pkNova').addEventListener('click', () => { if (!rpRegras) rpRegras = []; { const nid = 'r' + Date.now().toString(36); rpCol[nid] = false; rpRegras.push({ id: nid, nome: '', ativo: true, especie: '', modo: 'e', outland: 'omitir', ivs: {}, p: null, iv: null, q: null, n: null, shiny: false, usaGold: true, usaOrb: false, precoMax: 0, precoMaxOrb: 0, qtd: 1, comprados: 0 }); } rpSig = ''; renderPoke(true); rpEnviarCfg(); });
  $('pkZerar').addEventListener('click', () => { rpCmd({ type: 'zerar-contagens' }); rpRegras = null; });
  $('pkLimpar').addEventListener('click', () => rpCmd({ type: 'limpar-hist' }));
  for (const id of ['pkLogLimpar']) $(id).addEventListener('click', () => rpCmd({ type: 'limpar-log' }));
  for (const id of ['pkLogCopiar']) $(id).addEventListener('click', copiarLogPk);
  montaCampos();
$('imBuscar').addEventListener('click', () => { const v = (id) => { const x = $(id).value.trim(); return x === '' ? null : Number(x); }; const ivs = {}; for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) ivs[k] = v('imiv_' + k);
      rpCmd({ type: 'buscar', shiny: $('imShiny').checked, mega: $('imMega').checked, lendario: $('imLend').checked, nivMin: v('im_nivMin'), nivMax: v('im_nivMax'), p: v('im_p'), iv: v('im_iv'), q: v('im_q'), n: v('im_n'), ivs, outland: $('imOutl').value, ordem: $('imOrdem').value, limite: Number($('imLim').value) || 5, nome: $('imNome').value.trim(), moeda: $('imMoeda').value, precoMax: parseNum($('imPreco').value) || 0, paginas: 4 }); });
  $('imLim').addEventListener('input', () => rpCmd({ type: 'imed-limite', limite: Number($('imLim').value) || 5 }));
  $('imOn').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (on) {
      const ok = await confirmar('Ligar a Compra Imediata? Qualquer Pokémon que você armar será COMPRADO de verdade (em coins) assim que for liberado, até o preço máximo informado e no máximo ' + (Number($('imLim').value) || 5) + ' compra(s).', 'Ligar Compra Imediata', 'Ligar');
      if (!ok) { e.target.checked = false; return; }
    }
    rpCmd({ type: 'imed-ativo', value: on, limite: Number($('imLim').value) || 5 });
  });
  setInterval(() => { if (sub === 'imed' && rp) renderImed(); }, 500);


  // ---------- PvP automático ----------
  const pvpCmd = (o) => window.postMessage(Object.assign({ ch: 'ateforp-pvp', from: 'ui' }, o), '*');
  let pvp = null;
  function renderPvp() {
    if (!pvp) return;
    $('pvpOn').checked = !!pvp.ativo;
    $('pvpHint').textContent = pvp.ativo ? (pvp.naFila ? 'na fila' : 'ligado') : 'desligado';
    const seg = Math.ceil((pvp.espera || 0) / 1000);
    const fila = pvp.naFila && pvp.desde ? Math.max(0, Math.floor((Date.now() + (pvp.offset || 0) - pvp.desde) / 1000)) : 0;
    const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    $('pvpInfo').textContent = pvp.naFila ? 'Na fila há ' + mmss(fila) + ' · ' + (pvp.tamanho || 0) + ' jogadores' : (pvp.msg || '') + (pvp.ativo && seg > 0 ? ' Próxima busca em ' + seg + ' s.' : '');
    $('pvpSair').disabled = !pvp.naFila;
    $('pvpAuto').checked = !!pvp.autoLigar;
    $('pvpOcultar').checked = pvp.ocultarLuta !== false;
    if (document.activeElement !== $('pvpEspera') && root.activeElement !== $('pvpEspera')) $('pvpEspera').value = String(pvp.esperaPosS || 10);
    const hb = $('pvpHist'); const hs = JSON.stringify((pvp.hist || []).map((x) => x.em));
    if (hb.dataset.sig !== hs) {
      hb.dataset.sig = hs; hb.textContent = '';
      const ha = (ms) => { const s = Math.max(0, Math.floor((Date.now() - ms) / 1000)); return s < 60 ? 'agora' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
      for (const x of (pvp.hist || []).slice(0, 15)) {
        hb.append(el('div', { className: 'pv ' + (x.venci ? 'w' : 'l') },
          el('b', { className: 'res', textContent: x.venci ? 'V' : 'D' }),
          el('span', { className: 'op', textContent: (x.oponente || 'oponente') + (x.opPontos != null ? ' · ' + fmt(x.opPontos) : '') }),
          el('span', { className: 'dl', textContent: (x.delta > 0 ? '+' : '') + x.delta }),
          el('span', { className: 'pt', textContent: x.pontos != null ? fmt(x.pontos) + ' pts' : '' }),
          el('time', { textContent: ha(x.em) })));
      }
      if (!(pvp.hist || []).length) hb.append(el('div', { className: 'mut', textContent: 'Nenhuma partida ainda.' }));
    }
    const r = pvp.rank;
    const nomeTier = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '—');
    $('pvpRank').textContent = r ? (r.tier ? nomeTier(r.tier) + (r.div ? ' ' + r.div : '') + ' · ' : '') + fmt(r.pontos) + ' pts' + (r.ate ? ' (' + (r.pontos - (r.de || 0)) + '/' + (r.ate - (r.de || 0)) + ' na faixa)' : '') + (r.posicao ? ' · posição ' + fmt(r.posicao) : '') + (r.vitorias != null ? ' · ' + r.vitorias + 'V/' + (r.derrotas || 0) + 'D' : '') : 'Rank: ligue a chave para carregar.';
    const u = pvp.ultima;
    const seq = pvp.rank && pvp.rank.sequencia != null && !pvp.rank.doMensal ? pvp.rank.sequencia : (() => { let n = 0; for (const x of (pvp.hist || [])) { if (x.venci) n++; else break; } return n; })();
    $('pvpStreak').textContent = '🔥 Sequência de vitórias: ' + seq;
    $('pvpStreak').classList.toggle('hot', seq >= 3);
    $('pvpStats').textContent = pvp.partidas ? pvp.partidas + ' partida(s) · ' + pvp.vitorias + 'V/' + pvp.derrotas + 'D · ' + (pvp.delta > 0 ? '+' : '') + pvp.delta + ' pts' + (u ? ' · última: ' + (u.venci ? 'ganhou' : 'perdeu') + (u.oponente ? ' de ' + u.oponente : '') : '') : '';
  }
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.ch !== 'ateforp-pvp' || m.from !== 'pvp' || m.type !== 'state') return;
    pvp = m.state; renderPvp(); listeners.forEach((f) => { try { f(); } catch (e) { /* ignora */ } });
  });
  pvpCmd({ type: 'hello' });
  $('pvpOn').addEventListener('change', (e) => pvpCmd({ type: 'ativo', value: e.target.checked }));
  $('pvpAuto').addEventListener('change', (e) => pvpCmd({ type: 'auto-ligar', value: e.target.checked }));
  $('pvpOcultar').addEventListener('change', (e) => pvpCmd({ type: 'ocultar-luta', value: e.target.checked }));
  $('pvpEspera').addEventListener('change', (e) => pvpCmd({ type: 'espera', value: e.target.value }));
  setInterval(() => { if (pvp && pvp.naFila) renderPvp(); }, 1000);
  $('pvpSair').addEventListener('click', () => pvpCmd({ type: 'sair' }));
  $('pvpReset').addEventListener('click', () => pvpCmd({ type: 'zerar' }));

  // ---------- Venda automática de Pokémon (Depósito) ----------
  const vdCmd = (o) => window.postMessage(Object.assign({ ch: 'ateforp-venda', from: 'ui' }, o), '*');
  let vd = null;
  const vdNum = (id) => { const v = $(id).value.trim(); return v === '' ? null : Number(v); };
  const vdCampos = ['vdColP', 'vdColIv', 'vdColQ', 'vdColN', 'vdVenP', 'vdVenIv', 'vdVenQ', 'vdVenN', 'vdMax'];
  let extras = [];
  const extrasDe = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
  function renderExtras() {
    const box = $('vdExtraLista'); box.textContent = '';
    if (!extras.length) { box.append(el('span', { className: 'mut', textContent: 'Nenhum nome extra.' })); return; }
    extras.forEach((n, i) => box.append(el('span', { className: 'chip' }, n, el('button', { className: 'x', title: 'Remover', textContent: '×', onclick: () => { extras.splice(i, 1); renderExtras(); enviarCfg(); } }))));
  }
  function addExtra() {
    const v = $('vdExtraNovo').value.trim().replace(/,/g, ' ');
    if (!v) return;
    if (!extras.some((x) => x.toLowerCase() === v.toLowerCase())) extras.push(v);
    $('vdExtraNovo').value = ''; renderExtras(); enviarCfg();
  }
  const emFoco = (id) => document.activeElement === $(id) || root.activeElement === $(id);
  let vdFiltro = 'todos';
  function renderVenda() {
    if (!vd) return;
    const c = vd.cfg || {};
    $('vdOn').checked = !!vd.ativo;
    $('vdHint').textContent = vd.ativo ? 'ligada' : 'desligada';
    const col = c.colecao || {}; const ven = c.venda || {};
    $('vdColOn').checked = col.ligada !== false; $('vdColModo').value = col.modo || 'ou';
    $('vdVenOn').checked = ven.ligada !== false; $('vdVenModo').value = ven.modo || 'e';
    $('vdResto').checked = !!ven.resto;
    $('vdShiny').value = c.shiny || 'colecao'; $('vdLend').value = c.lendario || 'colecao';
    const val = { vdColP: col.p, vdColIv: col.iv, vdColQ: col.q, vdColN: col.n, vdVenP: ven.p, vdVenIv: ven.iv, vdVenQ: ven.q, vdVenN: ven.n, vdMax: c.maxPorMin };
    if (JSON.stringify(extras) !== JSON.stringify(extrasDe(c.extras))) { extras = extrasDe(c.extras); renderExtras(); }
    for (const id of vdCampos) if (!emFoco(id)) $(id).value = val[id] == null ? '' : String(val[id]);
    $('vdInfo').textContent = !vd.conectado ? 'Sem conexão com o jogo.' : !vd.temLista ? 'Aguardando a lista de Pokémon do jogo…' : (vd.msg || '') + ((vd.vendidos ? ' · vendidos: ' + vd.vendidos : '') + (vd.coletados ? ' · enviados à Coleção: ' + vd.coletados : ''));
    const k = vd.contagem || {};
    $('vdResumo').textContent = vd.temLista ? 'Depósito: ' + vd.deposito + ' · vender: ' + (k.vender || 0) + ' · Coleção: ' + (k.colecao || 0) + ' · manter: ' + (k.manter || 0)  : '';
    // lista dos Pokémon do Depósito por destino: vender / Coleção / sem ação
    const fil = $('vdFiltro'); fil.textContent = '';
    const grupos = [['todos', 'Todos', (k.vender || 0) + (k.colecao || 0) + (k.manter || 0)], ['vender', 'Vender', k.vender || 0], ['colecao', 'Coleção', k.colecao || 0], ['manter', 'Sem ação', k.manter || 0]];
    for (const [id, nome, qtd] of grupos) {
      fil.append(el('button', { className: 'icon vf' + (vdFiltro === id ? ' on' : ''), type: 'button', textContent: nome + ' (' + qtd + ')', onclick: () => { vdFiltro = id; renderVenda(); } }));
    }
    const box = $('vdPrevia'); box.textContent = '';
    const ROT = { vender: 'VENDER', colecao: 'COLEÇÃO', manter: 'SEM AÇÃO' };
    const lista = (vd.previa || []).filter((x) => vdFiltro === 'todos' || x.acao === vdFiltro);
    for (const x of lista) {
      box.append(el('div', { className: 'r' + (x.acao === 'manter' ? '' : ' att'), title: x.motivo || '' }, el('b', { className: 'b vb-' + x.acao, textContent: ROT[x.acao] || x.acao }),
        el('span', { textContent: (x.shiny ? '✨ ' : '') + (x.lend ? '🌟 ' : '') + x.nome + ' Lv' + x.level }),
        el('span', { className: 's', textContent: 'P' + x.p + ' IV' + x.iv + ' Q' + mil(x.q) + ' N' + mil(x.n) })));
    }
    const totalGrupo = vdFiltro === 'todos' ? null : (k[vdFiltro] || 0);
    if (!lista.length) box.append(el('div', { className: 'mut', textContent: vdFiltro === 'manter' ? 'Nenhum Pokémon sem ação.' : 'Nada nesta lista com as regras atuais.' }));
    else if (totalGrupo != null && totalGrupo > lista.length) box.append(el('div', { className: 'mut', textContent: 'Mostrando ' + lista.length + ' de ' + totalGrupo + '.' }));
    else if (totalGrupo == null) box.append(el('div', { className: 'mut', textContent: 'Mostrando até 40 de cada grupo. Passe o mouse para ver o motivo.' }));
  }
  const haVd = (ms) => { const s = Math.max(0, Math.floor((Date.now() - ms) / 1000)); return s < 60 ? 'agora' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
  const statsVd = (x) => 'P' + x.p + ' IV' + x.iv + ' Q' + mil(x.q) + ' N' + mil(x.n);
  const nomeVd = (x) => (x.shiny ? '✨ ' : '') + (x.lend ? '🌟 ' : '') + x.nome + ' Lv' + x.level;
  function renderRegistroVenda() {
    if (!vd) return;
    const k = vd.contagem || {};
    const sum = $('vrSum'); sum.textContent = '';
    [['Vendidos', vd.vendidos || 0, 'v'], ['Enviados à Coleção', vd.coletados || 0, 'c'], ['Falhas', vd.falhas || 0, 'f'], ['No Depósito', vd.deposito || 0, ''], ['Vão ser vendidos', k.vender || 0, 'v'], ['Vão para a Coleção', k.colecao || 0, 'c'], ['Sobraram', k.manter || 0, '']]
      .forEach(([t, n, c]) => sum.append(el('div', { className: 'vrbox ' + c }, el('b', { textContent: String(n) }), el('span', { textContent: t }))));
    $('vrHint').textContent = vd.ativo ? 'ligada' : 'desligada';
    const sigH = JSON.stringify((vd.hist || []).map((x) => x.em + x.tipo));
    const hb = $('vrHist');
    if (hb.dataset.sig !== sigH) {
      hb.dataset.sig = sigH; hb.textContent = '';
      for (const x of (vd.hist || [])) {
        const rot = x.tipo === 'vendido' ? 'VENDIDO' : x.tipo === 'colecao' ? 'COLEÇÃO' : 'FALHA';
        hb.append(el('div', { className: 'vr ' + x.tipo, title: x.motivo || '' },
          el('b', { className: 'res', textContent: rot }),
          el('span', { className: 'op', textContent: nomeVd(x) }),
          el('span', { className: 'pt', textContent: statsVd(x) }),
          el('span', { className: 'mo', textContent: x.motivo || '' }),
          el('time', { textContent: haVd(x.em) })));
      }
      if (!(vd.hist || []).length) hb.append(el('div', { className: 'mut', textContent: 'Nada foi vendido nem enviado ainda.' }));
    }
    const sobra = vd.sobra || [];
    $('vrSobraN').textContent = (k.manter || 0) + ' no total';
    const sb = $('vrSobra'); const sigS = JSON.stringify(sobra.map((x) => x.id));
    if (sb.dataset.sig !== sigS) {
      sb.dataset.sig = sigS; sb.textContent = '';
      for (const x of sobra) sb.append(el('div', { className: 'vr manter' }, el('b', { className: 'res', textContent: 'FICA' }), el('span', { className: 'op', textContent: nomeVd(x) }), el('span', { className: 'pt', textContent: statsVd(x) }), el('span', { className: 'mo', textContent: x.motivo || '' })));
      if (!sobra.length) sb.append(el('div', { className: 'mut', textContent: vd.temLista ? 'Nada sobrando: toda decisão foi tomada pelas regras.' : 'Aguardando a lista de Pokémon do jogo…' }));
    }
  }
  setInterval(renderRegistroVenda, 15000);   // atualiza o "há X min"

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.ch !== 'ateforp-venda' || m.from !== 'venda' || m.type !== 'state') return;
    vd = m.state; renderVenda(); renderRegistroVenda(); listeners.forEach((f) => { try { f(); } catch (e2) { /* ignora */ } });
  });
  vdCmd({ type: 'hello' });
  function enviarCfg() {
    vdCmd({ type: 'cfg', cfg: {
      simular: false, shiny: $('vdShiny').value, lendario: $('vdLend').value, extras: extras.join(','),
      maxPorMin: Math.max(1, Math.min(60, vdNum('vdMax') || 20)),
      colecao: { ligada: $('vdColOn').checked, modo: $('vdColModo').value, p: vdNum('vdColP'), iv: vdNum('vdColIv'), q: vdNum('vdColQ'), n: vdNum('vdColN') },
      venda: { ligada: $('vdVenOn').checked, modo: $('vdVenModo').value, p: vdNum('vdVenP'), iv: vdNum('vdVenIv'), q: vdNum('vdVenQ'), n: vdNum('vdVenN'), resto: $('vdResto').checked }
    } });
  }
  ['vdShiny', 'vdLend', 'vdMax', 'vdColOn', 'vdColModo', 'vdVenOn', 'vdVenModo', 'vdResto', ...vdCampos].forEach((id) => $(id).addEventListener('change', enviarCfg));
  $('vdExtraAdd').addEventListener('click', addExtra);
  $('vdExtraNovo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addExtra(); } });
  renderExtras();
  // confirmação dentro da própria janela da extensão (no lugar do alerta do navegador)
  function confirmar(msg, titulo, okTxt) {
    return new Promise((resolve) => {
      const dlg = $('dlg');
      $('dlgT').textContent = titulo || 'Confirmar'; $('dlgM').textContent = msg; $('dlgOk').textContent = okTxt || 'OK';
      const fim = (v) => { dlg.hidden = true; $('dlgOk').onclick = $('dlgNo').onclick = null; window.removeEventListener('keydown', tecla, true); resolve(v); };
      const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fim(false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); fim(true); } };
      $('dlgOk').onclick = () => fim(true); $('dlgNo').onclick = () => fim(false);
      window.addEventListener('keydown', tecla, true);
      dlg.hidden = false; $('dlgNo').focus();
    });
  }
  // diálogo com várias opções (e, opcionalmente, um campo de nome obrigatório)
  function escolher(msg, titulo, botoes, campo) {
    return new Promise((resolve) => {
      const dlg = $('dlg'), btns = $('dlgOk').parentNode;
      $('dlgT').textContent = titulo; $('dlgM').textContent = msg;
      const antes = [$('dlgOk'), $('dlgNo')]; antes.forEach((b) => { b.hidden = true; });
      const caixa = el('div', { className: 'dlgopc' });
      let inp = null;
      if (campo) { inp = el('input', { type: 'text', placeholder: 'Nome da nova regra', maxLength: 40, value: campo.nome || '' }); caixa.append(inp); }
      const fim = (k) => { caixa.remove(); antes.forEach((b) => { b.hidden = false; }); dlg.hidden = true; window.removeEventListener('keydown', tecla, true); resolve({ k, nome: inp ? inp.value.trim() : '' }); };
      const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fim(botoes[botoes.length - 1].k); } };
      window.addEventListener('keydown', tecla, true);
      botoes.forEach((b, i) => {
        const bt = el('button', { className: 'icon' + (i === 0 ? ' dlgok' : ''), textContent: b.t });
        bt.addEventListener('click', () => { if (inp && b.k === 'ok' && !inp.value.trim()) { inp.focus(); inp.placeholder = 'Digite um nome para continuar'; return; } fim(b.k); });
        caixa.append(bt);
      });
      btns.parentNode.insertBefore(caixa, btns);
      dlg.hidden = false; (inp || caixa.firstChild).focus();
    });
  }
  $('vdOn').addEventListener('change', async (e) => {
    const box = e.target;
    if (box.checked) {
      box.checked = false;   // só marca depois de confirmar
      if (!(await confirmar('Ligar a venda automática DE VERDADE? Pokémon vendidos ao NPC não podem ser recuperados.', 'Venda automática', 'Ligar'))) return;
      box.checked = true;
    }
    vdCmd({ type: 'ativo', value: box.checked });
  });
  $('vdZerar').addEventListener('click', () => vdCmd({ type: 'zerar' }));

  // sub-abas genéricas (PvE e PvP)
  root.querySelectorAll('nav.subg').forEach((nav) => {
    const g = nav.dataset.g;
    nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      nav.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      root.querySelectorAll('.subp[data-g="' + g + '"]').forEach((s) => { s.hidden = s.dataset.p !== b.dataset.p; });
      listeners.forEach((f) => { try { f(); } catch (e) { /* ignora */ } });
    }));
  });

  let navHs = 'compras';
  function renderHistAba() {
    root.querySelectorAll('#hsnav button').forEach((b) => b.classList.toggle('on', b.dataset.hs === navHs));
    $('hs-compras').hidden = navHs !== 'compras';
    $('hs-logs').hidden = navHs !== 'logs';
    if (navHs === 'compras') { renderHistory(); renderTentativas(); renderPkHist(); renderPkLog(); }
    else renderLog();
  }
  root.querySelectorAll('#hsnav button').forEach((b) => b.addEventListener('click', () => { navHs = b.dataset.hs; renderHistAba(); }));
  function showTab(t) {
    tab = t;
    root.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    ['captura', 'pvp', 'itens', 'registro', 'novidades'].forEach((n) => { $('tab-' + n).hidden = n !== t; });
    if (t === 'itens') renderMercadoSub();
    if (t === 'registro') { renderHistAba(); renderLog(); }
    if (t === 'novidades') renderNovidades();
  }
  // ---------- Shiny Monitor (shinymon.js) ----------
  let sm = null;
  const smCmd = (o) => window.postMessage(Object.assign({ ch: 'ateforp-shiny', from: 'ui' }, o), '*');
  function renderShiny() {
    if (!sm) return;
    const r = sm.resumo;
    $('smOn').checked = !!sm.ligado; $('smHint').textContent = sm.ligado ? 'coletando' : 'parado';
    const caixa = $('smResumo'); caixa.textContent = '';
    const lin = (rot, val, dica) => caixa.append(el('div', { className: 'smlin' }, el('span', { className: 'mut', textContent: rot }), el('b', { textContent: val }), dica ? el('small', { className: 'mut', textContent: ' ' + dica }) : ''));
    lin('Monitorando desde', new Date(r.desde).toLocaleString('pt-BR'));
    lin('Pokémon que apareceram', fmt(r.spawns), '(todos, shiny ou não)');
    lin('Shinies que apareceram', String(r.shinyVistos), r.shinyVistos ? '(' + r.shinyCapturados + ' capturados · ' + r.shinyFugidos + ' fugiram' + (r.shinySemCaptura ? ' · ' + r.shinySemCaptura + ' sem desfecho' : '') + ')' : '(nenhum ainda)');
    lin('Sem shiny há', fmt(r.spawnsDesdeUltimoShiny) + ' Pokémon', r.shinyVistos ? '(desde o último shiny)' : '(desde que o monitor começou)');
    lin('Média', r.umShinyACada ? '1 shiny a cada ~' + fmt(r.umShinyACada) + ' Pokémon' : 'ainda sem dados', r.umShinyACada ? '' : '(precisa de pelo menos 1 shiny)');
    const box = $('smEnc'); box.textContent = '';
    for (const e of sm.encontros.slice().reverse()) {
      box.append(el('div', { className: 'row-poke ' + (e.fim === 'capturado' ? 'ok' : e.fim === 'fugiu' ? 'bad' : '') },
        el('b', { textContent: '✨ ' + e.nome + ' Nv ' + e.level }),
        el('span', { className: 'mut', textContent: ' ' + new Date(e.t).toLocaleString('pt-BR') }),
        el('div', { textContent: (e.fim || 'em andamento') + ' · ' + e.tent.length + ' bola(s)' + (e.tent.length ? ': ' + e.tent.map((t) => 'B' + t.b + ' ' + (t.c * 100).toFixed(1) + '%' + (t.ok ? ' ✔' : ' ✘')).join(', ') : '') + ' · vistos antes: ' + fmt(e.antes) })));
    }
    if (!sm.encontros.length) box.append(el('div', { className: 'mut', textContent: 'Nenhum shiny registrado ainda.' }));
  }
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.ch !== 'ateforp-shiny' || m.from !== 'shiny' || m.type !== 'state') return;
    sm = m.state; renderShiny();
  });
  smCmd({ type: 'hello' });
  $('smOn').addEventListener('change', (e) => smCmd({ type: 'ligar', value: e.target.checked }));
  $('smLimpar').addEventListener('click', async () => { if (await confirmar('Apagar todos os dados do Shiny Monitor?', 'Limpar Shiny Monitor', 'Apagar')) smCmd({ type: 'limpar' }); });
  $('smCopiar').addEventListener('click', async () => {
    const txt = sm ? sm.texto : '';
    if (!txt) { $('smMsg').textContent = 'Ainda não há dados.'; return; }
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      try { const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) { ok = false; }
    }
    $('smMsg').textContent = ok ? 'Relatório copiado (' + Math.round(txt.length / 1024 * 10) / 10 + ' KB). Cole na conversa.' : 'Não consegui copiar. Tente de novo com o painel em foco.';
  });

  // ---------- Novidades / aviso de nova versão ----------
  const RELS = window.__ateforpReleases || [];
  const VERSAO = RELS[0] ? RELS[0].v : '';
  const cmpV = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
  let nova = null, novaErro = '', novaVerif = 0, novaVerificando = false;
  const URL_USERSCRIPT = 'https://raw.githubusercontent.com/aasj94/PokeIdle-Tools/main/userscript/pokeidle-tools-by-ateforp.user.js';
  const ehExtensao = () => { try { return !!(chrome.runtime && chrome.runtime.id && chrome.runtime.sendMessage); } catch (e) { return false; } };
  function renderNovidades() {
    $('novVer').textContent = VERSAO ? 'versão instalada: ' + VERSAO : '';
    const av = $('novAviso');
    const quando = novaVerif ? ' Última verificação: ' + new Date(novaVerif).toLocaleTimeString('pt-BR') + '.' : '';
    if (!ehExtensao()) {
      av.textContent = 'Você está usando o userscript (versão ' + VERSAO + '). A página do jogo não deixa o script consultar o GitHub, então ele não sabe sozinho se há versão nova. Para atualizar com 1 clique: toque em "Atualizar userscript"; o Tampermonkey abre a tela de instalação, e você confirma em "Atualizar". (Também dá para usar "Verificar atualizações" no próprio Tampermonkey.)';
      const dl2 = $('novBaixar'); if (dl2) { dl2.hidden = false; dl2.href = URL_USERSCRIPT; dl2.textContent = '⬇ Atualizar userscript'; }
      const bt2 = $('novChecar'); if (bt2) bt2.hidden = true;
    } else if (novaVerificando) av.textContent = 'Verificando…';
    else if (nova) av.textContent = 'Nova versão disponível: ' + nova.version + ' (a sua é a ' + VERSAO + '). A extensão não se atualiza sozinha: clique em "Baixar atualização", extraia o ZIP por cima da pasta da extensão e recarregue em chrome://extensions. No userscript, use "Atualizar script agora" no Tampermonkey/Greasy Fork.' + quando;
    else av.textContent = novaErro ? 'Não consegui verificar agora (' + novaErro + ').' + quando : 'Você está na versão mais recente (' + VERSAO + ').' + quando;
    const dl = ehExtensao() ? $('novBaixar') : null; if (dl) { dl.textContent = '⬇ Baixar atualização'; dl.hidden = !nova; if (nova) dl.href = nova.download || 'https://github.com/aasj94/PokeIdle-Tools/raw/main/download/pokeidle-tools-by-ateforp.zip'; }
    const bt = ehExtensao() ? $('novChecar') : null; if (bt) { bt.hidden = false; bt.disabled = novaVerificando; }
    const box = $('novLista'); box.textContent = '';
    RELS.forEach((r, i) => {
      const ul = el('ul', {}); for (const t of r.itens) ul.append(el('li', { textContent: t }));
      box.append(el('div', { className: 'card' }, el('h2', {}, 'v' + r.v + (i === 0 ? ' — instalada' : '')), ul));
    });
  }
  function marcarNova() {
    const b = $('novBtn'); if (b) b.textContent = nova ? 'Novidades 🔴' : 'Novidades';
    if (tab === 'novidades') renderNovidades();
  }
  function checarAtualizacao() {
    let canal = null;
    try { canal = chrome.runtime && chrome.runtime.id && chrome.runtime.sendMessage; } catch (e) { canal = null; }
    if (!canal || !VERSAO) { renderNovidades(); return; }
    novaVerificando = true; renderNovidades();
    const fim = () => { novaVerificando = false; novaVerif = Date.now(); renderNovidades(); };
    const limite = setTimeout(() => { if (novaVerificando) { novaErro = 'sem resposta'; fim(); } }, 12000);
    try {
      chrome.runtime.sendMessage({ type: 'ateforp-check-update' }, (r) => {
        clearTimeout(limite);
        if (chrome.runtime.lastError || !r || !r.ok) { novaErro = (r && r.erro) || (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'sem resposta'; fim(); return; }
        novaErro = ''; nova = cmpV(r.version, VERSAO) > 0 ? r : null; marcarNova(); fim();
      });
    } catch (e) { clearTimeout(limite); novaErro = 'extensão recarregada: atualize a página'; fim(); }
  }
  $('novChecar').addEventListener('click', checarAtualizacao);
  setTimeout(checarAtualizacao, 4000); setInterval(checarAtualizacao, 3 * 3600 * 1000);
  function showSub(s) { if (s === 'compras' || s === 'pokemon') navTop = s; sub = calcSub(); renderMercadoSub(); }
  root.querySelectorAll('#pknav button').forEach((b) => b.addEventListener('click', () => { navPk = b.dataset.pk; renderMercadoSub(); }));
  root.querySelectorAll('#autonav button').forEach((b) => b.addEventListener('click', () => { navAu = b.dataset.au; renderMercadoSub(); }));
  root.querySelectorAll('#subtabs button').forEach((b) => b.addEventListener('click', () => showSub(b.dataset.sub)));
  root.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('enabled').addEventListener('change', (e) => { cfg.enabled = e.target.checked; save(); renderMaster(); renderStatus(); });
  $('intervalS').addEventListener('change', (e) => {
    const v = parseFloat(String(e.target.value).replace(',', '.'));
    cfg.intervalMs = Math.max(4000, Math.round((Number.isFinite(v) ? v : 5) * 1000));
    save(); renderMaster();
  });
  $('resetAll').addEventListener('click', () => cmd({ type: 'resetAll' }));
  $('search').addEventListener('input', renderPicker);
  $('scan').addEventListener('click', () => cmd({ type: 'scan' }));
  $('addManual').addEventListener('click', () => {
    const id = parseInt($('manualId').value, 10);
    if (id > 0) { addRule(id); $('manualId').value = ''; }
  });
  let hWait = 0;                       // quando o usuário pediu; some quando chega resposta do jogo
  const hPedir = (o) => { hWait = Date.now(); cmd(o); renderHistory(); };
  $('hRefresh').addEventListener('click', () => hPedir({ type: 'history', pagina: 0, todas: true }));
  $('hMore').addEventListener('click', () => {
    const h = (estado && estado.history) || { pages: {} };
    hPedir({ type: 'history', pagina: Object.keys(h.pages || {}).length });
  });
  setInterval(() => { if (hWait) renderHistory(); }, 1000);
  $('clearCompras').addEventListener('click', () => cmd({ type: 'clearCompras' }));

  chrome.storage.local.get(['cfg', 'estado'], (d) => {
    if (d.cfg) cfg = Object.assign(cfg, d.cfg);
    estado = d.estado || null;
    renderMaster(); renderRules(); renderPicker(); renderStatus(); renderHistory(); renderLog();
  });

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.cfg && !saveTimer && ch.cfg.newValue && JSON.stringify(ch.cfg.newValue) !== JSON.stringify(cfg)) {
      cfg = Object.assign({}, cfg, ch.cfg.newValue);
      renderMaster(); renderStatus();
      const focused = root.activeElement && root.activeElement.closest && root.activeElement.closest('#rules');
      if (!focused) renderRules();
    }
    if (ch.estado) {
      estado = ch.estado.newValue;
      renderStatus();
      refreshRules();
      if (tab === 'itens' && sub === 'compras') renderPicker();
      if (tab === 'registro') { renderHistAba(); renderLog(); }
    }
  });

  setInterval(renderStatus, 2000);
  showTab('captura');
  return {
    showSub,
    showTab,
    captura: () => !!(cs && cs.ativo),
    conectado: () => !!(cs && cs.conectado),
    setCaptura: (v) => { catchCmd({ type: 'captura', value: !!v }); if (cs) { cs.ativo = !!v; renderCatch(); } },
    pvp: () => !!(pvp && pvp.ativo),
    setPvp: (v) => pvpCmd({ type: 'ativo', value: !!v }),
    // funcionalidades ativas que NÃO são PvP, Auto Captura nem Shiny Hunt (a chave inglesa fica vermelha quando há alguma)
    outrasAtivas: () => {
      const l = [];
      if (cfg.enabled) l.push('compra de itens');
      if (cs && cs.estoque && cs.estoque.ativo) l.push('reposição de itens');
      if (rp && rp.ativo) l.push('compra de Pokémon');
      if (rp && rp.imed && rp.imed.ativo) l.push('compra imediata');
      if (rp && rp.ren && rp.ren.ativo) l.push('renovação de anúncios');
      if (vd && vd.ativo) l.push('venda de Pokémon');
      return l;
    },
    onChange: (f) => listeners.push(f)
  };
}
