import { compararDecimais } from '../../shared/decimal';
import { detalharMemoria, validarArea, validarArquivo } from './calculo.regras';

describe('comparação de decimais', () => {
  it('compara sem ponto flutuante e com casas diferentes', () => {
    expect(compararDecimais('10', '10.0000')).toBe(0);
    expect(compararDecimais('10.0001', '10')).toBe(1);
    expect(compararDecimais('2.5', '10')).toBe(-1);
    expect(compararDecimais('abc', '1')).toBeNull();
  });
});

describe('área contratada e área do croqui (RN13)', () => {
  it('aceita a área igual à total e rejeita zero, excesso e formato inválido', () => {
    expect(validarArea('10.0000', '10.0000')).toBeNull();
    expect(validarArea('0.0001', '10')).toBeNull();
    expect(validarArea('0', '10')).toBe('zero');
    expect(validarArea('0.0000', '10')).toBe('zero');
    expect(validarArea('10.0001', '10')).toBe('excede');
    expect(validarArea('1.23456', '10')).toBe('formato');
    expect(validarArea('-1', '10')).toBe('formato');
    expect(validarArea(null, '10')).toBe('formato');
  });
});

describe('arquivo do croqui (DT03)', () => {
  it('aceita PDF, PNG e JPEG até 10 MiB', () => {
    expect(validarArquivo({ type: 'application/pdf', size: 1000 })).toBeNull();
    expect(validarArquivo({ type: 'image/jpeg', size: 10 * 1024 * 1024 })).toBeNull();
    expect(validarArquivo({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toBe('tamanho');
    expect(validarArquivo({ type: 'image/gif', size: 10 })).toBe('tipo');
    expect(validarArquivo({ type: 'image/png', size: 0 })).toBe('vazio');
  });
});

describe('memória do cálculo', () => {
  const memoria = JSON.stringify({
    metodologia: 'DEMONSTRACAO_SOMA_PONDERADA',
    parametroId: 3,
    revisao: 2,
    pontuacao: '0.750000',
    respostas: [
      { perguntaId: 'p1', alternativaId: 'a1' },
      { perguntaId: 'p2', alternativaId: 'b2' },
    ],
    grupos: [
      {
        id: 'solo',
        nome: 'Solo',
        perguntas: [
          {
            id: 'p1',
            texto: 'P1',
            obrigatoria: true,
            peso: 0.5,
            alternativas: [{ id: 'a1', texto: 'Atende', valor: 1 }],
          },
          {
            id: 'p2',
            texto: 'P2',
            obrigatoria: true,
            peso: 0.333333,
            alternativas: [
              { id: 'b1', texto: 'Total', valor: 1 },
              { id: 'b2', texto: 'Parcial', valor: 0.75 },
            ],
          },
          {
            id: 'p3',
            texto: 'Opcional',
            obrigatoria: false,
            peso: 0.166667,
            alternativas: [{ id: 'c1', texto: 'Sim', valor: 1 }],
          },
        ],
      },
    ],
  });

  it('mostra respostas, contribuições exatas e a soma arredondada ao final', () => {
    const m = detalharMemoria(memoria)!;
    expect(m.parametroId).toBe(3);
    expect(m.revisao).toBe(2);
    expect(m.linhas.map((l) => [l.alternativa, l.contribuicao])).toEqual([
      ['Atende', '0.500000'],
      ['Parcial', '0.250000'], // 0.333333 × 0.75 = 0.24999975 → HALF_UP
      [null, '0.000000'],
    ]);
    // Soma exata 0.74999975 arredondada só no fim.
    expect(m.pontuacaoRecalculada).toBe('0.750000');
    expect(m.pontuacaoRegistrada).toBe('0.750000');
  });

  it('memória ausente ou inválida não quebra a tela', () => {
    expect(detalharMemoria(null)).toBeNull();
    expect(detalharMemoria('{x')).toBeNull();
  });
});
