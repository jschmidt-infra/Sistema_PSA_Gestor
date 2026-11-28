import { Grupo } from './configuracao.modelos';
import {
  fracaoParaPercentual,
  lerGrupos,
  lerMetodologia,
  percentualParaFracao,
  somaPesos,
  validarQuestionario,
} from './configuracao.regras';

function grupo(id: string, ...pesos: string[]): Grupo {
  return {
    id,
    nome: `Grupo ${id}`,
    perguntas: pesos.map((peso, i) => ({
      id: `${id}_p${i + 1}`,
      texto: 'Pergunta demonstrativa',
      obrigatoria: true,
      peso,
      alternativas: [
        { id: 'a1', texto: 'Atende', valor: '1.000000' },
        { id: 'a2', texto: 'Não atende', valor: '0.000000' },
      ],
    })),
  };
}

describe('conversão do percentual', () => {
  it('converte fração em percentual e de volta sem ponto flutuante', () => {
    expect(fracaoParaPercentual('0.04')).toBe('4');
    expect(fracaoParaPercentual('0.040000')).toBe('4');
    expect(fracaoParaPercentual('0.045')).toBe('4.5');
    expect(fracaoParaPercentual('1')).toBe('100');
    expect(percentualParaFracao('4')).toBe('0.04');
    expect(percentualParaFracao('4.5')).toBe('0.045');
    expect(percentualParaFracao('0.0001')).toBe('0.000001');
    expect(percentualParaFracao('100')).toBe('1');
    expect(percentualParaFracao('0')).toBe('0');
  });

  it('rejeita texto não decimal', () => {
    expect(percentualParaFracao('4%')).toBeNull();
    expect(fracaoParaPercentual('')).toBeNull();
  });
});

describe('soma dos pesos', () => {
  it('soma em micro-unidades, sem erro de arredondamento', () => {
    expect(somaPesos([grupo('g1', '0.1', '0.2'), grupo('g2', '0.7')])).toBe('1.000000');
    expect(somaPesos([grupo('g1', '0.333333', '0.333333', '0.333333')])).toBe('0.999999');
  });

  it('retorna null com peso inválido ou mais de 6 casas', () => {
    expect(somaPesos([grupo('g1', 'abc')])).toBeNull();
    expect(somaPesos([grupo('g1', '0.0000001')])).toBeNull();
  });
});

describe('leitura de configuracaoJson', () => {
  it('preserva ordem e converte números em decimais sem notação científica', () => {
    const json = JSON.stringify({
      metodologia: 'DEMONSTRACAO_SOMA_PONDERADA',
      grupos: [
        {
          id: 'solo',
          nome: 'Solo',
          perguntas: [
            {
              id: 'p1',
              texto: 'T',
              obrigatoria: true,
              peso: 0.000001,
              alternativas: [{ id: 'a1', texto: 'A', valor: 1 }],
            },
          ],
        },
        { id: 'agua', nome: 'Água', perguntas: [] },
      ],
    });
    const grupos = lerGrupos(json);
    expect(grupos.map((g) => g.id)).toEqual(['solo', 'agua']);
    expect(grupos[0].perguntas[0].peso).toBe('0.000001');
    expect(grupos[0].perguntas[0].alternativas[0].valor).toBe('1.000000');
    expect(lerMetodologia(json)).toBe('DEMONSTRACAO_SOMA_PONDERADA');
  });

  it('versão pendente ou JSON inválido resultam em questionário vazio', () => {
    expect(lerGrupos('{"metodologia":"PENDENTE","grupos":[]}')).toEqual([]);
    expect(lerGrupos('não é json')).toEqual([]);
    expect(lerMetodologia('não é json')).toBe('PENDENTE');
  });
});

describe('validação do questionário (US01/CA02)', () => {
  it('aceita demonstração válida e pendente sem grupos', () => {
    expect(validarQuestionario('DEMONSTRACAO_SOMA_PONDERADA', [grupo('g1', '0.5', '0.5')])).toEqual(
      [],
    );
    expect(validarQuestionario('PENDENTE', [])).toEqual([]);
  });

  it('pendente não aceita grupos', () => {
    expect(validarQuestionario('PENDENTE', [grupo('g1', '1')])).toHaveLength(1);
  });

  it('aponta pesos que não somam 1, grupo vazio e IDs repetidos', () => {
    const g1 = grupo('g1', '0.5');
    const g2 = {
      ...grupo('g1', '0.2'),
      perguntas: [{ ...grupo('x', '0.2').perguntas[0], id: 'g1_p1' }],
    };
    const vazio = { id: 'g3', nome: 'Vazio', perguntas: [] };
    const erros = validarQuestionario('DEMONSTRACAO_SOMA_PONDERADA', [g1, g2, vazio]);
    expect(erros).toContain('Grupo repetido: g1.');
    expect(erros).toContain('Pergunta repetida no questionário: g1_p1.');
    expect(erros).toContain('O grupo "Vazio" precisa de ao menos uma pergunta.');
    expect(erros.some((e) => e.includes('Soma atual: 0,700000'))).toBe(true);
  });

  it('recusa o identificador reservado das versões históricas', () => {
    const erros = validarQuestionario('DEMONSTRACAO_SOMA_PONDERADA', [
      grupo('LEGADO_SEM_GRUPO', '1'),
    ]);
    expect(erros).toContain('O identificador LEGADO_SEM_GRUPO é reservado.');
  });

  it('demonstração exige ao menos um grupo', () => {
    expect(validarQuestionario('DEMONSTRACAO_SOMA_PONDERADA', [])).toEqual([
      'Inclua ao menos um grupo de indicadores.',
    ]);
  });
});
