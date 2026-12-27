// The sign-off guard's reading (guard.ts, signoffReading), rule by rule: each option of each wrapper, what a heredoc's
// reader makes of its body, code inside code, and the bound on its work. signoffReading is asked alone, since
// signoffVerdict also refuses what guard-before.ts refuses. The lists are written out here, never taken from guard.ts.

import { describe, expect, test } from 'claude-code/testing'
import { commandsOf, signoffDenyText, signoffReading, signoffVerdict } from '../hooks/guard'

const RESET = 'git reset --hard'
const reading = (command: string, dialect: 'bash' | 'powershell' = 'bash') => signoffReading(command, dialect)?.how
const refuses = (commands: readonly string[], how = RESET) => {
  for (const command of commands) expect({ command, how: reading(command) }).toEqual({ command, how })
}
const passes = (commands: readonly string[]) => {
  for (const command of commands) expect({ command, how: reading(command) }).toEqual({ command, how: undefined })
}
const fed = (command: string, delimiter = "'EOF'") => `${command.includes('<<') ? command : `${command} <<${delimiter}`}\n${RESET}\nEOF`

/** The wrapper, its operands, its short options that take a value, its long ones; `x` stands for a value unless one is given. */
const OPTIONS: readonly [wrapper: string, operands: string, short: string, long: string, value?: string][] = [
  ['timeout', '60', 'k s', 'kill-after signal'],
  ['gtimeout', '60', 'k s', 'kill-after signal'],
  ['nice', '', 'n', 'adjustment'],
  ['ionice', '', 'c n p P u', 'class classdata pid pgid uid'],
  ['chrt', '10', 'T P D p', 'sched-runtime sched-period sched-deadline pid', '5'],
  ['taskset', '0x3', '', ''],
  ['numactl', '', 'N m i C p P w', 'cpunodebind cpubind membind interleave weighted-interleave physcpubind preferred preferred-many'],
  ['stdbuf', '', 'i o e', 'input output error'],
  ['env', '', 'u C a', 'unset chdir argv0'],
  ['sudo', '', 'C D R T U a c g h p r t u', 'chdir chroot close-from command-timeout group host login-class other-user prompt role type user'],
  ['doas', '', 'u C a', ''],
  ['su', 'bob', 'C g G s T w', 'group supp-group shell whitelist-environment'],
  ['runuser', 'bob', 'C g G s T w', 'group supp-group shell whitelist-environment'],
  ['runuser', '', 'u', 'user'],
  ['setpriv', '', '', 'ruid euid reuid rgid egid regid groups inh-caps ambient-caps bounding-set securebits pdeathsig ptracer selinux-label apparmor-profile landlock-access landlock-rule seccomp-filter'],
  ['chroot', '/m', '', 'userspec groups'],
  ['unshare', '', 'R w S G l', 'root wd setuid setgid map-user map-group map-users map-groups propagation setgroups load-interp monotonic boottime'],
  ['systemd-run', '', 'H M p u E', 'host machine property unit setenv description slice service-type uid gid nice working-directory background job-mode on-active on-boot on-startup on-unit-active on-unit-inactive on-calendar path-property socket-property timer-property'],
  ['strace', '', 'a b e E I o O p P s S u U X', 'output attach user env string-limit columns trace trace-path signal status inject fault interruptible summary-sort-by summary-columns summary-syscall-overhead const-print-style'],
  ['caffeinate', '', 't w', ''],
  ['unbuffer', '', '', ''],
  ['script', 'f', 'B E I O T m o t', 'log-io log-out log-in log-timing logging-format echo output-limit'],
  ['time', '', 'f o', 'format output'],
  ['nohup', '', '', ''],
  ['setsid', '', '', ''],
  ['flock', '/l', 'w E', 'wait timeout conflict-exit-code'],
  ['xargs', '', 'a d E I L n P s', 'arg-file delimiter max-args max-procs max-chars process-slot-var'],
  ['parallel', '', 'a C d E I J j L N n P s S', 'arg-file colsep col-sep delimiter delay env basefile halt halt-on-error joblog jobs load max-args max-procs max-replace-args max-chars memfree nice profile results retries return shebang-wrap sshlogin sshloginfile tagstring timeout tmpdir transferfile workdir wd'],
  ['watch', '', 'n q s', 'interval equexit shotsdir'],
  ['ssh', 'h', 'B b c D E e F I i J L l m O o P p Q R S W w', ''],
  ['docker', 'exec c', 'H c l', 'host context config log-level tlscacert tlscert tlskey'],
  ['docker exec', 'c', 'e u w', 'detach-keys env env-file user workdir'],
  ['docker run', 'img', 'a c e h l m p u v w', 'name network mount gpus pull memory env user workdir volume publish label'],
  ['devcontainer exec', '', '', 'user-data-folder docker-path docker-compose-path container-data-folder container-system-data-folder workspace-folder container-id id-label config override-config log-level log-format terminal-columns terminal-rows default-user-env-probe remote-env'],
  ['exec', '', 'a', ''],
  ['command', '', '', ''],
  ['builtin', '', '', ''],
  ['busybox', '', '', ''],
]

describe('guard.ts: the options of each wrapper', () => {
  test('every option that takes a value, as the next word, joined and with =: the command behind it is found, and a word after another command is none', () => {
    for (const [wrapper, operands, short, long, value = 'x'] of OPTIONS) {
      const forms = [
        '',
        ...short.split(' ').filter(Boolean).flatMap(letter => [`-${letter} ${value}`, `-${letter}${value}`]),
        ...long.split(' ').filter(Boolean).flatMap(name => [`--${name} ${value}`, `--${name}=${value}`]),
      ]
      for (const form of forms) {
        // Between `runuser -u` and its command stands no user; without the option one does.
        if (wrapper === 'runuser' && operands === '' && form === '') continue
        const before = [wrapper, form, operands].filter(Boolean).join(' ')
        refuses([`${before} ${RESET}`, `/usr/bin/${before} bash -c '${RESET}'`])
        passes([`${before} git status`, `${before} echo ${RESET}`])
      }
    }
  })

  test('git, a shell or a wrapper where a value or an operand could stand is the command', () => {
    refuses([
      `sudo -u ${RESET}`, `timeout ${RESET}`, `timeout -s ${RESET}`, `timeout bash -c '${RESET}'`, `nice -n bash -c '${RESET}'`, `sudo -u bash -c '${RESET}'`, `ssh sudo -u x ${RESET}`, `time timeout -s xargs -I ${RESET}`, `timeout -s env -S 'git -C /r reset --hard'`, `timeout pwsh -c '${RESET}'`,
      // And the value it also may be.
      `sudo -u node ${RESET}`, `sudo -u git ${RESET}`, `ssh -l git h ${RESET}`,
    ])
  })

  test('docker run: an option that takes no value leaves the image where it is', () => {
    for (const flag of 'detach disable-content-trust help init interactive no-healthcheck oom-kill-disable privileged publish-all quiet read-only rm sig-proxy tty use-api-socket'.split(' ')) {
      refuses([`docker run --${flag} img ${RESET}`])
      passes([`docker run --${flag} img echo ${RESET}`])
    }
  })

  test('the forms with rules of their own', () => {
    refuses([
      `chrt -o ${RESET}`, `runuser -u bob -- ${RESET}`, `runuser --user=bob ${RESET}`, `sudo -nu bob ${RESET}`, `SUDO GIT reset --hard`, `A=1 ${RESET}`, `! ${RESET}`, `if -x ${RESET}`, `< /dev/null ${RESET}`, `</dev/null ${RESET}`, `nohup < f ${RESET}`, `nohup <f ${RESET}`,
      // The command line a wrapper is given.
      `su -c '${RESET}'`, `su -c'${RESET}'`, `su bob --command '${RESET}'`, `su bob --command='${RESET}'`, `su --session-command '${RESET}'`, `runuser -l bob -c '${RESET}'`, `runuser bob --command '${RESET}'`, `runuser bob --session-command='${RESET}'`,
      `script -qec '${RESET}'`, `script --command '${RESET}' f`, `flock /l -c '${RESET}'`, `flock /l --command '${RESET}'`, `flock /l -c ${RESET}`, `watch '${RESET}'`, `watch ${RESET}`, `ssh h 'cd /r; ${RESET}'`, `parallel '${RESET}'`,
      // One quoted line for a shell, and words that keep their quoting.
      `sudo -s '${RESET}'`, `sudo -i '${RESET}'`, `sudo -iu bob '${RESET}'`, `sudo --shell '${RESET}'`, `sudo --login '${RESET}'`, `watch -x git -C '/my repo' reset --hard`, `watch --exec git -C '/my repo' reset --hard`, `watch -x '${RESET}'`,
      // The image's program.
      `docker run --entrypoint sh img -c '${RESET}'`, `docker run --entrypoint=/bin/sh img -c '${RESET}'`, `docker run --rm --entrypoint /usr/bin/env img ${RESET}`, `docker run --entrypoint=git img reset --hard`, `docker run --entrypoint '' img ${RESET}`,
      // What was refused before {} was read as a word.
      `foo {} ${RESET}`,
      // An escaped line break.
      `git \\\n reset \\\n --hard`, `echo "a\\\nb"; ${RESET}`, `bash -c "git re\\\nset --hard"`,
    ])
    passes([`chrt -o echo ${RESET}`, `nice -- -n 5 ${RESET}`, `docker ps ${RESET}`, `docker run --entrypoint=echo img ${RESET}`, `sudo -u bob '${RESET}'`, `ssh -T h`, `script git.log`])
  })

  test('env -S: the text is split as its quotes say, the words after it stay as they are', () => {
    refuses([
      `env -S '${RESET}'`, `env -S'${RESET}'`, `env --split-string='${RESET}'`, `env --split-string '${RESET}'`, `env -S ${RESET}`, `env -S '-i A=1 ${RESET}'`, `env -S "git -C '/my repo' reset --hard"`, `env -S "bash -c '${RESET}'"`,
      `env -S git -C '/my repo' reset --hard`, `env -vS git -C '/my repo' reset --hard`, `env --split-string= git -C '/my repo' reset --hard`, `/usr/bin/env -S git -C '/my repo' reset --hard`, `env -S git -c 'user.name=A B' reset --hard`, `env -S git -c 'a.b=;' reset --hard`,
      `env -S A=1 B='x y' ${RESET}`, `env -S bash -c "git -C '/my repo' reset --hard"`, `env -S bash -c 'git -C "$HOME/my repo" reset --hard'`, `env -S git reset \\\n --hard`,
      // Env runs no `;`: refused all the same, as a line.
      `env -S 'cd /r; ${RESET}'`,
    ])
    passes([`env -S 'git status'`, `env -S echo '${RESET}'`, `env -S git commit -m '${RESET}'`])
  })
})

describe('guard.ts: what reads a heredoc', () => {
  test('a data sink or an interpreter behind a bare wrapper reads text; behind a value, an operand, a redirection, several options, a path or another wrapper its body is read', () => {
    passes(['cat', 'tee f', 'sudo cat', 'sudo -n tee f', 'env cat', 'nohup cat', 'nice cat', 'time cat', 'python3 -', 'sudo python3 -', 'git commit -F -', 'cat | grep x'].map(one => fed(one)))
    refuses(
      [
        'timeout 60 cat', 'timeout 60 python3 -', 'nohup </dev/null cat', 'nohup < /dev/null cat', '</dev/null cat', '< /dev/null cat', 'sudo -n -E cat', 'nice -n 5 cat', 'env -u X cat', '/usr/bin/env cat', '/usr/bin/sudo python3 -', 'setsid cat', 'setsid python3 -', 'unbuffer cat',
        'ssh h cat', 'ssh h python3 -', "flock /l -c 'cat'", 'watch cat', 'docker exec -i c cat', 'find . -exec python3 - \\;', 'cat | timeout 5 cat', 'foo', 'bash', 'sudo bash -s', 'source /dev/stdin', 'ssh h', "ssh h ''", "cat <<'EOF' | ssh h ''", "cat <<'EOF' | parallel ''", "cat <<'EOF' | ssh h",
      ].map(one => fed(one)),
    )
  })

  test('xargs turns a body into arguments, by its path too; behind it a wrapper with no command runs the body', () => {
    passes(['xargs', 'xargs foo', 'xargs -n 1 echo', '/usr/bin/xargs foo', '/usr/bin/xargs -n 1 echo', 'cat | xargs -r foo', 'sudo xargs foo', 'xargs env foo'].map(one => fed(one)))
    refuses(['xargs env', 'xargs sudo', '/usr/bin/xargs env', "/usr/bin/xargs <<'EOF' env", "cat <<'EOF' | /usr/bin/xargs sudo", 'xargs -n 9 nice -n 5', 'xargs bash'].map(one => fed(one)))
    refuses([`xargs env <<< '${RESET}'`])
    passes([`xargs foo <<< '${RESET}'`])
  })

  test('substitutions of an unquoted body run, those of a quoted one do not', () => {
    refuses([`cat <<EOF\n$(${RESET})\nEOF`, `cat <<EOF\n\`${RESET}\`\nEOF`])
    passes([`cat <<'EOF'\n$(${RESET})\nEOF`])
  })
})

describe('guard.ts: code inside code', () => {
  test('a shell: any cluster with c, the code past the options after it, a later -c too', () => {
    refuses([
      ...['-c', '-lc', '-ce', '-cx', '-xc', '-ec', '-euxc', '-c --', '-c -x', '-c +x', '-c -x --', '-ceo pipefail', '-c -o pipefail', '-euo pipefail -c', '-O extglob -c', '--norc -c', '-x -c'].flatMap(option => ['bash', 'timeout 60 sh', '/bin/zsh', 'sudo dash'].map(shell => `${shell} ${option} '${RESET}'`)),
      `bash -c x -c '${RESET}'`, `bash -c ${RESET}`, `cmd /c ${RESET}`, `cmd /k ${RESET}`, `cmd.exe /C "${RESET}"`,
    ])
    passes([`bash -c 'git status'`, `bash -x script '${RESET}'`, `bash --check '${RESET}'`])
  })

  test('a here-string a shell reads, eval, substitutions', () => {
    refuses([`bash <<< '${RESET}'`, `timeout 60 bash -s <<< '${RESET}'`, `ssh h bash <<< '${RESET}'`, `source /dev/stdin <<< '${RESET}'`, `eval '${RESET}'`, `eval ${RESET}`, `timeout 5 bash -c 'eval "${RESET}"'`, `echo "$(${RESET})"`, `echo \`${RESET}\``])
    passes([`cat <<< '${RESET}'`, `python3 - <<< '${RESET}'`, `echo '$(${RESET})'`])
  })

  test('PowerShell: -c and -Command are read as PowerShell', () => {
    // In PowerShell "C:\" ends at its second quote; in Bash the backslash would escape it.
    refuses([`pwsh -c 'git -C "C:\\" reset --hard'`, `powershell -NoProfile -Command 'git -C "C:\\" reset --hard'`, `pwsh.exe -c ${RESET}`])
    expect(reading(`powershell -c "${RESET}"`, 'powershell')).toBe(RESET)
    passes([`pwsh -File '${RESET}'`])
  })

  test('find: each -exec, -execdir, -ok and -okdir up to its ; or +, {} a word', () => {
    refuses([
      ...['-exec', '-execdir', '-ok', '-okdir'].flatMap(run => [`find . ${run} ${RESET} \\;`, `find . ${run} git -C {} reset --hard \\;`]), `find . -exec echo a + -exec ${RESET} +`, `find . -exec echo a \\; -exec ${RESET} \\;`, `find . -exec sudo find . -exec ${RESET} \\;`,
      `find . -exec sh -c 'cd {} && ${RESET}' \\;`, `ls | xargs -I{} git -C {} reset --hard`,
    ])
    passes([`find . -name '${RESET}'`, `find . -exec git status \\; -name reset --hard`, `find . -exec git reset + --hard`])
  })

  test('19 lines inside one another are read; past 20 the command is refused as unread, and so is one that is too long', () => {
    refuses([`${'eval '.repeat(19)}${RESET}`, `${'eval '.repeat(20)}${RESET}`])
    // Each line is read once per depth: twice each would be 2^20 readings.
    passes([`${'eval '.repeat(20)}git status`])
    refuses([`${'eval '.repeat(21)}git status`, `git status; ${'cat <<<a | '.repeat(2000)}cat`], 'unread command')
    const hit = signoffVerdict(`${'eval '.repeat(21)}git status`, 'bash')
    expect(hit?.isUnread).toBe(true)
    expect(signoffDenyText('Bash', hit as NonNullable<typeof hit>)).toBe(
      'session-control: refused by the sign-off guard: this command names git and is too deep or too long for the guard to read (Bash). Write it more simply: fewer commands inside one another, or several calls with fewer commands each.',
    )
  })
})

describe('guard.ts: the bound on its work', () => {
  const fill = (unit: string, size: number, head = '', tail = '') => head + unit.repeat(Math.floor((size - head.length - tail.length) / unit.length)) + tail

  test('20 KB of everyday commands and ten shells inside one another get their verdict', () => {
    let nested = RESET
    let harmless = 'git status'
    for (let depth = 0; depth < 10; depth++) {
      nested = `bash -c "${nested.replace(/[\\"$`]/g, '\\$&')}"`
      harmless = `bash -c "${harmless.replace(/[\\"$`]/g, '\\$&')}"`
    }
    const segments = fill('git status && ', 20_000, '', 'true')
    refuses([nested, `${segments} && ${RESET}`, `timeout 60 bash -c '${segments}; ${RESET}'`])
    passes([harmless, segments, `timeout 60 bash -c '${segments}'`, fill(`never run ${RESET}\n`, 20_000, "cat > f <<'EOF'\n", 'EOF'), fill(`never run ${RESET}\n`, 1_000_000, "cat > f <<'EOF'\n", 'EOF')])
  })

  // One test each: every one may use the whole budget.
  for (const [name, command] of [
    ['bash -c bash -c', fill('bash -c ', 20_000, '', 'git status')],
    ['bash -c -- bash -c --', fill('bash -c -- ', 20_000, '', 'git status')],
    ['bash -c -c', fill('-c ', 20_000, 'bash ', 'git status')],
    ['$($(', fill('$(', 20_000, 'git status ')],
    ['a heredoc to ssh h ssh h', fill('ssh h ', 20_000, 'cat <<A | ', 'git status')],
    ['a pipeline of heredocs', fill('cat <<A | ', 20_000, 'git status; ', 'cat')],
    ['a pipeline of here-strings', fill('cat <<<a | ', 20_000, 'git status; ', 'cat')],
    ['find -exec find -exec', fill('find . -exec ', 20_000, '', 'git status')],
    ['many heredocs on one line', fill('cat <<A;', 20_000, 'git status; ', 'cat')],
    ['sudo -s sudo -s', fill('sudo -s ', 20_000, '', 'git status')],
    ['(a (a', fill('(a ', 20_000, '', 'git status')],
  ] as const) {
    test(`20 KB that took or could take seconds end as unread: ${name}`, () => refuses([command], 'unread command'))
  }

  test('commandsOf returns what it found up to there', () => {
    const found = commandsOf(`ls -l; ${'cat <<<a | '.repeat(2000)}cat`, 'bash')
    expect(found[0]?.name).toBe('ls')
    expect(found.length < 2000).toBe(true)
  })
})

describe('guard-before.ts: the reading before the wrappers', () => {
  test('what it refused stays refused, though the new reading passes it', () => {
    for (const command of [`timeout eval '${RESET}'`, `nice -n eval '${RESET}'`, `exec -a eval '${RESET}'`, fed('/usr/bin/xargs foo'), fed('/usr/bin/xargs -n1 echo')]) {
      expect({ command, reading: reading(command), verdict: signoffVerdict(command, 'bash')?.how }).toEqual({ command, reading: undefined, verdict: RESET })
    }
    expect(signoffVerdict('git status', 'bash')).toBe(undefined)
  })
})
