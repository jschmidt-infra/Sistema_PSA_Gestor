import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { AuthService } from '../../core/auth/auth.service';
import { formatarArea, normalizarDecimal } from '../../shared/formatos';
import { idObrigatorio } from '../../shared/rotas';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Propriedade } from '../cadastros/cadastros.modelos';
import { CadastrosService } from '../cadastros/cadastros.service';
import { ParametroProjeto } from '../configuracao/configuracao.modelos';
import { fracaoParaPercentual } from '../configuracao/configuracao.regras';
import { ConfiguracaoService } from '../configuracao/configuracao.service';
import { Diagnostico } from '../diagnostico/diagnostico.modelos';
import { DiagnosticoService } from '../diagnostico/diagnostico.service';
import { CalculoPsa } from './calculo.modelos';
import { Memoria, detalharMemoria, validarArea } from './calculo.regras';
import { CalculoService } from './calculo.service';
import { CroquisPropriedade } from './croquis-propriedade';
import { carregarTodas } from '../../core/api/paginacao';
import { AreaPipe, DecimalBrPipe, InstantePipe, MoedaPipe } from '../../shared/pipes';
import { decimalBr } from '../../shared/decimal';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina, Migalha } from '../../shared/ui/cabecalho-pagina';
import { Aviso } from '../../shared/ui/aviso';

/**
 * TL07 — cálculo do valor anual do PSA (RF05/UC05) e croqui (RF07/US02).
 * Valor anual = (valor da terra/ha × percentual) × pontuação × área contratada (RN03).
 * O servidor calcula e preserva os valores usados; a tela só apresenta (RN05).
 */
@Component({
  selector: 'app-calculo-psa',
  imports: [
    FormsModule,
    RouterLink,
    MensagemErro,
    CroquisPropriedade,
    AreaPipe,
    DecimalBrPipe,
    InstantePipe,
    MoedaPipe,
    Carregando,
    Vazio,
    CabecalhoPagina,
    Aviso,
  ],
  templateUrl: './calculo-psa.html',
  styles: `
    .valor-anual {
      font-size: 1.75rem;
      font-weight: 700;
      margin: 0.25rem 0;
    }
    .formula {
      font-family: ui-monospace, monospace;
      overflow-wrap: anywhere;
    }
    tr.selecionado {
      background: var(--primaria-clara);
    }
  `,
})
export class CalculoPsaPagina {
  /** Identificador do diagnóstico. */
  readonly id = input.required({ transform: idObrigatorio });

  private readonly service = inject(CalculoService);
  private readonly diagnosticos = inject(DiagnosticoService);
  private readonly cadastros = inject(CadastrosService);
  private readonly configuracao = inject(ConfiguracaoService);
  private readonly auth = inject(AuthService);

  protected readonly podeCalcular = this.auth.temPerfil('GESTOR', 'TECNICO');
  protected readonly ehTecnico = this.auth.temPerfil('TECNICO');
  protected readonly ehGestor = this.auth.temPerfil('GESTOR');

  protected readonly diagnostico = signal<Diagnostico | null>(null);
  protected readonly propriedade = signal<Propriedade | null>(null);
  protected readonly caminho = computed<Migalha[]>(() => {
    const p = this.propriedade();
    return [
      { rotulo: 'Propriedades', link: '/propriedades' },
      ...(p ? [{ rotulo: p.nome, link: ['/propriedades', p.id] }] : []),
      { rotulo: 'Diagnóstico', link: ['/diagnosticos', this.id()] },
    ];
  });
  /** Valores monetários vigentes do projeto; null se ainda não configurados. */
  protected readonly parametros = signal<ParametroProjeto | null>(null);
  protected readonly calculos = signal<CalculoPsa[] | null>(null);
  protected readonly selecionado = signal<CalculoPsa | null>(null);

  protected readonly falhaCarga = signal<FalhaExibivel | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly calculando = signal(false);
  protected readonly tentou = signal(false);
  protected area = '';

  protected readonly apto = computed(() => {
    const d = this.diagnostico();
    return d?.status === 'CONCLUIDO' && d.pontuacao !== null;
  });
  protected readonly percentualVigente = computed(() =>
    this.percentual(this.parametros()?.percentual),
  );
  protected readonly memoria = computed<Memoria | null>(() =>
    detalharMemoria(this.selecionado()?.memoriaJson),
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.carregar(id));
    });
  }

  protected percentual(fracao: string | null | undefined): string {
    if (!fracao) return '—';
    return `${decimalBr(fracaoParaPercentual(fracao) ?? fracao)}%`;
  }

  protected erroArea(): string | null {
    const p = this.propriedade();
    if (!p) return null;
    const problema = validarArea(normalizarDecimal(this.area), p.areaTotal);
    // MSG08
    if (problema === 'excede' || problema === 'zero')
      return `A área contratada deve ser maior que zero e não exceder ${formatarArea(p.areaTotal)}.`;
    return problema ? 'Informe a área em hectares, com até 4 casas decimais.' : null;
  }

  private async carregar(id: number): Promise<void> {
    this.falhaCarga.set(null);
    try {
      const d = await firstValueFrom(this.diagnosticos.consultar(id));
      this.diagnostico.set(d);
      const [propriedade] = await Promise.all([
        firstValueFrom(this.cadastros.consultarPropriedade(d.propriedadeId)),
        this.carregarParametros(d.projetoId),
        this.carregarCalculos(id),
      ]);
      this.propriedade.set(propriedade);
    } catch (erro) {
      this.falhaCarga.set(interpretarErro(erro));
    }
  }

  private async carregarParametros(projetoId: number): Promise<void> {
    try {
      this.parametros.set(await firstValueFrom(this.configuracao.consultarParametros(projetoId)));
    } catch (erro) {
      if (!(erro instanceof HttpErrorResponse && erro.status === 404)) throw erro;
      this.parametros.set(null);
    }
  }

  private async carregarCalculos(diagnosticoId: number, destacar?: number): Promise<void> {
    const itens = await firstValueFrom(
      carregarTodas((page, size) => this.service.listarDoDiagnostico(diagnosticoId, page, size)),
    );
    this.calculos.set(itens);
    this.selecionado.set(itens.find((c) => c.id === destacar) ?? itens[0] ?? null);
  }

  protected selecionar(c: CalculoPsa): void {
    this.selecionado.set(c);
  }

  protected async calcular(): Promise<void> {
    this.tentou.set(true);
    this.falha.set(null);
    this.mensagem.set(null);
    if (this.erroArea() || !this.apto()) return;
    this.calculando.set(true);
    try {
      const criado = await firstValueFrom(
        this.service.calcular({
          diagnosticoId: this.id(),
          areaContratada: normalizarDecimal(this.area)!,
        }),
      );
      await this.carregarCalculos(this.id(), criado.id);
      this.mensagem.set(`Cálculo nº ${criado.id} registrado.`);
      this.tentou.set(false);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.calculando.set(false);
    }
  }
}
