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

const CENTAVOS = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

function paraCentavos(valor: Decimal): bigint | null {
  const m = CENTAVOS.exec(valor.trim());
  if (!m) return null;
  const c = BigInt(m[2] + (m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -c : c;
}

function deCentavos(c: bigint): Decimal {
  const negativo = c < 0n;
  const texto = (negativo ? -c : c).toString().padStart(3, '0');
  return `${negativo ? '-' : ''}${texto.slice(0, -2)}.${texto.slice(-2)}`;
}

/** Soma valores monetários sem ponto flutuante; null se algum for inválido. */
export function somarValores(valores: Decimal[]): Decimal | null {
  let total = 0n;
  for (const v of valores) {
    const c = paraCentavos(v);
    if (c === null) return null;
    total += c;
  }
  return deCentavos(total);
}

/** Restante da obrigação = compromisso − pagos (RN18); nunca exibido como negativo sem aviso. */
export function restante(compromisso: Decimal, pagos: Decimal[]): Decimal | null {
  const total = somarValores(pagos);
  const c = paraCentavos(compromisso);
  if (total === null || c === null) return null;
  return deCentavos(c - paraCentavos(total)!);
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
