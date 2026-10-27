import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { ConfiguracaoService } from './configuracao.service';

/** Antecedência global dos avisos de vencimento de contratos (api/docs/ALERTAS_VENCIMENTO.md). */
@Component({
  selector: 'app-vencimento',
  imports: [ReactiveFormsModule, MensagemErro],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Avisos de vencimento</h1>
        <p>Com quantos dias de antecedência os contratos aprovados passam a ser sinalizados.</p>
      </div>
    </div>

    @if (mensagem()) {
      <div class="aviso sucesso" role="status">{{ mensagem() }}</div>
    }
    <app-mensagem-erro [falha]="falha()" />

    <form class="cartao" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
      <div class="formulario">
        <div class="campo">
          <label for="antecedenciaDias" class="obrigatorio">Antecedência (dias)</label>
          <input
            id="antecedenciaDias"
            type="number"
            min="0"
            max="3650"
            step="1"
            inputmode="numeric"
            formControlName="antecedenciaDias"
          />
          @if (form.controls.antecedenciaDias.invalid && form.controls.antecedenciaDias.touched) {
            <span class="erro-campo">Informe um número inteiro de 0 a 3650.</span>
          }
          <span class="ajuda">
            Zero desativa o aviso antecipado; vencidos e vencimentos no dia continuam sinalizados.
          </span>
        </div>
      </div>
      <p class="ajuda">
        A alteração vale para todas as consultas seguintes, inclusive de contratos existentes. Telas
        já abertas mostram o novo prazo ao serem recarregadas.
      </p>
      <div class="acoes">
        <button type="submit" class="botao" [disabled]="salvando() || carregando()">Salvar</button>
      </div>
    </form>
  `,
})
export class Vencimento {
  private readonly service = inject(ConfiguracaoService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly carregando = signal(true);
  protected readonly salvando = signal(false);

  protected readonly form = this.fb.group({
    antecedenciaDias: [
      30,
      [Validators.required, Validators.min(0), Validators.max(3650), Validators.pattern(/^\d+$/)],
    ],
  });

  constructor() {
    void this.carregar();
  }

  private async carregar(): Promise<void> {
    try {
      this.form.setValue(await firstValueFrom(this.service.vencimento()));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.carregando.set(false);
    }
  }

  protected async salvar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      const salvo = await firstValueFrom(
        this.service.alterarVencimento({
          antecedenciaDias: Number(this.form.controls.antecedenciaDias.value),
        }),
      );
      this.form.setValue(salvo);
      this.mensagem.set(`Antecedência salva: ${salvo.antecedenciaDias} dias.`);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
