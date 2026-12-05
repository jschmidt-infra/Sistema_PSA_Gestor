import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import { ContratoResumo } from '../contratos/contratos.modelos';
import { ContratosService } from '../contratos/contratos.service';
import { FiltrosPagamento, Pagamento } from './financeiro.modelos';
import { FinanceiroService } from './financeiro.service';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';
import { DataPipe, MoedaPipe } from '../../shared/pipes';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';

/** TL10 — histórico de pagamentos simulados, rastreáveis a contrato, produtor e projeto (RN10). */
@Component({
  selector: 'app-pagamentos-lista',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    Paginacao,
    DataPipe,
    MoedaPipe,
    Carregando,
    Vazio,
    CabecalhoPagina,
  ],
  template: `
    <app-cabecalho-pagina
      titulo="Pagamentos simulados"
      [caminho]="[{ rotulo: 'Financeiro' }]"
      descricao="Registros de repasse sem transferência bancária."
    >
      <a routerLink="/financeiro/pagamentos/novo" class="botao">Novo pagamento</a>
    </app-cabecalho-pagina>

    <form class="cartao" (ngSubmit)="aplicar()" novalidate>
      <div class="formulario">
        <div class="campo">
          <label for="pfProjeto">Projeto</label>
          <select id="pfProjeto" name="projeto" [(ngModel)]="filtros.projetoId">
            <option [ngValue]="undefined">Todos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="pfContrato">Contrato</label>
          <select id="pfContrato" name="contrato" [(ngModel)]="filtros.contratoId">
            <option [ngValue]="undefined">Todos</option>
            @for (c of aprovados(); track c.id) {
              <option [ngValue]="c.id">{{ c.numero }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="pfInicio">Data inicial</label>
          <input id="pfInicio" type="date" name="inicio" [(ngModel)]="filtros.dataInicio" />
        </div>
        <div class="campo">
          <label for="pfFim">Data final</label>
          <input id="pfFim" type="date" name="fim" [(ngModel)]="filtros.dataFim" />
        </div>
        <div class="campo">
          <label for="pfChave">Chave da operação</label>
          <input id="pfChave" name="chave" maxlength="64" [(ngModel)]="filtros.chaveOperacao" />
        </div>
      </div>
      @if (periodoInvalido()) {
        <p class="erro-campo" role="alert">A data final deve ser igual ou posterior à inicial.</p>
      }
      <div class="acoes">
        <button type="submit" class="botao">Aplicar filtros</button>
        <button type="button" class="botao secundario" (click)="limpar()">Limpar</button>
      </div>
    </form>

    <app-mensagem-erro [falha]="falhaApoio.falha()" />
    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao">
      @if (pagina(); as p) {
        @if (p.items.length === 0) {
          <app-vazio>Nenhum pagamento encontrado para o recorte selecionado.</app-vazio>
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
                @for (pg of p.items; track pg.id) {
                  <tr>
                    <td data-rotulo="Data">{{ pg.dataPagamento | data }}</td>
                    <td data-rotulo="Produtor">{{ nomeProdutor(pg.produtorId) }}</td>
                    <td data-rotulo="Contrato">
                      @if (pg.contratoId) {
                        <a [routerLink]="['/contratos', pg.contratoId]">{{
                          numeroContrato(pg.contratoId)
                        }}</a>
                      }
                    </td>
                    <td data-rotulo="Projeto">{{ nomeProjeto(pg.projetoId) }}</td>
                    <td data-rotulo="Referência">{{ pg.referencia }}</td>
                    <td data-rotulo="Valor" class="numero">{{ pg.valor | moeda }}</td>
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
      } @else if (!falha()) {
        <app-carregando />
      }
    </div>
  `,
})
export class PagamentosLista {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(FinanceiroService);
  private readonly cadastros = inject(CadastrosService);
  private readonly contratos = inject(ContratosService);

  protected readonly tamanho = 20;

  protected filtros: FiltrosPagamento = {};
  private aplicados: FiltrosPagamento = {};
  protected readonly periodoInvalido = signal(false);

  protected readonly pagina = signal<Pagina<Pagamento> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  protected readonly aprovados = toSignal(
    carregarTodas((page, size) => this.contratos.listar({ status: 'APROVADO' }, page, size)).pipe(
      this.falhaApoio.tratar([] as ContratoResumo[]),
    ),
    { initialValue: [] as ContratoResumo[] },
  );
  private readonly produtores = toSignal(
    carregarTodas((page, size) => this.cadastros.listarProdutores(page, size)).pipe(
      this.falhaApoio.tratar([]),
    ),
    { initialValue: [] },
  );
  private readonly mapaProdutores = computed(
    () => new Map(this.produtores().map((p) => [p.id, p.nome])),
  );

  constructor() {
    void this.carregar(0);
  }

  protected nomeProdutor(id?: number): string {
    return id ? (this.mapaProdutores().get(id) ?? `Produtor ${id}`) : '—';
  }

  protected nomeProjeto(id?: number): string {
    return id ? (this.projetos().find((p) => p.id === id)?.nome ?? `Projeto ${id}`) : '—';
  }

  protected numeroContrato(id: number): string {
    return this.aprovados().find((c) => c.id === id)?.numero ?? `Contrato ${id}`;
  }

  protected aplicar(): void {
    const f = this.filtros;
    this.periodoInvalido.set(!!f.dataInicio && !!f.dataFim && f.dataFim < f.dataInicio);
    if (this.periodoInvalido()) return;
    this.aplicados = {
      ...f,
      dataInicio: f.dataInicio || undefined,
      dataFim: f.dataFim || undefined,
      chaveOperacao: f.chaveOperacao?.trim() || undefined,
    };
    void this.carregar(0);
  }

  protected limpar(): void {
    this.filtros = {};
    this.aplicar();
  }

  protected async carregar(page: number): Promise<void> {
    const atual = this.carga.iniciar();
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(
        this.service.listarPagamentos(this.aplicados, page, this.tamanho),
      );
      if (!atual()) return;
      this.pagina.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }
}
