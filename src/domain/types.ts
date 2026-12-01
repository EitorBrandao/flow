export type ID = string;
export type ISODate = string; // "AAAA-MM-DD"
export type TipoCategoria = 'ganho' | 'gasto';
export type StatusLancamento = 'efetivo' | 'previsto';
export type OrigemLancamento = 'manual' | 'recorrencia' | 'cartao' | 'transferencia';

interface Entidade {
  id: ID;
  criadoEm: string; // ISO datetime
  alteradoEm: string;
}

export interface Box extends Entidade {
  nome: string;
  saldoInicial: number | null; // centavos; null = box sem saldo próprio (ex.: casa)
  dataSaldoInicial: ISODate | null;
  dono?: string; // multi-pessoa futura; não usado na v1
  saldoDeclaradoCent?: number | null; // último saldo real do banco informado pelo usuário
  dataSaldoDeclarado?: ISODate | null;
  categoriaTransferenciaSaidaId?: ID;   // categoria oculta "Transferência" (gasto), criada sob demanda
  categoriaTransferenciaEntradaId?: ID; // categoria oculta "Transferência" (ganho), criada sob demanda
  modos?: Partial<ModosUso>; // ausente = herda Config.modos (ver modoDaBox em modos.ts)
}

/** Conta bancária dentro de uma box. O saldo mostrado é calculado: o último saldo informado
 *  mais os lançamentos do banco depois da data informada (`saldoCalculadoBanco`,
 *  `domain/bancos.ts`). `padrao` marca o banco pré-selecionado nos lançamentos novos; sem
 *  nenhum marcado, vale o primeiro por `ordem` (`bancoPadrao`). */
export interface Banco extends Entidade {
  boxId: ID;
  nome: string;
  ordem: number;
  saldoDeclaradoCent: number | null;
  dataSaldoDeclarado: ISODate | null;
  padrao?: boolean;
  /** Reserva: valor fixo que fica sempre neste banco. O Flow não o conta como disponível
   *  (`descontarReserva`, `domain/reserva.ts`). Centavos inteiros, sempre >= 0. Ausente, `null`
   *  e `0` significam sem reserva; a gravação normaliza `0` para `null`. */
  reservaCent?: number | null;
}

export interface Categoria extends Entidade {
  boxId: ID;
  nome: string;
  tipo: TipoCategoria;
  ordem: number;
  arquivada: boolean;
}

export interface Lancamento extends Entidade {
  boxId: ID;
  categoriaId: ID;
  data: ISODate;
  valor: number; // centavos; normalmente > 0, negativo permitido p/ estorno
  nota?: string;
  status: StatusLancamento;
  origem: OrigemLancamento;
  recorrenciaId?: ID;
  cenarioId?: ID; // lançamento hipotético; nunca 'efetivo'
  cartaoId?: ID;     // lançamento de fatura: cartão dono
  faturaMes?: string; // 'AAAA-MM' do vencimento — chave estável da fatura
  viagemId?: ID; // lançamento marcado como gasto de uma viagem
  bancoId?: ID;          // banco do lançamento; sem valor = "sem banco" (histórico, ou box sem bancos)
  transferenciaId?: ID;  // liga as duas pernas do mesmo movimento
}

export interface Recorrencia extends Entidade {
  boxId: ID;
  categoriaId: ID;
  valor: number; // centavos
  dataInicio: ISODate;
  diaDoMes: number; // 1-31, clampado ao fim do mês
  parcelas: number | null; // null = sem fim
  nota?: string;
  ativa: boolean;
  origem: 'manual';
  cenarioId?: ID;
  bancoId?: ID; // banco dos previstos que a regra gera; sem valor = previstos sem banco
}

export interface Cartao extends Entidade {
  boxId: ID;
  nome: string;
  diaFechamento: number; // 1-31, clampado ao fim do mês
  diaVencimento: number; // 1-31, clampado
  categoriaFaturaId: ID; // categoria de gasto do Flow que recebe a fatura
  categoriaAssinaturasId?: ID; // CategoriaCartao oculta reservada p/ assinaturas; criada sob demanda
  categoriaParcelamentoId?: ID; // CategoriaCartao oculta reservada p/ parcelamento de fatura; sob demanda
  ativo: boolean;
  permiteCompra?: boolean; // undefined/true = permite; false = bloqueado p/ compra avulsa nova
  bancoId?: ID; // banco dono do cartão; organizacional nesta entrega
}

export interface CategoriaCartao extends Entidade {
  cartaoId: ID;
  nome: string;
  ordem: number;
  arquivada: boolean;
}

/** Uma linha de produto de uma nota fiscal (`det/prod` no XML da NFC-e). */
export interface ItemNota {
  descricao: string;   // xProd
  quantidade?: number; // qCom em décimos de milésimo (o schema da NFe dá 4 casas), inteiro
  unidade?: string;    // uCom ("UN", "KG")
  valorCent: number;   // vProd em centavos
}

export interface CompraCartao extends Entidade {
  cartaoId: ID;
  categoriaCartaoId: ID;
  data: ISODate;   // data da compra
  valorTotal: number; // centavos, total da compra
  parcelas: number;   // >= 1; 1 = à vista
  descricao?: string;
  recorrenciaCartaoId?: ID; // se gerada por assinatura
  viagemId?: ID; // compra marcada como gasto de uma viagem
}

/** Itens de uma NFC-e anexada a uma compra do cartão. Só os itens são guardados, nunca o XML
 *  original: um XML de NFC-e pesa dezenas de KB e o backup carregaria isso para sempre.
 *  Uma nota por compra — a unicidade é aplicada em `repo.salvarNotaFiscal`, não por índice
 *  único no Dexie (ver `src/db/database.ts`). */
export interface NotaFiscalSalva extends Entidade {
  compraCartaoId: ID;
  emitente?: string;
  emissao?: ISODate;
  totalNotaCent?: number; // total declarado na nota; pode divergir do total da compra
  itens: ItemNota[];
}

/** Categoria de cartão aprendida de um CNPJ: na próxima compra do mesmo estabelecimento, o
 *  formulário já sugere a categoria. Guarda a raiz do CNPJ (8 dígitos), para a filial valer
 *  como a matriz. Uma raiz por registro — a unicidade é aplicada em `repo.salvarCnpjCategoria`,
 *  não por índice único no Dexie (ver `src/db/database.ts`). `categoriaNome` permite achar a
 *  categoria de mesmo nome em outro cartão. */
export interface CnpjCategoria extends Entidade {
  raiz: string;
  categoriaCartaoId: ID;
  categoriaNome: string;
}

export interface RecorrenciaCartao extends Entidade {
  cartaoId: ID;
  categoriaCartaoId: ID;
  valor: number; // centavos
  dataInicio: ISODate;
  diaDoMes: number;
  parcelas: number | null; // null = sem fim
  descricao?: string;
  ativa: boolean;
}

/** Valor de conferência da fatura digitado a partir do app do banco (máx. 1 por cartão+mês). */
export interface ConferenciaFatura extends Entidade {
  cartaoId: ID;
  mes: string; // 'AAAA-MM' do vencimento
  valorAppCent: number;
  usarValorApp: boolean; // marcado: o previsto no Flow usa valorAppCent no lugar da soma
}

/** Exceção pontual de fechamento: sobrescreve `Cartao.diaFechamento` só no mês calendário em
 *  que o fechamento aconteceu (não no mês de vencimento da fatura resultante — ver
 *  docs/superpowers/specs/2026-09-02-ajuste-fechamento-fatura-design.md). Única por
 *  cartão+mês; vencimento nunca é afetado. */
export interface AjusteFechamento extends Entidade {
  cartaoId: ID;
  mes: string; // 'AAAA-MM' — mês CALENDÁRIO em que o fechamento aconteceu
  diaFechamento: number; // 1-31, clampado ao fim do mês
}

export interface Cenario extends Entidade {
  nome: string;
  ligado: boolean;
  /** Visão dona do cenário: o id de uma box ou 'casa'. Ausente vale 'casa' (cenários criados antes do campo). */
  escopo?: string;
  /** Rascunho do Simular simples: some ao sair da tela e a cada `iniciar()`. "Guardar" remove o campo. */
  rascunho?: true;
}

/** Agrupa gastos (compras de cartão e lançamentos de débito) feitos num período de viagem. */
export interface Viagem extends Entidade {
  nome: string;
  dataInicio: ISODate;
  dataFim: ISODate;
  orcamentoCent?: number; // centavos; ausente ou 0 = sem orçamento
}

export const TELAS_MODO = ['hoje', 'fluxo', 'cartao', 'analises', 'lancar'] as const;
export type TelaModo = (typeof TELAS_MODO)[number];
export type ModoUso = 'simples' | 'avancado';
export type ModosUso = Record<TelaModo, ModoUso>;

export interface Config {
  id: 'config';
  boxPadraoId: ID | null;
  ultimoBackupEm: string | null;
  mudancasDesdeBackup: boolean;
  horizonteProjecao: ISODate;
  saldoDeclaradoCent?: number | null; // último saldo real do banco informado (visão 'casa')
  dataSaldoDeclarado?: ISODate | null;
  modos?: Partial<ModosUso>; // ausente = avançado; só instalação nova grava 'simples'
}

export interface Dados {
  boxes: Box[];
  categorias: Categoria[];
  lancamentos: Lancamento[];
  recorrencias: Recorrencia[];
  cenarios: Cenario[];
  cartoes: Cartao[];
  categoriasCartao: CategoriaCartao[];
  comprasCartao: CompraCartao[];
  recorrenciasCartao: RecorrenciaCartao[];
  conferenciasFatura: ConferenciaFatura[];
  viagens: Viagem[];
  bancos: Banco[];
  ajustesFechamento: AjusteFechamento[];
  notasFiscais: NotaFiscalSalva[];
  cnpjsCategoria: CnpjCategoria[];
  config: Config;
}

export function novoId(): ID {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export function agoraISO(): string {
  return new Date().toISOString();
}
