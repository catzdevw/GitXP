# GitXP character motion

The renderer animates the existing 28 SVGs. Each class has four actions per form and three transitions to the next form. A transition previews an appearance without granting XP, unlocking cosmetics or changing equipment.

## Preview and test

Run these commands from the repository root with Node.js. The renderer, tests and studio use only built-in modules.

```sh
node assets/motion/test.mjs
node assets/motion/build.mjs GitXP-Studio.html
```

Choose a new output filename on subsequent builds. Open the generated HTML in a browser. All graphics and code are embedded, so no network or server is needed. Select a class and starting form, choose an action and scrub the timeline. Disable Loop to hold the final pose. The studio starts paused if the operating system requests reduced motion. The template is a build input.

| Action | Seconds | Behavior |
| --- | ---: | --- |
| idle | 4 | Looped breathing, cloak sway, equipment motion and blinks on exposed faces |
| magic | 2 | Class spell with additional details in higher forms |
| xp | 2 | Five amber shards follow staggered arcs into the character |
| level | 2.5 | Anticipation, jump, crown, confetti and landing |
| evolve | 3 | Rising orbit, vertical reveal of the next form and landing |

Five shards are an illustration. They do not represent an XP amount. Mythic has no next-tier animation.

| Class | Signature |
| --- | --- |
| Frontend Mage | Astral weave draws three intersecting star orbits. |
| Backend Knight | Arc blade sweeps a cyan crescent over the visor. |
| Database Golem | Jade uprising raises crystal pillars beside the gauntlets. |
| DevOps Ranger | Wind volley launches three staggered arrows. |
| Testing Alchemist | Catalyst bloom sends bubbles above the flasks. |
| Security Sentinel | Crimson ward projects expanding shield outlines. |
| Documentation Bard | Verse of light sends notes over the open book. |

## Render a pose

The renderer returns SVG markup on a transparent 352 × 352 stage. Pass a distinct alphanumeric prefix per simultaneous instance to isolate gradient and clip references. Tier indices run from 0 to 3. Time is clamped to the clip duration. For continuous idle playback use elapsed seconds modulo 4. For evolution, switch to the next tier once the clip finishes.

```js
import {roster} from './assets/motion/build.mjs';
import {frame} from './assets/motion/motion.mjs';
const pose = frame(roster, 'frontend-mage', 1, 'magic', 0.9, 'hero');
```

The Node loader reads trusted repository SVGs. For a browser build, bundle the prepared roster as the studio builder does. Keep the original static image available for reduced motion and pause playback off screen.

## Optional animated WebP export

The separate exporter uses Sharp with animated raw input support (tested with 0.35.6). With that package available to Node, run `node assets/motion/export.mjs GitXP-Clips` to create a new directory. The output is 133 transparent clips and a JSON index. Idle loops continuously. Other clips play once at 20 fps with a 550 ms final hold. Folder names identify the starting tier.

## Maintaining the rigs

Each entry in [rig.json](../assets/motion/rig.json) lists contiguous SVG source bands, starting at the defs line and ending before the closing svg tag. Each pair contains the part name and line count. A part can have multiple bands so that equipment upgrades retain their original drawing order. The loader checks SHA-256 after normalizing line endings. If the art changes, review the bands, eye markers and weapon anchors before refreshing the hash. Confirm that no band splits an SVG group and inspect the transitions again. No dependency on the pending badge or interface branches is needed.
