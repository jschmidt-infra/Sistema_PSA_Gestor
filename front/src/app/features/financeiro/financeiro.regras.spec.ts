import { SaldoFinanceiro } from './financeiro.modelos';
import { semMovimentacao, valorMonetarioValido } from './financeiro.regras';

function saldo(parcial: Partial<SaldoFinanceiro>): SaldoFinanceiro {
  return {
    recursos: '0.00',
    totalPago: '0.00',
    saldoCaixa: '0.00',
    saldoComprometido: '0.00',
    saldoDisponivel: '0.00',
    consolidacaoCompleta: true,
    statusConsolidacao: 'COMPLETA',
    mensagem: null,
    quantidadeInconsistencias: 0,
    inconsistencias: [],
    ...parcial,
  };
}

describe('valor monetário', () => {
  it('aceita a partir de R$ 0,01 com até 2 casas', () => {
    expect(valorMonetarioValido('0.01')).toBe(true);
    expect(valorMonetarioValido('1000')).toBe(true);
    expect(valorMonetarioValido('9999999999999.99')).toBe(true);
    expect(valorMonetarioValido('0')).toBe(false);
    expect(valorMonetarioValido('0.00')).toBe(false);
    expect(valorMonetarioValido('1.001')).toBe(false);
    expect(valorMonetarioValido('-5')).toBe(false);
    expect(valorMonetarioValido(null)).toBe(false);
  });
});

describe('situação sem movimentação (UC08/A1)', () => {
  it('identifica zeros com consolidação completa', () => {
    expect(semMovimentacao(saldo({}))).toBe(true);
    expect(semMovimentacao(saldo({ recursos: '10.00', saldoCaixa: '10.00' }))).toBe(false);
  });

  it('inconsistência não é tratada como ausência de dados', () => {
    expect(semMovimentacao(saldo({ consolidacaoCompleta: false }))).toBe(false);
  });
});
