import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Item do caminho de navegação; sem `link`, aparece como texto. */
export interface Migalha {
  rotulo: string;
  link?: string | readonly (string | number)[];
}

/**
 * Cabeçalho das páginas: caminho de navegação, título e descrição. Ações (botões
 * à direita) entram como conteúdo; uma descrição com marcação, num elemento com o
 * atributo `descricao`.
 */
@Component({
  selector: 'app-cabecalho-pagina',
  imports: [RouterLink],
  host: { class: 'cabecalho-pagina' },
  template: `
    <div>
      @if (caminho().length) {
        <div class="migalhas">
          @for (m of caminho(); track $index) {
            @if (m.link) {
              <a [routerLink]="m.link">{{ m.rotulo }}</a> ›
            } @else {
              {{ m.rotulo }} ›
            }
          }
        </div>
      }
      <h1>{{ titulo() }}</h1>
      @if (descricao()) {
        <p>{{ descricao() }}</p>
      }
      <ng-content select="[descricao]" />
    </div>
    <ng-content />
  `,
})
export class CabecalhoPagina {
  readonly titulo = input.required<string>();
  readonly descricao = input<string | null>(null);
  readonly caminho = input<readonly Migalha[]>([]);
}
