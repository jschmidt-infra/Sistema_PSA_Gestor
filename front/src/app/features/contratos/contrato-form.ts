import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarArea, formatarMoeda, hoje } from '../../shared/formatos';
import { idOpcional } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { ArquivosService, Croqui } from '../arquivos/arquivos.service';
import { Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Calculo } from '../diagnostico/diagnostico.modelos';
import { DiagnosticoService } from '../diagnostico/diagnostico.service';
import { ContratosService } from './contratos.service';

/** Último dia da vigência anual: um ano após o início, menos um dia. */
export function fimPadrao(inicio: string): string {
  const [a, m, d] = inicio.split('-').map(Number);
  const fim = new Date(Date.UTC(a + 1, m - 1, d - 1));
  return fim.toISOString().slice(0, 10);
}

/** RF09 — rascunho do contrato a partir de um cálculo e do croqui da mesma área. */
@Component({
  selector: 'app-contrato-form',
  imports: [ReactiveFormsModule, RouterLink, MensagemErro],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <div class="migalhas"><a routerLink="/contratos">Contratos</a> ›</div>
        <h1>{{ id() ? 'Editar rascunho' : 'Novo contrato' }}</h1>
        <p>O contrato nasce como rascunho e só reserva recursos ao ser aprovado.</p>
      </div>
    </div>

    <app-mensagem-erro [falha]="falha()" />

    <form [formGroup]="form" (ngSubmit)="salvar()" novalidate>
      <div class="cartao">
        <h2>Cálculo do incentivo</h2>
        <div class="formulario">
          <div class="campo">
            <label for="calculoId" class="obrigatorio">Número do cálculo</label>
            <input
              id="calculoId"
              type="number"
              min="1"
              formControlName="calculoId"
              (change)="carregarCalculo()"
            />
            <span class="ajuda">Informado na tela do cálculo, a partir do diagnóstico.</span>
          </div>
        </div>
        @if (calculo(); as c) {
          <dl class="detalhes" style="margin-top: 1rem">
            <div>
              <dt>Propriedade</dt>
              <dd>
                @if (propriedade(); as p) {
                  <a [routerLink]="['/propriedades', p.id]">{{ p.nome }}</a>
                }
              </dd>
            </div>
            <div>
              <dt>Área contratada</dt>
              <dd>{{ formatarArea(c.areaContratada) }}</dd>
            </div>
            <div>
              <dt>Valor anual</dt>
              <dd>{{ formatarMoeda(c.valorAnual) }}</dd>
            </div>
          </dl>
        }
      </div>

      <div class="cartao">
        <h2>Dados do contrato</h2>
        <div class="formulario">
          <div class="campo">
            <label for="projetoId" class="obrigatorio">Projeto</label>
            <select id="projetoId" formControlName="projetoId">
              <option [ngValue]="null" disabled>Selecione…</option>
              @for (p of projetos(); track p.id) {
                <option [ngValue]="p.id">{{ p.nome }}</option>
              }
            </select>
          </div>
          <div class="campo">
            <label for="croquiId">Croqui</label>
            <select id="croquiId" formControlName="croquiId">
              <option [ngValue]="null">Sem croqui</option>
              @for (c of croquis(); track c.id) {
                <option [ngValue]="c.id">
                  Nº {{ c.id }} — {{ c.nomeOriginal }} ({{ formatarArea(c.areaPsa) }})
                </option>
              }
            </select>
            @if (areaDivergente()) {
              <span class="erro-campo">
                A área do croqui difere da área contratada; a API recusará o vínculo.
              </span>
            }
          </div>
          <div class="campo">
            <label for="inicio" class="obrigatorio">Início da vigência</label>
            <input id="inicio" type="date" formControlName="inicio" (change)="sugerirFim()" />
          </div>
          <div class="campo">
            <label for="fim" class="obrigatorio">Fim da vigência</label>
            <input id="fim" type="date" formControlName="fim" [min]="form.controls.inicio.value" />
          </div>
        </div>
      </div>

      <div class="acoes">
        <button type="submit" class="botao" [disabled]="salvando()">Salvar rascunho</button>
        <a [routerLink]="id() ? ['/contratos', id()] : ['/contratos']" class="botao secundario"
          >Cancelar</a
        >
      </div>
    </form>
  `,
})
export class ContratoForm {
  readonly id = input(undefined, { transform: idOpcional });
  readonly calculoId = input(undefined, { transform: idOpcional });

  private readonly service = inject(ContratosService);
  private readonly diagnosticos = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly arquivos = inject(ArquivosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarArea = formatarArea;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly projetos = toSignal(this.cadastros.projetos().pipe(catchError(() => of([]))), {
    initialValue: [],
  });

  protected readonly calculo = signal<Calculo | null>(null);
  protected readonly propriedade = signal<Propriedade | null>(null);
  protected readonly croquis = signal<Croqui[]>([]);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly salvando = signal(false);
  private readonly croquiEscolhido = signal<number | null>(null);

  protected readonly form = this.fb.group({
    calculoId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    projetoId: this.fb.control<number | null>(null, Validators.required),
    croquiId: this.fb.control<number | null>(null),
    inicio: [hoje(), Validators.required],
    fim: [fimPadrao(hoje()), Validators.required],
  });

  protected readonly areaDivergente = computed(() => {
    const c = this.calculo();
    const croqui = this.croquis().find((x) => x.id === this.croquiEscolhido());
    return !!c && !!croqui && Number(c.areaContratada) !== Number(croqui.areaPsa);
  });

  constructor() {
    this.form.controls.croquiId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((v) => this.croquiEscolhido.set(v));
    effect(() => {
      const id = this.id();
      const calculoId = this.calculoId();
      untracked(() => void this.iniciar(id, calculoId));
    });
  }

  private async iniciar(id?: number, calculoId?: number): Promise<void> {
    if (id) {
      try {
        const c = await firstValueFrom(this.service.consultar(id));
        this.form.setValue({
          calculoId: c.calculoId,
          projetoId: c.projetoId,
          croquiId: c.croquiId,
          inicio: c.inicio,
          fim: c.fim,
        });
      } catch (erro) {
        this.falha.set(interpretarErro(erro));
        return;
      }
    } else if (calculoId) {
      this.form.controls.calculoId.setValue(calculoId);
    }
    if (this.form.controls.calculoId.value) await this.carregarCalculo(!!id);
  }

  /** Busca o cálculo, a propriedade e os croquis dela para orientar o preenchimento. */
  protected async carregarCalculo(manterEscolhas = false): Promise<void> {
    const calculoId = this.form.controls.calculoId.value;
    this.calculo.set(null);
    this.propriedade.set(null);
    this.croquis.set([]);
    if (!calculoId) return;
    this.falha.set(null);
    try {
      const calculo = await firstValueFrom(this.diagnosticos.consultarCalculo(calculoId));
      const diagnostico = await firstValueFrom(this.diagnosticos.consultar(calculo.diagnosticoId));
      const [propriedade, croquis] = await Promise.all([
        firstValueFrom(this.cadastros.consultarPropriedade(diagnostico.propriedadeId)),
        firstValueFrom(this.arquivos.listarCroquis(diagnostico.propriedadeId, 0, 100)),
      ]);
      this.calculo.set(calculo);
      this.propriedade.set(propriedade);
      this.croquis.set([...croquis.items].sort((a, b) => b.id - a.id));
      if (!manterEscolhas) {
        this.form.controls.projetoId.setValue(diagnostico.projetoId);
        // Sugere o croqui mais recente com a mesma área do cálculo.
        const mesmaArea = this.croquis().find(
          (c) => Number(c.areaPsa) === Number(calculo.areaContratada),
        );
        this.form.controls.croquiId.setValue(mesmaArea?.id ?? null);
      }
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected sugerirFim(): void {
    const inicio = this.form.controls.inicio.value;
    if (inicio) this.form.controls.fim.setValue(fimPadrao(inicio));
  }

  protected async salvar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const entrada = {
      calculoId: v.calculoId!,
      projetoId: v.projetoId!,
      croquiId: v.croquiId,
      inicio: v.inicio,
      fim: v.fim,
    };
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const id = this.id();
      const salvo = id
        ? await firstValueFrom(this.service.editar(id, entrada))
        : await firstValueFrom(this.service.criar(entrada));
      await this.router.navigate(['/contratos', salvo.id], {
        state: { mensagem: id ? 'Rascunho atualizado.' : `Contrato ${salvo.numero} criado.` },
      });
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
