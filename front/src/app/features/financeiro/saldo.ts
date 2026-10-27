import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarMoeda } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Saldo as SaldoApi } from './financeiro.modelos';
import { FinanceiroService } from './financeiro.service';

/**
 * UC08 — saldo e conferência. Quando a consolidação está incompleta, os totais são
 * apresentados como indicativos, junto dos registros a revisar.
 */
@Component({
  selector: 'app-saldo',
  imports: [FormsModule, RouterLink, MensagemErro],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Saldo e conferência</h1>
        <p>Recursos, reservas e pagamentos, com a conferência da consolidação financeira.</p>
      </div>
    </div>

    <form class="cartao" (ngSubmit)="carregar()">
      <div class="formulario">
        <div class="campo">
          <label for="sProjeto">Projeto</label>
          <select
            id="sProjeto"
            name="projetoId"
            [ngModel]="projetoId"
            (ngModelChange)="projetoId = $event; carregar()"
          >
            <option [ngValue]="null">Todos os projetos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
      </div>
      <div class="acoes">
        <button type="submit" class="botao secundario" [disabled]="carregando()">Atualizar</button>
      </div>
    </form>

    <app-mensagem-erro [falha]="falha()" />

    @if (saldo(); as s) {
      @if (s.consolidacaoCompleta) {
        <div class="aviso sucesso" role="status">
          Consolidação completa: nenhuma inconsistência identificada.
        </div>
      } @else {
        <div class="aviso alerta" role="alert">
          <strong>{{ s.mensagem ?? 'Consolidação financeira incompleta.' }}</strong>
          <div>
            {{ s.quantidadeInconsistencias }}
            {{ s.quantidadeInconsistencias === 1 ? 'ocorrência' : 'ocorrências' }} a revisar.
          </div>
        </div>
      }

      <div class="totais" [class.indicativos]="!s.consolidacaoCompleta">
        <div class="cartao total">
          <span>Recursos aportados</span>
          <strong>{{ formatarMoeda(s.recursos) }}</strong>
        </div>
        <div class="cartao total">
          <span>Total pago</span>
          <strong>{{ formatarMoeda(s.totalPago) }}</strong>
        </div>
        <div class="cartao total">
          <span>Saldo em caixa</span>
          <strong>{{ formatarMoeda(s.saldoCaixa) }}</strong>
        </div>
        <div class="cartao total">
          <span>Comprometido a pagar</span>
          <strong>{{ formatarMoeda(s.saldoComprometido) }}</strong>
        </div>
        <div class="cartao total">
          <span>Disponível para novos contratos</span>
          <strong>{{ formatarMoeda(s.saldoDisponivel) }}</strong>
        </div>
      </div>
      @if (!s.consolidacaoCompleta) {
        <p class="ajuda">Totais indicativos: revise as ocorrências antes de utilizá-los.</p>
      }

      @if (s.inconsistencias.length) {
        <div class="cartao">
          <h2>Ocorrências identificadas</h2>
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Ocorrência</th>
                  <th>Registro</th>
                  <th>Vínculos</th>
                </tr>
              </thead>
              <tbody>
                @for (i of s.inconsistencias; track $index) {
                  <tr>
                    <td data-rotulo="Ocorrência">
                      {{ i.mensagem }}
                      <div class="ajuda">
                        <code>{{ i.codigo }}</code>
                      </div>
                    </td>
                    <td data-rotulo="Registro">{{ i.recurso }} {{ i.registroId ?? '' }}</td>
                    <td data-rotulo="Vínculos">
                      @if (i.contratoId) {
                        <a [routerLink]="['/contratos', i.contratoId]"
                          >Contrato {{ i.contratoId }}</a
                        >
                      }
                      @if (i.projetoId) {
                        <span> · Projeto {{ i.projetoId }}</span>
                      }
                      @if (i.compromissoId) {
                        <span> · Compromisso {{ i.compromissoId }}</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    } @else if (carregando()) {
      <p class="vazio">Carregando…</p>
    }
  `,
  styles: `
    .totais {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .cartao.total + .cartao.total {
      margin-top: 0;
    }
    .total {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      span {
        font-size: 0.85rem;
        color: var(--texto-suave);
      }
      strong {
        font-size: 1.3rem;
        font-variant-numeric: tabular-nums;
      }
    }
    .indicativos .total strong {
      color: var(--aviso);
    }
  `,
})
export class Saldo {
  private readonly service = inject(FinanceiroService);

  protected readonly formatarMoeda = formatarMoeda;
  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected projetoId: number | null = null;
  protected readonly saldo = signal<SaldoApi | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly carregando = signal(false);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.falha.set(null);
    try {
      this.saldo.set(await firstValueFrom(this.service.saldo(this.projetoId)));
    } catch (erro) {
      // 503 não é substituído por zeros: a tela mostra a falha, sem totais.
      this.saldo.set(null);
      this.falha.set(interpretarErro(erro));
    } finally {
      this.carregando.set(false);
    }
  }
}
