import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { salvarArquivo } from '../../shared/arquivos';
import {
  formatarArea,
  formatarData,
  formatarMoeda,
  formatarPontuacao,
} from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import {
  avisoVencimento,
  FILTROS_VENCIMENTO,
  NOMES_STATUS_CONTRATO,
  SituacaoVencimento,
} from '../contratos/contratos.modelos';
import { ContratosService } from '../contratos/contratos.service';
import { ConsultasService, ContratoHistorico, PagamentoExtrato } from './consultas.service';

/**
 * RF18 — histórico do produtor. A API usa sempre o produtor vinculado à sessão;
 * nenhum identificador de titular é enviado pelo frontend.
 */
@Component({
  selector: 'app-meu-historico',
  imports: [FormsModule, MensagemErro, Paginacao],
  template: `
    <div class="cabecalho-pagina">
      <div>
        <h1>Meu histórico</h1>
        <p>Seus contratos de PSA e os pagamentos recebidos.</p>
      </div>
    </div>

    <app-mensagem-erro [falha]="falha()" />

    <div class="cartao">
      <div class="cartao-cabecalho">
        <h2>Contratos</h2>
        <div class="campo filtro">
          <label for="hVencimento" class="visualmente-oculto">Aviso de vencimento</label>
          <select
            id="hVencimento"
            [ngModel]="situacao"
            (ngModelChange)="situacao = $event; carregarContratos(0)"
          >
            <option [ngValue]="null">Todos os contratos</option>
            @for (f of filtrosVencimento; track f.valor) {
              <option [ngValue]="f.valor">{{ f.nome }}</option>
            }
          </select>
        </div>
      </div>

      @if (contratos(); as p) {
        @if (p.items.length === 0) {
          <p class="vazio">Nenhum contrato encontrado.</p>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Contrato</th>
                  <th>Vigência</th>
                  <th class="numero">Área</th>
                  <th class="numero">Valor anual</th>
                  <th class="numero">Recebido</th>
                  <th>Situação</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (c of p.items; track c.id) {
                  <tr>
                    <td data-rotulo="Contrato">
                      {{ c.numero }}
                      <div class="ajuda">Pontuação {{ formatarPontuacao(c.pontuacao) }}</div>
                    </td>
                    <td data-rotulo="Vigência">
                      {{ formatarData(c.inicio) }} a {{ formatarData(c.fim) }}
                    </td>
                    <td data-rotulo="Área" class="numero">{{ formatarArea(c.areaContratada) }}</td>
                    <td data-rotulo="Valor anual" class="numero">
                      {{ formatarMoeda(c.valorAnual) }}
                    </td>
                    <td data-rotulo="Recebido" class="numero">{{ formatarMoeda(c.totalPago) }}</td>
                    <td data-rotulo="Situação">
                      <span class="selo" [class.ok]="c.status === 'APROVADO'">
                        {{ nomesStatus[c.status] }}
                      </span>
                      @if (aviso(c); as a) {
                        <span class="selo" [class]="a.classe">{{ a.texto }}</span>
                      }
                    </td>
                    <td data-rotulo="">
                      <button
                        type="button"
                        class="botao secundario pequeno"
                        (click)="baixar(c)"
                        [disabled]="baixando() === c.id"
                      >
                        Baixar PDF
                      </button>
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
            (mudar)="carregarContratos($event)"
          />
        }
      } @else if (!falha()) {
        <p class="vazio">Carregando…</p>
      }
    </div>

    <div class="cartao">
      <h2>Pagamentos recebidos</h2>
      @if (extrato(); as p) {
        @if (p.items.length === 0) {
          <p class="vazio">Nenhum pagamento registrado.</p>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Contrato</th>
                  <th>Referência</th>
                  <th class="numero">Valor</th>
                </tr>
              </thead>
              <tbody>
                @for (pg of p.items; track pg.id) {
                  <tr>
                    <td data-rotulo="Data">{{ formatarData(pg.dataPagamento) }}</td>
                    <td data-rotulo="Contrato">{{ pg.numero }}</td>
                    <td data-rotulo="Referência">
                      {{ pg.referencia }}
                      @if (pg.observacao) {
                        <div class="ajuda">{{ pg.observacao }}</div>
                      }
                    </td>
                    <td data-rotulo="Valor" class="numero">{{ formatarMoeda(pg.valor) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginacao
            [pagina]="p.page"
            [tamanho]="tamanho"
            [total]="p.totalItems"
            (mudar)="carregarExtrato($event)"
          />
        }
      }
    </div>
  `,
  styles: `
    .filtro {
      min-width: 14rem;
    }
  `,
})
export class MeuHistorico {
  private readonly service = inject(ConsultasService);
  private readonly contratosService = inject(ContratosService);

  protected readonly formatarData = formatarData;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarArea = formatarArea;
  protected readonly formatarPontuacao = formatarPontuacao;
  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly filtrosVencimento = FILTROS_VENCIMENTO;
  protected readonly aviso = avisoVencimento;
  protected readonly tamanho = 20;

  protected situacao: SituacaoVencimento | null = null;
  protected readonly contratos = signal<Pagina<ContratoHistorico> | null>(null);
  protected readonly extrato = signal<Pagina<PagamentoExtrato> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly baixando = signal<number | null>(null);

  constructor() {
    void this.carregarContratos(0);
    void this.carregarExtrato(0);
  }

  protected async carregarContratos(page: number): Promise<void> {
    this.falha.set(null);
    try {
      this.contratos.set(
        await firstValueFrom(this.service.meuHistorico(this.situacao, page, this.tamanho)),
      );
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected async carregarExtrato(page: number): Promise<void> {
    try {
      this.extrato.set(await firstValueFrom(this.service.meuExtrato(page, this.tamanho)));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected async baixar(c: ContratoHistorico): Promise<void> {
    this.baixando.set(c.id);
    this.falha.set(null);
    try {
      salvarArquivo(
        await firstValueFrom(this.contratosService.baixarDocumento(c.id)),
        `contrato-${c.numero}.pdf`,
      );
    } catch (erro) {
      // 404 aqui significa que o documento ainda não foi gerado pelo gestor.
      this.falha.set(
        erro instanceof HttpErrorResponse && erro.status === 404
          ? {
              ...interpretarErro(erro),
              mensagem: 'O documento deste contrato ainda não foi gerado.',
            }
          : interpretarErro(erro),
      );
    } finally {
      this.baixando.set(null);
    }
  }
}
