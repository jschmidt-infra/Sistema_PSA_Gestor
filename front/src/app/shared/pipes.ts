import { Pipe, PipeTransform } from '@angular/core';
import { Data, Decimal, Instante } from '../core/api/modelos';
import { decimalBr } from './decimal';
import { formatarArea, formatarData, formatarInstante, formatarMoeda } from './formatos';

/**
 * Pipes puros de exibição. Diferente de uma função chamada no template, o resultado
 * só é recalculado quando o valor muda. Uso: `{{ c.valorAnual | moeda }}`.
 */

@Pipe({ name: 'moeda' })
export class MoedaPipe implements PipeTransform {
  transform(valor: Decimal | null | undefined): string {
    return formatarMoeda(valor);
  }
}

@Pipe({ name: 'area' })
export class AreaPipe implements PipeTransform {
  transform(valor: Decimal | null | undefined): string {
    return formatarArea(valor);
  }
}

@Pipe({ name: 'data' })
export class DataPipe implements PipeTransform {
  transform(valor: Data | null | undefined): string {
    return formatarData(valor);
  }
}

@Pipe({ name: 'instante' })
export class InstantePipe implements PipeTransform {
  transform(valor: Instante | null | undefined): string {
    return formatarInstante(valor);
  }
}

/** Decimal da API com vírgula, sem arredondar ("0.833333" → "0,833333"); vazio vira "—". */
@Pipe({ name: 'decimalBr' })
export class DecimalBrPipe implements PipeTransform {
  transform(valor: Decimal | null | undefined): string {
    return valor == null ? '—' : decimalBr(valor);
  }
}
