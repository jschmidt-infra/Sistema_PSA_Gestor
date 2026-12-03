import { Grupo } from '../configuracao/configuracao.modelos';
import {
  FilaSalvamento,
  editavel,
  lerRespostas,
  montarRespostas,
  naoSalvas,
  progresso,
} from './diagnostico.regras';

const grupos: Grupo[] = [
  {
    id: 'solo',
    nome: 'Solo',
    perguntas: [
      {
        id: 'p1',
        texto: 'Obrigatória 1',
        obrigatoria: true,
        peso: '0.5',
        alternativas: [
          { id: 'a1', texto: 'Sim', valor: '1' },
          { id: 'a2', texto: 'Não', valor: '0' },
        ],
      },
      {
        id: 'p2',
        texto: 'Opcional',
        obrigatoria: false,
        peso: '0.2',
        alternativas: [{ id: 'a1', texto: 'Sim', valor: '1' }],
      },
    ],
  },
  {
    id: 'agua',
    nome: 'Água',
    perguntas: [
      {
        id: 'p3',
        texto: 'Obrigatória 2',
        obrigatoria: true,
        peso: '0.3',
        alternativas: [{ id: 'b1', texto: 'Sim', valor: '1' }],
      },
    ],
  },
];

/** Promessa controlada pelo teste, para simular respostas lentas da API. */
function adiada() {
  let resolver!: () => void;
  let rejeitar!: (e: unknown) => void;
  const promessa = new Promise<void>((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa, resolver, rejeitar };
}

describe('respostas do diagnóstico', () => {
  it('lê respostasJson e ignora conteúdo inválido', () => {
    expect([...lerRespostas('[{"perguntaId":"p1","alternativaId":"a2"}]')]).toEqual([['p1', 'a2']]);
    expect(lerRespostas('xx').size).toBe(0);
    expect(lerRespostas(null).size).toBe(0);
  });

  it('monta o conjunto completo na ordem do questionário e descarta respostas estranhas', () => {
    const mapa = new Map([
      ['p3', 'b1'],
      ['p1', 'a1'],
      ['inexistente', 'a1'],
      ['p2', 'alternativa-removida'],
    ]);
    expect(montarRespostas(grupos, mapa)).toEqual([
      { perguntaId: 'p1', alternativaId: 'a1' },
      { perguntaId: 'p3', alternativaId: 'b1' },
    ]);
  });

  it('conta obrigatórias e lista as pendentes (MSG07)', () => {
    const p = progresso(grupos, new Map([['p2', 'a1']]));
    expect(p).toMatchObject({
      obrigatorias: 2,
      obrigatoriasRespondidas: 0,
      respondidas: 1,
      total: 3,
    });
    expect(p.pendentes.map((x) => x.perguntaId)).toEqual(['p1', 'p3']);
  });

  it('identifica respostas alteradas ou removidas desde a última confirmação', () => {
    const confirmadas = new Map([
      ['p1', 'a1'],
      ['p2', 'a1'],
    ]);
    const atuais = new Map([
      ['p1', 'a2'],
      ['p3', 'b1'],
    ]);
    expect([...naoSalvas(atuais, confirmadas)].sort()).toEqual(['p1', 'p2', 'p3']);
    expect(naoSalvas(confirmadas, confirmadas).size).toBe(0);
  });

  it('só permite editar fora do estado concluído', () => {
    expect(editavel('RASCUNHO')).toBe(true);
    expect(editavel('EM_CORRECAO')).toBe(true);
    expect(editavel('CONCLUIDO')).toBe(false);
  });
});

describe('FilaSalvamento', () => {
  it('nunca envia em paralelo e envia apenas o estado mais recente', async () => {
    const enviados: number[] = [];
    const pendentes: ReturnType<typeof adiada>[] = [];
    const fila = new FilaSalvamento<number>((v) => {
      enviados.push(v);
      const a = adiada();
      pendentes.push(a);
      return a.promessa;
    });

    fila.agendar(1);
    fila.agendar(2);
    fila.agendar(3);
    expect(enviados).toEqual([1]);
    expect(fila.estado()).toBe('salvando');

    pendentes[0].resolver();
    await Promise.resolve();
    await Promise.resolve();
    expect(enviados).toEqual([1, 3]);

    pendentes[1].resolver();
    expect(await fila.descarregar()).toBe(true);
    expect(fila.estado()).toBe('salvo');
  });

  it('em falha fica em erro sem repetir sozinha; descarregar tenta de novo', async () => {
    let tentativas = 0;
    const fila = new FilaSalvamento<string>(async () => {
      tentativas++;
      if (tentativas === 1) throw new Error('rede');
    });

    fila.agendar('x');
    await new Promise((r) => setTimeout(r));
    expect(fila.estado()).toBe('erro');
    expect(tentativas).toBe(1);

    expect(await fila.descarregar()).toBe(true);
    expect(tentativas).toBe(2);
    expect(fila.falha()).toBeNull();
  });
});
