/** The id Obsidian knows the pane's view by. */
export const PANE_VIEW_TYPE = 'stylistic-pane'

/** The pane's name. */
export const PANE_NAME = 'Stylistic'
/** The icon Obsidian draws for the pane. */
export const PANE_ICON = 'spell-check'

/** The class of the frame the shared pane is drawn in. */
export const FRAME_CLASS = 'stylistic-pane-frame'
/** The element of the frame's page the pane is mounted on, as in Word's task pane page. */
export const CONTAINER_ID = 'container'

/**
 * The page of the frame: the layout Word's task pane gets from its own page (`taskpane.css`), applied here to a page
 * of its own. The frame keeps Obsidian's styles out of the pane (its `button` rule paints over Fluent's buttons) and
 * the pane's rules out of Obsidian, so none of these rules can reach anything outside the pane.
 */
export const FRAME_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
html, body { width: 100%; height: 100%; margin: 0; padding: 0; background: #fafafa; }
#${CONTAINER_ID}, #${CONTAINER_ID} > * { height: 100%; }
#app-body { display: flex; flex-direction: column; box-sizing: border-box; padding: 20px 16px 0; height: 100%; overflow: hidden; }
</style></head><body><div id="${CONTAINER_ID}"></div></body></html>`

/** The class Obsidian puts on the window's body while it draws its dark theme. */
export const DARK_THEME_CLASS = 'theme-dark'

/** The ribbon icon's tooltip. */
export const RIBBON_TITLE = 'Revisar la nota con Stylistic'
/** The command's name. */
export const COMMAND_NAME = 'Abrir el panel de Stylistic'
