import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import { SaldoFinanceiro } from './financeiro.modelos';
import { FinanceiroService } from './financeiro.service';
import { ResumoSaldo } from './resumo-saldo';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';
import { InstantePipe } from '../../shared/pipes';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';

const MSG14 =
  'O serviço está indisponível. Os valores não foram atualizados; tente consultar novamente.';

/** TL09 / UC08 — saldo, montante comprometido e conferência, global ou por projeto. */
@Component({
  selector: 'app-saldo',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    ResumoSaldo,
    InstantePipe,
    Carregando,
    Vazio,
    CabecalhoPagina,
  ],
  template: `
    <app-cabecalho-pagina titulo="Saldo e conferência" [caminho]="[{ rotulo: 'Financeiro' }]">
      <a routerLink="/financeiro/aportes" class="botao secundario">Registrar aporte</a>
    </app-cabecalho-pagina>

    <div class="cartao">
      <div class="formulario">
        <div class="campo">
          <label for="saldoProjeto">Projeto</label>
          <select
            id="saldoProjeto"
            [ngModel]="projetoId()"
            (ngModelChange)="projetoId.set($event); consultar()"
          >
            <option [ngValue]="undefined">Todos os projetos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
      </div>
      <div class="acoes">
        <button
          type="button"
          class="botao secundario"
          (click)="consultar()"
          [disabled]="carregando()"
        >
          {{ carregando() ? 'Consultando…' : 'Atualizar' }}
        </button>
      </div>
    </div>

    <app-mensagem-erro [falha]="falhaApoio.falha()" />
    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao" [attr.aria-busy]="carregando()">
      @if (saldo(); as s) {
        <app-resumo-saldo [saldo]="s" [global]="projetoId() === undefined" />
        @if (consultadoEm()) {
          <p class="ajuda">Consultado em {{ consultadoEm() | instante }}.</p>
        }
      } @else if (carregando()) {
        <app-carregando />
      } @else {
        <app-vazio>Não foi possível obter os valores.</app-vazio>
      }
    </div>
  `,
})
export class Saldo {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(FinanceiroService);
  private readonly cadastros = inject(CadastrosService);

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  protected readonly projetoId = signal<number | undefined>(undefined);
  protected readonly saldo = signal<SaldoFinanceiro | null>(null);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly consultadoEm = signal<string | null>(null);

  constructor() {
    void this.consultar();
  }

  protected async consultar(): Promise<void> {
    const atual = this.carga.iniciar();
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(this.service.saldo(this.projetoId()));
      if (!atual()) return;
      this.saldo.set(resposta);
      this.consultadoEm.set(new Date().toISOString());
    } catch (erro) {
      if (!atual()) return;
      const f = interpretarErro(erro);
      // Falha do banco nunca é substituída por zeros (TL09).
      this.saldo.set(null);
      this.falha.set(f.status === 503 || f.status === 0 ? { ...f, mensagem: MSG14 } : f);
    } finally {
      if (atual()) this.carregando.set(false);
    }
  }
}
