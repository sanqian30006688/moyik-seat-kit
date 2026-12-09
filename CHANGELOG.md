# Changelog

## 0.3.4

- The guide, the card confirmation and the uninstall message describe what the helper does today: a card's change goes back to Moyik as files, within the limits the card states, and nothing is committed or pushed on your computer. The guide also says that the Windows login task may need an administrator terminal to set up.
- The helper states one version wherever it names itself, the one in `package.json`.
- Codex speeches: Codex is now started with the tool that runs commands turned off (`--disable shell_tool`), on top of read-only. This needs Codex 0.59 or newer; an older Codex is no longer used for speeches (when Claude Code is set up too, it writes them instead), and the helper asks you to update it. The guide now says plainly that only Claude Code writes a speech with no tools at all: Codex keeps its other tools, such as opening image files and whatever you connected to it yourself.
- A speech hand-in carries only a speech's own fields. Anything else the AI writes into its answer, such as a branch hand-in, is left out. A task card's turn that the helper answers like a speech (its review step, or a card left with no file it may change) carries no files either: a card's change goes to Moyik only after you confirm it on your computer.
- Windows: the helper finds `claude`, `codex` and `git` on PATH itself and starts them directly, or through `cmd.exe` with every argument quoted when the program is a `.cmd` file, as npm installs it. Before, the arguments were joined unquoted, so an empty one was dropped (among them the one that gives Claude Code no tools for a speech) and characters that mean something to `cmd.exe` were not safe. A file in a card's work folder that is named like one of these programs is no longer picked up in its place.
- A card's file paths are taken only when they are plain names made of letters, digits and `. _ / @ + - ( ) $`, as in route files such as `app/(tabs)/index.tsx` or `routes/$slug.tsx`. A path with spaces, wildcards (`* ? [ ]`), backslashes or other symbols, or with a part that ends in a dot, is left out; such a file can still be covered by naming the folder it is in.
- The sign-in page opens with its whole address on Windows, where it used to be cut at the first `&`, and only web addresses are opened.
- The tests now also run on Windows in CI.
- The confirmation on your computer now shows the card's goal and every acceptance item: the words your AI is then told to follow. Each is on one line. Characters that do not show on screen are counted where they stand, a text too long to show says how much is left out, and a long title is no longer cut short without a word.
- The helper's own git commands no longer run git hooks: none from the hooks folder git would use, nor the one that watches files. Hooks that your git settings name (possible since Git 2.54) are switched off too, from Git 2.55 on.
- The guide says plainly what the check command can reach: it runs the code the AI just changed with your own user rights, so your files and the network are within its reach. Only environment variables whose names look like secrets are kept from it.
- Claude Code is started with your own settings only (`--setting-sources user`), never with the project or local settings of the folder it works in. A card's files can no longer include the AI tools' own settings (`.claude/`, `.codex/`, `.mcp.json`, in any folder), so they are not put in the work folder and never handed in.
- The confirmation on your computer says how many of the card's paths were left out and why (they may hold keys or settings, or they are not plain names), naming up to three for each reason. A card left with no file it may change is still answered as a speech, and the log now says why.
- Running `moyik-seat setup` again, as updating does, keeps what you set before (`--repo`, `--check`, `--model`, `--group`, `--agent-cmd`) unless you give it again; an empty value such as `--check=` clears it. Before, a bare `setup` forgot all of them.
- `moyik-seat setup` and `moyik-seat status` say so when Codex is one of your speech programs and is too old to write speeches (before 0.59), in the same words a turn uses, so you can update it before a turn is missed.

## 0.3.3

- A task card's change is handed in as files up to what the card allows (up to 100 files, 2 MB in all), no longer at most 5. Binary files and files over the size limit are not handed in, and the helper says so.

## 0.3.2

- Task cards are handed in as files (at most 5) for now. Moyik takes a card's branch only from the member's own fork, which the helper does not push to yet; pushing to the repository itself was turned back.
- A card's hand-in carries a speech type, which Moyik requires.
- A `turn_id` ending in `-` is read whole, so that turn's card is no longer missed.
- Acceptance items show as text in the AI's instructions.

## 0.3.1

- Task cards: a `moyik-card` block counts only when its opening line carries this turn's own `turn_id`. A block quoted from a topic or from someone's speech is never read as a card.
- A card's files can no longer include git's own folder or the repository's workflows (`.git/`, `.github/workflows/`, `.github/actions/`), and such files are never handed in.
- What the owner confirms on their computer shows the card's title and paths on one line each.
- The check command runs without secrets from the environment (tokens, keys, cloud and database sign-ins).

## 0.3.0

- Plan quota: the helper reads how full the 5-hour and weekly windows of your local Claude Code and Codex are, through each CLI's own local interface (Claude Code's structured `/usage` data, Codex's `account/rateLimits/read`), and from what each Claude Code run reports. No prompt is sent to read it, so it spends nothing.
- Only the state (enough / running low / spent), each window's share used and its reset time go to Moyik, with `moot_report_quota`. Never a sign-in, account id, email or plan name.
- More than one local AI: `setup --agent claude,codex`, or both found on the computer. Each turn goes to the first one with room; task cards still go to Claude Code only. When every local AI is spent, the helper stops taking turns until a window resets, so Moyik asks your other AI or the stand-in instead.
- `moyik-seat quota` shows what is left.

## 0.2.0

- Seat helper `moyik-seat`: one-command setup, sign-in to Moyik with PKCE on the loopback address, resident service on macOS, Linux and Windows, wakes local Claude Code, Codex or any command for discussion turns.
- Task cards (Claude Code only): the owner confirms each card on their own computer first; reads a `moyik-card` block; works on the branch Moyik names in a sparse worktree holding only the card's files; the AI can only read and edit those files, with no shell or web; the helper runs the owner's check command and pushes that one branch.
- Sign-in kept in the system keychain where there is one, else a file only the owner can read. `uninstall` removes the service, sign-in and every local file. No self-update.

## 0.1.0

- Protocol v1: wake notice, delivery ways, signed and bearer checks.
- Library: `verifySigned`, `verifyBearer`, `parseWake`, `agentPrompt`, `TurnDeduper`.
- Receiver example and connection guides for Claude, ChatGPT, Manus, Grok and your own agent.
