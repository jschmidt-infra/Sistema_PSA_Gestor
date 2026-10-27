import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import {
  formatarData,
  formatarMoeda,
  hoje,
  normalizarDecimal,
  VALOR_MONETARIO,
  vazioParaNulo,
} from '../../shared/formatos';
import { idOpcional } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { CadastrosService } from '../cadastros/cadastros.service';
import { Compromisso, Contrato } from '../contratos/contratos.modelos';
import { ContratosService } from '../contratos/contratos.service';
import {
  FiltroPagamentos,
  novaChaveOperacao,
  Pagamento,
  PagamentoEntrada,
} from './financeiro.modelos';
import { FinanceiroService } from './financeiro.service';

function filtroVazio(): FiltroPagamentos {
  return {
    projetoId: null,
    contratoId: null,
    dataInicio: null,
    dataFim: null,
    chaveOperacao: null,
  };
}

/** Falhas em que o pagamento pode ter sido gravado sem que a resposta chegasse. */
export function resultadoIncerto(erro: unknown): boolean {
  return erro instanceof HttpErrorResponse && [0, 502, 503, 504].includes(erro.status);
}

/**
 * RF13/RF14 — pagamentos parciais com idempotência. Cada operação lógica tem uma
 * chaveOperacao; se o resultado for incerto, os dados ficam travados e o reenvio usa a
 * mesma chave, para que a API devolva o registro existente em vez de duplicá-lo.
 */
@Component({
  selector: 'app-pagamentos',
  imports: [FormsModule, ReactiveFormsModule, RouterLink, MensagemErro, Paginacao],
  templateUrl: './pagamentos.html',
})
export class Pagamentos {
  readonly contratoId = input(undefined, { transform: idOpcional });
  readonly compromissoId = input(undefined, { transform: idOpcional });
  readonly novo = input(undefined, { transform: idOpcional });

  private readonly service = inject(FinanceiroService);
  private readonly contratos = inject(ContratosService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formatarData = formatarData;
  protected readonly formatarMoeda = formatarMoeda;
  protected readonly hoje = hoje();
  protected readonly tamanho = 20;
  protected readonly projetos = toSignal(
    inject(CadastrosService)
      .projetos()
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  // Consulta
  protected filtro: FiltroPagamentos = filtroVazio();
  protected readonly pagina = signal<Pagina<Pagamento> | null>(null);
  protected readonly falhaLista = signal<FalhaExibivel | null>(null);

  // Registro
  protected readonly registrando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly incerto = signal(false);
  protected readonly chave = signal(novaChaveOperacao());
  protected readonly contrato = signal<Contrato | null>(null);
  protected readonly compromissos = signal<Compromisso[]>([]);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);

  protected readonly form = this.fb.group({
    contratoId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    compromissoId: this.fb.control<number | null>(null, Validators.required),
    valor: ['', [Validators.required, Validators.pattern(VALOR_MONETARIO)]],
    dataPagamento: [hoje(), Validators.required],
    referencia: ['', [Validators.required, Validators.maxLength(100)]],
    observacao: ['', Validators.maxLength(2000)],
  });

  constructor() {
    effect(() => {
      const contratoId = this.contratoId();
      const compromissoId = this.compromissoId();
      const novo = this.novo();
      untracked(() => void this.iniciar(contratoId, compromissoId, !!novo));
    });
  }

  private async iniciar(contratoId?: number, compromissoId?: number, novo = false): Promise<void> {
    this.filtro.contratoId = contratoId ?? null;
    await this.carregar(0);
    if (novo && contratoId) {
      this.abrir();
      this.form.controls.contratoId.setValue(contratoId);
      await this.carregarContrato(compromissoId);
    }
  }

  // Consulta

  protected filtrar(): void {
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    this.falhaLista.set(null);
    try {
      this.pagina.set(
        await firstValueFrom(this.service.listarPagamentos(this.filtro, page, this.tamanho)),
      );
    } catch (erro) {
      this.falhaLista.set(interpretarErro(erro));
    }
  }

  /** Mostra na lista o que foi gravado com a chave da operação em andamento. */
  protected conferirPelaChave(): void {
    this.filtro = { ...filtroVazio(), chaveOperacao: this.chave() };
    void this.carregar(0);
  }

  // Registro

  protected abrir(): void {
    this.form.enable();
    this.form.reset({ dataPagamento: hoje(), valor: '', referencia: '', observacao: '' });
    this.contrato.set(null);
    this.compromissos.set([]);
    this.chave.set(novaChaveOperacao());
    this.incerto.set(false);
    this.falha.set(null);
    this.mensagem.set(null);
    this.registrando.set(true);
  }

  protected fechar(): void {
    this.registrando.set(false);
    this.falha.set(null);
  }

  /** O pagamento exige contrato aprovado; o projeto vem do próprio contrato. */
  protected async carregarContrato(compromissoId?: number): Promise<void> {
    const id = this.form.controls.contratoId.value;
    this.contrato.set(null);
    this.compromissos.set([]);
    this.form.controls.compromissoId.setValue(null);
    if (!id) return;
    this.falha.set(null);
    try {
      const contrato = await firstValueFrom(this.contratos.consultar(id));
      this.contrato.set(contrato);
      if (contrato.status !== 'APROVADO') return;
      const lista = (await firstValueFrom(this.contratos.compromissos(id))).items;
      this.compromissos.set(lista);
      const escolhido =
        lista.find((c) => c.id === compromissoId) ?? (lista.length === 1 ? lista[0] : null);
      this.form.controls.compromissoId.setValue(escolhido?.id ?? null);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected async enviar(): Promise<void> {
    const contrato = this.contrato();
    if (!this.incerto() && (this.form.invalid || !contrato || contrato.status !== 'APROVADO')) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const entrada: PagamentoEntrada = {
      compromissoId: v.compromissoId!,
      projetoId: contrato!.projetoId,
      valor: normalizarDecimal(v.valor) ?? '',
      dataPagamento: v.dataPagamento,
      referencia: v.referencia.trim(),
      chaveOperacao: this.chave(),
      observacao: vazioParaNulo(v.observacao),
    };
    this.enviando.set(true);
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(this.service.registrarPagamento(entrada));
      const pagamento = resposta.body!;
      this.mensagem.set(
        resposta.status === 200
          ? `Este pagamento já estava registrado (nº ${pagamento.id}); nada foi duplicado.`
          : `Pagamento nº ${pagamento.id} de ${formatarMoeda(pagamento.valor)} registrado.`,
      );
      this.registrando.set(false);
      this.incerto.set(false);
      this.form.enable();
      this.filtro = { ...filtroVazio(), contratoId: pagamento.contratoId };
      await this.carregar(0);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
      if (resultadoIncerto(erro)) {
        // Mesma operação lógica: dados e chave preservados para o reenvio.
        this.incerto.set(true);
        this.form.disable();
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Só após conferir pela chave que nada foi gravado: libera os dados com nova chave. */
  protected abandonar(): void {
    if (
      !confirm(
        'Confira na lista, pela chave da operação, que o pagamento não foi registrado. Iniciar uma nova operação?',
      )
    )
      return;
    this.incerto.set(false);
    this.chave.set(novaChaveOperacao());
    this.form.enable();
    this.falha.set(null);
  }
}
