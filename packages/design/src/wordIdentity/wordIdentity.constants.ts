/** Thrown when this version of Office cannot keep the document's identity. */
export const IDENTITY_UNSUPPORTED_MESSAGE = 'Tu versión de Office no soporta la identidad persistida de documento para Stylistic.'

/** Thrown when saving the document's identity failed without a message. */
export const IDENTITY_NOT_PERSISTED_MESSAGE = 'No se pudo persistir el documentUuid en la configuración del documento.'

/** Thrown when there is no way to generate the document's identity. */
export const IDENTITY_NO_CRYPTO_MESSAGE = 'No hay una API criptográfica disponible para generar documentUuid.'
