# VR games collection

Browser VR games for Apple Vision Pro (Safari, WebXR). Hosted by GitHub Pages from `main`:
https://miarcticsolutions.github.io/ledge/ . Anything pushed to `main` goes live within a few minutes.

## Games

| Folder | Game | How to edit |
|---|---|---|
| `basketball/` | Shooting hoops in an arena, hand throws in VR | One file, edit `index.html` directly |
| `shooting-range/` | Indoor range, six guns with hand reloads | One file, 13 MB. Edit `index.html` directly; the long `<script type="text/plain">` lines are packed art |
| `ten-count/` | VR boxing campaign, 10 opponents | Edit `ten-count/src/`, then build. **Never edit `ten-count/index.html` by hand.** |
| `tabletop-blocks/` | Toy block building, VR and room view | One file, edit `index.html` directly |
| `ledge-walk/` | Walk a skyscraper ledge | One file, edit `index.html` directly |

`index.html` at the top is the home page. Covers are in `img/` (800x1000 webp, no interface in the shot).

## Every time something changes

1. Add a line under the game's name in `CHANGELOG.md`: date, what changed, in plain words.
2. If a game was added, renamed or removed, update the table above, `README.md` and the home page.
3. Keep folder names as they are. They are public links, and players' saved progress depends on the site address.

## Adding a game

Make a folder with a short lowercase name and an `index.html` in it. Add a cover to `img/` and one `<li>` to the home page, newest first.

## Vision Pro rules

- Needs `https`. Ask for `immersive-vr` with `local-floor`; `hand-tracking` is optional and the user must allow it.
- `immersive-ar` does not work in Safari on Vision Pro. Room view uses a USDZ file and an `<a rel="ar">` link.
- The cameras lose hands that swing wide or low. Never assume a hand is seen on every frame.
- Read the player's height continuously, never only on the first frame: it can be wrong.
- Players drift around the room. Re-centre the world between rounds.
- Every game must also be playable on a flat screen, for testing.
- Do not use the faces or names of real people.

## Box Out

```
cd ten-count/src
npm install
npm run build     # writes ../index.html
npm test          # needs Google Chrome
```

- `main.js`: game loop, punch detection (`Hand`, `punchType`, `checkPunch`), rounds, menu, ladder screen. Tuning values are in `T` at the top.
- `fighter.js`: the opponent's skeleton, stance, footwork, punches (`PUNCH`), knockdown (`LIE`).
- `people.js` (`Person`): your coach, his coach and the referee. Poses are in `POSE`, finger shapes in `CURL`. `small` sets how big someone's gestures are (the referee's are small). `walk.js` (`Walk`): the steps, shared with the opponent. Both coaches and the referee are built by `art/people.py` (from MakeHuman's public-domain data), which writes `people.bin`, `people.json` and `cast/p_*`.
- `motion.js` (`Motion`): plays recorded human movement for everyone. Takes are `idle`, `hip`, `talk`, `argue`, `box`, plus one average stride used by `walk.js`. Made by `art/motion.py` from the CMU motion-capture database (mocap.cs.cmu.edu, free for any use; a copy is at github.com/una-dinosauria/cmu-mocap), which writes `motion.bin` and `motion.json`. Poses named in `MOVES` (`people.js`) play recordings; the others are fixed signs such as the guard or the chop.
- `art/arena_light.py`: renders the hall (`arena.jpg`) and its light (`env.bin`). Runs on its own with `pip install bpy`. `HOUSE` is how bright the house lights are.
- `sound.js` (`Snd`): voices, crowd, echo, and where each sound comes from. `show` in `main.js` is the director: little scripts (`*opening`, `*between`, `*ending`) that say who walks, talks and gestures, in order.
- `lines.json`: every spoken line. After editing it run `python art/voices.py <folder with the Kokoro model> [folder with recordings]`, which rewrites `voices.bin` and `voices.json`. A recording named like `c.start.0.wav` replaces the made-up voice for that line. Only use recordings of people who agreed to it; never copy a real person's voice.
- `campaign.js`: the ten opponents and their stats (`LADDER`), saved progress.
- `page.html`: the page and its styles; the built script goes where `/*GAME*/` is.
- `cast/`, `*.bin`, `*.json`, `*.jpg`: generated art. `art/` has the Python and Blender scripts that made it, for reference. They use absolute paths and the MakeHuman repo, so they need adapting before they run again. Not needed for normal changes.
- The game was called Ten Count until 2027-01-01. The folder, cover file and save names keep the old name on purpose.
- Settings are saved as `tencount-settings`, progress as `tencount-campaign`, in the player's browser. Do not rename these.

- `train.js`: training mode (pads, defence, light sparring). Combinations are in `COMBOS`, tuning in `TT`. `G.drill` is true while training, and `foeInfo()` then hands out a softened opponent. Saved as `boxout-training`. Coach's calls are `c.p0` to `c.p8` and `c.t_*` in `lines.json`.

Facts worth keeping:
- Body proportions: `build` in `fighter.js` narrows the sculpted bodies when they load (`BUILD.joint` is shoulder joint width as a share of height). Joint positions in the data are .833 m lower than the skin: add it before comparing them. The left hand belongs to the head's mesh.
- In the defence drill the coach must call just as the punch leaves (`TT.lead`). Any earlier and the punch follows the player.
- After touching training run `node test/training.mjs` (must say "good session") and `node test/training-vr.mjs` (must say "pads work in VR").
- `node test/dodge.mjs` is a matter of chance: if it says "UNFAIR" once, run it three more times before believing it.
- Distance (`G.dist`) is face to face, about 0.8 m. He leans 21 cm ahead of his hips (`LEAN`).
- Dodging: duck or sway left from hooks, sway right from uppercuts, never duck an uppercut.
- After touching punch detection run `node test/hooks.mjs`: nearly all swings should land, and every "aimed short" row must stay at 0/40.
- After touching his punches or distance run `node test/duck.mjs`.
- Defence: `watch` in `main.js` reads the player's fist, `evade` in `fighter.js` moves him. `dodge` and `roam` in `LADDER` set how good each man is, setting `S.dodge` scales it. Dodging uses up `foe.legs`, body shots too. After touching it run `node test/dodge.mjs` (must say "fair").
- `T.calm` makes him stand still. Only tests use it.
- He can stand up to 26 degrees to the side: judge punches through `squareOn`, never on raw x and z.
- `geom()` hands out the fighter's live buffers, which are rewritten for each opponent. Clone them for anything else.
- After touching how he moves run `node test/punches.mjs` (must say "all possible") and `node test/smooth.mjs` (must say "smooth", 0 snaps). They measure elbow, wrist and speed on every frame.
- He picks his own range for each punch from `bend` in `PUNCH`, the elbow angle at contact. Do not move the fist without moving him, or the arm gets crammed.
- His wrist may only tilt `WRIST` (5) degrees: the cuff is long, and more pushes the forearm through it.
- Swollen eyes: `H`, `eyes`, `hurtMe`, `seeHurt` in `main.js`. Drawn per eye, strength follows `G.me`, setting `S.hurt`.
- Gloves: one shared grey model (`glove.bin`, `cast/glove_*.webp`), dyed per boxer by `DYE` in `main.js`. Rebuild with `art/glove2.py`, which does run on its own. Judge them from the player's eyes, not only close up.
- The game is played around the middle of the ring (0,0). `stage` is how far from it you are: in your corner it is about 3.2 m, and `ride` brings it back to 0. In VR the world moves, on a flat screen the camera. `stage` must be 0 while boxing.
- The ring is turned 45 degrees, so both corners are on the line between you and him.
- After touching the opening, the walk or the people run `node test/walk.mjs` (must say "good walk").
- After touching `motion.js`, `people.js` or the gestures run `node test/people.mjs` (must say "fluid").
- Your own arms are a guess from head and glove (`aimArm` in `main.js`). Only for show, punches ignore them.
