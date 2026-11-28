import { Decimal } from '../../core/api/modelos';
import { compararDecimais } from '../calculo/calculo.regras';
import { SaldoFinanceiro } from './financeiro.modelos';

/** Regras puras do financeiro; a API é a fonte dos valores (RN11). */

/** Valor monetário positivo: até 13 inteiros e 2 decimais, mínimo R$ 0,01 (RN08). */
export function valorMonetarioValido(valor: Decimal | null): boolean {
  return (
    valor !== null && /^\d{1,13}(\.\d{1,2})?$/.test(valor) && compararDecimais(valor, '0') === 1
  );
}

/** Sem movimentações: a API devolve zeros e consolidação completa (UC08/A1). */
export function semMovimentacao(s: SaldoFinanceiro): boolean {
  return (
    s.consolidacaoCompleta &&
    [s.recursos, s.totalPago, s.saldoCaixa, s.saldoComprometido, s.saldoDisponivel].every(
      (v) => compararDecimais(v.replace('-', ''), '0') === 0,
    )
  );
}

/** Rótulos legíveis das ocorrências da conferência (api/docs/API.md). */
export const NOMES_INCONSISTENCIA: Partial<Record<string, string>> = {
  APORTE_INVALIDO: 'Aporte inválido',
  SALDO_INICIAL_DUPLICADO: 'Saldo inicial duplicado',
  CONTRATO_VINCULO_INVALIDO: 'Contrato com vínculo inválido',
  CONTRATO_SEM_COMPROMISSO: 'Contrato aprovado sem reserva',
  COMPROMISSO_INVALIDO: 'Compromisso inválido',
  PAGAMENTO_INVALIDO: 'Pagamento inválido',
  PAGAMENTOS_EXCEDEM_COMPROMISSO: 'Pagamentos acima do compromisso',
  RECURSOS_INSUFICIENTES: 'Recursos insuficientes',
};
