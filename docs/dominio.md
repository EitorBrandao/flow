# Modelo de domínio e invariantes

Referência do modelo conceitual das camadas onde um erro custa dado financeiro real do
usuário: `src/domain/`, `src/db/` e `src/backup/`. O Flow não tem servidor nem backup
automático — o que está errado aqui pode apagar ou corromper dinheiro que o usuário não
consegue recuperar.

**Cada afirmação abaixo aponta o arquivo e a função que a sustentam hoje.** Mudar o código
que uma afirmação descreve exige atualizar esta página no mesmo commit. Onde o código não
garante algo que pareceria natural, isto é dito explicitamente como **expectativa não
garantida** — não inventar invariante que o código não impõe.

## Entidades

Só o significado de produto; os campos estão em `src/domain/types.ts`.

- **Box** — uma conta/carteira com saldo próprio. `saldoInicial: null` marca uma box "sem
  saldo próprio": é o caso da box especial de nome `"casa"`, autocriada por
  `iniciar()` (`src/state/store.ts`) se não existir nenhuma box chamada `"casa"`. Ver
  seção própria abaixo — `'casa'` é ao mesmo tempo o nome dessa box e um sentinela de
  seleção com dois significados diferentes. O Lançar não grava lançamento novo nessa box (ver
  seção abaixo); recorrências e cenários ainda podem gravar. Uma `Box` também guarda duas **categorias
  ocultas de transferência** (`categoriaTransferenciaSaidaId`, de gasto, e
  `categoriaTransferenciaEntradaId`, de ganho) que recebem as duas pernas de uma
  transferência da própria box (entre bancos, ou entre boxes: a box de origem usa só a de saída e a de destino só a de entrada). Elas nascem sob demanda, na primeira
  transferência (`transferirEntreBancos` ou `transferirEntreBoxes`, `src/db/repo.ts`) e são escondidas de qualquer
  seletor manual por `categoriasTransferenciaIds` (`src/domain/transferencia.ts`).
- **Banco** — conta bancária **dentro** de uma box, com `nome`, `ordem`, `padrao` (opcional) e o
  par `saldoDeclaradoCent`/`dataSaldoDeclarado`. Existe porque a box modela a *pessoa*, e uma
  pessoa costuma ter várias contas. **O saldo mostrado é calculado**: `saldoCalculadoBanco`
  (`src/domain/bancos.ts`) soma ao último saldo informado o efeito dos lançamentos efetivos do
  banco com data **depois** da data informada. Lançamento com `bancoId` de banco inexistente, e
  lançamento sem banco (histórico, ou box sem bancos), não entram na conta de nenhum banco.
  `Lancamento.bancoId` vale para todo lançamento: manual (`TelaLancar`, `LancEditor`), previsto
  de recorrência (herda `Recorrencia.bancoId`), fatura de cartão e as duas pernas de uma
  transferência. Na leitura, uma fatura sem `bancoId` gravado usa o banco do **cartão**
  (`bancoIdDoLancamento`), nunca o padrão. Um `Cartao` aponta para um banco (`bancoId`,
  opcional e sem índice); `sincronizarCartoes` (`src/db/repo.ts`) grava o banco do cartão (ou o
  padrão da box) nas faturas novas e previstas, e nunca nas já pagas.
  **O banco padrão** (`bancoPadrao`) é o marcado com `padrao`; sem marca, o primeiro por
  `ordem`. `definirBancoPadrao` (`src/db/repo.ts`) deixa um só marcado por box, mas um backup
  mesclado pode trazer dois — nesse caso vale o primeiro por `ordem` (**expectativa não
  garantida**, checada no dossiê). Excluir o banco (`excluirBanco`) apaga o `bancoId` dos
  cartões, lançamentos e recorrências que apontavam para ele.
  `transferirEntreBancos` grava as duas pernas com `bancoId` e **não escreve** no saldo
  informado: o saldo calculado dos dois bancos muda pelas pernas. Uma transferência antiga já
  tinha ajustado o saldo informado e gravado `dataSaldoDeclarado` igual à data dela; como só
  contam lançamentos de data posterior, as pernas antigas não contam duas vezes.
  **Limitação de leitura:** compras de cartão sem banco (de um cartão cuja conta do banco
  foi excluída ou nunca foi definida) contam no banco padrão via `bancoIdDoCartao` na
  agregação; faturas antigas desse cartão, se não tiverem `bancoId` gravado diretamente,
  ficam em "sem banco" — isso causa uma divergência entre o filtro por banco e os totais do
  cartão em meses antigos.
  **Reserva** (`Banco.reservaCent`, opcional): valor fixo que fica sempre parado no banco. São
  centavos inteiros, sempre maiores ou iguais a zero. Ausente, `null` e `0` significam sem
  reserva. A gravação (`salvarBanco` e `atualizarBanco`, `src/db/repo.ts`) troca `0` por `null`
  e recusa valor negativo ou não inteiro. O campo não é indexado: o schema Dexie não mudou. Uma
  box sem bancos não tem reserva. O backup leva o campo junto com a linha de `bancos`, e
  `validarBackup` recusa valor negativo ou não inteiro.
- **Categoria** — rótulo de ganho/gasto dentro de uma box, com `ordem` (posição definida
  pelo usuário em Ajustes) e `arquivada` (fica fora das listas de seleção, mas seu
  histórico continua contando nos agregados). A ordem de exibição não é `ordem` cru: é
  `compararCategorias` (`src/domain/categorias.ts`) — ganhos antes de gastos, arquivadas
  sempre por último, `ordem` desempatada por `nome`.
- **Lançamento** — um evento de caixa (ganho ou gasto) numa data, em centavos. Ver a matriz
  `status` × `origem` abaixo — é a parte mais densa do modelo. `valor` pode ser negativo: é
  um estorno, dentro da mesma categoria. `efeitoNoSaldo(valor, tipo)` (`src/domain/money.ts`)
  dá o sinal do efeito no saldo; a UI usa esse sinal só para a cor, nunca para o texto.
- **Recorrência** — a *regra* que gera lançamentos `previsto` de origem `'recorrencia'` mês
  a mês (`materializar`, `src/domain/recurrence.ts`). Não é ela mesma um lançamento.
- **Cartão** — dono de um ciclo de fechamento/vencimento (`diaFechamento`,
  `diaVencimento`) e de uma **categoria de gasto oculta** (`categoriaFaturaId`) que recebe
  a fatura consolidada como lançamento `origem: 'cartao'`. Essa categoria nasce junto com o
  cartão (`salvarCartao`, `src/db/repo.ts`) e é escondida de qualquer seletor manual por
  `categoriasFaturaIds` (`src/domain/fatura.ts`).
- **CategoriaCartao** — rótulo de gasto *dentro* do cartão (ex.: "mercado", "streaming"),
  independente das `Categoria` da box. `categoriaAssinaturasId` no `Cartao` aponta para uma
  `CategoriaCartao` reservada, criada sob demanda (`categoriaAssinaturasDe`,
  `src/db/repo.ts`) e igualmente escondida de seleção manual
  (`categoriasAssinaturasIds`, `src/domain/categorias.ts`).
- **CompraCartao** — uma compra no cartão, com `parcelas` (1 = à vista). É a unidade que
  `fatura.ts` fatia em `ItemFatura` por mês de vencimento.
- **RecorrenciaCartao** ("assinatura") — regra que gera `CompraCartao` mês a mês, o
  equivalente de `Recorrencia` no mundo do cartão (`materializarAssinatura`,
  `src/db/repo.ts`, reaproveita `materializar` de `recurrence.ts`).
- **ConferenciaFatura** — valor que o usuário digitou a partir do extrato do banco para um
  `cartaoId`+`mes`, com a opção de a projeção usar esse valor no lugar da soma das compras
  (`valorSincronizado`, `src/domain/fatura.ts`). Ver nota sobre unicidade na seção de
  invariantes.
- **AjusteFechamento** — ajuste excepcional do dia de fechamento de um `cartaoId`+`mes`,
  que substitui `Cartao.diaFechamento` só naquele mês calendário (`ajustesDoCartao`,
  `datasFaturaDoMes`, `src/domain/fatura.ts`). Ver nota sobre unicidade na seção de
  invariantes.
- **Cenário** — um grupo de lançamentos hipotéticos, ligável/desligável
  (`ligado`), que só entram no `saldoComCenarios` da projeção quando ligado. Nunca deveria
  virar `efetivo` — ver a ressalva na matriz abaixo. Pertence a uma visão: `Cenario.escopo`
  guarda `'casa'` ou o id de uma box, e o campo ausente (cenário antigo) vale `'casa'`
  (`escopoDoCenario`, `cenarioDaVisao`, `src/domain/cenarios.ts`). O campo é opcional e não tem
  índice: não há `version(n)` no Dexie. `cenariosLigados(dados, boxSel)` (`src/state/store.ts`)
  devolve só os ligados da visão; Hoje, Fluxo e Simular usam esse conjunto. A regra de visão é
  da interface e da projeção, **não** do repo: `repo.salvarCenario` grava qualquer `escopo`
  (**expectativa não garantida**). O dossiê (`src/dossie/retrato.ts` e `invariantes.ts`) é um
  retrato geral, não de uma visão: soma todos os cenários ligados, sem olhar o dono. Por isso o
  retrato difere do que uma visão isolada mostra (**expectativa não garantida** de que os dois
  coincidam).
- **Viagem** — período `[dataInicio, dataFim]` que agrupa gastos (lançamentos de débito e
  compras de cartão) marcados com `viagemId`, para relatório consolidado
  (`itensDaViagem`, `totalViagemNoMes`, `src/domain/viagem.ts`). Viagens não se sobrepõem
  (`viagensSobrepoem`), inclusive nas bordas — mas isso é garantido só pelo formulário de
  Ajustes → Viagens (`ajustes/Viagens.tsx`); nem o repo (`salvarViagem`, `atualizarViagem`)
  nem o import de backup (`substituirTudo`) checam sobreposição. Ver nota na seção de
  invariantes.
- **Config** — singleton (`id: 'config'`) com o horizonte da projeção
  (`horizonteProjecao`), a box padrão do seletor (`boxPadraoId`) e o estado do lembrete de
  backup (`mudancasDesdeBackup`, `ultimoBackupEm`). Importar um backup define o marcador pelo
  modo, nunca pelo arquivo (`substituirTudo`): **substituir** desliga — os dados passam a ser os
  do arquivo; **mesclar** liga — o resultado não está inteiro em arquivo nenhum. O arquivo não
  serve de fonte porque foi exportado com o marcador ainda ligado.
  `Box.modos` (`Partial<ModosUso>`, `src/domain/types.ts`) guarda o modo de uso — `'simples'` ou
  `'avancado'` — de cada tela (`hoje`, `fluxo`, `cartao`, `analises` e `lancar`) **da box**. A
  visão casa usa o `modos` da box real `"casa"`. `Config.modos` continua e vale como **padrão**:
  a regra é `Box.modos[tela]` → `Config.modos[tela]` → Avançado (`modoDaBox`,
  `src/domain/modos.ts`). Uma base que já existe, ou um backup anterior aos modos, nunca muda de
  aparência sozinha. Só uma instalação nova grava Simples (`modosInstalacaoNova`, em
  `Config.modos`), e a box nova herda isso. `repo.salvarModoBox` grava as cinco telas da box, não
  muda `alteradoEm` e não marca mudança de backup. Não há tabela nem `version(n)` no Dexie. Em
  backup, `validarBackup` rejeita `modos` inválido na `config` e em cada box (`modosValidos`);
  **mesclar** mantém os modos do aparelho (a `config` vem de `atual`, e o `modos` de toda box que
  já existe aqui também) e **substituir** traz os do arquivo. O modo Simples só muda o que a tela
  mostra: reaproveita as entidades existentes.
  O `mesclar` descarta a casa do backup (ver "A box `casa` não duplica no mesclar"), então a visão
  casa segue com o `modos` da casa deste aparelho. **Limite conhecido:** quem mesclou antes dessa
  regra pode ter duas boxes `casa`; `boxIdEfetivo` pega a primeira que achar. **Expectativa não
  garantida.**
  - **Hoje simples** grava o saldo declarado da box (ou `Config.saldoDeclaradoCent`, na casa),
    nunca `Banco.saldoDeclaradoCent`. Esse saldo é separado dos saldos por banco do Avançado.
    Na casa, só o modo Simples ainda lê `Config.saldoDeclaradoCent`: a conferência do Avançado
    com a casa no topo é por box (ver "Conferência de saldo").
  - **Cartão simples** (`CartaoSimples.tsx`) grava uma `ConferenciaFatura` com `usarValorApp`
    ligado: o valor da fatura do Simples é o mesmo campo da aba Conferência do Avançado.
    "Remover valor" apaga essa conferência.
  - **Simular simples** (`SimuladorSimples.tsx`) cria um `Cenario` chamado "Simulação rápida"
    (`NOME_SIMULACAO_RAPIDA`, só o nome exibido) com `rascunho: true` e `ligado: false`. Ele some
    ao sair da tela e a cada `iniciar()` (`limparSimulacoesRapidas`, que filtra por `rascunho`, nunca
    pelo nome: um cenário do usuário com o mesmo nome fica). "Guardar" remove `rascunho` e o
    renomeia para "Simulação de DD/MM", desligado.
  - **Lançar simples** escolhe a categoria do último lançamento manual com a mesma descrição
    (`categoriaPorDescricao`); sem histórico, usa a categoria "A classificar".
- **NotaFiscalSalva** — os itens (`ItemNota[]`) de uma NFC-e anexada a uma `CompraCartao`,
  vinda do XML lido pelo scanner. **Só os itens ficam guardados — o XML original nunca é
  salvo**: um XML de nota pesa dezenas de KB, e o backup carregaria isso para sempre. O
  valor da compra continua sendo a fonte da verdade: anexar uma nota nunca muda
  `valorTotal` nem `data` de `CompraCartao`, e os percentuais da lista "item → valor → %
  do total" (`distribuirItens`, `src/domain/notaFiscal.ts`) são derivados do valor da
  compra, não do total declarado na nota (`totalNotaCent`, guardado à parte, só para
  referência). Uma compra tem no máximo uma nota — mas essa regra é aplicada em
  `repo.salvarNotaFiscal` (busca-então-substitui, dentro da mesma transação que grava a
  nova), **não** por índice único do Dexie: o índice `compraCartaoId`
  (`src/db/database.ts`) é comum de propósito, porque um índice `&compraCartaoId` faria o
  merge de dois backups com notas diferentes para a mesma compra estourar
  `ConstraintError` no meio da transação — derrubando a importação inteira, num app onde
  importar backup é caminho crítico. Ver a ressalva sobre isso na seção de invariantes,
  abaixo.

### A box `'casa'`: dois significados do mesmo nome

`'casa'` aparece em dois papéis distintos, e confundi-los é a fonte de bug mais provável
nessa área:

1. **Uma `Box` real**, de nome literal `"casa"`, `saldoInicial: null`, autocriada em
   `iniciar()` (`src/state/store.ts`) se não existir nenhuma box com esse nome. É a box
   para lançamentos que não pertencem a nenhuma conta específica. O Lançar (`TelaLancar`) não
   grava lançamento novo nela: com `boxSel === 'casa'`, o formulário exige uma box com saldo
   próprio (a lista exclui a `"casa"` e as boxes sem saldo próprio) e, sem box escolhida,
   mostra só o seletor e o aviso "Escolha a box.". O Lançar e as cinco telas de configuração
   por box (Categorias, Categorias do cartão, Cartões, Assinaturas e Recorrências) não operam
   sobre a box `"casa"`: com a casa no topo, mostram só um aviso para escolher uma box, e
   recorrências pedem uma box. Bancos e Importar também deixaram de gravar na box `"casa"`
   pela UI: Bancos pede uma box, e o destino do extrato de conta lista só boxes com saldo
   próprio, sem nenhuma marcada na casa. Quem só tem a box `"casa"` precisa criar uma box
   para importar um extrato. Só o item novo do Simular continua gravando na box `"casa"`
   quando a casa está no topo; esses lançamentos, como o histórico antigo, entram na
   consolidação (`AdicionarSheet` só lê a box, em `frequentes`). O que já
   existe na box `"casa"` segue contando nos totais e na projeção, mas não tem tela de edição.
   A regra é da interface, **não** do repo: `repo.salvarLancamento` continua
   aceitando `boxId` da box `"casa"` (**expectativa não garantida** no domínio).
2. **O sentinela `BoxSelecionada = ID | 'casa'`** (`src/state/store.ts`), usado no estado
   de seleção da UI. Esse sentinela tem **comportamento diferente conforme quem o lê**:
   - `boxIdsSelecionadas(dados, 'casa')` devolve **todas as boxes** (visão consolidada) —
     usado por telas que somam várias boxes (Fluxo, Cartão, Análises, Hoje) e pelo
     `AdicionarSheet`.
   - `boxIdEfetivo(dados, 'casa')` devolve o **id da única box chamada `"casa"`** — usado
     por telas que operam sobre exatamente uma box (o item novo do Simular, o `CenarioCard`
     e o `AdicionarSheet`). Bancos, Importar e Lançar não usam mais essa função na visão
     casa: lá, o usuário escolhe uma box real. Se essa
     box tiver sido renomeada ou removida, `boxIdEfetivo` devolve `null`.

## A matriz `status` × `origem`

Combinações que o código realmente produz, hoje:

| `origem` | `cenarioId`? | `status` ao nascer | quem cria | transição para `efetivo` |
|---|---|---|---|---|
| `manual` | não | `previsto` se marcou "Marcar como previsto" ou `data` é futura, senão `efetivo` | `TelaLancar.tsx` → `repo.salvarLancamento` | via `LancEditor` (`repo.atualizarLancamento`): só "Confirmar" (`aplicar(true)`) grava `efetivo` — "Salvar" (`aplicar(false)`) não mexe em `status` |
| `manual` | sim | sempre `previsto` | `CenarioCard.tsx` (`FormItemCenario`, repetição "uma vez") → `gravarItemNovo` → `repo.salvarLancamento` | ver ressalva abaixo |
| `recorrencia` | não | sempre `previsto` | `materializarRecorrencia` (`src/db/repo.ts`) | "Confirmar" em `LancEditor.tsx` (ajusta valor e status juntos); depois de `efetivo`, `materializar` (`src/domain/recurrence.ts`) nunca mais toca o registro |
| `recorrencia` | sim | sempre `previsto` | `CenarioCard.tsx` (`FormItemCenario`, repetição "parcelado" ou "todo mês") → `gravarItemNovo` → `repo.salvarRecorrencia` com `cenarioId`, materializado do mesmo jeito | ver ressalva abaixo |
| `cartao` | não | sempre `previsto` | `sincronizarCartoes` (`src/db/repo.ts`) | fila de pendentes da `TelaHoje` (`pendentes`, `src/domain/projection.ts`) não filtra por `origem`, então uma fatura vencida cai na mesma fila manual/recorrência e é confirmada por `repo.confirmarPendente`; depois de `efetivo`, `diffSincronizacao` (`src/domain/fatura.ts`) nunca mais toca o registro |
| `transferencia` | não | sempre `efetivo` | `transferirEntreBancos`, `transferirEntreBoxes` (`src/db/repo.ts`) | não existe: as duas pernas nascem `efetivo` e nunca são revisitadas — não há "transferência prevista" nem confirmação; `excluirTransferencia` (`src/db/repo.ts`) só apaga as duas, nunca muda `status` |

O checkbox "Marcar como previsto" (`TelaLancar.tsx`) força `status: 'previsto'` mesmo com
`data` de hoje ou passada. É o único caminho, para lançamento manual, que alimenta a fila de
Pendentes da `TelaHoje`: `pendentes` (`src/domain/projection.ts`) só enxerga `previsto` com
`data <= hoje`, e sem o checkbox um lançamento manual com data passada nasceria `efetivo`
direto.

`cartao` + `cenarioId` não existe: `CompraCartao` não tem campo `cenarioId`
(`src/domain/types.ts`) e nada em `sincronizarCartoes` o define.

As duas linhas com `cenarioId` são produzidas por `CenarioCard.tsx`, dentro de
`SimuladorFluxo.tsx` (Fluxo › Simular), alcançável pela navegação (`ABAS`, `Shell.tsx`).

Existe um **quinto** escritor de lançamentos que a matriz acima não lista:
`substituirTudo` (`src/db/repo.ts`, import de backup em modo "substituir"). Como
`validarBackup` não valida o conteúdo dos registros (ver seção de Backup, abaixo), o import
pode gravar combinações `status`×`origem` que o app nunca produz sozinho — inclusive as que
este documento afirma não existir, como `cartao` + `cenarioId`.

**Garantia — cenário nunca vira `efetivo`.** O comentário em `Lancamento.cenarioId`
(`src/domain/types.ts`) diz "nunca `efetivo`". A rota oficial de "promover" um cenário é
`converterCenarioEmReal` (`src/db/repo.ts`), que remove `cenarioId` do lançamento (e da
recorrência, se houver). `repo.salvarLancamento` e `repo.atualizarLancamento` (e, por ela,
`confirmarPendente`) recusam `status: 'efetivo'` em lançamento com `cenarioId`. O
`LancEditor` não mostra o botão 'Confirmar' nele.

`origem: 'import'` não existe mais: `OrigemLancamento` (`src/domain/types.ts`) tem
`'manual' | 'recorrencia' | 'cartao' | 'transferencia'`. O valor `'import'` saiu junto com o
importador de planilha; `'transferencia'` entrou com `transferirEntreBancos` (`src/db/repo.ts`,
ver a linha própria na matriz acima).

## O ciclo da fatura (`src/domain/fatura.ts`)

Uma compra cai na fatura pelo primeiro fechamento **estritamente posterior** à data da
compra — comprar no dia exato do fechamento empurra para a fatura seguinte
(`mesFechamentoDaCompra`). O mês do vencimento decorre do mês de fechamento: se o dia de
vencimento é maior que o dia de fechamento, vencimento e fechamento caem no mesmo mês
calendário; senão, o vencimento é no mês seguinte (`mesVencimentoDoFechamento`). Dia 31 em
mês curto é clampado ao último dia do mês por `dataComDia` (`src/domain/dates.ts`) —
testado explicitamente em `fatura.test.ts` ("clampa o fechamento ao fim do mês (dia 31 em
fevereiro)"). Um `AjusteFechamento` pode substituir o dia de fechamento num mês calendário
específico, sem alterar o `diaFechamento` padrão gravado no cartão.

Parcelamento: `valorParcela` divide em centavos inteiros por `Math.floor`, e o resto da
divisão vai inteiro para a parcela 1 — nenhuma parcela nunca é maior que a primeira.

A cadeia até virar saldo:

```
RecorrenciaCartao (assinatura)
  → materializarAssinatura → CompraCartao (origem: assinatura, via recorrenciaCartaoId)
CompraCartao (manual ou de assinatura)
  → calcularFaturas → Fatura (agrupada por mês de VENCIMENTO)
Fatura + ConferenciaFatura (opcional)
  → diffSincronizacao → Lancamento { origem: 'cartao', categoriaId: cartao.categoriaFaturaId, faturaMes }
```

Tudo isso roda em `sincronizarCartoes` (`src/db/repo.ts`), chamada depois de qualquer
mutação de cartão/compra/assinatura/conferência e uma vez no `iniciar()` do app. A mesma
disciplina de `materializar` (recorrências) vale aqui, por comentário explícito em
`diffSincronizacao`: `efetivo` nunca é tocado; um lançamento de fatura novo só é criado se
o vencimento for **estritamente posterior** a hoje (não dá para distinguir "nunca criado"
de "descartado no passado"); um `previsto` existente é atualizado para seguir
valor/data do alvo calculado; e se o alvo some ou zera, o `previsto` é excluído. A mesma
borda descrita para recorrências (seção abaixo) vale aqui: apagar manualmente um lançamento
de fatura `previsto` cujo vencimento ainda não passou faz ele reaparecer na próxima
`sincronizarCartoes`, pela mesma lógica (`!vistos.has(faturaMes) && a.data > hoje` em
`diffSincronizacao`).

Duas consequências dessas regras deixam a fatura da aba Cartão diferente do que o Fluxo
considera: compras lançadas todas depois do vencimento (a fatura nunca vira lançamento) e
compras lançadas depois do pagamento (o `efetivo` não cresce). `faturaForaDoFluxo`
(`src/domain/fatura.ts`) detecta os dois casos para a aba Cartão avisar; ela não muda nenhum
dado.

### Pagamento parcial e parcelamento da fatura

Uma fatura não precisa ser paga inteira, nem no dia do vencimento.
`registrarPagamentoFatura` (`src/db/repo.ts`) grava o lançamento da fatura como `efetivo`
**pelo valor realmente pago e na data em que o dinheiro saiu** e, se o usuário parcelou o
restante no banco, cria o parcelamento.

A fatura nasce projetada no vencimento, mas quem paga adiantado tira o dinheiro da conta
antes — então `dataPagamento` reescreve a `data` do lançamento. **`faturaMes` não muda**: a
identidade da fatura continua sendo o mês do vencimento, e é ela que amarra o lançamento ao
ciclo do cartão. Por consequência, a data do pagamento **não desloca as parcelas** de um
parcelamento: elas seguem o fechamento do cartão, não o dia em que a fatura anterior foi
quitada.

O parcelamento **não é entidade nova**: vira uma `CompraCartao` comum, com `parcelas: N` e
`valorTotal = N × valor da parcela`, numa `CategoriaCartao` reservada chamada "Parcelamento"
— criada sob demanda por `categoriaParcelamentoDe`, no mesmo padrão de
`categoriaAssinaturasDe`, e escondida da seleção manual por `categoriasCartaoReservadasIds`
(`src/domain/categorias.ts`). Daí em diante ele percorre a mesma cadeia acima e aparece nas
faturas seguintes como qualquer compra parcelada.

A data dessa compra é a **data de fechamento da fatura paga**. Isso não é arbitrário: pela
regra de `mesFechamentoDaCompra`, compra no dia exato do fechamento cai na fatura seguinte —
que é onde a parcela 1 deve estar. Vale nas duas configurações de ciclo, sem aritmética de
data nova. Essa data também respeita um `AjusteFechamento` do mês, se houver um: usar o
`diaFechamento` padrão do cartão quando o mês tem um ajuste faria a parcela 1 cair na fatura
errada.

O app **não calcula juros**. Quem digita o número de parcelas e o valor de cada uma é o
usuário, lendo o que o banco mostrou; se houver juros, eles já estão embutidos na parcela.
`resumoParcelamento` (`src/domain/fatura.ts`) só explicita a diferença entre o total
parcelado e o que ficou de fora do pagamento — inclusive quando ela é **negativa**, caso em
que a UI mostra "Faltam" em vez de corrigir o número por baixo do pano.

**Ressalva — o único caminho que reescreve um `efetivo`.** Este é o único lugar do app onde
um lançamento já `efetivo` é alterado, e acontece só por ação explícita do usuário (parcelar
uma fatura confirmada dias antes, pela aba Cartão). Nenhuma sincronização automática faz
isso: a garantia de `diffSincronizacao` ("`efetivo` nunca é tocado") continua valendo
integralmente.

Duas bordas que decorrem do modelo e são intencionais: parcelas cujo vencimento já passou
não viram lançamento (`diffSincronizacao` só cria com `a.data > hoje`), então registrar um
parcelamento meses depois não ressuscita faturas antigas; e excluir a `CompraCartao` do
parcelamento remove as parcelas futuras mas **não** devolve o valor original à fatura que já
foi paga — essa reversão é manual.

## A projeção (`projetarBoxes`, `src/domain/projection.ts`)

Calcula três saldos por dia, do início ao `horizonte` recebido: `saldoEfetivo` (só
lançamentos `efetivo`), `saldoProjetado` (`efetivo` + `previsto`, ambos sem cenário) e
`saldoComCenarios` (`saldoProjetado` + lançamentos de cenários **ligados**). Um lançamento
com `cenarioId` só entra em `saldoComCenarios`, e só se o cenário estiver no conjunto
`cenariosLigados` — nunca soma em `saldoEfetivo`/`saldoProjetado` independentemente do seu
`status`.

O saldo-base da série é a soma dos `saldoInicial` (centavos) de todas as boxes
selecionadas — uma box sem saldo próprio (`saldoInicial: null`, caso da `"casa"`) contribui
`0`. O início da série é a menor `dataSaldoInicial` entre as boxes selecionadas (ou a menor
data de lançamento, se nenhuma box tiver saldo inicial próprio). Um lançamento com
`data <= dataSaldoInicial` da **sua própria** box é ignorado: já está contido no saldo
inicial informado. Além disso, todo lançamento com `data` anterior a esse início global é
descartado, mesmo pertencendo a uma box sem `dataSaldoInicial` próprio (`projection.ts`) —
o corte pela data mínima vale para a série toda, não só por box.

`config.horizonteProjecao` é o teto até onde a projeção (e a materialização de
recorrências/fatura) é calculada. `carregarTudo` (`src/db/repo.ts`) empurra esse valor para
`31/12` do ano seguinte automaticamente sempre que ele estiver defasado — "virada de ano
automática: o horizonte acompanha o calendário para sempre" (comentário no código). Não há
tela de Ajustes para editar `horizonteProjecao` diretamente; ele só muda por essa virada
automática ou por escrita direta de `salvarConfig`.

## Materialização de recorrências (`src/domain/recurrence.ts`, `materializarTodas`)

`materializar` compara as ocorrências esperadas da regra até o horizonte com os
lançamentos já vinculados a ela e devolve um diff: datas que faltam criar, ids de
`previsto` para excluir. Regras confirmadas pelo código:

- **`efetivo` nunca é excluído** (`materializar` só considera `previsto` para
  `excluirIds`) — é história.
- **Datas esperadas passadas (`<= hoje`) que ainda não existem não são recriadas.** Isso é
  um trade-off aceito e documentado no próprio código: uma recorrência com `dataInicio` no
  passado não materializa as ocorrências já vencidas antes de existir no banco.
- **Consequência não óbvia:** esse mesmo filtro (`d > hoje`) faz com que apagar
  manualmente (`excluirLancamento`) um `previsto` **futuro** de uma recorrência seja
  reversível sem querer — ele reaparece na próxima materialização (que roda a cada
  `iniciar()` do app, e a cada `salvarRecorrencia`), porque nada marca "foi descartado", só
  a ausência da data nos existentes é olhada. Só o descarte de uma data **passada** é
  permanente.
- **Exceção: recorrência de cenário (`rec.cenarioId` presente) materializa também o
  passado.** `materializarRecorrencia` (`src/db/repo.ts`) passa `incluirPassado: true` para
  `materializar` nesse caso, e o filtro `d > hoje` some inteiramente para essa regra: toda
  data esperada até o horizonte que ainda não existe é criada, `<= hoje` inclusive. O motivo
  é que a regra de "não ressuscitar" existe para não trazer de volta um previsto que o
  usuário descartou na fila de Pendentes (`pendentes`, `src/domain/projection.ts`) — e
  cenário nunca entra nessa fila (`pendentes` exclui `cenarioId` de propósito). Sem
  descarte possível, não há nada para respeitar: uma parcela de cenário com `dataInicio` no
  passado (ou = hoje) materializa normalmente. `efetivo` continua imune a exclusão — mas,
  na prática, lançamento de cenário nunca chega a `efetivo` por materialização, só por
  "Tornar real" (`converterCenarioEmReal`).
- **Todo `previsto` remanescente de uma recorrência é sobrescrito com o valor/categoria
  atuais da regra em toda materialização** (`.modify` em `materializarRecorrencia`,
  `src/db/repo.ts`) — por isso `LancEditor.tsx` não oferece "Salvar" para um `previsto` de
  recorrência (só "Confirmar", que aplica o valor editado *e* marca `efetivo` no mesmo
  passo): editar e deixar `previsto` seria apagado pela próxima sincronização.
- Recorrência inativa (`ativa: false`) não gera nada e exclui todos os `previsto`
  existentes vinculados a ela.

`materializarAssinatura` (`src/db/repo.ts`) reaproveita a mesma função `materializar` para
gerar `CompraCartao` a partir de `RecorrenciaCartao`, mas **não** segue as mesmas regras à
risca: `CompraCartao` não tem campo de status próprio, então para montar o diff o status de
cada compra existente é derivado comparando `data` com `hoje`
(`c.data <= hoje ? 'efetivo' : 'previsto'`) em vez de lido de um registro — não há
"histórico" preservado por edição manual como há para `Lancamento.status`. E
`excluirAssinatura` só apaga as compras **futuras** vinculadas à regra (`c.data > hoje`);
compras passadas ficam como histórico mesmo depois de a assinatura ser excluída.

## Conferência de saldo (`ConferenciaSaldo` e `ConferenciaBancos`, `src/ui/TelaHoje.tsx`)

Conferir é comparar o que o Flow **projeta** com o que o banco **diz**. Existem dois modos,
escolhidos pelo número de bancos da seleção — numa box concreta, nunca os dois ao mesmo tempo (na visão casa, cada box usa o seu modo, como descrito adiante):

- **Box sem banco:** campo único, gravando em `Box.saldoDeclaradoCent`. É o comportamento
  histórico, preservado byte a byte. Na visão `'casa'`, o modo Simples ainda grava em
  `Config.saldoDeclaradoCent`.
- **Box com bancos:** uma linha por banco, gravando em `Banco.saldoDeclaradoCent`. O total
  informado (`totalDeclaradoCent`, `src/domain/bancos.ts`) é que se compara com a projeção.

**Visão casa (Avançado): `ConferenciaCasa` e `conferenciaDaCasa`
(`src/domain/conferenciaPorBox.ts`).** Em vez de um campo único, a conferência é por box: só
entram boxes com saldo próprio (a box `"casa"` não entra). Cada box segue o seu modo: com
bancos, soma os bancos informados; sem bancos, usa `Box.saldoDeclaradoCent`. A diferença
(`diffCent`) só existe quando nenhuma box falta (`faltam` vazio) e há ao menos uma linha.

O "Total calculado no Flow" dessa conferência soma só as boxes com saldo próprio. Por isso ele pode
diferir do card "Saldo hoje · casa", que soma também os lançamentos da box casa.

**O valor antigo da box não é apagado** quando passam a existir bancos: ele deixa de ser
exibido e de entrar na conta, mas continua no banco de dados. Somar os dois níveis contaria o
mesmo dinheiro duas vezes; apagar destruiria dado para resolver um problema de exibição.
Excluir todos os bancos devolve o modo antigo, com o valor que estava lá — é isto que torna a
feature reversível.

**`totalDeclaradoCent` devolve `null` quando nenhum banco foi informado**, e nesse caso a tela
não exibe diferença alguma. "Informou zero" e "não informou" são estados diferentes: confundi-los
faria a tela acusar um descasamento do tamanho do saldo inteiro só porque o usuário ainda não
digitou.

**A reserva não entra na conferência.** A conferência compara o total real dos bancos com o
total real do Flow. `ConferenciaSaldo`, `ConferenciaBancos` e `ConferenciaCasa` recebem o saldo
real, nunca o disponível. O dinheiro reservado continua no banco, e o banco o mostra. Descontá-lo
de um lado só criaria uma diferença que não existe.

**Só é gravado o banco cujo valor mudou de fato.** `CampoValor` zera o próprio buffer no
primeiro foco (comportamento deliberado, usado em toda a base), então "marcar como editado
quando o `onChange` disparar" faria encostar num campo zerar um saldo já gravado. A decisão
usa o valor final comparado ao persistido, descartando esse primeiro `onChange`; alternar o
sinal `+/−` também conta como edição. Há testes para os três caminhos.

## Reserva por banco (`src/domain/reserva.ts`)

**Disponível = saldo real − soma das reservas dos bancos da visão.** A projeção
(`projetarBoxes`) e o saldo por box (`saldosPorBox`) seguem reais. A reserva é descontada só na
exibição: `descontarReserva` recebe a série que `projetarBoxes` devolve.

- `reservaDaVisao(bancos, boxIds)` soma as reservas dos bancos das boxes da visão. Na casa, são
  todas as boxes.
- `descontarReserva(serie, reservaCent)` subtrai a reserva de `saldoEfetivo`, `saldoProjetado`
  e `saldoComCenarios`, em todos os dias, inclusive os passados. A reserva é constante, então o
  gráfico não salta no dia em que ela foi criada. Com reserva `0`, devolve a própria série. O
  disponível pode ficar negativo.
- `bancosAbaixoDaReserva(boxIds, dados)` lista os bancos com reserva cujo saldo calculado
  (`saldoCalculadoBanco`, o mesmo de Ajustes → Bancos) é menor que a reserva. Devolve também
  quanto falta. Banco sem saldo informado não entra: sem saldo não há como comparar.

Mostram o disponível: o card Saldo hoje, o projetado, o delta, o gráfico e o saldo de cada box
na visão casa, na tela Hoje; o Saldo hoje, o gráfico, o gráfico expandido e o saldo por dia do
Fluxo; a tabela mensal, o menor saldo e o aviso de saldo negativo do Simular.

Mostram o saldo real: a conferência, o saldo calculado de cada banco, o dossiê e as
transferências entre bancos e entre boxes. A reserva vale nos modos Simples e Avançado: os
números do app não mudam com o modo.

O aviso de reposição usa `saldoCalculadoBanco` sem corte por data. Ele conta os lançamentos
efetivos depois da data do saldo informado e ignora previstos e cenários. Ele não mostra o que
ainda vai cair no banco: uma previsão por banco exige uma projeção por banco, que o Flow ainda
não tem.

## Backup e merge (`src/backup/backup.ts`)

**O que `validarBackup` garante:** `app === 'flow'`; `schema` é `1`, `2`, `3`, `4` ou `5`;
para cada schema, as tabelas correspondentes existem e são arrays (`TABELAS_V1` sempre;
**O que `validarBackup` garante:** `app === 'flow'`; `schema` é `1`, `2`, `3`, `4`, `5`, `6` ou `7`;
para cada schema, as tabelas correspondentes existem e são arrays (`TABELAS_V1` sempre;
`TABELAS_CARTAO` a partir do schema 2; `TABELAS_VIAGEM` a partir do schema 3;
`TABELAS_BANCO` a partir do schema 4; `TABELAS_AJUSTE_FECHAMENTO` — `ajustesFechamento` — a
partir do schema 5; `TABELAS_NOTA` — `notasFiscais` — a partir do schema 6; `TABELAS_CNPJ` —
`cnpjsCategoria` — a partir do schema 7); backups de
schema antigo recebem as tabelas novas como array vazio; `dados.config` é um objeto de
verdade — `null`, array e primitivo são rejeitados com mensagem própria — e sai de
`validarBackup` sempre com `id: 'config'`, a chave primária do registro único. `mesclar`
sempre mantém a `config` local (`atual.config`), nunca a do backup.

**Exceção deliberada no preenchimento de `bancos`, `ajustesFechamento` e `notasFiscais`.** As
demais tabelas novas são preenchidas com `[]` conforme o **número do schema**; estas três são
preenchidas conforme a **chave não ser um array**. A diferença nasceu com `bancos`, porque
circularam builds intermediários que já gravavam `bancos` num backup ainda marcado como
`schema: 3` — condicionar ao schema apagaria esses bancos reais, trocando-os por lista vazia,
em silêncio. `ajustesFechamento` seguiu o mesmo raciocínio por precaução. Para `notasFiscais`
o risco é concreto: a entidade nasceu num branch que carimbava os backups como `schema: 5`, e
o número só subiu para 6 na integração — existem arquivos de schema 5 com notas reais dentro.
Há teste dedicado a `bancos` e a `notasFiscais` (`src/backup/backup.test.ts`): se alguém
trocar a condição pelo número do schema, ele falha.

**O que `validarBackup` não garante** (validação rasa, por desenho — CLAUDE.md já registra
isso; aqui é a leitura precisa do código):

- Não valida o **conteúdo** dos registros dentro dos arrays — nenhum campo de `Box`,
  `Lancamento` etc. é checado. Um item malformado dentro de um array passa.
- Não valida forma nem futuro de `alteradoEm` — a comparação de desempate em `mesclar` é
  string (`x.alteradoEm > existente.alteradoEm`), então um `alteradoEm` futuro ou um
  formato de data diferente altera o resultado do desempate sem erro.
- Não valida os **campos** de `config` além de ela ser um objeto: um `config: {}` passa. A
  forma é checada, o conteúdo não — e `carregarTudo` não conserta, porque só repõe a config
  quando ela **não existe** (`!config`); com `horizonteProjecao` ausente, a comparação
  `undefined < horizonteMinimo` é `false` e a virada de ano automática não dispara. Só
  acontece com backup editado à mão: todo backup gerado pelo app carrega a config inteira.
- Não impõe unicidade de `id` dentro de um mesmo array, nem consistência referencial
  (`boxId`, `categoriaId`, `cartaoId` etc. apontando para algo que existe).

`mesclar`: por tabela, uma `Map` por `id`; um registro do backup substitui o local só se
`alteradoEm` for estritamente maior (`>`) — em empate, vence o que já estava
(`existente`, ou seja o `atual` da chamada). `config` nunca vem do backup em modo mesclar
(vem sempre de `atual`); só o modo "substituir" da UI grava a `config` do backup, direto,
sem passar por `mesclar`.

**A box `casa` não duplica no mesclar.** Cada instalação cria a sua box `casa` com `id` novo (`iniciar()`). Mesclar só por `id` traria a casa do backup como segunda box, e os dados dela ficariam fora da casa que o app usa. Por isso `mesclar` troca o `id` de toda box de nome `casa` do backup pelo da casa de `atual`, em tudo que aponta para ela (`boxId` de categorias, lançamentos, recorrências, cartões e bancos; `escopo` de cenários), e descarta a casa do backup. Quem já mesclou antes desta regra pode ter duas boxes `casa`: `iniciar()` chama `unificarCasasDuplicadas` (`repo.ts`), que junta as casas na criada primeiro (empate pelo `id`) e aponta para ela tudo que apontava para as outras, incluindo `config.boxPadraoId`. Os registros que mudam de box ganham `alteradoEm` novo, para um backup antigo não desfazer a união. A função é idempotente e só marca "mudanças sem backup" quando mexe em algo.

## Invariantes

Confirmadas no código:

- **Valores monetários são centavos inteiros.** Não há checagem de tipo nem de runtime que
  rejeite fração — é convenção mantida por construção: toda entrada de valor na UI passa
  por `empurrarDigito`/`digitosParaCentavos` (`src/domain/money.ts`), que só produzem
  inteiros, e toda aritmética de domínio (`valorParcela`, `projetarBoxes` etc.) usa só
  `+`/`-`/`Math.floor` sobre esses inteiros. Um valor fracionário entrando por outra via
  (import de backup malformado, por exemplo) não é rejeitado em lugar nenhum.
- **Datas são `"AAAA-MM-DD"`.** Também é convenção, não um tipo validado em runtime
  (`ISODate` é só um alias de `string`, `src/domain/types.ts`). Mantida por construção:
  `dates.ts` é o único lugar que gera essas strings a partir de aritmética de data, e
  `<input type="date">` (`CampoData.tsx`) já emite nesse formato nativamente.
- **`money.ts` é o único lugar que formata centavos como reais** (`formatarBRL`) — não há
  outro `toLocaleString('pt-BR', { style: 'currency', ... })` nem literal `'R$'` fora dele
  no código de produção (buscado em `src/ui/**`).
- **`dates.ts` é o único lugar que faz aritmética de calendário sobre `ISODate`** — somar
  dias/meses, clampar o dia ao fim do mês (`dataComDia`), enumerar intervalos
  (`diasEntre`). Ele **não** é o único lugar que faz parse nem formatação: `fatura.ts` e
  `recurrence.ts` quebram a string com `split('-')` para chamar `dataComDia`, e ~10
  componentes de UI reformatam `AAAA-MM-DD` → `DD/MM/AAAA` inline em vez de chamar
  `formatarDataBR` (`TelaHoje.tsx`, `TelaCartao.tsx`, `FaturaResumo.tsx`,
  `LancamentosSheet.tsx`, `ajustes/Versao.tsx`, entre outros), além dos quatro que chamam
  `toLocaleDateString('pt-BR', ...)` para nomes de mês/dia da semana (`TelaFluxo.tsx`,
  `TelaAnalises.tsx`, `FluxoChartModal.tsx`, `EvolucaoMensalChart.tsx`).
- **Cenário nunca é `efetivo`** — garantido: `salvarLancamento` e `atualizarLancamento` (e,
  por ela, `confirmarPendente`) recusam `status: 'efetivo'` com `cenarioId`; o `LancEditor`
  não mostra "Confirmar" nele. `substituirTudo` (import de backup) continua fora da trava,
  como os outros caminhos do quinto escritor.
- **`efetivo` é imutável por materialização/sincronização automática** — garantido: nem
  `materializar` (`src/domain/recurrence.ts`) nem `diffSincronizacao`
  (`src/domain/fatura.ts`) tocam um lançamento com `status: 'efetivo'`. A única forma de um
  `efetivo` mudar é edição manual explícita (`LancEditor` → `repo.atualizarLancamento`) ou
  exclusão manual (`repo.excluirLancamento`).
- **No máximo uma `ConferenciaFatura` por `cartaoId`+`mes`, e no máximo um
  `AjusteFechamento` por `cartaoId`+`mes`** — mantida por código nos dois caminhos de
  escrita, não pelo schema: o índice composto `[cartaoId+mes]` em `src/db/database.ts`
  **não** é declarado único (sem prefixo `&` no schema Dexie), em nenhuma das duas tabelas.
  Para `ConferenciaFatura`, a escrita manual passa por `salvarConferenciaFatura`
  (`src/db/repo.ts`, busca-então-grava), e o import de backup passa por `dedupConferencias`
  (`src/domain/fatura.ts`). Para `AjusteFechamento`, a escrita manual passa por
  `salvarAjusteFechamento` (mesmo padrão busca-então-grava), e o import de backup passa por
  `dedupAjustesFechamento` (`src/domain/fatura.ts`). Os dois `dedup*` rodam nos **dois**
  modos de import: dentro de `mesclar` no modo "mesclar", e dentro de `substituirTudo` no
  modo "substituir", que não passa por `mesclar`. A regra é a mesma nos quatro caminhos:
  vence o `alteradoEm` mais recente, empate desempata pelo `id` maior — resultado
  independente da ordem de entrada.
- **Viagens não se sobrepõem** — expectativa, não garantida pelo schema nem pelo repo: só
  `ajustes/Viagens.tsx` chama `viagensSobrepoem` antes de salvar. `repo.salvarViagem`,
  `repo.atualizarViagem` e `substituirTudo` (import de backup) não checam nada; havendo
  sobreposição, `viagemAtivaEm` devolve a primeira viagem do array cujo intervalo contém a
  data, e `TelaLancar.tsx` usa esse valor para marcar `viagemId` automaticamente no
  lançamento.
- **No máximo uma `NotaFiscalSalva` por `compraCartaoId`** — mantida por código, não pelo
  schema: `compraCartaoId` (`src/db/database.ts`) é índice comum, sem prefixo `&`. Ao
  contrário do padrão usado para `ConferenciaFatura` (acima), aqui a unicidade **não** é
  reforçada no import de backup — só no caminho de escrita manual,
  `repo.salvarNotaFiscal`, que apaga qualquer nota existente da mesma compra dentro da
  transação antes de gravar a nova. Duas consequências, honestas e sem correção nesta
  entrega:
  - **Um merge de backup pode deixar duas notas para a mesma compra.** `mesclar`
    (`src/backup/backup.ts`) funde `notasFiscais` como qualquer outra tabela — por `id` — e
    `id` de nota não carrega `compraCartaoId`; se dois dispositivos anexam notas diferentes
    à mesma compra antes de sincronizar, os dois registros têm ids distintos e o merge
    mantém as duas linhas. A UI não quebra: `notaDaCompra` (`src/domain/notaFiscal.ts`)
    escolhe a de `alteradoEm` mais recente e ignora a outra, que fica sobrando no banco.
  - **Uma nota órfã ainda é possível, mas só por merge.** Os três caminhos que apagam
    `CompraCartao` em `src/db/repo.ts` apagam as notas dela na mesma transação:
    `excluirCompraCartao`, `excluirAssinatura` (cancelar uma assinatura remove as compras
    futuras dela) e o diff de `materializarAssinatura` (a regra muda e uma ocorrência
    futura já gerada é recriada com outro id). Nenhum deles deixa nota para trás no próprio
    dispositivo. Sobra um caso: dois dispositivos. Um exclui a compra, o outro anexa a nota
    a ela antes de sincronizar; o merge une por `id` e nunca remove uma chave presente num
    dos lados, então a nota chega sem a compra. Uma nota órfã fica invisível — nenhuma tela
    busca nota sem compra correspondente — e não afeta nenhum cálculo, porque nota nunca
    entra em projeção. Não há varredura de limpeza para esse caso nesta entrega.
