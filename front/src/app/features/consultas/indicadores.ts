import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import {
  formatarArea,
  formatarData,
  formatarInstante,
  formatarMoeda,
  hoje,
} from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { FiltrosConsulta, Indicadores as DadosIndicadores } from './consultas.modelos';
import { ConsultasService } from './consultas.service';
import { FiltrosConsultaForm } from './filtros-consulta';
import { UltimaCarga } from '../../shared/ultima-carga';

/**
 * TL11 / US05 — indicadores consolidados. Produtores e área podem vir do cache com até
 * 60 s de defasagem; valores financeiros são sempre lidos do banco (DT05).
 */
@Component({
  selector: 'app-indicadores',
  imports: [FormsModule, MensagemErro, FiltrosConsultaForm],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <div class="migalhas">Consultas ›</div>
        <h1>Indicadores do programa</h1>
      </div>
    </div>

    <div class="cartao">
      <div class="formulario">
        <div class="campo">
          <label for="indReferencia" class="obrigatorio"
            >Data de referência dos contratos vigentes</label
          >
          <input
            id="indReferencia"
            type="date"
            [(ngModel)]="dataReferencia"
            (change)="carregar()"
          />
          <span class="ajuda"
            >Produtores e área consideram contratos aprovados vigentes nesta data.</span
          >
        </div>
      </div>
    </div>

    <app-filtros-consulta rotuloPeriodo="Pagamentos" (aplicar)="aplicar($event)" />

    <app-mensagem-erro [falha]="falha()" />
    @if (dados(); as d) {
      <div class="cartao" [attr.aria-busy]="carregando()">
        <h2>Participação e área</h2>
        <div class="indicadores">
          <div class="indicador">
            <span class="rotulo">Produtores participantes</span>
            <strong>{{ d.produtoresParticipantes }}</strong>
          </div>
          <div class="indicador">
            <span class="rotulo">Área protegida contratada</span>
            <strong>{{ formatarArea(d.areaProtegida) }}</strong>
          </div>
        </div>
        <p class="ajuda">
          Em {{ formatarData(referenciaUsada()) }}. Apurado em {{ formatarInstante(d.apuradoEm) }};
          pode refletir dados de até 60 segundos atrás. A área é a soma das áreas contratadas, não
          uma união geográfica.
        </p>
      </div>

      <div class="cartao">
        <h2>Pagamentos</h2>
        <div class="indicadores">
          <div class="indicador">
            <span class="rotulo">Total pago</span>
            <strong>{{ formatarMoeda(d.totalPago) }}</strong>
          </div>
          <div class="indicador">
            <span class="rotulo">Valor médio por pagamento</span>
            <strong>{{
              d.mediaPorPagamento === null ? 'Não disponível' : formatarMoeda(d.mediaPorPagamento)
            }}</strong>
          </div>
        </div>
        <p class="ajuda">
          Consultado no banco em {{ formatarInstante(d.financeiroApuradoEm) }}.
          @if (d.mediaPorPagamento === null) {
            Não há pagamentos no recorte, por isso a média não é calculada.
          }
        </p>
      </div>
    } @else if (carregando()) {
      <p class="vazio" role="status">Carregando…</p>
    }
  `,
  styles: `
    .indicadores {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 0.75rem;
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
      font-size: 1.5rem;
    }
    .rotulo {
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
  `,
})
export class Indicadores {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(ConsultasService);

  protected readonly formatarArea = formatarArea;
  protected readonly formatarData = formatarData;
  protected readonly formatarInstante = formatarInstante;
  protected readonly formatarMoeda = formatarMoeda;

  /** Data de referência explícita no painel (TL11); padrão: hoje. */
  protected dataReferencia = hoje();
  protected readonly referenciaUsada = signal(this.dataReferencia);
  private filtros: FiltrosConsulta = {};

  protected readonly dados = signal<DadosIndicadores | null>(null);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  constructor() {
    void this.carregar();
  }

  protected aplicar(filtros: FiltrosConsulta): void {
    this.filtros = filtros;
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    const atual = this.carga.iniciar();
    const referencia = this.dataReferencia || hoje();
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(this.service.indicadores(this.filtros, referencia));
      if (!atual()) return;
      this.dados.set(resposta);
      this.referenciaUsada.set(referencia);
    } catch (erro) {
      if (!atual()) return;
      this.dados.set(null);
      this.falha.set(interpretarErro(erro));
    } finally {
      if (atual()) this.carregando.set(false);
    }
  }
}
