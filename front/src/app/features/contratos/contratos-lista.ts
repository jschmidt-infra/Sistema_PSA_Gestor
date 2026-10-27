import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { AuthService } from '../../core/auth/auth.service';
import { formatarData } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  avisoVencimento,
  ContratoResumo,
  FiltroContratos,
  FILTROS_VENCIMENTO,
  NOMES_STATUS_CONTRATO,
} from './contratos.modelos';
import { ContratosService } from './contratos.service';

/** Contratos com filtros de projeto, situação e aviso de vencimento. */
@Component({
  selector: 'app-contratos-lista',
  imports: [FormsModule, RouterLink, MensagemErro, Paginacao],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Contratos</h1>
        <p>Contratos de PSA e avisos de vencimento.</p>
      </div>
      @if (ehGestor) {
        <a routerLink="/contratos/novo" class="botao">Novo contrato</a>
      }
    </div>

    <form class="cartao filtros" (ngSubmit)="filtrar()">
      <div class="formulario">
        <div class="campo">
          <label for="fProjeto">Projeto</label>
          <select id="fProjeto" name="projetoId" [(ngModel)]="filtro.projetoId">
            <option [ngValue]="null">Todos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="fStatus">Situação</label>
          <select id="fStatus" name="status" [(ngModel)]="filtro.status">
            <option [ngValue]="null">Todas</option>
            <option value="RASCUNHO">Rascunho</option>
            <option value="APROVADO">Aprovado</option>
          </select>
        </div>
        <div class="campo">
          <label for="fVencimento">Aviso de vencimento</label>
          <select
            id="fVencimento"
            name="situacaoVencimento"
            [(ngModel)]="filtro.situacaoVencimento"
          >
            <option [ngValue]="null">Sem filtro</option>
            @for (f of filtrosVencimento; track f.valor) {
              <option [value]="f.valor">{{ f.nome }}</option>
            }
          </select>
        </div>
      </div>
      <div class="acoes">
        <button type="submit" class="botao secundario">Filtrar</button>
      </div>
    </form>

    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao">
      @if (pagina(); as p) {
        @if (p.items.length === 0) {
          <p class="vazio">Nenhum contrato encontrado.</p>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Propriedade</th>
                  <th>Vigência</th>
                  <th>Situação</th>
                  <th>Vencimento</th>
                </tr>
              </thead>
              <tbody>
                @for (c of p.items; track c.id) {
                  <tr>
                    <td data-rotulo="Número">
                      <a [routerLink]="['/contratos', c.id]">{{ c.numero }}</a>
                    </td>
                    <td data-rotulo="Propriedade">
                      <a [routerLink]="['/propriedades', c.propriedadeId]"
                        >Código {{ c.propriedadeId }}</a
                      >
                    </td>
                    <td data-rotulo="Vigência">
                      {{ formatarData(c.inicio) }} a {{ formatarData(c.fim) }}
                    </td>
                    <td data-rotulo="Situação">
                      <span class="selo" [class.ok]="c.status === 'APROVADO'">
                        {{ nomesStatus[c.status] }}
                      </span>
                    </td>
                    <td data-rotulo="Vencimento">
                      @if (aviso(c); as a) {
                        <span class="selo" [class]="a.classe">{{ a.texto }}</span>
                      } @else {
                        —
                      }
                    </td>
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
        <p class="vazio">Carregando…</p>
      }
    </div>
  `,
})
export class ContratosLista {
  private readonly service = inject(ContratosService);

  protected readonly formatarData = formatarData;
  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly filtrosVencimento = FILTROS_VENCIMENTO;
  protected readonly aviso = avisoVencimento;
  protected readonly ehGestor = inject(AuthService).temPerfil('GESTOR');
  protected readonly tamanho = 20;

  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected filtro: FiltroContratos = { projetoId: null, status: null, situacaoVencimento: null };
  protected readonly pagina = signal<Pagina<ContratoResumo> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  constructor() {
    void this.carregar(0);
  }

  protected filtrar(): void {
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    this.falha.set(null);
    try {
      this.pagina.set(await firstValueFrom(this.service.listar(this.filtro, page, this.tamanho)));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }
}
