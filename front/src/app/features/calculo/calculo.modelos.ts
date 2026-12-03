import { Decimal, Instante } from '../../core/api/modelos';

/** Tipos do cálculo do PSA (RF05/UC05) e do croqui (RF07/US02). Ver api/docs/API.md. */

export interface CalculoPsa {
  id: number;
  diagnosticoId: number;
  /** Versão de parâmetros cujos valores monetários foram usados. */
  parametroId: number;
  revisaoDiagnostico: number;
  /** Memória da pontuação do diagnóstico (grupos, respostas e versão) serializada. */
  memoriaJson: string;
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

export interface Croqui {
  id: number;
  propriedadeId: number;
  nomeOriginal: string;
  tipoMime: string;
  tamanho: number;
  areaPsa: Decimal;
  observacoes: string | null;
  criadoEm: Instante;
  criadoPor: number;
}

export interface CroquiEntrada {
  arquivo: File;
  areaPsa: Decimal;
  observacoes: string | null;
}

/** DT03: PDF, PNG ou JPEG até 10 MiB. O servidor revalida conteúdo, páginas e pixels. */
export const ARQUIVO_CROQUI = {
  tiposMime: ['application/pdf', 'image/png', 'image/jpeg'],
  extensoes: '.pdf,.png,.jpg,.jpeg',
  tamanhoMaximo: 10 * 1024 * 1024,
} as const;
