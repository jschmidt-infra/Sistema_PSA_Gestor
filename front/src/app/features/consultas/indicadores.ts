import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { hoje } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { FiltrosConsulta, Indicadores as DadosIndicadores } from './consultas.modelos';
import { ConsultasService } from './consultas.service';
import { FiltrosConsultaForm } from './filtros-consulta';
import { UltimaCarga } from '../../shared/ultima-carga';
import { AreaPipe, DataPipe, InstantePipe, MoedaPipe } from '../../shared/pipes';
import { Carregando } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Indicador } from '../../shared/ui/indicador';

/**
 * TL11 / US05 — indicadores consolidados. Produtores e área podem vir do cache com até
 * 60 s de defasagem; valores financeiros são sempre lidos do banco (DT05).
 */
@Component({
  selector: 'app-indicadores',
  imports: [
    FormsModule,
    MensagemErro,
    FiltrosConsultaForm,
    AreaPipe,
    DataPipe,
    InstantePipe,
    MoedaPipe,
    Carregando,
    CabecalhoPagina,
    Indicador,
  ],
  template: `
    <app-cabecalho-pagina
      titulo="Indicadores do programa"
      [caminho]="[{ rotulo: 'Consultas' }]"
    ></app-cabecalho-pagina>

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
          <app-indicador rotulo="Produtores participantes">{{
            d.produtoresParticipantes
          }}</app-indicador>
          <app-indicador rotulo="Área protegida contratada">{{
            d.areaProtegida | area
          }}</app-indicador>
        </div>
        <p class="ajuda">
          Em {{ referenciaUsada() | data }}. Apurado em {{ d.apuradoEm | instante }}; pode refletir
          dados de até 60 segundos atrás. A área é a soma das áreas contratadas, não uma união
          geográfica.
        </p>
      </div>

      <div class="cartao">
        <h2>Pagamentos</h2>
        <div class="indicadores">
          <app-indicador rotulo="Total pago">{{ d.totalPago | moeda }}</app-indicador>
          <app-indicador rotulo="Valor médio por pagamento">{{
            d.mediaPorPagamento === null ? 'Não disponível' : (d.mediaPorPagamento | moeda)
          }}</app-indicador>
        </div>
        <p class="ajuda">
          Consultado no banco em {{ d.financeiroApuradoEm | instante }}.
          @if (d.mediaPorPagamento === null) {
            Não há pagamentos no recorte, por isso a média não é calculada.
          }
        </p>
      </div>
    } @else if (carregando()) {
      <app-carregando />
    }
  `,
})
export class Indicadores {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(ConsultasService);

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
