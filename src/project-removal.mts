import { readState, writeState } from "./state.mts";

function load(file: string) {
  const names = readState(file);
  if (names === undefined) return new Set<string>();
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string"))
    throw new Error("Invalid hidden project list");
  return new Set<string>(names);
}

function save(file: string, project: string) {
  const hidden = load(file);
  hidden.add(project);
  writeState(file, [...hidden]);
  return hidden;
}

type Item = { project: string };

export class ProjectRemoval {
  private file?: string;
  hidden = new Set<string>();
  pending?: string;
  message = "";

  constructor(file?: string) {
    this.file = file;
    if (file) {
      try {
        this.hidden = load(file);
      } catch {
        this.message = "Cannot read hidden groups";
      }
    }
  }

  refresh(items: Item[]) {
    if (this.pending && items.some((t) => t.project === this.pending)) {
      this.pending = undefined;
      this.message = "Group has tasks. Kept.";
    }
  }

  // The selected row must be an empty header. Lock the prompt to its name,
  // independent of subsequent sorting, scrolling or mouse events.
  handle(key: string, empty: string | undefined, read: () => Item[]) {
    this.message = "";
    if (!this.pending) {
      if (key !== "\x1b[3~") return false;
      if (empty) this.pending = empty;
      else this.message = "Select an empty group (0)";
      return true;
    }
    const project = this.pending;
    this.pending = undefined;
    if (key !== "y" && key !== "Y") return true;
    try {
      if (read().some((t) => t.project === project)) {
        this.message = "Group has tasks. Kept.";
        return true;
      }
    } catch {
      this.message = "Cannot verify. Group kept.";
      return true;
    }
    try {
      if (this.file) this.hidden = save(this.file, project);
      else this.hidden.add(project);
      this.message = "Empty group removed";
    } catch {
      this.message = "Cannot save. Group kept.";
    }
    return true;
  }
}
