/** The one Node call the token test makes: the plugin's type check has no Node typings. */
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string
}
