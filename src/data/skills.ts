import type { TargetTool } from "../types.ts";
import frostKatanaImg from "../assets/images/roblox_frost_katana_1797846984753.jpg";
import shopGridImg from "../assets/images/roblox_shop_grid_1797847000005.jpg";
import cyberMechImg from "../assets/images/roblox_cyber_mech_1797846982942.jpg";
import neonObbyImg from "../assets/images/roblox_neon_obby_1797846984793.jpg";
import petHatchImg from "../assets/images/roblox_pet_hatch_1797846984733.jpg";
import thunderBossImg from "../assets/images/roblox_thunder_boss_1797846986935.jpg";

export type SkillCategory =
  | "All"
  | "Game UI"
  | "VFX"
  | "Luau"
  | "Blender 3D"
  | "Store Art"
  | "Launch & MCP";

export const SKILL_CATEGORIES: SkillCategory[] = [
  "All",
  "Game UI",
  "VFX",
  "Luau",
  "Blender 3D",
  "Store Art",
  "Launch & MCP",
];

export interface ShowcaseTile {
  id: string;
  title: string;
  category: Exclude<SkillCategory, "All">;
  image: string;
  alt: string;
  column: 1 | 2;
  target: TargetTool;
  prompt: string;
  accentFrom: string;
}

export interface SnowPilotSkill {
  id: string;
  index: string;
  title: string;
  category: Exclude<SkillCategory, "All">;
  target: TargetTool;
  summary: string;
  prompt: string;
}

export const SHOWCASE_TILES: ShowcaseTile[] = [
  {
    id: "tile-frost-katana",
    title: "Frost Katana Slash",
    category: "VFX",
    image: frostKatanaImg,
    alt: "Blocky Roblox avatar unleashing a glowing cyan ice katana slash on a snowy night dojo rooftop",
    column: 1,
    target: "roblox",
    accentFrom: "from-sky-900/60 to-slate-950/90",
    prompt:
      "Write a Roblox Luau VFX combat module that spawns a sweeping cyan-and-white ice katana crescent slash with frost shard particles, TweenService arc rotation, PointLight flash, and Debris cleanup.",
  },
  {
    id: "tile-shop-grid",
    title: "Legendary Armory UI",
    category: "Game UI",
    image: shopGridImg,
    alt: "Dark-navy Roblox weapon shop UI grid with Frost Blade, Energy Shield, Health Potion, Winged Boots, Crystal Chest, and Dragon Crown cards",
    column: 1,
    target: "roblox",
    accentFrom: "from-blue-900/60 to-slate-950/90",
    prompt:
      "Create a complete Roblox ScreenGui weapon shop menu in Luau using UICorner, UIStroke, UIGridLayout, and rarity-glow cards for Frost Blade, Energy Shield, Health Potion, Winged Boots, Crystal Chest, and Dragon Crown with MarketplaceService purchase hooks.",
  },
  {
    id: "tile-neon-obby",
    title: "Floating Sky Obby",
    category: "Luau",
    image: neonObbyImg,
    alt: "Stylized Roblox floating sky-island obby parkour course with glowing jump pads and crystal checkpoints at twilight",
    column: 1,
    target: "both",
    accentFrom: "from-indigo-900/60 to-slate-950/90",
    prompt:
      "Design a floating sky-island Roblox obby stage: provide a Blender Python (bpy) script for low-poly floating island rock platforms and checkpoints, plus a Roblox Luau checkpoint and neon bounce-pad system.",
  },
  {
    id: "tile-cyber-mech",
    title: "Low-Poly Arctic Mech",
    category: "Blender 3D",
    image: cyberMechImg,
    alt: "Low-poly stylized arctic-blue, white, and cyan mech suit 3D game asset render for Blender and Roblox export",
    column: 2,
    target: "blender",
    accentFrom: "from-cyan-900/60 to-slate-950/90",
    prompt:
      "Write a Blender Python (bpy) script to block out a stylized low-poly arctic mech suit with modular armor plates, clean origin pivots for rigging, applied scale, and Roblox-ready FBX export settings.",
  },
  {
    id: "tile-pet-hatch",
    title: "Crystal Egg Hatching",
    category: "Game UI",
    image: petHatchImg,
    alt: "Roblox simulator courtyard with glowing ice-blue, golden star, and cosmic violet crystal pet eggs on neon pedestals",
    column: 2,
    target: "roblox",
    accentFrom: "from-blue-900/60 to-indigo-950/90",
    prompt:
      "Build a Roblox Luau pet egg hatching system with weighted rarity tables, ProximityPrompt egg pedestals, glowing particle reveal animation, and a clean hatch result popup ScreenGui.",
  },
  {
    id: "tile-thunder-boss",
    title: "Frost Hammer Shockwave",
    category: "VFX",
    image: thunderBossImg,
    alt: "Roblox dungeon boss slamming a frost warhammer to unleash an electric-blue shockwave ring and lightning arcs",
    column: 2,
    target: "roblox",
    accentFrom: "from-blue-900/70 to-slate-950/90",
    prompt:
      "Write a Roblox Luau boss slam ability that emits an expanding electric-blue shockwave dome, procedural Beam lightning arcs, radial rock debris impulses, knockback physics, and camera shake on impact.",
  },
];

export const SNOWPILOT_SKILLS: SnowPilotSkill[] = [
  {
    id: "ui-shop",
    index: "01",
    title: "Simulator Shop ScreenGui",
    category: "Game UI",
    target: "roblox",
    summary: "Responsive 4-card shop modal with UICorner, UIStroke, close tween, and ForgeGUI ImageLabel slots.",
    prompt:
      "Create a responsive Roblox ScreenGui shop modal in Luau with Starter Pack, Mystic Chest, XP Potion, and Speed Boost cards, hover scale tweens, currency header, close button, and clean ImageLabel slots.",
  },
  {
    id: "ui-hud",
    index: "02",
    title: "Minimal HUD & Bars",
    category: "Game UI",
    target: "roblox",
    summary: "Health, stamina, XP, and currency HUD anchored safely for desktop, tablet, and phone.",
    prompt:
      "Build a clean Roblox HUD LocalScript with animated health, stamina, XP progress bars, and formatted coin/gem counters that scale cleanly across desktop and mobile screens using UIScale and AnchorPoint.",
  },
  {
    id: "ui-inventory",
    index: "03",
    title: "Grid Inventory & Hotbar",
    category: "Game UI",
    target: "roblox",
    summary: "Searchable grid inventory with item rarity borders, equip state, and 1–9 keybind hotbar.",
    prompt:
      "Write a Roblox Luau inventory and hotbar system using UIGridLayout, rarity color frames, tooltip inspection, click-to-equip, and number key shortcuts (1–9).",
  },
  {
    id: "ui-codes",
    index: "04",
    title: "Promo Codes Redemption UI",
    category: "Game UI",
    target: "roblox",
    summary: "Server-validated code box with debounce, already-redeemed tracking, and reward toast feedback.",
    prompt:
      "Create a secure Roblox promo code redemption UI and server Script using RemoteFunction, DataStore persistence for redeemed codes, case-insensitive input normalization, and clean success/error status text.",
  },
  {
    id: "vfx-aura",
    index: "05",
    title: "Orbiting Rune Aura",
    category: "VFX",
    target: "roblox",
    summary: "Circular arcane rune ring with swirling particles attached cleanly around a character.",
    prompt:
      "Write a Roblox Luau VFX module that attaches an orbiting rune aura and glowing ice-blue particles around any player character, supports toggling on/off, and cleans up safely on respawn.",
  },
  {
    id: "vfx-time",
    index: "06",
    title: "Time-Stop Ability Ring",
    category: "VFX",
    target: "roblox",
    summary: "Expanding geometric clock-face shockwave with FOV punch, slow field, and hitstop.",
    prompt:
      "Build a Roblox Luau time-stop combat skill that triggers an expanding clock-face ring, smooth camera FOV punch, temporary lighting tint, and enemy walk-speed slow inside a configurable radius.",
  },
  {
    id: "vfx-lotus",
    index: "07",
    title: "Blooming Energy Lotus",
    category: "VFX",
    target: "roblox",
    summary: "Multi-layer neon petal bloom at cursor ground position with upward light wisps.",
    prompt:
      "Write a Roblox Luau spell script that spawns a blooming cobalt-blue energy lotus made of layered WedgeParts with TweenService rotation, bloom, light pulse, and fade-out cleanup.",
  },
  {
    id: "vfx-slash",
    index: "08",
    title: "Anime Sword Slash Arc",
    category: "VFX",
    target: "roblox",
    summary: "Fast crescent trail slash synchronized with combo step index and hit spark burst.",
    prompt:
      "Create a Roblox Luau sword slash VFX helper that spawns tilted crescent slash meshes matching combo step angles (1, 2, 3), with crisp additive-feeling glow fade and spark bursts on hit.",
  },
  {
    id: "luau-datastore",
    index: "09",
    title: "Safe DataStore Profiles",
    category: "Luau",
    target: "roblox",
    summary: "Session-safe loading, auto-save loop, BindToClose flush, and default schema migration.",
    prompt:
      "Write a production-ready Roblox Luau DataStore profile manager using pcall retries, default schema merging, periodic auto-save, PlayerRemoving save, and BindToClose shutdown protection.",
  },
  {
    id: "luau-combat",
    index: "10",
    title: "Server-Authoritative Melee",
    category: "Luau",
    target: "roblox",
    summary: "M1 4-hit combo with cooldown checks, spatial hitbox query, knockback, and stun.",
    prompt:
      "Write a server-authoritative Roblox Luau melee combat system using Workspace:GetPartBoundsInBox, server cooldown validation, 4-hit combo chaining, knockback impulse, and RemoteEvent VFX triggers.",
  },
  {
    id: "luau-round",
    index: "11",
    title: "Round & Lobby Loop",
    category: "Luau",
    target: "roblox",
    summary: "Intermission countdown, map voting, team teleporting, win condition, and clean reset.",
    prompt:
      "Create a modular Roblox Luau round manager covering intermission timer, random map pick, teleporting players to spawns, tracking survivors/score, announcing the winner, and resetting cleanly.",
  },
  {
    id: "luau-quest",
    index: "12",
    title: "Daily Quest Tracker",
    category: "Luau",
    target: "roblox",
    summary: "Objective counters, progress signals, claim buttons, and UTC daily reset checks.",
    prompt:
      "Build a Roblox Luau daily quest tracker module supporting kill/collect/visit objectives, progress events, one-time reward claiming, and UTC day rollover detection.",
  },
  {
    id: "bl-dragon",
    index: "13",
    title: "Stylized Creature Blockout",
    category: "Blender 3D",
    target: "blender",
    summary: "Clean low-poly creature proportions, symmetry modifiers, naming, and Roblox FBX export.",
    prompt:
      "Write a Blender Python (bpy) script that generates a stylized low-poly creature base mesh with mirrored limbs, wings, and tail, applies modifiers cleanly, centers origin, and prepares it for Roblox FBX export.",
  },
  {
    id: "bl-sword",
    index: "14",
    title: "Crystal Blade Prop",
    category: "Blender 3D",
    target: "blender",
    summary: "Beveled fantasy sword mesh with grip, guard, glowing blade material, and applied scale.",
    prompt:
      "Write a Blender Python (bpy) script to model a crisp low-poly crystal sword with hilt, crossguard, pommel, glowing emissive blade material, clean UV-ready faces, and scale applied to (1,1,1).",
  },
  {
    id: "bl-islands",
    index: "15",
    title: "Floating Island Kit",
    category: "Blender 3D",
    target: "blender",
    summary: "Modular rocky sky islands with grass caps, stylized trees, and lantern posts.",
    prompt:
      "Write a Blender Python (bpy) script that creates a modular kit of 3 low-poly floating sky islands with terraced rock bottoms, flat grass tops, pine trees, and lantern props exported neatly as separate meshes.",
  },
  {
    id: "bl-export",
    index: "16",
    title: "Roblox FBX Batch Exporter",
    category: "Blender 3D",
    target: "blender",
    summary: "One-click script applying scale/rotation, zeroing pivot, fixing normals, and exporting FBX.",
    prompt:
      "Write a Blender Python (bpy) utility that prepares selected objects for Roblox Studio: recalculates outward normals, applies rotation & scale, moves origin to bottom-center, and exports cleanly with Roblox-friendly FBX scale (0.01).",
  },
  {
    id: "store-thumb",
    index: "17",
    title: "Game Thumbnail Direction",
    category: "Store Art",
    target: "auto",
    summary: "High-CTR composition blueprint, focal character silhouette, lighting plan, and prompt pack.",
    prompt:
      "Act as a Roblox art director and produce 3 high-CTR 16:9 game thumbnail concepts for my game genre including hero silhouette pose, foreground/background color contrast, lighting setup, and ready-to-render art prompts.",
  },
  {
    id: "store-icon",
    index: "18",
    title: "Square Game Icon Spec",
    category: "Store Art",
    target: "auto",
    summary: "1:1 icon layout built to read sharply at 128px on mobile search feeds.",
    prompt:
      "Design a sharp 1:1 Roblox game icon blueprint optimized for tiny mobile tiles: single central focal subject, bold rim lighting, minimal text (max 2 words), high figure-ground contrast, and clean border frame.",
  },
  {
    id: "store-passes",
    index: "19",
    title: "Gamepass Badge Set",
    category: "Store Art",
    target: "auto",
    summary: "Consistent icon family for VIP, 2x Coins, Auto-Collect, Speed, and Starter Bundle.",
    prompt:
      "Create a consistent visual spec and color-coded badge plan for 5 Roblox gamepasses (VIP, 2x Coins, Auto-Collect, Speed Boost, Starter Pack) with readable silhouette icons and cohesive lighting.",
  },
  {
    id: "store-trailer",
    index: "20",
    title: "20-Second Trailer Beat Sheet",
    category: "Store Art",
    target: "auto",
    summary: "Shot-by-shot gameplay hook, feature montage, boss reveal, and call-to-play end card.",
    prompt:
      "Write a tight 20-second Roblox game trailer storyboard with timestamps: 2-second visual hook, 3 fast gameplay mechanics shots, boss/world showcase reveal, sound cue notes, and end title frame.",
  },
  {
    id: "launch-mcp",
    index: "21",
    title: "Claude & Studio MCP Check",
    category: "Launch & MCP",
    target: "roblox",
    summary: "Verify live Explorer access, list scripts, and test round-trip edits safely.",
    prompt:
      "List my open Roblox Studio place hierarchy, summarize every Script/LocalScript/ModuleScript location, check for duplicate or broken RemoteEvents, and suggest a clean cleanup plan without deleting anything yet.",
  },
  {
    id: "launch-perf",
    index: "22",
    title: "Mobile FPS & Memory Audit",
    category: "Launch & MCP",
    target: "roblox",
    summary: "Spot heavy loops, unanchored parts, excess PointLights, and leaky RBXScriptConnections.",
    prompt:
      "Review my Roblox Luau scripts for performance bottlenecks: flag tight while-wait loops, leaked event connections, unnecessary RenderStepped work, and heavy collision/shadow settings that hurt mobile FPS.",
  },
  {
    id: "launch-sec",
    index: "23",
    title: "Exploit & Remote Audit",
    category: "Launch & MCP",
    target: "roblox",
    summary: "Harden RemoteEvents against spoofed currency, cooldown bypass, and distance cheats.",
    prompt:
      "Audit my Roblox RemoteEvent and RemoteFunction handlers for exploit vulnerabilities: missing type checks, trusting client prices/damage, missing rate limits, and distance verification gaps, with safe fixed Luau snippets.",
  },
  {
    id: "launch-release",
    index: "24",
    title: "Launch Readiness Checklist",
    category: "Launch & MCP",
    target: "both",
    summary: "Pre-publish QA across mobile controls, DataStore saves, monetization, and thumbnail tests.",
    prompt:
      "Generate a practical pre-launch QA checklist for my Roblox game covering mobile UI safe zones, DataStore stress tests, gamepass receipt handling, audio permissions, analytics events, and first-5-minute player onboarding.",
  },
];
