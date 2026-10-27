import { Data, Decimal, Instante } from '../../core/api/modelos';

export type StatusContrato = 'RASCUNHO' | 'APROVADO';

export type SituacaoVencimento =
  'VENCIDO' | 'VENCE_HOJE' | 'PROXIMO_DO_VENCIMENTO' | 'DENTRO_DO_PRAZO' | 'NAO_APLICAVEL';

export const NOMES_STATUS_CONTRATO: Record<StatusContrato, string> = {
  RASCUNHO: 'Rascunho',
  APROVADO: 'Aprovado',
};

/** Situações aceitas no filtro (NAO_APLICAVEL é recusado pela API). */
export const FILTROS_VENCIMENTO: { valor: SituacaoVencimento; nome: string }[] = [
  { valor: 'VENCIDO', nome: 'Vencidos' },
  { valor: 'VENCE_HOJE', nome: 'Vencem hoje' },
  { valor: 'PROXIMO_DO_VENCIMENTO', nome: 'Próximos do vencimento' },
  { valor: 'DENTRO_DO_PRAZO', nome: 'Dentro do prazo' },
];

/** Campos de aviso calculados pela API na data de America/Sao_Paulo. */
export interface AvisoVencimento {
  situacaoVencimento: SituacaoVencimento;
  diasParaVencimento: number | null;
  antecedenciaAvisoDias: number;
  dataReferenciaVencimento: Data;
}

export interface ContratoResumo extends AvisoVencimento {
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

export interface Contrato extends ContratoResumo {
  documentoDisponivel: boolean;
  modeloVersao: string | null;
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

export interface FiltroContratos {
  projetoId?: number | null;
  status?: StatusContrato | null;
  situacaoVencimento?: SituacaoVencimento | null;
  vencimentoAte?: Data | null;
}

export interface Compromisso {
  id: number;
  contratoId: number;
  exercicio: number;
  valor: Decimal;
  criadoEm: Instante;
  criadoPor: number;
}

/** Texto e estilo do aviso, conforme a tabela de api/docs/ALERTAS_VENCIMENTO.md. */
export function avisoVencimento(
  c: AvisoVencimento,
): { texto: string; classe: 'inativo' | 'alerta' | 'ok' } | null {
  const dias = c.diasParaVencimento ?? 0;
  switch (c.situacaoVencimento) {
    case 'VENCIDO':
      return { texto: `Vencido há ${-dias} ${-dias === 1 ? 'dia' : 'dias'}`, classe: 'inativo' };
    case 'VENCE_HOJE':
      return { texto: 'Vence hoje', classe: 'alerta' };
    case 'PROXIMO_DO_VENCIMENTO':
      return { texto: `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, classe: 'alerta' };
    case 'DENTRO_DO_PRAZO':
      return { texto: 'Dentro do prazo', classe: 'ok' };
    default:
      return null;
  }
}
