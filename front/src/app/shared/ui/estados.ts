import { Component, input } from '@angular/core';

/** Indicador de carregamento anunciado por leitores de tela. */
@Component({
  selector: 'app-carregando',
  template: '<p class="vazio" role="status">{{ texto() }}</p>',
})
export class Carregando {
  readonly texto = input('Carregando…');
}

/** Estado vazio de uma lista ou seção; o texto vem como conteúdo. */
@Component({
  selector: 'app-vazio',
  template: '<p class="vazio"><ng-content /></p>',
})
export class Vazio {}
