const STORAGE_KEY = "f1-telemetry-slot-colors";

export const DEFAULT_DRIVER_COLORS: Record<string, string> = {
  NOR: "#FF8000",
  VER: "#3671C6",
  LEC: "#E8002D",
  HAM: "#27F4D2",
  RUS: "#64C4FF",
  PIA: "#FF8000",
  SAI: "#ED1131",
  ALO: "#229971",
};

export type SlotColors = { colorA: string; colorB: string };

export function defaultColorForDriver(code: string): string {
  return DEFAULT_DRIVER_COLORS[code] ?? "#aaaaaa";
}

export function loadSlotColors(driverA: string, driverB: string): SlotColors {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SlotColors;
      if (parsed.colorA && parsed.colorB) return parsed;
    }
  } catch {
    /* ignore */
  }
  return {
    colorA: defaultColorForDriver(driverA),
    colorB: defaultColorForDriver(driverB),
  };
}

export function saveSlotColors(colors: SlotColors): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
}
