import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Data } from '../../core/api/modelos';
import { formatarArea, formatarInstante, formatarMoeda } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import {
  ConsultasService,
  FiltroConsulta,
  Indicadores as IndicadoresApi,
} from './consultas.service';
import { FiltroConsultaForm } from './filtro-consulta';

/** RF16 — indicadores do programa: participação e área na data de referência, valores no período. */
@Component({
  selector: 'app-indicadores',
  imports: [FormsModule, MensagemErro, FiltroConsultaForm],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Indicadores</h1>
        <p>
          Produtores e área com contrato aprovado vigente na data de referência; valores pagos no
          período informado.
        </p>
      </div>
    </div>

    <app-filtro-consulta [(valor)]="filtro" (consultar)="carregar()">
      <div class="campo">
        <label for="cReferencia">Data de referência</label>
        <input id="cReferencia" type="date" [(ngModel)]="dataReferencia" />
        <span class="ajuda">Vazio: hoje.</span>
      </div>
    </app-filtro-consulta>
    <app-mensagem-erro [falha]="falha()" />

    @if (indicadores(); as i) {
      <div class="indicadores">
        <div class="cartao indicador">
          <span>Produtores participantes</span>
          <strong>{{ i.produtoresParticipantes }}</strong>
        </div>
        <div class="cartao indicador">
          <span>Área protegida</span>
          <strong>{{ formatarArea(i.areaProtegida) }}</strong>
        </div>
        <div class="cartao indicador">
          <span>Total pago</span>
          <strong>{{ formatarMoeda(i.totalPago) }}</strong>
        </div>
        <div class="cartao indicador">
          <span>Média por pagamento</span>
          <strong>{{ formatarMoeda(i.mediaPorPagamento) }}</strong>
        </div>
      </div>
      <p class="ajuda">
        Participação e área apuradas em {{ formatarInstante(i.apuradoEm) }} (podem vir do cache);
        valores financeiros em {{ formatarInstante(i.financeiroApuradoEm) }}.
      </p>
    } @else if (!falha()) {
      <p class="vazio">Carregando…</p>
    }
  `,
  styles: `
    .indicadores {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
      gap: 1rem;
      margin-bottom: 0.5rem;
    }
    .cartao.indicador + .cartao.indicador {
      margin-top: 0;
    }
    .indicador {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      span {
        font-size: 0.85rem;
        color: var(--texto-suave);
      }
      strong {
        font-size: 1.5rem;
        font-variant-numeric: tabular-nums;
      }
    }
  `,
})
export class Indicadores {
  private readonly service = inject(ConsultasService);

  protected readonly formatarArea = formatarArea;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarInstante = formatarInstante;
  protected filtro: FiltroConsulta = {
    projetoId: null,
    subBaciaId: null,
    dataInicio: null,
    dataFim: null,
  };
  protected dataReferencia: Data | null = null;
  protected readonly indicadores = signal<IndicadoresApi | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.falha.set(null);
    try {
      this.indicadores.set(
        await firstValueFrom(
          this.service.indicadores({ ...this.filtro, dataReferencia: this.dataReferencia }),
        ),
      );
    } catch (erro) {
      this.indicadores.set(null);
      this.falha.set(interpretarErro(erro));
    }
  }
}
