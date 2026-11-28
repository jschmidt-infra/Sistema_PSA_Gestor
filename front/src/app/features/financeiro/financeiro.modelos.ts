import { Decimal } from '../../core/api/modelos';

/** Tipos do módulo financeiro (RF10/RF11/RF18). Ver api/docs/API.md, seção UC08. */

export interface Inconsistencia {
  codigo: string;
  mensagem: string;
  recurso: string;
  registroId: number | null;
  projetoId: number | null;
  contratoId: number | null;
  compromissoId: number | null;
}

/** GET /financeiro/saldo. Totais são indicativos quando consolidacaoCompleta é false (RN11). */
export interface SaldoFinanceiro {
  recursos: Decimal;
  totalPago: Decimal;
  saldoCaixa: Decimal;
  saldoComprometido: Decimal;
  saldoDisponivel: Decimal;
  consolidacaoCompleta: boolean;
  statusConsolidacao: 'COMPLETA' | 'INCOMPLETA';
  mensagem: string | null;
  quantidadeInconsistencias: number;
  inconsistencias: Inconsistencia[];
}

/** UC10: o primeiro lançamento do projeto pode ser o saldo inicial; os demais são aportes. */
export type TipoAporte = 'SALDO_INICIAL' | 'APORTE';

export const NOMES_TIPO_APORTE: Record<TipoAporte, string> = {
  SALDO_INICIAL: 'Saldo inicial',
  APORTE: 'Aporte',
};

export interface Aporte {
  id: number;
  projetoId: number;
  tipo: TipoAporte;
  dataAporte: string;
  valor: Decimal;
  descricao: string;
  criadoEm: string;
  criadoPor: number;
}

export interface AporteEntrada {
  tipo: TipoAporte;
  dataAporte: string;
  valor: Decimal;
  /** Origem do recurso (ex.: repasse do Fundo Municipal). */
  descricao: string;
}
