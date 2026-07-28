import { TrackedTab } from "./types";

type SelectionListener = (selectedKeys: string[]) => void;

/**
 * Shared multi-selection state for the native horizontal tab strip and the
 * vertical tab sidebar. Zotero itself still owns the single active tab; this
 * store only tracks the additional Edge-style batch selection.
 */
export default class TabSelectionStore {
  private selectedKeys = new Set<string>();
  private anchorKey: string | null = null;
  private listeners = new Set<SelectionListener>();

  public subscribe(listener: SelectionListener): () => void {
    this.listeners.add(listener);
    listener(this.getSelectedKeys());
    return () => this.listeners.delete(listener);
  }

  public destroy(): void {
    this.selectedKeys.clear();
    this.anchorKey = null;
    this.listeners.clear();
  }

  public getSelectedKeys(): string[] {
    return Array.from(this.selectedKeys);
  }

  public setSelectedKeys(keys: Iterable<string>): void {
    const next = new Set(Array.from(keys).filter(Boolean));
    if (this.areEqual(next, this.selectedKeys)) {
      return;
    }
    this.selectedKeys = next;
    this.anchorKey = this.selectedKeys.size
      ? (Array.from(this.selectedKeys).at(-1) ?? null)
      : null;
    this.emit();
  }

  public isSelected(key: string | null): boolean {
    return Boolean(key && this.selectedKeys.has(key));
  }

  public selectOnly(key: string | null): void {
    if (!key) {
      this.clear();
      return;
    }
    const next = new Set([key]);
    const changed = !this.areEqual(next, this.selectedKeys);
    this.selectedKeys = next;
    this.anchorKey = key;
    if (changed) {
      this.emit();
    }
  }

  public toggle(key: string): void {
    const next = new Set(this.selectedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.selectedKeys = next;
    this.anchorKey = key;
    this.emit();
  }

  public selectRange(targetKey: string, orderedKeys: string[]): void {
    const targetIndex = orderedKeys.indexOf(targetKey);
    if (targetIndex < 0) {
      return;
    }
    const anchorIndex = this.anchorKey
      ? orderedKeys.indexOf(this.anchorKey)
      : -1;
    if (anchorIndex < 0) {
      this.selectOnly(targetKey);
      return;
    }

    const start = Math.min(anchorIndex, targetIndex);
    const end = Math.max(anchorIndex, targetIndex);
    this.selectedKeys = new Set(orderedKeys.slice(start, end + 1));
    this.emit();
  }

  public applyPointerSelection(options: {
    key: string;
    orderedKeys: string[];
    toggle: boolean;
    range: boolean;
  }): boolean {
    if (options.range) {
      this.selectRange(options.key, options.orderedKeys);
      return true;
    }
    if (options.toggle) {
      this.toggle(options.key);
      return true;
    }
    this.selectOnly(options.key);
    return false;
  }

  public getEffectiveKeys(targetKey: string): string[] {
    if (this.selectedKeys.size > 1 && this.selectedKeys.has(targetKey)) {
      return this.getSelectedKeys();
    }
    return [targetKey];
  }

  public syncTrackedTabs(tabs: TrackedTab[]): void {
    const openKeys = new Set(
      tabs.filter((tab) => tab.isOpen && tab.tabId).map((tab) => tab.key),
    );
    const next = new Set(
      this.getSelectedKeys().filter((key) => openKeys.has(key)),
    );
    if (this.areEqual(next, this.selectedKeys)) {
      return;
    }
    this.selectedKeys = next;
    if (this.anchorKey && !openKeys.has(this.anchorKey)) {
      this.anchorKey = this.selectedKeys.size
        ? (Array.from(this.selectedKeys).at(-1) ?? null)
        : null;
    }
    this.emit();
  }

  public clear(): void {
    if (!this.selectedKeys.size && !this.anchorKey) {
      return;
    }
    this.selectedKeys.clear();
    this.anchorKey = null;
    this.emit();
  }

  private areEqual(left: Set<string>, right: Set<string>): boolean {
    return (
      left.size === right.size &&
      Array.from(left).every((key) => right.has(key))
    );
  }

  private emit(): void {
    const snapshot = this.getSelectedKeys();
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (error) {
        ztoolkit.log("TabSelectionStore listener failed", error);
      }
    });
  }
}
