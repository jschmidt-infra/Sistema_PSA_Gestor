/**
 * Catálogo de mensagens da interface (Entrega 4, MSG01–MSG16). Os códigos padronizam
 * o texto apresentado ao usuário e não substituem os códigos do JSON de erro da API.
 * Campos entre chaves no catálogo viram parâmetros e só recebem dados seguros.
 */

/** Recusa de acesso (TL01, RN12). */
export const MSG01 =
  'Não foi possível entrar com os dados informados. Confira as credenciais ou procure o administrador.';

/** Sessão expirada (todas as telas, RN12). */
export const MSG02 = 'Sua sessão terminou. Entre novamente para continuar.';

/** Bloqueio temporário (TL01, DT06). */
export function MSG03(tempo: string): string {
  return `Acesso temporariamente bloqueado. Aguarde ${tempo} antes de tentar novamente.`;
}

/** Campo inválido (formulários). */
export function MSG04(campo: string, orientacao: string): string {
  return `${campo}: ${orientacao}. Revise o dado antes de salvar.`;
}

/** Levantamento incoerente (TL04, RN15). */
export const MSG05 =
  'Há fontes ativas cadastradas. Revise os registros antes de declarar ausência.';

/** Configuração pendente (TL05/TL06, RN02). */
export const MSG06 =
  'Não foi possível apurar. Solicite a configuração válida da metodologia e dos pesos ao administrador.';

/** Obrigatória ausente (TL06, RN14). */
export const MSG07 = 'Responda às perguntas obrigatórias indicadas antes de concluir.';

/** Área inválida (TL07, RN13); `areaTotal` já formatada, com a unidade. */
export function MSG08(areaTotal: string): string {
  return `A área contratada deve ser maior que zero e não exceder ${areaTotal}.`;
}

/** Documento desatualizado (TL08, RN19). */
export const MSG09 =
  'O documento está ausente ou os dados mudaram. Revise e gere novamente antes de aprovar.';

/** Reserva insuficiente (TL08, RN16). */
export const MSG10 =
  'O projeto não possui saldo disponível para reservar o valor anual do contrato.';

/** Conferência incompleta (TL09, RN11). */
export const MSG11 =
  'Consolidação financeira incompleta. Os totais são indicativos; revise os registros identificados antes de utilizá-los.';

/** Chave conflitante (TL10, DT02). */
export const MSG12 =
  'Esta chave já foi usada com outros dados ou usuário. Consulte o registro antes de prosseguir.';

/** Resultado desconhecido (TL10, DT02). */
export const MSG13 =
  'Não foi possível confirmar o resultado. Mantenha a mesma chave e consulte o pagamento antes de reenviar.';

/** Serviço indisponível (todas as telas). */
export const MSG14 =
  'O serviço está indisponível. O preenchimento nesta tela foi preservado; confirme o resultado antes de repetir uma gravação.';

/** Sem dados (consultas, RN23). */
export const MSG15 = 'Não há registros para o recorte selecionado.';

/** Sucesso, após confirmação da API. */
export function MSG16(operacao: string, identificador: string | number): string {
  return `${operacao} concluída. Registro ${identificador}.`;
}
