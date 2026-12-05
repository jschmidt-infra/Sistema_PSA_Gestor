import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SaldoFinanceiro } from './financeiro.modelos';
import { NOMES_INCONSISTENCIA, semMovimentacao } from './financeiro.regras';
import { MoedaPipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Indicador } from '../../shared/ui/indicador';
import { Aviso } from '../../shared/ui/aviso';

/**
 * Totais do UC08 com rótulos distintos (RN11) e o resultado da conferência. Quando a
 * consolidação está incompleta, os totais são marcados como indicativos (MSG11).
 */
@Component({
  selector: 'app-resumo-saldo',
  imports: [RouterLink, MoedaPipe, Selo, Indicador, Aviso],
  template: `
    @if (saldo(); as s) {
      @if (!s.consolidacaoCompleta) {
        <app-aviso tipo="alerta" papel="alert">
          <strong>Consolidação financeira incompleta.</strong> Os totais são indicativos; revise os
          registros identificados antes de utilizá-los.
        </app-aviso>
      } @else if (vazio()) {
        <app-aviso tipo="info" papel="status">
          Ainda não existem registros financeiros{{ global() ? '' : ' para este projeto' }}.
        </app-aviso>
      }

      <div class="indicadores">
        <app-indicador rotulo="Recursos registrados" ajuda="Saldo inicial + aportes">{{
          s.recursos | moeda
        }}</app-indicador>
        <app-indicador rotulo="Total pago" ajuda="Pagamentos simulados registrados">{{
          s.totalPago | moeda
        }}</app-indicador>
        <app-indicador rotulo="Saldo em caixa" ajuda="Recursos − pagamentos">{{
          s.saldoCaixa | moeda
        }}</app-indicador>
        <app-indicador rotulo="Comprometido pendente" ajuda="Reservas ainda não pagas">{{
          s.saldoComprometido | moeda
        }}</app-indicador>
        <app-indicador
          rotulo="Saldo disponível"
          ajuda="Caixa − comprometido pendente"
          [destaque]="true"
          >{{ s.saldoDisponivel | moeda }}</app-indicador
        >
      </div>
      <p class="ajuda">
        Valores consultados diretamente no banco de dados, sem cache. Situação da conferência:
        <app-selo [tom]="s.consolidacaoCompleta ? 'ok' : 'alerta'">
          {{ s.consolidacaoCompleta ? 'Completa' : 'Incompleta' }}
        </app-selo>
      </p>

      @if (s.inconsistencias.length) {
        <h3>Ocorrências ({{ s.quantidadeInconsistencias }})</h3>
        <div class="tabela-envoltorio">
          <table class="tabela">
            <thead>
              <tr>
                <th>Ocorrência</th>
                <th>Descrição</th>
                <th>Registro</th>
              </tr>
            </thead>
            <tbody>
              @for (i of s.inconsistencias; track $index) {
                <tr>
                  <td data-rotulo="Ocorrência">{{ nomes[i.codigo] ?? i.codigo }}</td>
                  <td data-rotulo="Descrição">{{ i.mensagem }}</td>
                  <td data-rotulo="Registro">
                    {{ i.recurso }} nº {{ i.registroId ?? '—' }}
                    @if (i.contratoId) {
                      ·
                      <a [routerLink]="['/contratos', i.contratoId]">contrato {{ i.contratoId }}</a>
                    }
                    @if (i.projetoId && global()) {
                      · projeto {{ i.projetoId }}
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="ajuda">A conferência não corrige nem exclui lançamentos automaticamente.</p>
      }
    }
  `,
})
export class ResumoSaldo {
  readonly saldo = input<SaldoFinanceiro | null>(null);
  /** Consulta sem filtro de projeto. */
  readonly global = input(false);

  protected readonly nomes = NOMES_INCONSISTENCIA;
  protected readonly vazio = computed(() => {
    const s = this.saldo();
    return s ? semMovimentacao(s) : false;
  });
}
