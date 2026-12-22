# GitXP — Character Progression & Cosmetic Unlocks

> **Status:** Proposed V1 progression design. The thresholds and visual tiers are balancing defaults for implementation and playtesting, not shipped behavior.

## Core design

GitXP has one overall player level and seven independently progressing character classes. Each character represents a development skill:

| Character | Skill progression |
| --- | --- |
| Frontend Mage | Frontend |
| Backend Knight | Backend |
| Database Golem | Database |
| DevOps Ranger | DevOps |
| Testing Alchemist | Testing |
| Security Sentinel | Security |
| Documentation Bard | Documentation |

A character's level is derived from its mapped skill XP. The user's global level is calculated separately from total eligible XP. This lets a user's frontend character progress faster than their DevOps character when their real GitHub work is concentrated in frontend development.

## Appearance tiers

| Character level | Rank | Visual treatment | Unlock |
| ---: | --- | --- | --- |
| 1–9 | Initiate | Original character design | Available by default |
| 10–24 | Adept | Class crest, shoulder details, upgraded class accents | Adept appearance |
| 25–49 | Ascendant | Radiant trim, upgraded relic, aura details | Ascendant appearance |
| 50–74 | Mythic | Full mythic adornment, halo / signature visual effect | Mythic appearance |
| 75–99 | Legendary | Legendary colorway and one additional class-specific cosmetic | Legendary cosmetic |
| 100+ | Transcendent | Signature skin with a distinctive silhouette detail | Transcendent skin |

The SVG preview in `assets/character-upgrades.svg` shows the base character with the Adept, Ascendant, and Mythic visual overlays. The initial roster remains in `assets/characters.svg`.

## Cosmetic inventory

- A level milestone unlocks the corresponding appearance permanently.
- Users can equip any appearance they have already unlocked; leveling up does not force a skin change.
- Character-specific cosmetics should reinforce the class identity: a rune focus for the Mage, a plated crest for the Knight, crystal growth for the Golem, a trail mantle for the Ranger, a vial effect for the Alchemist, a ward crest for the Sentinel, and a quill / scroll flourish for the Bard.
- Cosmetics are visual only. They do not multiply XP, change skill scores, grant abilities, or affect leaderboard positions.
- Public profiles show the equipped character appearance only when the user has enabled public profile visibility.

## XP and progression rules

1. **Skill XP comes from eligible activity.** The GitHub activity rules engine attributes the XP from an event to one or more relevant skills.
2. **Avoid duplicate rewards.** Award records must be idempotent using the stable source event identifier. Re-syncing an event must not grant XP again.
3. **Avoid double counting.** If one event contributes to multiple skills, split or allocate its XP according to a transparent rule; do not silently multiply the event's total XP.
4. **Award meaningful work, not noise.** Activity volume alone must not determine rewards. Eligibility and scoring should consider event type and available quality signals without pretending GitHub metadata proves code quality.
5. **Recompute unlocks safely.** When a ledger entry changes a skill's XP, recalculate its level and create each newly reached cosmetic unlock once.
6. **Keep an audit trail.** The user should be able to inspect the activity that contributed to a skill's progress and the reason a cosmetic unlocked.
7. **Make thresholds configurable.** Keep the XP curve, level thresholds, and unlock definitions in configuration / seed data, not hard-coded across UI components.

## Suggested domain records

- `skill_progress`: user, skill key, accumulated skill XP, current skill level.
- `cosmetic_catalog`: cosmetic key, class key, appearance tier, unlock level, asset reference.
- `user_cosmetic_unlocks`: user, cosmetic key, unlocked-at timestamp, source skill / level.
- `user_equipped_cosmetics`: user, character key, equipped cosmetic key.
- `xp_ledger`: source event ID, event type, XP awarded, skill allocation, rule version, timestamp.

See the [XP economy pilot](xp-economy.md) for daily reward slots, source references and revision handling. Unique constraints should prevent duplicate source-event awards and duplicate cosmetic unlock records for the same user and cosmetic.

## User experience

- On the dashboard, each skill character displays its current level, progress to the next level, and equipped appearance.
- The character detail view previews locked appearances with their exact unlock level.
- On a level-up, show the XP source, new character level, and newly unlocked cosmetic.
- Users can open the wardrobe to preview and equip unlocked appearances.
- A user's selected appearance should remain equipped until they change it.

## Implementation sequence

1. Finalize the XP attribution and skill-level curve.
2. Add character / cosmetic catalog seed data.
3. Implement idempotent skill XP aggregation and level calculation.
4. Implement one-time cosmetic unlocks and equipment selection.
5. Add character previews, locked-state treatment, and wardrobe UI.
6. Add tests for duplicate syncs, threshold crossings, multiple skill attribution, and public-profile visibility.

## Pilot balancing

The [pilot curve](xp-economy.md) proposes the same formula for global and skill levels, with illustrated unlocks at 10, 25 and 50. Levels 75 and 100 are future design targets. Review broader activity histories before finalizing the curve.
