import { expect, test } from 'bun:test';
import { validateRun } from '../scripts/assemble-qualification-candidate.ts';

const revision = 'a'.repeat(40);
const files = ['test/a.test.ts', 'test/b.test.ts'];
const log = `Source ${revision} files 2\nbun test\ntest/a.test.ts:\n(pass) selected a [1ms]\ntest/b.test.ts:\n(pass) selected b [1ms]\n(skip) windows only\n 2 pass\n 1 skip\n 0 fail\nRan 3 tests across 2 files.\n`;

test('accepts the complete exact run and explicit selected cases', () => {
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}, {name:'selected b',testId:files[1]!}], ['windows only'])).not.toThrow();
});

test('rejects incomplete, substituted, failed and skipped direct evidence', () => {
  expect(() => validateRun(log, 'test/a.test.ts\ntest/a.test.ts', revision, files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log.replace('(pass) selected b', '(skip) selected b'), files.join('\n'), revision, files, [{name:'selected b',testId:files[1]!}], ['windows only', 'selected b'])).toThrow();
  expect(() => validateRun(log.replace('0 fail', '1 fail'), files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}], [])).toThrow();
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[1]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log, files.join('\n'), 'b'.repeat(40), files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
});
