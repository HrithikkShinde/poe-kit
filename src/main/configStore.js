import fs from "fs";
import path from "path";

export class ConfigStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        return {};
      }
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  _persist() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
  }

  get(key, defaultValue = undefined) {
    return key in this.data ? this.data[key] : defaultValue;
  }

  set(key, value) {
    this.data = { ...this.data, [key]: value };
    this._persist();
  }

  delete(key) {
    const next = { ...this.data };
    delete next[key];
    this.data = next;
    this._persist();
  }

  getAll() {
    return { ...this.data };
  }
}
