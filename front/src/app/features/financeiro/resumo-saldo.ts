import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatarMoeda } from '../../shared/formatos';
import { SaldoFinanceiro } from './financeiro.modelos';
import { NOMES_INCONSISTENCIA, semMovimentacao } from './financeiro.regras';

/**
 * Totais do UC08 com rótulos distintos (RN11) e o resultado da conferência. Quando a
 * consolidação está incompleta, os totais são marcados como indicativos (MSG11).
 */
@Component({
  selector: 'app-resumo-saldo',
  imports: [RouterLink],
  template: `
    @if (saldo(); as s) {
      @if (!s.consolidacaoCompleta) {
        <div class="aviso alerta" role="alert">
          <strong>Consolidação financeira incompleta.</strong> Os totais são indicativos; revise os
          registros identificados antes de utilizá-los.
        </div>
      } @else if (vazio()) {
        <div class="aviso info" role="status">
          Ainda não existem registros financeiros{{ global() ? '' : ' para este projeto' }}.
        </div>
      }

      <div class="indicadores">
        <div class="indicador">
          <span class="rotulo">Recursos registrados</span>
          <strong>{{ formatarMoeda(s.recursos) }}</strong>
          <span class="ajuda">Saldo inicial + aportes</span>
        </div>
        <div class="indicador">
          <span class="rotulo">Total pago</span>
          <strong>{{ formatarMoeda(s.totalPago) }}</strong>
          <span class="ajuda">Pagamentos simulados registrados</span>
        </div>
        <div class="indicador">
          <span class="rotulo">Saldo em caixa</span>
          <strong>{{ formatarMoeda(s.saldoCaixa) }}</strong>
          <span class="ajuda">Recursos − pagamentos</span>
        </div>
        <div class="indicador">
          <span class="rotulo">Comprometido pendente</span>
          <strong>{{ formatarMoeda(s.saldoComprometido) }}</strong>
          <span class="ajuda">Reservas ainda não pagas</span>
        </div>
        <div class="indicador destaque">
          <span class="rotulo">Saldo disponível</span>
          <strong>{{ formatarMoeda(s.saldoDisponivel) }}</strong>
          <span class="ajuda">Caixa − comprometido pendente</span>
        </div>
      </div>
      <p class="ajuda">
        Valores consultados diretamente no banco de dados, sem cache. Situação da conferência:
        <span
          class="selo"
          [class.ok]="s.consolidacaoCompleta"
          [class.alerta]="!s.consolidacaoCompleta"
        >
          {{ s.consolidacaoCompleta ? 'Completa' : 'Incompleta' }}
        </span>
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
  styles: `
    .indicadores {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: 0.75rem;
      margin: 0.5rem 0 0.75rem;
    }
    .indicador {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      padding: 0.75rem;
      border: 1px solid var(--borda);
      border-radius: var(--raio);
    }
    .indicador strong {
      font-size: 1.25rem;
    }
    .indicador.destaque {
      border-color: var(--primaria);
      background: var(--primaria-clara);
    }
    .rotulo {
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
  `,
})
export class ResumoSaldo {
  readonly saldo = input<SaldoFinanceiro | null>(null);
  /** Consulta sem filtro de projeto. */
  readonly global = input(false);

  protected readonly formatarMoeda = formatarMoeda;
  protected readonly nomes = NOMES_INCONSISTENCIA;
  protected readonly vazio = computed(() => {
    const s = this.saldo();
    return s ? semMovimentacao(s) : false;
  });
}
