# Killer Sudoku PWA

Build a personal, expert-only Killer Sudoku app for iPhone and MacBook. Match the supplied screenshots closely, make the entire game usable offline after its initial installation, and let the player compare solving times across strategies and assistance settings.

This is the implementation plan. No application code has been created. The project directory was empty when inspected on 27 December 2026.

## Agreed scope

- Target Safari on iPhone, including an installed Home Screen app, and Firefox and Chrome on MacBook.
- Provide Play, Analysis, and Saved tabs, plus a settings overlay that covers the whole page.
- Keep separate local histories on each device. Support portable JSON export and import, including saved boards.
- Provide expert puzzles with cage sums and no starting digits. Require exactly one solution and logical solvability without guessing. Exclude single-cell cages, which effectively supply a starting digit.
- Use the third supplied screenshot as the phone layout reference and the desktop screenshots for the laptop layout. Use the same light backgrounds, blue controls, grid proportions, strong box boundaries, inset dashed cages, and selection colors. Use the app's own title and icon.
- Omit scores, best points, progress counters, hints, other difficulty levels, and accounts or automatic cloud synchronization.

## Player experience

### Play and controls

On iPhone, place mistakes, elapsed time, and pause above the square board; place Undo, Erase, and Notes below it; and place digits 1–9 in one horizontal row. On desktop, place the board beside a control panel containing a 3×3 number keypad. Keep New Game, strategy, star, settings, and solution lock controls easy to reach without crowding the board.

Use the full available phone width while retaining readable cage sums and notes. Allow vertical scrolling on short screens instead of making the board too small. Respect screen safe areas and prevent number entry from opening the phone keyboard.

Select a cell, then enter a digit or toggle a small candidate in its 3×3 notes layout. Support desktop arrows, number keys, Backspace/Delete, a Notes shortcut, and Undo. Announce control names and state to assistive technology, provide visible keyboard focus, and keep touch targets usable.

A wrong committed digit remains visible in red and adds one mistake immediately, even when it creates no visible rule conflict. Notes never count as mistakes. Re-entering an unchanged digit does nothing; a fresh wrong entry after erasing counts again. Undo restores board edits and any resulting note changes, but never reduces the mistake count. Correctly completing all 81 cells ends the attempt and stops the timer.

### Timer and pause

Start the timer when a new playable puzzle appears, after loading or generation. Count active playing time only, without relying on interval ticks as the source of truth.

Pause and conceal all board information when the player presses Pause, switches away from the app, opens another tab, or opens Settings. Require an explicit Resume action when returning. After reopening the app, restore the current game in its paused state. Retain elapsed time accurately across these transitions and display hours for long games.

### Strategy and settings

Cycle one button through Default (no strategy), Marking first, and Mixed. These are labels chosen by the player; they do not restrict entry or force note use. Save the final selected strategy with the attempt.

Settings initially enables both automatic candidate removal and matching-number highlighting. Each switch works independently and persists locally for later games.

With automatic removal enabled, placing a correct digit removes that candidate from other cells in its row, column, box, and cage, and clears the placed cell's notes. An incorrect digit does not remove other candidates. Undo restores all affected notes as one action. Highlight matching committed digits when the highlighting switch is enabled.

Save the final values of both settings with each attempt. Also retain a timestamped settings-change record and flags indicating whether the values changed during play, so Analysis can filter attempts with changing assistance.

### Solution reveal

Tapping the lock enables a horizontal reveal gesture. Dragging right progressively exposes the completed solution over the player's board without editing it. Releasing the gesture hides the solution; relock it on release or when leaving Play. Provide an equivalent mouse gesture and an accessible keyboard control on desktop.

Mark an attempt as having revealed the solution as soon as any solution digits are exposed; merely unlocking does not count. This flag cannot be undone. Revealing never completes the game or adds mistakes. While Play is active, the timer continues during a reveal. Pause always conceals the solution too.

### Attempts and New Game

Keep exactly one resumable current attempt. Autosave board edits, notes, undo history, strategy, settings, mistake count, reveal state, and elapsed active time as play progresses. Checkpoint timer state periodically and on lifecycle changes; do not depend solely on a page-close event.

New Game asks for confirmation. After confirmation, prepare and persist the replacement puzzle before atomically archiving the unfinished current attempt and starting the new one. Preparation or storage failure preserves the current game. Cancelling preserves the current game. Completed attempts are archived immediately, without waiting for another game, and are not archived twice later. Archived unfinished attempts remain available as history records but cannot be resumed.

### Saved boards

Starring saves an immutable snapshot of the current puzzle, numbers, notes, elapsed time, mistakes, strategy, assistance settings, and reveal flag at that moment. Later play does not alter the snapshot. A subsequent explicit save may create another snapshot of the same puzzle.

The Saved tab lists snapshots with a board thumbnail and useful metadata. Opening one shows a read-only board. A separate Play again action starts the original puzzle empty, with a new attempt ID, reset timer and mistakes, and the current global settings. Confirm replacement if another active game exists. Keep a link to the original puzzle and mark replay attempts for analysis. Removing a saved item leaves attempt history intact.

## Analysis

Draw three overlapping, unfilled kernel density curves: one each for Default, Marking first, and Mixed. Put solve time in minutes on the horizontal axis and probability density on the vertical axis. Normalize each strategy curve independently so different numbers of games do not change its total area. Use a consistent, documented smoothing rule and avoid displaying density at negative times.

Show a summary table below the chart with rows for the three strategies and Total, and columns for count, mean, median, and sample standard deviation. Calculate statistics from raw elapsed seconds before formatting durations. Sample standard deviation is unavailable for fewer than two games; never represent missing statistics as zero. For fewer than five eligible games in a strategy, show its observations and a small-sample message instead of a misleading smooth curve. Also handle identical times without numerical failure.

By default include completed attempts without solution reveals. Offer filters for strategy, final values of both assistance settings, settings changed during play, date range, solution reveals, completion status, and replay attempts. Update the chart, counts, and table from the same filtered records.

Keep unfinished attempts available for inspection. If explicitly included in the time chart, label their values as recorded play time and state that the view includes incomplete attempts. Provide clear empty states for no history or no matches. These comparisons describe the player's recorded games; they do not prove that a strategy causes faster solving.

## Puzzle creation and validation

Use separate generation, uniqueness checking, and logical difficulty assessment components. Keep them independent of the UI and run expensive work in a Web Worker.

1. Generate a valid completed Sudoku.
2. Create a partition of all 81 cells into orthogonally connected cages. Prevent repeated digits inside a cage, use at least two cells per cage, and calculate each sum from the completed grid.
3. Check cage coverage, connectivity, sums, and every Sudoku constraint.
4. Give a separate solver only the cage definitions and Sudoku rules. Count solutions up to two. Accept a puzzle only when exhaustive checking proves exactly one solution. Reject zero solutions, multiple solutions, and checks that exceed a work/time limit.
5. Use a human-technique solver to produce a deduction trace, with cage combinations, singles, pairs/subsets, cage interactions, and the 45 rule with innies/outies as the initial technique set. Accept only puzzles this solver completes without guessing and whose trace meets the expert difficulty policy.
6. Store the puzzle seed or ID, generator version, solution, uniqueness result, difficulty score, and technique summary. Difficulty thresholds require calibration through playtesting and do not claim equivalence to Sudoku.com's internal rating.

Bundle a supply of independently verified puzzles so the first game and subsequent games can start offline promptly. Generate and verify replacements in the background while the app is open. Store unused puzzles locally and avoid repeats until the available supply is exhausted. Measure generation throughput, worst-case work, and battery impact on a real iPhone before promising a generation latency or stock size. If no verified puzzle is ready, show cancellable preparation progress; never bypass the validation gates.

Any transformed puzzle must pass the same gates again. In particular, arbitrary digit permutations can change cage arithmetic and do not preserve proven uniqueness merely because the sums are recalculated.

The human-technique solver is internal validation machinery, not a player hint feature.

## Proposed implementation design

Use React and TypeScript with Vite for a static app. Use CSS for the layouts and board backgrounds, and SVG paths for cage borders so boundaries stay consistent across different screen sizes. Keep all fonts, icons, chart code, and worker assets bundled locally.

Separate responsibilities into a pure puzzle engine, pure game-state transitions, local persistence, analysis calculations, and UI components. Put puzzle generation and validation in a Web Worker to keep input responsive. Use an app manifest and service worker for installation and cached offline assets.

Store structured records in IndexedDB. Suggested collections are:

| Record | Contents |
| --- | --- |
| Puzzles | Stable ID, cages and sums, solution, seed, generator version, validation and difficulty metadata. |
| Current attempt | Attempt/puzzle IDs, board, notes, undo history, active time, mistakes, strategy, settings and their changes, reveal flag, lifecycle state. |
| Attempt history | Final outcome, dates, duration, mistakes, final strategy/settings, change flags, reveal flag, replay link, puzzle metadata. |
| Saved snapshots | Snapshot ID, puzzle reference and a frozen copy of board state and associated metadata. |
| Preferences | Assistance switches and persisted UI/filter preferences. |
| Puzzle supply | Verified unused puzzle IDs and usage information. |

Assign stable IDs to records, version the data schema, and use transactions for changes that must stay together, including archiving an attempt while replacing it. Version upgrades must preserve history and snapshots. Detect concurrent browser tabs so they cannot independently edit the same current attempt and lose changes.

### JSON backup and import

Export a versioned JSON backup with settings, current game, history, saved snapshots, and referenced puzzle definitions. Include enough information for every snapshot and replay to work on another device. Export times as numeric durations and dates in a portable format.

Validate an import fully before writing: supported schema version, record shapes, digit and note ranges, IDs and references, cage rules, and solution consistency. Apply reasonable file-size and record-count limits. Reject malformed data with a useful message while preserving existing data.

Merge identical IDs idempotently, so importing the same backup twice creates no duplicates. Never silently overwrite conflicting records; report conflicts and preserve existing records. Restore an imported current game only if there is no local active attempt, and restore it paused. Offer imported preference application explicitly rather than unexpectedly changing the current game's controls. Complete the accepted merge atomically and show an import summary.

### Offline operation and updates

After the initial online installation and a confirmed offline-ready state, all tabs, puzzles, icons, charts, snapshots, and JSON operations must work in airplane mode. No runtime requests to Sudoku.com or remote font/icon services are needed.

Request persistent storage where available and handle denied requests or failed writes without claiming success. Give the player access to JSON backups because device or browser data can be cleared. Install app updates at a safe point after state is persisted; an update must not reset a game or delete data.

## Implementation sequence and verification

| Step | Deliverable | Evidence before continuing |
| --- | --- | --- |
| 1. Foundation and puzzle engine | Scaffold the app and test setup; implement constraint validation, uniqueness solver, logical solver, generator, and verified starter supply. | Known impossible, unique, and ambiguous fixtures return the expected results. Generated fixtures cover all cells, obey cage rules, have one independently checked solution, and finish through a logical deduction trace. Benchmark on mobile before fixing stock and work limits. |
| 2. Responsive Play screen | Reproduce phone and desktop layouts; implement board rendering, cell selection, number entry, notes, Undo, Erase, mistakes, and keyboard controls. | Compare screenshots at phone and laptop widths. Check irregular cage corners, long sums, nine notes, wrong digits, touch entry, and whole-action Undo including removed notes. |
| 3. Game lifecycle and persistence | Add timing, pause/privacy cover, navigation, strategy, full-page Settings, solution reveal, autosave, completion, and confirmed New Game. | Exercise reload, background/resume, overlay transitions, reveal flags, import-independent storage failure, and replacing or completing a game without duplicate history records. |
| 4. Saved boards and backup | Add starring, immutable snapshot viewer, Play again, versioned JSON export/import, duplicate detection, and conflict handling. | Save then edit the active game and confirm the snapshot is unchanged. Replay without changing the source attempt. Round-trip a backup on a clean browser and import it twice; malformed files cause no partial changes. |
| 5. Analysis | Add filtered density curves, small-sample handling, summary table, and empty states. | Compare known datasets against hand-calculated mean, median, and sample SD. Check filters, zero/one/identical values, density normalization, and treatment of unfinished, revealed, and replayed attempts. |
| 6. PWA and device validation | Finish manifest, icons, asset caching, update behavior, accessibility, and browser-specific polish. | Install and test on a real iPhone in airplane mode, including a cold launch and New Game. Exercise the same flows in MacBook Firefox and Chrome. Verify backups, snapshots, history, and the current game survive an app update. |

Add targeted automated tests for the puzzle engine, game-state transitions, timing boundaries, persistence transactions/import, and statistics. Use browser tests for complete game flows and offline behavior. Browser emulation complements real iPhone checks; it does not establish real-device rendering, installation, or battery performance.

## Completion criteria

The player can install the app, start an expert puzzle offline, enter and mark digits, undo and erase, count mistakes, pause privately, and return later to the same current game. Each playable puzzle has passed both unique-solution and logical-difficulty gates.

Starting a new game archives the old attempt exactly once. Starring preserves a frozen board, and Play again starts a separate attempt. JSON backups round-trip without duplicates or data loss. Analysis correctly compares strategies and assistance settings using the agreed default exclusions.

The phone layout closely matches the third supplied image, the desktop layout uses the side keypad, and all agreed functionality works in the target browsers. Record any device checks that still require the user's hardware rather than claiming they were completed.

## Open questions and uncertainties

No unanswered product questions block this plan. Routine implementation choices can be settled during development within the agreed behavior.

Expert difficulty thresholds, mobile generation throughput, and a suitable initial puzzle supply remain engineering measurements. Resolve them in Step 1 and calibrate difficulty through playtesting; do not weaken the uniqueness or no-guessing requirements to meet a speed target.

Automatic device synchronization is outside this version's scope. The stable record IDs and portable backup format leave room for it later.

## Technical references

- [Vite getting started](https://vite.dev/guide/): proposed app scaffold.
- [MDN Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API): moving expensive generation work away from the UI thread.
- [web.dev offline data](https://web.dev/learn/pwa/offline-data): cache app assets and persist structured data separately.
- [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/): storage persistence requests and eviction behavior.
