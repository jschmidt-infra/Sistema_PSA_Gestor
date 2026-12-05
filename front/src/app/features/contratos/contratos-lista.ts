import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { AuthService } from '../../core/auth/auth.service';
import { formatarData } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  ContratoResumo,
  FiltrosContrato,
  NOMES_STATUS_CONTRATO,
  SITUACOES_FILTRO,
  StatusContrato,
} from './contratos.modelos';
import { avisoVencimento } from './contratos.regras';
import { ContratosService } from './contratos.service';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';

/**
 * TL08 / US06 — contratos com filtros de projeto, situação e vencimento. O aviso vem
 * da classificação da API; filtros são aplicados antes da paginação.
 */
@Component({
  selector: 'app-contratos-lista',
  imports: [FormsModule, RouterLink, MensagemErro, Paginacao],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Contratos</h1>
        <p>Instrumentos de PSA, vigências e avisos de vencimento.</p>
      </div>
    </div>

    @if (ehGestor) {
      <div class="aviso info" role="note">
        Para preparar um novo contrato, abra o cálculo do PSA de um diagnóstico concluído
        (Propriedades › propriedade › diagnóstico › Calcular PSA).
      </div>
    }

    <form class="cartao" (ngSubmit)="aplicar()" novalidate>
      <div class="formulario">
        <div class="campo">
          <label for="fProjeto">Projeto</label>
          <select id="fProjeto" name="projeto" [(ngModel)]="filtros.projetoId">
            <option [ngValue]="undefined">Todos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="fStatus">Situação do contrato</label>
          <select id="fStatus" name="status" [(ngModel)]="filtros.status">
            <option [ngValue]="undefined">Todas</option>
            @for (s of statusOpcoes; track s) {
              <option [ngValue]="s">{{ nomesStatus[s] }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="fVenc">Aviso de vencimento</label>
          <select id="fVenc" name="situacao" [(ngModel)]="filtros.situacaoVencimento">
            <option [ngValue]="undefined">Sem filtro</option>
            @for (s of situacoes; track s.valor) {
              <option [ngValue]="s.valor">{{ s.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="fAte">Fim da vigência até</label>
          <input id="fAte" type="date" name="ate" [(ngModel)]="filtros.vencimentoAte" />
        </div>
      </div>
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
          <p class="vazio">Nenhum contrato encontrado para o recorte selecionado.</p>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Produtor</th>
                  <th>Projeto</th>
                  <th>Vigência</th>
                  <th>Situação</th>
                  <th>Aviso</th>
                </tr>
              </thead>
              <tbody>
                @for (c of p.items; track c.id) {
                  <tr>
                    <td data-rotulo="Número">
                      <a [routerLink]="['/contratos', c.id]">{{ c.numero }}</a>
                    </td>
                    <td data-rotulo="Produtor">{{ nomeProdutor(c.produtorId) }}</td>
                    <td data-rotulo="Projeto">{{ nomeProjeto(c.projetoId) }}</td>
                    <td data-rotulo="Vigência">
                      {{ formatarData(c.inicio) }} a {{ formatarData(c.fim) }}
                    </td>
                    <td data-rotulo="Situação">
                      <span
                        class="selo"
                        [class.ok]="c.status === 'APROVADO'"
                        [class.info]="c.status === 'RASCUNHO'"
                        >{{ nomesStatus[c.status] }}</span
                      >
                    </td>
                    <td data-rotulo="Aviso">
                      @if (aviso(c); as a) {
                        <span class="selo" [class]="'selo ' + a.tom">{{ a.texto }}</span>
                      } @else {
                        —
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="ajuda">
            Avisos calculados em {{ formatarData(p.items[0].dataReferenciaVencimento) }} com
            antecedência de {{ p.items[0].antecedenciaAvisoDias }} dia(s). Avisos não renovam
            contratos.
          </p>
          <app-paginacao
            [pagina]="p.page"
            [tamanho]="tamanho"
            [total]="p.totalItems"
            (mudar)="carregar($event)"
          />
        }
      } @else if (!falha()) {
        <p class="vazio" role="status">Carregando…</p>
      }
    </div>
  `,
})
export class ContratosLista {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(ContratosService);
  private readonly cadastros = inject(CadastrosService);

  protected readonly ehGestor = inject(AuthService).temPerfil('GESTOR');
  protected readonly formatarData = formatarData;
  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly statusOpcoes = Object.keys(NOMES_STATUS_CONTRATO) as StatusContrato[];
  protected readonly situacoes = SITUACOES_FILTRO;
  protected readonly tamanho = 20;

  protected filtros: FiltrosContrato = {};
  /** Filtros enviados em todas as páginas; alterar exige aplicar de novo (volta à primeira). */
  private aplicados: FiltrosContrato = {};

  protected readonly pagina = signal<Pagina<ContratoResumo> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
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

  protected nomeProdutor(id: number): string {
    return this.mapaProdutores().get(id) ?? `Produtor ${id}`;
  }

  protected nomeProjeto(id: number): string {
    return this.projetos().find((p) => p.id === id)?.nome ?? `Projeto ${id}`;
  }

  protected aviso(c: ContratoResumo) {
    return avisoVencimento(c.situacaoVencimento, c.diasParaVencimento);
  }

  protected aplicar(): void {
    this.aplicados = { ...this.filtros, vencimentoAte: this.filtros.vencimentoAte || undefined };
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
        this.service.listar(this.aplicados, page, this.tamanho),
      );
      if (!atual()) return;
      this.pagina.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }
}
