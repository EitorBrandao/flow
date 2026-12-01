import 'fake-indexeddb/auto';
import { limparDb } from '../test-setup';
import { db } from './database';
import * as repo from './repo';
import type { Box, Categoria, Dados } from '../domain/types';
import { agoraISO, novoId } from '../domain/types';

beforeEach(async () => {
  await limparDb();
});

async function boxECategoria(): Promise<{ box: Box; ganho: Categoria; gasto: Categoria }> {
  const agora = agoraISO();
  const box: Box = {
    id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01',
    criadoEm: agora, alteradoEm: agora,
  };
  await repo.salvarBox(box);
  const ganho = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  const gasto = await repo.salvarCategoria({ boxId: box.id, nome: 'cartão', tipo: 'gasto', ordem: 0 });
  return { box, ganho, gasto };
}

async function montarCartao() {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cartao = await repo.salvarCartao({
    boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5,
  }, '2027-12-31');
  const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
  return { box, cartao, catCartao };
}

it('carregarTudo cria config default com horizonte no fim do ano seguinte', async () => {
  const dados = await repo.carregarTudo();
  expect(dados.config.horizonteProjecao).toBe(`${new Date().getFullYear() + 1}-12-31`);
  expect(dados.config.mudancasDesdeBackup).toBe(false);
});

it('salvarLancamento persiste e marca mudança desde backup', async () => {
  const { box, gasto } = await boxECategoria();
  await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-02', valor: 5000, status: 'efetivo' });
  const dados = await repo.carregarTudo();
  expect(dados.lancamentos).toHaveLength(1);
  expect(dados.lancamentos[0].origem).toBe('manual');
  expect(dados.config.mudancasDesdeBackup).toBe(true);
});

it('carregarTudo ordena lançamentos por criadoEm, mais recente primeiro', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const { box, gasto } = await boxECategoria();
    vi.setSystemTime(new Date('2026-07-01T10:00:00'));
    const primeiro = await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-01', valor: 1000, status: 'efetivo' });
    vi.setSystemTime(new Date('2026-07-01T10:00:05'));
    const segundo = await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-01', valor: 2000, status: 'efetivo' });
    vi.setSystemTime(new Date('2026-07-01T10:00:10'));
    const terceiro = await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-01', valor: 3000, status: 'efetivo' });

    const dados = await repo.carregarTudo();
    expect(dados.lancamentos.map((l) => l.id)).toEqual([terceiro.id, segundo.id, primeiro.id]);
  } finally {
    vi.useRealTimers();
  }
});

it('salvarRecorrencia materializa previstos até o horizonte', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 12300, dataInicio: '2026-08-03', diaDoMes: 3, parcelas: 8 },
      '2027-12-31',
    );
    const dados = await repo.carregarTudo();
    expect(dados.lancamentos).toHaveLength(8);
    expect(dados.lancamentos.every((l) => l.status === 'previsto' && l.origem === 'recorrencia')).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('editar recorrência atualiza valor dos previstos e preserva efetivos', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const rec = await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 10000, dataInicio: '2026-08-05', diaDoMes: 5, parcelas: 3 },
      '2026-12-31',
    );
    const primeiro = (await repo.carregarTudo()).lancamentos.find((l) => l.data === '2026-08-05')!;
    await repo.confirmarPendente(primeiro.id, 9990);
    await repo.salvarRecorrencia({ ...rec, valor: 11000 }, '2026-12-31');
    const dados = await repo.carregarTudo();
    const confirmado = dados.lancamentos.find((l) => l.id === primeiro.id)!;
    expect(confirmado.status).toBe('efetivo');
    expect(confirmado.valor).toBe(9990); // efetivo intocado
    const previstos = dados.lancamentos.filter((l) => l.status === 'previsto');
    expect(previstos).toHaveLength(2);
    expect(previstos.every((l) => l.valor === 11000)).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('editar a nota de uma recorrência atualiza os previstos, não os efetivos', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const rec = await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 10000, dataInicio: '2026-08-05', diaDoMes: 5, parcelas: 3, nota: 'antiga' },
      '2026-12-31',
    );
    const primeiro = (await repo.carregarTudo()).lancamentos.find((l) => l.data === '2026-08-05')!;
    await repo.confirmarPendente(primeiro.id);

    await repo.salvarRecorrencia({ ...rec, nota: 'nova' }, '2026-12-31');
    const dados = await repo.carregarTudo();
    const confirmado = dados.lancamentos.find((l) => l.id === primeiro.id)!;
    expect(confirmado.nota).toBe('antiga'); // efetivo intocado
    const previstos = dados.lancamentos.filter((l) => l.status === 'previsto');
    expect(previstos.every((l) => l.nota === 'nova')).toBe(true);

    await repo.salvarRecorrencia({ ...rec, nota: undefined }, '2026-12-31');
    const semNota = await repo.carregarTudo();
    expect(semNota.lancamentos.filter((l) => l.status === 'previsto').every((l) => l.nota === undefined)).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('excluirRecorrencia remove previstos e mantém efetivos', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const rec = await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 10000, dataInicio: '2026-08-05', diaDoMes: 5, parcelas: 3 },
      '2026-12-31',
    );
    const primeiro = (await repo.carregarTudo()).lancamentos.find((l) => l.data === '2026-08-05')!;
    await repo.confirmarPendente(primeiro.id);
    await repo.excluirRecorrencia(rec.id);
    const dados = await repo.carregarTudo();
    expect(dados.recorrencias).toHaveLength(0);
    expect(dados.lancamentos).toHaveLength(1);
    expect(dados.lancamentos[0].status).toBe('efetivo');
  } finally {
    vi.useRealTimers();
  }
});

it('converterCenarioEmReal desvincula lançamentos e apaga o cenário', async () => {
  const { box, gasto } = await boxECategoria();
  const agora = agoraISO();
  await repo.salvarCenario({ id: 'cen1', nome: 'bike', ligado: true, criadoEm: agora, alteradoEm: agora });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-08-01', valor: 30000, status: 'previsto', cenarioId: 'cen1' });
  await repo.converterCenarioEmReal('cen1');
  const dados = await repo.carregarTudo();
  expect(dados.cenarios).toHaveLength(0);
  expect(dados.lancamentos[0].cenarioId).toBeUndefined();
  expect(dados.lancamentos[0].status).toBe('previsto'); // vai aparecer em pendentes p/ confirmação
});

it('excluirLancamento remove o lançamento', async () => {
  const { box, gasto } = await boxECategoria();
  const l = await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-02', valor: 5000, status: 'efetivo' });
  await repo.excluirLancamento(l.id);
  const dados = await repo.carregarTudo();
  expect(dados.lancamentos).toHaveLength(0);
});

it('atualizarCategoria altera nome, ordem e arquivada', async () => {
  const { gasto } = await boxECategoria();
  await repo.atualizarCategoria(gasto.id, { nome: 'mercado', ordem: 2, arquivada: true });
  const dados = await repo.carregarTudo();
  const atualizada = dados.categorias.find((c) => c.id === gasto.id)!;
  expect(atualizada.nome).toBe('mercado');
  expect(atualizada.ordem).toBe(2);
  expect(atualizada.arquivada).toBe(true);
});

it('materializarTodas atualiza previstos de todas as recorrências até um novo horizonte', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-08-10', diaDoMes: 10, parcelas: null },
      '2026-10-31',
    );
    expect((await repo.carregarTudo()).lancamentos).toHaveLength(3);
    await repo.materializarTodas('2027-01-31');
    const dados = await repo.carregarTudo();
    expect(dados.lancamentos).toHaveLength(6);
  } finally {
    vi.useRealTimers();
  }
});

it('descartar (excluir) um previsto de recorrência que já venceu não faz ele reaparecer no próximo boot', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-01-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-01-10', diaDoMes: 10, parcelas: 2 },
      '2026-12-31',
    );
    // em 2026-01-01, as duas ocorrências (01-10 e 02-10) ainda são futuras: ambas materializam.
    let dados = await repo.carregarTudo();
    expect(dados.lancamentos).toHaveLength(2);
    const vencido = dados.lancamentos.find((l) => l.data === '2026-01-10')!;

    // o tempo passa: a ocorrência de 01-10 já venceu (virou pendente) e o usuário descarta.
    vi.setSystemTime(new Date('2026-01-15T12:00:00'));
    await repo.excluirLancamento(vencido.id);
    await repo.materializarTodas('2026-12-31'); // próximo "boot"

    dados = await repo.carregarTudo();
    expect(dados.lancamentos.find((l) => l.data === '2026-01-10')).toBeUndefined();
    expect(dados.lancamentos).toHaveLength(1); // só resta a ocorrência de 02-10
  } finally {
    vi.useRealTimers();
  }
});

it('excluirCenario apaga o cenário e os lançamentos/recorrências vinculados a ele', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    await repo.salvarCenario({ id: 'cen2', nome: 'moto', ligado: true, criadoEm: agora, alteradoEm: agora });
    await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-08-01', valor: 30000, status: 'previsto', cenarioId: 'cen2',
    });
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 8000, dataInicio: '2026-08-05', diaDoMes: 5, parcelas: 3, cenarioId: 'cen2' },
      '2026-12-31',
    );
    const antes = await repo.carregarTudo();
    expect(antes.recorrencias).toHaveLength(1);
    expect(antes.lancamentos.filter((l) => l.cenarioId === 'cen2')).toHaveLength(4); // 1 manual + 3 materializados

    await repo.excluirCenario('cen2');
    const dados = await repo.carregarTudo();
    expect(dados.cenarios).toHaveLength(0);
    expect(dados.recorrencias).toHaveLength(0);
    expect(dados.lancamentos).toHaveLength(0);
  } finally {
    vi.useRealTimers();
  }
});

it('recorrência de cenário com dataInicio = hoje materializa as 3 parcelas, hoje inclusive', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    await repo.salvarCenario({ id: 'cen3', nome: 'reforma', ligado: true, criadoEm: agora, alteradoEm: agora });
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 8000, dataInicio: '2026-07-01', diaDoMes: 1, parcelas: 3, cenarioId: 'cen3' },
      '2026-12-31',
    );
    const dados = await repo.carregarTudo();
    const parcelas = dados.lancamentos.filter((l) => l.cenarioId === 'cen3');
    expect(parcelas).toHaveLength(3);
    expect(parcelas.map((l) => l.data).sort()).toEqual(['2026-07-01', '2026-08-01', '2026-09-01']);
  } finally {
    vi.useRealTimers();
  }
});

it('recorrência de cenário com dataInicio no mês passado materializa as parcelas passadas também', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-15T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    await repo.salvarCenario({ id: 'cen4', nome: 'viagem', ligado: true, criadoEm: agora, alteradoEm: agora });
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-06-10', diaDoMes: 10, parcelas: 3, cenarioId: 'cen4' },
      '2026-12-31',
    );
    const dados = await repo.carregarTudo();
    const parcelas = dados.lancamentos.filter((l) => l.cenarioId === 'cen4');
    expect(parcelas).toHaveLength(3);
    expect(parcelas.map((l) => l.data).sort()).toEqual(['2026-06-10', '2026-07-10', '2026-08-10']);
    expect(parcelas.every((l) => l.status === 'previsto')).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('regressão: recorrência SEM cenário continua sem materializar o passado', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-15T12:00:00'));
    const { box, gasto } = await boxECategoria();
    await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-06-10', diaDoMes: 10, parcelas: 3 },
      '2026-12-31',
    );
    const dados = await repo.carregarTudo();
    // esperadas: 06-10, 07-10, 08-10 — 06-10 e 07-10 já são passado (hoje = 07-15) e não existiam
    // ainda, então não são criadas; só a futura (08-10) materializa.
    expect(dados.lancamentos.map((l) => l.data)).toEqual(['2026-08-10']);
  } finally {
    vi.useRealTimers();
  }
});

it('editar recorrência de cenário para começar hoje materializa as N parcelas (mantém o total ao reeditar)', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    await repo.salvarCenario({ id: 'cen5', nome: 'móveis', ligado: true, criadoEm: agora, alteradoEm: agora });
    const rec = await repo.salvarRecorrencia(
      { boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-09-01', diaDoMes: 1, parcelas: 3, cenarioId: 'cen5' },
      '2026-12-31',
    );
    await repo.salvarRecorrencia({ ...rec, dataInicio: '2026-07-01', diaDoMes: 1 }, '2026-12-31');
    const dados = await repo.carregarTudo();
    const parcelas = dados.lancamentos.filter((l) => l.cenarioId === 'cen5');
    expect(parcelas).toHaveLength(3);
    expect(parcelas.map((l) => l.data).sort()).toEqual(['2026-07-01', '2026-08-01', '2026-09-01']);
  } finally {
    vi.useRealTimers();
  }
});

it('salvarConfig persiste o patch mesmo antes de qualquer carregarTudo (regressão)', async () => {
  await repo.salvarConfig({ boxPadraoId: 'box1' });
  const dados = await repo.carregarTudo();
  expect(dados.config.boxPadraoId).toBe('box1');
});

it('substituirTudo troca completamente os dados e reseta mudancasDesdeBackup', async () => {
  const { box, gasto } = await boxECategoria();
  await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2026-07-02', valor: 5000, status: 'efetivo' });
  expect((await repo.carregarTudo()).config.mudancasDesdeBackup).toBe(true);

  const agora = agoraISO();
  const novoBox: Box = {
    id: 'nb1', nome: 'novo', saldoInicial: 500, dataSaldoInicial: '2026-02-01', criadoEm: agora, alteradoEm: agora,
  };
  const novaCategoria: Categoria = {
    id: 'nc1', boxId: 'nb1', nome: 'nova cat', tipo: 'gasto', ordem: 0, arquivada: false, criadoEm: agora, alteradoEm: agora,
  };
  const dadosNovos: Dados = {
    boxes: [novoBox],
    categorias: [novaCategoria],
    lancamentos: [{
      id: 'nl1', boxId: 'nb1', categoriaId: 'nc1', data: '2026-09-01', valor: 999,
      status: 'previsto', origem: 'manual', criadoEm: agora, alteradoEm: agora,
    }],
    recorrencias: [],
    cenarios: [],
    cartoes: [],
    categoriasCartao: [],
    comprasCartao: [],
    recorrenciasCartao: [],
    conferenciasFatura: [],
    viagens: [],
    bancos: [],
    ajustesFechamento: [],
    notasFiscais: [], cnpjsCategoria: [],
    config: {
      id: 'config', boxPadraoId: 'nb1', ultimoBackupEm: agora,
      mudancasDesdeBackup: true, horizonteProjecao: `${new Date().getFullYear() + 1}-12-31`,
    },
  };
  await repo.substituirTudo(dadosNovos);
  const dados = await repo.carregarTudo();
  expect(dados.boxes.map((b) => b.id)).toEqual(['nb1']);
  expect(dados.categorias.map((c) => c.id)).toEqual(['nc1']);
  expect(dados.lancamentos.map((l) => l.id)).toEqual(['nl1']);
  expect(dados.config.boxPadraoId).toBe('nb1');
  expect(dados.config.mudancasDesdeBackup).toBe(false);
});

it('substituirTudo com backup que tem modos grava os modos do backup', async () => {
  await boxECategoria();
  const atuais = await repo.carregarTudo();
  await repo.substituirTudo({ ...atuais, config: { ...atuais.config, modos: { hoje: 'simples', cartao: 'avancado' } } });
  expect((await repo.carregarTudo()).config.modos).toEqual({ hoje: 'simples', cartao: 'avancado' });
  await repo.substituirTudo({ ...atuais, config: { ...atuais.config, modos: undefined } });
  expect((await repo.carregarTudo()).config.modos).toBeUndefined();
});

it('substituirTudo pode deixar o marcador de mudanças ligado, para o modo mesclar', async () => {
  await boxECategoria();
  const atuais = await repo.carregarTudo();
  await repo.substituirTudo(
    { ...atuais, config: { ...atuais.config, mudancasDesdeBackup: false } },
    { mudancasDesdeBackup: true },
  );
  expect((await repo.carregarTudo()).config.mudancasDesdeBackup).toBe(true);
});

describe('tabelas do cartão', () => {
  it('carregarTudo devolve as tabelas novas (vazias num banco novo)', async () => {
    const dados = await repo.carregarTudo();
    expect(dados.cartoes).toEqual([]);
    expect(dados.categoriasCartao).toEqual([]);
    expect(dados.comprasCartao).toEqual([]);
    expect(dados.recorrenciasCartao).toEqual([]);
    expect(dados.conferenciasFatura).toEqual([]);
  });

  it('substituirTudo limpa e regrava as tabelas do cartão', async () => {
    const agora = agoraISO();
    await db.cartoes.add({
      id: 'velho', boxId: 'b', nome: 'Velho', diaFechamento: 1, diaVencimento: 10,
      categoriaFaturaId: 'c', ativo: true, criadoEm: agora, alteradoEm: agora,
    });
    const dados = await repo.carregarTudo();
    await repo.substituirTudo({
      ...dados,
      cartoes: [{
        id: 'novo', boxId: 'b', nome: 'Novo', diaFechamento: 28, diaVencimento: 5,
        categoriaFaturaId: 'c', ativo: true, criadoEm: agora, alteradoEm: agora,
      }],
    });
    const depois = await db.cartoes.toArray();
    expect(depois.map((c) => c.id)).toEqual(['novo']);
  });

  it('substituirTudo deduplica conferências do mesmo cartão e mês', async () => {
    const dados = await repo.carregarTudo();
    const base = { cartaoId: 'k1', mes: '2026-03', usarValorApp: true, criadoEm: '2026-03-01' };
    await repo.substituirTudo({
      ...dados,
      conferenciasFatura: [
        { ...base, id: 'cf1', valorAppCent: 10_000, alteradoEm: '2026-03-01' },
        { ...base, id: 'cf2', valorAppCent: 25_000, alteradoEm: '2026-03-10' },
        { ...base, id: 'cf3', mes: '2026-04', valorAppCent: 30_000, alteradoEm: '2026-04-01' },
      ],
    });
    const depois = await db.conferenciasFatura.toArray();
    expect(depois.map((c) => c.id).sort()).toEqual(['cf2', 'cf3']);
  });
});

describe('cartão de crédito', () => {
  it('cria a categoria da fatura automaticamente, oculta, com o nome do cartão', async () => {
    const { box, cartao } = await montarCartao();
    const categoria = await db.categorias.get(cartao.categoriaFaturaId);
    expect(categoria).toMatchObject({ boxId: box.id, nome: 'Nubank', tipo: 'gasto', arquivada: false });
  });

  it('editar o nome do cartão renomeia a categoria da fatura junto', async () => {
    const { cartao } = await montarCartao();
    await repo.salvarCartao({ ...cartao, nome: 'Nubank Ultravioleta' }, '2027-12-31');
    const categoria = await db.categorias.get(cartao.categoriaFaturaId);
    expect(categoria?.nome).toBe('Nubank Ultravioleta');
  });

  it('editar um cartão ignora categoriaFaturaId estranho no payload e não renomeia categoria alheia', async () => {
    const { cartao } = await montarCartao();
    const outraCategoria = await repo.salvarCategoria({ boxId: cartao.boxId, nome: 'mercado', tipo: 'gasto', ordem: 1 });

    await repo.salvarCartao({ ...cartao, nome: 'Nubank Ultravioleta', categoriaFaturaId: outraCategoria.id }, '2027-12-31');

    const atualizado = await db.cartoes.get(cartao.id);
    expect(atualizado?.categoriaFaturaId).toBe(cartao.categoriaFaturaId);

    const categoriaOriginal = await db.categorias.get(cartao.categoriaFaturaId);
    expect(categoriaOriginal?.nome).toBe('Nubank Ultravioleta');

    const categoriaAlheia = await db.categorias.get(outraCategoria.id);
    expect(categoriaAlheia?.nome).toBe('mercado');
  });

  it('compra parcelada gera um previsto por fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
        valorTotal: 10000, parcelas: 3,
      }, '2027-12-31');
      const previstos = (await db.lancamentos.toArray())
        .filter((l) => l.origem === 'cartao')
        .sort((a, b) => a.data.localeCompare(b.data));
      expect(previstos.map((l) => [l.faturaMes, l.data, l.valor, l.status])).toEqual([
        ['2026-08', '2026-08-05', 3334, 'previsto'],
        ['2026-09', '2026-09-05', 3333, 'previsto'],
        ['2026-10', '2026-10-05', 3333, 'previsto'],
      ]);
    } finally { vi.useRealTimers(); }
  });

  it('editar e excluir compra atualizam os previstos; efetivo confirmado fica intacto', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      const compra = await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
        valorTotal: 6000, parcelas: 2,
      }, '2027-12-31');
      const ago = (await db.lancamentos.toArray()).find((l) => l.faturaMes === '2026-08')!;
      await repo.confirmarPendente(ago.id, 3100); // confirma a 1ª fatura com valor ajustado

      await repo.atualizarCompraCartao(compra.id, { valorTotal: 8000 }, '2027-12-31');
      const depois = await db.lancamentos.toArray();
      expect(depois.find((l) => l.faturaMes === '2026-08')!.valor).toBe(3100); // efetivo intocado
      expect(depois.find((l) => l.faturaMes === '2026-09')!.valor).toBe(4000); // previsto seguiu

      await repo.excluirCompraCartao(compra.id, '2027-12-31');
      const fim = await db.lancamentos.toArray();
      expect(fim.find((l) => l.faturaMes === '2026-08')!.valor).toBe(3100); // história preservada
      expect(fim.find((l) => l.faturaMes === '2026-09')).toBeUndefined();   // previsto removido
    } finally { vi.useRealTimers(); }
  });

  it('salva compras em lote e sincroniza os cartões uma vez só', async () => {
    // Relógio fixo: a sincronização só cria fatura com vencimento depois de hoje.
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-08-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();

      await repo.salvarComprasCartaoEmLote([
        { cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-10',
          valorTotal: 4500, parcelas: 1, descricao: 'MERCADO ALFA' },
        { cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-11',
          valorTotal: 5190, parcelas: 3, descricao: 'POSTO BETA' },
      ], '2027-12-31');

      const dados = await repo.carregarTudo();
      expect(dados.comprasCartao).toHaveLength(2);
      // A fatura projetada existe: prova de que sincronizarCartoes rodou depois do lote.
      expect(dados.lancamentos.some((l) => l.origem === 'cartao')).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  // `sincronizarCartoes` sempre gira num único `db.transaction`, mesmo com vários cartões
  // (ver a função em repo.ts). Por isso, contar chamadas de `db.transaction` distingue o lote
  // real (uma transação para gravar + uma para sincronizar, não importa quantas compras) de
  // uma implementação ingênua em laço, que chamaria `salvarCompraCartao` por compra — e cada
  // chamada dele soma mais duas transações (uma para gravar, uma para sincronizar).
  it('faz uma única sincronização para o lote inteiro, não uma por compra', async () => {
    const { cartao, catCartao } = await montarCartao();
    const spy = vi.spyOn(db, 'transaction');
    try {
      await repo.salvarComprasCartaoEmLote([
        { cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-10',
          valorTotal: 4500, parcelas: 1, descricao: 'MERCADO ALFA' },
        { cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-11',
          valorTotal: 5190, parcelas: 3, descricao: 'POSTO BETA' },
      ], '2027-12-31');

      // 1 transação para o bulkAdd das compras + 1 para sincronizarCartoes.
      // Um laço de salvarCompraCartao teria gerado 4 (duas por compra).
      expect(spy).toHaveBeenCalledTimes(2);
    } finally { spy.mockRestore(); }
  });

  it('não grava nada nem sincroniza quando a lista de compras é vazia', async () => {
    const { cartao } = await montarCartao();
    await repo.salvarComprasCartaoEmLote([], '2027-12-31');
    const dados = await repo.carregarTudo();
    expect(dados.comprasCartao).toHaveLength(0);
    expect(cartao.id).toBeDefined();
  });

  it('assinatura materializa compras futuras e pausar remove as não passadas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      const ass = await repo.salvarAssinatura({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 4990,
        dataInicio: '2026-07-15', diaDoMes: 15, parcelas: null, descricao: 'Netflix',
      }, '2026-12-31');
      const compras = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
      // compras materializadas até o horizonte (2026-12-31); a de 12-15 cai na fatura de
      // vencimento 2027-01-05, que passa do horizonte — a compra existe, o previsto não.
      expect(compras.map((c) => c.data).sort()).toEqual([
        '2026-07-15', '2026-08-15', '2026-09-15', '2026-10-15', '2026-11-15', '2026-12-15',
      ]);
      expect(compras.every((c) => c.valorTotal === 4990 && c.parcelas === 1)).toBe(true);

      await repo.salvarAssinatura({ ...ass, ativa: false }, '2026-12-31');
      expect(await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).count()).toBe(0);
      // (nada é "passado" aqui: hoje=2026-07-01 é antes da 1ª ocorrência)
    } finally { vi.useRealTimers(); }
  });

  it('assinatura criada com o dia do ciclo atual já passado inclui a cobrança do mês corrente', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-28T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      const ass = await repo.salvarAssinatura({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 2990,
        dataInicio: '2026-07-17', diaDoMes: 17, parcelas: null, descricao: 'Streaming',
      }, '2026-12-31');
      const compras = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
      expect(compras.map((c) => c.data).sort()).toEqual([
        '2026-07-17', '2026-08-17', '2026-09-17', '2026-10-17', '2026-11-17', '2026-12-17',
      ]);
    } finally { vi.useRealTimers(); }
  });

  it('editar uma assinatura cujo ciclo atual foi apagado recria só esse ciclo, sem tocar sincronização em segundo plano', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-06-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      const ass = await repo.salvarAssinatura({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 3990,
        dataInicio: '2026-06-17', diaDoMes: 17, parcelas: null, descricao: 'Streaming',
      }, '2026-12-31');

      vi.setSystemTime(new Date('2026-07-28T12:00:00'));
      const julho = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id)
        .and((c) => c.data === '2026-07-17').first();
      await db.comprasCartao.delete(julho!.id); // simula o usuário apagando o lançamento de propósito

      // sincronização em segundo plano (ex.: reabrir o app) não ressuscita o ciclo apagado
      await repo.sincronizarCartoes('2026-12-31');
      expect(await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id)
        .and((c) => c.data === '2026-07-17').count()).toBe(0);

      // editar essa assinatura específica recria só o ciclo atual que está faltando
      await repo.salvarAssinatura({ ...ass, valor: 4990 }, '2026-12-31');
      const recriada = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id)
        .and((c) => c.data === '2026-07-17').first();
      expect(recriada?.valorTotal).toBe(4990);
    } finally { vi.useRealTimers(); }
  });

  it('apagar a descrição da assinatura tira a descrição das compras futuras e mantém a das passadas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-06-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      const ass = await repo.salvarAssinatura({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 3990,
        dataInicio: '2026-06-17', diaDoMes: 17, parcelas: null, descricao: 'Streaming',
      }, '2026-12-31');

      vi.setSystemTime(new Date('2026-07-28T12:00:00'));
      const { descricao: _antiga, ...semDescricao } = ass;
      await repo.salvarAssinatura(semDescricao, '2026-12-31');

      const compras = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
      const futuras = compras.filter((c) => c.data > '2026-07-28');
      const passadas = compras.filter((c) => c.data <= '2026-07-28');
      expect(futuras.length).toBeGreaterThan(0);
      expect(futuras.every((c) => c.descricao === undefined)).toBe(true);
      expect(passadas.length).toBeGreaterThan(0);
      expect(passadas.every((c) => c.descricao === 'Streaming')).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('conferência usarValorApp muda o valor do previsto; desmarcar volta à soma', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
        valorTotal: 8000, parcelas: 1,
      }, '2027-12-31');
      await repo.salvarConferenciaFatura(cartao.id, '2026-08', 10000, true, '2027-12-31');
      let previsto = (await db.lancamentos.toArray()).find((l) => l.faturaMes === '2026-08')!;
      expect(previsto.valor).toBe(10000);
      await repo.salvarConferenciaFatura(cartao.id, '2026-08', 10000, false, '2027-12-31');
      previsto = (await db.lancamentos.toArray()).find((l) => l.faturaMes === '2026-08')!;
      expect(previsto.valor).toBe(8000);
    } finally { vi.useRealTimers(); }
  });

  it('desativar cartão remove os previstos e preserva efetivos e compras', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
        valorTotal: 5000, parcelas: 1,
      }, '2027-12-31');
      await repo.salvarCartao({ ...cartao, ativo: false }, '2027-12-31');
      expect((await db.lancamentos.toArray()).filter((l) => l.origem === 'cartao')).toEqual([]);
      expect(await db.comprasCartao.count()).toBe(1);
    } finally { vi.useRealTimers(); }
  });
});

it('carregarTudo devolve categorias na ordem canônica (ganho→gasto, ordem, nome)', async () => {
  const agora = agoraISO();
  const box: Box = {
    id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01',
    criadoEm: agora, alteradoEm: agora,
  };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'mercado', tipo: 'gasto', ordem: 1 });
  await repo.salvarCategoria({ boxId: box.id, nome: 'pix', tipo: 'gasto', ordem: 0 });
  await repo.salvarCategoria({ boxId: box.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
  await repo.salvarCategoria({ boxId: box.id, nome: 'salário', tipo: 'ganho', ordem: 5 });
  const dados = await repo.carregarTudo();
  expect(dados.categorias.map((c) => c.nome)).toEqual(['salário', 'aluguel', 'pix', 'mercado']);
});

describe('viagem', () => {
  it('salvarViagem persiste e carregarTudo devolve a viagem', async () => {
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    const dados = await repo.carregarTudo();
    expect(dados.viagens).toHaveLength(1);
    expect(dados.viagens[0]).toMatchObject({ id: v.id, nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
  });

  it('atualizarViagem altera nome e datas', async () => {
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    await repo.atualizarViagem(v.id, { nome: 'Praia em família', dataFim: '2026-02-06' });
    const dados = await repo.carregarTudo();
    expect(dados.viagens[0]).toMatchObject({ nome: 'Praia em família', dataInicio: '2026-01-31', dataFim: '2026-02-06' });
  });

  it('excluirViagem apaga a viagem e desvincula lançamentos e compras marcados, sem apagá-los', async () => {
    const { box, gasto } = await boxECategoria();
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    const l = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-02-01', valor: 5000, status: 'efetivo', viagemId: v.id,
    });
    const cartao = await repo.salvarCartao({ boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5 }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'hotel', ordem: 0 });
    const compra = await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-02-01', valorTotal: 20000, parcelas: 1, viagemId: v.id,
    }, '2027-12-31');

    await repo.excluirViagem(v.id);

    const dados = await repo.carregarTudo();
    expect(dados.viagens).toHaveLength(0);
    expect(dados.lancamentos.find((x) => x.id === l.id)?.viagemId).toBeUndefined();
    expect(dados.comprasCartao.find((x) => x.id === compra.id)?.viagemId).toBeUndefined();
  });

  it('atualizarLancamento remove a marcação de viagem quando o patch passa viagemId undefined', async () => {
    const { box, gasto } = await boxECategoria();
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    const l = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-02-01', valor: 5000, status: 'efetivo', viagemId: v.id,
    });
    await repo.atualizarLancamento(l.id, { viagemId: undefined });
    const dados = await repo.carregarTudo();
    expect(dados.lancamentos.find((x) => x.id === l.id)?.viagemId).toBeUndefined();
  });

  it('atualizarCompraCartao remove a marcação de viagem quando o patch passa viagemId undefined', async () => {
    const { box } = await boxECategoria();
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    const cartao = await repo.salvarCartao({ boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5 }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'hotel', ordem: 0 });
    const compra = await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-02-01', valorTotal: 20000, parcelas: 1, viagemId: v.id,
    }, '2027-12-31');
    await repo.atualizarCompraCartao(compra.id, { viagemId: undefined }, '2027-12-31');
    const dados = await repo.carregarTudo();
    expect(dados.comprasCartao.find((x) => x.id === compra.id)?.viagemId).toBeUndefined();
  });

  it('substituirTudo inclui viagens no roundtrip', async () => {
    await repo.salvarViagem({ nome: 'Velha', dataInicio: '2026-01-01', dataFim: '2026-01-05' });
    const dados = await repo.carregarTudo();
    const agora = agoraISO();
    await repo.substituirTudo({
      ...dados,
      viagens: [{ id: 'nv1', nome: 'Nova', dataInicio: '2026-03-01', dataFim: '2026-03-05', criadoEm: agora, alteradoEm: agora }],
    });
    const depois = await repo.carregarTudo();
    expect(depois.viagens.map((v) => v.id)).toEqual(['nv1']);
  });
});

describe('orçamento da viagem', () => {
  it('salvarViagem com orcamentoCent grava o campo', async () => {
    await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05', orcamentoCent: 300000 });
    const dados = await repo.carregarTudo();
    expect(dados.viagens[0].orcamentoCent).toBe(300000);
  });

  it('atualizarViagem com orcamentoCent: 0 deixa o campo ausente', async () => {
    const { id } = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05', orcamentoCent: 300000 });
    await repo.atualizarViagem(id, { orcamentoCent: 0 });
    const dados = await repo.carregarTudo();
    expect(dados.viagens[0].orcamentoCent).toBeUndefined();
  });

  it('atualizarViagem com orcamentoCent grava o valor', async () => {
    const v = await repo.salvarViagem({ nome: 'Praia', dataInicio: '2026-01-31', dataFim: '2026-02-05' });
    await repo.atualizarViagem(v.id, { orcamentoCent: 250000 });
    const dados = await repo.carregarTudo();
    expect(dados.viagens[0].orcamentoCent).toBe(250000);
  });
});

describe('bancos', () => {
  it('substituirTudo grava bancos do backup e remove os locais pré-existentes', async () => {
    const agora = agoraISO();
    await db.bancos.add({
      id: 'velho', boxId: 'b', nome: 'Banco Velho', ordem: 0,
      saldoDeclaradoCent: 1000, dataSaldoDeclarado: '2026-01-01', criadoEm: agora, alteradoEm: agora,
    });
    const dados = await repo.carregarTudo();
    await repo.substituirTudo({
      ...dados,
      bancos: [{
        id: 'novo', boxId: 'b', nome: 'Banco Novo', ordem: 0,
        saldoDeclaradoCent: 2000, dataSaldoDeclarado: '2026-02-01', criadoEm: agora, alteradoEm: agora,
      }],
    });
    const depois = await db.bancos.toArray();
    expect(depois.map((c) => c.id)).toEqual(['novo']);
  });
});

it('carregarTudo devolve categorias de cartão ordenadas por ordem e nome', async () => {
  const agora = agoraISO();
  const box: Box = {
    id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01',
    criadoEm: agora, alteradoEm: agora,
  };
  await repo.salvarBox(box);
  const cartao = await repo.salvarCartao({
    boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5,
  }, '2027-12-31');
  await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'streaming', ordem: 1 });
  await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
  await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'farmácia', ordem: 0 });
  const dados = await repo.carregarTudo();
  expect(dados.categoriasCartao.map((c) => c.nome)).toEqual(['farmácia', 'mercado', 'streaming']);
});

describe('categoriaAssinaturasDe', () => {
  it('cria a categoria "Assinaturas" do cartão na primeira chamada', async () => {
    const { box } = await boxECategoria();
    const cartao = await repo.salvarCartao(
      { boxId: box.id, nome: 'Nubank', diaFechamento: 10, diaVencimento: 20 }, '2027-12-31',
    );
    const categoriaId = await repo.categoriaAssinaturasDe(cartao.id);

    const categoria = await db.categoriasCartao.get(categoriaId);
    expect(categoria).toMatchObject({ cartaoId: cartao.id, nome: 'Assinaturas', arquivada: false });
    const cartaoAtualizado = await db.cartoes.get(cartao.id);
    expect(cartaoAtualizado?.categoriaAssinaturasId).toBe(categoriaId);
  });

  it('reaproveita a categoria já criada nas chamadas seguintes', async () => {
    const { box } = await boxECategoria();
    const cartao = await repo.salvarCartao(
      { boxId: box.id, nome: 'Nubank', diaFechamento: 10, diaVencimento: 20 }, '2027-12-31',
    );
    const primeira = await repo.categoriaAssinaturasDe(cartao.id);
    const segunda = await repo.categoriaAssinaturasDe(cartao.id);

    expect(segunda).toBe(primeira);
    expect(await db.categoriasCartao.count()).toBe(1);
  });

  it('duas chamadas simultâneas devolvem o mesmo id, sem duplicar', async () => {
    const { cartao } = await montarCartao();
    const [a, b] = await Promise.all([
      repo.categoriaAssinaturasDe(cartao.id), repo.categoriaAssinaturasDe(cartao.id),
    ]);

    expect(b).toBe(a);
    const doCartao = (await db.categoriasCartao.where('cartaoId').equals(cartao.id).toArray())
      .filter((c) => c.nome === 'Assinaturas');
    expect(doCartao).toHaveLength(1);
    expect((await db.cartoes.get(cartao.id))?.categoriaAssinaturasId).toBe(a);
  });
});

describe('categoriaParcelamentoDe', () => {
  it('cria "Parcelamento" na primeira chamada e reaproveita nas seguintes', async () => {
    const { cartao } = await montarCartao();
    const primeira = await repo.categoriaParcelamentoDe(cartao.id);
    const segunda = await repo.categoriaParcelamentoDe(cartao.id);

    expect(segunda).toBe(primeira);
    expect(await db.categoriasCartao.get(primeira)).toMatchObject({ cartaoId: cartao.id, nome: 'Parcelamento' });
    expect((await db.cartoes.get(cartao.id))?.categoriaParcelamentoId).toBe(primeira);
  });

  it('duas chamadas simultâneas devolvem o mesmo id, sem duplicar', async () => {
    const { cartao } = await montarCartao();
    const [a, b] = await Promise.all([
      repo.categoriaParcelamentoDe(cartao.id), repo.categoriaParcelamentoDe(cartao.id),
    ]);

    expect(b).toBe(a);
    const doCartao = (await db.categoriasCartao.where('cartaoId').equals(cartao.id).toArray())
      .filter((c) => c.nome === 'Parcelamento');
    expect(doCartao).toHaveLength(1);
    expect((await db.cartoes.get(cartao.id))?.categoriaParcelamentoId).toBe(a);
  });

  it('cartão inexistente rejeita sem criar categoria', async () => {
    await expect(repo.categoriaParcelamentoDe('nao-existe')).rejects.toThrow();
    expect(await db.categoriasCartao.count()).toBe(0);
  });
});

describe('categoriaAClassificarDe', () => {
  it('cria "A classificar" na primeira chamada, de tipo gasto', async () => {
    const { box } = await boxECategoria();
    const categoriaId = await repo.categoriaAClassificarDe(box.id, 'gasto');

    const categoria = await db.categorias.get(categoriaId);
    expect(categoria).toMatchObject({
      boxId: box.id, nome: 'A classificar', tipo: 'gasto', arquivada: false,
    });
  });

  it('cria "A classificar (entrada)" na primeira chamada, de tipo ganho', async () => {
    const { box } = await boxECategoria();
    const categoriaId = await repo.categoriaAClassificarDe(box.id, 'ganho');

    const categoria = await db.categorias.get(categoriaId);
    expect(categoria).toMatchObject({
      boxId: box.id, nome: 'A classificar (entrada)', tipo: 'ganho', arquivada: false,
    });
  });

  it('devolve o mesmo id nas chamadas seguintes, sem duplicar', async () => {
    const { box } = await boxECategoria();
    const primeira = await repo.categoriaAClassificarDe(box.id, 'gasto');
    const segunda = await repo.categoriaAClassificarDe(box.id, 'gasto');

    expect(segunda).toBe(primeira);
    const daBox = (await db.categorias.where('boxId').equals(box.id).toArray())
      .filter((c) => c.nome === 'A classificar');
    expect(daBox).toHaveLength(1);
  });

  it('cria categorias diferentes para ganho e gasto', async () => {
    const { box } = await boxECategoria();
    const idGasto = await repo.categoriaAClassificarDe(box.id, 'gasto');
    const idGanho = await repo.categoriaAClassificarDe(box.id, 'ganho');

    expect(idGasto).not.toBe(idGanho);
  });

  it('duas chamadas simultâneas devolvem o mesmo id, sem duplicar', async () => {
    const { box } = await boxECategoria();
    const [a, b] = await Promise.all([
      repo.categoriaAClassificarDe(box.id, 'gasto'), repo.categoriaAClassificarDe(box.id, 'gasto'),
    ]);

    expect(b).toBe(a);
    const daBox = (await db.categorias.where('boxId').equals(box.id).toArray())
      .filter((c) => c.nome === 'A classificar');
    expect(daBox).toHaveLength(1);
  });

  it('ganho e gasto simultâneos criam uma de cada', async () => {
    const { box } = await boxECategoria();
    const [gasto, ganho] = await Promise.all([
      repo.categoriaAClassificarDe(box.id, 'gasto'), repo.categoriaAClassificarDe(box.id, 'ganho'),
    ]);

    expect(gasto).not.toBe(ganho);
    const nomes = (await db.categorias.where('boxId').equals(box.id).toArray())
      .map((c) => c.nome).filter((n) => n.startsWith('A classificar')).sort();
    expect(nomes).toEqual(['A classificar', 'A classificar (entrada)']);
  });

  it('ignora uma homônima arquivada e cria outra', async () => {
    const { box } = await boxECategoria();
    const arquivada = await repo.salvarCategoria({
      boxId: box.id, nome: 'A classificar', tipo: 'gasto', ordem: 0,
    });
    await repo.atualizarCategoria(arquivada.id, { arquivada: true });

    const categoriaId = await repo.categoriaAClassificarDe(box.id, 'gasto');

    expect(categoriaId).not.toBe(arquivada.id);
    const categoria = await db.categorias.get(categoriaId);
    expect(categoria?.arquivada).toBe(false);
  });
});

describe('categoriaCartaoAClassificarDe', () => {
  it('cria "A classificar" do cartão na primeira chamada', async () => {
    const { cartao } = await montarCartao();
    const categoriaId = await repo.categoriaCartaoAClassificarDe(cartao.id);

    const categoria = await db.categoriasCartao.get(categoriaId);
    expect(categoria).toMatchObject({ cartaoId: cartao.id, nome: 'A classificar', arquivada: false });
  });

  it('devolve o mesmo id nas chamadas seguintes, sem duplicar', async () => {
    const { cartao } = await montarCartao();
    const primeira = await repo.categoriaCartaoAClassificarDe(cartao.id);
    const segunda = await repo.categoriaCartaoAClassificarDe(cartao.id);

    expect(segunda).toBe(primeira);
    const doCartao = (await db.categoriasCartao.where('cartaoId').equals(cartao.id).toArray())
      .filter((c) => c.nome === 'A classificar');
    expect(doCartao).toHaveLength(1);
  });

  it('duas chamadas simultâneas devolvem o mesmo id, sem duplicar', async () => {
    const { cartao } = await montarCartao();
    const [a, b] = await Promise.all([
      repo.categoriaCartaoAClassificarDe(cartao.id), repo.categoriaCartaoAClassificarDe(cartao.id),
    ]);

    expect(b).toBe(a);
    const doCartao = (await db.categoriasCartao.where('cartaoId').equals(cartao.id).toArray())
      .filter((c) => c.nome === 'A classificar');
    expect(doCartao).toHaveLength(1);
  });

  it('ignora uma homônima arquivada e cria outra', async () => {
    const { cartao } = await montarCartao();
    const arquivada = await repo.salvarCategoriaCartao({
      cartaoId: cartao.id, nome: 'A classificar', ordem: 0,
    });
    await repo.atualizarCategoriaCartao(arquivada.id, { arquivada: true });

    const categoriaId = await repo.categoriaCartaoAClassificarDe(cartao.id);

    expect(categoriaId).not.toBe(arquivada.id);
    const categoria = await db.categoriasCartao.get(categoriaId);
    expect(categoria?.arquivada).toBe(false);
  });
});

describe('registrarPagamentoFatura', () => {
  // Monta um cartão com o ciclo pedido e uma fatura já projetada no Flow.
  async function comFatura(diaFechamento: number, diaVencimento: number, totalCent: number) {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cartao = await repo.salvarCartao({ boxId: box.id, nome: 'Cartão', diaFechamento, diaVencimento }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-05',
      valorTotal: totalCent, parcelas: 1,
    }, '2027-12-31');
    const lancamentos = await db.lancamentos.toArray();
    return { cartao, fatura: lancamentos.find((l) => l.origem === 'cartao')! };
  }

  it('sem parcelamento: só grava o valor pago como efetivo', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);
      expect(fatura.valor).toBe(90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: fatura.faturaMes!,
        valorPagoCent: 85000, dataPagamento: fatura.data, horizonte: '2027-12-31',
      });

      const depois = await db.lancamentos.get(fatura.id);
      expect(depois).toMatchObject({ status: 'efetivo', valor: 85000 });
      expect(await db.comprasCartao.count()).toBe(1); // só a compra original
    } finally { vi.useRealTimers(); }
  });

  it('parcelado: a parcela 1 cai na fatura seguinte (vencimento antes do fechamento)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      // fecha 28/07, vence 05/08
      const { cartao, fatura } = await comFatura(28, 5, 90000);
      expect(fatura.faturaMes).toBe('2026-08');

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: fatura.data, parcelamento: { parcelas: 3, valorParcelaCent: 20000 },
        horizonte: '2027-12-31',
      });

      const faturas = (await db.lancamentos.toArray())
        .filter((l) => l.origem === 'cartao')
        .sort((a, b) => a.data.localeCompare(b.data));
      expect(faturas.map((l) => [l.faturaMes, l.valor, l.status])).toEqual([
        ['2026-08', 30000, 'efetivo'],   // o que foi realmente pago
        ['2026-09', 20000, 'previsto'],  // parcela 1
        ['2026-10', 20000, 'previsto'],  // parcela 2
        ['2026-11', 20000, 'previsto'],  // parcela 3
      ]);
    } finally { vi.useRealTimers(); }
  });

  it('parcelado: a parcela 1 cai na fatura seguinte (vencimento depois do fechamento)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      // fecha 10/07, vence 20/07
      const { cartao, fatura } = await comFatura(10, 20, 90000);
      expect(fatura.faturaMes).toBe('2026-07');

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-07',
        valorPagoCent: 30000, dataPagamento: fatura.data, parcelamento: { parcelas: 2, valorParcelaCent: 30000 },
        horizonte: '2027-12-31',
      });

      const faturas = (await db.lancamentos.toArray())
        .filter((l) => l.origem === 'cartao')
        .sort((a, b) => a.data.localeCompare(b.data));
      expect(faturas.map((l) => [l.faturaMes, l.valor, l.status])).toEqual([
        ['2026-07', 30000, 'efetivo'],
        ['2026-08', 30000, 'previsto'],
        ['2026-09', 30000, 'previsto'],
      ]);
    } finally { vi.useRealTimers(); }
  });

  it('o parcelamento vira compra na categoria reservada, com a descrição do mês da fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: fatura.data, parcelamento: { parcelas: 3, valorParcelaCent: 22000 },
        horizonte: '2027-12-31',
      });

      const atualizado = (await db.cartoes.get(cartao.id))!;
      expect(atualizado.categoriaParcelamentoId).toBeDefined();
      const categoria = await db.categoriasCartao.get(atualizado.categoriaParcelamentoId!);
      expect(categoria).toMatchObject({ nome: 'Parcelamento', arquivada: false });

      const parcelamento = (await db.comprasCartao.toArray())
        .find((c) => c.categoriaCartaoId === atualizado.categoriaParcelamentoId)!;
      expect(parcelamento).toMatchObject({
        data: '2026-07-28',      // o fechamento da fatura paga
        valorTotal: 66000,       // 3 × 220,00 — com os juros do banco embutidos
        parcelas: 3,
        descricao: 'Parcelamento da fatura de 08/2026',
      });
    } finally { vi.useRealTimers(); }
  });

  it('parcelar duas faturas reaproveita a mesma categoria reservada', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);
      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: fatura.data, parcelamento: { parcelas: 2, valorParcelaCent: 30000 },
        horizonte: '2027-12-31',
      });
      const setembro = (await db.lancamentos.toArray()).find((l) => l.faturaMes === '2026-09')!;
      await repo.registrarPagamentoFatura({
        lancamentoId: setembro.id, cartaoId: cartao.id, faturaMes: '2026-09',
        valorPagoCent: 10000, dataPagamento: setembro.data, parcelamento: { parcelas: 2, valorParcelaCent: 10000 },
        horizonte: '2027-12-31',
      });

      const reservadas = (await db.categoriasCartao.toArray()).filter((c) => c.nome === 'Parcelamento');
      expect(reservadas).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });

  it('pagar adiantado move a saída para o dia do pagamento, sem mexer no mês da fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);
      expect(fatura.data).toBe('2026-08-05'); // vencimento

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 90000, dataPagamento: '2026-07-28', // dez dias antes
        horizonte: '2027-12-31',
      });

      const depois = await db.lancamentos.get(fatura.id);
      expect(depois).toMatchObject({ status: 'efetivo', data: '2026-07-28', faturaMes: '2026-08' });
    } finally { vi.useRealTimers(); }
  });

  it('a data do pagamento não desloca as parcelas, que seguem o ciclo da fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: '2026-07-20', // pagou bem antes do vencimento
        parcelamento: { parcelas: 3, valorParcelaCent: 20000 },
        horizonte: '2027-12-31',
      });

      // as parcelas continuam nas faturas 09, 10 e 11 — quem manda nelas é o fechamento do
      // cartão, não o dia em que o usuário quitou a fatura anterior
      const faturas = (await db.lancamentos.toArray())
        .filter((l) => l.status === 'previsto')
        .sort((a, b) => a.data.localeCompare(b.data));
      expect(faturas.map((l) => [l.faturaMes, l.data, l.valor])).toEqual([
        ['2026-09', '2026-09-05', 20000],
        ['2026-10', '2026-10-05', 20000],
        ['2026-11', '2026-11-05', 20000],
      ]);
    } finally { vi.useRealTimers(); }
  });

  it('parcelar uma fatura já confirmada corrige o valor pago e cria as parcelas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, fatura } = await comFatura(28, 5, 90000);
      await repo.confirmarPendente(fatura.id); // confirmou pelo valor cheio, sem lembrar do parcelamento
      expect((await db.lancamentos.get(fatura.id))!.valor).toBe(90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: fatura.data, parcelamento: { parcelas: 3, valorParcelaCent: 20000 },
        horizonte: '2027-12-31',
      });

      expect(await db.lancamentos.get(fatura.id)).toMatchObject({ status: 'efetivo', valor: 30000 });
      const parcelas = (await db.lancamentos.toArray()).filter((l) => l.status === 'previsto' && l.origem === 'cartao');
      expect(parcelas.map((l) => l.faturaMes).sort()).toEqual(['2026-09', '2026-10', '2026-11']);
    } finally { vi.useRealTimers(); }
  });

  it('uma parcela só vira "Restante da fatura" e cai inteira na fatura seguinte', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      // fecha 28/07, vence 05/08
      const { cartao, fatura } = await comFatura(28, 5, 90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-08',
        valorPagoCent: 30000, dataPagamento: fatura.data,
        parcelamento: { parcelas: 1, valorParcelaCent: 64000 }, // 600,00 + 40,00 de juros
        horizonte: '2027-12-31',
      });

      const atualizado = (await db.cartoes.get(cartao.id))!;
      const restante = (await db.comprasCartao.toArray())
        .find((c) => c.categoriaCartaoId === atualizado.categoriaParcelamentoId)!;
      expect(restante).toMatchObject({
        data: '2026-07-28', valorTotal: 64000, parcelas: 1,
        descricao: 'Restante da fatura de 08/2026',
      });

      const faturas = (await db.lancamentos.toArray())
        .filter((l) => l.origem === 'cartao')
        .sort((a, b) => a.data.localeCompare(b.data));
      expect(faturas.map((l) => [l.faturaMes, l.valor, l.status])).toEqual([
        ['2026-08', 30000, 'efetivo'],
        ['2026-09', 64000, 'previsto'],
      ]);
    } finally { vi.useRealTimers(); }
  });
});

describe('bancos', () => {
  it('salvarBanco cria com saldo não informado e aparece em carregarTudo', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });

    expect(banco).toMatchObject({ nome: 'Banco Um', saldoDeclaradoCent: null, dataSaldoDeclarado: null });
    const dados = await repo.carregarTudo();
    expect(dados.bancos.map((b) => b.nome)).toEqual(['Banco Um']);
    expect(dados.config.mudancasDesdeBackup).toBe(true);
  });

  it('atualizarBanco grava o saldo informado com a data', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-08-05' });

    expect(await db.bancos.get(banco.id)).toMatchObject({
      saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-08-05',
    });
  });

  it('atualizarBanco grava a reserva em centavos e mantém o resto do banco', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-08-05' });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    const gravado = await db.bancos.get(banco.id);
    expect(gravado?.reservaCent).toBe(30000);
    expect(gravado?.saldoDeclaradoCent).toBe(50000);
    expect(gravado?.nome).toBe('Banco Um');
  });

  it('atualizarBanco sem reservaCent no patch não mexe na reserva', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { nome: 'Banco Dois' });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBe(30000);
  });

  it('atualizarBanco normaliza reserva zero e reserva nula para null', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { reservaCent: 0 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await repo.atualizarBanco(banco.id, { reservaCent: null });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
  });

  it('atualizarBanco recusa reserva negativa ou não inteira e não grava nada', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { reservaCent: 30000 });
    await expect(repo.atualizarBanco(banco.id, { reservaCent: -1 })).rejects.toThrow(/reserva/);
    await expect(repo.atualizarBanco(banco.id, { reservaCent: 10.5 })).rejects.toThrow(/reserva/);
    await expect(repo.atualizarBanco(banco.id, { reservaCent: Number.NaN })).rejects.toThrow(/reserva/);
    await expect(repo.atualizarBanco(banco.id, { nome: 'Outro', reservaCent: -5 })).rejects.toThrow(/reserva/);
    const gravado = await db.bancos.get(banco.id);
    expect(gravado?.reservaCent).toBe(30000);
    expect(gravado?.nome).toBe('Banco Um');
  });

  it('salvarBanco com um Banco inteiro normaliza a reserva zero para null', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.salvarBanco({ ...banco, reservaCent: 0 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBeNull();
    await repo.salvarBanco({ ...banco, reservaCent: 12345 });
    expect((await db.bancos.get(banco.id))?.reservaCent).toBe(12345);
    await expect(repo.salvarBanco({ ...banco, reservaCent: -3 })).rejects.toThrow(/reserva/);
  });

  it('excluirBanco limpa o bancoId dos cartões que apontavam para ele', async () => {
    const { box } = await boxECategoria();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const cartao = await repo.salvarCartao(
      { boxId: box.id, nome: 'Cartão', diaFechamento: 10, diaVencimento: 20 }, '2027-12-31',
    );
    await db.cartoes.update(cartao.id, { bancoId: banco.id });

    await repo.excluirBanco(banco.id);

    // cartão órfão apontando para banco inexistente é inconsistência silenciosa
    expect(await db.bancos.get(banco.id)).toBeUndefined();
    expect((await db.cartoes.get(cartao.id))?.bancoId).toBeUndefined();
  });

  it('excluirBanco não mexe em cartão de outro banco', async () => {
    const { box } = await boxECategoria();
    const alvo = await repo.salvarBanco({ boxId: box.id, nome: 'Alvo', ordem: 0 });
    const outro = await repo.salvarBanco({ boxId: box.id, nome: 'Outro', ordem: 1 });
    const cartao = await repo.salvarCartao(
      { boxId: box.id, nome: 'Cartão', diaFechamento: 10, diaVencimento: 20 }, '2027-12-31',
    );
    await db.cartoes.update(cartao.id, { bancoId: outro.id });

    await repo.excluirBanco(alvo.id);

    expect((await db.cartoes.get(cartao.id))?.bancoId).toBe(outro.id);
  });
});

describe('banco no lançamento', () => {
  async function boxComDoisBancos() {
    const { box, ganho, gasto } = await boxECategoria();
    const um = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const dois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    return { box, ganho, gasto, um, dois };
  }

  it('salvarLancamento grava o banco e atualizarLancamento troca', async () => {
    const { box, gasto, um, dois } = await boxComDoisBancos();
    const l = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-08-02', valor: 4290, status: 'efetivo', bancoId: um.id,
    });
    expect((await db.lancamentos.get(l.id))?.bancoId).toBe(um.id);

    await repo.atualizarLancamento(l.id, { bancoId: dois.id });

    expect((await db.lancamentos.get(l.id))?.bancoId).toBe(dois.id);
  });

  it('recorrência: os previstos herdam o banco da regra e o seguem', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { box, gasto, um, dois } = await boxComDoisBancos();
      const rec = await repo.salvarRecorrencia({
        boxId: box.id, categoriaId: gasto.id, valor: 5000, dataInicio: '2026-08-05',
        diaDoMes: 5, parcelas: 3, bancoId: um.id,
      }, '2026-12-31');
      const previstos = () => db.lancamentos.where('recorrenciaId').equals(rec.id).toArray();

      expect((await previstos()).map((l) => l.bancoId)).toEqual([um.id, um.id, um.id]);

      await repo.salvarRecorrencia({ ...rec, bancoId: dois.id }, '2026-12-31');
      expect((await previstos()).map((l) => l.bancoId)).toEqual([dois.id, dois.id, dois.id]);

      const semBanco = { ...rec };
      delete semBanco.bancoId;
      await repo.salvarRecorrencia(semBanco, '2026-12-31');
      expect((await previstos()).map((l) => l.bancoId)).toEqual([undefined, undefined, undefined]);
    } finally { vi.useRealTimers(); }
  });

  it('definirBancoPadrao marca um banco e desmarca os outros da mesma box', async () => {
    const { um, dois } = await boxComDoisBancos();
    const agora = agoraISO();
    const outraBox: Box = {
      id: novoId(), nome: 'ju', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora,
    };
    await repo.salvarBox(outraBox);
    const alheio = await repo.salvarBanco({ boxId: outraBox.id, nome: 'Banco Alheio', ordem: 0 });
    await db.bancos.update(alheio.id, { padrao: true });

    await repo.definirBancoPadrao(dois.id);
    expect((await db.bancos.get(dois.id))?.padrao).toBe(true);
    expect((await db.bancos.get(um.id))?.padrao).toBeFalsy();
    expect((await db.bancos.get(alheio.id))?.padrao).toBe(true);

    await repo.definirBancoPadrao(um.id);
    expect((await db.bancos.get(um.id))?.padrao).toBe(true);
    expect((await db.bancos.get(dois.id))?.padrao).toBe(false);
    expect((await db.bancos.get(alheio.id))?.padrao).toBe(true);
  });

  it('definirBancoPadrao recusa banco que não existe', async () => {
    await expect(repo.definirBancoPadrao('fantasma')).rejects.toThrow('Banco não encontrado.');
  });

  it('excluirBanco apaga o bancoId de lançamentos e recorrências, e só os dele', async () => {
    const { box, gasto, um, dois } = await boxComDoisBancos();
    const noUm = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-08-02', valor: 1000, status: 'efetivo', bancoId: um.id,
    });
    const noDois = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-08-02', valor: 1000, status: 'efetivo', bancoId: dois.id,
    });
    const rec = await repo.salvarRecorrencia({
      boxId: box.id, categoriaId: gasto.id, valor: 1000, dataInicio: '2099-01-01',
      diaDoMes: 1, parcelas: 1, bancoId: um.id,
    }, '2099-12-31');

    await repo.excluirBanco(um.id);

    expect((await db.lancamentos.get(noUm.id))?.bancoId).toBeUndefined();
    expect((await db.lancamentos.get(noDois.id))?.bancoId).toBe(dois.id);
    expect((await db.recorrencias.get(rec.id))?.bancoId).toBeUndefined();
    const previsto = (await db.lancamentos.where('recorrenciaId').equals(rec.id).toArray())[0];
    expect(previsto.bancoId).toBeUndefined();
  });
});

describe('banco da fatura do cartão', () => {
  async function cartaoComFatura(bancoDoCartao: 'um' | 'dois' | null) {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const um = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const dois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    const bancoId = bancoDoCartao === 'um' ? um.id : bancoDoCartao === 'dois' ? dois.id : undefined;
    const cartao = await repo.salvarCartao({
      boxId: box.id, nome: 'Cartão', diaFechamento: 28, diaVencimento: 5, ...(bancoId ? { bancoId } : {}),
    }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-05', valorTotal: 90000, parcelas: 1,
    }, '2027-12-31');
    const fatura = (await db.lancamentos.toArray()).find((l) => l.origem === 'cartao')!;
    return { um, dois, cartao, catCartao, fatura };
  }

  it('a fatura nova sai do banco do cartão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { dois, fatura } = await cartaoComFatura('dois');
      expect(fatura.bancoId).toBe(dois.id);
    } finally { vi.useRealTimers(); }
  });

  it('cartão sem banco usa o padrão da box e acompanha a troca do padrão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { um, dois, fatura } = await cartaoComFatura(null);
      expect(fatura.bancoId).toBe(um.id);

      await repo.definirBancoPadrao(dois.id);
      await repo.sincronizarCartoes('2027-12-31');

      expect((await db.lancamentos.get(fatura.id))?.bancoId).toBe(dois.id);
    } finally { vi.useRealTimers(); }
  });

  it('trocar o banco do cartão move só as faturas previstas, nunca as pagas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { um, dois, cartao, catCartao, fatura } = await cartaoComFatura('um');
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-05', valorTotal: 10000, parcelas: 1,
      }, '2027-12-31');
      await repo.confirmarPendente(fatura.id); // a fatura de 2026-08 vira efetiva

      await repo.salvarCartao({ ...cartao, bancoId: dois.id }, '2027-12-31');

      const faturas = (await db.lancamentos.toArray()).filter((l) => l.origem === 'cartao');
      const paga = faturas.find((l) => l.faturaMes === '2026-08')!;
      const prevista = faturas.find((l) => l.faturaMes === '2026-09')!;
      expect(paga).toMatchObject({ status: 'efetivo', bancoId: um.id });
      expect(prevista).toMatchObject({ status: 'previsto', bancoId: dois.id });
    } finally { vi.useRealTimers(); }
  });

  it('sincronizarCartoes é idempotente: não regrava alteradoEm nem bancoId se nada mudou', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { um, fatura } = await cartaoComFatura(null);
      expect(fatura.bancoId).toBe(um.id);

      // Lê o alteradoEm da fatura antes de re-sincronizar
      const faturaPrimeira = (await db.lancamentos.get(fatura.id))!;
      const alteradoEmPrimeiro = faturaPrimeira.alteradoEm;

      // Avança o relógio para que uma regravação indevida mude o alteradoEm
      vi.setSystemTime(new Date('2026-07-02T12:00:00'));

      // Re-sincroniza sem mudar nada
      await repo.sincronizarCartoes('2027-12-31');

      // Verifica que alteradoEm e bancoId não mudaram
      const faturaSegunda = (await db.lancamentos.get(fatura.id))!;
      expect(faturaSegunda.alteradoEm).toBe(alteradoEmPrimeiro);
      expect(faturaSegunda.bancoId).toBe(um.id);
    } finally { vi.useRealTimers(); }
  });
});

it('confirma um pendente com valor e data corrigidos', async () => {
  const { box, gasto } = await boxECategoria();
  const lanc = await repo.salvarLancamento({
    boxId: box.id, categoriaId: gasto.id, data: '2026-08-27', valor: 12000, status: 'previsto',
  });

  await repo.confirmarPendente(lanc.id, 13700, '2026-08-28');

  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.status).toBe('efetivo');
  expect(salvo?.valor).toBe(13700);
  expect(salvo?.data).toBe('2026-08-28');
});

it('confirma um pendente sem data corrigida e mantém a data do previsto', async () => {
  const { box, gasto } = await boxECategoria();
  const lanc = await repo.salvarLancamento({
    boxId: box.id, categoriaId: gasto.id, data: '2026-08-27', valor: 12000, status: 'previsto',
  });

  await repo.confirmarPendente(lanc.id, 13700);

  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.valor).toBe(13700);
  expect(salvo?.data).toBe('2026-08-27');
});

it('confirma um pendente só com data corrigida e mantém o valor do previsto', async () => {
  const { box, gasto } = await boxECategoria();
  const lanc = await repo.salvarLancamento({
    boxId: box.id, categoriaId: gasto.id, data: '2026-08-27', valor: 12000, status: 'previsto',
  });

  await repo.confirmarPendente(lanc.id, undefined, '2026-08-28');

  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.status).toBe('efetivo');
  expect(salvo?.valor).toBe(12000);
  expect(salvo?.data).toBe('2026-08-28');
});

it('carregarTudo devolve notasFiscais e substituirTudo as regrava', async () => {
  const agora = agoraISO();
  await db.notasFiscais.add({
    id: novoId(), compraCartaoId: 'c1', emitente: 'Mercado Exemplo LTDA',
    itens: [{ descricao: 'Produto A', valorCent: 1000 }], criadoEm: agora, alteradoEm: agora,
  });
  const dados = await repo.carregarTudo();
  expect(dados.notasFiscais).toHaveLength(1);

  await repo.substituirTudo({ ...dados, notasFiscais: [] });
  await expect(db.notasFiscais.count()).resolves.toBe(0);
});

async function compraComCartao() {
  const { box } = await boxECategoria();
  const cartao = await repo.salvarCartao({
    boxId: box.id, nome: 'cartão teste', diaFechamento: 20, diaVencimento: 27,
  }, '2027-12-31');
  const cat = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
  const compra = await repo.salvarCompraCartao({
    cartaoId: cartao.id, categoriaCartaoId: cat.id, data: '2026-07-05', valorTotal: 6240, parcelas: 1,
  }, '2027-12-31');
  return { compra };
}

async function montarCartaoComCategoria() {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cartao = await repo.salvarCartao({
    boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5,
  }, '2027-12-31');
  const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
  return { box, cartao, catCartao };
}

it('salvarNotaFiscal grava a nota e marca mudança desde backup', async () => {
  const { compra } = await compraComCartao();
  const nota = await repo.salvarNotaFiscal({
    compraCartaoId: compra.id, emitente: 'Mercado Exemplo LTDA', emissao: '2026-07-05',
    totalNotaCent: 6240, itens: [{ descricao: 'Produto A', valorCent: 1000 }],
  });
  expect(await db.notasFiscais.get(nota.id)).toMatchObject({ compraCartaoId: compra.id });
  expect((await db.config.get('config'))!.mudancasDesdeBackup).toBe(true);
});

it('anexar duas vezes deixa uma nota só: a última vence', async () => {
  const { compra } = await compraComCartao();
  await repo.salvarNotaFiscal({ compraCartaoId: compra.id, itens: [{ descricao: 'Produto A', valorCent: 1000 }] });
  await repo.salvarNotaFiscal({ compraCartaoId: compra.id, itens: [{ descricao: 'Produto B', valorCent: 2000 }] });
  const notas = await db.notasFiscais.where('compraCartaoId').equals(compra.id).toArray();
  expect(notas).toHaveLength(1);
  expect(notas[0].itens[0].descricao).toBe('Produto B');
});

it('excluirNotaFiscalDaCompra apaga a nota da compra', async () => {
  const { compra } = await compraComCartao();
  await repo.salvarNotaFiscal({ compraCartaoId: compra.id, itens: [] });
  await repo.excluirNotaFiscalDaCompra(compra.id);
  await expect(db.notasFiscais.where('compraCartaoId').equals(compra.id).count()).resolves.toBe(0);
});

it('excluirCompraCartao leva a nota fiscal junto', async () => {
  const { compra } = await compraComCartao();
  await repo.salvarNotaFiscal({ compraCartaoId: compra.id, itens: [] });
  await repo.excluirCompraCartao(compra.id, '2027-12-31');
  await expect(db.notasFiscais.count()).resolves.toBe(0);
});

it('excluirAssinatura remove as notas das compras futuras', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { cartao, catCartao } = await montarCartaoComCategoria();
    const ass = await repo.salvarAssinatura({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 4990,
      dataInicio: '2026-07-15', diaDoMes: 15, parcelas: null, descricao: 'Netflix',
    }, '2026-12-31');
    const compras = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
    expect(compras).toHaveLength(6); // materializadas de 07-15 até 12-15
    // Anexar nota a todas as compras futuras
    for (const compra of compras) {
      await repo.salvarNotaFiscal({
        compraCartaoId: compra.id,
        itens: [{ descricao: `Compra ${compra.data}`, valorCent: 1000 }],
      });
    }
    expect(await db.notasFiscais.count()).toBe(6);
    // Excluir a assinatura — deve remover as compras futuras E suas notas
    await repo.excluirAssinatura(ass.id, '2026-12-31');
    await expect(db.notasFiscais.count()).resolves.toBe(0);
  } finally { vi.useRealTimers(); }
});

it('re-materializar assinatura e remover ocorrência remove a nota', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { cartao, catCartao } = await montarCartaoComCategoria();
    const ass = await repo.salvarAssinatura({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, valor: 4990,
      dataInicio: '2026-07-15', diaDoMes: 15, parcelas: null, descricao: 'Netflix',
    }, '2026-12-31');
    const compras = await db.comprasCartao.where('recorrenciaCartaoId').equals(ass.id).toArray();
    // Anexar nota a uma compra futura específica
    const umaCompra = compras[2]; // terceira ocorrência (2026-09-15)
    await repo.salvarNotaFiscal({
      compraCartaoId: umaCompra.id,
      itens: [{ descricao: 'Streaming de setembro', valorCent: 4990 }],
    });
    expect(await db.notasFiscais.count()).toBe(1);
    // Editar assinatura para que ela termine antes dessa ocorrência
    // Mudando para diaDoMes 10 manterá só as de dias 10 de cada mês
    // As de dia 15 serão removidas
    await repo.salvarAssinatura({ ...ass, diaDoMes: 10 }, '2026-12-31');
    // A compra de 2026-09-15 deve ter sido removida, junto com sua nota
    const compraAindaExiste = await db.comprasCartao.get(umaCompra.id);
    expect(compraAindaExiste).toBeUndefined();
    await expect(db.notasFiscais.count()).resolves.toBe(0);
  } finally { vi.useRealTimers(); }
});

describe('AjusteFechamento', () => {
  it('salvarAjusteFechamento reclassifica a fatura; removerAjusteFechamento volta ao padrão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao(); // diaFechamento 28, diaVencimento 5
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-29',
        valorTotal: 5000, parcelas: 1,
      }, '2027-12-31');
      // sem ajuste: dia 29 já passou do fechamento (28) e a compra cai na fatura de 2026-09
      let previstos = (await db.lancamentos.toArray()).filter((l) => l.origem === 'cartao');
      expect(previstos.find((l) => l.faturaMes === '2026-09')?.valor).toBe(5000);
      expect(previstos.find((l) => l.faturaMes === '2026-08')).toBeUndefined();

      await repo.salvarAjusteFechamento(cartao.id, '2026-07', 30, '2027-12-31');
      previstos = (await db.lancamentos.toArray()).filter((l) => l.origem === 'cartao');
      expect(previstos.find((l) => l.faturaMes === '2026-08')?.valor).toBe(5000);
      expect(previstos.find((l) => l.faturaMes === '2026-09')).toBeUndefined();

      await repo.removerAjusteFechamento(cartao.id, '2026-07', '2027-12-31');
      previstos = (await db.lancamentos.toArray()).filter((l) => l.origem === 'cartao');
      expect(previstos.find((l) => l.faturaMes === '2026-09')?.valor).toBe(5000);
      expect(previstos.find((l) => l.faturaMes === '2026-08')).toBeUndefined();
    } finally { vi.useRealTimers(); }
  });

  it('sincronização depois do ajuste nunca reescreve um lançamento de fatura já efetivo', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao();
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-29',
        valorTotal: 5000, parcelas: 1,
      }, '2027-12-31');
      const previsto = (await db.lancamentos.toArray()).find((l) => l.faturaMes === '2026-09')!;
      await repo.atualizarLancamento(previsto.id, { status: 'efetivo' });

      await repo.salvarAjusteFechamento(cartao.id, '2026-07', 30, '2027-12-31');

      const efetivo = await db.lancamentos.get(previsto.id);
      expect(efetivo).toMatchObject({ status: 'efetivo', faturaMes: '2026-09', valor: 5000 });
    } finally { vi.useRealTimers(); }
  });

  it('carregarTudo devolve a tabela nova (vazia num banco novo)', async () => {
    const dados = await repo.carregarTudo();
    expect(dados.ajustesFechamento).toEqual([]);
  });

  it('registrarPagamentoFatura usa o fechamento ajustado como data do parcelamento (fechamento adiado)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      const { cartao, catCartao } = await montarCartao(); // diaFechamento 28, diaVencimento 5
      await repo.salvarCompraCartao({
        cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-08-05',
        valorTotal: 90000, parcelas: 1,
      }, '2027-12-31');
      // sem ajuste: compra de 05/08 fecha em 28/08 e cai na fatura de vencimento 2026-09
      // adia o fechamento de agosto/2026 de 28 para 30
      await repo.salvarAjusteFechamento(cartao.id, '2026-08', 30, '2027-12-31');
      const fatura = (await db.lancamentos.toArray())
        .find((l) => l.origem === 'cartao' && l.faturaMes === '2026-09')!;
      expect(fatura.valor).toBe(90000);

      await repo.registrarPagamentoFatura({
        lancamentoId: fatura.id, cartaoId: cartao.id, faturaMes: '2026-09',
        valorPagoCent: 30000, dataPagamento: fatura.data,
        parcelamento: { parcelas: 3, valorParcelaCent: 20000 },
        horizonte: '2027-12-31',
      });

      const parcelamento = (await db.comprasCartao.toArray())
        .find((c) => c.categoriaCartaoId !== catCartao.id)!;
      // fechamento ajustado (30), não o padrão do cartão (28)
      expect(parcelamento.data).toBe('2026-08-30');

      // consequência visível: a parcela 1 cai numa fatura futura, não de volta na que acabou
      // de ser paga (que já está efetiva e não pode mais ser tocada)
      const previstos = (await db.lancamentos.toArray())
        .filter((l) => l.status === 'previsto' && l.origem === 'cartao')
        .sort((a, b) => a.faturaMes!.localeCompare(b.faturaMes!));
      expect(previstos.map((l) => l.faturaMes)).toEqual(['2026-10', '2026-11', '2026-12']);
    } finally { vi.useRealTimers(); }
  });

  it('substituirTudo deduplica ajustes de fechamento do mesmo cartão e mês', async () => {
    const dados = await repo.carregarTudo();
    const base = { cartaoId: 'k1', mes: '2026-07', criadoEm: '2026-07-01' };
    await repo.substituirTudo({
      ...dados,
      ajustesFechamento: [
        { ...base, id: 'af1', diaFechamento: 28, alteradoEm: '2026-07-01' },
        { ...base, id: 'af2', diaFechamento: 30, alteradoEm: '2026-07-10' },
      ],
    });
    const depois = await db.ajustesFechamento.toArray();
    expect(depois.map((a) => a.id)).toEqual(['af2']);
    expect(depois[0].diaFechamento).toBe(30);
  });
});

describe('transferirEntreBancos', () => {
  it('cria as duas categorias ocultas e grava os dois lançamentos ligados, sem mexer no saldo informado', async () => {
    const { box } = await boxECategoria();
    const origem = await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    const destino = await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    await repo.atualizarBanco(origem.id, { saldoDeclaradoCent: 300000, dataSaldoDeclarado: '2026-07-01' });

    await repo.transferirEntreBancos(origem.id, destino.id, 50000, '2026-07-05');

    const boxAtualizado = await db.boxes.get(box.id);
    expect(boxAtualizado?.categoriaTransferenciaSaidaId).toBeTruthy();
    expect(boxAtualizado?.categoriaTransferenciaEntradaId).toBeTruthy();
    const catSaida = await db.categorias.get(boxAtualizado!.categoriaTransferenciaSaidaId!);
    const catEntrada = await db.categorias.get(boxAtualizado!.categoriaTransferenciaEntradaId!);
    expect(catSaida).toMatchObject({ nome: 'Transferência', tipo: 'gasto', boxId: box.id });
    expect(catEntrada).toMatchObject({ nome: 'Transferência', tipo: 'ganho', boxId: box.id });

    const pernas = (await db.lancamentos.toArray()).filter((l) => l.origem === 'transferencia');
    expect(pernas).toHaveLength(2);
    const saida = pernas.find((l) => l.bancoId === origem.id)!;
    const entrada = pernas.find((l) => l.bancoId === destino.id)!;
    expect(saida).toMatchObject({
      categoriaId: catSaida!.id, valor: 50000, data: '2026-07-05',
      status: 'efetivo', boxId: box.id, nota: 'Bradesco → Nubank',
    });
    expect(entrada).toMatchObject({
      categoriaId: catEntrada!.id, valor: 50000, data: '2026-07-05',
      status: 'efetivo', boxId: box.id, nota: 'Bradesco → Nubank',
    });
    expect(saida.transferenciaId).toBe(entrada.transferenciaId);

    // o saldo informado não é escrito: o saldo calculado conta as duas pernas (`domain/bancos.ts`)
    expect(await db.bancos.get(origem.id)).toMatchObject({ saldoDeclaradoCent: 300000, dataSaldoDeclarado: '2026-07-01' });
    expect(await db.bancos.get(destino.id)).toMatchObject({ saldoDeclaradoCent: null, dataSaldoDeclarado: null });
  });

  it('reaproveita as categorias ocultas já criadas nas transferências seguintes', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: box.id, nome: 'B', ordem: 1 });

    await repo.transferirEntreBancos(a.id, b.id, 10000, '2026-07-05');
    await repo.transferirEntreBancos(b.id, a.id, 5000, '2026-07-06');

    // 2 categorias de boxECategoria (ganho/gasto) + 2 ocultas de transferência, nunca mais
    expect(await db.categorias.count()).toBe(4);
  });

  it('não escreve saldo informado em banco que nunca foi informado', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: box.id, nome: 'B', ordem: 1 });

    await repo.transferirEntreBancos(a.id, b.id, 10000, '2026-07-05');

    expect((await db.bancos.get(a.id))?.saldoDeclaradoCent).toBeNull();
    expect((await db.bancos.get(b.id))?.saldoDeclaradoCent).toBeNull();
  });

  it('recusa origem igual a destino', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    await expect(repo.transferirEntreBancos(a.id, a.id, 10000, '2026-07-05')).rejects.toThrow();
  });

  it('recusa bancos de boxes diferentes', async () => {
    const { box } = await boxECategoria();
    const agora = agoraISO();
    const outraBox: Box = {
      id: novoId(), nome: 'ju', saldoInicial: 0, dataSaldoInicial: '2026-01-01',
      criadoEm: agora, alteradoEm: agora,
    };
    await repo.salvarBox(outraBox);
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: outraBox.id, nome: 'B', ordem: 0 });
    await expect(repo.transferirEntreBancos(a.id, b.id, 10000, '2026-07-05')).rejects.toThrow();
  });

  it('recusa valor zero ou negativo', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: box.id, nome: 'B', ordem: 1 });
    await expect(repo.transferirEntreBancos(a.id, b.id, 0, '2026-07-05')).rejects.toThrow();
    await expect(repo.transferirEntreBancos(a.id, b.id, -100, '2026-07-05')).rejects.toThrow();
  });
});

describe('excluirTransferencia', () => {
  it('apaga as duas pernas', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: box.id, nome: 'B', ordem: 1 });
    await repo.transferirEntreBancos(a.id, b.id, 10000, '2026-07-05');
    const perna = (await db.lancamentos.toArray()).find((l) => l.origem === 'transferencia')!;

    await repo.excluirTransferencia(perna.transferenciaId!);

    expect((await db.lancamentos.toArray()).filter((l) => l.origem === 'transferencia')).toHaveLength(0);
    expect((await db.bancos.get(a.id))?.saldoDeclaradoCent).toBeNull();
    expect((await db.bancos.get(b.id))?.saldoDeclaradoCent).toBeNull();
  });

  it('não mexe em outra transferência', async () => {
    const { box } = await boxECategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'A', ordem: 0 });
    const b = await repo.salvarBanco({ boxId: box.id, nome: 'B', ordem: 1 });
    await repo.transferirEntreBancos(a.id, b.id, 10000, '2026-07-05');
    await repo.transferirEntreBancos(a.id, b.id, 20000, '2026-07-06');
    const primeira = (await db.lancamentos.toArray()).find((l) => l.origem === 'transferencia')!;

    await repo.excluirTransferencia(primeira.transferenciaId!);

    expect((await db.lancamentos.toArray()).filter((l) => l.origem === 'transferencia')).toHaveLength(2);
  });
});

describe('lançamento de cenário nunca é efetivo', () => {
  async function lancDeCenario() {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'b', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'c', tipo: 'gasto', ordem: 0 });
    const cenario = { id: novoId(), nome: 'e se', ligado: true, criadoEm: agora, alteradoEm: agora };
    await repo.salvarCenario(cenario);
    const lanc = await repo.salvarLancamento({
      boxId: box.id, categoriaId: cat.id, data: '2026-10-10', valor: 5000, status: 'previsto', cenarioId: cenario.id,
    });
    return { box, cat, lanc };
  }

  it('confirmarPendente recusa e não grava', async () => {
    const { lanc } = await lancDeCenario();
    await expect(repo.confirmarPendente(lanc.id)).rejects.toThrow(/cenário/);
    expect((await db.lancamentos.get(lanc.id))?.status).toBe('previsto');
  });

  it('atualizarLancamento recusa status efetivo, mas aceita editar o resto', async () => {
    const { lanc } = await lancDeCenario();
    await expect(repo.atualizarLancamento(lanc.id, { status: 'efetivo' })).rejects.toThrow(/cenário/);
    await repo.atualizarLancamento(lanc.id, { valor: 7000 });
    expect((await db.lancamentos.get(lanc.id))?.valor).toBe(7000);
  });

  it('salvarLancamento recusa criar lançamento de cenário já efetivo', async () => {
    const { box, cat } = await lancDeCenario();
    await expect(repo.salvarLancamento({
      boxId: box.id, categoriaId: cat.id, data: '2026-10-10', valor: 1, status: 'efetivo', cenarioId: 'x',
    })).rejects.toThrow(/cenário/);
  });

  it('lançamento comum continua confirmando', async () => {
    const { box, cat } = await lancDeCenario();
    const comum = await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-10-10', valor: 1, status: 'previsto' });
    await repo.confirmarPendente(comum.id);
    expect((await db.lancamentos.get(comum.id))?.status).toBe('efetivo');
  });
});

describe('modos de uso', () => {
  const vazio = () => Promise.all(db.tables.map((t) => t.clear()));
  const TELAS = ['hoje', 'fluxo', 'cartao', 'analises', 'lancar'] as const;

  it('banco vazio: carregarTudo grava todos os modos como simples (instalação nova)', async () => {
    await vazio();
    const dados = await repo.carregarTudo();
    expect(Object.keys(dados.config.modos ?? {}).sort()).toEqual([...TELAS].sort());
    for (const t of TELAS) expect(dados.config.modos?.[t]).toBe('simples');
  });

  it('config existente sem modos: carregarTudo não grava modos', async () => {
    await vazio();
    await db.config.put({
      id: 'config', boxPadraoId: null, ultimoBackupEm: null, mudancasDesdeBackup: false,
      horizonteProjecao: '2099-12-31',
    });
    const dados = await repo.carregarTudo();
    expect(dados.config.modos).toBeUndefined();
    expect((await db.config.get('config'))?.modos).toBeUndefined();
  });

  it('salvarModo numa config sem modos completa as cinco chaves e não marca mudança', async () => {
    await vazio();
    await db.config.put({
      id: 'config', boxPadraoId: null, ultimoBackupEm: null, mudancasDesdeBackup: false,
      horizonteProjecao: '2099-12-31',
    });
    await repo.salvarModo('cartao', 'simples');
    const cfg = await db.config.get('config');
    expect(cfg?.modos).toEqual({
      hoje: 'avancado', fluxo: 'avancado', cartao: 'simples', analises: 'avancado', lancar: 'avancado',
    });
    expect(cfg?.mudancasDesdeBackup).toBe(false);
  });

  it('salvarModo sem config existente cria a config', async () => {
    await vazio();
    await repo.salvarModo('hoje', 'simples');
    const cfg = await db.config.get('config');
    expect(cfg?.modos?.hoje).toBe('simples');
    expect(cfg?.modos?.fluxo).toBe('avancado');
  });

  it('salvarModo duas vezes na mesma tela não muda as outras', async () => {
    await repo.salvarModo('fluxo', 'simples');
    await repo.salvarModo('fluxo', 'simples');
    await repo.salvarModo('fluxo', 'avancado');
    await repo.salvarModo('fluxo', 'simples');
    const cfg = await db.config.get('config');
    expect(cfg?.modos).toEqual({
      hoje: 'avancado', fluxo: 'simples', cartao: 'avancado', analises: 'avancado', lancar: 'avancado',
    });
  });

  it('limparSimulacoesRapidas apaga só as simulações rápidas e seus itens', async () => {
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    const rapida = { id: novoId(), nome: repo.NOME_SIMULACAO_RAPIDA, ligado: false, rascunho: true as const, criadoEm: agora, alteradoEm: agora };
    const outra = { id: novoId(), nome: 'Reforma', ligado: true, criadoEm: agora, alteradoEm: agora };
    // do usuário, no Avançado, com o mesmo nome do rascunho: não pode ser apagado
    const homonimo = { id: novoId(), nome: repo.NOME_SIMULACAO_RAPIDA, ligado: true, criadoEm: agora, alteradoEm: agora };
    await repo.salvarCenario(rapida);
    await repo.salvarCenario(outra);
    await repo.salvarCenario(homonimo);
    for (const c of [rapida, outra, homonimo]) {
      await repo.salvarLancamento({
        boxId: box.id, categoriaId: gasto.id, data: '2027-01-10', valor: 5000,
        status: 'previsto', cenarioId: c.id,
      });
    }
    await repo.limparSimulacoesRapidas();
    expect((await db.cenarios.toArray()).map((c) => c.id).sort()).toEqual([outra.id, homonimo.id].sort());
    const restantes = await db.lancamentos.toArray();
    expect(restantes.map((l) => l.cenarioId).sort()).toEqual([outra.id, homonimo.id].sort());
  });

  it('limparSimulacoesRapidas sem nenhuma simulação não faz nada', async () => {
    await expect(repo.limparSimulacoesRapidas()).resolves.toBeUndefined();
  });

  it('limparSimulacoesRapidas não marca mudança desde backup', async () => {
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    const rapida = { id: novoId(), nome: repo.NOME_SIMULACAO_RAPIDA, ligado: false, rascunho: true as const, criadoEm: agora, alteradoEm: agora };
    // Grava cenário diretamente no banco, sem marcar mudança
    await db.cenarios.add(rapida);
    await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2027-01-10', valor: 5000, status: 'previsto', cenarioId: rapida.id,
    });
    // Reseta o marcador de mudança após salvarLancamento
    await db.config.update('config', { mudancasDesdeBackup: false });
    let cfg = await db.config.get('config');
    expect(cfg?.mudancasDesdeBackup).toBe(false);
    await repo.limparSimulacoesRapidas();
    cfg = await db.config.get('config');
    expect(cfg?.mudancasDesdeBackup).toBe(false);
  });

  it('excluirCenario comum marca mudança desde backup', async () => {
    const { box, gasto } = await boxECategoria();
    const agora = agoraISO();
    const cenario = { id: novoId(), nome: 'Teste', ligado: true, criadoEm: agora, alteradoEm: agora };
    // Grava cenário diretamente no banco, sem marcar mudança
    await db.cenarios.add(cenario);
    await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2027-01-10', valor: 5000, status: 'previsto', cenarioId: cenario.id,
    });
    // Reseta o marcador de mudança após salvarLancamento
    await db.config.update('config', { mudancasDesdeBackup: false });
    let cfg = await db.config.get('config');
    expect(cfg?.mudancasDesdeBackup).toBe(false);
    await repo.excluirCenario(cenario.id);
    cfg = await db.config.get('config');
    expect(cfg?.mudancasDesdeBackup).toBe(true);
  });

  it('salvarModo simultâneo em duas telas é atômico', async () => {
    await vazio();
    await Promise.all([
      repo.salvarModo('hoje', 'simples'),
      repo.salvarModo('fluxo', 'simples'),
    ]);
    const cfg = await db.config.get('config');
    expect(cfg?.modos?.hoje).toBe('simples');
    expect(cfg?.modos?.fluxo).toBe('simples');
    expect(cfg?.modos?.cartao).toBe('avancado');
    expect(cfg?.modos?.analises).toBe('avancado');
    expect(cfg?.modos?.lancar).toBe('avancado');
  });

  const criarBox = async (id: string, nome = id) => {
    const agora = '2026-01-01T00:00:00.000Z';
    await repo.salvarBox({ id, nome, saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora });
  };

  it('salvarModoBox grava as cinco telas na box, herdando o global nas outras', async () => {
    await vazio();
    await db.config.put({
      id: 'config', boxPadraoId: null, ultimoBackupEm: null, mudancasDesdeBackup: false,
      horizonteProjecao: '2099-12-31', modos: { fluxo: 'simples' },
    });
    await criarBox('b1');
    await repo.salvarModoBox('b1', 'hoje', 'simples');
    expect((await db.boxes.get('b1'))?.modos).toEqual({
      hoje: 'simples', fluxo: 'simples', cartao: 'avancado', analises: 'avancado', lancar: 'avancado',
    });
  });

  it('salvarModoBox não muda o global nem outra box', async () => {
    await vazio();
    await criarBox('b1');
    await criarBox('b2');
    await repo.salvarModoBox('b1', 'hoje', 'simples');
    expect((await db.boxes.get('b2'))?.modos).toBeUndefined();
    expect((await db.config.get('config'))?.modos?.hoje).not.toBe('simples');
  });

  it('salvarModoBox depois de mudar o global não altera a box que já tem modos', async () => {
    await vazio();
    await criarBox('b1');
    await repo.salvarModoBox('b1', 'hoje', 'simples');
    await repo.salvarModo('cartao', 'simples');
    expect((await db.boxes.get('b1'))?.modos?.cartao).toBe('avancado');
  });

  it('salvarModoBox não muda alteradoEm nem marca mudança de backup', async () => {
    await vazio();
    await criarBox('b1');
    const antes = (await db.boxes.get('b1'))?.alteradoEm; // salvarBox carimba alteradoEm com a hora atual
    await db.config.put({
      id: 'config', boxPadraoId: null, ultimoBackupEm: null, mudancasDesdeBackup: false,
      horizonteProjecao: '2099-12-31',
    });
    await repo.salvarModoBox('b1', 'hoje', 'simples');
    expect((await db.boxes.get('b1'))?.alteradoEm).toBe(antes);
    expect((await db.config.get('config'))?.mudancasDesdeBackup).toBe(false);
  });

  it('salvarModoBox simultâneo em duas telas da mesma box é atômico', async () => {
    await vazio();
    await criarBox('b1');
    await Promise.all([repo.salvarModoBox('b1', 'hoje', 'simples'), repo.salvarModoBox('b1', 'fluxo', 'simples')]);
    const m = (await db.boxes.get('b1'))?.modos;
    expect(m?.hoje).toBe('simples');
    expect(m?.fluxo).toBe('simples');
    expect(m?.cartao).toBe('avancado');
  });

  it('salvarModoBox numa box que não existe lança erro em português', async () => {
    await vazio();
    await expect(repo.salvarModoBox('nao-existe', 'hoje', 'simples')).rejects.toThrow('Box não encontrada.');
  });

  it('salvarBox com a box lida preserva o modos', async () => {
    await vazio();
    await criarBox('b1');
    await repo.salvarModoBox('b1', 'hoje', 'simples');
    const box = (await db.boxes.get('b1'))!;
    await repo.salvarBox({ ...box, nome: 'renomeada' });
    expect((await db.boxes.get('b1'))?.modos?.hoje).toBe('simples');
  });

  it('substituirTudo traz o modos das boxes do backup', async () => {
    await vazio();
    const atuais = await repo.carregarTudo();
    const agora = '2026-01-01T00:00:00.000Z';
    await repo.substituirTudo({
      ...atuais,
      boxes: [{
        id: 'b1', nome: 'b1', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora,
        modos: { hoje: 'simples' },
      }],
    });
    expect((await db.boxes.get('b1'))?.modos).toEqual({ hoje: 'simples' });
  });
});

describe('rascunho de simulação rápida não marca "mudanças sem backup"', () => {
  const mudancas = async () => (await db.config.get('config'))?.mudancasDesdeBackup;
  async function zerar() { await db.config.update('config', { mudancasDesdeBackup: false }); }
  const cenario = (extra: Partial<import('../domain/types').Cenario> = {}) => {
    const agora = agoraISO();
    return { id: novoId(), nome: 'Teste', ligado: false, criadoEm: agora, alteradoEm: agora, ...extra };
  };

  it('salvar o cenário rascunho não marca; o cenário comum marca', async () => {
    await boxECategoria();
    await zerar();
    await repo.salvarCenario(cenario({ rascunho: true }));
    expect(await mudancas()).toBe(false);
    await repo.salvarCenario(cenario());
    expect(await mudancas()).toBe(true);
  });

  it('item de lançamento do rascunho não marca; o de um cenário comum marca', async () => {
    const { box, gasto } = await boxECategoria();
    const rascunho = cenario({ rascunho: true });
    const comum = cenario();
    await repo.salvarCenario(rascunho);
    await repo.salvarCenario(comum);
    await zerar();
    await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2027-01-10', valor: 5000, status: 'previsto', cenarioId: rascunho.id });
    expect(await mudancas()).toBe(false);
    await repo.salvarLancamento({ boxId: box.id, categoriaId: gasto.id, data: '2027-01-10', valor: 5000, status: 'previsto', cenarioId: comum.id });
    expect(await mudancas()).toBe(true);
  });

  it('item de recorrência do rascunho não marca; o de um cenário comum marca', async () => {
    const { box, gasto } = await boxECategoria();
    const rascunho = cenario({ rascunho: true });
    const comum = cenario();
    await repo.salvarCenario(rascunho);
    await repo.salvarCenario(comum);
    await zerar();
    const base = { boxId: box.id, categoriaId: gasto.id, dataInicio: '2027-01-10', diaDoMes: 10, valor: 5000, parcelas: 3 };
    await repo.salvarRecorrencia({ ...base, cenarioId: rascunho.id }, '2027-12-31');
    expect(await mudancas()).toBe(false);
    await repo.salvarRecorrencia({ ...base, cenarioId: comum.id }, '2027-12-31');
    expect(await mudancas()).toBe(true);
  });

  it('excluir o rascunho não marca; excluir um cenário comum marca', async () => {
    await boxECategoria();
    const rascunho = cenario({ rascunho: true });
    const comum = cenario();
    await repo.salvarCenario(rascunho);
    await repo.salvarCenario(comum);
    await zerar();
    await repo.excluirCenario(rascunho.id);
    expect(await mudancas()).toBe(false);
    await repo.excluirCenario(comum.id);
    expect(await mudancas()).toBe(true);
  });

  it('guardar o rascunho (tira a marca de rascunho) conta como mudança', async () => {
    await boxECategoria();
    const r = cenario({ rascunho: true });
    await repo.salvarCenario(r);
    await zerar();
    const { rascunho: _r, ...guardado } = r;
    await repo.salvarCenario({ ...guardado, nome: 'Simulação de 15/09' });
    expect(await mudancas()).toBe(true);
  });
});

describe('unificarCasasDuplicadas', () => {
  const caixa = (id: string, criadoEm: string, nome = 'casa') => ({ id, nome, saldoInicial: null, dataSaldoInicial: null, criadoEm, alteradoEm: criadoEm });
  const pessoa = (id: string) => ({ id, nome: 'ana', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: '2026-01-01T00:00:00Z', alteradoEm: '2026-01-01T00:00:00Z' });

  async function duasCasas() {
    await repo.salvarBox(caixa('casa-1', '2026-02-01T00:00:00Z'));
    await repo.salvarBox(caixa('casa-2', '2026-03-01T00:00:00Z'));
    await repo.salvarBox(pessoa('ana'));
    const velha = await repo.salvarCategoria({ boxId: 'casa-2', nome: 'Moradia', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: 'casa-2', categoriaId: velha.id, data: '2026-04-01', valor: 1000, status: 'efetivo' });
    await repo.salvarLancamento({ boxId: 'casa-1', categoriaId: velha.id, data: '2026-04-02', valor: 2000, status: 'efetivo' });
    await repo.salvarBanco({ boxId: 'casa-2', nome: 'Banco', ordem: 0 });
    await db.config.update('config', { mudancasDesdeBackup: false, boxPadraoId: 'casa-2' });
    return velha;
  }

  it('sem casa duplicada, não faz nada e não marca mudança', async () => {
    await repo.salvarBox(caixa('casa-1', '2026-02-01T00:00:00Z'));
    await db.config.update('config', { mudancasDesdeBackup: false });
    expect(await repo.unificarCasasDuplicadas()).toBe(false);
    expect((await db.config.get('config'))?.mudancasDesdeBackup).toBe(false);
    expect(await db.boxes.count()).toBe(1);
  });

  it('junta as casas na criada primeiro e aponta tudo para ela', async () => {
    const cat = await duasCasas();
    expect(await repo.unificarCasasDuplicadas()).toBe(true);
    const boxes = await db.boxes.toArray();
    expect(boxes.filter((b) => b.nome === 'casa').map((b) => b.id)).toEqual(['casa-1']);
    expect(boxes.map((b) => b.id).sort()).toEqual(['ana', 'casa-1']);
    expect((await db.categorias.get(cat.id))?.boxId).toBe('casa-1');
    expect((await db.lancamentos.toArray()).every((l) => l.boxId === 'casa-1')).toBe(true);
    expect((await db.bancos.toArray())[0].boxId).toBe('casa-1');
    expect((await db.config.get('config'))?.boxPadraoId).toBe('casa-1');
    expect((await db.config.get('config'))?.mudancasDesdeBackup).toBe(true);
  });

  it('nenhum registro fica apontando para uma box que não existe', async () => {
    await duasCasas();
    await repo.unificarCasasDuplicadas();
    const ids = new Set((await db.boxes.toArray()).map((b) => b.id));
    expect((await db.lancamentos.toArray()).every((l) => ids.has(l.boxId))).toBe(true);
    expect((await db.categorias.toArray()).every((c) => ids.has(c.boxId))).toBe(true);
    expect((await db.bancos.toArray()).every((b) => ids.has(b.boxId))).toBe(true);
  });

  it('o escopo de um cenário da casa que sai passa para a casa que fica', async () => {
    await duasCasas();
    const agora = agoraISO();
    await repo.salvarCenario({ id: novoId(), nome: 'Hipótese', ligado: false, escopo: 'casa-2', criadoEm: agora, alteradoEm: agora });
    await repo.unificarCasasDuplicadas();
    expect((await db.cenarios.toArray())[0].escopo).toBe('casa-1');
  });

  it('é idempotente: a segunda chamada não faz nada', async () => {
    await duasCasas();
    expect(await repo.unificarCasasDuplicadas()).toBe(true);
    await db.config.update('config', { mudancasDesdeBackup: false });
    expect(await repo.unificarCasasDuplicadas()).toBe(false);
    expect((await db.config.get('config'))?.mudancasDesdeBackup).toBe(false);
  });

  it('com três casas, fica uma só', async () => {
    await repo.salvarBox(caixa('c3', '2026-05-01T00:00:00Z'));
    await repo.salvarBox(caixa('c1', '2026-02-01T00:00:00Z'));
    await repo.salvarBox(caixa('c2', '2026-03-01T00:00:00Z'));
    await repo.unificarCasasDuplicadas();
    expect((await db.boxes.toArray()).map((b) => b.id)).toEqual(['c1']);
  });

  it('box de outro nome, mesmo parecido, não é tocada', async () => {
    await repo.salvarBox(caixa('c1', '2026-02-01T00:00:00Z'));
    await repo.salvarBox(caixa('x1', '2026-03-01T00:00:00Z', 'Casa'));
    await repo.salvarBox(caixa('x2', '2026-03-01T00:00:00Z', 'casa nova'));
    expect(await repo.unificarCasasDuplicadas()).toBe(false);
    expect(await db.boxes.count()).toBe(3);
  });

  it('os registros que mudaram de box ganham alteradoEm novo, para um backup antigo não desfazer a união', async () => {
    const cat = await duasCasas();
    const antes = (await db.categorias.get(cat.id))!.alteradoEm;
    await new Promise((r) => setTimeout(r, 5));
    await repo.unificarCasasDuplicadas();
    expect((await db.categorias.get(cat.id))!.alteradoEm > antes).toBe(true);
  });
});

describe('transferirEntreBoxes', () => {
  async function duasBoxes() {
    const agora = agoraISO();
    const ana: Box = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const caio: Box = { id: novoId(), nome: 'caio', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(caio);
    return { ana, caio };
  }

  it('grava uma perna em cada box, ligadas, com banco e nota de cada ponta', async () => {
    const { ana, caio } = await duasBoxes();
    const azul = await repo.salvarBanco({ boxId: ana.id, nome: 'Azul', ordem: 0 });
    const verde = await repo.salvarBanco({ boxId: caio.id, nome: 'Verde', ordem: 0 });

    await repo.transferirEntreBoxes({ boxId: ana.id, bancoId: azul.id }, { boxId: caio.id, bancoId: verde.id }, 30000, '2026-07-05');

    const pernas = (await db.lancamentos.toArray()).filter((l) => l.origem === 'transferencia');
    expect(pernas).toHaveLength(2);
    const saida = pernas.find((l) => l.boxId === ana.id)!;
    const entrada = pernas.find((l) => l.boxId === caio.id)!;
    const anaAtual = (await db.boxes.get(ana.id))!;
    const caioAtual = (await db.boxes.get(caio.id))!;
    expect(saida).toMatchObject({ valor: 30000, data: '2026-07-05', status: 'efetivo', bancoId: azul.id, categoriaId: anaAtual.categoriaTransferenciaSaidaId, nota: 'ana · Azul → caio · Verde' });
    expect(entrada).toMatchObject({ valor: 30000, bancoId: verde.id, categoriaId: caioAtual.categoriaTransferenciaEntradaId, nota: 'ana · Azul → caio · Verde' });
    expect(saida.transferenciaId).toBeTruthy();
    expect(saida.transferenciaId).toBe(entrada.transferenciaId);
    expect((await db.categorias.get(anaAtual.categoriaTransferenciaSaidaId!))?.tipo).toBe('gasto');
    expect((await db.categorias.get(caioAtual.categoriaTransferenciaEntradaId!))?.tipo).toBe('ganho');
    // cada box só ganha a categoria da sua ponta
    expect(anaAtual.categoriaTransferenciaEntradaId).toBeUndefined();
    expect(caioAtual.categoriaTransferenciaSaidaId).toBeUndefined();
  });

  it('box sem bancos: perna sem banco e nota só com o nome da box', async () => {
    const { ana, caio } = await duasBoxes();
    await repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, 10000, '2026-07-05');
    const pernas = (await db.lancamentos.toArray()).filter((l) => l.origem === 'transferencia');
    expect(pernas.map((l) => l.bancoId)).toEqual([undefined, undefined]);
    expect(pernas[0].nota).toBe('ana → caio');
  });

  it('reaproveita as categorias ocultas e a soma das pernas é zero para a casa', async () => {
    const { ana, caio } = await duasBoxes();
    await repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, 10000, '2026-07-05');
    await repo.transferirEntreBoxes({ boxId: caio.id }, { boxId: ana.id }, 2500, '2026-07-06');
    // 2 categorias ocultas por box usada: ana (saída + entrada) e caio (entrada + saída)
    expect(await db.categorias.count()).toBe(4);
    const tipos = new Map((await db.categorias.toArray()).map((c) => [c.id, c.tipo]));
    const soma = (await db.lancamentos.toArray()).reduce((s, l) => s + (tipos.get(l.categoriaId) === 'ganho' ? l.valor : -l.valor), 0);
    expect(soma).toBe(0);
  });

  it('recusa mesma box, valor inválido, box sem saldo próprio e box inexistente', async () => {
    const { ana, caio } = await duasBoxes();
    const agora = agoraISO();
    const casa: Box = { id: novoId(), nome: 'casa', saldoInicial: null, dataSaldoInicial: null, criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(casa);
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: ana.id }, 100, '2026-07-05')).rejects.toThrow();
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, 0, '2026-07-05')).rejects.toThrow();
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, -5, '2026-07-05')).rejects.toThrow();
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: casa.id }, 100, '2026-07-05')).rejects.toThrow();
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: 'x' }, 100, '2026-07-05')).rejects.toThrow();
    expect(await db.lancamentos.count()).toBe(0);
  });

  it('exige banco quando a box tem bancos, recusa banco de outra box e banco em box sem bancos', async () => {
    const { ana, caio } = await duasBoxes();
    const azul = await repo.salvarBanco({ boxId: ana.id, nome: 'Azul', ordem: 0 });
    await expect(repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, 100, '2026-07-05')).rejects.toThrow('Escolha o banco.');
    await expect(repo.transferirEntreBoxes({ boxId: caio.id, bancoId: azul.id }, { boxId: ana.id, bancoId: azul.id }, 100, '2026-07-05')).rejects.toThrow('Esta box não tem bancos.');
    await expect(repo.transferirEntreBoxes({ boxId: ana.id, bancoId: 'x' }, { boxId: caio.id }, 100, '2026-07-05')).rejects.toThrow('Banco não encontrado.');
    expect(await db.lancamentos.count()).toBe(0);
    expect(await db.categorias.count()).toBe(0);
  });

  it('excluirTransferencia apaga as duas pernas, uma em cada box', async () => {
    const { ana, caio } = await duasBoxes();
    await repo.transferirEntreBoxes({ boxId: ana.id }, { boxId: caio.id }, 10000, '2026-07-05');
    const id = (await db.lancamentos.toArray())[0].transferenciaId!;
    await repo.excluirTransferencia(id);
    expect(await db.lancamentos.count()).toBe(0);
  });
});

describe('cnpjsCategoria', () => {
  it('salvarCnpjCategoria mantém uma raiz por registro e troca a categoria', async () => {
    await repo.salvarCnpjCategoria('11222333', { id: 'c1', nome: 'Mercado' });
    await repo.salvarCnpjCategoria('11222333', { id: 'c2', nome: 'Lazer' });
    const todos = await db.cnpjsCategoria.toArray();
    expect(todos).toHaveLength(1);
    expect(todos[0]).toMatchObject({ raiz: '11222333', categoriaCartaoId: 'c2', categoriaNome: 'Lazer' });
  });

  it('salvar a mesma categoria de novo não regrava nem marca mudança', async () => {
    await repo.salvarCnpjCategoria('11222333', { id: 'c1', nome: 'Mercado' });
    const [antes] = await db.cnpjsCategoria.toArray();
    await repo.salvarCnpjCategoria('11222333', { id: 'c1', nome: 'Mercado' });
    const [depois] = await db.cnpjsCategoria.toArray();
    expect(depois).toEqual(antes);
  });

  it('carregarTudo devolve e substituirTudo regrava deduplicando por raiz', async () => {
    await repo.salvarCnpjCategoria('11222333', { id: 'c1', nome: 'Mercado' });
    const dados = await repo.carregarTudo();
    expect(dados.cnpjsCategoria).toHaveLength(1);
    const dup = { ...dados.cnpjsCategoria[0], id: 'outro', alteradoEm: '2999-01-01T00:00:00.000Z', categoriaNome: 'Novo' };
    await repo.substituirTudo({ ...dados, cnpjsCategoria: [...dados.cnpjsCategoria, dup] });
    const volta = await db.cnpjsCategoria.toArray();
    expect(volta).toHaveLength(1);
    expect(volta[0].categoriaNome).toBe('Novo');
  });

  it('excluirCnpjCategoria remove o registro', async () => {
    await repo.salvarCnpjCategoria('11222333', { id: 'c1', nome: 'Mercado' });
    const [r] = await db.cnpjsCategoria.toArray();
    await repo.excluirCnpjCategoria(r.id);
    await expect(db.cnpjsCategoria.count()).resolves.toBe(0);
  });
});

describe('restaurarLancamento', () => {
  it('devolve o lançamento excluído, idêntico e com o mesmo id', async () => {
    const { box, gasto } = await boxECategoria();
    const original = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-07-05', valor: 5000, nota: 'feira', status: 'efetivo',
    });

    await repo.excluirLancamento(original.id);
    expect(await db.lancamentos.get(original.id)).toBeUndefined();

    await repo.restaurarLancamento(original);

    expect(await db.lancamentos.get(original.id)).toEqual(original);
    expect(await db.lancamentos.count()).toBe(1);
  });

  it('restaurar duas vezes não duplica', async () => {
    const { box, gasto } = await boxECategoria();
    const original = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-07-05', valor: 5000, status: 'previsto',
    });
    await repo.excluirLancamento(original.id);

    await repo.restaurarLancamento(original);
    await repo.restaurarLancamento(original);

    expect(await db.lancamentos.count()).toBe(1);
  });

  it('restaurar um lançamento que ainda existe só regrava, sem duplicar', async () => {
    const { box, gasto } = await boxECategoria();
    const original = await repo.salvarLancamento({
      boxId: box.id, categoriaId: gasto.id, data: '2026-07-05', valor: 5000, status: 'previsto',
    });

    await repo.restaurarLancamento(original);

    expect(await db.lancamentos.count()).toBe(1);
    expect(await db.lancamentos.get(original.id)).toEqual(original);
  });

  it('recusa lançamento efetivo de cenário', async () => {
    const agora = agoraISO();
    const falso = {
      id: novoId(), boxId: novoId(), categoriaId: novoId(), data: '2026-07-05', valor: 5000,
      status: 'efetivo' as const, origem: 'manual' as const, cenarioId: novoId(), criadoEm: agora, alteradoEm: agora,
    };

    await expect(repo.restaurarLancamento(falso)).rejects.toThrow();
    expect(await db.lancamentos.count()).toBe(0);
  });
});
