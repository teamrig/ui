/** Windows' own switch: while a process has it, whatever its value, a bare program name is looked up on PATH only. */
const PATH_ONLY_VAR = 'NoDefaultCurrentDirectoryInExePath'

/**
 * Makes every program the UI starts by a bare name (`node`) come from PATH, never from the folder it runs in (T8023).
 * Windows looks in that folder first. Node.js asks Windows about the process's own environment, not the child's, so
 * the entry calls this before it starts anything; the children inherit it. Other systems never look in the current
 * folder, so nothing changes there.
 */
export function lookUpProgramsOnPathOnly(env: Record<string, string | undefined>, platform: string): void {
  if (platform === 'win32') env[PATH_ONLY_VAR] ??= '1'
}
