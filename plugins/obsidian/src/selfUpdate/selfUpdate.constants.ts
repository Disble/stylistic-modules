/** The plugin files the hub rewrites to install a new version; a change to any of them may mean an update. */
export const UPDATE_FILES = ['manifest.json', 'main.js', 'styles.css']

/** How long the plugin's files stay unchanged before it looks at the version on disk: the hub writes the three files about 20 ms apart. */
export const SETTLE_MS = 1000
