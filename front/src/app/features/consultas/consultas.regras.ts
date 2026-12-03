import { FiltrosConsulta } from './consultas.modelos';

/** Período válido: limites opcionais e inclusivos; início não posterior ao fim (RN23). */
export function periodoValido(f: FiltrosConsulta): boolean {
  return !f.dataInicio || !f.dataFim || f.dataInicio <= f.dataFim;
}

/** Remove filtros vazios antes do envio; os critérios são cumulativos (interseção). */
export function filtrosEfetivos(f: FiltrosConsulta): FiltrosConsulta {
  const r: FiltrosConsulta = {};
  if (f.projetoId) r.projetoId = f.projetoId;
  if (f.subBaciaId) r.subBaciaId = f.subBaciaId;
  if (f.dataInicio) r.dataInicio = f.dataInicio;
  if (f.dataFim) r.dataFim = f.dataFim;
  return r;
}
