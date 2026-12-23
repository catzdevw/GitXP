export const heroes = [
  {
    ink: "#6d36b1",
    tone: "#ebdeff",
    spot: "#d8c0f7",
    wash: "#f8f3ff",
    bio: "I weave interfaces out of light. I gain XP when you build components, style pages, or draw original SVGs.",
    example:
      "Build a responsive navigation menu and merge it into the default branch. The component and its CSS both train your Mage.",
  },
  {
    ink: "#1656aa",
    tone: "#daecff",
    spot: "#badbfa",
    wash: "#f1f8ff",
    bio: "I guard the gates between services. I gain XP when you build APIs, write handlers, or improve server logic.",
    example:
      "Add a route that returns a player’s inventory. The handler and service can train your Knight together.",
  },
  {
    ink: "#197046",
    tone: "#d9f6d9",
    spot: "#afdcb7",
    wash: "#f1fbf3",
    bio: "I carve order into stone. I gain XP when you design schemas, write queries, or migrate data.",
    example:
      "Ship a migration that adds an index to a table. A guide explaining that index trains your Bard instead.",
  },
  {
    ink: "#a14305",
    tone: "#ffe4c4",
    spot: "#f9c399",
    wash: "#fff6ee",
    bio: "I chart a path from commit to release. I gain XP when you improve CI, manage infrastructure, or automate deployments.",
    example:
      "Update the build workflow to run tests on every pull request. The workflow trains your Ranger. The tests train your Alchemist.",
  },
  {
    ink: "#905600",
    tone: "#fff0b4",
    spot: "#f1d382",
    wash: "#fffae8",
    bio: "I brew remedies for hidden bugs. I gain XP when you write tests, check edge cases, or verify a complete user flow.",
    example:
      "Ship a test that catches a broken sign-in redirect. Even though it covers authentication, the test trains your Alchemist.",
  },
  {
    ink: "#af2440",
    tone: "#ffdee4",
    spot: "#f6bdca",
    wash: "#fff4f5",
    bio: "I stand watch over every gate. I gain XP when you improve authentication, permissions, or access policies.",
    example:
      "Add an ownership check to protect a private profile. The access check can train your Sentinel.",
  },
  {
    ink: "#066b70",
    tone: "#cef4ed",
    spot: "#a4dcd6",
    wash: "#effbf9",
    bio: "I turn hard-won lessons into stories. I gain XP when you write setup guides, tutorials, or API documentation.",
    example:
      "Ship a quickstart that teaches someone to use a new endpoint. The guide trains your Bard, even when it explains backend code.",
  },
] as const;
export const projects = [
  ["pixel-studio", "Public", 0, 6, "a new button component"],
  ["quest-api", "Private", 1, 5, "a new API route"],
  ["build-tools", "Public", 3, 4, "a deployment workflow"],
  ["field-notes", "Private", 6, 3, "a setup guide"],
] as const;
export const items = [
  [
    "Chest",
    "Treasure chest",
    "Reward container",
    "A chest sealed with an XP crystal. It marks a group of rewards in the interface.",
  ],
  [
    "Key",
    "Chest key",
    "Access symbol",
    "A key marks an unlock condition. Each form shows the skill level it needs.",
  ],
  [
    "Pack",
    "Gear pack",
    "Wardrobe symbol",
    "The pack marks the wardrobe where you can change a character’s equipped form.",
  ],
  [
    "Scroll",
    "Quest scroll",
    "Guide symbol",
    "The scroll points to instructions and contribution examples in the character guide.",
  ],
  [
    "Gift",
    "Reward box",
    "Reward symbol",
    "A wrapped box marks a reward reveal. Badges appear automatically after verification.",
  ],
  [
    "Potion",
    "Elixir",
    "Decorative item",
    "A flask from the Testing Alchemist’s workbench. It has no effect on levels or daily rewards.",
  ],
] as const;
export const guides = [
  [6, "Let’s connect your GitHub work to your characters.", "#ffebba", "#f6d18c", "#ed7819"],
  [1, "Only the projects you select can earn XP.", "#dcefff", "#bddcf5", "#4d92e6"],
  [0, "One pull request can train several characters at once.", "#ebe3ff", "#d5c8f5", "#9864df"],
  [4, "We check each contribution before awarding XP.", "#ffe8cb", "#fecfa2", "#df7005"],
  [5, "Your progress stays private until you choose to share it.", "#ffe5e0", "#efc2bb", "#d44740"],
] as const;
export const criteria = [
  ["First Blood", "Land your first eligible change."],
  ["Code Warrior", "Ship changes on 100 distinct days. Several changes on one day count once."],
  ["Bug Slayer", "Ship a fix for an existing bug confirmed by another reporter or a maintainer."],
  [
    "Open Source Hero",
    "Land an independently reviewed pull request in an openly licensed public project you don’t control. Personal forks and mirrors don’t count.",
  ],
  [
    "Night Owl",
    "A verified action you took falls between 10 PM and 5 AM in your scoring time zone.",
  ],
  [
    "Consistency Master",
    "Earn XP on 30 days in any 42-day window. These days can be nonconsecutive.",
  ],
  [
    "Quality Guardian",
    "Ship test improvements on 50 different days. Reviewing tests alone doesn’t count.",
  ],
  ["Architect", "Reach level 50 with a single character. Your overall player level is separate."],
  ["Frontend Mage Crest", "Reach level 10 with your Frontend Mage."],
  ["Backend Knight Crest", "Reach level 10 with your Backend Knight."],
  ["Database Golem Crest", "Reach level 10 with your Database Golem."],
  ["DevOps Ranger Crest", "Reach level 10 with your DevOps Ranger."],
  ["Testing Alchemist Crest", "Reach level 10 with your Testing Alchemist."],
  ["Security Sentinel Crest", "Reach level 10 with your Security Sentinel."],
  ["Documentation Bard Crest", "Reach level 10 with your Documentation Bard."],
] as const;
