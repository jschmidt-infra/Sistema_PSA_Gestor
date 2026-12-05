import { describe, expect, it } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { falhaCliente, interpretarErro } from './api/erros';
import { MSG02, MSG03, MSG04, MSG08, MSG14, MSG16 } from './mensagens';

describe('catálogo de mensagens', () => {
  it('preenche os campos variáveis', () => {
    expect(MSG03('cerca de 5 min')).toBe(
      'Acesso temporariamente bloqueado. Aguarde cerca de 5 min antes de tentar novamente.',
    );
    expect(MSG04('Telefone', 'informe o DDD')).toBe(
      'Telefone: informe o DDD. Revise o dado antes de salvar.',
    );
    expect(MSG08('10,00 ha')).toContain('não exceder 10,00 ha.');
    expect(MSG16('Pagamento', 12)).toBe('Pagamento concluída. Registro 12.');
  });

  it('é usado nas mensagens padrão de sessão expirada e indisponibilidade', () => {
    expect(interpretarErro(new HttpErrorResponse({ status: 401 })).mensagem).toBe(MSG02);
    expect(interpretarErro(new HttpErrorResponse({ status: 503 })).mensagem).toBe(MSG14);
  });

  it('monta falhas locais no formato das falhas da API', () => {
    expect(falhaCliente('X', 'texto')).toEqual({
      status: 422,
      codigo: 'X',
      mensagem: 'texto',
      campos: [],
      requisicaoId: null,
    });
    expect(falhaCliente('Y', 'outro', 409).status).toBe(409);
  });
});
