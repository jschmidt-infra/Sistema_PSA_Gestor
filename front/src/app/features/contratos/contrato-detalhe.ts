import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import { salvarArquivo } from '../../shared/arquivos';
import {
  formatarArea,
  formatarData,
  formatarInstante,
  formatarMoeda,
  hoje,
} from '../../shared/formatos';
import { idObrigatorio } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Calculo } from '../diagnostico/diagnostico.modelos';
import { DiagnosticoService } from '../diagnostico/diagnostico.service';
import { avisoVencimento, Compromisso, Contrato, NOMES_STATUS_CONTRATO } from './contratos.modelos';
import { ContratosService } from './contratos.service';

/**
 * RF10/RF11 — documento, assinatura simulada e aprovação. A assinatura não é
 * pré-requisito automático da aprovação; a aprovação reserva o exercício inicial.
 */
@Component({
  selector: 'app-contrato-detalhe',
  imports: [FormsModule, RouterLink, MensagemErro],
  templateUrl: './contrato-detalhe.html',
})
export class ContratoDetalhe {
  readonly id = input.required({ transform: idObrigatorio });

  private readonly service = inject(ContratosService);
  private readonly diagnosticos = inject(DiagnosticoService);
  private readonly auth = inject(AuthService);

  protected readonly formatarData = formatarData;
  protected readonly formatarInstante = formatarInstante;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly formatarArea = formatarArea;
  protected readonly nomesStatus = NOMES_STATUS_CONTRATO;
  protected readonly ehGestor = this.auth.temPerfil('GESTOR');
  protected readonly hoje = hoje();

  protected readonly contrato = signal<Contrato | null>(null);
  protected readonly calculo = signal<Calculo | null>(null);
  protected readonly compromissos = signal<Compromisso[]>([]);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly painel = signal<'assinatura' | 'aprovacao' | null>(null);
  protected dataAssinatura = hoje();
  protected exercicio = new Date().getFullYear();

  protected readonly aviso = computed(() => {
    const c = this.contrato();
    return c ? avisoVencimento(c) : null;
  });
  protected readonly rascunho = computed(() => this.contrato()?.status === 'RASCUNHO');

  constructor() {
    const estado = inject(Router).currentNavigation()?.extras.state;
    if (estado?.['mensagem']) this.mensagem.set(String(estado['mensagem']));
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
  }

  private async carregar(id: number): Promise<void> {
    this.falha.set(null);
    try {
      const c = await firstValueFrom(this.service.consultar(id));
      this.contrato.set(c);
      // O exercício inicial corresponde ao ano de início da vigência.
      this.exercicio = Number(c.inicio.slice(0, 4));
      this.calculo.set(await firstValueFrom(this.diagnosticos.consultarCalculo(c.calculoId)));
      if (this.ehGestor && c.status === 'APROVADO') {
        this.compromissos.set((await firstValueFrom(this.service.compromissos(id))).items);
      }
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  private async executar(acao: Observable<unknown>, sucesso: string): Promise<void> {
    this.ocupado.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    try {
      await firstValueFrom(acao);
      this.painel.set(null);
      await this.carregar(this.id());
      this.mensagem.set(sucesso);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.ocupado.set(false);
    }
  }

  protected gerarDocumento(): Promise<void> {
    return this.executar(
      this.service.gerarDocumento(this.id()),
      'Documento gerado. Ele já pode ser baixado.',
    );
  }

  protected registrarAssinatura(): Promise<void> {
    return this.executar(
      this.service.registrarAssinatura(this.id(), this.dataAssinatura),
      'Assinatura simulada registrada.',
    );
  }

  protected aprovar(): Promise<void> {
    return this.executar(
      this.service.aprovar(this.id(), this.exercicio),
      `Contrato aprovado e valor do exercício ${this.exercicio} reservado.`,
    );
  }

  protected async baixar(): Promise<void> {
    const c = this.contrato();
    if (!c) return;
    this.ocupado.set(true);
    this.falha.set(null);
    try {
      salvarArquivo(
        await firstValueFrom(this.service.baixarDocumento(c.id)),
        `contrato-${c.id}.pdf`,
      );
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}
