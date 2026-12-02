import 'fake-indexeddb/auto';
import { limparDb } from '../test-setup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as repo from '../db/repo';
import { addDias, formatarDataBR } from '../domain/dates';
import { agoraISO, novoId } from '../domain/types';
import { useApp } from '../state/store';
import { formatarBRL, formatarSaldo } from '../domain/money';
import TelaFluxo from './TelaFluxo';

beforeEach(async () => {
  await limparDb();
  useApp.setState({ fluxoAba: null });
});

async function seedBoxComCategoria() {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2025-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const catMercado = await repo.salvarCategoria({ boxId: box.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
  const catSalario = await repo.salvarCategoria({ boxId: box.id, nome: 'salário', tipo: 'ganho', ordem: 1 });
  return { box, catMercado, catSalario };
}

/** Busca e filtros ficam recolhidos atrás da lupa (aba Lista) — abre antes de usá-los. */
async function abrirFiltros() {
  await userEvent.click(screen.getByRole('button', { name: 'Buscar e filtrar' }));
}

/** O gráfico virou a 2ª aba (Lista é a padrão) — troca antes de interagir com ele. */
async function abrirGrafico() {
  await userEvent.click(screen.getByRole('tab', { name: 'Gráfico' }));
}


it('busca acha lançamento fora da janela de 14 dias e diz que olha todo o período', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  const dataFora = addDias(hoje, -60); // fora da janela padrão de 14 dias
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataFora, valor: -5000, status: 'efetivo', nota: 'padaria da esquina' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  expect(screen.queryByText('padaria da esquina')).not.toBeInTheDocument();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'padaria');

  expect(await screen.findByText('padaria da esquina')).toBeInTheDocument();
  expect(screen.getByText('Busca em todo o período: 1 resultado')).toBeInTheDocument();
});

it('busca sem acento acha nota acentuada, e valor sem ponto de milhar acha o lançamento', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -123456, status: 'efetivo', nota: 'Café da manhã' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  const campo = screen.getByPlaceholderText(/Buscar/);
  await userEvent.type(campo, 'cafe');
  expect(await screen.findByText('Café da manhã')).toBeInTheDocument();
  await userEvent.clear(campo);
  await userEvent.type(campo, 'zzz');
  expect(await screen.findByText('Nenhum resultado para a busca.')).toBeInTheDocument();
  await userEvent.clear(campo);
  await userEvent.type(campo, '1234');
  expect(await screen.findByText('Café da manhã')).toBeInTheDocument();
});

it('busca pelo selo "previsto" acha o lançamento previsto, e o +30 dias some enquanto se busca', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: addDias(hoje, 3), valor: -7000, status: 'previsto', nota: 'conta futura' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -3000, status: 'efetivo', nota: 'conta paga' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  expect(screen.getByRole('button', { name: '+30 dias atrás' })).toBeInTheDocument();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'previsto');

  expect(await screen.findByText('conta futura')).toBeInTheDocument();
  expect(screen.queryByText('conta paga')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '+30 dias atrás' })).not.toBeInTheDocument();
});

it('busca por nome de categoria encontra lançamento sem nota dentro do intervalo', async () => {
  const { box, catSalario } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: hoje, valor: 300000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'SALÁRIO');

  expect(await screen.findByText('salário')).toBeInTheDocument();
});

it('busca por valor encontra lançamento pelo substring do valor formatado dentro do intervalo', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -15000, status: 'efetivo', nota: 'compra grande' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), '150');

  expect(await screen.findByText('compra grande')).toBeInTheDocument();
});

it('limpar a busca restaura todos os lançamentos do intervalo', async () => {
  const { box, catMercado, catSalario } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -5000, status: 'efetivo', nota: 'padaria da esquina' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: hoje, valor: 300000, status: 'efetivo', nota: 'pagamento mensal' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  const campo = screen.getByPlaceholderText(/Buscar/);
  await userEvent.type(campo, 'padaria');
  await screen.findByText('padaria da esquina');
  expect(screen.queryByText('pagamento mensal')).not.toBeInTheDocument();

  await userEvent.clear(campo);

  expect(await screen.findByText('pagamento mensal')).toBeInTheDocument();
  expect(screen.getByText('padaria da esquina')).toBeInTheDocument();
});

it('busca por número do dia encontra lançamento pela data, não pela nota ou valor', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -1000, status: 'efetivo', nota: 'chuchu' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-06-25', valor: -3000, status: 'efetivo', nota: 'batata' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), '25');

  expect(await screen.findByText('batata')).toBeInTheDocument();
  expect(screen.queryByText('chuchu')).not.toBeInTheDocument();
});

it('escolher uma data no calendário pula direto pra aquele dia, mesmo fora do intervalo, e esconde o controle de +30 dias', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  const dataFora = addDias(hoje, -60); // bem fora da janela padrão de 14 dias
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataFora, valor: -5000, status: 'efetivo', nota: 'compra antiga' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: dataFora } });

  expect(await screen.findByText('compra antiga')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '+30 dias atrás' })).not.toBeInTheDocument();
});

it('escolher uma data sem lançamentos mostra o dia vazio, não "nenhum resultado"', async () => {
  const { box } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-01-01' } });

  expect(await screen.findByText('Nenhum lançamento neste dia.')).toBeInTheDocument();
  expect(screen.queryByText('Nenhum resultado para a busca.')).not.toBeInTheDocument();
});

it('escolher uma data limpa a busca de texto e vice-versa', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -5000, status: 'efetivo', nota: 'compra do dia' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  const campoTexto = screen.getByPlaceholderText(/Buscar/);
  const campoData = screen.getByLabelText('Buscar por data');
  await userEvent.type(campoTexto, 'compra');
  expect(campoTexto).toHaveValue('compra');

  fireEvent.change(campoData, { target: { value: hoje } });
  expect(campoTexto).toHaveValue('');

  await userEvent.type(campoTexto, 'compra');
  expect(campoData).toHaveValue('');
});

it('o botão "Selecionar período" revela um campo de data "Até"', async () => {
  const { box } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  expect(screen.queryByLabelText('Até')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Selecionar período' }));

  expect(screen.getByLabelText('Até')).toBeInTheDocument();
});

it('selecionar um período mostra lançamentos de todos os dias no intervalo, mesmo fora da janela, e esconde o controle de +30 dias', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  const dataInicioRange = addDias(hoje, -40);
  const dataMeio = addDias(hoje, -35);
  const dataForaRange = addDias(hoje, -10);
  const dataFimRange = addDias(hoje, -30);
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataInicioRange, valor: -1000, status: 'efetivo', nota: 'evento início' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataMeio, valor: -1000, status: 'efetivo', nota: 'evento meio' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataForaRange, valor: -1000, status: 'efetivo', nota: 'evento fora' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.click(screen.getByRole('button', { name: 'Selecionar período' }));
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: dataInicioRange } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: dataFimRange } });

  expect(await screen.findByText('evento início')).toBeInTheDocument();
  expect(screen.getByText('evento meio')).toBeInTheDocument();
  expect(screen.queryByText('evento fora')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '+30 dias atrás' })).not.toBeInTheDocument();
});

it('período com as datas trocadas (até antes de de) ainda funciona', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  const dataInicioRange = addDias(hoje, -40);
  const dataFimRange = addDias(hoje, -30);
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataInicioRange, valor: -1000, status: 'efetivo', nota: 'evento início' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataFimRange, valor: -1000, status: 'efetivo', nota: 'evento fim' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.click(screen.getByRole('button', { name: 'Selecionar período' }));
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: dataFimRange } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: dataInicioRange } });

  expect(await screen.findByText('evento início')).toBeInTheDocument();
  expect(screen.getByText('evento fim')).toBeInTheDocument();
});

it('limpar reseta o período selecionado', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  const dataInicioRange = addDias(hoje, -40);
  const dataFimRange = addDias(hoje, -30);
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: dataInicioRange, valor: -1000, status: 'efetivo', nota: 'evento início' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.click(screen.getByRole('button', { name: 'Selecionar período' }));
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: dataInicioRange } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: dataFimRange } });
  await screen.findByText('evento início');

  await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));

  expect(screen.queryByText('evento início')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '+30 dias atrás' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Selecionar período' })).toBeInTheDocument();
});

it('busca sem resultados dentro do intervalo mostra mensagem de nenhum resultado', async () => {
  const { box } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'inexistente');

  expect(await screen.findByText('Nenhum resultado para a busca.')).toBeInTheDocument();
});

it('clicar no card do gráfico abre o modal expandido', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -5000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirGrafico();
  await userEvent.click(screen.getByRole('button', { name: 'Expandir gráfico de saldo' }));

  // o primeiro import dinâmico do FluxoChartModal (carrega recharts) é lento no ambiente de
  // teste; a folga vem do asyncUtilTimeout global em test-setup.ts — um timeout local aqui
  // seria menor que ele e voltaria a ser o teto que falha
  expect(await screen.findByRole('dialog', { name: 'Gráfico de saldo expandido' })).toBeInTheDocument();
});

it('sem ao menos 2 dias na série projetada, o gráfico não fica clicável', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: null, dataSaldoInicial: null, criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);
  await abrirGrafico();

  expect(screen.queryByRole('button', { name: 'Expandir gráfico de saldo' })).not.toBeInTheDocument();
});

it('lançamento de fatura de cartão abre o resumo em vez do editor, e o link navega para a aba Cartão', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const { box } = await seedBoxComCategoria();
    const cartao = await repo.salvarCartao({
      boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5,
    }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
      valorTotal: 5000, parcelas: 1, descricao: 'Mercado',
    }, '2027-12-31');
    const hoje = '2026-07-01';
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    // o item mostra "Nubank" + badge "previsto" no mesmo nó — nome exato não bate, usa regex
    await userEvent.click(await screen.findByRole('button', { name: /Nubank/ }));

    expect(await screen.findByRole('dialog', { name: 'Nubank · fatura de ago/2026' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Previsto' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Ver fatura completa na aba Cartão/ }));
    expect(useApp.getState().aba).toBe('cartao');
    // o pedido leva o cartão e o mês exatos da fatura aberta, não só a troca de aba
    expect(useApp.getState().cartaoPedido).toEqual({ cartaoId: cartao.id, mes: '2026-08', busca: undefined });
  } finally { vi.useRealTimers(); }
});

describe('busca alcança compras dentro da fatura do cartão', () => {
  async function seedFaturaComDuasCompras() {
    const { box } = await seedBoxComCategoria();
    const cartao = await repo.salvarCartao({
      boxId: box.id, nome: 'Nubank', diaFechamento: 28, diaVencimento: 5,
    }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-10',
      valorTotal: 2513, parcelas: 1, descricao: 'Farmácia',
    }, '2027-12-31');
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-12',
      valorTotal: 5000, parcelas: 1, descricao: 'Padaria',
    }, '2027-12-31');
    const hoje = '2026-07-01';
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });
  }

  it('abrir a fatura achada pela busca destaca a compra e leva a busca para a aba Cartão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await seedFaturaComDuasCompras();
      render(<TelaFluxo />);
      await abrirFiltros();
      await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'Farmácia');
      await userEvent.click(await screen.findByRole('button', { name: /Nubank/ }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Encontrado na busca')).toBeInTheDocument();
      expect(within(dialog).getByText('Farmácia').closest('.item')).toHaveClass('ativo');
      expect(within(dialog).getByText('Padaria').closest('.item')).not.toHaveClass('ativo');

      await userEvent.click(within(dialog).getByRole('button', { name: /Ver fatura completa na aba Cartão/ }));
      expect(useApp.getState().cartaoPedido).toMatchObject({ mes: '2026-08', busca: 'Farmácia' });
    } finally { vi.useRealTimers(); }
  });

  it('busca por descrição de uma compra da fatura mostra o lançamento do cartão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await seedFaturaComDuasCompras();
      render(<TelaFluxo />);
      await abrirFiltros();

      await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'Farmácia');

      expect(await screen.findByRole('button', { name: /Nubank/ })).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('busca pelo valor de uma compra da fatura mostra o lançamento do cartão', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await seedFaturaComDuasCompras();
      render(<TelaFluxo />);
      await abrirFiltros();

      // "25,13" bate na compra da Farmácia (R$ 25,13), não no total da fatura (R$ 75,13)
      await userEvent.type(screen.getByPlaceholderText(/Buscar/), '25,13');

      expect(await screen.findByRole('button', { name: /Nubank/ })).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('busca sem correspondência nas compras nem no próprio lançamento não mostra a fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await seedFaturaComDuasCompras();
      render(<TelaFluxo />);
      await abrirFiltros();

      await userEvent.type(screen.getByPlaceholderText(/Buscar/), 'inexistente');

      expect(screen.queryByRole('button', { name: /Nubank/ })).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
});

it('dia de hoje aparece na lista mesmo sem lançamentos, destacado e só com o cabeçalho', async () => {
  const { box } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);

  const cabecalhoHoje = await screen.findByText(/· hoje/);
  expect(cabecalhoHoje).toBeInTheDocument();
  expect(cabecalhoHoje.closest('.dia-hoje')).toBeInTheDocument();
  expect(screen.queryByText('Nenhum lançamento no período.')).not.toBeInTheDocument();
});

it('clicar num lançamento de transferência abre o sheet de detalhe, não o editor genérico', async () => {
  const { box } = await seedBoxComCategoria();
  const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
  const bancoB = await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
  await repo.transferirEntreBancos(bancoA.id, bancoB.id, 50000, '2026-07-05');
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);
  await userEvent.click(screen.getAllByText('Bradesco → Nubank')[0]);

  expect(await screen.findByRole('dialog', { name: 'Transferência' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Lançamento' })).not.toBeInTheDocument();
});

it('filtro de data ativo não força hoje a aparecer se não tiver lançamento no filtro', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -5000, status: 'efetivo', nota: 'compra de hoje' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-01-01' } });

  expect(await screen.findByText('Nenhum lançamento neste dia.')).toBeInTheDocument();
  expect(screen.queryByText(/· hoje/)).not.toBeInTheDocument();
});

it('saldo do dia negativo no cabeçalho mostra o sinal "−", além da cor', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  // previsto bem maior que o saldo inicial: o saldo projetado do dia fica negativo
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-07-10', valor: 150000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await abrirFiltros();
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-07-10' } });

  const saldoEsperado = await screen.findByText(formatarSaldo(-50000).replace(/\s/g, ' '));
  expect(saldoEsperado).toHaveClass('total-dia', 'neg');
});

describe('dia filtrado sem lançamento', () => {
  it('dia futuro sem lançamento aparece com o saldo projetado e o aviso de dia vazio', async () => {
    const { box, catMercado } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-07-20', valor: 5000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    await abrirFiltros();
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-08-12' } });

    expect(await screen.findByText('Nenhum lançamento neste dia.')).toBeInTheDocument();
    expect(screen.getByText('qua. 12/08/2026')).toBeInTheDocument();
    // O saldo de 950,00 deve aparecer no cabeçalho do dia
    expect(screen.getByText(formatarBRL(95000).replace(/\s/g, ' '))).toBeInTheDocument();
    expect(screen.queryByText('Nenhum resultado para a busca.')).not.toBeInTheDocument();
  });

  it('período mostra o primeiro e o último dia mesmo vazios, mas não os dias vazios do meio', async () => {
    const { box, catMercado } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-08-15', valor: 5000, status: 'previsto', nota: 'conta do meio' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    await abrirFiltros();
    await userEvent.click(screen.getByRole('button', { name: 'Selecionar período' }));
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-08-01' } });
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-08-31' } });

    expect(await screen.findByText('conta do meio')).toBeInTheDocument();
    expect(screen.getByText('sáb. 01/08/2026')).toBeInTheDocument();
    expect(screen.getByText('seg. 31/08/2026')).toBeInTheDocument();
    expect(screen.queryByText(/10\/08\/2026/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Nenhum lançamento neste dia.')).toHaveLength(2);
  });

  it('dia depois do horizonte mostra traço e até onde a projeção vai, nunca R$ 0,00', async () => {
    const { box } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });
    const horizonte = useApp.getState().dados!.config.horizonteProjecao;

    render(<TelaFluxo />);
    await abrirFiltros();
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2040-01-01' } });

    expect(await screen.findByText(`A projeção vai até ${formatarDataBR(horizonte)}.`)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText(formatarBRL(0))).not.toBeInTheDocument();
    expect(screen.queryByText('Nenhum lançamento neste dia.')).not.toBeInTheDocument();
  });

  it('dia futuro filtrado mostra a diferença em relação a hoje, negativa em vermelho', async () => {
    const { box, catMercado } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-07-20', valor: 5000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    await abrirFiltros();
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-08-12' } });

    const pilula = await screen.findByText(`${formatarBRL(5000).replace(/\s/g, ' ')} em relação a hoje`);
    expect(pilula).toHaveClass('delta', 'neg');
  });

  it('dia futuro filtrado com saldo maior que hoje mostra diferença positiva em verde', async () => {
    const { box, catSalario } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: '2026-07-20', valor: 5000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    await abrirFiltros();
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-08-12' } });

    const pilula = await screen.findByText(`${formatarBRL(5000).replace(/\s/g, ' ')} em relação a hoje`);
    expect(pilula).toHaveClass('delta', 'pos');
  });

  it('dia de hoje e dia passado filtrados não mostram diferença', async () => {
    const { box, catMercado } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    // Efetivo antes de hoje: o saldo projetado de 01/06 (antes do gasto) passa a diferir
    // do saldo efetivo de hoje (depois do gasto) — sem essa diferença, a guarda "dia >
    // hoje" nunca seria testada, porque o delta já seria zero por falta de lançamento.
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-06-15', valor: -5000, status: 'efetivo' });
    // Previsto no próprio dia de hoje: o saldo projetado de hoje passa a diferir do saldo
    // efetivo de hoje (que ignora previsto), pela mesma razão.
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -2000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);
    await abrirFiltros();
    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: hoje } });
    expect(await screen.findByText(/· hoje/)).toBeInTheDocument();
    expect(screen.queryByText(/em relação a hoje/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2026-06-01' } });
    expect(await screen.findByText('seg. 01/06/2026')).toBeInTheDocument();
    expect(screen.queryByText(/em relação a hoje/)).not.toBeInTheDocument();
  });

  it('lista sem filtro não mostra diferença em relação a hoje', async () => {
    const { box, catMercado } = await seedBoxComCategoria();
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: '2026-07-08', valor: 5000, status: 'previsto', nota: 'conta futura' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });

    render(<TelaFluxo />);

    expect(await screen.findByText('conta futura')).toBeInTheDocument();
    expect(screen.queryByText(/em relação a hoje/)).not.toBeInTheDocument();
  });
});

it('o valor de cada lançamento sai sem sinal, igual às outras telas — a cor diz se é ganho ou gasto', async () => {
  const { box, catMercado, catSalario } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: 5000, status: 'efetivo' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: hoje, valor: 300000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  const brl = (c: number) => formatarBRL(c).replace(/\s/g, ' ');
  // Texto exato: com sinal ("−R$ 50,00") o findByText não casaria.
  expect(await screen.findByText(brl(5000))).toHaveClass('valor-gasto');
  expect(screen.getByText(brl(300000))).toHaveClass('valor-ganho');
});

it('estorno de gasto aparece verde, sem sinal, com o rótulo "estorno"', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: -5000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  const brl = (c: number) => formatarBRL(c).replace(/\s/g, ' ');
  const valor = await screen.findByText(brl(5000));
  expect(valor).toHaveClass('valor-ganho');
  const item = valor.closest('.item') as HTMLElement;
  expect(item).toHaveTextContent('estorno');
});

it('estorno de ganho aparece vermelho, sem sinal, com o rótulo "estorno"', async () => {
  const { box, catSalario } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: hoje, valor: -300000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  const brl = (c: number) => formatarBRL(c).replace(/\s/g, ' ');
  const valor = await screen.findByText(brl(300000));
  expect(valor).toHaveClass('valor-gasto');
  const item = valor.closest('.item') as HTMLElement;
  expect(item).toHaveTextContent('estorno');
});

it('gasto comum não tem o rótulo "estorno"', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const hoje = '2026-07-05';
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: 5000, status: 'efetivo' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });

  render(<TelaFluxo />);
  await screen.findByText(formatarBRL(5000).replace(/\s/g, ' '));
  expect(screen.queryByText('estorno')).not.toBeInTheDocument();
});

it('abre na aba Gráfico quando pedida por abrirFluxo, e só na chegada', async () => {
  const { box } = await seedBoxComCategoria();
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });
  useApp.getState().abrirFluxo('grafico');

  const { unmount } = render(<TelaFluxo />);
  expect(screen.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
  expect(useApp.getState().fluxoAba).toBeNull();

  unmount();
  render(<TelaFluxo />);
  expect(screen.getByRole('tab', { name: 'Lista' })).toHaveAttribute('aria-selected', 'true');
});

it('a aba Simular mostra o formulário de novo cenário', async () => {
  const { box } = await seedBoxComCategoria();
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);
  await userEvent.click(screen.getByRole('tab', { name: 'Simular' }));

  expect(screen.getByRole('button', { name: 'Novo cenário' })).toBeInTheDocument();
});

it('dia antes do início da projeção mostra traço e quando a projeção começa', async () => {
  const { box } = await seedBoxComCategoria(); // dataSaldoInicial 2025-01-01
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);
  await abrirFiltros();
  fireEvent.change(screen.getByLabelText('Buscar por data'), { target: { value: '2024-06-01' } });

  expect(await screen.findByText(`A projeção começa em ${formatarDataBR('2025-01-01')}.`)).toBeInTheDocument();
  expect(screen.getByText('—')).toBeInTheDocument();
  expect(screen.getByText('Nenhum lançamento neste dia.')).toBeInTheDocument();
});

async function seedDoisBancosComLancamentos() {
  const { box, catMercado } = await seedBoxComCategoria();
  const um = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  const dois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
  const hoje = '2026-07-05';
  const base = { boxId: box.id, categoriaId: catMercado.id, data: hoje, status: 'efetivo' as const };
  await repo.salvarLancamento({ ...base, valor: 4290, nota: 'compra do um', bancoId: um.id });
  await repo.salvarLancamento({ ...base, valor: 1800, nota: 'compra do dois', bancoId: dois.id });
  await repo.salvarLancamento({ ...base, valor: 950, nota: 'compra sem banco' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje });
  return { box, um, dois };
}

it('mostra o banco de cada lançamento e filtra a lista por banco', async () => {
  await seedDoisBancosComLancamentos();

  render(<TelaFluxo />);
  expect(await screen.findByText('compra do um')).toBeInTheDocument();
  expect(screen.getByText('compra do dois')).toBeInTheDocument();
  expect(screen.getByText('compra sem banco')).toBeInTheDocument();

  // Com filtro "Todos", cada lançamento mostra seu banco
  const itemCompraUm = screen.getByText('compra do um').closest('.item') as HTMLElement;
  const itemCompraSemBanco = screen.getByText('compra sem banco').closest('.item') as HTMLElement;
  expect(itemCompraUm.textContent).toContain('Banco Um');
  expect(itemCompraSemBanco.textContent).toContain('Sem banco');

  await userEvent.click(screen.getByRole('radio', { name: 'Banco Dois' }));
  expect(screen.getByText('compra do dois')).toBeInTheDocument();
  expect(screen.queryByText('compra do um')).not.toBeInTheDocument();
  expect(screen.queryByText('compra sem banco')).not.toBeInTheDocument();
  expect(screen.getByText(/o saldo de cada dia continua sendo o da box inteira/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('radio', { name: 'Sem banco' }));
  expect(screen.getByText('compra sem banco')).toBeInTheDocument();
  expect(screen.queryByText('compra do dois')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  expect(screen.getByText('compra do um')).toBeInTheDocument();
  expect(screen.queryByText(/o saldo de cada dia continua sendo o da box inteira/)).not.toBeInTheDocument();
});

it('com um banco só, não mostra o filtro nem o banco em cada lançamento', async () => {
  const { box, catMercado } = await seedBoxComCategoria();
  const unico = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Único', ordem: 0 });
  await repo.salvarLancamento({
    boxId: box.id, categoriaId: catMercado.id, data: '2026-07-05', valor: 4290, status: 'efetivo',
    nota: 'compra do único', bancoId: unico.id,
  });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);

  expect(await screen.findByText('compra do único')).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: 'Todos' })).not.toBeInTheDocument();
  expect(screen.queryByText('Banco Único')).not.toBeInTheDocument();
});

it('filtro por banco reseta ao trocar de box', async () => {
  const { box: boxA, catMercado: catA } = await seedBoxComCategoria();
  const umA = await repo.salvarBanco({ boxId: boxA.id, nome: 'Banco Um', ordem: 0 });
  await repo.salvarBanco({ boxId: boxA.id, nome: 'Banco Dois', ordem: 1 });
  await repo.salvarLancamento({ boxId: boxA.id, categoriaId: catA.id, data: '2026-07-05', valor: 1000, status: 'efetivo', bancoId: umA.id });

  const agora = agoraISO();
  const boxB = { id: novoId(), nome: 'outra', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(boxB);
  const catB = await repo.salvarCategoria({ boxId: boxB.id, nome: 'categoria', tipo: 'gasto', ordem: 0 });
  await repo.salvarBanco({ boxId: boxB.id, nome: 'Banco Um', ordem: 0 });
  const doisB = await repo.salvarBanco({ boxId: boxB.id, nome: 'Banco Dois', ordem: 1 });
  await repo.salvarLancamento({ boxId: boxB.id, categoriaId: catB.id, data: '2026-07-05', valor: 2000, status: 'efetivo', bancoId: doisB.id });

  await useApp.getState().iniciar();
  useApp.setState({ boxSel: boxA.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);

  // Na box A, selecionar "Banco Um"
  await userEvent.click(await screen.findByRole('radio', { name: 'Banco Um' }));
  expect(screen.getByRole('radio', { name: 'Banco Um' })).toHaveAttribute('aria-checked', 'true');

  // Trocar para box B
  act(() => useApp.setState({ boxSel: boxB.id }));

  // Na box B, o filtro deve ter resetado para "Todos"
  expect(screen.getByRole('radio', { name: 'Todos' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.queryByRole('radio', { name: 'Banco Um' })).not.toHaveAttribute('aria-checked', 'true');
});

it('não repete a categoria como nota na linha do lançamento', async () => {
  const { box, catSalario } = await seedBoxComCategoria();
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: '2026-07-10', valor: 500000, status: 'previsto', nota: 'salário' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catSalario.id, data: '2026-07-11', valor: 20000, status: 'previsto', nota: 'adiantamento' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaFluxo />);

  expect(await screen.findByText('adiantamento')).toBeInTheDocument();
  // O nome da categoria aparece uma vez por lançamento (dois), nunca três: a nota "salário" some.
  expect(screen.getAllByText('salário')).toHaveLength(2);
});

describe('Fluxo nos modos Simples e Avançado', () => {
  async function montar(modo: 'simples' | 'avancado') {
    const { box, catMercado } = await seedBoxComCategoria();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco A', ordem: 0 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco B', ordem: 1 });
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: 5000, status: 'efetivo', nota: 'padaria da esquina' });
    await repo.salvarModo('fluxo', modo);
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });
    render(<TelaFluxo />);
    return { hoje };
  }

  it('Simples: a lista não mostra o filtro por banco nem o saldo por dia', async () => {
    const { hoje } = await montar('simples');
    expect(await screen.findByText('padaria da esquina')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: /banco/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Banco A')).not.toBeInTheDocument();
    // saldo do dia: 1.000,00 - 50,00 = 950,00 - fica de fora; a data continua
    expect(screen.queryByText('R$ 950,00')).not.toBeInTheDocument();
    expect(screen.getByText(/hoje$/)).toHaveTextContent(formatarDataBR(hoje));
  });

  it('Avançado: a lista mantém o filtro por banco e o saldo por dia', async () => {
    await montar('avancado');
    expect(await screen.findByText('padaria da esquina')).toBeInTheDocument();
    expect(screen.getByText('Banco A')).toBeInTheDocument();
    expect(screen.getByText('R$ 950,00')).toBeInTheDocument();
  });

  async function montarComBanco(modo: 'simples' | 'avancado') {
    const { box, catMercado } = await seedBoxComCategoria();
    const a = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Alfa', ordem: 0 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Beta', ordem: 1 });
    const hoje = '2026-07-05';
    await repo.salvarLancamento({ boxId: box.id, categoriaId: catMercado.id, data: hoje, valor: 5000, status: 'efetivo', nota: 'feira de domingo', bancoId: a.id });
    await repo.salvarModo('fluxo', modo);
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje });
    render(<TelaFluxo />);
  }

  it('Simples: o lançamento não mostra o nome do banco, já que o filtro por banco está escondido', async () => {
    await montarComBanco('simples');
    expect(await screen.findByText('feira de domingo')).toBeInTheDocument();
    expect(screen.queryByText('Banco Alfa')).not.toBeInTheDocument();
  });

  it('Avançado: o lançamento mostra o nome do banco', async () => {
    await montarComBanco('avancado');
    expect(await screen.findByText('feira de domingo')).toBeInTheDocument();
    expect(screen.getAllByText('Banco Alfa').length).toBeGreaterThan(0);
  });

  it('Simples: o gráfico continua e a aba Simular mostra o simulador leve', async () => {
    await montar('simples');
    await abrirGrafico();
    expect(screen.getByRole('button', { name: 'Expandir gráfico de saldo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Simular' }));
    expect(screen.getByText('E se eu gastar…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo cenário' })).not.toBeInTheDocument();
  });

  it('Avançado: a aba Simular mostra o simulador completo', async () => {
    await montar('avancado');
    await userEvent.click(screen.getByRole('tab', { name: 'Simular' }));
    expect(screen.getByRole('button', { name: 'Novo cenário' })).toBeInTheDocument();
    expect(screen.queryByText('E se eu gastar…')).not.toBeInTheDocument();
  });
});

describe('selo da box na lista', () => {
  async function montar(boxSel: 'casa' | 'ana') {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    const catA = await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
    const catB = await repo.salvarCategoria({ boxId: bruno.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: ana.id, categoriaId: catA.id, data: '2026-07-02', valor: 15000, status: 'efetivo' });
    await repo.salvarLancamento({ boxId: bruno.id, categoriaId: catB.id, data: '2026-07-02', valor: 90000, status: 'efetivo' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: boxSel === 'casa' ? 'casa' : ana.id, hoje: '2026-07-02' });
    render(<TelaFluxo />);
  }

  it('na casa, cada lançamento mostra a box de origem', async () => {
    await montar('casa');
    const mercado = (await screen.findByText(/mercado/)).closest('.item') as HTMLElement;
    const aluguel = screen.getByText(/aluguel/).closest('.item') as HTMLElement;
    expect(within(mercado).getByText('ana')).toHaveClass('badge');
    expect(within(aluguel).getByText('bruno')).toHaveClass('badge');
  });

  it('na casa, lançamento antigo na box "casa" aparece com o selo "casa"', async () => {
    await montar('casa');
    const casa = useApp.getState().dados!.boxes.find((b) => b.nome === 'casa')!;
    const catC = await repo.salvarCategoria({ boxId: casa.id, nome: 'condomínio', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: casa.id, categoriaId: catC.id, data: '2026-07-02', valor: 30000, status: 'efetivo' });
    await act(async () => { await useApp.getState().recarregar(); });
    act(() => useApp.setState({ hoje: '2026-07-02' }));
    const item = (await screen.findByText(/condomínio/)).closest('.item') as HTMLElement;
    expect(within(item).getByText('casa')).toHaveClass('badge');
  });

  it('numa box só, não mostra selo de box', async () => {
    await montar('ana');
    const mercado = (await screen.findByText(/mercado/)).closest('.item') as HTMLElement;
    expect(within(mercado).queryByText('ana')).not.toBeInTheDocument();
  });

  it('na casa, a busca também casa pelo nome da box', async () => {
    await montar('casa');
    await userEvent.click(await screen.findByRole('button', { name: 'Buscar e filtrar' }));
    await userEvent.type(screen.getByPlaceholderText(/Buscar por/), 'bruno');
    expect(screen.queryByText(/mercado/)).not.toBeInTheDocument();
    expect(screen.getByText(/aluguel/)).toBeInTheDocument();
  });

  it('numa box só, a busca pelo nome da box não acha nada', async () => {
    await montar('ana');
    await userEvent.click(await screen.findByRole('button', { name: 'Buscar e filtrar' }));
    await userEvent.type(screen.getByPlaceholderText(/Buscar por/), 'ana');
    expect(screen.queryByText(/mercado/)).not.toBeInTheDocument();
  });
});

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
