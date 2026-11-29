import type { SVGProps } from "react";
import type { ActionIcon as ActionIconName } from "@/config/navigation";
import { IconAdd, IconAssistant, IconPending, IconPerformance } from "./icons";

const map = {
  add: IconAdd,
  pending: IconPending,
  performance: IconPerformance,
  assistant: IconAssistant,
} as const;

export function ActionIcon({ name, ...props }: { name: ActionIconName } & SVGProps<SVGSVGElement>) {
  const Icon = map[name];
  return <Icon {...props} />;
}
