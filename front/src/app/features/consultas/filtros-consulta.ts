import { Component, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { CadastrosService } from '../cadastros/cadastros.service';
import { FiltrosConsulta } from './consultas.modelos';
import { filtrosEfetivos, periodoValido } from './consultas.regras';
import { FalhaApoio } from '../../shared/falha-apoio';
import { MensagemErro } from '../../shared/ui/mensagem-erro';

/** Recorte por período, projeto e sub-bacia, compartilhado pelo relatório e pelos indicadores. */
@Component({
  selector: 'app-filtros-consulta',
  imports: [FormsModule, MensagemErro],
  template: `
    <app-mensagem-erro [falha]="falhaApoio.falha()" />
    <form class="cartao" (ngSubmit)="enviar()" novalidate>
      <div class="formulario">
        <div class="campo">
          <label for="cfInicio">{{ rotuloPeriodo() }} — de</label>
          <input id="cfInicio" type="date" name="inicio" [(ngModel)]="filtros.dataInicio" />
        </div>
        <div class="campo">
          <label for="cfFim">até</label>
          <input id="cfFim" type="date" name="fim" [(ngModel)]="filtros.dataFim" />
        </div>
        <div class="campo">
          <label for="cfProjeto">Projeto</label>
          <select id="cfProjeto" name="projeto" [(ngModel)]="filtros.projetoId">
            <option [ngValue]="undefined">Todos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="cfSubBacia">Sub-bacia</label>
          <select id="cfSubBacia" name="subBacia" [(ngModel)]="filtros.subBaciaId">
            <option [ngValue]="undefined">Todas</option>
            @for (s of subBacias(); track s.id) {
              <option [ngValue]="s.id">{{ s.nome }}</option>
            }
          </select>
        </div>
      </div>
      @if (invalido()) {
        <p class="erro-campo" role="alert">A data final deve ser igual ou posterior à inicial.</p>
      }
      <p class="ajuda">Os filtros se combinam: só entram registros que atendem a todos.</p>
      <div class="acoes">
        <button type="submit" class="botao">Aplicar filtros</button>
        <button type="button" class="botao secundario" (click)="limpar()">Limpar</button>
      </div>
    </form>
  `,
})
export class FiltrosConsultaForm {
  readonly rotuloPeriodo = input('Data do pagamento');
  readonly aplicar = output<FiltrosConsulta>();

  private readonly cadastros = inject(CadastrosService);
  protected readonly falhaApoio = new FalhaApoio();
  protected readonly projetos = toSignal(
    this.cadastros.projetos().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );
  protected readonly subBacias = toSignal(
    this.cadastros.subBacias().pipe(this.falhaApoio.tratar([])),
    {
      initialValue: [],
    },
  );

  protected filtros: FiltrosConsulta = {};
  protected readonly invalido = signal(false);

  protected enviar(): void {
    // Data inválida ou invertida: não consultar (TL11).
    this.invalido.set(!periodoValido(this.filtros));
    if (!this.invalido()) this.aplicar.emit(filtrosEfetivos(this.filtros));
  }

  protected limpar(): void {
    this.filtros = {};
    this.enviar();
  }
}
