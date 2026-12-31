// The inquiry's inline svg icons. Every icon has explicit width and height so Internet Explorer 11 sizes it.
import { svgEl } from '../kit/dom/dom'

/** The sparkle of the assistant avatar: viewBox 24, a 1.5 stroke and no fill. */
export function createAvatarIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 15,
    height: 15,
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.5,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  }))
  return svg
}

/** A Fluent chevron that points up, used by the reference and sources toggles. */
export function createChevronUpIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M4.15 12.5a.5.5 0 0 1 0-.7L9.65 6.4a.5.5 0 0 1 .7 0l5.5 5.4a.5.5 0 0 1-.7.7L10 7.56l-5.15 4.94a.5.5 0 0 1-.7 0Z',
    fill: 'currentColor'
  }))
  return svg
}

/** A Fluent chevron that points right, used by the steps and the summary. */
export function createChevronRightIcon(size: number, className?: string): SVGElement {
  const svg = svgEl('svg', {
    width: size,
    height: size,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  if (className) svg.setAttribute('class', className)
  svg.appendChild(svgEl('path', {
    d: 'M7.5 4.15a.5.5 0 0 0-.7.7L11.94 10l-5.14 5.15a.5.5 0 0 0 .7.7l5.5-5.5a.5.5 0 0 0 0-.7l-5.5-5.5Z',
    fill: 'currentColor'
  }))
  return svg
}

/** The Fluent send arrow, 20 px. */
export function createSendIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M2.18 2.11a.5.5 0 0 1 .54-.06l15 7.5a.5.5 0 0 1 0 .9l-15 7.5a.5.5 0 0 1-.7-.58L3.98 10 2.02 2.63a.5.5 0 0 1 .16-.52m2.7 8.39-1.61 6.06L16.38 10 3.27 3.44 4.88 9.5h6.62a.5.5 0 1 1 0 1z',
    fill: 'currentColor'
  }))
  return svg
}

/** The Fluent globe, 20 px, for the web permission button. */
export function createGlobeIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('circle', { cx: 10, cy: 10, r: 7.25, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }))
  svg.appendChild(svgEl('path', { d: 'M2.75 10h14.5M10 2.75c2.4 2 3.6 4.4 3.6 7.25s-1.2 5.25-3.6 7.25M10 2.75C7.6 4.75 6.4 7.15 6.4 10s1.2 5.25 3.6 7.25', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }))
  return svg
}

/** The Fluent StopFilled icon, 20 px, for stopping the answer. */
export function createStopIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M4.5 3C3.67 3 3 3.67 3 4.5v11c0 .83.67 1.5 1.5 1.5h11c.83 0 1.5-.67 1.5-1.5v-11c0-.83-.67-1.5-1.5-1.5h-11Z',
    fill: 'currentColor'
  }))
  return svg
}

/** The Fluent WarningRegular icon, 20 px, for a notice. */
export function createWarningIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M10 2.5c.4 0 .77.21.98.56l7.5 12.5A1.14 1.14 0 0 1 17.5 17h-15a1.14 1.14 0 0 1-.98-1.44l7.5-12.5c.21-.35.58-.56.98-.56Zm0 1.02L2.5 16h15L10 3.52ZM10 7.5a.5.5 0 0 1 .5.5v3.5a.5.5 0 0 1-1 0V8a.5.5 0 0 1 .5-.5Zm0 6.25a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Z',
    fill: 'currentColor'
  }))
  return svg
}

/** The Fluent ArrowClockwiseRegular icon, 20 px, for retrying a question. */
export function createRetryIcon(): SVGElement {
  const svg = svgEl('svg', {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    'aria-hidden': 'true',
    focusable: 'false'
  })
  svg.appendChild(svgEl('path', {
    d: 'M4 10a6 6 0 0 1 10.47-4H12.5a.5.5 0 0 0 0 1h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-1 0v1.6a7 7 0 1 0 1.98 4.36.5.5 0 1 0-1 .08L16 10a6 6 0 0 1-12 0',
    fill: 'currentColor'
  }))
  return svg
}
