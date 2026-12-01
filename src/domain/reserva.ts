import { bancosDaBox, saldoCalculadoBanco, type DadosDeBanco } from './bancos';
import type { DiaSaldo } from './projection';
import type { Banco, ID } from './types';

/** Soma das reservas dos bancos das boxes da visão. Banco sem reserva (ausente, `null` ou `0`)
 *  não soma. Box sem bancos não tem reserva. Devolve `0` sem nenhuma reserva. */
export function reservaDaVisao(bancos: Banco[], boxIds: readonly ID[]): number {
  return bancos
    .filter((b) => boxIds.includes(b.boxId))
    .reduce((soma, b) => soma + Math.max(0, b.reservaCent ?? 0), 0);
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

/** Bancos com reserva cujo saldo é menor que a reserva, na ordem de Ajustes.
 *  `faltaCent` é `reserva − saldo`. Banco sem saldo informado (`saldoCalculadoBanco` nulo) não
 *  entra: sem saldo não há como saber. Usa o mesmo saldo calculado de Ajustes → Bancos
 *  (`saldoCalculadoBanco`), que já ignora previstos e cenários. */
export function bancosAbaixoDaReserva(
  boxIds: readonly ID[], dados: DadosDeBanco,
): BancoAbaixoDaReserva[] {
  const lista: BancoAbaixoDaReserva[] = [];
  for (const banco of bancosDaBox(dados.bancos, boxIds)) {
    const reserva = banco.reservaCent ?? 0;
    if (reserva <= 0) continue;
    const saldo = saldoCalculadoBanco(banco, dados);
    if (saldo == null || saldo >= reserva) continue;
    lista.push({ banco, faltaCent: reserva - saldo });
  }
  return lista;
}
