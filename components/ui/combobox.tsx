"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon, XIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { fieldBase } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface ComboboxOption {
  value: string;
  label: string;
  /** Extra text that should match searches (e.g. the English name). */
  keywords?: string[];
}

interface Labels {
  placeholder: string;
  search: string;
  empty: string;
  /** Shown as the "create" item; receives the typed text. */
  create?: (text: string) => string;
  /** aria-label for the remove button of a selected chip (multiple mode). */
  remove?: (label: string) => string;
}

type Props = {
  id?: string;
  options: ComboboxOption[];
  labels: Labels;
  /** Creates a new option from the typed text; return null on failure. */
  onCreate?: (text: string) => Promise<ComboboxOption | null>;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
} & (
  | {
      multiple?: false;
      value: string | null;
      onChange: (value: string | null) => void;
      allowClear?: string;
    }
  | { multiple: true; value: string[]; onChange: (value: string[]) => void; allowClear?: never }
);

/**
 * Searchable select (single or multiple) with optional "create new". Matching is
 * Ethiopic-aware (ሀ/ሐ/ኀ… fold), the same as library search.
 */
export function Combobox(props: Props) {
  const { id, options, labels, onCreate, disabled, className } = props;
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const listId = React.useId();

  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const byValue = new Map(options.map((o) => [o.value, o]));
  const trimmed = search.trim();
  const exactExists = options.some((o) => o.label.trim().toLowerCase() === trimmed.toLowerCase());

  const toggle = (value: string) => {
    if (props.multiple) {
      props.onChange(
        selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value],
      );
    } else {
      props.onChange(value === props.value ? null : value);
      setOpen(false);
    }
    setSearch("");
  };

  const create = async () => {
    if (!onCreate || !trimmed) return;
    setCreating(true);
    const option = await onCreate(trimmed);
    setCreating(false);
    if (option) toggle(option.value);
  };

  const triggerText = props.multiple
    ? null
    : props.value
      ? (byValue.get(props.value)?.label ?? labels.placeholder)
      : labels.placeholder;

  return (
    <div className={cn("grid gap-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-invalid={props["aria-invalid"]}
            aria-describedby={props["aria-describedby"]}
            suppressHydrationWarning
            className={cn(fieldBase, "flex h-10 items-center justify-between gap-2 text-left")}
          >
            <span className={cn("truncate", (props.multiple || !props.value) && "text-text-muted")}>
              {props.multiple ? labels.placeholder : triggerText}
            </span>
            <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-text-muted" />
          </button>
        </PopoverTrigger>
        <PopoverContent id={listId}>
          <Command>
            <CommandInput value={search} onValueChange={setSearch} placeholder={labels.search} />
            <CommandList>
              <CommandEmpty>{labels.empty}</CommandEmpty>
              {!props.multiple && props.allowClear && props.value ? (
                <CommandGroup>
                  <CommandItem
                    value={`__clear__ ${props.allowClear}`}
                    onSelect={() => {
                      props.onChange(null);
                      setOpen(false);
                    }}
                  >
                    <XIcon aria-hidden className="text-text-muted" />
                    {props.allowClear}
                  </CommandItem>
                </CommandGroup>
              ) : null}
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${option.value}`}
                    keywords={option.keywords}
                    onSelect={() => toggle(option.value)}
                  >
                    <CheckIcon
                      aria-hidden
                      className={cn(
                        "text-accent-text",
                        selected.includes(option.value) ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="truncate">{option.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
              {onCreate && labels.create && trimmed && !exactExists ? (
                <CommandGroup forceMount>
                  <CommandItem
                    forceMount
                    value={`__create__ ${trimmed}`}
                    disabled={creating}
                    onSelect={() => void create()}
                  >
                    <PlusIcon aria-hidden className="text-accent-text" />
                    {labels.create(trimmed)}
                  </CommandItem>
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {props.multiple && selected.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {selected.map((value) => {
            const label = byValue.get(value)?.label ?? value;
            return (
              <li
                key={value}
                className="inline-flex items-center gap-1 rounded-sm bg-accent-soft py-0.5 pr-1 pl-2 text-sm text-text-primary"
              >
                {label}
                <button
                  type="button"
                  onClick={() => toggle(value)}
                  aria-label={labels.remove?.(label) ?? label}
                  className="rounded-sm p-0.5 text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <XIcon aria-hidden className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
