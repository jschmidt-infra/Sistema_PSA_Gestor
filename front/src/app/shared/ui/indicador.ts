import { Component, input } from '@angular/core';

/**
 * Bloco de número das telas de saldo e indicadores. O valor entra como conteúdo;
 * agrupe vários num elemento com a classe global `indicadores`.
 */
@Component({
  selector: 'app-indicador',
  host: { class: 'indicador', '[class.destaque]': 'destaque()' },
  template: `
    <span class="rotulo">{{ rotulo() }}</span>
    <strong><ng-content /></strong>
    @if (ajuda()) {
      <span class="ajuda">{{ ajuda() }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      padding: 0.75rem;
      border: 1px solid var(--borda);
      border-radius: var(--raio);
    }
    :host(.destaque) {
      border-color: var(--primaria);
      background: var(--primaria-clara);
    }
    strong {
      font-size: 1.35rem;
    }
    .rotulo {
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
  `,
})
export class Indicador {
  readonly rotulo = input.required<string>();
  readonly ajuda = input<string | null>(null);
  readonly destaque = input(false);
}
