import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  Plug,
  Search,
  Workflow,
} from "lucide-react";
import type { TargetTool } from "../types.ts";
import {
  SHOWCASE_TILES,
  SKILL_CATEGORIES,
  SNOWPILOT_SKILLS,
  type SkillCategory,
} from "../data/skills.ts";

interface ShowcaseViewProps {
  onOpenChat: () => void;
  onRunSkill: (prompt: string, target: TargetTool) => void;
  onOpenPlugins: () => void;
  onOpenMcp: () => void;
  onOpenPromo: () => void;
  onOpenSettings: () => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

export const ShowcaseView: React.FC<ShowcaseViewProps> = ({
  onOpenChat,
  onRunSkill,
  onOpenPlugins,
  onOpenMcp,
  onOpenPromo,
  onOpenSettings,
  onNotify,
}) => {
  const [category, setCategory] = useState<SkillCategory>("All");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const col1 = SHOWCASE_TILES.filter((t) => t.column === 1);
  const col2 = SHOWCASE_TILES.filter((t) => t.column === 2);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SNOWPILOT_SKILLS.filter((skill) => {
      if (category !== "All" && skill.category !== category) return false;
      if (!q) return true;
      return (
        skill.title.toLowerCase().includes(q) ||
        skill.summary.toLowerCase().includes(q) ||
        skill.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const handleCopyPrompt = async (id: string, prompt: string, title: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      onNotify(`Copied prompt for "${title}".`, "success");
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] text-slate-100">
      {/* Hero Banner — RoDesigner-inspired asymmetric split with 6-image staggered showcase */}
      <section className="relative overflow-hidden border-b border-[#142542] bg-[#070E1C]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(circle at 18% 35%, rgba(37, 99, 235, 0.14), rgba(6, 13, 26, 0) 52%), radial-gradient(circle at 82% 55%, rgba(56, 189, 248, 0.10), rgba(6, 13, 26, 0) 50%)",
          }}
        />

        <div className="relative mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-10 px-6 py-10 sm:px-10 lg:grid-cols-12 lg:gap-12 lg:py-14">
          {/* Left Focal Copy Column */}
          <div className="lg:col-span-5 sp-fade-up">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-blue-500/35 bg-[#0F203D]">
                <img
                  src="/assets/snowpilot-icon.png"
                  alt="SnowPilot"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-[17px] font-semibold tracking-tight text-white">
                Snow<span className="text-sky-400">Pilot</span>
              </span>
            </div>

            <h1
              className="text-[38px] font-bold leading-[1.04] tracking-tight text-white sm:text-[48px] lg:text-[54px]"
              style={{ textWrap: "balance" }}
            >
              Roblox skills for AI agents.
            </h1>

            <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-slate-300">
              24 ready-to-run skills from idea to release: game UI, combat VFX, Luau systems, Blender 3D export, store art, and live Studio MCP.
            </p>

            <div className="mt-7 space-y-1 font-mono text-[12.5px] text-sky-400">
              <div>SnowPilot, Claude Code &amp; Cursor</div>
              <div className="text-sky-300/80">roblox-skills · blender-mcp · forgegui</div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap cursor-pointer"
              >
                Open AI Workspace
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#skills-library"
                className="text-[13.5px] font-medium text-slate-300 underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap"
              >
                Browse 24 skills
              </a>
            </div>
          </div>

          {/* Right Staggered 2-Column Visual Showcase Mosaic */}
          <div className="lg:col-span-7">
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
              <div className="flex flex-col gap-3.5 sm:gap-4 lg:-translate-y-3">
                {col1.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => onRunSkill(tile.prompt, tile.target)}
                    className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#1E355E] bg-[#0B162B] text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
                    aria-label={`Run ${tile.title} skill in SnowPilot`}
                  >
                    {brokenImages[tile.id] ? (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${tile.accentFrom} p-4 text-center text-[13px] font-semibold text-slate-200`}
                      >
                        {tile.title}
                      </div>
                    ) : (
                      <img
                        src={tile.image}
                        alt={tile.alt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [tile.id]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <div className="text-[12.5px] font-semibold text-white">
                        {tile.title}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {tile.category} · Click to build
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3.5 sm:gap-4 lg:translate-y-5">
                {col2.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => onRunSkill(tile.prompt, tile.target)}
                    className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#1E355E] bg-[#0B162B] text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
                    aria-label={`Run ${tile.title} skill in SnowPilot`}
                  >
                    {brokenImages[tile.id] ? (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${tile.accentFrom} p-4 text-center text-[13px] font-semibold text-slate-200`}
                      >
                        {tile.title}
                      </div>
                    ) : (
                      <img
                        src={tile.image}
                        alt={tile.alt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [tile.id]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <div className="text-[12.5px] font-semibold text-white">
                        {tile.title}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {tile.category} · Click to build
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact 3-Step Workflow Strip */}
      <section className="border-b border-[#142542] bg-[#060D1A]">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 divide-y divide-[#142542] px-6 sm:px-10 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="py-7 md:pr-8">
            <div className="text-[12px] font-medium text-sky-400">01. Pick a skill</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-white">
              Start from proven Roblox &amp; Blender prompts
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">
              Launch any skill inside SnowPilot or copy it straight into Claude Code, Cursor, or Codex.
            </p>
          </div>
          <div className="py-7 md:px-8">
            <div className="text-[12px] font-medium text-sky-400">02. Connect your tools</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-white">
              Pair Roblox Studio, Blender &amp; ForgeGUI MCP
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">
              Use the auto-updating Studio plugin or one-click MCP configs to read and edit live scenes.
            </p>
            <button
              type="button"
              onClick={onOpenMcp}
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky-300 hover:text-white cursor-pointer"
            >
              <Workflow className="h-3.5 w-3.5" />
              Open MCP Servers
            </button>
          </div>
          <div className="py-7 md:pl-8">
            <div className="text-[12px] font-medium text-sky-400">03. Ship faster</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-white">
              Generate scripts, VFX, UI &amp; export FBX
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">
              Run one-click Luau and Python output directly in Studio and Blender with undo support.
            </p>
            <button
              type="button"
              onClick={onOpenPlugins}
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky-300 hover:text-white cursor-pointer"
            >
              <Plug className="h-3.5 w-3.5" />
              Install Studio Plugin
            </button>
          </div>
        </div>
      </section>

      {/* Interactive 24-Skill Catalog */}
      <section id="skills-library" className="mx-auto max-w-[1240px] px-6 py-12 sm:px-10">
        <div className="flex flex-col justify-between gap-4 border-b border-[#162848] pb-6 lg:flex-row lg:items-end">
          <div>
            <h2
              className="text-[26px] font-semibold tracking-tight text-white sm:text-[30px]"
              style={{ textWrap: "balance" }}
            >
              24 skills from idea to release
            </h2>
            <p className="mt-1.5 text-[14px] text-slate-400">
              Click any skill to run it directly in SnowPilot AI or copy the prompt for your coding agent.
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skills..."
              aria-label="Search skills"
              className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] py-2 pl-9 pr-3 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Segmented Category Filter Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0A1426] p-1 w-fit border border-[#162848]">
          {SKILL_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-[#12223E] hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filteredSkills.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#192C4E] bg-[#0B162B] px-6 py-12 text-center">
            <p className="text-[14px] text-slate-300">
              No skills match &ldquo;{query}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
              className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-blue-500 cursor-pointer"
            >
              Show all 24 skills
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSkills.map((skill) => {
              const targetLabel =
                skill.target === "roblox"
                  ? "Roblox Studio"
                  : skill.target === "blender"
                    ? "Blender 3D"
                    : skill.target === "both"
                      ? "Studio + Blender"
                      : "Any AI";
              return (
                <article
                  key={skill.id}
                  className="flex flex-col justify-between rounded-xl border border-[#192C4E] bg-[#0B162B] p-5 transition-colors hover:border-blue-500/45"
                >
                  <div>
                    <div className="flex items-center gap-2 text-[12px] text-slate-400 tabular-nums">
                      <span className="font-mono text-sky-400">{skill.index}</span>
                      <span aria-hidden="true">·</span>
                      <span>{skill.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{targetLabel}</span>
                    </div>
                    <h3 className="mt-2 text-[15.5px] font-semibold text-white">
                      {skill.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                      {skill.summary}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-[#162848] pt-3.5">
                    <button
                      type="button"
                      onClick={() => onRunSkill(skill.prompt, skill.target)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                    >
                      Run in chat
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(skill.id, skill.prompt, skill.title)}
                      title="Copy skill prompt for Claude Code, Cursor, or Codex"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 transition-colors hover:bg-[#132544] whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === skill.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === skill.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#142542] bg-[#070E1C]">
        <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-4 px-6 py-8 text-[12.5px] text-slate-400 sm:flex-row sm:items-center sm:px-10">
          <div className="font-semibold text-white">
            Snow<span className="text-sky-400">Pilot</span>
            <span className="ml-2 font-normal text-slate-500">
              Roblox Studio &amp; Blender AI Workspace
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={onOpenChat} className="hover:text-white cursor-pointer">
              Workspace
            </button>
            <button type="button" onClick={onOpenPlugins} className="hover:text-white cursor-pointer">
              Plugins
            </button>
            <button type="button" onClick={onOpenMcp} className="hover:text-white cursor-pointer">
              MCP Servers
            </button>
            <button
              type="button"
              onClick={onOpenPromo}
              className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
            >
              <Gift className="h-3.5 w-3.5" />
              Credits &amp; Crates
            </button>
            <button type="button" onClick={onOpenSettings} className="hover:text-white cursor-pointer">
              Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
