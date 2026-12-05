import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { AuthService } from '../../core/auth/auth.service';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CalculoService } from '../calculo/calculo.service';
import { Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  Contrato,
  NOMES_STATUS_CONTRATO,
  SITUACOES_FILTRO,
  SituacaoVencimento,
} from '../contratos/contratos.modelos';
import { avisoVencimento } from '../contratos/contratos.regras';
import { ContratosService } from '../contratos/contratos.service';
import { restante } from '../financeiro/financeiro.regras';
import { ContratoHistorico, PagamentoExtrato } from './consultas.modelos';
import { ConsultasService } from './consultas.service';
import { UltimaCarga } from '../../shared/ultima-carga';
import { AreaPipe, DataPipe, DecimalBrPipe, MoedaPipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

type FiltroVencimento = Exclude<SituacaoVencimento, 'NAO_APLICAVEL'> | undefined;

/** Detalhe de um contrato aberto no histórico, obtido por rotas que conferem a titularidade. */
interface Detalhe {
  contrato: Contrato;
  propriedade: Propriedade | null;
}

/**
 * TL12 / US07 — histórico do produtor. Identidade e titularidade vêm da sessão: não há
 * seletor de produtor nem filtro por produtorId (RN12). Pagamentos são simulados.
 */
@Component({
  selector: 'app-meu-historico',
  imports: [
    FormsModule,
    MensagemErro,
    Paginacao,
    AreaPipe,
    DataPipe,
    DecimalBrPipe,
    MoedaPipe,
    Selo,
    Carregando,
    Vazio,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './meu-historico.html',
  styles: `
    .contrato {
      border: 1px solid var(--borda);
      border-radius: var(--raio);
      padding: 0.75rem 1rem;
      margin-top: 0.75rem;
    }
    .contrato h3 {
      margin: 0;
      font-size: 1.05rem;
    }
  `,
})
export class MeuHistorico {
  private readonly cargaPagamentos = new UltimaCarga();
  private readonly cargaContratos = new UltimaCarga();
  private readonly service = inject(ConsultasService);
  private readonly contratos = inject(ContratosService);
  private readonly cadastros = inject(CadastrosService);
  private readonly calculos = inject(CalculoService);
  private readonly auth = inject(AuthService);

  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly situacoes = SITUACOES_FILTRO;
  protected readonly tamanho = 20;

  protected readonly nomeProdutor = signal<string | null>(null);
  protected readonly semVinculo = signal(false);
  protected filtro: FiltroVencimento = undefined;

  protected readonly contratosPagina = signal<Pagina<ContratoHistorico> | null>(null);
  protected readonly pagamentos = signal<Pagina<PagamentoExtrato> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly falhaPagamentos = signal<FalhaExibivel | null>(null);

  protected readonly aberto = signal<number | null>(null);
  protected readonly detalhe = signal<Detalhe | null>(null);
  protected readonly falhaDetalhe = signal<FalhaExibivel | null>(null);

  constructor() {
    const produtorId = this.auth.usuario()?.produtorId;
    // Conta de produtor sem vínculo válido não consulta dados (TL12).
    if (!produtorId) {
      this.semVinculo.set(true);
      return;
    }
    firstValueFrom(this.cadastros.consultarProdutor(produtorId))
      .then((p) => this.nomeProdutor.set(p.nome))
      .catch(() => this.nomeProdutor.set(null));
    void this.carregarContratos(0);
    void this.carregarPagamentos(0);
  }

  protected aviso(c: ContratoHistorico) {
    return avisoVencimento(c.situacaoVencimento, c.diasParaVencimento);
  }

  /** Restante só faz sentido para contrato aprovado, que tem compromisso reservado. */
  protected restante(c: ContratoHistorico): string | null {
    return c.status === 'APROVADO' ? restante(c.valorAnual, [c.totalPago]) : null;
  }

  protected aplicarFiltro(): void {
    void this.carregarContratos(0);
  }

  protected async carregarContratos(page: number): Promise<void> {
    const atual = this.cargaContratos.iniciar();
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(
        this.service.meuHistorico(this.filtro, page, this.tamanho),
      );
      if (!atual()) return;
      this.contratosPagina.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }

  protected async carregarPagamentos(page: number): Promise<void> {
    const atual = this.cargaPagamentos.iniciar();
    this.falhaPagamentos.set(null);
    try {
      const resposta = await firstValueFrom(this.service.meusPagamentos(page, this.tamanho));
      if (!atual()) return;
      this.pagamentos.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falhaPagamentos.set(interpretarErro(erro));
    }
  }

  protected async alternar(id: number): Promise<void> {
    if (this.aberto() === id) {
      this.aberto.set(null);
      return;
    }
    this.aberto.set(id);
    this.detalhe.set(null);
    this.falhaDetalhe.set(null);
    try {
      const contrato = await firstValueFrom(this.contratos.consultar(id));
      const propriedade = await firstValueFrom(
        this.cadastros.consultarPropriedade(contrato.propriedadeId),
      ).catch(() => null);
      if (this.aberto() === id) this.detalhe.set({ contrato, propriedade });
    } catch (erro) {
      // 404 para registro alheio: não revela existência (TL12).
      this.falhaDetalhe.set(interpretarErro(erro));
    }
  }

  protected urlDocumento(id: number): string {
    return this.contratos.urlDocumento(id);
  }

  protected urlCroqui(id: number): string {
    return this.calculos.urlArquivo(id);
  }
}
