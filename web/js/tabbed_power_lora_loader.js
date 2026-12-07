/*
 * Tabbed Power Lora Loader.
 *
 * The row widget, chooser plumbing and info dialog are adapted from
 * rgthree-comfy's Power Lora Loader (MIT, Copyright (c) 2023 Regis Gaughan, III).
 * The tab bar, tab persistence and row visibility layer are new.
 *
 * The prompt deliberately uses the original "Power Lora Loader" class_type when
 * rgthree is installed, so PowerPuter and other type-keyed tools keep working.
 */
import { app } from "../../../scripts/app.js";
import { RgthreeBaseServerNode } from "/extensions/rgthree-comfy/base_node.js";
import { rgthree } from "/extensions/rgthree-comfy/rgthree.js";
import { addConnectionLayoutSupport } from "/extensions/rgthree-comfy/utils.js";
import { drawInfoIcon, drawNumberWidgetPart, drawRoundedRectangle, drawTogglePart, fitString, isLowQuality, } from "/extensions/rgthree-comfy/utils_canvas.js";
import { RgthreeBaseWidget, RgthreeBetterButtonWidget, RgthreeDividerWidget, } from "/extensions/rgthree-comfy/utils_widgets.js";
import { rgthreeApi } from "/rgthree/common/rgthree_api.js";
import { SERVICE as CONFIG_SERVICE } from "/extensions/rgthree-comfy/services/config_service.js";
import { showLoraChooser } from "/extensions/rgthree-comfy/utils_menu.js";
import { moveArrayItem, removeArrayItem } from "/rgthree/common/shared_utils.js";
import { RgthreeLoraInfoDialog } from "/extensions/rgthree-comfy/dialog_info.js";
import { LORA_INFO_SERVICE } from "/rgthree/common/model_info_service.js";
const PROP_LABEL_SHOW_STRENGTHS = "Show Strengths";
const PROP_LABEL_SHOW_STRENGTHS_STATIC = `@${PROP_LABEL_SHOW_STRENGTHS}`;
const PROP_LABEL_LORA_MATCH = "Match";
const PROP_LABEL_LORA_MATCH_STATIC = `@${PROP_LABEL_LORA_MATCH}`;
const PROP_VALUE_SHOW_STRENGTHS_SINGLE = "Single Strength";
const PROP_VALUE_SHOW_STRENGTHS_SEPARATE = "Separate Model & Clip";

const NODE_TYPE = "TabbedPowerLoraLoader";
const NODE_TITLE = "Tabbed Power Lora Loader";
const PROP_TABS = "Tabbed Lora Tabs";
const PROP_NEXT_TAB_ID = "Tabbed Lora Next Tab Id";
const PROP_ACTIVE_TAB = "Tabbed Lora Active Tab";
const PROP_FOLDER = "Tabbed Lora Folder";
const ACTIVE_TAB = "active";
const MAX_REAL_TABS = 13;
const CELLS_PER_ROW = 7;
const TAB_STRIP_BASE = 51;
const TAB_ROW_EXTRA = 25;
const TAB_STYLE_ID = "tpll-tab-style";

function normalizeTabName(name) {
    return String(name ?? "").trim().slice(0, 10);
}

function normalizeTabs(raw) {
    const out = [];
    if (Array.isArray(raw)) {
        for (const tab of raw) {
            if (!tab || typeof tab.id !== "string" || !tab.id.startsWith("tab_"))
                continue;
            const name = normalizeTabName(tab.name) || `New Tab ${out.length + 1}`;
            if (out.some((t) => t.id === tab.id))
                continue;
            out.push({ id: tab.id, name });
            if (out.length >= MAX_REAL_TABS)
                break;
        }
    }
    if (!out.length)
        out.push({ id: "tab_1", name: "New Tab" });
    return out;
}

function ensureTabStyles() {
    if (document.getElementById(TAB_STYLE_ID))
        return;
    const style = document.createElement("style");
    style.id = TAB_STYLE_ID;
    style.textContent = `
.tpll-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 3px 4px;
  box-sizing: border-box;
  font: 11px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--input-text, #ddd);
  overflow: hidden;
}
.tpll-filter {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.tpll-folder {
  flex: 1 1 auto;
  min-width: 0;
  height: 20px;
  padding: 0 4px;
  border: 1px solid var(--border-color, #555);
  border-radius: 4px;
  background: var(--comfy-input-bg, #222);
  color: var(--input-text, #ddd);
  font-size: 10px;
}
.tpll-folder::placeholder {
  color: var(--input-text, #ddd);
  opacity: 0.45;
}
.tpll-count {
  flex: 0 0 auto;
  font-size: 9px;
  opacity: 0.6;
  white-space: nowrap;
}
.tpll-bar {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  min-width: 0;
}
.tpll-tablist {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: 3px;
  min-width: 0;
}
.tpll-tab {
  flex: 1 1 calc((100% - 18px) / 7);
  min-width: 0;
  height: 22px;
  padding: 0 3px;
  border: 1px solid var(--border-color, #555);
  border-radius: 4px;
  background: var(--comfy-input-bg, #222);
  color: inherit;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.tpll-tab[aria-selected="true"] {
  background: var(--comfy-menu-secondary-bg, #444);
  border-color: var(--border-color, #999);
  box-shadow: inset 0 -2px 0 var(--border-color, #999);
  font-weight: 600;
}
.tpll-tab:focus-visible, .tpll-icon:focus-visible {
  outline: 2px solid var(--border-color, #aaa);
  outline-offset: 1px;
}
.tpll-icon {
  flex: 0 0 20px;
  width: 20px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--border-color, #555);
  border-radius: 4px;
  background: var(--comfy-input-bg, #222);
  color: inherit;
  font: 13px/1 system-ui, sans-serif;
  cursor: pointer;
}
.tpll-icon:disabled {
  opacity: 0.35;
  cursor: default;
}
.tpll-rename {
  flex: 1 1 calc((100% - 18px) / 7);
  min-width: 0;
  height: 22px;
  padding: 0 4px;
  border: 1px solid var(--border-color, #999);
  border-radius: 4px;
  background: var(--comfy-input-bg, #222);
  color: var(--input-text, #ddd);
  font: inherit;
  outline: none;
}
.tpll-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
`;
    document.head.appendChild(style);
}
class TabbedPowerLoraLoader extends RgthreeBaseServerNode {
    constructor(title = NODE_CLASS.title) {
        super(title);
        this.serialize_widgets = true;
        this.logger = rgthree.newLogSession(`[Tabbed Power Lora Loader]`);
        this.loraWidgetsCounter = 0;
        this.widgetButtonSpacer = null;
        this.__tabWidget = null;
        this.__tabBarElement = null;
        this.__lastRealTab = null;
        this.__tabs = null;
        this.properties[PROP_LABEL_SHOW_STRENGTHS] ??= PROP_VALUE_SHOW_STRENGTHS_SINGLE;
        this.properties[PROP_LABEL_LORA_MATCH] ??= "";
        this.__tabs = normalizeTabs(this.properties[PROP_TABS]);
        this.properties[PROP_TABS] = this.__tabs;
        this.properties[PROP_NEXT_TAB_ID] = this.deriveNextTabId();
        this.properties[PROP_ACTIVE_TAB] = this.getActiveTabId();
        this.__lastRealTab = this.firstRealTabId();
        rgthreeApi.getLoras();
        this.refreshLoraCache();
        this.applyComfyClassAlias();
        setTimeout(() => this.applyComfyClassAlias(), 0);
        if (rgthree.loadingApiJson) {
            const fullApiJson = rgthree.loadingApiJson;
            setTimeout(() => {
                this.configureFromApiJson(fullApiJson);
            }, 16);
        }
    }
    getRealTabs() {
        if (!Array.isArray(this.__tabs)) {
            this.__tabs = normalizeTabs(this.properties[PROP_TABS]);
            this.properties[PROP_TABS] = this.__tabs;
        }
        return this.__tabs;
    }
    firstRealTabId() {
        return this.getRealTabs()[0].id;
    }
    deriveNextTabId() {
        let max = 1;
        for (const tab of this.getRealTabs()) {
            const n = Number(String(tab.id).replace("tab_", ""));
            if (Number.isFinite(n))
                max = Math.max(max, n);
        }
        const stored = Number(this.properties?.[PROP_NEXT_TAB_ID]);
        return Math.max(max + 1, Number.isFinite(stored) ? stored : 2);
    }
    isRealTab(id) {
        return this.getRealTabs().some((tab) => tab.id === id);
    }
    getActiveTabId() {
        const raw = this.properties?.[PROP_ACTIVE_TAB];
        if (raw === ACTIVE_TAB)
            return ACTIVE_TAB;
        if (this.isRealTab(raw))
            return raw;
        return this.firstRealTabId();
    }
    getLoraWidgets() {
        return (this.widgets || []).filter((w) => w.name?.startsWith("lora_"));
    }
    getVisibleLoraWidgets() {
        return this.getLoraWidgets().filter((w) => !w.__tabHidden);
    }
    countRows(tabId) {
        if (tabId === ACTIVE_TAB)
            return this.getLoraWidgets().filter((w) => w.value?.on === true).length;
        return this.getLoraWidgets().filter((w) => w.value?.tab === tabId).length;
    }
    getTargetTab() {
        const active = this.getActiveTabId();
        if (active !== ACTIVE_TAB)
            return active;
        if (this.__lastRealTab && this.isRealTab(this.__lastRealTab))
            return this.__lastRealTab;
        return this.firstRealTabId();
    }
    applyComfyClassAlias() {
        try {
            const original = globalThis.LiteGraph?.registered_node_types?.["Power Lora Loader (rgthree)"];
            this.comfyClass = original ? "Power Lora Loader (rgthree)" : NODE_TYPE;
        }
        catch {
            this.comfyClass = NODE_TYPE;
        }
    }
    ensureTabBarWidget() {
        if (this.__tabWidget && this.widgets?.includes(this.__tabWidget))
            return this.__tabWidget;
        if (typeof this.addDOMWidget !== "function")
            return null;
        ensureTabStyles();
        if (!this.__tabBarElement) {
            this.__tabBarElement = document.createElement("div");
            this.__tabBarElement.className = "tpll-tabs";
        }
        const widget = this.addDOMWidget("tab_bar_ui", "tab_bar_ui", this.__tabBarElement, {
            serialize: false,
            margin: 0,
            getMinHeight: () => this.stripHeight(),
            getMaxHeight: () => this.stripHeight(),
            getHeight: () => this.stripHeight(),
        });
        widget.serialize = false;
        widget.options.serialize = false;
        widget.computeSize = () => [0, this.stripHeight()];
        moveArrayItem(this.widgets, widget, 0);
        this.__tabWidget = widget;
        this.renderTabs();
        return widget;
    }
    renderTabs() {
        const el = this.__tabBarElement;
        if (!el)
            return;
        const activeElement = document.activeElement;
        if (activeElement && el.contains(activeElement)) {
            // Rebuilding would drop the caret from an editor in progress.
            if (activeElement.classList.contains("tpll-rename") || activeElement.classList.contains("tpll-folder"))
                return;
        }
        const active = this.getActiveTabId();
        const tabs = [{ id: ACTIVE_TAB, name: "Active" }, ...this.getRealTabs()];
        const hadTabFocus = !!activeElement && el.contains(activeElement) && activeElement.classList.contains("tpll-tab");
        let tablist = el.querySelector(".tpll-tablist");
        if (!tablist) {
            tablist = document.createElement("div");
            tablist.className = "tpll-tablist";
            tablist.setAttribute("role", "tablist");
            tablist.setAttribute("aria-label", "LoRA groups");
        }
        let panel = el.querySelector(".tpll-sr");
        if (!panel) {
            panel = document.createElement("div");
            panel.className = "tpll-sr";
            panel.setAttribute("role", "tabpanel");
            panel.setAttribute("aria-live", "polite");
        }
        if (this.id != null)
            panel.id = `tpll-tabpanel-${this.id}`;
        tablist.replaceChildren();
        for (const tab of tabs) {
            const count = this.countRows(tab.id);
            const button = document.createElement("button");
            button.type = "button";
            button.className = "tpll-tab";
            button.textContent = tab.name;
            button.dataset.tabId = tab.id;
            button.title = `${tab.name}: ${count} row${count === 1 ? "" : "s"}${tab.id === ACTIVE_TAB ? " with On" : ""}`;
            button.setAttribute("role", "tab");
            button.setAttribute("aria-selected", String(active === tab.id));
            button.setAttribute("aria-controls", panel?.id ?? "");
            button.tabIndex = active === tab.id ? 0 : -1;
            button.addEventListener("click", () => this.setActiveTab(tab.id));
            button.addEventListener("dblclick", () => {
                if (tab.id !== ACTIVE_TAB)
                    this.startRenameTab(tab.id);
            });
            button.addEventListener("keydown", (event) => this.onTabKeyDown(event, tab.id));
            button.addEventListener("contextmenu", (event) => {
                event.preventDefault();
                event.stopPropagation();
                const items = [];
                if (tab.id !== ACTIVE_TAB) {
                    items.push({
                        content: "Rename tab",
                        callback: () => this.startRenameTab(tab.id),
                    });
                }
                const sortCount = tab.id === ACTIVE_TAB
                    ? this.getLoraWidgets().length
                    : this.countRows(tab.id);
                items.push({
                    content: "\u2195\uFE0F Sort A-Z",
                    disabled: sortCount < 2,
                    callback: () => this.sortTab(tab.id),
                });
                items.push({
                    content: "Remove tab",
                    disabled: !this.canRemoveTab(tab.id),
                    callback: () => this.removeTab(tab.id),
                });
                new LiteGraph.ContextMenu(items, {
                    title: tab.name,
                    event,
                });
            });
            tablist.append(button);
        }
        const add = document.createElement("button");
        add.type = "button";
        add.className = "tpll-icon";
        add.textContent = "+";
        add.title = "Add tab (max 13)";
        add.setAttribute("aria-label", "Add tab");
        add.disabled = this.getRealTabs().length >= MAX_REAL_TABS;
        add.addEventListener("click", () => this.addTab());
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "tpll-icon";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove current tab");
        const canRemove = this.canRemoveTab(active);
        remove.disabled = !canRemove;
        remove.title = canRemove
            ? "Remove the current empty tab"
            : active === ACTIVE_TAB
                ? "The Active tab is fixed"
                : this.getRealTabs().length <= 1
                    ? "At least one tab must exist"
                    : "Move or remove the rows first";
        remove.addEventListener("click", () => this.removeTab(active));
        const current = tabs.find((tab) => tab.id === active);
        const count = this.countRows(active);
        panel.textContent = `Showing ${count} LoRA row${count === 1 ? "" : "s"} in ${current?.name ?? "Active"}.`;
        const bar = document.createElement("div");
        bar.className = "tpll-bar";
        bar.setAttribute("role", "toolbar");
        bar.setAttribute("aria-label", "LoRA tabs");
        bar.append(tablist, add, remove);
        el.replaceChildren(this.buildFolderRow(), bar, panel);
        if (hadTabFocus)
            tablist.querySelector(`[data-tab-id="${active}"]`)?.focus();
    }
    buildFolderRow() {
        const row = document.createElement("div");
        row.className = "tpll-filter";
        const input = document.createElement("input");
        input.type = "text";
        input.className = "tpll-folder";
        input.placeholder = "path prefix";
        input.spellcheck = false;
        input.setAttribute("aria-label", "Filter the LoRA list by path prefix");
        input.value = this.getFolderFilter();
        input.title = "Only LoRAs whose path inside the loras folder starts with this text can be added. Empty means the whole folder.";
        input.addEventListener("input", () => {
            this.setFolderFilter(input.value);
        });
        input.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                input.value = "";
                this.setFolderFilter("");
            }
        });
        input.addEventListener("blur", () => {
            this.setFolderFilter(input.value);
        });
        const count = document.createElement("span");
        count.className = "tpll-count";
        row.append(input, count);
        // The count is filled by updateFolderCount once the list is known.
        queueMicrotask(() => this.updateFolderCount());
        return row;
    }
    getFolderFilter() {
        return String(this.properties?.[PROP_FOLDER] ?? "");
    }
    setFolderFilter(value) {
        const clean = String(value ?? "");
        if (this.properties[PROP_FOLDER] === clean)
            return;
        this.properties[PROP_FOLDER] = clean;
        this.updateFolderCount();
        this.setDirtyCanvas(true, true);
    }
    static normalizePath(name) {
        return String(name ?? "").replace(/\\/g, "/").toLowerCase();
    }
    folderMatches(name) {
        const folder = TabbedPowerLoraLoader.normalizePath(this.getFolderFilter()).replace(/^\/+/, "").trim();
        if (!folder)
            return true;
        return TabbedPowerLoraLoader.normalizePath(name).startsWith(folder);
    }
    usedLoras(exceptName) {
        const used = new Set();
        for (const widget of this.getLoraWidgets()) {
            const name = widget.value?.lora;
            if (typeof name !== "string" || !name)
                continue;
            if (exceptName && name === exceptName)
                continue;
            used.add(TabbedPowerLoraLoader.normalizePath(name));
        }
        return used;
    }
    loraExists(name) {
        if (!name)
            return false;
        const needle = TabbedPowerLoraLoader.normalizePath(name);
        return this.getLoraWidgets().some((w) => TabbedPowerLoraLoader.normalizePath(w.value?.lora) === needle);
    }
    async refreshLoraCache() {
        try {
            const details = await rgthreeApi.getLoras();
            this.__loraList = (details || []).map((l) => l.file);
        }
        catch {
            this.__loraList = this.__loraList || [];
        }
        this.updateFolderCount();
    }
    updateFolderCount() {
        const el = this.__tabBarElement;
        if (!el)
            return;
        const slot = el.querySelector(".tpll-count");
        if (!slot)
            return;
        const all = this.__loraList;
        if (!Array.isArray(all) || !all.length) {
            slot.textContent = "";
            return;
        }
        const used = this.usedLoras();
        const inFolder = all.filter((name) => this.folderMatches(name));
        const free = inFolder.filter((name) => !used.has(TabbedPowerLoraLoader.normalizePath(name))).length;
        slot.textContent = `${free}/${inFolder.length}`;
        slot.title = `${free} of ${inFolder.length} LoRAs under this prefix are not added yet (${all.length} total).`;
    }
    onTabKeyDown(event, id) {
        const tabs = [{ id: ACTIVE_TAB }, ...this.getRealTabs()];
        const index = tabs.findIndex((tab) => tab.id === id);
        if (index < 0)
            return;
        let next = null;
        if (event.key === "ArrowLeft")
            next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (event.key === "ArrowRight")
            next = tabs[(index + 1) % tabs.length];
        else if (event.key === "Home")
            next = tabs[0];
        else if (event.key === "End")
            next = tabs[tabs.length - 1];
        else if (event.key === "F2" && id !== ACTIVE_TAB) {
            event.preventDefault();
            this.startRenameTab(id);
            return;
        }
        else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.setActiveTab(id);
            return;
        }
        if (!next)
            return;
        event.preventDefault();
        this.setActiveTab(next.id);
        requestAnimationFrame(() => {
            this.__tabBarElement?.querySelector(`[data-tab-id="${next.id}"]`)?.focus();
        });
    }
    setActiveTab(id) {
        if (id !== ACTIVE_TAB && !this.isRealTab(id))
            return;
        if (id !== ACTIVE_TAB)
            this.__lastRealTab = id;
        this.properties[PROP_ACTIVE_TAB] = id;
        this.refreshTabVisibility();
    }
    applyRowVisibility(widget, visible) {
        if (!widget.__tabOriginalDraw) {
            widget.__tabOriginalDraw = widget.draw;
            widget.__tabOriginalMouse = widget.mouse;
        }
        widget.__tabHidden = !visible;
        /* The row geometry is published once at registration, so overriding
         * computeSize alone leaves an empty row. The visibility flag is the
         * mechanism both renderers re-read. */
        widget.hidden = !visible;
        if (visible) {
            widget.draw = widget.__tabOriginalDraw;
            widget.mouse = widget.__tabOriginalMouse;
            delete widget.computeSize;
            widget.last_y = 0;
        }
        else {
            widget.draw = () => { };
            widget.mouse = () => false;
            widget.computeSize = () => [0, 0];
            widget.last_y = -100000;
        }
    }
    refreshTabVisibility() {
        const active = this.getActiveTabId();
        for (const widget of this.getLoraWidgets()) {
            if (!this.isRealTab(widget.value?.tab))
                widget.value.tab = this.firstRealTabId();
            const visible = active === ACTIVE_TAB ? widget.value?.on === true : widget.value?.tab === active;
            this.applyRowVisibility(widget, visible);
        }
        this.renderTabs();
        this.ensureTabWidth();
        this.syncNodeHeight();
        this.setDirtyCanvas(true, true);
    }
    ensureTabWidth() {
        const wanted = this.requiredTabWidth();
        if ((this.size?.[0] ?? 0) < wanted)
            this.setSize([wanted, this.size?.[1] ?? 120]);
    }
    requiredTabWidth() {
        const cells = Math.min(this.getRealTabs().length + 1, CELLS_PER_ROW);
        return Math.max(330, cells * 64 + 56);
    }
    tabRows() {
        return Math.min(2, Math.ceil((this.getRealTabs().length + 1) / CELLS_PER_ROW));
    }
    stripHeight() {
        return TAB_STRIP_BASE + (this.tabRows() - 1) * TAB_ROW_EXTRA;
    }
    syncNodeHeight() {
        try {
            const width = this.size?.[0] ?? 320;
            const height = this.computeSize()[1];
            if (Number.isFinite(height))
                this.setSize([width, Math.max(height, 80)]);
        }
        catch {
            /* geometry can lag one frame during load */
        }
    }
    addTab() {
        const tabs = this.getRealTabs();
        if (tabs.length >= MAX_REAL_TABS)
            return;
        const label = this.nextTabLabel();
        let id;
        do {
            id = `tab_${this.properties[PROP_NEXT_TAB_ID]++}`;
        } while (this.isRealTab(id));
        tabs.push({ id, name: label });
        this.__lastRealTab = id;
        this.properties[PROP_ACTIVE_TAB] = id;
        this.refreshTabVisibility();
        requestAnimationFrame(() => this.startRenameTab(id));
    }
    /**
     * A new tab is an unnamed thing, so it is called "New Tab", not "Tab3".
     * Numbered names pretended to be an order the user had not chosen, and the
     * search for the lowest free one handed back names they had already spent.
     */
    nextTabLabel() {
        const taken = new Set(this.getRealTabs().map((tab) => tab.name));
        if (!taken.has("New Tab"))
            return "New Tab";
        for (let n = 2; n <= MAX_REAL_TABS + 1; n++) {
            const label = `New Tab ${n}`;
            if (!taken.has(label))
                return label;
        }
        return `New Tab ${this.getRealTabs().length + 1}`.slice(0, 10);
    }
    canRemoveTab(id) {
        if (id === ACTIVE_TAB)
            return false;
        if (this.getRealTabs().length <= 1)
            return false;
        return this.countRows(id) === 0;
    }
    removeTab(id) {
        if (!this.canRemoveTab(id))
            return;
        const tabs = this.getRealTabs();
        const index = tabs.findIndex((tab) => tab.id === id);
        if (index < 0)
            return;
        const wasActive = this.getActiveTabId() === id;
        tabs.splice(index, 1);
        if (wasActive) {
            const fallback = tabs[Math.max(0, index - 1)] ?? tabs[0];
            this.properties[PROP_ACTIVE_TAB] = fallback.id;
            this.__lastRealTab = fallback.id;
        }
        this.refreshTabVisibility();
    }
    renameTab(id, name) {
        const tab = this.getRealTabs().find((t) => t.id === id);
        if (!tab)
            return;
        const clean = normalizeTabName(name);
        if (!clean)
            return;
        tab.name = clean;
        this.renderTabs();
    }
    startRenameTab(id) {
        const el = this.__tabBarElement;
        if (!el)
            return;
        const button = el.querySelector(`[data-tab-id="${id}"]`);
        const tab = this.getRealTabs().find((t) => t.id === id);
        if (!button || !tab)
            return;
        const input = document.createElement("input");
        input.type = "text";
        input.className = "tpll-rename";
        input.maxLength = 10;
        input.value = tab.name;
        input.setAttribute("aria-label", "Tab name");
        let done = false;
        const finish = (commit) => {
            if (done)
                return;
            done = true;
            if (commit)
                this.renameTab(id, input.value);
            input.remove();
            this.renderTabs();
            const next = this.__tabBarElement?.querySelector(`[data-tab-id="${id}"]`);
            next?.focus();
        };
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                finish(true);
            }
            else if (event.key === "Escape") {
                event.preventDefault();
                finish(false);
            }
        });
        input.addEventListener("blur", () => finish(true));
        button.replaceWith(input);
        input.focus();
        input.select();
    }
    moveRowToTab(widget, tabId) {
        if (!this.isRealTab(tabId))
            return;
        widget.value.tab = tabId;
        this.refreshTabVisibility();
    }
    /**
     * Sorts a tab's rows by lora name, ascending, inside the slots those rows
     * already occupy. Other tabs keep their own slots, so the global order and
     * the prompt stay stable.
     */
    sortTab(tabId) {
        const belongs = (widget) => {
            if (!widget.name?.startsWith("lora_"))
                return false;
            return tabId === ACTIVE_TAB || widget.value?.tab === tabId;
        };
        const slots = [];
        (this.widgets || []).forEach((widget, index) => {
            if (belongs(widget))
                slots.push(index);
        });
        if (slots.length < 2)
            return;
        const rows = slots.map((index) => this.widgets[index]);
        const sorted = [...rows].sort((a, b) => {
            const an = String(a.value?.lora || "");
            const bn = String(b.value?.lora || "");
            if (!an && bn)
                return 1;
            if (an && !bn)
                return -1;
            return an.localeCompare(bn, undefined, { sensitivity: "base", numeric: true });
        });
        const next = [...this.widgets];
        slots.forEach((slot, i) => {
            next[slot] = sorted[i];
        });
        this.widgets.splice(0, this.widgets.length, ...next);
        this.refreshTabVisibility();
    }
    configureFromApiJson(fullApiJson) {
        var _c, _d;
        if (this.id == null) {
            const [n, v] = this.logger.errorParts("Cannot load from API JSON without node id.");
            (_c = console[n]) === null || _c === void 0 ? void 0 : _c.call(console, ...v);
            return;
        }
        const nodeData = fullApiJson[this.id] || fullApiJson[String(this.id)] || fullApiJson[Number(this.id)];
        if (nodeData == null) {
            const [n, v] = this.logger.errorParts(`No node found in API JSON for node id ${this.id}.`);
            (_d = console[n]) === null || _d === void 0 ? void 0 : _d.call(console, ...v);
            return;
        }
        this.configure({
            widgets_values: Object.values(nodeData.inputs).filter((input) => typeof (input === null || input === void 0 ? void 0 : input["lora"]) === "string"),
        });
    }
    configure(info) {
        var _c;
        while ((_c = this.widgets) === null || _c === void 0 ? void 0 : _c.length)
            this.removeWidget(0);
        this.widgetButtonSpacer = null;
        this.__tabWidget = null;
        if (info.id != null) {
            super.configure(info);
        }
        this.__tabs = normalizeTabs(this.properties[PROP_TABS]);
        this.properties[PROP_TABS] = this.__tabs;
        this.properties[PROP_NEXT_TAB_ID] = this.deriveNextTabId();
        this.properties[PROP_ACTIVE_TAB] = this.getActiveTabId();
        this.__lastRealTab = this.firstRealTabId();
        this._tempWidth = this.size[0];
        this._tempHeight = this.size[1];
        for (const widgetValue of info.widgets_values || []) {
            if ((widgetValue === null || widgetValue === void 0 ? void 0 : widgetValue.lora) !== undefined) {
                const widget = this.addNewLoraWidget();
                const tab = this.isRealTab(widgetValue.tab) ? widgetValue.tab : this.firstRealTabId();
                widget.value = { ...widgetValue, tab };
            }
        }
        this.addNonLoraWidgets();
        this.applyComfyClassAlias();
        this.refreshTabVisibility();
        this.refreshLoraCache();
        this.size[0] = Math.max(this._tempWidth, this.requiredTabWidth());
        this.size[1] = Math.max(this._tempHeight, this.computeSize()[1]);
    }
    onNodeCreated() {
        var _c;
        (_c = super.onNodeCreated) === null || _c === void 0 ? void 0 : _c.call(this);
        this.addNonLoraWidgets();
        this.applyComfyClassAlias();
        this.refreshTabVisibility();
        this.refreshLoraCache();
        const computed = this.computeSize();
        this.size = this.size || [0, 0];
        this.size[0] = Math.max(this.size[0], computed[0]);
        this.size[1] = Math.max(this.size[1], computed[1]);
        this.setDirtyCanvas(true, true);
    }
    addNewLoraWidget(lora) {
        this.loraWidgetsCounter++;
        const widget = this.addCustomWidget(new PowerLoraLoaderWidget("lora_" + this.loraWidgetsCounter));
        widget.value.tab = this.getTargetTab();
        if (lora)
            widget.setLora(lora);
        if (this.widgetButtonSpacer) {
            moveArrayItem(this.widgets, widget, this.widgets.indexOf(this.widgetButtonSpacer));
        }
        return widget;
    }
    addNonLoraWidgets() {
        this.ensureTabBarWidget();
        moveArrayItem(this.widgets, this.addCustomWidget(new RgthreeDividerWidget({ marginTop: 4, marginBottom: 0, thickness: 0 })), 1);
        moveArrayItem(this.widgets, this.addCustomWidget(new PowerLoraLoaderHeaderWidget()), 2);
        this.widgetButtonSpacer = this.addCustomWidget(new RgthreeDividerWidget({ marginTop: 4, marginBottom: 0, thickness: 0 }));
        this.addCustomWidget(new RgthreeBetterButtonWidget("➕ Add Lora", (event, pos, node) => {
            this.showLoraChooser(event, (value) => {
                var _c;
                if (value.includes("Power Lora Chooser")) {
                }
                else if (value !== "NONE") {
                    if (this.loraExists(value)) {
                        new LiteGraph.ContextMenu([{ content: `Already added: ${value}`, disabled: true }], {
                            title: "DUPLICATE",
                            event,
                        });
                        return;
                    }
                    const widget = this.addNewLoraWidget(value);
                    const computed = this.computeSize();
                    const tempHeight = (_c = this._tempHeight) !== null && _c !== void 0 ? _c : 15;
                    this.size[1] = Math.max(tempHeight, computed[1]);
                    // A new row starts switched off, so it would vanish from the
                    // Active view. Follow it into the tab that owns it.
                    if (this.getActiveTabId() === ACTIVE_TAB && widget.value?.tab)
                        this.setActiveTab(widget.value.tab);
                    else
                        this.refreshTabVisibility();
                    this.setDirtyCanvas(true, true);
                }
            });
            return true;
        }));
        this.refreshTabVisibility();
    }
    async showLoraChooser(event, onChoose, keepName) {
        const lorasDetails = await rgthreeApi.getLoras();
        this.__loraList = (lorasDetails || []).map((l) => l.file);
        const used = this.usedLoras(keepName);
        let loras = this.__loraList.filter((l) => this.folderMatches(l) && !used.has(TabbedPowerLoraLoader.normalizePath(l)));
        this.updateFolderCount();
        if (!loras.length) {
            new LiteGraph.ContextMenu([{ content: "Nothing left to add", disabled: true }], {
                title: this.getFolderFilter() ? "FILTER IS EMPTY" : "ALL LORAS IN USE",
                event,
            });
            return;
        }
        let prefix = "";
        if (this.properties[PROP_LABEL_LORA_MATCH]) {
            const rgx = new RegExp(this.properties[PROP_LABEL_LORA_MATCH]);
            loras = loras.filter((l) => l.match(rgx));
            if (loras[0]) {
                prefix = loras[0];
                for (const lora of loras) {
                    let similar = "";
                    let i = 0;
                    while (prefix[i] && prefix[i] === lora[i]) {
                        similar += prefix[i++];
                    }
                    prefix = similar;
                    if (!prefix)
                        break;
                }
                if (prefix) {
                    loras = loras.map((l) => l.replace(prefix, ""));
                }
            }
        }
        showLoraChooser(event, (value) => {
            if (typeof value === "string") {
                onChoose(prefix + value);
            }
            this.setDirtyCanvas(true, true);
        }, null, [...loras]);
    }
    getSlotInPosition(canvasX, canvasY) {
        var _c;
        const slot = super.getSlotInPosition(canvasX, canvasY);
        if (!slot) {
            let lastWidget = null;
            for (const widget of this.widgets) {
                if (widget.__tabHidden)
                    continue;
                if (widget.last_y == null)
                    return;
                if (canvasY > this.pos[1] + widget.last_y) {
                    lastWidget = widget;
                    continue;
                }
                break;
            }
            if ((_c = lastWidget === null || lastWidget === void 0 ? void 0 : lastWidget.name) === null || _c === void 0 ? void 0 : _c.startsWith("lora_")) {
                return { widget: lastWidget, output: { type: "LORA WIDGET" } };
            }
        }
        return slot;
    }
    getSlotMenuOptions(slot) {
        var _c, _d, _e, _f, _g, _h;
        if ((_d = (_c = slot === null || slot === void 0 ? void 0 : slot.widget) === null || _c === void 0 ? void 0 : _c.name) === null || _d === void 0 ? void 0 : _d.startsWith("lora_")) {
            const widget = slot.widget;
            const visible = this.getVisibleLoraWidgets();
            const visibleIndex = visible.indexOf(widget);
            const canMoveUp = visibleIndex > 0;
            const canMoveDown = visibleIndex >= 0 && visibleIndex < visible.length - 1;
            const moveToTabItems = this.getRealTabs().map((tab) => ({
                content: `${widget.value?.tab === tab.id ? "✓ " : ""}${tab.name}`,
                disabled: widget.value?.tab === tab.id,
                callback: () => this.moveRowToTab(widget, tab.id),
            }));
            const menuItems = [
                {
                    content: `ℹ️ Show Info`,
                    callback: () => {
                        widget.showLoraInfoDialog();
                    },
                },
                null,
                {
                    content: `${widget.value.on ? "⚫" : "🟢"} Toggle ${widget.value.on ? "Off" : "On"}`,
                    callback: () => {
                        widget.value.on = !widget.value.on;
                        this.refreshTabVisibility();
                    },
                },
                {
                    content: widget.value.locked
                        ? "\uD83D\uDD13 Unlock strength"
                        : "\uD83D\uDD12 Lock strength",
                    tooltip: "Blocks the arrows, the drag, and the value prompt on this row",
                    callback: () => {
                        widget.value.locked = !widget.value.locked;
                        this.setDirtyCanvas(true, true);
                    },
                },
                {
                    content: "📁 Move to tab...",
                    callback: () => {
                        new LiteGraph.ContextMenu(moveToTabItems, {
                            title: "MOVE TO TAB",
                            event: rgthree.lastCanvasMouseEvent,
                        });
                    },
                },
                {
                    content: `⬆️ Move Up`,
                    disabled: !canMoveUp,
                    callback: () => {
                        const target = visible[visibleIndex - 1];
                        moveArrayItem(this.widgets, widget, this.widgets.indexOf(target));
                        this.refreshTabVisibility();
                    },
                },
                {
                    content: `⬇️ Move Down`,
                    disabled: !canMoveDown,
                    callback: () => {
                        const target = visible[visibleIndex + 1];
                        moveArrayItem(this.widgets, widget, this.widgets.indexOf(target));
                        this.refreshTabVisibility();
                    },
                },
                {
                    content: `🗑️ Remove`,
                    callback: () => {
                        removeArrayItem(this.widgets, widget);
                        this.refreshTabVisibility();
                    },
                },
            ];
            new LiteGraph.ContextMenu(menuItems, {
                title: "LORA WIDGET",
                event: rgthree.lastCanvasMouseEvent,
            });
            return undefined;
        }
        return this.defaultGetSlotMenuOptions(slot);
    }
    refreshComboInNode(defs) {
        rgthreeApi.getLoras(true);
    }
    hasLoraWidgets() {
        var _c;
        return !!((_c = this.widgets) === null || _c === void 0 ? void 0 : _c.find((w) => { var _c; return (_c = w.name) === null || _c === void 0 ? void 0 : _c.startsWith("lora_"); }));
    }
    allLorasState() {
        var _c, _d, _e;
        let allOn = true;
        let allOff = true;
        for (const widget of this.widgets) {
            if ((_c = widget.name) === null || _c === void 0 ? void 0 : _c.startsWith("lora_")) {
                const on = (_d = widget.value) === null || _d === void 0 ? void 0 : _d.on;
                allOn = allOn && on === true;
                allOff = allOff && on === false;
                if (!allOn && !allOff) {
                    return null;
                }
            }
        }
        return allOn && ((_e = this.widgets) === null || _e === void 0 ? void 0 : _e.length) ? true : false;
    }
    toggleAllLoras() {
        var _c, _d;
        const allOn = this.allLorasState();
        const toggledTo = !allOn ? true : false;
        for (const widget of this.widgets) {
            if (((_c = widget.name) === null || _c === void 0 ? void 0 : _c.startsWith("lora_")) && ((_d = widget.value) === null || _d === void 0 ? void 0 : _d.on) != null) {
                widget.value.on = toggledTo;
            }
        }
    }
    static setUp(comfyClass, nodeData) {
        RgthreeBaseServerNode.registerForOverride(comfyClass, nodeData, NODE_CLASS);
    }
    static onRegisteredForOverride(comfyClass, ctxClass) {
        addConnectionLayoutSupport(NODE_CLASS, app, [
            ["Left", "Right"],
            ["Right", "Left"],
        ]);
        setTimeout(() => {
            NODE_CLASS.category = comfyClass.category;
        });
    }
    getHelp() {
        return `
      <p>
        The ${this.type.replace("(rgthree)", "")} is the Power Lora Loader with a tab strip.
        Rows keep the original behavior; tabs only change which rows you see.
      </p>
      <ul>
        <li><p>
          Add as many Lora's as you would like by clicking the "+ Add Lora" button.
          There's no real limit! New rows arrive switched <strong>Off</strong>, and the
          node switches to the tab that owns them so you can see what you just added.
        </p></li>
        <li><p>
          The fixed <code>Active</code> tab shows only rows switched On. It is always first
          and cannot be renamed or removed. Add up to thirteen real tabs with <code>+</code>;
          a new tab arrives as <em>New Tab</em> (numbered only if you leave several unnamed)
          with its name already open for typing, and the tab row wraps to a second line once
          Active plus the real tabs pass seven cells, folding back when you remove them.
          Double-click a tab or press F2 to rename it (10 characters). Remove a tab with
          <code>×</code> only when it has no rows, and never remove the last real tab.
          Right-click a tab for <em>Sort A-Z</em>, which orders that tab's rows by file name
          inside the slots they already hold.
        </p></li>
        <li><p>
          The text field above the tabs filters the <em>Choose a lora</em> list by path prefix,
          relative to the <code>loras</code> folder. Empty means everything; <code>K2T/Painters</code>
          keeps that subtree, and <code>MOSS</code> will not pull in <code>K2T/Moss People</code>.
          The count beside it reads <code>free/matching</code>, that is, how many of the matches
          are not added yet. It is saved with the node and never reaches the prompt.
        </p></li>
        <li><p>
          Each row carries a small padlock beside the info icon. Green means the strength is
          editable; red means the arrows, the drag, and the value prompt are all dead, so a
          tuned weight cannot be nudged off by accident. Right-click offers the same toggle.
          The lock state is UI only and never reaches the prompt.
        </p></li>
        <li><p>
          LoRAs already present in the node are hidden from the chooser, so the same file
          cannot be added twice. When you change an existing row's LoRA, that row's own file
          stays selectable.
        </p></li>
        <li><p>
          Right-click on a Lora widget for special options to move the lora up or down
          (no image effect, only presentational), toggle it on/off, lock or unlock its
          strength, move it to another tab, or delete the row all together.
        </p></li>
        <li>
          <p>
            <strong>Properties.</strong> You can change the following properties (by right-clicking
            on the node, and select "Properties" or "Properties Panel" from the menu):
          </p>
          <ul>
            <li><p>
              <code>${PROP_LABEL_SHOW_STRENGTHS}</code> - Change between showing a single, simple
              strength (which will be used for both model and clip), or a more advanced view with
              both model and clip strengths being modifiable.
            </p></li>
          </ul>
        </li>
      </ul>`;
    }
}
TabbedPowerLoraLoader.title = NODE_TITLE;
TabbedPowerLoraLoader.type = NODE_TYPE;
TabbedPowerLoraLoader.comfyClass = NODE_TYPE;
TabbedPowerLoraLoader[PROP_LABEL_SHOW_STRENGTHS_STATIC] = {
    type: "combo",
    values: [PROP_VALUE_SHOW_STRENGTHS_SINGLE, PROP_VALUE_SHOW_STRENGTHS_SEPARATE],
};
TabbedPowerLoraLoader[PROP_LABEL_LORA_MATCH_STATIC] = {
    type: "string",
};
class PowerLoraLoaderHeaderWidget extends RgthreeBaseWidget {
    constructor(name = "PowerLoraLoaderHeaderWidget") {
        super(name);
        this.value = { type: "PowerLoraLoaderHeaderWidget" };
        this.type = "custom";
        this.showModelAndClip = null;
    }
    draw(ctx, node, w, posY, height) {
        if (!node.hasLoraWidgets()) {
            return;
        }
        this.showModelAndClip =
            node.properties[PROP_LABEL_SHOW_STRENGTHS] === PROP_VALUE_SHOW_STRENGTHS_SEPARATE;
        const margin = 10;
        const innerMargin = margin * 0.33;
        const lowQuality = isLowQuality();
        posY += 2;
        const midY = posY + height * 0.5;
        let posX = 10;
        ctx.save();
        if (!lowQuality) {
            ctx.globalAlpha = app.canvas.editor_alpha * 0.55;
            ctx.fillStyle = LiteGraph.WIDGET_TEXT_COLOR;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText("On", posX, midY);
            let rposX = node.size[0] - margin - innerMargin - innerMargin;
            ctx.textAlign = "center";
            ctx.fillText(this.showModelAndClip ? "Clip" : "Strength", rposX - drawNumberWidgetPart.WIDTH_TOTAL / 2, midY);
            if (this.showModelAndClip) {
                rposX = rposX - drawNumberWidgetPart.WIDTH_TOTAL - innerMargin * 2;
                ctx.fillText("Model", rposX - drawNumberWidgetPart.WIDTH_TOTAL / 2, midY);
            }
        }
        ctx.restore();
    }
}
const DEFAULT_LORA_WIDGET_DATA = {
    on: false,
    lora: null,
    strength: 1,
    strengthTwo: null,
    tab: null,
    locked: false,
};
class PowerLoraLoaderWidget extends RgthreeBaseWidget {
    constructor(name) {
        super(name);
        this.type = "custom";
        this.haveMouseMovedStrength = false;
        this.loraInfoPromise = null;
        this.loraInfo = null;
        this.showModelAndClip = null;
        this.hitAreas = {
            toggle: { bounds: [0, 0], onDown: this.onToggleDown },
            lora: { bounds: [0, 0], onClick: this.onLoraClick },
            info: { bounds: [0, 0], onDown: this.onInfoDown },
            strengthDec: { bounds: [0, 0], onClick: this.onStrengthDecDown },
            strengthVal: { bounds: [0, 0], onClick: this.onStrengthValUp },
            strengthInc: { bounds: [0, 0], onClick: this.onStrengthIncDown },
            strengthAny: { bounds: [0, 0], onMove: this.onStrengthAnyMove },
            strengthTwoDec: { bounds: [0, 0], onClick: this.onStrengthTwoDecDown },
            strengthTwoVal: { bounds: [0, 0], onClick: this.onStrengthTwoValUp },
            strengthTwoInc: { bounds: [0, 0], onClick: this.onStrengthTwoIncDown },
            strengthTwoAny: { bounds: [0, 0], onMove: this.onStrengthTwoAnyMove },
            lock: { bounds: [0, 0], onDown: this.onLockDown },
        };
        this._value = {
            on: false,
            lora: null,
            strength: 1,
            strengthTwo: null,
            tab: null,
            locked: false,
        };
    }
    set value(v) {
        this._value = v;
        if (typeof this._value !== "object") {
            this._value = { ...DEFAULT_LORA_WIDGET_DATA };
            if (this.showModelAndClip) {
                this._value.strengthTwo = this._value.strength;
            }
        }
        this.getLoraInfo();
    }
    get value() {
        return this._value;
    }
    setLora(lora) {
        this._value.lora = lora;
        this.getLoraInfo();
    }
    draw(ctx, node, w, posY, height) {
        var _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p;
        var _q, _r, _s, _t;
        let currentShowModelAndClip = node.properties[PROP_LABEL_SHOW_STRENGTHS] === PROP_VALUE_SHOW_STRENGTHS_SEPARATE;
        if (this.showModelAndClip !== currentShowModelAndClip) {
            let oldShowModelAndClip = this.showModelAndClip;
            this.showModelAndClip = currentShowModelAndClip;
            if (this.showModelAndClip) {
                if (oldShowModelAndClip != null) {
                    this.value.strengthTwo = (_q = this.value.strength) !== null && _q !== void 0 ? _q : 1;
                }
            }
            else {
                this.value.strengthTwo = null;
                this.hitAreas.strengthTwoDec.bounds = [0, -1];
                this.hitAreas.strengthTwoVal.bounds = [0, -1];
                this.hitAreas.strengthTwoInc.bounds = [0, -1];
                this.hitAreas.strengthTwoAny.bounds = [0, -1];
            }
        }
        ctx.save();
        const margin = 10;
        const innerMargin = margin * 0.33;
        const lowQuality = isLowQuality();
        const midY = posY + height * 0.5;
        let posX = margin;
        drawRoundedRectangle(ctx, { pos: [posX, posY], size: [node.size[0] - margin * 2, height] });
        this.hitAreas.toggle.bounds = drawTogglePart(ctx, { posX, posY, height, value: this.value.on });
        posX += this.hitAreas.toggle.bounds[1] + innerMargin;
        if (lowQuality) {
            ctx.restore();
            return;
        }
        if (!this.value.on) {
            ctx.globalAlpha = app.canvas.editor_alpha * 0.4;
        }
        ctx.fillStyle = LiteGraph.WIDGET_TEXT_COLOR;
        let rposX = node.size[0] - margin - innerMargin - innerMargin;
        const strengthValue = this.showModelAndClip
            ? ((_r = this.value.strengthTwo) !== null && _r !== void 0 ? _r : 1)
            : ((_s = this.value.strength) !== null && _s !== void 0 ? _s : 1);
        let textColor = undefined;
        if (((_c = this.loraInfo) === null || _c === void 0 ? void 0 : _c.strengthMax) != null && strengthValue > ((_d = this.loraInfo) === null || _d === void 0 ? void 0 : _d.strengthMax)) {
            textColor = "#c66";
        }
        else if (((_e = this.loraInfo) === null || _e === void 0 ? void 0 : _e.strengthMin) != null && strengthValue < ((_f = this.loraInfo) === null || _f === void 0 ? void 0 : _f.strengthMin)) {
            textColor = "#c66";
        }
        const baseAlpha = ctx.globalAlpha;
        if (this.value.locked)
            ctx.globalAlpha = baseAlpha * 0.5;
        const [leftArrow, text, rightArrow] = drawNumberWidgetPart(ctx, {
            posX: node.size[0] - margin - innerMargin - innerMargin,
            posY,
            height,
            value: strengthValue,
            direction: -1,
            textColor,
        });
        this.hitAreas.strengthDec.bounds = leftArrow;
        this.hitAreas.strengthVal.bounds = text;
        this.hitAreas.strengthInc.bounds = rightArrow;
        this.hitAreas.strengthAny.bounds = [leftArrow[0], rightArrow[0] + rightArrow[1] - leftArrow[0]];
        rposX = leftArrow[0] - innerMargin;
        if (this.showModelAndClip) {
            rposX -= innerMargin;
            this.hitAreas.strengthTwoDec.bounds = this.hitAreas.strengthDec.bounds;
            this.hitAreas.strengthTwoVal.bounds = this.hitAreas.strengthVal.bounds;
            this.hitAreas.strengthTwoInc.bounds = this.hitAreas.strengthInc.bounds;
            this.hitAreas.strengthTwoAny.bounds = this.hitAreas.strengthAny.bounds;
            let textColor = undefined;
            if (((_g = this.loraInfo) === null || _g === void 0 ? void 0 : _g.strengthMax) != null && this.value.strength > ((_h = this.loraInfo) === null || _h === void 0 ? void 0 : _h.strengthMax)) {
                textColor = "#c66";
            }
            else if (((_j = this.loraInfo) === null || _j === void 0 ? void 0 : _j.strengthMin) != null &&
                this.value.strength < ((_k = this.loraInfo) === null || _k === void 0 ? void 0 : _k.strengthMin)) {
                textColor = "#c66";
            }
            const [leftArrow, text, rightArrow] = drawNumberWidgetPart(ctx, {
                posX: rposX,
                posY,
                height,
                value: (_t = this.value.strength) !== null && _t !== void 0 ? _t : 1,
                direction: -1,
                textColor,
            });
            this.hitAreas.strengthDec.bounds = leftArrow;
            this.hitAreas.strengthVal.bounds = text;
            this.hitAreas.strengthInc.bounds = rightArrow;
            this.hitAreas.strengthAny.bounds = [
                leftArrow[0],
                rightArrow[0] + rightArrow[1] - leftArrow[0],
            ];
            rposX = leftArrow[0] - innerMargin;
        }
        ctx.globalAlpha = baseAlpha;
        const infoIconSize = height * 0.66;
        const infoWidth = infoIconSize + innerMargin + innerMargin;
        if (CONFIG_SERVICE.getConfigValue("nodes.power_lora_loader.show_info_badge")) {
            rposX -= innerMargin;
            drawInfoIcon(ctx, rposX - infoIconSize, posY + (height - infoIconSize) / 2, infoIconSize, ((_m = (_l = this.loraInfo) === null || _l === void 0 ? void 0 : _l.raw) === null || _m === void 0 ? void 0 : _m.civitai) ? "FILLED" : ((_o = this.loraInfo) === null || _o === void 0 ? void 0 : _o.hasInfoFile) ? "OUTLINED" : "GRAYED");
            this.hitAreas.info.bounds = [rposX - infoIconSize, infoWidth];
            rposX = rposX - infoIconSize - innerMargin;
        }
        else {
            this.hitAreas.info.bounds = [0, 0];
        }
        const lockSize = height * 0.66;
        const lockWidth = lockSize + innerMargin + innerMargin;
        rposX -= innerMargin;
        this.drawLockIcon(ctx, rposX - lockSize, posY + (height - lockSize) / 2, lockSize);
        this.hitAreas.lock.bounds = [rposX - lockSize, lockWidth];
        rposX = rposX - lockSize - innerMargin;
        const loraWidth = rposX - posX;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const loraLabel = String(((_p = this.value) === null || _p === void 0 ? void 0 : _p.lora) || "None");
        ctx.fillText(fitString(ctx, loraLabel, loraWidth), posX, midY);
        this.hitAreas.lora.bounds = [posX, loraWidth];
        posX += loraWidth + innerMargin;
        ctx.globalAlpha = app.canvas.editor_alpha;
        ctx.restore();
    }
    serializeValue(node, index) {
        var _c;
        const v = { ...this.value };
        delete v.tab;
        delete v.locked;
        if (!this.showModelAndClip) {
            delete v.strengthTwo;
        }
        else {
            this.value.strengthTwo = (_c = this.value.strengthTwo) !== null && _c !== void 0 ? _c : 1;
            v.strengthTwo = this.value.strengthTwo;
        }
        return v;
    }
    onToggleDown(event, pos, node) {
        this.value.on = !this.value.on;
        node?.refreshTabVisibility?.();
        this.cancelMouseDown();
        return true;
    }
    onLockDown(event, pos, node) {
        this.value.locked = !this.value.locked;
        this.cancelMouseDown();
        node?.setDirtyCanvas?.(true, true);
        return true;
    }
    /**
     * A padlock that answers one question: may the pointer touch the strength?
     * Green is free, red is sealed. The body is filled either way so the state
     * reads without relying on colour alone: unlocked shows an open shackle.
     */
    drawLockIcon(ctx, x, y, size) {
        const locked = !!this.value.locked;
        const color = locked ? "#c9524f" : "#4fbf6a";
        const bodyW = size * 0.8;
        const bodyH = size * 0.58;
        const bx = x + (size - bodyW) / 2;
        const by = y + size - bodyH;
        ctx.save();
        ctx.globalAlpha = app.canvas.editor_alpha;
        ctx.lineWidth = Math.max(1.2, size * 0.13);
        ctx.strokeStyle = color;
        ctx.beginPath();
        if (locked) {
            ctx.arc(bx + bodyW / 2, by, bodyW * 0.3, Math.PI, 0);
        }
        else {
            ctx.arc(bx + bodyW * 0.35, by - size * 0.06, bodyW * 0.3, Math.PI * 0.9, Math.PI * 0.1, true);
        }
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        if (ctx.roundRect) {
            ctx.roundRect(bx, by, bodyW, bodyH, Math.max(1, size * 0.12));
        }
        else {
            ctx.rect(bx, by, bodyW, bodyH);
        }
        ctx.fill();
        ctx.restore();
    }
    onInfoDown(event, pos, node) {
        this.showLoraInfoDialog();
    }
    onLoraClick(event, pos, node) {
        node.showLoraChooser(event, (value) => {
            this.value.lora = value;
            this.loraInfo = null;
            this.getLoraInfo();
        }, this.value.lora);
        this.cancelMouseDown();
    }
    onStrengthDecDown(event, pos, node) {
        this.stepStrength(-1, false);
    }
    onStrengthIncDown(event, pos, node) {
        this.stepStrength(1, false);
    }
    onStrengthTwoDecDown(event, pos, node) {
        this.stepStrength(-1, true);
    }
    onStrengthTwoIncDown(event, pos, node) {
        this.stepStrength(1, true);
    }
    onStrengthAnyMove(event, pos, node) {
        this.doOnStrengthAnyMove(event, false);
    }
    onStrengthTwoAnyMove(event, pos, node) {
        this.doOnStrengthAnyMove(event, true);
    }
    doOnStrengthAnyMove(event, isTwo = false) {
        var _c;
        if (this.value.locked)
            return;
        if (event.deltaX) {
            let prop = isTwo ? "strengthTwo" : "strength";
            this.haveMouseMovedStrength = true;
            this.value[prop] = ((_c = this.value[prop]) !== null && _c !== void 0 ? _c : 1) + event.deltaX * 0.05;
        }
    }
    onStrengthValUp(event, pos, node) {
        this.doOnStrengthValUp(event, false);
    }
    onStrengthTwoValUp(event, pos, node) {
        this.doOnStrengthValUp(event, true);
    }
    doOnStrengthValUp(event, isTwo = false) {
        if (this.haveMouseMovedStrength)
            return;
        if (this.value.locked)
            return;
        let prop = isTwo ? "strengthTwo" : "strength";
        const canvas = app.canvas;
        canvas.prompt("Value", this.value[prop], (v) => (this.value[prop] = Number(v)), event);
    }
    onMouseUp(event, pos, node) {
        super.onMouseUp(event, pos, node);
        this.haveMouseMovedStrength = false;
    }
    showLoraInfoDialog() {
        if (!this.value.lora || this.value.lora === "None") {
            return;
        }
        const infoDialog = new RgthreeLoraInfoDialog(this.value.lora).show();
        infoDialog.addEventListener("close", ((e) => {
            if (e.detail.dirty) {
                this.getLoraInfo(true);
            }
        }));
    }
    stepStrength(direction, isTwo = false) {
        var _c;
        if (this.value.locked)
            return;
        let step = 0.05;
        let prop = isTwo ? "strengthTwo" : "strength";
        let strength = ((_c = this.value[prop]) !== null && _c !== void 0 ? _c : 1) + step * direction;
        this.value[prop] = Math.round(strength * 100) / 100;
    }
    getLoraInfo(force = false) {
        if (!this.loraInfoPromise || force == true) {
            let promise;
            if (this.value.lora && this.value.lora != "None") {
                promise = LORA_INFO_SERVICE.getInfo(this.value.lora, force, true);
            }
            else {
                promise = Promise.resolve(null);
            }
            this.loraInfoPromise = promise.then((v) => (this.loraInfo = v));
        }
        return this.loraInfoPromise;
    }
}
const NODE_CLASS = TabbedPowerLoraLoader;
app.registerExtension({
    name: "TabbedPowerLoraLoader",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name === NODE_CLASS.type) {
            NODE_CLASS.setUp(nodeType, nodeData);
        }
    },
});
