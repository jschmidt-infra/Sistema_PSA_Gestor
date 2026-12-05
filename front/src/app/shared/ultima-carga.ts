/**
 * Evita que uma resposta antiga sobrescreva uma mais nova. Ao trocar de página
 * ou de filtro rapidamente, as requisições podem voltar fora de ordem; só a
 * carga iniciada por último aplica o resultado.
 *
 * Uso: `const atual = this.carga.iniciar(); const r = await …; if (!atual()) return;`
 */
export class UltimaCarga {
  private contador = 0;

  /** Marca o início de uma carga e devolve uma função que diz se ela ainda é a mais recente. */
  iniciar(): () => boolean {
    const numero = ++this.contador;
    return () => numero === this.contador;
  }
}
