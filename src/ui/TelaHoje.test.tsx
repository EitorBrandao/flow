import 'fake-indexeddb/auto';
import { limparDb } from '../test-setup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../db/database';
import * as repo from '../db/repo';
import { formatarBRL, formatarSaldo } from '../domain/money';
import { agoraISO, novoId } from '../domain/types';
import { useApp } from '../state/store';
import TelaHoje from './TelaHoje';

beforeEach(async () => {
  await limparDb();
  useApp.setState({ aba: 'hoje', ajustesSecao: null, fluxoAba: null, retorno: null });
});

/** As três abas (Visão/Conferir/Pendentes) trocam o conteúdo visível — quem quiser o que
 *  está fora da aba inicial (Visão) precisa trocar de aba antes de consultar a tela. */
async function abrirAba(nome: RegExp | string) {
  await userEvent.click(screen.getByRole('tab', { name: nome }));
}

it('mostra saldo e confirma um pendente', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 550000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent?.replace(/\s/g, ' ') === 'R$ 1.000,00')).toBeInTheDocument(); // saldo efetivo, aba Visão

  await abrirAba(/Pendentes/);
  expect(screen.getByText(/salario/)).toBeInTheDocument();     // pendente na fila

  await userEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
  await screen.findByText(/Nada a confirmar — tudo em dia./); // aguarda o recarregar() do clique terminar
  const lanc = (await db.lancamentos.toArray())[0];
  expect(lanc.status).toBe('efetivo');
});

it('confirmar avisa e o Desfazer devolve o previsto como estava', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
  const previsto = await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
  render(<TelaHoje />);
  await userEvent.click(screen.getByRole('tab', { name: /Pendentes/ }));

  await userEvent.click(screen.getByRole('button', { name: 'Confirmar moradia' }));

  await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Confirmado: moradia'));
  expect((await db.lancamentos.get(previsto.id))!.status).toBe('efetivo');

  await useApp.getState().retorno!.desfazer!();
  const depois = (await db.lancamentos.get(previsto.id))!;
  expect(depois.status).toBe('previsto');
  expect(depois.valor).toBe(50000);
  expect(depois.data).toBe('2026-07-01');
});

it('confirmar com valor e data corrigidos: o Desfazer devolve o valor e a data originais', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'jardinagem', tipo: 'gasto', ordem: 0 });
  const previsto = await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 11990, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
  render(<TelaHoje />);
  await userEvent.click(screen.getByRole('tab', { name: /Pendentes/ }));

  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de jardinagem' }));
  await userEvent.type(screen.getByLabelText('Valor pago'), '5');
  const data = await screen.findByLabelText('Data do pagamento');
  await userEvent.clear(data);
  await userEvent.type(data, '2026-07-02');
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar jardinagem' }));

  await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Confirmado: jardinagem'));
  const confirmado = (await db.lancamentos.get(previsto.id))!;
  expect(confirmado.valor).not.toBe(11990);
  expect(confirmado.data).not.toBe('2026-07-01');
  expect(confirmado.data).toBe('2026-07-02');

  await useApp.getState().retorno!.desfazer!();
  const depois = (await db.lancamentos.get(previsto.id))!;
  expect(depois).toMatchObject({ status: 'previsto', valor: 11990, data: '2026-07-01' });
});

it('declara saldo real maior que o saldo do app e mostra que falta inserir', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  await abrirAba('Conferir');
  await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1050,00');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText(/falta inserir/)).toBeInTheDocument();
  expect(screen.getByText(/R\$\s*50,00/)).toBeInTheDocument();
  // Diferença do ponto de vista do app: falta inserir = vermelho, sem sinal.
  expect(screen.getByText(/^R\$\s*50,00$/)).toHaveClass('valor-gasto');
  expect(screen.queryByText(/[−+]R\$/)).not.toBeInTheDocument();
  const salva = await db.boxes.get(box.id);
  expect(salva?.saldoDeclaradoCent).toBe(105000);
});

it('declara saldo real negativo (cheque especial) e persiste com o sinal', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  await abrirAba('Conferir');
  await userEvent.type(screen.getByLabelText('Saldo real no banco'), '5000');
  const toggleBtn = screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' });
  await userEvent.click(toggleBtn);
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText(/sobra no Flow/)).toBeInTheDocument();
  expect(screen.getByText(/^R\$\s*1\.050,00$/)).toHaveClass('valor-ganho');
  const salva = await db.boxes.get(box.id);
  expect(salva?.saldoDeclaradoCent).toBe(-5000);
});

it('declara saldo real igual ao saldo do app e mostra que bate certinho', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  await abrirAba('Conferir');
  await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1000,00');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText(/bate certinho/i)).toBeInTheDocument();
});

it('troca de box reseta o campo de saldo real para o valor daquela box', async () => {
  const agora = agoraISO();
  const boxA = { id: novoId(), nome: 'a', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  const boxB = { id: novoId(), nome: 'b', saldoInicial: 0, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(boxA);
  await repo.salvarBox(boxB);
  await repo.salvarCategoria({ boxId: boxA.id, nome: 'cat1', tipo: 'ganho', ordem: 0 });
  await repo.salvarCategoria({ boxId: boxB.id, nome: 'cat2', tipo: 'ganho', ordem: 0 });
  await repo.salvarBox({ ...boxA, saldoDeclaradoCent: 105000, dataSaldoDeclarado: '2026-07-02' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: boxA.id, hoje: '2026-07-02' });

  const { rerender } = render(<TelaHoje />);
  await abrirAba('Conferir');
  const saldoInput = screen.getByLabelText('Saldo real no banco') as HTMLInputElement;
  expect(saldoInput.value).toMatch(/1\.050,00/);

  act(() => useApp.setState({ boxSel: boxB.id }));
  rerender(<TelaHoje />);
  expect((screen.getByLabelText('Saldo real no banco') as HTMLInputElement).value).toMatch(/0,00/);
});

it('projetado negativo usa a cor de saldo (classeSaldo) e o sinal "−", não a de movimento', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const catGasto = await repo.salvarCategoria({ boxId: box.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
  // previsto hoje bem maior que o saldo: saldoProjetado fica negativo, saldoEfetivo continua positivo
  await repo.salvarLancamento({ boxId: box.id, categoriaId: catGasto.id, data: '2026-07-05', valor: 500000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-05' });

  render(<TelaHoje />);
  const linhaProjetado = await screen.findByText(/^projetado:/);
  const projetado = within(linhaProjetado.closest('p') as HTMLElement).getByText(formatarSaldo(-400000).replace(/\s/g, ' '));
  expect(projetado).toHaveClass('total-dia', 'neg');
  expect(projetado).not.toHaveClass('valor-gasto');
});

it('com banco vazio, a Hoje mostra o cartão de primeiro uso e não mostra o saldo grande', async () => {
  await useApp.getState().iniciar();

  render(<TelaHoje />);
  expect(screen.getByText('Primeira vez por aqui?')).toBeInTheDocument();
  expect(screen.queryByText(/Saldo hoje/)).not.toBeInTheDocument();
});

it('com box com saldo próprio e ao menos uma categoria, mostra o saldo e não o cartão de primeiro uso', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  expect(screen.getByText(/Saldo hoje/)).toBeInTheDocument();
  expect(screen.queryByText('Primeira vez por aqui?')).not.toBeInTheDocument();
});

it('saldo grande negativo mostra o sinal "−", além da cor', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: -40000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  const { container } = render(<TelaHoje />);
  const saldoGrande = container.querySelector('.saldo-grande');
  expect(saldoGrande).toHaveClass('negativo');
  expect(saldoGrande?.textContent?.replace(/\s/g, ' ')).toBe(formatarSaldo(-40000).replace(/\s/g, ' '));
});

describe('rodapé de backup', () => {
  async function montar(config: { mudancasDesdeBackup: boolean; ultimoBackupEm: string | null }) {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    // O rodapé só aparece havendo algum lançamento: sem nenhum, não há o que salvar.
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-01-15', valor: 1000, status: 'efetivo' });
    await useApp.getState().iniciar();
    await repo.salvarConfig(config);
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-26', aba: 'hoje', ajustesSecao: null });
    render(<TelaHoje />);
  }

  /** Horário local fixo — o teste não depende do fuso da máquina. */
  const local = (dia: number) => new Date(2026, 6, dia, 12).toISOString();

  it('sem mudanças pendentes fica neutro', async () => {
    await montar({ mudancasDesdeBackup: false, ultimoBackupEm: local(23) });
    const rodape = screen.getByRole('button', { name: 'Último backup: há 3 dias' });
    expect(rodape).toHaveClass('backup-rodape', 'backup-rodape-neutro');
    expect(rodape).not.toHaveClass('aviso');
  });

  it('com mudanças e backup recente fica âmbar', async () => {
    await montar({ mudancasDesdeBackup: true, ultimoBackupEm: local(23) });
    const rodape = screen.getByRole('button', { name: 'Último backup: há 3 dias · há mudanças não salvas em backup' });
    expect(rodape).toHaveClass('backup-rodape', 'aviso');
    expect(rodape).not.toHaveClass('aviso-urgente');
  });

  it('com mudanças e backup de 7 dias ou mais fica vermelho', async () => {
    await montar({ mudancasDesdeBackup: true, ultimoBackupEm: local(14) });
    const rodape = screen.getByRole('button', { name: 'Último backup: há 12 dias · há mudanças não salvas em backup' });
    expect(rodape).toHaveClass('backup-rodape', 'aviso', 'aviso-urgente');
  });

  it('tocar no rodapé abre Ajustes → Backup', async () => {
    await montar({ mudancasDesdeBackup: true, ultimoBackupEm: local(14) });
    await userEvent.click(screen.getByRole('button', { name: /Último backup/ }));
    const estado = useApp.getState();
    expect(estado.aba).toBe('ajustes');
    expect(estado.ajustesSecao).toBe('backup');
  });

  it('o aviso antigo do topo não existe mais', async () => {
    await montar({ mudancasDesdeBackup: true, ultimoBackupEm: local(1) });
    expect(screen.queryByText(/Há mudanças sem backup/)).not.toBeInTheDocument();
  });

  it('só aparece na Visão', async () => {
    await montar({ mudancasDesdeBackup: true, ultimoBackupEm: local(14) });
    await abrirAba(/Pendentes/);
    expect(screen.queryByRole('button', { name: /Último backup/ })).not.toBeInTheDocument();
  });
});

it('com box e categoria, mas sem nenhum lançamento, o rodapé de backup não aparece', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-26', aba: 'hoje', ajustesSecao: null });
  render(<TelaHoje />);
  expect(screen.queryByRole('button', { name: /Último backup/ })).not.toBeInTheDocument();
});

it('no primeiro uso o rodapé de backup não aparece', async () => {
  await useApp.getState().iniciar();
  render(<TelaHoje />);
  expect(screen.queryByRole('button', { name: /Último backup/ })).not.toBeInTheDocument();
});

describe('conferência por banco', () => {
  /** A linha `.total` inteira (rótulo + valor) a partir do rótulo. */
  function linhaTotal(rotulo: string): HTMLElement {
    return screen.getByText(rotulo).parentElement as HTMLElement;
  }

  /** `a` vem antes de `b` na ordem do documento. */
  function antes(a: Element, b: Element): boolean {
    return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  }

  /** Box com saldo próprio e um lançamento efetivo já contido no saldo (não muda o saldo
   *  efetivo dali pra frente, então o teste não depende de qual "hoje" real o `recarregar()`
   *  do store resolver). */
  async function comBoxESaldo() {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-01-15', valor: 1000, status: 'efetivo' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    return box;
  }

  it('box sem banco mantém a conferência de sempre (campo único, sem total por banco)', async () => {
    await comBoxESaldo();
    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.getByLabelText('Saldo real no banco')).toBeInTheDocument();
    expect(screen.queryByText('Total informado')).not.toBeInTheDocument();
  });

  it('com bancos, mostra uma linha por banco e o campo único some', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.getByLabelText('Banco Um')).toBeInTheDocument();
    expect(screen.getByLabelText('Banco Dois')).toBeInTheDocument();
    expect(screen.queryByLabelText('Saldo real no banco')).not.toBeInTheDocument();
    expect(screen.getByText('Total informado')).toBeInTheDocument();
  });

  it('com bancos mas nenhum informado, não afirma diferença nenhuma', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    // mostrar "diferença = saldo inteiro" seria a tela acusar um descasamento inexistente
    expect(screen.queryByText(/Diferença/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bate certinho/)).not.toBeInTheDocument();
    expect(screen.getByText(/Informe o saldo de ao menos um banco/)).toBeInTheDocument();
    // o lado do Flow aparece mesmo sem nada informado: só a diferença depende do valor
    expect(linhaTotal('Total calculado no Flow')).toHaveTextContent(/R\$\s*1\.010,00$/);
  });

  it('box sem banco mostra o total do Flow antes de informar, sem afirmar diferença', async () => {
    await comBoxESaldo();
    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(linhaTotal('Total calculado no Flow')).toHaveTextContent(/R\$\s*1\.010,00$/);
    expect(screen.queryByText(/Diferença/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bate certinho/)).not.toBeInTheDocument();
  });

  it('total calculado no Flow negativo aparece em vermelho, com o sinal "−"', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: -30000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    const linha = screen.getByText('Total calculado no Flow').closest('.total') as HTMLElement;
    const valor = linha.querySelector('.total-dia');
    expect(valor).toHaveClass('neg');
    expect(valor?.textContent?.replace(/\s/g, ' ')).toBe(formatarSaldo(-30000).replace(/\s/g, ' '));
  });

  it('box sem banco: total do Flow fica entre o campo informado e a diferença', async () => {
    await comBoxESaldo();
    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1000,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    const diferenca = await screen.findByText(/Diferença/);
    const flow = linhaTotal('Total calculado no Flow');
    expect(antes(screen.getByLabelText('Saldo real no banco'), flow)).toBe(true);
    expect(antes(flow, diferenca)).toBe(true);
    // 1.000,00 no banco contra 1.010,00 no Flow: sobram 10,00 no app
    expect(screen.getByText(/^R\$\s*10,00$/)).toHaveClass('valor-ganho');
  });

  it('com bancos: total informado, depois total do Flow, depois a diferença', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0, saldoDeclaradoCent: 100000 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    const informado = linhaTotal('Total informado');
    const flow = linhaTotal('Total calculado no Flow');
    const diferenca = screen.getByText(/Diferença/);
    expect(informado).toHaveTextContent(/R\$\s*1\.000,00$/);
    expect(flow).toHaveTextContent(/R\$\s*1\.010,00$/);
    expect(antes(informado, flow)).toBe(true);
    expect(antes(flow, diferenca)).toBe(true);
  });

  it('informar o saldo do segundo banco grava nele (não no primeiro) e passa a mostrar a diferença', async () => {
    const box = await comBoxESaldo();
    const bancoUm = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const bancoDois = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Dois'));
    await userEvent.keyboard('50000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await vi.waitFor(async () => {
      expect((await db.bancos.get(bancoDois.id))?.saldoDeclaradoCent).toBe(50000);
    });
    // discrimina uma implementação que gravasse sempre no primeiro banco da lista
    expect((await db.bancos.get(bancoUm.id))?.saldoDeclaradoCent).toBeNull();
    expect(await screen.findByText(/Diferença/)).toBeInTheDocument();
  });

  it('informar o saldo de um banco avisa "Saldos conferidos"', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Um'));
    await userEvent.keyboard('50000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Saldos conferidos'));
  });

  it('salvar a conferência dos bancos sem mudar nada não avisa', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    expect(useApp.getState().retorno).toBeNull();
  });

  it('na visão casa, informar o saldo de um banco avisa "Saldos conferidos"', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: 'casa' });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Um'));
    await userEvent.keyboard('50000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Saldos conferidos'));
  });

  it('tocar num banco sem digitar não sobrescreve o saldo dele ao salvar outro banco', async () => {
    // Reprodução do bug: CampoValor zera o buffer no primeiro foco (onChange(0)) mesmo sem o
    // usuário digitar nada (ver CampoValor.test.tsx). Um "tocados = qualquer onChange" gravaria
    // esse banco com zero só por ter sido focado.
    const box = await comBoxESaldo();
    const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    const bancoB = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    await repo.atualizarBanco(bancoA.id, { saldoDeclaradoCent: 77700, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    // Só toca no campo do Banco Um — foca e não digita nada.
    await userEvent.click(screen.getByLabelText('Banco Um'));
    // Edita de fato o Banco Dois.
    await userEvent.click(screen.getByLabelText('Banco Dois'));
    await userEvent.keyboard('30000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await vi.waitFor(async () => {
      expect((await db.bancos.get(bancoB.id))?.saldoDeclaradoCent).toBe(30000);
    });
    // O ponto do teste: o banco só tocado continua com o saldo antigo, não vira zero.
    expect((await db.bancos.get(bancoA.id))?.saldoDeclaradoCent).toBe(77700);
  });

  it('apagar os dígitos até zero grava zero de propósito', async () => {
    const box = await comBoxESaldo();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Um')); // foco zera o buffer
    await userEvent.keyboard('500'); // digita algo de verdade...
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}'); // ...e apaga tudo de volta a zero

    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await vi.waitFor(async () => {
      expect((await db.bancos.get(banco.id))?.saldoDeclaradoCent).toBe(0);
    });
  });

  it('banco nunca informado, só tocado sem digitar, continua null (não vira "informado zero")', async () => {
    const box = await comBoxESaldo();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Um'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    expect((await db.bancos.get(banco.id))?.saldoDeclaradoCent).toBeNull();
  });

  it('banco com saldo persistido negativo abre com o sinal "−" ativo e a magnitude certa', async () => {
    const box = await comBoxESaldo();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: -32100, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' })).toHaveTextContent('−');
    expect(screen.getByLabelText('Banco Um')).toHaveValue(formatarBRL(32100));
  });

  it('alternar o sinal (sem digitar nada) e salvar grava o valor negativo', async () => {
    // Este teste não digita nada — a única edição é o clique no botão de sinal. Se alternar o
    // sinal não marcasse o banco como editado, `mudancas` ficaria vazio e nada seria gravado
    // (o teste falharia com o valor antigo, positivo). Se o salvamento ignorasse o sinal e
    // gravasse sempre a magnitude, o teste falharia com o valor positivo em vez do negativo.
    const box = await comBoxESaldo();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: 5000, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await vi.waitFor(async () => {
      expect((await db.bancos.get(banco.id))?.saldoDeclaradoCent).toBe(-5000);
    });
  });

  it('alternar o sinal de volta para positivo e salvar grava positivo', async () => {
    const box = await comBoxESaldo();
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(banco.id, { saldoDeclaradoCent: -5000, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    await vi.waitFor(async () => {
      expect((await db.bancos.get(banco.id))?.saldoDeclaradoCent).toBe(5000);
    });
  });

  it('falha ao salvar mostra aviso e ainda assim recarrega', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    const erroSpy = vi.spyOn(repo, 'atualizarBanco').mockRejectedValue(new Error('falhou de propósito'));
    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByLabelText('Banco Um'));
    await userEvent.keyboard('5000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    expect(await screen.findByText(/nem tudo foi salvo/i)).toBeInTheDocument();
    expect(useApp.getState().retorno).toBeNull();
    erroSpy.mockRestore();
  });

  it('remonte é atômico: focar um banco antes do remonte não conta como segundo foco na instância nova', async () => {
    // Documenta o invariante: `primeiroFoco`/`editados` vivem em refs de `ConferenciaBancos`
    // (o pai), enquanto `CampoValor` guarda "já focado" por instância montada (o filho). Se o
    // remonte (mudança de `key` ao criar um banco novo) não desmontasse pai e filhos juntos, um
    // foco antes do remonte poderia "vazar" pra instância nova — tratando o primeiro foco de
    // verdade como se fosse o segundo, e zerando o saldo ao salvar.
    const box = await comBoxESaldo();
    const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await repo.atualizarBanco(bancoA.id, { saldoDeclaradoCent: 77700, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    // Foca o campo do banco A na instância ANTIGA, sem digitar nada.
    await userEvent.click(screen.getByLabelText('Banco Um'));

    // Cria um banco novo: muda `chaveBancos` e força o remonte de `ConferenciaBancos`.
    await repo.salvarBanco({ boxId: box.id, nome: 'Banco Dois', ordem: 1 });
    await act(async () => { await useApp.getState().recarregar(); });

    // Na instância NOVA, foca o mesmo campo de novo (primeiro foco de verdade desta instância)
    // e salva sem digitar nada.
    await userEvent.click(screen.getByLabelText('Banco Um'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência dos bancos' }));

    expect((await db.bancos.get(bancoA.id))?.saldoDeclaradoCent).toBe(77700);
  });

  it('excluir todos os bancos devolve a conferência antiga, com o valor preservado', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBox({ ...box, saldoDeclaradoCent: 12300, dataSaldoDeclarado: '2026-07-01' });
    const banco = await repo.salvarBanco({ boxId: box.id, nome: 'Banco Um', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });
    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.queryByLabelText('Saldo real no banco')).not.toBeInTheDocument();

    await repo.excluirBanco(banco.id);
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    // é isto que torna a entrega reversível: o valor antigo nunca foi apagado
    expect(await screen.findByLabelText('Saldo real no banco')).toHaveValue(formatarBRL(12300));
  });

  it('um banco: sem botão de transferência; dois bancos: botão aparece', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    const { unmount } = render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.queryByRole('button', { name: 'Transferir entre bancos' })).not.toBeInTheDocument();
    unmount();

    await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    await useApp.getState().recarregar();
    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.getByRole('button', { name: 'Transferir entre bancos' })).toBeInTheDocument();
  });

  it('na casa: sem botão de transferência', async () => {
    const agora = agoraISO();
    const box1 = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const box2 = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box1);
    await repo.salvarBox(box2);
    await repo.salvarBanco({ boxId: box1.id, nome: 'Bradesco', ordem: 0 });
    await repo.salvarBanco({ boxId: box2.id, nome: 'Nubank', ordem: 0 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: 'casa' });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    expect(screen.queryByRole('button', { name: 'Transferir entre bancos' })).not.toBeInTheDocument();
  });

  it('mesmo banco em De e Para desabilita o botão com mensagem de erro', async () => {
    const box = await comBoxESaldo();
    await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    const bancoB = await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Itaú', ordem: 2 });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Transferir entre bancos' }));
    // Trocar "De" para Nubank
    await userEvent.selectOptions(screen.getByLabelText('De'), bancoB.id);
    // Trocar "Para" para Nubank (deveria estar habilitado nesse ponto com 3 bancos)
    await userEvent.selectOptions(screen.getByLabelText('Para'), bancoB.id);

    expect(screen.getByRole('button', { name: 'Confirmar transferência' })).toBeDisabled();
    expect(screen.getByText('Escolha dois bancos diferentes.')).toBeInTheDocument();
  });

  it('saldo de cada banco aparece e muda ao trocar o banco', async () => {
    const box = await comBoxESaldo();
    const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    const bancoB = await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    const bancoC = await repo.salvarBanco({ boxId: box.id, nome: 'Itaú', ordem: 2 });
    await repo.atualizarBanco(bancoA.id, { saldoDeclaradoCent: 300000, dataSaldoDeclarado: '2026-07-01' });
    await repo.atualizarBanco(bancoB.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-07-01' });
    await repo.atualizarBanco(bancoC.id, { saldoDeclaradoCent: 12300, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Transferir entre bancos' }));

    // De = primeiro banco, Para = segundo
    expect(screen.getByText('R$ 3.000,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 500,00')).toBeInTheDocument();
    expect(screen.queryByText('R$ 123,00')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Para'), bancoC.id);
    expect(screen.getByText('R$ 123,00')).toBeInTheDocument();
    expect(screen.queryByText('R$ 500,00')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('De'), bancoB.id);
    expect(screen.getByText('R$ 500,00')).toBeInTheDocument();
    expect(screen.queryByText('R$ 3.000,00')).not.toBeInTheDocument();
  });

  it('banco sem saldo informado mostra "não informado"', async () => {
    const box = await comBoxESaldo();
    const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    await repo.atualizarBanco(bancoA.id, { saldoDeclaradoCent: 300000, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Transferir entre bancos' }));

    const form = screen.getByRole('button', { name: 'Confirmar transferência' }).closest('.item') as HTMLElement;
    expect(within(form).getByText('R$ 3.000,00')).toBeInTheDocument();
    expect(within(form).getAllByText('não informado')).toHaveLength(1);
  });

  it('depois de confirmar, mostra os nomes e o saldo antes e depois dos dois bancos', async () => {
    const box = await comBoxESaldo();
    const bancoA = await repo.salvarBanco({ boxId: box.id, nome: 'Bradesco', ordem: 0 });
    const bancoB = await repo.salvarBanco({ boxId: box.id, nome: 'Nubank', ordem: 1 });
    await repo.atualizarBanco(bancoA.id, { saldoDeclaradoCent: 300000, dataSaldoDeclarado: '2026-07-01' });
    await repo.atualizarBanco(bancoB.id, { saldoDeclaradoCent: 10000, dataSaldoDeclarado: '2026-07-01' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Transferir entre bancos' }));
    await userEvent.click(screen.getByLabelText('Valor'));
    await userEvent.keyboard('50000');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar transferência' }));

    expect(await screen.findByText('Transferência feita ✓')).toBeInTheDocument();
    // Origem: 3.000,00 -> 2.500,00 (perde exatamente 500,00). Destino: 100,00 -> 600,00.
    expect(screen.getByText('R$ 3.000,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 2.500,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 100,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 600,00')).toBeInTheDocument();
        expect(screen.getAllByText('Bradesco')).toHaveLength(2); // linha da conferência + resumo
    expect(screen.getAllByText('Nubank')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
    expect((await db.bancos.get(bancoA.id))?.saldoDeclaradoCent).toBe(300000);
  });
});

describe('fatura pendente na fila', () => {
  /** Cartão com a fatura de 08/2026 (R$ 900,00) já vencida, esperando na fila. */
  async function comFaturaVencida() {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cartao = await repo.salvarCartao({
      boxId: box.id, nome: 'Cartão', diaFechamento: 28, diaVencimento: 5,
    }, '2027-12-31');
    const catCartao = await repo.salvarCategoriaCartao({ cartaoId: cartao.id, nome: 'mercado', ordem: 0 });
    await repo.salvarCompraCartao({
      cartaoId: cartao.id, categoriaCartaoId: catCartao.id, data: '2026-07-05',
      valorTotal: 90000, parcelas: 1,
    }, '2027-12-31');
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-08-05' }); // dia do vencimento
    return { box, cartao };
  }

  it('oferece "Paguei outro valor" no lugar de "Descartar"', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await comFaturaVencida();

      render(<TelaHoje />);
      await abrirAba(/Pendentes/);
      expect(screen.getByRole('button', { name: /Paguei outro valor/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('pendente que não é fatura continua com "Descartar"', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

    render(<TelaHoje />);
    await abrirAba(/Pendentes/);
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Paguei outro valor/ })).not.toBeInTheDocument();
  });

  it('confirmar uma fatura avisa, mas não oferece Desfazer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await comFaturaVencida();

      render(<TelaHoje />);
      await abrirAba(/Pendentes/);
      await userEvent.click(screen.getByRole('button', { name: /^Confirmar / }));

      await waitFor(() => expect(useApp.getState().retorno).not.toBeNull());
      expect(useApp.getState().retorno!.texto.startsWith('Confirmado: ')).toBe(true);
      expect(useApp.getState().retorno!.desfazer).toBeUndefined();
    } finally { vi.useRealTimers(); }
  });

  it('descartar tira o pendente da fila na hora e oferece Desfazer', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
    const previsto = await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

    render(<TelaHoje />);
    await abrirAba(/Pendentes/);

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    await screen.findByText(/Nada a confirmar — tudo em dia./);
    expect(await db.lancamentos.get(previsto.id)).toBeUndefined();
    const retorno = useApp.getState().retorno!;
    expect(retorno.texto).toBe('Previsto descartado');

    await retorno.desfazer!();
    expect(await db.lancamentos.get(previsto.id)).toEqual(previsto);
  });

  it('o botão abre a folha de pagamento já com o total da fatura', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-07-01T12:00:00'));
      await comFaturaVencida();

      render(<TelaHoje />);
      await abrirAba(/Pendentes/);
      await userEvent.click(screen.getByRole('button', { name: /Paguei outro valor/ }));

      expect(await screen.findByRole('dialog', { name: 'Pagamento da fatura' })).toBeInTheDocument();
      expect(screen.getByLabelText('Quanto você pagou')).toHaveValue(formatarBRL(90000));
    } finally { vi.useRealTimers(); }
  });
});

/** Monta uma box com um previsto comum de gasto na fila de Pendentes. */
async function cenarioPendenteComum(valor = 12000) {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-08-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'luz', tipo: 'gasto', ordem: 0 });
  const lanc = await repo.salvarLancamento({
    boxId: box.id, categoriaId: cat.id, data: '2026-08-27', valor, status: 'previsto',
  });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-08-27' });
  return { box, cat, lanc };
}

it('tocar no valor de um previsto comum abre os campos de correção', async () => {
  await cenarioPendenteComum();

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  expect(screen.queryByLabelText('Valor pago')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));

  expect(await screen.findByLabelText('Valor pago')).toBeInTheDocument();
  expect(screen.getByLabelText('Data do pagamento')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
});

it('pendente de estorno aparece verde, com o rótulo "estorno"', async () => {
  await cenarioPendenteComum(-4000);

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  const botao = screen.getByRole('button', { name: 'Corrigir valor de luz' });
  expect(botao).toHaveClass('valor-ganho');
  expect(botao.textContent?.replace(/\s/g, ' ')).toBe('R$ 40,00');
  const item = botao.closest('.item') as HTMLElement;
  expect(item).toHaveTextContent('estorno');
  // Rótulo deve estar ao lado do nome da categoria, não da data
  const badge = within(item).getByText('estorno');
  expect(badge.parentElement).toHaveTextContent('luz');
  expect(badge.parentElement?.textContent).not.toContain('27/08'); // não contém a data
});

it('cancelar a correção fecha os campos sem gravar nada', async () => {
  const { lanc } = await cenarioPendenteComum();

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

  await waitFor(() => expect(screen.queryByLabelText('Valor pago')).not.toBeInTheDocument());
  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.status).toBe('previsto');
  expect(salvo?.valor).toBe(12000);
});

it('abrir a correção de um item fecha a do outro', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-08-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const net = await repo.salvarCategoria({ boxId: box.id, nome: 'luz', tipo: 'gasto', ordem: 0 });
  const agua = await repo.salvarCategoria({ boxId: box.id, nome: 'agua', tipo: 'gasto', ordem: 1 });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: net.id, data: '2026-08-27', valor: 12000, status: 'previsto' });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: agua.id, data: '2026-08-27', valor: 8000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-08-27' });

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  await screen.findByLabelText('Valor pago');
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de agua' }));

  await waitFor(() => expect(screen.getAllByLabelText('Valor pago')).toHaveLength(1));
});

it('confirma o pendente com o valor corrigido e o tira da fila', async () => {
  const { lanc } = await cenarioPendenteComum();

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  await userEvent.type(await screen.findByLabelText('Valor pago'), '13700');
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar luz' }));

  await screen.findByText(/Nada a confirmar — tudo em dia./);
  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.status).toBe('efetivo');
  expect(salvo?.valor).toBe(13700);
});

it('confirma o pendente com a data corrigida', async () => {
  const { lanc } = await cenarioPendenteComum();

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  const data = await screen.findByLabelText('Data do pagamento');
  await userEvent.clear(data);
  await userEvent.type(data, '2026-08-25');
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar luz' }));

  await screen.findByText(/Nada a confirmar — tudo em dia./);
  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.data).toBe('2026-08-25');
});

it('previsto com valor negativo continua negativo depois de corrigido', async () => {
  const { lanc } = await cenarioPendenteComum(-4000);

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  await userEvent.type(await screen.findByLabelText('Valor pago'), '5000');
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar luz' }));

  await screen.findByText(/Nada a confirmar — tudo em dia./);
  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.valor).toBe(-5000);
});

it('confirma pendente de valor negativo sem mexer em nada, preservando valor e sinal', async () => {
  const { lanc } = await cenarioPendenteComum(-4000);

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);
  await userEvent.click(screen.getByRole('button', { name: 'Corrigir valor de luz' }));
  await screen.findByLabelText('Valor pago'); // aguarda abertura dos campos
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar luz' }));

  await screen.findByText(/Nada a confirmar — tudo em dia./);
  const salvo = await db.lancamentos.get(lanc.id);
  expect(salvo?.status).toBe('efetivo');
  expect(salvo?.valor).toBe(-4000);
  expect(salvo?.data).toBe('2026-08-27');
});

it('a fatura de cartão não ganha o gesto e mantém "Paguei outro valor"', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-08-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'fatura cartao', tipo: 'gasto', ordem: 0 });
  await db.lancamentos.add({
    id: novoId(), boxId: box.id, categoriaId: cat.id, data: '2026-08-27', valor: 50000,
    status: 'previsto', origem: 'cartao', cartaoId: novoId(), faturaMes: '2026-08',
    criadoEm: agora, alteradoEm: agora,
  });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-08-27' });

  render(<TelaHoje />);
  await abrirAba(/Pendentes/);

  expect(screen.queryByRole('button', { name: 'Corrigir valor de fatura cartao' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Paguei outro valor/ })).toBeInTheDocument();
});

it('a diferença dos próximos 28 dias usa só a cor, sem sinal nem seta', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-10', valor: 80000, status: 'previsto' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);

  const pilula = screen.getByText(`${formatarBRL(80000).replace(/\s/g, ' ')} nos próximos 28 dias`);
  expect(pilula).toHaveClass('delta', 'pos');
  expect(pilula.textContent).not.toMatch(/^[−+]/);
});

it('conferência: um centavo de diferença não é "Bate certinho", e a data sai em DD/MM/AAAA', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'a', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'cat1', tipo: 'ganho', ordem: 0 });
  await repo.salvarBox({ ...box, saldoDeclaradoCent: 100001, dataSaldoDeclarado: '2026-07-02' });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  await abrirAba('Conferir');
  // Mesmo critério da conferência da fatura (TelaCartao): só diferença zero bate.
  expect(screen.queryByText(/Bate certinho/)).not.toBeInTheDocument();
  expect(screen.getByText(/Diferença/)).toBeInTheDocument();
  expect(screen.getByText(/conferido em 02\/07\/2026/)).toBeInTheDocument();
});

it('link sob o mini-gráfico leva ao Fluxo na aba Gráfico', async () => {
  const agora = agoraISO();
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  await userEvent.click(screen.getByRole('button', { name: 'Ver gráfico completo na aba Fluxo →' }));

  expect(useApp.getState().aba).toBe('fluxo');
  expect(useApp.getState().fluxoAba).toBe('grafico');
});

it('sem série para desenhar, não mostra o link do gráfico', async () => {
  const agora = agoraISO();
  // saldo começa depois de hoje + 28: a janela do mini-gráfico fica vazia
  const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-12-01', criadoEm: agora, alteradoEm: agora };
  await repo.salvarBox(box);
  await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
  await useApp.getState().iniciar();
  useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

  render(<TelaHoje />);
  expect(screen.getByText(/Saldo hoje/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ver gráfico completo na aba Fluxo →' })).not.toBeInTheDocument();
});

describe('Hoje no modo Simples', () => {
  async function montarSimples(opcoes: { bancos?: boolean; mudancas?: boolean; backupEm?: string | null } = {}) {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 1000, status: 'efetivo' });
    let bancoId = '';
    if (opcoes.bancos) {
      const b = await repo.salvarBanco({ boxId: box.id, nome: 'Banco A', ordem: 0 });
      await repo.atualizarBanco(b.id, { saldoDeclaradoCent: 70000, dataSaldoDeclarado: '2026-07-01' });
      bancoId = b.id;
    }
    await repo.salvarModo('hoje', 'simples');
    await repo.salvarConfig({ mudancasDesdeBackup: opcoes.mudancas ?? false, ultimoBackupEm: opcoes.backupEm ?? null });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-26', aba: 'hoje', ajustesSecao: null });
    render(<TelaHoje />);
    return { box, bancoId };
  }
  const local = (dia: number) => new Date(2026, 6, dia, 12).toISOString();

  it('Visão sem rodapé de backup quando está tudo bem', async () => {
    await montarSimples({ mudancas: true, backupEm: local(23) });
    expect(screen.getByText('Saldo hoje · eitor')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Último backup/ })).not.toBeInTheDocument();
  });

  it('Visão mantém o aviso só quando o backup passou do limite vermelho', async () => {
    await montarSimples({ mudancas: true, backupEm: local(12) });
    const rodape = screen.getByRole('button', { name: /Último backup: há 14 dias/ });
    expect(rodape).toHaveClass('aviso-urgente');
  });

  it('Conferir tem um campo único, sem sinal, sem transferência e sem lista por banco', async () => {
    await montarSimples({ bancos: true });
    await abrirAba('Conferir');
    expect(screen.getByLabelText('Saldo real no banco')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Alternar sinal/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/↔/)).not.toBeInTheDocument();
    expect(screen.queryByText('Banco A')).not.toBeInTheDocument();
    expect(screen.getByText('Total calculado no Flow')).toBeInTheDocument();
  });

  it('saldo declarado negativo: o botão de sinal aparece e digitar 300 sem mexer no sinal grava −300', async () => {
    const { box } = await montarSimples();
    await db.boxes.update(box.id, { saldoDeclaradoCent: -50000, dataSaldoDeclarado: '2026-07-25' });
    await act(async () => { await useApp.getState().recarregar(); });
    useApp.setState({ hoje: '2026-07-26' });
    await abrirAba('Conferir');
    const sinal = screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' });
    expect(sinal).toHaveTextContent('−');
    await userEvent.clear(screen.getByLabelText('Saldo real no banco'));
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '300,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(async () => expect((await db.boxes.get(box.id))?.saldoDeclaradoCent).toBe(-30000));
    expect(screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' })).toHaveTextContent('−');
  });

  it('saldo declarado negativo: o sinal pode ser trocado para positivo no Simples', async () => {
    const { box } = await montarSimples();
    await db.boxes.update(box.id, { saldoDeclaradoCent: -50000, dataSaldoDeclarado: '2026-07-25' });
    await act(async () => { await useApp.getState().recarregar(); });
    useApp.setState({ hoje: '2026-07-26' });
    await abrirAba('Conferir');
    await userEvent.click(screen.getByRole('button', { name: 'Alternar sinal (positivo/negativo)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(async () => expect((await db.boxes.get(box.id))?.saldoDeclaradoCent).toBe(50000));
  });

  it('saldo declarado positivo ou ausente: sem botão de sinal e grava positivo', async () => {
    const { box } = await montarSimples();
    await db.boxes.update(box.id, { saldoDeclaradoCent: 50000, dataSaldoDeclarado: '2026-07-25' });
    await act(async () => { await useApp.getState().recarregar(); });
    useApp.setState({ hoje: '2026-07-26' });
    await abrirAba('Conferir');
    expect(screen.queryByRole('button', { name: /Alternar sinal/ })).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Saldo real no banco'));
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '300,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(async () => expect((await db.boxes.get(box.id))?.saldoDeclaradoCent).toBe(30000));
  });

  it('salvar grava o saldo declarado da box, sem criar lançamento nem mexer nos bancos', async () => {
    const { box, bancoId } = await montarSimples({ bancos: true });
    const antes = await db.lancamentos.count();
    await abrirAba('Conferir');
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1050,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/falta inserir/)).toBeInTheDocument();
    expect((await db.boxes.get(box.id))?.saldoDeclaradoCent).toBe(105000);
    expect(await db.lancamentos.count()).toBe(antes);
    const banco = await db.bancos.get(bancoId);
    expect(banco?.saldoDeclaradoCent).toBe(70000);
    expect(banco?.dataSaldoDeclarado).toBe('2026-07-01');
  });

  it('na visão casa grava em config.saldoDeclaradoCent', async () => {
    await montarSimples();
    useApp.setState({ boxSel: 'casa' });
    await abrirAba('Conferir');
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1010,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/conferido em/)).toBeInTheDocument();
    expect((await db.config.toCollection().first())?.saldoDeclaradoCent).toBe(101000);
  });

  it('voltar ao Avançado mostra os saldos por banco intactos', async () => {
    await montarSimples({ bancos: true });
    await abrirAba('Conferir');
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '900,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await screen.findByText(/falta inserir|sobra no Flow|Bate/);
    await act(async () => {
      await repo.salvarModo('hoje', 'avancado');
      await useApp.getState().recarregar();
    });
    expect(await screen.findByText('Banco A')).toBeInTheDocument();
    expect(screen.getByDisplayValue(/700,00/)).toBeInTheDocument();
  });
});

describe('selo da box nos pendentes', () => {
  async function montar(boxSel: 'casa' | 'ana') {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    const catA = await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
    const catB = await repo.salvarCategoria({ boxId: bruno.id, nome: 'aluguel', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: ana.id, categoriaId: catA.id, data: '2026-07-01', valor: 15000, status: 'previsto' });
    await repo.salvarLancamento({ boxId: bruno.id, categoriaId: catB.id, data: '2026-07-01', valor: 90000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: boxSel === 'casa' ? 'casa' : ana.id, hoje: '2026-07-02' });
    render(<TelaHoje />);
    await abrirAba(/Pendentes/);
  }

  it('na casa, cada pendente mostra a box de origem', async () => {
    await montar('casa');
    const mercado = screen.getByText(/mercado/).closest('.item') as HTMLElement;
    const aluguel = screen.getByText(/aluguel/).closest('.item') as HTMLElement;
    expect(within(mercado).getByText('ana')).toHaveClass('badge');
    expect(within(aluguel).getByText('bruno')).toHaveClass('badge');
  });

  it('numa box só, nenhum pendente mostra selo de box', async () => {
    await montar('ana');
    const mercado = screen.getByText(/mercado/).closest('.item') as HTMLElement;
    expect(within(mercado).queryByText('ana')).not.toBeInTheDocument();
  });
});

describe('saldo por box na casa', () => {
  async function montar(boxSel: 'casa' | 'ana') {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 }); // sem categoria a tela mostra o primeiro uso
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: boxSel === 'casa' ? 'casa' : ana.id, hoje: '2026-07-02' });
    render(<TelaHoje />);
  }

  it('na casa, o card mostra uma linha por box e o total', async () => {
    await montar('casa');
    expect(screen.getByText('ana')).toBeInTheDocument();
    expect(screen.getByText('bruno')).toBeInTheDocument();
    const linha = (nome: string) => screen.getByText(nome).closest('.linha-topo') as HTMLElement;
    const semEspaco = (t: string | null) => (t ?? '').replace(/\s/g, ' ');
    expect(semEspaco(linha('ana').textContent)).toContain(semEspaco(formatarSaldo(100000)));
    expect(semEspaco(linha('bruno').textContent)).toContain(semEspaco(formatarSaldo(50000)));
  });

  it('na casa, a box "casa" sem lançamento não aparece entre as linhas de saldo', async () => {
    await montar('casa');
    expect(screen.getByText('ana')).toBeInTheDocument();
    expect(screen.queryByText('casa')).not.toBeInTheDocument();
  });

  it('numa box só, o card não mostra linhas por box', async () => {
    await montar('ana');
    expect(screen.queryByText('bruno')).not.toBeInTheDocument();
  });
});

describe('Conferir na casa, por box', () => {
  async function montarCasa() {
    const agora = agoraISO();
    const base = { dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, ...base };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, ...base };
    const casa = { id: novoId(), nome: 'casa', saldoInicial: null, dataSaldoInicial: null, criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    await repo.salvarBox(casa);
    await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
    const nubank = await repo.salvarBanco({ boxId: bruno.id, nome: 'Nubank', ordem: 0 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: 'casa', hoje: '2026-07-02' });
    render(<TelaHoje />);
    await abrirAba('Conferir');
    return { ana, bruno, nubank };
  }

  it('mostra uma seção por box; a box sem bancos tem "Saldo da box" e a com bancos mostra os bancos', async () => {
    await montarCasa();
    const grupos = Array.from(document.querySelectorAll('.conferencia-bancos .rotulo-grupo')).map((e) => e.textContent);
    // a ordem das boxes é a de `dados.boxes` (ids aleatórios), então só o conjunto importa
    expect(grupos[0]).toBe('Saldo real em cada box');
    expect(grupos.slice(1).sort()).toEqual(['ana', 'bruno']);
    expect(screen.getByLabelText('Saldo da box ana')).toBeInTheDocument();
    expect(screen.getByLabelText('Nubank')).toBeInTheDocument();
  });

  it('sem nenhuma box informada, pede o saldo de cada uma e não afirma diferença', async () => {
    await montarCasa();
    expect(screen.getByText(/^Informe o saldo de (ana, bruno|bruno, ana) para conferir\.$/)).toBeInTheDocument();
    expect(screen.queryByText(/Diferença|Bate certinho/)).not.toBeInTheDocument();
    expect(screen.getByText('Total calculado no Flow')).toBeInTheDocument();
  });

  it('informar o saldo da box sem bancos grava na box e a frase continua pedindo a outra', async () => {
    const { ana } = await montarCasa();
    await userEvent.type(screen.getByLabelText('Saldo da box ana'), '100000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência' }));
    await waitFor(async () => expect((await db.boxes.get(ana.id))?.saldoDeclaradoCent).toBe(100000));
    expect((await db.boxes.get(ana.id))?.dataSaldoDeclarado).toBe('2026-07-02');
    expect(await screen.findByText('Informe o saldo de bruno para conferir.')).toBeInTheDocument();
  });

  it('com todas informadas mostra o total informado, o do Flow e a diferença', async () => {
    const { nubank } = await montarCasa();
    await userEvent.type(screen.getByLabelText('Saldo da box ana'), '100000');
    await userEvent.type(screen.getByLabelText('Nubank'), '40000');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência' }));
    await waitFor(async () => expect((await db.bancos.get(nubank.id))?.saldoDeclaradoCent).toBe(40000));
    expect(await screen.findByText(/sobra no Flow/)).toBeInTheDocument();
    expect(screen.getByText('Total informado')).toBeInTheDocument();
    expect(screen.getByText('Total calculado no Flow')).toBeInTheDocument();
  });

  it('o botão de sinal de cada linha alterna o sinal e grava o valor negativo', async () => {
    const { ana } = await montarCasa();
    const sinalDe = (rotulo: string) => within(screen.getByLabelText(rotulo).closest('.linha-banco') as HTMLElement)
      .getByRole('button', { name: 'Alternar sinal (positivo/negativo)' });
    expect(screen.getAllByRole('button', { name: 'Alternar sinal (positivo/negativo)' })).toHaveLength(2);
    await userEvent.type(screen.getByLabelText('Saldo da box ana'), '5000');
    await userEvent.click(sinalDe('Saldo da box ana'));
    expect(sinalDe('Saldo da box ana')).toHaveTextContent('−');
    expect(sinalDe('Nubank')).toHaveTextContent('+');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência' }));
    await waitFor(async () => expect((await db.boxes.get(ana.id))?.saldoDeclaradoCent).toBe(-5000));
  });

  it('salvar sem mexer em nada não grava nada', async () => {
    const { ana } = await montarCasa();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conferência' }));
    expect((await db.boxes.get(ana.id))?.saldoDeclaradoCent).toBeUndefined();
  });
});

describe('retorno ao salvar a conferência de saldo', () => {
  it('salvar o saldo real avisa "Saldo conferido"', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });

    render(<TelaHoje />);
    await abrirAba('Conferir');
    await userEvent.type(screen.getByLabelText('Saldo real no banco'), '1050,00');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(useApp.getState().retorno?.texto).toBe('Saldo conferido'));
  });

  it('salvar sem mudar o saldo real não grava nem avisa', async () => {
    const agora = agoraISO();
    const box = {
      id: novoId(), nome: 'eitor', saldoInicial: 100000, dataSaldoInicial: '2026-07-01',
      saldoDeclaradoCent: 105000, dataSaldoDeclarado: '2026-07-02', criadoEm: agora, alteradoEm: agora,
    };
    await repo.salvarBox(box);
    await repo.salvarCategoria({ boxId: box.id, nome: 'salario', tipo: 'ganho', ordem: 0 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    // Espiões: a gravação, se existisse, aconteceria dentro do clique, antes de qualquer await.
    const gravaConfig = vi.spyOn(repo, 'salvarConfig');
    const gravaBox = vi.spyOn(repo, 'salvarBox');
    try {
      render(<TelaHoje />);
      await abrirAba('Conferir');
      await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

      expect(gravaBox).not.toHaveBeenCalled();
      expect(gravaConfig).not.toHaveBeenCalled();
      expect(useApp.getState().retorno).toBeNull();
    } finally {
      gravaConfig.mockRestore();
      gravaBox.mockRestore();
    }
  });
});

describe('card de pendentes na Visão', () => {
  it('a Visão mostra o card de pendentes acima do saldo', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
    render(<TelaHoje />);

    const titulo = await screen.findByText('Pendentes · 1', { selector: '.rotulo' });
    const saldo = screen.getByText(/Saldo hoje/);
    // o card vem antes do saldo no documento
    expect(titulo.compareDocumentPosition(saldo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('confirmar pelo card tira o item, atualiza a pílula e some com o card', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    const previsto = await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
    render(<TelaHoje />);

    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar moradia' }));

    await waitFor(() => expect(screen.queryByText(/^Pendentes ·/, { selector: '.rotulo' })).not.toBeInTheDocument());
    expect(screen.getByRole('tab', { name: 'Pendentes · 0' })).toBeInTheDocument();
    expect((await db.lancamentos.get(previsto.id))!.status).toBe('efetivo');
    expect(useApp.getState().retorno!.texto).toBe('Confirmado: moradia');
  });

  it('sem pendentes a Visão não mostra o card', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    render(<TelaHoje />);

    await screen.findByText(/Saldo hoje/);
    expect(screen.queryByText(/^Pendentes ·/, { selector: '.rotulo' })).not.toBeInTheDocument();
  });

  it('"Ver os N" troca para a pílula Pendentes', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    for (const data of ['2026-06-29', '2026-06-30', '2026-07-01']) {
      await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data, valor: 50000, status: 'previsto' });
    }
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    render(<TelaHoje />);

    await userEvent.click(await screen.findByRole('button', { name: 'Ver os 3 →' }));

    expect(screen.getByRole('tab', { name: 'Pendentes · 3' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('button', { name: 'Descartar' })).toHaveLength(3);
  });

  it('previsto além de 3 dias não entra no card', async () => {
    const agora = agoraISO();
    const box = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-06', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    render(<TelaHoje />);

    await screen.findByText(/Saldo hoje/);
    expect(screen.queryByText(/^Pendentes ·/, { selector: '.rotulo' })).not.toBeInTheDocument();
  });

  it('no primeiro uso o card aparece mesmo sem o saldo', async () => {
    const agora = agoraISO();
    // box sem saldo próprio: dispara o primeiro uso, mas a categoria continua visível
    const box = { id: novoId(), nome: 'carteira', saldoInicial: null, dataSaldoInicial: null, criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(box);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02', retorno: null });
    render(<TelaHoje />);

    await screen.findByText('Pendentes · 1', { selector: '.rotulo' });
    expect(screen.getByText(/Primeira vez por aqui/)).toBeInTheDocument();
  });

  it('na visão casa a linha do card mostra a box', async () => {
    const agora = agoraISO();
    const carteira = { id: novoId(), nome: 'carteira', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const poupanca = { id: novoId(), nome: 'poupanca', saldoInicial: 200000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(carteira);
    await repo.salvarBox(poupanca);
    const catCarteira = await repo.salvarCategoria({ boxId: carteira.id, nome: 'moradia', tipo: 'gasto', ordem: 0 });
    const catPoupanca = await repo.salvarCategoria({ boxId: poupanca.id, nome: 'seguro', tipo: 'gasto', ordem: 0 });
    await repo.salvarLancamento({ boxId: carteira.id, categoriaId: catCarteira.id, data: '2026-07-01', valor: 50000, status: 'previsto' });
    await repo.salvarLancamento({ boxId: poupanca.id, categoriaId: catPoupanca.id, data: '2026-07-01', valor: 30000, status: 'previsto' });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: 'casa', hoje: '2026-07-02', retorno: null });
    render(<TelaHoje />);

    await screen.findByText('Pendentes · 2', { selector: '.rotulo' });
    const card = document.querySelector('.pendentes-resumo') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('carteira');
    expect(card.textContent).toContain('poupanca');
  });
});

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
    // Sem categoria a tela mostra o primeiro uso, e não o card.
    await repo.salvarCategoria({ boxId: box.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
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
    // Ganho previsto de 200,00 em 02/07 (hoje). `saldoProjetado` é cumulativo: um previsto
    // depois de hoje não aparece em "projetado" de hoje. Com a data em hoje:
    // projetado de hoje = 1.200,00 − 300,00 = 900,00; efetivo de hoje = 700,00; delta = 200,00.
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-02', valor: 20000, status: 'previsto' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    const { container } = render(<TelaHoje />);
    expect(saldoGrande(container)).toBe(plano(formatarBRL(70000)));
    expect(screen.getByText(textoDoP(`projetado: ${formatarBRL(90000)}`))).toBeInTheDocument();
    expect(container.querySelector('.delta')?.textContent).toMatch(/200,00 nos próximos 28 dias/);
  });

  it('na visão casa, cada box mostra o disponível dela e a soma bate com o card', async () => {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: 50000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    // Sem categoria a tela mostra o primeiro uso, e não o card.
    await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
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
    expect(linhas).toContain(plano(`ana${formatarBRL(80000)}`));
    expect(linhas).toContain(plano(`bruno${formatarBRL(40000)}`));
    expect(screen.getByText(textoDoP(`Reservado: ${formatarBRL(30000)}`))).toBeInTheDocument();
  });

  it('a conferência continua com o total real (R$ 1.000,00), não com o disponível', async () => {
    await montar(30000);
    render(<TelaHoje />);
    await userEvent.click(screen.getByRole('tab', { name: 'Conferir' }));
    const linha = screen.getByText('Total calculado no Flow').closest('.total') as HTMLElement;
    expect(plano(linha.textContent ?? '')).toBe(plano(`Total calculado no Flow${formatarBRL(100000)}`));
  });

  it('banco abaixo da reserva mostra o aviso "Reserva · repor" acima do Saldo hoje', async () => {
    await montar(30000, 20000);
    const { container } = render(<TelaHoje />);
    // reserva 300,00 − saldo 200,00 = 100,00 abaixo da reserva
    const rotulos = [...container.querySelectorAll('.rotulo')].map((r) => r.textContent);
    expect(rotulos[0]).toBe('Reserva · repor');
    expect(rotulos[1]).toMatch(/^Saldo hoje/);
    expect(container.querySelector('.card.pendentes-resumo')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN'
      && plano(el.textContent ?? '') === plano(`Banco Azul está ${formatarBRL(10000)} abaixo da reserva — transfira para repor.`)))
      .toBeInTheDocument();
  });

  it('com pendente e banco abaixo da reserva, a ordem é Pendentes → Reserva · repor → Saldo hoje', async () => {
    const { box } = await montar(30000, 20000);
    const cat = await repo.salvarCategoria({ boxId: box.id, nome: 'moradia', tipo: 'gasto', ordem: 1 });
    await repo.salvarLancamento({ boxId: box.id, categoriaId: cat.id, data: '2026-07-01', valor: 5000, status: 'previsto' });
    await useApp.getState().recarregar();
    useApp.setState({ boxSel: box.id, hoje: '2026-07-02' });
    const { container } = render(<TelaHoje />);
    const rotulos = [...container.querySelectorAll('.rotulo')].map((r) => r.textContent ?? '');
    expect(rotulos[0]).toBe('Pendentes · 1');
    expect(rotulos[1]).toBe('Reserva · repor');
    expect(rotulos[2]).toMatch(/^Saldo hoje/);
  });

  it('na casa, a box só com banco reservado (sem saldo nem lançamento) ganha linha e a soma bate com o card', async () => {
    const agora = agoraISO();
    const ana = { id: novoId(), nome: 'ana', saldoInicial: 100000, dataSaldoInicial: '2026-01-01', criadoEm: agora, alteradoEm: agora };
    const bruno = { id: novoId(), nome: 'bruno', saldoInicial: null, dataSaldoInicial: null, criadoEm: agora, alteradoEm: agora };
    await repo.salvarBox(ana);
    await repo.salvarBox(bruno);
    await repo.salvarCategoria({ boxId: ana.id, nome: 'mercado', tipo: 'gasto', ordem: 0 });
    const bA = await repo.salvarBanco({ boxId: ana.id, nome: 'Banco Azul', ordem: 0 });
    const bB = await repo.salvarBanco({ boxId: bruno.id, nome: 'Verde', ordem: 0 });
    await repo.atualizarBanco(bA.id, { reservaCent: 20000 });
    await repo.atualizarBanco(bB.id, { reservaCent: 10000 });
    await useApp.getState().iniciar();
    useApp.setState({ boxSel: 'casa', hoje: '2026-07-02', retorno: null });
    const { container } = render(<TelaHoje />);
    // card: 1.000,00 − 200,00 − 100,00 = 700,00; ana 800,00; bruno 0 − 100,00 = −100,00 (800 − 100 = 700)
    expect(saldoGrande(container)).toBe(plano(formatarSaldo(70000)));
    const linhas = [...container.querySelectorAll('.linha-topo')].map((l) => plano(l.textContent ?? ''));
    expect(linhas).toContain(plano(`ana${formatarSaldo(80000)}`));
    expect(linhas).toContain(plano(`bruno${formatarSaldo(-10000)}`));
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
