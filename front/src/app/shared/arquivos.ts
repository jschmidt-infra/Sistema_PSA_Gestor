import { HttpResponse } from '@angular/common/http';

/**
 * Entrega ao usuário um arquivo baixado pela API (croqui ou PDF do contrato).
 * O download passa pelo HttpClient para usar o cookie de sessão e o tratamento
 * de erros comum; o arquivo nunca é acessado por URL direta do bucket.
 */
export function salvarArquivo(resposta: HttpResponse<Blob>, nomePadrao: string): void {
  if (!resposta.body) return;
  const nome = nomeDoArquivo(resposta.headers.get('Content-Disposition')) ?? nomePadrao;
  const url = URL.createObjectURL(resposta.body);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Lê filename* (RFC 5987) ou filename do cabeçalho Content-Disposition. */
export function nomeDoArquivo(cabecalho: string | null): string | null {
  if (!cabecalho) return null;
  const estendido = /filename\*=UTF-8''([^;]+)/i.exec(cabecalho);
  if (estendido) {
    try {
      return decodeURIComponent(estendido[1].trim());
    } catch {
      // Valor malformado: tenta o filename simples.
    }
  }
  const simples = /filename="?([^";]+)"?/i.exec(cabecalho);
  return simples ? simples[1].trim() : null;
}
