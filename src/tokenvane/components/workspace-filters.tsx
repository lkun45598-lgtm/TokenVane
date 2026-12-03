import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "./ui/button";
import { useUsageWorkspace } from "./usage-workspace-context";
import {
  EMPTY_SCOPE,
  machineKey,
  projectKey,
  projectName,
} from "../lib/usage-workspace";
import { clientLabel } from "../lib/remote-usage";
import { ClientLogo } from "./client-logo";

export function WorkspaceFilters({
  machines,
}: {
  machines?: { key: string; label: string }[];
}) {
  const { i18n } = useTranslation(),
    zh = i18n.language.startsWith("zh");
  const text = (cn: string, en: string) => (zh ? cn : en);
  const { unique, data, scope, setScope } = useUsageWorkspace();
  const active = Object.values(scope).filter(
    (value) => value && value !== "all",
  ).length;
  const [expanded, setExpanded] = useState(() => active > 0);
  useEffect(() => {
    if (active) setExpanded(true);
  }, [active]);
  const options = useMemo(() => {
    const sources = new Map<string, string>();
    for (const source of [
      ...(data?.sources ?? []),
      ...unique.records.map((row) => ({
        id: row.sourceId,
        label: row.sourceLabel,
      })),
    ]) {
      const key = machineKey(source.id);
      sources.set(key, key === "local" ? text("本机", "Local") : source.label);
    }
    return [
      [
        "machine",
        text("设备", "Machine"),
        machines?.map((item) => [item.key, item.label]) ??
          [...sources.entries()].sort(),
      ],
      [
        "client",
        text("客户端", "Client"),
        [...new Set(unique.records.map((row) => row.client))]
          .sort()
          .map((key) => [key, clientLabel(key)]),
      ],
      [
        "project",
        text("项目", "Project"),
        [...new Set(unique.records.map((row) => projectKey(row.project)))]
          .sort()
          .map((key) => [key, projectName(key)]),
      ],
      [
        "model",
        text("模型", "Model"),
        [...new Set(unique.records.map((row) => row.model))]
          .sort()
          .map((key) => [key, key]),
      ],
    ] as ["machine" | "client" | "project" | "model", string, string[][]][];
  }, [unique, data, machines, zh]);
  return (
    <details
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
      className="workspace-filter-disclosure"
    >
      <summary
        data-testid="workspace-filter-toggle"
        className="cursor-pointer text-sm text-muted-foreground"
      >
        {text(
          "筛选设备、客户端、项目或模型",
          "Filter devices, clients, projects or models",
        )}
        <span className="ml-3 text-xs">
          {active
            ? text(`${active} 项筛选生效`, `${active} filters active`)
            : text("当前为全部数据", "All data")}
        </span>
      </summary>
      <div className="workspace-filters" data-testid="workspace-filters">
        {options.map(([key, label, choices]) => (
          <div key={key} className="workspace-filter">
            <span>{label}</span>
            <Select
              value={scope[key] ?? "all"}
              onValueChange={(value) => setScope({ ...scope, [key]: value })}
            >
              <SelectTrigger
                aria-label={text(
                  `${key === "machine" ? "机器" : label}筛选`,
                  `${label} filter`,
                )}
                className="workspace-filter-trigger"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{text("全部", "All")}</SelectItem>
                {choices.map(([value, name]) => (
                  <SelectItem key={value} value={value} textValue={name}>
                    {key === "client" ? (
                      <span className="inline-flex items-center gap-2">
                        <ClientLogo client={value} size={16} />
                        <span>{name}</span>
                      </span>
                    ) : (
                      name
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          disabled={Object.values(scope).every((value) => value === "all")}
          className="ml-auto text-muted-foreground"
          onClick={() => setScope(EMPTY_SCOPE)}
        >
          {text("清除筛选", "Clear filters")}
        </Button>
      </div>
    </details>
  );
}
