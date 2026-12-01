import { compararCategorias, compararCategoriasCartao, proximaOrdem } from '../domain/categorias';
import { bancoIdDoCartao } from '../domain/bancos';
import { casaQueFica, trocasDaCasa } from '../domain/casas';
import { hojeISO } from '../domain/dates';
import { modosDaBox, modosEfetivos, modosInstalacaoNova } from '../domain/modos';
import { dedupCnpjsCategoria } from '../domain/cnpj';
import {
  ajustesDoCartao, calcularFaturas, datasFaturaDoMes, dedupAjustesFechamento, dedupConferencias,
  diffSincronizacao, type PlanoParcelamento,
} from '../domain/fatura';
import { materializar, ocorrencias } from '../domain/recurrence';
import {
  agoraISO, novoId,
  type Banco, type Box, type Cartao, type Categoria, type CategoriaCartao,
  type Cenario, type CompraCartao, type Config, type Dados, type ID, type ISODate, type ItemNota,
  type Lancamento, type ModoUso, type NotaFiscalSalva, type Recorrencia, type RecorrenciaCartao,
  type StatusLancamento, type TelaModo, type TipoCategoria, type Viagem,
} from '../domain/types';
import type { Table } from 'dexie';
import { db } from './database';

function configPadrao(): Config {
  return {
    id: 'config', boxPadraoId: null, ultimoBackupEm: null,
    mudancasDesdeBackup: false,
    horizonteProjecao: `${new Date().getFullYear() + 1}-12-31`,
  };
}

/** Instalação nova (banco sem config) começa no modo Simples. Config já existente sem `modos`
 *  continua Avançado: ver `modoDe`. */
function configInstalacaoNova(): Config {
  return { ...configPadrao(), modos: modosInstalacaoNova() };
}

/** Cenário é hipotético: um lançamento dele nunca é `efetivo` (docs/dominio.md). Para trazer
 *  um cenário para os dados reais, use `converterCenarioEmReal`. */
function recusarEfetivoDeCenario(cenarioId: ID | undefined, status: StatusLancamento | undefined): void {
  if (cenarioId && status === 'efetivo') {
    throw new Error('Lançamento de cenário não pode ser efetivo: use "Tornar real" no cenário.');
  }
}

async function marcarMudanca(): Promise<void> {
  const alterado = await db.config.update('config', { mudancasDesdeBackup: true });
  if (!alterado) {
    // primeira escrita antes de qualquer carregarTudo(): garante que a config exista
    await db.config.put({ ...configPadrao(), mudancasDesdeBackup: true });
  }
}

export async function carregarTudo(): Promise<Dados> {
  const horizonteMinimo = `${new Date().getFullYear() + 1}-12-31`;
  let config = await db.config.get('config');
  if (!config) {
    config = configInstalacaoNova();
    await db.config.put(config);
  } else if (config.horizonteProjecao < horizonteMinimo) {
    // virada de ano automática: o horizonte acompanha o calendário para sempre
    config = { ...config, horizonteProjecao: horizonteMinimo };
    await db.config.put(config);
  }
  const [
    boxes, categorias, lancamentos, recorrencias, cenarios,
    cartoes, categoriasCartao, comprasCartao, recorrenciasCartao, conferenciasFatura, viagens, bancos,
    ajustesFechamento, notasFiscais, cnpjsCategoria,
  ] = await Promise.all([
    db.boxes.toArray(), db.categorias.toArray(), db.lancamentos.toArray(),
    db.recorrencias.toArray(), db.cenarios.toArray(),
    db.cartoes.toArray(), db.categoriasCartao.toArray(), db.comprasCartao.toArray(),
    db.recorrenciasCartao.toArray(), db.conferenciasFatura.toArray(), db.viagens.toArray(), db.bancos.toArray(),
    db.ajustesFechamento.toArray(), db.notasFiscais.toArray(), db.cnpjsCategoria.toArray(),
  ]);
  // ordem canônica na fonte: todo consumidor do snapshot herda a ordem de Ajustes
  categorias.sort(compararCategorias);
  categoriasCartao.sort(compararCategoriasCartao);
  // mais recente primeiro: id (UUID) não reflete ordem de criação, então listas que
  // dependem da ordem de inserção (ex.: lançamentos do mesmo dia no Fluxo) precisam
  // disso na fonte, não em cada tela.
  lancamentos.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  return {
    boxes, categorias, lancamentos, recorrencias, cenarios,
    cartoes, categoriasCartao, comprasCartao, recorrenciasCartao, conferenciasFatura, viagens, bancos,
    ajustesFechamento, notasFiscais, cnpjsCategoria, config,
  };
}

export interface NovoLancamento {
  boxId: ID; categoriaId: ID; data: ISODate; valor: number;
  nota?: string; status: StatusLancamento; cenarioId?: ID; viagemId?: ID; bancoId?: ID;
}

/** O cenário é um rascunho de simulação rápida? Rascunho some sozinho e não é dado a salvar em backup:
 *  mexer nele não marca "mudanças sem backup" (o rodapé de Hoje acusaria uma simulação jogada fora). */
async function ehRascunho(cenarioId: ID | undefined): Promise<boolean> {
  if (cenarioId == null) return false;
  return (await db.cenarios.get(cenarioId))?.rascunho === true;
}

export async function salvarLancamento(n: NovoLancamento): Promise<Lancamento> {
  recusarEfetivoDeCenario(n.cenarioId, n.status);
  const agora = agoraISO();
  const l: Lancamento = { id: novoId(), origem: 'manual', criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.lancamentos, db.cenarios, db.config, async () => {
    await db.lancamentos.add(l);
    if (!(await ehRascunho(l.cenarioId))) await marcarMudanca();
  });
  return l;
}

export async function atualizarLancamento(
  id: ID,
  patch: Partial<Pick<Lancamento, 'valor' | 'data' | 'nota' | 'categoriaId' | 'status' | 'viagemId' | 'bancoId'>>,
): Promise<void> {
  await db.transaction('rw', db.lancamentos, db.config, async () => {
    if (patch.status === 'efetivo') {
      const atual = await db.lancamentos.get(id);
      recusarEfetivoDeCenario(atual?.cenarioId, 'efetivo');
    }
    await db.lancamentos.update(id, { ...patch, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
}

export async function excluirLancamento(id: ID): Promise<void> {
  await db.transaction('rw', db.lancamentos, db.config, async () => {
    await db.lancamentos.delete(id);
    await marcarMudanca();
  });
}

/**
 * Devolve um lançamento apagado, com o mesmo id. Uso único: o "Desfazer" da UI, logo depois
 * de um `excluirLancamento`. `put`, e não `add`: restaurar duas vezes não duplica.
 */
export async function restaurarLancamento(l: Lancamento): Promise<void> {
  recusarEfetivoDeCenario(l.cenarioId, l.status);
  await db.transaction('rw', db.lancamentos, db.cenarios, db.config, async () => {
    await db.lancamentos.put(l);
    if (!(await ehRascunho(l.cenarioId))) await marcarMudanca();
  });
}

export async function confirmarPendente(id: ID, valorReal?: number, dataReal?: ISODate): Promise<void> {
  await atualizarLancamento(id, {
    status: 'efetivo',
    ...(valorReal != null ? { valor: valorReal } : {}),
    ...(dataReal != null ? { data: dataReal } : {}),
  });
}

export async function salvarBox(box: Box): Promise<void> {
  await db.transaction('rw', db.boxes, db.config, async () => {
    await db.boxes.put({ ...box, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
}

export interface NovaCategoria { boxId: ID; nome: string; tipo: TipoCategoria; ordem: number }

export async function salvarCategoria(n: NovaCategoria): Promise<Categoria> {
  const agora = agoraISO();
  const c: Categoria = { id: novoId(), arquivada: false, criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.categorias, db.config, async () => {
    await db.categorias.add(c);
    await marcarMudanca();
  });
  return c;
}

export async function atualizarCategoria(
  id: ID,
  patch: Partial<Pick<Categoria, 'nome' | 'ordem' | 'arquivada'>>,
): Promise<void> {
  await db.transaction('rw', db.categorias, db.config, async () => {
    await db.categorias.update(id, { ...patch, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
}

async function materializarRecorrencia(rec: Recorrencia, horizonte: ISODate): Promise<void> {
  const existentes = await db.lancamentos.where('recorrenciaId').equals(rec.id).toArray();
  // Recorrência de cenário materializa também o passado: cenário nunca entra na fila de
  // Pendentes, então não há "previsto descartado" para respeitar (ver `materializar`).
  const diff = materializar(rec, existentes, hojeISO(), horizonte, Boolean(rec.cenarioId));
  const agora = agoraISO();
  await db.lancamentos.bulkDelete(diff.excluirIds);
  await db.lancamentos.bulkAdd(diff.criarDatas.map((data): Lancamento => ({
    id: novoId(), boxId: rec.boxId, categoriaId: rec.categoriaId, data, valor: rec.valor,
    ...(rec.nota ? { nota: rec.nota } : {}),
    status: 'previsto', origem: 'recorrencia', recorrenciaId: rec.id,
    ...(rec.cenarioId ? { cenarioId: rec.cenarioId } : {}),
    ...(rec.bancoId ? { bancoId: rec.bancoId } : {}),
    criadoEm: agora, alteradoEm: agora,
  })));
  // previstos remanescentes acompanham a regra atual (valor/categoria/nota/banco); efetivos são história
  await db.lancamentos.where('recorrenciaId').equals(rec.id)
    .filter((l) => l.status === 'previsto')
    .modify((l) => {
      l.valor = rec.valor;
      l.categoriaId = rec.categoriaId;
      if (rec.nota) l.nota = rec.nota;
      else delete l.nota;
      if (rec.bancoId) l.bancoId = rec.bancoId;
      else delete l.bancoId;
      l.alteradoEm = agora;
    });
}

export interface NovaRecorrencia {
  boxId: ID; categoriaId: ID; valor: number; dataInicio: ISODate;
  diaDoMes: number; parcelas: number | null; nota?: string; cenarioId?: ID; bancoId?: ID;
}

export async function salvarRecorrencia(
  n: NovaRecorrencia | Recorrencia,
  horizonte: ISODate,
): Promise<Recorrencia> {
  const agora = agoraISO();
  const rec: Recorrencia = 'id' in n
    ? { ...n, alteradoEm: agora }
    : { id: novoId(), ativa: true, origem: 'manual', criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.recorrencias, db.lancamentos, db.cenarios, db.config, async () => {
    await db.recorrencias.put(rec);
    await materializarRecorrencia(rec, horizonte);
    if (!(await ehRascunho(rec.cenarioId))) await marcarMudanca();
  });
  return rec;
}

export async function materializarTodas(horizonte: ISODate): Promise<void> {
  await db.transaction('rw', db.recorrencias, db.lancamentos, async () => {
    for (const rec of await db.recorrencias.toArray()) {
      await materializarRecorrencia(rec, horizonte);
    }
  });
}

export async function excluirRecorrencia(id: ID): Promise<void> {
  await db.transaction('rw', db.recorrencias, db.lancamentos, db.config, async () => {
    const previstos = await db.lancamentos.where('recorrenciaId').equals(id)
      .filter((l) => l.status === 'previsto').primaryKeys();
    await db.lancamentos.bulkDelete(previstos);
    await db.recorrencias.delete(id);
    await marcarMudanca();
  });
}

export async function salvarCenario(c: Cenario): Promise<void> {
  await db.transaction('rw', db.cenarios, db.config, async () => {
    await db.cenarios.put({ ...c, alteradoEm: agoraISO() });
    // Guardar o rascunho tira a marca `rascunho` e vira dado real: aí marca.
    if (c.rascunho !== true) await marcarMudanca();
  });
}

/** Função interna que apaga o cenário e seus itens SEM marcar mudança. Não exportada. */
async function apagarCenario(id: ID): Promise<void> {
  await db.lancamentos.where('cenarioId').equals(id).delete();
  const recs = await db.recorrencias.filter((r) => r.cenarioId === id).primaryKeys();
  await db.recorrencias.bulkDelete(recs);
  await db.cenarios.delete(id);
}

export async function excluirCenario(id: ID): Promise<void> {
  await db.transaction('rw', db.cenarios, db.lancamentos, db.recorrencias, db.config, async () => {
    const rascunho = await ehRascunho(id);
    await apagarCenario(id);
    if (!rascunho) await marcarMudanca();
  });
}

export async function converterCenarioEmReal(id: ID): Promise<void> {
  await db.transaction('rw', db.cenarios, db.lancamentos, db.recorrencias, db.config, async () => {
    const agora = agoraISO();
    await db.lancamentos.where('cenarioId').equals(id).modify((l) => {
      delete l.cenarioId;
      l.alteradoEm = agora;
    });
    await db.recorrencias.filter((r) => r.cenarioId === id).modify((r) => {
      delete r.cenarioId;
      r.alteradoEm = agora;
    });
    await db.cenarios.delete(id);
    await marcarMudanca();
  });
}

export async function salvarConfig(patch: Partial<Config>): Promise<void> {
  const alterado = await db.config.update('config', patch);
  if (!alterado) {
    // primeira escrita antes de qualquer carregarTudo(): garante que a config exista
    await db.config.put({ ...configPadrao(), ...patch });
  }
}

/** Grava o modo de uma tela. Não chama `marcarMudanca`: trocar de modo não é dado a salvar em backup. */
export async function salvarModo(tela: TelaModo, modo: ModoUso): Promise<void> {
  await db.transaction('rw', db.config, async () => {
    const atual = (await db.config.get('config')) ?? configPadrao();
    const novosModos = { ...modosEfetivos(atual), [tela]: modo };
    const alterado = await db.config.update('config', { modos: novosModos });
    if (!alterado) {
      // primeira escrita: garante que a config exista
      await db.config.put({ ...configPadrao(), modos: novosModos });
    }
  });
}

/** Grava o modo de uma tela numa box. Grava as cinco telas: a box deixa de herdar o global, então mudar o
 *  global depois não a altera. Não muda `alteradoEm` (o `mesclar` preferiria a box inteira por engano) e
 *  não chama `marcarMudanca`: trocar de modo não é dado a salvar em backup. */
export async function salvarModoBox(boxId: ID, tela: TelaModo, modo: ModoUso): Promise<void> {
  await db.transaction('rw', db.boxes, db.config, async () => {
    const box = await db.boxes.get(boxId);
    if (!box) throw new Error('Box não encontrada.');
    const config = (await db.config.get('config')) ?? configPadrao();
    await db.boxes.update(boxId, { modos: { ...modosDaBox(config, box), [tela]: modo } });
  });
}

export const NOME_SIMULACAO_RAPIDA = 'Simulação rápida';

/**
 * Junta as boxes de nome "casa" em uma só: a criada primeiro. Um Mesclar anterior à regra de
 * `mesclar` (ver `src/domain/casas.ts`) trazia a casa do backup como segunda box. Aponta para a
 * casa que fica tudo que apontava para as outras (categorias, lançamentos, recorrências, cartões,
 * bancos, escopo de cenários e a box padrão) e apaga as sobras. Nada é perdido: só o id muda.
 * Os registros que mudam ganham `alteradoEm` novo, para um backup antigo não desfazer a união.
 * Idempotente. Devolve `true` se mexeu em alguma coisa (e então marca "mudanças sem backup").
 */
export async function unificarCasasDuplicadas(): Promise<boolean> {
  return db.transaction(
    'rw',
    [db.boxes, db.categorias, db.lancamentos, db.recorrencias, db.cartoes, db.bancos, db.cenarios, db.config],
    async () => {
      const boxes = await db.boxes.toArray();
      const fica = casaQueFica(boxes);
      if (!fica) return false;
      const trocas = trocasDaCasa(boxes, fica.id);
      if (trocas.size === 0) return false;
      const agora = agoraISO();
      const daBox = (tabela: Table<{ boxId: ID; alteradoEm: string }, string>) =>
        tabela.filter((x) => trocas.has(x.boxId)).modify((x) => { x.boxId = trocas.get(x.boxId)!; x.alteradoEm = agora; });
      await daBox(db.categorias);
      await daBox(db.lancamentos);
      await daBox(db.recorrencias);
      await daBox(db.cartoes);
      await daBox(db.bancos);
      await db.cenarios
        .filter((c) => c.escopo != null && trocas.has(c.escopo))
        .modify((c) => { c.escopo = trocas.get(c.escopo!)!; c.alteradoEm = agora; });
      const padrao = (await db.config.get('config'))?.boxPadraoId;
      if (padrao != null && trocas.has(padrao)) await db.config.update('config', { boxPadraoId: trocas.get(padrao)! });
      await db.boxes.bulkDelete([...trocas.keys()]);
      await marcarMudanca();
      return true;
    },
  );
}

/** Apaga rascunhos de simulação rápida (`rascunho: true`, nunca pelo nome) e seus itens deixados por um fechamento abrupto.
 *  Não marca mudança: limpeza de rascunho não afeta dados a salvar em backup. */
export async function limparSimulacoesRapidas(): Promise<void> {
  await db.transaction('rw', db.cenarios, db.lancamentos, db.recorrencias, async () => {
    const rascunhos = await db.cenarios.filter((c) => c.rascunho === true).toArray();
    for (const c of rascunhos) await apagarCenario(c.id);
  });
}

/**
 * Grava `d` no lugar de tudo o que existe. `mudancasDesdeBackup` diz como fica o marcador de
 * "há mudanças não salvas em backup": desligado quando os dados passam a ser exatamente os de
 * um arquivo (modo substituir); ligado quando o resultado não está inteiro em arquivo nenhum
 * (modo mesclar — recuperá-lo exigiria os dois arquivos). Nunca vem de `d.config`: o arquivo
 * foi exportado com o marcador ainda ligado.
 */
export async function substituirTudo(
  d: Dados,
  { mudancasDesdeBackup = false }: { mudancasDesdeBackup?: boolean } = {},
): Promise<void> {
  const tabelas = [
    db.boxes, db.categorias, db.lancamentos, db.recorrencias, db.cenarios,
    db.cartoes, db.categoriasCartao, db.comprasCartao, db.recorrenciasCartao,
    db.conferenciasFatura, db.viagens, db.bancos, db.ajustesFechamento, db.notasFiscais, db.cnpjsCategoria, db.config,
  ];
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((t) => t.clear()));
    await db.boxes.bulkAdd(d.boxes);
    await db.categorias.bulkAdd(d.categorias);
    await db.lancamentos.bulkAdd(d.lancamentos);
    await db.recorrencias.bulkAdd(d.recorrencias);
    await db.cenarios.bulkAdd(d.cenarios);
    await db.cartoes.bulkAdd(d.cartoes);
    await db.categoriasCartao.bulkAdd(d.categoriasCartao);
    await db.comprasCartao.bulkAdd(d.comprasCartao);
    await db.recorrenciasCartao.bulkAdd(d.recorrenciasCartao);
    // o modo "substituir" do import não passa por `mesclar`: sem isto, um backup com duas
    // conferências do mesmo cartão e mês grava as duas e uma fica órfã (ver dedupConferencias)
    await db.conferenciasFatura.bulkAdd(dedupConferencias(d.conferenciasFatura));
    await db.viagens.bulkAdd(d.viagens);
    await db.bancos.bulkAdd(d.bancos);
    await db.ajustesFechamento.bulkAdd(dedupAjustesFechamento(d.ajustesFechamento));
    await db.notasFiscais.bulkAdd(d.notasFiscais);
    await db.cnpjsCategoria.bulkAdd(dedupCnpjsCategoria(d.cnpjsCategoria));
    await db.config.put({ ...d.config, mudancasDesdeBackup });
  });
}

// ---------- Viagem ----------

export interface NovaViagem { nome: string; dataInicio: ISODate; dataFim: ISODate; orcamentoCent?: number }

export async function salvarViagem(n: NovaViagem): Promise<Viagem> {
  const agora = agoraISO();
  const { orcamentoCent, ...resto } = n;
  const v: Viagem = {
    id: novoId(), criadoEm: agora, alteradoEm: agora, ...resto,
    ...(orcamentoCent ? { orcamentoCent } : {}),
  };
  await db.transaction('rw', db.viagens, db.config, async () => {
    await db.viagens.add(v);
    await marcarMudanca();
  });
  return v;
}

export async function atualizarViagem(
  id: ID,
  patch: Partial<Pick<Viagem, 'nome' | 'dataInicio' | 'dataFim' | 'orcamentoCent'>>,
): Promise<void> {
  await db.transaction('rw', db.viagens, db.config, async () => {
    const updateData = { ...patch, alteradoEm: agoraISO() };
    // Se orcamentoCent for 0 ou falsy, marca como undefined (Dexie remove a chave)
    if ('orcamentoCent' in patch && !patch.orcamentoCent) {
      updateData.orcamentoCent = undefined;
    }
    await db.viagens.update(id, updateData);
    await marcarMudanca();
  });
}

export async function excluirViagem(id: ID): Promise<void> {
  await db.transaction('rw', db.viagens, db.lancamentos, db.comprasCartao, db.config, async () => {
    await db.lancamentos.where('viagemId').equals(id).modify({ viagemId: undefined });
    await db.comprasCartao.where('viagemId').equals(id).modify({ viagemId: undefined });
    await db.viagens.delete(id);
    await marcarMudanca();
  });
}

/** Reserva do banco: `null`, ausente e `0` viram `null` (sem reserva). Valor negativo ou não
 *  inteiro é erro de quem chama: o formulário só produz centavos inteiros sem sinal. */
function normalizarReserva(v: number | null | undefined): number | null {
  if (v == null || v === 0) return null;
  if (!Number.isInteger(v) || v < 0) {
    throw new Error('A reserva precisa ser um valor inteiro em centavos, sem sinal negativo.');
  }
  return v;
}

export interface NovoBanco { boxId: ID; nome: string; ordem: number }

export async function salvarBanco(n: NovoBanco | Banco): Promise<Banco> {
  const agora = agoraISO();
  const b: Banco = 'id' in n
    ? {
      ...n,
      ...(n.reservaCent !== undefined ? { reservaCent: normalizarReserva(n.reservaCent) } : {}),
      alteradoEm: agora,
    }
    : {
      id: novoId(), saldoDeclaradoCent: null, dataSaldoDeclarado: null,
      criadoEm: agora, alteradoEm: agora, ...n,
    };
  await db.transaction('rw', db.bancos, db.config, async () => {
    await db.bancos.put(b);
    await marcarMudanca();
  });
  return b;
}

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

/** Marca o banco como padrão da box dele e desmarca os outros da mesma box, numa transação só.
 *  Sem nenhuma marca, o padrão é o primeiro por `ordem` (`bancoPadrao`, `domain/bancos.ts`). */
export async function definirBancoPadrao(id: ID): Promise<void> {
  await db.transaction('rw', db.bancos, db.config, async () => {
    const alvo = await db.bancos.get(id);
    if (!alvo) throw new Error('Banco não encontrado.');
    const agora = agoraISO();
    // `boxId` não é índice de `bancos`: `.filter()`, não `.where()`.
    const daBox = await db.bancos.filter((b) => b.boxId === alvo.boxId).toArray();
    for (const b of daBox) {
      const deveSerPadrao = b.id === id;
      if ((b.padrao === true) !== deveSerPadrao) {
        await db.bancos.update(b.id, { padrao: deveSerPadrao, alteradoEm: agora });
      }
    }
    await marcarMudanca();
  });
}

/** Excluir um banco desliga tudo que apontava para ele: cartões, lançamentos e recorrências
 *  perdem o `bancoId` e passam a "sem banco". Referência a banco inexistente é inconsistência
 *  silenciosa — o mesmo cuidado que `converterCenarioEmReal` toma com as recorrências. */
export async function excluirBanco(id: ID): Promise<void> {
  await db.transaction('rw', db.bancos, db.cartoes, db.lancamentos, db.recorrencias, db.config, async () => {
    const agora = agoraISO();
    // `bancoId` não é índice em nenhuma dessas tabelas: `.filter()` e não `.where()` — mesmo
    // idioma de `converterCenarioEmReal`.
    await db.cartoes.filter((c) => c.bancoId === id).modify((c) => {
      delete c.bancoId;
      c.alteradoEm = agora;
    });
    await db.lancamentos.filter((l) => l.bancoId === id).modify((l) => {
      delete l.bancoId;
      l.alteradoEm = agora;
    });
    await db.recorrencias.filter((r) => r.bancoId === id).modify((r) => {
      delete r.bancoId;
      r.alteradoEm = agora;
    });
    await db.bancos.delete(id);
    await marcarMudanca();
  });
}

// ---------- Cartão de crédito ----------

export interface NovoCartao {
  boxId: ID; nome: string; diaFechamento: number; diaVencimento: number; bancoId?: ID;
}

export async function salvarCartao(n: NovoCartao | Cartao, horizonte: ISODate): Promise<Cartao> {
  const agora = agoraISO();
  let cartao!: Cartao;
  await db.transaction('rw', [db.cartoes, db.categorias, db.config], async () => {
    if ('id' in n) {
      const atual = await db.cartoes.get(n.id);
      const categoriaFaturaId = atual?.categoriaFaturaId ?? n.categoriaFaturaId;
      cartao = { ...n, categoriaFaturaId, alteradoEm: agora };
      await db.categorias.update(categoriaFaturaId, { nome: cartao.nome, alteradoEm: agora });
    } else {
      cartao = {
        id: novoId(), boxId: n.boxId, nome: n.nome, diaFechamento: n.diaFechamento, diaVencimento: n.diaVencimento,
        bancoId: n.bancoId, ativo: true, criadoEm: agora, alteradoEm: agora, categoriaFaturaId: novoId(),
      };
      await db.categorias.add({
        id: cartao.categoriaFaturaId, boxId: cartao.boxId, nome: cartao.nome, tipo: 'gasto',
        ordem: 0, arquivada: false, criadoEm: agora, alteradoEm: agora,
      });
    }
    await db.cartoes.put(cartao);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
  return cartao;
}

export interface NovaCategoriaCartao { cartaoId: ID; nome: string; ordem: number }

export async function salvarCategoriaCartao(n: NovaCategoriaCartao): Promise<CategoriaCartao> {
  const agora = agoraISO();
  const c: CategoriaCartao = { id: novoId(), arquivada: false, criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.categoriasCartao, db.config, async () => {
    await db.categoriasCartao.add(c);
    await marcarMudanca();
  });
  return c;
}

export async function atualizarCategoriaCartao(
  id: ID,
  patch: Partial<Pick<CategoriaCartao, 'nome' | 'ordem' | 'arquivada'>>,
): Promise<void> {
  await db.transaction('rw', db.categoriasCartao, db.config, async () => {
    await db.categoriasCartao.update(id, { ...patch, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
}

/**
 * As quatro funções "acha ou cria" abaixo buscam e gravam **dentro da mesma transação** `rw`.
 * O IndexedDB enfileira transações `rw` que se sobrepõem nas mesmas tabelas: a segunda chamada
 * só lê depois que a primeira gravou, e acha a categoria em vez de criar outra. Buscar fora da
 * transação deixava duas chamadas simultâneas criarem uma categoria cada.
 */
export async function categoriaAssinaturasDe(cartaoId: ID): Promise<ID> {
  return categoriaReservadaDoCartao(cartaoId, 'categoriaAssinaturasId', 'Assinaturas');
}

export async function categoriaParcelamentoDe(cartaoId: ID): Promise<ID> {
  return categoriaReservadaDoCartao(cartaoId, 'categoriaParcelamentoId', 'Parcelamento');
}

async function categoriaReservadaDoCartao(
  cartaoId: ID,
  campo: 'categoriaAssinaturasId' | 'categoriaParcelamentoId',
  nome: string,
): Promise<ID> {
  return db.transaction('rw', db.cartoes, db.categoriasCartao, db.config, async () => {
    const cartao = await db.cartoes.get(cartaoId);
    if (!cartao) throw new Error(`cartão ${cartaoId} não encontrado`);
    const atual = cartao[campo];
    if (atual) return atual;
    const agora = agoraISO();
    const categoriaId = novoId();
    await db.categoriasCartao.add({
      id: categoriaId, cartaoId, nome, ordem: 0,
      arquivada: false, criadoEm: agora, alteradoEm: agora,
    });
    await db.cartoes.update(cartaoId, { [campo]: categoriaId, alteradoEm: agora });
    await marcarMudanca();
    return categoriaId;
  });
}

export function nomeCategoriaAClassificar(tipo: TipoCategoria): string {
  return tipo === 'ganho' ? 'A classificar (entrada)' : 'A classificar';
}

/**
 * Categoria comum e visível da box, achada pelo nome ou criada sob demanda — mesmo padrão de
 * `categoriaAssinaturasDe`, mas sem campo novo no schema: a busca é pelo nome. Não é reservada
 * nem oculta; o usuário reclassifica quando quiser.
 *
 * O nome depende do `tipo`, porque no Flow é o tipo da categoria que decide se o valor soma ou
 * subtrai no saldo (`projection.ts`) — não dá para usar a mesma categoria para entrada e saída.
 */
export async function categoriaAClassificarDe(boxId: ID, tipo: TipoCategoria): Promise<ID> {
  const nome = nomeCategoriaAClassificar(tipo);
  return db.transaction('rw', db.categorias, db.config, async () => {
    const daBox = await db.categorias.where('boxId').equals(boxId).toArray();
    const existente = daBox.find((c) => c.tipo === tipo && !c.arquivada && c.nome === nome);
    if (existente) return existente.id;

    const irmas = daBox.filter((c) => c.tipo === tipo && !c.arquivada);
    // Aninhada: `salvarCategoria` usa as mesmas tabelas, então o Dexie reaproveita esta
    // transação em vez de abrir outra.
    const categoria = await salvarCategoria({ boxId, nome, tipo, ordem: proximaOrdem(irmas) });
    return categoria.id;
  });
}

/** O mesmo que `categoriaAClassificarDe`, para `CategoriaCartao`. */
export async function categoriaCartaoAClassificarDe(cartaoId: ID): Promise<ID> {
  const nome = 'A classificar';
  return db.transaction('rw', db.categoriasCartao, db.config, async () => {
    const doCartao = await db.categoriasCartao.where('cartaoId').equals(cartaoId).toArray();
    const existente = doCartao.find((c) => !c.arquivada && c.nome === nome);
    if (existente) return existente.id;

    const irmas = doCartao.filter((c) => !c.arquivada);
    const categoria = await salvarCategoriaCartao({ cartaoId, nome, ordem: proximaOrdem(irmas) });
    return categoria.id;
  });
}

export interface PagamentoFatura {
  lancamentoId: ID;      // o lançamento da fatura no Flow (origem 'cartao')
  cartaoId: ID;
  faturaMes: string;     // 'AAAA-MM' do vencimento
  valorPagoCent: number;
  dataPagamento: ISODate; // quando o dinheiro saiu — pode ser antes do vencimento
  parcelamento?: PlanoParcelamento;
  horizonte: ISODate;
}

/**
 * Registra que a fatura foi paga por um valor diferente do total e, se for o caso, que o
 * restante foi parcelado no banco.
 *
 * O parcelamento vira uma `CompraCartao` comum numa CategoriaCartao reservada, e não uma
 * entidade nova: um parcelamento *é* um valor fatiado nas faturas seguintes, que é
 * exatamente o que `calcularFaturas` já sabe fazer. Daí em diante tudo vem de graça — o
 * resumo por categoria, a lista da TelaCartao, a sincronização com os lançamentos do Flow e
 * a edição/exclusão pelo FormCompra.
 *
 * A data da compra é a **data de fechamento da fatura sendo paga**: pela regra de
 * `mesFechamentoDaCompra`, compra no dia exato do fechamento cai na fatura seguinte — que é
 * onde a parcela 1 deve estar. Nenhuma aritmética de data nova, e vale nas duas
 * configurações de ciclo (vencimento antes ou depois do fechamento).
 *
 * O lançamento pode já estar `efetivo` (parcelamento registrado dias depois): este é o único
 * caminho do app que reescreve um `efetivo`, e é sob ação explícita do usuário.
 *
 * `dataPagamento` reescreve a data do lançamento. A fatura nasce projetada no vencimento,
 * mas quem paga adiantado tira o dinheiro da conta antes — e a projeção só fica honesta se
 * enxergar a saída no dia certo.
 */
export async function registrarPagamentoFatura(p: PagamentoFatura): Promise<void> {
  const cartao = await db.cartoes.get(p.cartaoId);
  if (!cartao) throw new Error(`cartão ${p.cartaoId} não encontrado`);
  const ajustes = ajustesDoCartao(
    await db.ajustesFechamento.where('cartaoId').equals(p.cartaoId).toArray(),
    p.cartaoId,
  );

  const parcelamento = p.parcelamento;
  // Criar a categoria reservada fora da transação do lançamento: `categoriaParcelamentoDe`
  // abre a sua própria, e transação aninhada em Dexie com outro conjunto de tabelas falha.
  const categoriaCartaoId = parcelamento ? await categoriaParcelamentoDe(p.cartaoId) : null;

  const agora = agoraISO();
  await db.transaction('rw', db.lancamentos, db.comprasCartao, db.config, async () => {
    // A data do lançamento passa a ser a do pagamento, não a do vencimento: pagar adiantado
    // tira o dinheiro da conta antes, e é isso que a projeção precisa enxergar. `faturaMes`
    // não muda — a identidade da fatura continua sendo o mês do vencimento.
    await db.lancamentos.update(p.lancamentoId, {
      status: 'efetivo', valor: p.valorPagoCent, data: p.dataPagamento, alteradoEm: agora,
    });
    if (parcelamento && categoriaCartaoId) {
      const [ano, mes] = p.faturaMes.split('-');
      await db.comprasCartao.add({
        id: novoId(), cartaoId: p.cartaoId, categoriaCartaoId,
        data: datasFaturaDoMes(cartao, p.faturaMes, ajustes).dataFechamento,
        valorTotal: parcelamento.parcelas * parcelamento.valorParcelaCent,
        parcelas: parcelamento.parcelas,
        // Uma parcela só não é parcelamento: é o que sobrou, jogado inteiro no mês seguinte.
        descricao: `${parcelamento.parcelas === 1 ? 'Restante' : 'Parcelamento'} da fatura de ${mes}/${ano}`,
        criadoEm: agora, alteradoEm: agora,
      });
    }
    await marcarMudanca();
  });
  await sincronizarCartoes(p.horizonte);
}

export interface NovaCompraCartao {
  cartaoId: ID; categoriaCartaoId: ID; data: ISODate; valorTotal: number;
  parcelas: number; descricao?: string; viagemId?: ID;
}

export async function salvarCompraCartao(n: NovaCompraCartao, horizonte: ISODate): Promise<CompraCartao> {
  const agora = agoraISO();
  const c: CompraCartao = { id: novoId(), criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.comprasCartao, db.config, async () => {
    await db.comprasCartao.add(c);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
  return c;
}

/**
 * Grava várias compras numa transação só e sincroniza os cartões UMA vez, no fim.
 *
 * `salvarCompraCartao` chama `sincronizarCartoes` a cada compra, e cada chamada recalcula
 * todas as faturas de todos os cartões. Numa conferência de fatura são dezenas de compras —
 * dezenas de recálculos completos, com o app travado. Este caminho existe só para isso.
 *
 * A transação é única de propósito: gravar metade faria a próxima conferência mentir sobre o
 * que já entrou.
 */
export async function salvarComprasCartaoEmLote(
  compras: NovaCompraCartao[], horizonte: ISODate,
): Promise<void> {
  if (compras.length === 0) return;
  const agora = agoraISO();
  await db.transaction('rw', db.comprasCartao, db.config, async () => {
    await db.comprasCartao.bulkAdd(compras.map((n): CompraCartao => ({
      id: novoId(), criadoEm: agora, alteradoEm: agora, ...n,
    })));
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function atualizarCompraCartao(
  id: ID,
  patch: Partial<Pick<CompraCartao, 'data' | 'valorTotal' | 'parcelas' | 'descricao' | 'categoriaCartaoId' | 'viagemId'>>,
  horizonte: ISODate,
): Promise<void> {
  await db.transaction('rw', db.comprasCartao, db.config, async () => {
    await db.comprasCartao.update(id, { ...patch, alteradoEm: agoraISO() });
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function excluirCompraCartao(id: ID, horizonte: ISODate): Promise<void> {
  await db.transaction('rw', db.comprasCartao, db.notasFiscais, db.config, async () => {
    await db.comprasCartao.delete(id);
    const notas = await db.notasFiscais.where('compraCartaoId').equals(id).primaryKeys();
    await db.notasFiscais.bulkDelete(notas);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

// ---------- Nota fiscal da compra ----------

export interface NovaNotaFiscal {
  compraCartaoId: ID;
  emitente?: string;
  emissao?: ISODate;
  totalNotaCent?: number;
  itens: ItemNota[];
}

/** Anexa a nota à compra, substituindo a anterior. Uma nota por compra: o índice do Dexie é
 *  não-único de propósito (ver database.ts), então a unicidade é aplicada aqui, dentro da
 *  mesma transação que grava a nova. Não mexe em projeção — nota não vira lançamento. */
export async function salvarNotaFiscal(n: NovaNotaFiscal): Promise<NotaFiscalSalva> {
  const agora = agoraISO();
  const nota: NotaFiscalSalva = { id: novoId(), criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.notasFiscais, db.config, async () => {
    const antigas = await db.notasFiscais.where('compraCartaoId').equals(n.compraCartaoId).primaryKeys();
    await db.notasFiscais.bulkDelete(antigas);
    await db.notasFiscais.add(nota);
    await marcarMudanca();
  });
  return nota;
}

/** Aprende (ou troca) a categoria do cartão de uma raiz de CNPJ. Uma raiz por registro: a
 *  unicidade é aplicada aqui, na mesma transação, porque o índice do Dexie é não-único. */
export async function salvarCnpjCategoria(
  raiz: string, categoria: Pick<CategoriaCartao, 'id' | 'nome'>,
): Promise<void> {
  const agora = agoraISO();
  await db.transaction('rw', db.cnpjsCategoria, db.config, async () => {
    const antigos = await db.cnpjsCategoria.where('raiz').equals(raiz).toArray();
    if (antigos.length === 1 && antigos[0].categoriaCartaoId === categoria.id
      && antigos[0].categoriaNome === categoria.nome) return;
    const criadoEm = antigos.map((a) => a.criadoEm).sort()[0] ?? agora;
    await db.cnpjsCategoria.bulkDelete(antigos.map((a) => a.id));
    await db.cnpjsCategoria.add({
      id: novoId(), criadoEm, alteradoEm: agora, raiz,
      categoriaCartaoId: categoria.id, categoriaNome: categoria.nome,
    });
    await marcarMudanca();
  });
}

export async function excluirCnpjCategoria(id: ID): Promise<void> {
  await db.transaction('rw', db.cnpjsCategoria, db.config, async () => {
    await db.cnpjsCategoria.delete(id);
    await marcarMudanca();
  });
}

export async function excluirNotaFiscalDaCompra(compraCartaoId: ID): Promise<void> {
  await db.transaction('rw', db.notasFiscais, db.config, async () => {
    const ids = await db.notasFiscais.where('compraCartaoId').equals(compraCartaoId).primaryKeys();
    if (ids.length === 0) return;
    await db.notasFiscais.bulkDelete(ids);
    await marcarMudanca();
  });
}

export interface NovaAssinatura {
  cartaoId: ID; categoriaCartaoId: ID; valor: number; dataInicio: ISODate;
  diaDoMes: number; parcelas: number | null; descricao?: string;
}

export async function salvarAssinatura(
  n: NovaAssinatura | RecorrenciaCartao,
  horizonte: ISODate,
): Promise<RecorrenciaCartao> {
  const agora = agoraISO();
  const ass: RecorrenciaCartao = 'id' in n
    ? { ...n, alteradoEm: agora }
    : { id: novoId(), ativa: true, criadoEm: agora, alteradoEm: agora, ...n };
  await db.transaction('rw', db.recorrenciasCartao, db.config, async () => {
    await db.recorrenciasCartao.put(ass);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte, { permitirCicloAtualPara: ass.id });
  return ass;
}

export async function excluirAssinatura(id: ID, horizonte: ISODate): Promise<void> {
  const hoje = hojeISO();
  await db.transaction('rw', db.recorrenciasCartao, db.comprasCartao, db.notasFiscais, db.config, async () => {
    const futuras = await db.comprasCartao.where('recorrenciaCartaoId').equals(id)
      .filter((c) => c.data > hoje).primaryKeys();
    await db.comprasCartao.bulkDelete(futuras);
    // Cascata: remover notas das compras deletadas
    await db.notasFiscais.where('compraCartaoId').anyOf(futuras).delete();
    await db.recorrenciasCartao.delete(id);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function salvarConferenciaFatura(
  cartaoId: ID, mes: string, valorAppCent: number, usarValorApp: boolean, horizonte: ISODate,
): Promise<void> {
  await db.transaction('rw', db.conferenciasFatura, db.config, async () => {
    const agora = agoraISO();
    const ex = await db.conferenciasFatura.where('[cartaoId+mes]').equals([cartaoId, mes]).first();
    if (ex) await db.conferenciasFatura.update(ex.id, { valorAppCent, usarValorApp, alteradoEm: agora });
    else {
      await db.conferenciasFatura.add({
        id: novoId(), cartaoId, mes, valorAppCent, usarValorApp, criadoEm: agora, alteradoEm: agora,
      });
    }
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function removerConferenciaFatura(cartaoId: ID, mes: string, horizonte: ISODate): Promise<void> {
  await db.transaction('rw', db.conferenciasFatura, db.config, async () => {
    const ex = await db.conferenciasFatura.where('[cartaoId+mes]').equals([cartaoId, mes]).first();
    if (ex) await db.conferenciasFatura.delete(ex.id);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function salvarAjusteFechamento(
  cartaoId: ID, mes: string, diaFechamento: number, horizonte: ISODate,
): Promise<void> {
  await db.transaction('rw', db.ajustesFechamento, db.config, async () => {
    const agora = agoraISO();
    const ex = await db.ajustesFechamento.where('[cartaoId+mes]').equals([cartaoId, mes]).first();
    if (ex) await db.ajustesFechamento.update(ex.id, { diaFechamento, alteradoEm: agora });
    else {
      await db.ajustesFechamento.add({
        id: novoId(), cartaoId, mes, diaFechamento, criadoEm: agora, alteradoEm: agora,
      });
    }
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

export async function removerAjusteFechamento(cartaoId: ID, mes: string, horizonte: ISODate): Promise<void> {
  await db.transaction('rw', db.ajustesFechamento, db.config, async () => {
    const ex = await db.ajustesFechamento.where('[cartaoId+mes]').equals([cartaoId, mes]).first();
    if (ex) await db.ajustesFechamento.delete(ex.id);
    await marcarMudanca();
  });
  await sincronizarCartoes(horizonte);
}

/** Materializa CompraCartao futuras da assinatura (reusa o diff de recorrências:
 *  compra passada é história ≈ efetivo; futura acompanha a regra ≈ previsto).
 *  `permitirCicloAtual` força a criação do ciclo mais recente (<= hoje) quando ele ainda não
 *  existe — só usado ao salvar esta assinatura especificamente (ver `salvarAssinatura`), nunca
 *  em sincronizações automáticas: editar uma assinatura cujo dia do mês já passou não deve
 *  deixar a fatura atual sem o valor, mas isso não pode virar backfill de ciclos antigos que o
 *  usuário tenha apagado de propósito. */
async function materializarAssinatura(
  ass: RecorrenciaCartao, hoje: ISODate, ate: ISODate, opts?: { permitirCicloAtual?: boolean },
): Promise<void> {
  const existentes = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
  const diff = materializar(ass, existentes.map((c) => ({
    id: c.id, data: c.data, status: (c.data <= hoje ? 'efetivo' : 'previsto') as StatusLancamento,
  })), hoje, ate);
  if (opts?.permitirCicloAtual && ass.ativa) {
    const cicloAtual = ocorrencias(ass, hoje).at(-1);
    if (cicloAtual && !existentes.some((c) => c.data === cicloAtual) && !diff.criarDatas.includes(cicloAtual)) {
      diff.criarDatas = [...diff.criarDatas, cicloAtual].sort();
    }
  }
  const agora = agoraISO();
  if (diff.excluirIds.length > 0) {
    await db.comprasCartao.bulkDelete(diff.excluirIds);
    // Cascata: remover notas das compras deletadas
    await db.notasFiscais.where('compraCartaoId').anyOf(diff.excluirIds).delete();
  }
  await db.comprasCartao.bulkAdd(diff.criarDatas.map((data): CompraCartao => ({
    id: novoId(), cartaoId: ass.cartaoId, categoriaCartaoId: ass.categoriaCartaoId,
    data, valorTotal: ass.valor, parcelas: 1,
    ...(ass.descricao ? { descricao: ass.descricao } : {}),
    recorrenciaCartaoId: ass.id, criadoEm: agora, alteradoEm: agora,
  })));
  await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id)
    .filter((c) => c.data > hoje)
    .modify((c) => {
      c.valorTotal = ass.valor;
      c.categoriaCartaoId = ass.categoriaCartaoId;
      // Descrição apagada na assinatura sai também das compras futuras — senão a fatura
      // seguia mostrando o nome antigo. As passadas ficam como estão, igual ao valor.
      if (ass.descricao) c.descricao = ass.descricao;
      else delete c.descricao;
      c.alteradoEm = agora;
    });
}

/** Materializa assinaturas e sincroniza os lançamentos de fatura de todos os cartões.
 *  `permitirCicloAtualPara` (opcional) libera o ciclo atual em atraso só para essa assinatura —
 *  ver `materializarAssinatura`. */
export async function sincronizarCartoes(
  horizonte: ISODate, opts?: { permitirCicloAtualPara?: ID },
): Promise<void> {
  const hoje = hojeISO();
  await db.transaction('rw', [
    db.cartoes, db.comprasCartao, db.recorrenciasCartao, db.conferenciasFatura, db.ajustesFechamento,
    db.lancamentos, db.notasFiscais, db.bancos,
  ], async () => {
    for (const ass of await db.recorrenciasCartao.toArray()) {
      await materializarAssinatura(ass, hoje, horizonte, {
        permitirCicloAtual: ass.id === opts?.permitirCicloAtualPara,
      });
    }
    const bancos = await db.bancos.toArray();
    for (const cartao of await db.cartoes.toArray()) {
      const [compras, conferencias, ajustes, existentes] = await Promise.all([
        db.comprasCartao.where('cartaoId').equals(cartao.id).toArray(),
        db.conferenciasFatura.where('cartaoId').equals(cartao.id).toArray(),
        db.ajustesFechamento.where('cartaoId').equals(cartao.id).toArray(),
        db.lancamentos.where('cartaoId').equals(cartao.id).toArray(),
      ]);
      const faturas = calcularFaturas(cartao, compras, horizonte, ajustesDoCartao(ajustes, cartao.id));
      const diff = diffSincronizacao(cartao, faturas, conferencias, existentes, hoje);
      const agora = agoraISO();
      await db.lancamentos.bulkDelete(diff.excluirIds);
      for (const a of diff.atualizar) {
        await db.lancamentos.update(a.id, { valor: a.valor, data: a.data, alteradoEm: agora });
      }
      // A fatura sai do banco do cartão (ou do padrão da box). Só previstos e novos mudam:
      // fatura paga é história e não anda quando o cartão troca de banco.
      const bancoDaFatura = bancoIdDoCartao(cartao, bancos);
      await db.lancamentos.bulkAdd(diff.criar.map((n): Lancamento => ({
        id: novoId(), boxId: cartao.boxId, categoriaId: cartao.categoriaFaturaId,
        data: n.data, valor: n.valor, status: 'previsto', origem: 'cartao',
        cartaoId: cartao.id, faturaMes: n.faturaMes,
        ...(bancoDaFatura ? { bancoId: bancoDaFatura } : {}),
        criadoEm: agora, alteradoEm: agora,
      })));
      await db.lancamentos.where('cartaoId').equals(cartao.id)
        .filter((l) => l.origem === 'cartao' && l.status === 'previsto' && l.bancoId !== bancoDaFatura)
        .modify((l) => {
          if (bancoDaFatura) l.bancoId = bancoDaFatura;
          else delete l.bancoId;
          l.alteradoEm = agora;
        });
    }
  });
}

// ---------- Transferência entre bancos ----------

async function categoriaTransferenciaSaidaDe(boxId: ID): Promise<ID> {
  const box = (await db.boxes.get(boxId))!;
  if (box.categoriaTransferenciaSaidaId) return box.categoriaTransferenciaSaidaId;
  const agora = agoraISO();
  const categoriaId = novoId();
  await db.categorias.add({
    id: categoriaId, boxId, nome: 'Transferência', tipo: 'gasto', ordem: 0,
    arquivada: false, criadoEm: agora, alteradoEm: agora,
  });
  await db.boxes.update(boxId, { categoriaTransferenciaSaidaId: categoriaId, alteradoEm: agora });
  return categoriaId;
}

async function categoriaTransferenciaEntradaDe(boxId: ID): Promise<ID> {
  const box = (await db.boxes.get(boxId))!;
  if (box.categoriaTransferenciaEntradaId) return box.categoriaTransferenciaEntradaId;
  const agora = agoraISO();
  const categoriaId = novoId();
  await db.categorias.add({
    id: categoriaId, boxId, nome: 'Transferência', tipo: 'ganho', ordem: 0,
    arquivada: false, criadoEm: agora, alteradoEm: agora,
  });
  await db.boxes.update(boxId, { categoriaTransferenciaEntradaId: categoriaId, alteradoEm: agora });
  return categoriaId;
}

/** Move dinheiro de um banco para outro DA MESMA BOX, gravando dois lançamentos ligados
 *  (`transferenciaId` compartilhado) numa categoria oculta "Transferência" — um de saída
 *  (gasto) na origem, um de entrada (ganho) no destino. Não escreve no saldo informado dos
 *  bancos: o saldo calculado (`saldoCalculadoBanco`, `domain/bancos.ts`) já conta as duas
 *  pernas, que têm data posterior à do saldo informado. Ver `docs/superpowers/specs/2026-09-16-
 *  transferencia-entre-bancos-design.md` e `2026-09-30-banco-no-lancamento-design.md`. */
export async function transferirEntreBancos(
  bancoOrigemId: ID, bancoDestinoId: ID, valorCent: number, data: ISODate,
): Promise<void> {
  if (bancoOrigemId === bancoDestinoId) throw new Error('Escolha dois bancos diferentes.');
  if (valorCent <= 0) throw new Error('O valor da transferência precisa ser maior que zero.');
  const origem = await db.bancos.get(bancoOrigemId);
  const destino = await db.bancos.get(bancoDestinoId);
  if (!origem || !destino) throw new Error('Banco não encontrado.');
  if (origem.boxId !== destino.boxId) throw new Error('Transferência só entre bancos da mesma box.');

  await db.transaction('rw', db.categorias, db.boxes, db.lancamentos, db.config, async () => {
    const categoriaSaidaId = await categoriaTransferenciaSaidaDe(origem.boxId);
    const categoriaEntradaId = await categoriaTransferenciaEntradaDe(origem.boxId);
    const agora = agoraISO();
    const transferenciaId = novoId();
    const nota = `${origem.nome} → ${destino.nome}`;
    const lancamentos: Lancamento[] = [
      {
        id: novoId(), boxId: origem.boxId, categoriaId: categoriaSaidaId, data, valor: valorCent,
        nota, status: 'efetivo', origem: 'transferencia', bancoId: origem.id, transferenciaId,
        criadoEm: agora, alteradoEm: agora,
      },
      {
        id: novoId(), boxId: destino.boxId, categoriaId: categoriaEntradaId, data, valor: valorCent,
        nota, status: 'efetivo', origem: 'transferencia', bancoId: destino.id, transferenciaId,
        criadoEm: agora, alteradoEm: agora,
      },
    ];
    await db.lancamentos.bulkAdd(lancamentos);
    await marcarMudanca();
  });
}

/** Ponta de uma transferência entre boxes: a box e, quando ela tem bancos, o banco. */
export interface PontaTransferencia { boxId: ID; bancoId?: ID }

/** Move dinheiro de uma box para outra, no mesmo formato da transferência entre bancos: duas
 *  pernas ligadas por `transferenciaId`, saída (gasto) na origem e entrada (ganho) no destino,
 *  nas categorias ocultas de cada box. O saldo somado da casa não muda. Cada ponta exige banco
 *  quando a box tem bancos, e não aceita banco quando não tem. Boxes sem saldo próprio (a
 *  `casa`) ficam fora. A nota traz "box · banco → box · banco" nas duas pernas. */
export async function transferirEntreBoxes(
  origem: PontaTransferencia, destino: PontaTransferencia, valorCent: number, data: ISODate,
): Promise<void> {
  if (origem.boxId === destino.boxId) throw new Error('Escolha duas boxes diferentes.');
  if (valorCent <= 0) throw new Error('O valor da transferência precisa ser maior que zero.');
  await db.transaction('rw', db.bancos, db.categorias, db.boxes, db.lancamentos, db.config, async () => {
    const nomes: string[] = [];
    for (const ponta of [origem, destino]) {
      const box = await db.boxes.get(ponta.boxId);
      if (!box) throw new Error('Box não encontrada.');
      if (box.saldoInicial == null) throw new Error('Transferência só entre boxes com saldo próprio.');
      const bancosDaBox = await db.bancos.where('boxId').equals(box.id).toArray();
      if (bancosDaBox.length > 0 && !ponta.bancoId) throw new Error('Escolha o banco.');
      if (bancosDaBox.length === 0 && ponta.bancoId) throw new Error('Esta box não tem bancos.');
      const banco = ponta.bancoId ? bancosDaBox.find((b) => b.id === ponta.bancoId) : undefined;
      if (ponta.bancoId && !banco) throw new Error('Banco não encontrado.');
      nomes.push(banco ? `${box.nome} · ${banco.nome}` : box.nome);
    }
    const categoriaSaidaId = await categoriaTransferenciaSaidaDe(origem.boxId);
    const categoriaEntradaId = await categoriaTransferenciaEntradaDe(destino.boxId);
    const agora = agoraISO();
    const transferenciaId = novoId();
    const nota = `${nomes[0]} → ${nomes[1]}`;
    const base = { data, valor: valorCent, nota, status: 'efetivo' as const, origem: 'transferencia' as const, transferenciaId, criadoEm: agora, alteradoEm: agora };
    await db.lancamentos.bulkAdd([
      { ...base, id: novoId(), boxId: origem.boxId, categoriaId: categoriaSaidaId, bancoId: origem.bancoId },
      { ...base, id: novoId(), boxId: destino.boxId, categoriaId: categoriaEntradaId, bancoId: destino.bancoId },
    ]);
    await marcarMudanca();
  });
}

/** Apaga as duas pernas de uma transferência. O saldo calculado dos dois bancos volta ao que
 *  era. Uma transferência feita ANTES do banco no lançamento (v0.29 a v0.50) já tinha
 *  ajustado o `saldoDeclaradoCent` dos bancos; esse ajuste antigo não é desfeito — corrigir é
 *  manual, em Ajustes → Bancos. `transferenciaId` não é índice: `.filter()`, não `.where()`. */
export async function excluirTransferencia(transferenciaId: ID): Promise<void> {
  await db.transaction('rw', db.lancamentos, db.config, async () => {
    await db.lancamentos.filter((l) => l.transferenciaId === transferenciaId).delete();
    await marcarMudanca();
  });
}
