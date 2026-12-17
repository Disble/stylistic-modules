/** Reads and writes text files in the plugin's folder; a file that does not exist reads as undefined. */
export interface FileIO {
  read(name: string): Promise<string | undefined>
  write(name: string, text: string): Promise<void>
}
