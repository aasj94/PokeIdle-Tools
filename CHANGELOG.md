## 2.4.19
- Compra automática de itens: não passa mais da quantidade pedida. Com "sorteios simult." em 0, a extensão entrava no sorteio de vários anúncios pedindo a quantidade inteira em cada um, e quando vários saíam juntos comprava a mais (ex.: 7 de 5). Agora 0 conta os pedidos em andamento e nunca passa da meta. Para a regra antiga (mais chances, podendo passar da meta), use 2 ou mais.

## 2.4.18
- Consulta e regras: a nota do grupo "Fase, nota potencial e evoluções" agora explica que "Calcular o peso" só escolhe em qual fase medir o peso e a nota, e não esconde quem ainda evolui. Para ver só Pokémon que já estão na última fase, use Evoluções máx = 0.

## 2.4.17
- Compra Imediata: a lista de anúncios em retenção mostrava sempre "coins", mesmo quando o anúncio era em gemas. Agora mostra a moeda certa.

## 2.4.16
- Mercado RMT: a tela do jogo não troca mais sozinha enquanto você pesquisa. Quando havia um Pokémon em contagem regressiva para compra, a consulta de atualização dele cruzava com a sua busca e a lista dele aparecia no lugar da sua. Agora a extensão espera a sua busca terminar (até 15 s) antes de mandar qualquer consulta.

## 2.4.15
- Consulta: a lista mostrava só os 150 primeiros resultados, mesmo com mais encontrados (ex.: "224 encontrados" e 150 na tela). Os mais caros ficavam de fora, como anúncios de preço altíssimo. Agora aparecem todos, até o limite de Máx. de resultados (500).

## 2.4.14
- Consulta: anúncios com preço "infinito" (9.007.199.254.740.991, usado em anúncios sem preço de verdade, como o Bulbasaur do recado 'e o preço') eram descartados pelo teto de preço interno de 1 quatrilhão, antes de calcular a nota. Agora aparecem quando o campo Preço máximo está vazio.

## 2.4.13
- Mesma correção da 2.4.12 (Consultar olha todas as páginas), republicada com número novo para forçar a atualização no Greasy Fork. Sem outras mudanças.

## 2.4.12
- Consulta do mercado: corrigido de vez o limite de 30 páginas (720 anúncios). O botão Consultar enviava 30 páginas sempre, por um resto de código antigo que ignorava o campo Páginas a olhar. Agora, com o campo vazio, ele olha todas as páginas (até 400).

## 2.4.11
- Consulta do mercado: página que o jogo devolvia vazia no meio da lista (por limite de pedidos) era tratada como o fim, e a varredura parava em 20 ou 30 páginas. Agora ela é pedida de novo e a consulta vai até a última página. A mensagem final também mostra, quando nada passa, a nota de cada fase do melhor Pokémon visto e avisa se algum anúncio não pôde ser calculado.

## 2.4.10
- Caixas de marcar (só shiny, só mega, só lendários, Z-Move, AoE, renovar etc.): o clique só vale na caixa e no texto; antes a área vazia ao lado do texto também marcava. Aviso de versão ganhou o botão "Recarregar a aba do jogo" (quando o script da aba é mais antigo que o painel, a Consulta ficava presa em 30 páginas).

## 2.4.9
- Aviso de versão: se você atualizou a extensão mas não recarregou a aba do jogo, o painel novo passa a falar com o script antigo da aba (por isso a Consulta ainda parava em 30 páginas). Agora o título da Consulta mostra a versão e avisa em vermelho "recarregue a aba (F5)" quando as duas partes estão em versões diferentes.

## 2.4.8
- CORREÇÃO IMPORTANTE nos campos de dinheiro (Preço A/B da renovação, preços das regras etc.): ao apagar os primeiros dígitos (ex.: o 75 de 75.000.000) o campo virava 0 e engolia os zeros da direita; agora os zeros ficam enquanto você edita (apague o 75, digite 80 e fica 80.000.000) e só são limpos ao sair do campo. A renovação passou a gravar só ao terminar de editar (sair do campo ou Enter), então um valor pela metade nunca é gravado nem postado. Consulta: se o jogo ignora uma página da rajada, só ela é pedida de novo (até 3 vezes); sem resposta nenhuma a consulta desiste com aviso.

## 2.4.7
- Visual: nos cartões de compra de itens, o texto "comprado …" e a "faixa …" não ficam mais grudados (ex.: "coinsfaixa"), com espaço entre eles mesmo em painel estreito.

## 2.4.6
- Consulta bem mais rápida: as páginas do mercado saem em rajada (a 1ª sozinha, depois 5 de uma vez, configurável em "Páginas por vez"); se o jogo disser "Devagar aí" a rajada diminui sozinha e as páginas que faltam são refeitas. Novo campo "Páginas a olhar" (padrão 30; antes parava em 10 e deixava anúncios sem ver). A mensagem final diz quantos anúncios foram vistos. Grupo Fase/nota/evoluções com campos em linhas separadas.

## 2.4.5
- Filtros reorganizados (regras, Consulta e Compra Imediata): grupos recolhíveis (Faixas, IV individual, Valor do stat, Peso do stat em %, Fase/nota potencial/evoluções) com contador de filtros ativos, campos menores e dois stats por linha. A opção Shiny do Peso stat foi removida (o shiny segue o anúncio).

## 2.4.4
- Consulta: páginas a cada 2,5 s (antes 4 s). Nota do Peso stat aceita 4.1 ou 4100 (milésimos). Quando nada passa, a mensagem mostra a maior nota vista na fase escolhida, para saber se o filtro está alto demais.

## 2.4.3
- Peso stat: novo filtro por NOTA na fase escolhida (0 a 10, ex.: 4.1). Na última fase é a nota potencial da Calculadora ("Potencial na evolução final"); com "ignorar Mega" marcado usa só a evolução final sem Mega, e sem marcar considera também a Mega.

## 2.4.2
- Peso stat: novo filtro por VALOR do stat (o número da Calculadora, ex.: SP.ATK 285), além do peso em %. Aviso quando o peso em % passa de 100 (o valor do stat não é %). O aviso de IV acima de 31 agora não some na hora.

## 2.4.1
- Consulta: botão Cancelar consulta (interrompe a busca em andamento) e aviso quando um IV individual passa de 31 (impossível, a consulta nem é enviada). O valor do stat da Calculadora não é IV; para o peso use a seção Peso do stat.

## 2.4.0
- Novo filtro de compra "Peso stat" (regras, Consulta e Compra Imediata): peso de cada stat na nota, como na Calculadora do jogo. Mínimo/máximo em % por stat, stat líder, escolha da fase (atual, última fase ou qualquer fase), calcular com/sem shiny, ignorar Mega (calcula no Charizard e não na Mega) e filtro por nº de evoluções restantes. A linha mostra a progressão por fase. O servidor não devolve esse dado: a extensão calcula usando o próprio código do jogo; combine com Nota/IV/Potência para filtrar no servidor.

## 2.3.99
- Memória: limites e limpeza nas listas internas que podiam crescer sem teto (fila de respostas do mercado, tentativas de compra, cooldown). Para conferir o consumo, rode __ateforpRmtPokeDbg.mem() no console da aba do jogo.

## 2.3.98
- Correção: regras com Mega, Lendário, Z-Move, TM AoE ou BST podiam comprar um Pokémon qualquer que você estava só olhando no mercado (o anúncio não traz esses dados, e a regra confiava no filtro do servidor, que sua busca manual não passou). Agora esses anúncios só contam quando vêm de uma consulta da própria extensão; as buscas que você faz não disparam essas compras nem atrapalham as consultas dela. Se uma regra marcou "comprados" sem ter comprado o que queria, use Zerar contagem.

## 2.3.97
- As consultas da extensão (compra automática, Consulta, Compra Imediata, favoritos e meus anúncios) não mexem mais na tela do mercado do jogo: a resposta dos pedidos da extensão não é repassada à página, então você pode navegar no RMT à vontade. Os pedidos e cliques seus continuam normais.

## 2.3.96
- Novos filtros do mercado, como no jogo: IV mínimo e máximo para cada atributo (HP, ATK, DEF, SP.ATK, SP.DEF, SPD), potência, qualidade e nota máximas, BST mín/máx, preço mínimo, Possui Z-Move e Possui TM AoE. Valem nas regras de compra, na Consulta e na Compra Imediata (o que o servidor filtra é enviado a ele; o resto é conferido na extensão).

## 2.3.95
- Correção: a Consulta do mercado em gemas descartava todos os anúncios (a conferência usava o limite de coins), por isso nada era encontrado; agora acha, por exemplo, shiny P1 até 900 gemas. Verificado no mercado real: o servidor combina shiny, mega e lendário (todos juntos) e filtra preço em gemas normalmente.

## 2.3.94
- Ícones de Mega Evolução (Mega Pedra) e Lendários (roda do Arceus) agora usam as imagens enviadas pelo usuário.

## 2.3.93
- Ícones de Mega Evolução (DNA rosa) e Lendários (coroa dourada) no estilo do jogo nos filtros das regras, da Consulta e da Compra Imediata, no lugar dos emojis.

## 2.3.92
- Filtros novos: só mega e só lendário nas regras de Pokémon, na Consulta e na Compra Imediata. A Compra Imediata agora tem todos os filtros das regras (shiny, P, IV, Q, N, nível e IVs individuais). Consultar o mercado tem seletor Coins/Gemas (e a regra criada a partir dele leva a moeda escolhida); consultar pela regra também usa a moeda dela.

## 2.3.91
- As 3 moedas do jogo: o quadro flutuante agora mostra Gold, Gemas (rosa) e Diamantes (azul) cada um com seu ícone — antes o saldo de Diamantes aparecia com o ícone de gema; e a detecção de compra por gema passou a usar o saldo de gemas de verdade (campo orb/gems), não o de diamantes.

## 2.3.90
- Compras pela extensão: quando o jogo junta várias compras numa linha só do histórico (ex.: 17× = 15× + 2×), o preço por unidade e o total ficam certos em cada uma (antes a segunda mostrava o total da linha inteira dividido pela sua quantidade).

## 2.3.89
- Compra por gema vs coins: a moeda agora é definida na hora pelo saldo de gemas (se caiu na mesma atualização do estoque, foi em gemas; senão, em coins) em vez de chutar o pedido mais antigo; a conferência com o histórico do jogo foi reforçada (repete a consulta aos 3, 9, 25 e 70 s e aceita compras por até 10 min).

## 2.3.88
- Quadro flutuante (Compras): agora mostra coins e gemas separados com ícone (Gold e Diamantes também), e um resumo bem mais completo do Mercado: itens (ligado, regras ativas, compras, unidades, gasto por moeda, última compra com preço e há quanto tempo, pedidos ganhos/perdidos) e Pokémon (regras, compras, gasto por moeda, último Pokémon, compras armadas, Compra Imediata e Agendamento).

## 2.3.87
- Compra em coins e em gemas ao mesmo tempo: a conferência com o histórico do jogo agora reconhece o item mesmo quando o nome da regra é diferente do nome do jogo (ex.: "Bronze Boss Token" x "Boss Token"), corrige a moeda, o preço e o vendedor em Compradas pela extensão e troca o resultado das tentativas (a de gemas volta a perdeu, a de coins passa a ganhou).

## 2.3.86
- Itens do Mercado: botão ▾/▸ em cada item para recolher e ver só o resumo do que está sendo comprado (coins e gemas: comprado/meta e faixa de preço, mais a barra de progresso), e "Recolher todos / Expandir todos". O estado fica salvo.

## 2.3.85
- Moeda selecionável (coins ou gemas, com ícone) em Buscar em retenção/Compra Imediata e no Agendamento de anúncios (cada Pokémon da fila tem a sua moeda); rótulos dos campos de item padronizados (Coins: … / Gemas: …) e alinhados; progresso e faixa em uma linha por moeda; e o log agora explica quando uma compra não foi feita (perdeu o sorteio, erro) com o motivo.

## 2.3.84
- Ícones das moedas, ajustes: o ícone não quebra mais a linha dentro de rótulos e frases (ex.: Gemas: preço mín.); preços das tentativas de compra, do histórico da extensão e do histórico do jogo agora mostram o ícone da moeda ao lado do valor; e a linha de preço do item indica coins.

## 2.3.83
- Ícones das moedas no painel: onde o texto cita coins ou gemas (tentativas de compra, logs, resumos das regras, alvos, histórico, listas, rótulos de moeda e confirmações) agora aparece o ícone da moeda (moeda dourada e gema rosa) antes da palavra. É feito de forma central, então vale também para mensagens criadas depois.

## 2.3.82
- Itens com coins e gemas ao mesmo tempo: o contador podia atribuir a compra à moeda errada (ex.: mostrava 5/40 em gemas sem nenhuma compra em gemas no histórico do jogo), porque o estoque do jogo não diz com qual moeda o item foi comprado. Agora, depois de cada compra, o motor confere o histórico de compras do jogo (que traz a moeda real) e corrige a contagem e o registro, e avisa no log quando corrige. Se o histórico não trouxer a linha, mantém o palpite anterior. Para limpar uma contagem já errada, use o botão de recomeçar (↺) do item.

## 2.3.81
- Regras de Pokémon e Compra Imediata não desligam mais sozinhas sem aviso. (1) Nova opção Manter ligada ao abrir ou recarregar o jogo, em Regras e em Compra Imediata: sem ela, recarregar a página sempre começava desligado; com ela, volta como estava (ligada se estava ligada, desligada se você tinha desligado), sem pedir confirmação. (2) Os avisos Devagar aí do jogo agora valem para qualquer pedido, e 6 avisos em 1 minuto só pausam as consultas por 2 minutos (a compra continua ligada); só desliga de vez se a pausa se repetir 3 vezes em 15 minutos, dizendo o motivo.

## 2.3.80
- Compra de Pokémon (RMT): regra que já bateu a quantidade (ex.: 7/5) parava de comprar sem avisar, e a tela dizia 'nenhuma regra válida'. Agora o card mostra 'quantidade atingida, não compra mais' e tem o botão ↺ Zerar contagem (sempre visível, para recomeçar quando quiser, mantendo a regra). Religar uma regra que já bateu a meta também zera sozinho. O aviso do topo diz que as regras atingiram a quantidade, e o contador Comprados passa a acompanhar o módulo em tempo real.

## 2.3.79
- Itens por gemas: cada moeda agora tem a sua própria meta e sorteios simultâneos. Ao marcar Gemas, aparecem Gemas: quantidade e Gemas: sorteios simult. (além do preço mín./máx.), separados dos de coins; dá para comprar, por exemplo, 50 em gemas e 40 em coins no mesmo item. A contagem é guardada por moeda (a barra mostra coins e gemas) e, quando uma moeda conclui a meta, o motor para de consultar só ela. Marcar Gemas já começa com quantidade 1.

## 2.3.78
- Compra automática de ITENS no Mercado RMT agora também por gemas. Em cada item você escolhe comprar com Coins e/ou Gemas (não precisa usar as duas); as gemas têm preço mínimo e máximo próprios. O motor consulta o mercado em cada moeda marcada, em rodízio, e compra pela moeda do anúncio, respeitando a faixa daquela moeda. A faixa, as compras e o total gasto no histórico mostram a moeda. Itens antigos continuam só em coins. (A versão 2.3.77 tinha feito isso só para as regras de Pokémon, que também continua valendo.)

## 2.3.77
- Compra automática de Pokémon (RMT) agora aceita gemas. Em cada regra você marca Coins e/ou Gemas (não precisa usar as duas) e define o preço máximo de cada moeda; a extensão consulta o mercado em cada moeda marcada, em rodízio, e compra pela moeda do anúncio que bateu. Regras antigas continuam só em coins. A confirmação ao ligar, o resumo da regra, a lista de alvos e o histórico mostram a moeda.

## 2.3.76
- Agendamento, lista de Pokémon disponíveis: o botão atualizar agora gira e mostra 'atualizando…' até a lista chegar, para dar para ver que funcionou; e há um seletor Ordenar por (Nível, Nome, P, IV, Q, N ou Mais recente). A ordenação vale antes do limite de 150 linhas, então o topo é sempre o certo.

## 2.3.75
- Corrigido: a contagem regressiva de Em fila reiniciava no meio (por volta dos 27 s) mesmo com vagas livres, por causa da reconsulta periódica dos seus anúncios. Agora ela só reinicia se você cancelar, editar ou remover o item, ou se a vaga acabar.

## 2.3.74
- Agendamento reorganizado em três etapas: Pendentes (o que você está preenchendo), Em fila (pronto, aguardando vaga) e Anunciados. Em Pendentes você define o preço inicial e, se quiser, a renovação automática (A, B e intervalo, recolhida por padrão); o botão ✓ Enviar para a fila é a única confirmação, sem janela. Em fila o item fica compacto (Pokémon, nível, P/IV/Q/N e preço inicial) e, quando há vaga, mostra a contagem regressiva configurável (padrão 30 s) com botão cancelar, que devolve o item a Pendentes. Itens antigos já liberados aparecem em Em fila.

## 2.3.73
- Agendamento mais seguro. Um Pokémon só é anunciado depois que você clica em Liberar para anunciar e confirma o diálogo (que mostra o preço por extenso, a pensão e a renovação). Enquanto está em rascunho, mesmo com preço preenchido e vaga livre, nunca é enviado; qualquer edição volta o item a rascunho. Com vaga e um Pokémon liberado, há uma contagem regressiva configurável (padrão 60 s, mínimo 5 s) com botão Cancelar anúncio antes de enviar. Itens antigos da fila voltam como rascunho e precisam ser liberados de novo. Corrigido: o card de um Pokémon anunciado agora sai de Pendentes e vai para Anunciados mesmo com o cursor em um campo da fila, sem perder o que você estava digitando. Itens recusados têm o botão Tentar de novo.

## 2.3.72
- Desempenho e correções do Agendamento. O botão remover da fila voltou a funcionar e some o item na hora. Os selos P, IV, Q e N usam as mesmas cores e degraus do jogo. A lista de disponíveis só é montada e enviada quando a tela do Agendamento está aberta, vem já filtrada e limitada a 150 linhas e não é reenviada se nada mudou. A tela deixou de receber a fila duplicada e a lista de favoritos já feitos (mensagens internas bem menores), a gravação da configuração é agrupada e os comandos respondem na hora. Em teste com coleção de 2.500 Pokémon e tudo ligado, o uso de CPU com o painel aberto caiu de cerca de 6% para 2%.

## 2.3.71
- Agendamento: a fila agora é separada em Pendentes (borda amarela, com os campos de preço) e Anunciados (borda verde, com Pokémon, P, IV, Q e N e o botão limpar anunciados). A lista e a fila mostram P, IV, Q e N de cada Pokémon. Os campos de preço ganham os pontos de milhar enquanto você digita (também na Renovação) e deixaram de perder o foco quando a lista se atualiza. Corrigido o texto null que aparecia nos itens anunciados.

## 2.3.70
- Agendamento redesenhado: a lista de Pokémon disponíveis já aparece sozinha ao logar e se atualiza a cada mudança na coleção (há também o botão atualizar). Cada Pokémon tem um botão + Adicionar e, depois de entrar na fila, os seus próprios campos: preço inicial, preço A, preço B e intervalo de renovação. Sem preço inicial o Pokémon não é anunciado (antes assumia 2 coins). Visual mais limpo e caixas de marcar alinhadas.

## 2.3.69
- A caixa de ferramentas voltou a ter os três botões lado a lado, na ordem Gyarados, PvP e chave inglesa (na 2.3.65 tinham ficado em coluna).

## 2.3.68
- Agendamento: nova opção "Permanecer ativo ao se logar". Ligada (padrão), o agendamento volta ligado depois de F5 ou queda; desligada, volta desligado ao logar. A fila de Pokémon agendados fica salva nos dois casos.

## 2.3.67
- Agendamento: a lista de Pokémon aptos agora acompanha a sua coleção em tempo real (capturas, evoluções, vendas e trocas), sem precisar de F5, e segue o mesmo critério do botão Anunciar do jogo (só ficam de fora o Pokémon ativo, o inicial, o com XP Share equipado e o com skin; quem está na equipe aparece). A tela mostra o custo por anúncio (taxa diária × dias que você definir). Novo, na aba Anúncios > Apoiar: Limpeza automática de favoritos. De X em X minutos a extensão consulta seus favoritos e remove os anúncios vendidos, expirados ou retirados (o mesmo que o botão Limpar do jogo), em segundo plano e sem mexer na tela. Tem opção de permanecer ativo ao logar e botão Limpar agora.

## 2.3.66
- Nova aba Mercado RMT > Pokémon > Anúncios (antes "Renovar anúncios"), dividida em Agendamento, Renovação e Apoiar. Agendamento: você escolhe, na lista de Pokémon aptos da sua coleção, quais entram na fila e define preço inicial, A, B e intervalo; quando houver 9 anúncios ou menos e o agendamento estiver ligado, a extensão posta o próximo da fila pelo preço inicial (taxa do jogo: 100.000 de gold por dia de anúncio) e, se quiser, já o coloca marcado na renovação automática com A/B/intervalo. A lista da coleção é lida no login/F5. Postagem que exija código 2FA não pode ser automática: o agendamento desliga e avisa. Apoiar amigo ficou na aba Apoiar.

# Histórico de versões

## v2.3.65
- Removidos Shiny Hunt e a opção de Beast Ball para shiny (o shiny só é revelado ao lançar a bola). Escape imediato e Shiny Monitor continuam.

## v2.3.64
- Renovação: limpa regras de anúncios que não são mais seus (automático após 2 consultas + botão Limpar vendidos).

## v2.3.63
- Renovação: total de renovados persiste após atualizar a página; regras salvas por mesclagem (não apagam as outras); limite 200.

## v2.3.62
- Renovação: lista recolhível, Selecionar todos/Desmarcar todos, resumo; Apoiar amigo abaixo da lista, com Permanecer ativo ao se logar.

## v2.3.61
- Apoiar amigo: favorita os Pokémon à venda dos amigos cadastrados (até 15 páginas dos recentes, coins e gemas).

## v2.3.60
- Renovação de anúncios: a chave liga sozinha ao logar se estava ligada, retomando os anúncios ainda não vendidos.

## v2.3.59
- Compra Imediata: aviso 'desligada' não fica mais preso na compra armada depois de ligar; estado LIGADA sempre visível.

## v2.3.58
- Aba Logs virou Histórico (Compras e Logs); histórico do Mercado RMT e registros de Regras/Renovação movidos para Histórico > Compras.
- Registro volta a ter uma linha por consulta, com horário.

## v2.3.57
- Compra de Pokémon: o Registro mostra cada consulta das regras (repetições viram uma linha com ×N).
- Shiny Hunt (dock): Shinx parado quando desligado; Luxio brilhando quando ligado.

## v2.3.56
- Compra de Pokémon: ritmo das consultas das regras corrigido (não depende mais dos pedidos do motor de itens); painel mostra consultas feitas e última.

## v2.3.55
- Renovação: botão Carregar com estado Carregando…; contador Renovações feitas corrigido.

## v2.3.54
- Rota esperada: mapa atual sempre azul (lido do jogo), próximo roxo; shinies como ✨ N.

## v2.3.53
- Shiny Hunt: avistados e shinies por mapa na Rota esperada.

## v2.3.52
- Shiny Hunt: opção Ligar automaticamente ao se logar.

## v2.3.51
- Descrição da chave inglesa por menu (PvE, PvP, Mercado RMT, Logs), cores e estado atual.

## v2.3.50
- Chave inglesa: vermelha só com função extra ativa (além de PvP, Auto Captura e Shiny Hunt) e conectado; senão verde.

## v2.3.49
- Ícone do PvP: Zacian (desligado) e Zamazenta (ligado).

## v2.3.48
- Caixa de ferramentas em duas linhas; botão Shinx/Luxio do Shiny Hunt; ícone do Gyarados com a arte normal/shiny; contador de avistados.

## v2.3.47
- Shiny Hunt: texto explicando a opção do Centro Pokémon.

## v2.3.46
- Shiny Hunt: troca direta de mapa (sem Centro Pokémon), com retentativa quando o jogo recusa por combate; Centro virou opção.

## v2.3.45
- Shiny Hunt: nível dos Pokémon no registro e na rota.
- Compra de Pokémon: removido o modo simulação.

## v2.3.44
- Shiny Hunt: corrige espera de 12 s por mapa (slots recomeçam em 1), rota colorida, Resetar rota, avistados no registro, painel mais limpo.

## v2.3.43
- Shiny Hunt: seção Rota esperada (ordem dos mapas, por região, bloqueados por nível, copiar).

## v2.3.42
- Shiny Hunt: usa area/nivel da lista de mapas do jogo; não trava quando já está no Centro.

## v2.3.41
- Shiny Hunt movido para dentro de PvE > Captura.

## v2.3.40
- Shiny Hunt: acompanha os ataques e só tenta sair ~3 s depois do último dano.

## v2.3.39
- Shiny Hunt: respeita as regras do servidor (sair só após ~3 s sem combate; troca de mapa a cada ~10 s), confere os Pokémon assim que o mapa carrega e sai antes de atacar quando não há shiny.

## v2.3.38
- **Shiny Hunt** (PvE > Shiny Hunt, beta, desligado por padrão): percorre os mapas liberados pelo nível da conta (sem Outland), sai na hora quando não há shiny e fica para derrotar/capturar quando há. Botão **Escape imediato** abaixo de Desistir do Combate.

## v2.3.37
- Captura (PvE > Captura): chave **Usar Beast Ball para capturar shiny** (desligada por padrão). Ligada, lança a Beast Ball uma única vez no shiny (só com as que você já tem). O Shiny Monitor registra o resultado.

## v2.3.35
- Consulta e auto-compra enviam ao servidor do jogo os filtros de potência, IVs individuais e nível mínimos (modo E), em vez de varrer dezenas de páginas.

## v2.3.34
- Consulta sem resultados (ex.: shiny inexistente) agora termina e avisa "Nenhum Pokémon disponível com esses filtros", em vez de consultar para sempre (o jogo responde páginas vazias e a extensão as ignorava).
- A quantidade máxima de resultados só limita o que é mostrado; a busca percorre até 30 páginas.

## v2.3.33
- **Correção importante:** o mercado do jogo conta as páginas a partir de 0 e a extensão pedia a partir de 1, então nunca via a primeira página (mais baratos/mais novos). Corrigido na Consulta, nas regras e na Compra Imediata.

## v2.3.32
- Filtro de **nível** (mín./máx.) nas regras e na Consulta.
- Botão da regra renomeado para **Consultar Pokémon disponíveis**.
- Criar regra pela Consulta quando já existe regra do mesmo Pokémon: atualizar, descartar (novo nome) ou cancelar (com confirmação de zerar o filtro).
- Consulta tenta de novo (até 3x) quando uma página demora a responder.

## v2.3.31
- Regras de Pokémon: botão **Ver o que casa agora** em cada regra; abre a Consulta com os filtros da regra e lista o que ela compraria, sem comprar nada.
- Aviso na tela quando a compra automática está desligada (nem a simulação avalia anúncios).

## v2.3.30
- Regras de compra de Pokémon **recolhíveis**: fica só o nome, o botão ligada, o resumo e quantos já comprou; o estado é lembrado.
- Corrigido o contador "Comprados" que não acompanhava a quantidade digitada.

## v2.3.29
- Userscript: botão **Atualizar userscript** na aba Novidades; abre a tela de instalação do Tampermonkey (1 clique para atualizar).

## v2.3.28
- Corrigido o botão **Baixar atualização**: agora baixa direto o ZIP da extensão (pasta `download/`), em vez de uma página de releases inexistente.

## v2.3.27
- Shiny Monitor com textos mais claros: resumo em linhas com legenda.

## v2.3.26
- Novidades: o botão **Verificar atualização** agora mostra "Verificando…", o resultado e a hora da última checagem; aparece o botão **Baixar atualização** quando há versão nova.

## v2.3.25
- **Shiny Monitor** (aba Logs): só observa e guarda no navegador os encontros com Pokémon shiny (nível, bolas usadas, chance informada pelo jogo, resultado, quantos Pokémon apareceram antes), estatísticas das bolas e dados do dex. Botão para copiar o relatório. Base para um futuro Shiny Hunter.

## v2.3.24
- **Mercado RMT reorganizado:** Itens | Pokémon | Histórico. Em Pokémon: **Auto-compra** (Consultar, Regras, Compra Imediata) e **Renovar anúncios**.
- Consulta e Compra Imediata com **ordenação** (menor preço, maior preço, recentes) e **limite de quantidade**; Compra Imediata com liga/desliga próprio; cada campo em uma linha.
- Regras com **resumo claro do que será comprado**, **modo simulação** (só avisa, não compra; ligado por padrão) e **confirmação** antes de ligar.
- Botão "Criar regra com estes filtros" na Consulta. Tudo somente em coins.

## v2.3.23
- Nova aba **Renovação** (Mercado RMT): renova sozinha os seus anúncios de Pokémon, alternando o preço entre dois valores (Preço A e Preço B) a cada intervalo (mínimo 30 min, limite do jogo), até vender. Desligada por padrão, com explicação na tela e registro de cada renovação.

## v2.3.22
- Nova aba **Novidades** com o resumo de cada versão.
- **Aviso de nova versão** da extensão: ponto vermelho na aba Novidades (checagem ao abrir e a cada 3 horas). No userscript, o aviso é do Tampermonkey/Greasy Fork.

## v2.3.21
- Compra de Pokémon: opção **Outland** (omitir, incluir ou somente Outland) em cada regra, na Compra Imediata e na Consulta. Antes, Outland era sempre omitido.

## v2.3.20
- **Mercado — compra automática de Pokémon:** nova configuração, separada da de itens, com regras por espécie, preço máximo, quantidade, shiny, potência, IV total, qualidade, nota e **IV individual** (HP, Atk, Def, SpAtk, SpDef, Spd). Modo "todos os critérios" (E) ou "qualquer um" (OU); campo vazio é ignorado.
- **Compra Imediata:** escolha um Pokémon em retenção; a extensão acompanha o relógio do servidor e envia a compra no instante da liberação.
- **Consulta:** lista o que há à venda segundo os filtros (sem comprar).
- **Registro:** log detalhado das compras (consultas, achados, pedidos, respostas do jogo, confirmações) e histórico. Tudo funciona só pela configuração, sem precisar da tela do jogo.

## v2.3.19
- Removida a opção "Beast Ball em shiny e lendário" da aba Captura. A captura nos modos Economia/Ultra continua igual, usando a bola escolhida. (A reposição de Beast Ball da loja VIP é outra função e continua.)

## v2.3.18
- **Reposição de estoque:** corrigido o caso em que a reposição passava a comprar de 1 em 1. Um ganho parcial (por exemplo, falta de ouro naquele momento) não é mais tratado como limite por compra; o limite só é aprendido quando o jogo avisa por mensagem. Depois de cada compra, a extensão espera o estoque do jogo assentar antes de medir o que entrou.
- Ao atingir o mínimo, a compra continua sendo um único pedido até o valor de "compra até".

## v2.3.17 (a anterior publicada era a 2.3.13)
- **Estatísticas para modo economia:** o quadro dos modos Economia/Ultra virou uma opção na aba Captura (ligar/desligar, com escolha das seções: bolas e gold, captura, PvP e compras).
- O quadro abre à esquerda da tela, pode ser movido, redimensionado por todas as bordas e cantos, minimizado (vai para o canto inferior direito) e fixado (trava posição e tamanho). Tudo fica salvo.
- Mostra o Pokémon que está sendo caçado.
- (2.3.14 a 2.3.16 foram versões internas deste mesmo ajuste.)

## v2.3.13 (a anterior publicada era a 2.3.10; a 2.3.12 foi publicada sem o número ser trocado no pacote)
- **Captura nos modos Economia e Ultra Economia:** a Auto Captura passa a funcionar mesmo sem a lista de Pokémon na tela, usando os avisos da batalha (derrotado, bola, fugiu, capturado).
- Quem fugiu depois de uma bola que não segurou não é mais lançado de novo; os outros derrotados são tentados em rodízio (shiny e lendários primeiro).
- **Quadro em tempo real nos modos Economia/Ultra:** recursos e bolas, gold, Pokémon sendo caçado, vistos/derrotados/capturados/fugiram/expiraram, PvP e compras. Pode ser ligado/desligado e por seções no painel (aba Captura).
- Ligar automaticamente ao logar (Captura e PvP) mais confiável; o PvP automático não se desliga mais sozinho após falhas (tenta de novo com espera crescente).
- Contagem de "vistos" corrigida.

## v2.3.10 (a anterior publicada era a 2.3.9)
- O painel da extensão fica com prioridade sobre o jogo; só a caixa de botões (Gyarados, PvP, Tools) fica atrás das janelas do jogo (ex.: Mercado).
- **Correção na Venda automática:** Q (qualidade) e N (nota) agora são comparados em milésimos, como o jogo mostra (Q 1.445 = 1445). Antes quase tudo "batia" a regra de venda.
- Venda automática: a lista mostra Vender, Coleção e Sem ação, com filtros, contagem e o motivo ao passar o mouse.
- Apoio ao criador: o código Pix foi trocado pelo link https://livepix.gg/ateforp.
- Ícone da ferramenta (chave inglesa) na extensão e no userscript.

## Versões anteriores
- v1.5.0
- v1.6.1 - A borda da caixa de ferramentas agora indica a conexao com o jogo (verde = conectado, vermelho = sem conexao). A chave inglesa segue a regra verde/amarelo/vermelho do status.
- v1.6.2 - Reposicao de estoque: cada campo (abaixo de / compra ate) limitado a 9999; valores antigos maiores sao reduzidos. Desempenho: a analise do Deposito (venda automatica) so e refeita quando os dados mudam, os estados so sao enviados ao painel quando mudam (menos redesenho da tela), e os observadores de tela (sorteio, luta PvP) agrupam o trabalho em vez de rodar a cada mudanca da pagina.
- v1.6.3 - Corrigido: a Auto Captura ligada sozinha ao logar agora de fato clica no Pokemon caido (antes so aparecia como ligada). PvP conferido: ao logar entra na fila normalmente.
- v1.6.4 - Reposicao de estoque: ao digitar um valor acima de 9999 o campo ja vira 9999 na hora (nao precisa clicar fora) e nao passa disso.
- v1.6.5 - Removido o botao "So simular" da Venda automatica (agora a venda ligada vende de verdade; ao ligar ainda pede confirmacao).
- v1.6.6 - Corrigido: a janela do sorteio voltava a aparecer durante a disputa mesmo com "Ocultar" ligado (regressao da otimizacao da v1.6.2). O observador volta a vigiar mudancas de classe/estilo e confere antes de a tela ser pintada.
- v1.6.7 - A confirmacao ao ligar a Venda automatica agora aparece dentro da propria janela da extensao (Esc/Cancelar mantem desligada) em vez do alerta do navegador. Revisao geral: todos os testes passam.
- v2.3.5 - Versao 2.3.5; nome oficial "PokeIdle Tools by Ateforp"; nova descricao: Configuracoes de PvE, PvP, compras, tudo automatico e num painel so.
- v2.3.7 - Icone da ferramenta (chave inglesa, desenho proprio): na extensao (icons/) e no userscript (@icon).
- v2.3.8 - As janelas e menus do jogo ficam na frente da extensao: com uma janela do jogo aberta, a extensao desce para logo abaixo dela; sem janela aberta, volta ao topo.
- v2.3.9 - Os botoes (Gyarados, PvP, Tools) nao aparecem mais por cima das janelas do jogo (ex.: Mercado da Comunidade): a caixa nao tem mais camada propria.
