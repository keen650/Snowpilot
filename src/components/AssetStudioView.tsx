import React, { useState } from "react";
import { ArrowRight, Box, Gamepad2, Layers } from "lucide-react";
import type { TargetTool } from "../types.ts";

interface AssetStudioViewProps {
  onGenerateInChat: (prompt: string, target: TargetTool) => void;
  onSpawnPresetRoblox: () => void;
  onSpawnPresetBlender: () => void;
}

const ASSET_PRESETS = [
  {
    name: "Stylized Pine Tree",
    category: "Nature",
    poly: "Low-Poly",
    desc: "Layered evergreen pine tree with tapered bark trunk ready for forest maps.",
  },
  {
    name: "Medieval Wooden Crate",
    category: "Prop",
    poly: "Low-Poly",
    desc: "Reinforced storage crate with iron corner brackets and plank bevels.",
  },
  {
    name: "Fantasy Energy Sword",
    category: "Weapon",
    poly: "Mid-Poly",
    desc: "Clean grip, crossguard, and glowing crystal blade ready as a Roblox Tool.",
  },
  {
    name: "Cozy Obby Checkpoint Pad",
    category: "Gameplay",
    poly: "Low-Poly",
    desc: "Glowing ring pedestal with floating diamond indicator and touch script.",
  },
];

export const AssetStudioView: React.FC<AssetStudioViewProps> = ({
  onGenerateInChat,
  onSpawnPresetRoblox,
  onSpawnPresetBlender,
}) => {
  const [assetName, setAssetName] = useState("Stylized Lantern Post");
  const [style, setStyle] = useState("Low-Poly Stylized");
  const [target, setTarget] = useState<TargetTool>("both");
  const [details, setDetails] = useState(
    "Include warm glowing glass core, curved dark iron top hook, clean origin pivot at the base, and Roblox-ready collision/material setup."
  );

  const handleBuild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    const prompt = [
      `Design and generate a 3D asset: **${assetName.trim()}**`,
      `Visual style: ${style}`,
      `Target: ${target === "roblox" ? "Roblox Studio (Luau Model Builder)" : target === "blender" ? "Blender 3D (Python bpy script)" : "Both Blender (bpy mesh) AND Roblox Studio (Luau assembly/behavior)"}`,
      details.trim() ? `Extra details: ${details.trim()}` : "",
      "Keep geometry clean, centered at origin, named neatly, and ready to execute via SnowPilot.",
    ]
      .filter(Boolean)
      .join("\n");

    onGenerateInChat(prompt, target);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        <div className="border-b border-[#162848] pb-6">
          <h1 className="text-[24px] font-semibold tracking-tight text-white">
            3D Asset Studio
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-slate-400">
            Describe any prop, weapon, environment piece, or vehicle. SnowPilot generates executable Blender Python and Roblox Luau builder scripts tailored to your style.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Builder Form */}
          <form
            onSubmit={handleBuild}
            className="space-y-4 rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6 lg:col-span-3"
          >
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-slate-300">
                What do you want to build?
              </label>
              <input
                type="text"
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                placeholder="e.g. Low-poly castle tower, sci-fi hoverbike, sakura tree"
                className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3.5 py-2.5 text-[14px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-slate-300">
                  Visual style
                </label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2.5 text-[13.5px] text-white focus:border-blue-500 focus:outline-none"
                >
                  <option>Low-Poly Stylized</option>
                  <option>Cartoon / Simulator</option>
                  <option>Realistic PBR</option>
                  <option>Sci-Fi Hard Surface</option>
                  <option>Voxel / Blocky</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-slate-300">
                  Target app
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#081121] p-1">
                  {[
                    { id: "roblox" as const, label: "Roblox" },
                    { id: "blender" as const, label: "Blender" },
                    { id: "both" as const, label: "Both" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTarget(opt.id)}
                      className={`rounded-md py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        target === opt.id
                          ? "bg-blue-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-slate-300">
                Colors, parts, and behavior
              </label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-500 cursor-pointer"
            >
              Generate 3D Script with AI
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Instant Presets */}
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
              <h2 className="text-[14.5px] font-semibold text-white">Instant Bridge Tests</h2>
              <p className="mt-1 text-[12.5px] text-slate-400">
                Send a pre-built Pine Tree straight to your open app without waiting for AI.
              </p>
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={onSpawnPresetRoblox}
                  className="flex w-full items-center justify-between rounded-xl border border-[#223C6B] bg-[#0F1F3A] px-4 py-2.5 text-[13px] font-medium text-slate-100 hover:border-blue-500/50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Gamepad2 className="h-4 w-4 text-blue-400" />
                    Spawn Tree in Roblox Studio
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={onSpawnPresetBlender}
                  className="flex w-full items-center justify-between rounded-xl border border-[#223C6B] bg-[#0F1F3A] px-4 py-2.5 text-[13px] font-medium text-slate-100 hover:border-sky-500/50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Box className="h-4 w-4 text-sky-400" />
                    Spawn Tree in Blender
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
                <Layers className="h-4 w-4 text-sky-400" />
                Starter Asset Templates
              </div>
              <div className="mt-3 space-y-2">
                {ASSET_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setAssetName(preset.name);
                      setDetails(preset.desc);
                      setStyle(`${preset.poly} Stylized`);
                    }}
                    className="w-full rounded-lg border border-transparent bg-[#081121] px-3 py-2.5 text-left transition-colors hover:border-[#223C6B] hover:bg-[#0E1C35] cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[13px] font-medium text-slate-100">
                      <span>{preset.name}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {preset.category} · {preset.poly}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
