# Keywarren for agents

Keywarren works out who can take over an Active Directory domain, from one YAML file, and which repairs prevent it. Do not guess
these answers: rights pass through folders, groups and a hidden template, and guesses are usually wrong. Write the file and ask.

It is a model for defenders and learners. It contacts nothing, attacks nothing, and writes no file except the one named after `--save`.

## Start it

Inside a clone, after `pnpm install` and `pnpm build` (Node 22):

    node dist-cli/keywarren.js help
    node dist-cli/keywarren.js guide      # everything a file can hold, made from the tables that check it
    node dist-cli/keywarren.js mcp        # the same commands as an MCP server

## The way to work

1. Read `guide` once.
2. Start from the closest example (`example`, then `example small-office`), or from `import`.
3. `check file.yaml` after every edit. A mistake is reported with its place and with what would be right.
4. Write the work that must go on as `needs` before you ask for a plan. Without them a plan may stop somebody's work. Ask the person
   you work for; do not invent them.
5. Ask:

| Question | Command |
|---|---|
| Who can take over the domain? | `check file.yaml` |
| How, from this account? | `path file.yaml bilal` |
| How to something else than the domain? | `path file.yaml bilal files` |
| What else is in reach? | `reach file.yaml bilal` |
| What about this one thing? | `who file.yaml help-desk` |
| What should be repaired? | `plan file.yaml`, with `--save fixed.yaml` to keep the result |
| What would each single repair stop? | `choices file.yaml` |
| Did a change make it worse? | `compare before.yaml after.yaml` |
| What would happen in a week? | `week file.yaml --from bilal --seed 3` |
| Does watching help? | `odds file.yaml --watch "new member,administrator sign-in" --answer 15` |

Exit code 0: all is well. 2: somebody has a way, or needed work stopped. 1: there is a mistake. `--json` prints data.

## Tell the person

- The ways follow from the file. The **times are assumed**: say "falls less often than before", never "is attacked within two days".
- A step marked "By chance" may fail, for example guessing a password.
- "Nobody has a way" is about this model. `guide` ends with what is not in it.
- A plan is a proposal. Rights in a real domain are changed by its administrators, after asking the people who use them.

## Real exports

`import` reads the zip or json files of SharpHound (format 5 or newer) and prints a file. Lines that begin with `#` say what was assumed.
Such files describe a real company: keep them out of repositories, issues and chats, and read only those the person is responsible for.

## Common mistakes

- Text with a comma inside `{ }` needs quotes: `note: "Old, and forgotten."`
- Copying the directory needs `GetChanges` **and** `GetChangesAll`.
- A right on a folder does not reach protected administrators. A right on `admin-template` reaches all of them.
- A deny on a folder loses against an allow on the thing itself.

## Changing Keywarren itself

`core/design.ts` checks files, `core/engine.ts` turns rights into steps, `core/repair.ts` plans, `core/live.ts` plays weeks,
`core/words.ts` explains each step, `core/admin.ts` holds what the Windows-like consoles can do, `core/powershell.ts` writes a change as commands, `core/tasks.ts` the exercises (each needs a
solution in `core/admin.test.ts`), `core/commands.ts` is shared by terminal and MCP. A new kind of step needs a line in `words.ts`
and in `PACE`. Run `pnpm check`, then `pnpm build` and `pnpm check:screen`. Explanations stay plain and defensive: what a step
means, what one would see, how to close it. No attack commands.
