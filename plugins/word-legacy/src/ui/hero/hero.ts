// The idle and error heroes, the selection preview and the restoring skeleton. Same frame as the main add-in's
// AnalysisHeroShell: the illustration and the copy are centred in the free space, the actions sit at the bottom.
import { ANALYSIS_ERROR_COPY, ANALYZE_BUTTON_COPY, buildSelectionPreviewLabel, IDLE_HERO_COPY, RESTORING_LABEL } from '@stylistic/design'
import { el } from '../kit/dom/dom'
import { createButton } from '../kit/button/button'
import { createIcon } from '../kit/icon/icon'
import { createSpinner } from '../kit/spinner/spinner'
import { errorArt, idleArt, shell } from './hero.helpers'

/** The primary call to action: full width, with the wand icon, or a spinner and "Analizando..." while it works. */
export function analyzeButton(busy: boolean, onClick: () => void): HTMLElement {
  const node = createButton({ label: busy ? ANALYZE_BUTTON_COPY.loadingLabel : ANALYZE_BUTTON_COPY.label, variant: 'primary', block: true, icon: busy ? undefined : createIcon({ name: 'wand', size: 20 }), disabled: busy, onClick: onClick })
  if (busy) node.insertBefore(createSpinner({ size: 'small' }), node.firstChild)
  return node
}

/** The single-line chip that says a selection is active (SelectionPreview). */
export function selectionPreview(charCount: number, text: string): HTMLElement {
  const node = el('div', 'selection-preview')
  node.setAttribute('role', 'status')
  node.appendChild(createIcon({ name: 'selection', size: 16 }))
  node.appendChild(el('span', 'selection-label', buildSelectionPreviewLabel(charCount)))
  node.setAttribute('title', '“' + text + '”')
  return node
}

/** The idle screen: the analyse button, with the selection and a note if there is one. */
export function idleHero(options: { note?: string; selection?: { count: number; text: string }; busy: boolean; onAnalyze: () => void }): HTMLElement {
  const copy = el('div', 'hero-copy')
  copy.appendChild(el('h2', 'hero-title', IDLE_HERO_COPY.title))
  copy.appendChild(el('p', 'hero-subtitle', IDLE_HERO_COPY.subtitle))
  if (options.note) {
    const note = el('p', 'hero-note', options.note)
    note.setAttribute('role', 'status')
    copy.appendChild(note)
  }
  const actions: HTMLElement[] = [analyzeButton(options.busy, options.onAnalyze)]
  if (options.selection) actions.push(selectionPreview(options.selection.count, options.selection.text))
  return shell(copy, idleArt(), actions)
}

/** The screen for a hub that is not ready or an analysis that failed. */
export function errorHero(options: { message: string; retryQuery: boolean; onRetry: () => void; selection?: { count: number; text: string } }): HTMLElement {
  const retry = options.retryQuery ? ANALYSIS_ERROR_COPY.retryQuery : ANALYSIS_ERROR_COPY.retryAnalysis
  const copy = el('div', 'hero-copy')
  copy.appendChild(el('h2', 'hero-title hero-title-error', retry.title))
  copy.appendChild(el('p', 'hero-text', options.message))
  copy.appendChild(el('p', 'hero-guidance', retry.guidance))
  const actions: HTMLElement[] = [createButton({ label: retry.actionLabel, variant: 'primary', block: true, onClick: options.onRetry })]
  if (options.selection) actions.push(selectionPreview(options.selection.count, options.selection.text))
  const hero = shell(copy, errorArt(), actions)
  hero.className = 'hero hero-error'
  hero.setAttribute('role', 'alert')
  return hero
}

/** The placeholder shown while the remembered review is read. */
export function restoringSkeleton(): HTMLElement {
  const root = el('div', 'skel')
  root.setAttribute('role', 'status')
  root.appendChild(el('p', 'skel-label', RESTORING_LABEL))
  const widths = ['40%', '60%']
  for (let i = 0; i < widths.length; i++) {
    const bar = el('div', 'skel-bar')
    bar.style.width = widths[i] as string
    bar.style.height = '16px'
    root.appendChild(bar)
  }
  for (let c = 0; c < 3; c++) {
    const card = el('div', 'skel-card')
    const heights = ['16px', '12px', '20px', '12px']
    for (let i = 0; i < heights.length; i++) {
      const bar = el('div', 'skel-bar')
      bar.style.height = heights[i] as string
      bar.style.width = i === 3 ? '70%' : '100%'
      card.appendChild(bar)
    }
    card.appendChild(el('span', 'skel-btn'))
    card.appendChild(el('span', 'skel-btn'))
    root.appendChild(card)
  }
  return root
}