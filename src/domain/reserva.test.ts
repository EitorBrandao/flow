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
