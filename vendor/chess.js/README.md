# chess.js 1.4.0 (vendored)

- Source: https://github.com/jhlywa/chess.js, tag `v1.4.0`, commit `ce1ff9e9fc342984ff75ca475ab39f37888cb28a`
- License: BSD-2-Clause, see `LICENSE` (copyright Jeff Hlywa). It must ship with the game.

## How this copy was built
The package registry was not reachable, so this is built from the tagged source, not the npm package:

    tsc --ignoreConfig --target es2022 --module esnext --moduleResolution bundler --strict --skipLibCheck src/chess.ts

Two differences from the official build:
1. `pgn.js` is a stand-in. **Importing PGN game files (`loadPgn`) is not available** and throws. Writing PGN is unaffected.
2. In `chess.js` the import `./pgn` was changed to `./pgn.js`, which browsers require.

No other line of the library was changed.

## The library's own tests against this build
Its 39 test files at tag v1.4.0: 436 tests, 371 pass, 65 fail. All 65 need PGN import
(64 hit the stand-in; one checks an import error). The tests were run on the source with
the same `pgn` stand-in, using a small replacement for the test runner (Vitest was not installable).
