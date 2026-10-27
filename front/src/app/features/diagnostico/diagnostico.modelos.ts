import { Data, Decimal, Instante } from '../../core/api/modelos';
import { Grupo } from '../configuracao/configuracao.modelos';

export type StatusDiagnostico = 'RASCUNHO' | 'CONCLUIDO' | 'EM_CORRECAO';

export const NOMES_STATUS_DIAGNOSTICO: Record<StatusDiagnostico, string> = {
  RASCUNHO: 'Em preenchimento',
  CONCLUIDO: 'Concluído',
  EM_CORRECAO: 'Em correção',
};

export interface Diagnostico {
  id: number;
  propriedadeId: number;
  projetoId: number;
  /** Versão dos parâmetros fixada na criação. */
  parametroId: number;
  tecnicoId: number;
  dataVisita: Data;
  status: StatusDiagnostico;
  revisao: number;
  /** Lista de respostas serializada: [{perguntaId, alternativaId}]. */
  respostasJson: string | null;
  pontuacao: Decimal | null;
  memoriaJson: string | null;
  motivoCorrecao: string | null;
  concluidoEm: Instante | null;
  criadoEm: Instante;
  criadoPor: number;
}

export interface DiagnosticoEntrada {
  projetoId: number;
  dataVisita: Data;
}

export interface Resposta {
  perguntaId: string;
  alternativaId: string;
}

/** Questionário da versão fixada no diagnóstico; números do JSON chegam como number. */
export interface Questionario {
  parametroId: number;
  configuracao: {
    valorHectare: number | string;
    percentual: number | string;
    metodologia: string;
    grupos: Grupo[];
  };
}

export interface Calculo {
  id: number;
  diagnosticoId: number;
  parametroId: number;
  revisaoDiagnostico: number;
  memoriaJson: string | null;
  areaContratada: Decimal;
  valorHectare: Decimal;
  percentual: Decimal;
  pontuacao: Decimal;
  valorAnual: Decimal;
  criadoEm: Instante;
  criadoPor: number;
}

export interface CalculoEntrada {
  diagnosticoId: number;
  areaContratada: Decimal;
}

export function lerRespostas(json: string | null): Resposta[] {
  if (!json) return [];
  try {
    const lista = JSON.parse(json);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}
