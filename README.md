# Mesa Tormenta

Mesa virtual para sessões de **Tormenta 20**, com até 10 jogadores ao vivo. O navegador do Mestre funciona como a sala, então não há servidor para pagar nem manter.

## Como jogar

**Mestre**
1. Abra o site e clique em **Criar mesa**.
2. Em **Configurar mesa**, carregue o mapa e ajuste a grade.
3. Clique em **Copiar convite** e mande o link para os jogadores.
4. Deixe essa aba aberta durante a sessão. A mesa só existe enquanto ela estiver aberta.

**Jogador**
1. Abra o link do convite, digite seu nome e clique em **Entrar na mesa**.
2. Escolha uma ficha pronta ou crie a sua.

A campanha é salva sozinha no navegador do Mestre. De vez em quando, use **Configurar mesa → Exportar .json** para guardar uma cópia de segurança ou levar a campanha para outro computador.

### Atalhos no mapa
- `V` mover · `R` régua · `P` ping · `M` marcadores de chão · `N` névoa (Mestre) · `W` paredes e cone de visão (Mestre) · `O` liga e desliga a Camada do Mestre
- `Q` e `E`: giram o cone de visão do token selecionado (ou arraste a bolinha âmbar na frente dele).
- `+` e `−` aumentam e diminuem o mapa; `0` enquadra o mapa inteiro (também há botões no canto inferior direito do mapa).
- Rodinha do mouse: zoom. Arrastar o fundo (ferramenta Mover), barra de espaço + arrastar ou botão do meio: mover o mapa.
- `Alt` + clique: ping em qualquer ferramenta. No celular: toque longo no mapa.
- `Delete`: apaga o token (Mestre) ou o marcador selecionado.
- Dois cliques num token: abre a ficha ligada a ele.

## O que já funciona

### Etapa 1
- Sala com código e link de convite, reconexão automática e jogador reconhecido ao recarregar.
- Mapa do PC com zoom e arraste, grade quadrada ou hexagonal (tamanho, cor, espessura, opacidade, deslocamento), opção de alinhar à grade.
- Tokens com imagem, borda colorida e barras de PV/PM. O jogador só move os próprios tokens; o Mestre pode liberar outros.
- Névoa de guerra do Mestre (pincel, retângulo e polígono; revelar e ocultar). Para os jogadores ela é opaca; para o Mestre, semitransparente.
- Régua em metros (1,5 m por quadrado, ajustável). Diagonais alternam 1,5 m e 3 m. Funciona em linha reta ou ponto a ponto e pode ser mostrada à mesa.
- Ping no mapa.
- Rolador de dados com fórmulas (`1d20+12`, `4d8+6`, `2d20kh1+9`, `d%`), animação, destaque de 20 natural e 1 natural, e rolagem oculta.
- Log de rolagens e chat no mesmo lugar.
- Iniciativa em ordem, com próximo turno, contador de rodadas e luz no combatente ativo.
- Ficha com status, atributos (edição Jogo do Ano: o número já é o bônus) e as 29 perícias com total calculado.
- Ficha travada pelo Mestre: o jogador só altera PV/PM atuais.

### Etapa 2
- **Marcadores de chão:** ácido, fogo, gelo, armadilha, área de magia, escuridão e outro, em círculo, cone, linha ou quadrado, com o tamanho em metros. Alinham à grade. O jogador pode pôr os seus (se o Mestre deixar), mover e apagar.
- **Condições** de Tormenta 20 nos tokens, com selos de duas letras. O jogador marca no próprio token, se o Mestre deixar.
- **Camada do Mestre:** tokens e marcadores nela nunca saem do computador do Mestre. Armadilhas vão para ela sozinhas. Quem está nela também some da iniciativa dos jogadores.
- **Névoa de verdade para tokens:** token ou marcador coberto pela névoa não é enviado aos jogadores (o próprio token de cada um, sim).
- **Ataques:** teste com Luta, Pontaria ou Misticismo + bônus, dano rolado junto, margem de ameaça e multiplicador. No crítico, os dados do dano são multiplicados (1d8+4 ×3 vira 3d8+4).
- **Poderes e magias por círculo:** usar ou lançar gasta os PM (temporários primeiro), recusa se faltar PM e registra no log com o texto que o jogador cadastrou.
- **Mochila:** itens com quantidade e espaços, carga total, dinheiro (T$). Continua editável com a ficha travada.
- **Notas:** do personagem (só o dono e o Mestre recebem) e Notas do Mestre (nunca saem do computador dele).
- **Permissões:** o Mestre liga e desliga ping, régua, marcadores, condições e rolagem oculta dos jogadores, e escolhe quem move cada token numa tabela.
- A opção de rolagem oculta agora vale também para as rolagens feitas pela ficha.

### Etapa 3
- **Som:** música enviada pelo Mestre (até 12 MB, com repetir, pausar e voltar ao começo) e ambientes gerados no próprio navegador (chuva, vento, fogueira, caverna e mar, misturáveis), sem pesar na conexão. Cada pessoa ajusta o próprio volume. Se o navegador bloquear o som, aparece o botão **Ativar som**.
- **Pistas:** o Mestre prepara imagem e texto, guarda e mostra na hora certa, para todos ou só para alguns. A pista abre sozinha na tela de quem recebe e fica guardada na aba Pistas. Quem não está na lista nem recebe.
- **Celular:** painéis em tela cheia, barra de baixo com Dados, Mapa, Ficha e Pistas, toque longo para ping, campos que não dão zoom no iPhone e opção de instalar na tela inicial.

### Etapa 4
- **Biblioteca de mapas pré-montados** (botão **Mapas**, no alto): cada mapa guarda imagem, grade, tokens, marcadores, névoa e paredes. O Mestre prepara um mapa enquanto os jogadores continuam no atual e troca com **Mostrar aos jogadores**. Dá para duplicar, renomear e excluir. Tudo vai junto no .json.
- **Paredes de visão** (ferramenta **Visão**): o Mestre desenha paredes clicando ponto a ponto, e elas grudam nos cantos da grade e nas pontas de outras paredes. Só aparecem para o Mestre, e só com a ferramenta aberta.
- **Cone de visão por token:** ligado por mapa. Cada token tem abertura (°), alcance (m) e direção. O cone para nas paredes. Quem move o token também gira o cone, a menos que o Mestre trave.
- **Ocultação de verdade:** com o cone ligado, o jogador só recebe os tokens que os tokens dele enxergam agora (e que não estão sob a névoa). A área já descoberta, mas fora do cone, aparece escurecida e sem tokens. As paredes nunca saem do computador do Mestre.
- **Visão do jogador para o Mestre:** escolha o jogador na lista do alto da tela para ver o mapa exatamente como ele vê, ou **Todos os jogadores juntos** para ver o que a mesa inteira enxerga.
- **10 vagas** na lista do alto da tela, com quem está conectado. O 11º jogador recebe o aviso de mesa cheia.
- **Nova paleta:** grafite e ardósia, âmbar de lanterna, verde-pântano para o arcano e para o que só o Mestre vê, carmesim para dano e dourado-pálido para o crítico. Números, fórmulas e iniciativa em letra monoespaçada.
- A imagem do token é só dele: trocar o retrato na ficha não muda o token, e vice-versa.

### Etapa 5
- **Movimento livre:** tokens e paredes vão para qualquer ponto, sem grudar na grade. A grade é só um guia visual (e ainda alinha os marcadores de chão, se você quiser).
- **Paredes livres:** em qualquer ponto e ângulo. Só grudam na ponta de outra parede, para fechar contornos.
- **O cone dissolve a névoa:** o que o token enxerga fica limpo para quem o controla, com mapa e tokens, mesmo sob a névoa. Com o cone ligado e a névoa desligada, tudo fora dos cones fica escuro. O Mestre vê o recorte na própria névoa, e o contorno do cone do token selecionado.
- **Visão na ficha:** alcance em metros e visão no escuro (Sim/Não), na aba Status. Com **Mapa escuro** ligado (ferramenta Visão), quem não tem visão no escuro enxerga 1/3 do alcance (30 m viram 10 m) e o cone encolhe na hora. Token sem ficha tem esses ajustes no próprio painel.
- **20 e 1 natural no centro da tela:** o 20 aparece com asas de anjo, raios de luz e relâmpagos amarelos; o 1, com uma caveira atrás. Toda a mesa vê; a rolagem oculta, só o Mestre.
- **Marcador de chão Névoa** (nuvem que esconde a área).
- **Acabamento:** barras de rolagem de ferro, abas gravadas que acendem como lanterna, botões em placa de ferro, barras com rebites.

### Etapa 6: ficha completa de Tormenta 20
- **Cabeçalho:** raça, origem, classe, divindade, tamanho, experiência (XP) e o nome do jogador.
- **Armadura e escudo:** nome e bônus de cada um na Defesa (10 + Des + armadura + escudo + outros), e penalidade de armadura, que sai sozinha de Acrobacia, Furtividade e Ladinagem.
- **Perícias marcadas:** ✦ só treinada (sem treino não rola e mostra “—”) e ◆ sofre penalidade de armadura. Ofício com o nome do ofício.
- **Proficiências e outras características**, em texto livre.
- **Habilidades de raça e origem** separadas das **habilidades de classe e poderes**.
- **Ataques** com alcance. **Magias** com alvo/área, duração e resistência, e a **CD de resistência** calculada (10 + metade do nível + atributo-chave escolhido).

### Etapa 7: ficha automática e subida de nível
- **XP define o nível:** digite o total ou use **Somar XP**. O nível segue a tabela (0, 1.000, 3.000, 6.000, 10.000 XP… até o 20º) e a "metade do nível" acompanha. A ficha mostra quanto falta para o próximo.
- **Classe do livro:** as 14 classes num seletor. Com classe, PV e PM máximos são calculados sozinhos (PV do 1º nível + Con, depois PV por nível + Con; PM por nível), com campos para PV/PM extras de raça e poderes. Arcanista, Bardo, Clérigo, Druida e Inventor já sugerem o atributo de magia. "Outra" deixa digitar (multiclasse, classe nova) e aí PV/PM voltam a ser à mão.
- **Janela de subida de nível:** abre sozinha para o dono da ficha quando o XP passa do limite. Mostra PV, PM, metade do nível e treino ganhos e um campo por nível para as habilidades e poderes da classe. **Aplicar na ficha** soma os ganhos aos PV/PM atuais, guarda as habilidades na aba Combate e avisa a mesa. Funciona mesmo com a ficha travada.
- **Progressão das classes** (Configurar mesa): o Mestre anota o que cada classe ganha em cada nível, copiando da tabela do livro, e a janela já aparece preenchida. O que os jogadores escrevem ao subir também fica guardado ali.

### Etapa 8: exploração e percepção
- **Área explorada:** com o cone ligado, cada jogador guarda o que já viu naquele mapa. Ali o mapa continua aparecendo, escurecido, mas tokens só aparecem dentro da visão atual. A área revelada pelo Mestre funciona igual: mostra o cenário e os marcadores de chão, não os tokens. O Mestre pode **Esquecer explorado** na ferramenta Visão.
- **Percepção em volta do token:** além do cone, cada token percebe 0,5 quadrado ao redor de si, em todas as direções (também cortado por paredes). Quem chega colado pelas costas aparece.

### Etapa 9: raças e perícias de classe
- **Raça numa lista** (Tabela 1-2), com os modificadores ao lado. Escolher soma os modificadores nos atributos; trocar de raça desfaz a anterior. PV/PM se recalculam com a nova Constituição.
- **Raças de escolha** (Humano, Lefou, Osteon, Sereia/Tritão): um recado no canto inferior esquerdo pergunta se você já colocou os +1. Dá para escolher os atributos ali e somar, ou dizer que já colocou à mão. Suraggel aparece como aggelus ou sulfure.
- **Classe marca as perícias fixas** (Tabela 1-3) e um recado lembra o que falta: a escolha entre duas (ex.: Luta ou Pontaria) e quantas perícias a mais, contando a Inteligência. PV e PM das classes conferidos com a tabela.

### Etapa 10: zoom e barra de inimigos
- **Aumentar e diminuir o mapa:** botões no canto inferior direito (+, −, tamanho real e enquadrar) e as teclas `+`, `−` e `0`.
- **Barra de inimigos (Mestre):** embaixo do mapa, lista todo token que nenhum jogador controla. Dá para procurar pelo nome, ordenar por mais feridos, clicar para selecionar e centralizar o mapa nele, tirar e dar PV (ou digitar), ver as condições, abrir o painel completo, ocultar ou mostrar (um ou todos) e remover. Pode ser recolhida.

### Etapa 11: seletor de visão
- No alto da tela, o Mestre escolhe numa lista **Mestre (Arquiteto)** ou um jogador, que aparece com o nome do personagem e a classe, por exemplo "Kaelen (Arcanista)". A bolinha cheia ● quer dizer conectado, e a vazia ○ quer dizer fora da mesa. Ao escolher um jogador, o mapa passa a mostrar só o que ele vê. Para voltar, escolha "Mestre (Arquiteto)".
- Quem não tem ficha aparece com o nome do token. Os slots vazios aparecem como "Slot N (Livre)".

### Etapa 12: tamanho do mapa e olhos de um token
- **Canto do mapa (Mestre):** com a ferramenta Mover, arraste a bolinha âmbar no canto de cima à direita do mapa para aumentar ou diminuir o mapa e ajustar aos tokens. O desenho não deforma, e o canto de cima à esquerda fica parado. O número também continua em Configurar mesa.
- **Pelos olhos de um token:** no seletor do alto, o grupo "Pelos olhos de um token" lista todos os tokens do mapa, até inimigos ocultos. Também dá para usar o botão "Ver pelos olhos dele" no painel do token. O mapa mostra só o que aquele token vê.

### Etapa 13: a lista de melhorias
- **Ajustar pela grade do desenho:** em Configurar mesa, "Ajustar pela grade do desenho" e arraste de um canto ao outro de um quadradinho desenhado no mapa. Quando o mapa muda de tamanho (por aqui, pelo canto ou pelo número), paredes, portas, névoa, área explorada e a posição dos tokens acompanham. Tokens e marcadores mantêm o tamanho em quadrados.
- **Desfazer:** `Ctrl+Z` ou o botão ↶ na barra de ferramentas desfaz o que o Mestre mexeu. Conversa e rolagens ficam.
- **Cópia de segurança:** o navegador guarda uma cópia sozinho a cada 20 minutos (últimas 3 horas). Elas ficam em Configurar mesa, em "Ver cópias automáticas", com "Voltar para esta". O botão "Baixar cópia" no alto acende depois de meia hora sem baixar o .json.
- **Mapa escondido de verdade:** o Mestre corta cada mapa em pedaços sozinho. Com névoa ou cone ligados, o jogador só recebe os pedaços que o Mestre revelou, que ele já explorou ou que vê agora.
- **Bestiário:** no painel do token, "Salvar no bestiário". Na barra de inimigos, escolha o monstro, a quantidade e "Colocar": vêm numerados (Goblin 4, 5, 6…) e com PV cheio.
- **Vários tokens de uma vez:** Shift + arrastar no mapa, ou Shift + clique no token ou no cartão da barra de inimigos. Dá para dar dano ou cura em todos, ocultar, mostrar, rolar iniciativa e remover. Arrastar um leva o grupo junto, e `Esc` limpa a seleção.
- **Portas:** na ferramenta Visão, "Pôr porta" e dois cliques. Com Mover, clique no quadradinho da porta para abrir ou fechar. Porta fechada bloqueia a visão.
- **Tochas:** veja a etapa 14.
- **Condições com duração:** no painel do token, as rodadas de cada condição. Ela perde uma rodada no começo do turno do token e sai sozinha em 0, avisando no registro.
- **Mensagem secreta:** embaixo do chat, "Mensagem para" escolhe o Mestre ou um jogador.
- **Iniciativa dos inimigos:** "Rolar iniciativa" na barra de inimigos rola para todos da lista.
- **Natal:** de 1º de dezembro a 6 de janeiro, o menu inicial ganha neve, cordão de luzes e votos de boas festas.

### Etapa 14: escuridão e tocha
- **Iluminado ou Mapa escuro:** um botão na barra do mapa (☀ Iluminado / ☾ Mapa escuro) e um em cada mapa da biblioteca (Mapas). Escurecer liga o cone de visão daquele mapa.
- **Escuridão de 80%:** no mapa escuro, quem não tem visão no escuro fica com 20% do alcance (18 m vira 3,6 m) e continua percebendo 0,5 quadrado em volta. Com visão no escuro = Sim, enxerga o alcance inteiro.
- **Segurando tocha:** na aba Status da ficha (Sim/Não e o alcance da tocha em metros, padrão 9 m) e no painel do token. No escuro, a tocha brilha em volta do token, e ele enxerga até onde ela ilumina (3,6 m vira 9 m), parando nas paredes. O jogador pode acender e apagar a tocha mesmo com a ficha travada. A tocha só aumenta a visão de quem a segura.
- **Pelos olhos de um token:** o aviso embaixo do mapa diz de onde vem a visão (qual ficha, visão no escuro, tocha) e quantos metros ele enxerga, com um atalho para abrir a ficha.

### Etapa 15: exploração contínua e resetar névoa
- **Nada some do explorado:** quando o token anda ou gira, tudo o que o cone e o meio quadrado em volta alcançaram no caminho fica guardado, mesmo num arrasto rápido ou numa meia-volta de uma vez (o sistema preenche o trajeto de meio em meio quadrado e de 15 em 15 graus). O trecho explorado continua visível com uma sombra leve, e os tokens ali só aparecem dentro da visão atual.
- **Memória de cada token:** inimigos e NPCs também guardam o que viram. Em "Ver pelos olhos dele" aparece o que aquele token já explorou.
- **Resetar névoa:** botão na barra do mapa. Apaga a área explorada e cobre o mapa inteiro de novo.
- **Pincel da névoa:** Revelar abre trechos extras; Ocultar cobre de novo e apaga o explorado daquele trecho. Usar o pincel liga a névoa sozinho.

### Etapa 16: magias e poderes do livro em lista
- **Magias:** na aba Magias, o campo "Magia do livro" tem as 256 magias (Jogo do Ano, Ameaças de Arton, Deuses de Arton e Heróis de Arton). Digite parte do nome e escolha: ela entra no círculo certo com tradição, escola, execução e custo em PM. Alcance, área e o que faz, cada um anota com suas palavras.
- **Poderes gerais:** na aba Combate, o campo "Poder geral do livro" tem os 165 poderes de Combate, Destino, Magia (com os aprimoramentos), Concedidos (com os domínios) e da Tormenta. O poder entra com a etiqueta do grupo embaixo do nome.
- Só os nomes e os dados de referência estão no site; o texto do livro é da editora.

### Etapa 17: descanso, XP, ameaças, limite de PM, origens e deuses
- **Descansar** (aba Status da ficha): escolha Ruim, Normal, Confortável ou Luxuoso, que recuperam metade do nível (mínimo 1), o nível, o dobro e o triplo. "Cuidados prolongados" soma +1 PV por nível. A mesa vê quanto cada um recuperou.
- **Dar XP** (barra de inimigos): cada desafio vencido rende ND × 1.000 XP, dividido igualmente pelo grupo. Os inimigos com PV 0 já vêm marcados, o ND vem da ficha de ameaça (dá para ajustar) e há um campo de XP extra. O XP entra nas fichas e a subida de nível fica pendente quando chega.
- **Ficha de ameaça** (painel do token sem ficha ligada): ND, Defesa, Fortitude, Reflexos, Vontade, RD, deslocamento, ataques com botão que rola ataque e dano (com crítico), e anotações. O PV fica nas barras do token, tudo vai junto para o bestiário e os jogadores não recebem.
- **Aprimoramentos e limite de PM** (aba Magias): cada magia pode ter aprimoramentos (PM a mais e o que muda). Ao lançar, você soma quantos quiser; o total não passa do limite de PM (o nível), mas o custo básico sempre pode ser pago. O Mestre confere de novo antes de gastar os PM.
- **Origens e deuses em lista**: as 35 origens e os 20 deuses do Panteão aparecem ao digitar (dá para escrever outro). Com uma divindade escolhida, aparece o campo "obrigações e restrições" do devoto.

### Etapa 18: tabelas das classes
- As tabelas de progressão (Tabelas 1-5 a 1-14) de Arcanista, Bárbaro, Bardo, Bucaneiro, Caçador, Cavaleiro, Clérigo, Druida, Guerreiro e Inventor estão no site, só com os nomes das habilidades.
- **Na ficha** (aba Status): "Tabela da classe" mostra os 20 níveis, com o nível atual aceso e o que vem no próximo.
- **Na subida de nível**: cada nível já vem com a linha da tabela. Onde diz "poder de …", o jogador troca pelo poder que escolheu, e isso vira um poder na ficha.
- Depois entraram também Ladino, Lutador, Nobre e Paladino (Tabelas 1-15 a 1-18): as 14 classes têm tabela.

### Etapa 19: benefícios de origem
- Com a origem escolhida, a ficha mostra os benefícios dela (Tabela 1-19): as perícias e os poderes da lista. O jogador marca **dois**: duas perícias, dois poderes ou um de cada.
- Perícia marcada vira treinada (Ofício já anota qual, como "minerador"). Poder marcado entra em "Habilidades de raça e origem" com a etiqueta da origem. "Um poder de combate a sua escolha" entra como "Poder de combate (escolha qual)", para renomear.
- Perícia que já é treinada por outro motivo fica apagada. Depois de dois, os outros travam. Trocar de origem desfaz os benefícios da anterior.
- Um lembrete no canto pede a escolha. Amnésico mostra a regra própria: o Mestre escolhe uma perícia e um poder, ou fica o poder Lembranças Graduais.

### Etapa 20: tamanho das criaturas e barra de ações do jogador
- **Tamanho (Tabela 1-21):** o tamanho da ficha soma na Furtividade (Minúsculo +5, Pequeno +2, Grande −2, Enorme −5, Colossal −10) e mostra o modificador de manobras na aba Combate. O token ligado ocupa o espaço da categoria (Grande 2×2, Enorme 3×3, Colossal 6×6), também ao mudar o tamanho depois.
- **Barra de ações (jogadores),** inspirada na de Baldur's Gate 3, embaixo do mapa:
  - Retrato redondo com um anel de PV (verde, âmbar ou vermelho), PM e condições. Clicar abre a ficha.
  - Quadrinhos de ação em abas: Ataques (rola ataque e dano), Magias (com os aprimoramentos e o limite de PM), Poderes e Testes (Iniciativa entra na ordem, Percepção, Furtividade, resistências e as perícias treinadas). O que não dá para usar (sem PM, perícia só treinada) fica apagado.
  - Botão redondo **Terminar a vez**: acende quando é a vez do jogador e passa a iniciativa adiante. Fora da vez, mostra de quem é.
  - Pode ser recolhida (▾) e volta pelo botão "Ações de …".

### Etapa 21: mesa mais leve para os jogadores
- Girar ou andar com o próprio token aparece na hora na tela do jogador; o cone de visão chega do Mestre logo depois.
- O Mestre manda cada mudança na hora, sem a espera de antes, e manda o cone inteiro de uma vez em vez de número por número (uma volta do token ficou cerca de 3 vezes menor).
- Girar e arrastar mandam atualizações com mais frequência (a cada 40 ms).
- A mesa e a ficha não se redesenham inteiras a cada mudança do mapa; só a parte que mudou.
- Medido localmente, de girar até o cone novo chegar: antes 110–160 ms, agora 45–75 ms.

### Etapa 22: atacar escolhendo o alvo no mapa
- Com o personagem no mapa, clicar num ataque (na barra de ações ou na ficha) pede o alvo: aparece o alcance em volta do token (e o dobro, para ataques à distância) e, ao passar o mouse num token, uma linha com a distância e o que está no caminho.
- O alcance vem do campo "Alcance" do ataque na ficha: corpo a corpo (1,5 m), alongada (3 m), curto (9 m), médio (30 m), longo (90 m) ou um número em metros. Pontaria sem alcance escrito não confere a distância.
- Regras do Tormenta20 conferidas pelo Mestre (que tem as paredes):
  - Fora do alcance não ataca; à distância, até o dobro do alcance com −5.
  - Obstáculo ou criatura na linha entre os cantos dos quadrados: cobertura, +5 na Defesa do alvo. Parede no caminho inteiro (cobertura total): não ataca.
  - Atirar em alvo que está em corpo a corpo com alguém do outro lado (incluindo quem atira): −5.
- O teste vai contra a Defesa da ficha do alvo ou da ficha de ameaça: o log diz "Acertou" ou "Errou" e só rola o dano se acertar (crítico também só se acertar). O número da Defesa aparece só para o Mestre. Alvo sem Defesa: o Mestre decide.
- "Rolar sem alvo" e Esc continuam valendo.

### Etapa 23: Cenário, terreno, flanquear e o novo visual
- **Dano com suspense:** o dado de dano sai 1,5 segundo depois do teste de ataque.
- **Aba Cenário** (o Mestre, tecla N) junta as antigas Névoa e Visão. Em cima: as divisórias Névoa, Paredes e portas e Terreno (tecla T), e as chaves Névoa ligada, Cone de visão, Mapa escuro, **Cobertura** e **Flanquear**.
- **Terreno pintado** (clique ou arraste pelos quadrados): os jogadores veem.
  - Terreno difícil: andar custa o dobro (a régua já soma).
  - Água: conta como terreno difícil; nadar pede teste de Atletismo.
  - Cobertura (caixote, muro baixo): +5 na Defesa de quem está atrás, sem tapar a visão.
- **Flanquear (Tormenta20):** atacando corpo a corpo com um aliado também colado no alvo, do lado oposto, +2 no ataque. Não vale à distância. A mira e o log mostram "flanqueando: +2".
- As chaves Cobertura e Flanquear ligam e desligam as duas regras para a mesa toda (parede no caminho inteiro continua impedindo o ataque).
- **Visual novo:** pedra entalhada, ferro velho com ferragens nos cantos e luz de lanterna no que está ativo. Títulos, abas e botões em versalete de crônica (IM Fell English), números em fonte mono (IBM Plex Mono). O log virou a crônica da mesa: cada rolagem é uma página de pergaminho. Atrás do mapa, o poço da megaestrutura.

### Etapa 24: resultado com suspense, dano de verdade e ficha nova
- **Ataque com alvo:** o dado aparece; 1,3 s depois sai "Acertou" ou "Errou"; 1,5 s depois disso, o dano.
- **O dano desconta os PV do alvo na hora:**
  - Ficha de ameaça: a RD segura parte do dano. Token sem ficha para no 0.
  - Ficha de personagem: os PV temporários vão primeiro e os PV podem ficar negativos.
  - O log diz "Orc sofre 3 de dano (RD 2)" e "… e cai!" ao chegar a 0. Quem cai ganha um X vermelho no mapa, visto por todos, mesmo por quem não vê as barras de PV.
- **Raça, classe, origem, divindade e tamanho:** o jogador escolhe uma vez, na criação; depois o campo trava e só o Mestre troca.
- **Ficha nova:**
  - Retrato redondo com selo de nível e barras de XP (do nível atual ao próximo), PV e PM.
  - Abas em grade 3×2.
  - Defesa num escudo e atributos em molduras (toque no nome embaixo para rolar).
  - Seção Visão com alcance, visão no escuro e tocha.

## Rodar no seu computador
Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes das regras, dados, permissões e grade
npm run build    # gera a pasta dist/ para publicar
```

## Publicar de graça
**GitHub Pages (automático):** no repositório, abra *Settings → Pages* e, em *Source*, escolha **GitHub Actions**. A partir daí, cada envio para o branch `main` publica o site em `https://<seu-usuário>.github.io/<repositório>/`.

**Netlify (manual):** rode `npm run build` e arraste a pasta `dist/` para [app.netlify.com/drop](https://app.netlify.com/drop).

## Bom saber
- A conexão usa WebRTC com o servidor gratuito de salas do PeerJS. Algumas redes muito fechadas (empresa, escola) podem bloquear. Se o servidor gratuito ficar fora do ar, dá para usar um próprio: crie um arquivo `.env.local` com `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH` e `VITE_PEER_SECURE`.
- A névoa não envia tokens, marcadores nem os pedaços do mapa que estão cobertos. Os pedaços vão em quadrados de 512 px, então a beirada de uma área revelada pode trazer um pouco a mais do desenho em volta (que continua coberto na tela).
- A Camada do Mestre, as Notas do Mestre, as fichas de NPC e as pistas não mostradas nunca saem do computador do Mestre.
- Magias e poderes começam em branco: o texto dos livros pertence à editora, então cada jogador cadastra os seus.

## Para conferir com o livro
- Régua: diagonais alternam 1,5 m e 3 m (regra herdada do d20).
- Cone: desenhado com a largura final igual ao comprimento (~53°).
- Custo de magia: 1, 3, 6, 10 e 15 PM do 1º ao 5º círculo (dá para mudar em cada magia).
- Carga: 10 espaços + 2 por ponto de Força.
- Bônus de treino: +2, +4 e +6 conforme o nível.

## Para quem programa
```
src/core/   regras e estado, sem tela
  types.ts     formato da campanha e das ações
  reducer.ts   reduce (muda o estado), allowed (permissões), viewFor (o que cada jogador vê)
  net.ts       conexão: o Mestre hospeda, valida e envia só as diferenças (diff.ts)
  dice.ts      rolador de fórmulas
  grid.ts      grade quadrada/hexagonal e distâncias
  rules.ts     perícias, condições, marcadores e cálculos de Tormenta 20
  fog.ts       saber se um ponto está sob a névoa (para não enviar o que está coberto)
  vision.ts    cone de visão cortado pelas paredes
  ambient.ts   sons ambiente gerados com Web Audio
  persist.ts   IndexedDB + exportar/importar .json
src/ui/     telas em React; o mapa usa react-konva
```
Toda mudança passa por `dispatch(ação)`. No Mestre ela é aplicada direto; no jogador, vira um pedido que o Mestre confere com `allowed()` antes de aplicar.
