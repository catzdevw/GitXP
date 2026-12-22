# GitXP achievement badges

![Eight milestone medals and seven class crests](../assets/badges/roster-preview.svg)

[Browse the manifest](../assets/badges/manifest.json) or [open the vector sheet](../assets/badges/roster-preview.svg).

## Milestones

These are proposed themes for the artwork. Eligibility, time windows, numerical thresholds and XP remain open for gameplay design.

| Badge | Motif | Activity |
| --- | --- | --- |
| First Blood | Pixel Flame | First eligible commit |
| Code Warrior | Crossed steel swords | Sustained coding contributions |
| Bug Slayer | Scarlet beetle and gold sword | Bug fix |
| Open Source Hero | Git fork on a globe | Contribution to another project |
| Night Owl | Owl under a crescent moon | Late-night work |
| Consistency Master | Flaming calendar | Coding streak |
| Quality Guardian | Checked elixir | Testing contributions |
| Architect | Three-towered citadel | Skill milestone |

## Class crests

The seven crests use the colors and signature equipment of the existing RPG characters. In the badge manifest, each class record has a `classId` matching the corresponding character manifest's `id`. The crests are independent of equipped character appearance. Gold borders, ribbons and ember gems unify the collection. Shape and color are decorative and carry no rarity or XP value.

## Using the artwork

- Look up the stable badge `id` in the `badges` array. Resolve `path` relative to the manifest. Files in `milestones/` and `classes/` are self-contained.
- Keep the full 256 × 256 transparent canvas. Use 48 px for compact lists, 96 px or more for collections and larger sizes for detail views. Keep the visible badge name alongside small icons.
- Use the name as alt text for a standalone badge. Use empty alt text when adjacent text already identifies it. Express earned or locked status in text.
- Use an image element for repeated badges. Namespace gradient IDs and references per instance if inserting the same SVG inline multiple times.
- The preview uses Space Grotesk and a monospace fallback stack. Individual badges contain no type or external dependencies.
