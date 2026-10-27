import { lerConfiguracao, ParametrosEntrada } from './configuracao.modelos';
import { emMilionesimos, problemasDoQuestionario, somaDosPesos } from './questionario';

const base = (): ParametrosEntrada => ({
  valorHectare: '20000.00',
  percentual: '0.04',
  metodologia: 'DEMONSTRACAO_SOMA_PONDERADA',
  grupos: [
    {
      id: 'solo',
      nome: 'Conservação do solo',
      perguntas: [
        {
          id: 'p1',
          texto: 'Pergunta',
          obrigatoria: true,
          peso: '0.3',
          alternativas: [
            { id: 'a1', texto: 'Atende', valor: '1' },
            { id: 'a2', texto: 'Não atende', valor: '0' },
          ],
        },
        {
          id: 'p2',
          texto: 'Outra',
          obrigatoria: false,
          peso: '0.7',
          alternativas: [{ id: 'a1', texto: 'Atende', valor: '1.000000' }],
        },
      ],
    },
  ],
});

describe('questionário', () => {
  it('soma pesos sem erro de ponto flutuante', () => {
    const e = base();
    e.grupos[0].perguntas[0].peso = '0.1';
    e.grupos[0].perguntas[1].peso = '0.2';
    expect(somaDosPesos(e)).toBe('0.300000');
    expect(emMilionesimos('0.000001')).toBe(1n);
    expect(emMilionesimos('1,5')).toBeNull();
  });

  it('aceita uma configuração válida', () => {
    expect(problemasDoQuestionario(base())).toEqual([]);
  });

  it('aponta soma diferente de 1, ids repetidos e grupo legado', () => {
    const e = base();
    e.grupos[0].perguntas[1].id = 'p1';
    e.grupos[0].perguntas[1].peso = '0.5';
    e.grupos.push({ ...e.grupos[0], id: 'LEGADO_SEM_GRUPO', perguntas: [] });
    const problemas = problemasDoQuestionario(e).join('\n');
    expect(problemas).toContain('já usado');
    expect(problemas).toContain('soma dos pesos');
    expect(problemas).toContain('perguntas históricas');
  });

  it('metodologia pendente exige lista vazia', () => {
    const e = { ...base(), metodologia: 'PENDENTE' };
    expect(problemasDoQuestionario(e)).toHaveLength(1);
    expect(problemasDoQuestionario({ ...e, grupos: [] })).toEqual([]);
  });

  it('lê versões históricas sem grupos', () => {
    const c = lerConfiguracao(
      '{"valorHectare":20000.00,"percentual":0.04,"metodologia":"X","perguntas":[{"id":"p1","texto":"t","obrigatoria":true,"peso":1,"alternativas":[{"id":"a","texto":"A","valor":1}]}]}',
    );
    expect(c.grupos[0].id).toBe('LEGADO_SEM_GRUPO');
    expect(c.grupos[0].perguntas[0].peso).toBe('1');
    expect(c.valorHectare).toBe('20000');
  });
});
