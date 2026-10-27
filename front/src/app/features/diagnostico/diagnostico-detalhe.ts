import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import {
  formatarArea,
  formatarData,
  formatarInstante,
  formatarPontuacao,
  normalizarDecimal,
} from '../../shared/formatos';
import { idObrigatorio } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import {
  Diagnostico,
  lerRespostas,
  NOMES_STATUS_DIAGNOSTICO,
  Questionario,
  Resposta,
} from './diagnostico.modelos';
import { DiagnosticoService } from './diagnostico.service';

/**
 * RF04–RF07 — preenchimento do questionário por grupos com salvamento progressivo,
 * conclusão, correção e cálculo do incentivo. Só o técnico responde; o gestor consulta
 * e pode calcular a partir de um diagnóstico concluído.
 */
@Component({
  selector: 'app-diagnostico-detalhe',
  imports: [FormsModule, RouterLink, MensagemErro],
  templateUrl: './diagnostico-detalhe.html',
  styleUrl: './diagnostico-detalhe.scss',
})
export class DiagnosticoDetalhe {
  readonly id = input.required({ transform: idObrigatorio });

  private readonly service = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly formatarData = formatarData;
  protected readonly formatarInstante = formatarInstante;
  protected readonly formatarPontuacao = formatarPontuacao;
  protected readonly formatarArea = formatarArea;
  protected readonly nomesStatus = NOMES_STATUS_DIAGNOSTICO;
  protected readonly ehTecnico = this.auth.temPerfil('TECNICO');

  protected readonly diagnostico = signal<Diagnostico | null>(null);
  protected readonly questionario = signal<Questionario | null>(null);
  protected readonly propriedade = signal<Propriedade | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  /** Respostas em edição (perguntaId → alternativaId) e a última versão gravada na API. */
  protected readonly respostas = signal<Record<string, string>>({});
  private readonly salvas = signal('{}');
  protected readonly grupoAtual = signal(0);

  protected readonly corrigindo = signal(false);
  protected motivo = '';
  protected areaContratada = '';

  protected readonly grupos = computed(() => this.questionario()?.configuracao.grupos ?? []);
  protected readonly grupo = computed(() => this.grupos()[this.grupoAtual()] ?? null);
  protected readonly editavel = computed(
    () => this.ehTecnico && !!this.diagnostico() && this.diagnostico()!.status !== 'CONCLUIDO',
  );
  protected readonly alterado = computed(
    () => JSON.stringify(this.ordenar(this.respostas())) !== this.salvas(),
  );
  protected readonly perguntas = computed(() => this.grupos().flatMap((g) => g.perguntas));
  protected readonly respondidas = computed(
    () => this.perguntas().filter((p) => this.respostas()[p.id]).length,
  );
  protected readonly obrigatoriasPendentes = computed(() =>
    this.perguntas().filter((p) => p.obrigatoria && !this.respostas()[p.id]),
  );
  protected readonly metodologiaPendente = computed(
    () => this.questionario()?.configuracao.metodologia === 'PENDENTE',
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
  }

  private async carregar(id: number): Promise<void> {
    this.falha.set(null);
    try {
      const d = await firstValueFrom(this.service.consultar(id));
      this.aplicar(d);
      const [q, p] = await Promise.all([
        firstValueFrom(this.service.questionario(id)),
        firstValueFrom(this.cadastros.consultarPropriedade(d.propriedadeId)),
      ]);
      this.questionario.set(q);
      this.propriedade.set(p);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  private aplicar(d: Diagnostico): void {
    this.diagnostico.set(d);
    const mapa: Record<string, string> = {};
    for (const r of lerRespostas(d.respostasJson)) mapa[r.perguntaId] = r.alternativaId;
    this.respostas.set(mapa);
    this.salvas.set(JSON.stringify(this.ordenar(mapa)));
  }

  private ordenar(mapa: Record<string, string>): [string, string][] {
    return Object.entries(mapa).sort(([a], [b]) => a.localeCompare(b));
  }

  private lista(): Resposta[] {
    return Object.entries(this.respostas()).map(([perguntaId, alternativaId]) => ({
      perguntaId,
      alternativaId,
    }));
  }

  protected responder(perguntaId: string, alternativaId: string): void {
    this.respostas.update((r) => ({ ...r, [perguntaId]: alternativaId }));
  }

  protected limpar(perguntaId: string): void {
    this.respostas.update((r) => {
      const copia = { ...r };
      delete copia[perguntaId];
      return copia;
    });
  }

  protected respondidasNoGrupo(indice: number): number {
    const g = this.grupos()[indice];
    return g ? g.perguntas.filter((p) => this.respostas()[p.id]).length : 0;
  }

  protected textoDaResposta(perguntaId: string): string {
    const alternativaId = this.respostas()[perguntaId];
    const pergunta = this.perguntas().find((p) => p.id === perguntaId);
    return pergunta?.alternativas.find((a) => a.id === alternativaId)?.texto ?? 'Sem resposta';
  }

  protected irPara(indice: number): void {
    this.grupoAtual.set(indice);
    this.mensagem.set(null);
  }

  /** Grava o conjunto completo de respostas; a API substitui o que estava salvo. */
  protected async salvar(avancar = false): Promise<boolean> {
    const d = this.diagnostico();
    if (!d) return false;
    this.ocupado.set(true);
    this.falha.set(null);
    try {
      this.aplicar(await firstValueFrom(this.service.salvarRespostas(d.id, this.lista())));
      this.mensagem.set('Respostas salvas.');
      if (avancar && this.grupoAtual() < this.grupos().length - 1) {
        this.grupoAtual.update((i) => i + 1);
      }
      return true;
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async concluir(): Promise<void> {
    const d = this.diagnostico();
    if (!d) return;
    if (this.alterado() && !(await this.salvar())) return;
    await this.executar(this.service.concluir(d.id), 'Diagnóstico concluído e apurado.');
  }

  protected async reapurar(): Promise<void> {
    const d = this.diagnostico();
    if (d) await this.executar(this.service.reapurar(d.id), 'Pontuação reapurada.');
  }

  protected async abrirCorrecao(): Promise<void> {
    const d = this.diagnostico();
    const motivo = this.motivo.trim();
    if (!d || !motivo) return;
    const ok = await this.executar(
      this.service.abrirCorrecao(d.id, motivo),
      'Correção aberta. Ajuste as respostas e conclua novamente.',
    );
    if (ok) {
      this.corrigindo.set(false);
      this.motivo = '';
    }
  }

  private async executar(
    acao: ReturnType<DiagnosticoService['concluir']>,
    sucesso: string,
  ): Promise<boolean> {
    this.ocupado.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      this.aplicar(await firstValueFrom(acao));
      this.mensagem.set(sucesso);
      return true;
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async calcular(): Promise<void> {
    const d = this.diagnostico();
    const area = normalizarDecimal(this.areaContratada);
    if (!d || !area) return;
    this.ocupado.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      const { id } = await firstValueFrom(
        this.service.calcular({ diagnosticoId: d.id, areaContratada: area }),
      );
      await this.router.navigate(['/calculos', id]);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}
