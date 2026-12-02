# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) no trabalho com o código deste repositório.

Este arquivo segue o padrão ASD-STE100 e os quatro princípios de Zinsser — clareza, simplicidade, brevidade, humanidade: frases curtas, uma ideia por frase, voz ativa, vocabulário consistente. Mantenha esse estilo em qualquer edição futura.

## O projeto

**Flow** é um app de controle financeiro pessoal. Mostra o fluxo de caixa diário com saldo projetado.

O Flow é um PWA local-first, sem servidor:

- Interface em React 18, TypeScript e Vite.
- Estado global em Zustand.
- Persistência em IndexedDB via Dexie.
- Gráficos em Recharts.
- Animações em framer-motion.

Todos os dados vivem no IndexedDB do navegador. Por isso, backup e export são funcionalidades críticas.

Código, UI e documentação usam **português**.

**Todo texto que você escrever para o usuário — respostas, UI, docs, mensagens de commit — é sempre em português.** Nunca misture frases ou palavras soltas em inglês no meio do texto. Ao verter um termo do inglês, nunca traduza literalmente, palavra por palavra: traduza pelo contexto e pelo sentido, do jeito que um falante nativo técnico escreveria.

## Comandos

```
npm run dev          # servidor de desenvolvimento (Vite)
npm run build        # tsc -b && vite build
npm test             # vitest run (suíte completa, uma passada; roda antes do merge)
npm run test:watch   # vitest em modo watch
npm run test:dominio # grupo: src/domain e src/state
npm run test:dados   # grupo: src/db e src/backup
npm run test:importar # grupo: src/importar
npm run test:ui      # grupo: src/ui e src/App.tsx (inclui src/ui/ajustes)
npm run test:dossie  # grupo: src/dossie
npm run test:scripts # grupo: scripts/ (guards e verificadores)
npm run test:afetados # testes que os arquivos alterados alcançam por import
npx vitest run src/domain/fatura.test.ts        # um arquivo de teste
npx vitest run -t "nome do teste"               # um teste pelo nome
npm run dossie       # regenera o dossiê de comportamento em docs/dossie/
npm run deploy       # build + publica dist/ no branch gh-pages de EitorBrandao/flow (GitHub Pages)
                     # → usuário testa em https://eitorbrandao.github.io/flow/
npm run release -- <patch|minor|major>
                     # Junta os fragmentos de changelog.d/ numa nova versão no CHANGELOG.md.
                     # Bumpa a versão em package.json e cria commit + tag.
                     # Use só na integração, no branch main.
```

Entre tarefas, rode o grupo afetado. A suíte completa (`npm test`) roda antes do merge.

| O que mudou | O que rodar |
|---|---|
| `src/domain/`, `src/state/` | `npm run test:dominio` + `npm run test:afetados` (o domínio alimenta a UI) |
| `src/db/`, `src/backup/` | `npm run test:dados` + `npm run test:afetados` |
| `src/importar/` | `npm run test:importar` + `npm run test:afetados` (a tela Importar usa o módulo) |
| `src/ui/`, `src/App.tsx`, `src/styles.css` | `npm run test:ui` |
| `docs/wiki/` | `npm run test:ui` |
| `CHANGELOG.md`, versão ou scripts do `package.json` | `npm run test:ui` (o teste de versão lê os dois) |
| dependência no `package.json` ou `package-lock.json` | `npm test` (afeta todos os testes) |
| `docs/dossie/`, `src/dossie/` | `npm run test:dossie` |
| `scripts/`, `.claude/hooks/` | `npm run test:scripts` |
| `vite.config.ts`, `src/test-setup.ts` | `npm test` (afetam todos os testes) |

Na dúvida, rode `npm run test:afetados`. Ele não vê o que um teste lê do disco nem o que roda como processo. Por isso a tabela existe.

Os testes usam jsdom e fake-indexeddb (`src/test-setup.ts`). Ficam ao lado do código, com o sufixo `*.test.ts(x)`.

O Vitest ignora `.worktrees/` de propósito. Cada worktree paralelo tem seu próprio `node_modules`. Coletar testes de lá quebra os hooks do React.

Os timeouts são **deliberadamente generosos**. Vivem em dois lugares independentes:

- `testTimeout` e `hookTimeout` (20 s), em `vite.config.ts`, para o Vitest.
- `asyncUtilTimeout` (10 s), em `src/test-setup.ts`, para os `findBy*`/`waitFor` do Testing Library.

Mudar um valor não afeta o outro.

Não aperte esses timeouts. Não use `{ timeout: n }` numa chamada de `findBy*`: um timeout local vira um teto mais baixo e volta a deixar a suíte instável numa máquina ocupada. Um timeout alto não custa tempo em teste que passa — só limita o quanto um teste travado segura a suíte.

## Guardas automáticas

Algumas regras deste arquivo já são bloqueios automáticos, não só disciplina. Saber quais são automáticas evita dois erros: refazer a checagem à mão, ou tratar um abort como defeito.

| Guarda | Onde | O que bloqueia |
|---|---|---|
| CI | `.github/workflows/ci.yml` | `npm ci` + `npm test` + `npm run build` em push/PR para `main` |
| Release | `scripts/release.mjs` | branch ≠ `main`, working tree suja fora de `CHANGELOG.md`/`package.json`/`changelog.d/`, tag da versão já existente, fragmento vazio ou com bullet fora do formato, nenhum item resultante |
| Catálogo | `scripts/verificar-catalogo.mjs --strict`, chamado pelo release | classe de `src/styles.css` ou componente de `src/ui/` fora de `docs/estilo/catalogo.md` (e o inverso), e o próprio `catalogo.md` ausente havendo `src/styles.css`. Rode sozinho quando quiser: `node scripts/verificar-catalogo.mjs` — sem `--strict` ele só avisa (exit 0) |
| Deploy | `scripts/predeploy.mjs` | branch ≠ `main`, working tree suja, commit `chore(release)` de outro branch fora da ancestralidade do HEAD, HEAD ≠ `origin/main` (este último é pulado com aviso se o `git fetch` falhar; a checagem de ancestralidade só enxerga refs já presentes localmente) |
| Dados reais | `scripts/verificar-dados-reais.mjs --strict --exigir-lista`, chamado pelo release | valor em real fora das exceções sintéticas, ou termo de `~/.claude/flow-dados-reais.txt`, em **qualquer** arquivo versionado. Aborta também quando a lista privada não existe na máquina. Arquivo de teste e dossiê gerado pulam só o padrão genérico de moeda — os termos privados valem neles também. `public/tesseract/` (código de terceiros) pula só os termos privados. Rode sozinho quando quiser: `node scripts/verificar-dados-reais.mjs` — sem `--strict` ele só avisa (exit 0) |
| Dossiê | `src/dossie/dossie.test.ts`, rodado por `npm test` | dossiê em `docs/dossie/` desatualizado, ou invariante **garantido** violado. Regenere com `npm run dossie` |
| Lembretes | `.claude/hooks/` (ver `.claude/hooks/README.md`) | **nada** — só avisam, ao editar UI, ao editar com HEAD na `main`, ao instalar dependência e ao commitar |

Três consequências valem por escrito:

- **`DEPLOY_FORCE=1` pula todos os guards do deploy.** Essa opção existe para o caso de o repositório estar num estado que os checks não sabem julgar. Use-a só com pedido explícito do usuário — nunca como atalho para um check que incomodou.
- **O texto `chore(release)` é reservado às mensagens de commit geradas por `npm run release`.** O guard do deploy procura essa string com `git log --grep`. Essa busca casa em **qualquer posição** da mensagem, não só no começo. Por isso, um commit comum que contenha esse texto, num branch lateral, causa um aborto falso do deploy. Esse é o **único** guard que ainda depende de casar texto: o do catálogo bloqueia pelo código de saída (`--strict`), porque reescrever o relatório desligava o guard em silêncio.
- **`RELEASE_SEM_LISTA_PRIVADA=1` libera o release numa máquina sem a lista privada.** Uma sessão na nuvem não tem a lista: nela o release aborta, e isso é o comportamento certo. O caminho normal é integrar e rodar o release no PC do usuário. Use a variável só com pedido explícito do usuário.

## Arquitetura

`docs/dominio.md` descreve o modelo conceitual e os invariantes de `src/domain/`, `src/db/` e `src/backup/`. Cobre: o que é a box `'casa'`, a matriz `status` × `origem` do lançamento, o ciclo da fatura, e o que `validarBackup` garante e não garante.

Camadas, de baixo para cima:

- **`src/domain/`** — lógica pura, sem E/S (entrada/saída).
  - `types.ts`: define as entidades (Box, Banco, Categoria, Lancamento, Recorrencia, Cartao, CategoriaCartao, CompraCartao, NotaFiscalSalva, RecorrenciaCartao, ConferenciaFatura, AjusteFechamento, Cenario, Viagem, Config) e o snapshot `Dados`, que agrega todas elas.
  - `projection.ts` (`projetarBoxes`): calcula o saldo dia a dia até `config.horizonteProjecao`.
  - `recurrence.ts`: materializa recorrências em lançamentos `previsto`.
  - `fatura.ts`: calcula os ciclos de fechamento e vencimento do cartão, e gera as faturas.
  - `aggregations.ts`: alimenta a aba Análises.
  - `categorias.ts`: guarda a ordenação e a numeração de ordem das categorias (`compararCategorias`, `diffOrdem`, `proximaOrdem`).
  - `viagem.ts`: resolve a viagem ativa numa data e agrega os itens de uma viagem (`viagemAtivaEm`, `itensDaViagem`).
  - `money.ts`: é o único lugar de parse e format de dinheiro.
  - `dates.ts`: concentra a aritmética de calendário sobre `ISODate` (ver `docs/dominio.md` para as exceções de formatação de data na UI).
  - `bancos.ts`, `saldoPorBox.ts`, `conferenciaPorBox.ts`, `transferencia.ts`: bancos dentro da box, saldo calculado, conferência de saldo por box e transferência entre bancos.
  - `cenarios.ts`, `simulacao.ts`: cenários (cada um pertence a uma visão, a casa ou uma box) e a tabela mensal do Simular.
  - `periodo.ts`: período de análise (mês, 12 meses, ano, intervalo livre) da aba Análises.
  - `modos.ts`: modo Simples ou Avançado por box e por tela (`modoDaBox`).
  - `notaFiscal.ts`, `notas.ts`, `categoriasSugeridas.ts`, `estadoBackup.ts`: leitura de nota fiscal, texto de nota do lançamento, categorias sugeridas no primeiro uso e estado do rodapé de backup.
- **`src/db/`**
  - `database.ts`: é o schema Dexie, versionado. Uma tabela ou índice novo exige uma nova `this.version(n)`.
  - `repo.ts`: concentra TODA a persistência. Mutations que afetam recorrências ou cartões recebem `horizonte` e re-materializam ou sincronizam (`materializarTodas`, `sincronizarCartoes`). Faturas viram lançamentos com `origem: 'cartao'`, na categoria de fatura do cartão.
- **`src/state/store.ts`** — um único store Zustand.
  - `iniciar()`: carrega tudo (`repo.carregarTudo()`), materializa e sincroniza.
  - Depois de qualquer mutation, a UI chama `recarregar()`. Essa função recarrega o snapshot inteiro (`dados: Dados`).
  - `boxSel`: aceita um ID de box, ou o sentinela `'casa'` para todas as boxes consolidadas.
  - `aba`: define a tela ativa.
- **`src/ui/`** — telas, navegação e sheets. Detalhes em `src/ui/CLAUDE.md`.
- **`src/backup/`** — exporta e importa backup em JSON, com merge (`mesclar`).
- **`src/importar/`** — lê extrato e fatura (Nubank e Santander) e compara com o que o app já tem. Não grava sozinho: `aplicar.ts` grava só o que o usuário confirmou.
- **`src/dossie/`** — roteiro sintético que gera `docs/dossie/`. Ver `docs/dossie/README.md`.
- **`src/pwa.ts`** — registro do service worker e checagem de versão nova.

Convenções do domínio:

- Valores monetários são **centavos inteiros**.
- Datas são strings ISO `"AAAA-MM-DD"`.
- Lançamentos têm `status` (`efetivo` ou `previsto`) e `origem` (`manual`, `recorrencia`, `cartao` ou `transferencia` — tipo `OrigemLancamento`, em `src/domain/types.ts`). O antigo valor `import` saiu junto com a importação de xlsx.
- Cenários são lançamentos hipotéticos. Podem ser ligados ou desligados na projeção, mas nunca têm `status: efetivo`.

## Regras do repositório

- **Antes de editar a UI, consulte `docs/estilo-visual.md`.** Edição de UI é qualquer diff em `src/ui/**`, `src/styles.css` ou `index.html`. O critério é o caminho do arquivo, não a aparência da mudança. O índice de `docs/estilo-visual.md` aponta para o capítulo certo em `docs/estilo/`, conforme o nível da mudança: editar tela, nova classe, novo token, novo componente, nova tela, ou mudança de linguagem. Quem cria uma classe ou componente cataloga em `docs/estilo/catalogo.md`. Se o código e o guia divergirem, o código manda — mas só para divergências que já existiam antes da sua mudança; nesse caso, atualize o guia também. Uma divergência criada pela sua própria mudança não conta como divergência: é uma edição do nível correspondente (mudar o valor de um token ou um princípio é nível 6). Esta regra nunca autoriza sua própria mudança a divergir do guia.
- **Consistência entre telas é requisito, não detalhe.** O foco do app é a consistência — dos dados e das telas. O mesmo conceito aparece do mesmo jeito em toda tela: mesmo texto, mesma cor, mesmo sinal, mesmo ponto de vista. Antes de mudar como a UI mostra um conceito, procure as outras telas que mostram o mesmo conceito. Busque pelo texto, pela classe e pela função de domínio. Se a sua mudança deixar outra tela diferente, **avise o usuário antes de implementar** e proponha alinhar as duas no mesmo branch. Nunca deixe a divergência para depois em silêncio. Exemplo: a diferença da conferência de saldo (Hoje → Conferir) e a da conferência da fatura (Cartão → Conferência) usam as mesmas frases, cores e sinal.
- O mapa de toda a documentação está em `docs/README.md`. As lições de incidentes passados estão em `docs/licoes-aprendidas.md`: leia a seção do tema antes de mexer numa área que já deu problema, e acrescente a lição de um incidente novo no mesmo branch. Nenhuma lição leva valor, nome ou termo real: o repositório é público.
- Specs e planos de features ficam em `docs/superpowers/specs/` e `docs/superpowers/plans/`. O backlog, com contexto e decisões em aberto, está em `TODO.md`. Esse arquivo é **local e fica fora do git de propósito** — está no `.gitignore`. Por isso, ele não existe num clone limpo, no CI, ou num worktree novo. Isso é esperado: peça o conteúdo ao usuário, em vez de recriá-lo.
- **Nunca faça commit de dados financeiros reais do usuário.** O critério é o conteúdo do arquivo, não a extensão. Nenhum valor, saldo, descrição de lançamento ou nome de estabelecimento real pode entrar em nenhum arquivo versionado: testes, fixtures, specs, mockups e fragmentos de changelog usam só dados sintéticos. Isso vale até para o `CHANGELOG.md`, porque ele vai embutido no bundle público, e o repositório é público. `*.xlsx` e `*.json.backup` estão no `.gitignore` de propósito — renomear o arquivo não o torna seguro para commit.
- **Toda dependência npm nova, inclusive em `devDependencies`, é uma decisão de produto.** Antes de instalar: confirme com o usuário, justifique por que código próprio não basta, rode `npm audit`, e inclua o lockfile no mesmo commit. Os dados financeiros do usuário vivem só no navegador dele — por isso, supply chain é o vetor de ataque mais realista deste app.
- **`scripts/`, os arquivos de configuração de build (`vite.config.ts`, `tsconfig.json`, scripts do `package.json`) e `.claude/` só mudam com pedido explícito do usuário.** Nunca mude esses arquivos como efeito colateral de uma feature. Os guards em `scripts/` (`release.mjs`, `predeploy.mjs`, `verificar-catalogo.mjs` — ver "Guardas automáticas") aplicam o fluxo de forma automática. Afrouxar qualquer um deles não é manutenção: é mudança de processo.
- **Tudo em `public/` vai, sem alteração, para o site público** — entra em `dist/` e é publicado. Um arquivo novo ali é uma decisão explícita, nunca um depósito de trabalho. Antes de mudar a configuração de PWA ou de service worker, confirme com o usuário: um erro de cache pode prender usuários numa versão velha do app.
- **Topologia de branches:** `main` é o branch fonte canônico — o código vive ali. O site publicado, o build `dist/`, vive num branch separado, **`gh-pages`**, gerado por `npm run deploy`. Nunca edite `gh-pages` à mão. Nunca trabalhe direto na `main`: crie um branch antes de alterar qualquer arquivo. Sessões concorrentes rodam no mesmo checkout — por isso, todo trabalho com commits deve ir para um git worktree próprio, em `.worktrees/`.
- **Versão e changelog só mudam na integração.** Essa regra evita colisão entre sessões paralelas. Branches de feature **nunca** editam `"version"` em `package.json`, nem o topo do `CHANGELOG.md`. Toda mudança visível ao usuário vira um **fragmento** em `changelog.d/`: um arquivo `<tipo>-<slug>.md`, com `tipo` igual a `adicionado`, `alterado` ou `removido`, em até dois níveis — tópico e, opcionalmente, detalhe indentado (ver `changelog.d/README.md`). O número da versão é decidido **uma única vez**, na integração, por `npm run release`.
- **O ciclo de entrega é obrigatório.** O passo a passo está na skill `ciclo-de-entrega` (`.claude/skills/ciclo-de-entrega/SKILL.md`). **Invoque essa skill antes de integrar qualquer trabalho.** Ela cobre tudo, da criação do worktree ao deploy. Ela também define o único ponto onde o ciclo para e espera você — o mockup aprovado —, o critério que decide se há release, e o que fazer quando um guard aborta. A revisão do changelog é mostrada ao usuário, mas não espera resposta: um ajuste pedido depois entra no próximo deploy. Resumo em uma linha: worktree → mockup aprovado, se for UI → `npm test` verde → **varredura com Playwright, se a mudança for visível** → **wiki atualizada, se a feature mudou** → fragmento em `changelog.d/`, mostrado ao usuário → **item do `TODO.md` fechado e lição registrada, se houver** → merge na `main` mais `npm run release` → push → `npm run deploy`. Uma mudança **não** visível ao usuário — refactor, docs, tooling — termina no merge: sem fragmento, sem wiki, sem release, sem deploy.
- **Toda feature incluída, alterada ou removida atualiza `docs/wiki/`, no mesmo branch.** O critério é o mesmo do fragmento de changelog: a mudança alterou o que o usuário vê? A wiki explica o app a quem chega agora. Uma wiki desatualizada ensina o app errado, com autoridade. O parser da wiki aceita só um subconjunto **fechado** de markdown (`docs/wiki/README.md`) e **lança uma exceção** fora dele: valide com `npx vitest run src/ui/ajustes/capitulos.test.ts`.

## Regras de trabalho

Estas regras vêm de atritos que se repetiram entre sessões. Valem também para subagentes.

### Mockups e prévias

- O usuário revisa pelo celular. Envie o mockup pelo chat, com `SendUserFile`. Abra o navegador do PC só se o usuário pedir.
- Monte o mockup com as classes e os tokens reais de `src/styles.css`. Um estilo inventado não mostra como a tela vai ficar.
- Antes de enviar, confira cada link e cada navegação do mockup.

### Worktree

- Antes da primeira edição, rode `git rev-parse --show-toplevel`. O resultado deve ser o worktree, não o checkout principal.
- Todo prompt de subagente leva o caminho absoluto do worktree e a frase "não toque no checkout principal".
- Antes de encerrar, rode `git -C <checkout principal> status --porcelain`. A saída deve vir vazia.
- Antes de `git worktree remove`, encerre os servidores de desenvolvimento abertos no worktree. Um servidor ativo trava a pasta.

### Planejamento

- Um plano que muda uma função de domínio ou um fluxo de dados lista **todos** os pontos de chamada, achados por grep. Inclua os caminhos de exclusão, importação, backup e pagamento. Um ponto de chamada esquecido já causou perda silenciosa de dados.
- Antes de estimar o impacto de uma dependência no bundle, meça o tamanho real: `npm view <pacote> dist.unpackedSize`.
- Recalcule à mão todo valor esperado num teste planejado: datas, meses, totais.
- Todo plano traz uma tabela "Modelo por tarefa", com a complexidade de cada tarefa e quem implementa e quem revisa, pela regra de "Subagentes de implementação".
- Uma sessão sem `TODO.md` (na nuvem, ou num clone limpo) não consegue fechar item do backlog. Ela escreve, no corpo do commit de merge, a linha `Backlog: não conferido`. A próxima sessão local procura essa linha com `git log --grep="Backlog: não conferido"`, confere o `TODO.md` contra esses merges e registra a conferência no cabeçalho do arquivo.

### Papéis dos modelos

Opus e Fable gerenciam. Sonnet e Haiku executam.

- **Gerente (Opus ou Fable).** O gerente conversa com o usuário e planeja. Ele divide o trabalho em tarefas e despacha os subagentes. Ele revisa o diff e a saída dos comandos. Quando algo está errado, ele devolve a tarefa ao executor. Ele entrega a parte final: merge, release, deploy e relatório. O gerente não edita código e não escreve teste.
- **Executor (Sonnet ou Haiku).** O executor faz todo o trabalho de consultor. Ele edita código e escreve testes. Ele roda a suíte. Ele procura arquivos e lê documentação. Ele monta mockups, roda a varredura com Playwright e investiga bugs.
- **Sessão principal em Sonnet ou Haiku.** Nesse caso, a sessão executa, mas não revisa a si mesma. A revisão final vai para o advisor ou para um subagente com `model: opus`, nunca para os dois.
- **Fable não executa código do projeto.** Numa sessão Fable, até `npm test`, `npm run build`, `npm run release` e `npm run deploy` rodam num subagente executor. O Fable lê a saída e decide. Numa sessão Opus, o gerente pode rodar esses comandos de entrega e de verificação ele mesmo.
- **Sempre a versão mais recente.** Todo despacho passa o parâmetro `model` explícito, com o alias da família: `sonnet`, `haiku`, `opus` ou `fable`. O alias aponta sempre para a versão mais recente. Nunca fixe um ID de versão antiga. Isso vale também para o `agent()` dos workflows. Os IDs atuais estão no bloco de ambiente de cada sessão.

### Subagentes de implementação

- A escolha do modelo é fixa. Tarefa complexa: Sonnet implementa. Todo o resto: Haiku implementa. O gerente revisa tudo, inclusive a revisão final do branch — na própria sessão ou num subagente Opus. Sonnet revisa também as tarefas de complexidade intermediária, antes do gerente.
- O plano marca a complexidade de cada tarefa (simples, intermediária ou complexa). Quem executa não reavalia a complexidade na hora.
- Uma tarefa é complexa quando muda `src/db/`, `src/backup/`, uma função de `src/domain/`, ou um componente usado por três telas ou mais. É intermediária quando muda mais de um arquivo de `src/ui/` ou um guard de `scripts/`. O resto é simples.
- Entre tarefas, o subagente roda o grupo afetado (pela tabela de Comandos). No relatório, cita o comando exato e a contagem de arquivos e testes. A suíte completa (`npm test`) roda antes do merge: na última tarefa do plano ou pelo gerente. O relatório nunca chama um grupo de "suíte". Rodar só o arquivo que ele mexeu não basta.
- O subagente escreve testes de caso-limite, não só do caminho feliz.
- O subagente segue o mockup aprovado à risca. Um desvio precisa de nova aprovação do usuário.

### Teste como usuário (Playwright)

- Toda feature visível ao usuário passa por uma varredura com Playwright antes do merge. A varredura soma ao `npm test`, não o substitui.
- O roteiro fixo está em `scripts/varredura/` (ver o `README.md` de lá). Rode-o em toda entrega visível, com os passos da entrega em `--extra`. Ele mede alinhamento, estouro lateral e alvo de toque, e falha com achado novo. Não escreva um roteiro novo do zero.
- Uma varredura sem capturas enviadas ao usuário não conta como feita.
- A varredura usa a tela do celular do usuário, um Galaxy S25+: viewport 411 × 744, screen 412 × 892, `deviceScaleFactor` 2,63, `isMobile` e `hasTouch` ligados, `locale` `pt-BR`. Outros tamanhos só com pedido do usuário.
- O Playwright roda fora do projeto, na pasta de rascunho da sessão. Nunca entra no `package.json`.
- O app roda com `npx vite`, a partir do worktree, numa porta própria, só em `localhost`. Nunca teste no site publicado: ali estão os dados reais do usuário.
- Dados de teste são sintéticos. Grave-os pelo próprio `src/db/repo.ts`, com `import` dentro de `page.evaluate`.
- Envie as capturas de tela ao usuário pelo chat.
- Antes de `git worktree remove`, encerre o processo que ocupa a porta. O `node` filho do `vite` pode continuar vivo e travar a pasta.

### Codificação

- Salve todo arquivo em UTF-8 sem BOM. Um BOM já quebrou o verificador em modo estrito. No PowerShell 5.1, `Set-Content` e `Out-File` não garantem isso: prefira as ferramentas de edição de arquivo.

## Regras de dados (`src/db/`, `src/backup/`)

Um erro aqui custa dados financeiros do usuário. Esses dados não têm servidor, nem cópia automática. `docs/dominio.md` descreve o modelo conceitual e os invariantes: o que cada entidade significa, o que o código garante, e o que é só expectativa.

Regras específicas de cada pasta estão em `src/db/CLAUDE.md` e `src/backup/CLAUDE.md`.
