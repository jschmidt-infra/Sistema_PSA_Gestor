import { HttpErrorResponse } from '@angular/common/http';
import { resultadoIncerto } from '../financeiro/pagamentos';
import { fimPadrao } from './contrato-form';
import { avisoVencimento, AvisoVencimento } from './contratos.modelos';

const aviso = (situacaoVencimento: AvisoVencimento['situacaoVencimento'], dias: number | null) =>
  avisoVencimento({
    situacaoVencimento,
    diasParaVencimento: dias,
    antecedenciaAvisoDias: 30,
    dataReferenciaVencimento: '2026-10-18',
  });

describe('contratos', () => {
  it('traduz a situação de vencimento conforme ALERTAS_VENCIMENTO.md', () => {
    expect(aviso('VENCIDO', -3)?.texto).toBe('Vencido há 3 dias');
    expect(aviso('VENCE_HOJE', 0)?.texto).toBe('Vence hoje');
    expect(aviso('PROXIMO_DO_VENCIMENTO', 1)?.texto).toBe('Vence em 1 dia');
    expect(aviso('DENTRO_DO_PRAZO', 90)?.classe).toBe('ok');
    expect(aviso('NAO_APLICAVEL', null)).toBeNull();
  });

  it('sugere vigência anual terminando na véspera do aniversário', () => {
    expect(fimPadrao('2026-10-16')).toBe('2027-10-15');
    expect(fimPadrao('2026-03-01')).toBe('2027-02-28');
  });

  it('trata falha de rede e 503 como resultado incerto do pagamento', () => {
    expect(resultadoIncerto(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(resultadoIncerto(new HttpErrorResponse({ status: 503 }))).toBe(true);
    expect(resultadoIncerto(new HttpErrorResponse({ status: 409 }))).toBe(false);
    expect(resultadoIncerto(new HttpErrorResponse({ status: 422 }))).toBe(false);
  });
});
