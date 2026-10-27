import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import {
  formatarArea,
  formatarInstante,
  formatarMoeda,
  formatarPercentual,
  formatarPontuacao,
} from '../../shared/formatos';
import { idObrigatorio } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Calculo, Diagnostico } from './diagnostico.modelos';
import { DiagnosticoService } from './diagnostico.service';

/** RF07 — resultado do cálculo, com os valores copiados da versão usada. */
@Component({
  selector: 'app-calculo-detalhe',
  imports: [RouterLink, MensagemErro],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <div class="migalhas">
          @if (diagnostico(); as d) {
            <a [routerLink]="['/propriedades', d.propriedadeId]">Propriedade</a> ›
            <a [routerLink]="['/diagnosticos', d.id]">Diagnóstico</a> ›
          }
        </div>
        <h1>Cálculo do PSA nº {{ id() }}</h1>
        <p>Guarde este número: ele identifica o cálculo na formalização do contrato.</p>
      </div>
      @if (calculo() && ehGestor) {
        <a class="botao" routerLink="/contratos/novo" [queryParams]="{ calculoId: id() }"
          >Criar contrato</a
        >
      }
    </div>

    <app-mensagem-erro [falha]="falha()" />

    @if (calculo(); as c) {
      <div class="cartao">
        <dl class="detalhes">
          <div>
            <dt>Valor anual do incentivo</dt>
            <dd class="destaque">{{ formatarMoeda(c.valorAnual) }}</dd>
          </div>
          <div>
            <dt>Área contratada</dt>
            <dd>{{ formatarArea(c.areaContratada) }}</dd>
          </div>
          <div>
            <dt>Valor por hectare</dt>
            <dd>{{ formatarMoeda(c.valorHectare) }}</dd>
          </div>
          <div>
            <dt>Percentual</dt>
            <dd>{{ formatarPercentual(c.percentual) }}</dd>
          </div>
          <div>
            <dt>Pontuação</dt>
            <dd>{{ formatarPontuacao(c.pontuacao) }}</dd>
          </div>
          <div>
            <dt>Revisão do diagnóstico</dt>
            <dd>{{ c.revisaoDiagnostico }}</dd>
          </div>
          <div>
            <dt>Calculado em</dt>
            <dd>{{ formatarInstante(c.criadoEm) }}</dd>
          </div>
        </dl>
        @if (desatualizado()) {
          <div class="aviso alerta" style="margin-top: 1rem">
            O diagnóstico foi revisado depois deste cálculo. Calcule novamente antes de criar o
            contrato.
          </div>
        }
      </div>
    } @else if (!falha()) {
      <p class="vazio">Carregando…</p>
    }
  `,
  styles: `
    .destaque {
      font-size: 1.4rem;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class CalculoDetalhe {
  readonly id = input.required({ transform: idObrigatorio });

  private readonly service = inject(DiagnosticoService);

  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarArea = formatarArea;
  protected readonly formatarPercentual = formatarPercentual;
  protected readonly formatarPontuacao = formatarPontuacao;
  protected readonly formatarInstante = formatarInstante;
  protected readonly ehGestor = inject(AuthService).temPerfil('GESTOR');

  protected readonly calculo = signal<Calculo | null>(null);
  protected readonly diagnostico = signal<Diagnostico | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly desatualizado = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
  }

  private async carregar(id: number): Promise<void> {
    this.falha.set(null);
    try {
      const c = await firstValueFrom(this.service.consultarCalculo(id));
      this.calculo.set(c);
      const d = await firstValueFrom(this.service.consultar(c.diagnosticoId));
      this.diagnostico.set(d);
      this.desatualizado.set(d.revisao !== c.revisaoDiagnostico || d.status !== 'CONCLUIDO');
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }
}
