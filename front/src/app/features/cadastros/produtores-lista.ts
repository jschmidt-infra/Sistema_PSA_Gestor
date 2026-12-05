import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { AuthService } from '../../core/auth/auth.service';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { Produtor } from './cadastros.modelos';
import { CadastrosService } from './cadastros.service';
import { UltimaCarga } from '../../shared/ultima-carga';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';

@Component({
  selector: 'app-produtores-lista',
  imports: [RouterLink, MensagemErro, Paginacao, Selo, Carregando, Vazio, CabecalhoPagina],
  template: `
    <app-cabecalho-pagina
      titulo="Produtores"
      descricao="Produtores rurais participantes do programa."
    >
      @if (podeCriar) {
        <a routerLink="/produtores/novo" class="botao">Novo produtor</a>
      }
    </app-cabecalho-pagina>

    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao">
      @if (pagina(); as p) {
        @if (p.items.length === 0) {
          <app-vazio>Nenhum produtor cadastrado.</app-vazio>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nome</th>
                  <th>Contato</th>
                  <th>Documento</th>
                </tr>
              </thead>
              <tbody>
                @for (pr of p.items; track pr.id) {
                  <tr>
                    <td data-rotulo="Código">{{ pr.id }}</td>
                    <td data-rotulo="Nome">
                      <a [routerLink]="['/produtores', pr.id]">{{ pr.nome }}</a>
                    </td>
                    <td data-rotulo="Contato">{{ pr.telefone || pr.email || '—' }}</td>
                    <td data-rotulo="Documento">
                      @if (pr.documento) {
                        <app-selo tom="ok">Informado</app-selo>
                      } @else {
                        <app-selo tom="alerta">Pendente</app-selo>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginacao
            [pagina]="p.page"
            [tamanho]="tamanho"
            [total]="p.totalItems"
            (mudar)="carregar($event)"
          />
        }
      } @else if (!falha()) {
        <app-carregando />
      }
    </div>
  `,
})
export class ProdutoresLista {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(CadastrosService);
  protected readonly podeCriar = inject(AuthService).temPerfil('TECNICO');
  protected readonly tamanho = 20;
  protected readonly pagina = signal<Pagina<Produtor> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  constructor() {
    void this.carregar(0);
  }

  protected async carregar(page: number): Promise<void> {
    const atual = this.carga.iniciar();
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(this.service.listarProdutores(page, this.tamanho));
      if (!atual()) return;
      this.pagina.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }
}
