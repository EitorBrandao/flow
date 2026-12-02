import { normalizarBusca, textoBate, valorBate } from '../domain/buscaTexto';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Maximize2, Search } from 'lucide-react';
import { itemFaturaBate } from '../domain/buscaFatura';
import { addDias, formatarDataBR } from '../domain/dates';
import { bancosDaBox, lancamentoNoFiltro, nomeBancoDoLancamento, type FiltroBanco } from '../domain/bancos';
import { ajustesDoCartao, calcularFaturas, type Fatura } from '../domain/fatura';
import { classeEfeito, efeitoNoSaldo, formatarBRL, formatarSaldo } from '../domain/money';
import { notaExibivel } from '../domain/notas';
import { projetarBoxes } from '../domain/projection';
import { descontarReserva, reservaDaVisao } from '../domain/reserva';
import type { Lancamento } from '../domain/types';
import { boxIdsSelecionadas, cenariosLigados, useApp, type AbaFluxo } from '../state/store';
import BalanceChart from './BalanceChart';
import CampoData from './CampoData';
import FaturaResumo from './FaturaResumo';
import LancEditor from './LancEditor';
import type { ItemDia } from './FluxoChartModal';
import SeloBox from './SeloBox';
import SeletorFiltroBanco from './SeletorFiltroBanco';
import SimuladorFluxo from './SimuladorFluxo';
import SimuladorSimples from './SimuladorSimples';
import TransferenciaSheet from './TransferenciaSheet';
import { useModo } from './useModo';

const FluxoChartModal = lazy(() => import('./FluxoChartModal'));

// NOTA DE PATCH (nível 1): abas Gráfico/Lista via `.pills` (sem classe nova) — o gráfico
// deixa de ficar sempre expandido no topo, e a busca/filtros da lista ficam recolhidos
// atrás do ícone de lupa (`filtrosAbertos`), abrindo sozinhos se algum filtro já está ativo.

function dataBonita(d: string): string {
  const [ano, mes, dia] = d.split('-');
  const semana = new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' });
  return `${semana} ${dia}/${mes}/${ano}`;
}

export default function TelaFluxo() {
  const { dados, boxSel, hoje, fluxoAba, limparFluxoAba } = useApp();
  const modo = useModo('fluxo');
  const simples = modo === 'simples';
  const [editando, setEditando] = useState<Lancamento | null>(null);
  const [faturaSel, setFaturaSel] = useState<Lancamento | null>(null);
  const [transferenciaSel, setTransferenciaSel] = useState<Lancamento | null>(null);
  const [graficoExpandido, setGraficoExpandido] = useState(false);
  const [diasAtras, setDiasAtras] = useState(14);
  const [busca, setBusca] = useState('');
  const [dataDe, setDataDe] = useState('');
  const [dataAte, setDataAte] = useState('');
  const [periodoAtivo, setPeriodoAtivo] = useState(false);
  // A aba pedida de fora (Hoje → "Ver gráfico completo") vale só na chegada.
  const [abaFluxo, setAbaFluxo] = useState<AbaFluxo>(() => fluxoAba ?? 'lista');
  useEffect(() => {
    if (fluxoAba) limparFluxoAba();
  }, [fluxoAba, limparFluxoAba]);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [filtroBanco, setFiltroBanco] = useState<FiltroBanco>('todos');
  useEffect(() => {
    setFiltroBanco('todos');
  }, [boxSel]);
  const ids = dados ? boxIdsSelecionadas(dados, boxSel) : [];
  const ligados = dados ? cenariosLigados(dados, boxSel) : new Set<string>();

  // Uma vez por render: o desconto da série e a linha "Reservado" usam o mesmo valor.
  const reserva = dados ? reservaDaVisao(dados.bancos, ids) : 0;
  // A série mostrada é a do disponível: a projeção real sem a reserva dos bancos da visão.
  const serie = useMemo(
    () => dados ? descontarReserva(projetarBoxes(ids, {
      boxes: dados.boxes, categorias: dados.categorias, lancamentos: dados.lancamentos,
      cenariosLigados: ligados, horizonte: dados.config.horizonteProjecao,
    }), reserva) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dados, boxSel],
  );
  if (!dados) return null;

  const inicioLista = addDias(hoje, -diasAtras);
  const bancosSel = bancosDaBox(dados.bancos, ids);
  const nomeCat = (id: string) => dados.categorias.find((c) => c.id === id)?.nome ?? '?';
  const tipoCat = (id: string) => dados.categorias.find((c) => c.id === id)?.tipo ?? 'gasto';
  const nomeCatCartao = (id: string) => dados.categoriasCartao.find((c) => c.id === id)?.nome ?? '?';
  const naCasa = boxSel === 'casa';
  const nomeBox = (id: string) => dados.boxes.find((b) => b.id === id)?.nome ?? '?';
  const q = normalizarBusca(busca.trim());
  const buscaAtiva = q.length > 0;
  const dataAtiva = dataDe.length > 0;
  const filtroAtivo = buscaAtiva || dataAtiva;
  const [dataDeFiltro, dataAteFiltro] = periodoAtivo && dataAte
    ? (dataAte < dataDe ? [dataAte, dataDe] : [dataDe, dataAte])
    : [dataDe, dataDe];
  // Fatura do cartão não bate na busca pelos próprios campos (nunca tem `nota`, e a
  // "categoria" mostrada é o nome do cartão) — cai para as compras que a compõem.
  const faturasCache = new Map<string, Fatura[]>();
  const faturasDoCartao = (cartaoId: string): Fatura[] => {
    let f = faturasCache.get(cartaoId);
    if (!f) {
      const cartao = dados.cartoes.find((c) => c.id === cartaoId);
      const compras = dados.comprasCartao.filter((c) => c.cartaoId === cartaoId);
      f = cartao
        ? calcularFaturas(cartao, compras, dados.config.horizonteProjecao, ajustesDoCartao(dados.ajustesFechamento, cartaoId))
        : [];
      faturasCache.set(cartaoId, f);
    }
    return f;
  };
  const bateFaturaCartao = (l: Lancamento): boolean => {
    if (!l.cartaoId || !l.faturaMes) return false;
    const fatura = faturasDoCartao(l.cartaoId).find((f) => f.mes === l.faturaMes);
    if (!fatura) return false;
    return fatura.itens.some((i) => itemFaturaBate(i, q, nomeCatCartao));
  };
  const bate = (l: Lancamento) => {
    if (textoBate(l.nota, q)) return true;
    if (textoBate(nomeCat(l.categoriaId), q)) return true;
    if (textoBate(dataBonita(l.data), q)) return true;
    if (valorBate(l.valor, q)) return true;
    if (naCasa && textoBate(nomeBox(l.boxId), q)) return true;
    // Os selos que a linha mostra também valem na busca.
    if (l.status === 'previsto' && textoBate(l.cenarioId ? 'cenário' : 'previsto', q)) return true;
    if (l.valor < 0 && textoBate('estorno', q)) return true;
    return l.origem === 'cartao' && bateFaturaCartao(l);
  };
  const porDia = new Map<string, Lancamento[]>();
  for (const l of dados.lancamentos) {
    if (!ids.includes(l.boxId)) continue;
    if (!lancamentoNoFiltro(l, filtroBanco, dados.cartoes, dados.bancos)) continue;
    if (l.cenarioId && !ligados.has(l.cenarioId)) continue;
    if (dataAtiva) {
      if (l.data < dataDeFiltro || l.data > dataAteFiltro) continue;
    } else {
      if (buscaAtiva ? !bate(l) : l.data < inicioLista) continue;
    }
    const arr = porDia.get(l.data);
    if (arr) arr.push(l);
    else porDia.set(l.data, [l]);
  }
  const totalAchados = [...porDia.values()].reduce((n, arr) => n + arr.length, 0);
  const textoResultados = `Busca em todo o período: ${totalAchados} ${totalAchados === 1 ? 'resultado' : 'resultados'}`;
  const saldoPorDia = new Map(serie.map((s) => [s.data, s.saldoProjetado]));
  const horizonte = dados.config.horizonteProjecao;
  const inicioSerie = serie[0]?.data;
  const diasSet = new Set(porDia.keys());
  if (!filtroAtivo) diasSet.add(hoje);
  // Filtro de data responde "quanto vou ter no dia X?" — o dia (e as pontas do período)
  // entra mesmo sem lançamento; os dias vazios do meio de um período continuam de fora.
  if (dataAtiva) {
    diasSet.add(dataDeFiltro);
    diasSet.add(dataAteFiltro);
  }
  const dias = [...diasSet].sort();

  // Lançamentos de cada dia para o cartão do dia no gráfico expandido: a mesma visão do
  // saldo (box e banco selecionados, cenários ligados), sem os filtros de busca da lista.
  const itensDoGrafico = new Map<string, ItemDia[]>();
  if (graficoExpandido) {
    for (const l of dados.lancamentos) {
      if (!ids.includes(l.boxId)) continue;
      if (!lancamentoNoFiltro(l, filtroBanco, dados.cartoes, dados.bancos)) continue;
      if (l.cenarioId && !ligados.has(l.cenarioId)) continue;
      const item: ItemDia = { id: l.id, rotulo: nomeCat(l.categoriaId), efeito: efeitoNoSaldo(l.valor, tipoCat(l.categoriaId)) };
      if (l.cenarioId) item.cenario = dados.cenarios.find((c) => c.id === l.cenarioId)?.nome ?? 'cenário';
      const arr = itensDoGrafico.get(l.data);
      if (arr) arr.push(item);
      else itensDoGrafico.set(l.data, [item]);
    }
  }

  // Mesma base da pílula da Hoje: saldo efetivo do último dia até hoje.
  const deHoje = serie.filter((s) => s.data <= hoje).at(-1);

  return (
    <div className="tela">
      <div className="pills" role="tablist" aria-label="Seções do Fluxo">
        <button role="tab" aria-selected={abaFluxo === 'lista'} className={abaFluxo === 'lista' ? 'ativo' : ''} onClick={() => setAbaFluxo('lista')}>Lista</button>
        <button role="tab" aria-selected={abaFluxo === 'grafico'} className={abaFluxo === 'grafico' ? 'ativo' : ''} onClick={() => setAbaFluxo('grafico')}>Gráfico</button>
        <button role="tab" aria-selected={abaFluxo === 'simular'} className={abaFluxo === 'simular' ? 'ativo' : ''} onClick={() => setAbaFluxo('simular')}>Simular</button>
      </div>

      {abaFluxo === 'grafico' && (
        serie.length >= 2 ? (
          <button
            type="button" className="card grafico-expandido-abrir" aria-label="Expandir gráfico de saldo"
            onClick={() => setGraficoExpandido(true)}
          >
            <Maximize2 size={18} className="grafico-expandido-icone" aria-hidden="true" />
            {deHoje && (
              <div className="grafico-previa-saldo">
                <span className="sub">Saldo hoje</span>
                <span className={`saldo-grande ${deHoje.saldoEfetivo < 0 ? 'negativo' : 'positivo'}`}>
                  {formatarSaldo(deHoje.saldoEfetivo)}
                </span>
                {reserva > 0 && (
                  <span className="sub">Reservado: <strong>{formatarBRL(reserva)}</strong></span>
                )}
              </div>
            )}
            <BalanceChart serie={serie} hoje={hoje} altura={320} mostrarCenarios={ligados.size > 0} rotuloMinMax="no período" />
          </button>
        ) : (
          <div className="card">
            <BalanceChart serie={serie} hoje={hoje} altura={320} mostrarCenarios={ligados.size > 0} />
          </div>
        )
      )}
      {abaFluxo === 'grafico' && serie.length >= 2 && (
        <p className="sub">
          A linha pontilhada vertical é hoje. Toque no gráfico para ampliar: arraste para mover o período, segure e arraste para ver o saldo de cada dia e use dois dedos para aproximar.
        </p>
      )}

      {abaFluxo === 'lista' && (
        <>
          {!simples && <SeletorFiltroBanco bancos={bancosSel} valor={filtroBanco} onMudar={setFiltroBanco} />}
          {!simples && filtroBanco !== 'todos' && (
            <p className="sub">O filtro vale só para a lista: o saldo de cada dia continua sendo o da box inteira.</p>
          )}
          <div className="linha" style={{ justifyContent: 'space-between' }}>
            <span className="sub">{dataAtiva ? 'Filtro por data ativo' : buscaAtiva ? textoResultados : `Mostrando desde ${dataBonita(inicioLista)}`}</span>
            <button
              type="button" className={`botao${filtrosAbertos ? ' ativo' : ''}`}
              aria-label="Buscar e filtrar" aria-pressed={filtrosAbertos}
              onClick={() => setFiltrosAbertos((v) => !v)}
            >
              <Search size={18} />
            </button>
          </div>
          {filtrosAbertos && (
            <>
              <div className="linha">
                <input className="campo-busca" type="search" enterKeyHint="search" autoComplete="off" placeholder="Buscar por nota, categoria, data ou valor..." value={busca}
                       onChange={(e) => { setBusca(e.target.value); if (e.target.value) setDataDe(''); }}
                       style={{ flex: 1 }} />
              </div>
              <div className="linha">
                <CampoData id="fluxo-data-de" ariaLabel="Buscar por data" placeholder="Filtrar por data"
                           value={dataDe} ativo={dataAtiva}
                           onChange={(v) => { setDataDe(v); if (v) setBusca(''); }} />
                {periodoAtivo && (
                  <CampoData id="fluxo-data-ate" ariaLabel="Até" placeholder="Até"
                             value={dataAte} ativo={dataAte.length > 0}
                             onChange={setDataAte} />
                )}
                <button className="botao" onClick={() => { setPeriodoAtivo((v) => !v); setDataAte(''); }}>
                  {periodoAtivo ? 'Dia único' : 'Selecionar período'}
                </button>
                {filtroAtivo && (
                  <button className="botao" onClick={() => { setBusca(''); setDataDe(''); setDataAte(''); setPeriodoAtivo(false); }}>Limpar</button>
                )}
              </div>
              {!dataAtiva && !buscaAtiva && (
                <div className="linha">
                  <button className="botao" onClick={() => setDiasAtras(diasAtras + 30)}>+30 dias atrás</button>
                </div>
              )}
            </>
          )}
          <div className="lista lista-fluxo">
            {dias.map((dia) => {
              const saldo = saldoPorDia.get(dia);
              const lancsDia = porDia.get(dia) ?? [];
              return (
                <div key={dia}>
                  <div className={dia === hoje ? 'cabecalho-dia dia-hoje' : 'cabecalho-dia'}>
                    <strong>{dataBonita(dia)}{dia === hoje ? ' · hoje' : ''}</strong>
                    {!simples && (
                      <span className="sub">
                        {saldo == null ? (
                          <strong className="total-dia">—</strong>
                        ) : (
                          <strong className={`total-dia ${saldo >= 0 ? 'pos' : 'neg'}`}>
                            {formatarSaldo(saldo)}
                          </strong>
                        )}
                      </span>
                    )}
                  </div>
                  {!simples && dataAtiva && dia > hoje && saldo != null && deHoje && (() => {
                    const delta = saldo - deHoje.saldoEfetivo;
                    if (delta === 0) return null;
                    return (
                      <div className="linha">
                        <span className={`delta ${delta > 0 ? 'pos' : 'neg'}`}>
                          {formatarBRL(delta)} em relação a hoje
                        </span>
                      </div>
                    );
                  })()}
                  {saldo == null && dia > horizonte && (
                    <p className="sub">A projeção vai até {formatarDataBR(horizonte)}.</p>
                  )}
                  {saldo == null && inicioSerie != null && dia < inicioSerie && (
                    <p className="sub">A projeção começa em {formatarDataBR(inicioSerie)}.</p>
                  )}
                  {/* Depois do horizonte não existe lançamento: "A projeção vai até" já diz tudo. */}
                  {dataAtiva && lancsDia.length === 0 && dia <= horizonte && (
                    <p className="sub">Nenhum lançamento neste dia.</p>
                  )}
                  {lancsDia.map((l) => {
                    const nota = notaExibivel(l.nota, nomeCat(l.categoriaId));
                    return (
                      <button
                        key={l.id} className="item" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                        onClick={() => (
                          l.origem === 'cartao' ? setFaturaSel(l)
                          : l.origem === 'transferencia' ? setTransferenciaSel(l)
                          : setEditando(l)
                        )}
                      >
                        <div className="cresce">
                          {nomeCat(l.categoriaId)}
                          {naCasa && <SeloBox boxId={l.boxId} boxes={dados.boxes} />}
                          {l.status === 'previsto' && <span className="badge" style={{ marginLeft: 6 }}>{l.cenarioId ? 'cenário' : 'previsto'}</span>}
                          {l.valor < 0 && <span className="badge" style={{ marginLeft: 6 }}>estorno</span>}
                          {nota && <div className="sub">{nota}</div>}
                          {!simples && bancosSel.length >= 2 && <div className="sub">{nomeBancoDoLancamento(l, dados)}</div>}
                        </div>
                        <span className={classeEfeito(efeitoNoSaldo(l.valor, tipoCat(l.categoriaId)))}>
                          {formatarBRL(l.valor)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {dias.length === 0 && (
              <p className="sub">{filtroAtivo ? 'Nenhum resultado para a busca.' : 'Nenhum lançamento no período.'}</p>
            )}
          </div>
        </>
      )}

      {abaFluxo === 'simular' && (simples ? <SimuladorSimples /> : <SimuladorFluxo />)}

      {graficoExpandido && (
        <Suspense fallback={null}>
          <FluxoChartModal
            serie={serie} hoje={hoje} mostrarCenarios={ligados.size > 0}
            itensPorDia={itensDoGrafico}
            onFechar={() => setGraficoExpandido(false)}
          />
        </Suspense>
      )}
      {editando && <LancEditor lanc={editando} onFechar={() => setEditando(null)} />}
      {faturaSel && <FaturaResumo lanc={faturaSel} busca={buscaAtiva ? busca : ''} onFechar={() => setFaturaSel(null)} />}
      {transferenciaSel && (
        <TransferenciaSheet lanc={transferenciaSel} onFechar={() => setTransferenciaSel(null)} />
      )}
    </div>
  );
}
