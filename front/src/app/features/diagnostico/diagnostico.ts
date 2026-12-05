import {
  Component,
  ElementRef,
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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import { ComAlteracoesPendentes, avisarAoFecharAba } from '../../shared/alteracoes-pendentes';
import { idObrigatorio } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Grupo, Metodologia } from '../configuracao/configuracao.modelos';
import { normalizarGrupos, normalizarMetodologia } from '../configuracao/configuracao.regras';
import { Diagnostico as DiagnosticoDados, NOMES_STATUS, Resposta } from './diagnostico.modelos';
import {
  FilaSalvamento,
  editavel,
  lerRespostas,
  montarRespostas,
  naoSalvas,
  progresso,
} from './diagnostico.regras';
import { DiagnosticoService } from './diagnostico.service';
import { FalhaApoio } from '../../shared/falha-apoio';
import { DataPipe, DecimalBrPipe, InstantePipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina, Migalha } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

const MSG06 =
  'Não foi possível apurar. Solicite a configuração válida da metodologia e dos pesos ao administrador.';
const MSG07 = 'Responda às perguntas obrigatórias indicadas antes de concluir.';

/**
 * TL06 — diagnóstico ambiental (RF03/RF04; UC03/UC04). O técnico responde por grupos
 * com salvamento progressivo, conclui (apuração automática) e abre correções com motivo.
 * Gestor consulta. A pontuação nunca é digitada (RN02).
 */
@Component({
  selector: 'app-diagnostico',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    DataPipe,
    DecimalBrPipe,
    InstantePipe,
    Selo,
    Carregando,
    Vazio,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './diagnostico.html',
  styles: `
    .grupo-questionario {
      margin-top: 1rem;
    }
    .grupo-questionario h3 {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 1.05rem;
    }
    fieldset {
      border: 1px solid var(--borda);
      border-radius: var(--raio);
      padding: 0.75rem 1rem;
      margin: 0.75rem 0 0;
    }
    fieldset.pendente {
      border-color: var(--perigo);
    }
    legend {
      font-weight: 600;
      padding: 0 0.25rem;
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 2.75rem;
    }
    .opcao input {
      width: 1.25rem;
      height: 1.25rem;
    }
    .rodape-pergunta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
      font-size: 0.85rem;
    }
    .barra-estado {
      position: sticky;
      bottom: 0;
      background: var(--superficie);
      border-top: 1px solid var(--borda);
      padding: 0.75rem 0;
      margin-top: 1rem;
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
      justify-content: space-between;
    }
    .pontuacao {
      font-size: 1.75rem;
      font-weight: 700;
    }
  `,
})
export class Diagnostico implements ComAlteracoesPendentes {
  readonly id = input.required({ transform: idObrigatorio });

  private readonly service = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly nomesStatus = NOMES_STATUS;
  protected readonly ehTecnico = inject(AuthService).temPerfil('TECNICO');

  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );

  protected readonly diagnostico = signal<DiagnosticoDados | null>(null);
  protected readonly propriedade = signal<Propriedade | null>(null);
  protected readonly caminho = computed<Migalha[]>(() => {
    const p = this.propriedade();
    return [
      { rotulo: 'Propriedades', link: '/propriedades' },
      ...(p ? [{ rotulo: p.nome, link: ['/propriedades', p.id] }] : []),
    ];
  });
  protected readonly grupos = signal<Grupo[]>([]);
  protected readonly metodologia = signal<Metodologia>('PENDENTE');
  protected readonly falhaCarga = signal<FalhaExibivel | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly processando = signal(false);
  /** Destaca as obrigatórias sem resposta depois de uma tentativa de conclusão. */
  protected readonly mostrarPendencias = signal(false);

  /** Respostas exibidas na tela e as últimas confirmadas pela API. */
  protected readonly respostas = signal<Map<string, string>>(new Map());
  private readonly confirmadas = signal<Map<string, string>>(new Map());

  protected readonly fila = new FilaSalvamento<Resposta[]>(async (lista) => {
    const d = await firstValueFrom(this.service.responder(this.id(), lista));
    this.confirmadas.set(new Map(lista.map((r) => [r.perguntaId, r.alternativaId])));
    this.diagnostico.set(d);
  });

  protected readonly correcao = signal<{ motivo: string; tocado: boolean } | null>(null);

  protected readonly status = computed(() => this.diagnostico()?.status ?? 'RASCUNHO');
  protected readonly podeResponder = computed(
    () => this.ehTecnico && this.diagnostico() !== null && editavel(this.status()),
  );
  protected readonly progresso = computed(() => progresso(this.grupos(), this.respostas()));
  protected readonly naoSalvas = computed(() => naoSalvas(this.respostas(), this.confirmadas()));
  protected readonly pendentes = computed(
    () => new Set(this.progresso().pendentes.map((p) => p.perguntaId)),
  );
  protected readonly nomeProjeto = computed(() => {
    const id = this.diagnostico()?.projetoId;
    return this.projetos().find((p) => p.id === id)?.nome ?? (id ? `Projeto ${id}` : '—');
  });
  protected readonly memoria = computed(() => {
    try {
      const m = JSON.parse(this.diagnostico()?.memoriaJson ?? 'null');
      return m ? { parametroId: m.parametroId, revisao: m.revisao } : null;
    } catch {
      return null;
    }
  });
  protected readonly textoSalvamento = computed(() => {
    switch (this.fila.estado()) {
      case 'salvando':
      case 'pendente':
        return 'Salvando…';
      case 'erro':
        return `Não salvo (${this.naoSalvas().size} alteração(ões))`;
      default:
        return this.naoSalvas().size ? 'Não salvo' : 'Salvo';
    }
  });
  protected readonly falhaSalvamento = computed(() => {
    const e = this.fila.falha();
    return e ? interpretarErro(e) : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
  }

  temAlteracoesPendentes(): boolean {
    return this.fila.estado() !== 'salvo' || this.naoSalvas().size > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected aoFecharAba(evento: BeforeUnloadEvent): void {
    avisarAoFecharAba(this, evento);
  }

  private async carregar(id: number): Promise<void> {
    this.falhaCarga.set(null);
    try {
      const [d, q] = await Promise.all([
        firstValueFrom(this.service.consultar(id)),
        firstValueFrom(this.service.questionario(id)),
      ]);
      this.grupos.set(normalizarGrupos(q.configuracao));
      this.metodologia.set(normalizarMetodologia(q.configuracao));
      this.aplicar(d);
      this.propriedade.set(
        await firstValueFrom(this.cadastros.consultarPropriedade(d.propriedadeId)).catch(
          () => null,
        ),
      );
    } catch (erro) {
      this.falhaCarga.set(interpretarErro(erro));
    }
  }

  /** Sincroniza a tela com o registro do servidor, descartando o que não foi confirmado. */
  private aplicar(d: DiagnosticoDados): void {
    const salvas = lerRespostas(d.respostasJson);
    this.diagnostico.set(d);
    this.fila.reiniciar();
    this.confirmadas.set(salvas);
    this.respostas.set(new Map(salvas));
    this.mostrarPendencias.set(false);
  }

  protected escolher(perguntaId: string, alternativaId: string | null): void {
    if (!this.podeResponder()) return;
    const mapa = new Map(this.respostas());
    if (alternativaId === null) mapa.delete(perguntaId);
    else mapa.set(perguntaId, alternativaId);
    this.respostas.set(mapa);
    this.mensagem.set(null);
    this.fila.agendar(montarRespostas(this.grupos(), mapa));
  }

  protected respondidasNoGrupo(g: Grupo): number {
    const r = this.respostas();
    return g.perguntas.filter((p) => r.has(p.id)).length;
  }

  /** Envio explícito; também repete o último envio que falhou. */
  protected async salvarRascunho(): Promise<boolean> {
    if (this.naoSalvas().size && this.fila.estado() === 'salvo') {
      this.fila.agendar(montarRespostas(this.grupos(), this.respostas()));
    }
    const ok = await this.fila.descarregar();
    if (ok) this.mensagem.set('Rascunho salvo. Você pode continuar depois.');
    return ok;
  }

  protected async concluir(): Promise<void> {
    this.falha.set(null);
    this.mensagem.set(null);
    const pendentes = this.progresso().pendentes;
    if (pendentes.length) {
      this.mostrarPendencias.set(true);
      this.falha.set(this.falhaLocal('DIAGNOSTICO_INCOMPLETO', MSG07));
      this.focarPergunta(pendentes[0].perguntaId);
      return;
    }
    if (!(await this.salvarRascunho())) return;
    this.mensagem.set(null);
    await this.executar(
      () => this.service.concluir(this.id()),
      'Diagnóstico concluído e pontuação apurada.',
    );
  }

  protected async reapurar(): Promise<void> {
    this.falha.set(null);
    await this.executar(() => this.service.reapurar(this.id()), 'Pontuação reapurada.');
  }

  protected abrirFormCorrecao(): void {
    this.falha.set(null);
    this.mensagem.set(null);
    this.correcao.set({ motivo: '', tocado: false });
    setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLElement>('#motivoCorrecao')?.focus(),
    );
  }

  protected async confirmarCorrecao(): Promise<void> {
    const c = this.correcao();
    if (!c) return;
    const motivo = c.motivo.trim();
    if (!motivo || motivo.length > 2000) {
      this.correcao.set({ ...c, tocado: true });
      return;
    }
    const ok = await this.executar(
      () => this.service.abrirCorrecao(this.id(), motivo),
      'Correção aberta. A pontuação anterior foi invalidada; responda e conclua novamente.',
    );
    if (ok) this.correcao.set(null);
  }

  private async executar(
    operacao: () => ReturnType<DiagnosticoService['concluir']>,
    sucesso: string,
  ): Promise<boolean> {
    this.processando.set(true);
    try {
      this.aplicar(await firstValueFrom(operacao()));
      this.mensagem.set(sucesso);
      return true;
    } catch (erro) {
      const f = interpretarErro(erro);
      // Falha na apuração não apaga as respostas já confirmadas (CT54).
      if (f.codigo === 'METODOLOGIA_PENDENTE') this.falha.set({ ...f, mensagem: MSG06 });
      else if (f.codigo === 'DIAGNOSTICO_INCOMPLETO') {
        this.mostrarPendencias.set(true);
        this.falha.set({ ...f, mensagem: MSG07 });
      } else this.falha.set(f);
      return false;
    } finally {
      this.processando.set(false);
    }
  }

  private falhaLocal(codigo: string, mensagem: string): FalhaExibivel {
    return { status: 422, codigo, mensagem, campos: [], requisicaoId: null };
  }

  private focarPergunta(perguntaId: string): void {
    setTimeout(() => {
      const fs = this.host.nativeElement.querySelector<HTMLElement>(
        `fieldset[data-pergunta="${CSS.escape(perguntaId)}"]`,
      );
      fs?.scrollIntoView({ block: 'center' });
      fs?.querySelector<HTMLElement>('input')?.focus();
    });
  }
}
