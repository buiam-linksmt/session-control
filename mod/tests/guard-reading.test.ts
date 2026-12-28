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

describe('guard.ts: three readings the fifth check found untested', () => {
  test('a word in $"..." is the word it holds', () => {
    refuses(['git $"reset" --hard', 'git reset $"--hard"', '$"git" reset --hard'])
    passes(['git $"status"', 'echo $"git reset --hard"'])
  })
  test('a # after ; | or ( inside $(...) starts a comment, so a ) in it closes nothing', () => {
    refuses(['git -C $(ls;# )\n) reset --hard', 'git -C $(ls|# )\ncat) reset --hard', 'git -C $(# )\nls) reset --hard'])
  })
  test('one letter after the dashes is enough for a shortened option; the dashes alone are none', () => {
    refuses(['git reset --h', 'git reset --ha', 'git reset --har'])
    refuses(['git clean --f', 'git clean --fo'], 'git clean -f')
    passes(['git reset --', 'git clean --', 'git reset --soft', 'git clean --dry-run'])
  })
})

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

describe('guard.ts: words that hold an expansion', () => {
  test('${...}, $(...), $((...)), backticks, braces and parentheses stay in their word', () => {
    refuses([
      'git -C ${REPO} reset --hard', 'git -C ${REPO:-$HOME/a b} reset --hard', 'git -C ${a[@]} reset --hard', 'git -C ${R}/x reset --hard', 'git -C $(git rev-parse --show-toplevel) reset --hard', 'git -C "$(dirname "$(pwd)")" reset --hard', 'git reset HEAD~$(( n + 1 )) --hard', 'git reset HEAD~$((1<<2)) --hard',
      'git -C `pwd` reset --hard', 'git reset @{u} --hard', 'git reset origin/${B} --hard', 'git -C /r/{a,b} reset --hard', 'git -C {} reset --hard', 'git --git-dir=${R}/.git reset --hard', 'A=${B} git -C ${B} reset --hard', 'A=(a "b c") git -C ${B} reset --hard', 'git -C <(ls ${D}) reset --hard', "git -C $'/a\\'b' reset --hard", 'git -C $"/a b" reset --hard',
      // A `)` and a quote inside a substitution's own quotes, a comment and a heredoc.
      'git -C "$(echo ")")" reset --hard', `git -C "$(echo "it's )")" reset --hard`, "git -C $(echo ')') reset --hard", 'git -C "$(ls # )\n)" reset --hard', 'git -C "$(cat <<E\n1) it\'s\nE\n)" reset --hard', 'x=$(git -C "$(echo "${R}" | tr -d ")")" reset --hard)',
      'git -C `cat f g` reset --hard', 'git -C $(ls # )\n) reset --hard', 'git -C $(echo a#b c) reset --hard', 'git -C $(echo ")" b) reset --hard', 'git -C $(echo "(" b) reset --hard', 'git -C $(echo \\) b) reset --hard', "git -C $(echo $'it\\'s )' b) reset --hard", 'git -C "${x:-it\'s $(echo ")" b)}" reset --hard', 'git -C ${x:-"} a"} reset --hard', 'git -C "$(cat <<E\n1) a "\nE\n)" reset --hard',
      'x=$((1<<2))\ngit -C $(cat f g) reset --hard', 'x=$(( (1<<2) ))\ngit -C $(cat f g) reset --hard', 'git reset > >(cat a) --hard', 'git reset @{u} {a} --hard',
      // Behind wrappers, in a shell's code, in groups.
      ...['timeout 60', 'sudo -u ${U}', 'docker exec ${C}', 'env A=${B}', 'xargs -I{}', 'nice -n $((1+2))'].map(before => `${before} git -C \${R} reset --hard`),
      "ssh ${HOST} 'git reset --hard'", 'ssh ${U}@${HOST} "cd /r && git reset --hard"', "ssh $(cat host) 'git reset --hard'", "su ${U} -c 'git reset --hard'", "bash -c 'git -C ${REPO} reset --hard'", 'eval "git -C ${R} reset --hard"', "timeout 60 bash -c 'git -C $(pwd) reset --hard'",
      'for d in *; do git -C ${d} reset --hard; done', '(git -C ${R} reset --hard)', '( cd ${D} && git -C ${R} reset --hard )', '{ git -C ${R} reset --hard; }', 'f() { git -C ${R} reset --hard; }', 'f(){ git -C ${R} reset --hard; }', 'case x in a) git -C ${R} reset --hard;; esac', 'echo "$(git -C ${R} reset --hard)"', 'diff <(git -C ${R} reset --hard) b', 'ls > >(git -C ${R} reset --hard)', 'cat > ${F} && git -C ${R} reset --hard',
      // One left open splits as before.
      `echo ( a; ${RESET}`, `echo \${a; ${RESET}`, `echo a} ${RESET.replace('git', '; git')}`,
    ])
    refuses(['git push origin ${BRANCH} --force', 'git push origin $(git branch --show-current) --force', 'git push origin $(git branch --show-current) -f', 'git push origin `git branch --show-current` --force', 'git push ${REMOTE} ${B} --force-with-lease', 'git push origin +${B}', 'git push ${REMOTE} +main', 'for b in a b; do git push origin ${b} --force; done'], 'git push --force')
    refuses(['git push ${REMOTE} --delete old', 'git push origin :${B}', 'git push ${REMOTE} :old'], 'git push --delete')
    refuses(['git clean -e {a,b} -f', 'git -C ${R}/x clean -fdx'], 'git clean -f')
    refuses(['git branch ${OPT} -D x'], 'git branch -D')
  })

  test('a heredoc and a here-string beside an expansion', () => {
    refuses([fed('ssh ${H} bash'), fed('ssh h bash -s -- ${A}'), fed('docker exec -i ${C} sh'), "cat <<'EOF' | tee ${F} | bash\ngit reset --hard\nEOF", "echo ${a}; cat <<< 'git reset --hard'; cat <<< 'git reset --hard' | bash", "bash <<< 'git -C ${R} reset --hard'", "ssh ${H} bash <<< 'git reset --hard'"])
    passes(["cat ${A} <<< 'git reset --hard'"])
  })

  test('# begins a comment at the start of a word only', () => {
    refuses([`n=\${#files[@]}; ${RESET}`, `[ \${#x} -gt 0 ] && ${RESET}`, `echo \${#a[@]} && ${RESET}`, `n="\${#f[@]}"; ${RESET}`, `echo \${x#y}; ${RESET}`, `if (( \${#a[@]} > 0 )); then ${RESET}; fi`, `[ $# -gt 0 ] && ${RESET}`, `echo a#b; ${RESET}`, `git log --format=%h#%s; ${RESET}`, `curl http://x/y#z; ${RESET}`, `git -C a#b reset --hard`, `# it's \${x\n${RESET}`])
    passes([`git status # ${RESET}`, `# \${x} ${RESET}\ngit status`, `echo \${x} # it's; ${RESET}\ngit log`, `git status;# ${RESET}`])
  })

  test('PowerShell: ${b}, $(...) and a parenthesis among the arguments', () => {
    for (const command of ['git -C ${env:R} reset --hard', 'git -C $($b) reset --hard', 'git -C (Get-Location) reset --hard', 'git -C "$($b.Path)" reset --hard', 'if ($x) { git -C ${b} reset --hard }', '$r = $(git -C ${b} reset --hard)', 'echo "$(git -C ${b} reset --hard)"', 'echo (git -C ${b} reset --hard)', 'echo (git -C ${b} -c "a=C:\\" reset --hard)', '1..3 | % {git -C ${b} reset --hard}', 'git -C "a`"b" reset --hard', "git -C 'it''s' reset --hard"]) {
      expect({ command, how: reading(command, 'powershell') }).toEqual({ command, how: RESET })
    }
    expect(reading('git push origin ${b} --force', 'powershell')).toBe('git push --force')
    expect(reading('$h = @{ a = 1 }; git -C ${b} status', 'powershell')).toBe(undefined)
  })

  test('everyday lines with expansions pass, as they stand and in a shell', () => {
    const lines = [
      'git -C ${W} status', 'git -C "$W" log --format=%h#%s', 'for f in $(ls); do git add "$f"; done', 'echo ${#a[@]}; git status', 'x=$(( a + 1 )); git log -${x}', '{ git status; git log -1; } > f', '( cd d && make ); git status', 'a=(git status "b c"); echo "${a[@]}"', 'curl -s https://x.y/z#git && git fetch', 'git commit -m "fix: ${x} is read, git reset --hard is refused"', 'git push origin ${B}', 'git push -u origin "$(git branch --show-current)"', 'git push origin $(git branch --show-current) --follow-tags', 'git push origin HEAD:refs/heads/${B}',
      'git reset --soft ${B}~1', 'git branch -d ${B}', 'git clean -n ${D}', 'git log --oneline @{u}..HEAD', 'git diff ${A}...${B} -- src/{a,b}.ts', 'ssh ${HOST} "git -C ${D} status -sb"', '[ ${#f[@]} -gt 0 ] && git add "${f[@]}"', 'git tag v${V} && git push origin v${V}', 'git -C ${W} fetch --prune origin # not a push --prune', 'eval "$(ssh-agent -s)"; git fetch', 'echo $(( ${#a} > 3 ? 1 : 0 )) && git status', 'echo "${x:-git reset --hard}"', 'while read -r l; do echo "${l#git }"; done < f', `awk '{print $1 "${RESET}"}' \${F}`,
      'f() { git status; }; f', 'case ${x} in git) git status;; *) echo no;; esac', 'git stash push -m "wip ${B}" -- "${f[@]}"', 'git log --since="$(date -d yesterday +%F)" | wc -l', `echo '# ${RESET}' >> \${F}`, 'git ls-files | xargs -I{} cp {} ${D}/{}', 'diff <(git show ${A}:f) <(git show ${B}:f)', "echo \"$(git log -1 --format='%h#%s') (see ${F})\"", 'git worktree add ../${B} -b ${B} origin/main', `git commit -m "$(cat <<'EOF'\nfix: guard\n\nRefuses ${RESET}.\nEOF\n)"`,
    ]
    passes(lines)
    passes(lines.map(line => `timeout 60 bash -c '${line.replaceAll("'", "'\\''")}'`))
  })
})

describe('guard.ts: code that arrives another way', () => {
  test("a substitution that prints the code: a heredoc's body, echo and printf", () => {
    refuses([
      ...['bash -c', 'timeout 9 sh -c', 'ssh h', 'eval', 'eval --', 'source /dev/stdin; bash -c'].map(shell => `${shell} "$(cat <<'EOF'\ncd /r\n${RESET}\nEOF\n)"`), `bash -c "$(cat <<'EOF'\n1) say "hi"\n${RESET}\nEOF\n)"`, `bash -c "cd /r; $(cat <<'EOF'\n${RESET}\nEOF\n)"`, `$(cat <<'EOF'\n${RESET}\nEOF\n)`, `bash -c "\`cat <<'EOF'\n${RESET}\nEOF\n\`"`,
      `"$(cat <<'EOF'\n${RESET}\nEOF\n)"`, `bash -c "\`printf 'cd /r\\n${RESET}'\`"`, `bash <(cat <<'EOF'\n${RESET}\nEOF\n)`, `source <(echo '${RESET}')`, `bash -c "$(printf 'cd /r\\n${RESET}\\n')"`, `bash -c "$(printf '%s' '${RESET}')"`, `sh -c "$(echo ${RESET})"`,
    ])
    passes([`git commit -m "$(cat <<'EOF'\nx\n${RESET}\nEOF\n)"`, `claude -p "$(cat <<'EOF'\n${RESET}\nEOF\n)"`, `bash -c "$(cat <<'EOF'\ngit status\nEOF\n)"`, `x="$(cat <<'EOF'\n${RESET}\nEOF\n)"; git status`, `git log -1; echo "$(echo '${RESET}')"`])
  })

  test("$'...' reads as its text, eval past its --, trap", () => {
    refuses([`bash -c $'cd /r\\n${RESET}'`, `bash -c $'${RESET}'`, `ssh h $'cd /r\\n${RESET}'`, `bash -c $"${RESET}"`, `bash <<< $'cd /r\\n${RESET}'`, "git reset $'--hard'", "git reset $'--ha\\x72d'", "git reset $'--ha\\162d'", "git reset $'--ha\\u0072d'", `bash -c $'echo it\\'s; ${RESET}'`, `eval -- '${RESET}'`, `eval -- ${RESET}`, `eval -- \\\n"${RESET}"`, `trap '${RESET}' EXIT`, `trap -- '${RESET}' EXIT INT`])
    passes(["bash -c $'cd /r\\ngit status'", "eval -- 'git status'", "trap 'git worktree prune' EXIT", `echo $'a\\n${RESET}'`])
  })

  test('what git runs itself, git-<subcommand>, an assignment with +=', () => {
    refuses([
      `git submodule foreach '${RESET}'`, `git submodule foreach ${RESET}`, `git submodule foreach --recursive ${RESET}`, `git submodule --quiet foreach -q '${RESET}'`, "git submodule foreach git -C '/a b' reset --hard", `git submodule foreach 'cd x && ${RESET}'`, `git -C \${R} submodule foreach '${RESET}'`,
      `git rebase main --exec '${RESET}'`, `git rebase --exec='${RESET}' main`, `git rebase --exe '${RESET}'`, `git rebase -x '${RESET}' main`, `git rebase -ix '${RESET}' main`, `git rebase -x 'npm test' -x '${RESET}'`, `git bisect run ${RESET}`, `git bisect run sh -c '${RESET}'`,
      'git-reset --hard', '/usr/lib/git-core/git-reset --hard', 'git-reset.exe --hard', `A+=1 ${RESET}`, `PATH+=:/x ${RESET}`,
    ])
    refuses(['git-push --force', 'git push -4f origin x'], 'git push --force')
    refuses([fed('A+=1 cat')])
    passes(["git submodule foreach 'git status -sb'", 'git submodule foreach', `git submodule status '${RESET}'`, "git rebase main --exec 'npm test'", `git rebase --onto '${RESET}'`, 'git bisect run npm test', `git bisect log '${RESET}'`, 'git-status --hard', 'A+=1 git status'])
  })

  test("git's long options, shortened", () => {
    for (const [how, commands] of [
      ['git push --force', ['git push --forc', 'git push --fo origin x', 'git push --force-w origin x', 'git push --force-with-leas=x:abc origin x']],
      ['git push --delete', ['git push --del origin x', 'git push origin --delet x']],
      ['git push --mirror', ['git push --mirr backup']],
      ['git push --prune', ['git push --pru origin']],
      [RESET, ['git reset --har', 'git reset --ha HEAD~1', `timeout 5 bash -c 'git reset --har'`]],
      ['git clean -f', ['git clean --for -d']],
      ['git branch -D', ['git branch --del --for x', 'git branch --delet -f x']],
    ] as const) refuses(commands, how)
    passes(['git push --dry-run origin x', 'git push --follow-tags origin x', 'git push --progress --porcelain origin x', 'git push --force-if-includes origin x', 'git push --push-option=x origin y', 'git push --no-force origin x', 'git push -- origin', 'git reset --help', 'git branch --format=x --list', 'git branch --delete x'])
  })

  test('programs that run a command elsewhere, more shells, a shortened option before the code', () => {
    refuses([
      ...['sshpass -p x ssh h', 'sshpass -px ssh h', 'sshpass -f f ssh h', 'sshpass -d 3 ssh h', 'sshpass -P a ssh h', 'sshpass -e ssh h', 'ssh-agent', 'ssh-agent -t 60', 'ssh-agent -a s -E sha256 -O x -P y', 'kubectl exec pod --', 'kubectl exec -it pod -c c --', 'kubectl -n ns --context x exec -n ns deploy/x --', 'kubectl exec --container=c --kubeconfig f pod --', 'kubectl -s u exec -f f -s u pod --',
        'docker compose exec c', 'docker compose -f a.yml -p b --profile x exec -T -u root -e A=1 -w /r --index 2 c', 'docker compose run --rm c', 'docker compose run -e A=1 -u root -w /r c', 'docker compose --project-directory d --env-file f run --rm -v a:b -p 1:2 -l a --name n --no-deps c', 'docker-compose exec c', 'docker-compose -f a.yml run --rm c', 'docker container exec -w /r c', 'docker container run --rm img', 'podman exec -it c', 'podman run --rm -v a:b img', 'podman --connection x container exec c', 'podman --url u --identity i --root r --runroot q exec c',
        'wsl', 'wsl.exe', 'wsl -d Ubuntu', 'wsl.exe -d Ubuntu -u bob --', 'wsl --distribution x --user y --cd /r -e', 'wsl --exec', 'wsl -d x -e', 'pkexec', 'pkexec --user bob', 'nsenter -t 1 -m -u', 'nsenter --target 1 --mount', 'nsenter -t 1 -S 0 -G 0 --setuid 0 --setgid 0 --',
      ].flatMap(before => [`${before} ${RESET}`, `${before} bash -c '${RESET}'`]),
      ...['docker compose run --entrypoint sh c -c', 'docker container run --entrypoint=sh img -c', 'podman run --entrypoint sh img -c'].map(before => `${before} '${RESET}'`), `wsl 'cd /r && ${RESET}'`, "wsl git -C '/a b' reset --hard",
      ...['ash', 'dash', 'zsh', 'ksh', 'fish', 'bash.exe', 'sh.exe', 'ash.exe', 'dash.exe', 'zsh.exe', 'ksh.exe', 'fish.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe'].map(shell => `${shell} -c '${RESET}'`), 'git.exe reset --hard', `timeout git.exe reset --hard`, `docker exec c ash -c '${RESET}'`,
      `su --session-comm '${RESET}'`, `su bob --comm='${RESET}'`, `su --comm '${RESET}' -c 'git status'`, `flock /l --comm '${RESET}'`, `script --comm '${RESET}'`, `env --split '${RESET}'`, `env --split 'git reset' --hard`,
      // What they are given on their input.
      ...['podman exec -i c bash', 'kubectl exec -i p -- sh', 'docker compose exec -T c sh', 'wsl', 'wsl bash', 'ash', 'bash.exe', 'pkexec cat', 'docker compose exec -T c cat'].map(one => fed(one)),
      // A name of these where a value stands is the value.
      `sudo -u wsl ${RESET}`, `sudo -u podman -g ${RESET}`, `docker exec podman ${RESET}`,
    ])
    passes(['kubectl get pods git', `kubectl logs ${RESET}`, `docker compose ps ${RESET}`, `docker-compose logs ${RESET}`, `docker container ls ${RESET}`, `podman ps ${RESET}`, `wsl echo ${RESET}`, `sshpass -p x ssh h echo ${RESET}`, `docker compose exec c echo ${RESET}`, `su --shell x git status`, `tmux send-keys -t s '${RESET}' Enter`])
  })

  test('PowerShell: iex, Start-Process, the code as the first operand, a shortened -Command', () => {
    for (const command of [
      `iex '${RESET}'`, `Microsoft.PowerShell.Utility\\Invoke-Expression '${RESET}'`, `Invoke-Expression "${RESET}"`, `Invoke-Expression -Command '${RESET}'`, "Start-Process git -ArgumentList 'reset --hard'", "Start-Process git -ArgumentList 'reset','--hard'", "Start-Process git -ArgumentList 'reset', '--hard' -Wait", "Start-Process -NoNewWindow -FilePath git.exe -WorkingDirectory C:\\r -ArgumentList 'reset --hard'", "Start-Process -ArgumentList 'reset --hard' -FilePath 'C:\\Program Files\\Git\\cmd\\git.exe'", "saps git 'reset --hard'", "start git -NoNewWindow 'reset --hard'", "start git -Args 'reset','--hard'", `Start-Process bash -ArgumentList '-c','${RESET}'`,
      `powershell "${RESET}"`, `powershell ${RESET}`, `pwsh "${RESET}"`, `pwsh -NoProfile "${RESET}"`, `powershell -ExecutionPolicy Bypass -w hidden "${RESET}"`, `powershell -Com '${RESET}'`, `wsl ${RESET}`, `wsl -e bash -c '${RESET}'`,
    ]) expect({ command, how: reading(command, 'powershell') }).toEqual({ command, how: RESET })
    expect(reading("Start-Process git -ArgumentList 'push', '-f'", 'powershell')).toBe('git push --force')
    refuses(['pwsh -c git push -f', 'powershell git push -f'], 'git push --force')
    for (const command of ["iex 'git status'", "Start-Process git -ArgumentList 'status' -Wait", 'powershell "git status"', `powershell -File x.ps1 ${RESET}`, `Write-Host '${RESET}'`]) expect({ command, how: reading(command, 'powershell') }).toEqual({ command, how: undefined })
    refuses([`powershell.exe "${RESET}"`, `pwsh "cd /r; ${RESET}"`])
    passes([`iex '${RESET}'`])
  })
})

describe('guard.ts: rules the lists above did not hold', () => {
  test("a heredoc's reader is judged under both readings of the wrappers, a hit of either counts", () => {
    refuses([fed('xargs -L bash'), "cat <<'EOF' | xargs -E ssh h cat\ngit reset --hard\nEOF", fed('timeout xargs')])
  })

  test('its pipeline ends where its | does, every command in it counts, sinks and messages', () => {
    passes([`cat <<'EOF' ; bash\n${RESET}\nEOF`, `cat <<'EOF' && foo\n${RESET}\nEOF`])
    // A pipeline that never ended would take python3 for its reader.
    refuses([`sed s/a/b/ <<'EOF' ; python3 -\n${RESET}\nEOF`, `cat <<'EOF' | foo\n${RESET}\nEOF`, `foo <<'EOF' | cat\n${RESET}\nEOF`, `cat <<'EOF' | bash\n${RESET}\nEOF`])
    refuses(['git am', 'git apply', 'sed s/a/b/', 'patch', 'pwsh', 'xargs pwsh'].map(one => fed(one)))
    passes(['git tag -F -', 'git notes add -F -', 'jq .', 'gh pr create -F -', 'sort', 'base64', 'wc -l', 'diff a -', 'printf x', 'xargs xargs', 'xargs xargs foo'].map(one => fed(one)))
    passes(['doas', 'command', 'builtin', 'exec', 'stdbuf', 'busybox', 'nice'].map(one => fed(`${one} cat`)))
  })

  test("a heredoc's delimiter: <<- takes leading tabs, a blank after it is none, \\EOF is quoted; one in a comment or an arithmetic is none", () => {
    refuses([`cat <<-'EOF'\nx\n\tEOF\n${RESET}`, `# see <<EOF\n${RESET}`, `# <<'E'\n${RESET}\nE`, `echo $((1<<N))\n${RESET}`, `cat <<EOF\n'$(${RESET})'\nEOF`])
    passes([`cat <<'EOF'\nEOF \n${RESET}\nEOF`, `cat <<\\EOF\n\`${RESET}\`\nEOF`])
    // A command that holds the guard's own marks is read whole.
    refuses([`echo \u0002 <<'E'\n${RESET}\nE`])
  })

  test('options, assignments, keywords and redirections', () => {
    refuses([`bash -cO extglob '${RESET}'`, `chrt $P ${RESET}`, `chrt -f $P ${RESET}`, `ssh -K h '${RESET}'`, `a=1 ${RESET}`, `x_y=1 ${RESET}`, `if a; then b; elif ${RESET}; then c; fi`, `until ${RESET}; do a; done`, `0< f ${RESET}`, `nohup 0< f ${RESET}`, `docker exec -i c ${RESET}`, `ls | xargs -r ${RESET}`, `time -p ${RESET}`])
    passes([`sudo -us '${RESET}'`, `time -p echo ${RESET}`])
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
  test('it is asked for PowerShell too, and when the new reading fails; what it passes then is refused as unread if it names git', () => {
    const command = `timeout eval '${RESET}'`
    expect([reading(command, 'powershell'), signoffVerdict(command, 'powershell')?.how]).toEqual([undefined, RESET])
    const fails = () => {
      throw new RangeError('x')
    }
    expect(signoffVerdict(RESET, 'bash', fails)?.how).toBe(RESET)
    expect(signoffVerdict('git status', 'bash', fails)?.isUnread).toBe(true)
    expect(signoffVerdict('ls', 'bash', fails)).toBe(undefined)
  })
})
