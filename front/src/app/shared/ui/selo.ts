import { Component, computed, input } from '@angular/core';

/** Tons dos selos; as cores ficam nos tokens de styles.scss (claro e escuro). */
export type Tom = 'ok' | 'alerta' | 'perigo' | 'info' | 'neutro';

/**
 * Cor de cada estado de registro, num único lugar. Rascunhos são informativos (azul),
 * registros concluídos ou aprovados são positivos e correções pedem atenção.
 */
const TOM_POR_STATUS: Partial<Record<string, Tom>> = {
  RASCUNHO: 'info',
  CONCLUIDO: 'ok',
  APROVADO: 'ok',
  EM_CORRECAO: 'alerta',
};

export function tomDoStatus(status: string | null | undefined): Tom {
  return (status && TOM_POR_STATUS[status]) || 'neutro';
}

/**
 * Selo de situação. Informe o `status` do registro para usar a cor padrão ou o `tom`
 * diretamente: `<app-selo [status]="c.status">{{ nomes[c.status] }}</app-selo>`.
 */
@Component({
  selector: 'app-selo',
  template: '<ng-content />',
  host: { '[class]': "'selo ' + tomFinal()" },
})
export class Selo {
  readonly tom = input<Tom | null>(null);
  readonly status = input<string | null>(null);
  protected readonly tomFinal = computed(() => this.tom() ?? tomDoStatus(this.status()));
}
