# Addendum 45 — Natural voices for read-back

From Ken, 8 November: *I want to get nice voices for the readback function.
The ones we're using now sound like robots.* He had found a site selling a
"free forever" text-to-speech API. Its voice names and parameters are those of
Microsoft Edge's built-in Read Aloud service, which nobody is licensed to
resell. It allows ten requests a minute and sends the manuscript to a third
party, so we did not build on it. Read back now offers natural voices that run
on the writer's own computer.

## 1. What the writer sees

- **Read back, not yet installed:** a box offers *Get natural voices*:
  about 100 MB, free, runs on this computer, works offline, and sends nothing
  anywhere. Clicking it downloads with a progress bar.
- **Installed:** the box says so and offers **Remove**.
- **The voice lists:** the narrator and every character list the fourteen
  natural voices first (*Heart (natural) · American · female*), then the
  system voices.
- **Defaults:** **George**, a British male, becomes the default narrator,
  after Ken's choice of Daniel among the system voices.
- **Suggest a cast:** casts from the natural voices first.
- **Highlighting:** the word being read is lit as before. The model gives no
  word timings, so the highlight follows how far through the line's sound
  playback is, with each word weighted by its length (`wordAtFraction`).
- **No system voices** (§8): until the voices are installed, nothing is
  read; a line the voice fails on is skipped and the writer told.
- **Browser preview:** there is no natural-voices bridge, so nothing is read
  aloud there, and the panels say the voices run in the desktop app.

## 2. The model

**Kokoro-82M v1.0** (Apache 2.0), in the 8-bit ONNX build
(`onnx-community/Kokoro-82M-v1.0-ONNX`, `onnx/model_quantized.onnx`, 92 MB).

We offer the fourteen voices its model card grades C or better
(`NATURAL_VOICES`):

- **American female:** Heart, Bella, Nicole, Aoede, Kore, Sarah, Nova
- **American male:** Michael, Fenrir, Puck
- **British female:** Emma, Isabella
- **British male:** George, Fable

The rest sound broken. Each voice is a small style file, one 256-number style
per line length.

On a 2020s laptop a line takes about a second to generate. Read back
generates the next line while the current one plays, so a scene runs without
pauses once it has started; the first line waits for the model to load
(about 2–3 s).

## 3. How it is built

- **`packages/domain/src/natural-voices.ts`** holds the pure parts:
  - the catalogue and the files to fetch
  - the text normalisation (titles, years, times, money, decimals)
  - the split into words and punctuation
  - the reference phoneme fixes
  - the symbol table lookup and style offset
  - the split of long passages into sentences
  - the word-highlight position

  Ported from kokoro-js (Apache 2.0); tested in `natural-voices.test.ts`.
- **`apps/desktop/src/main/natural-voices-engine.ts`** turns words into
  phonemes with eSpeak NG (the `phonemizer` package) and runs the model with
  `onnxruntime-node`. Its output matches kokoro-js sample for sample. It is
  plain Node, so `natural-voices-engine.test.ts` drives it against a real
  model when `VCW_NATURAL_MODEL` points at one.
- **`natural-voices-worker.ts`** runs the engine in an Electron **utility
  process**, so generating a line never holds up the window.
- **`natural-voices.ts`** (main) fetches the files on request with
  Electron's `net`, which honours the system proxy. They go to
  `userData/natural-voices/kokoro-82m-v1.0/`, each written to `.part` and
  renamed. A manifest is written last, so an interrupted download is never
  taken as installed. **Each file is checked while it is still `.part`**
  (`whyNotTheModel`): the bytes must match the length the server declared,
  and must not be a web page. A filtered network answers every request at 200
  with its own block or sign-in page, so a complete, plausible, wrong file
  used to pass — and surfaced hours later as *protobuf parsing failed* inside
  the ONNX runtime, naming neither the network nor the file. A file that
  fails takes the whole folder with it, so the next attempt starts clean.
  **A model that will not load is discarded** (`isDamagedModel`), because a
  damaged download fails identically for ever while every screen goes on
  believing the voice is installed; the writer is told so and the next press
  fetches it again. Only parse failures count — re-fetching ninety megabytes
  because a machine ran out of memory would be the worse bug. It also exposes
  `naturalVoices:status | install | remove | speak`; `speak` returns mono
  Float32 samples at 24 kHz.
- **`apps/desktop/src/renderer/natural-voices.ts`** holds
  `useNaturalVoices` and `NaturalPlayer`, which plays through Web Audio and
  keeps the last forty lines so a replay is instant.
- **Packaging:** `onnxruntime-node` is unpacked from the archive, since a
  native library cannot load from inside it. Each installer keeps only its
  own platform's build of it (about 35 MB). The Mac universal build lists the
  library under `x64ArchFiles`, because both architectures already ship side
  by side.

The Document workspace's *Read aloud* and the board player use them too
(§8).

## 4. To settle before release

**The phoneme step uses eSpeak NG, which is GPL-3.0.** The `phonemizer`
package is labelled Apache 2.0, but it is eSpeak NG compiled to WebAssembly,
so the GPL is what governs it. Shipping it inside a closed-source paid app
needs either a legal opinion that this use is acceptable, or a replacement:

- **misaki's English pronouncing lexicons** (Apache 2.0, already in Kokoro's
  phoneme set), with a fallback for words not in them. This is the
  recommended route.
- **A licensed G2P library.**

The interface (`phonemesOf` in the engine) is one function, so the swap
touches nothing else.

**Decision (Ken, 11 November): keep eSpeak NG.** No commercial licence for
it can be bought: it has many authors and is offered only under the GPL. Ken
weighed the replacement above (misaki's lexicons, slightly weaker on unusual
names) against the risk, judged the risk low, and keeps eSpeak NG without
seeking legal advice. The replacement stays the way out if that ever changes:
it is one function.

**Open-source credits.** What the GPL and the other licences ask for in any
case is done:

- `apps/desktop/scripts/credits.mjs` walks every package the installer
  carries (the main process's dependencies and what the renderer bundles) and
  writes `apps/desktop/licenses/THIRD-PARTY-NOTICES.txt`, with each package's
  licence text, `licenses/GPL-3.0.txt`, and `apps/web/src/lib/credits.json`.
  Things that are not npm packages — eSpeak NG, the Kokoro voices, the
  spelling dictionary, the thesaurus — are listed by hand in it.
- electron-builder copies `licenses/` into the installed program as
  `resources/licenses`.
- **Help → Open-source credits** opens vc-writer.com/credits, linked from
  the site footer too, which names eSpeak NG and where its source is.
- `src/main/__tests__/credits.test.ts` runs the script with `--check`, so a
  dependency change that is not re-credited fails the tests. Run
  `node scripts/credits.mjs` in `apps/desktop` to bring it up to date.

## 5. More voices from elsewhere

From Ken: *giving customers the option to get more voices somewhere else for
themselves … they could go pay and the voices can be integrated.*

A voice assignment already stores a provider id and an opaque voice id, so a
writer's own account with a cloud voice service fits without changing the
project file. The plan:

- a provider per service (ElevenLabs, Microsoft Azure Speech, OpenAI)
- the writer's API key stored with Electron `safeStorage`, never synced
- the service's voices listed after the natural ones, marked with the service

Lines read by such a provider leave the computer for that service, so its
box says so plainly. This is not built yet.

## 6. Mac and Windows system voices compared

**Windows** gives apps only the old SAPI voices: David, Zira and Mark. Its
newer *natural* voices are kept for Narrator and Edge.

**A Mac** offers Premium and Enhanced voices to apps once downloaded in
System Settings ▸ Accessibility ▸ Spoken Content. They are much better, but
most writers never download them.

The natural voices are the same on both, which is the point.

## 7. In the Read back box

From Ken, after trying 1.0.21: *the voices sound much better, but I can't get
to them. They're smashed down at the bottom … the box doesn't stretch … it
says all the Google voices.*

- **The box stretches:** it has a resize grip at its corner. Everything under
  its bar scrolls as one panel. Each part keeps its own height, rather than
  each being squeezed to a sliver with its own scrollbar.
- **The script takes a share of the box:** about a third of the window by
  default, and its own corner makes it taller.
- **Once natural voices are installed, only they are listed.** A tick, *Also
  list this computer's own voices*, brings the system and browser voices back,
  and is remembered. A system voice already given to someone stays in the
  lists so the choice still shows.
- **In the browser preview**, which cannot run natural voices, the panel says
  they come with the desktop app.

*Superseded by §8 on 11 November: the tick and the system voices are gone.*

## 8. Natural voices in every module, and no system voices

From Ken, 11 November: *put Kokoro in every module and take out the
computer's natural voices.*

- **Everywhere VC Writer reads aloud** — Read back, the Document
  workspace's *Read aloud*, and the AV sheet's board player — it reads in the
  natural voices and nothing else. The operating system's voices are no
  longer listed or used anywhere in the desktop program.
- **One download, offered in each place.** `NaturalVoicesBox` is the same
  *Get natural voices* box in Read back and beside the board's ▶ Play; the
  Document ribbon has **Get voices** where *Read aloud* will be. Installing
  or removing in one place updates the others at once (a window event).
- **Old choices.** A voice chosen among the computer's own before this is
  treated as not chosen (`withNaturalVoicesOnly`, `naturalVoiceFor`): read
  in the default, George, shown as unchosen in the pickers, and filled by
  *Suggest a cast*. The project keeps the old assignment until the writer
  picks another voice.
- **Order.** Each player asks for the line it is about to play before the
  next one, so generating ahead never holds up the line being heard.
- **Not covered:** the phone app's *Read it back* and the website's Notes
  page still use the device's own voices; Kokoro does not run there.

## 11. Fetched at every start, not on request

From Ken, 28 November 2026: *it needs to be downloaded and installed with the
installer … with Mac, it doesn't really install like a PC … it just drops into
the applications folder. So it needs to check if the natural voices are
installed or not upon installation … if it's there, then it leaves it alone
unless there's some type of update to it.*

- A Mac app is copied, not installed, so there is no moment at install time
  to do it in. Instead `ensureNaturalVoices` runs a few seconds after every
  start, on both platforms: a good set of the current model is left alone;
  one that is missing (a fresh install, or thrown away as damaged, §10) is
  fetched in the background; a folder left by an earlier model — a new model
  shipped in an update — is cleared away and the new one fetched.
- Every window is told how far it has got (`naturalVoices:progress`, shown on
  Read aloud and the voices box) and when it is done or has failed
  (`naturalVoices:changed`). Asking for the voices while it runs joins the
  same download.
- Offline, it fails quietly and the next start tries again; Read back still
  offers the download where it is asked for.
- Not in the installer itself: 100 MB more in every download and every update
  for a model that changes far less often than the app.
- **A damaged set mends itself** (from Ken, 4 December: *the voices aren't
  working for read aloud*, with *protobuf parsing failed* on screen). At every
  start the installed files are read as a fresh download is
  (`whyNotTheModel`, and the model at least 60 MB); a set that fails is thrown
  away and fetched again. And a damaged model met while speaking is thrown away
  and fetched again at once, rather than leaving the writer to choose the voice
  again.

## 12. In the installer

From Ken, 5 December 2026: *the read out loud function still isn't working …
we have the voices, but it needs to be incorporated in the download package.*
A download made after install kept going wrong on real machines — a damaged
file under the right name, then an empty folder once the damage was thrown
away — so the voices now ship inside the app:

- `scripts/fetch-voices.mjs` runs in the release workflow before packaging:
  every file of the model, checked as a download is (`whyNotTheModel`, the
  model at least 60 MB), three tries each, the manifest last; a set that will
  not fetch whole stops the build. About 96 MB more in each installer.
- electron-builder puts it beside the program (`Resources/natural-voices`).
  The app reads the voices from there; a set downloaded into the data folder
  (a repair) takes precedence, and if the packed set itself will not load, a
  download takes over. Nothing is fetched at start while the packed set is
  there.
- Checked here: the packed model loads and speaks a line in onnxruntime-node
  (`natural-voices-engine.test.ts` with `VCW_NATURAL_MODEL`).

## 13. One voice at a time, and Stop stops (6 December 2026)

From Ken: *it hangs and is buffering … when I switch to the next paragraph,
it starts reading both paragraphs over each other and doesn't stop until
it's done with each paragraph. There's no way to stop it.*

- **Why two at once.** The manuscript page, the beat window, Read back, the
  Document and the storyboard each had a player of its own, with its own
  sound output. Nothing stopped one when another started, so two readings
  ran together, and each Stop reached only its own. Read back and the
  Document also kept a *cancelled* flag that the next press set back to
  false while the old loop was still waiting, so the old loop carried on.
- **Now:** one player per window (`sharedPlayer()`), held by one reader at a
  time (`claimVoice()`). A reader that starts stops whoever held it — its
  loop ends and its button returns to Play — and tells every other window,
  which stops too. Every reader tracks its reading with a number that each
  start and stop moves on, never a flag.
- **Why it hung.** The voice worker made every line it was asked for, in
  order, and could drop none: lines made ahead, and lines of a reading
  already moved away from, all came before the new one. Stop (and every new
  start) now tells the worker to drop what it has not begun; the sentence
  being made is let finish. The model is loaded when Read aloud is shown,
  not at the first press, and *Starting the voice…* shows until the first
  sentence is heard.
- The Document now reads a sentence at a time, as the manuscript has since
  5 December, instead of making a whole paragraph before a word is heard.
