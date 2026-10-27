import { Decimal, Instante } from '../../core/api/modelos';

export type Metodologia = 'PENDENTE' | 'DEMONSTRACAO_SOMA_PONDERADA';

export const NOMES_METODOLOGIA: Record<Metodologia, string> = {
  PENDENTE: 'Pendente (somente valores financeiros)',
  DEMONSTRACAO_SOMA_PONDERADA: 'Demonstração — soma ponderada',
};

export function nomeMetodologia(metodologia: string | undefined): string {
  return NOMES_METODOLOGIA[metodologia as Metodologia] ?? metodologia ?? '—';
}

/** Grupo de compatibilidade das versões históricas com lista plana de perguntas. */
export const GRUPO_LEGADO = 'LEGADO_SEM_GRUPO';

export interface Alternativa {
  id: string;
  texto: string;
  valor: Decimal;
}

export interface Pergunta {
  id: string;
  texto: string;
  obrigatoria: boolean;
  peso: Decimal;
  alternativas: Alternativa[];
}

export interface Grupo {
  id: string;
  nome: string;
  perguntas: Pergunta[];
}

/** Corpo de PUT /projetos/{id}/parametros: cada envio cria uma nova versão. */
export interface ParametrosEntrada {
  valorHectare: Decimal;
  percentual: Decimal;
  metodologia: string;
  grupos: Grupo[];
}

/** Versão vigente. configuracaoJson é a configuração serializada como string. */
export interface ParametroProjeto {
  id: number;
  projetoId: number;
  versao: number;
  valorHectare: Decimal;
  percentual: Decimal;
  configuracaoJson: string;
  criadoEm: Instante;
  criadoPor: number;
}

export interface ConfiguracaoVencimento {
  antecedenciaDias: number;
}

/**
 * Lê a configuração serializada. Versões antigas com lista plana de perguntas
 * são apresentadas num único grupo, como a API faz no questionário.
 */
export function lerConfiguracao(json: string): ParametrosEntrada {
  const raiz = JSON.parse(json) as Partial<ParametrosEntrada> & { perguntas?: Pergunta[] };
  const texto = (v: unknown) => (v == null ? '' : String(v));
  const grupos: Grupo[] =
    raiz.grupos ??
    (raiz.perguntas?.length
      ? [
          {
            id: GRUPO_LEGADO,
            nome: 'Perguntas históricas sem classificação',
            perguntas: raiz.perguntas,
          },
        ]
      : []);
  // Valores numéricos do JSON passam a string, como no restante do contrato.
  return {
    valorHectare: texto(raiz.valorHectare),
    percentual: texto(raiz.percentual),
    metodologia: texto(raiz.metodologia),
    grupos: grupos.map((g) => ({
      ...g,
      perguntas: g.perguntas.map((p) => ({
        ...p,
        peso: texto(p.peso),
        alternativas: p.alternativas.map((a) => ({ ...a, valor: texto(a.valor) })),
      })),
    })),
  };
}
