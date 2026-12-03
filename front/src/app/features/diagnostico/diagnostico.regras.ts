import { Signal, signal } from '@angular/core';
import { Grupo } from '../configuracao/configuracao.modelos';
import { Resposta, StatusDiagnostico } from './diagnostico.modelos';

/** Regras puras da TL06; não substituem as validações da API. */

/** Respostas indexadas por pergunta. */
export type MapaRespostas = ReadonlyMap<string, string>;

/** Lê respostasJson; conteúdo inválido equivale a nenhuma resposta salva. */
export function lerRespostas(respostasJson: string | null | undefined): Map<string, string> {
  const mapa = new Map<string, string>();
  try {
    const lista = JSON.parse(respostasJson ?? '[]');
    if (!Array.isArray(lista)) return mapa;
    for (const r of lista) {
      if (typeof r?.perguntaId === 'string' && typeof r?.alternativaId === 'string') {
        mapa.set(r.perguntaId, r.alternativaId);
      }
    }
  } catch {
    /* sem respostas */
  }
  return mapa;
}

/**
 * Conjunto completo a enviar, na ordem do questionário. Respostas a perguntas que
 * não existem na versão fixada são descartadas (a API as recusaria).
 */
export function montarRespostas(grupos: Grupo[], respostas: MapaRespostas): Resposta[] {
  const lista: Resposta[] = [];
  for (const g of grupos) {
    for (const p of g.perguntas) {
      const alternativaId = respostas.get(p.id);
      if (alternativaId !== undefined && p.alternativas.some((a) => a.id === alternativaId)) {
        lista.push({ perguntaId: p.id, alternativaId });
      }
    }
  }
  return lista;
}

export interface Progresso {
  obrigatorias: number;
  obrigatoriasRespondidas: number;
  respondidas: number;
  total: number;
  /** Perguntas obrigatórias ainda sem resposta, na ordem do questionário (MSG07). */
  pendentes: { perguntaId: string; texto: string; grupo: string }[];
}

export function progresso(grupos: Grupo[], respostas: MapaRespostas): Progresso {
  const r: Progresso = {
    obrigatorias: 0,
    obrigatoriasRespondidas: 0,
    respondidas: 0,
    total: 0,
    pendentes: [],
  };
  for (const g of grupos) {
    for (const p of g.perguntas) {
      r.total++;
      const respondida = respostas.has(p.id);
      if (respondida) r.respondidas++;
      if (p.obrigatoria) {
        r.obrigatorias++;
        if (respondida) r.obrigatoriasRespondidas++;
        else r.pendentes.push({ perguntaId: p.id, texto: p.texto, grupo: g.nome });
      }
    }
  }
  return r;
}

/** Perguntas cuja resposta atual difere da última confirmada pela API. */
export function naoSalvas(atuais: MapaRespostas, confirmadas: MapaRespostas): Set<string> {
  const ids = new Set<string>();
  for (const [id, alt] of atuais) if (confirmadas.get(id) !== alt) ids.add(id);
  for (const id of confirmadas.keys()) if (!atuais.has(id)) ids.add(id);
  return ids;
}

/** Respostas só podem mudar fora do estado concluído (RN14). */
export function editavel(status: StatusDiagnostico): boolean {
  return status !== 'CONCLUIDO';
}

export type EstadoSalvamento = 'salvo' | 'pendente' | 'salvando' | 'erro';

/**
 * Serializa o salvamento progressivo: nunca há dois envios simultâneos, e cada envio
 * leva o estado mais recente. Assim uma resposta antiga não sobrescreve uma nova (TL06).
 * Falhas não são repetidas automaticamente; a próxima alteração ou um pedido explícito
 * (descarregar) tenta de novo com o conjunto completo.
 */
export class FilaSalvamento<T> {
  private readonly _estado = signal<EstadoSalvamento>('salvo');
  private readonly _falha = signal<unknown>(null);
  readonly estado: Signal<EstadoSalvamento> = this._estado.asReadonly();
  readonly falha: Signal<unknown> = this._falha.asReadonly();

  private ultimo: { valor: T } | null = null;
  private sujo = false;
  private emVoo: Promise<void> | null = null;

  constructor(private readonly enviar: (valor: T) => Promise<void>) {}

  /** Registra o estado mais recente e inicia o envio se não houver outro em andamento. */
  agendar(valor: T): void {
    this.ultimo = { valor };
    this.sujo = true;
    if (this.emVoo) return;
    this._estado.set('pendente');
    this.emVoo = this.ciclo();
  }

  /** Aguarda o envio em andamento e, se ainda houver pendência ou falha, tenta mais uma vez. */
  async descarregar(): Promise<boolean> {
    if (this.emVoo) await this.emVoo;
    if (this._estado() === 'erro' && this.ultimo) {
      this.sujo = true;
      this.emVoo = this.ciclo();
      await this.emVoo;
    }
    return this._estado() === 'salvo';
  }

  /** Descarta pendências sem enviar (ex.: ao recarregar o registro do servidor). */
  reiniciar(): void {
    this.ultimo = null;
    this.sujo = false;
    this._falha.set(null);
    if (!this.emVoo) this._estado.set('salvo');
  }

  private async ciclo(): Promise<void> {
    try {
      while (this.sujo && this.ultimo) {
        this.sujo = false;
        const { valor } = this.ultimo;
        this._estado.set('salvando');
        this._falha.set(null);
        try {
          await this.enviar(valor);
        } catch (erro) {
          this._falha.set(erro);
          this._estado.set('erro');
          return;
        }
      }
      this._estado.set('salvo');
    } finally {
      this.emVoo = null;
    }
  }
}
