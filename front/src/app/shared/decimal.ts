import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Decimal } from '../core/api/modelos';
import { normalizarDecimal } from './formatos';

/**
 * Aritmética decimal exata sobre o texto da API (DT01). Nada passa por number:
 * o valor é lido como inteiro BigInt numa escala de 10^casas, com sinal.
 */

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

interface Lido {
  negativo: boolean;
  inteiro: string;
  fracao: string;
}

function ler(valor: Decimal): Lido | null {
  const m = DECIMAL.exec(valor.trim());
  return m ? { negativo: m[1] === '-', inteiro: m[2], fracao: m[3] ?? '' } : null;
}

/**
 * Valor como inteiro na escala 10^casas: "1.5" com 2 casas vira 150n.
 * Devolve null se o texto for inválido ou tiver mais casas do que a escala comporta.
 */
export function emEscala(valor: Decimal, casas: number): bigint | null {
  const l = ler(valor);
  if (!l || l.fracao.length > casas) return null;
  const n = BigInt(l.inteiro + l.fracao.padEnd(casas, '0'));
  return l.negativo ? -n : n;
}

/** Inteiro na escala 10^casas para texto com exatamente essa quantidade de casas. */
export function deEscala(valor: bigint, casas: number): Decimal {
  const negativo = valor < 0n;
  const texto = (negativo ? -valor : valor).toString().padStart(casas + 1, '0');
  const corpo = casas > 0 ? `${texto.slice(0, -casas)}.${texto.slice(-casas)}` : texto;
  return `${negativo ? '-' : ''}${corpo}`;
}

/** Compara dois decimais: -1, 0 ou 1; null se algum for inválido. "-0" é igual a "0". */
export function compararDecimais(a: Decimal, b: Decimal): -1 | 0 | 1 | null {
  const la = ler(a);
  const lb = ler(b);
  if (!la || !lb) return null;
  const casas = Math.max(la.fracao.length, lb.fracao.length);
  const ia = emEscala(a, casas)!;
  const ib = emEscala(b, casas)!;
  return ia === ib ? 0 : ia < ib ? -1 : 1;
}

/** Verdadeiro para qualquer representação de zero, inclusive "-0.00". */
export function ehZero(valor: Decimal): boolean {
  return compararDecimais(valor, '0') === 0;
}

/** Soma exata com o número de casas informado; null se algum valor for inválido. */
export function somarDecimais(valores: Decimal[], casas: number): Decimal | null {
  let total = 0n;
  for (const v of valores) {
    const n = emEscala(v, casas);
    if (n === null) return null;
    total += n;
  }
  return deEscala(total, casas);
}

/** a − b com o número de casas informado; null se algum valor for inválido. */
export function subtrairDecimais(a: Decimal, b: Decimal, casas: number): Decimal | null {
  const ia = emEscala(a, casas);
  const ib = emEscala(b, casas);
  return ia === null || ib === null ? null : deEscala(ia - ib, casas);
}

/**
 * Desloca a vírgula: positivo multiplica por 10^n, negativo divide.
 * O resultado não tem zeros supérfluos ("0.04" deslocado em 2 vira "4").
 */
export function deslocarCasas(valor: Decimal, casas: number): Decimal | null {
  const l = ler(valor);
  if (!l) return null;
  let { inteiro, fracao } = l;
  if (casas >= 0) {
    fracao = fracao.padEnd(casas, '0');
    inteiro += fracao.slice(0, casas);
    fracao = fracao.slice(casas);
  } else {
    const n = -casas;
    inteiro = inteiro.padStart(n + 1, '0');
    fracao = inteiro.slice(-n) + fracao;
    inteiro = inteiro.slice(0, -n);
  }
  inteiro = inteiro.replace(/^0+(?=\d)/, '');
  fracao = fracao.replace(/0+$/, '');
  const texto = fracao ? `${inteiro}.${fracao}` : inteiro;
  return l.negativo && texto !== '0' ? `-${texto}` : texto;
}

/** Texto da API com vírgula decimal, sem outra formatação ("1234.5" → "1234,5"). */
export function decimalBr(valor: Decimal | null | undefined): string {
  return valor == null ? '' : valor.replace('.', ',');
}

/** Formato e limites de um campo decimal. Mínimo e máximo são inclusivos. */
export interface RegraDecimal {
  inteiros: number;
  casas: number;
  minimo?: Decimal;
  maximo?: Decimal;
  /** Aceita sinal negativo (padrão: não). */
  negativo?: boolean;
}

/** Verifica um valor já normalizado para o formato da API. */
export function decimalValido(valor: Decimal | null, regra: RegraDecimal): boolean {
  if (valor === null) return false;
  const casas = regra.casas > 0 ? `(\\.\\d{1,${regra.casas}})?` : '';
  const formato = new RegExp(`^${regra.negativo ? '-?' : ''}\\d{1,${regra.inteiros}}${casas}$`);
  if (!formato.test(valor)) return false;
  if (regra.minimo !== undefined && compararDecimais(valor, regra.minimo) === -1) return false;
  return !(regra.maximo !== undefined && compararDecimais(valor, regra.maximo) === 1);
}

/**
 * Validador de formulário para campos decimais digitados (aceita vírgula).
 * Campo vazio é aceito: a obrigatoriedade fica com Validators.required.
 */
export function validadorDecimal(regra: RegraDecimal): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    const v = normalizarDecimal(c.value);
    if (v === null) return null;
    return decimalValido(v, regra) ? null : { decimal: regra };
  };
}

/** Regras recorrentes da API. */
export const REGRAS = {
  /** Valor monetário positivo: até 13 inteiros e 2 casas, mínimo R$ 0,01 (RN08). */
  monetario: { inteiros: 13, casas: 2, minimo: '0.01' },
  /** Área em hectares: até 8 inteiros e 4 casas. */
  area: { inteiros: 8, casas: 4 },
  /** Área total da propriedade: como a área, com mínimo de 0,0001 ha (DecimalMin da API). */
  areaPositiva: { inteiros: 8, casas: 4, minimo: '0.0001' },
} satisfies Record<string, RegraDecimal>;
