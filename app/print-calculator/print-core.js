/**
 * Print Calculator core
 * Local-only, dependency-free parser and business logic for a static PWA.
 * Works in modern browsers and Node 20+. No network, upload or code execution.
 */

export const PRINT_CALCULATOR_VERSION = "0.1.1";

export const DEFAULT_SETTINGS = Object.freeze({
  currency: "EUR",
  electricityEurPerKwh: 0.32,
  electricityPreset: "italia-media-stima",
  electricityPresets: Object.freeze([
    Object.freeze({
      id: "italia-media-stima",
      label: "Italia, stima media modificabile",
      eurPerKwh: 0.32,
      source: "Default Print Calculator",
      date: "2026-12-31",
      note: "Stima media per preventivo, non tariffa personale."
    }),
    Object.freeze({
      id: "arera-2026-q4",
      label: "ARERA Q4 2026, riferimento tutto compreso",
      eurPerKwh: 0.4343,
      source: "ARERA, cliente domestico vulnerabile tipo",
      date: "2026-10-01/2026-12-31",
      note: "Prezzo medio tutto compreso, imposte incluse; non costo marginale bolletta."
    })
  ]),
  failureReservePercent: 5,
  marginPercent: 30,
  feePercent: 0,
  vatPercent: 0,
  roundingEur: 0.5,
  laborEnabled: false,
  laborEur: 0,
  packagingEnabled: false,
  packagingEur: 0,
  shippingEur: 0,
  minimumPriceEur: 0
});

export const DEFAULT_PRINTER_PROFILES = Object.freeze([
  Object.freeze({
    id: "bambu-a1-pla",
    name: "Bambu Lab A1 · PLA",
    printerModel: "Bambu Lab A1",
    material: "PLA",
    averageWatts: 110,
    averageWattsRange: Object.freeze([95, 120]),
    purchasePriceEur: 0,
    lifetimeHours: 3000,
    maintenanceEurPerHour: 0.02,
    editable: true,
    source: "Stima iniziale modificabile; preferire misura con presa smart."
  }),
  Object.freeze({
    id: "generic-pla",
    name: "Stampante generica · PLA",
    printerModel: "",
    material: "PLA",
    averageWatts: 110,
    averageWattsRange: Object.freeze([80, 140]),
    purchasePriceEur: 0,
    lifetimeHours: 3000,
    maintenanceEurPerHour: 0.02,
    editable: true,
    source: "Stima iniziale modificabile."
  }),
  Object.freeze({
    id: "generic-petg",
    name: "Stampante generica · PETG",
    printerModel: "",
    material: "PETG",
    averageWatts: 130,
    averageWattsRange: Object.freeze([100, 170]),
    purchasePriceEur: 0,
    lifetimeHours: 3000,
    maintenanceEurPerHour: 0.02,
    editable: true,
    source: "Stima iniziale modificabile."
  }),
  Object.freeze({
    id: "generic-abs-asa",
    name: "Stampante generica · ABS/ASA",
    printerModel: "",
    material: "ABS/ASA",
    averageWatts: 180,
    averageWattsRange: Object.freeze([140, 240]),
    purchasePriceEur: 0,
    lifetimeHours: 3000,
    maintenanceEurPerHour: 0.03,
    editable: true,
    source: "Stima iniziale modificabile; camera riscaldata esclusa se separata."
  })
]);

const DEFAULT_LIMITS = Object.freeze({
  maxFileBytes: 250 * 1024 * 1024,
  maxZipEntries: 512,
  maxZipUncompressedBytes: 600 * 1024 * 1024,
  maxZipCompressionRatio: 200,
  maxTextEntryBytes: 8 * 1024 * 1024,
  maxGcodeHeaderBytes: 2 * 1024 * 1024,
  maxThumbnailBytes: 4 * 1024 * 1024,
  maxPlateGcodeBytes: 64 * 1024 * 1024
});

const MATERIAL_DENSITY_G_CM3 = Object.freeze({
  PLA: 1.24,
  PETG: 1.27,
  ABS: 1.04,
  ASA: 1.07,
  TPU: 1.21,
  PA: 1.14,
  NYLON: 1.14,
  PC: 1.2,
  PVA: 1.23,
  HIPS: 1.04
});

export class PrintCalculatorError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "PrintCalculatorError";
    this.code = code;
    this.details = details;
  }
}

function finiteNumber(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

function positiveNumber(value, fallback = 0) {
  const n = finiteNumber(value, fallback);
  return n > 0 ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

function cleanString(value, max = 300) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

function normalizeMaterial(value) {
  const material = cleanString(value, 60).toUpperCase();
  if (!material) return "";
  if (material.includes("PLA")) return "PLA";
  if (material.includes("PETG") || material.includes("PET-G")) return "PETG";
  if (material.includes("ASA")) return "ASA";
  if (material.includes("ABS")) return "ABS";
  if (material.includes("TPU")) return "TPU";
  if (material.includes("NYLON") || /(^|\s)PA(\d|\s|$)/.test(material)) return "PA";
  if (material.includes("PC")) return "PC";
  return material;
}

function normalizeMaterialBase(value, fallback = "") {
  const raw = cleanString(value, 80);
  if (!raw) return normalizeMaterial(fallback);
  const upper = raw.toUpperCase();
  if (upper === "ALTRO" || upper === "OTHER") return "ALTRO";
  return normalizeMaterial(raw);
}

function normalizeColor(value) {
  const raw = cleanString(value, 40);
  const match = raw.match(/#?([0-9a-f]{6})(?:[0-9a-f]{2})?/i);
  return match ? `#${match[1].toUpperCase()}` : raw;
}

function splitList(value) {
  if (Array.isArray(value)) return value.map((v) => cleanString(v)).filter(Boolean);
  return String(value ?? "")
    .split(/[;,]/)
    .map((v) => cleanString(v))
    .filter(Boolean);
}

function splitNumbers(value) {
  if (Array.isArray(value)) return value.map((v) => finiteNumber(v)).filter((v) => v !== null);
  return String(value ?? "")
    .split(/[;,]/)
    .map((v) => finiteNumber(v.trim()))
    .filter((v) => v !== null);
}

export function parseDurationToSeconds(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value));
  const text = cleanString(value, 120).toLowerCase();
  if (!text) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(text)) return Math.round(finiteNumber(text, 0));

  let seconds = 0;
  let found = false;
  const patterns = [
    [/(\d+(?:[.,]\d+)?)\s*d(?:ays?|giorni?)?\b/, 86400],
    [/(\d+(?:[.,]\d+)?)\s*h(?:ours?|ore?)?\b/, 3600],
    [/(\d+(?:[.,]\d+)?)\s*m(?:in(?:utes?|uti?)?)?\b/, 60],
    [/(\d+(?:[.,]\d+)?)\s*s(?:ec(?:onds?|ondi?)?)?\b/, 1]
  ];
  for (const [pattern, multiplier] of patterns) {
    const match = text.match(pattern);
    if (match) {
      seconds += finiteNumber(match[1], 0) * multiplier;
      found = true;
    }
  }
  if (found) return Math.round(seconds);

  const colon = text.match(/(?:(\d+):)?(\d{1,2}):(\d{2})/);
  if (colon) {
    return Number(colon[1] || 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  }
  return null;
}

export function gramsFromLength({ meters, diameterMm = 1.75, densityGCm3 }) {
  const lengthM = positiveNumber(meters);
  const diameter = positiveNumber(diameterMm, 1.75);
  const density = positiveNumber(densityGCm3);
  if (!lengthM || !density) return null;
  const radiusCm = diameter / 20;
  const volumeCm3 = Math.PI * radiusCm * radiusCm * lengthM * 100;
  return round(volumeCm3 * density, 3);
}

export function metersFromGrams({ grams, diameterMm = 1.75, densityGCm3 }) {
  const weight = positiveNumber(grams);
  const diameter = positiveNumber(diameterMm, 1.75);
  const density = positiveNumber(densityGCm3);
  if (!weight || !density) return null;
  const radiusCm = diameter / 20;
  const gramsPerMeter = Math.PI * radiusCm * radiusCm * 100 * density;
  return round(weight / gramsPerMeter, 3);
}

function decodeXmlEntities(value) {
  return String(value ?? "")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttributes(text) {
  const attrs = {};
  const pattern = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = pattern.exec(text))) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? "");
  }
  return attrs;
}

export function parseBambuSliceInfo(xmlText) {
  const xml = String(xmlText ?? "");
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new PrintCalculatorError("UNSAFE_XML", "XML con DOCTYPE o ENTITY non accettato.");
  }
  const plates = [];
  const platePattern = /<plate\b[^>]*>([\s\S]*?)<\/plate>/gi;
  let plateMatch;
  while ((plateMatch = platePattern.exec(xml))) {
    const body = plateMatch[1];
    const metadata = {};
    const metadataPattern = /<metadata\b([^>]*)\/?\s*>/gi;
    let metadataMatch;
    while ((metadataMatch = metadataPattern.exec(body))) {
      const attrs = parseAttributes(metadataMatch[1]);
      if (attrs.key) metadata[attrs.key] = attrs.value ?? "";
    }

    const filaments = [];
    const filamentPattern = /<filament\b([^>]*)\/?\s*>/gi;
    let filamentMatch;
    while ((filamentMatch = filamentPattern.exec(body))) {
      const attrs = parseAttributes(filamentMatch[1]);
      const slot = Math.max(1, Math.round(finiteNumber(attrs.id, filaments.length + 1)));
      const material = normalizeMaterial(attrs.type || attrs.filament_type || "");
      const density = MATERIAL_DENSITY_G_CM3[material] || null;
      let grams = finiteNumber(attrs.used_g ?? attrs.used_grams ?? attrs.weight_g);
      let meters = finiteNumber(attrs.used_m ?? attrs.used_meters ?? attrs.length_m);
      if (grams === null && meters !== null && density) {
        grams = gramsFromLength({ meters, densityGCm3: density });
      }
      if (meters === null && grams !== null && density) {
        meters = metersFromGrams({ grams, densityGCm3: density });
      }
      filaments.push({
        slot,
        trayInfoIndex: cleanString(attrs.tray_info_idx || ""),
        material,
        color: normalizeColor(attrs.color || attrs.colour || ""),
        grams: grams === null ? null : round(Math.max(0, grams), 3),
        meters: meters === null ? null : round(Math.max(0, meters), 3),
        source: "bambu-slice-info",
        confidence: grams !== null ? "file" : "missing"
      });
    }

    const objects = [];
    const objectPattern = /<object\b([^>]*)\/?\s*>/gi;
    let objectMatch;
    while ((objectMatch = objectPattern.exec(body))) {
      const attrs = parseAttributes(objectMatch[1]);
      if (attrs.name) objects.push(cleanString(attrs.name, 160));
    }

    plates.push({
      index: Math.max(1, Math.round(finiteNumber(metadata.index, plates.length + 1))),
      printerModelId: cleanString(metadata.printer_model_id || ""),
      nozzleDiametersMm: splitNumbers(metadata.nozzle_diameters || metadata.nozzle_diameter),
      predictionSeconds: parseDurationToSeconds(metadata.prediction),
      weightGrams: finiteNumber(metadata.weight),
      supportUsed: /^(1|true|yes)$/i.test(metadata.support_used || ""),
      objects,
      filaments: filaments.sort((a, b) => a.slot - b.slot),
      metadata
    });
  }
  return plates;
}

function parseConfigAssignments(text) {
  const config = {};
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.replace(/^;\s*/, "").trim();
    const match = line.match(/^([A-Za-z_][\w-]*)\s*=\s*(.*)$/);
    if (match) config[match[1]] = match[2].trim();
  }
  return config;
}

export function parseGcodeHeader(gcodeText) {
  const text = String(gcodeText ?? "");
  const headerEnd = text.indexOf("HEADER_BLOCK_END");
  const configEnd = text.indexOf("CONFIG_BLOCK_END");
  const usefulEnd = Math.max(headerEnd, configEnd);
  const headTailLimit = 250000;
  const scoped = text.length > headTailLimit
    ? `${text.slice(0, headTailLimit)}\n${text.slice(-headTailLimit)}`
    : usefulEnd >= 0
      ? text.slice(0, Math.min(text.length, usefulEnd + 2000))
      : text;
  const config = parseConfigAssignments(scoped);

  const find = (...patterns) => {
    for (const pattern of patterns) {
      const match = scoped.match(pattern);
      if (match) return match[1]?.trim();
    }
    return "";
  };

  const slicerRaw = find(
    /;\s*generated by\s+([^\n\r]+)/i,
    /;\s*(BambuStudio|OrcaSlicer|PrusaSlicer|Cura_SteamEngine[^\n\r]*)/i,
    /;\s*FLAVOR:([^\n\r]+)/i
  );
  let slicer = "Sconosciuto";
  if (/bambu/i.test(slicerRaw) || /BambuStudio/i.test(scoped)) slicer = "Bambu Studio";
  else if (/orca/i.test(slicerRaw) || /OrcaSlicer/i.test(scoped)) slicer = "OrcaSlicer";
  else if (/prusa/i.test(slicerRaw)) slicer = "PrusaSlicer";
  else if (/cura/i.test(slicerRaw) || /;\s*FLAVOR:/i.test(scoped) || /;\s*Filament used\s*:/i.test(scoped)) slicer = "Cura";

  const layerCount = finiteNumber(find(
    /;\s*total layer number\s*[:=]\s*(\d+)/i,
    /;\s*LAYER_COUNT\s*[:=]\s*(\d+)/i,
    /;\s*total layers?\s*[:=]\s*(\d+)/i
  ));
  const estimatedSeconds = parseDurationToSeconds(find(
    /;\s*total estimated time\s*[:=]\s*([^\n\r;]+)/i,
    /;\s*model printing time\s*[:=]\s*([^\n\r;]+)/i,
    /;\s*estimated printing time(?:\s*\([^)]*\))?\s*[:=]\s*([^\n\r;]+)/i,
    /;\s*TIME\s*[:=]\s*(\d+)/i
  ));

  const totalGrams = finiteNumber(find(
    /;\s*total filament weight\s*\[g\]\s*[:=]\s*([\d.,]+)/i,
    /;\s*filament used\s*\[g\]\s*[:=]\s*([\d.,]+)/i,
    /;\s*total filament used\s*\[g\]\s*[:=]\s*([\d.,]+)/i
  ));
  const totalLengthMm = finiteNumber(find(
    /;\s*total filament length\s*\[mm\]\s*[:=]\s*([\d.,]+)/i,
    /;\s*filament used\s*\[mm\]\s*[:=]\s*([\d.,]+)/i
  ));
  const curaLengthM = finiteNumber(find(/;\s*Filament used\s*[:=]\s*([\d.,]+)\s*m\b/i));

  const materials = splitList(config.filament_type || config.filament_types || find(/;\s*filament_type\s*[:=]\s*([^\n\r]+)/i))
    .map(normalizeMaterial);
  const colors = splitList(config.filament_colour || config.filament_color || config.filament_colours || config.filament_colors)
    .map(normalizeColor);
  const densities = splitNumbers(config.filament_density || find(/;\s*filament_density\s*[:=]\s*([^\n\r]+)/i));
  const diameters = splitNumbers(config.filament_diameter || find(/;\s*filament_diameter\s*[:=]\s*([^\n\r]+)/i));
  const gramsBySlot = splitNumbers(find(
    /;\s*filament used\s*\[g\]\s*[:=]\s*([0-9.,;\s]+)/i,
    /;\s*total filament weight\s*\[g\]\s*[:=]\s*([0-9.,;\s]+)/i
  ));
  const metersBySlot = splitNumbers(find(
    /;\s*filament used\s*\[m\]\s*[:=]\s*([0-9.,;\s]+)/i,
    /;\s*total filament length\s*\[m\]\s*[:=]\s*([0-9.,;\s]+)/i
  ));

  const slotCount = Math.max(
    materials.length,
    colors.length,
    gramsBySlot.length,
    metersBySlot.length,
    totalGrams !== null || totalLengthMm !== null || curaLengthM !== null ? 1 : 0
  );
  const filaments = [];
  for (let i = 0; i < slotCount; i += 1) {
    const material = materials[i] || materials[0] || "";
    const density = densities[i] || densities[0] || MATERIAL_DENSITY_G_CM3[material] || 1.24;
    const diameterMm = diameters[i] || diameters[0] || 1.75;
    let grams = gramsBySlot[i] ?? (slotCount === 1 ? totalGrams : null);
    let meters = metersBySlot[i] ?? (slotCount === 1
      ? (curaLengthM ?? (totalLengthMm !== null ? totalLengthMm / 1000 : null))
      : null);
    if (grams === null && meters !== null && density) {
      grams = gramsFromLength({ meters, diameterMm, densityGCm3: density });
    }
    if (meters === null && grams !== null && density) {
      meters = metersFromGrams({ grams, diameterMm, densityGCm3: density });
    }
    filaments.push({
      slot: i + 1,
      material,
      color: colors[i] || "",
      grams: grams === null || grams === undefined ? null : round(Math.max(0, grams), 3),
      meters: meters === null || meters === undefined ? null : round(Math.max(0, meters), 3),
      diameterMm,
      densityGCm3: density,
      source: "gcode-header",
      confidence: grams !== null && grams !== undefined ? "file" : "missing"
    });
  }

  return {
    slicer,
    printerModel: cleanString(config.printer_model || config.printer_settings_id || ""),
    layerCount: layerCount === null ? null : Math.round(layerCount),
    estimatedSeconds,
    totalGrams,
    totalMeters: curaLengthM ?? (totalLengthMm !== null ? totalLengthMm / 1000 : null),
    filaments,
    config
  };
}

function findEndOfCentralDirectory(view) {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let offset = view.byteLength - 22; offset >= minOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  return -1;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new PrintCalculatorError(
      "ZIP_DEFLATE_UNSUPPORTED",
      "Questo browser non supporta decompressione ZIP locale; aggiornare browser o usare G-code testuale."
    );
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZipEntries(input, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...options };
  const buffer = input instanceof ArrayBuffer
    ? input
    : ArrayBuffer.isView(input)
      ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
      : null;
  if (!buffer) throw new PrintCalculatorError("INVALID_FILE", "File non leggibile.");
  if (buffer.byteLength > limits.maxFileBytes) {
    throw new PrintCalculatorError("FILE_TOO_LARGE", "File troppo grande per importazione locale sicura.", {
      bytes: buffer.byteLength,
      maxBytes: limits.maxFileBytes
    });
  }

  const view = new DataView(buffer);
  const eocd = findEndOfCentralDirectory(view);
  if (eocd < 0) throw new PrintCalculatorError("INVALID_ZIP", "Archivio ZIP non valido o troncato.");
  const entryCount = view.getUint16(eocd + 10, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (entryCount > limits.maxZipEntries) {
    throw new PrintCalculatorError("ZIP_TOO_MANY_ENTRIES", "Archivio con troppe voci.", { entryCount });
  }
  if (centralOffset >= buffer.byteLength) {
    throw new PrintCalculatorError("INVALID_ZIP", "Indice ZIP fuori dai limiti del file.");
  }

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entries = [];
  let cursor = centralOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > buffer.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new PrintCalculatorError("INVALID_ZIP", "Indice ZIP corrotto.");
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > buffer.byteLength) throw new PrintCalculatorError("INVALID_ZIP", "Nome voce ZIP corrotto.");
    const name = decoder.decode(new Uint8Array(buffer, nameStart, nameLength)).replace(/\\/g, "/");
    cursor = nameEnd + extraLength + commentLength;

    if (!name || name.endsWith("/")) continue;
    if (name.startsWith("/") || name.split("/").includes("..")) {
      throw new PrintCalculatorError("UNSAFE_ZIP_PATH", "Archivio con percorso non sicuro.", { name });
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > limits.maxZipUncompressedBytes) {
      throw new PrintCalculatorError("ZIP_TOO_LARGE", "Archivio decompresso troppo grande.", {
        totalUncompressed,
        maxBytes: limits.maxZipUncompressedBytes
      });
    }
    if (compressedSize > 0 && uncompressedSize / compressedSize > limits.maxZipCompressionRatio) {
      throw new PrintCalculatorError("ZIP_BOMB_RISK", "Rapporto compressione anomalo; archivio rifiutato.", { name });
    }
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
  }

  async function readEntry(entry, maxBytes = limits.maxTextEntryBytes) {
    if (entry.uncompressedSize > maxBytes) {
      throw new PrintCalculatorError("ZIP_ENTRY_TOO_LARGE", "Voce archivio troppo grande.", {
        name: entry.name,
        bytes: entry.uncompressedSize,
        maxBytes
      });
    }
    const offset = entry.localOffset;
    if (offset + 30 > buffer.byteLength || view.getUint32(offset, true) !== 0x04034b50) {
      throw new PrintCalculatorError("INVALID_ZIP", "Voce ZIP locale corrotta.", { name: entry.name });
    }
    const localNameLength = view.getUint16(offset + 26, true);
    const localExtraLength = view.getUint16(offset + 28, true);
    const dataStart = offset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buffer.byteLength) {
      throw new PrintCalculatorError("INVALID_ZIP", "Dati voce ZIP troncati.", { name: entry.name });
    }
    const compressed = new Uint8Array(buffer, dataStart, entry.compressedSize);
    let bytes;
    if (entry.method === 0) bytes = compressed.slice();
    else if (entry.method === 8) bytes = await inflateRaw(compressed);
    else {
      throw new PrintCalculatorError("ZIP_METHOD_UNSUPPORTED", "Metodo compressione ZIP non supportato.", {
        name: entry.name,
        method: entry.method
      });
    }
    if (bytes.byteLength !== entry.uncompressedSize) {
      throw new PrintCalculatorError("INVALID_ZIP", "Dimensione voce ZIP incoerente.", { name: entry.name });
    }
    return bytes;
  }

  return { entries, readEntry, totalUncompressed };
}

function mergeFilaments(primary, secondary) {
  const bySlot = new Map();
  for (const filament of secondary || []) bySlot.set(filament.slot, { ...filament });
  for (const filament of primary || []) {
    const existing = bySlot.get(filament.slot) || {};
    bySlot.set(filament.slot, {
      ...existing,
      ...filament,
      material: filament.material || existing.material || "",
      color: filament.color || existing.color || "",
      grams: filament.grams ?? existing.grams ?? null,
      meters: filament.meters ?? existing.meters ?? null
    });
  }
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

function summarizePlates(plates) {
  const filamentsBySlot = new Map();
  let estimatedSeconds = 0;
  let hasTime = false;
  let layerCount = null;
  for (const plate of plates) {
    if (plate.estimatedSeconds !== null && plate.estimatedSeconds !== undefined) {
      estimatedSeconds += plate.estimatedSeconds;
      hasTime = true;
    }
    if (plate.layerCount) layerCount = Math.max(layerCount || 0, plate.layerCount);
    for (const filament of plate.filaments || []) {
      const current = filamentsBySlot.get(filament.slot) || {
        slot: filament.slot,
        material: filament.material || "",
        color: filament.color || "",
        grams: 0,
        meters: 0,
        hasGrams: false,
        hasMeters: false,
        source: filament.source || "file",
        confidence: filament.confidence || "file"
      };
      if (!current.material && filament.material) current.material = filament.material;
      if (!current.color && filament.color) current.color = filament.color;
      if (filament.grams !== null && filament.grams !== undefined) {
        current.grams += filament.grams;
        current.hasGrams = true;
      }
      if (filament.meters !== null && filament.meters !== undefined) {
        current.meters += filament.meters;
        current.hasMeters = true;
      }
      filamentsBySlot.set(filament.slot, current);
    }
  }
  return {
    estimatedSeconds: hasTime ? estimatedSeconds : null,
    layerCount,
    filaments: [...filamentsBySlot.values()].map((f) => ({
      slot: f.slot,
      material: f.material,
      color: f.color,
      grams: f.hasGrams ? round(f.grams, 3) : null,
      meters: f.hasMeters ? round(f.meters, 3) : null,
      source: f.source,
      confidence: f.hasGrams ? "file" : "missing"
    })).sort((a, b) => a.slot - b.slot)
  };
}

async function sha256Hex(buffer) {
  if (!globalThis.crypto?.subtle) return "";
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function parsePrintFile({ name = "", data, type = "" } = {}, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...options };
  const fileName = cleanString(name, 240) || "stampa";
  const lowerName = fileName.toLowerCase();
  const buffer = data instanceof ArrayBuffer
    ? data
    : ArrayBuffer.isView(data)
      ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
      : null;
  if (!buffer) throw new PrintCalculatorError("INVALID_FILE", "File non leggibile.");
  if (buffer.byteLength > limits.maxFileBytes) {
    throw new PrintCalculatorError("FILE_TOO_LARGE", "File troppo grande per importazione locale sicura.", {
      bytes: buffer.byteLength,
      maxBytes: limits.maxFileBytes
    });
  }
  const hash = await sha256Hex(buffer);
  const warnings = [];

  if (lowerName.endsWith(".stl")) {
    return {
      ok: false,
      code: "UNSLICED_MODEL",
      fileName,
      hash,
      slicer: "",
      printerModel: "",
      plates: [],
      filaments: [],
      estimatedSeconds: null,
      layerCount: null,
      thumbnail: null,
      warnings: [{
        code: "UNSLICED_MODEL",
        message: "STL non slicerato: mancano tempo, supporti, purge e consumo reali. Esporta file slicerato o usa inserimento manuale."
      }]
    };
  }

  const isZipName = lowerName.endsWith(".3mf") || lowerName.endsWith(".gcode.3mf") || type.includes("3mf");
  const firstBytes = new Uint8Array(buffer.slice(0, 4));
  const looksZip = firstBytes[0] === 0x50 && firstBytes[1] === 0x4b;

  if (isZipName || looksZip) {
    const zip = await readZipEntries(buffer, limits);
    const entryByLower = new Map(zip.entries.map((entry) => [entry.name.toLowerCase(), entry]));
    const sliceInfoEntry = zip.entries.find((entry) => /(^|\/)slice_info\.config$/i.test(entry.name));
    const projectSettingsEntry = zip.entries.find((entry) => /(^|\/)project_settings\.config$/i.test(entry.name));
    const plateGcodeEntries = zip.entries
      .filter((entry) => /(^|\/)plate_(\d+)\.gcode$/i.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (!sliceInfoEntry && plateGcodeEntries.length === 0) {
      return {
        ok: false,
        code: "UNSLICED_MODEL",
        fileName,
        hash,
        slicer: "",
        printerModel: "",
        plates: [],
        filaments: [],
        estimatedSeconds: null,
        layerCount: null,
        thumbnail: null,
        warnings: [{
          code: "UNSLICED_MODEL",
          message: "3MF senza G-code slicerato: mancano tempo, supporti, purge e consumo reali. Esporta .gcode.3mf o usa inserimento manuale."
        }]
      };
    }

    let slicePlates = [];
    if (sliceInfoEntry) {
      const xml = new TextDecoder().decode(await zip.readEntry(sliceInfoEntry, limits.maxTextEntryBytes));
      slicePlates = parseBambuSliceInfo(xml);
    }

    let projectSettings = {};
    if (projectSettingsEntry) {
      try {
        const text = new TextDecoder().decode(await zip.readEntry(projectSettingsEntry, limits.maxTextEntryBytes));
        projectSettings = JSON.parse(text);
      } catch {
        warnings.push({ code: "PROJECT_SETTINGS_UNREADABLE", message: "Impostazioni progetto non leggibili; usati metadati piatto e G-code." });
      }
    }

    const plates = [];
    const plateIndexes = new Set([
      ...slicePlates.map((plate) => plate.index),
      ...plateGcodeEntries.map((entry) => Number(entry.name.match(/plate_(\d+)\.gcode$/i)?.[1] || 1))
    ]);
    if (plateIndexes.size === 0) plateIndexes.add(1);

    for (const index of [...plateIndexes].sort((a, b) => a - b)) {
      const slicePlate = slicePlates.find((plate) => plate.index === index) || {};
      const gcodeEntry = plateGcodeEntries.find((entry) => Number(entry.name.match(/plate_(\d+)\.gcode$/i)?.[1]) === index);
      let gcode = { filaments: [] };
      if (gcodeEntry) {
        const maxPlateBytes = limits.maxPlateGcodeBytes ?? 64 * 1024 * 1024;
        try {
          const bytes = await zip.readEntry(gcodeEntry, maxPlateBytes);
          const headTailLimit = 250000;
          const scopedBytes = bytes.byteLength > headTailLimit * 2
            ? (() => {
                const joined = new Uint8Array(headTailLimit * 2 + 1);
                joined.set(bytes.slice(0, headTailLimit), 0);
                joined[headTailLimit] = 10;
                joined.set(bytes.slice(-headTailLimit), headTailLimit + 1);
                return joined;
              })()
            : bytes;
          gcode = parseGcodeHeader(new TextDecoder().decode(scopedBytes));
        } catch (error) {
          const sliceHasGramsAndTime = Boolean(
            slicePlate.filaments?.length &&
            slicePlate.filaments.every((filament) => filament.grams !== null && filament.grams !== undefined) &&
            slicePlate.predictionSeconds !== null &&
            slicePlate.predictionSeconds !== undefined
          );
          if (error?.code === "ZIP_ENTRY_TOO_LARGE" || gcodeEntry.uncompressedSize > maxPlateBytes) {
            warnings.push({
              code: "GCODE_ENTRY_TOO_LARGE",
              message: sliceHasGramsAndTime
                ? `Piatto ${index}: G-code troppo grande da leggere; usati grammi e tempo da slice_info.`
                : `Piatto ${index}: G-code troppo grande da leggere e slice_info assente o incompleto; dati mancanti da inserire manualmente.`
            });
          } else {
            warnings.push({
              code: "GCODE_ENTRY_UNREADABLE",
              message: `Piatto ${index}: G-code non leggibile; usati solo metadati disponibili, senza inventare grammi o tempo.`
            });
          }
        }
      }
      const filaments = mergeFilaments(slicePlate.filaments || [], gcode.filaments || []);
      plates.push({
        index,
        objects: slicePlate.objects || [],
        supportUsed: Boolean(slicePlate.supportUsed),
        estimatedSeconds: slicePlate.predictionSeconds ?? gcode.estimatedSeconds ?? null,
        layerCount: gcode.layerCount ?? null,
        filaments,
        source: slicePlate.filaments?.length ? "bambu-slice-info+gcode" : "gcode-header"
      });
    }

    const summary = summarizePlates(plates);
    const thumbnailEntry = zip.entries.find((entry) => /(^|\/)(plate_\d+|thumbnail|preview).*\.png$/i.test(entry.name));
    let thumbnail = null;
    if (thumbnailEntry && thumbnailEntry.uncompressedSize <= limits.maxThumbnailBytes) {
      thumbnail = {
        name: thumbnailEntry.name,
        mime: "image/png",
        bytes: await zip.readEntry(thumbnailEntry, limits.maxThumbnailBytes)
      };
    } else if (thumbnailEntry) {
      warnings.push({ code: "THUMBNAIL_TOO_LARGE", message: "Anteprima presente ma troppo grande; ignorata." });
    }

    const projectMaterials = splitList(projectSettings.filament_type || []).map(normalizeMaterial);
    const projectColors = splitList(projectSettings.filament_colour || projectSettings.filament_color || []).map(normalizeColor);
    for (const filament of summary.filaments) {
      if (!filament.material) filament.material = projectMaterials[filament.slot - 1] || "";
      if (!filament.color) filament.color = projectColors[filament.slot - 1] || "";
      if (filament.grams === null) {
        warnings.push({ code: "MISSING_GRAMS", message: `Slot ${filament.slot}: grammi non trovati, inserimento manuale necessario.` });
      }
    }
    if (summary.estimatedSeconds === null) {
      warnings.push({ code: "MISSING_TIME", message: "Tempo stampa non trovato, inserimento manuale necessario." });
    }

    return {
      ok: true,
      code: "PARSED_SLICED_3MF",
      fileName,
      hash,
      slicer: plates.some((plate) => plate.source.includes("bambu")) ? "Bambu Studio / OrcaSlicer" : "Slicer 3MF",
      printerModel: cleanString(projectSettings.printer_model || projectSettings.printer_settings_id || ""),
      plates,
      filaments: summary.filaments,
      estimatedSeconds: summary.estimatedSeconds,
      layerCount: summary.layerCount,
      thumbnail,
      warnings
    };
  }

  if (lowerName.endsWith(".gcode") || lowerName.endsWith(".gco") || lowerName.endsWith(".gc")) {
    const headerBytes = new Uint8Array(buffer.slice(0, limits.maxGcodeHeaderBytes));
    const tailStart = Math.max(0, buffer.byteLength - limits.maxGcodeHeaderBytes);
    const tailBytes = new Uint8Array(buffer.slice(tailStart));
    const header = parseGcodeHeader(new TextDecoder().decode(headerBytes));
    const tail = tailStart > 0 ? parseGcodeHeader(new TextDecoder().decode(tailBytes)) : header;
    const filaments = mergeFilaments(header.filaments, tail.filaments);
    if (!filaments.length) {
      warnings.push({ code: "MISSING_FILAMENT", message: "Filamento non trovato nell'intestazione; fallback manuale necessario." });
    }
    const estimatedSeconds = header.estimatedSeconds ?? tail.estimatedSeconds ?? null;
    if (estimatedSeconds === null) warnings.push({ code: "MISSING_TIME", message: "Tempo stampa non trovato; inserimento manuale necessario." });
    return {
      ok: true,
      code: "PARSED_GCODE",
      fileName,
      hash,
      slicer: header.slicer !== "Sconosciuto" ? header.slicer : tail.slicer,
      printerModel: header.printerModel || tail.printerModel,
      plates: [{
        index: 1,
        objects: [],
        supportUsed: false,
        estimatedSeconds,
        layerCount: header.layerCount ?? tail.layerCount ?? null,
        filaments,
        source: "gcode-header"
      }],
      filaments,
      estimatedSeconds,
      layerCount: header.layerCount ?? tail.layerCount ?? null,
      thumbnail: null,
      warnings
    };
  }

  throw new PrintCalculatorError(
    "UNSUPPORTED_FILE",
    "Formato non supportato. Usa .gcode.3mf, .gcode, oppure inserimento manuale per STL/3MF non slicerato."
  );
}

export function createManualPrint({
  name = "Stampa manuale",
  estimatedSeconds = null,
  layerCount = null,
  filaments = []
} = {}) {
  const normalizedFilaments = filaments.map((filament, index) => {
    const material = normalizeMaterial(filament.material || "");
    const density = positiveNumber(filament.densityGCm3, MATERIAL_DENSITY_G_CM3[material] || 0) || null;
    const diameterMm = positiveNumber(filament.diameterMm, 1.75);
    let grams = finiteNumber(filament.grams);
    let meters = finiteNumber(filament.meters);
    if (grams === null && meters !== null && density) grams = gramsFromLength({ meters, diameterMm, densityGCm3: density });
    if (meters === null && grams !== null && density) meters = metersFromGrams({ grams, diameterMm, densityGCm3: density });
    return {
      slot: Math.max(1, Math.round(finiteNumber(filament.slot, index + 1))),
      material,
      color: normalizeColor(filament.color || ""),
      grams: grams === null ? null : round(Math.max(0, grams), 3),
      meters: meters === null ? null : round(Math.max(0, meters), 3),
      source: "manual",
      confidence: grams === null ? "missing" : "manual"
    };
  });
  return {
    ok: true,
    code: "MANUAL",
    fileName: cleanString(name, 240),
    hash: "",
    slicer: "Manuale",
    printerModel: "",
    plates: [{ index: 1, objects: [], supportUsed: false, estimatedSeconds, layerCount, filaments: normalizedFilaments, source: "manual" }],
    filaments: normalizedFilaments,
    estimatedSeconds: estimatedSeconds === null ? null : Math.max(0, Math.round(estimatedSeconds)),
    layerCount,
    thumbnail: null,
    warnings: []
  };
}

export function createSpool(input = {}) {
  const initialNetGrams = positiveNumber(input.initialNetGrams ?? input.netGrams, 1000);
  const remainingGrams = clamp(finiteNumber(input.remainingGrams, initialNetGrams), 0, initialNetGrams * 2);
  const material = cleanString(input.material || "PLA", 80) || "PLA";
  const materialBase = normalizeMaterialBase(input.materialBase || material);
  return {
    id: cleanString(input.id || globalThis.crypto?.randomUUID?.() || `spool-${Date.now()}`, 100),
    brand: cleanString(input.brand || "", 100),
    material,
    materialBase,
    colorName: cleanString(input.colorName || "", 80),
    color: normalizeColor(input.color || ""),
    diameterMm: positiveNumber(input.diameterMm, 1.75),
    densityGCm3: positiveNumber(input.densityGCm3, MATERIAL_DENSITY_G_CM3[materialBase] || 1.24),
    initialNetGrams,
    tareGrams: Math.max(0, finiteNumber(input.tareGrams, 0)),
    remainingGrams: round(remainingGrams, 3),
    purchasePriceEur: Math.max(0, finiteNumber(input.purchasePriceEur ?? input.priceEur, 0)),
    amsSlot: input.amsSlot === null || input.amsSlot === undefined || input.amsSlot === ""
      ? null
      : Math.max(1, Math.round(finiteNumber(input.amsSlot, 1))),
    location: cleanString(input.location || "", 100),
    lowStockGrams: Math.max(0, finiteNumber(input.lowStockGrams, 100)),
    openedAt: cleanString(input.openedAt || "", 40),
    notes: cleanString(input.notes || "", 500)
  };
}

export function updateSpool(existing = {}, input = {}) {
  const base = createSpool(existing);
  const merged = { ...existing, ...base };
  for (const [key, value] of Object.entries(input || {})) {
    if (value === undefined) continue;
    if (key === "amsSlot" && value === null) continue;
    merged[key] = value;
  }
  if (input?.material !== undefined && input?.materialBase === undefined) {
    merged.materialBase = normalizeMaterialBase(input.material);
  }
  if (input?.materialBase !== undefined && input?.material === undefined) {
    merged.material = base.material;
    merged.materialBase = normalizeMaterialBase(input.materialBase, base.material);
  }
  if (input?.amsSlot === undefined || input?.amsSlot === null) {
    merged.amsSlot = base.amsSlot;
  }
  return { ...merged, ...createSpool(merged) };
}

export function resolveActualGramsBySlot(lines = [], { completionPercent = 100, actualGramsRaw = "" } = {}) {
  const percent = clamp(finiteNumber(completionPercent, 100), 0, 100);
  const assigned = (lines || []).filter((line) => line && line.slot !== undefined && line.spoolId);
  const result = {};
  const hasActual = actualGramsRaw !== "" && actualGramsRaw !== null && actualGramsRaw !== undefined;
  if (!hasActual) {
    for (const line of assigned) {
      result[line.slot] = round(Math.max(0, finiteNumber(line.grams, 0)) * percent / 100, 3);
    }
    return result;
  }
  const actualTotal = Math.max(0, finiteNumber(actualGramsRaw, 0));
  if (actualTotal === 0) {
    for (const line of assigned) result[line.slot] = 0;
    return result;
  }
  const totalPlanned = assigned.reduce((sum, line) => sum + Math.max(0, finiteNumber(line.grams, 0)), 0);
  for (const line of assigned) {
    const planned = Math.max(0, finiteNumber(line.grams, 0));
    const share = totalPlanned > 0 ? planned / totalPlanned : 1 / Math.max(1, assigned.length);
    result[line.slot] = round(actualTotal * share, 3);
  }
  return result;
}

export function createPrinterProfile(input = {}) {
  const base = DEFAULT_PRINTER_PROFILES.find((profile) => profile.id === input.id) || DEFAULT_PRINTER_PROFILES[0];
  return {
    id: cleanString(input.id || base.id, 100),
    name: cleanString(input.name || base.name, 140),
    printerModel: cleanString(input.printerModel || base.printerModel, 120),
    material: normalizeMaterial(input.material || base.material),
    averageWatts: positiveNumber(input.averageWatts, base.averageWatts),
    averageWattsRange: Array.isArray(input.averageWattsRange) ? input.averageWattsRange : [...base.averageWattsRange],
    purchasePriceEur: Math.max(0, finiteNumber(input.purchasePriceEur, base.purchasePriceEur)),
    lifetimeHours: positiveNumber(input.lifetimeHours, base.lifetimeHours),
    maintenanceEurPerHour: Math.max(0, finiteNumber(input.maintenanceEurPerHour, base.maintenanceEurPerHour)),
    editable: true,
    source: cleanString(input.source || base.source, 300)
  };
}

function colorDistance(a, b) {
  const parse = (value) => {
    const match = String(value || "").match(/^#([0-9a-f]{6})$/i);
    if (!match) return null;
    return [0, 2, 4].map((index) => parseInt(match[1].slice(index, index + 2), 16));
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return null;
  return Math.sqrt(left.reduce((sum, value, index) => sum + (value - right[index]) ** 2, 0));
}

export function suggestSpoolMatches(filaments = [], spools = []) {
  return filaments.map((filament) => {
    const candidates = spools.map((spool) => {
      let score = 0;
      const reasons = [];
      if (spool.amsSlot === filament.slot) {
        score += 50;
        reasons.push("slot AMS");
      }
      if (filament.material && (spool.materialBase || normalizeMaterialBase(spool.material)) === normalizeMaterialBase(filament.material)) {
        score += 35;
        reasons.push("materiale");
      } else if (filament.material && (spool.materialBase || spool.material)) {
        score -= 60;
        reasons.push("materiale diverso");
      }
      const distance = colorDistance(filament.color, spool.color);
      if (distance !== null) {
        if (distance === 0) {
          score += 35;
          reasons.push("colore identico");
        } else if (distance < 45) {
          score += 18;
          reasons.push("colore simile");
        } else if (distance > 150) {
          score -= 12;
          reasons.push("colore diverso");
        }
      }
      if (filament.grams !== null && spool.remainingGrams < filament.grams) {
        score -= 25;
        reasons.push("residuo insufficiente");
      }
      return { spoolId: spool.id, score, reasons, colorDistance: distance };
    }).sort((a, b) => b.score - a.score);

    const best = candidates[0] || null;
    const second = candidates[1] || null;
    const ambiguous = Boolean(best && second && best.score > 0 && best.score - second.score < 20);
    return {
      slot: filament.slot,
      suggestedSpoolId: best && best.score > 0 ? best.spoolId : null,
      ambiguous,
      requiresConfirmation: true,
      candidates
    };
  });
}

export function calculatePrintCost({
  print,
  spools = [],
  assignments = {},
  printerProfile = DEFAULT_PRINTER_PROFILES[0],
  settings = {}
} = {}) {
  if (!print) throw new PrintCalculatorError("MISSING_PRINT", "Stampa mancante.");
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
  const profile = createPrinterProfile(printerProfile);
  const spoolById = new Map(spools.map((spool) => [spool.id, createSpool(spool)]));
  const warnings = [...(print.warnings || [])];
  const filamentLines = [];
  let filamentCostEur = 0;

  for (const filament of print.filaments || []) {
    const spoolId = assignments[filament.slot] ?? assignments[String(filament.slot)] ?? filament.spoolId ?? null;
    const spool = spoolId ? spoolById.get(spoolId) : null;
    const grams = finiteNumber(filament.grams);
    let lineCost = null;
    if (grams === null) {
      warnings.push({ code: "MISSING_GRAMS", message: `Slot ${filament.slot}: grammi mancanti.` });
    }
    if (!spool) {
      warnings.push({ code: "MISSING_SPOOL", message: `Slot ${filament.slot}: bobina non abbinata.` });
    } else if (grams !== null) {
      const costPerGram = spool.initialNetGrams > 0 ? spool.purchasePriceEur / spool.initialNetGrams : 0;
      lineCost = grams * costPerGram;
      filamentCostEur += lineCost;
      if (spool.remainingGrams < grams) {
        warnings.push({
          code: "INSUFFICIENT_SPOOL",
          message: `Slot ${filament.slot}: residuo bobina ${spool.remainingGrams} g inferiore a ${grams} g richiesti.`
        });
      }
      if (filament.material && (spool.materialBase || normalizeMaterialBase(spool.material)) !== normalizeMaterialBase(filament.material)) {
        warnings.push({ code: "MATERIAL_MISMATCH", message: `Slot ${filament.slot}: materiale bobina diverso da file.` });
      }
    }
    filamentLines.push({
      slot: filament.slot,
      material: filament.material || spool?.material || "",
      color: filament.color || spool?.color || "",
      grams,
      meters: finiteNumber(filament.meters),
      spoolId: spool?.id || null,
      costPerGramEur: spool && spool.initialNetGrams > 0 ? spool.purchasePriceEur / spool.initialNetGrams : null,
      costEur: lineCost === null ? null : round(lineCost, 4),
      source: filament.source || "file"
    });
  }

  const seconds = finiteNumber(print.estimatedSeconds);
  const hours = seconds === null ? null : Math.max(0, seconds) / 3600;
  if (hours === null) warnings.push({ code: "MISSING_TIME", message: "Tempo mancante: elettricità e usura non calcolate." });
  const electricityKwh = hours === null ? null : hours * profile.averageWatts / 1000;
  const electricityCostEur = electricityKwh === null
    ? null
    : electricityKwh * Math.max(0, finiteNumber(mergedSettings.electricityEurPerKwh, DEFAULT_SETTINGS.electricityEurPerKwh));
  const wearRateEurPerHour = (profile.lifetimeHours > 0 ? profile.purchasePriceEur / profile.lifetimeHours : 0)
    + profile.maintenanceEurPerHour;
  const wearCostEur = hours === null ? null : hours * wearRateEurPerHour;
  const laborCostEur = mergedSettings.laborEnabled ? Math.max(0, finiteNumber(mergedSettings.laborEur, 0)) : 0;
  const packagingCostEur = mergedSettings.packagingEnabled ? Math.max(0, finiteNumber(mergedSettings.packagingEur, 0)) : 0;
  const shippingCostEur = Math.max(0, finiteNumber(mergedSettings.shippingEur, 0));

  const subtotalBeforeFailure = filamentCostEur
    + (electricityCostEur || 0)
    + (wearCostEur || 0)
    + laborCostEur
    + packagingCostEur
    + shippingCostEur;
  const failureReserveEur = subtotalBeforeFailure * clamp(finiteNumber(mergedSettings.failureReservePercent, 5), 0, 100) / 100;
  const estimatedCostEur = subtotalBeforeFailure + failureReserveEur;

  const marginPercent = clamp(finiteNumber(mergedSettings.marginPercent, 30), 0, 99.99);
  const feePercent = clamp(finiteNumber(mergedSettings.feePercent, 0), 0, 99.99);
  const vatPercent = clamp(finiteNumber(mergedSettings.vatPercent, 0), 0, 100);
  const denominator = 1 - marginPercent / 100 - feePercent / 100;
  if (denominator <= 0) {
    throw new PrintCalculatorError("INVALID_MARGIN", "Margine più commissioni deve restare sotto 100%.");
  }
  const netPriceBeforeRounding = estimatedCostEur / denominator;
  const grossPriceBeforeRounding = netPriceBeforeRounding * (1 + vatPercent / 100);
  const rounding = Math.max(0, finiteNumber(mergedSettings.roundingEur, 0.5));
  const roundedPrice = rounding > 0
    ? Math.ceil(grossPriceBeforeRounding / rounding) * rounding
    : grossPriceBeforeRounding;
  const recommendedPriceEur = Math.max(roundedPrice, Math.max(0, finiteNumber(mergedSettings.minimumPriceEur, 0)));
  const feeEur = netPriceBeforeRounding * feePercent / 100;
  const estimatedProfitEur = netPriceBeforeRounding - estimatedCostEur - feeEur;

  return {
    currency: mergedSettings.currency || "EUR",
    estimatedCostEur: round(estimatedCostEur, 2),
    breakdown: {
      filamentEur: round(filamentCostEur, 2),
      electricityEur: electricityCostEur === null ? null : round(electricityCostEur, 2),
      electricityKwh: electricityKwh === null ? null : round(electricityKwh, 4),
      electricityEurPerKwh: finiteNumber(mergedSettings.electricityEurPerKwh, DEFAULT_SETTINGS.electricityEurPerKwh),
      electricityPreset: mergedSettings.electricityPreset,
      wearEur: wearCostEur === null ? null : round(wearCostEur, 2),
      wearRateEurPerHour: round(wearRateEurPerHour, 4),
      laborEur: round(laborCostEur, 2),
      packagingEur: round(packagingCostEur, 2),
      shippingEur: round(shippingCostEur, 2),
      failureReserveEur: round(failureReserveEur, 2),
      failureReservePercent: finiteNumber(mergedSettings.failureReservePercent, 5)
    },
    salePrice: {
      mode: "margin",
      marginPercent,
      feePercent,
      feeEur: round(feeEur, 2),
      vatPercent,
      netBeforeRoundingEur: round(netPriceBeforeRounding, 2),
      grossBeforeRoundingEur: round(grossPriceBeforeRounding, 2),
      roundingEur: rounding,
      recommendedEur: round(recommendedPriceEur, 2),
      minimumEur: round(estimatedCostEur / Math.max(0.0001, 1 - feePercent / 100) * (1 + vatPercent / 100), 2),
      estimatedProfitEur: round(estimatedProfitEur, 2),
      label: "Consiglio basato su stime e impostazioni modificabili."
    },
    printerProfile: profile,
    filamentLines,
    warnings,
    complete: !warnings.some((warning) => ["MISSING_GRAMS", "MISSING_SPOOL", "MISSING_TIME"].includes(warning.code))
  };
}

export function createInitialState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    spools: [],
    printerProfiles: DEFAULT_PRINTER_PROFILES.map((profile) => createPrinterProfile(profile)),
    quotes: [],
    transactions: []
  };
}

export function createQuote({ print, calculation, name = "", assignments = {}, printerProfileId = "" } = {}) {
  if (!print || !calculation) throw new PrintCalculatorError("MISSING_QUOTE_DATA", "Dati preventivo mancanti.");
  return {
    id: globalThis.crypto?.randomUUID?.() || `quote-${Date.now()}`,
    name: cleanString(name || print.fileName || "Stampa", 240),
    status: "quote",
    createdAt: new Date().toISOString(),
    print: {
      fileName: print.fileName,
      hash: print.hash || "",
      slicer: print.slicer || "",
      printerModel: print.printerModel || "",
      estimatedSeconds: print.estimatedSeconds,
      layerCount: print.layerCount,
      plates: (print.plates || []).map((plate) => ({
        index: plate.index,
        estimatedSeconds: plate.estimatedSeconds,
        layerCount: plate.layerCount,
        filaments: plate.filaments
      })),
      filaments: print.filaments
    },
    assignments: { ...assignments },
    printerProfileId,
    calculation: JSON.parse(JSON.stringify(calculation)),
    outcome: null,
    transactionIds: []
  };
}

export function confirmPrintOutcome(state, quoteId, {
  outcome = "success",
  completionPercent = 100,
  actualGramsBySlot = {},
  allowNegative = false,
  now = new Date().toISOString()
} = {}) {
  const next = JSON.parse(JSON.stringify(state));
  const quote = next.quotes.find((item) => item.id === quoteId);
  if (!quote) throw new PrintCalculatorError("QUOTE_NOT_FOUND", "Preventivo non trovato.");
  if (quote.status === "printed" || quote.status === "failed") {
    throw new PrintCalculatorError("QUOTE_ALREADY_CONFIRMED", "Esito già confermato; annulla transazione prima di correggere.");
  }
  if (!["success", "failed"].includes(outcome)) {
    throw new PrintCalculatorError("INVALID_OUTCOME", "Esito deve essere success o failed.");
  }
  const percent = outcome === "success" ? 100 : clamp(finiteNumber(completionPercent, 0), 0, 100);
  const transactions = [];

  for (const line of quote.calculation.filamentLines || []) {
    if (!line.spoolId || line.grams === null) continue;
    const spool = next.spools.find((item) => item.id === line.spoolId);
    if (!spool) throw new PrintCalculatorError("SPOOL_NOT_FOUND", "Bobina abbinata non trovata.", { spoolId: line.spoolId });
    const actual = finiteNumber(actualGramsBySlot[line.slot] ?? actualGramsBySlot[String(line.slot)]);
    const gramsToDeduct = round(actual !== null ? Math.max(0, actual) : line.grams * percent / 100, 3);
    if (!allowNegative && spool.remainingGrams < gramsToDeduct) {
      throw new PrintCalculatorError("INSUFFICIENT_SPOOL", "Residuo bobina insufficiente; correggi bobina o grammi reali.", {
        spoolId: spool.id,
        remainingGrams: spool.remainingGrams,
        gramsToDeduct
      });
    }
    spool.remainingGrams = round(spool.remainingGrams - gramsToDeduct, 3);
    const transaction = {
      id: globalThis.crypto?.randomUUID?.() || `tx-${Date.now()}-${line.slot}`,
      type: "print-deduction",
      quoteId: quote.id,
      spoolId: spool.id,
      slot: line.slot,
      deltaGrams: -gramsToDeduct,
      outcome,
      completionPercent: percent,
      estimated: actual === null && outcome === "failed",
      createdAt: now,
      undoneAt: null
    };
    next.transactions.push(transaction);
    transactions.push(transaction);
  }

  quote.status = outcome === "success" ? "printed" : "failed";
  quote.outcome = { outcome, completionPercent: percent, confirmedAt: now };
  quote.transactionIds = transactions.map((transaction) => transaction.id);
  return { state: next, quote, transactions };
}

export function undoPrintOutcome(state, quoteId, { now = new Date().toISOString() } = {}) {
  const next = JSON.parse(JSON.stringify(state));
  const quote = next.quotes.find((item) => item.id === quoteId);
  if (!quote) throw new PrintCalculatorError("QUOTE_NOT_FOUND", "Preventivo non trovato.");
  for (const transactionId of quote.transactionIds || []) {
    const transaction = next.transactions.find((item) => item.id === transactionId);
    if (!transaction || transaction.undoneAt) continue;
    const spool = next.spools.find((item) => item.id === transaction.spoolId);
    if (spool) spool.remainingGrams = round(spool.remainingGrams - transaction.deltaGrams, 3);
    transaction.undoneAt = now;
  }
  quote.status = "quote";
  quote.outcome = null;
  quote.transactionIds = [];
  return { state: next, quote };
}

export function serializeState(state) {
  return JSON.stringify({ ...state, version: 1 });
}

export function deserializeState(json) {
  if (!json) return createInitialState();
  const parsed = typeof json === "string" ? JSON.parse(json) : json;
  const initial = createInitialState();
  return {
    version: 1,
    settings: { ...initial.settings, ...(parsed.settings || {}) },
    spools: Array.isArray(parsed.spools) ? parsed.spools.map(createSpool) : [],
    printerProfiles: Array.isArray(parsed.printerProfiles) && parsed.printerProfiles.length
      ? parsed.printerProfiles.map(createPrinterProfile)
      : initial.printerProfiles,
    quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
  };
}

export function createLocalStorageRepository(storage, key = "print-calculator-state-v1") {
  if (!storage?.getItem || !storage?.setItem) {
    throw new PrintCalculatorError("STORAGE_UNAVAILABLE", "Storage locale non disponibile.");
  }
  return {
    load() {
      return deserializeState(storage.getItem(key));
    },
    save(state) {
      storage.setItem(key, serializeState(state));
      return state;
    },
    clear() {
      storage.removeItem?.(key);
    }
  };
}
