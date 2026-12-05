import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { LIMITES } from './configuracao.modelos';
import { ConfiguracaoService } from './configuracao.service';
import { Carregando } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

/**
 * TL05 / US06 — antecedência global dos avisos de vencimento (RN21). Altera só a
 * classificação das consultas; não muda vigências, reservas nem pagamentos.
 */
@Component({
  selector: 'app-avisos-vencimento',
  imports: [ReactiveFormsModule, MensagemErro, Carregando, CabecalhoPagina, Aviso],
  template: `
    <app-cabecalho-pagina
      titulo="Avisos de vencimento"
      [caminho]="[{ rotulo: 'Administração' }]"
    ></app-cabecalho-pagina>

    @if (mensagem()) {
      <app-aviso tipo="sucesso">{{ mensagem() }}</app-aviso>
    }
    <app-mensagem-erro [falha]="falha()" />

    <div class="cartao">
      @if (carregando()) {
        <app-carregando />
      } @else {
        <form [formGroup]="form" (ngSubmit)="salvar()" novalidate>
          <div class="formulario">
            <div class="campo">
              <label for="antecedenciaDias" class="obrigatorio">Antecedência do aviso (dias)</label>
              <input
                id="antecedenciaDias"
                type="number"
                inputmode="numeric"
                min="0"
                [max]="maximo"
                step="1"
                formControlName="antecedenciaDias"
                aria-describedby="ajuda-antecedencia"
              />
              <span id="ajuda-antecedencia" class="ajuda">
                Contratos aprovados que vencem dentro deste prazo aparecem como “próximos do
                vencimento”. Zero desativa só essa faixa: vencidos e vencendo hoje continuam
                sinalizados. Os avisos não renovam contratos.
              </span>
              @if (
                form.controls.antecedenciaDias.touched && form.controls.antecedenciaDias.invalid
              ) {
                <span class="erro-campo">Informe um número inteiro entre 0 e {{ maximo }}.</span>
              }
            </div>
          </div>
          <div class="acoes">
            <button type="submit" class="botao" [disabled]="salvando()">
              {{ salvando() ? 'Salvando…' : 'Salvar' }}
            </button>
            <button
              type="button"
              class="botao secundario"
              (click)="carregar()"
              [disabled]="salvando()"
            >
              Descartar alterações
            </button>
          </div>
        </form>
      }
    </div>
  `,
})
export class AvisosVencimento {
  private readonly service = inject(ConfiguracaoService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly maximo = LIMITES.antecedenciaMaxima;
  protected readonly form = this.fb.group({
    antecedenciaDias: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(LIMITES.antecedenciaMaxima),
      Validators.pattern(/^\d+$/),
    ]),
  });

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      const c = await firstValueFrom(this.service.consultarVencimento());
      this.form.reset({ antecedenciaDias: c.antecedenciaDias });
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.carregando.set(false);
    }
  }

  protected async salvar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      document.getElementById('antecedenciaDias')?.focus();
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      const salvo = await firstValueFrom(
        this.service.salvarVencimento({
          antecedenciaDias: this.form.getRawValue().antecedenciaDias!,
        }),
      );
      this.form.reset({ antecedenciaDias: salvo.antecedenciaDias });
      this.mensagem.set(`Antecedência atualizada para ${salvo.antecedenciaDias} dia(s).`);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
