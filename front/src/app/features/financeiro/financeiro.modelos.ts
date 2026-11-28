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
