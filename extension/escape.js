/*
 * PokeIdle Tools by Ateforp - botão "Escape imediato" (mundo da página).
 * Coloca, abaixo de "Desistir do Combate", um botão igual ao "Ir para o Centro Pokémon" do jogo: sai do combate na hora.
 * Usa só a ação que o próprio jogo oferece ao jogador.
 */
(() => {
  'use strict';
  if (window.__ateforpEscape) return;
  window.__ateforpEscape = true;
  const BUS = window.__PM_BUS;
  if (!BUS || !BUS.on) return;
  const getWs = () => { try { return BUS.ws && BUS.ws(); } catch (e) { return null; } };
  function enviar(obj) {
    const ws = getWs();
    if (!ws || ws.readyState !== 1) return false;
    try { Object.getPrototypeOf(ws).send.call(ws, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  // ---------- botão "Escape imediato" (igual ao do jogo) ----------
  const porTexto = (re) => { for (const b of document.querySelectorAll('button')) if (re.test((b.textContent || '').trim())) return b; return null; };
  function garantirEscape() {
    const d = porTexto(/^Desistir do Combate$/i);
    const antigo = document.querySelector('.ateforp-escape');
    if (!d) { if (antigo) antigo.remove(); return; }
    if (antigo && antigo.parentNode === d.parentNode) return;
    if (antigo) antigo.remove();
    const c = document.createElement('button');
    c.className = d.className + ' ateforp-escape'; c.type = 'button'; c.textContent = 'Escape imediato';
    c.title = 'Igual ao "Ir para o Centro Pokémon": sai do combate na hora';
    c.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const g = porTexto(/^Ir para o Centro Pok[eé]mon$/i);
      if (g) g.click(); else enviar({ t: 'centro.ir' });
    });
    d.parentNode.insertBefore(c, d.nextSibling);
  }
  setInterval(() => { try { garantirEscape(); } catch (e) { /* ignora */ } }, 1500);

})();
