import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import { ContratosService } from '../contratos/contratos.service';
import { FiltrosConsulta, RelatorioAplicacao } from './consultas.modelos';
import { ConsultasService } from './consultas.service';
import { FiltrosConsultaForm } from './filtros-consulta';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';
import { DataPipe, MoedaPipe } from '../../shared/pipes';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';

/**
 * TL11 / US04 — relatório de aplicação dos recursos por período, projeto ou sub-bacia.
 * Quantidade e total abrangem todo o recorte, não apenas a página (RN23).
 */
@Component({
  selector: 'app-relatorio',
  imports: [
    RouterLink,
    MensagemErro,
    Paginacao,
    FiltrosConsultaForm,
    DataPipe,
    MoedaPipe,
    Carregando,
    Vazio,
    CabecalhoPagina,
  ],
  template: `
    <app-cabecalho-pagina
      titulo="Aplicação dos recursos"
      [caminho]="[{ rotulo: 'Consultas' }]"
      descricao="Pagamentos simulados, com produtor beneficiado e projeto de origem."
    ></app-cabecalho-pagina>

    <app-filtros-consulta (aplicar)="aplicar($event)" />

    <app-mensagem-erro [falha]="falhaApoio.falha()" />
    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao" [attr.aria-busy]="carregando()">
      @if (relatorio(); as r) {
        <div class="totais" aria-live="polite">
          <div>
            <span class="ajuda">Pagamentos no recorte</span>
            <strong>{{ r.totalItems }}</strong>
          </div>
          <div>
            <span class="ajuda">Total pago no recorte</span>
            <strong>{{ r.totalPago | moeda }}</strong>
          </div>
        </div>
        @if (r.totalItems === 0) {
          <app-vazio>Não há registros para o recorte selecionado.</app-vazio>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Produtor</th>
                  <th>Contrato</th>
                  <th>Projeto</th>
                  <th>Referência</th>
                  <th class="numero">Valor</th>
                </tr>
              </thead>
              <tbody>
                @for (l of r.items; track l.id) {
                  <tr>
                    <td data-rotulo="Data">{{ l.dataPagamento | data }}</td>
                    <td data-rotulo="Produtor">{{ nomeProdutor(l.produtorId) }}</td>
                    <td data-rotulo="Contrato">
                      <a [routerLink]="['/contratos', l.contratoId]">{{
                        numeroContrato(l.contratoId)
                      }}</a>
                    </td>
                    <td data-rotulo="Projeto">{{ nomeProjeto(l.projetoId) }}</td>
                    <td data-rotulo="Referência">{{ l.referencia }}</td>
                    <td data-rotulo="Valor" class="numero">{{ l.valor | moeda }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (r.items.length === 0) {
            <p class="ajuda">
              Esta página está fora do intervalo; os totais acima continuam válidos.
            </p>
          }
          <app-paginacao
            [pagina]="r.page"
            [tamanho]="tamanho"
            [total]="r.totalItems"
            (mudar)="carregar($event)"
          />
        }
      } @else if (carregando()) {
        <app-carregando />
      }
    </div>
  `,
  styles: `
    .totais {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem;
      margin-bottom: 0.75rem;
    }
    .totais div {
      display: flex;
      flex-direction: column;
    }
    .totais strong {
      font-size: 1.35rem;
    }
  `,
})
export class Relatorio {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(ConsultasService);
  private readonly cadastros = inject(CadastrosService);
  private readonly contratos = inject(ContratosService);

  protected readonly tamanho = 20;

  private filtros: FiltrosConsulta = {};
  protected readonly relatorio = signal<RelatorioAplicacao | null>(null);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  protected readonly falhaApoio = new FalhaApoio();
  private readonly projetos = toSignal(this.cadastros.projetos().pipe(this.falhaApoio.tratar([])), {
    initialValue: [],
  });
  private readonly produtores = toSignal(
    carregarTodas((page, size) => this.cadastros.listarProdutores(page, size)).pipe(
      this.falhaApoio.tratar([]),
    ),
    { initialValue: [] },
  );
  private readonly numeros = toSignal(
    carregarTodas((page, size) => this.contratos.listar({ status: 'APROVADO' }, page, size)).pipe(
      map((itens) => new Map(itens.map((c) => [c.id, c.numero]))),
      this.falhaApoio.tratar(new Map<number, string>()),
    ),
    { initialValue: new Map<number, string>() },
  );
  private readonly mapaProdutores = computed(
    () => new Map(this.produtores().map((p) => [p.id, p.nome])),
  );

  constructor() {
    void this.carregar(0);
  }

  protected nomeProdutor(id: number): string {
    return this.mapaProdutores().get(id) ?? `Produtor ${id}`;
  }

  protected nomeProjeto(id: number): string {
    return this.projetos().find((p) => p.id === id)?.nome ?? `Projeto ${id}`;
  }

  protected numeroContrato(id: number): string {
    return this.numeros().get(id) ?? `Contrato ${id}`;
  }

  /** Alterar filtros volta à primeira página; os filtros seguem em todas as páginas. */
  protected aplicar(filtros: FiltrosConsulta): void {
    this.filtros = filtros;
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    const atual = this.carga.iniciar();
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(
        this.service.relatorio(this.filtros, page, this.tamanho),
      );
      if (!atual()) return;
      this.relatorio.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.relatorio.set(null);
      this.falha.set(interpretarErro(erro));
    } finally {
      if (atual()) this.carregando.set(false);
    }
  }
}
