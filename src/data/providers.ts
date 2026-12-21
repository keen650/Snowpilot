import type { ModelOption, ProviderMeta, ProviderId } from "../types.ts";

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "google",
    name: "Google Gemini",
    shortName: "Gemini",
    description: "Fast multimodal coding, Luau scripts, and Blender Python generation.",
    keyPrefix: "AIza",
    docsUrl: "https://aistudio.google.com/apikey",
    placeholder: "AIzaSy...",
    defaultModel: "gemini-helium",
    supportsVision: true,
    accent: "#60A5FA",
    models: [
      {
        id: "gemini-helium",
        label: "Gemini Helium",
        provider: "google",
        description: "Fast default for scripting & 3D builds",
        supportsVision: true,
        default: true,
      },
      {
        id: "gemini-3.5-flash-lite",
        label: "Gemini 3.5 Flash Lite",
        provider: "google",
        description: "Ultra-fast lightweight edits",
        supportsVision: true,
      },
      {
        id: "gemini-4-hydrogen",
        label: "Gemini 4 Hydrogen",
        provider: "google",
        description: "High-speed Gemini 4 model",
        supportsVision: true,
      },
      {
        id: "gemini-4-neon",
        label: "Gemini 4 Neon",
        provider: "google",
        description: "Advanced coding & complex systems (personal or paid key)",
        supportsVision: true,
      },
      {
        id: "gemini-4-carbon",
        label: "Gemini 4 Carbon",
        provider: "google",
        description: "Deep architecture & debugging (personal or paid key)",
        supportsVision: true,
      },
      {
        id: "gemini-4-argon",
        label: "Gemini 4 Argon",
        provider: "google",
        description: "Specialized Gemini 4 reasoning (personal or paid key)",
        supportsVision: true,
      },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    shortName: "Claude",
    description: "Connect Claude 5.5, Fable 5.2, Opus 5.5, Sonnet 5.5, and Haiku 5.5.",
    keyPrefix: "sk-ant-",
    docsUrl: "https://console.anthropic.com/settings/keys",
    placeholder: "sk-ant-api03-...",
    defaultModel: "claude-sonnet-5-5",
    supportsVision: true,
    accent: "#818CF8",
    models: [
      {
        id: "claude-opus-5-5",
        label: "Claude Opus 5.5",
        provider: "anthropic",
        description: "Flagship agentic coding & complex 3D builds",
        supportsVision: true,
      },
      {
        id: "claude-sonnet-5-5",
        label: "Claude Sonnet 5.5",
        provider: "anthropic",
        description: "Balanced speed & coding intelligence",
        supportsVision: true,
        default: true,
      },
      {
        id: "claude-fable-5-2",
        label: "Claude Fable 5.2",
        provider: "anthropic",
        description: "Demanding reasoning & long-horizon work",
        supportsVision: true,
      },
      {
        id: "claude-haiku-5-5",
        label: "Claude Haiku 5.5",
        provider: "anthropic",
        description: "Ultra-fast low-latency edits & fixes",
        supportsVision: true,
      },
      {
        id: "claude-mythos-5-2",
        label: "Claude Mythos 5.2",
        provider: "anthropic",
        description: "Specialized restricted-tier model",
        supportsVision: true,
      },
      {
        id: "claude-sonnet-4-20250514",
        label: "Claude Sonnet 4",
        provider: "anthropic",
        description: "Legacy Sonnet 4 snapshot",
        supportsVision: true,
      },
      {
        id: "claude-3-7-sonnet-20250219",
        label: "Claude 3.7 Sonnet",
        provider: "anthropic",
        description: "Legacy hybrid reasoning",
        supportsVision: true,
      },
      {
        id: "claude-3-5-haiku-20241022",
        label: "Claude 3.5 Haiku",
        provider: "anthropic",
        description: "Legacy quick fixes",
        supportsVision: true,
      },
    ],
  },
  {
    id: "openai",
    name: "OpenAI (GPT)",
    shortName: "GPT",
    description: "Connect your OpenAI account for GPT-6.3 Astra, Sol, Terra, and Luna.",
    keyPrefix: "sk-",
    docsUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-proj-...",
    defaultModel: "gpt-6.2-sol",
    supportsVision: true,
    accent: "#38BDF8",
    models: [
      {
        id: "gpt-6.3-astra",
        label: "GPT-6.3 Astra",
        provider: "openai",
        description: "Flagship heavy coding & deep reasoning",
        supportsVision: true,
      },
      {
        id: "gpt-6.2-sol",
        label: "GPT-6.2 Sol",
        provider: "openai",
        description: "Balanced reasoning & code workhorse",
        supportsVision: true,
        default: true,
      },
      {
        id: "gpt-6.1-sol",
        label: "GPT-6.1 Sol",
        provider: "openai",
        description: "Stable GPT-6 reasoning & scripting",
        supportsVision: true,
      },
      {
        id: "gpt-6.1-terra",
        label: "GPT-6.1 Terra",
        provider: "openai",
        description: "Visual reasoning & UI analysis",
        supportsVision: true,
      },
      {
        id: "gpt-6-luna",
        label: "GPT-6 Luna",
        provider: "openai",
        description: "Fast cost-efficient coding",
        supportsVision: true,
      },
      {
        id: "gpt-4.1",
        label: "GPT-4.1",
        provider: "openai",
        description: "Legacy precision code generation",
        supportsVision: true,
      },
      {
        id: "gpt-4o",
        label: "GPT-4o",
        provider: "openai",
        description: "Legacy multimodal model",
        supportsVision: true,
      },
      {
        id: "gpt-4o-mini",
        label: "GPT-4o mini",
        provider: "openai",
        description: "Legacy lightweight model",
        supportsVision: true,
      },
    ],
  },
  {
    id: "xai",
    name: "xAI (Grok)",
    shortName: "Grok",
    description: "Connect your xAI account for Grok 4.7 and long-context coding models.",
    keyPrefix: "xai-",
    docsUrl: "https://console.x.ai/",
    placeholder: "xai-...",
    defaultModel: "grok-4-7",
    supportsVision: true,
    accent: "#7DD3FC",
    models: [
      {
        id: "grok-4-7",
        label: "Grok 4.7",
        provider: "xai",
        description: "Frontier flagship coding & reasoning (500k)",
        supportsVision: true,
        default: true,
      },
      {
        id: "grok-4-6",
        label: "Grok 4.6",
        provider: "xai",
        description: "Stable reasoning & scripting (500k)",
        supportsVision: true,
      },
      {
        id: "grok-4-5",
        label: "Grok 4.5",
        provider: "xai",
        description: "Balanced Grok 4 generation",
        supportsVision: true,
      },
      {
        id: "grok-4-3",
        label: "Grok 4.3",
        provider: "xai",
        description: "Long-context 1M token window",
        supportsVision: true,
      },
      {
        id: "grok-4-20",
        label: "Grok 4.20",
        provider: "xai",
        description: "High-volume 1M context model",
        supportsVision: false,
      },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    description: "DeepSeek V4.1 Flash and V4 Pro with 1M context and reasoning.",
    keyPrefix: "sk-",
    docsUrl: "https://platform.deepseek.com/api_keys",
    placeholder: "sk-...",
    defaultModel: "deepseek-flash",
    supportsVision: true,
    accent: "#3B82F6",
    models: [
      {
        id: "deepseek-flash",
        label: "DeepSeek V4.1 Flash",
        provider: "deepseek",
        description: "Fast multimodal V4 flagship (1M context)",
        supportsVision: true,
        default: true,
      },
      {
        id: "deepseek-v4-pro",
        label: "DeepSeek V4 Pro",
        provider: "deepseek",
        description: "Heavy reasoning & complex logic (1M)",
        supportsVision: false,
      },
      {
        id: "deepseek-chat",
        label: "DeepSeek Chat",
        provider: "deepseek",
        description: "Legacy chat alias",
        supportsVision: false,
      },
      {
        id: "deepseek-reasoner",
        label: "DeepSeek Reasoner",
        provider: "deepseek",
        description: "Legacy reasoning alias",
        supportsVision: false,
      },
    ],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    description: "Mistral Large, Codestral, and Small models via Mistral Studio.",
    keyPrefix: "",
    docsUrl: "https://console.mistral.ai/api-keys",
    placeholder: "Enter Mistral API key...",
    defaultModel: "mistral-large-latest",
    supportsVision: true,
    accent: "#6366F1",
    models: [
      {
        id: "mistral-large-latest",
        label: "Mistral Large",
        provider: "mistral",
        description: "Flagship multimodal 1M reasoning model",
        supportsVision: true,
        default: true,
      },
      {
        id: "codestral-latest",
        label: "Codestral",
        provider: "mistral",
        description: "Dedicated code generation & completion",
        supportsVision: false,
      },
      {
        id: "mistral-small-latest",
        label: "Mistral Small",
        provider: "mistral",
        description: "Fast everyday coding & instructions",
        supportsVision: true,
      },
      {
        id: "ministral-3-14b",
        label: "Ministral 3 14B",
        provider: "mistral",
        description: "Compact high-speed edge model",
        supportsVision: false,
      },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    shortName: "Groq",
    description: "Ultra-low latency open models via GroqCloud API.",
    keyPrefix: "gsk_",
    docsUrl: "https://console.groq.com/keys",
    placeholder: "gsk_...",
    defaultModel: "openai/gpt-oss-120b",
    supportsVision: false,
    accent: "#2DD4BF",
    models: [
      {
        id: "openai/gpt-oss-120b",
        label: "GPT-OSS 120B",
        provider: "groq",
        description: "Flagship open-weight MoE reasoning",
        default: true,
      },
      {
        id: "openai/gpt-oss-20b",
        label: "GPT-OSS 20B",
        provider: "groq",
        description: "Fast efficient MoE model",
      },
      {
        id: "qwen/qwen3.8-27b",
        label: "Qwen 3.8 27B",
        provider: "groq",
        description: "Agentic & coding preview model",
      },
      {
        id: "llama-3.3-70b-versatile",
        label: "Llama 3.3 70B",
        provider: "groq",
        description: "Enterprise general scripting",
      },
      {
        id: "llama-3.1-8b-instant",
        label: "Llama 3.1 8B Instant",
        provider: "groq",
        description: "Ultra-fast lightweight completions",
      },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    shortName: "OpenRouter",
    description: "Access every frontier model through one unified OpenRouter key.",
    keyPrefix: "sk-or-",
    docsUrl: "https://openrouter.ai/keys",
    placeholder: "sk-or-v1-...",
    defaultModel: "anthropic/claude-opus-5.5",
    supportsVision: true,
    accent: "#93C5FD",
    models: [
      {
        id: "anthropic/claude-opus-5.5",
        label: "Claude Opus 5.5 (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
        default: true,
      },
      {
        id: "anthropic/claude-sonnet-5.5",
        label: "Claude Sonnet 5.5 (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "anthropic/claude-fable-5.2",
        label: "Claude Fable 5.2 (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "openai/gpt-6.3-astra",
        label: "GPT-6.3 Astra (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "openai/gpt-6.2-sol",
        label: "GPT-6.2 Sol (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "openai/gpt-6-luna",
        label: "GPT-6 Luna (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "spacexsi/grok-4.7",
        label: "Grok 4.7 (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: true,
      },
      {
        id: "deepseek/deepseek-v4-pro",
        label: "DeepSeek V4 Pro (OR)",
        provider: "openrouter",
        description: "Via OpenRouter",
        supportsVision: false,
      },
      {
        id: "openrouter/auto",
        label: "OpenRouter Auto",
        provider: "openrouter",
        description: "Automatically routes to best provider",
        supportsVision: true,
      },
    ],
  },
];

export const PROVIDER_MAP: Record<ProviderId, ProviderMeta> = PROVIDERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ProviderId, ProviderMeta>
);

export const ALL_MODELS: ModelOption[] = PROVIDERS.flatMap((p) => p.models);

export const STARTER_PROMPTS = [
  {
    id: "roblox-tree",
    title: "Build a tree in Studio",
    subtitle: "Generates a Luau script that spawns a stylized tree model in Workspace.",
    prompt:
      "Write a clean Roblox Luau script that creates a stylized low-poly pine tree Model inside Workspace with a trunk, layered foliage parts, anchored safely, and named properly.",
    target: "roblox" as const,
  },
  {
    id: "blender-prop",
    title: "Model a prop in Blender",
    subtitle: "Writes a Blender Python (bpy) script ready to run via the add-on.",
    prompt:
      "Write a complete Blender Python (bpy) script that builds a clean stylized low-poly wooden treasure chest with metal bands and basic materials, centered at the origin and ready to export to Roblox Studio.",
    target: "blender" as const,
  },
  {
    id: "fix-error",
    title: "Fix a Studio error",
    subtitle: "Paste your Output log or attach a screenshot for an exact fix.",
    prompt:
      "I have a Roblox script error: 'attempt to index nil with WaitForChild'. Show me what causes it, the exact fixed Luau code, and one quick test to verify it works in Studio.",
    target: "roblox" as const,
  },
  {
    id: "workflow-both",
    title: "Blender → Roblox workflow",
    subtitle: "Build a 3D asset in Blender and wire its behavior in Luau.",
    prompt:
      "Create a complete starter sword workflow: first a Blender Python (bpy) script to build a clean low-poly fantasy sword mesh, and second a Roblox Luau Tool script for swinging it with cooldown and damage.",
    target: "both" as const,
  },
];

export const ROBLOX_PRESET_SCRIPT = `-- Stylized Tree Builder for Roblox Studio
local model = Instance.new("Model")
model.Name = "SnowPilot_PineTree"

local origin = Vector3.new(0, 0, 0)

local trunk = Instance.new("Part")
trunk.Name = "Trunk"
trunk.Size = Vector3.new(2, 10, 2)
trunk.Position = origin + Vector3.new(0, 5, 0)
trunk.Anchored = true
trunk.Material = Enum.Material.Wood
trunk.Color = Color3.fromRGB(102, 66, 38)
trunk.Parent = model

local tiers = {
	{ size = Vector3.new(9, 4.5, 9), y = 10 },
	{ size = Vector3.new(7, 4, 7), y = 13.5 },
	{ size = Vector3.new(4.8, 3.5, 4.8), y = 16.5 },
	{ size = Vector3.new(2.5, 2.5, 2.5), y = 19 },
}

for i, tier in ipairs(tiers) do
	local leaf = Instance.new("Part")
	leaf.Name = "Foliage_" .. i
	leaf.Size = tier.size
	leaf.Position = origin + Vector3.new(0, tier.y, 0)
	leaf.Anchored = true
	leaf.Material = Enum.Material.Grass
	leaf.Color = Color3.fromRGB(38 + i * 8, 128 + i * 10, 62 + i * 6)
	leaf.Parent = model
end

model.PrimaryPart = trunk
model.Parent = workspace
return "Spawned SnowPilot_PineTree in Workspace!"
`;

export const BLENDER_PRESET_SCRIPT = `import bpy

# Create stylized low-poly pine tree centered at world origin
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.35, depth=3.2, location=(0, 0, 1.6))
trunk = bpy.context.active_object
trunk.name = "SP_TreeTrunk"

bark = bpy.data.materials.new(name="SP_Bark")
bark.diffuse_color = (0.30, 0.17, 0.08, 1.0)
trunk.data.materials.append(bark)

foliage_mat = bpy.data.materials.new(name="SP_Foliage")
foliage_mat.diffuse_color = (0.14, 0.54, 0.25, 1.0)

for i, (z, r, h) in enumerate([(3.4, 2.0, 2.5), (4.9, 1.5, 2.1), (6.2, 1.0, 1.8)]):
    bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=r, radius2=0.08, depth=h, location=(0, 0, z))
    cone = bpy.context.active_object
    cone.name = f"SP_TreeLeaves_{i + 1}"
    cone.data.materials.append(foliage_mat)

result = "Created stylized pine tree in Blender!"
`;
