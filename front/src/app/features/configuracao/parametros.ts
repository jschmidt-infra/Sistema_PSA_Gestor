import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import {
  ComAlteracoesPendentes,
  MENSAGEM_ALTERACOES_PENDENTES,
  avisarAoFecharAba,
} from '../../shared/alteracoes-pendentes';
import { formatarInstante, formatarMoeda, normalizarDecimal } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  Grupo,
  LIMITES,
  Metodologia,
  NOMES_METODOLOGIA,
  ParametroProjeto,
  ParametrosEntrada,
} from './configuracao.modelos';
import {
  fracaoParaPercentual,
  lerGrupos,
  lerMetodologia,
  percentualParaFracao,
  somaPesos,
  validarQuestionario,
} from './configuracao.regras';
import { ConfiguracaoService } from './configuracao.service';

/** Valor monetário positivo: até 13 inteiros e 2 decimais (TL05). */
function valorHectareValido(c: AbstractControl): ValidationErrors | null {
  const v = normalizarDecimal(c.value);
  if (v === null) return null;
  return /^\d{1,13}(\.\d{1,2})?$/.test(v) && Number(v) > 0 ? null : { valorHectare: true };
}

/** Percentual entre 0 e 100, até 4 decimais; enviado depois como fração. */
function percentualValido(c: AbstractControl): ValidationErrors | null {
  const v = normalizarDecimal(c.value);
  if (v === null) return null;
  return /^\d{1,3}(\.\d{1,4})?$/.test(v) && Number(v) <= 100 ? null : { percentual: true };
}

/** Fração com até 6 casas entre os limites informados (pesos e valores das alternativas). */
function fracao(minimo: number) {
  return (c: AbstractControl): ValidationErrors | null => {
    const v = normalizarDecimal(c.value);
    if (v === null) return null;
    const n = Number(v);
    return /^\d(\.\d{1,6})?$/.test(v) && n >= minimo && n <= 1 ? null : { fracao: true };
  };
}

/** Decimal da API ("20000.00") para o campo, com vírgula. */
function paraCampo(valor: string | null): string {
  return (valor ?? '').replace('.', ',');
}

/**
 * TL05 / US01 — parâmetros do cálculo por projeto. Cada gravação cria uma nova
 * versão; diagnósticos e cálculos anteriores continuam com a versão que usaram (RN05).
 */
@Component({
  selector: 'app-parametros',
  imports: [ReactiveFormsModule, MensagemErro],
  templateUrl: './parametros.html',
  styles: `
    .grupo {
      border: 1px solid var(--borda);
      border-radius: var(--raio);
      padding: 1rem;
      margin-top: 1rem;
    }
    .pergunta {
      border-left: 3px solid var(--primaria-clara);
      padding: 0.75rem 0 0.25rem 0.75rem;
      margin-top: 0.75rem;
    }
    .linha-alternativa {
      display: grid;
      grid-template-columns: minmax(6rem, 1fr) minmax(10rem, 3fr) minmax(6rem, 1fr) auto;
      gap: 0.5rem;
      align-items: end;
      margin-top: 0.5rem;
    }
    @media (max-width: 40rem) {
      .linha-alternativa {
        grid-template-columns: 1fr;
      }
    }
    .titulo-bloco {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
      justify-content: space-between;
    }
    .titulo-bloco h3,
    .titulo-bloco h4 {
      margin: 0;
    }
    .resumo-pesos {
      font-weight: 600;
    }
    .grupo.alvo-arraste {
      border-color: var(--primaria);
      background: var(--primaria-clara);
    }
    .pergunta.soltar-antes {
      box-shadow: 0 -3px 0 var(--primaria);
    }
    .pergunta.soltar-depois {
      box-shadow: 0 3px 0 var(--primaria);
    }
    .pergunta.arrastada {
      opacity: 0.5;
    }
    .alca {
      cursor: grab;
      user-select: none;
      padding: 0 0.35rem;
      font-size: 1.2rem;
      line-height: 1;
      color: var(--texto-suave);
    }
    .alca:active {
      cursor: grabbing;
    }
    .mover-grupo {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.85rem;
    }
    .mover-grupo select {
      min-height: 2rem;
      max-width: 14rem;
      padding: 0.2rem 0.4rem;
      border: 1px solid var(--borda);
      border-radius: var(--raio);
      background: var(--superficie);
      font: inherit;
    }
  `,
})
export class Parametros implements ComAlteracoesPendentes {
  private readonly service = inject(ConfiguracaoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly nomesMetodologia = NOMES_METODOLOGIA;
  protected readonly metodologias = Object.keys(NOMES_METODOLOGIA) as Metodologia[];
  protected readonly limites = LIMITES;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarInstante = formatarInstante;

  protected readonly falhaProjetos = signal<FalhaExibivel | null>(null);
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(
      catchError((erro) => {
        this.falhaProjetos.set(interpretarErro(erro));
        return of([]);
      }),
    ),
  );

  protected readonly projetoId = signal<number | null>(null);
  /** Versão vigente; null quando o projeto ainda não tem parâmetros. */
  protected readonly atual = signal<ParametroProjeto | null>(null);
  protected readonly percentualAtual = computed(() => {
    const a = this.atual();
    return a ? (fracaoParaPercentual(a.percentual) ?? a.percentual).replace('.', ',') : null;
  });
  protected readonly metodologiaAtual = computed(() => {
    const a = this.atual();
    return a ? lerMetodologia(a.configuracaoJson) : null;
  });

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly errosQuestionario = signal<string[]>([]);
  /** Aviso para leitores de tela depois de mover uma pergunta de grupo. */
  protected readonly anuncio = signal('');

  /** Pergunta sendo arrastada e o ponto de inserção sob o cursor. */
  protected readonly arrastando = signal<{ gi: number; pi: number } | null>(null);
  protected readonly alvo = signal<{ gi: number; pi: number } | null>(null);

  protected readonly form = this.fb.group({
    valorHectare: ['', [Validators.required, valorHectareValido]],
    percentual: ['', [Validators.required, percentualValido]],
    metodologia: this.fb.control<Metodologia>('PENDENTE', Validators.required),
    grupos: this.fb.array<FormGroup>([]),
  });

  protected readonly metodologia = toSignal(this.form.controls.metodologia.valueChanges, {
    initialValue: this.form.controls.metodologia.value,
  });
  /** Atualizado a cada alteração para mostrar a soma dos pesos durante a edição. */
  protected readonly questionario = toSignal(this.form.controls.grupos.valueChanges, {
    initialValue: [],
  });
  protected readonly totalPerguntas = computed(() =>
    (this.questionario() as Grupo[]).reduce((n, g) => n + (g.perguntas?.length ?? 0), 0),
  );
  /** Mesma aritmética exata da validação; "—" enquanto algum peso estiver inválido. */
  protected readonly somaAtualPesos = computed(() => {
    const grupos = (this.questionario() as Grupo[]).map((g) => ({
      ...g,
      perguntas: (g.perguntas ?? []).map((p) => ({ ...p, peso: normalizarDecimal(p.peso) ?? '' })),
    }));
    return somaPesos(grupos)?.replace('.', ',') ?? '—';
  });

  constructor() {
    // Com um único projeto, a seleção é evidente.
    effect(() => {
      const lista = this.projetos();
      if (lista?.length === 1)
        untracked(() => {
          if (this.projetoId() === null) void this.selecionarProjeto(lista[0].id);
        });
    });
  }

  /** Alterações no formulário de nova versão ainda não gravadas (seção 4.2). */
  temAlteracoesPendentes(): boolean {
    return this.projetoId() !== null && this.form.dirty && !this.salvando();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected aoFecharAba(evento: BeforeUnloadEvent): void {
    avisarAoFecharAba(this, evento);
  }

  get grupos(): FormArray<FormGroup> {
    return this.form.controls.grupos;
  }

  perguntas(grupo: AbstractControl): FormArray<FormGroup> {
    return grupo.get('perguntas') as FormArray<FormGroup>;
  }

  alternativas(pergunta: AbstractControl): FormArray<FormGroup> {
    return pergunta.get('alternativas') as FormArray<FormGroup>;
  }

  /** Troca pelo seletor; pede confirmação antes de descartar uma edição em andamento. */
  protected trocarProjeto(select: HTMLSelectElement): void {
    const id = select.value ? Number(select.value) : null;
    if (this.temAlteracoesPendentes() && !window.confirm(MENSAGEM_ALTERACOES_PENDENTES)) {
      select.value = this.projetoId() === null ? '' : String(this.projetoId());
      return;
    }
    void this.selecionarProjeto(id);
  }

  protected async selecionarProjeto(id: number | null): Promise<void> {
    this.projetoId.set(id);
    this.mensagem.set(null);
    this.falha.set(null);
    this.errosQuestionario.set([]);
    this.atual.set(null);
    if (id === null) return;
    this.carregando.set(true);
    try {
      this.atual.set(await firstValueFrom(this.service.consultarParametros(id)));
    } catch (erro) {
      // 404: projeto ainda sem versão de parâmetros; não é falha.
      if (!(erro instanceof HttpErrorResponse && erro.status === 404)) {
        this.falha.set(interpretarErro(erro));
      }
    } finally {
      this.preencher(this.atual());
      this.carregando.set(false);
    }
  }

  /** Carrega a versão vigente no formulário; sem versão, campos ficam vazios (sem valores presumidos). */
  private preencher(p: ParametroProjeto | null): void {
    this.grupos.clear({ emitEvent: false });
    if (p) {
      for (const g of lerGrupos(p.configuracaoJson))
        this.grupos.push(this.novoGrupo(g), { emitEvent: false });
    }
    this.form.reset({
      valorHectare: p ? paraCampo(p.valorHectare) : '',
      percentual: p ? paraCampo(fracaoParaPercentual(p.percentual)) : '',
      metodologia: p ? lerMetodologia(p.configuracaoJson) : 'PENDENTE',
    });
    this.grupos.updateValueAndValidity();
  }

  protected descartar(): void {
    this.mensagem.set(null);
    this.falha.set(null);
    this.errosQuestionario.set([]);
    this.preencher(this.atual());
  }

  // Construção do questionário. IDs sugeridos são únicos e editáveis; valores e pesos começam vazios.

  private proximoId(prefixo: string, existentes: string[]): string {
    let n = existentes.length + 1;
    while (existentes.includes(`${prefixo}${n}`)) n++;
    return `${prefixo}${n}`;
  }

  private novoGrupo(g?: Grupo): FormGroup {
    const ids = this.grupos.controls.map((c) => c.value.id as string);
    return this.fb.group({
      id: [g?.id ?? this.proximoId('grupo_', ids), [Validators.required, Validators.maxLength(60)]],
      nome: [g?.nome ?? '', [Validators.required, Validators.maxLength(200)]],
      perguntas: this.fb.array<FormGroup>((g?.perguntas ?? []).map((p) => this.novaPergunta(p))),
    });
  }

  private novaPergunta(p?: Grupo['perguntas'][number]): FormGroup {
    const ids = this.grupos.controls.flatMap((g) =>
      this.perguntas(g).controls.map((c) => c.value.id as string),
    );
    return this.fb.group({
      id: [p?.id ?? this.proximoId('p', ids), [Validators.required, Validators.maxLength(60)]],
      texto: [p?.texto ?? '', [Validators.required, Validators.maxLength(500)]],
      obrigatoria: [p?.obrigatoria ?? false],
      peso: [paraCampo(p?.peso ?? null), [Validators.required, fracao(0.000001)]],
      alternativas: this.fb.array<FormGroup>(
        (p?.alternativas ?? [undefined]).map((a) => this.novaAlternativa(a)),
      ),
    });
  }

  private novaAlternativa(
    a?: { id: string; texto: string; valor: string },
    ids: string[] = [],
  ): FormGroup {
    return this.fb.group({
      id: [a?.id ?? this.proximoId('a', ids), [Validators.required, Validators.maxLength(60)]],
      texto: [a?.texto ?? '', [Validators.required, Validators.maxLength(300)]],
      valor: [paraCampo(a?.valor ?? null), [Validators.required, fracao(0)]],
    });
  }

  protected adicionarGrupo(): void {
    this.grupos.push(this.novoGrupo());
    this.form.markAsDirty();
  }

  protected adicionarPergunta(grupo: AbstractControl): void {
    this.perguntas(grupo).push(this.novaPergunta());
    this.form.markAsDirty();
  }

  protected adicionarAlternativa(pergunta: AbstractControl): void {
    const lista = this.alternativas(pergunta);
    lista.push(
      this.novaAlternativa(
        undefined,
        lista.controls.map((c) => c.value.id as string),
      ),
    );
    this.form.markAsDirty();
  }

  protected remover(lista: FormArray, indice: number): void {
    lista.removeAt(indice);
    this.form.markAsDirty();
  }

  /** A ordem dos arrays define a ordem de apresentação no diagnóstico. */
  protected mover(lista: FormArray, indice: number, deslocamento: -1 | 1): void {
    const destino = indice + deslocamento;
    if (destino < 0 || destino >= lista.length) return;
    const item = lista.at(indice);
    lista.removeAt(indice, { emitEvent: false });
    lista.insert(destino, item);
    this.form.markAsDirty();
  }

  /**
   * Move a pergunta para outro grupo (ou outra posição do mesmo), na posição
   * `destinoPi` contada antes da remoção. A pergunta mantém id, peso e alternativas.
   */
  protected moverPergunta(gi: number, pi: number, destinoGi: number, destinoPi: number): void {
    const origem = this.perguntas(this.grupos.at(gi));
    const destino = this.perguntas(this.grupos.at(destinoGi));
    let indice = destinoPi;
    if (origem === destino && pi < destinoPi) indice--;
    indice = Math.max(0, Math.min(indice, destino.length - (origem === destino ? 1 : 0)));
    if (origem === destino && indice === pi) return;

    const item = origem.at(pi);
    origem.removeAt(pi, { emitEvent: false });
    destino.insert(indice, item);
    origem.updateValueAndValidity();
    this.form.markAsDirty();

    const nome = (this.grupos.at(destinoGi).value.nome as string)?.trim();
    this.anuncio.set(
      `Pergunta movida para o grupo ${destinoGi + 1}${nome ? ` (${nome})` : ''}, posição ${indice + 1}.`,
    );
  }

  /** Alternativa ao arraste, pelo seletor: leva a pergunta para o fim do grupo escolhido. */
  protected escolherGrupo(gi: number, pi: number, select: HTMLSelectElement): void {
    const destinoGi = Number(select.value);
    if (destinoGi === gi) return;
    const destinoPi = this.perguntas(this.grupos.at(destinoGi)).length;
    this.moverPergunta(gi, pi, destinoGi, destinoPi);
    this.focar(`#g${destinoGi}p${destinoPi}-grupo`);
  }

  // Arrastar e soltar (HTML nativo). Teclado e telas de toque usam o seletor de grupo.

  protected iniciarArraste(evento: DragEvent, gi: number, pi: number): void {
    const cartao = (evento.target as HTMLElement).closest<HTMLElement>('.pergunta');
    if (evento.dataTransfer) {
      evento.dataTransfer.effectAllowed = 'move';
      evento.dataTransfer.setData('text/plain', `pergunta ${gi}-${pi}`);
      if (cartao) evento.dataTransfer.setDragImage(cartao, 24, 24);
    }
    this.arrastando.set({ gi, pi });
  }

  /** Sobre uma pergunta: insere antes ou depois conforme a metade em que está o cursor. */
  protected sobrePergunta(evento: DragEvent, gi: number, pi: number): void {
    if (!this.arrastando()) return;
    evento.preventDefault();
    evento.stopPropagation();
    const caixa = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const depois = evento.clientY > caixa.top + caixa.height / 2;
    this.definirAlvo(gi, depois ? pi + 1 : pi);
  }

  /** Sobre o grupo, fora das perguntas: insere no fim. */
  protected sobreGrupo(evento: DragEvent, gi: number): void {
    if (!this.arrastando()) return;
    evento.preventDefault();
    const a = this.alvo();
    if (a?.gi !== gi) this.definirAlvo(gi, this.perguntas(this.grupos.at(gi)).length);
  }

  private definirAlvo(gi: number, pi: number): void {
    const a = this.alvo();
    if (a?.gi !== gi || a.pi !== pi) this.alvo.set({ gi, pi });
  }

  protected soltar(evento: DragEvent): void {
    const de = this.arrastando();
    const para = this.alvo();
    if (!de || !para) return;
    evento.preventDefault();
    this.encerrarArraste();
    this.moverPergunta(de.gi, de.pi, para.gi, para.pi);
  }

  protected encerrarArraste(): void {
    this.arrastando.set(null);
    this.alvo.set(null);
  }

  private montarEntrada(): ParametrosEntrada {
    const v = this.form.getRawValue();
    const grupos: Grupo[] =
      v.metodologia === 'PENDENTE'
        ? []
        : (v.grupos as Grupo[]).map((g) => ({
            id: g.id.trim(),
            nome: g.nome.trim(),
            perguntas: g.perguntas.map((p) => ({
              id: p.id.trim(),
              texto: p.texto.trim(),
              obrigatoria: p.obrigatoria,
              peso: normalizarDecimal(p.peso)!,
              alternativas: p.alternativas.map((a) => ({
                id: a.id.trim(),
                texto: a.texto.trim(),
                valor: normalizarDecimal(a.valor)!,
              })),
            })),
          }));
    return {
      valorHectare: normalizarDecimal(v.valorHectare)!,
      percentual: percentualParaFracao(normalizarDecimal(v.percentual)!)!,
      metodologia: v.metodologia,
      grupos,
    };
  }

  protected async salvar(): Promise<void> {
    const projeto = this.projetoId();
    if (projeto === null) return;
    this.mensagem.set(null);
    this.falha.set(null);

    // Metodologia pendente: o questionário não é enviado, então não bloqueia a gravação.
    const pendente = this.form.controls.metodologia.value === 'PENDENTE';
    const invalido = pendente
      ? this.form.controls.valorHectare.invalid || this.form.controls.percentual.invalid
      : this.form.invalid;
    if (invalido) {
      this.form.markAllAsTouched();
      this.focarPrimeiroErro();
      return;
    }
    const entrada = this.montarEntrada();
    const erros = validarQuestionario(entrada.metodologia, entrada.grupos);
    this.errosQuestionario.set(erros);
    if (erros.length) {
      this.focar('#erros-questionario');
      return;
    }

    this.salvando.set(true);
    try {
      const salvo = await firstValueFrom(this.service.salvarParametros(projeto, entrada));
      this.atual.set(salvo);
      this.preencher(salvo);
      this.mensagem.set(`Parâmetros salvos. Versão ${salvo.versao} criada.`);
      this.focar('#mensagem-sucesso');
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
      this.focar('app-mensagem-erro [role="alert"]');
    } finally {
      this.salvando.set(false);
    }
  }

  private focarPrimeiroErro(): void {
    this.focar('input.ng-invalid, select.ng-invalid');
  }

  private focar(seletor: string): void {
    setTimeout(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>(seletor);
      if (!el) return;
      if (!el.matches('input, select, textarea, button')) el.setAttribute('tabindex', '-1');
      el.focus();
    });
  }
}
