import { Component, computed, input } from '@angular/core';

export type TipoAviso = 'sucesso' | 'info' | 'alerta';

/** Papel para leitores de tela: confirmações são anunciadas; orientações, não. */
const PAPEL_PADRAO: Record<TipoAviso, string> = { sucesso: 'status', info: 'note', alerta: 'note' };

/**
 * Aviso em faixa, ao lado de app-mensagem-erro (que cobre as falhas da API).
 * Uso: `<app-aviso tipo="sucesso">{{ mensagem() }}</app-aviso>`; `papel="alert"` para
 * um alerta que deve interromper a leitura.
 */
@Component({
  selector: 'app-aviso',
  host: { '[class]': "'aviso ' + tipo()", '[attr.role]': 'papelFinal()' },
  template: '<ng-content />',
  styles: ':host { display: block; }',
})
export class Aviso {
  readonly tipo = input.required<TipoAviso>();
  readonly papel = input<string | null>(null);
  protected readonly papelFinal = computed(() => this.papel() ?? PAPEL_PADRAO[this.tipo()]);
}
