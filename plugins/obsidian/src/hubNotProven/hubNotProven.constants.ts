/** Why a request was not sent; the hub client puts it after "No se pudo conectar con el hub: ". */
export const PROOF_FAILED_DETAIL = 'no se pudo comprobar la identidad del hub'

/** The status the error carries so the hub client does not retry it: a proof that failed will not heal in seconds. */
export const PROOF_FAILED_STATUS = 403
