import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { interpretarErro, servicoIndisponivel } from './erros';

describe('interpretarErro', () => {
  it('usa a mensagem e os campos do formato ErroApi', () => {
    const erro = new HttpErrorResponse({
      status: 422,
      error: {
        codigo: 'DADOS_INVALIDOS',
        mensagem: 'Dados inválidos.',
        campos: [{ campo: 'nome', mensagem: 'obrigatório' }],
        requisicaoId: 'req-1',
      },
    });
    const f = interpretarErro(erro);
    expect(f.mensagem).toBe('Dados inválidos.');
    expect(f.campos).toHaveLength(1);
    expect(f.requisicaoId).toBe('req-1');
  });

  it('diferencia indisponibilidade (503) e falha de rede (0) de sessão expirada', () => {
    const indisponivel = interpretarErro(new HttpErrorResponse({ status: 503 }));
    const rede = interpretarErro(new HttpErrorResponse({ status: 0 }));
    const sessao = interpretarErro(new HttpErrorResponse({ status: 401 }));
    expect(indisponivel.mensagem).toContain('indisponível');
    expect(rede.mensagem).toContain('servidor');
    expect(sessao.mensagem).toContain('sessão');
  });

  it('trata 502 e 504 do proxy como indisponibilidade (MSG14)', () => {
    for (const status of [502, 504]) {
      expect(interpretarErro(new HttpErrorResponse({ status })).mensagem).toContain('indisponível');
      expect(servicoIndisponivel(status)).toBe(true);
    }
    expect(servicoIndisponivel(500)).toBe(false);
    expect(servicoIndisponivel(422)).toBe(false);
  });

  it('usa o X-Request-ID do cabeçalho quando o corpo não é ErroApi', () => {
    const erro = new HttpErrorResponse({
      status: 500,
      headers: new HttpHeaders({ 'X-Request-ID': 'abc' }),
    });
    expect(interpretarErro(erro).requisicaoId).toBe('abc');
  });
});
