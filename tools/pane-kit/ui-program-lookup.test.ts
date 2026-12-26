import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { lookUpProgramsOnPathOnly } from '../../plugins/teamrig-ui/ui/program-lookup.ts';

const NAME = 'NoDefaultCurrentDirectoryInExePath';

/** The environment `env` becomes on `platform`. */
function after(env: Record<string, string | undefined>, platform: string): Record<string, string | undefined> {
  lookUpProgramsOnPathOnly(env, platform);
  return env;
}

describe('where the UI looks its programs up', () => {
  it('turns the switch on under Windows, and keeps a value already there', () => {
    assert.deepEqual(after({}, 'win32'), { [NAME]: '1' });
    assert.deepEqual(after({ [NAME]: 'yes' }, 'win32'), { [NAME]: 'yes' });
  });

  it('leaves the environment alone on the other systems', () => {
    for (const platform of ['linux', 'darwin']) assert.deepEqual(after({}, platform), {}, platform);
  });
});
