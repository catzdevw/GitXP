# GitXP game interface assets

![GitXP interface artwork across seven categories](../assets/game-ui/asset-sheet.svg)

[Asset manifest](../assets/game-ui/manifest.json) · [Offline preview](game-ui-preview.html)

Open the preview locally with the repository folders intact. Switch backgrounds, inspect the portraits and reward overlays, and move the slider to test all three fills. No installation or connection is required.

## Collection

| Folder | Artwork | Use |
| --- | --- | --- |
| crystals | Shard, cluster, cache, winged | Four visual scales for XP |
| frames | Initiate, Adept, Ascendant, Mythic | Character milestones at skill levels 1, 10, 25 and 50 |
| streaks | Ember, active, blazing, radiant | Four intensities of the Pixel Flame theme |
| progress | Track, XP, skill, streak | One shared track and three interchangeable fills |
| skills | Seven discipline icons | Match each classId to the character manifest |
| inventory | Chest, key, pack, elixir, scroll, gift | Inventory illustrations |
| effects | Burst, orbit, confetti, ascent | Static decorative overlays for rewards |

This collection makes no changes to scoring, thresholds, item ownership or character equipment. The frame levels follow the [character progression design](character-progression.md). Crystal quantities, flame intensities and bar percentages are illustrative.

## Placement

Resolve each path relative to the manifest. The 29 square files share a transparent 256 × 256 canvas. Use image elements for repeated instances to isolate SVG gradient IDs.

- **Frames** have an unobstructed circle of radius 68 centered at (128, 128). Center a full-body GitXP character at 50% of the frame width. For portrait photos, mask the photo to a circle and place it behind the rim.
- **Effects** leave at least a 48-unit radius clear. Center reward artwork at about 40% of the effect width. Use them as stills or independent layers.
- **Progress** uses a 320 × 32 track. The 300 × 16 channel starts at (10, 8). Fit the fill to the full channel, round the channel ends and clip the visible width to the current fraction. Keep the stripe spacing constant. Use a separate accessible progress element or equivalent value label. The [preview](game-ui-preview.html) includes a complete example.
- **Accessibility** — Give meaningful icons their visible name and expose the current level or streak separately. Hide purely decorative layers from assistive technology. Pair color changes with text or distinct symbols.
