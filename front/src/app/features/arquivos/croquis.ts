import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { salvarArquivo } from '../../shared/arquivos';
import {
  formatarArea,
  formatarInstante,
  formatarTamanho,
  normalizarDecimal,
  vazioParaNulo,
} from '../../shared/formatos';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { ArquivosService, Croqui, TAMANHO_MAXIMO_CROQUI, TIPOS_CROQUI } from './arquivos.service';

/** RF08 — croquis da área do PSA. Envio e substituição exclusivos do técnico. */
@Component({
  selector: 'app-croquis',
  imports: [FormsModule, MensagemErro],
  template: `
    <div class="cartao">
      <div class="cartao-cabecalho">
        <h2>Croquis</h2>
        @if (podeEditar() && emEdicao() === null) {
          <button type="button" class="botao secundario pequeno" (click)="abrir(0)">
            Enviar croqui
          </button>
        }
      </div>
      <app-mensagem-erro [falha]="falha()" />

      @if (emEdicao() !== null) {
        <form class="painel-form" (ngSubmit)="enviar()">
          <h3>{{ emEdicao() === 0 ? 'Enviar croqui' : 'Substituir croqui nº ' + emEdicao() }}</h3>
          <div class="formulario">
            <div class="campo largo">
              <label for="arquivoCroqui" class="obrigatorio">Arquivo (PDF, PNG ou JPEG)</label>
              <input
                id="arquivoCroqui"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                (change)="escolher($event)"
              />
              <span class="ajuda">Até 10 MB.</span>
              @if (problemaArquivo()) {
                <span class="erro-campo">{{ problemaArquivo() }}</span>
              }
            </div>
            <div class="campo">
              <label for="areaPsa" class="obrigatorio">Área do PSA (ha)</label>
              <input
                id="areaPsa"
                name="areaPsa"
                inputmode="decimal"
                [(ngModel)]="areaPsa"
                required
              />
              <span class="ajuda">Deve corresponder à área contratada no cálculo.</span>
            </div>
            <div class="campo largo">
              <label for="observacoesCroqui">Observações</label>
              <textarea
                id="observacoesCroqui"
                name="observacoes"
                [(ngModel)]="observacoes"
                maxlength="2000"
              ></textarea>
            </div>
          </div>
          <div class="acoes">
            <button
              type="submit"
              class="botao"
              [disabled]="enviando() || !arquivo() || !!problemaArquivo() || !areaPsa.trim()"
            >
              {{ enviando() ? 'Enviando…' : 'Enviar' }}
            </button>
            <button type="button" class="botao secundario" (click)="emEdicao.set(null)">
              Cancelar
            </button>
          </div>
        </form>
      }

      @if (croquis().length === 0) {
        <p class="vazio">Nenhum croqui enviado.</p>
      } @else {
        <div class="tabela-envoltorio">
          <table class="tabela">
            <thead>
              <tr>
                <th class="numero">Nº</th>
                <th>Arquivo</th>
                <th class="numero">Área do PSA</th>
                <th>Enviado em</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of croquis(); track c.id) {
                <tr>
                  <td data-rotulo="Nº" class="numero">{{ c.id }}</td>
                  <td data-rotulo="Arquivo">
                    {{ c.nomeOriginal }}
                    <small class="ajuda">({{ formatarTamanho(c.tamanho) }})</small>
                    @if (c.observacoes) {
                      <div class="ajuda">{{ c.observacoes }}</div>
                    }
                  </td>
                  <td data-rotulo="Área do PSA" class="numero">{{ formatarArea(c.areaPsa) }}</td>
                  <td data-rotulo="Enviado em">{{ formatarInstante(c.criadoEm) }}</td>
                  <td data-rotulo="">
                    <div class="acoes-linha">
                      <button
                        type="button"
                        class="botao secundario pequeno"
                        (click)="baixar(c)"
                        [disabled]="baixando() === c.id"
                      >
                        Baixar
                      </button>
                      @if (podeEditar()) {
                        <button
                          type="button"
                          class="botao secundario pequeno"
                          (click)="abrir(c.id, c)"
                        >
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
  styles: `
    .acoes-linha {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }
  `,
})
export class Croquis {
  readonly propriedadeId = input.required<number>();
  readonly podeEditar = input(false);

  private readonly service = inject(ArquivosService);

  protected readonly formatarArea = formatarArea;
  protected readonly formatarInstante = formatarInstante;
  protected readonly formatarTamanho = formatarTamanho;

  protected readonly croquis = signal<Croqui[]>([]);
  protected readonly falha = signal<FalhaExibivel | null>(null);
  /** null: formulário fechado; 0: novo envio; id: substituição. */
  protected readonly emEdicao = signal<number | null>(null);
  protected readonly arquivo = signal<File | null>(null);
  protected readonly problemaArquivo = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly baixando = signal<number | null>(null);
  protected areaPsa = '';
  protected observacoes = '';

  constructor() {
    effect(() => {
      const id = this.propriedadeId();
      untracked(() => void this.carregar(id));
    });
  }

  private async carregar(id: number): Promise<void> {
    try {
      const p = await firstValueFrom(this.service.listarCroquis(id, 0, 100));
      this.croquis.set([...p.items].sort((a, b) => b.id - a.id));
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    }
  }

  protected abrir(id: number, c?: Croqui): void {
    this.arquivo.set(null);
    this.problemaArquivo.set(null);
    this.areaPsa = c?.areaPsa ?? '';
    this.observacoes = c?.observacoes ?? '';
    this.falha.set(null);
    this.emEdicao.set(id);
  }

  protected escolher(evento: Event): void {
    const arquivo = (evento.target as HTMLInputElement).files?.[0] ?? null;
    this.arquivo.set(arquivo);
    if (!arquivo) this.problemaArquivo.set(null);
    else if (!TIPOS_CROQUI.includes(arquivo.type))
      this.problemaArquivo.set('Envie um arquivo PDF, PNG ou JPEG.');
    else if (arquivo.size === 0) this.problemaArquivo.set('O arquivo está vazio.');
    else if (arquivo.size > TAMANHO_MAXIMO_CROQUI)
      this.problemaArquivo.set('O arquivo excede 10 MB.');
    else this.problemaArquivo.set(null);
  }

  protected async enviar(): Promise<void> {
    const id = this.emEdicao();
    const arquivo = this.arquivo();
    const areaPsa = normalizarDecimal(this.areaPsa);
    if (id === null || !arquivo || !areaPsa || this.problemaArquivo()) return;
    const entrada = { arquivo, areaPsa, observacoes: vazioParaNulo(this.observacoes) };
    this.enviando.set(true);
    this.falha.set(null);
    try {
      if (id === 0) await firstValueFrom(this.service.enviarCroqui(this.propriedadeId(), entrada));
      else await firstValueFrom(this.service.substituirCroqui(id, entrada));
      this.emEdicao.set(null);
      await this.carregar(this.propriedadeId());
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.enviando.set(false);
    }
  }

  protected async baixar(c: Croqui): Promise<void> {
    this.baixando.set(c.id);
    this.falha.set(null);
    try {
      salvarArquivo(await firstValueFrom(this.service.baixarCroqui(c.id)), c.nomeOriginal);
    } catch (erro) {
      this.falha.set(interpretarErro(erro));
    } finally {
      this.baixando.set(null);
    }
  }
}
