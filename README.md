<div align="center">

# Keywarren

**A company network as an island. Whoever stands near the castle can take over everything. See why, move them behind the wall,
and practise it with consoles like the ones in Windows Server.**

[![check](https://img.shields.io/github/actions/workflow/status/EllE961/keywarren/check.yml?branch=main&style=flat-square&label=check&labelColor=17212b&color=4c1f9e)](https://github.com/EllE961/keywarren/actions/workflows/check.yml)
![engine](https://img.shields.io/badge/engine-TypeScript-bc5b3e?style=flat-square&labelColor=17212b)
![hill](https://img.shields.io/badge/island-three.js%20%2B%20React-e8ae3c?style=flat-square&labelColor=17212b)
![license](https://img.shields.io/badge/license-MIT-44525c?style=flat-square&labelColor=17212b)

<img src="docs/assets/week.gif" width="100%" alt="An intruder with a stolen account climbs the hill of a freight company step by step, until the castle at the top changes colour">

[Open it in the browser](https://elle961.github.io/keywarren/) &nbsp; [Practise](#practise-as-an-administrator) &nbsp; [See the cases](#the-cases-played-for-real) &nbsp; [For AI agents](AGENTS.md)

</div>

Most companies keep their accounts, computers and rights in Active Directory. Over the years somebody gets a right too many,
a group ends up inside another group, an administrator forgets to sign out. Each of these is harmless. In a row, they lead from
the warehouse to the whole company.

Keywarren shows those rows. The domain is a castle on a hill, and everybody stands as many terraces below it as they need steps
to take it. The redder the rock, the fewer steps. Close a step, and people walk down. When nobody can reach the top, everybody
stands on the green outside the wall.

It is a model that runs in your browser. It contacts no network, attacks nothing, and what you open stays on your computer.

## Highlights

- **Practise as on a real server.** Server Manager, Users and Computers, Group Policy, Certificate Templates, Computer Management and
  the Event Viewer, built after the ones in Windows Server, with twelve exercises.
- **Every click as a command.** The PowerShell history shows what would do the same on a real server.
- **Distance is danger.** One look tells who is close to the top, and why.
- **A week that is played.** People sign in and leave, an intruder waits for the right moment, alarms go off, defenders answer.
- **Repairs that were tried.** The plan is the shortest one it can find that still lets everybody do the work you wrote down.
- **Watch instead of close.** Choose what the defenders look at and how fast they answer, and play 200 weeks with it.
- **Change the past.** Stop in the middle of a week, repair something, and see the same week end differently.
- **Rights as the directory reads them.** Folders that pass rights down, deny before allow, nearer before farther, protected
  administrators with their hidden template, groups in groups.
- **Your own domain.** Opens the files of BloodHound's collector, in the browser.
- **For people and for agents.** The hill, the terminal and the MCP server share one engine and give the same answers.

## Practise as an administrator

**Admin tools** opens a server desktop with consoles that look and work like the ones in Windows Server: Server Manager with its Tools
menu, the same trees and right-click menus, accounts that are dragged into another folder, the same Properties windows with their
tabs, and changes that count only after OK or Apply. The Security tab and the Attribute Editor are hidden until Advanced Features is
on, as they are there. Type `dsa.msc` or `gpmc.msc` into the taskbar, and the console with that name opens.

<img src="docs/assets/consoles.gif" width="100%" alt="The Delegation of Control Wizard gives the help desk one right, and the old full control is removed in the Advanced Security Settings">

**PowerShell history**, in the taskbar, writes down each change as the command for it, such as `Add-ADGroupMember` or `dsacls`. Nothing
is run. Where there is no simple command, it says so.

Twelve exercises come as requests, the way an administrator gets them. Each is checked against the directory itself, so every way that
works counts. Hints come one by one, only when you ask.

| Console | Exercises |
|---|---|
| Active Directory Users and Computers | A new colleague, somebody leaves, a change of department, a group in the wrong group, only what the work needs, the right to copy everything, the right that comes back |
| Computer Management | A forgotten sign-in |
| Group Policy Management | A policy that reaches too far |
| Certificate Templates | A certificate in any name |
| Event Viewer | Who let them in? |
| All of them | Everybody outside the wall |

In the last-but-one you read the Security log of the week in which the company fell, with the real event numbers, and find the account
where it began.

<img src="docs/assets/detective.gif" width="100%" alt="The Security log is read backwards, filtered for special privileges, and leads to the account that was stolen">

The consoles show what matters for who can take over what. They are drawn for this project and are not Microsoft's software: a real
server has more settings, and small differences in wording between versions.

## The cases, played for real

These are recordings of the app, not animations. The companies are made up, and you find them under the name at the top left.

| When you ask | Look at |
|---|---|
| What can go wrong? | [A week with an intruder](#a-week-with-an-intruder), [a forgotten sign-in](#the-forgotten-sign-in), [groups in groups](#groups-in-groups), [a certificate](#the-web-certificate), [a hidden template](#the-hidden-template) |
| What should I do first? | [Three repairs](#three-repairs-for-46-people) |
| What if I cannot close it? | [Watch it](#watch-it-instead) |
| Would it have helped? | [The same week, in time](#the-same-week-in-time) |
| What does one more right do? | [One right too many](#one-right-too-many) |
| And in my own domain? | [Open your own](#open-your-own) |

### A week with an intruder

The recording above. Halden Freight has 50 accounts. Bilal packs boxes, and Bilal's password was stolen. The warehouse team
was once put into a group for hand scanners, somebody from the help desk repairs the scan station now and then, and an
administrator forgot to sign out of the file server. An alarm goes off, but the answer comes too late.

### Three repairs for 46 people

33 of 46 people could take over the company. Closing one sign-in, one certificate and one old right is enough. The help desk
still resets passwords, HR still decides who sees the personnel files.

<img src="docs/assets/repair.gif" width="100%" alt="Three repairs are done one after another, and each time people walk down the hill until all stand outside the wall">

### Watch it instead

Not every way can be closed today. With one more thing to watch, almost every week ends well. When nobody looks before the
next day, it hardly helps.

<img src="docs/assets/watch.gif" width="100%" alt="The defenders watch administrator sign-ins as well, and the share of lost weeks falls, then rises when they answer after a day">

### The same week, in time

Stop the clock, repair one thing, let it run on. Everything before that minute stays as it was.

<img src="docs/assets/in-time.gif" width="100%" alt="The week is stopped, a sign-in is closed, and the intruder finds no way on">

### The forgotten sign-in

No right is wrong here. An administrator worked on an ordinary server and did not sign out. Whoever runs that server can use
the open sign-in.

<img src="docs/assets/forgotten-sign-in.gif" width="100%" alt="An open sign-in of an administrator on an ordinary server is explained and closed">

### Groups in groups

Interns may use the printers. Printer users are in printer managers, those are in the device team, and the device team runs a
server on which an administrator is signed in.

<img src="docs/assets/groups-in-groups.gif" width="100%" alt="Interns reach the top through four groups, and the last group loses its server">

### The web certificate

The web team asks for certificates and may write any name on them. A certificate in the name of the administrator is as good as
the password.

<img src="docs/assets/web-certificate.gif" width="100%" alt="A certificate template that lets people write any name gets an approval">

### The hidden template

Nils was removed from every administrator, one by one. An hour later the right was back: Active Directory copies the permissions
of protected administrators from one template, `AdminSDHolder`. It has to be repaired there.

<img src="docs/assets/admin-template.gif" width="100%" alt="A right that keeps coming back is removed from the template of protected administrators">

### One right too many

A safe office gets a new colleague, and the colleague gets one right.

<img src="docs/assets/build.gif" width="100%" alt="A person is added outside the wall, gets full control of the domain, and walks to the top">

### Open your own

Drop in the `.zip` that SharpHound wrote, or its `.json` files (format 5 or newer). They are read in the browser, sent nowhere, and
forgotten when you close the page. What the files do not say is listed. Collect only from domains you are responsible for.

<img src="docs/assets/real.gif" width="100%" alt="Files of the BloodHound collector are opened and the hill of that domain appears">

## Quickstart

Open the [live site](https://elle961.github.io/keywarren/). Click any piece to see what it can do and who can take it over.

To run it yourself, with Node 22 and pnpm:

```sh
git clone https://github.com/EllE961/keywarren && cd keywarren
pnpm install
pnpm dev        # http://localhost:5197
```

In a terminal, after `pnpm build` or with the file from the [release](https://github.com/EllE961/keywarren/releases):

```sh
node dist-cli/keywarren.js plan examples/halden-freight.yaml
```

```text
   1  Sign Hana (admin) out of File server, and do not let that account sign in there again.
        12 still have a way.
   2  Ask for approval before Web certificate gives out a certificate.
        1 still has a way.
   3  Take from Backup service the right to copy the passwords of halden.local.
        Nobody has a way any more.
```

| Command | Answers |
|---|---|
| `check` | Who can take over the domain, in how many steps, and does all needed work still work? |
| `path`, `reach`, `who` | Which way? What else could be taken? What about this one account? |
| `plan`, `choices` | What should be repaired first, and what would each repair stop? |
| `week`, `odds` | What happens in one week? In 300? |
| `compare` | Who came closer to the top with this change? |
| `import` | Make a file from what the collector wrote. |

`check` ends with 2 when somebody has a way, so it can guard a file in a pipeline.

## A company in a few lines

```yaml
name: Small office
domain: brightside.local
start: omar
units: [IT, HR]
people:
  - {id: omar, name: Omar, unit: IT, groups: [help-desk]}
  - {id: noor, name: Noor, unit: HR}
groups:
  - {id: help-desk, name: Help desk, unit: IT}
permissions:
  - {who: help-desk, right: GenericAll, on: HR}
  - {who: noor, right: WriteDacl, on: domain}
needs:
  - {who: help-desk, right: ForceChangePassword, on: HR, why: The help desk resets forgotten passwords.}
```

`needs` is the important part: it is how the plan knows what it must not break. `keywarren guide` prints everything a file can hold.

## For AI agents

```json
{ "mcpServers": { "keywarren": { "command": "node", "args": ["/path/to/keywarren/dist-cli/keywarren.js", "mcp"] } } }
```

Every command above is a tool. They read files inside the folder they are started in, write nothing, and contact nothing.
[AGENTS.md](AGENTS.md) says how to work with them.

## What to know before you trust it

- **The ways are worked out, the times are assumed.** Which steps are possible follows from the rights in the file. How long a step
  takes is a guess that stands in one table, [`PACE`](core/live.ts). Compare two versions with the weeks. Do not forecast with them.
- **Not in the model:** trusts between domains, permissions on file shares, cloud directories, holes in software. Protected Users does
  not change delegation here.
- **The PowerShell lines** follow Microsoft's documentation, but were never run on a real domain. Read them before you use one.
- **The import** was tested with made-up companies written in the collector's format. If a real export is read wrongly, please open an issue
  without attaching the export.
- Nobody standing on the hill means that no way *in this model* is left.

## How it is made

```mermaid
flowchart LR
  F[YAML file] --> E
  H[Collector files] --> I[import] --> E
  E[engine: rights to steps] --> R[repair: tries on a copy]
  E --> L[live: a week, minute by minute]
  E & R & L --> S[hill in the browser]
  E & R & L --> C[terminal and MCP]
```

`core/` holds the engine and knows nothing about the screen. `ui/` draws, `cli/` talks. `pnpm check` runs the types and tests,
`pnpm check:screen` uses the built app in a real Chrome and solves exercises there, `pnpm record` makes the recordings above.

## License

[MIT](LICENSE). Not connected to BloodHound or Microsoft. Windows Server and Active Directory are names of Microsoft.
