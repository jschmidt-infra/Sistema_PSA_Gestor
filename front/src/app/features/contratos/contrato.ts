import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import { ComAlteracoesPendentes, avisarAoFecharAba } from '../../shared/alteracoes-pendentes';
import { hoje } from '../../shared/formatos';
import { idOpcional } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CalculoPsa, Croqui } from '../calculo/calculo.modelos';
import { compararDecimais } from '../../shared/decimal';
import { CalculoService } from '../calculo/calculo.service';
import { Produtor, Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Diagnostico } from '../diagnostico/diagnostico.modelos';
import { DiagnosticoService } from '../diagnostico/diagnostico.service';
import { SaldoFinanceiro } from '../financeiro/financeiro.modelos';
import { FinanceiroService } from '../financeiro/financeiro.service';
import { CompromissoAnual, Contrato, NOMES_STATUS_CONTRATO } from './contratos.modelos';
import { avisoVencimento, exercicioInicial, vigenciaValida } from './contratos.regras';
import { ContratosService } from './contratos.service';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { AreaPipe, DataPipe, InstantePipe, MoedaPipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

const MSG09 =
  'O documento está ausente ou os dados mudaram. Revise e gere novamente antes de aprovar.';
const MSG10 = 'O projeto não possui saldo disponível para reservar o valor anual do contrato.';

/** Formulário do rascunho: cálculo, croqui e vigência. */
interface Rascunho {
  calculoId: number | null;
  croquiId: number | null;
  inicio: string;
  fim: string;
}

/**
 * TL08 — contrato, assinatura simulada e vigência (RF08/RF09/RF14; UC06/US03/US06).
 * Gestor prepara, gera o PDF, registra a assinatura simulada e aprova com reserva;
 * técnico consulta. Produtor e propriedade derivam do cálculo (RN07).
 */
@Component({
  selector: 'app-contrato',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    AreaPipe,
    DataPipe,
    InstantePipe,
    MoedaPipe,
    Selo,
    Carregando,
    Vazio,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './contrato.html',
})
export class ContratoPagina implements ComAlteracoesPendentes {
  /** Contrato existente; ausente na criação. */
  readonly id = input(undefined, { transform: idOpcional });
  /** Cálculo de origem na criação (?calculoId=). */
  readonly calculoId = input(undefined, { transform: idOpcional });

  private readonly service = inject(ContratosService);
  private readonly calculos = inject(CalculoService);
  private readonly diagnosticos = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly financeiro = inject(FinanceiroService);
  private readonly router = inject(Router);

  protected readonly ehGestor = inject(AuthService).temPerfil('GESTOR');
  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly hoje = hoje();

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );

  protected readonly contrato = signal<Contrato | null>(null);
  protected readonly calculo = signal<CalculoPsa | null>(null);
  protected readonly diagnostico = signal<Diagnostico | null>(null);
  protected readonly propriedade = signal<Propriedade | null>(null);
  protected readonly produtor = signal<Produtor | null>(null);
  protected readonly croquis = signal<Croqui[]>([]);
  /** Cálculos do diagnóstico, para trocar o cálculo do rascunho. */
  protected readonly calculosDisponiveis = signal<CalculoPsa[]>([]);
  protected readonly saldo = signal<SaldoFinanceiro | null>(null);
  protected readonly compromissos = signal<CompromissoAnual[] | null>(null);

  protected readonly falhaCarga = signal<FalhaExibivel | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly processando = signal(false);
  protected readonly tentou = signal(false);
  protected readonly alterado = signal(false);

  protected form: Rascunho = { calculoId: null, croquiId: null, inicio: '', fim: '' };
  protected readonly painel = signal<'aprovar' | 'assinar' | null>(null);
  protected dataAssinatura = '';
  protected readonly tentouAssinar = signal(false);

  protected readonly ehNovo = computed(() => this.id() === undefined);
  protected readonly editavel = computed(
    () => this.ehGestor && (this.ehNovo() || this.contrato()?.status === 'RASCUNHO'),
  );
  protected readonly aviso = computed(() => {
    const c = this.contrato();
    return c ? avisoVencimento(c.situacaoVencimento, c.diasParaVencimento) : null;
  });
  /** Só cálculos da revisão concluída atual podem compor o rascunho (RN05). */
  protected readonly calculosValidos = computed(() => {
    const d = this.diagnostico();
    if (!d || d.status !== 'CONCLUIDO') return [];
    return this.calculosDisponiveis().filter((c) => c.revisaoDiagnostico === d.revisao);
  });
  protected readonly calculoEscolhido = computed(() => {
    this.revisaoForm();
    return this.calculosDisponiveis().find((c) => c.id === this.form.calculoId) ?? this.calculo();
  });
  /** Força recomputar os derivados do formulário (que é um objeto simples, não um signal). */
  private readonly revisaoForm = signal(0);
  protected readonly nomeProjeto = computed(() => {
    const id = this.diagnostico()?.projetoId;
    return this.projetos().find((p) => p.id === id)?.nome ?? (id ? `Projeto ${id}` : '—');
  });
  protected readonly saldoSuficiente = computed(() => {
    const s = this.saldo();
    const c = this.calculo();
    return s && c ? compararDecimais(s.saldoDisponivel, c.valorAnual) !== -1 : null;
  });
  protected readonly croquiDoContrato = computed(
    () => this.croquis().find((c) => c.id === this.contrato()?.croquiId) ?? null,
  );

  constructor() {
    const estado = this.router.currentNavigation()?.extras.state;
    if (estado?.['mensagem']) this.mensagem.set(String(estado['mensagem']));

    effect(() => {
      const id = this.id();
      const calculoId = this.calculoId();
      untracked(() => void this.carregar(id, calculoId));
    });
  }

  temAlteracoesPendentes(): boolean {
    return this.editavel() && this.alterado() && !this.processando();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected aoFecharAba(evento: BeforeUnloadEvent): void {
    avisarAoFecharAba(this, evento);
  }

  protected croquiCompativel(c: Croqui): boolean {
    const calc = this.calculoEscolhido();
    return !!calc && compararDecimais(c.areaPsa, calc.areaContratada) === 0;
  }

  protected marcarAlterado(): void {
    this.alterado.set(true);
    this.revisaoForm.update((n) => n + 1);
  }

  protected trocarCalculo(): void {
    // O croqui precisa ter a mesma área do cálculo escolhido.
    const croqui = this.croquis().find((c) => c.id === this.form.croquiId);
    if (croqui && !this.croquiCompativel(croqui)) this.form.croquiId = null;
    this.marcarAlterado();
  }

  protected erroVigencia(): string | null {
    if (!this.form.inicio || !this.form.fim) return 'Informe o início e o fim da vigência.';
    return vigenciaValida(this.form.inicio, this.form.fim)
      ? null
      : 'O fim deve ser igual ou posterior ao início.';
  }

  private async carregar(id: number | undefined, calculoId: number | undefined): Promise<void> {
    this.falhaCarga.set(null);
    try {
      let contrato: Contrato | null = null;
      if (id !== undefined) {
        contrato = await firstValueFrom(this.service.consultar(id));
        calculoId = contrato.calculoId;
      }
      if (calculoId === undefined) {
        this.falhaCarga.set({
          status: 400,
          codigo: 'CALCULO_AUSENTE',
          mensagem: 'Abra esta tela a partir de um cálculo do PSA.',
          campos: [],
          requisicaoId: null,
        });
        return;
      }
      const calc = await firstValueFrom(this.calculos.consultar(calculoId));
      const diag = await firstValueFrom(this.diagnosticos.consultar(calc.diagnosticoId));
      const prop = await firstValueFrom(this.cadastros.consultarPropriedade(diag.propriedadeId));
      const [produtor, croquis, lista] = await Promise.all([
        firstValueFrom(this.cadastros.consultarProdutor(prop.produtorId)),
        firstValueFrom(
          carregarTodas((page, size) => this.calculos.listarCroquis(prop.id, page, size)),
        ),
        firstValueFrom(
          carregarTodas((page, size) => this.calculos.listarDoDiagnostico(diag.id, page, size)),
        ),
      ]);
      this.contrato.set(contrato);
      this.calculo.set(calc);
      this.diagnostico.set(diag);
      this.propriedade.set(prop);
      this.produtor.set(produtor);
      this.croquis.set(croquis);
      this.calculosDisponiveis.set(lista);
      this.preencher();
      if (this.ehGestor) await this.carregarFinanceiro(diag.projetoId);
    } catch (erro) {
      this.falhaCarga.set(interpretarErro(erro));
    }
  }

  private async carregarFinanceiro(projetoId: number): Promise<void> {
    const c = this.contrato();
    try {
      if (c?.status === 'APROVADO') {
        this.compromissos.set((await firstValueFrom(this.service.compromissos(c.id))).items);
      } else if (c) {
        this.saldo.set(await firstValueFrom(this.financeiro.saldo(projetoId)));
      }
    } catch {
      // A aprovação revalida o saldo; a falha de consulta não bloqueia a tela.
      this.saldo.set(null);
    }
  }

  private preencher(): void {
    const c = this.contrato();
    const calc = this.calculo();
    const compativel = this.croquis().find(
      (cr) => calc && compararDecimais(cr.areaPsa, calc.areaContratada) === 0,
    );
    // Vigência sem valores presumidos (TL08).
    this.form = c
      ? { calculoId: c.calculoId, croquiId: c.croquiId, inicio: c.inicio, fim: c.fim }
      : { calculoId: calc?.id ?? null, croquiId: compativel?.id ?? null, inicio: '', fim: '' };
    this.alterado.set(false);
    this.tentou.set(false);
    this.revisaoForm.update((n) => n + 1);
  }

  protected descartar(): void {
    this.preencher();
    this.falha.set(null);
  }

  protected async salvar(): Promise<void> {
    this.tentou.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    const d = this.diagnostico();
    if (!d || this.erroVigencia() || !this.form.calculoId) return;
    const entrada = {
      projetoId: d.projetoId,
      calculoId: this.form.calculoId,
      croquiId: this.form.croquiId,
      inicio: this.form.inicio,
      fim: this.form.fim,
    };
    this.processando.set(true);
    try {
      const id = this.id();
      if (id === undefined) {
        const criado = await firstValueFrom(this.service.criar(entrada));
        this.alterado.set(false);
        await this.router.navigate(['/contratos', criado.id], {
          replaceUrl: true,
          state: { mensagem: 'Rascunho do contrato criado. Gere o documento para revisão.' },
        });
      } else {
        await firstValueFrom(this.service.editar(id, entrada));
        await this.carregar(id, undefined);
        this.mensagem.set('Rascunho salvo. Gere o documento novamente antes de aprovar.');
      }
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.processando.set(false);
    }
  }

  protected async gerarDocumento(): Promise<void> {
    const id = this.id();
    if (id === undefined) return;
    await this.acao(
      () => firstValueFrom(this.service.gerarDocumento(id)),
      'Documento gerado. Confira o PDF antes de aprovar.',
    );
  }

  protected abrirPainel(p: 'aprovar' | 'assinar'): void {
    this.painel.set(p);
    this.falha.set(null);
    this.mensagem.set(null);
    this.dataAssinatura = '';
    this.tentouAssinar.set(false);
    const projeto = this.diagnostico()?.projetoId;
    // Disponibilidade atualizada antes de confirmar; a API revalida no momento da aprovação.
    if (p === 'aprovar' && projeto) void this.carregarFinanceiro(projeto);
  }

  protected async aprovar(): Promise<void> {
    const c = this.contrato();
    if (!c) return;
    const ok = await this.acao(
      () => firstValueFrom(this.service.aprovar(c.id, exercicioInicial(c.inicio))),
      `Contrato aprovado. Valor anual reservado no exercício ${exercicioInicial(c.inicio)}.`,
    );
    if (ok) this.painel.set(null);
  }

  protected async assinar(): Promise<void> {
    const c = this.contrato();
    this.tentouAssinar.set(true);
    if (!c || !this.dataAssinatura || this.dataAssinatura > this.hoje) return;
    const ok = await this.acao(
      () => firstValueFrom(this.service.registrarAssinatura(c.id, this.dataAssinatura)),
      'Assinatura simulada registrada.',
    );
    if (ok) this.painel.set(null);
  }

  protected exercicio(): number | null {
    const c = this.contrato();
    return c ? exercicioInicial(c.inicio) : null;
  }

  protected urlDocumento(): string {
    return this.service.urlDocumento(this.contrato()!.id);
  }

  protected urlCroqui(id: number): string {
    return this.calculos.urlArquivo(id);
  }

  /** Executa uma ação sobre o contrato e recarrega o estado confirmado pela API. */
  private async acao(operacao: () => Promise<unknown>, sucesso: string): Promise<boolean> {
    const id = this.id();
    if (id === undefined) return false;
    this.processando.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      await operacao();
      await this.carregar(id, undefined);
      this.mensagem.set(sucesso);
      return true;
    } catch (erro) {
      const f = interpretarErro(erro);
      const texto = f.mensagem.toLowerCase();
      if (texto.includes('saldo')) this.falha.set({ ...f, mensagem: MSG10 });
      else if (texto.includes('gere novamente') || texto.includes('dados mudaram'))
        this.falha.set({ ...f, mensagem: MSG09 });
      else this.falha.set(f);
      return false;
    } finally {
      this.processando.set(false);
    }
  }
}
