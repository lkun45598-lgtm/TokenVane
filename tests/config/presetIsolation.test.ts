import { expect, it } from "vitest";
import { codexProviderPresets } from "@/config/codexProviderPresets";
import { hermesProviderPresets } from "@/config/hermesProviderPresets";
import { openclawProviderPresets } from "@/config/openclawProviderPresets";
import { opencodeProviderPresets, OPENCODE_PRESET_MODEL_VARIANTS } from "@/config/opencodeProviderPresets";
import { zcodeProviderPresets } from "@/config/zcodeProviderPresets";

it("keeps nested model options and editable fields isolated between presets", () => {
  const owners = new WeakMap<object, string>();
  function visit(value: unknown, owner: string) {
    if (!value || typeof value !== "object") return;
    if (owners.has(value)) {
      expect(owners.get(value), "Shared state with " + owner).toBe(owner);
      return;
    }
    owners.set(value, owner);
    for (const child of Object.values(value)) visit(child, owner);
  }
  visit(OPENCODE_PRESET_MODEL_VARIANTS, "OpenCode model picker");
  for (const [client, presets] of Object.entries({
    codexProviderPresets, hermesProviderPresets, openclawProviderPresets,
    opencodeProviderPresets, zcodeProviderPresets,
  })) {
    presets.forEach((preset, index) => visit(preset, client + "/" + index + "/" + preset.name));
  }
});
