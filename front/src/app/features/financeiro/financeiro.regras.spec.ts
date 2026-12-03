import { SaldoFinanceiro } from './financeiro.modelos';
import {
  chaveValida,
  classificarResultado,
  gerarChaveOperacao,
  restante,
  semMovimentacao,
  somarValores,
  valorMonetarioValido,
} from './financeiro.regras';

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

describe('valores do compromisso (RN18)', () => {
  it('soma e calcula o restante em centavos exatos', () => {
    expect(somarValores(['0.10', '0.20'])).toBe('0.30');
    expect(somarValores([])).toBe('0.00');
    expect(restante('1200.00', ['300.00', '0.10'])).toBe('899.90');
    expect(restante('1200.00', ['1200'])).toBe('0.00');
    expect(restante('100.00', ['150.00'])).toBe('-50.00');
    expect(somarValores(['abc'])).toBeNull();
  });
});

describe('chave de operação (DT02)', () => {
  it('gera chave no formato aceito pela API', () => {
    const chave = gerarChaveOperacao(() => '123e4567-e89b-12d3-a456-426614174000');
    expect(chave).toBe('pag-123e4567e89b12d3a456426614174000');
    expect(chaveValida(chave)).toBe(true);
    expect(chaveValida(gerarChaveOperacao())).toBe(true);
    expect(chaveValida('curta')).toBe(false);
    expect(chaveValida('com espaço inválido 123')).toBe(false);
  });
});

describe('resultado do registro de pagamento', () => {
  it('distingue sucesso, reenvio, conflito de chave, rejeição e resultado indeterminado', () => {
    expect(classificarResultado(201)).toBe('registrado');
    expect(classificarResultado(200)).toBe('recuperado');
    expect(
      classificarResultado(409, 'Chave de operação já usada com outros dados ou usuário.'),
    ).toBe('conflitoChave');
    expect(classificarResultado(409, 'O pagamento excede o saldo do compromisso anual.')).toBe(
      'rejeitado',
    );
    expect(classificarResultado(422)).toBe('rejeitado');
    expect(classificarResultado(0)).toBe('desconhecido');
    expect(classificarResultado(503)).toBe('desconhecido');
    expect(classificarResultado(504)).toBe('desconhecido');
  });
});
