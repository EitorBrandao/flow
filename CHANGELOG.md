# Changelog

Histórico de versões do Flow. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/),
com uma seção por versão contendo apenas o que foi **Adicionado**, **Alterado** ou **Removido**.

## [0.77.0] - 2026-12-01

### Adicionado

- Reserva por banco: em Ajustes → Bancos, informe o valor que fica sempre parado num banco.
  - O Flow não conta a reserva como dinheiro disponível: o Saldo hoje, a projeção, os gráficos, o saldo por dia do Fluxo e o Simular mostram o saldo menos a reserva.
  - A tela Hoje e o Fluxo mostram quanto está reservado, e a tela Hoje avisa quando um banco fica abaixo da reserva. No modo Avançado, o aviso tem um atalho para a conferência.
  - A conferência não muda: ela continua comparando o total real.

### Alterado

- Os botões de escolha em linha, como Visão, Conferir e Pendentes ou Uma vez, Parcelado e Todo mês, ficaram mais altos e mais fáceis de tocar.

## [0.76.0] - 2026-12-01

### Alterado

- O botão Lançar fica sempre à vista, preso acima da barra de navegação, mesmo com o formulário cheio.
  - Logo acima dele, uma frase diz o que falta preencher.

## [0.75.0] - 2026-11-19

### Adicionado

- Pendentes à vista no Hoje: um card acima do saldo mostra os dois pendentes mais antigos.
  - O botão ✓ confirma num toque; "Ver os N" leva à aba Pendentes.
- Confirmar um pendente agora tem Desfazer por alguns segundos, menos na fatura de cartão.

## [0.74.0] - 2026-11-17

### Alterado

- Toda gravação agora confirma que deu certo, com um aviso curto acima da barra.
  - Vale para lançamentos, conferência de saldo, cartão, cenários e todas as telas de Ajustes.
  - Com uma janela aberta, o aviso sobe para logo acima dela, sem cobrir o conteúdo.
- Botões Cancelar e Fechar com contorno, para a ação principal se destacar.

## [0.73.0] - 2026-11-17

### Alterado

- Confirmações com o visual do app, no lugar da janela do navegador.
  - A janela mostra o que vai ser apagado e o efeito, antes de você confirmar.
- Excluir um lançamento ou descartar um pendente agora é imediato, com Desfazer por alguns segundos.
- Editor de lançamento com a ação principal em azul e Excluir separado, à esquerda.

## [0.72.5] - 2026-11-17

### Alterado

- O mês aparece abreviado em todas as telas: "nov/2026" no Cartão, nas Análises e nos títulos de fatura, como já era no Simular.

## [0.72.4] - 2026-11-17

### Alterado

- No Simular, o período mostra o mês abreviado ("jan", "fev"), o seletor do ano fica mais estreito e os campos de "de" e "até" ficam alinhados.

## [0.72.3] - 2026-10-22

### Alterado

- Nova compra do cartão avisa o que falta ao tocar em Salvar.
  - Mostra "Digite um valor para salvar." ou "Escolha uma categoria para salvar.", uma frase por vez.

## [0.72.2] - 2026-10-21

### Alterado

- As conferências de saldo e de fatura dizem "falta inserir no Flow" e "sobra no Flow", para deixar claro que o ajuste é dentro do app.

## [0.72.1] - 2026-10-19

### Alterado

- Leitura de comprovante entende mais modelos de maquininha
  - Lê comprovantes em que o valor e as parcelas ficam em linhas separadas, como "03X SEM JUROS DE"
  - Quando duas leituras do total divergem sem desempate, deixa o campo em branco em vez de chutar

## [0.72.0] - 2026-10-19

### Adicionado

- Comprovante: o Flow aprende a categoria de cada estabelecimento pelo CNPJ.
  - Na próxima compra no mesmo CNPJ, a categoria já vem marcada, para você conferir.
  - Filiais da mesma empresa valem como uma só.
  - O CNPJ lido é conferido pelos dígitos verificadores, para não aprender um número errado.
  - A tabela fica só no seu aparelho e entra no backup.
- Comprovante de débito e de crédito à vista passam a ser lidos, mesmo sem a linha "TOTAL".
- Comprovante: quando o texto antes do CNPJ é a atividade da loja (por exemplo, "COM ALIMENTOS"), o nome do estabelecimento vem da primeira linha do topo do papel.

## [0.71.0] - 2026-10-17

### Adicionado

- Aviso de nova versão
  - Depois de uma atualização, aparece por 2 segundos acima do + o aviso "Nova versão atualizada · Ver atualizações".
  - Tocar no aviso abre a tela Versão, em Ajustes.

## [0.70.3] - 2026-10-17

### Alterado

- Leitura de comprovante mais rápida e mais certeira
  - O app acha o papel na foto e lê só ele, sem a mão e o fundo
  - O motor de leitura sobe enquanto você tira a foto
  - A leitura para sozinha quando o valor já está confirmado
  - O total sai certo mais vezes, mesmo quando o zero é lido como 6, 8 ou 9

## [0.70.2] - 2026-10-16

### Alterado

- O campo de valor da compra no cartão mostra valores acima de mil reais sem cortar os centavos.
- O botão "Anexar nota fiscal" não encosta mais nos botões de categoria.

## [0.70.1] - 2026-10-16

### Alterado

- Leitura de comprovante mais precisa
  - O app endireita a foto e recorta o comprovante antes de ler
  - Valor, parcelas e descrição saem certos mais vezes, mesmo com a foto torta
  - Sem certeza da data, o app deixa a de hoje

## [0.70.0] - 2026-10-16

### Adicionado

- Leitura de comprovante de maquininha na tela Adicionar
  - O botão "Comprovante" lê a foto e preenche valor, data, parcelas e descrição da compra no cartão
  - A leitura roda no aparelho; a foto não é guardada
  - O botão "Ler nota fiscal" passou a se chamar "Nota fiscal"

## [0.69.0] - 2026-10-14

### Adicionado

- Transferência entre boxes, em Hoje → Conferir
  - O botão "Transferir entre boxes" move dinheiro de uma box para outra, com o banco de cada lado quando a box tem bancos
  - Aparece o saldo de cada banco antes e depois, e um aviso de que o saldo somado da casa não muda
  - No Fluxo, a saída e a entrada aparecem cada uma na sua box, e ao tocar numa delas o resumo mostra de onde saiu e onde entrou
  - Fica fora dos totais de ganhos e gastos de Análises

## [0.68.0] - 2026-10-11

### Alterado

- A busca do Fluxo olha todo o período, não só os últimos 14 dias, e mostra quantos resultados achou.
- A busca ignora maiúsculas e acentos ("cafe" acha "Café") e acha o valor com ou sem ponto de milhar ("1234" acha R$ 1.234,56). Vale no Fluxo, na aba Cartão e na fatura aberta pela busca.
- O botão Voltar do celular fecha a folha aberta (fatura, edição, detalhes) em vez de sair do app.
- Na aba Cartão, ao filtrar por uma categoria do resumo, os Lançamentos mostram "Só a categoria ..." com o botão Limpar.
- A busca do Fluxo também acha pelos selos que a linha mostra: "previsto", "cenário" e "estorno".
- O campo de busca passa a abrir o teclado com a tecla de busca.

## [0.67.0] - 2026-10-11

### Alterado

- "Ver fatura completa na aba Cartão" agora abre o cartão e o mês da fatura que você estava vendo.
  - Antes, a aba Cartão abria sempre no primeiro cartão, no mês atual.
  - Vale para a folha da fatura no Fluxo e para a folha por categoria nas Análises.
- O link "Ver fatura completa" subiu para o cabeçalho da folha, sob o total, e fica sempre à vista, mesmo numa fatura longa.
- Fatura aberta a partir de uma busca no Fluxo: as compras que bateram sobem para o grupo "Encontrado na busca", em destaque.
  - A aba Cartão abre em Lançamentos, com a busca já preenchida.
- A busca do Fluxo passa a achar compras da fatura também pela data, como já fazia a aba Cartão.

## [0.66.1] - 2026-10-08

### Alterado

- Quem tinha duas boxes casa, por ter mesclado um backup, passa a ter uma só
  - O app junta as duas ao abrir, sem perder lançamento, categoria nem cenário
- No Simular, Novo cenário vira um botão
  - O campo do nome só aparece depois do toque, com Criar e Cancelar
- Modo Simples mais enxuto
  - Com o Cartão no Simples, o botão + só oferece Lançamento: somem a Compra no cartão, o Ler nota fiscal e os atalhos de cartão
  - Na lista do Fluxo no Simples, o lançamento não mostra mais o nome do banco

## [0.66.0] - 2026-10-08

### Alterado

- O modo Simples ou Avançado agora vale por box
  - Cada box, e a visão casa, tem os seus modos. Troque a box no topo para ver e mudar os dela, em Ajustes, Modo de uso.
  - Quem já usava o app continua com os mesmos modos em todas as boxes, até mudar.

## [0.65.3] - 2026-10-08

### Alterado

- Mesclar um backup num app novo não cria mais uma segunda box casa
  - Os lançamentos, categorias e cenários da casa do backup passam para a casa deste aparelho
- Acertos no modo Simples
  - No Cartão, Remover valor pede confirmação, e tocar duas vezes em Salvar fatura ou em Remover valor não repete a ação
  - No Simular, se Guardar falhar, a tela avisa e deixa tentar de novo
  - O aviso de fatura vencida sem compras diz que o valor entrou depois do vencimento, em vez de falar de compras
  - Simular e jogar a simulação fora não faz mais o rodapé de Hoje avisar que há mudanças sem backup

## [0.65.2] - 2026-10-08

### Alterado

- Simular e Importar mais claros
  - Sem cenário ligado, a tabela do Simular mostra só o saldo real, em duas colunas
  - Um cenário sem itens não mostra a tabela de impacto, e o formulário de item novo abre pelo botão Adicionar item
  - Importar e conferir, com a casa no topo, pede a box de destino antes de mostrar a conferência

## [0.65.1] - 2026-10-08

### Alterado

- O aviso de lançamento repetido e o de compra repetida ficam mais precisos
  - Só avisam quando a categoria também é a mesma, além do valor, da data e da box (ou do cartão)
  - Dois gastos diferentes de mesmo valor no mesmo dia, em categorias diferentes, deixam de perguntar à toa

## [0.65.0] - 2026-10-08

### Adicionado

- Aviso ao salvar uma compra no cartão igual a outra já registrada.
  - O Flow pergunta "Compra repetida?" antes de salvar.
  - Vale quando o cartão, a data, o valor total e o número de parcelas coincidem.
  - Cancelar volta ao formulário; Salvar mesmo assim grava.
  - Editar uma compra existente não pergunta.

## [0.64.0] - 2026-10-08

### Adicionado

- Aviso ao lançar um valor igual a outro do mesmo dia.
  - O Flow pergunta "Lançamento repetido?" antes de salvar.
  - Vale quando o valor, a data, a box e o tipo (gasto ou ganho) coincidem.
  - Cancelar volta ao formulário; Lançar mesmo assim salva.

## [0.63.2] - 2026-10-05

### Alterado

- Simular avisa o primeiro dia em que o saldo fica negativo
  - Antes o aviso olhava só o saldo do fim de cada mês e podia dizer "o saldo segue positivo" quando o gráfico já mostrava saldo negativo no meio do mês
  - O aviso e o resumo de cada cenário agora mostram a data, por exemplo "o saldo fica negativo em 10/10/2026"

## [0.63.1] - 2026-10-03

### Alterado

- Gráfico em tela cheia: o saldo grande e a variação do dia mostram só o real, sem misturar o cenário
  - Com cenário ligado, o saldo com cenário aparece numa linha azul abaixo da data
  - Os lançamentos dos cenários ficam numa seção própria do cartão do dia, com o nome do cenário

## [0.63.0] - 2026-10-03

### Alterado

- Gráfico de saldo: com cenário ligado, o menor e o maior saldo aparecem separados — uma linha para o real e outra para o cenário
  - Em tela cheia, o menor saldo de cada linha ganha uma linha de referência na cor da série

## [0.62.1] - 2026-10-02

### Alterado

- O app procura uma versão nova toda vez que abre e toda vez que volta para a tela

## [0.62.0] - 2026-10-02

### Alterado

- Gráfico do Fluxo mais fácil de usar
  - Em tela cheia, arrastar com um dedo move o período; tocar escolhe um dia; segurar e arrastar mostra o saldo de cada dia
  - Uma linha azul marca o dia escolhido, e um cartão mostra quanto o saldo mudou nesse dia e os maiores lançamentos
  - Atalhos de período (30 dias, 90 dias, 1 ano, Tudo) e botão Hoje
  - A área abaixo de zero fica em vermelho, no card e em tela cheia
  - Valores de referência no gráfico e marca no maior degrau, com o nome do lançamento
  - O card do Fluxo mostra o saldo de hoje; o menor e o maior saldo dizem se valem para o período inteiro ou só para o trecho visível
  - As datas de tela cheia mostram o ano

## [0.61.1] - 2026-10-02

### Alterado

- Tela de erro com saída
  - Quando o app deixado aberto em segundo plano pede uma parte que uma atualização já trocou (por exemplo o gráfico do Fluxo), o Flow recarrega sozinho em vez de ficar com a tela preta
  - Se o erro continuar, aparece "Algo deu errado" com o botão Recarregar; os dados continuam salvos

## [0.61.0] - 2026-10-01

### Alterado

- Com casa no topo, Bancos pede para escolher uma box.
- Ao importar um extrato com casa no topo, nenhuma box vem marcada como destino.
- Cada cenário do Simular só existe na visão em que foi criado: a casa ou uma box.
  - O gráfico e a projeção de cada visão somam só os cenários dela.
  - Os cenários que já existiam passaram a ser da casa.
- Com casa no topo, Hoje → Conferir faz uma conferência por box.
  - Box com bancos mostra os bancos; box sem bancos mostra o saldo da própria box.
  - A diferença só aparece quando toda box tem saldo informado.

## [0.60.0] - 2026-10-01

### Alterado

- Com casa no topo, Categorias, Categorias do cartão, Cartões, Assinaturas e Recorrências pedem para escolher uma box.
  - Antes, Recorrências dizia "Nenhuma recorrência nesta box" na casa, e as outras telas mostravam só o que está na box casa.
- Na visão casa, Análises junta as categorias de mesmo nome e tipo numa linha só.
  - A comparação ignora maiúsculas, acentos e espaços nas pontas.
  - Ao tocar na linha, cada lançamento mostra a box de origem.

## [0.59.0] - 2026-10-01

### Adicionado

- Modo simples e avançado: cada tela (Hoje, Fluxo, Cartão, Análises e Lançar) tem o seu modo, em Ajustes › Sobre o app › Modo de uso
  - O app novo começa no modo Simples; quem já usa o app continua no Avançado
  - O modo Simples mostra o essencial: um só campo de saldo em Hoje, lançamento em poucos toques, fatura do cartão com um campo e Análises só do mês
  - Em Fluxo › Simular, o modo Simples traz um "E se eu gastar…" rápido; "Guardar" leva a simulação para o Simular do modo Avançado
  - Trocar de modo não apaga nenhum dado
  - A versão do app aparece direto no botão "Versão", em Sobre o app

## [0.58.0] - 2026-10-01

### Alterado

- A aba Cartão mostra uma fatura por vez, com um seletor de cartão.
  - Na visão casa, cada opção traz o nome da box.
- Na visão casa, cada lançamento mostra a box de origem.
  - Vale para os Pendentes da Hoje e para a lista do Fluxo; a busca do Fluxo acha pelo nome da box.
- O card Saldo hoje da casa mostra o saldo de cada box.
- Com casa no topo, o Lançar pede a box de quem pagou e grava nela.
  - A box casa não recebe mais lançamento novo por essa tela; o que já estava nela, e as recorrências e os cenários criados com casa no topo, continuam contando.

## [0.57.0] - 2026-10-01

### Adicionado

- Fluxo › Simular tem seletor de período, de qualquer mês até 5 anos à frente.
  - Escolha o mês e o ano do início e do fim, ou ande um mês por vez com as setas.
  - O período vai de 1 a 60 meses. O início nunca fica antes do mês atual.
  - Além do fim do ano que vem, a tabela repete as recorrências, mas não inclui faturas de cartão. A tela avisa quando isso acontece.

### Alterado

- Fluxo › Simular: as tabelas mostram 12 meses de altura e rolam para os demais.
  - O cabeçalho e a coluna do mês ficam fixos ao rolar.
  - Vale para a tabela de cenários ligados e para a de cada cenário.
  - O botão "Tabela por mês" minimiza e reabre cada tabela. O resumo continua visível.

## [0.56.0] - 2026-10-01

### Alterado

- Análises: mais espaço entre a legenda das barras e a primeira categoria
- Botões desabilitados agora parecem desabilitados, em todas as telas
- Ajustes, Boxes: a box que o app abre ganha o selo "padrão", mesmo sem você ter escolhido uma
- Ajustes, Boxes: o exemplo do campo de nome deixou de sugerir nome de banco
- Ajustes, Cartões: o formulário avisa em qual box o cartão será criado, como já faz o de Bancos
- Hoje, Conferir: os campos de saldo por banco têm o mesmo estilo dos outros campos
- Saldo positivo em verde mais claro, com contraste melhor sobre o fundo escuro
- Lançar: a confirmação "Lançado ✓" agora é verde, não âmbar
- Fluxo, Hoje e Recorrências: a linha do lançamento não repete mais a categoria quando a nota tem o mesmo texto
- Hoje, Conferir: o botão "Transferir entre bancos" fica abaixo da lista e substitui o ↔ de cada linha
- Hoje, Conferir: o formulário de transferência mostra o saldo calculado de cada banco
- Hoje, Conferir: não deixa transferir de um banco para ele mesmo
- Hoje, Conferir: depois de transferir, o resumo mostra o saldo de cada banco, antes e depois

## [0.55.0] - 2026-10-01

### Adicionado

- Importar e conferir lê a fatura do cartão Nubank em CSV.
  - A data da compra das parcelas antigas é estimada pelo número da parcela, e dá para corrigi-la antes de confirmar.
  - A parcela casa com a compra já cadastrada mesmo sem a data exata.

### Alterado

- Na conferência, "Corrigir total" passou a se chamar "Corrigir compra".

## [0.54.1] - 2026-09-30

### Alterado

- Conferência da fatura do cartão não repete mais os campos ao trocar de mês.
  - Acontecia em cartões que fecham no dia 1: cada troca de mês empilhava mais um campo "Valor no app do banco".

## [0.54.0] - 2026-09-30

### Alterado

- Resumo da conferência mostra o valor somado de cada estado, abaixo da contagem
  - As pílulas ficam em duas colunas: confere e interno, sobra e novos
  - Previsto e divergente só aparecem quando há itens nesses estados

## [0.53.0] - 2026-09-30

### Alterado

- Conferência guarda o arquivo e as decisões ao trocar de aba
  - O menu de Ajustes mostra "Conferência em andamento" em Importar e conferir
  - Só confirmar ou escolher outro arquivo apaga o que foi guardado
- Fatura com dois blocos no mesmo cartão é conferida como uma só
  - Acaba com as "sobras" falsas e com as linhas que ficavam no topo ao filtrar
- Botão Confirmar da conferência não deixa mais texto aparecer atrás nem abaixo da mensagem

## [0.52.0] - 2026-09-30

### Alterado

- O menu de Ajustes agora tem 5 grupos: Contas, Planejamento, Cartão, Dados e Sobre o app
  - Toque num grupo para ver as telas dele; o botão "‹" no topo volta um nível

## [0.51.0] - 2026-09-30

### Adicionado

- Cada lançamento agora pode ficar num banco.
  - Em Lançar e em Editar lançamento, o campo Banco vem marcado no banco padrão da box, e você troca em cada lançamento.
  - As recorrências também escolhem o banco, e a fatura de cada cartão sai do banco do cartão.
  - Em Ajustes, Bancos, você escolhe o banco padrão, e o saldo de cada banco passa a somar os lançamentos feitos depois do saldo informado.
  - No Fluxo e nas Análises, um filtro mostra só os lançamentos de um banco, ou os que não têm banco.
- A transferência entre bancos deixa de mexer no saldo informado: o saldo de cada banco muda pelos dois lançamentos da transferência.

## [0.50.3] - 2026-09-30

### Alterado

- Análises: com um período de mais de 12 meses, o Comparativo e as Categorias do cartão deixam de mostrar a coluna "ano anterior", que se sobrepunha ao próprio período.

## [0.50.2] - 2026-09-30

### Alterado

- Análises: tocar na categoria de um cartão num mês em que o valor pago difere da fatura abre os lançamentos que somam o valor mostrado, em vez da fatura.
  - Vale para pagamento parcial, compra lançada depois e pagamentos registrados à mão ou vindos de antes do cartão.
  - Um link no fim leva à fatura do mês, com o total dela.

## [0.50.1] - 2026-09-30

### Alterado

- Textos mais claros para quem chega agora
  - Hoje → Conferir explica para que serve o saldo real, e Pendentes explica quais previstos aparecem
  - Simular ganha uma legenda para Com, Sem e Diferença, e explica o que é um cenário
  - O gráfico do Fluxo diz o que é a linha pontilhada e como ver o saldo de cada dia
  - Bancos e Importar e conferir ficam mais diretos: o segundo avisa que só lê Nubank e Santander
- Cartão mais fácil de configurar
  - Cadastrar cartão leva direto a Ajustes → Cartões, também a partir de Categorias e Assinaturas do cartão
  - A compra no cartão sem categoria diz onde criá-la
  - O botão da nota fiscal no Adicionar agora mostra o texto Ler nota fiscal
- Esc fecha a folha aberta, sem fechar a que está por baixo

## [0.50.0] - 2026-09-30

### Adicionado

- Análises por período: além do mês, os últimos 12 meses, um ano inteiro ou um intervalo livre de até 24 meses.
  - Resumo com a média por mês, e Comparativo com o período anterior e o mesmo período do ano anterior.
  - Tocar numa categoria mostra uma barra por mês; tocar num mês abre os lançamentos daquele mês.

### Alterado

- Nova box agora pede o saldo do banco e a data do saldo, com uma frase explicando a regra
- Lançar mostra em qual box o lançamento vai e avisa quando a data já está dentro do saldo da box
- Depois de criar as categorias sugeridas, o app oferece fazer o primeiro lançamento
- A box casa explica para que serve
- O aviso de backup em Hoje só aparece depois do primeiro lançamento
- O seletor de mês das Análises e do Cartão fica preso sob a barra do topo ao rolar a tela.

## [0.49.1] - 2026-09-28

### Alterado

- No card Categorias do cartão, em Análises, as categorias agora vêm do maior para o menor valor no mês, como no resumo da fatura na aba Cartão.

## [0.49.0] - 2026-09-28

### Adicionado

- Card Categorias do cartão em Análises: cada categoria do cartão no mês da fatura, no mês anterior, no mesmo mês do ano passado e na média de 3 meses.
  - Com mais de um cartão, cada um vem num bloco com o nome dele.
  - Tocar no nome da categoria mostra os últimos 6 meses dela em barras, com a média.

### Alterado

- Valores zerados agora têm o mesmo tamanho e o mesmo peso dos outros valores da coluna ou da lista, em todas as telas.
  - Nas tabelas, cada valor termina na mesma linha vertical do título da sua coluna.
  - Nas tabelas com a primeira coluna fixa, o valor que rola por baixo dela não aparece mais como um fiapo colorido na borda.
- No resumo por categoria da fatura (aba Cartão e folha da fatura em Análises), a cor do subtotal segue o efeito no saldo: vermelho para gasto, verde quando os estornos superam os gastos, sem cor quando zera.

## [0.48.0] - 2026-09-27

### Adicionado

- Simular volta como terceira opção do Fluxo: crie cenários de gastos e ganhos futuros e veja o saldo mês a mês.
  - Cada cenário tem itens de uma vez, parcelados ou todo mês.
  - A tabela mostra o saldo com e sem os cenários, e a diferença.
  - Um aviso diz o mês em que o saldo fica negativo.
  - Lançamento de cenário não pode ser confirmado: para trazê-lo aos dados reais, use "Tornar real".

## [0.47.0] - 2026-09-27

### Alterado

- Lançamentos, diferenças e sobras aparecem sem "+" nem "−": a cor diz o sentido.
  - Verde entra ou sobra, vermelho sai ou falta.
  - Saldo abaixo de zero continua com o "−", porque é um saldo, não um gasto.
  - Saldos usam o verde-escuro do Fluxo; lançamentos e diferenças, o verde-claro.
  - Estorno aparece com o rótulo "estorno", na cor do seu efeito no saldo.

## [0.46.0] - 2026-09-25

### Adicionado

- Orçamento de viagem: informe, se quiser, quanto pretende gastar, em Ajustes → Viagens.
  - Ao lançar um gasto ou uma compra no cartão durante a viagem, a tela mostra quanto já foi gasto, de quanto, e quanto falta, em verde; ou quanto passou, em vermelho, com um alerta.
  - Enquanto você digita, a linha já soma o valor ("Com este gasto:").
  - Conta só o que já aconteceu: lançamentos efetivos e compras no cartão, pelo valor cheio.
  - A lista de Ajustes → Viagens mostra a mesma linha em cada viagem com orçamento.

### Alterado

- Ganho marcado numa viagem, como um reembolso, não conta mais como gasto nos totais de viagem das Análises.

## [0.45.0] - 2026-09-24

### Alterado

- Wiki mais fácil de navegar.
  - O índice fica sempre à mão, numa barra no topo que mostra o capítulo e a seção em que você está.
  - O índice lista as seções do capítulo aberto; um toque leva direto a elas.
  - A busca mostra o capítulo, a seção e um trecho com o termo destacado.
  - Trocar de capítulo pelo índice abre o capítulo novo no topo.
- Texto da wiki mais direto, na língua das telas do app.
  - Os detalhes técnicos (nomes de campo, regras internas) foram para o capítulo Código e versão.
  - Corrigidas explicações que não batiam com o app: desativar uma recorrência, backup de versão mais nova, número de cartões ativos por box.

## [0.44.0] - 2026-09-24

### Alterado

- Pagar a fatura por um valor menor agora pergunta o que acontece com o que sobrou.
  - Mês seguinte, já marcado: a sobra vai inteira para a próxima fatura, com o valor preenchido para você somar os juros do banco.
  - Parcelei: informe as parcelas, como antes.
  - Não volta: para desconto ou estorno; a tela avisa que o valor sai da projeção.
- Corrigir uma fatura cujo restante já foi lançado mostra quanto já está na próxima fatura e não lança de novo.
- Pagar mais que a fatura mostra um aviso com o valor a mais.

## [0.43.0] - 2026-09-24

### Adicionado

- Hoje → Conferir mostra o total calculado no Flow antes da diferença.
  - Dá para ver os dois lados da conta: o valor informado e o saldo do app.
  - A linha aparece mesmo antes de você informar um valor.

### Alterado

- O valor da diferença, na conferência de saldo e na da fatura, aparece só em cor, sem o fundo.
  - O fundo cobria a linha de baixo quando o texto quebrava.

## [0.42.2] - 2026-09-24

### Alterado

- Corrigido: tocar duas vezes rápido ao salvar uma assinatura, registrar um parcelamento de fatura ou aplicar uma conferência por extrato podia criar a mesma categoria duas vezes ("Assinaturas", "Parcelamento" ou "A classificar").

## [0.42.1] - 2026-09-24

### Alterado

- A wiki agora explica as viagens.
  - O que são, como cadastrar em Ajustes, como marcar um gasto em Lançar e em Nova compra, e onde aparecem nas Análises.
- A wiki avisa que um previsto futuro de recorrência ou de fatura, apagado pelo Fluxo, volta na próxima materialização.
  - Para mudar de vez, é preciso editar a regra.

## [0.42.0] - 2026-09-24

### Alterado

- Hoje: novo link "Ver gráfico completo na aba Fluxo →" sob o mini-gráfico, que abre o Fluxo direto na aba Gráfico
- Fluxo: filtrar um dia anterior ao início da projeção agora diz quando ela começa

## [0.41.0] - 2026-09-24

### Alterado

- Avisos de campo faltando no mesmo lugar em todas as telas: logo abaixo dos botões.
  - Cartões, Recorrências, Assinaturas e Categorias passam a dizer o que falta, em vez de não fazer nada.
  - Apagar o nome de uma box e salvar agora avisa, em vez de voltar calado ao nome antigo.
  - Vale também para editar lançamento, escanear nota, anexar nota à compra e conferir bancos.
- Tocar no lápis leva direto ao primeiro campo do item aberto.
- Apagar a descrição de uma assinatura e salvar agora remove a descrição, também das compras futuras na fatura.
- Boxes e Bancos: saldo e data do saldo em linhas separadas, e o valor não aparece mais cortado no celular.
- Cartão: cada cartão abre com o nome dele num título, acima do seletor de mês; o card mostra só "Fatura".

## [0.40.0] - 2026-09-24

### Alterado

- Gasto e Ganho se escolhem do mesmo jeito em Lançar, Recorrências e Categorias: pelas pílulas, como Box e Cartão.
- Os mesmos textos em todas as telas de cadastro.
  - Recorrências e Assinaturas dizem "Desativar", como Cartões, em vez de "Pausar".
  - A lista de Recorrências, Cartões e Bancos se chama "Nesta box"; a de Viagens, "Cadastradas".
  - O grupo de categorias arquivadas se chama "Arquivadas".
  - Assinaturas do cartão e Backup e restauração têm o mesmo nome no menu e no título da tela.
- Escolher arquivo, no Backup e no anexo da nota fiscal, usa o botão "Escolher arquivo" do app, igual ao de Importar e conferir.
- A caixa de marcação fica na mesma linha do texto: "Marcar como previsto", "Viagem", "Esta box tem saldo próprio" e "Saldo informado".
- A tela Lançar e a aba Cartão sem cartão não repetem o título do topo.
- A tela Lançar não mostra "Digite um valor." antes de você começar a preencher.
- Análises
  - O resumo de assinaturas mostra o subtotal de cada cartão, como a lista de lançamentos de uma categoria.
  - Viagem sem gasto mostra o total na cor normal, não em vermelho, como a fatura sem gasto.
  - O comparativo mostra o mês abreviado no cabeçalho da coluna (out/2026).

## [0.39.0] - 2026-09-23

### Alterado

- Janelas abertas por cima da tela tomam o toque só para si.
  - Enquanto a janela está aberta, a tela de trás não rola nem recarrega sem querer.
  - Vale para as janelas que sobem de baixo, o gráfico em tela cheia e o índice da wiki.
- Fechar a janela que sobe de baixo ficou mais fácil.
  - Dá para puxar para baixo pelo título ou pelo próprio conteúdo, quando ele já está no começo, além da barrinha do topo.

## [0.38.1] - 2026-09-23

### Alterado

- Arrastar para reordenar categorias volta a funcionar no celular.
  - Vale para as categorias de Ajustes e para as categorias do cartão.

## [0.38.0] - 2026-09-23

### Alterado

- As telas de cadastro em Ajustes passam a funcionar do mesmo jeito.
  - O formulário de cima serve para criar; para editar, toque no lápis do próprio item.
  - O item abre ali mesmo, com Cancelar e Salvar à direita.
  - Os campos ocupam a largura toda da tela.
  - Nova box fica no topo da tela, como nas outras.

## [0.37.0] - 2026-09-23

### Adicionado

- A aba Cartão avisa quando a fatura não bate com o Fluxo.
  - Fatura vencida cujas compras foram todas lançadas depois do vencimento: o aviso explica que ela ficou de fora do Fluxo.
  - Fatura paga que recebeu compra depois do pagamento: o aviso mostra quanto não chegou no Fluxo e leva direto à correção do valor pago.
  - A folha que abre ao tocar na fatura no Fluxo mostra o mesmo aviso.

## [0.36.2] - 2026-09-23

### Alterado

- No gráfico do Fluxo, quando o período passa de um ano para outro, as datas das pontas mostram o ano.
  - O mínimo e o máximo descem para a linha de baixo, para caber em celular estreito.
- Na compra no cartão, "Parcelas já pagas" só aparece com 2 parcelas ou mais.

## [0.36.1] - 2026-09-23

### Alterado

- O gráfico da tela Hoje e do Fluxo mostra o menor saldo real do período em "mín", em vez de R$ 0,00.
  - Vale também para o "máx" quando todo o período fica no negativo.
- Valores negativos aparecem com o mesmo sinal de menos em todas as telas, inclusive a sobra das Análises.
- Os percentuais das Análises usam vírgula decimal, como o resto do app.

## [0.36.0] - 2026-09-23

### Alterado

- A fatura do cartão aparece do mesmo jeito em todas as telas.
  - O cabeçalho mostra o cartão, o mês por nome, o total e as datas de fechamento e vencimento com o ano.
  - O resumo por categoria aparece mesmo quando a fatura tem uma categoria só.
  - Fatura sem gasto mostra o total na cor normal, não em vermelho.
- Análises e Cartão trocam de mês com as mesmas setas, e o mês aparece por nome.

## [0.35.2] - 2026-09-23

### Alterado

- Telas mais consistentes entre si.
  - As sheets do botão "+" (Adicionar, Nova compra, Escanear nota) usam o mesmo tamanho de título das outras sheets.
  - A conferência de saldo em Hoje só diz "Bate certinho" com diferença zero, igual à conferência da fatura: um centavo já aparece como diferença.
  - Datas no formato DD/MM/AAAA em Hoje (conferido em), Recorrências, Assinaturas e Boxes; na tabela Comparativo de Análises, o mês aparece como MM/AAAA.
  - Na lista do Fluxo, o valor de cada lançamento aparece sem "+" nem "−", como nas outras telas; a cor continua dizendo se é ganho ou gasto.

## [0.35.1] - 2026-09-23

### Alterado

- Depois de mesclar um backup, a tela Hoje passa a avisar que há mudanças não salvas em backup.
  - Antes, mesclar marcava tudo como salvo, mesmo com mudanças que nunca foram copiadas.
  - Substituir tudo continua sem aviso: os dados passam a ser exatamente os do arquivo.

## [0.35.0] - 2026-09-23

### Alterado

- A tela Hoje mostra sempre, embaixo do saldo, há quanto tempo foi o último backup.
  - Fica âmbar quando há mudanças sem backup, e vermelho quando o último backup tem 7 dias ou mais, ou nunca foi feito.
  - Tocar leva direto para Ajustes → Backup.
  - Substitui o aviso que só aparecia no topo depois de 7 dias.
- Ajustes → Backup mostra há quanto tempo foi o último backup, com a data e a hora entre parênteses.

## [0.34.0] - 2026-09-23

### Adicionado

- A wiki agora tem links: um toque leva a outro capítulo ou a uma seção dele
  - Termos do glossário ficam com sublinhado pontilhado e mostram a definição logo abaixo, sem sair do capítulo

## [0.33.0] - 2026-09-23

### Alterado

- No Fluxo, filtrar por data mostra o saldo do dia escolhido mesmo quando não há lançamento nele.
  - Num período, aparecem sempre o primeiro e o último dia.
  - Cada dia futuro filtrado mostra a diferença em relação a hoje, em verde ou vermelho.
  - Um dia depois do fim da projeção mostra um traço e até quando a projeção vai, em vez de R$ 0,00.
- Na tela Hoje, a variação dos próximos 28 dias passa a usar sinal (+ ou −) no lugar da seta.

## [0.32.3] - 2026-09-22

### Alterado

- A conferência da fatura do cartão usa as mesmas frases da conferência de saldo: "Diferença:" seguido do valor, "falta inserir no cartão" ou "sobra no cartão", e "Bate certinho." quando fecha.

## [0.32.2] - 2026-09-22

### Alterado

- Na aba Conferência da fatura do cartão, a diferença entre o banco e os itens agora tem cor e sinal.
  - Vermelho e negativo quando falta lançar algum gasto no cartão.
  - Verde e positivo quando os itens somam mais que o banco.

## [0.32.1] - 2026-09-22

### Alterado

- Na aba Conferir da tela Hoje, a diferença entre o banco e o app agora tem cor e sinal.
  - Vermelho e negativo quando falta lançar algo no app.
  - Verde e positivo quando sobra algo no app.

## [0.32.0] - 2026-09-20

### Adicionado

- Conferência por extrato: tocar numa pílula do resumo filtra a lista por aquele estado.
  - Tocar de novo na mesma pílula mostra todos os itens.
  - O botão de confirmar continua aplicando a lista inteira, filtrada ou não.

### Alterado

- Conferência da fatura: o passo de destino mostra só os cartões da box selecionada.
- Conferência da fatura: lançamentos comuns da box não aparecem mais como sobra.
  - A sobra de uma fatura olha só as compras daquele cartão; a de um extrato de conta, só os lançamentos da box.

## [0.31.4] - 2026-09-19

### Alterado

- Conferência por extrato: lançamentos que você já tinha feito à mão passam a ser reconhecidos na fatura, mesmo com descrição diferente da do banco.
  - Compra parcelada já lançada é reconhecida pela parcela da fatura e não aparece mais como nova.
  - A leitura da fatura em PDF considera só o detalhamento das compras: some o cartão repetido da primeira página e caem as linhas ignoradas.
  - Compras do começo do ciclo não recebem mais o aviso de ano incerto.
  - Quando um item casa só por valor e data, com descrição diferente, ele avisa para você conferir se é o mesmo lançamento.

## [0.31.3] - 2026-09-19

### Alterado

- Conferência por extrato: a tela mostra quais linhas do arquivo não foram reconhecidas.
  - O "Copiar texto extraído" aparece sempre que alguma linha fica de fora ou nada é reconhecido.
  - Compra parcelada antiga na fatura não faz mais lançamentos de meses anteriores aparecerem como sobra.

## [0.31.2] - 2026-09-19

### Alterado

- Conferência por extrato: a fatura em PDF do Santander passa a ter os lançamentos reconhecidos.
  - Quando nada é reconhecido, a tela mostra quantas linhas ficaram de fora e oferece "Copiar texto extraído", para diagnóstico.

## [0.31.1] - 2026-09-19

### Alterado

- Conferência por extrato: ler a fatura em PDF de novo, pelo botão "Trocar", não dá mais erro.
  - Um erro ao ler o arquivo agora aparece em português, com o detalhe técnico junto.

## [0.31.0] - 2026-09-18

### Adicionado

- Conferência por extrato, em Ajustes: envie o extrato da conta em CSV (Nubank) ou a fatura em PDF (Santander), e o app compara cada linha com o que você já lançou.
  - Cada item aparece em ordem de data, marcado como confere, previsto, divergente, novo, sobra ou interno.
  - Nada é gravado até você revisar a lista e confirmar.
  - Compra parcelada na fatura é remontada como a compra original, e as parcelas futuras voltam a aparecer na projeção.
  - O pagamento da fatura dá baixa na fatura prevista, em vez de virar compra.
  - Aplicação e resgate da caixinha do Nubank não entram no fluxo de caixa.
  - Lançamentos novos entram em "A classificar", para você reclassificar depois.

## [0.30.0] - 2026-09-18

### Adicionado

- Botão "Bloquear"/"Permitir" em cada cartão, em Ajustes → Cartões.
  - Um cartão bloqueado não aparece mais no menu Adicionar → "Compra no cartão".
  - A fatura e as assinaturas do cartão continuam funcionando normalmente — é útil para um cartão que só existe para receber assinaturas.
  - É independente de "Ativar"/"Desativar", que continua desligando o cartão por completo.

## [0.29.0] - 2026-09-17

### Adicionado

- Transferir saldo entre bancos da mesma conta, direto na Hoje → Conferir.
  - Aparece o botão ↔ em cada banco quando a conta tem dois ou mais cadastrados.
  - Ajusta o saldo dos dois bancos na hora, sem precisar conferir os dois separadamente.
  - Aparece no Fluxo como uma saída e uma entrada, mas não conta como ganho ou gasto em Análises.
  - Dá pra ver o detalhe e excluir a transferência clicando nela no Fluxo.

## [0.28.0] - 2026-09-08

### Adicionado

- Itens da nota fiscal na compra do cartão.
  - Anexe o XML da NFC-e a uma compra, nova ou já salva, e veja a lista de produtos com valor e percentual do total.
  - A lista vem do maior para o menor valor; quando a soma dos itens não fecha com a compra, uma linha final mostra a diferença.
  - O valor e a data da compra nunca mudam ao anexar a nota.
  - Só os itens ficam guardados, nunca o arquivo XML; excluir a compra apaga a nota junto.

## [0.27.0] - 2026-09-03

### Adicionado

- Ajuste excepcional do dia de fechamento de uma fatura.
  - Fica na aba Conferência da fatura, logo abaixo da conferência de valor.
  - Vale só para o mês daquela fatura — o dia de fechamento padrão do cartão não muda.

## [0.26.0] - 2026-08-31

### Adicionado

- Compra no cartão a partir da nota fiscal: escaneie o QR-code da NFC-e, busque o XML fora do app e volte com ele para pré-preencher valor, data e descrição.
  - Sem câmera, ou se o QR não for lido, dá pra digitar a chave de acesso à mão.
  - Categoria e cartão continuam por sua conta — o XML não indica isso.

## [0.25.0] - 2026-08-27

### Alterado

- Na fila de Pendentes, tocar no valor de um previsto abre a correção ali mesmo.
  - Dá para ajustar o valor e a data antes de confirmar, num gesto só.
  - O ajuste vale só para aquela ocorrência: a recorrência que gerou o previsto não muda.
  - Fatura de cartão continua com "Paguei outro valor", que abre a folha de parcelamento.

## [0.24.0] - 2026-08-27

### Alterado

- Busca do Fluxo agora encontra a fatura do cartão pela descrição, categoria ou valor de uma compra dentro dela.

## [0.23.0] - 2026-08-21

### Alterado

- O changelog agora aceita tópico e detalhe: um item pode vir com uma lista de detalhes indentados abaixo dele, em vez de só bullets soltos do mesmo nível.
  - Vale para os fragmentos em changelog.d/, para o CHANGELOG.md e para a tela Ajustes → Versão.
  - Um fragmento sem nenhum detalhe continua funcionando exatamente como antes.

## [0.22.0] - 2026-08-20

### Adicionado

- O botão + agora mostra atalhos para o que você mais lança.
  - Cada atalho já vem com a categoria, o cartão ou a box e o valor da última vez.
  - Abre o formulário preenchido para você conferir antes de confirmar — nada é lançado só de tocar.
- Os atalhos saem do que você mesmo digitou nos últimos dois meses, em lançamentos e em compras no cartão.
  - Recorrência, fatura e assinatura não viram atalho porque já entram sozinhas.
  - Quem ainda não tem histórico continua vendo a tela como ela era.

## [0.21.0] - 2026-08-10

### Alterado

- Hoje agora tem três abas: Visão, Conferir e Pendentes, em vez de tudo empilhado numa tela só.
- Fluxo agora tem duas abas: Lista (padrão, com busca e filtros atrás do ícone de lupa) e Gráfico, que ficou maior.
- Cartão agora tem três abas dentro do card da fatura: Resumo, Lançamentos e Conferência.
  - O cabeçalho da fatura continua sempre visível.
- A aba Conferência do cartão mostra ✔️ ou ⚠️ no próprio rótulo assim que existe uma conferência salva, sem precisar entrar na aba pra saber se bate.

## [0.20.2] - 2026-08-09

### Alterado

- Campos de valor: clicar num campo agora seleciona o valor inteiro em vez de zerá-lo.
  - O primeiro número digitado substitui o que estava lá, e encostar no campo sem digitar não altera mais nada.
  - Vale para todas as telas com campo de dinheiro.
- Ajustes, Bancos e Boxes: o rótulo do saldo voltou para cima do campo e o botão de sinal ficou ao lado do valor, em vez de flutuar sozinho à direita.
- Ajustes, Bancos: Salvar e Cancelar saíram do topo do formulário para o fim, onde não parecem salvar só o nome.

## [0.20.1] - 2026-08-05

### Alterado

- Wiki: o capítulo do cartão passa a explicar como pagar a fatura por outro valor, informar a data em que você pagou e registrar o parcelamento feito no banco.
- Wiki: novo trecho sobre bancos em Ajustes, e a tela Hoje passa a descrever a conferência de saldo por banco.
- Wiki: glossário ganhou "banco" e "parcelamento de fatura".

## [0.20.0] - 2026-08-05

### Adicionado

- Ajustes ganhou a tela Bancos: dá para cadastrar as contas de cada box e informar quanto tem em cada uma.
- Um cartão pode pertencer a um banco, para você ver quais cartões saem de qual conta.
- Tela Hoje: quando a box tem bancos, a conferência de saldo passa a ter uma linha por banco, com o total informado e a diferença para o que o Flow projeta.
  - Cada banco tem o botão de sinal, então conta no cheque especial pode ser informada como negativa.
- Enquanto nenhum banco tiver saldo informado, a tela não mostra diferença nenhuma — em vez de acusar um descasamento que só existe porque você ainda não digitou.
- Quem não cadastrar nenhum banco não vê diferença: a conferência continua exatamente como era, e excluir todos os bancos devolve o valor que já estava lá.

## [0.19.0] - 2026-08-04

### Alterado

- Excluir um lançamento ou descartar um previsto agora pede confirmação antes de apagar

## [0.18.0] - 2026-08-03

### Adicionado

- Pagamento de fatura: agora dá para informar em que dia você pagou, o que permite registrar um pagamento adiantado. O saldo projetado passa a mostrar a saída no dia certo, e não mais no vencimento.
- Numa fatura ainda em aberto o campo já vem com hoje; numa fatura já paga ele preserva a data registrada, para corrigir o valor não mudar o dia sem querer.
- Quando a data escolhida é anterior ao vencimento, a tela diz que o pagamento é adiantado e a partir de quando o valor sai da conta.

## [0.17.2] - 2026-08-03

### Alterado

- Correção: ao pagar uma fatura em parte, os campos de parcelamento agora aparecem sozinhos, sem depender de marcar uma caixa que passava despercebida. Antes dava para pagar parcial e o restante sumir da projeção sem o app avisar.
- Pagamento de fatura: quando sobra valor sem parcelamento informado, a tela avisa em destaque que esse valor some da projeção e não volta em nenhuma fatura.

## [0.17.1] - 2026-08-03

### Alterado

- Contas previstas agora aparecem na fila de Pendentes até 3 dias antes do vencimento, em vez de só no dia ou depois dele.

## [0.17.0] - 2026-08-03

### Adicionado

- Fatura do cartão: agora dá para registrar que você pagou só uma parte e parcelou o restante no banco. As parcelas entram sozinhas nas faturas seguintes, com o saldo projetado acompanhando.
- O parcelamento aparece na fatura seguinte como "Parcelamento", igual a qualquer compra parcelada, com a contagem de parcelas.
- Você digita quantas parcelas e quanto é cada uma, como o banco mostra — o app não calcula juros, só mostra quanto deles você está pagando.
- Hoje: numa fatura pendente, "Descartar" dá lugar a "Paguei outro valor" — fatura sempre acontece, o que varia é quanto foi pago dela.
- Cartão: a fatura mostra quanto foi pago (ou quanto falta pagar) e deixa corrigir ou parcelar depois, quando você só lembra dias depois.

## [0.16.1] - 2026-07-29

### Alterado

- Ajustes, Boxes: a box recém-criada já fica selecionada no topo, e tentar criar sem nome agora avisa em vez de não fazer nada.
- Ajustes, Boxes: a data do saldo já vem preenchida com hoje quando a box ainda não tem uma.
- Ajustes, Viagens: início e fim já vêm com hoje, e salvar sem preencher tudo agora avisa o que falta.
- Lançar: quando o botão está desabilitado, a tela diz o que falta — inclusive quando a box não tem nenhuma categoria.

## [0.16.0] - 2026-07-29

### Adicionado

- Clique numa categoria do resumo da fatura para filtrar os lançamentos do cartão por ela.
- Campo de busca por texto na lista de lançamentos do cartão (descrição, categoria, data ou valor).

### Alterado

- Corrigido: criar ou editar uma assinatura de cartão cujo dia do mês já tinha passado no ciclo atual agora inclui a cobrança na fatura do mês corrente.

## [0.15.1] - 2026-07-26

### Alterado

- Botão de alternar sinal (+/−) do saldo agora fica à esquerda do campo de valor, em Hoje e em Boxes.

## [0.15.0] - 2026-07-26

### Adicionado

- Tela Hoje: quem abre o app sem nada cadastrado vê um cartão que leva a criar a primeira box ou a importar um backup de outro aparelho, no lugar do saldo zerado.
- Ajustes, Categorias: box sem nenhuma categoria passa a oferecer uma lista sugerida, criando de uma vez as que você marcar.
- Ajustes, Recorrências: sem nenhuma recorrência cadastrada, a tela explica que são elas que enchem a projeção do Fluxo.
- Os atalhos dessas telas abrem direto a tela de Ajustes certa, em vez de parar no menu.

## [0.14.0] - 2026-07-26

### Adicionado

- Wiki: a documentação do app agora abre dentro do Flow, offline, sem depender de link externo.
- Wiki: índice por capítulos com busca, e uma seção de primeiros passos para quem está começando.

## [0.13.0] - 2026-07-25

### Alterado

- Importar um backup com a configuração ausente ou corrompida agora avisa com uma mensagem clara, em vez de falhar sem explicar.
- Importar um backup não deixa mais duas conferências de fatura do mesmo cartão e mês conviverem: fica valendo a mais recente, tanto ao substituir quanto ao mesclar.
- Ajustes → Categorias, Recorrências, Cartões, Assinaturas e Categorias do cartão: o seletor de box próprio de cada tela foi removido — agora todas seguem a box escolhida no chip do topo do app, como um "perfil". Pra mexer nas categorias, cartões ou recorrências de outra pessoa, troca o chip do topo primeiro.
- A box "casa" (compartilhada, sem saldo próprio) passa a ser criada automaticamente na primeira vez que o app abre, se ainda não existir.
- Simulador: o seletor de categoria de um lançamento hipotético não mostra mais categorias de outras boxes.

## [0.12.2] - 2026-07-24

### Alterado

- Ajustes → Cartões: a lista de cartões cadastrados agora mostra só os da box selecionada, em vez de todos os cartões de todas as boxes juntos.
- Ajustes → Assinaturas e Categorias do cartão: adicionado um seletor de box antes do seletor de cartão, para nenhum cartão de outra box aparecer como opção.

## [0.12.1] - 2026-07-23

### Alterado

- Os valores de mínimo e máximo abaixo do gráfico de saldo (abas Hoje e Fluxo, e no gráfico expandido do Fluxo) agora aparecem em verde ou vermelho conforme o próprio sinal.

## [0.12.0] - 2026-07-23

### Adicionado

- Gráficos na aba Análises: composição por categoria em barras, evolução dos últimos 6 meses (ganho, gasto e sobra) com linha de tendência, e barrinhas de ganho/gasto no card resumo.
- Primeira coluna da tabela Comparativo fica fixa ao rolar horizontalmente no celular, sem cortar nomes de categoria longos.

## [0.11.7] - 2026-07-23

### Alterado

- Lançamentos passam a ser ordenados por data e hora de criação (com precisão de milissegundos), mais recente primeiro — antes, lançamentos do mesmo dia podiam aparecer em ordem arbitrária.

## [0.11.6] - 2026-07-23

### Removido

- Título "Fluxo"/"Análises"/"Ajustes" no início de cada tela — ficou redundante com o nome da aba agora fixo no topo.

## [0.11.5] - 2026-07-23

### Alterado

- Nome da aba atual aparece no cabeçalho fixo do topo, entre a box selecionada e a engrenagem de Ajustes.
- Engrenagem de Ajustes sempre volta ao menu inicial, mesmo clicada de dentro de uma seção (ex.: Boxes, Categorias) já aberta.

## [0.11.4] - 2026-07-23

### Alterado

- Alcinha de arrastar dos sheets fica branca, em vez do cinza azulado anterior — melhora a visibilidade sobre o fundo do sheet.

## [0.11.3] - 2026-07-23

### Alterado

- Resumo da fatura (ao tocar num lançamento de cartão): itens agrupados em À vista/Parceladas, na mesma ordem usada na aba Cartão, em vez da ordem bruta anterior.
- Resumo da fatura: os botões "Editar" e "Fechar" saem; no lugar, um link "Ver fatura completa na aba Cartão" (fechar o sheet continua possível arrastando a alcinha ou tocando fora).

## [0.11.2] - 2026-07-23

### Alterado

- Alcinha de arrastar para fechar os sheets: área de toque aumentada — antes só funcionava tocando exatamente na barrinha de 4px, agora responde em toda a faixa ao redor dela.

## [0.11.1] - 2026-07-23

### Alterado

- Sheets (modais deslizantes, como o detalhe de fatura do cartão) agora rolam corretamente quando o conteúdo é maior que a tela — antes o gesto de arrastar para fechar bloqueava a rolagem do conteúdo.
- A alcinha para arrastar e fechar o sheet fica fixa no topo, visível mesmo com o conteúdo rolado.
- Detalhe da fatura do cartão (ao tocar num lançamento): nome do cartão, mês e total ficam fixos no topo do sheet enquanto a lista de itens rola por baixo.

## [0.11.0] - 2026-07-22

### Adicionado

- Seletor de Box em Recorrências (Ajustes), escopando a lista e as categorias àquela box.
- Linha "Assinaturas" na aba Análises, somando assinaturas de todos os cartões — abre um
  resumo agrupado por cartão.

### Alterado

- Recorrências: formulário sobe pro topo da tela; categoria vira grid de botões (com
  alternância Gasto/Ganho), no lugar do `<select>` nativo.
- Cartões: uma box pode ter mais de um cartão ativo ao mesmo tempo; formulário de novo
  cartão sobe pro topo.
- Categorias do cartão: seletor de cartão vira botões, no lugar do `<select>` nativo.
- Assinaturas: escolhe o cartão em vez da categoria (a categoria "Assinaturas" fica
  automática); lista escopada ao cartão selecionado; formulário sobe pro topo.
- Menu de Ajustes reordenado por hierarquia (Boxes primeiro).
- Seletor de categoria em Lançar, Compra no cartão, editar lançamento e Simulador trocam o
  `<select>` nativo por grid de botões (evita o picker nativo do Android com botão "Done").

### Removido

- Campo de categoria manual no formulário de Assinaturas.
- Bloqueio que impedia mais de um cartão ativo por box.

## [0.10.0] - 2026-07-22

### Adicionado

- Viagem: agrupamento de gastos de cartão e débito feitos num período de viagem, com
  cadastro em Ajustes → Viagens (nome, data inicial e final).
- Lançar e Nova compra (cartão): checkbox "Viagem: {nome}" aparece quando a data cai
  dentro do período de uma viagem cadastrada, já vem marcado.
- Análises: linha "viagem - dd/mm/aaaa ~ dd/mm/aaaa" no resumo por categoria e novo card
  "Viagens" com o total de cada uma; ambos abrem o detalhamento por descrição/nota, com
  subtotal de cada grupo e total geral.

### Alterado

- Compras parceladas marcadas numa viagem continuam aparecendo no mês certo da fatura
  enquanto houver parcela pendente, mesmo depois do fim da viagem.
- Excluir uma viagem em Ajustes desvincula os lançamentos e compras marcados, em vez de
  apagá-los.

## [0.9.1] - 2026-07-20

### Corrigido

- Nova compra (Cartão): o campo Categoria tinha uma opção fantasma ("categoria…", depois
  deixada em branco) que aparecia na lista ao abrir o seletor; agora a lista mostra só as
  categorias reais, e o campo começa sem nada selecionado.

### Alterado

- Gráfico de saldo (cartão pequeno e modal expandido): a linha passa a ser sempre branca,
  em vez de verde fixa. No expandido, o marcador do dia selecionado e o valor em destaque
  agora ficam verdes ou vermelhos conforme o sinal do saldo daquele dia.

## [0.9.0] - 2026-07-19

### Adicionado

- Seção "Arquivados" em Categorias e Categorias do cartão (Ajustes), separando categorias
  arquivadas das listas ativas.

### Alterado

- Categorias e Categorias do cartão (Ajustes): reordenar passa a ser por arraste (alça),
  no lugar dos botões ↑/↓; formulário de criar categoria subiu para o topo da tela.

## [0.8.3] - 2026-07-19

### Corrigido

- Changelog na tela de Ajustes: itens que quebram linha no `CHANGELOG.md` (linhas de
  continuação indentadas) apareciam cortados na primeira linha; o parser agora junta a
  continuação ao item.

## [0.8.2] - 2026-07-19

### Alterado

- Análises: clicar na categoria de fatura de um cartão (ex.: "Nubank") não abre mais o
  sheet genérico agrupado por nota (que só repetia o total, já que a fatura é um único
  lançamento por mês) — agora mostra o detalhamento por categoria de compra do cartão,
  com um link para ver a fatura completa na aba Cartão.

## [0.8.1] - 2026-07-19

### Alterado

- Sheet de lançamentos por categoria (Análises): grupos com um único lançamento não
  mostram mais a linha de data (redundante com o subtotal); linha do grupo e da data
  recuam visualmente para indicar o nível de hierarquia.

## [0.8.0] - 2026-07-19

### Adicionado

- Componente `CampoData`: botão com ícone de calendário no lugar do input de data nativo,
  usado em todos os formulários com data do app.
- Cor própria (verde/vermelho) para o totalizador do dia na aba Fluxo, separada da cor da
  transação individual.

### Alterado

- Maior contraste entre o fundo e os cards/itens de lista em toda a UI.
- Recorrências e Assinaturas: descrição, data e recorrência em linhas separadas, evitando
  quebra de texto ruim; botões de ação numa linha própria.
- Valores monetários (Recorrências, Assinaturas, fatura do cartão, tabela "Comparativo" em
  Análises) passam a ser coloridos por ganho/gasto onde antes ficavam sem cor.
- Aba Fluxo: valor de cada transação sem negrito, destacando o totalizador do dia.

## [0.7.0] - 2026-07-17

### Adicionado

- Este changelog e exibição da versão atual na tela de Ajustes.

## [0.6.0] - 2026-07-17

### Removido

- Importação de lançamentos e saldo inicial a partir de planilha Excel (descontinuada).

### Alterado

- Aba Simulador fica oculta da navegação (cenários seguem existindo no domínio).

## [0.5.0] - 2026-07-10

### Adicionado

- Linha do dia de hoje sempre visível e destacada na lista padrão do Fluxo.

### Alterado

- Ordenação de categorias passa a vir da fonte de dados, consistente em todas as telas.
- Exportar backup deixa de falhar em silêncio.

## [0.4.0] - 2026-07-08

### Adicionado

- Gráfico de saldo expandido com pan/zoom, scrub e busca por período na aba Fluxo.
- Popup unificado "Adicionar" para lançamento ou compra no cartão, aberto pelo FAB.
- Categoria de fatura do cartão criada e renomeada automaticamente, oculta em toda a UI.
- Drill-down de lançamentos por categoria na aba Análises.

## [0.3.0] - 2026-07-05

### Alterado

- Redesign visual dark-first: novos tokens e tema, tab bar com FAB, bottom sheet com
  arraste, gráfico de saldo com gradiente, card herói do saldo e ícones no menu de ajustes.

## [0.2.0] - 2026-07-04

### Adicionado

- Aba Cartão de crédito: fatura derivada do ciclo de fechamento/vencimento, compras
  parceladas, assinaturas recorrentes no cartão e conferência com o valor do banco.

## [0.1.0] - 2026-07-03

### Adicionado

- Primeira versão do Flow: fluxo de caixa diário com saldo projetado por box.
- Categorias, lançamentos manuais e recorrências.
- Telas Hoje, Fluxo, Análises, Simulador e Ajustes.
- Importação de saldo inicial e lançamentos a partir de planilha Excel.
- Backup e restauração em JSON.
- PWA instalável, com funcionamento offline.
