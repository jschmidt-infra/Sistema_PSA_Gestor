import { Decimal } from '../../core/api/modelos';
import { GRUPO_LEGADO, Grupo, LIMITES, Metodologia } from './configuracao.modelos';

/**
 * Regras puras da TL05. As conversões operam sobre o texto decimal, sem passar por
 * number, para não introduzir erro de ponto flutuante (DT01).
 */

/** Decimal canônico: dígitos, ponto opcional e casas. */
const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** Desloca a vírgula decimal: positivo multiplica por 10^n, negativo divide. */
function deslocar(valor: Decimal, casas: number): Decimal | null {
  const m = DECIMAL.exec(valor.trim());
  if (!m) return null;
  let inteiro = m[1];
  let fracao = m[2] ?? '';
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
  return fracao ? `${inteiro}.${fracao}` : inteiro;
}

/** "0.04" → "4"; "0.045" → "4.5". Exibição do percentual (TL05). */
export function fracaoParaPercentual(fracao: Decimal): Decimal | null {
  return deslocar(fracao, 2);
}

/** "4" → "0.04"; "4.5" → "0.045". O percentual é convertido uma única vez no envio. */
export function percentualParaFracao(percentual: Decimal): Decimal | null {
  return deslocar(percentual, -2);
}

/** Converte em micro-unidades inteiras (6 casas), para somar pesos sem arredondamento. */
export function microunidades(valor: Decimal): bigint | null {
  const m = DECIMAL.exec(valor.trim());
  if (!m || (m[2] ?? '').length > 6) return null;
  return BigInt(m[1] + (m[2] ?? '').padEnd(6, '0'));
}

/** Soma dos pesos de todas as perguntas, como texto com 6 casas, ou null se algum for inválido. */
export function somaPesos(grupos: Grupo[]): Decimal | null {
  let total = 0n;
  for (const g of grupos) {
    for (const p of g.perguntas) {
      const u = microunidades(p.peso);
      if (u === null) return null;
      total += u;
    }
  }
  const texto = total.toString().padStart(7, '0');
  return `${texto.slice(0, -6)}.${texto.slice(-6)}`;
}

/**
 * Número vindo de configuracaoJson para texto decimal. JSON.stringify/String podem
 * gerar notação científica (1e-6); toFixed mantém o formato aceito pela API.
 */
export function numeroParaDecimal(valor: unknown, casas: number): Decimal {
  if (typeof valor === 'string') return valor;
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '';
  return valor.toFixed(casas);
}

/** Lê os grupos de configuracaoJson; versões antigas sem grupos voltam vazias. */
export function lerGrupos(configuracaoJson: string): Grupo[] {
  try {
    return normalizarGrupos(JSON.parse(configuracaoJson));
  } catch {
    return [];
  }
}

/** Configuração já desserializada (ex.: GET /diagnosticos/{id}/questionario) para grupos tipados. */
export function normalizarGrupos(configuracao: unknown): Grupo[] {
  const grupos = (configuracao as { grupos?: unknown })?.grupos;
  if (!Array.isArray(grupos)) return [];
  return grupos.map((g) => ({
    id: String(g?.id ?? ''),
    nome: String(g?.nome ?? ''),
    perguntas: (Array.isArray(g?.perguntas) ? g.perguntas : []).map(
      (p: Record<string, unknown>) => ({
        id: String(p?.['id'] ?? ''),
        texto: String(p?.['texto'] ?? ''),
        obrigatoria: p?.['obrigatoria'] === true,
        peso: numeroParaDecimal(p?.['peso'], 6),
        alternativas: (Array.isArray(p?.['alternativas']) ? p['alternativas'] : []).map(
          (a: Record<string, unknown>) => ({
            id: String(a?.['id'] ?? ''),
            texto: String(a?.['texto'] ?? ''),
            valor: numeroParaDecimal(a?.['valor'], 6),
          }),
        ),
      }),
    ),
  }));
}

/** Metodologia gravada em configuracaoJson; desconhecida ou ausente é tratada como pendente. */
export function lerMetodologia(configuracaoJson: string): Metodologia {
  try {
    return normalizarMetodologia(JSON.parse(configuracaoJson));
  } catch {
    return 'PENDENTE';
  }
}

export function normalizarMetodologia(configuracao: unknown): Metodologia {
  const m = (configuracao as { metodologia?: unknown })?.metodologia;
  return m === 'DEMONSTRACAO_SOMA_PONDERADA' ? m : 'PENDENTE';
}

function duplicados(ids: string[]): string[] {
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  for (const id of ids) {
    if (vistos.has(id)) repetidos.add(id);
    vistos.add(id);
  }
  return [...repetidos];
}

/**
 * Antecipa as regras estruturais que a API aplica (US01/CA02). Não substitui a
 * validação do servidor: a lista vazia apenas permite tentar salvar.
 */
export function validarQuestionario(metodologia: Metodologia, grupos: Grupo[]): string[] {
  const erros: string[] = [];
  if (metodologia === 'PENDENTE') {
    if (grupos.length)
      erros.push('Metodologia pendente não aceita grupos; remova-os ou escolha outra metodologia.');
    return erros;
  }
  if (!grupos.length) {
    erros.push('Inclua ao menos um grupo de indicadores.');
    return erros;
  }

  const idsGrupos = grupos.map((g) => g.id.trim());
  if (idsGrupos.includes(GRUPO_LEGADO)) erros.push(`O identificador ${GRUPO_LEGADO} é reservado.`);
  for (const id of duplicados(idsGrupos)) erros.push(`Grupo repetido: ${id}.`);

  const perguntas = grupos.flatMap((g) => g.perguntas);
  if (perguntas.length > LIMITES.perguntas) {
    erros.push(`O questionário admite no máximo ${LIMITES.perguntas} perguntas.`);
  }
  for (const g of grupos) {
    if (!g.perguntas.length)
      erros.push(`O grupo "${g.nome || g.id}" precisa de ao menos uma pergunta.`);
  }
  for (const id of duplicados(perguntas.map((p) => p.id.trim()))) {
    erros.push(`Pergunta repetida no questionário: ${id}.`);
  }
  for (const p of perguntas) {
    if (!p.alternativas.length) erros.push(`A pergunta ${p.id} precisa de alternativas.`);
    if (p.alternativas.length > LIMITES.alternativas) {
      erros.push(`A pergunta ${p.id} excede ${LIMITES.alternativas} alternativas.`);
    }
    for (const id of duplicados(p.alternativas.map((a) => a.id.trim()))) {
      erros.push(`Alternativa repetida na pergunta ${p.id}: ${id}.`);
    }
  }

  const soma = somaPesos(grupos);
  if (soma !== null && soma !== '1.000000') {
    erros.push(`Na demonstração, os pesos devem somar 1. Soma atual: ${soma.replace('.', ',')}.`);
  }
  return erros;
}
