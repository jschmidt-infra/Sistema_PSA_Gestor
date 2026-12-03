import { Decimal } from '../../core/api/modelos';
import { microunidades, normalizarGrupos } from '../configuracao/configuracao.regras';
import { ARQUIVO_CROQUI } from './calculo.modelos';

/** Regras puras da TL07. A API é a autoridade; aqui só se antecipa o retorno ao usuário. */

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** Compara decimais canônicos sem converter para number: -1, 0 ou 1; null se inválido. */
export function compararDecimais(a: Decimal, b: Decimal): -1 | 0 | 1 | null {
  const ma = DECIMAL.exec(a.trim());
  const mb = DECIMAL.exec(b.trim());
  if (!ma || !mb) return null;
  const casas = Math.max((ma[2] ?? '').length, (mb[2] ?? '').length);
  const ia = BigInt(ma[1] + (ma[2] ?? '').padEnd(casas, '0'));
  const ib = BigInt(mb[1] + (mb[2] ?? '').padEnd(casas, '0'));
  return ia === ib ? 0 : ia < ib ? -1 : 1;
}

export type ProblemaArea = 'formato' | 'zero' | 'excede';

/**
 * RN13: área maior que zero, até 8 inteiros e 4 decimais, sem exceder a área total
 * (igualdade aceita). Recebe o valor já normalizado para o formato da API.
 */
export function validarArea(area: Decimal | null, areaTotal: Decimal): ProblemaArea | null {
  if (area === null || !/^\d{1,8}(\.\d{1,4})?$/.test(area)) return 'formato';
  if (compararDecimais(area, '0') !== 1) return 'zero';
  return compararDecimais(area, areaTotal) === 1 ? 'excede' : null;
}

export type ProblemaArquivo = 'tipo' | 'tamanho' | 'vazio';

/** Pré-validação do croqui; o servidor confere a assinatura do conteúdo (DT03). */
export function validarArquivo(arquivo: { type: string; size: number }): ProblemaArquivo | null {
  if (arquivo.size === 0) return 'vazio';
  if (!(ARQUIVO_CROQUI.tiposMime as readonly string[]).includes(arquivo.type)) return 'tipo';
  return arquivo.size > ARQUIVO_CROQUI.tamanhoMaximo ? 'tamanho' : null;
}

/** Inteiro em escala 10^casas para texto decimal com exatamente essa quantidade de casas. */
function formatarEscala(valor: bigint, casas: number): Decimal {
  const texto = valor.toString().padStart(casas + 1, '0');
  return `${texto.slice(0, -casas)}.${texto.slice(-casas)}`;
}

/** Arredonda HALF_UP um inteiro em escala 10^12 para 6 casas (DT01). */
function arredondar6(valor12: bigint): bigint {
  return (valor12 + 500000n) / 1000000n;
}

export interface LinhaMemoria {
  grupo: string;
  pergunta: string;
  obrigatoria: boolean;
  alternativa: string | null;
  peso: Decimal;
  valor: Decimal | null;
  /** peso × valor, 6 casas; opcional sem resposta contribui zero. */
  contribuicao: Decimal;
}

export interface Memoria {
  parametroId: number | null;
  revisao: number | null;
  metodologia: string | null;
  linhas: LinhaMemoria[];
  /** Soma exata das contribuições arredondada ao final, como na apuração da API. */
  pontuacaoRecalculada: Decimal;
  pontuacaoRegistrada: Decimal | null;
}

/** Detalha a memória preservada no cálculo: o que foi respondido e quanto cada item pesou. */
export function detalharMemoria(memoriaJson: string | null | undefined): Memoria | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(memoriaJson ?? 'null');
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const respostas = new Map<string, string>();
  for (const r of Array.isArray(m['respostas']) ? m['respostas'] : []) {
    if (typeof r?.perguntaId === 'string') respostas.set(r.perguntaId, String(r.alternativaId));
  }
  const linhas: LinhaMemoria[] = [];
  let soma12 = 0n;
  for (const g of normalizarGrupos(m)) {
    for (const p of g.perguntas) {
      const alt = p.alternativas.find((a) => a.id === respostas.get(p.id)) ?? null;
      const peso = microunidades(p.peso) ?? 0n;
      const valor = alt ? (microunidades(alt.valor) ?? 0n) : 0n;
      const produto = peso * valor;
      soma12 += produto;
      linhas.push({
        grupo: g.nome,
        pergunta: p.texto,
        obrigatoria: p.obrigatoria,
        alternativa: alt?.texto ?? null,
        peso: p.peso,
        valor: alt?.valor ?? null,
        contribuicao: formatarEscala(arredondar6(produto), 6),
      });
    }
  }
  const numero = (v: unknown) => (typeof v === 'number' ? v : null);
  return {
    parametroId: numero(m['parametroId']),
    revisao: numero(m['revisao']),
    metodologia: typeof m['metodologia'] === 'string' ? m['metodologia'] : null,
    linhas,
    pontuacaoRecalculada: formatarEscala(arredondar6(soma12), 6),
    pontuacaoRegistrada: typeof m['pontuacao'] === 'string' ? m['pontuacao'] : null,
  };
}

/** Tamanho legível do arquivo. */
export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KiB`;
  return `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MiB`;
}
