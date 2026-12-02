# Reserva por banco — desenho

**Data:** 2026-12-01
**Origem:** pedido do usuário em 2026-12-01.
**Mockup:** aprovado pelo usuário em 2026-12-01, pelo chat, em quatro telas: Bancos, Visão (normal e com aviso), Conferir e Fluxo. O mockup usou o CSS real do app e dados sintéticos.

## Problema

O usuário mantém um valor fixo parado em alguns bancos: um piso no banco que paga as assinaturas e outro no banco que paga o cartão. Todo valor acima disso vai para um banco que rende. Para o usuário, esses valores fixos valem zero: não são dinheiro disponível.

Hoje o Flow soma tudo como disponível. O saldo do Hoje, a projeção e os avisos de saldo negativo contam um dinheiro que o usuário não quer gastar.

## Decisões do usuário

| Tema | Decisão |
|---|---|
| O que é a reserva | Um valor fixo por banco, não o banco inteiro. |
| Onde desconta | Em todo lugar que mostra saldo: card Saldo hoje, projetado, gráficos, saldo por dia do Fluxo, simuladores e avisos de negativo. |
| Conferência | Não muda. Continua comparando o total real dos bancos com o total real do Flow. |
| Linha "Reservado" | Aparece no card Saldo hoje do Hoje e no Saldo hoje do Fluxo. Os simuladores descontam sem mostrar a linha. |
| Aviso de reposição | Só pelo saldo de hoje do banco. A previsão futura por banco fica para o backlog. |
| Implementação | A projeção continua real. A reserva é descontada na exibição, por uma função de domínio. |

## Regra

- **Disponível = saldo real − soma das reservas dos bancos da visão.**
- Visão de uma box: as reservas dos bancos dessa box.
- Visão casa: as reservas dos bancos de todas as boxes da visão.
- A reserva é uma constante. O desconto vale em todos os dias da série, inclusive os passados. O gráfico não salta no dia em que a reserva foi criada.
- A reserva só existe em banco. Uma box sem bancos não tem reserva.
- A reserva vale nos dois modos, Simples e Avançado. Os números do app não mudam com o modo.

## Modelo de dados

- `Banco` ganha o campo opcional `reservaCent?: number | null`, em centavos inteiros.
- Ausente, `null` ou `0` significa sem reserva. A gravação normaliza `0` para `null`.
- O valor é sempre ≥ 0. O formulário não aceita sinal negativo.
- O campo não é indexado, então o schema Dexie não precisa de versão nova.
- O backup leva o campo junto com a linha da tabela `bancos`. Um backup antigo sem o campo importa como "sem reserva". O plano confere se `validarBackup` aceita o campo novo e rejeita um valor inválido (negativo, não inteiro).

## Domínio

Funções novas em `src/domain/bancos.ts` (ou num arquivo novo `src/domain/reserva.ts`, decisão do plano):

- `reservaDaVisao(bancos, boxIds): number`: a soma das reservas dos bancos das boxes da visão. Devolve `0` sem reserva.
- `descontarReserva(serie: DiaSaldo[], reservaCent): DiaSaldo[]`: devolve uma série nova, com `saldoEfetivo`, `saldoProjetado` e `saldoComCenarios` menos a reserva. Com reserva `0`, devolve a série sem mudança.
- `bancosAbaixoDaReserva(bancos, boxIds, lancamentos, hoje)`: a lista dos bancos com reserva cujo `saldoCalculadoBanco` de hoje é menor que a reserva. Cada item traz o banco e quanto falta (`reserva − saldo`). Um banco sem saldo informado (`saldoCalculadoBanco` nulo) não entra.

`projetarBoxes` e `saldosPorBox` não mudam.

## Telas

### Ajustes → Bancos

- O formulário de edição do banco ganha o campo **"Reserva (opcional)"**, com `CampoValor`, depois de "Data do saldo".
- Texto de ajuda: "Valor que fica sempre neste banco. O Flow não conta esse valor como disponível."
- Na lista, um banco com reserva mostra "Reserva: R$ X" abaixo do saldo calculado. Um banco sem reserva não mostra a linha.

### Hoje → Visão

- O card Saldo hoje mostra o disponível. Logo abaixo, a linha "Reservado: R$ X", no padrão da linha "projetado: …". Sem reserva, a linha não aparece.
- O delta dos próximos 28 dias, o projetado e o gráfico usam a série descontada.
- A lista de saldo por box, na visão casa, mostra o disponível de cada box: o saldo dela menos a reserva dos bancos dela.
- **Aviso de reposição:** um card com o rótulo "Reserva · repor", no formato do card de pendentes (`.card.pendentes-resumo`). Fica acima do card Saldo hoje. Uma linha por banco abaixo da reserva: "Banco X está R$ Y abaixo da reserva — transfira para repor." O link "Ver a conferência →" abre a aba Conferir. O card some quando nenhum banco está abaixo da reserva.

### Hoje → Conferir

Sem mudança. O total informado e o "Total calculado no Flow" continuam reais.

### Fluxo

- O Saldo hoje da prévia do gráfico mostra o disponível, com a linha "Reservado: R$ X" logo abaixo.
- O gráfico, o gráfico expandido (`FluxoChartModal`) e o saldo por dia da Lista usam a série descontada.

### Simular

- `SimuladorFluxo` e `SimuladorSimples` usam a série descontada. A tabela mensal, o menor saldo e o aviso "o saldo fica negativo em …" passam a valer sobre o disponível.
- O aviso de negativo dispara quando o usuário entraria na reserva. O texto não muda.

## Pontos de chamada

Levantados por grep em 2026-12-01. O plano refaz o grep antes de começar.

| Arquivo | Uso | Recebe |
|---|---|---|
| `src/ui/TelaHoje.tsx` | Card Saldo hoje, delta, projetado, `BalanceChart` | Série descontada |
| `src/ui/TelaHoje.tsx` | Lista de saldo por box (visão casa) | Disponível por box |
| `src/ui/TelaHoje.tsx` | `ConferenciaSaldo`, `ConferenciaBancos`, `ConferenciaCasa` | Série real (sem mudança) |
| `src/domain/conferenciaPorBox.ts` | Conferência da casa | Real (sem mudança) |
| `src/ui/TelaFluxo.tsx` | Saldo hoje da prévia, saldo por dia, delta do filtro, `BalanceChart` | Série descontada |
| `src/ui/FluxoChartModal.tsx` | Gráfico expandido | Série descontada (recebida do Fluxo) |
| `src/ui/SimuladorFluxo.tsx` | Tabela mensal, `negativoEm`, aviso | Série descontada |
| `src/ui/SimuladorSimples.tsx` | Menor saldo, `negativoEm` | Série descontada |
| `src/ui/CenarioCard.tsx` | "negativo em …" | Data já calculada (sem mudança) |
| `src/ui/ajustes/Bancos.tsx` | Edição e lista de bancos | Campo novo |
| `src/db/repo.ts` | `atualizarBanco` | Campo novo no patch |
| `src/backup/backup.ts` | Validação e merge | Campo novo |
| `src/dossie/` | Retrato e invariantes da projeção | Real (sem mudança) |

O dossiê continua descrevendo a projeção real. O roteiro sintético não cria reserva, então o dossiê gerado não muda.

## Fora do escopo

- Previsão do aviso de reposição por lançamento futuro. Exige uma projeção por banco, que o Flow ainda não tem. Vai para o backlog.
- Botão de transferir direto no aviso.
- Reserva em box sem bancos.

## Testes

- Domínio: `reservaDaVisao` com box, casa, banco sem reserva e reserva `0`. `descontarReserva` com reserva `0` e com série vazia. `bancosAbaixoDaReserva` com saldo igual à reserva (não avisa), abaixo (avisa), banco sem saldo informado (não avisa) e saldo negativo.
- Backup: exporta e importa com o campo; importa backup antigo sem o campo; rejeita reserva negativa ou não inteira.
- UI: card Saldo hoje com e sem reserva; aviso aparece e some; conferência continua com o total real; Fluxo e Simular descontam.
- Varredura com Playwright nas telas Bancos, Hoje e Fluxo.

## Documentação

- `docs/dominio.md`: a regra da reserva e o que a conferência deixa de fora.
- `docs/wiki/`: a reserva no capítulo de bancos e no do Hoje.
- `docs/estilo/catalogo.md`: só se o plano criar classe nova. O mockup não precisou de nenhuma.
- Fragmento em `changelog.d/`, tipo `adicionado`.
