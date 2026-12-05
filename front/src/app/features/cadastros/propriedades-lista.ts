import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FalhaExibivel, interpretarErro } from '../../core/api/erros';
import { Pagina } from '../../core/api/modelos';
import { AuthService } from '../../core/auth/auth.service';
import { MensagemErro } from '../../shared/ui/mensagem-erro';
import { Paginacao } from '../../shared/ui/paginacao';
import { NOMES_CAR, NOMES_FONTES_SITUACAO, Propriedade } from './cadastros.modelos';
import { CadastrosService } from './cadastros.service';
import { FalhaApoio } from '../../shared/falha-apoio';
import { UltimaCarga } from '../../shared/ultima-carga';
import { AreaPipe } from '../../shared/pipes';
import { Selo } from '../../shared/ui/selo';
import { Carregando, Vazio } from '../../shared/ui/estados';
import { CabecalhoPagina } from '../../shared/ui/cabecalho-pagina';

@Component({
  selector: 'app-propriedades-lista',
  imports: [
    RouterLink,
    MensagemErro,
    Paginacao,
    AreaPipe,
    Selo,
    Carregando,
    Vazio,
    CabecalhoPagina,
  ],
  template: `
    <app-cabecalho-pagina
      titulo="Propriedades"
      descricao="Propriedades rurais cadastradas no programa."
    >
      @if (podeCriar) {
        <a routerLink="/propriedades/nova" class="botao">Nova propriedade</a>
      }
    </app-cabecalho-pagina>

    <app-mensagem-erro [falha]="falhaApoio.falha()" />
    <app-mensagem-erro [falha]="falha()" />
    <div class="cartao">
      @if (pagina(); as p) {
        @if (p.items.length === 0) {
          <app-vazio>Nenhuma propriedade cadastrada.</app-vazio>
        } @else {
          <div class="tabela-envoltorio">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Propriedade</th>
                  <th>Produtor</th>
                  <th>Localidade</th>
                  <th class="numero">Área total</th>
                  <th>CAR</th>
                  <th>Fontes hídricas</th>
                </tr>
              </thead>
              <tbody>
                @for (pr of p.items; track pr.id) {
                  <tr>
                    <td data-rotulo="Propriedade">
                      <a [routerLink]="['/propriedades', pr.id]">{{ pr.nome }}</a>
                    </td>
                    <td data-rotulo="Produtor">
                      <a [routerLink]="['/produtores', pr.produtorId]"
                        >Código {{ pr.produtorId }}</a
                      >
                    </td>
                    <td data-rotulo="Localidade">{{ nomeLocalidade(pr.localidadeId) }}</td>
                    <td data-rotulo="Área total" class="numero">
                      {{ pr.areaTotal | area }}
                    </td>
                    <td data-rotulo="CAR">{{ nomesCar[pr.carSituacao] }}</td>
                    <td data-rotulo="Fontes hídricas">
                      <app-selo [tom]="pr.fontesSituacao === 'NAO_AVALIADO' ? 'alerta' : 'neutro'">
                        {{ nomesFontes[pr.fontesSituacao] }}
                      </app-selo>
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
export class PropriedadesLista {
  private readonly carga = new UltimaCarga();
  private readonly service = inject(CadastrosService);
  protected readonly podeCriar = inject(AuthService).temPerfil('TECNICO');
  protected readonly nomesCar = NOMES_CAR;
  protected readonly nomesFontes = NOMES_FONTES_SITUACAO;
  protected readonly tamanho = 20;
  protected readonly pagina = signal<Pagina<Propriedade> | null>(null);
  protected readonly falha = signal<FalhaExibivel | null>(null);

  protected readonly falhaApoio = new FalhaApoio();
  private readonly localidades = toSignal(
    this.service.localidades().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  private readonly mapaLocalidades = computed(
    () => new Map(this.localidades().map((l) => [l.id, `${l.nome} — ${l.municipio}/${l.uf}`])),
  );

  constructor() {
    void this.carregar(0);
  }

  protected nomeLocalidade(id: number): string {
    return this.mapaLocalidades().get(id) ?? `Localidade ${id}`;
  }

  protected async carregar(page: number): Promise<void> {
    const atual = this.carga.iniciar();
    this.falha.set(null);
    try {
      const resposta = await firstValueFrom(this.service.listarPropriedades(page, this.tamanho));
      if (!atual()) return;
      this.pagina.set(resposta);
    } catch (erro) {
      if (!atual()) return;
      this.falha.set(interpretarErro(erro));
    }
  }
}
