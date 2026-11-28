import { Data, Decimal, Instante } from '../../core/api/modelos';

/** Tipos dos contratos (RF08/RF09/RF14; UC06/US03/US06). Ver api/docs/API.md e ALERTAS_VENCIMENTO.md. */

export type StatusContrato = 'RASCUNHO' | 'APROVADO';

export const NOMES_STATUS_CONTRATO: Record<StatusContrato, string> = {
  RASCUNHO: 'Rascunho',
  APROVADO: 'Aprovado',
};

/** Classificação calculada pela API em America/Sao_Paulo; o navegador não recalcula (RN21). */
export type SituacaoVencimento =
  'VENCIDO' | 'VENCE_HOJE' | 'PROXIMO_DO_VENCIMENTO' | 'DENTRO_DO_PRAZO' | 'NAO_APLICAVEL';

/** As quatro classificações aceitas pelo filtro (NAO_APLICAVEL retorna 400). */
export const SITUACOES_FILTRO: {
  valor: Exclude<SituacaoVencimento, 'NAO_APLICAVEL'>;
  nome: string;
}[] = [
  { valor: 'VENCIDO', nome: 'Vencidos' },
  { valor: 'VENCE_HOJE', nome: 'Vencem hoje' },
  { valor: 'PROXIMO_DO_VENCIMENTO', nome: 'Próximos do vencimento' },
  { valor: 'DENTRO_DO_PRAZO', nome: 'Dentro do prazo' },
];

interface Vencimento {
  situacaoVencimento: SituacaoVencimento;
  /** Negativo para vencidos, zero hoje; nulo em rascunhos. */
  diasParaVencimento: number | null;
  antecedenciaAvisoDias: number;
  dataReferenciaVencimento: Data;
}

/** Item de GET /contratos. */
export interface ContratoResumo extends Vencimento {
  id: number;
  numero: string;
  produtorId: number;
  propriedadeId: number;
  projetoId: number;
  calculoId: number;
  croquiId: number | null;
  inicio: Data;
  fim: Data;
  status: StatusContrato;
  aprovadoEm: Instante | null;
}

/** GET /contratos/{id}. */
export interface Contrato extends ContratoResumo {
  documentoDisponivel: boolean;
  modeloVersao: string | null;
  /** Data do registro simulado da assinatura; não é assinatura digital. */
  assinaturaEm: Data | null;
  aprovadoPor: number | null;
  criadoEm: Instante;
  criadoPor: number;
}

export interface ContratoEntrada {
  projetoId: number;
  calculoId: number;
  croquiId: number | null;
  inicio: Data;
  fim: Data;
}

export interface FiltrosContrato {
  projetoId?: number;
  status?: StatusContrato;
  situacaoVencimento?: Exclude<SituacaoVencimento, 'NAO_APLICAVEL'>;
  vencimentoAte?: Data;
}

/** Reserva do exercício criada na aprovação (RN16/RN17). */
export interface CompromissoAnual {
  id: number;
  contratoId: number;
  exercicio: number;
  valor: Decimal;
  criadoEm: Instante;
  criadoPor: number;
}
