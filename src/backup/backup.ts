import { dedupCnpjsCategoria } from '../domain/cnpj';
import { aplicarTrocasDeBox, casaQueFica, trocasDaCasa } from '../domain/casas';
import { dedupAjustesFechamento, dedupConferencias } from '../domain/fatura';
import { modosValidos } from '../domain/modos';
import type { Dados } from '../domain/types';

export interface Backup {
  app: 'flow';
  schema: 7;
  exportadoEm: string;
  dados: Dados;
}

export function gerarBackup(dados: Dados): Backup {
  return { app: 'flow', schema: 7, exportadoEm: new Date().toISOString(), dados };
}

const TABELAS_V1 = ['boxes', 'categorias', 'lancamentos', 'recorrencias', 'cenarios'] as const;
const TABELAS_CARTAO = [
  'cartoes', 'categoriasCartao', 'comprasCartao', 'recorrenciasCartao', 'conferenciasFatura',
] as const;
const TABELAS_VIAGEM = ['viagens'] as const;
const TABELAS_BANCO = ['bancos'] as const;
const TABELAS_AJUSTE_FECHAMENTO = ['ajustesFechamento'] as const;
const TABELAS_NOTA = ['notasFiscais'] as const;
const TABELAS_CNPJ = ['cnpjsCategoria'] as const;

export function validarBackup(json: unknown): Backup {
  const b = json as { app?: unknown; schema?: unknown; exportadoEm?: unknown; dados?: Record<string, unknown> } | null;
  if (!b || typeof b !== 'object' || b.app !== 'flow') {
    throw new Error('Este arquivo não é um backup do Flow.');
  }
  if (b.schema !== 1 && b.schema !== 2 && b.schema !== 3 && b.schema !== 4 && b.schema !== 5 && b.schema !== 6
    && b.schema !== 7) {
    throw new Error(`Backup de versão incompatível (${String(b.schema)}). Atualize o app e tente de novo.`);
  }
  const d = b.dados;
  if (!d || TABELAS_V1.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // `typeof null === 'object'` e `typeof [] === 'object'`: sem estes dois testes um config
  // nulo atravessa a validação inteira e só quebra no `db.config.put` do repo, com mensagem
  // obscura (o import cai fora por rollback da transação, sem perder dados, mas sem explicar).
  if (!d.config || typeof d.config !== 'object' || Array.isArray(d.config)) {
    throw new Error('Backup corrompido: configuração ausente ou inválida.');
  }
  // modos de uso: opcional (ausente = Avançado), mas se vier tem que ser um objeto de telas conhecidas
  // com 'simples' ou 'avancado'. null, array e texto também são inválidos.
  if ('modos' in d.config && d.config.modos !== undefined && !modosValidos(d.config.modos)) {
    throw new Error('Backup corrompido: modos de uso inválidos.');
  }
  // modos de uso por box: opcional (ausente = herda o global), mas se vier tem que ser válido.
  // Box nula ou que não é objeto passa: quem trata é o resto do import, não esta checagem.
  for (const x of d.boxes as Array<Record<string, unknown> | null>) {
    if (x && typeof x === 'object' && 'modos' in x && x.modos !== undefined && !modosValidos(x.modos)) {
      throw new Error('Backup corrompido: modos de uso inválidos.');
    }
  }
  if (b.schema >= 2 && TABELAS_CARTAO.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // >= e não ===: schema 3 era o mais novo quando esta checagem nasceu, mas todo schema
  // seguinte também tem que ter viagens bem formada — do contrário um backup mais novo sem
  // viagens passaria batido (não é < 3, não backfila; não é === 3, não valida).
  if (b.schema >= 3 && TABELAS_VIAGEM.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // bancos nasceu no schema 4: a partir daqui é obrigatória e bem formada.
  if (b.schema >= 4 && TABELAS_BANCO.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // backups de schema < 4 já existentes (gerados antes do bump) podem trazer `bancos` mesmo
  // assim, porque a entidade nasceu no código antes do schema subir — nesse caso ela é opcional
  // (backfill abaixo), mas se vier, tem que vir como array.
  if (d.bancos !== undefined && TABELAS_BANCO.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // reserva do banco: opcional (ausente ou null = sem reserva), mas se vier tem que ser um
  // inteiro >= 0. Banco nulo ou que não é objeto passa: quem trata é o resto do import.
  if (Array.isArray(d.bancos)) {
    for (const x of d.bancos as Array<Record<string, unknown> | null>) {
      if (x && typeof x === 'object' && 'reservaCent' in x && x.reservaCent != null
        && (typeof x.reservaCent !== 'number' || !Number.isInteger(x.reservaCent) || x.reservaCent < 0)) {
        throw new Error('Backup corrompido: reserva de banco inválida.');
      }
    }
  }
  // ajustesFechamento nasceu no schema 5: a partir daqui é obrigatória e bem formada.
  if (b.schema >= 5 && TABELAS_AJUSTE_FECHAMENTO.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  if (d.ajustesFechamento !== undefined && TABELAS_AJUSTE_FECHAMENTO.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // notasFiscais nasceu no schema 6: a partir daqui é obrigatória e bem formada.
  if (b.schema >= 6 && TABELAS_NOTA.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // num backup de schema < 6 a chave pode vir mesmo assim (a entidade nasceu no código antes
  // de o schema subir): aí é opcional, mas se vier, tem que vir como array.
  if (d.notasFiscais !== undefined && TABELAS_NOTA.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // cnpjsCategoria nasceu no schema 7: mesma regra das tabelas anteriores.
  if (b.schema >= 7 && TABELAS_CNPJ.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  if (d.cnpjsCategoria !== undefined && TABELAS_CNPJ.some((t) => !Array.isArray(d[t]))) {
    throw new Error('Backup corrompido: estrutura de dados inesperada.');
  }
  // escopo do cenário: opcional (ausente = casa), mas se vier tem que ser 'casa' ou o id de uma
  // box do próprio backup — senão o cenário ficaria órfão: invisível e sem como apagar.
  const idsBoxes = new Set(
    (d.boxes as Array<Record<string, unknown> | null>).map((x) => x && typeof x === 'object' ? x.id : undefined),
  );
  for (const c of d.cenarios as Array<Record<string, unknown> | null>) {
    if (c && typeof c === 'object' && 'escopo' in c && c.escopo !== undefined
      && (typeof c.escopo !== 'string' || (c.escopo !== 'casa' && !idsBoxes.has(c.escopo)))) {
      throw new Error('Backup corrompido: escopo de cenário inválido.');
    }
  }
  const dados = { ...d } as unknown as Dados;
  // 'config' é a chave primária do registro único; um backup sem ela faz o `put` do repo
  // gravar sem chave e falhar. O id é constante por definição — impor aqui é barato.
  dados.config = { ...dados.config, id: 'config' };
  if (b.schema === 1) {
    // backup antigo: tabelas do cartão nasceram depois
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_CARTAO) md[t] = [];
  }
  if (b.schema < 3) {
    // backup antigo: viagens nasceu depois
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_VIAGEM) md[t] = [];
  }
  if (!Array.isArray(dados.bancos)) {
    // backup de schema < 4 sem a chave bancos: entidade nasceu antes do bump de schema.
    // Para schema >= 4 este ramo é inalcançável — a checagem obrigatória acima já teria
    // lançado antes de chegar aqui — mas a condição por array (em vez de por schema) evita
    // sobrescrever com [] um `bancos` real que já exista num backup de schema < 4.
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_BANCO) md[t] = [];
  }
  if (!Array.isArray(dados.ajustesFechamento)) {
    // mesmo raciocínio de `bancos`: backfill por ausência do array, não por número de schema.
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_AJUSTE_FECHAMENTO) md[t] = [];
  }
  if (!Array.isArray(dados.notasFiscais)) {
    // backup de schema < 6 sem a chave notasFiscais: backfill. A condição é por array, e não por
    // schema, para não sobrescrever com [] um notasFiscais real já presente num backup antigo.
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_NOTA) md[t] = [];
  }
  if (!Array.isArray(dados.cnpjsCategoria)) {
    // mesmo raciocínio de `notasFiscais`: backfill por ausência do array, não por número de schema.
    const md = dados as unknown as Record<string, unknown[]>;
    for (const t of TABELAS_CNPJ) md[t] = [];
  }
  return {
    app: 'flow', schema: 7,
    exportadoEm: typeof b.exportadoEm === 'string' ? b.exportadoEm : new Date().toISOString(),
    dados,
  };
}

/**
 * A box "casa" nasce com id novo em cada instalação. Mesclar por id manteria as duas e
 * duplicaria a casa, deixando os dados do backup numa box que o app não enxerga como "a casa".
 * Troca o id da casa do backup pelo da casa de `atual` em tudo que aponta para ela, e tira a
 * casa do backup da lista de boxes (ver `src/domain/casas.ts`). Devolve cópias.
 */
function unificarCasa(atual: Dados, doBackup: Dados): Dados {
  const casaAtual = casaQueFica(atual.boxes);
  if (!casaAtual) return doBackup;
  return aplicarTrocasDeBox(doBackup, trocasDaCasa(doBackup.boxes, casaAtual.id));
}

/** Mescla por id; em conflito vence o alteradoEm mais recente. Config local e o modos das boxes locais são mantidos.
 *  A box "casa" do backup é unificada com a casa de `atual` (ver `unificarCasa`). */
export function mesclar(atual: Dados, doBackupBruto: Dados): Dados {
  const doBackup = unificarCasa(atual, doBackupBruto);
  function mesclarTabela<T extends { id: string; alteradoEm: string }>(a: T[], b: T[]): T[] {
    const porId = new Map(a.map((x) => [x.id, x]));
    for (const x of b) {
      const existente = porId.get(x.id);
      if (!existente || x.alteradoEm > existente.alteradoEm) porId.set(x.id, x);
    }
    return [...porId.values()];
  }
  // O modo de uso é preferência do aparelho (como `config`): em toda box que já existe aqui, o
  // `modos` local vale, mesmo quando a box do backup vence por `alteradoEm`.
  function mesclarBoxes() {
    const locais = new Map(atual.boxes.map((x) => [x.id, x]));
    return mesclarTabela(atual.boxes, doBackup.boxes).map((x) => {
      const local = locais.get(x.id);
      if (!local) return x;
      const copia = { ...x };
      if (local.modos) copia.modos = local.modos;
      else delete copia.modos;
      return copia;
    });
  }
  return {
    boxes: mesclarBoxes(),
    categorias: mesclarTabela(atual.categorias, doBackup.categorias),
    lancamentos: mesclarTabela(atual.lancamentos, doBackup.lancamentos),
    recorrencias: mesclarTabela(atual.recorrencias, doBackup.recorrencias),
    cenarios: mesclarTabela(atual.cenarios, doBackup.cenarios),
    cartoes: mesclarTabela(atual.cartoes, doBackup.cartoes),
    categoriasCartao: mesclarTabela(atual.categoriasCartao, doBackup.categoriasCartao),
    comprasCartao: mesclarTabela(atual.comprasCartao, doBackup.comprasCartao),
    recorrenciasCartao: mesclarTabela(atual.recorrenciasCartao, doBackup.recorrenciasCartao),
    conferenciasFatura: dedupConferencias(
      mesclarTabela(atual.conferenciasFatura, doBackup.conferenciasFatura),
    ),
    viagens: mesclarTabela(atual.viagens, doBackup.viagens),
    bancos: mesclarTabela(atual.bancos, doBackup.bancos),
    ajustesFechamento: dedupAjustesFechamento(
      mesclarTabela(atual.ajustesFechamento, doBackup.ajustesFechamento),
    ),
    notasFiscais: mesclarTabela(atual.notasFiscais, doBackup.notasFiscais),
    cnpjsCategoria: dedupCnpjsCategoria(mesclarTabela(atual.cnpjsCategoria, doBackup.cnpjsCategoria)),
    config: atual.config,
  };
}
