# Plano — Botão Lançar fixo acima da barra (item 43)

> **Para quem executa:** os passos usam caixas (`- [ ]`) para acompanhamento. Siga o mockup aprovado à risca.

**Objetivo:** na tela Lançar, o botão "Lançar" fica sempre à vista, preso logo acima da barra de navegação, com a dica do que falta logo acima dele.

**Origem:** item 43 do backlog e achado V1 da varredura de 2026-11-15. Com 8 categorias, 2 bancos e uma viagem ativa, o botão começava abaixo da barra, e a pessoa rolava em todo lançamento.

**Mockup aprovado (2026-12-01):** variante B. O usuário aprovou também a dica do que falta visível desde a abertura da tela. Arquivo de referência, fora do repositório: `%LOCALAPPDATA%\flow-varredura\mockup-43\mockup-43.html` (aba B) e a captura `B-topo.png`.

## Restrições globais

- Antes de editar a UI, leia `docs/estilo-visual.md`, `docs/estilo/nivel-2-nova-classe.md` e `docs/estilo/interacao.md`.
- Classe nova entra em `docs/estilo/catalogo.md` no mesmo commit.
- Cor, fundo e raio só por token. Nenhuma dependência nova. Nada em `.claude/`, `vite.config.ts` nem `package.json`.
- Não aperte timeouts de teste.
- Mudança visível: fragmento, wiki, varredura, release e deploy pela skill `ciclo-de-entrega`.

## Modelo por tarefa

| Tarefa | Complexidade | Implementa | Revisa |
|---|---|---|---|
| 1 Rodapé fixo e aviso acima dele | complexa (o `Retorno` serve a todas as telas) | Sonnet | Opus |
| 2 Wiki, changelog, varredura | intermediária | Sonnet | Opus |

---

### Tarefa 1: Rodapé fixo do Lançar e aviso acima dele

**Arquivos:** `src/ui/TelaLancar.tsx`, `src/ui/Retorno.tsx`, `src/styles.css`, `docs/estilo/catalogo.md`, `docs/estilo/interacao.md`; testes `src/ui/TelaLancar.test.tsx`, `src/ui/TelaLancarSimples.test.tsx`, `src/ui/Retorno.test.tsx`.

1. **Classe nova `.lancar-rodape`**, no estilo do `.importar-rodape` que já existe: `position: sticky`, `bottom` igual à altura da barra de navegação no celular (a barra tem `padding` de 8 px, o botão central sobe; meça a altura real e use a mesma conta do mockup) e `bottom: 0` no `@media (min-width: 900px)`, onde a barra vira lateral. Fundo em degradê de `transparent` para `var(--bg)` nos primeiros 20 px, para o texto que rola por baixo não cortar seco. `display: flex; flex-direction: column; gap: 8px`.
2. **`TelaLancar.tsx`, modo Avançado:** a dica do que falta (`{!valido && oQueFalta && <p className="sub">…</p>}`) e o botão "Lançar" entram num `<div className="lancar-rodape" data-rodape-fixo>`, nessa ordem: dica em cima, botão embaixo. O botão não muda de texto, classe nem comportamento.
3. **`TelaLancar.tsx`, modo Simples:** o mesmo rodapé, com o botão "Lançar" do Simples (e a dica, se o Simples tiver uma). A tela é a mesma nos dois modos, então o botão fica no mesmo lugar. Num formulário curto o `sticky` não muda nada visível.
4. **Nada fica escondido:** role até o fim do formulário Avançado com viagem ativa. "Marcar como previsto" e a linha da viagem precisam aparecer acima do rodapé. Se o `.conteudo` não der espaço suficiente, acrescente o espaço no próprio rodapé, não em outra classe.
5. **`Retorno.tsx`:** hoje a pista sobe acima do sheet aberto (`[role="dialog"][aria-modal="true"]`). Estenda a mesma regra a qualquer elemento com o atributo `data-rodape-fixo`: o aviso fica logo acima do mais alto entre o sheet aberto e o rodapé fixo visível. Sem nenhum dos dois, nada muda. Use o mesmo cálculo e o mesmo limite de topo que já existem.
6. **Documentação de estilo:** catalogue `.lancar-rodape` em `docs/estilo/catalogo.md`. Em `docs/estilo/interacao.md`, na regra do aviso acima do sheet, acrescente: "O mesmo vale para um rodapé fixo com a ação principal (`data-rodape-fixo`): o aviso nunca cobre o botão."
7. **Testes:**
   - `TelaLancar.test.tsx`: no Avançado, o botão "Lançar" e a dica ficam dentro de `.lancar-rodape`, com a dica antes do botão; o rodapé tem `data-rodape-fixo`.
   - `TelaLancarSimples.test.tsx`: o botão do Simples fica dentro de `.lancar-rodape`.
   - `Retorno.test.tsx`: com um elemento `[data-rodape-fixo]` cujo `getBoundingClientRect().top` é 600 e `window.innerHeight` 744, a pista fica com `bottom` de `744 - 600 + 8 = 152px`; com um sheet de `top` 400 e o rodapé de `top` 600, vale o sheet (`352px`); sem nenhum, nenhum `bottom` inline. Recalcule à mão.
8. `node scripts/verificar-catalogo.mjs` sem achado; `npm test` inteiro verde. Commit: `feat(lancar): botão Lançar fixo acima da barra, com a dica do que falta`.

### Tarefa 2: Wiki, changelog e varredura

1. **Wiki** `docs/wiki/6-telas.md`, na seção Lançar: "O botão Lançar fica preso acima da barra de navegação, sempre à vista; logo acima dele, uma frase diz o que falta preencher." Valide com `npx vitest run src/ui/ajustes/capitulos.test.ts`.
2. **Fragmento** `changelog.d/alterado-lancar-botao-fixo.md`:

```markdown
- O botão Lançar fica sempre à vista, preso acima da barra de navegação, mesmo com o formulário cheio.
  - Logo acima dele, uma frase diz o que falta preencher.
```

3. **Varredura** com o roteiro de `scripts/varredura/` (Playwright em `%LOCALAPPDATA%\flow-varredura`). Esperado: o achado `primario-fora | button.botao.botao-primario "Lançar"` aparece em "Conhecidos que sumiram"; tire a linha de `scripts/varredura/conhecidos.json` no mesmo branch, como manda o README do roteiro. Rodada final com código 0. Capturas: a tela Lançar ao abrir e depois de lançar (aviso acima do botão).
4. `npm run dossie`; commite se mudou.
5. Commit: `docs: botão Lançar fixo na wiki e no changelog`.

## Encerramento

- `npm test` verde; `node scripts/verificar-catalogo.mjs --strict` com saída 0.
- Fragmento mostrado ao usuário.
- `TODO.md`: item 43 sai para o `TODO-CONCLUIDOS.md`.
- Skill `ciclo-de-entrega`: merge, release `minor`, push, deploy.
