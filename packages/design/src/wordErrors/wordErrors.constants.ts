/** What the pane shows for each error code that Word reports. */
export const WORD_ERROR_MESSAGES = {
  AccessDenied: 'El documento está protegido o es de solo lectura.',
  InvalidArgument: 'Argumento inválido al comunicarse con Word.',
  ItemNotFound: 'No se encontró el elemento solicitado en el documento.'
} as const

/** What the pane shows for a thrown value that cannot be turned into text. */
export const UNSERIALIZABLE_ERROR_MESSAGE = 'Error no serializable'
