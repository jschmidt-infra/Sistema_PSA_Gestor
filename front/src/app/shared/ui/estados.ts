import { Component, input } from '@angular/core';
import { MSG15 } from '../../core/mensagens';

/** Indicador de carregamento anunciado por leitores de tela. */
@Component({
  selector: 'app-carregando',
  template: '<p class="vazio" role="status">{{ texto() }}</p>',
})
export class Carregando {
  readonly texto = input('Carregando…');
}

/** Estado vazio de uma lista ou seção; sem conteúdo, mostra a MSG15 das consultas. */
@Component({
  selector: 'app-vazio',
  template: '<p class="vazio"><ng-content>{{ msg15 }}</ng-content></p>',
})
export class Vazio {
  protected readonly msg15 = MSG15;
}
