// Ensaio de desempenho do PSA Gestor (Arquitetura, seção 11.2) com k6.
// FASE=consultas  usuários simultâneos navegando nas listas, consultas e relatórios do gestor,
//                 com PAUSA segundos (padrão 1) entre as telas; PAUSA=0 mede a capacidade máxima
// FASE=apuracao   técnico calcula o incentivo e abre o resultado (requisito de até 5 s)
// FASE=indicadores  só /indicadores, para comparar cache frio, aquecido e indisponível
// Variáveis: BASE, GESTOR_EMAIL, GESTOR_SENHA, TECNICO_EMAIL, TECNICO_SENHA, VUS, DURACAO.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';

const BASE = __ENV.BASE || 'http://127.0.0.1:18180';
const API = `${BASE}/api/v1`;
const FASE = __ENV.FASE || 'consultas';
const VUS = Number(__ENV.VUS || 10);
const DURACAO = __ENV.DURACAO || '60s';
const PAUSA = Number(__ENV.PAUSA ?? 1);

export const options = {
  // Cada usuário virtual entra uma vez e mantém a sessão (o k6 limparia os cookies a cada iteração).
  noCookiesReset: true,
  scenarios: {
    [FASE]: FASE === 'indicadores' && __ENV.ITERACOES
      ? { executor: 'per-vu-iterations', vus: 1, iterations: Number(__ENV.ITERACOES) }
      : { executor: 'constant-vus', vus: VUS, duration: DURACAO },
  },
  summaryTrendStats: ['min', 'med', 'avg', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{fluxo:apuracao}': ['p(95)<5000'],
    // Um limite por rota faz o k6 exportar as estatísticas de cada uma no resumo JSON.
    ...Object.fromEntries(
      [
        'GET /produtores', 'GET /propriedades', 'GET /propriedades/{id}', 'GET /contratos',
        'GET /contratos?status', 'GET /contratos/{id}', 'GET /pagamentos', 'GET /financeiro/saldo',
        'GET /relatorios/aplicacao-recursos', 'GET /indicadores', 'POST /calculos', 'GET /calculos/{id}',
      ].map((nome) => [`http_req_duration{nome:${nome}}`, ['p(95)<5000']]),
    ),
  },
};

function entrar(email, senha) {
  const csrf = http.get(`${API}/auth/csrf`).json();
  const r = http.post(`${API}/auth/login`, JSON.stringify({ email, senha }), {
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    tags: { nome: 'login' },
  });
  if (r.status !== 200) fail(`login de ${email}: HTTP ${r.status}`);
  const novo = http.get(`${API}/auth/csrf`).json();
  return { [novo.headerName]: novo.token, 'Content-Type': 'application/json' };
}

function get(rota, nome, fluxo = 'consulta') {
  const r = http.get(`${API}${rota}`, { tags: { nome, fluxo } });
  check(r, { [`${nome} 200`]: (x) => x.status === 200 });
  return r;
}

const aleatorio = (n) => Math.floor(Math.random() * n);

export function setup() {
  entrar(__ENV.GESTOR_EMAIL, __ENV.GESTOR_SENHA);
  const props = http.get(`${API}/propriedades?page=0&size=100`).json();
  const contratos = http.get(`${API}/contratos?page=0&size=100`).json();
  const projetos = http.get(`${API}/projetos?page=0&size=100`).json();
  const diagnosticos = [];
  for (const p of props.items.slice(0, 60)) {
    const d = http.get(`${API}/propriedades/${p.id}/diagnosticos?page=0&size=5`).json();
    for (const x of d.items) if (x.status === 'CONCLUIDO') diagnosticos.push({ id: x.id });
  }
  return {
    propriedades: props.items.map((p) => p.id),
    totalPropriedades: props.totalItems,
    contratos: contratos.items.map((c) => c.id),
    totalContratos: contratos.totalItems,
    projeto: projetos.items[0].id,
    diagnosticos,
  };
}

let cabecalhos = null;

export default function (dados) {
  if (FASE === 'apuracao') {
    if (!cabecalhos) cabecalhos = entrar(__ENV.TECNICO_EMAIL, __ENV.TECNICO_SENHA);
    const d = dados.diagnosticos[aleatorio(dados.diagnosticos.length)];
    const r = http.post(
      `${API}/calculos`,
      JSON.stringify({ diagnosticoId: d.id, areaContratada: '1.0000' }),
      { headers: cabecalhos, tags: { nome: 'POST /calculos', fluxo: 'apuracao' } },
    );
    check(r, { 'cálculo 201': (x) => x.status === 201 });
    if (r.status === 201) get(`/calculos/${r.json().id}`, 'GET /calculos/{id}', 'apuracao');
    return;
  }

  if (!cabecalhos) cabecalhos = entrar(__ENV.GESTOR_EMAIL, __ENV.GESTOR_SENHA);
  const filtros = `projetoId=${dados.projeto}`;
  if (FASE === 'indicadores') {
    get(`/indicadores?${filtros}`, 'GET /indicadores');
    return;
  }

  const pagProp = aleatorio(Math.ceil(dados.totalPropriedades / 20));
  const pagCont = aleatorio(Math.ceil(dados.totalContratos / 20));
  const rotas = [
    [`/produtores?page=${pagProp}&size=20`, 'GET /produtores'],
    [`/propriedades?page=${pagProp}&size=20`, 'GET /propriedades'],
    [`/propriedades/${dados.propriedades[aleatorio(dados.propriedades.length)]}`, 'GET /propriedades/{id}'],
    [`/contratos?page=${pagCont}&size=20`, 'GET /contratos'],
    [`/contratos?status=APROVADO&page=0&size=20`, 'GET /contratos?status'],
    [`/contratos/${dados.contratos[aleatorio(dados.contratos.length)]}`, 'GET /contratos/{id}'],
    [`/pagamentos?${filtros}&page=${pagCont}&size=20`, 'GET /pagamentos'],
    [`/financeiro/saldo?${filtros}`, 'GET /financeiro/saldo'],
    [`/relatorios/aplicacao-recursos?${filtros}&page=0&size=20`, 'GET /relatorios/aplicacao-recursos'],
    [`/indicadores?${filtros}`, 'GET /indicadores'],
  ];
  const [rota, nome] = rotas[aleatorio(rotas.length)];
  get(rota, nome);
  if (PAUSA > 0) sleep(PAUSA * (0.5 + Math.random()));
}
