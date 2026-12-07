# Tabbed Power Lora Loader

A separate ComfyUI node that is the rgthree Power Lora Loader with an HTML tab strip.
Rows behave exactly like the original. Tabs only filter which rows are visible; every row
stays in the stack and keeps its `on` state.

## Requirements

- ComfyUI with `addDOMWidget` support (verified on 0.47.0 / frontend 1.61.13).
- rgthree-comfy installed. The frontend reuses its widget helpers, and the prompt aliases
  to its backend class for exact external compatibility.

## Tabs

- `Active` is fixed, first, and cannot be renamed or removed. It shows only rows with `on` true.
- New rows arrive switched Off, so `Active` stays a list you built on purpose. Adding a row
  while viewing `Active` switches the node to the tab that owns it, so you can see it.
- Up to thirteen real tabs, with at least one always present. A new tab is named `New Tab`
  (numbered `New Tab 2`, `New Tab 3`, ... only while you leave several unnamed), never a
  recycled `TabN`. The tab row wraps to a second line once `Active` plus the real tabs pass
  seven cells, and folds back when you remove them.
- Double-click a tab or press `F2` to rename it. Names are limited to 10 characters and do
  not affect row membership or execution.
- `+` adds a tab with its name already open for typing. `×` removes the current tab only when
  it is empty. The last real tab cannot be removed.
- Right-click a LoRA row, `Move to tab...`, to move it. Right-click a tab for rename, remove,
  or `Sort A-Z`.
- `Sort A-Z` orders a tab's rows by file name inside the slots those rows already hold, so
  other tabs and the prompt order stay stable. It is locale and numeric aware, so
  `K2T/4 Step` precedes `K2T/50s Noir`.
- New rows go to the selected real tab, or to the last selected real tab while `Active` is open.
- Rows and tab definitions survive workflow save/load, copy/paste, and API JSON load.
  The tab id is stored in each row of `widgets_values` and stripped from the API prompt.

## Chooser

- A text field sits above the tab row and filters the *Choose a lora* list by **path prefix**,
  relative to the `loras` folder. Empty means everything. `K2T/Painters` keeps that subtree;
  `MOSS` will not pull in `K2T/Moss People...`, because matching starts at the first character
  of the relative path. `\` and `/` are treated alike, matching is case-insensitive, and
  `Escape` clears the field.
- The count beside the field reads `free/matching`: how many of the matches are not added
  yet, out of how many the prefix allows.
- The filter value lives in `node.properties`, so it is saved with the workflow and never
  reaches the prompt.
- LoRAs already present in the node are hidden from the chooser, which makes a duplicate add
  impossible. When you click an existing row to change its LoRA, that row's own file stays
  selectable. If a filter leaves nothing, the menu says so instead of listing the folder.

## Strength lock

- Each row draws a small padlock beside the info icon. Green means the strength is editable,
  red means it is sealed: the up and down arrows, the horizontal drag, and the click-to-type
  prompt all refuse to change the value. Right-click a row for the same toggle.
- The lock state lives in the row value for the workflow, and `serializeValue` strips it, so
  the API prompt keeps the original `{on, lora, strength, strengthTwo}` shape.
- The strip is the filter row plus one or two tab rows. The node auto-widens from 330px to
  504px so a row never holds more than seven cells.

## Compatibility

When rgthree is installed, the node sets its prompt `class_type` to
`Power Lora Loader (rgthree)`. The prompt inputs are byte-for-byte the original shape:
the same `lora_N` dicts plus the same non-LoRA widgets. PowerPuter's `loras` and `triggers`
helpers and any other type-keyed tool see the original node.

A copied backend class also registers as `TabbedPowerLoraLoader` with the same `lora_*`
contract and LoRA application logic. The frontend still imports rgthree's widget helpers,
so rgthree is required for the tabbed UI; the copied backend is a backend-level fallback
and keeps the node definition self-contained.

The `Toggle All` switch is removed from the header. Per-row toggles, strengths, model/clip
split, chooser, info badge, Match filter, Add Lora, Remove, and Move Up/Down keep the
original behavior.

## Install

**Prerequisite:** [rgthree-comfy](https://github.com/rgthree/rgthree-comfy) installed
(the frontend reuses its widget helpers).

**Option A: ComfyUI-Manager.** This pack is not in the Manager registry yet, so a name
search will not find it; use the URL path: Manager menu → *Install via URL* → paste
`https://github.com/edulov71/comfyui-tabbed-power-lora-loader.git` → restart ComfyUI.

**Option B: Git.** From your ComfyUI root folder, wherever it lives:

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/edulov71/comfyui-tabbed-power-lora-loader.git
```

Windows portable installs: the same directory is
`ComfyUI_windows_portable\ComfyUI\custom_nodes`.

**Option C: ZIP.** Download the ZIP from this repository and unpack it into
`custom_nodes/` so the final layout is exactly

```
ComfyUI/custom_nodes/comfyui-tabbed-power-lora-loader/__init__.py
```

If the extracted folder carries a suffix like `-main`, rename it.

Restart ComfyUI in every case: custom nodes load at startup.

The node appears as `Tabbed Power Lora Loader` under `loaders`.

## Attribution

The LoRA row widget, chooser plumbing, and backend loader are adapted from
rgthree-comfy, MIT License, Copyright (c) 2023 Regis Gaughan, III.
See `NOTICE`.