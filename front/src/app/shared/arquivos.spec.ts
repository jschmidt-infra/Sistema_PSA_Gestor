import { nomeDoArquivo } from './arquivos';

describe('nomeDoArquivo', () => {
  it('prefere filename* em UTF-8', () => {
    expect(
      nomeDoArquivo(`attachment; filename="croqui.png"; filename*=UTF-8''croqui%20%C3%A1rea.png`),
    ).toBe('croqui área.png');
  });

  it('usa filename simples e tolera ausência', () => {
    expect(nomeDoArquivo('attachment; filename=contrato-3.pdf')).toBe('contrato-3.pdf');
    expect(nomeDoArquivo(null)).toBeNull();
  });
});
