# GitXP character assets

[View the full roster](../assets/characters/roster-preview.svg) · [Browse the manifest](../assets/characters/manifest.json) · [Progression rules](character-progression.md)

![Seven classes, from Initiate at the top to Mythic at the bottom](../assets/characters/roster-preview.svg)

## Select an appearance

Use the pair of class `id` and equipped `tier` to select a record from the manifest's `characters` array. Each record has a display `name`, numeric unlock `level`, and a `path` relative to the manifest. For example, the pair `frontend-mage` and `ascendant` resolves to `assets/characters/frontend-mage/ascendant.svg`. Each file contains the complete appearance. No overlay or base layer is needed.

Use the character's skill level to determine available tiers. Keep the user's equipped appearance when another unlocks. The level in the manifest describes the artwork's intended unlock milestone. Cosmetics have no effect on scoring.

| Tier | Skill level | File | Visual cues |
| --- | ---: | --- | --- |
| Initiate | 1 | initiate.svg | Class palette, silhouette and signature tool |
| Adept | 10 | adept.svg | Gilded equipment, crest and belt details |
| Ascendant | 25 | ascendant.svg | Enchanted tools, reinforced armor and sparks |
| Mythic | 50 | mythic.svg | Halo and class-specific silhouette |

## Class references

| Directory under assets/characters | Identity | Mythic detail |
| --- | --- | --- |
| frontend-mage | Folded violet hat, star magic and crystal staff | Star wings and orbiting spell |
| backend-knight | Blue plate, luminous visor and checkmark shield | Silver pinions and crowned helm |
| database-golem | Jade stone, stacked chest plates and crystal core | Emerald spires and crystal crown |
| devops-ranger | Orange hood, recurved bow and scarf | Fox ears, fiery tails and light arrow |
| testing-alchemist | Brass goggles, apron and green elixirs | Alchemical fire and glass orbs |
| security-sentinel | Crimson mask, lock shield and ward sword | Bladed wings and crowned shield |
| documentation-bard | Teal plumes, book and quill | Flying pages and feather headdress |

## Display and maintenance

- Use a square image box. All 28 transparent files share a 256 × 256 viewBox, centered stance and ground shadow. Keep the full canvas when switching tiers.
- At 64 px, rely on color and silhouette. Use 128 px or larger to compare equipment. A light backing improves the contrast of dark outlines.
- For a meaningful image, supply an accessible name such as “Database Golem, Mythic”. Use empty alt text when an adjacent label already communicates the same information.
- Prefer image elements for repeated instances. Each standalone SVG has class and tier prefixes for its internal IDs. If inlining the same asset more than once, namespace the IDs and their references per instance.
- The preview embeds the paths for offline review. Use individual assets in the product. When editing artwork, update the matching group in the preview and check the manifest, title, description, gradient references and transparent margins.
- The original [roster](../assets/characters.svg) and [upgrade study](../assets/character-upgrades.svg) remain design references.
