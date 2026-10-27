import { Component, inject, model, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { CadastrosService } from '../cadastros/cadastros.service';
import { FiltroConsulta } from './consultas.service';

/** Filtros comuns ao relatório e aos indicadores: projeto, sub-bacia e período de pagamento. */
@Component({
  selector: 'app-filtro-consulta',
  imports: [FormsModule],
  template: `
    <form class="cartao" (ngSubmit)="aplicar()">
      <div class="formulario">
        <div class="campo">
          <label for="cProjeto">Projeto</label>
          <select id="cProjeto" name="projetoId" [(ngModel)]="valor().projetoId">
            <option [ngValue]="null">Todos</option>
            @for (p of projetos(); track p.id) {
              <option [ngValue]="p.id">{{ p.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="cSubBacia">Sub-bacia</label>
          <select id="cSubBacia" name="subBaciaId" [(ngModel)]="valor().subBaciaId">
            <option [ngValue]="null">Todas</option>
            @for (s of subBacias(); track s.id) {
              <option [ngValue]="s.id">{{ s.nome }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="cInicio">Pagamentos de</label>
          <input id="cInicio" name="dataInicio" type="date" [(ngModel)]="valor().dataInicio" />
        </div>
        <div class="campo">
          <label for="cFim">até</label>
          <input
            id="cFim"
            name="dataFim"
            type="date"
            [(ngModel)]="valor().dataFim"
            [min]="valor().dataInicio ?? ''"
          />
        </div>
        <ng-content />
      </div>
      <div class="acoes">
        <button type="submit" class="botao secundario">Consultar</button>
      </div>
    </form>
  `,
})
export class FiltroConsultaForm {
  readonly valor = model.required<FiltroConsulta>();
  readonly consultar = output<void>();

  private readonly cadastros = inject(CadastrosService);
  protected readonly projetos = toSignal(this.cadastros.projetos().pipe(catchError(() => of([]))), {
    initialValue: [],
  });
  protected readonly subBacias = toSignal(
    this.cadastros.subBacias().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  protected aplicar(): void {
    this.consultar.emit();
  }
}
