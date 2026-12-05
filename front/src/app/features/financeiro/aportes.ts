import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import {
  ComAlteracoesPendentes,
  MENSAGEM_ALTERACOES_PENDENTES,
  avisarAoFecharAba,
} from '../../shared/alteracoes-pendentes';
import { formatarMoeda, hoje, normalizarDecimal } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  Aporte,
  AporteEntrada,
  NOMES_TIPO_APORTE,
  SaldoFinanceiro,
  TipoAporte,
} from './financeiro.modelos';
import { valorMonetarioValido } from './financeiro.regras';
import { FinanceiroService } from './financeiro.service';
import { ResumoSaldo } from './resumo-saldo';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';
import { DataPipe, InstantePipe, MoedaPipe } from '../../shared/pipes';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

interface FormAporte {
  tipo: TipoAporte | null;
  dataAporte: string;
  valor: string;
  descricao: string;
}

const VAZIO: FormAporte = { tipo: null, dataAporte: '', valor: '', descricao: '' };

/**
 * TL09 / UC10 — entrada manual ou simulada dos recursos do Fundo Municipal (RN08/RN09).
 * Cada lançamento acrescenta ao histórico; há no máximo um saldo inicial por projeto (RN22).
 */
@Component({
  selector: 'app-aportes',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    Paginacao,
    ResumoSaldo,
    DataPipe,
    InstantePipe,
    MoedaPipe,
    Carregando,
    Vazio,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './aportes.html',
})
export class Aportes implements ComAlteracoesPendentes {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(FinanceiroService);
  private readonly cadastros = inject(CadastrosService);

  protected readonly nomesTipo = NOMES_TIPO_APORTE;
  protected readonly hoje = hoje();
  protected readonly tamanho = 20;

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
  );
  protected readonly projetoId = signal<number | null>(null);
  protected readonly projeto = computed(
    () => this.projetos()?.find((p) => p.id === this.projetoId()) ?? null,
  );

  protected readonly pagina = signal<Pagina<Aporte> | null>(null);
  protected readonly saldo = signal<SaldoFinanceiro | null>(null);
  /** Existe saldo inicial em qualquer página do histórico do projeto. */
  protected readonly temSaldoInicial = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly falhaForm = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);

  /** null: fechado; 'editar': preenchendo; 'revisar': resumo antes de confirmar. */
  protected readonly etapa = signal<'editar' | 'revisar' | null>(null);
  protected readonly enviando = signal(false);
  protected readonly tentou = signal(false);
  protected form: FormAporte = { ...VAZIO };

  constructor() {
    effect(() => {
      const lista = this.projetos();
      if (lista?.length === 1)
        untracked(() => {
          if (this.projetoId() === null) void this.selecionar(lista[0].id);
        });
    });
  }

  temAlteracoesPendentes(): boolean {
    const f = this.form;
    return (
      this.etapa() !== null &&
      !this.enviando() &&
      !!(f.tipo || f.dataAporte || f.valor || f.descricao)
    );
  }

  @HostListener('window:beforeunload', ['$event'])
  protected aoFecharAba(evento: BeforeUnloadEvent): void {
    avisarAoFecharAba(this, evento);
  }

  protected trocarProjeto(select: HTMLSelectElement): void {
    if (this.temAlteracoesPendentes() && !window.confirm(MENSAGEM_ALTERACOES_PENDENTES)) {
      select.value = this.projetoId() === null ? '' : String(this.projetoId());
      return;
    }
    void this.selecionar(select.value ? Number(select.value) : null);
  }

  private async selecionar(id: number | null): Promise<void> {
    this.projetoId.set(id);
    this.etapa.set(null);
    this.mensagem.set(null);
    this.pagina.set(null);
    this.saldo.set(null);
    if (id !== null) await this.atualizar(0);
  }

  protected async atualizar(page: number): Promise<void> {
    const id = this.projetoId();
    if (id === null) return;
    const atual = this.carga.iniciar();
    this.falha.set(null);
    try {
      const [pagina, saldo, todos] = await Promise.all([
        firstValueFrom(this.service.listarAportes(id, page, this.tamanho)),
        firstValueFrom(this.service.saldo(id)),
        firstValueFrom(carregarTodas((pg, size) => this.service.listarAportes(id, pg, size))),
      ]);
      if (!atual()) return;
      this.pagina.set(pagina);
      this.saldo.set(saldo);
      this.temSaldoInicial.set(todos.some((a) => a.tipo === 'SALDO_INICIAL'));
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }

  protected novo(): void {
    this.form = { ...VAZIO, tipo: this.temSaldoInicial() ? 'APORTE' : null };
    this.tentou.set(false);
    this.falhaForm.set(null);
    this.mensagem.set(null);
    this.etapa.set('editar');
  }

  protected erros(): Partial<Record<keyof FormAporte, string>> {
    const f = this.form;
    const e: Partial<Record<keyof FormAporte, string>> = {};
    if (!f.tipo) e.tipo = 'Selecione o tipo do lançamento.';
    else if (f.tipo === 'SALDO_INICIAL' && this.temSaldoInicial())
      e.tipo = 'O projeto já tem saldo inicial; registre como aporte.';
    if (!f.dataAporte || f.dataAporte > this.hoje)
      e.dataAporte = 'Informe uma data que não seja futura.';
    if (!valorMonetarioValido(normalizarDecimal(f.valor)))
      e.valor = 'Informe um valor a partir de R$ 0,01, com até 2 casas decimais.';
    if (!f.descricao.trim()) e.descricao = 'Descreva a origem do recurso.';
    else if (f.descricao.length > 255) e.descricao = 'Use até 255 caracteres.';
    return e;
  }

  protected revisar(): void {
    this.tentou.set(true);
    if (Object.keys(this.erros()).length) return;
    this.etapa.set('revisar');
  }

  /** Voltar ao formulário não grava nem cria movimentação (RN08). */
  protected corrigir(): void {
    this.etapa.set('editar');
  }

  protected cancelar(): void {
    if (this.temAlteracoesPendentes() && !window.confirm(MENSAGEM_ALTERACOES_PENDENTES)) return;
    this.form = { ...VAZIO };
    this.etapa.set(null);
  }

  protected entrada(): AporteEntrada {
    return {
      tipo: this.form.tipo!,
      dataAporte: this.form.dataAporte,
      valor: normalizarDecimal(this.form.valor)!,
      descricao: this.form.descricao.trim(),
    };
  }

  protected async confirmar(): Promise<void> {
    const id = this.projetoId();
    if (id === null || this.enviando()) return;
    this.enviando.set(true);
    this.falhaForm.set(null);
    try {
      const salvo = await firstValueFrom(this.service.registrarAporte(id, this.entrada()));
      this.form = { ...VAZIO };
      this.etapa.set(null);
      this.mensagem.set(
        `${this.nomesTipo[salvo.tipo]} de ${formatarMoeda(salvo.valor)} registrado (nº ${salvo.id}).`,
      );
      await this.atualizar(0);
    } catch (erro) {
      // Sem repetição automática: o gestor confere e decide (seção 4.2).
      this.falhaForm.set(interpretarErro(erro));
      this.etapa.set('editar');
    } finally {
      this.enviando.set(false);
    }
  }
}
