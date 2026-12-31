import type { KeyboardEvent, Ref } from "react";
import { Command } from "cmdk";

export interface ToolbarSearchCommandInputProps {
  fieldProps: {
    ref?: Ref<HTMLInputElement>;
    "aria-label"?: string;
    placeholder?: string;
    maxLength?: number;
    value?: string;
    onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  };
  onValueChange: (value: string) => void;
}

/**
 * The cmdk-backed field variant of ToolbarSearch, isolated so the command
 * palette library stays out of the startup chunk: the common plain `<Input>`
 * variant never needs cmdk, and the only caller passing `command`
 * (SidePanelLauncher) already loads cmdk through its own chunk graph.
 */
export function ToolbarSearchCommandInput({ fieldProps, onValueChange }: ToolbarSearchCommandInputProps) {
  return <Command.Input {...fieldProps} onValueChange={onValueChange} className="placeholder:text-muted-foreground" />;
}