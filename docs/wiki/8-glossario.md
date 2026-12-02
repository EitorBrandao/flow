# Glossário

: efetivo | Lançamento confirmado; entra no saldo real.
: previsto | Ainda não aconteceu (ou não foi confirmado); entra só na projeção.
: pendente | [Previsto](#glossario/previsto) cuja data já chegou/passou — espera confirmação na tela Hoje.
: box casa | Visão consolidada das boxes pessoais + gastos compartilhados; sem saldo próprio, calculada na hora. O Lançar e as telas de configuração por box não operam sobre a casa: pedem uma box. Bancos e Importar também pedem uma box; só o item novo de um cenário da casa ainda é gravado nela.
: cenário | Conjunto de lançamentos hipotéticos, ligável/desligável, para simular "e se?". Pertence a uma visão (a casa ou uma box) e só aparece nela — veja [Simular](#telas/simular), no Fluxo.
: fatura | Não fica pronta guardada em lugar nenhum: o app monta ela na hora, a partir das compras do cartão e do ciclo de fechamento.
: ciclo de fechamento | Janela de datas de compra que cai numa mesma fatura, contada a partir do dia de fechamento do cartão.
: conferência | Comparação manual entre o saldo/fatura do app do banco e o que está lançado no Flow.
: banco | Conta bancária dentro de uma box. Você informa o saldo de vez em quando; o Flow soma os lançamentos do banco depois dessa data. Um dos bancos da box é o padrão, marcado em todo lançamento novo.
: reserva | Valor fixo que você deixa sempre num banco, informado em Ajustes → Bancos. O Flow não o conta como disponível: o saldo mostrado é o saldo real menos a reserva. A conferência continua com o saldo real.
: parcelamento de fatura | Sobra de uma fatura paga em parte, dividida em parcelas pelo banco ou jogada inteira no mês seguinte. Vira uma compra do cartão e entra nas faturas seguintes.
: horizonte de projeção | Até onde o app calcula o saldo projetado à frente.
: atalho de lançamento | Combinação de categoria e destino (box ou cartão) que você mais repetiu nos últimos dois meses, com o valor da última vez. Aparece ao tocar no (+), para encurtar o caminho — abre o formulário preenchido, sem gravar nada.
: chave de acesso | Número de 44 dígitos que identifica uma nota fiscal eletrônica; extraído do QR-code, é usado para buscar o XML da nota fora do Flow.
: item da nota | Uma linha de produto do XML da nota fiscal (nome e valor); o Flow usa os itens para mostrar como o total de uma compra do cartão se distribuiu.
: transferência entre bancos | Mover dinheiro de um banco para outro da mesma box (Hoje → Conferir). Não existe na "casa". Cria um lançamento de saída e um de entrada, visíveis no Fluxo mas fora dos totais de Análises — não é ganho nem gasto real. O saldo calculado dos dois bancos muda na hora.
: transferência entre boxes | Mover dinheiro de uma box para outra (Hoje → Conferir). Não usa a "casa". Cria um lançamento de saída na box de origem e um de entrada na de destino, visíveis no Fluxo mas fora dos totais de Análises. O saldo somado da casa não muda.
: conferência por extrato | Importar o extrato do banco ou a fatura do cartão em Ajustes e comparar cada linha com o que já está lançado, item a item, antes de decidir o que gravar. Diferente da conferência manual: aqui é o Flow que classifica, e você só ajusta o que discorda.
: sobra | Num extrato importado, um lançamento que está no Flow mas não aparece no arquivo do banco, dentro do período que o arquivo cobre. Chama atenção para um lançamento duplicado ou inventado; a ação padrão é manter, nunca excluir.
: a classificar | Categoria criada sob demanda, na box ou no cartão, para o lançamento novo de uma conferência por extrato — "a classificar (entrada)" quando é entrada na box. Reclassifique quando quiser, em Categorias ou em Categorias do cartão.
: estorno | Lançamento com valor negativo numa categoria, como a devolução de uma compra. Aparece com o rótulo "estorno" e com a cor do efeito no saldo: verde quando devolve dinheiro (estorno de gasto), vermelho quando tira (estorno de ganho).
