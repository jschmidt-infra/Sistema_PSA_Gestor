import { Tom } from '../../shared/ui/selo';
import { Data } from '../../core/api/modelos';
import { SituacaoVencimento } from './contratos.modelos';

/** Regras puras da TL08; a API revalida vigência, documento, exercício e saldo. */

export interface AvisoVencimento {
  texto: string;
  /** Classe do selo: alerta, perigo (vencido) ou ok. */
  tom: Tom;
}

/** Texto sugerido em ALERTAS_VENCIMENTO.md; rascunhos não têm aviso. */
export function avisoVencimento(
  situacao: SituacaoVencimento | null | undefined,
  dias: number | null | undefined,
): AvisoVencimento | null {
  const n = Math.abs(dias ?? 0);
  const plural = n === 1 ? 'dia' : 'dias';
  switch (situacao) {
    case 'VENCIDO':
      return { texto: `Vencido há ${n} ${plural}`, tom: 'perigo' };
    case 'VENCE_HOJE':
      return { texto: 'Vence hoje', tom: 'alerta' };
    case 'PROXIMO_DO_VENCIMENTO':
      return { texto: `Vence em ${n} ${plural}`, tom: 'alerta' };
    case 'DENTRO_DO_PRAZO':
      return { texto: 'Dentro do prazo', tom: 'ok' };
    default:
      return null;
  }
}

/** RN21: fim igual ou posterior ao início (vigência de um dia é válida). Datas YYYY-MM-DD. */
export function vigenciaValida(inicio: Data, fim: Data): boolean {
  const formato = /^\d{4}-\d{2}-\d{2}$/;
  return formato.test(inicio) && formato.test(fim) && fim >= inicio;
}

/** RN17: o compromisso inicial corresponde ao ano de início da vigência. */
export function exercicioInicial(inicio: Data): number {
  return Number(inicio.slice(0, 4));
}
