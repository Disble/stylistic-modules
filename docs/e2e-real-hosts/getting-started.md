# Getting started

Install once, then run one test in Obsidian. Word needs one more prerequisite. The library opens the program, gives the test the pane, and closes what it opened.

## Before you start

- Windows.
- Bun.
- For Obsidian: Obsidian installed at the default location, or `STYLISTIC_E2E_OBSIDIAN` set to `Obsidian.exe` (see [Reference](reference.md#environment-variables)).
- Port 41733 free (port 3012 for Word). The installed Hub uses 41730–41732 and is never touched.

Your own Obsidian can stay open. Each run creates its own profile and vault under `dist/e2e/`.

## Run one test in Obsidian

Install the workspace dependencies from the repository root, then run the test from `tools/e2e`:

```bash
bun install
cd tools/e2e
bun run e2e:obsidian --grep 'Por revisar'
```

Give `--grep` any part of a test title. With no `--grep`, all tests in the project run.

What you see: Obsidian starts minimized with its own profile and a vault that holds one synthetic note, `Nota sintética.md`. The run attaches to it, enables the plugin and opens the pane in the right sidebar with 60 synthetic cards. The test opens the filter panel and selects «Por revisar». At the end the run closes the Obsidian it opened, its server and its browser connection.

## Where results are

Everything for a run goes to `dist/e2e/<run>/`, where `<run>` is a timestamp, unless `STYLISTIC_E2E_RUN` chooses another directory. In that folder:

- `results.json` has each test's status, duration and annotations.
- `tests/<test>/success.png` is the screenshot saved when the test passes.
- On failure, `tests/<test>/` has `failure.png`, `console.txt` and `trace.zip`.

Each test gets its own folder under `tests/`, named from the test title and the project. The startup log for the host is in `tests/<host>/startup.log`.

Open a failure trace from `tools/e2e`:

```bash
bunx playwright show-trace ../../dist/e2e/<run>/tests/<test>/trace.zip
```

The full list of files is in [Reference](reference.md#output-files). If a run does not start, start with [Troubleshooting](troubleshooting.md).

## Run the same test in Word

Word must be desktop Word with WebView2 and WordApi 1.6.

1. Close every Word window. The library records running `WINWORD.EXE` processes and refuses to start while any exist. It never closes your Word.
2. Install the trusted Office development certificate once, in `plugins/word`:

   ```bash
   bunx office-addin-dev-certs install
   ```

   The run reads the certificate and key in place. It never installs or renews them.
3. Run the test from `tools/e2e`:

   ```bash
   bun run e2e:word --grep 'Por revisar'
   ```

Before Word opens, the run builds the pane and the lab bundles from the plugin with webpack. That takes 35 to 90 seconds here; the logs are in `dist/e2e/word/logs/build-*.log`. Then one Word window opens on a scratch copy of the synthetic document and the test runs inside it.

Leave the Word window alone while the run works. The library closes its own Word at the end; do not close it yourself. In Word the theme test skips: it reads the Office theme only at startup.

## Test another checkout

Point the run at another `stylistic-modules` checkout without copying the library:

```bash
STYLISTIC_E2E_PLUGIN_ROOT='D:/path/to/other/checkout' bun run e2e:obsidian --grep 'Por revisar'
```

Use the absolute path to the checkout root. That checkout must already have its dependencies installed. The library reads plugin code and dependencies from there and writes nothing there: scripts, tests, builds and results stay in this worktree. An invalid or incomplete path stops before any program launches. You can also put the variable in `tools/e2e/.env`.

## Next step

Now add or change a test: [Writing tests](writing-tests.md).
