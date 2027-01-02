// The [Resume] press on a conversation: which conversations offer it, its words, and what a press does. It runs Claude
// Code's own /resume in the tab the pane is in, so only a conversation of the tab's own session offers it: another
// session's would continue in the wrong tab. The one the tab runs now offers none, there being nothing to go back to.
import type { LogRead } from '../types'
import type { Span } from './rows'

/** Claude Code's command that continues a conversation in the tab it is run in. */
export const RESUME_COMMAND = 'resume'

/** The tab the pane is drawn in: the session it runs as, and the id of the Claude Code conversation it runs now. */
export type OwnTab = { readonly session: string; readonly claude: string }

/** The command a press runs, as the engine takes it. */
export type ResumeRun = { readonly command: string; readonly args: string }

/** Whether `read` can continue in the tab `own`: an earlier conversation of its session. A tab of no known session, null, offers none. */
export function isResumable(read: LogRead, own: OwnTab | null): boolean {
  return own !== null && read.session === own.session && read.claude !== own.claude
}

/** The words of the press that continues `read`. */
export function resumeSpan(read: LogRead): Span {
  return { text: '[Resume]', color: 'suggestion', resumes: read }
}

/** The toast line when the command did not run, with what to type instead. */
export function resumeFailedLine(read: LogRead): string {
  return `the conversation could not be resumed: type /${RESUME_COMMAND} ${read.claude} yourself`
}

/**
 * A press of the button: asks `run` for the command that continues `read`. It never rejects, since the button drops its
 * promise: a run that fails is told in a toast, never left as an unhandled rejection.
 */
export async function pressResume(read: LogRead, run: (args: ResumeRun) => Promise<unknown>, toast: (line: string) => void): Promise<void> {
  try {
    await run({ command: RESUME_COMMAND, args: read.claude })
  } catch {
    toast(resumeFailedLine(read))
  }
}
