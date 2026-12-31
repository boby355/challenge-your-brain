# Chess analysis engine: licence comparison

Researched 31 December 2026. **No decision has been made. No engine has been downloaded or added.**
This is not legal advice. Have a lawyer confirm before selling a closed-source version.

## What GPL v3 asks of us ([licence text](https://www.gnu.org/licenses/gpl-3.0.en.html))
It applies when we *convey* the engine, meaning others receive a copy. Keeping it private creates no duty.
A website that sends the engine's JavaScript and WASM to the browser is, in our reading, conveying a copy.

If we ship the engine we must:
- offer the matching source of that exact build, with equal access and no extra charge (section 6);
- include the licence text and keep the copyright and warranty notices;
- mark our changes, and release a modified engine under GPL v3;
- add no further restrictions on the engine (section 10), including in app terms.

Selling is allowed. Buyers may still copy and redistribute the GPL part.

**Rest of the game.** An "aggregate" of separate programs does not extend the GPL to the others. The
[GPL FAQ](https://ftp.gwdg.de/pub/gnu/www/licenses/gpl-faq.html) says pipes, sockets and command lines are normally used between
separate programs, but that an intimate enough exchange can still make one combined work. An engine in its own Web Worker,
spoken to only in UCI text messages, is the usual way to stay separate. It is a strong argument, not a guarantee.

**Android.** The same duties apply to the APK. The extra "Installation Information" duty in section 6 is about software conveyed
with a consumer device as part of its sale or transfer. A normal app download should not trigger it.

**Enforcement is real.** The Stockfish team sued ChessBase and
[settled](https://stockfishchess.org/blog/2022/chessbase-stockfish-agreement/): the products with Stockfish code were withdrawn.

## Options

| Option | Licence | Runs in the browser now | Strength | Main catch |
|---|---|---|---|---|
| [Stockfish.js](https://github.com/nmrugg/stockfish.js) (lite, single thread, about 1.7 MB) | engine GPL v3 | yes, also on GitHub Pages | very high | GPL duties above |
| [Frozenight](https://github.com/MinusKelvin/frozenight) | MIT or Apache-2.0 | no build found | high (CCRL 40/15: 3226) | we would compile it to WASM; network licence not stated on the page |
| [Viridithas](https://github.com/Sp00ph/viridithas) | MIT | no build found | rating not stated on the page | same as above, networks are in a separate repository |
| [js-chess-engine](https://github.com/josefjadrny/js-chess-engine) | MIT | yes, pure JavaScript | no rating stated, probably far weaker | labels such as Blunder may be wrong |
| Our own analyser | ours | to be written | low | not trustworthy for judging moves |
| Stockfish on our own server | GPL v3, but users receive no copy | needs a server | very high | cost, internet required |

Not alternatives, because they are GPL too: Lozza, Fairy-Stockfish, and the
[Pleco engine](https://github.com/pleco-rs/Pleco) (only its library is MIT).

Not verified: WASM builds, speed on a phone, and network licences for the permissive candidates. None was run.
Compiling Rust needs packages this workspace cannot currently install.

## For a closed-source or commercial version
- **With Stockfish:** possible if the engine stays a separate, replaceable program and its source is offered. Some legal risk remains.
- **With no GPL at all:** a permissive engine that we port and test first, or a server.
- The game's repository is public today, and browser JavaScript can always be read by players.
