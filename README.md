# XAS4AS: a Christmas cyberpunk game in one HTML file

You are an animal courier in a Santa coat. Zeus runs a company, Christmas is a subscription and yours just ended. Get the star back on the tree before the city freezes.

![Gameplay](docs/gameplay.gif)

**[Play it in the browser](https://korentmaj.github.io/xas4as/)** (30 MB, desktop Chrome, mouse and keyboard, sound on)

**[Watch the gameplay video with sound](https://korentmaj.github.io/xas4as/gameplay.mp4)**

Or download `XAS4AS.html` from the [latest release](https://github.com/korentmaj/xas4as/releases/latest) and double click it. It works offline.

## What is in it

* **One linear story in 14 stages.** Fight three headed dogs on the square, swing over the city, smash the gate with a 1936 car, beat the Cyclops, fly down the valley, cross the forest and take on the Hydra.
* **The story is told by voice, not by text.** 52 spoken lines, and every character has its own filter: badger radio, corporate Zeus, broken Father Frost.exe. Subtitles are off by default, you can turn them on in the options.
* **Free roam after the story** with crafting, building, traders, graffiti, fast travel and five old cars.
* **12 animals** to play as, from a fox to a capybara.

![The city](docs/city.jpg)

| | |
|---|---|
| ![Cyclops](docs/cyclops.jpg) | ![Village](docs/village.jpg) |
| ![Gate](docs/gate.jpg) | ![Forest](docs/forest.jpg) |
| ![Web swing](docs/swing.jpg) | ![Hydra](docs/hydra.jpg) |

## Controls

| Key | Action |
|---|---|
| WASD, Shift, Space | walk, run or nitro, jump or glide |
| Left click | attack |
| Right click, hold | web swing |
| Q | web zip, or wrap a monster |
| E | talk, pick up, get in or out |
| 1 to 4, wheel | pick a weapon |
| F | eat |
| V | first or third person |
| B | build (R rotates, X removes) |
| G | graffiti checkpoint |
| T | trade |
| Tab, M | backpack and crafting, map |
| H, N | horn, music on or off |
| Space in a cutscene | skip |

Progress is saved in the browser. If it runs slow, lower the graphics quality in the options.

## How it works

[three.js](https://threejs.org) and nothing else at runtime. The interesting parts:

* `src/post.js` has its own render pipeline with real road reflections, ambient occlusion, volumetric light, fog, bloom and motion blur
* `src/gfx.js` has the snow, the wet road and the rooms behind the windows, `src/models.js` has the animals and their fur
* `src/audio.js` makes the music and sound effects in code (Carol of the Bells, Jingle Bells and Silent Night, all public domain tunes) and filters the voices
* `src/story.js` runs the 14 stages
* `assets/pack.bin` has all textures, models and voices in one file, `build.mjs` puts everything in one HTML

```
npm install
npm run build
```

`npm test` lets a bot play the whole story in a hidden Chrome. It needs a real GPU and a POSIX shell. The scripts in `tools/` made the asset pack, they are here for reference and need the raw downloads.

## What to know

It is made by AI agents (Claude) from my prompts. A bot finishes the whole story and the footage above is that bot playing the real game. Fight difficulty is not tuned much yet. Tested only in desktop Chrome on Windows with an RTX 2060: around 55 FPS on the square and around 42 FPS with 12 monsters. There is no touch or gamepad support.

## License

Code is [GPL-3.0](LICENSE). Models and textures are CC0, voices have their own terms, see [CREDITS.md](CREDITS.md).
