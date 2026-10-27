import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarData, formatarPontuacao, hoje } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Diagnostico, NOMES_STATUS_DIAGNOSTICO } from './diagnostico.modelos';
import { DiagnosticoService } from './diagnostico.service';

/** Diagnósticos da propriedade (RF04). Criação exclusiva do técnico. */
@Component({
  selector: 'app-diagnosticos',
  imports: [ReactiveFormsModule, RouterLink, MensagemErro],
  template: `
    <div class="cartao">
      <div class="cartao-cabecalho">
        <h2>Diagnósticos ambientais</h2>
        @if (podeCriar() && !criando()) {
          <button type="button" class="botao secundario pequeno" (click)="criando.set(true)">
            Novo diagnóstico
          </button>
        }
      </div>
      <app-mensagem-erro [falha]="falha()" />

      @if (criando()) {
        <form [formGroup]="form" (ngSubmit)="criar()" class="painel-form" novalidate>
          <h3>Novo diagnóstico</h3>
          <div class="formulario">
            <div class="campo">
              <label for="diagProjeto" class="obrigatorio">Projeto</label>
              <select id="diagProjeto" formControlName="projetoId">
                <option [ngValue]="null" disabled>Selecione…</option>
                @for (p of projetos(); track p.id) {
                  @if (p.ativo) {
                    <option [ngValue]="p.id">{{ p.nome }}</option>
                  }
                }
              </select>
            </div>
            <div class="campo">
              <label for="diagData" class="obrigatorio">Data da visita</label>
              <input id="diagData" type="date" formControlName="dataVisita" [max]="hoje" />
            </div>
          </div>
          <p class="ajuda">
            O diagnóstico usa a versão dos parâmetros vigente no projeto neste momento.
          </p>
          <div class="acoes">
            <button type="submit" class="botao" [disabled]="salvando()">Criar e responder</button>
            <button type="button" class="botao secundario" (click)="criando.set(false)">
              Cancelar
            </button>
          </div>
        </form>
      }

      @if (diagnosticos().length === 0) {
        <p class="vazio">Nenhum diagnóstico registrado.</p>
      } @else {
        <div class="tabela-envoltorio">
          <table class="tabela">
            <thead>
              <tr>
                <th>Visita</th>
                <th>Situação</th>
                <th class="numero">Revisão</th>
                <th class="numero">Pontuação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (d of diagnosticos(); track d.id) {
                <tr>
                  <td data-rotulo="Visita">{{ formatarData(d.dataVisita) }}</td>
                  <td data-rotulo="Situação">
                    <span
                      class="selo"
                      [class.ok]="d.status === 'CONCLUIDO'"
                      [class.alerta]="d.status !== 'CONCLUIDO'"
                    >
                      {{ nomesStatus[d.status] }}
                    </span>
                  </td>
                  <td data-rotulo="Revisão" class="numero">{{ d.revisao }}</td>
                  <td data-rotulo="Pontuação" class="numero">
                    {{ formatarPontuacao(d.pontuacao) }}
                  </td>
                  <td data-rotulo="">
                    <a [routerLink]="['/diagnosticos', d.id]">
                      {{ podeCriar() && d.status !== 'CONCLUIDO' ? 'Responder' : 'Abrir' }}
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class Diagnosticos {
  readonly propriedadeId = input.required<number>();
  readonly podeCriar = input(false);

  private readonly service = inject(DiagnosticoService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarData = formatarData;
  protected readonly formatarPontuacao = formatarPontuacao;
  protected readonly nomesStatus = NOMES_STATUS_DIAGNOSTICO;
  protected readonly hoje = hoje();
  protected readonly diagnosticos = signal<Diagnostico[]>([]);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly criando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  protected readonly form = this.fb.group({
    projetoId: this.fb.control<number | null>(null, Validators.required),
    dataVisita: [hoje(), Validators.required],
  });

  constructor() {
    effect(() => {
      const id = this.propriedadeId();
      untracked(() => void this.carregar(id));
    });
    // Com um único projeto ativo, ele já vem selecionado.
    effect(() => {
      const ativos = this.projetos().filter((p) => p.ativo);
      if (ativos.length === 1) untracked(() => this.form.controls.projetoId.setValue(ativos[0].id));
    });
  }

  private async carregar(id: number): Promise<void> {
    try {
      const p = await firstValueFrom(this.service.listar(id, 0, 100));
      this.diagnosticos.set([...p.items].sort((a, b) => b.id - a.id));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected async criar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const { id } = await firstValueFrom(
        this.service.criar(this.propriedadeId(), {
          projetoId: v.projetoId!,
          dataVisita: v.dataVisita,
        }),
      );
      await this.router.navigate(['/diagnosticos', id]);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
