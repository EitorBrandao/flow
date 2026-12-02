import 'fake-indexeddb/auto';
import { limparDb } from '../../test-setup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/database';
import * as repo from '../../db/repo';
import { formatarBRL, formatarSaldo } from '../../domain/money';
import { agoraISO, novoId } from '../../domain/types';
import { useApp } from '../../state/store';
import Bancos from './Bancos';

beforeEach(async () => {
  await limparDb();
  useApp.setState({ boxSel: 'casa', retorno: null });
});

async function comBox() {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-08-05' });
  return box;
}

// `recarregar()` também sobrescreve `hoje` com a data real do relógio — indesejável nestes
// testes, que fixam `hoje` em '2026-08-05'. Recarrega só `dados`, preservando o resto do
// estado do store (mesmo cuidado que levou a comentar aqui).
async function recarregarDados() {
  useApp.setState({ dados: await repo.carregarTudo() });
}

/** Responde ao sheet de confirmação da tela, pelo título do diálogo. */
async function responderNoSheet(titulo: string | RegExp, botao: string) {
  const dialogo = await screen.findByRole('dialog', { name: titulo });
  await userEvent.click(within(dialogo).getByRole('button', { name: botao }));
}

it('cria um banco pelo formulário do topo', async () => {
  const box = await comBox();
  render(<Bancos />);
  await userEvent.type(screen.getByLabelText('Nome do banco'), 'Banco Um');
  await userEvent.click(screen.getByRole('button', { name: 'Criar' }));

  expect(await screen.findByText('Banco Um')).toBeInTheDocument();
  const criados = await db.bancos.toArray();
  expect(criados.map((b) => b.nome)).toEqual(['Banco Um']);
  // Com uma box concreta selecionada, o banco tem que cair nela — não em outro lugar.
  expect(criados[0].boxId).toBe(box.id);
});

it('mostra em que box o banco novo será criado', async () => {
  await comBox();
  render(<Bancos />);
  expect(await screen.findByText('Será criado na box eitor.')).toBeInTheDocument();
});

it('criar sem nome avisa em vez de não fazer nada', async () => {
  await comBox();
  render(<Bancos />);
  await userEvent.click(screen.getByRole('button', { name: 'Criar' }));

  expect(await screen.findByText('Dê um nome ao banco para criar.')).toBeInTheDocument();
  expect(await db.bancos.count()).toBe(0);
});

it('estado vazio explica para que serve', async () => {
  await comBox();
  render(<Bancos />);
  expect(screen.getByText(/Nenhum banco cadastrado/)).toBeInTheDocument();
});

it('edita nome, saldo e data de um banco existente', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Antigo', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  expect(await screen.findByText(/saldo ainda não informado/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  const nome = screen.getByLabelText('Nome') as HTMLInputElement;
  await userEvent.clear(nome);
  await userEvent.type(nome, 'Banco Novo');
  await userEvent.click(screen.getByLabelText('Saldo informado'));
  await userEvent.type(screen.getByLabelText('Saldo'), '150000');
  await userEvent.clear(screen.getByLabelText('Data do saldo'));
  await userEvent.type(screen.getByLabelText('Data do saldo'), '2026-08-01');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() => expect(screen.getByText('Banco Novo')).toBeInTheDocument());
  const atualizado = await db.bancos.get(banco.id);
  expect(atualizado?.nome).toBe('Banco Novo');
  expect(atualizado?.saldoDeclaradoCent).toBe(150000);
  expect(atualizado?.dataSaldoDeclarado).toBe('2026-08-01');
  const item = screen.getByText('Banco Novo').closest('.item') as HTMLElement;
  const sub = item?.querySelector('.sub') as HTMLElement;
  expect(sub?.textContent?.replace(/\s/g, ' ').startsWith('R$ 1.500,00 calculado a partir do saldo informado em 01/08')).toBe(true);
});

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
  // `CampoValor` trata o Backspace por tecla (não por `input`): `clear` não chega até ele.
  await userEvent.click(campo);
  await userEvent.keyboard('{Backspace}');
  expect(campo.value).toBe(formatarBRL(0));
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

it('saldo informado negativo aparece em vermelho, com o sinal "−"', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Negativo', ordem: 0 });
  await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: -250000, dataSaldoDeclarado: '2026-08-01' });
  await recarregarDados();
  render(<Bancos />);

  const valor = screen.getByText(formatarSaldo(-250000).replace(/\s/g, ' '));
  expect(valor).toHaveClass('total-dia', 'neg');
});

it('cancelar a edição não persiste nenhuma mudança', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  const nome = screen.getByLabelText('Nome') as HTMLInputElement;
  await userEvent.clear(nome);
  await userEvent.type(nome, 'Nome Descartado');
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(screen.getByText('Banco Original')).toBeInTheDocument();
  expect(screen.queryByText('Nome Descartado')).not.toBeInTheDocument();
  const inalterado = await db.bancos.get(banco.id);
  expect(inalterado?.nome).toBe('Banco Original');
});

it('exclui um banco após confirmar no sheet, e avisa', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco a Excluir', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
  await responderNoSheet('Excluir este banco?', 'Excluir');

  await waitFor(async () => expect(await db.bancos.count()).toBe(0));
  await waitFor(() => expect(screen.queryByText('Banco a Excluir')).not.toBeInTheDocument());
  await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Banco excluído'));
});

it('Cancelar não apaga o banco', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Mantido', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
  await responderNoSheet('Excluir este banco?', 'Cancelar');

  expect(await db.bancos.count()).toBe(1);
  expect(screen.getByText('Banco Mantido')).toBeInTheDocument();
});

it('trocar a box no chip do topo com um banco aberto traz "Novo banco" de volta', async () => {
  const agora = agoraISO();
  const eitor = { id: novoId(), nome: 'eitor', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  const ju = { id: novoId(), nome: 'ju', saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(eitor);
  await repo.salvarBox(ju);
  await repo.salvarBanco({ boxId: eitor.id, nome: 'Banco Eitor', ordem: 0 });
  await repo.salvarBanco({ boxId: ju.id, nome: 'Banco Ju', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: eitor.id, hoje: '2026-08-05' });

  const { rerender } = render(<Bancos />);
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(screen.queryByText('Novo banco')).not.toBeInTheDocument();

  act(() => { useApp.setState({ boxSel: ju.id }); });
  rerender(<Bancos />);

  expect(screen.getByText('Novo banco')).toBeInTheDocument();
});

it('mostra a contagem de cartões vinculados a cada banco', async () => {
  const box = await comBox();
  const bancoComUm = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um Cartao', ordem: 0 });
  const bancoComDois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois Cartoes', ordem: 1 });
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Sem Cartao', ordem: 2 });
  const horizonte = useApp.getState().dados!.config.horizonteProjecao;

  const c1 = await repo.salvarCartao({ boxId: box.id, nome: 'Cartao A', diaFechamento: 5, diaVencimento: 15 }, horizonte);
  await repo.salvarCartao({ ...c1, bancoId: bancoComUm.id }, horizonte);
  const c2 = await repo.salvarCartao({ boxId: box.id, nome: 'Cartao B', diaFechamento: 5, diaVencimento: 15 }, horizonte);
  await repo.salvarCartao({ ...c2, bancoId: bancoComDois.id }, horizonte);
  const c3 = await repo.salvarCartao({ boxId: box.id, nome: 'Cartao C', diaFechamento: 5, diaVencimento: 15 }, horizonte);
  await repo.salvarCartao({ ...c3, bancoId: bancoComDois.id }, horizonte);

  await recarregarDados();
  render(<Bancos />);

  expect(await screen.findByText(/1 cartão/)).toBeInTheDocument();
  expect(await screen.findByText(/2 cartões/)).toBeInTheDocument();
  expect(await screen.findByText(/nenhum cartão/)).toBeInTheDocument();
});

it('o botão de editar é um ícone (lápis), não texto', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  const item = screen.getByText('Banco Original').closest('.item') as HTMLElement;
  const botaoEditar = within(item).getByRole('button', { name: 'Editar' });
  expect(botaoEditar.querySelector('svg')).toBeInTheDocument();
  expect(botaoEditar).not.toHaveTextContent('Editar');
});

it('no item aberto, os botões aparecem na ordem Cancelar, Salvar, dentro de .form-botoes', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  const item = screen.getByText('Banco Original').closest('.item') as HTMLElement;
  await userEvent.click(within(item).getByRole('button', { name: 'Editar' }));

  const botoes = within(item).getAllByRole('button');
  const nomes = botoes.map((b) => b.textContent);
  expect(nomes.indexOf('Cancelar')).toBeLessThan(nomes.indexOf('Salvar'));
  const botaoSalvar = within(item).getByRole('button', { name: 'Salvar' });
  expect(botaoSalvar).toHaveClass('botao-primario');
  expect(botaoSalvar.closest('.form-botoes')).toBeInTheDocument();
});

it('o formulário de criação some ao editar e volta ao cancelar', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  expect(screen.getByText('Novo banco')).toBeInTheDocument();
  expect(screen.getByLabelText('Nome do banco')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(screen.queryByText('Novo banco')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Nome do banco')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.getByText('Novo banco')).toBeInTheDocument();
  expect(screen.getByLabelText('Nome do banco')).toBeInTheDocument();
});

it('o formulário de criação não tem botão Cancelar', async () => {
  await comBox();
  render(<Bancos />);

  expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
});

it('depois de abrir e cancelar um banco, o formulário de criação que volta continua sem Cancelar', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(screen.getByText('Novo banco')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
});

it('erro ao salvar um banco aberto mostra o aviso dentro do item, não no topo', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Original', ordem: 0 });
  await recarregarDados();
  render(<Bancos />);

  const item = screen.getByText('Banco Original').closest('.item') as HTMLElement;
  await userEvent.click(within(item).getByRole('button', { name: 'Editar' }));
  const nome = within(item).getByLabelText('Nome') as HTMLInputElement;
  await userEvent.clear(nome);
  await userEvent.click(within(item).getByRole('button', { name: 'Salvar' }));

  expect(await within(item).findByText('Dê um nome ao banco para salvar.')).toBeInTheDocument();
});

it('com dois bancos, o primeiro leva o selo padrão e só o outro oferece "Tornar padrão"', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
  await recarregarDados();

  render(<Bancos />);

  const itemUm = screen.getByText('Banco Um').closest('.item') as HTMLElement;
  const itemDois = screen.getByText('Banco Dois').closest('.item') as HTMLElement;

  // Afirma que o Banco Um (primeiro) tem o selo
  expect(within(itemUm).getByText('padrão')).toBeInTheDocument();
  expect(within(itemDois).queryByText('padrão')).not.toBeInTheDocument();

  // Afirma que apenas o Banco Dois (não-padrão) oferece o botão
  expect(within(itemDois).getByRole('button', { name: 'Tornar padrão' })).toBeInTheDocument();
  expect(within(itemUm).queryByRole('button', { name: 'Tornar padrão' })).not.toBeInTheDocument();

  // Contagem global
  expect(await screen.findAllByText('padrão')).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: 'Tornar padrão' })).toHaveLength(1);
});

it('"Tornar padrão" passa o selo para o outro banco', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  const dois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
  await recarregarDados();

  render(<Bancos />);
  await userEvent.click(await screen.findByRole('button', { name: 'Tornar padrão' }));

  await waitFor(async () => {
    expect((await db.bancos.get(dois.id))?.padrao).toBe(true);
  });
  const itemDois = screen.getByText('Banco Dois').closest('.item') as HTMLElement;
  await waitFor(() => {
    expect(within(itemDois).getByText('padrão')).toBeInTheDocument();
  });
  expect(screen.getAllByText('padrão')).toHaveLength(1);
});

it('com um banco só, não mostra o selo nem o botão', async () => {
  const box = await comBox();
  await repo.salvarBanco({ boxId: box.id, nome: 'Banco Único', ordem: 0 });
  await recarregarDados();

  render(<Bancos />);

  expect(await screen.findByText('Banco Único')).toBeInTheDocument();
  expect(screen.queryByText('padrão')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Tornar padrão' })).not.toBeInTheDocument();
});

it('mostra o saldo calculado: o informado mais o movimento depois da data informada', async () => {
  const box = await comBox();
  const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
  await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 100000, dataSaldoDeclarado: '2026-08-01' });
  const gasto = await repo.salvarCategoria({ boxId: box.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
  await repo.salvarLancamento({
    boxId: box.id, categoriaId: gasto.id, data: '2026-08-03', valor: 2000, status: 'efetivo', bancoId: banco.id,
  });
  await recarregarDados();

  render(<Bancos />);

  // 100000 - 2000 = 98000
  const saldoCalculado = formatarSaldo(98000).replace(/\s/g, ' ');
  const saldoDeclVelho = formatarSaldo(100000).replace(/\s/g, ' ');

  // Procura o saldo calculado (98000) no elemento do saldo, normalizando espaços
  const itemUm = screen.getByText('Banco Um').closest('.item') as HTMLElement;
  const sub = itemUm.querySelector('.sub') as HTMLElement;
  expect(await within(itemUm).findByText((content) => content.replace(/\s/g, ' ') === saldoCalculado)).toBeInTheDocument();

  // Afirma que o texto "calculado a partir do saldo informado em 01/08/2026" está na mesma linha
  expect(sub.textContent).toContain('calculado a partir do saldo informado em 01/08/2026');

  // Afirma que o saldo declarado antigo (100000) não está no documento
  expect(screen.queryByText((content) => content.replace(/\s/g, ' ') === saldoDeclVelho)).not.toBeInTheDocument();
});

it('numa box com vários bancos, mostra exatamente um selo padrão', async () => {
  const agora = agoraISO();
  // Cria box "casa"
  const casa = {
    id: 'zzz-casa', nome: 'casa', saldoInicial: null, dataSaldoInicial: null,
    criadoEm: agora, alteradoEm: agora,
  };
  // Cria box A com dois bancos
  const boxA = {
    id: 'aaa-boxA', nome: 'Box A', saldoInicial: 0, dataSaldoInicial: '2026-01-01',
    criadoEm: agora, alteradoEm: agora,
  };
  // Cria box B com um banco
  const boxB = {
    id: 'bbb-boxB', nome: 'Box B', saldoInicial: 0, dataSaldoInicial: '2026-01-01',
    criadoEm: agora, alteradoEm: agora,
  };
  await repo.salvarBox(casa);
  await repo.salvarBox(boxA);
  await repo.salvarBox(boxB);

  // Dois bancos em box A
  await repo.salvarBanco({ boxId: boxA.id, nome: 'Banco A1', ordem: 0 });
  await repo.salvarBanco({ boxId: boxA.id, nome: 'Banco A2', ordem: 1 });

  // Um banco em box B
  await repo.salvarBanco({ boxId: boxB.id, nome: 'Banco B1', ordem: 0 });

  await useApp.getState().iniciar();
  useApp.setState({ boxSel: boxA.id, hoje: '2026-08-05' });

  render(<Bancos />);

  // Espera exatamente UM selo "padrão" (o primeiro banco de box A, por ordem)
  expect(await screen.findAllByText('padrão')).toHaveLength(1);

  // O banco da outra box não aparece.
  expect(screen.queryByText('Banco B1')).not.toBeInTheDocument();

  // O primeiro banco de box A tem o selo
  const itemA1 = screen.getByText('Banco A1').closest('.item') as HTMLElement;
  expect(within(itemA1).getByText('padrão')).toBeInTheDocument();

  // O segundo banco de box A tem o botão, mas não o selo
  const itemA2 = screen.getByText('Banco A2').closest('.item') as HTMLElement;
  expect(within(itemA2).queryByText('padrão')).not.toBeInTheDocument();
  expect(within(itemA2).getByRole('button', { name: 'Tornar padrão' })).toBeInTheDocument();
});

it('cartão sem banco com fatura prevista realinha o bancoId da fatura ao clicar Tornar padrão', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-07-01T12:00:00'));
    const box = await comBox();
    const um = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const dois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    // Cartão SEM banco explícito (usará o padrão, que é Banco Um)
    const cartao = await repo.salvarCartao({
      boxId: box.id, nome: 'Cartão', diaFechamento: 28, diaVencimento: 5,
    }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    // Gera uma compra que resulta em uma fatura prevista
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-05', valorTotal: 90000, parcelas: 1,
    }, '2027-12-31');

    // Recarrega os dados da UI
    await recarregarDados();
    render(<Bancos />);

    // Verifica que a fatura inicial tem o bancoId do Banco Um (padrão)
    let fatura = (await db.lancamentos.toArray()).find((l) => l.origem === 'cartao')!;
    expect(fatura.bancoId).toBe(um.id);

    // Clica em "Tornar padrão" do Banco Dois
    await userEvent.click(await screen.findByRole('button', { name: 'Tornar padrão' }));

    // Verifica que a fatura agora tem o bancoId do Banco Dois
    await waitFor(async () => {
      fatura = (await db.lancamentos.get(fatura.id))!;
      expect(fatura.bancoId).toBe(dois.id);
    });
  } finally {
    vi.useRealTimers();
  }
});

describe('Bancos com a casa no topo', () => {
  async function duasBoxesComBanco() {
    const agora = agoraISO();
    const mk = (nome: string) => ({
      id: novoId(), nome, saldoInicial: 0, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora,
    });
    const ana = mk('ana');
    const bruno = mk('bruno');
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    await repo.salvarBanco({ boxId: ana.id, nome: 'Banco da Ana', ordem: 0 });
    await repo.salvarBanco({ boxId: bruno.id, nome: 'Banco do Bruno', ordem: 0 });
    useApp.setState({ dados: await repo.carregarTudo(), boxSel: 'casa', hoje: '2026-08-05' });
    return { ana, bruno };
  }

  it('pede uma box: sem formulário, sem lista e sem a mensagem da box "casa"', async () => {
    await duasBoxesComBanco();
    render(<Bancos />);

    expect(screen.getByRole('heading', { name: 'Bancos' })).toBeInTheDocument();
    expect(
      screen.getByText('Os bancos são de cada box. Escolha uma box no topo para ver ou editar.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Nome do banco')).not.toBeInTheDocument();
    expect(screen.queryByText('Banco da Ana')).not.toBeInTheDocument();
    expect(screen.queryByText('Banco do Bruno')).not.toBeInTheDocument();
    expect(screen.queryByText(/não foi encontrada/)).not.toBeInTheDocument();
  });

  it('com uma box concreta no topo, mostra só os bancos dela', async () => {
    const { ana } = await duasBoxesComBanco();
    useApp.setState({ boxSel: ana.id });
    render(<Bancos />);

    expect(screen.getByLabelText('Nome do banco')).toBeInTheDocument();
    expect(screen.getByText('Banco da Ana')).toBeInTheDocument();
    expect(screen.queryByText('Banco do Bruno')).not.toBeInTheDocument();
  });
});

describe('retorno ao salvar', () => {
  it('criar um banco avisa "Banco criado"', async () => {
    await comBox();
    render(<Bancos />);
    await userEvent.type(screen.getByLabelText('Nome do banco'), 'Banco Um');
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Banco criado'));
  });

  it('criar sem nome não avisa', async () => {
    await comBox();
    render(<Bancos />);
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }));

    expect(await screen.findByText('Dê um nome ao banco para criar.')).toBeInTheDocument();
    expect(useApp.getState().retorno).toBeNull();
  });

  it('editar um banco avisa "Banco salvo"', async () => {
    const box = await comBox();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Antigo', ordem: 0 });
    await recarregarDados();
    render(<Bancos />);

    await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
    const nome = screen.getByLabelText('Nome') as HTMLInputElement;
    await userEvent.clear(nome);
    await userEvent.type(nome, 'Banco Novo');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Banco salvo'));
  });

  it('salvar a edição com o nome apagado não avisa', async () => {
    const box = await comBox();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Antigo', ordem: 0 });
    await recarregarDados();
    render(<Bancos />);

    await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
    await userEvent.clear(screen.getByLabelText('Nome'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Dê um nome ao banco para salvar.')).toBeInTheDocument();
    expect(useApp.getState().retorno).toBeNull();
  });

  it('"Tornar padrão" avisa "Banco padrão definido"', async () => {
    const box = await comBox();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    await recarregarDados();
    render(<Bancos />);

    await userEvent.click(await screen.findByRole('button', { name: 'Tornar padrão' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Banco padrão definido'));
  });
});
