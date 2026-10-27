import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import {
  formatarInstante,
  formatarMoeda,
  formatarPercentual,
  normalizarDecimal,
  VALOR_MONETARIO,
} from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  Alternativa,
  GRUPO_LEGADO,
  Grupo,
  lerConfiguracao,
  nomeMetodologia,
  NOMES_METODOLOGIA,
  ParametroProjeto,
  ParametrosEntrada,
  Pergunta,
} from './configuracao.modelos';
import { ConfiguracaoService } from './configuracao.service';
import { problemasDoQuestionario, somaDosPesos } from './questionario';

type AlternativaForm = FormGroup<{
  id: FormControl<string>;
  texto: FormControl<string>;
  valor: FormControl<string>;
}>;
type PerguntaForm = FormGroup<{
  id: FormControl<string>;
  texto: FormControl<string>;
  obrigatoria: FormControl<boolean>;
  peso: FormControl<string>;
  alternativas: FormArray<AlternativaForm>;
}>;
type GrupoForm = FormGroup<{
  id: FormControl<string>;
  nome: FormControl<string>;
  perguntas: FormArray<PerguntaForm>;
}>;

const DECIMAL = /^\d+([.,]\d+)?$/;
const IDENTIFICADOR = /^[A-Za-z0-9_-]{1,60}$/;

/**
 * RF03 / UC03 — parâmetros versionados do projeto. Cada gravação cria uma versão;
 * diagnósticos existentes continuam usando a versão fixada na criação.
 */
@Component({
  selector: 'app-parametros',
  imports: [ReactiveFormsModule, MensagemErro],
  templateUrl: './parametros.html',
  styleUrl: './parametros.scss',
})
export class Parametros {
  private readonly service = inject(ConfiguracaoService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarPercentual = formatarPercentual;
  protected readonly formatarInstante = formatarInstante;
  protected readonly nomesMetodologia = NOMES_METODOLOGIA;
  protected readonly nomeMetodologia = nomeMetodologia;

  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly projetoId = signal<number | null>(null);
  protected readonly vigente = signal<ParametroProjeto | null>(null);
  protected readonly semVersao = signal(false);
  protected readonly editando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly tentouSalvar = signal(false);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);

  protected readonly configuracaoVigente = computed(() => {
    const v = this.vigente();
    if (!v) return null;
    try {
      return lerConfiguracao(v.configuracaoJson);
    } catch {
      return null;
    }
  });

  protected readonly form = this.fb.group({
    valorHectare: ['', [Validators.required, Validators.pattern(VALOR_MONETARIO)]],
    percentual: ['', [Validators.required, Validators.pattern(DECIMAL)]],
    metodologia: ['DEMONSTRACAO_SOMA_PONDERADA', Validators.required],
    grupos: this.fb.array<GrupoForm>([]),
  });

  /** Incrementado a cada alteração do formulário, para recalcular os avisos. */
  private readonly alteracoes = signal(0);
  private readonly valor = computed(() => {
    this.alteracoes();
    return this.entrada();
  });
  protected readonly pendente = computed(() => this.valor().metodologia === 'PENDENTE');
  protected readonly soma = computed(() => somaDosPesos(this.valor()));
  protected readonly problemas = computed(() => problemasDoQuestionario(this.valor()));
  protected readonly totalPerguntas = computed(() =>
    this.valor().grupos.reduce((t, g) => t + g.perguntas.length, 0),
  );

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.alteracoes.update((n) => n + 1));
  }

  protected get grupos(): FormArray<GrupoForm> {
    return this.form.controls.grupos;
  }

  protected async selecionarProjeto(valor: string): Promise<void> {
    this.projetoId.set(Number(valor) || null);
    this.editando.set(false);
    this.mensagem.set(null);
    await this.carregar();
  }

  private async carregar(): Promise<void> {
    const id = this.projetoId();
    this.vigente.set(null);
    this.semVersao.set(false);
    this.falha.set(null);
    if (!id) return;
    try {
      this.vigente.set(await firstValueFrom(this.service.parametros(id)));
    } catch (erro) {
      if (erro instanceof HttpErrorResponse && erro.status === 404) this.semVersao.set(true);
      else this.falha.set(interpretarErro(erro));
    }
  }

  /** Abre o editor partindo da versão vigente, para que só as mudanças precisem ser feitas. */
  protected novaVersao(): void {
    const atual = this.configuracaoVigente();
    this.grupos.clear({ emitEvent: false });
    this.form.reset({
      valorHectare: atual?.valorHectare ?? '',
      percentual: atual?.percentual ?? '',
      metodologia: atual?.metodologia || 'DEMONSTRACAO_SOMA_PONDERADA',
    });
    for (const g of atual?.grupos ?? []) {
      // O grupo de compatibilidade é reservado: o administrador precisa reclassificar.
      this.grupos.push(this.criarGrupo(g.id === GRUPO_LEGADO ? { ...g, id: '', nome: '' } : g));
    }
    this.mensagem.set(null);
    this.tentouSalvar.set(false);
    this.editando.set(true);
  }

  protected cancelar(): void {
    this.editando.set(false);
    this.falha.set(null);
  }

  // Construção do formulário

  private criarGrupo(g?: Grupo): GrupoForm {
    const id = g?.id ?? this.proximoId('grupo', this.idsDeGrupos());
    return this.fb.group({
      id: [id, [Validators.required, Validators.pattern(IDENTIFICADOR)]],
      nome: [g?.nome ?? '', [Validators.required, Validators.maxLength(200)]],
      perguntas: this.fb.array<PerguntaForm>(
        (g?.perguntas ?? []).map((p) => this.criarPergunta(p)),
      ),
    });
  }

  private criarPergunta(p?: Pergunta): PerguntaForm {
    const id = p?.id ?? this.proximoId('p', this.idsDePerguntas());
    return this.fb.group({
      id: [id, [Validators.required, Validators.pattern(IDENTIFICADOR)]],
      texto: [p?.texto ?? '', [Validators.required, Validators.maxLength(500)]],
      obrigatoria: [p?.obrigatoria ?? true],
      peso: [p?.peso ?? '', [Validators.required, Validators.pattern(DECIMAL)]],
      alternativas: this.fb.array<AlternativaForm>(
        (p?.alternativas ?? this.alternativasPadrao()).map((a) => this.criarAlternativa(a)),
      ),
    });
  }

  private criarAlternativa(a?: Alternativa, existentes: string[] = []): AlternativaForm {
    const id = a?.id ?? this.proximoId('a', existentes);
    return this.fb.group({
      id: [id, [Validators.required, Validators.pattern(IDENTIFICADOR)]],
      texto: [a?.texto ?? '', [Validators.required, Validators.maxLength(300)]],
      valor: [a?.valor ?? '', [Validators.required, Validators.pattern(DECIMAL)]],
    });
  }

  private alternativasPadrao(): Alternativa[] {
    return [
      { id: 'a1', texto: 'Atende', valor: '1' },
      { id: 'a2', texto: 'Não atende', valor: '0' },
    ];
  }

  private idsDeGrupos(): string[] {
    return this.grupos.controls.map((g) => g.controls.id.value);
  }

  private idsDePerguntas(): string[] {
    return this.grupos.controls.flatMap((g) =>
      g.controls.perguntas.controls.map((p) => p.controls.id.value),
    );
  }

  private proximoId(prefixo: string, existentes: string[]): string {
    let n = existentes.length + 1;
    while (existentes.includes(`${prefixo}${n}`)) n++;
    return `${prefixo}${n}`;
  }

  // Ações do editor

  protected adicionarGrupo(): void {
    const g = this.criarGrupo();
    // Criada depois de o grupo existir no array, para numerar a pergunta sem repetir IDs.
    this.grupos.push(g);
    g.controls.perguntas.push(this.criarPergunta());
  }

  protected adicionarPergunta(g: GrupoForm): void {
    g.controls.perguntas.push(this.criarPergunta());
  }

  protected adicionarAlternativa(p: PerguntaForm): void {
    const ids = p.controls.alternativas.controls.map((a) => a.controls.id.value);
    p.controls.alternativas.push(this.criarAlternativa(undefined, ids));
  }

  protected remover(lista: FormArray, indice: number): void {
    lista.removeAt(indice);
  }

  protected mover(lista: FormArray, indice: number, delta: number): void {
    const destino = indice + delta;
    if (destino < 0 || destino >= lista.length) return;
    const item = lista.at(indice);
    lista.removeAt(indice, { emitEvent: false });
    lista.insert(destino, item);
  }

  // Envio

  private entrada(): ParametrosEntrada {
    const v = this.form.getRawValue();
    const dec = (s: string) => normalizarDecimal(s) ?? '';
    return {
      valorHectare: dec(v.valorHectare),
      percentual: dec(v.percentual),
      metodologia: v.metodologia,
      grupos:
        v.metodologia === 'PENDENTE'
          ? []
          : v.grupos.map((g) => ({
              id: g.id.trim(),
              nome: g.nome.trim(),
              perguntas: g.perguntas.map((p) => ({
                id: p.id.trim(),
                texto: p.texto.trim(),
                obrigatoria: p.obrigatoria,
                peso: dec(p.peso),
                alternativas: p.alternativas.map((a) => ({
                  id: a.id.trim(),
                  texto: a.texto.trim(),
                  valor: dec(a.valor),
                })),
              })),
            })),
    };
  }

  protected async salvar(): Promise<void> {
    const projetoId = this.projetoId();
    if (!projetoId) return;
    this.tentouSalvar.set(true);
    const { valorHectare, percentual, metodologia } = this.form.controls;
    const basicosInvalidos = [valorHectare, percentual, metodologia].some((c) => c.invalid);
    const gruposInvalidos = !this.pendente() && this.grupos.invalid;
    if (basicosInvalidos || gruposInvalidos || this.problemas().length) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const salvo = await firstValueFrom(this.service.criarVersao(projetoId, this.entrada()));
      this.vigente.set(salvo);
      this.semVersao.set(false);
      this.editando.set(false);
      this.mensagem.set(`Versão ${salvo.versao} criada. Novos diagnósticos passam a usá-la.`);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.salvando.set(false);
    }
  }
}
