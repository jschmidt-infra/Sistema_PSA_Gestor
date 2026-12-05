import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarData, hoje } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Diagnostico, NOMES_STATUS } from './diagnostico.modelos';
import { DiagnosticoService } from './diagnostico.service';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';

/** Diagnósticos da propriedade (UC03): histórico e início de nova avaliação pelo técnico. */
@Component({
  selector: 'app-diagnosticos-propriedade',
  imports: [ReactiveFormsModule, RouterLink, MensagemErro],
  template: `
    <div class="cartao">
      <div class="cartao-cabecalho">
        <h2>Diagnóstico ambiental</h2>
        @if (podeIniciar() && !iniciando()) {
          <button type="button" class="botao secundario pequeno" (click)="abrirInicio()">
            Iniciar diagnóstico
          </button>
        }
      </div>
      <app-mensagem-erro [falha]="falhaApoio.falha()" />
      <app-mensagem-erro [falha]="falha()" />

      @if (iniciando()) {
        <form [formGroup]="form" (ngSubmit)="iniciar()" class="painel-form" novalidate>
          <h3>Novo diagnóstico</h3>
          <p class="ajuda">
            O diagnóstico usa o questionário vigente do projeto neste momento. Versões posteriores
            dos parâmetros não alteram esta avaliação.
          </p>
          <div class="formulario">
            <div class="campo">
              <label for="diagProjeto" class="obrigatorio">Projeto</label>
              <select id="diagProjeto" formControlName="projetoId">
                <option [ngValue]="null" disabled>Selecione…</option>
                @for (p of projetos(); track p.id) {
                  <option [ngValue]="p.id">{{ p.nome }}</option>
                }
              </select>
              @if (form.controls.projetoId.touched && form.controls.projetoId.invalid) {
                <span class="erro-campo">Selecione o projeto.</span>
              }
            </div>
            <div class="campo">
              <label for="diagData" class="obrigatorio">Data da visita</label>
              <input id="diagData" type="date" formControlName="dataVisita" [max]="hoje" />
              @if (form.controls.dataVisita.touched && dataInvalida()) {
                <span class="erro-campo">Informe uma data que não seja futura.</span>
              }
            </div>
          </div>
          <div class="acoes">
            <button type="submit" class="botao" [disabled]="salvando()">
              {{ salvando() ? 'Iniciando…' : 'Iniciar' }}
            </button>
            <button type="button" class="botao secundario" (click)="iniciando.set(false)">
              Cancelar
            </button>
          </div>
        </form>
      }

      @if (diagnosticos() === null) {
        <p class="vazio" role="status">Carregando…</p>
      } @else if (diagnosticos()!.length === 0) {
        <p class="vazio">Nenhum diagnóstico registrado para esta propriedade.</p>
      } @else {
        <div class="tabela-envoltorio">
          <table class="tabela">
            <thead>
              <tr>
                <th>Data da visita</th>
                <th>Projeto</th>
                <th>Situação</th>
                <th class="numero">Revisão</th>
                <th class="numero">Pontuação</th>
                <th><span class="visualmente-oculto">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              @for (d of diagnosticos(); track d.id) {
                <tr>
                  <td data-rotulo="Data da visita">{{ formatarData(d.dataVisita) }}</td>
                  <td data-rotulo="Projeto">{{ nomeProjeto(d.projetoId) }}</td>
                  <td data-rotulo="Situação">
                    <span
                      class="selo"
                      [class.ok]="d.status === 'CONCLUIDO'"
                      [class.info]="d.status === 'RASCUNHO'"
                      [class.alerta]="d.status === 'EM_CORRECAO'"
                    >
                      {{ nomesStatus[d.status] }}
                    </span>
                  </td>
                  <td data-rotulo="Revisão" class="numero">{{ d.revisao }}</td>
                  <td data-rotulo="Pontuação" class="numero">{{ d.pontuacao ?? '—' }}</td>
                  <td>
                    <a [routerLink]="['/diagnosticos', d.id]" class="botao secundario pequeno">
                      {{ podeIniciar() && d.status !== 'CONCLUIDO' ? 'Continuar' : 'Abrir' }}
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
export class DiagnosticosPropriedade {
  readonly propriedadeId = input.required<number>();
  /** Somente o técnico inicia e responde diagnósticos. */
  readonly podeIniciar = input(false);

  private readonly service = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarData = formatarData;
  protected readonly nomesStatus = NOMES_STATUS;
  protected readonly hoje = hoje();

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  protected readonly diagnosticos = signal<Diagnostico[] | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly iniciando = signal(false);
  protected readonly salvando = signal(false);

  protected readonly form = this.fb.group({
    projetoId: this.fb.control<number | null>(null, Validators.required),
    dataVisita: ['', Validators.required],
  });
  private readonly dataVisita = toSignal(this.form.controls.dataVisita.valueChanges, {
    initialValue: '',
  });
  protected readonly dataInvalida = computed(() => {
    const d = this.dataVisita();
    return !d || d > this.hoje;
  });

  constructor() {
    effect(() => {
      const id = this.propriedadeId();
      untracked(() => void this.carregar(id));
    });
  }

  protected nomeProjeto(id: number): string {
    return this.projetos().find((p) => p.id === id)?.nome ?? `Projeto ${id}`;
  }

  private async carregar(id: number): Promise<void> {
    try {
      const itens = await firstValueFrom(
        carregarTodas((page, size) => this.service.listar(id, page, size)),
      );
      // Mais recentes primeiro.
      this.diagnosticos.set(itens.sort((a, b) => b.id - a.id));
    } catch (erro) {
      this.diagnosticos.set([]);
      this.falha.set(interpretarErro(erro));
    }
  }

  protected abrirInicio(): void {
    // Sem data presumida: o técnico informa a data da visita (TL06).
    const unico = this.projetos().length === 1 ? this.projetos()[0].id : null;
    this.form.reset({ projetoId: unico, dataVisita: '' });
    this.falha.set(null);
    this.iniciando.set(true);
  }

  protected async iniciar(): Promise<void> {
    if (this.form.invalid || this.dataInvalida()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const criado = await firstValueFrom(
        this.service.criar(this.propriedadeId(), {
          projetoId: v.projetoId!,
          dataVisita: v.dataVisita,
        }),
      );
      await this.router.navigate(['/diagnosticos', criado.id]);
    } catch (erro) {
      const f = interpretarErro(erro);
      // Sem parâmetros no projeto a API responde 404 (UC03/E2).
      this.falha.set(
        f.status === 404
          ? {
              ...f,
              mensagem:
                'O projeto ainda não tem parâmetros configurados. Solicite a configuração ao administrador.',
            }
          : f,
      );
    } finally {
      this.salvando.set(false);
    }
  }
}
