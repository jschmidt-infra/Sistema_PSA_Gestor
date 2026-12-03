import { Data, Decimal, Instante } from '../../core/api/modelos';

/** Tipos do módulo diagnostico (RF03/RF04, UC03/UC04). Ver api/docs/API.md. */

/** RASCUNHO → CONCLUIDO → EM_CORRECAO → CONCLUIDO (Entrega 4, seção 2.5). */
export type StatusDiagnostico = 'RASCUNHO' | 'CONCLUIDO' | 'EM_CORRECAO';

export const NOMES_STATUS: Record<StatusDiagnostico, string> = {
  RASCUNHO: 'Rascunho',
  CONCLUIDO: 'Concluído',
  EM_CORRECAO: 'Em correção',
};

export interface Diagnostico {
  id: number;
  propriedadeId: number;
  projetoId: number;
  /** Versão de parâmetros fixada na criação; não muda com novas versões do projeto. */
  parametroId: number;
  tecnicoId: number;
  dataVisita: Data;
  status: StatusDiagnostico;
  revisao: number;
  /** Lista de Resposta serializada. */
  respostasJson: string;
  pontuacao: Decimal | null;
  memoriaJson: string | null;
  motivoCorrecao: string | null;
  concluidoEm: Instante | null;
  criadoEm: Instante;
  criadoPor: number;
}

export interface Resposta {
  perguntaId: string;
  alternativaId: string;
}

export interface DiagnosticoEntrada {
  projetoId: number;
  dataVisita: Data;
}

/** GET /diagnosticos/{id}/questionario: configuração histórica como objeto. */
export interface Questionario {
  parametroId: number;
  configuracao: unknown;
}
