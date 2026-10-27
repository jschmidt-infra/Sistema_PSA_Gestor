import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import {
  formatarData,
  formatarMoeda,
  hoje,
  normalizarDecimal,
  VALOR_MONETARIO,
} from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Aporte, NOMES_TIPO_APORTE, TipoAporte } from './financeiro.modelos';
import { FinanceiroService } from './financeiro.service';

/** RF12 — recursos do projeto: um saldo inicial e aportes posteriores. */
@Component({
  selector: 'app-aportes',
  imports: [ReactiveFormsModule, MensagemErro, Paginacao],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Aportes</h1>
        <p>Recursos registrados por projeto. Os lançamentos não são editados nem excluídos.</p>
      </div>
    </div>

    @if (mensagem()) {
      <div class="aviso sucesso" role="status">{{ mensagem() }}</div>
    }
    <app-mensagem-erro [falha]="falha()" />

    <div class="cartao">
      <div class="formulario">
        <div class="campo">
          <label for="aProjeto">Projeto</label>
          <select id="aProjeto" (change)="selecionar($any($event.target).value)">
            <option value="">Selecione…</option>
            @for (p of projetos(); track p.id) {
              <option [value]="p.id" [selected]="p.id === projetoId()">{{ p.nome }}</option>
            }
          </select>
        </div>
      </div>
    </div>

    @if (projetoId()) {
      <div class="cartao">
        <div class="cartao-cabecalho">
          <h2>Lançamentos</h2>
          @if (!registrando()) {
            <button type="button" class="botao secundario pequeno" (click)="abrir()">
              Registrar {{ temSaldoInicial() ? 'aporte' : 'saldo inicial' }}
            </button>
          }
        </div>

        @if (registrando()) {
          <form [formGroup]="form" (ngSubmit)="registrar()" class="painel-form" novalidate>
            <h3>Novo lançamento</h3>
            <div class="formulario">
              <div class="campo">
                <label for="tipo" class="obrigatorio">Tipo</label>
                <select id="tipo" formControlName="tipo">
                  <option value="SALDO_INICIAL" [disabled]="temSaldoInicial()">
                    Saldo inicial
                  </option>
                  <option value="APORTE">Aporte</option>
                </select>
              </div>
              <div class="campo">
                <label for="dataAporte" class="obrigatorio">Data</label>
                <input id="dataAporte" type="date" formControlName="dataAporte" [max]="hoje" />
              </div>
              <div class="campo">
                <label for="valorAporte" class="obrigatorio">Valor (R$)</label>
                <input id="valorAporte" inputmode="decimal" formControlName="valor" />
                @if (form.controls.valor.invalid && form.controls.valor.touched) {
                  <span class="erro-campo">Informe um valor positivo com até 2 casas.</span>
                }
              </div>
              <div class="campo largo">
                <label for="descricao" class="obrigatorio">Descrição / origem</label>
                <input id="descricao" formControlName="descricao" maxlength="255" />
              </div>
            </div>
            <div class="acoes">
              <button type="submit" class="botao" [disabled]="salvando()">Registrar</button>
              <button type="button" class="botao secundario" (click)="registrando.set(false)">
                Cancelar
              </button>
            </div>
          </form>
        }

        @if (pagina(); as p) {
          @if (p.items.length === 0) {
            <p class="vazio">Nenhum recurso registrado neste projeto.</p>
          } @else {
            <div class="tabela-envoltorio">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Tipo</th>
                    <th>Descrição</th>
                    <th class="numero">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of p.items; track a.id) {
                    <tr>
                      <td data-rotulo="Data">{{ formatarData(a.dataAporte) }}</td>
                      <td data-rotulo="Tipo">{{ nomesTipo[a.tipo] }}</td>
                      <td data-rotulo="Descrição">{{ a.descricao }}</td>
                      <td data-rotulo="Valor" class="numero">{{ formatarMoeda(a.valor) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-paginacao
              [pagina]="p.page"
              [tamanho]="tamanho"
              [total]="p.totalItems"
              (mudar)="carregar($event)"
            />
          }
        }
      </div>
    }
  `,
})
export class Aportes {
  private readonly service = inject(FinanceiroService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarData = formatarData;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly nomesTipo = NOMES_TIPO_APORTE;
  protected readonly hoje = hoje();
  protected readonly tamanho = 20;

  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly projetoId = signal<number | null>(null);
  protected readonly pagina = signal<Pagina<Aporte> | null>(null);
  /** Calculado sobre a primeira página; a API recusa um segundo saldo inicial com 409. */
  protected readonly temSaldoInicial = computed(
    () => this.pagina()?.items.some((a) => a.tipo === 'SALDO_INICIAL') ?? false,
  );
  protected readonly registrando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);

  protected readonly form = this.fb.group({
    tipo: this.fb.control<TipoAporte>('SALDO_INICIAL', Validators.required),
    dataAporte: [hoje(), Validators.required],
    valor: ['', [Validators.required, Validators.pattern(VALOR_MONETARIO)]],
    descricao: ['', [Validators.required, Validators.maxLength(255)]],
  });

  constructor() {
    // Com um único projeto, ele já vem selecionado.
    effect(() => {
      const lista = this.projetos();
      if (lista.length === 1 && !this.projetoId())
        untracked(() => this.selecionar(String(lista[0].id)));
    });
  }

  protected selecionar(valor: string): void {
    this.projetoId.set(Number(valor) || null);
    this.registrando.set(false);
    this.mensagem.set(null);
    this.pagina.set(null);
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    const id = this.projetoId();
    if (!id) return;
    this.falha.set(null);
    try {
      this.pagina.set(await firstValueFrom(this.service.listarAportes(id, page, this.tamanho)));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected abrir(): void {
    this.form.reset({
      tipo: this.temSaldoInicial() ? 'APORTE' : 'SALDO_INICIAL',
      dataAporte: hoje(),
      valor: '',
      descricao: '',
    });
    this.mensagem.set(null);
    this.registrando.set(true);
  }

  protected async registrar(): Promise<void> {
    const id = this.projetoId();
    if (!id) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const aporte = await firstValueFrom(
        this.service.registrarAporte(id, {
          tipo: v.tipo,
          dataAporte: v.dataAporte,
          valor: normalizarDecimal(v.valor) ?? '',
          descricao: v.descricao.trim(),
        }),
      );
      this.registrando.set(false);
      this.mensagem.set(
        `${this.nomesTipo[aporte.tipo]} de ${formatarMoeda(aporte.valor)} registrado.`,
      );
      await this.carregar(0);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
