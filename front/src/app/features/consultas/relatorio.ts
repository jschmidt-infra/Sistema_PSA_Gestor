import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarData, formatarMoeda } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { ConsultasService, FiltroConsulta, Relatorio as RelatorioApi } from './consultas.service';
import { FiltroConsultaForm } from './filtro-consulta';

/** RF15 — relatório de aplicação dos recursos: pagamentos filtrados e total pago. */
@Component({
  selector: 'app-relatorio',
  imports: [RouterLink, MensagemErro, Paginacao, FiltroConsultaForm],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Relatório de aplicação de recursos</h1>
        <p>Pagamentos realizados, por projeto, sub-bacia e período (datas inclusivas).</p>
      </div>
    </div>

    <app-filtro-consulta [(valor)]="filtro" (consultar)="carregar(0)" />
    <app-mensagem-erro [falha]="falha()" />

    @if (relatorio(); as r) {
      <div class="cartao resumo">
        <div>
          <span>Total pago no período</span>
          <strong>{{ formatarMoeda(r.totalPago) }}</strong>
        </div>
        <div>
          <span>Pagamentos</span>
          <strong>{{ r.totalItems }}</strong>
        </div>
      </div>

      <div class="cartao">
        @if (r.items.length === 0) {
          <p class="vazio">Nenhum pagamento no filtro informado.</p>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Contrato</th>
                  <th>Produtor</th>
                  <th>Referência</th>
                  <th class="numero">Valor</th>
                </tr>
              </thead>
              <tbody>
                @for (p of r.items; track p.id) {
                  <tr>
                    <td data-rotulo="Data">{{ formatarData(p.dataPagamento) }}</td>
                    <td data-rotulo="Contrato">
                      <a [routerLink]="['/contratos', p.contratoId]"
                        >Nº interno {{ p.contratoId }}</a
                      >
                    </td>
                    <td data-rotulo="Produtor">
                      <a [routerLink]="['/produtores', p.produtorId]">Código {{ p.produtorId }}</a>
                    </td>
                    <td data-rotulo="Referência">{{ p.referencia }}</td>
                    <td data-rotulo="Valor" class="numero">{{ formatarMoeda(p.valor) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginacao
            [pagina]="r.page"
            [tamanho]="tamanho"
            [total]="r.totalItems"
            (mudar)="carregar($event)"
          />
        }
      </div>
    } @else if (!falha()) {
      <p class="vazio">Carregando…</p>
    }
  `,
  styles: `
    .resumo {
      display: flex;
      flex-wrap: wrap;
      gap: 2rem;
      div {
        display: flex;
        flex-direction: column;
      }
      span {
        font-size: 0.85rem;
        color: var(--texto-suave);
      }
      strong {
        font-size: 1.3rem;
        font-variant-numeric: tabular-nums;
      }
    }
  `,
})
export class Relatorio {
  private readonly service = inject(ConsultasService);

  protected readonly formatarData = formatarData;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly tamanho = 20;
  protected filtro: FiltroConsulta = {
    projetoId: null,
    subBaciaId: null,
    dataInicio: null,
    dataFim: null,
  };
  protected readonly relatorio = signal<RelatorioApi | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  constructor() {
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    this.falha.set(null);
    try {
      this.relatorio.set(
        await firstValueFrom(this.service.relatorio(this.filtro, page, this.tamanho)),
      );
    } catch (erro) {
      this.relatorio.set(null);
      this.falha.set(interpretarErro(erro));
    }
  }
}
