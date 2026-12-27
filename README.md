# onlyhuman

onlyhuman is a descriptive language for specs. You write intent in plain bullets, and a handful of prefixes (`@` service, `$` entity, `?` state, `%` method, `#` requirement) mark the structure. The robot reads your meaning, not your formatting.

onlyhuman is just a light syntax for writing your intent. Stop chatting, start writing your own context.

It takes you from your intent to an implementation plan to code, and every step is traceable and pointable. Your intent lives in `*.human`. The robot (your AI agent) turns it into a detailed implementation plan in `*.bot`. Once the agent verifies the implementation, Go to Definition takes you from intent to plan to code.

## Example

`spec/orders.human`, written by you:

```
#checkout
- a customer can pay for a basket

$Order
- items
- total

?Paid
- true once payment is confirmed

@Checkout
- $Order -> charge -> ?Paid
- %charge
  - rejects an empty basket
```

On `regen`, the agent writes `spec/orders.bot` and leaves proposed definitions unlinked. On `approve`, it implements and tests the work, then adds verified pointers such as `@Checkout [./src/checkout.ts][12]`. Later regenerations refresh moved links and remove stale ones.

## Install

Save the example above as `spec/orders.human`, then:

```bash
npm install onlyhuman
npx onlyhuman lint spec/orders.human
```

Add the skill to your project so the robot knows the rules:

```bash
npx onlyhuman skill init
```

or, with the skills CLI:

```bash
npx skills add benjit87/onlyhuman
```

or, as a Claude Code plugin (Claude Code 2.1.275 or later):

```
/plugin install onlyhuman-skills --marketplace Benjit87/onlyhuman
```

For Codex, register the OnlyHuman marketplace:

```bash
codex plugin marketplace add Benjit87/onlyhuman
```

Restart the ChatGPT desktop app, open the Plugins Directory, select the `onlyhuman` marketplace, and install **OnlyHuman**. To test from a local clone, run `codex plugin marketplace add .` from the repository root instead.

For editor highlighting, linting and go-to-definition, install the VS Code extension from a clone of this repo with `cd vscode && ./install-local.sh`. See [doc/DETAILS.md](doc/DETAILS.md) for the full syntax, CLI and editor details.
