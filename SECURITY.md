# Security policy

## Reporting a vulnerability

Please report a vulnerability privately, never in a public issue, pull request or discussion:

1. Open the repository's **Security** tab and choose **Report a vulnerability**
   ([new private report](https://github.com/teamrig/ui/security/advisories/new)).
2. Say what an attacker can do, the teamrig-ui version (the one `claude plugin list` shows), the operating system,
   the terminal, and the steps that show it. A proof of concept helps; keep it to what shows the flaw.

The report is seen only by the maintainer and you. Until the fixed version is out, the fix's branch, commits, pull
request and tests describe the hardening, not the flaw. We answer in the report, work on the fix there, and publish the
advisory with the fixed version once it is out, crediting you unless you ask not to be named.

## What counts

teamrig-ui runs inside Claude Code with the rights of the user who runs it, and shows what it reads from the team's
register, the session's transcript and its repository, so the flaws that matter most are those that let something
cross a line it should not:

- a task title, note, inbox line, file name or other text it shows that makes the pane run a command, change a file
  or write to the terminal beyond drawing that text;
- a key press or pane action that does more than it says, or acts on a repository, team or session other than the
  one shown;
- a secret, token or private path written where it should not be: a log, a commit, a GitHub issue or the release;
- a dependency or GitHub Action with a known advisory that the pane's code reaches.

A finding that needs the attacker to already run commands as the same user is out of scope: that user can do
anything the pane can.

## Supported versions

Only the newest released version gets fixes. Installs update when the version in
`plugins/teamrig-ui/.claude-plugin/plugin.json` rises, so a fix reaches you through the usual plugin update.
