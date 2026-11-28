import { AfterContentInit, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NgControl, ValidationErrors } from '@angular/forms';

/**
 * Máscaras de digitação para campos de formato fixo. A formatação é progressiva:
 * o separador só aparece depois que há um caractere a seguir, então apagar com
 * Backspace funciona normalmente. Um valor que não cabe na máscara (por exemplo,
 * um telefone antigo com "+55") é mantido como está, para não perder dados; o
 * validador do campo aponta o problema.
 */
export type TipoMascara = 'cpfCnpj' | 'telefone' | 'car';

/** Caracteres de pontuação que a máscara pode ter inserido. */
const PONTUACAO_NUMERICA = /^[\d\s().\-/]*$/;

function aplicarModelo(caracteres: string, modelo: string): string {
  let saida = '';
  let i = 0;
  for (const m of modelo) {
    if (i >= caracteres.length) break;
    if (m === '#') saida += caracteres[i++];
    else saida += m;
  }
  return saida;
}

/** CPF (000.000.000-00) até 11 dígitos; CNPJ (00.000.000/0000-00) de 12 a 14. */
export function mascararCpfCnpj(valor: string): string {
  if (!PONTUACAO_NUMERICA.test(valor)) return valor;
  const d = valor.replace(/\D/g, '');
  if (d.length > 14) return valor;
  return d.length <= 11
    ? aplicarModelo(d, '###.###.###-##')
    : aplicarModelo(d, '##.###.###/####-##');
}

/** Telefone com DDD: (00) 0000-0000 com 10 dígitos e (00) 00000-0000 com 11. */
export function mascararTelefone(valor: string): string {
  if (!PONTUACAO_NUMERICA.test(valor)) return valor;
  const d = valor.replace(/\D/g, '');
  if (d.length > 11) return valor;
  if (d.length <= 2) return d.length ? `(${d}` : '';
  return d.length <= 10 ? aplicarModelo(d, '(##) ####-####') : aplicarModelo(d, '(##) #####-####');
}

/** Formato completo do número do CAR: UF, código IBGE do município e 32 caracteres. */
const CAR_PARCIAL = /^([A-Z]{0,2}|[A-Z]{2}\d{1,7}|[A-Z]{2}\d{7}[0-9A-Z]{1,32})$/;

/** CAR: UF-0000000-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX (aceita colar com pontos). */
export function mascararCar(valor: string): string {
  const limpo = valor.toUpperCase().replace(/[\s.\-]/g, '');
  if (!CAR_PARCIAL.test(limpo)) return valor;
  return aplicarModelo(limpo, '##-#######-################################');
}

const MASCARAS: Record<TipoMascara, (v: string) => string> = {
  cpfCnpj: mascararCpfCnpj,
  telefone: mascararTelefone,
  car: mascararCar,
};

export function mascarar(tipo: TipoMascara, valor: string): string {
  return MASCARAS[tipo](valor);
}

/** Telefone opcional; quando informado, precisa ter DDD e 8 ou 9 dígitos. */
export function telefoneValido(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '').trim();
  if (v === '') return null;
  return PONTUACAO_NUMERICA.test(v) && /^\d{10,11}$/.test(v.replace(/\D/g, ''))
    ? null
    : { telefone: true };
}

/** CAR completo no formato nacional; o campo continua obrigatório pelo Validators.required. */
export function carValido(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '').trim();
  if (v === '') return null;
  return /^[A-Z]{2}-\d{7}-[0-9A-Z]{32}$/.test(v) ? null : { car: true };
}

/** Quantos caracteres significativos (letras e dígitos) há antes da posição. */
function significativosAntes(texto: string, posicao: number): number {
  return texto.slice(0, posicao).replace(/[^0-9A-Za-z]/g, '').length;
}

/** Posição logo depois do n-ésimo caractere significativo. */
function posicaoDepois(texto: string, n: number): number {
  if (n === 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/[0-9A-Za-z]/.test(texto[i]) && ++vistos === n) return i + 1;
  }
  return texto.length;
}

/**
 * Aplica a máscara a um campo de formulário reativo, tanto na digitação quanto
 * quando o valor é carregado pelo código (reset/setValue). Uso:
 * `<input formControlName="telefone" appMascara="telefone" />`.
 */
@Directive({ selector: 'input[appMascara]' })
export class Mascara implements AfterContentInit {
  readonly appMascara = input.required<TipoMascara>();

  private readonly controle = inject(NgControl, { self: true });
  private readonly campo = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  // Depois do OnInit de todas as diretivas do elemento, quando o FormControlName já tem o controle.
  ngAfterContentInit(): void {
    const controle = this.controle.control;
    if (!controle) return;
    this.formatar(controle);
    controle.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formatar(controle));
  }

  private formatar(controle: AbstractControl): void {
    const atual = String(controle.value ?? '');
    const formatado = mascarar(this.appMascara(), atual);
    if (formatado === atual) return;

    const el = this.campo.nativeElement;
    const focado = el.ownerDocument.activeElement === el;
    const n = focado ? significativosAntes(atual, el.selectionStart ?? atual.length) : 0;
    controle.setValue(formatado, { emitEvent: false });
    if (focado) {
      const pos = posicaoDepois(formatado, n);
      el.setSelectionRange(pos, pos);
    }
  }
}
