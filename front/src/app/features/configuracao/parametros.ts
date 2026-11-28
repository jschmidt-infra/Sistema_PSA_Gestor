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
