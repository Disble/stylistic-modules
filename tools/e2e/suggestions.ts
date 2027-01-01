const counts = {
  estilo: [5, 2, 2, 2],
  puntuacion: [4, 2, 0, 1],
  lexico: [4, 2, 2, 2],
  gramatica: [4, 2, 2, 1],
  tipografia: [3, 2, 2, 0],
  ortografia: [3, 2, 2, 2],
  coherencia: [1, 0, 2, 4]
}

let serial = 0
export const cards = ['pending', 'accepted', 'rejected', 'not-applied'].flatMap((status, i) =>
  Object.entries(counts).flatMap(([category, row]) => Array.from({ length: row[i] }, () => {
    const number = String(++serial).padStart(2, '0')
    const anchor = 'palabra' + number
    return {
      id: 'c0de0000000000' + number, category, status, anchor,
      type: 'track-change', severity: 'medium',
      context: `Párrafo ${number}: Texto de prueba con ${anchor} dentro de la oración.`,
      proposed: 'corrección' + number,
      justification: 'La propuesta es más precisa y se lee mejor.',
      original: status === 'pending' ? undefined : anchor,
      failure: status === 'not-applied' ? { reason: 'not-found', message: 'No se encontró el texto.', stage: 'context' } : undefined
    }
  }))
)

export const documentText = cards.filter(card => card.status === 'pending').map(card => card.context).join('\n')
