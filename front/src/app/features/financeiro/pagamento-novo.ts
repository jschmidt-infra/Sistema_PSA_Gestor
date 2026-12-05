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
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { ComAlteracoesPendentes, avisarAoFecharAba } from '../../shared/alteracoes-pendentes';
import { formatarMoeda, hoje, normalizarDecimal, vazioParaNulo } from '../../shared/formatos';
import { idOpcional } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { compararDecimais, ehZero } from '../../shared/decimal';
import { Produtor } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import { CompromissoAnual, Contrato, ContratoResumo } from '../contratos/contratos.modelos';
import { ContratosService } from '../contratos/contratos.service';
import { Pagamento, PagamentoEntrada, SaldoFinanceiro } from './financeiro.modelos';
import {
  classificarResultado,
  gerarChaveOperacao,
  restante,
  somarValores,
  valorMonetarioValido,
} from './financeiro.regras';
import { FinanceiroService } from './financeiro.service';
import { carregarTodas } from '../../core/api/paginacao';
import { FalhaApoio } from '../../shared/falha-apoio';
import { DataPipe, InstantePipe, MoedaPipe } from '../../shared/pipes';
import { Carregando } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

const MSG12 =
  'Esta chave já foi usada com outros dados ou usuário. Consulte o registro antes de prosseguir.';
const MSG13 =
  'Não foi possível confirmar o resultado. Mantenha a mesma chave e consulte o pagamento antes de reenviar.';

type Etapa = 'editar' | 'revisar' | 'enviando' | 'desconhecido' | 'conflito' | 'concluido';

interface FormPagamento {
  valor: string;
  dataPagamento: string;
  referencia: string;
  observacao: string;
}

/**
 * TL10 / UC07 — pagamento simulado, total ou parcial (RN10/RN18; DT02). A chave da
 * operação é criada uma vez por operação lógica e mantida em reenvios; o resultado
 * indeterminado nunca é apresentado como "não pago".
 */
@Component({
  selector: 'app-pagamento-novo',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    DataPipe,
    InstantePipe,
    MoedaPipe,
    Carregando,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './pagamento-novo.html',
})
export class PagamentoNovo implements ComAlteracoesPendentes {
  /** Contrato aprovado de origem (?contratoId=). */
  readonly contratoId = input(undefined, { transform: idOpcional });

  private readonly service = inject(FinanceiroService);
  private readonly contratos = inject(ContratosService);
  private readonly cadastros = inject(CadastrosService);
  private readonly router = inject(Router);

  protected readonly hoje = hoje();

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  /** Contratos aprovados para escolha quando a tela não vem de um contrato. */
  protected readonly aprovados = toSignal(
    carregarTodas((page, size) => this.contratos.listar({ status: 'APROVADO' }, page, size)).pipe(
      this.falhaApoio.tratar([] as ContratoResumo[]),
    ),
    { initialValue: [] as ContratoResumo[] },
  );

  protected readonly contrato = signal<Contrato | null>(null);
  protected readonly produtor = signal<Produtor | null>(null);
  protected readonly compromisso = signal<CompromissoAnual | null>(null);
  protected readonly pagos = signal<Pagamento[]>([]);
  protected readonly saldo = signal<SaldoFinanceiro | null>(null);
  protected readonly falhaCarga = signal<FalhaExibivel | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly etapa = signal<Etapa>('editar');
  protected readonly tentou = signal(false);
  protected readonly registrado = signal<{ pagamento: Pagamento; reenvio: boolean } | null>(null);
  /** Uma chave por operação lógica; só muda ao iniciar outra operação (DT02). */
  protected readonly chave = signal(gerarChaveOperacao());
  /** Conteúdo efetivamente enviado com a chave atual, para reenvio idêntico. */
  private enviado: PagamentoEntrada | null = null;

  protected form: FormPagamento = { valor: '', dataPagamento: '', referencia: '', observacao: '' };

  protected readonly totalPago = computed(() => somarValores(this.pagos().map((p) => p.valor)));
  protected readonly restante = computed(() => {
    const c = this.compromisso();
    return c
      ? restante(
          c.valor,
          this.pagos().map((p) => p.valor),
        )
      : null;
  });
  protected readonly quitado = computed(() => {
    const r = this.restante();
    return r !== null && ehZero(r);
  });
  protected readonly nomeProjeto = computed(() => {
    const id = this.contrato()?.projetoId;
    return this.projetos().find((p) => p.id === id)?.nome ?? (id ? `Projeto ${id}` : '—');
  });
  protected readonly bloqueado = computed(() =>
    ['enviando', 'desconhecido', 'conflito', 'concluido'].includes(this.etapa()),
  );

  constructor() {
    effect(() => {
      const id = this.contratoId();
      untracked(() => {
        if (id !== undefined) void this.carregar(id);
      });
    });
  }

  temAlteracoesPendentes(): boolean {
    const e = this.etapa();
    if (e === 'desconhecido' || e === 'enviando') return true;
    if (e === 'concluido' || e === 'conflito') return false;
    const f = this.form;
    return !!(f.valor || f.dataPagamento || f.referencia || f.observacao);
  }

  @HostListener('window:beforeunload', ['$event'])
  protected aoFecharAba(evento: BeforeUnloadEvent): void {
    avisarAoFecharAba(this, evento);
  }

  protected nomeAprovado(c: ContratoResumo): string {
    const projeto =
      this.projetos().find((p) => p.id === c.projetoId)?.nome ?? `Projeto ${c.projetoId}`;
    return `${c.numero} — ${projeto}`;
  }

  protected escolherContrato(valor: string): void {
    void this.router.navigate([], { queryParams: { contratoId: valor || null } });
  }

  protected async carregar(id: number): Promise<void> {
    this.falhaCarga.set(null);
    try {
      const contrato = await firstValueFrom(this.contratos.consultar(id));
      if (contrato.status !== 'APROVADO') {
        this.falhaCarga.set(this.falhaLocal('Pagamentos exigem contrato aprovado.'));
        return;
      }
      const [produtor, compromissos, saldo] = await Promise.all([
        firstValueFrom(this.cadastros.consultarProdutor(contrato.produtorId)),
        firstValueFrom(this.contratos.compromissos(id)),
        firstValueFrom(this.service.saldo(contrato.projetoId)),
      ]);
      // Nesta versão só há o exercício inicial (RN17).
      const compromisso =
        [...compromissos.items].sort((a, b) => a.exercicio - b.exercicio)[0] ?? null;
      this.contrato.set(contrato);
      this.produtor.set(produtor);
      this.compromisso.set(compromisso);
      this.saldo.set(saldo);
      await this.carregarPagos(id);
      if (!compromisso)
        this.falhaCarga.set(this.falhaLocal('O contrato não tem compromisso anual.'));
    } catch (erro) {
      this.falhaCarga.set(interpretarErro(erro));
    }
  }

  private async carregarPagos(contratoId: number): Promise<void> {
    const todos = await firstValueFrom(
      carregarTodas((page, size) => this.service.listarPagamentos({ contratoId }, page, size)),
    );
    this.pagos.set(todos.filter((p) => p.compromissoId === this.compromisso()?.id));
  }

  protected erros(): Partial<Record<keyof FormPagamento, string>> {
    const f = this.form;
    const e: Partial<Record<keyof FormPagamento, string>> = {};
    const valor = normalizarDecimal(f.valor);
    const r = this.restante();
    if (!valorMonetarioValido(valor))
      e.valor = 'Informe um valor a partir de R$ 0,01, com até 2 casas decimais.';
    else if (r !== null && compararDecimais(valor!, r) === 1)
      e.valor = `O valor não pode exceder o restante do compromisso (${formatarMoeda(r)}).`;
    if (!f.dataPagamento || f.dataPagamento > this.hoje)
      e.dataPagamento = 'Informe uma data que não seja futura.';
    if (!f.referencia.trim()) e.referencia = 'Informe a referência do repasse simulado.';
    else if (f.referencia.length > 100) e.referencia = 'Use até 100 caracteres.';
    if (f.observacao.length > 2000) e.observacao = 'Use até 2.000 caracteres.';
    return e;
  }

  protected revisar(): void {
    this.tentou.set(true);
    this.falha.set(null);
    if (Object.keys(this.erros()).length) return;
    this.etapa.set('revisar');
  }

  protected corrigir(): void {
    this.etapa.set('editar');
  }

  protected entrada(): PagamentoEntrada {
    const c = this.contrato()!;
    return {
      compromissoId: this.compromisso()!.id,
      projetoId: c.projetoId,
      valor: normalizarDecimal(this.form.valor)!,
      dataPagamento: this.form.dataPagamento,
      referencia: this.form.referencia.trim(),
      chaveOperacao: this.chave(),
      observacao: vazioParaNulo(this.form.observacao),
    };
  }

  protected async confirmar(): Promise<void> {
    if (this.etapa() === 'enviando') return;
    await this.enviar(this.entrada());
  }

  /** Reenvio explícito da mesma operação, com a mesma chave e o mesmo conteúdo. */
  protected async reenviar(): Promise<void> {
    if (this.enviado) await this.enviar(this.enviado);
  }

  private async enviar(entrada: PagamentoEntrada): Promise<void> {
    this.enviado = entrada;
    this.etapa.set('enviando');
    this.falha.set(null);
    this.aviso.set(null);
    try {
      const resposta = await firstValueFrom(this.service.pagar(entrada));
      await this.concluir(resposta.body!, classificarResultado(resposta.status) === 'recuperado');
    } catch (erro) {
      const f = interpretarErro(erro);
      const status = erro instanceof HttpErrorResponse ? erro.status : -1;
      switch (status === -1 ? 'rejeitado' : classificarResultado(status, f.mensagem)) {
        case 'desconhecido':
          this.falha.set({ ...f, mensagem: MSG13 });
          this.etapa.set('desconhecido');
          break;
        case 'conflitoChave':
          this.falha.set({ ...f, mensagem: MSG12 });
          this.etapa.set('conflito');
          break;
        default:
          // Rejeitado: nada foi gravado; a mesma chave continua válida para corrigir e tentar.
          this.falha.set(f);
          this.etapa.set('editar');
      }
    }
  }

  /** Consulta pela chave para esclarecer um resultado desconhecido ou um conflito. */
  protected async consultarPelaChave(): Promise<void> {
    this.falha.set(null);
    this.aviso.set(null);
    try {
      const p = await firstValueFrom(
        this.service.listarPagamentos({ chaveOperacao: this.chave() }, 0, 1),
      );
      const encontrado = p.items[0];
      if (encontrado) await this.concluir(encontrado, true);
      else
        this.aviso.set(
          'Nenhum pagamento foi registrado com esta chave. Você pode reenviar a mesma operação.',
        );
    } catch (erro) {
      this.falha.set({ ...interpretarErro(erro), mensagem: MSG13 });
    }
  }

  private async concluir(pagamento: Pagamento, reenvio: boolean): Promise<void> {
    this.registrado.set({ pagamento, reenvio });
    this.etapa.set('concluido');
    const id = this.contrato()?.id;
    if (id) {
      await this.carregarPagos(id).catch(() => undefined);
      this.saldo.set(
        await firstValueFrom(this.service.saldo(this.contrato()!.projetoId)).catch(() =>
          this.saldo(),
        ),
      );
    }
  }

  /** Nova operação lógica: só depois de esclarecido o resultado anterior. */
  protected novaOperacao(manterDados = false): void {
    this.chave.set(gerarChaveOperacao());
    this.enviado = null;
    this.registrado.set(null);
    this.falha.set(null);
    this.aviso.set(null);
    this.tentou.set(false);
    if (!manterDados) this.form = { valor: '', dataPagamento: '', referencia: '', observacao: '' };
    this.etapa.set('editar');
  }

  private falhaLocal(mensagem: string): FalhaExibivel {
    return { status: 409, codigo: 'ESTADO_INVALIDO', mensagem, campos: [], requisicaoId: null };
  }
}
