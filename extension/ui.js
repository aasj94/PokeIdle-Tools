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
    // os zeros à esquerda ficam enquanto você edita (apagar o "75" de 75.000.000 deixa 000.000, e digitar "80" volta a 80.000.000);
    // eles só são limpos ao sair do campo
    const dig = v.replace(/\D/g, '');
    const novo = dig.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (novo === v) return;
    input.value = novo;
    let n = 0, p = 0;
    while (p < novo.length && n < digitosAntes) { if (/\d/.test(novo[p])) n++; p++; }
    try { input.setSelectionRange(p, p); } catch (e) { /* ignora */ }
  });
  input.addEventListener('blur', () => { const v = input.value; if (!/[a-z,]/i.test(v) && /^[\d.]+$/.test(v)) { const d = v.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); const n = d.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); if (n !== v) { input.value = n; input.dispatchEvent(new Event('change', { bubbles: true })); } } });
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
  // ícones das categorias do Mercado (imagens enviadas pelo usuário): Mega Pedra (Mega Evolução) e a roda do Arceus (Lendários)
  const IMG_TIPO = { mega: 'data:image/png;base64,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', lend: 'data:image/png;base64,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' };
  const iconeTipo = (tipo) => { const im = document.createElement('img'); im.className = 'ti ' + tipo; im.src = IMG_TIPO[tipo]; im.alt = ''; im.setAttribute('aria-hidden', 'true'); return im; };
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
        numField('Coins: sorteios simult. (0 = nunca passa da quantidade)', r.simult || 0, (v) => { const c = cur(r.id); if (c) { c.simult = Math.max(0, v); c.v = 2; } }, { raw: true })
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
        numField('Gemas: sorteios simult. (0 = nunca passa da quantidade)', r.simultOrb || 0, (v) => { const c = cur(r.id); if (c) { c.simultOrb = Math.max(0, v); c.v = 2; } }, { raw: true })));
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
  const infoPoke = (a) => 'Nv ' + a.level + (a.shiny ? ' ✨' : '') + ' · P' + a.p + ' · IV ' + a.iv + ' · Q ' + fmt(a.q) + ' · N ' + fmt(a.n) + (a.pesoTxt ? ' · ' + a.pesoTxt : '');
  const IVK = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const ROT_IV = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SP.ATK', spDef: 'SP.DEF', speed: 'SPD' };
  // faixas (mín – máx) como no filtro do mercado do jogo: cada linha = "rótulo ≥ [mín]  ≤ [máx]"
  const FAIXAS = [['p', 'pMax', 'Potência', '1–5'], ['iv', 'ivMax', 'IV total', '0–192'], ['q', 'qMax', 'Qualidade', '1700'], ['n', 'nMax', 'Nota', '3500'], ['nivMin', 'nivMax', 'Nível', 'mín.'], ['bstMin', 'bstMax', 'BST', '600']];
  // grupos de filtros recolhíveis: o título mostra quantos filtros do grupo estão em uso; abre sozinho se já houver algum
  const contaGrupo = (root) => { let n = 0; for (const i of root.querySelectorAll('input,select')) { if (i.type === 'checkbox') { if (i.checked) n++; } else if (i.tagName === 'SELECT') { if (i.selectedIndex > 0) n++; } else if (String(i.value).trim() !== '') n++; } return n; };
  const grupo = (titulo, ...filhos) => {
    const num = el('span', { className: 'fgn' }); const corpo = el('div', { className: 'fgb' }, ...filhos);
    const d = el('details', { className: 'fg' }, el('summary', {}, el('span', { textContent: titulo }), num), corpo);
    const atualiza = () => { const n = contaGrupo(corpo); num.textContent = n ? n + (n === 1 ? ' ativo' : ' ativos') : ''; return n; };
    d.addEventListener('input', atualiza); d.addEventListener('change', atualiza); d.atualiza = atualiza;
    d.abreSeAtivo = () => { if (atualiza()) d.open = true; };
    return d;
  };
  const fgAberto = new Map(); // lembra se a pessoa abriu/fechou o grupo (a tela da regra é refeita quando a configuração muda)
  const grupoK = (chave, titulo, ...filhos) => { const d = grupo(titulo, ...filhos); if (fgAberto.has(chave)) { d.open = fgAberto.get(chave); d.atualiza(); } else d.abreSeAtivo(); d.addEventListener('toggle', () => fgAberto.set(chave, d.open)); return d; };
  // agrupa os campos estáticos do painel (Consulta / Compra Imediata) que o montaCampos preenche
  const agrupaPainel = (pre) => {
    const ant = (e) => (e.previousElementSibling && e.previousElementSibling.classList.contains('mut') ? e.previousElementSibling : null);
    const faz = (titulo, ids, grade) => {
      const els = ids.map((i) => $(pre + i)); const dica = els.map(ant).filter(Boolean);
      const pai = els[0].parentNode, marca = document.createComment(''); pai.insertBefore(marca, dica[0] || els[0]); const g = grupo(titulo, ...dica, ...els); pai.insertBefore(g, marca); marca.remove();
      if (grade) els.forEach((e) => e.classList.add('fg2'));
      els.forEach((e) => { if (e.dataset && e.dataset.um) e.classList.add('um'); });
      return g;
    };
    const gs = [faz('Faixas (potência, IV total, qualidade, nota, nível, BST, preço mín.)', ['Est']), faz('IV individual (0 a 31)', ['Iv']), faz('Valor do stat na Calculadora (ex.: 285)', ['PesoV']), faz('Peso do stat na nota (%)', ['PesoG']), faz('Fase, nota potencial e evoluções', ['PesoO'], true)];
    for (const g of gs) g.abreSeAtivo();
    return gs;
  };
  let csAvisoTxt = '', csAvisoEm = 0; const csAviso = (t) => { csAvisoTxt = t; csAvisoEm = Date.now(); $('csMsg').textContent = t; };
  const PESO_FASES = [['atual', 'na espécie atual'], ['final', 'na última fase'], ['qualquer', 'em qualquer fase (daqui pra frente)']];
  const PESO_SHINY = [['', 'como no anúncio'], ['com', 'calcular COM shiny'], ['sem', 'calcular SEM shiny']];
  const PESO_TXT_MEGA = 'ignorar Mega (não calcula nem conta a Mega como evolução)';
  // lê as faixas dos campos da Consulta (cs) ou da Compra Imediata (im)
  function leFaixas(pre) {
    const v = (id) => { const e = $(id); const x = e ? e.value.trim() : ''; return x === '' ? null : Number(x); };
    const o = { pMax: v(pre + '_pMax'), ivMax: v(pre + '_ivMax'), qMax: v(pre + '_qMax'), nMax: v(pre + '_nMax'), bstMin: v(pre + '_bstMin'), bstMax: v(pre + '_bstMax'), ivsMax: {} };
    const pm = $(pre + '_precoMin'); o.precoMin = pm ? (parseNum(pm.value) || 0) : 0;
    for (const k of IVK) o.ivsMax[k] = v(pre + 'ivx_' + k);
    o.pesoMin = {}; o.pesoMax = {}; o.pesoValMin = {}; o.pesoValMax = {};
    for (const k of IVK) { o.pesoMin[k] = v(pre + 'pm_' + k); o.pesoMax[k] = v(pre + 'px_' + k); o.pesoValMin[k] = v(pre + 'vm_' + k); o.pesoValMax[k] = v(pre + 'vx_' + k); }
    o.pesoLider = $(pre + 'PLider') ? $(pre + 'PLider').value : ''; o.pesoFase = $(pre + 'PFase') ? $(pre + 'PFase').value : 'atual'; o.pesoShiny = $(pre + 'PShiny') ? $(pre + 'PShiny').value : ''; o.pesoNotaMin = v(pre + 'nPotMin'); o.pesoNotaMax = v(pre + 'nPotMax'); o.pesoEtMin = $(pre + 'PEtMin') && $(pre + 'PEtMin').value.trim() !== '' ? Number($(pre + 'PEtMin').value) : null; o.pesoEtMax = $(pre + 'PEtMax') && $(pre + 'PEtMax').value.trim() !== '' ? Number($(pre + 'PEtMax').value) : null; o.pesoSemMega = !!($(pre + 'PMega') && $(pre + 'PMega').checked);
    return o;
  }
  // faixas + preço mínimo na moeda escolhida (para criar regra: vira precoMin ou precoMinOrb)
  function leFaixasMoeda(pre) {
    const f = leFaixas(pre), orb = $(pre === 'cs' ? 'csMoeda' : 'imMoeda').value === 'orb', pm = f.precoMin;
    delete f.precoMin; f.precoMin = orb ? 0 : pm; f.precoMinOrb = orb ? pm : 0; return f;
  }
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
    for (const k of Object.keys(rotIv)) { if (r.ivs[k] != null) crit.push('IV ' + rotIv[k] + ' ≥ ' + r.ivs[k]); if (r.ivsMax && r.ivsMax[k] != null) crit.push('IV ' + rotIv[k] + ' ≤ ' + r.ivsMax[k]); }
    for (const [k, t] of [['pMax', 'Potência ≤ '], ['ivMax', 'IV total ≤ '], ['qMax', 'Qualidade ≤ '], ['nMax', 'Nota ≤ ']]) if (r[k] != null) crit.push(t + r[k]);
    if (r.bstMin != null || r.bstMax != null) crit.push('BST ' + (r.bstMin != null && r.bstMax != null ? 'entre ' + r.bstMin + ' e ' + r.bstMax : r.bstMin != null ? '≥ ' + r.bstMin : '≤ ' + r.bstMax));
    if (r.precoMin > 0 || r.precoMinOrb > 0) crit.push('preço mínimo ' + [r.precoMin > 0 ? short(r.precoMin) + ' coins' : '', r.precoMinOrb > 0 ? short(r.precoMinOrb) + ' gemas' : ''].filter(Boolean).join(' / '));
    if (r.zmove) crit.push('possui Z-Move'); if (r.tmAoe) crit.push('possui TM AoE');
    if (r.pesoMin && r.pesoMax) {
      for (const k of IVK) { const a = (r.pesoValMin || {})[k], b = (r.pesoValMax || {})[k]; if (a != null || b != null) crit.push('valor do ' + ROT_IV[k] + ' (Calculadora) ' + (a != null && b != null ? 'entre ' + a + ' e ' + b : a != null ? '≥ ' + a : '≤ ' + b)); }
      for (const k of IVK) { const a = r.pesoMin[k], b = r.pesoMax[k]; if (a != null || b != null) crit.push('peso ' + ROT_IV[k] + ' ' + (a != null && b != null ? 'entre ' + a + '% e ' + b + '%' : a != null ? '≥ ' + a + '%' : '≤ ' + b + '%')); }
      if (r.pesoLider) crit.push('stat líder ' + ROT_IV[r.pesoLider]);
      if (r.pesoLider || IVK.some((k) => r.pesoMin[k] != null || r.pesoMax[k] != null)) crit.push('peso calculado ' + (r.pesoFase === 'final' ? 'na última fase' : r.pesoFase === 'qualquer' ? 'em qualquer fase' : 'na própria espécie') + (r.pesoSemMega ? ' (sem Mega)' : '') + (r.pesoShiny === 'com' ? ' (com shiny)' : r.pesoShiny === 'sem' ? ' (sem shiny)' : ''));
      if (r.pesoNotaMin != null || r.pesoNotaMax != null) crit.push('nota na fase calculada (' + (r.pesoFase === 'final' ? 'última fase' : r.pesoFase === 'qualquer' ? 'qualquer fase' : 'espécie atual') + ') ' + (r.pesoNotaMin != null ? '≥' + r.pesoNotaMin : '') + (r.pesoNotaMax != null ? ' ≤' + r.pesoNotaMax : ''));
      if (r.pesoEtMin != null || r.pesoEtMax != null) crit.push('evoluções restantes ' + (r.pesoEtMin != null ? '≥' + r.pesoEtMin : '') + (r.pesoEtMax != null ? ' ≤' + r.pesoEtMax : '') + (r.pesoSemMega ? ' (sem contar Mega)' : ' (Mega conta)'));
    }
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
    const zmv = el('input', { type: 'checkbox', checked: !!r.zmove }); zmv.addEventListener('change', () => { r.zmove = zmv.checked; rpEnviarCfg(); });
    const aoe = el('input', { type: 'checkbox', checked: !!r.tmAoe }); aoe.addEventListener('change', () => { r.tmAoe = aoe.checked; rpEnviarCfg(); });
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
    r.ivs = r.ivs || {}; r.ivsMax = r.ivsMax || {};
    const est = el('div', { className: 'est4 um' });
    for (const [kmn, kmx, rot, ph] of FAIXAS) { for (const x of campoNum(r, kmn, rot + ' ≥', ph)) est.append(x); const mx = campoNum(r, kmx, '≤', ph === 'mín.' ? 'máx.' : ph); for (const x of mx) est.append(x); }
    const estLv = el('div', { className: 'est4 um' });
    const precoMinG = el('input', { type: 'text', placeholder: '—', value: r.precoMin ? short(r.precoMin) : '' });
    precoMinG.addEventListener('change', () => { r.precoMin = parseNum(precoMinG.value) || 0; precoMinG.value = r.precoMin ? short(r.precoMin) : ''; rpEnviarCfg(); });
    const precoMinO = el('input', { type: 'text', placeholder: '—', value: r.precoMinOrb ? short(r.precoMinOrb) : '' });
    precoMinO.addEventListener('change', () => { r.precoMinOrb = parseNum(precoMinO.value) || 0; precoMinO.value = r.precoMinOrb ? short(r.precoMinOrb) : ''; rpEnviarCfg(); });
    estLv.append(el('span', { textContent: 'Preço ≥ coins' }), precoMinG, el('span', { textContent: 'gemas' }), precoMinO);
    r.pesoMin = r.pesoMin || {}; r.pesoMax = r.pesoMax || {}; r.pesoValMin = r.pesoValMin || {}; r.pesoValMax = r.pesoValMax || {};
    const estVal = el('div', { className: 'est4' });
    for (const k of IVK) { const mkv = (obj, ph) => { const inp = el('input', { type: 'number', step: '1', min: '0', placeholder: ph, value: obj[k] == null ? '' : String(obj[k]) }); inp.addEventListener('input', () => { obj[k] = inp.value.trim() === '' ? null : Math.max(0, Number(inp.value)); rpEnviarCfg(); }); return inp; }; estVal.append(el('span', { textContent: ROT_IV[k] + ' ≥' }), mkv(r.pesoValMin, 'mín'), el('span', { textContent: '≤' }), mkv(r.pesoValMax, 'máx')); }
    const estPeso = el('div', { className: 'est4' });
    for (const k of IVK) {
      const mkp = (obj, ph) => { const inp = el('input', { type: 'number', step: '0.1', min: '0', max: '100', placeholder: ph, value: obj[k] == null ? '' : String(obj[k]) }); inp.addEventListener('input', () => { obj[k] = inp.value.trim() === '' ? null : Math.max(0, Math.min(100, Number(inp.value))); rpEnviarCfg(); }); return inp; };
      estPeso.append(el('span', { textContent: ROT_IV[k] + ' ≥' }), mkp(r.pesoMin, 'mín %'), el('span', { textContent: '≤' }), mkp(r.pesoMax, 'máx %'));
    }
    const pLider = el('select', {}, el('option', { value: '', textContent: 'qualquer stat' }), ...IVK.map((k) => el('option', { value: k, textContent: ROT_IV[k] })));
    pLider.value = r.pesoLider || ''; pLider.addEventListener('change', () => { r.pesoLider = pLider.value; rpEnviarCfg(); });
    const pFase = el('select', {}, ...PESO_FASES.map(([v, t]) => el('option', { value: v, textContent: t }))); pFase.value = r.pesoFase || 'atual'; pFase.addEventListener('change', () => { r.pesoFase = pFase.value; rpEnviarCfg(); });
    const mkNp = (campo, ph) => { const i = el('input', { type: 'number', step: '0.01', min: '0', max: '10000', placeholder: ph, value: r[campo] == null ? '' : String(r[campo]) }); i.addEventListener('input', () => { r[campo] = i.value.trim() === '' ? null : Math.max(0, Math.min(10000, Number(i.value))); rpEnviarCfg(); }); return i; };
    const mkEt = (campo, ph) => { const i = el('input', { type: 'number', step: '1', min: '0', max: '9', placeholder: ph, value: r[campo] == null ? '' : String(r[campo]) }); i.addEventListener('input', () => { r[campo] = i.value.trim() === '' ? null : Math.max(0, Math.floor(Number(i.value))); rpEnviarCfg(); }); return i; };
    const pMega = el('input', { type: 'checkbox', checked: !!r.pesoSemMega }); pMega.addEventListener('change', () => { r.pesoSemMega = pMega.checked; rpEnviarCfg(); });
    const estIv = el('div', { className: 'est4' });
    for (const k of IVK) {
      const mk = (obj, campo, ph) => { const inp = el('input', { type: 'number', step: '1', min: '0', max: '31', placeholder: ph, value: obj[k] == null ? '' : String(obj[k]) }); inp.addEventListener('input', () => { obj[k] = inp.value.trim() === '' ? null : Math.max(0, Math.min(31, Number(inp.value))); rpEnviarCfg(); }); return inp; };
      estIv.append(el('span', { textContent: ROT_IV[k] + ' ≥' }), mk(r.ivs, 'mín', 'mín'), el('span', { textContent: '≤' }), mk(r.ivsMax, 'máx', 'máx'));
    }
    const rem = el('button', { className: 'link', textContent: 'remover', onclick: () => { rpRegras.splice(i, 1); rpSig = ''; renderPoke(true); rpEnviarCfg(); } });
    const valida = ((r.usaGold !== false && r.precoMax > 0) || (r.usaOrb && r.precoMaxOrb > 0)) && (IVK.some((k) => r.ivs[k] != null || r.ivsMax[k] != null) || ['p', 'iv', 'q', 'n', 'pMax', 'ivMax', 'qMax', 'nMax', 'bstMin', 'bstMax', 'nivMin', 'nivMax'].some((k) => r[k] != null) || r.pesoLider || r.pesoNotaMin != null || r.pesoNotaMax != null || r.pesoEtMin != null || r.pesoEtMax != null || IVK.some((k) => (r.pesoMin && r.pesoMin[k] != null) || (r.pesoMax && r.pesoMax[k] != null)) || r.precoMin > 0 || r.precoMinOrb > 0 || r.especie || r.shiny || r.mega || r.lendario);
    const rs0 = resumoDe(r); const resumoEl = el('div', { className: 'resumo' + (rs0.ok ? '' : ' bad'), textContent: rs0.txt });
    const compEl = el('div', { className: 'mut' });
    const zerarBtn = el('button', { className: 'icon', textContent: '↺ Zerar contagem', onclick: () => { r.comprados = 0; rpSig = ''; rpEnviarCfg(); refaz(); } });
    const textoComp = () => { const feito = (r.comprados || 0) >= (r.qtd || 1); compEl.textContent = 'Comprados: ' + (r.comprados || 0) + '/' + (r.qtd || 1) + (feito ? ' — quantidade atingida, não compra mais. ' : ' '); compEl.append(zerarBtn); compEl.classList.toggle('bad', feito); };
    compEl.className = 'mut compn'; compEl.refresh = textoComp; textoComp();
    const fld = (rot, ...x) => el('div', { className: 'fld' }, el('label', {}, rot), ...x);
    const titulo = () => (r.nome || r.especie || 'Regra sem nome') + (r.especie && r.nome && r.nome !== r.especie ? ' · ' + r.especie : '');
    const tituloEl = el('b', { className: 'rtit', textContent: titulo() });
    const mut = (t) => el('div', { className: 'mut', textContent: t });
    const faseGrid = el('div', { className: 'fg2' },
      fld('Calcular o peso', pFase), fld('Stat líder', pLider),
      el('label', { className: 'chk', style: 'grid-column: 1 / -1' }, pMega, ' ' + PESO_TXT_MEGA),
      el('div', { className: 'est4 um', style: 'grid-column: 1 / -1' }, el('span', { textContent: 'Nota ≥' }), mkNp('pesoNotaMin', 'mín'), el('span', { textContent: '≤' }), mkNp('pesoNotaMax', 'máx'), el('span', { textContent: 'Evoluções ≥' }), mkEt('pesoEtMin', 'mín'), el('span', { textContent: '≤' }), mkEt('pesoEtMax', 'máx')),
      el('div', { className: 'mut', style: 'grid-column: 1 / -1', textContent: 'Nota: 4.1 ou 4100; na última fase é a "nota potencial" da Calculadora. Evol. = evoluções restantes (a Mega conta, salvo "ignorar Mega"). "Calcular o peso" só escolhe a fase em que o peso e a nota são medidos: para listar só quem já está na última fase, ponha Evoluções máx = 0.' }));
    const gk = (t, ...x) => grupoK(r.id + '|' + t, t, ...x);
    const corpo = el('div', { className: 'rcorpo' },
      fld('Nome da regra (opcional)', nome),
      fld('Pokémon (vazio = qualquer espécie)', esp),
      el('div', { className: 'fg2' }, fld('Comprar quando bater', modo), fld('Outland', outl)),
      el('div', { className: 'fld' }, el('label', {}, shiny, ' ✨ só shiny'), el('label', {}, mega, ' ', iconeTipo('mega'), ' só mega evolução'), el('label', {}, lend, ' ', iconeTipo('lend'), ' só lendários'), el('label', {}, zmv, ' ', el('b', { className: 'bdgz', textContent: 'TM' }), ' possui Z-Move'), el('label', {}, aoe, ' ', el('b', { className: 'bdga', textContent: 'AoE' }), ' possui TM AoE')),
      mut('Moeda de compra (marque uma ou as duas; cada uma com o seu preço máximo):'),
      el('div', { className: 'fg2' }, el('div', { className: 'fld' }, el('label', {}, usaG, ' Coins · preço máx.'), preco), el('div', { className: 'fld' }, el('label', {}, usaO, ' Gemas · preço máx.'), precoO)),
      fld('Quantidade máxima a comprar', qtd),
      gk('Faixas (potência, IV total, qualidade, nota, nível, BST, preço mín.)', est, estLv),
      gk('IV individual (0 a 31)', estIv),
      gk('Valor do stat na Calculadora (ex.: 285)', mut('O número ao lado da barra na Calculadora (ex.: 285); não é IV nem %.'), estVal),
      gk('Peso do stat na nota (%)', mut('0 a 100, cálculo da Calculadora do jogo. O servidor não filtra isso: combine com Nota/IV/Potência.'), estPeso),
      gk('Fase, nota potencial e evoluções', faseGrid),
      el('div', { className: 'btns' }, rem));
    const colapsada = () => (rpCol[r.id] === undefined ? valida : !!rpCol[r.id]);
    const seta = el('button', { className: 'icon rseta', title: 'Abrir/fechar os detalhes da regra' });
    const aplicaCol = () => { const c = colapsada(); corpo.hidden = c; seta.textContent = c ? '▸ editar' : '▾ fechar'; };
    seta.addEventListener('click', () => { rpCol[r.id] = !colapsada(); try { localStorage.setItem('ateforp-rp-col', JSON.stringify(rpCol)); } catch (e) { /* ignora */ } aplicaCol(); });
    aplicaCol();
    const ver = el('button', { className: 'icon', textContent: '🔍 Consultar Pokémon disponíveis', title: 'Faz uma consulta (sem comprar nada) com os filtros desta regra e mostra os anúncios que ela compraria', onclick: () => {
      const iv = {}; for (const k of IVK) iv[k] = r.ivs[k] == null ? null : r.ivs[k];
      navTop = 'pokemon'; navPk = 'auto'; navAu = 'cons'; renderMercadoSub();
      const set = (id, v) => { const x = $(id); if (x) x.value = v == null ? '' : String(v); };
      const mo = r.usaGold !== false && r.precoMax > 0 ? 'gold' : (r.usaOrb && r.precoMaxOrb > 0 ? 'orb' : 'gold'), pmx = mo === 'orb' ? r.precoMaxOrb : r.precoMax, pmn = mo === 'orb' ? r.precoMinOrb : r.precoMin;
      set('csMoeda', mo); set('csEsp', r.especie || ''); set('csPreco', pmx ? short(pmx) : ''); set('csOutl', r.outland || 'omitir'); set('csLim', 50);
      if ($('csShiny')) $('csShiny').checked = !!r.shiny; if ($('csMega')) $('csMega').checked = !!r.mega; if ($('csLend')) $('csLend').checked = !!r.lendario; if ($('csZ')) $('csZ').checked = !!r.zmove; if ($('csAoe')) $('csAoe').checked = !!r.tmAoe;
      for (const k of ['p', 'iv', 'q', 'n']) set('cs_' + k, r[k]); set('cs_nivMin', r.nivMin); set('cs_nivMax', r.nivMax);
      for (const k of Object.keys(iv)) set('csiv_' + k, iv[k]);
      for (const k of ['pMax', 'ivMax', 'qMax', 'nMax', 'bstMin', 'bstMax']) set('cs_' + k, r[k]);
      for (const k of IVK) set('csivx_' + k, r.ivsMax[k]);
      for (const k of IVK) { set('cspm_' + k, (r.pesoMin || {})[k]); set('cspx_' + k, (r.pesoMax || {})[k]); set('csvm_' + k, (r.pesoValMin || {})[k]); set('csvx_' + k, (r.pesoValMax || {})[k]); }
      if ($('csPLider')) $('csPLider').value = r.pesoLider || ''; if ($('csnPotMin')) $('csnPotMin').value = r.pesoNotaMin == null ? '' : r.pesoNotaMin; if ($('csnPotMax')) $('csnPotMax').value = r.pesoNotaMax == null ? '' : r.pesoNotaMax; if ($('csPFase')) $('csPFase').value = r.pesoFase || 'atual'; if ($('csPShiny')) $('csPShiny').value = r.pesoShiny || ''; if ($('csPEtMin')) $('csPEtMin').value = r.pesoEtMin == null ? '' : r.pesoEtMin; if ($('csPEtMax')) $('csPEtMax').value = r.pesoEtMax == null ? '' : r.pesoEtMax; if ($('csPMega')) $('csPMega').checked = !!r.pesoSemMega;
      set('cs_precoMin', pmn ? short(pmn) : '');
      csSig = '';
      rpCmd({ type: 'consultar', filtros: { ordem: 'baratos', limite: 50, paginas: 400, lote: 5, especie: r.especie || '', moeda: mo, precoMax: pmx || 0, shiny: !!r.shiny, mega: !!r.mega, lendario: !!r.lendario, zmove: !!r.zmove, tmAoe: !!r.tmAoe, outland: r.outland || 'omitir', modo: r.modo === 'ou' ? 'ou' : 'e', nivMin: r.nivMin, nivMax: r.nivMax, p: r.p, iv: r.iv, q: r.q, n: r.n, ivs: iv, pMax: r.pMax, ivMax: r.ivMax, qMax: r.qMax, nMax: r.nMax, bstMin: r.bstMin, bstMax: r.bstMax, ivsMax: r.ivsMax, pesoMin: r.pesoMin, pesoMax: r.pesoMax, pesoLider: r.pesoLider, pesoValMin: r.pesoValMin, pesoValMax: r.pesoValMax, pesoNotaMin: r.pesoNotaMin, pesoNotaMax: r.pesoNotaMax, pesoFase: r.pesoFase, pesoShiny: r.pesoShiny, pesoEtMin: r.pesoEtMin, pesoEtMax: r.pesoEtMax, pesoSemMega: r.pesoSemMega, precoMin: pmn || 0 } });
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
        el('div', { textContent: fmt(a.preco) + (a.moeda === 'orb' ? ' gemas' : ' coins') + ' · ' + (a.vendedor || '?') + ' · libera em ' + (falta > 0 ? mmss(falta) : 'agora') }), btn));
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
      on.addEventListener('change', set); for (const x of [a, b, iv]) x.addEventListener('change', () => { if (r) set(); }); // só ao terminar de editar: um valor pela metade nunca é gravado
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
    $('csVer').textContent = ((window.__ateforpReleases || [])[0] ? 'v' + window.__ateforpReleases[0].v : '');
    for (const pre of ['cs', 'im']) {
      for (const [kmn, kmx, rot, ph] of FAIXAS) {
        $(pre + 'Est').append(el('span', { textContent: rot + ' ≥' }), el('input', { type: 'number', step: '1', min: '0', placeholder: ph, id: pre + '_' + kmn }), el('span', { textContent: '≤' }), el('input', { type: 'number', step: '1', min: '0', placeholder: ph === 'mín.' ? 'máx.' : ph, id: pre + '_' + kmx }));
      }
      $(pre + 'Est').append(el('span', { textContent: 'Preço ≥' }), el('input', { type: 'text', placeholder: '—', id: pre + '_precoMin' }), el('span', {}), el('span', {}));
      $(pre + 'PesoV').append(...IVK.flatMap((k) => [el('span', { textContent: ROT_IV[k] + ' ≥' }), el('input', { type: 'number', step: '1', min: '0', placeholder: 'mín', id: pre + 'vm_' + k }), el('span', { textContent: '≤' }), el('input', { type: 'number', step: '1', min: '0', placeholder: 'máx', id: pre + 'vx_' + k })]));
      for (const k of IVK) {
        $(pre + 'PesoG').append(el('span', { textContent: ROT_IV[k] + ' ≥' }), el('input', { type: 'number', step: '0.1', min: '0', max: '100', placeholder: 'mín %', id: pre + 'pm_' + k }), el('span', { textContent: '≤' }), el('input', { type: 'number', step: '0.1', min: '0', max: '100', placeholder: 'máx %', id: pre + 'px_' + k }));
      }
      { const f = (rot, ctl) => el('div', { className: 'fld' }, el('label', {}, rot), ctl);
        const sel = el('select', { id: pre + 'PLider' }, el('option', { value: '', textContent: 'qualquer' }), ...IVK.map((k) => el('option', { value: k, textContent: ROT_IV[k] })));
        const num = (id, ph, mx, st) => el('input', { type: 'number', step: st, min: '0', max: mx, placeholder: ph, id: pre + id });
        const linha2 = el('div', { className: 'est4 um', style: 'grid-column: 1 / -1' }, el('span', { textContent: 'Nota ≥' }), num('nPotMin', 'mín', '10000', '0.01'), el('span', { textContent: '≤' }), num('nPotMax', 'máx', '10000', '0.01'), el('span', { textContent: 'Evoluções ≥' }), num('PEtMin', 'mín', '9', '1'), el('span', { textContent: '≤' }), num('PEtMax', 'máx', '9', '1'));
        $(pre + 'PesoO').append(
          f('Calcular o peso', el('select', { id: pre + 'PFase' }, ...PESO_FASES.map(([v, t]) => el('option', { value: v, textContent: t })))),
          f('Stat líder', sel),
          el('label', { className: 'chk', style: 'grid-column: 1 / -1' }, el('input', { type: 'checkbox', id: pre + 'PMega' }), ' ' + PESO_TXT_MEGA),
          linha2,
          el('div', { className: 'mut', style: 'grid-column: 1 / -1', textContent: 'Nota: 4.1 ou 4100; na última fase é a "nota potencial" da Calculadora. Evol. = evoluções restantes (a Mega conta, salvo "ignorar Mega"). "Calcular o peso" só escolhe a fase em que o peso e a nota são medidos: para listar só quem já está na última fase, ponha Evoluções máx = 0.' })); }
      for (const k of IVK) {
        $(pre + 'Iv').append(el('span', { textContent: ROT_IV[k] + ' ≥' }), el('input', { type: 'number', step: '1', min: '0', max: '31', placeholder: 'mín', id: pre + 'iv_' + k }), el('span', { textContent: '≤' }), el('input', { type: 'number', step: '1', min: '0', max: '31', placeholder: 'máx', id: pre + 'ivx_' + k }));
      }
      agrupaPainel(pre);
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
        const filtros = { modo: 'e', outland: $('csOutl').value, nivMin: v('cs_nivMin'), nivMax: v('cs_nivMax'), p: v('cs_p'), iv: v('cs_iv'), q: v('cs_q'), n: v('cs_n'), ivs, shiny: $('csShiny').checked, mega: $('csMega').checked, lendario: $('csLend').checked, zmove: $('csZ').checked, tmAoe: $('csAoe').checked, ...leFaixasMoeda('cs'), usaGold: $('csMoeda').value !== 'orb', usaOrb: $('csMoeda').value === 'orb', precoMax: $('csMoeda').value === 'orb' ? 0 : pm, precoMaxOrb: $('csMoeda').value === 'orb' ? pm : 0, qtd: Math.max(1, Math.min(999, Number($('csLim').value) || 1)) };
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
      $('csCancel').addEventListener('click', () => rpCmd({ type: 'consulta-cancelar' }));
      $('csReload').addEventListener('click', () => { try { window.top.location.reload(); } catch (e) { location.reload(); } });
      $('csGo').addEventListener('click', () => {
        csAvisoTxt = '';
        const v = (id) => { const x = $(id).value.trim(); return x === '' ? null : Number(x); };
        const ivs = {}; for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) ivs[k] = v('csiv_' + k);
        { const ruim = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'].filter((k) => (ivs[k] != null && ivs[k] > 31) || (v('csivx_' + k) != null && v('csivx_' + k) > 31));
          const pct = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'].filter((k) => (v('cspm_' + k) != null && v('cspm_' + k) > 100) || (v('cspx_' + k) != null && v('cspx_' + k) > 100));
          if (pct.length) { csAviso('O peso em % vai de 0 a 100 (' + pct.map((k) => ROT_IV[k]).join(', ') + ' passou). Se você quer o número da Calculadora (ex.: 285), use o campo "Valor do stat" logo abaixo.'); return; }
          if (ruim.length) { csAviso('IV individual vai de 0 a 31 (você pôs ' + ruim.map((k) => ROT_IV[k] + ' ' + (ivs[k] > 31 ? ivs[k] : v('csivx_' + k))).join(', ') + '), então nada passaria. O valor do stat na Calculadora não é o IV; para o peso use a seção "Peso do stat".'); return; } }
        rpCmd({ type: 'consultar', filtros: { ordem: $('csOrdem').value, limite: Number($('csLim').value) || 20, paginas: Number($('csPag').value) || 400, lote: Number($('csLote').value) || 5, especie: $('csEsp').value.trim(), moeda: $('csMoeda').value, precoMax: parseNum($('csPreco').value) || 0, shiny: $('csShiny').checked, mega: $('csMega').checked, lendario: $('csLend').checked, zmove: $('csZ').checked, tmAoe: $('csAoe').checked, ...leFaixas('cs'), outland: $('csOutl').value, modo: 'e', nivMin: v('cs_nivMin'), nivMax: v('cs_nivMax'), p: v('cs_p'), iv: v('cs_iv'), q: v('cs_q'), n: v('cs_n'), ivs } });
      });
    }
    const c = rp && rp.cons; if (!c) return;
    { const vUi = (window.__ateforpReleases || [])[0], velho = !!(vUi && rp.versao !== vUi.v); // painel novo + script da aba do jogo antigo (a aba não foi recarregada)
      $('csVer').textContent = vUi ? 'v' + vUi.v + (velho ? ' · ⚠ a aba do jogo ainda roda o script ' + (rp.versao ? 'v' + rp.versao : 'antigo') + ': recarregue a aba (F5)' : '') : ''; $('csVer').style.color = velho ? '#ffb4a8' : ''; $('csVer').style.fontWeight = velho ? '700' : ''; $('csReload').style.display = velho ? '' : 'none'; }
    $('csGo').disabled = !!c.carregando || !rp.conectado; $('csCancel').style.display = c.carregando ? '' : 'none';
    $('csMsg').textContent = (csAvisoTxt && Date.now() - csAvisoEm < 10000) ? csAvisoTxt : (c.msg || '');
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
      rpCmd({ type: 'buscar', shiny: $('imShiny').checked, mega: $('imMega').checked, lendario: $('imLend').checked, zmove: $('imZ').checked, tmAoe: $('imAoe').checked, ...leFaixas('im'), nivMin: v('im_nivMin'), nivMax: v('im_nivMax'), p: v('im_p'), iv: v('im_iv'), q: v('im_q'), n: v('im_n'), ivs, outland: $('imOutl').value, ordem: $('imOrdem').value, limite: Number($('imLim').value) || 5, nome: $('imNome').value.trim(), moeda: $('imMoeda').value, precoMax: parseNum($('imPreco').value) || 0, paginas: 4 }); });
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
