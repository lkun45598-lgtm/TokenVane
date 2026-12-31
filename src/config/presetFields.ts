import type { TemplateValueConfig } from "./claudeProviderPresets";

// Each form owns its editor values. Never share a mutable field between presets.
export function apiKeyTemplate(placeholder = "") {
  return { apiKey: { label: "API Key", placeholder, editorValue: "" } };
}

export function baseUrlField(url: string): TemplateValueConfig {
  return { label: "Base URL", placeholder: url, defaultValue: url, editorValue: "" };
}
