# Reserva por banco — plano de implementação

> **Para agentes:** use a skill `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans` para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** o usuário informa, por banco, um valor de reserva. O Flow desconta esse valor de tudo que mostra como saldo disponível: Saldo hoje, projetado, gráficos, saldo por dia do Fluxo, Simular e avisos de saldo negativo. A conferência continua real. Quando um banco fica abaixo da reserva, a tela Hoje avisa e leva o usuário à conferência.

**Arquitetura:** a projeção continua real. `projetarBoxes` e `saldosPorBox` não mudam. Um arquivo de domínio novo, `src/domain/reserva.ts`, tem três funções puras: `reservaDaVisao` soma as reservas da visão, `descontarReserva` devolve a série com a reserva descontada e `bancosAbaixoDaReserva` lista os bancos que precisam de reposição. Cada tela que mostra saldo disponível chama `descontarReserva` sobre a série real. O campo novo, `Banco.reservaCent`, é opcional e não é indexado: o schema Dexie não muda.

**Tecnologias:** React 18, TypeScript, Zustand, Dexie, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-reserva-por-banco-design.md`. O usuário aprovou o mockup em 2026-12-01, pelo chat, em quatro telas: Bancos, Visão (normal e com aviso), Conferir e Fluxo.

## Restrições globais

- Valores monetários são centavos inteiros. A reserva é sempre inteira e maior ou igual a zero.
- Salve todo arquivo em UTF-8 sem BOM. No PowerShell 5.1, não use `Set-Content` nem `Out-File`.
- Nenhuma dependência nova. Não mude `scripts/`, `vite.config.ts`, `tsconfig.json`, scripts do `package.json` nem `.claude/`.
- Dados de teste sintéticos. Nenhum valor, nome ou termo real em teste, doc, fragmento ou wiki.
- Todo texto para o usuário em português, sem mistura de inglês.
- Antes de editar a UI, leia `docs/estilo-visual.md`. As tarefas 3, 4 e 5 mudam `src/ui/**`. Nenhuma cria classe CSS nem componente novo em `src/ui/`, então `docs/estilo/catalogo.md` não muda. O aviso de reposição reaproveita `.card.pendentes-resumo`, `.secao`, `.rotulo`, `.acao`, `.pendentes-resumo-ver` e `.pendentes-resumo-linha`.
- Consistência entre telas: o mesmo conceito aparece do mesmo jeito em toda tela. "Reservado: R$ X" tem o mesmo texto no Hoje e no Fluxo. O disponível tem a mesma série em Hoje, Fluxo e Simular.
- Rode `npm test` completo antes de dizer que uma tarefa terminou. Rodar só o arquivo mexido não basta.
- Escreva testes de caso-limite, não só do caminho feliz.
- Nunca use `{ timeout: n }` numa chamada de `findBy*`. Não aperte os timeouts de `vite.config.ts` nem de `src/test-setup.ts`.
- Todo prompt de subagente leva o caminho absoluto do worktree `C:\Users\eitor\Claude\ProjetoFinancas\.worktrees\reserva-por-banco` e a frase "não toque no checkout principal". Antes da primeira edição, rode `git rev-parse --show-toplevel`: o resultado deve ser o worktree.
- Versão e `CHANGELOG.md` só mudam na integração. Esta feature só cria o fragmento `changelog.d/adicionado-reserva-por-banco.md`.

## Modelo por tarefa

| Tarefa | Complexidade | Implementa | Revisa |
|---|---|---|---|
| 1 Modelo, repo, backup e invariante do campo `reservaCent` | complexa (muda `src/db/` e `src/backup/`) | Sonnet | Opus |
| 2 Funções de domínio de `src/domain/reserva.ts` | complexa (função de `src/domain/`) | Sonnet | Opus |
| 3 Ajustes → Bancos: campo e linha "Reserva" | simples (um arquivo de `src/ui/`) | Haiku | Opus |
| 4 Hoje: card Saldo hoje, "Reservado", saldo por box e aviso de reposição | simples (um arquivo de `src/ui/`, mais testes) | Haiku | Opus |
| 5 Fluxo, gráfico expandido e Simular | intermediária (três arquivos de `src/ui/`) | Haiku | Sonnet, depois Opus |
| 6 Documentação: `docs/dominio.md`, wiki e fragmento de changelog | simples (só docs) | Haiku | Opus |
| 7 Varredura com Playwright | — | sessão principal (executor) | Opus |

Ordem: sequencial, 1 → 2 → 3 → 4 → 5 → 6 → 7. A tarefa 2 consome o campo da tarefa 1. As tarefas 3, 4 e 5 consomem a tarefa 2. As tarefas 4 e 5 não editam o mesmo arquivo, mas a regra "rodar `npm test` completo" pede a árvore estável, então não as paralelize. A revisão final do branch inteiro é do Opus.

Nota sobre a classificação: a regra do CLAUDE.md marca como intermediária só a tarefa que muda mais de um arquivo de `src/ui/`. A tarefa 4 mexe num arquivo só (`TelaHoje.tsx`), então a regra a classifica como simples, embora seja a maior. O Opus revisa tudo de qualquer forma.

## Pontos de chamada

Levantados por grep em 2026-12-01, neste branch (`reserva-por-banco`, a partir de `dc4ed37`). Refaça o grep antes de começar:

```
grep -rnE "projetarBoxes|saldosPorBox|saldoEfetivo|saldoProjetado|saldoComCenarios|menorSaldo|primeiroDiaNegativo|resumoMensal|atualizarBanco|salvarBanco|saldoCalculadoBanco" src --include=*.ts --include=*.tsx
```

Se aparecer um ponto de chamada que a tabela não lista, pare e avise o usuário antes de seguir.

| Ponto de chamada | Muda? | Por quê |
|---|---|---|
| `src/domain/projection.ts` `projetarBoxes` | Não | A projeção continua real. A reserva é descontada na exibição. |
| `src/domain/saldoPorBox.ts` `saldosPorBox` | Não | Continua real. A tela Hoje desconta a reserva de cada box depois, com `reservaDaVisao`. |
| `src/domain/conferenciaPorBox.ts` (usa `saldosPorBox`) | Não | A conferência compara o total real dos bancos com o total real do Flow. |
| `src/domain/simulacao.ts` `resumoMensal`, `menorSaldo`, `primeiroDiaNegativo` | Não | São funções puras sobre uma série. Quem chama passa a série já descontada. Os testes delas seguem verdes. |
| `src/domain/aggregations.ts` `resumoMensal` | Não | É outra função, de mesmo nome: resumo de ganhos e gastos da aba Análises. Não olha saldo. |
| `src/domain/bancos.ts` `saldoCalculadoBanco` | Não | O saldo calculado do banco é real. `bancosAbaixoDaReserva` o consome. |
| `src/dossie/retrato.ts`, `src/dossie/serializar.ts` | Não | O retrato descreve a projeção real. O roteiro sintético não cria reserva, então o dossiê gerado não muda. |
| `src/dossie/invariantes.ts` `projetarBoxes` (linha ~351) | Não | Confere a série real contra os deltas. |
| `src/dossie/invariantes.ts` `valoresMonetariosDe` | **Sim** | Ganha `banco.reservaCent`, para o invariante "valores monetários são inteiros" cobrir o campo novo (tarefa 1). |
| `src/dossie/roteiro.ts` `salvarBanco` (linhas 57, 58, 145) | Não | Cria bancos sem reserva. |
| `src/db/repo.ts` `salvarBanco` | **Sim** | Normaliza `reservaCent` quando a entrada traz o campo (tarefa 1). |
| `src/db/repo.ts` `atualizarBanco` | **Sim** | O patch aceita `reservaCent`, com normalização e validação (tarefa 1). |
| `src/db/repo.ts` `excluirBanco` | Não | Apaga o banco inteiro. A reserva some junto, e o desconto some da exibição. |
| `src/db/repo.ts` `transferirEntreBancos` e `src/domain/transferencia.ts` | Não | A transferência grava duas pernas com `bancoId`. O saldo calculado muda, e o aviso de reposição some sozinho quando o banco volta à reserva. |
| `src/backup/backup.ts` `validarBackup` | **Sim** | Hoje a validação não olha campo nenhum de banco. Passa a rejeitar `reservaCent` negativo ou não inteiro. A validação só fica mais rígida (tarefa 1). |
| `src/backup/backup.ts` `mesclar` | Não | `mesclarTabela` mescla a linha inteira de `bancos` por id. O campo novo viaja junto. Um teste confirma. |
| `src/importar/*` (importação de extrato e fatura) | Não | Nenhum arquivo de `src/importar/` lê, grava ou valida `Banco`. O grep por `Banco`, `bancos` e `bancoId` só acha a palavra "banco" em comentário. `aplicar.ts` grava lançamentos, nunca bancos. |
| `src/ui/ajustes/Bancos.tsx` `atualizarBanco`, `salvarBanco` | **Sim** | Campo "Reserva (opcional)" e linha "Reserva: R$ X" (tarefa 3). |
| `src/ui/TelaHoje.tsx` `projetarBoxes` (memo `serie`) | **Sim** | Ganha a série descontada `serieDisp`, usada no card, no delta, no projetado e no `BalanceChart` (tarefa 4). |
| `src/ui/TelaHoje.tsx` `saldosPorBox` (memo `saldosBoxes`) | **Sim** | A lista por box na casa mostra o disponível de cada box (tarefa 4). |
| `src/ui/TelaHoje.tsx` `ConferenciaSaldo`, `ConferenciaBancos`, `ConferenciaCasa`, `TotalFlow` | Não | Recebem `deHoje.saldoEfetivo` real. A tarefa 4 mantém `serie` e `deHoje` reais e acrescenta nomes novos para o disponível. Um teste trava isto. |
| `src/ui/TelaHoje.tsx` `atualizarBanco` (linhas ~508 e ~528) | Não | Gravam o saldo declarado na conferência. O patch não leva `reservaCent`, que fica como está. |
| `src/ui/TelaHoje.tsx` `saldoCalculadoBanco` (linhas ~167 a ~199) | Não | É a transferência entre bancos. Mostra saldo calculado real. |
| `src/ui/TransferirEntreBoxes.tsx` `saldoCalculadoBanco` | Não | Mostra saldo calculado real do banco. |
| `src/ui/TelaFluxo.tsx` (memo `serie`, `saldoPorDia`, `deHoje`, `BalanceChart`, `FluxoChartModal`) | **Sim** | A série passa a ser a descontada: card Saldo hoje, "Reservado", saldo por dia, delta do filtro e gráficos (tarefa 5). |
| `src/ui/FluxoChartModal.tsx` | Não | Recebe `serie` de `TelaFluxo`. Já chega descontada. |
| `src/ui/BalanceChart.tsx` | Não | Desenha a série que recebe. |
| `src/ui/SimuladorFluxo.tsx` (`serieDe`, `resumoMensal`, `primeiroDiaNegativo`) | **Sim** | `serieDe` devolve a série descontada: tabela mensal, menor saldo e aviso (tarefa 5). |
| `src/ui/SimuladorSimples.tsx` (`menorSaldo`, `primeiroDiaNegativo`) | **Sim** | A série descontada alimenta o menor saldo e o aviso (tarefa 5). |
| `src/ui/CenarioCard.tsx` | Não | Recebe a data de "negativo em …" já calculada por `SimuladorFluxo`. |
| `src/state/store.ts` | Não | `boxIdsSelecionadas` já resolve as boxes da visão. A reserva não entra no store: sai de `dados.bancos`. |
| Caminhos de exclusão, importação de backup e pagamento | Não | Exclusão de box, de banco e de lançamento: a reserva vive no banco e sai com ele. Pagamento de fatura e confirmação de pendente só gravam lançamentos. Importar backup passa por `validarBackup` e `mesclar` (tarefa 1). |

## Decisões de desenho deste plano

1. **Arquivo novo `src/domain/reserva.ts`**, e não `bancos.ts`. Razão: `bancos.ts` já tem 100 linhas de vínculo e saldo. As três funções novas dependem de `DiaSaldo` (`projection.ts`) e de `saldoCalculadoBanco` (`bancos.ts`). O arquivo novo evita importação circular e é fácil de testar.
2. **`bancosAbaixoDaReserva` recebe `(boxIds, dados, hoje)`**, e não `(bancos, boxIds, lancamentos, hoje)` como a spec lista. Razão: `saldoCalculadoBanco` precisa de `categorias`, `cartoes` e `bancos` além dos lançamentos. O tipo `DadosDeBanco` (já exportado por `bancos.ts`) agrega os quatro. Os lançamentos com data depois de `hoje` ficam fora da conta, como a spec pede ("saldo de hoje").
3. **A reserva sai de `dados.bancos`, filtrada por `boxIds`.** Nenhum campo novo no store.
4. **A série real fica nos nomes de sempre (`serie`, `deHoje`) na tela Hoje**, porque a conferência a consome. O disponível ganha nomes novos (`serieDisp`, `deHojeDisp`). Na tela Fluxo, a conferência não existe: a série descontada substitui a `serie`.

---

### Tarefa 1: Campo `reservaCent` no modelo, no repo e no backup

**Arquivos:**
- Modificar: `src/domain/types.ts` (interface `Banco`)
- Modificar: `src/db/repo.ts` (`salvarBanco`, `atualizarBanco`, função auxiliar nova)
- Modificar: `src/backup/backup.ts` (`validarBackup`)
- Modificar: `src/dossie/invariantes.ts` (`valoresMonetariosDe`)
- Testar: `src/db/repo.test.ts`, `src/backup/backup.test.ts`

**Interfaces:**
- Produz: `Banco.reservaCent?: number | null`. Ausente, `null` ou `0` significa sem reserva. A gravação normaliza `0` para `null`.
- Produz: `repo.atualizarBanco(id, patch)` com `patch` aceitando `reservaCent?: number | null`. Lança `Error` com mensagem em português quando o valor é negativo ou não inteiro.
- Não muda `database.ts`: o campo não é indexado, então não há `this.version(n)` novo.

- [ ] **Passo 1: escreva os testes que falham em `src/db/repo.test.ts`.** Acrescente logo depois do teste `'atualizarBanco grava o saldo informado com a data'` (linha 1288). Os testes vizinhos mostram a montagem de box e banco; leia-os e use a mesma. Acrescente o bloco abaixo (ele cria a própria box):

```ts
  it('atualizarBanco grava a reserva em centavos e mantém o resto do banco', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-08-05' });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    const gravado = await db.bancos.get(banco.id);
    expect(gravado?.reservaCent).toBe(30000);
    expect(gravado?.saldoDeclaradoCent).toBe(50000);
    expect(gravado?.nome).toBe('Banco Um');
  });

  it('atualizarBanco sem reservaCent no patch não mexe na reserva', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { nome: 'Banco Dois' });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBe(30000);
  });

  it('atualizarBanco normaliza reserva zero e reserva nula para null', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { reservaCent: 0 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { reservaCent: null });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
  });

  it('atualizarBanco recusa reserva negativa ou não inteira e não grava nada', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await expect(repo.atualizarBanco(banco.id, { reservaCent: -1 })).rejects.toThrow(/reserva/);
    await expect(repo.atualizarBanco(banco.id, { reservaCent: 10.5 })).rejects.toThrow(/reserva/);
    await expect(repo.atualizarBanco(banco.id, { reservaCent: Number.NaN })).rejects.toThrow(/reserva/);
    expect((await db.bancos.get(banco.id))?.reservaCent).toBe(30000);
  });

  it('salvarBanco com um Banco inteiro normaliza a reserva zero para null', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.salvarBanco({ ...banco, reservaCent: 0 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
    await repo.salvarBanco({ ...banco, reservaCent: 12345 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBe(12345);
  });
```

- [ ] **Passo 2: escreva os testes que falham em `src/backup/backup.test.ts`.** Acrescente no fim do arquivo. A função `dados()` do topo devolve um `Dados` com `bancos: []`.

```ts
function bancoComReserva(reservaCent: unknown) {
  return {
    id: 'bk1', boxId: 'b1', nome: 'Banco Um', ordem: 0, saldoDeclaradoCent: null, dataSaldoDeclarado: null,
    criadoEm: 'x', alteradoEm: '2026-01-01T00:00:00Z', reservaCent,
  };
}

function backupComBanco(banco: unknown) {
  const d = dados() as unknown as Record<string, unknown>;
  d.bancos = [banco];
  return { app: 'flow', schema: 7, exportadoEm: '2026-08-01T00:00:00.000Z', dados: d };
}

describe('reserva do banco no backup', () => {
  it('round-trip: gerar, serializar e validar mantém reservaCent', () => {
    const d = dados();
    d.bancos = [bancoComReserva(30000) as unknown as Dados['bancos'][number]];
    const volta = validarBackup(JSON.parse(JSON.stringify(gerarBackup(d))));
    expect(volta.dados.bancos[0].reservaCent).toBe(30000);
  });

  it('backup antigo, de banco sem o campo, importa como sem reserva', () => {
    const { reservaCent: _omitido, ...semCampo } = bancoComReserva(undefined);
    const volta = validarBackup(backupComBanco(semCampo));
    expect(volta.dados.bancos[0].reservaCent).toBeUndefined();
  });

  it('aceita reservaCent nulo e zero', () => {
    expect(validarBackup(backupComBanco(bancoComReserva(null))).dados.bancos[0].reservaCent).toBeNull();
    expect(validarBackup(backupComBanco(bancoComReserva(0))).dados.bancos[0].reservaCent).toBe(0);
  });

  it.each([
    ['negativa', -1],
    ['não inteira', 10.5],
    ['texto', '30000'],
    ['booleano', true],
    ['objeto', { cent: 30000 }],
    ['lista', [30000]],
  ])('recusa reserva %s', (_nome, valor) => {
    expect(() => validarBackup(backupComBanco(bancoComReserva(valor))))
      .toThrow(/reserva de banco inválida/);
  });

  it('banco nulo ou que não é objeto não quebra a checagem da reserva', () => {
    expect(() => validarBackup(backupComBanco(null))).not.toThrow(/reserva/);
    expect(() => validarBackup(backupComBanco('x'))).not.toThrow(/reserva/);
  });

  it('mesclar leva a reserva do banco do backup quando ele é mais novo', () => {
    const atual = dados();
    atual.bancos = [{ ...bancoComReserva(10000), alteradoEm: '2026-01-01T00:00:00Z' } as unknown as Dados['bancos'][number]];
    const doBackup = dados();
    doBackup.bancos = [{ ...bancoComReserva(30000), alteradoEm: '2026-06-01T00:00:00Z' } as unknown as Dados['bancos'][number]];
    expect(mesclar(atual, doBackup).bancos[0].reservaCent).toBe(30000);
  });

  it('mesclar mantém a reserva local quando ela é mais nova', () => {
    const atual = dados();
    atual.bancos = [{ ...bancoComReserva(10000), alteradoEm: '2026-07-01T00:00:00Z' } as unknown as Dados['bancos'][number]];
    const doBackup = dados();
    doBackup.bancos = [{ ...bancoComReserva(30000), alteradoEm: '2026-06-01T00:00:00Z' } as unknown as Dados['bancos'][number]];
    expect(mesclar(atual, doBackup).bancos[0].reservaCent).toBe(10000);
  });
});
```

Na primeira linha do arquivo, `Dados` já é importado. Se o `describe` ainda não estiver importado de `vitest`, o projeto usa globais (`it` e `expect` já aparecem sem importação): `describe` e `it.each` também são globais.

- [ ] **Passo 3:** rode `npx vitest run src/db/repo.test.ts src/backup/backup.test.ts`. Esperado: os testes novos falham (campo desconhecido no tipo e nenhuma validação). Se `tsc` reclamar do campo em `bancoComReserva`, ignore: o teste usa `unknown`.

- [ ] **Passo 4: implemente o tipo.** Em `src/domain/types.ts`, na interface `Banco`, depois de `padrao?: boolean;`, acrescente:

```ts
  /** Reserva: valor fixo que fica sempre neste banco. O Flow não o conta como disponível
   *  (`descontarReserva`, `domain/reserva.ts`). Centavos inteiros, sempre >= 0. Ausente, `null`
   *  e `0` significam sem reserva; a gravação normaliza `0` para `null`. */
  reservaCent?: number | null;
```

- [ ] **Passo 5: implemente o repo.** Em `src/db/repo.ts`, logo antes de `export interface NovoBanco`, acrescente:

```ts
/** Reserva do banco: `null`, ausente e `0` viram `null` (sem reserva). Valor negativo ou não
 *  inteiro é erro de quem chama: o formulário só produz centavos inteiros sem sinal. */
function normalizarReserva(v: number | null | undefined): number | null {
  if (v == null || v === 0) return null;
  if (!Number.isInteger(v) || v < 0) {
    throw new Error('A reserva precisa ser um valor inteiro em centavos, sem sinal negativo.');
  }
  return v;
}
```

Troque o ramo `'id' in n` de `salvarBanco`:

```ts
  const b: Banco = 'id' in n
    ? {
      ...n,
      ...(n.reservaCent !== undefined ? { reservaCent: normalizarReserva(n.reservaCent) } : {}),
      alteradoEm: agora,
    }
    : {
```

Troque `atualizarBanco` por:

```ts
export async function atualizarBanco(
  id: ID,
  patch: Partial<Pick<Banco, 'nome' | 'ordem' | 'saldoDeclaradoCent' | 'dataSaldoDeclarado' | 'reservaCent'>>,
): Promise<void> {
  // Valida antes de abrir a transação: um valor inválido não pode gravar o resto do patch.
  const campos = 'reservaCent' in patch
    ? { ...patch, reservaCent: normalizarReserva(patch.reservaCent) }
    : patch;
  await db.transaction('rw', db.bancos, db.config, async () => {
    await db.bancos.update(id, { ...campos, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
}
```

Uma função `async` que lança antes do `await` devolve uma promessa rejeitada, então `rejects.toThrow` funciona.

- [ ] **Passo 6: implemente a validação do backup.** Em `src/backup/backup.ts`, em `validarBackup`, logo depois do bloco que checa `d.bancos !== undefined && TABELAS_BANCO.some(...)` (linha ~75) e antes da checagem de `ajustesFechamento`, acrescente:

```ts
  // reserva do banco: opcional (ausente ou null = sem reserva), mas se vier tem que ser um
  // inteiro >= 0. Banco nulo ou que não é objeto passa: quem trata é o resto do import.
  if (Array.isArray(d.bancos)) {
    for (const x of d.bancos as Array<Record<string, unknown> | null>) {
      if (x && typeof x === 'object' && 'reservaCent' in x && x.reservaCent != null
        && (typeof x.reservaCent !== 'number' || !Number.isInteger(x.reservaCent) || x.reservaCent < 0)) {
        throw new Error('Backup corrompido: reserva de banco inválida.');
      }
    }
  }
```

Não relaxe nenhuma outra checagem do arquivo. Esta só acrescenta rigor.

- [ ] **Passo 7: invariante monetário do dossiê.** Em `src/dossie/invariantes.ts`, em `valoresMonetariosDe`, no laço `for (const banco of dados.bancos)`, acrescente depois da linha de `saldoDeclaradoCent`:

```ts
    saida.push({ rotulo: `banco ${banco.id}.reservaCent`, valor: banco.reservaCent });
```

O tipo `valor: number | null | undefined` já aceita o campo opcional.

- [ ] **Passo 8:** rode `npx vitest run src/db/repo.test.ts src/backup/backup.test.ts src/dossie`, depois `npx tsc -b` e `npm test`. Esperado: tudo verde. Se `src/dossie/dossie.test.ts` acusar dossiê desatualizado, rode `npm run dossie`, confira com `git diff --stat docs/dossie/` que a mudança é só o rótulo do invariante (o roteiro não cria reserva) e inclua o resultado no commit. Se a mudança no dossiê for outra, pare e avise.

- [ ] **Passo 9: commit.**

```
git add src/domain/types.ts src/db/repo.ts src/db/repo.test.ts src/backup/backup.ts src/backup/backup.test.ts src/dossie/invariantes.ts
git commit -m "feat(reserva): campo reservaCent no banco, no repo e no backup"
```

(Acrescente `docs/dossie/` ao `git add` só se o passo 8 o regenerou.) Termine a mensagem com as linhas de atribuição do ambiente.

---

### Tarefa 2: Funções de domínio da reserva

**Arquivos:**
- Criar: `src/domain/reserva.ts`
- Criar: `src/domain/reserva.test.ts`

**Interfaces:**
- Consome: `Banco.reservaCent` (tarefa 1), `DiaSaldo` (`src/domain/projection.ts`), `bancosDaBox` e `saldoCalculadoBanco` e `DadosDeBanco` (`src/domain/bancos.ts`), `ID` e `ISODate` (`src/domain/types.ts`).
- Produz:
  - `reservaDaVisao(bancos: Banco[], boxIds: readonly ID[]): number`
  - `descontarReserva(serie: DiaSaldo[], reservaCent: number): DiaSaldo[]`
  - `interface BancoAbaixoDaReserva { banco: Banco; faltaCent: number }`
  - `bancosAbaixoDaReserva(boxIds: readonly ID[], dados: DadosDeBanco, hoje: ISODate): BancoAbaixoDaReserva[]`

- [ ] **Passo 1: escreva os testes que falham** em `src/domain/reserva.test.ts`.

Valores calculados à mão, ao lado de cada teste.

```ts
import type { DiaSaldo } from './projection';
import { bancosAbaixoDaReserva, descontarReserva, reservaDaVisao } from './reserva';
import type { Banco, Categoria, Lancamento } from './types';

const ts = { criadoEm: '2026-08-01T12:00:00.000Z', alteradoEm: '2026-08-01T12:00:00.000Z' };

function banco(
  id: string, boxId: string, ordem: number,
  reservaCent: number | null | undefined, declarado: number | null = null,
): Banco {
  return {
    id, boxId, nome: `Banco ${id}`, ordem, saldoDeclaradoCent: declarado,
    dataSaldoDeclarado: declarado != null ? '2026-08-01' : null,
    ...(reservaCent !== undefined ? { reservaCent } : {}), ...ts,
  };
}

const gasto: Categoria = { id: 'gasto', boxId: 'box1', nome: 'gasto', tipo: 'gasto', ordem: 0, arquivada: false, ...ts };

function lanc(id: string, bancoId: string, data: string, valor: number): Lancamento {
  return {
    id, boxId: 'box1', categoriaId: 'gasto', data, valor, status: 'efetivo', origem: 'manual',
    bancoId, ...ts,
  };
}

describe('reservaDaVisao', () => {
  const bancos = [
    banco('a', 'box1', 0, 5000),
    banco('b', 'box1', 1, 2000),
    banco('c', 'box2', 0, 1000),
    banco('d', 'box1', 2, null),
    banco('e', 'box1', 3, 0),
    banco('f', 'box1', 4, undefined),
  ];

  it('soma as reservas dos bancos de uma box (5000 + 2000)', () => {
    expect(reservaDaVisao(bancos, ['box1'])).toBe(7000);
  });

  it('soma as reservas das boxes da visão casa (5000 + 2000 + 1000)', () => {
    expect(reservaDaVisao(bancos, ['box1', 'box2'])).toBe(8000);
  });

  it('box sem bancos, ou fora da lista, não tem reserva', () => {
    expect(reservaDaVisao(bancos, ['box3'])).toBe(0);
    expect(reservaDaVisao(bancos, [])).toBe(0);
    expect(reservaDaVisao([], ['box1'])).toBe(0);
  });

  it('banco com reserva nula, zero ou ausente não soma', () => {
    expect(reservaDaVisao([bancos[3], bancos[4], bancos[5]], ['box1'])).toBe(0);
  });
});

describe('descontarReserva', () => {
  const dia = (data: string, ef: number, pr: number, ce: number): DiaSaldo =>
    ({ data, saldoEfetivo: ef, saldoProjetado: pr, saldoComCenarios: ce });

  it('desconta a reserva dos três saldos em todos os dias (10000 − 3000, 12000 − 3000, 13000 − 3000)', () => {
    const serie = [dia('2026-08-01', 10000, 12000, 13000), dia('2026-08-02', 9000, 11000, 8000)];
    expect(descontarReserva(serie, 3000)).toEqual([
      dia('2026-08-01', 7000, 9000, 10000),
      dia('2026-08-02', 6000, 8000, 5000),
    ]);
  });

  it('com reserva zero devolve a própria série, sem copiar', () => {
    const serie = [dia('2026-08-01', 10000, 12000, 13000)];
    expect(descontarReserva(serie, 0)).toBe(serie);
  });

  it('série vazia continua vazia', () => {
    expect(descontarReserva([], 3000)).toEqual([]);
  });

  it('o disponível pode ficar negativo (1000 − 3000 = −2000)', () => {
    expect(descontarReserva([dia('2026-08-01', 1000, 1000, 1000)], 3000)[0].saldoEfetivo).toBe(-2000);
  });

  it('não muda a série de entrada', () => {
    const serie = [dia('2026-08-01', 10000, 12000, 13000)];
    descontarReserva(serie, 3000);
    expect(serie[0]).toEqual(dia('2026-08-01', 10000, 12000, 13000));
  });
});

describe('bancosAbaixoDaReserva', () => {
  const dadosCom = (bancos: Banco[], lancamentos: Lancamento[] = []) =>
    ({ bancos, lancamentos, categorias: [gasto], cartoes: [] });
  const HOJE = '2026-08-10';

  it('banco abaixo da reserva entra, com quanto falta (5000 − 4000 = 1000)', () => {
    const a = banco('a', 'box1', 0, 5000, 4000);
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([a]), HOJE)).toEqual([{ banco: a, faltaCent: 1000 }]);
  });

  it('saldo igual à reserva não avisa', () => {
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([banco('a', 'box1', 0, 5000, 5000)]), HOJE)).toEqual([]);
  });

  it('saldo acima da reserva não avisa', () => {
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([banco('a', 'box1', 0, 5000, 5001)]), HOJE)).toEqual([]);
  });

  it('banco sem saldo informado não avisa', () => {
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([banco('a', 'box1', 0, 5000, null)]), HOJE)).toEqual([]);
  });

  it('banco sem reserva (nula, zero ou ausente) não avisa', () => {
    const bancos = [banco('a', 'box1', 0, null, 100), banco('b', 'box1', 1, 0, 100), banco('c', 'box1', 2, undefined, 100)];
    expect(bancosAbaixoDaReserva(['box1'], dadosCom(bancos), HOJE)).toEqual([]);
  });

  it('saldo negativo falta a reserva inteira mais o rombo (5000 − (−1000) = 6000)', () => {
    const a = banco('a', 'box1', 0, 5000, -1000);
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([a]), HOJE)).toEqual([{ banco: a, faltaCent: 6000 }]);
  });

  it('o gasto efetivo depois da data do saldo entra na conta (5200 − 500 = 4700, falta 300)', () => {
    const a = banco('a', 'box1', 0, 5000, 5200);
    const l = lanc('l1', 'a', '2026-08-02', 500);
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([a], [l]), HOJE)).toEqual([{ banco: a, faltaCent: 300 }]);
  });

  it('lançamento com data depois de hoje fica fora (saldo segue 5200, não avisa)', () => {
    const a = banco('a', 'box1', 0, 5000, 5200);
    const l = lanc('l1', 'a', '2026-08-11', 500);
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([a], [l]), HOJE)).toEqual([]);
  });

  it('lançamento de hoje entra (5200 − 500 = 4700)', () => {
    const a = banco('a', 'box1', 0, 5000, 5200);
    const l = lanc('l1', 'a', HOJE, 500);
    expect(bancosAbaixoDaReserva(['box1'], dadosCom([a], [l]), HOJE)).toHaveLength(1);
  });

  it('só olha os bancos das boxes da visão', () => {
    const a = banco('a', 'box1', 0, 5000, 4000);
    const c = banco('c', 'box2', 0, 5000, 4000);
    expect(bancosAbaixoDaReserva(['box2'], dadosCom([a, c]), HOJE)).toEqual([{ banco: c, faltaCent: 1000 }]);
    expect(bancosAbaixoDaReserva(['box1', 'box2'], dadosCom([a, c]), HOJE)).toHaveLength(2);
  });

  it('mantém a ordem de Ajustes: por ordem, depois por nome', () => {
    const b = banco('b', 'box1', 0, 5000, 100);
    const a = banco('a', 'box1', 1, 5000, 100);
    const lista = bancosAbaixoDaReserva(['box1'], dadosCom([a, b]), HOJE);
    expect(lista.map((i) => i.banco.id)).toEqual(['b', 'a']);
  });
});
```

- [ ] **Passo 2:** rode `npx vitest run src/domain/reserva.test.ts`. Esperado: falha, o módulo não existe.

- [ ] **Passo 3: implemente** `src/domain/reserva.ts`:

```ts
import { bancosDaBox, saldoCalculadoBanco, type DadosDeBanco } from './bancos';
import type { DiaSaldo } from './projection';
import type { Banco, ID, ISODate } from './types';

/** Soma das reservas dos bancos das boxes da visão. Banco sem reserva (ausente, `null` ou `0`)
 *  não soma. Box sem bancos não tem reserva. Devolve `0` sem nenhuma reserva. */
export function reservaDaVisao(bancos: Banco[], boxIds: readonly ID[]): number {
  return bancos
    .filter((b) => boxIds.includes(b.boxId))
    .reduce((soma, b) => soma + (b.reservaCent ?? 0), 0);
}

/** A série de `projetarBoxes` sem a reserva: `saldoEfetivo`, `saldoProjetado` e
 *  `saldoComCenarios` menos `reservaCent`, em todos os dias, inclusive os passados. A reserva é
 *  uma constante: o gráfico não salta no dia em que ela nasceu. Com reserva `0` devolve a
 *  própria série. O disponível pode ficar negativo. Só para exibir: a projeção segue real. */
export function descontarReserva(serie: DiaSaldo[], reservaCent: number): DiaSaldo[] {
  if (reservaCent === 0) return serie;
  return serie.map((d) => ({
    ...d,
    saldoEfetivo: d.saldoEfetivo - reservaCent,
    saldoProjetado: d.saldoProjetado - reservaCent,
    saldoComCenarios: d.saldoComCenarios - reservaCent,
  }));
}

export interface BancoAbaixoDaReserva { banco: Banco; faltaCent: number }

/** Bancos com reserva cujo saldo calculado de hoje é menor que a reserva, na ordem de Ajustes.
 *  `faltaCent` é `reserva − saldo`. Banco sem saldo informado (`saldoCalculadoBanco` nulo) não
 *  entra: sem saldo não há como saber. Lançamento depois de `hoje` fica fora da conta. */
export function bancosAbaixoDaReserva(
  boxIds: readonly ID[], dados: DadosDeBanco, hoje: ISODate,
): BancoAbaixoDaReserva[] {
  const ateHoje: DadosDeBanco = { ...dados, lancamentos: dados.lancamentos.filter((l) => l.data <= hoje) };
  const lista: BancoAbaixoDaReserva[] = [];
  for (const banco of bancosDaBox(dados.bancos, boxIds)) {
    const reserva = banco.reservaCent ?? 0;
    if (reserva <= 0) continue;
    const saldo = saldoCalculadoBanco(banco, ateHoje);
    if (saldo == null || saldo >= reserva) continue;
    lista.push({ banco, faltaCent: reserva - saldo });
  }
  return lista;
}
```

`bancosDaBox` faz `.filter().sort()` sobre uma cópia nova, então não muda `dados.bancos`.

- [ ] **Passo 4:** rode `npx vitest run src/domain/reserva.test.ts`, `npx tsc -b` e `npm test`. Esperado: verde.

- [ ] **Passo 5: commit.**

```
git add src/domain/reserva.ts src/domain/reserva.test.ts
git commit -m "feat(reserva): funções de domínio reservaDaVisao, descontarReserva e bancosAbaixoDaReserva"
```

---

### Tarefa 3: Ajustes → Bancos, campo e linha "Reserva"

**Arquivos:**
- Modificar: `src/ui/ajustes/Bancos.tsx`
- Testar: `src/ui/ajustes/Bancos.test.tsx`

**Interfaces:**
- Consome: `repo.atualizarBanco(id, { reservaCent })` (tarefa 1), `formatarBRL` (`src/domain/money.ts`), `CampoValor` (já importado).

Antes de editar, leia `docs/estilo-visual.md` e o capítulo para "editar tela" que o índice indicar.

- [ ] **Passo 1: escreva os testes que falham** em `src/ui/ajustes/Bancos.test.tsx`. Acrescente depois do teste `'edita nome, saldo e data de um banco existente'`. Os helpers `comBox` e `recarregarDados` já existem no arquivo. Acrescente `formatarBRL` ao import de `'../../domain/money'` (hoje importa só `formatarSaldo`).

```tsx
it('edita a reserva do banco e a lista mostra "Reserva: R$ X" depois do saldo', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-08-01' });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(screen.getByText('Valor que fica sempre neste banco. O Flow não conta esse valor como disponível.')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Reserva (opcional)'), '30000');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() => expect(screen.getByText(/Reserva: /)).toBeInTheDocument());
  expect((await db.bancos.get(banco.id))?.reservaCent).toBe(30000);
  const linha = screen.getByText(/Reserva: /);
  expect(linha.textContent?.replace(/\s/g, ' ')).toBe(`Reserva: ${formatarBRL(30000)}`.replace(/\s/g, ' '));
  expect(linha).toHaveClass('sub');
  // o saldo calculado continua sendo a primeira linha .sub do item
  const item = screen.getByText('Banco Um').closest('.item') as HTMLElement;
  expect((item.querySelector('.sub') as HTMLElement).textContent).not.toMatch(/Reserva/);
});

it('banco sem reserva não mostra a linha "Reserva"', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);
  await screen.findByText('Banco Um');
  expect(screen.queryByText(/Reserva: /)).not.toBeInTheDocument();
});

it('apagar a reserva no formulário volta o banco a sem reserva (null)', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  const campo = screen.getByLabelText('Reserva (opcional)') as HTMLInputElement;
  expect(campo.value).toMatch(/300,00/);
  await userEvent.click(campo);
  await userEvent.clear(campo);
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() => expect(screen.queryByText(/Reserva: /)).not.toBeInTheDocument());
  expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
});

it('editar só o nome não zera a reserva existente', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  const nome = screen.getByLabelText('Nome') as HTMLInputElement;
  await userEvent.clear(nome);
  await userEvent.type(nome, 'Banco Dois');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() => expect(screen.getByText('Banco Dois')).toBeInTheDocument());
  expect((await db.bancos.get(banco.id))?.reservaCent).toBe(30000);
});
```

Sobre o terceiro teste: `CampoValor` mostra o valor formatado e zera o próprio buffer no primeiro foco. Se `userEvent.clear` não zerar o buffer neste componente, troque os dois passos por `await userEvent.click(campo); await userEvent.keyboard('{Backspace}'.repeat(8));` e confira que o campo chega a 0. O que o teste exige é o resultado: reserva `null` no banco.

- [ ] **Passo 2:** rode `npx vitest run src/ui/ajustes/Bancos.test.tsx`. Esperado: os testes novos falham.

- [ ] **Passo 3: implemente em `src/ui/ajustes/Bancos.tsx`.**

(a) Importe `formatarBRL`: troque `import { classeSaldo, formatarSaldo } from '../../domain/money';` por `import { classeSaldo, formatarBRL, formatarSaldo } from '../../domain/money';`.

(b) Estado novo, depois de `const [dataEdicao, setDataEdicao] ...`:

```tsx
  const [reservaEdicao, setReservaEdicao] = useState(0);
```

(c) Em `editar(id)`, depois de `setDataEdicao(...)`:

```tsx
    setReservaEdicao(b.reservaCent ?? 0);
```

(d) Em `salvarEdicao`, troque a chamada do repo por:

```tsx
    await repo.atualizarBanco(editandoId, {
      nome, saldoDeclaradoCent, dataSaldoDeclarado,
      reservaCent: reservaEdicao > 0 ? reservaEdicao : null,
    });
```

(e) No formulário de edição, depois do bloco `{temSaldo && (... Data do saldo ...)}` e antes de `<div className="form-botoes">`, acrescente:

```tsx
                  <div className="form-linha">
                    <div className="campo">
                      <label htmlFor={`${b.id}-reserva`}>Reserva (opcional)</label>
                      <CampoValor id={`${b.id}-reserva`} valorCentavos={reservaEdicao} onChange={setReservaEdicao} />
                      <p className="sub" style={{ margin: '4px 0 0' }}>
                        Valor que fica sempre neste banco. O Flow não conta esse valor como disponível.
                      </p>
                    </div>
                  </div>
```

(f) Na lista, logo depois do `<div className="sub">...</div>` do saldo calculado (o que termina em `{textoContagemCartoes(...)}`), dentro do mesmo `<div className="cresce">`, acrescente:

```tsx
                      {(b.reservaCent ?? 0) > 0 && (
                        <div className="sub">Reserva: {formatarBRL(b.reservaCent!)}</div>
                      )}
```

A linha vem depois do primeiro `.sub`: o teste existente `'edita nome, saldo e data...'` lê o primeiro `.sub` do item e continua valendo.

- [ ] **Passo 4:** rode `npx vitest run src/ui/ajustes/Bancos.test.tsx`, `npx tsc -b` e `npm test`. Esperado: verde. Confira também `node scripts/verificar-catalogo.mjs`: nenhuma classe nova, então sem aviso novo.

- [ ] **Passo 5: commit.**

```
git add src/ui/ajustes/Bancos.tsx src/ui/ajustes/Bancos.test.tsx
git commit -m "feat(reserva): campo Reserva em Ajustes > Bancos"
```

---

### Tarefa 4: Hoje, card Saldo hoje, "Reservado", saldo por box e aviso de reposição

**Arquivos:**
- Modificar: `src/ui/TelaHoje.tsx`
- Testar: `src/ui/TelaHoje.test.tsx`, `src/ui/modos.consistencia.test.tsx`

**Interfaces:**
- Consome: `reservaDaVisao`, `descontarReserva`, `bancosAbaixoDaReserva` (tarefa 2), `formatarBRL`, `formatarSaldo`, `classeSaldo`.
- Mantém: `serie`, `deHoje` e `janela` reais para a conferência e `ConferenciaSaldo`/`ConferenciaBancos`. Hoje `deHoje` entra em `saldoApp` nas duas conferências (linhas ~678 e ~682). Esses dois pontos não mudam.

Antes de editar, leia `docs/estilo-visual.md` e o card real de pendentes (`src/ui/PendentesResumo.tsx`, já lido neste plano). O markup do aviso copia o dele.

- [ ] **Passo 1: escreva os testes que falham** em `src/ui/TelaHoje.test.tsx`. Acrescente um `describe` novo no fim do arquivo. Os imports do arquivo já trazem `render`, `screen`, `waitFor`, `userEvent`, `repo`, `formatarBRL`, `agoraISO`, `novoId`, `useApp`, `TelaHoje`.

```tsx
describe('reserva por banco', () => {
  const plano = (s: string) => s.replace(/\s/g, ' ');
  const textoDoP = (esperado: string) => (_: string, el: Element | null) =>
    el?.tagName === 'P' && plano(el.textContent ?? '') === plano(esperado);
  const saldoGrande = (c: HTMLElement) => plano(c.querySelector('.saldo-grande')?.textContent ?? '');

  /** Box com 1.000,00 (100000) desde 01/01/2026, hoje 02/07/2026, e um banco "Banco Azul". */
  async function montar(reservaCent: number | null, declaradoCent: number | null = null) {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Azul', ordem: 0 });
    if (reservaCent != null) await repo.atualizarBanco(banco.id, { reservaCent });
    if (declaradoCent != null) await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: declaradoCent, dataSaldoDeclarado: '2026-06-01' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
    return { box, banco };
  }

  it('o card Saldo hoje mostra o disponível e a linha "Reservado" (1.000,00 − 300,00 = 700,00)', async () => {
    await montar(30000);
    const { container } = render(<TelaHoje />);
    expect(saldoGrande(container)).toBe(plano(formatarBRL(70000)));
    expect(screen.getByText(textoDoP(`Reservado: ${formatarBRL(30000)}`))).toBeInTheDocument();
  });

  it('sem reserva o card não muda e a linha "Reservado" não aparece', async () => {
    await montar(null);
    const { container } = render(<TelaHoje />);
    expect(saldoGrande(container)).toBe(plano(formatarBRL(100000)));
    expect(screen.queryByText(/Reservado:/)).not.toBeInTheDocument();
  });

  it('reserva maior que o saldo deixa o disponível negativo, com o sinal (1.000,00 − 1500,00 = −500,00)', async () => {
    await montar(150000);
    const { container } = render(<TelaHoje />);
    expect(saldoGrande(container)).toBe(plano(formatarSaldo(-50000)));
    expect(container.querySelector('.saldo-grande')).toHaveClass('negativo');
  });

  it('o projetado e o delta dos 28 dias usam a série descontada', async () => {
    const { box } = await montar(30000);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    // ganho previsto de 200,00 em 10/07: projetado = 1.000,00 + 200,00 − 300,00 = 900,00
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-10', valor: 20000, status: 'previsto' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    const { container } = render(<TelaHoje />);
    expect(saldoGrande(container)).toBe(plano(formatarBRL(70000)));
    expect(screen.getByText(textoDoP(`projetado: ${formatarBRL(90000)}`))).toBeInTheDocument();
    // o delta é a diferença entre dois saldos descontados: continua 200,00
    expect(container.querySelector('.delta')?.textContent).toMatch(/200,00 nos próximos 28 dias/);
  });

  it('na visão casa, cada box mostra o disponível dela e a soma bate com o card', async () => {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    const bA = await repo.salvarBanco({ boxId: ana.id, nome: 'Banco Azul', ordem: 0 });
    const bB = await repo.salvarBanco({ boxId: bruno.id, nome: 'Verde', ordem: 0 });
    await repo.atualizarBanco(bA.id, { reservaCent: 20000 });
    await repo.atualizarBanco(bB.id, { reservaCent: 10000 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: 'casa', hoje: '2026-07-02', retorno: null });
    const { container } = render(<TelaHoje />);
    // total: 1500,00 − 300,00 = 1200,00; ana 1.000,00 − 200,00 = 800,00; bruno 500,00 − 100,00 = 400,00
    expect(saldoGrande(container)).toBe(plano(formatarBRL(120000)));
    const linhas = [...container.querySelectorAll('.linha-topo')].map((l) => plano(l.textContent ?? ''));
    expect(linhas).toContain(`ana${formatarBRL(80000)}`.replace(/\s/g, ' '));
    expect(linhas).toContain(`bruno${formatarBRL(40000)}`.replace(/\s/g, ' '));
    expect(screen.getByText(textoDoP(`Reservado: ${formatarBRL(30000)}`))).toBeInTheDocument();
  });

  it('a conferência continua com o total real (R$ 1.000,00), não com o disponível', async () => {
    await montar(30000);
    render(<TelaHoje />);
    await userEvent.click(screen.getByRole('tab', { name: 'Conferir' }));
    const linha = screen.getByText('Total calculado no Flow').closest('.total') as HTMLElement;
    expect(plano(linha.textContent ?? '')).toBe('Total calculado no FlowR$ 1.000,00');
  });

  it('banco abaixo da reserva mostra o aviso "Reserva · repor" acima do Saldo hoje', async () => {
    await montar(30000, 20000);
    const { container } = render(<TelaHoje />);
    // 300,00 − 200,00 = 100,00 abaixo da reserva
    const rotulos = [...container.querySelectorAll('.rotulo')].map((r) => r.textContent);
    expect(rotulos[0]).toBe('Reserva · repor');
    expect(rotulos[1]).toMatch(/^Saldo hoje/);
    expect(container.querySelector('.card.pendentes-resumo')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN'
      && plano(el.textContent ?? '') === plano(`Banco Azul está ${formatarBRL(10000)} abaixo da reserva — transfira para repor.`)))
      .toBeInTheDocument();
  });

  it('"Ver a conferência →" abre a aba Conferir', async () => {
    await montar(30000, 20000);
    render(<TelaHoje />);
    await userEvent.click(screen.getByRole('button', { name: 'Ver a conferência →' }));
    expect(screen.getByRole('tab', { name: 'Conferir' })).toHaveAttribute('aria-selected', 'true');
  });

  it('no modo Simples o aviso aparece, mas sem o link "Ver a conferência →"', async () => {
    const { box } = await montar(30000, 20000);
    await repo.salvarModo('hoje', 'simples');
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
    render(<TelaHoje />);
    expect(screen.getByText('Reserva · repor')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver a conferência →' })).not.toBeInTheDocument();
  });

  it('o aviso não aparece com saldo igual à reserva, nem com banco sem saldo informado, nem sem reserva', async () => {
    await montar(30000, 30000);
    const { unmount } = render(<TelaHoje />);
    expect(screen.queryByText('Reserva · repor')).not.toBeInTheDocument();
    unmount();

    await limparDb();
    await montar(30000, null);
    const segundo = render(<TelaHoje />);
    expect(screen.queryByText('Reserva · repor')).not.toBeInTheDocument();
    segundo.unmount();

    await limparDb();
    await montar(null, 100);
    render(<TelaHoje />);
    expect(screen.queryByText('Reserva · repor')).not.toBeInTheDocument();
  });

  it('o aviso some depois de uma transferência que repõe a reserva', async () => {
    const { box, banco } = await montar(30000, 20000);
    const outro = await repo.salvarBanco({ boxId: box.id, nome: 'Verde', ordem: 1 });
    await repo.atualizarBanco(outro.id, { saldoDeclaradoCent: 80000, dataSaldoDeclarado: '2026-06-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    render(<TelaHoje />);
    expect(screen.getByText('Reserva · repor')).toBeInTheDocument();
    // Verde (800,00) repõe 100,00 no Banco Azul: o Banco Azul chega a 300,00, igual à reserva
    await repo.transferirEntreBancos(outro.id, banco.id, 10000, '2026-07-02');
    await useApp.getState().recarregar();
    useApp.setState({ hoje: '2026-07-02' });
    await waitFor(() => expect(screen.queryByText('Reserva · repor')).not.toBeInTheDocument());
  });
});
```

A assinatura real é `transferirEntreBancos(bancoOrigemId, bancoDestinoId, valorCent, data)`; o teste a usa assim. O `import { limparDb } from '../test-setup'` já existe no topo do arquivo.

Em `src/ui/modos.consistencia.test.tsx`, importe `formatarBRL` de `'../domain/money'` e acrescente depois do teste `'Hoje mostra o mesmo saldo grande nos dois modos'`:

```tsx
it('Hoje mostra o mesmo disponível e o mesmo "Reservado" nos dois modos (3800,00 − 300,00 = 3500,00)', async () => {
  const { box } = await montar();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
  await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
  const lidos: Array<{ saldo: string | null; reservado: string | null }> = [];
  for (const modo of MODOS) {
    await usarModo(modo, box.id);
    const { container, unmount } = render(<TelaHoje />);
    const reservado = [...container.querySelectorAll('p.sub')]
      .map((p) => p.textContent?.replace(/\s/g, ' ') ?? '')
      .find((t) => t.startsWith('Reservado:')) ?? null;
    lidos.push({ saldo: textoSaldoGrande(container)?.replace(/\s/g, ' ') ?? null, reservado });
    unmount();
  }
  expect(lidos[0].saldo).toBe(formatarBRL(350000).replace(/\s/g, ' '));
  expect(lidos[0].reservado).toBe(`Reservado: ${formatarBRL(30000)}`.replace(/\s/g, ' '));
  expect(lidos[1]).toEqual(lidos[0]);
});
```

- [ ] **Passo 2:** rode `npx vitest run src/ui/TelaHoje.test.tsx src/ui/modos.consistencia.test.tsx`. Esperado: os testes novos falham.

- [ ] **Passo 3: implemente em `src/ui/TelaHoje.tsx`.**

(a) Imports. Acrescente `import { bancosAbaixoDaReserva, descontarReserva, reservaDaVisao } from '../domain/reserva';` junto dos outros imports de `../domain/`.

(b) Depois do memo `serie`, acrescente o memo da série descontada. Ele fica antes do `if (!dados) return null;`, como os outros hooks:

```tsx
  // O disponível: a mesma série, sem a reserva. A conferência segue com `serie` e `deHoje`, reais.
  const serieDisp = useMemo(
    () => dados ? descontarReserva(serie, reservaDaVisao(dados.bancos, ids)) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [serie, dados, boxSel],
  );
```

(c) Depois de `if (!dados) return null;`, onde `deHoje` e `janela` são calculados, mantenha `deHoje` como está (real, para a conferência) e acrescente, logo depois dele:

```tsx
  const reserva = reservaDaVisao(dados.bancos, ids);
  // Disponível de hoje: mesma regra de `deHoje`, sobre a série descontada.
  const deHojeDisp = serieDisp.filter((s) => s.data <= hoje).at(-1);
  const emReposicao = bancosAbaixoDaReserva(ids, dados);
  // Na visão casa, o disponível de cada box: o saldo dela menos a reserva dos bancos dela.
  const saldosBoxesDisp = saldosBoxes.map((s) => ({
    ...s, saldoEfetivo: s.saldoEfetivo - reservaDaVisao(dados.bancos, [s.boxId]),
  }));
```

Troque a linha de `janela` para usar a série descontada:

```tsx
  const janela = serieDisp.filter((s) => s.data >= addDias(hoje, -7) && s.data <= addDias(hoje, 28));
```

(`janela` só alimenta o delta e o `BalanceChart`. Confirme com `grep -n "janela" src/ui/TelaHoje.tsx`; se aparecer outro uso, pare e avise.)

(d) Aviso de reposição. O link "Ver a conferência →" só aparece no modo Avançado (`!simples`, variável que `TelaHoje` já tem): no Simples a conferência é de campo único e o link não leva a lugar útil. O card continua visível nos dois modos. Dentro do ramo `primeiroUso ? <PrimeiroUso /> : (<> ... </>)`, como primeiro filho do fragmento, antes de `<div className="card">` do Saldo hoje:

```tsx
            {emReposicao.length > 0 && (
              <div className="card pendentes-resumo">
                <div className="secao">
                  <span className="rotulo">Reserva · repor</span>
                  {!simples && (
                    <button type="button" className="acao pendentes-resumo-ver" onClick={() => setAbaHoje('conferir')}>
                      Ver a conferência →
                    </button>
                  )}
                </div>
                {emReposicao.map(({ banco, faltaCent }) => (
                  <div className="pendentes-resumo-linha" key={banco.id}>
                    <span className="cresce">
                      {`${banco.nome} está ${formatarBRL(faltaCent)} abaixo da reserva — transfira para repor.`}
                    </span>
                  </div>
                ))}
              </div>
            )}
```

(e) Card Saldo hoje. Troque `const saldoHoje = deHoje?.saldoEfetivo ?? 0;` por `const saldoHoje = deHojeDisp?.saldoEfetivo ?? 0;`. Logo depois do `<p className="saldo-grande ...">` (fim do IIFE), acrescente:

```tsx
              {reserva > 0 && (
                <p className="sub" style={{ margin: 0 }}>
                  Reservado: <strong>{formatarBRL(reserva)}</strong>
                </p>
              )}
```

(f) Lista por box: troque `saldosBoxes.length >= 2` e `saldosBoxes.map` por `saldosBoxesDisp.length >= 2` e `saldosBoxesDisp.map`. O corpo da linha não muda.

(g) Delta e projetado: troque `deHoje` por `deHojeDisp` nestes três lugares: `const delta = fim && deHoje ? fim.saldoProjetado - deHoje.saldoEfetivo : null;`, `{deHoje && deHoje.saldoProjetado !== deHoje.saldoEfetivo && (` e as duas leituras de `deHoje.saldoProjetado` dentro dele. Como os dois saldos saem descontados da mesma constante, o delta e o teste "projetado difere do efetivo" não mudam de resultado. O que muda é o valor mostrado do projetado.

(h) Não mude: `ConferenciaSaldo saldoApp={deHoje?.saldoEfetivo ?? 0}` e `ConferenciaBancos saldoApp={deHoje?.saldoEfetivo ?? 0}` seguem com `deHoje` real. Não mude `conferenciaCasa`.

- [ ] **Passo 4:** rode `npx vitest run src/ui/TelaHoje.test.tsx src/ui/modos.consistencia.test.tsx`, `npx tsc -b` e `npm test`. Esperado: verde. Rode também `node scripts/verificar-catalogo.mjs`: sem classe nova, sem aviso novo.

- [ ] **Passo 5: commit.**

```
git add src/ui/TelaHoje.tsx src/ui/TelaHoje.test.tsx src/ui/modos.consistencia.test.tsx
git commit -m "feat(reserva): disponível, linha Reservado e aviso de reposição na tela Hoje"
```

---

### Tarefa 5: Fluxo, gráfico expandido e Simular

**Arquivos:**
- Modificar: `src/ui/TelaFluxo.tsx`, `src/ui/SimuladorFluxo.tsx`, `src/ui/SimuladorSimples.tsx`
- Não modificar: `src/ui/FluxoChartModal.tsx` (recebe `serie` do `TelaFluxo`, já descontada), `src/ui/BalanceChart.tsx`, `src/ui/CenarioCard.tsx`.
- Testar: `src/ui/TelaFluxo.test.tsx`, `src/ui/SimuladorFluxo.test.tsx`, `src/ui/SimuladorSimples.test.tsx`

**Interfaces:**
- Consome: `reservaDaVisao`, `descontarReserva` (tarefa 2).

- [ ] **Passo 1: escreva os testes que falham.**

Em `src/ui/TelaFluxo.test.tsx`, acrescente no fim (os helpers `seedBoxComCategoria` e `abrirGrafico` existem; o arquivo já importa `formatarBRL` e `formatarSaldo`):

```tsx
describe('reserva por banco no Fluxo', () => {
  const plano = (s: string) => s.replace(/\s/g, ' ');

  async function comReserva() {
    const { box } = await seedBoxComCategoria(); // saldo inicial 1.000,00 desde 2025-01-01
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });
    return { box };
  }

  it('a prévia do gráfico mostra o disponível e "Reservado" (1.000,00 − 300,00 = 700,00)', async () => {
    await comReserva();
    const { container } = render(<TelaFluxo />);
    await abrirGrafico();
    const previa = container.querySelector('.grafico-previa-saldo') as HTMLElement;
    expect(plano(previa.querySelector('.saldo-grande')?.textContent ?? '')).toBe(plano(formatarBRL(70000)));
    expect(plano(previa.textContent ?? '')).toContain(plano(`Reservado: ${formatarBRL(30000)}`));
  });

  it('sem reserva a prévia não mostra a linha "Reservado"', async () => {
    const { box } = await seedBoxComCategoria();
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });
    const { container } = render(<TelaFluxo />);
    await abrirGrafico();
    const previa = container.querySelector('.grafico-previa-saldo') as HTMLElement;
    expect(plano(previa.querySelector('.saldo-grande')?.textContent ?? '')).toBe(plano(formatarBRL(100000)));
    expect(previa.textContent).not.toMatch(/Reservado/);
  });

  it('o saldo do dia na Lista usa o disponível', async () => {
    await comReserva();
    const { container } = render(<TelaFluxo />);
    const dia = container.querySelector('.cabecalho-dia.dia-hoje .total-dia') as HTMLElement;
    expect(plano(dia.textContent ?? '')).toBe(plano(formatarBRL(70000)));
  });
});
```

Se, na Lista, o dia de hoje não renderizar o `.total-dia` neste cenário (o teste existente mais próximo mostra o formato), ajuste só o seletor, sem mudar o valor esperado.

Em `src/ui/SimuladorSimples.test.tsx`, importe `formatarBRL` e `formatarSaldo` de `'../domain/money'` e acrescente no fim (o helper `preparar` devolve `{ box }`; box com 1.000,00 desde 01/09/2026, hoje 15/09/2026):

```tsx
it('a reserva entra na conta: menor saldo e aviso valem sobre o disponível (1.000,00 − 300,00 = 700,00)', async () => {
  const { box } = await preparar();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
  await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
  await useApp.getState().recarregar();
  useApp.setState({ boxSel: box.id, hoje: '2026-09-15' });
  render(<SimuladorSimples />);
  // compra de 500,00: sem reserva sobrariam 500,00 e não haveria aviso.
  // com a reserva: sem a compra 700,00; com a compra 700,00 − 500,00 = 200,00, ainda positivo.
  await preencher('500,00', '2026-10-15');
  await simular();
  expect(await screen.findByText(formatarBRL(70000))).toBeInTheDocument();
  expect(screen.getByText(formatarBRL(20000))).toBeInTheDocument();
  expect(screen.queryByText(/O saldo ficaria negativo/)).not.toBeInTheDocument();
});

it('a compra que só estoura por causa da reserva avisa saldo negativo (700,00 − 800,00 = −100,00)', async () => {
  const { box } = await preparar();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
  await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
  await useApp.getState().recarregar();
  useApp.setState({ boxSel: box.id, hoje: '2026-09-15' });
  render(<SimuladorSimples />);
  // sem reserva: 1.000,00 − 800,00 = 200,00, sem aviso. Com a reserva: entra na reserva.
  await preencher('800,00', '2026-10-15');
  await simular();
  expect(await screen.findByText(formatarSaldo(-10000))).toBeInTheDocument();
  expect(screen.getByText('O saldo ficaria negativo em 15/10.')).toBeInTheDocument();
});
```

O teste do `SimuladorSimples` já usa `vi.useFakeTimers` em `preparar`. `recarregar()` troca `hoje` pela data do relógio simulado (15/09/2026), então o `setState` de `hoje` é só reforço.

Em `src/ui/SimuladorFluxo.test.tsx`, acrescente depois do teste `'resumo combinado: gasto de 300,00 ...'`:

```tsx
it('a reserva desconta o saldo de todos os meses: "sem" 1.000,00 − 300,00 = 700,00 e "com" 700,00 − 300,00 = 400,00', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-09-15T10:00:00'));
    const { box, casa } = await preparar();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await cenarioCom('Geladeira', true, { boxId: box.id, categoriaId: casa.id, data: '2026-10-10', valor: 30000 });
    render(<SimuladorFluxo />);
    const resumo = screen.getByRole('region', { name: 'Cenários ligados' });
    const tabela = within(resumo).getByRole('table');
    const out = within(linhaDoMes(tabela, 'out/26')).getAllByRole('cell');
    expect(out[1]).toHaveTextContent('400,00');   // com: 100000 − 30000 − 30000
    expect(out[2]).toHaveTextContent(/^300,00$/); // diferença: a reserva não muda a diferença
    expect(out[3]).toHaveTextContent('700,00');   // sem: 100000 − 30000
  } finally {
    vi.useRealTimers();
  }
});

it('a reserva faz o aviso de negativo disparar: 1.000,00 − 300,00 − 800,00 = −100,00 em 10/10', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-09-15T10:00:00'));
    const { box, casa } = await preparar();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Azul', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await cenarioCom('Carro', true, { boxId: box.id, categoriaId: casa.id, data: '2026-10-10', valor: 80000 });
    render(<SimuladorFluxo />);
    const resumo = screen.getByRole('region', { name: 'Cenários ligados' });
    expect(within(resumo).getByText(/o saldo fica negativo em 10\/10/)).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
```

O texto real do aviso, em `SimuladorFluxo.tsx` (linha ~121), é "Com os cenários ligados, o saldo fica negativo em DD/MM." Sem a reserva, 1.000,00 − 800,00 = 200,00 e o aviso não dispara: é isso que o teste prova.

- [ ] **Passo 2:** rode `npx vitest run src/ui/TelaFluxo.test.tsx src/ui/SimuladorFluxo.test.tsx src/ui/SimuladorSimples.test.tsx`. Esperado: os testes novos falham.

- [ ] **Passo 3: implemente `TelaFluxo.tsx`.**

(a) Imports: `import { descontarReserva, reservaDaVisao } from '../domain/reserva';`.

(b) Troque o memo `serie`:

```tsx
  // A série mostrada é a do disponível: a projeção real sem a reserva dos bancos da visão.
  const serie = useMemo(
    () => dados ? descontarReserva(projetarBoxes(ids, {
      boxes: dados.boxes, categorias: dados.categorias, lancamentos: dados.lancamentos,
      cenariosLigados: ligados, horizonte: dados.config.horizonteProjecao,
    }), reservaDaVisao(dados.bancos, ids)) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dados, boxSel],
  );
```

(c) Depois da linha `const deHoje = serie.filter(...)`, acrescente `const reserva = reservaDaVisao(dados.bancos, ids);` (o `if (!dados) return null;` já passou).

(d) Na prévia do gráfico, dentro do `<div className="grafico-previa-saldo">`, depois do `<span className="saldo-grande ...">`, acrescente:

```tsx
                {reserva > 0 && (
                  <span className="sub">Reservado: <strong>{formatarBRL(reserva)}</strong></span>
                )}
```

`formatarBRL` já é importado em `TelaFluxo.tsx` (o delta o usa).

O restante usa `serie` e `deHoje` e passa a valer sobre o disponível sem mais edição: `saldoPorDia`, o delta "em relação a hoje" (diferença de dois saldos descontados), `BalanceChart` e `FluxoChartModal`.

- [ ] **Passo 4: implemente `SimuladorFluxo.tsx`.**

Imports: `import { descontarReserva, reservaDaVisao } from '../domain/reserva';`. Dentro do `useMemo`, depois de `const ids = boxIdsSelecionadas(dados, boxSel);`, acrescente `const reserva = reservaDaVisao(dados.bancos, ids);` e troque `serieDe`:

```tsx
    const serieDe = (ligados: ReadonlySet<ID>) => descontarReserva(projetarBoxes(ids, {
      boxes: dados.boxes, categorias: dados.categorias, lancamentos: [...dados.lancamentos, ...extras],
      cenariosLigados: ligados, horizonte,
    }), reserva);
```

Atualize o comentário do memo: "Memoizado: `projetarBoxes` roda uma vez por cenário (+ uma vez combinado)" segue valendo. Como `resumoMensal`, `primeiroDiaNegativo` e `extremosPossiveis` leem a série de `serieDe`, a tabela, o menor saldo e o aviso passam a valer sobre o disponível.

- [ ] **Passo 5: implemente `SimuladorSimples.tsx`.**

Imports: `import { descontarReserva, reservaDaVisao } from '../domain/reserva';`. No memo `resultado`, troque a série:

```tsx
    const ids = boxIdsSelecionadas(dados, boxSel);
    const serie = descontarReserva(projetarBoxes(ids, {
      boxes: dados.boxes, categorias: dados.categorias, lancamentos: dados.lancamentos,
      cenariosLigados: new Set([cenarioId]), horizonte: dados.config.horizonteProjecao,
    }), reservaDaVisao(dados.bancos, ids));
```

- [ ] **Passo 6:** rode `npx vitest run src/ui/TelaFluxo.test.tsx src/ui/SimuladorFluxo.test.tsx src/ui/SimuladorSimples.test.tsx src/ui/FluxoChartModal.test.tsx`, depois `npx tsc -b` e `npm test`. Esperado: verde.

- [ ] **Passo 7: commit.**

```
git add src/ui/TelaFluxo.tsx src/ui/TelaFluxo.test.tsx src/ui/SimuladorFluxo.tsx src/ui/SimuladorFluxo.test.tsx src/ui/SimuladorSimples.tsx src/ui/SimuladorSimples.test.tsx
git commit -m "feat(reserva): Fluxo, gráfico e Simular usam o disponível"
```

---

### Tarefa 6: Documentação e fragmento de changelog

**Arquivos:**
- Modificar: `docs/dominio.md`
- Modificar: `docs/wiki/7-ajustes.md`, `docs/wiki/6-telas.md`, `docs/wiki/8-glossario.md`
- Criar: `changelog.d/adicionado-reserva-por-banco.md`

Não há classe nova nem componente novo: `docs/estilo/catalogo.md` não muda. Se um passo desta tarefa exigir um valor real, pare: tudo é sintético.

- [ ] **Passo 1: `docs/dominio.md`.**

(a) Na entrada **Banco** (linhas ~28 a ~46), no fim da lista de regras do banco, acrescente um item novo no mesmo estilo:

```
  **Reserva** (`Banco.reservaCent`, opcional): um valor fixo que fica sempre no banco. Centavos
  inteiros, sempre >= 0. Ausente, `null` e `0` significam sem reserva; a gravação normaliza `0`
  para `null` (`atualizarBanco`, `src/db/repo.ts`). O campo não é indexado: o schema Dexie não
  mudou. A reserva só existe em banco: uma box sem bancos não tem reserva. O backup leva o campo
  junto com a linha de `bancos`, e `validarBackup` recusa valor negativo ou não inteiro.
```

(b) Na seção **Conferência de saldo**, depois do parágrafo sobre `totalDeclaradoCent`, acrescente:

```
**A reserva não entra na conferência.** A conferência compara o total real dos bancos com o
total real do Flow. `ConferenciaSaldo`, `ConferenciaBancos` e `ConferenciaCasa` recebem a série
real, nunca a descontada. O dinheiro da reserva está no banco e o banco o mostra; descontá-lo de
um lado só criaria uma diferença que não existe.
```

(c) Acrescente uma seção nova **Reserva por banco (`src/domain/reserva.ts`)** antes da seção "Backup e merge", com:

```
## Reserva por banco (`src/domain/reserva.ts`)

**Disponível = saldo real − soma das reservas dos bancos da visão.** A projeção
(`projetarBoxes`) e o saldo por box (`saldosPorBox`) continuam reais. A reserva é descontada
na exibição, por `descontarReserva`, sobre a série que `projetarBoxes` devolve.

- `reservaDaVisao(bancos, boxIds)` soma as reservas dos bancos das boxes da visão: as de uma
  box, ou as de todas na casa.
- `descontarReserva(serie, reservaCent)` subtrai a reserva de `saldoEfetivo`, `saldoProjetado`
  e `saldoComCenarios`, em todos os dias, inclusive os passados. A reserva é uma constante: o
  gráfico não salta no dia em que ela foi criada. Com reserva `0` devolve a própria série. O
  disponível pode ficar negativo.
- `bancosAbaixoDaReserva(boxIds, dados)` lista os bancos cujo saldo calculado (o mesmo de Ajustes → Bancos)
  (`saldoCalculadoBanco`) é menor que a reserva, com quanto
  falta. Banco sem saldo informado não entra.

Mostram o disponível: o card Saldo hoje, o projetado e o gráfico da tela Hoje; o Saldo hoje, o
gráfico, o gráfico expandido e o saldo por dia do Fluxo; a tabela mensal, o menor saldo e o
aviso de saldo negativo do Simular. Mostram o saldo real: a conferência, o saldo calculado de
cada banco, o dossiê e a transferência entre bancos ou boxes. A reserva vale nos modos Simples
e Avançado: os números do app não mudam com o modo.

O aviso de reposição olha só o saldo de hoje de cada banco. A previsão por banco, com os
lançamentos futuros, exige uma projeção por banco que o Flow ainda não tem.
```

- [ ] **Passo 2: wiki.** O parser aceita só o subconjunto fechado de `docs/wiki/README.md`: leia-o antes e use só construções que o próprio arquivo mostra.

(a) `docs/wiki/7-ajustes.md`, na seção "## Bancos", depois do parágrafo que começa com "Cada banco mostra o saldo, a data...", acrescente:

```
**Reserva (opcional).** Ao editar um banco, o campo "Reserva (opcional)" guarda um valor que fica sempre naquele banco: um piso para pagar as assinaturas, por exemplo. O Flow não conta esse valor como disponível. O Saldo hoje, a projeção, os gráficos, o saldo por dia do Fluxo e o Simular mostram o saldo real menos a soma das reservas. Na lista, o banco com reserva mostra "Reserva: R$ X" abaixo do saldo. Deixe o campo vazio para tirar a reserva. A [[conferência]] não muda: ela compara o total real do banco com o total real do Flow.
```

Se a seção "Bancos" tiver uma linha "Obrigatórios/Opcionais", acrescente "reserva" à lista de opcionais dela.

(b) `docs/wiki/6-telas.md`. O parser da wiki pede o `[[termo]]` só na primeira ocorrência de cada capítulo: marque `[[reserva]]` uma vez em `6-telas.md` (no item Visão) e escreva "reserva" sem marcação nas outras ocorrências. Na seção "## Hoje", item **Visão** (linha ~17): depois da frase "Depois dele vem o saldo efetivo, em destaque (...)", acrescente: "Com [[reserva]] cadastrada, o saldo em destaque é o disponível (o saldo menos a reserva) e a linha 'Reservado: R$ X' aparece logo abaixo; o projetado, a pílula dos 28 dias e o mini-gráfico seguem o disponível. Na casa, cada box mostra o disponível dela. Quando um banco fica abaixo da reserva, um card 'Reserva · repor' aparece acima do saldo, com uma linha por banco ('<nome do banco> está R$ Y abaixo da reserva — transfira para repor.') e, no modo Avançado, o atalho 'Ver a conferência →'. O card some quando todos os bancos voltam à reserva."

No item **Conferir** (linha ~18), no fim, acrescente: "A reserva não entra aqui: o 'Total calculado no Flow' é o saldo real."

Na seção "## Fluxo" (linha ~66), em um parágrafo próprio no fim da seção: "Com reserva cadastrada, o 'Saldo hoje' da prévia do gráfico mostra o disponível, com a linha 'Reservado: R$ X' abaixo. O gráfico, o gráfico expandido e o saldo por dia da Lista usam o disponível."

Na seção "## Simular" (linha ~77), em um parágrafo próprio no fim: "O Simular também desconta a reserva. A tabela mensal, o menor saldo e o aviso 'o saldo fica negativo' valem sobre o disponível: o aviso dispara quando a simulação entraria na reserva."

(c) `docs/wiki/8-glossario.md`: acrescente, perto da entrada `: banco |`, no mesmo formato:

```
: reserva | Valor fixo que o usuário deixa sempre num banco, informado em Ajustes → Bancos. O Flow não o conta como disponível: o saldo mostrado é o saldo real menos a reserva. A conferência continua com o saldo real.
```

(d) Valide: `npx vitest run src/ui/ajustes/capitulos.test.ts`. Esperado: verde. O teste lança exceção se o markdown sair do subconjunto aceito; nesse caso, reescreva a frase sem a construção que falhou.

- [ ] **Passo 3: fragmento de changelog.** Leia `changelog.d/README.md` (já resumido: tópico `- `, detalhe com exatamente 2 espaços, sem negrito, sem valor real). Crie `changelog.d/adicionado-reserva-por-banco.md` em UTF-8 sem BOM, com:

```
- Reserva por banco: em Ajustes → Bancos, informe o valor que fica sempre parado num banco.
  - O Flow não conta a reserva como dinheiro disponível: o Saldo hoje, a projeção, os gráficos, o saldo por dia do Fluxo e o Simular mostram o saldo menos a reserva.
  - A tela Hoje mostra quanto está reservado e avisa quando um banco fica abaixo da reserva, com um atalho para a conferência.
  - A conferência não muda: ela continua comparando o total real.
```

- [ ] **Passo 4: dossiê.** Rode `npm run dossie`. Esperado: nenhuma mudança em `docs/dossie/`, porque o roteiro sintético não cria reserva (se a tarefa 1 já o regenerou por causa do rótulo do invariante, a árvore já está igual). Se `git status --short docs/dossie/` mostrar mudança nova, confira o diff: só pode ser o rótulo do invariante. Qualquer outra mudança no comportamento é defeito: pare e avise.

- [ ] **Passo 5:** rode `npm test` completo, `npx tsc -b`, `node scripts/verificar-catalogo.mjs` e `node scripts/verificar-dados-reais.mjs`. Esperado: tudo verde, sem achado.

- [ ] **Passo 6: commit.**

```
git add docs/dominio.md docs/wiki changelog.d/adicionado-reserva-por-banco.md
git commit -m "docs(reserva): domínio, wiki e fragmento de changelog"
```

---

### Tarefa 7: Varredura com Playwright (sessão principal)

Esta tarefa não é de subagente. A sessão principal (executor) faz, no fim, pela skill `ciclo-de-entrega` e por `scripts/varredura/README.md`. Regras que valem: tela do Galaxy S25+ do usuário (viewport 411 × 744, screen 412 × 892, `deviceScaleFactor` 2,63, `isMobile` e `hasTouch` ligados, `locale` `pt-BR`); o app roda com `npx vite` a partir do worktree, numa porta própria, só em `localhost`; o Playwright vive fora do projeto, na pasta de rascunho da sessão, e nunca entra no `package.json`; dados sintéticos gravados pelo próprio `src/db/repo.ts`, com `import` dentro de `page.evaluate`; nunca no site publicado; as capturas vão ao usuário pelo chat; antes de `git worktree remove`, encerre o processo que ocupa a porta.

Roteiro fixo: rode o roteiro de `scripts/varredura/` com os passos abaixo em `--extra`. Ele mede alinhamento, estouro lateral e alvo de toque, e falha com achado novo.

Passos de `--extra` (dados sintéticos: duas boxes, "ana" com saldo inicial de R$ 1.000,00 e um banco "Banco Azul"; "bruno" com R$ 500,00 e um banco "Banco Verde"):

1. **Ajustes → Bancos.** Com a box ana selecionada, toque em Editar no Banco Azul. Confira o campo "Reserva (opcional)" depois de "Data do saldo", com o texto de ajuda. Digite uma reserva de R$ 300,00 e salve. Confira a linha "Reserva: R$ 300,00" abaixo do saldo, na lista. Capture a edição e a lista.
2. **Hoje, sem aviso.** Informe o saldo do Banco Azul como 800,00 na conferência. Em Hoje → Visão, confira: o Saldo hoje mostra o disponível, a linha "Reservado: R$ 300,00" aparece logo abaixo, o texto não dança entre as duas linhas, e o card "Reserva · repor" não aparece. Capture.
3. **Hoje, com aviso.** Informe o saldo do Banco Azul como 200,00. Confira o card "Reserva · repor" acima do Saldo hoje, com a linha "Banco Azul está R$ 100,00 abaixo da reserva — transfira para repor." sem cortar nem estourar a 411 px, e o alvo de toque de "Ver a conferência →" com pelo menos 44 px. Toque no link e confira que abre a aba Conferir. Capture o aviso e a conferência.
4. **Hoje, conferência real.** Em Conferir, confira que "Total calculado no Flow" mostra o saldo real (sem descontar a reserva). Capture.
5. **Hoje, casa.** Selecione a casa. Confira a lista por box com o disponível de cada uma e a linha "Reservado" com a soma das reservas. Capture.
6. **Fluxo.** Na aba Gráfico, confira a prévia com "Saldo hoje" e a linha "Reservado: R$ X" sem quebrar o alinhamento de `.grafico-previa-saldo`. Abra o gráfico expandido. Na Lista, confira o saldo do dia de hoje. Capture as três.
7. **Simular.** Simule uma compra que só estoura por causa da reserva e confira o aviso "O saldo ficaria negativo em …". Capture.

Esta tarefa também confere o gesto de toque real (`touch-action`) só se o roteiro fixo o pedir. A varredura sem capturas enviadas ao usuário não conta como feita.

---

## Autorrevisão

**Cobertura da spec:**

| Item da spec | Onde |
|---|---|
| Campo `reservaCent`, normalização do `0`, sem versão de schema | Tarefa 1 |
| `validarBackup` aceita o campo e rejeita valor inválido; backup antigo importa sem reserva | Tarefa 1 |
| `reservaDaVisao`, `descontarReserva`, `bancosAbaixoDaReserva` | Tarefa 2 |
| Ajustes → Bancos: campo, ajuda e linha "Reserva: R$ X" | Tarefa 3 |
| Hoje: card Saldo hoje, "Reservado", delta, projetado, gráfico, lista por box, aviso de reposição | Tarefa 4 |
| Conferência sem mudança | Tarefa 4 (teste da conferência) |
| Fluxo: prévia, "Reservado", gráfico, gráfico expandido, saldo por dia | Tarefa 5 |
| Simular: `SimuladorFluxo` e `SimuladorSimples` | Tarefa 5 |
| Modos Simples e Avançado iguais | Tarefa 4 (teste em `modos.consistencia.test.tsx`) |
| Documentação: `docs/dominio.md`, wiki, changelog; catálogo só se houver classe nova (não há) | Tarefa 6 |
| Varredura nas telas Bancos, Hoje e Fluxo | Tarefa 7 |
| Fora do escopo: previsão por banco, botão de transferir no aviso, reserva em box sem bancos | Não implementado, de propósito |

**Textos de UI exatos da spec, conferidos contra o plano:** "Reserva (opcional)", "Valor que fica sempre neste banco. O Flow não conta esse valor como disponível.", "Reserva: R$ X", "Reservado: R$ X", "Reserva · repor", "<nome do banco> está R$ Y abaixo da reserva — transfira para repor.", "Ver a conferência →".

**Nomes e tipos:** `reservaCent` (campo), `reservaDaVisao`, `descontarReserva`, `bancosAbaixoDaReserva`, `BancoAbaixoDaReserva { banco, faltaCent }`, `serieDisp`, `deHojeDisp`, `saldosBoxesDisp`, `emReposicao`, `normalizarReserva` — usados com a mesma grafia em todas as tarefas.

## Pontos da spec decididos pelo gerente (2026-12-01)

1. **Texto do aviso: decidido.** `${banco.nome} está ${formatarBRL(faltaCent)} abaixo da reserva — transfira para repor.`, sem prefixo "Banco". No mockup o banco se chamava "Banco Azul", e o fixture dos testes usa esse nome.
2. **Assinatura de `bancosAbaixoDaReserva`: aceita.** O plano usa `(boxIds, dados, hoje)` no lugar de `(bancos, boxIds, lancamentos, hoje)`, porque `saldoCalculadoBanco` precisa de categorias, cartões e bancos. Lançamentos depois de hoje ficam fora da conta.
3. **Modo Simples: decidido.** O card de aviso continua aparecendo. O link "Ver a conferência →" só aparece no modo Avançado (`!simples`). Um teste da tarefa 4 trava isto.
4. **Box sem saldo próprio e sem lançamentos: aceito.** `saldosPorBox` a omite da lista da casa. A reserva dela reduz o total do card e não aparece em nenhuma linha por box.
5. **Hoje antes da data do saldo inicial: aceito.** A série não tem dia até hoje, então o card mostra R$ 0,00, mesmo com reserva, e a linha "Reservado" aparece.
6. **Validação do backup: aceita.** Hoje `validarBackup` não valida nenhum campo individual de banco. O plano valida só `reservaCent`, sem tornar nenhuma outra checagem mais frouxa.
7. **Invariante do dossiê: aceito.** `banco.reservaCent` entra em `valoresMonetariosDe`. O plano manda rodar `npm run dossie` e conferir que a mudança é só o rótulo do invariante.

## Ajuste pós-revisão da tarefa 2 (2026-12-01)

`bancosAbaixoDaReserva` passou a ser `(boxIds, dados)`, sem `hoje`. O aviso usa o mesmo `saldoCalculadoBanco` de Ajustes → Bancos, sem corte por data, para as duas telas nunca discordarem. `reservaDaVisao` trata reserva negativa como zero. Os trechos de código da tarefa 2 acima mostram a versão original; vale o código commitado (02a0ad1).
