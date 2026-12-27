// Tests of the Windows fixture that make the plugin write a file at a C:/ path run on a Windows host only. On any other
// host the engine refuses a file write whose path holds a colon before the fixture's hooks see it ("fs.write: takes
// plain names (host check)"), so what the plugin writes there never arrives. Such a test is declared with windowsTest
// (hostTest in a loop over both fixtures): there it is skipped, its title says so and the reason is printed once a file.

import { test } from 'claude-code/testing'
import type { TestRest } from 'claude-code/testing'

/** Whether the suite runs on a Windows host: the address of this file starts with a drive there. */
export const IS_WINDOWS_HOST = /^file:\/\/\/[A-Za-z]:\//.test(import.meta.url)

/** What the title of a skipped test ends with. */
export const WINDOWS_ONLY_MARK = ' [skipped: runs on a Windows host only]'

/** The reason, printed once by each test file that skips. */
export const WINDOWS_ONLY_REASON =
  'skipped: a test of the Windows fixture that writes at a C:/ path runs on a Windows host only; on this host the engine refuses a file write whose path holds a colon ("fs.write: takes plain names (host check)")'

let isSaid = false

/** A test that needs a Windows host: run there; on any other host a test of the same title, marked, that says why and checks nothing. */
export function windowsTest(name: string, ...rest: TestRest): void {
  if (IS_WINDOWS_HOST) {
    test(name, ...rest)
    return
  }
  test(`${name}${WINDOWS_ONLY_MARK}`, () => {
    if (!isSaid) console.log(WINDOWS_ONLY_REASON)
    isSaid = true
  })
}

/** In a loop over both fixtures: windowsTest for the Windows one, test for the other. */
export const hostTest = (isWindowsFixture: boolean): typeof windowsTest => (isWindowsFixture ? windowsTest : test)
