// The [Resume] press on a conversation (hooks/resume.ts): which conversations offer it, and what a press runs and says.
import { describe, expect, test } from 'claude-code/testing'
import { isResumable, pressResume, resumeSpan, type OwnTab, type ResumeRun } from '../hooks/resume'

const OWN: OwnTab = { session: 'api', claude: 'c-2' }
const EARLIER = { session: 'api', claude: 'c-1' }

describe('isResumable', () => {
  test("an earlier conversation of the tab's own session is", () => {
    expect(isResumable(EARLIER, OWN)).toBe(true)
  })

  test("the one the tab runs now, another session's, and any in a tab of no known session are not", () => {
    expect(isResumable({ session: 'api', claude: 'c-2' }, OWN)).toBe(false)
    expect(isResumable({ session: 'web', claude: 'c-1' }, OWN)).toBe(false)
    expect(isResumable(EARLIER, null)).toBe(false)
  })
})

describe('resumeSpan', () => {
  test('is a press that names its conversation', () => {
    expect(resumeSpan(EARLIER)).toEqual({ text: '[Resume]', color: 'suggestion', resumes: EARLIER })
  })
})

describe('pressResume', () => {
  test("runs Claude Code's resume on the conversation's id and says nothing", async () => {
    const asked: ResumeRun[] = []
    const toasts: string[] = []
    await pressResume(EARLIER, args => {
      asked.push(args)
      return Promise.resolve({})
    }, line => toasts.push(line))
    expect(asked).toEqual([{ command: 'resume', args: 'c-1' }])
    expect(toasts).toEqual([])
  })

  test('a run that fails resolves the press and toasts the command to type by hand', async () => {
    const toasts: string[] = []
    await pressResume(EARLIER, () => Promise.reject(new Error('no such command')), line => toasts.push(line))
    expect(toasts).toEqual(['the conversation could not be resumed: type /resume c-1 yourself'])
  })
})
