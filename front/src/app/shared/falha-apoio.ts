import { signal } from '@angular/core';
import { MonoTypeOperatorFunction, catchError, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../core/api/erros';

/**
 * Falhas das listas de apoio de uma tela (projetos, produtores, localidades…).
 * A tela continua utilizável com a lista vazia, mas avisa que opções e nomes
 * podem estar incompletos, em vez de mostrar um seletor vazio sem explicação.
 * Uso: `this.cadastros.projetos().pipe(this.falhaApoio.tratar([]))` e, no template,
 * `<app-mensagem-erro [falha]="falhaApoio.falha()" />`.
 */
export class FalhaApoio {
  private readonly _falha = signal<FalhaExibivel | null>(null);
  readonly falha = this._falha.asReadonly();

  /** Em caso de erro, registra a primeira falha e segue com o valor vazio. */
  tratar<T>(vazio: NoInfer<T>): MonoTypeOperatorFunction<T> {
    return catchError((erro: unknown) => {
      if (!this._falha()) {
        const f = interpretarErro(erro);
        this._falha.set({
          ...f,
          mensagem: `Não foi possível carregar algumas listas desta tela; opções e nomes podem estar incompletos. ${f.mensagem}`,
        });
      }
      return of(vazio);
    });
  }
}
