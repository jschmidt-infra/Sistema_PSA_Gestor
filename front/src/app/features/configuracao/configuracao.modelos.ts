import { Decimal, Instante } from '../../core/api/modelos';

/** Tipos do módulo configuracao (US01/RF06 e US06/RF14). Ver api/docs/API.md. */

/**
 * PENDENTE: só valores monetários; apuração bloqueada até a metodologia oficial.
 * DEMONSTRACAO_SOMA_PONDERADA: aceita apenas nos perfis demonstracao/test da API.
 */
export type Metodologia = 'PENDENTE' | 'DEMONSTRACAO_SOMA_PONDERADA';

export const NOMES_METODOLOGIA: Record<Metodologia, string> = {
  PENDENTE: 'Pendente — aguardando metodologia oficial',
  DEMONSTRACAO_SOMA_PONDERADA: 'Demonstração — soma ponderada',
};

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

/** Corpo do PUT /projetos/{id}/parametros. Percentual é fração: 4% = "0.04". */
export interface ParametrosEntrada {
  valorHectare: Decimal;
  percentual: Decimal;
  metodologia: Metodologia;
  grupos: Grupo[];
}

/** Versão de parâmetros retornada pela API (GET e PUT). */
export interface ParametroProjeto {
  id: number;
  projetoId: number;
  versao: number;
  valorHectare: Decimal;
  percentual: Decimal;
  /** ParametrosEntrada serializado; números do JSON, não strings. */
  configuracaoJson: string;
  criadoEm: Instante;
  criadoPor: number;
}

export interface ConfiguracaoVencimento {
  antecedenciaDias: number;
}

/** Grupo de compatibilidade das versões antigas; reservado pela API. */
export const GRUPO_LEGADO = 'LEGADO_SEM_GRUPO';

export const LIMITES = {
  perguntas: 100,
  alternativas: 20,
  antecedenciaMaxima: 3650,
} as const;
