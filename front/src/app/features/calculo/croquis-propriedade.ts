import {
  Component,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { formatarArea, normalizarDecimal, vazioParaNulo } from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { ARQUIVO_CROQUI, Croqui } from './calculo.modelos';
import { compararDecimais, decimalBr } from '../../shared/decimal';
import { formatarTamanho, validarArea, validarArquivo } from './calculo.regras';
import { CalculoService } from './calculo.service';
import { carregarTodas } from '../../core/api/paginacao';
import { AreaPipe, InstantePipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { Aviso } from '../../shared/ui/aviso';

const MENSAGENS_ARQUIVO = {
  tipo: 'Envie um arquivo PDF, PNG ou JPEG.',
  tamanho: 'O arquivo deve ter no máximo 10 MiB.',
  vazio: 'O arquivo está vazio.',
} as const;

/**
 * US02 / RF07 — croquis da propriedade: registro simplificado por arquivo e área de PSA,
 * sem validação geoespacial (RN06). Só o técnico envia ou substitui.
 */
@Component({
  selector: 'app-croquis-propriedade',
  imports: [FormsModule, MensagemErro, AreaPipe, InstantePipe, Selo, Carregando, Vazio, Aviso],
  template: `
    <div class="cartao">
      <div class="cartao-cabecalho">
        <h2>Croquis</h2>
        @if (podeEditar() && modo() === null) {
          <button type="button" class="botao secundario pequeno" (click)="abrir(null)">
            Enviar croqui
          </button>
        }
      </div>
      @if (mensagem()) {
        <app-aviso tipo="sucesso">{{ mensagem() }}</app-aviso>
      }
      <app-mensagem-erro [falha]="falha()" />

      @if (modo() !== null) {
        <form class="painel-form" (ngSubmit)="enviar()" novalidate>
          <h3>{{ modo() === 0 ? 'Novo croqui' : 'Substituir croqui' }}</h3>
          @if (modo() !== 0) {
            <p class="ajuda">
              O arquivo anterior será substituído. Croquis usados em contrato aprovado não podem ser
              alterados.
            </p>
          }
          <div class="formulario">
            <div class="campo">
              <label for="croquiArquivo" class="obrigatorio">Arquivo</label>
              <input
                #arquivo
                id="croquiArquivo"
                type="file"
                [accept]="extensoes"
                (change)="escolherArquivo(arquivo.files)"
                aria-describedby="ajuda-arquivo"
              />
              <span id="ajuda-arquivo" class="ajuda">PDF, PNG ou JPEG, até 10 MiB.</span>
              @if (tentou() && erroArquivo()) {
                <span class="erro-campo">{{ erroArquivo() }}</span>
              }
            </div>
            <div class="campo">
              <label for="croquiArea" class="obrigatorio">Área destinada ao PSA (ha)</label>
              <input
                id="croquiArea"
                inputmode="decimal"
                name="areaPsa"
                [(ngModel)]="area"
                aria-describedby="ajuda-area-croqui"
              />
              <span id="ajuda-area-croqui" class="ajuda"
                >Área total da propriedade: {{ areaTotal() | area }}. Para o contrato, deve ser
                igual à área contratada do cálculo.</span
              >
              @if (tentou() && erroArea()) {
                <span class="erro-campo">{{ erroArea() }}</span>
              }
            </div>
            <div class="campo largo">
              <label for="croquiObs">Observações</label>
              <textarea
                id="croquiObs"
                name="observacoes"
                maxlength="5000"
                [(ngModel)]="observacoes"
              ></textarea>
            </div>
          </div>
          <div class="acoes">
            <button type="submit" class="botao" [disabled]="enviando()">
              {{ enviando() ? 'Enviando…' : 'Enviar' }}
            </button>
            <button
              type="button"
              class="botao secundario"
              (click)="modo.set(null)"
              [disabled]="enviando()"
            >
              Cancelar
            </button>
          </div>
        </form>
      }

      @if (croquis() === null) {
        <app-carregando />
      } @else if (croquis()!.length === 0) {
        <app-vazio
          >Nenhum croqui registrado. O croqui é obrigatório para gerar o contrato.</app-vazio
        >
      } @else {
        <div class="tabela-envoltorio">
          <table class="tabela">
            <thead>
              <tr>
                <th>Arquivo</th>
                <th class="numero">Área de PSA</th>
                <th>Enviado em</th>
                <th>Observações</th>
                <th><span class="visualmente-oculto">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              @for (c of croquis(); track c.id) {
                <tr>
                  <td data-rotulo="Arquivo">
                    {{ c.nomeOriginal }}
                    <span class="ajuda">({{ formatarTamanho(c.tamanho) }})</span>
                  </td>
                  <td data-rotulo="Área de PSA" class="numero">
                    {{ c.areaPsa | area }}
                    @if (areaReferencia(); as ref) {
                      @if (compararDecimais(c.areaPsa, ref) === 0) {
                        <app-selo tom="ok">igual ao cálculo</app-selo>
                      }
                    }
                  </td>
                  <td data-rotulo="Enviado em">{{ c.criadoEm | instante }}</td>
                  <td data-rotulo="Observações">{{ c.observacoes ?? '—' }}</td>
                  <td>
                    <div class="acoes" style="margin: 0">
                      <a class="botao secundario pequeno" [href]="url(c.id)" download>Baixar</a>
                      @if (podeEditar() && modo() === null) {
                        <button type="button" class="botao secundario pequeno" (click)="abrir(c)">
                          Substituir
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class CroquisPropriedade {
  readonly propriedadeId = input.required<number>();
  readonly areaTotal = input.required<string>();
  readonly podeEditar = input(false);
  /** Área do cálculo em uso, para indicar croquis compatíveis com o contrato (RN06). */
  readonly areaReferencia = input<string | null>(null);

  private readonly service = inject(CalculoService);
  private readonly campoArquivo = viewChild<ElementRef<HTMLInputElement>>('arquivo');

  protected readonly formatarTamanho = formatarTamanho;
  protected readonly compararDecimais = compararDecimais;
  protected readonly extensoes = ARQUIVO_CROQUI.extensoes;

  protected readonly croquis = signal<Croqui[] | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  /** null: fechado; 0: novo; id: substituição. */
  protected readonly modo = signal<number | null>(null);
  protected readonly enviando = signal(false);
  protected readonly tentou = signal(false);
  protected readonly erroArquivo = signal<string | null>(null);
  protected readonly erroArea = signal<string | null>(null);

  private arquivoEscolhido: File | null = null;
  protected area = '';
  protected observacoes = '';

  constructor() {
    effect(() => {
      const id = this.propriedadeId();
      untracked(() => void this.carregar(id));
    });
  }

  protected url(id: number): string {
    return this.service.urlArquivo(id);
  }

  private async carregar(id: number): Promise<void> {
    try {
      this.croquis.set(
        await firstValueFrom(
          carregarTodas((page, size) => this.service.listarCroquis(id, page, size)),
        ),
      );
    } catch (erro) {
      this.croquis.set([]);
      this.falha.set(interpretarErro(erro));
    }
  }

  protected abrir(c: Croqui | null): void {
    this.modo.set(c ? c.id : 0);
    this.area = c ? decimalBr(c.areaPsa) : '';
    this.observacoes = c?.observacoes ?? '';
    this.arquivoEscolhido = null;
    this.tentou.set(false);
    this.falha.set(null);
    this.mensagem.set(null);
    this.validar();
    setTimeout(() => this.campoArquivo()?.nativeElement.focus());
  }

  protected escolherArquivo(arquivos: FileList | null): void {
    this.arquivoEscolhido = arquivos?.[0] ?? null;
    this.validar();
  }

  private validar(): boolean {
    const a = this.arquivoEscolhido;
    const problemaArquivo = a ? validarArquivo(a) : null;
    this.erroArquivo.set(
      !a
        ? 'Selecione o arquivo do croqui.'
        : problemaArquivo
          ? MENSAGENS_ARQUIVO[problemaArquivo]
          : null,
    );
    const problemaArea = validarArea(normalizarDecimal(this.area), this.areaTotal());
    this.erroArea.set(
      problemaArea === 'excede'
        ? `A área não pode exceder ${formatarArea(this.areaTotal())}.`
        : problemaArea
          ? 'Informe uma área maior que zero, com até 4 casas decimais.'
          : null,
    );
    return !this.erroArquivo() && !this.erroArea();
  }

  protected async enviar(): Promise<void> {
    this.tentou.set(true);
    if (!this.validar()) return;
    const id = this.modo();
    if (id === null) return;
    const entrada = {
      arquivo: this.arquivoEscolhido!,
      areaPsa: normalizarDecimal(this.area)!,
      observacoes: vazioParaNulo(this.observacoes),
    };
    this.enviando.set(true);
    this.falha.set(null);
    try {
      if (id === 0) await firstValueFrom(this.service.enviarCroqui(this.propriedadeId(), entrada));
      else await firstValueFrom(this.service.substituirCroqui(id, entrada));
      this.modo.set(null);
      this.mensagem.set(id === 0 ? 'Croqui enviado.' : 'Croqui substituído.');
      await this.carregar(this.propriedadeId());
    } catch (erro) {
      // Falha no envio não apresenta o arquivo como salvo (TL07).
      this.falha.set(interpretarErro(erro));
    } finally {
      this.enviando.set(false);
    }
  }
}
