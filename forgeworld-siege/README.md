# ForgeWorld: Frostwater Siege

An offline strategy card game for Android, in Kotlin and Jetpack Compose. You hold Frostwater Keep
against the Rimebound Host across three lanes and a battle that changes underneath you.

<p>
<img src="docs/screenshots/title.webp" width="150" alt="Title screen">
<img src="docs/screenshots/intercept.webp" width="150" alt="Choosing an intercept">
<img src="docs/screenshots/reaction.webp" width="150" alt="Answering a card with a Reaction">
<img src="docs/screenshots/ice-breaks.webp" width="150" alt="Act three, the ice breaks">
<img src="docs/screenshots/decks.webp" width="150" alt="Deck builder">
</p>

## Build and run

You need JDK 17 or newer and the Android SDK (platform 37). Android Studio installs both.

**Android Studio:** open the `forgeworld-siege` folder (not the repository root), let it sync, press Run.

**Command line:**

```bash
cd forgeworld-siege
echo "sdk.dir=$HOME/Android/Sdk" > local.properties   # macOS: $HOME/Library/Android/sdk
./gradlew :app:assembleRelease                         # optimised, about 2 MB
adb install -r app/build/outputs/apk/release/app-release.apk
```

Missing the platform? `sdkmanager "platforms;android-37.0" "build-tools;36.0.0"`

- Runs on Android 8.0 (API 26) and up. Asks for no permissions and never uses the network.
- Judge speed on the **release** build. Compose debug builds are several times slower.
- The release build is signed with your local debug key so it can be sideloaded. Set a real signing
  key in `app/build.gradle.kts` before publishing.

## Tests

```bash
./gradlew :engine:test             # rules, decks, saves, AI, balance; a few seconds
./gradlew :app:testDebugUnitTest   # controller, plus full match played through the real screens
```

Neither needs a device. The UI tests leave screenshots in `app/build/shots`.

## How it plays

| Idea | Rule |
| --- | --- |
| **Stoke** | Once a turn, burn a card from hand to raise your Hearth for good. No resource cards, so every card is a choice between now and later. |
| **Banked Embers** | Unspent Embers pay for Reactions on the enemy's turn, and up to two carry over. |
| **Lanes and ranks** | Three lanes, two ranks. Attacks hit whoever is first in the lane, or the Keep if it is open. |
| **Intercept** | A ready unit can step in front of an attacker one lane over. Attacking exhausts it, so aggression costs defence. |
| **Reactions** | Either side can answer a card; the last one cast resolves first. |
| **Remember** | Some cards grow stronger once six cards rest in your Ashes, including those you stoked. |
| **Acts** | *First Snow*, *The Whiteout* (round 4), *The Ice Breaks* (round 7). Each changes the rules and the weather for both sides. |
| **The Long Cold** | An empty deck hurts more each draw, so sieges end. |

45 collectible cards, three playable decks, two difficulty levels. The full rules are in the game under *How to play*.

## How it is built

```
engine/   Pure Kotlin, no dependencies, no Android.
          Rules.apply(state, action) -> new state + ordered beats
app/      Compose client. Sends actions, animates beats.
tools/art The generator that painted every picture.
```

- **State is immutable, and rules are one pure function.** The UI, the AI and the tests all go through it.
- **A match is its setup plus a list of decisions** (`MatchRecord`). Saving, resuming and replaying are the
  same thing, and a save explains how it came to be, which is ForgeWorld's own success metric.
- **Every beat carries the state after it**, so the screen never shows something that did not happen.
- **The AI searches with the real rules** and sees only what its seat may see. A test proves it.
- **Rules text is generated from card data**, so a card cannot say one thing and do another.
- Finished battles are written to a local chronicle in the runtime's `[time] EVENT: ...` format.

### Extending it

| To add | Change |
| --- | --- |
| A card | An entry in `CardLibrary.kt` and a scene in `tools/art/cards.js` |
| An effect or keyword | `Cards.kt`, then its case in `Rules.kt` |
| A battle | An `Encounter` in `Encounter.kt`: lanes, acts, enemy deck, Keep strength |
| A campaign | Chain encounters; feed each result (`winner`, `ending`, surviving `units`) into the next setup |

Changing rules or card stats can make an in-progress save unreplayable. The app discards such a save instead of crashing.

### Performance choices

Pictures are baked to small WebP files (1 MB in all) and decoded off the main thread into a cache capped at
48 MB. Effects use one fixed pool of 420 particles on one canvas, read only while drawing, so they do not
trigger recomposition. AI planning runs in the background. *Calm effects* on the title screen turns off weather
and shake and cuts particles.

### Redrawing the art

```bash
node tools/art/render.js app/src/main/assets/art            # everything
node tools/art/render.js app/src/main/assets/art fjord_serpent   # one card
```

Needs Node and Playwright with Chromium. `ic_hearth.webp` belongs in `app/src/main/res/drawable-nodpi`.

## Credits

All card art, scenes, names and rules are original to this project. Fonts: Grenze, Grenze Gotisch and
Alegreya Sans under the SIL Open Font License (`app/src/main/assets/licenses`).
