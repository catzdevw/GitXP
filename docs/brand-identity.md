# GitXP brand identity

![GitXP Pixel Flame with wordmark, color palette, type and icon examples](../assets/brand/previews/identity.png)

**Pixel Flame** is GitXP’s official mark. Two rising sparks suggest progress. The gold face gives the flame a friendly expression even when the symbol appears on its own. It represents GitXP as a whole. The seven RPG characters keep their own palettes and roles.

Write **GitXP** with a lowercase i and t. Use “Level up as you code.” as an optional campaign line. Keep it separate from the logo.

## Choose a file

All paths in this table start in [assets/brand](../assets/brand/). The suffix describes the background where the transparent artwork will appear.

| Use | File | Recommended minimum width |
| --- | --- | ---: |
| Dark header or presentation | [logos/horizontal-on-dark.svg](../assets/brand/logos/horizontal-on-dark.svg) | 144 px |
| White page or document | [logos/horizontal-on-light.svg](../assets/brand/logos/horizontal-on-light.svg) | 144 px |
| Square placement | [logos/stacked-on-dark.svg](../assets/brand/logos/stacked-on-dark.svg) or [on-light](../assets/brand/logos/stacked-on-light.svg) | 96 px |
| Name alone | [logos/wordmark-on-dark.svg](../assets/brand/logos/wordmark-on-dark.svg) or [on-light](../assets/brand/logos/wordmark-on-light.svg) | 96 px |
| Familiar context | [logos/symbol.svg](../assets/brand/logos/symbol.svg) | 24 px |
| Profile photo or circle crop | [icons/avatar-512.png](../assets/brand/icons/avatar-512.png) | 32 px |
| Browser tab | [icons/favicon.svg](../assets/brand/icons/favicon.svg) or [icons/favicon.ico](../assets/brand/icons/favicon.ico) | 16 px |

For single-ink reproduction, use the `mono-ink` or `mono-white` version of any logo layout. The eyes are transparent cutouts in these files. Use a solid, contrasting background. The color symbol works on either theme.

The [icons directory](../assets/brand/icons/) contains square, opaque PNGs at 192, 512 and 1024 px, a 180 px Apple touch icon, a 512 px maskable icon with extra inset and 16, 32 and 48 px favicons. The ICO includes all three favicon sizes. Let the operating system apply its own app icon corners.

## Placement

- Leave clear space on every side equal to half the capital G height. For the standalone flame use one quarter of its width. The logo SVGs are tightly cropped, so add that space in the layout.
- Preserve the aspect ratio, two embers and block edges. Scale the entire lockup together. For especially crisp rendering, use widths that are even multiples of the SVG viewBox width.
- Place the logo over a quiet solid area. Keep effects, illustrations and text outside the clear space. Avoid stretching, new shadows, outlines, rotations and palette swaps.
- Use the supplied outlined wordmark. Its lettering is drawn directly in SVG and has no font dependency.
- When the logo names the product, use alt text “GitXP”. If the same name appears alongside it, use empty alt text. For a home link without visible text, give the link the accessible name “GitXP home”.

## Color

[Design tokens](../assets/brand/tokens.json) list all colors, theme roles and font stacks.

| Color | Hex | Role |
| --- | --- | --- |
| Midnight | `#101126` | Dark canvas, flame eyes and primary light-theme text |
| Dusk | `#20213E` | Raised dark surfaces |
| Paper | `#FFFFFF` | White surfaces and primary dark-theme text |
| Mist | `#F5F5FC` | Light canvas |
| Flame | `#FF701F` | Main orange and dark-theme accent |
| Core | `#FFCC46` | Inner flame and small reward highlights |
| Ember | `#B63D08` | XP lettering and accent text on light backgrounds |
| Portal | `#5944BD` | Secondary fantasy accent, links on white |

Flame on Midnight has a contrast ratio of 6.72:1. Use Midnight text on Flame buttons. On white, use Ember for accent text (5.74:1). White text on Ember has the same ratio. Keep Core for accents against dark surfaces. Pair progress colors with text or a symbol.

## Typography

| Use | Typeface | Starting size / line height |
| --- | --- | --- |
| Feature titles | Space Grotesk Bold, 700 | 40 / 48 px |
| Section titles | Space Grotesk Bold, 700 | 24 / 32 px |
| Body copy | Inter Regular, 400 | 16 / 24 px |
| Actions | Inter SemiBold, 600 | 16 / 20 px |
| XP, levels and commit IDs | System monospace, 500 | 14 / 20 px |

Use system sans-serif fallbacks when Space Grotesk or Inter is unavailable. Font files are not bundled. The [PNG reference](../assets/brand/previews/identity.png) preserves the intended typography on devices without those fonts.

## Voice and illustration

Encourage progress with specific feedback. Lead with what changed and explain why. Keep technical terms familiar to developers. Use sentence case for interface copy and short labels for stats.

| Moment | Example copy |
| --- | --- |
| Progress | You earned 20 XP for reviewing a pull request. |
| Unlock | Your Frontend Mage reached level 10. Adept is ready to equip. |
| Sync delay | GitHub sync is taking longer than usual. Your last update is still available. |

The XP amount is illustrative. Scoring and gameplay are defined separately. Keep the rounded outlines of the [RPG roster](character-asset-guide.md) intact. Use small pixel steps, sparks and midnight landscapes around the characters when a composition needs a stronger connection to the brand.
