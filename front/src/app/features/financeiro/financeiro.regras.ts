import { Decimal } from '../../core/api/modelos';
import {
  REGRAS,
  decimalValido,
  ehZero,
  somarDecimais,
  subtrairDecimais,
} from '../../shared/decimal';
import { SaldoFinanceiro } from './financeiro.modelos';

/** Regras puras do financeiro; a API é a fonte dos valores (RN11). */

/** Valor monetário positivo: até 13 inteiros e 2 decimais, mínimo R$ 0,01 (RN08). */
export function valorMonetarioValido(valor: Decimal | null): boolean {
  return decimalValido(valor, REGRAS.monetario);
}

/** Sem movimentações: a API devolve zeros e consolidação completa (UC08/A1). */
export function semMovimentacao(s: SaldoFinanceiro): boolean {
  return (
    s.consolidacaoCompleta &&
    [s.recursos, s.totalPago, s.saldoCaixa, s.saldoComprometido, s.saldoDisponivel].every(ehZero)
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

/** Soma valores monetários sem ponto flutuante; null se algum for inválido. */
export function somarValores(valores: Decimal[]): Decimal | null {
  return somarDecimais(valores, 2);
}

/** Restante da obrigação = compromisso − pagos (RN18); nunca exibido como negativo sem aviso. */
export function restante(compromisso: Decimal, pagos: Decimal[]): Decimal | null {
  const total = somarValores(pagos);
  return total === null ? null : subtrairDecimais(compromisso, total, 2);
}

/** DT02: chave de uma operação lógica, gerada no navegador e preservada em reenvios. */
export function gerarChaveOperacao(aleatorio: () => string = () => crypto.randomUUID()): string {
  return `pag-${aleatorio().replace(/-/g, '')}`;
}

export function chaveValida(chave: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(chave);
}

/**
 * Interpretação do resultado de POST /pagamentos (Arquitetura, figura 5):
 * - registrado (201) ou recuperado (200, reenvio idêntico);
 * - conflitoChave: chave usada com outros dados ou usuário (MSG12);
 * - rejeitado: dados ou estado inválidos; nada foi gravado;
 * - desconhecido: rede, timeout ou 503; o lançamento pode ter sido gravado (MSG13).
 */
export type ResultadoPagamento =
  'registrado' | 'recuperado' | 'conflitoChave' | 'rejeitado' | 'desconhecido';

export function classificarResultado(status: number, mensagem = ''): ResultadoPagamento {
  if (status === 201) return 'registrado';
  if (status === 200) return 'recuperado';
  if (status === 0 || status >= 500) return 'desconhecido';
  if (status === 409 && /chave/i.test(mensagem)) return 'conflitoChave';
  return 'rejeitado';
}
