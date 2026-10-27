import { GRUPO_LEGADO, ParametrosEntrada } from './configuracao.modelos';

const ESCALA = 1_000_000n;

/**
 * Converte uma fração decimal (até seis casas, como na API) em milionésimos inteiros,
 * para somar pesos sem os erros de arredondamento do ponto flutuante.
 */
export function emMilionesimos(valor: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(valor.trim());
  if (!m) return null;
  return BigInt(m[1]) * ESCALA + BigInt((m[2] ?? '').padEnd(6, '0'));
}

/** Soma dos pesos de todas as perguntas, como texto com seis casas; null se algum peso é inválido. */
export function somaDosPesos(entrada: ParametrosEntrada): string | null {
  let soma = 0n;
  for (const g of entrada.grupos) {
    for (const p of g.perguntas) {
      const peso = emMilionesimos(p.peso);
      if (peso === null) return null;
      soma += peso;
    }
  }
  return `${soma / ESCALA}.${(soma % ESCALA).toString().padStart(6, '0')}`;
}

/**
 * Antecipa as regras da API (api/docs/API.md, "Grupos de indicadores") para orientar o
 * administrador antes do envio. A validação definitiva continua sendo do backend.
 */
export function problemasDoQuestionario(entrada: ParametrosEntrada): string[] {
  const problemas: string[] = [];
  const pendente = entrada.metodologia === 'PENDENTE';

  if (pendente) {
    if (entrada.grupos.length) problemas.push('A metodologia pendente não aceita grupos.');
    return problemas;
  }
  if (!entrada.grupos.length) problemas.push('Inclua pelo menos um grupo de indicadores.');

  const grupos = new Set<string>();
  const perguntas = new Set<string>();
  let total = 0;
  entrada.grupos.forEach((g, i) => {
    const rotulo = `Grupo ${i + 1}`;
    if (g.id === GRUPO_LEGADO)
      problemas.push(`${rotulo}: classifique as perguntas históricas em um grupo próprio.`);
    if (grupos.has(g.id)) problemas.push(`${rotulo}: identificador "${g.id}" repetido.`);
    grupos.add(g.id);
    if (!g.perguntas.length) problemas.push(`${rotulo}: inclua pelo menos uma pergunta.`);
    g.perguntas.forEach((p, j) => {
      total++;
      const rotuloP = `${rotulo}, pergunta ${j + 1}`;
      if (perguntas.has(p.id))
        problemas.push(`${rotuloP}: identificador "${p.id}" já usado em outra pergunta.`);
      perguntas.add(p.id);
      const peso = emMilionesimos(p.peso);
      if (peso === null || peso <= 0n || peso > ESCALA)
        problemas.push(`${rotuloP}: o peso deve ser maior que 0 e no máximo 1, com até 6 casas.`);
      if (!p.alternativas.length) problemas.push(`${rotuloP}: inclua alternativas.`);
      if (p.alternativas.length > 20) problemas.push(`${rotuloP}: no máximo 20 alternativas.`);
      const alternativas = new Set<string>();
      p.alternativas.forEach((a, k) => {
        if (alternativas.has(a.id))
          problemas.push(`${rotuloP}: alternativa ${k + 1} repete o identificador "${a.id}".`);
        alternativas.add(a.id);
        const valor = emMilionesimos(a.valor);
        if (valor === null || valor > ESCALA)
          problemas.push(`${rotuloP}, alternativa ${k + 1}: o valor deve estar entre 0 e 1.`);
      });
    });
  });
  if (total > 100) problemas.push('O questionário deve ter no máximo 100 perguntas no total.');
  const soma = somaDosPesos(entrada);
  if (soma !== null && soma !== '1.000000')
    problemas.push(`Na demonstração, a soma dos pesos deve ser 1 (atual: ${soma}).`);
  return problemas;
}
