import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readFileSync } from "node:fs";
import {
  DEFAULT_SETTINGS,
  PRINT_CALCULATOR_VERSION,
  calculatePrintCost,
  confirmPrintOutcome,
  createInitialState,
  createManualPrint,
  createPrinterProfile,
  createQuote,
  createSpool,
  deserializeState,
  parseBambuSliceInfo,
  parseGcodeHeader,
  parsePrintFile,
  resolveActualGramsBySlot,
  serializeState,
  suggestSpoolMatches,
  undoPrintOutcome,
  updateSpool
} from "../app/print-calculator/print-core.js";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const data = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
    const method = entry.method ?? 8;
    const compressed = method === 8 ? deflateRawSync(data) : data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, method, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, compressed.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, compressed);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(10, method, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, compressed.length, true);
    header.setUint32(24, data.length, true);
    header.setUint16(28, name.length, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), name);
    offset += 30 + name.length + compressed.length;
  }
  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const total = all.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of all) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out.buffer;
}

const sliceInfo = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <plate>
    <metadata key="index" value="1"/>
    <metadata key="printer_model_id" value="N2S"/>
    <metadata key="prediction" value="5400"/>
    <metadata key="weight" value="42.5"/>
    <metadata key="support_used" value="true"/>
    <object identify_id="1" name="Supporto &amp; cover" skipped="false"/>
    <filament id="1" tray_info_idx="GFA00" type="PLA" color="#FF0000" used_m="10.00" used_g="30.00"/>
    <filament id="2" tray_info_idx="GFG00" type="PETG" color="#00AAFF" used_m="4.00" used_g="12.50"/>
  </plate>
  <plate>
    <metadata key="index" value="2"/>
    <metadata key="prediction" value="1800"/>
    <filament id="1" type="PLA" color="#FF0000" used_m="2.00" used_g="6.00"/>
  </plate>
</config>`;

const plateGcode = `; HEADER_BLOCK_START
; BambuStudio 02.00.00.00
; total layer number: 120
; filament_density: 1.24,1.27
; filament_diameter: 1.75,1.75
; total estimated time: 1h 30m 0s
; HEADER_BLOCK_END
; CONFIG_BLOCK_START
; printer_model = Bambu Lab A1
; filament_type = PLA;PETG
; filament_colour = #FF0000;#00AAFF
; CONFIG_BLOCK_END
G28
`;

test("parse Bambu slice_info multi-plate and AMS slots", () => {
  const plates = parseBambuSliceInfo(sliceInfo);
  assert.equal(plates.length, 2);
  assert.equal(plates[0].predictionSeconds, 5400);
  assert.equal(plates[0].objects[0], "Supporto & cover");
  assert.deepEqual(plates[0].filaments.map((f) => [f.slot, f.material, f.grams]), [
    [1, "PLA", 30],
    [2, "PETG", 12.5]
  ]);
});

test("parse Bambu/Orca gcode header", () => {
  const parsed = parseGcodeHeader(plateGcode);
  assert.equal(parsed.slicer, "Bambu Studio");
  assert.equal(parsed.printerModel, "Bambu Lab A1");
  assert.equal(parsed.layerCount, 120);
  assert.equal(parsed.estimatedSeconds, 5400);
  assert.equal(parsed.filaments[1].material, "PETG");
});

test("parse synthetic .gcode.3mf with thumbnail and totals", async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]);
  const data = makeZip([
    { name: "Metadata/slice_info.config", data: sliceInfo },
    { name: "Metadata/project_settings.config", data: JSON.stringify({ printer_model: "Bambu Lab A1", filament_type: ["PLA", "PETG"] }) },
    { name: "Metadata/plate_1.gcode", data: plateGcode },
    { name: "Metadata/plate_2.gcode", data: plateGcode.replace("120", "40").replace("1h 30m", "30m") },
    { name: "Metadata/plate_1.png", data: png, method: 0 }
  ]);
  const parsed = await parsePrintFile({ name: "cover.gcode.3mf", data });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.printerModel, "Bambu Lab A1");
  assert.equal(parsed.estimatedSeconds, 7200);
  assert.equal(parsed.layerCount, 120);
  assert.equal(parsed.filaments[0].grams, 36);
  assert.equal(parsed.filaments[1].grams, 12.5);
  assert.equal(parsed.thumbnail.mime, "image/png");
  assert.equal(parsed.hash.length, 64);
});

test("unsliced STL and 3MF produce warning, not fake estimate", async () => {
  const stl = await parsePrintFile({ name: "pezzo.stl", data: new TextEncoder().encode("solid x").buffer });
  assert.equal(stl.ok, false);
  assert.equal(stl.code, "UNSLICED_MODEL");
  const data = makeZip([{ name: "3D/3dmodel.model", data: "<model/>" }]);
  const model = await parsePrintFile({ name: "pezzo.3mf", data });
  assert.equal(model.ok, false);
  assert.match(model.warnings[0].message, /senza G-code/);
});

test("plain Prusa and Cura gcode fallback", async () => {
  const prusa = `; generated by PrusaSlicer 2.9\n; estimated printing time (normal mode) = 2h 5m 0s\n; filament used [g] = 25.5\n; filament_type = PLA\nG28\n`;
  const parsedPrusa = await parsePrintFile({ name: "a.gcode", data: new TextEncoder().encode(prusa).buffer });
  assert.equal(parsedPrusa.slicer, "PrusaSlicer");
  assert.equal(parsedPrusa.filaments[0].grams, 25.5);

  const cura = `;FLAVOR:Marlin\n;TIME:3600\n;Filament used: 3.25m\n;LAYER_COUNT:80\nG28\n`;
  const parsedCura = await parsePrintFile({ name: "b.gcode", data: new TextEncoder().encode(cura).buffer });
  assert.equal(parsedCura.slicer, "Cura");
  assert.equal(parsedCura.estimatedSeconds, 3600);
  assert.ok(parsedCura.filaments[0].grams > 9 && parsedCura.filaments[0].grams < 10);
});

test("AMS suggestion is explicit and ambiguity is flagged", () => {
  const spools = [
    createSpool({ id: "red-a", material: "PLA", color: "#FF0000", amsSlot: 1, remainingGrams: 500 }),
    createSpool({ id: "red-b", material: "PLA", color: "#FE0101", amsSlot: 1, remainingGrams: 500 })
  ];
  const [match] = suggestSpoolMatches([{ slot: 1, material: "PLA", color: "#FF0000", grams: 30 }], spools);
  assert.equal(match.suggestedSpoolId, "red-a");
  assert.equal(match.requiresConfirmation, true);
  assert.equal(match.ambiguous, true);
});

test("cost and sale price use requested defaults", () => {
  assert.equal(DEFAULT_SETTINGS.electricityEurPerKwh, 0.32);
  assert.equal(DEFAULT_SETTINGS.electricityPresets[1].eurPerKwh, 0.4343);
  assert.equal(DEFAULT_SETTINGS.failureReservePercent, 5);
  assert.equal(DEFAULT_SETTINGS.marginPercent, 30);
  assert.equal(DEFAULT_SETTINGS.roundingEur, 0.5);
  assert.equal(DEFAULT_SETTINGS.laborEnabled, false);
  assert.equal(DEFAULT_SETTINGS.packagingEnabled, false);

  const print = createManualPrint({
    name: "test",
    estimatedSeconds: 36000,
    filaments: [{ slot: 1, material: "PLA", color: "#FF0000", grams: 100 }]
  });
  const spool = createSpool({ id: "s1", material: "PLA", color: "#FF0000", initialNetGrams: 1000, remainingGrams: 500, purchasePriceEur: 20 });
  const calculation = calculatePrintCost({
    print,
    spools: [spool],
    assignments: { 1: "s1" },
    printerProfile: createPrinterProfile({ id: "bambu-a1-pla", averageWatts: 120, purchasePriceEur: 300, lifetimeHours: 3000, maintenanceEurPerHour: 0.02 })
  });
  assert.equal(calculation.breakdown.filamentEur, 2);
  assert.equal(calculation.breakdown.electricityKwh, 1.2);
  assert.equal(calculation.breakdown.electricityEur, 0.38);
  assert.equal(calculation.breakdown.wearEur, 1.2);
  assert.ok(calculation.salePrice.recommendedEur >= calculation.salePrice.netBeforeRoundingEur);
  assert.equal(calculation.complete, true);
});

test("confirm printed deducts once and undo restores spool", () => {
  const state = createInitialState();
  const spool = createSpool({ id: "s1", material: "PLA", initialNetGrams: 1000, remainingGrams: 500, purchasePriceEur: 20 });
  state.spools = [spool];
  const print = createManualPrint({ estimatedSeconds: 3600, filaments: [{ slot: 1, material: "PLA", grams: 42.5 }] });
  const calculation = calculatePrintCost({ print, spools: [spool], assignments: { 1: "s1" } });
  const quote = createQuote({ print, calculation, assignments: { 1: "s1" } });
  state.quotes = [quote];

  const confirmed = confirmPrintOutcome(state, quote.id, { outcome: "success" });
  assert.equal(confirmed.state.spools[0].remainingGrams, 457.5);
  assert.throws(() => confirmPrintOutcome(confirmed.state, quote.id), /già confermato/);
  const undone = undoPrintOutcome(confirmed.state, quote.id);
  assert.equal(undone.state.spools[0].remainingGrams, 500);
  assert.equal(undone.state.quotes[0].status, "quote");
});

test("failed partial print deducts proportional estimate and can use actual grams", () => {
  const state = createInitialState();
  const spool = createSpool({ id: "s1", material: "PLA", remainingGrams: 500, purchasePriceEur: 20 });
  state.spools = [spool];
  const print = createManualPrint({ estimatedSeconds: 3600, filaments: [{ slot: 1, material: "PLA", grams: 100 }] });
  const calculation = calculatePrintCost({ print, spools: [spool], assignments: { 1: "s1" } });
  const quote = createQuote({ print, calculation, assignments: { 1: "s1" } });
  state.quotes = [quote];
  const failed = confirmPrintOutcome(state, quote.id, { outcome: "failed", completionPercent: 25 });
  assert.equal(failed.state.spools[0].remainingGrams, 475);
  assert.equal(failed.transactions[0].estimated, true);
});

test("state serialization round trip", () => {
  const state = createInitialState();
  state.spools = [createSpool({ id: "s1", material: "PETG", color: "#00AAFF" })];
  const restored = deserializeState(serializeState(state));
  assert.equal(restored.spools[0].material, "PETG");
  assert.equal(restored.settings.electricityEurPerKwh, 0.32);
});

test("unsafe ZIP path is rejected", async () => {
  const data = makeZip([{ name: "../Metadata/slice_info.config", data: sliceInfo }]);
  await assert.rejects(
    () => parsePrintFile({ name: "bad.gcode.3mf", data }),
    (error) => error.code === "UNSAFE_ZIP_PATH"
  );
});


test("v0.1.1 material display and materialBase are preserved", () => {
  assert.equal(PRINT_CALCULATOR_VERSION, "0.1.1");
  const silk = createSpool({ id: "silk", material: "PLA Silk", amsSlot: 2 });
  assert.equal(silk.material, "PLA Silk");
  assert.equal(silk.materialBase, "PLA");
  assert.equal(silk.amsSlot, 2);

  const other = createSpool({ id: "other", material: "Altro" });
  assert.equal(other.material, "Altro");
  assert.equal(other.materialBase, "ALTRO");
  assert.notEqual(other.materialBase, "PLA");

  const custom = createSpool({ id: "custom", material: "Filamento speciale X" });
  assert.equal(custom.material, "Filamento speciale X");
  assert.equal(custom.materialBase, "FILAMENTO SPECIALE X");
  assert.notEqual(custom.materialBase, "PLA");

  const state = createInitialState();
  state.spools = [silk, other, custom];
  const restored = deserializeState(serializeState(state));
  assert.deepEqual(restored.spools.map((spool) => [spool.material, spool.materialBase, spool.amsSlot]), [
    ["PLA Silk", "PLA", 2],
    ["Altro", "ALTRO", null],
    ["Filamento speciale X", "FILAMENTO SPECIALE X", null]
  ]);

  const [match] = suggestSpoolMatches(
    [{ slot: 2, material: "PLA", color: "#FF0000", grams: 10 }],
    [{ ...silk, color: "#FF0000", remainingGrams: 500 }]
  );
  assert.equal(match.suggestedSpoolId, "silk");
  assert.ok(match.candidates[0].reasons.includes("materiale"));
});

test("updateSpool preserves unspecified fields and amsSlot on undefined/null", () => {
  const existing = createSpool({
    id: "s1",
    brand: "Marca",
    material: "PLA Silk",
    color: "#FF0000",
    amsSlot: 3,
    remainingGrams: 700,
    purchasePriceEur: 22
  });
  const unchangedSlot = updateSpool(existing, { remainingGrams: 650, amsSlot: undefined });
  assert.equal(unchangedSlot.amsSlot, 3);
  assert.equal(unchangedSlot.brand, "Marca");
  assert.equal(unchangedSlot.material, "PLA Silk");
  assert.equal(unchangedSlot.materialBase, "PLA");
  assert.equal(unchangedSlot.remainingGrams, 650);

  const nullSlot = updateSpool(existing, { amsSlot: null, colorName: "Rosso" });
  assert.equal(nullSlot.amsSlot, 3);
  assert.equal(nullSlot.colorName, "Rosso");

  const moved = updateSpool(existing, { amsSlot: 4, material: "Altro" });
  assert.equal(moved.amsSlot, 4);
  assert.equal(moved.material, "Altro");
  assert.equal(moved.materialBase, "ALTRO");
  assert.equal(moved.purchasePriceEur, 22);
});

test("resolveActualGramsBySlot handles blank, zero, proportional and clamp", () => {
  const lines = [
    { slot: 1, grams: 30, spoolId: "a" },
    { slot: 2, grams: 10, spoolId: "b" },
    { slot: 3, grams: 99, spoolId: null }
  ];
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: "" }), { 1: 15, 2: 5 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: null }), { 1: 15, 2: 5 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: undefined }), { 1: 15, 2: 5 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: "0" }), { 1: 0, 2: 0 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: 0 }), { 1: 0, 2: 0 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 50, actualGramsRaw: "20" }), { 1: 15, 2: 5 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: 150, actualGramsRaw: "" }), { 1: 30, 2: 10 });
  assert.deepEqual(resolveActualGramsBySlot(lines, { completionPercent: -20, actualGramsRaw: "" }), { 1: 0, 2: 0 });
});

test("gcode over 300KB keeps tail filament, type, colour and time", async () => {
  const filler = "; filler\n".repeat(40000);
  const tail = [
    "; estimated printing time (normal mode) = 1h 2m 3s",
    "; filament used [g] = 18.75",
    "; filament_type = PETG",
    "; filament_colour = #00AAFF",
    "; total layer number: 77"
  ].join("\n");
  const text = `; generated by PrusaSlicer 2.9\n${filler}${tail}\n`;
  assert.ok(new TextEncoder().encode(text).byteLength > 300000);

  const header = parseGcodeHeader(text);
  assert.equal(header.estimatedSeconds, 3723);
  assert.equal(header.layerCount, 77);
  assert.equal(header.filaments[0].material, "PETG");
  assert.equal(header.filaments[0].color, "#00AAFF");
  assert.equal(header.filaments[0].grams, 18.75);

  const parsed = await parsePrintFile({ name: "grande.gcode", data: new TextEncoder().encode(text).buffer });
  assert.equal(parsed.estimatedSeconds, 3723);
  assert.equal(parsed.filaments[0].grams, 18.75);
});

test("3mf slice_info survives oversized plate gcode simulated by limits", async () => {
  const largePlate = `${plateGcode}${"; filler\n".repeat(5000)}`;
  const data = makeZip([
    { name: "Metadata/slice_info.config", data: sliceInfo },
    { name: "Metadata/plate_1.gcode", data: largePlate },
    { name: "Metadata/plate_2.gcode", data: largePlate }
  ]);
  const parsed = await parsePrintFile(
    { name: "grande.gcode.3mf", data },
    { maxPlateGcodeBytes: 1024 }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.estimatedSeconds, 7200);
  assert.equal(parsed.filaments[0].grams, 36);
  assert.equal(parsed.filaments[1].grams, 12.5);
  assert.ok(parsed.warnings.some((warning) => warning.code === "GCODE_ENTRY_TOO_LARGE"));
});

test("3mf oversized plate without slice_info is honest about missing data", async () => {
  const largePlate = `${plateGcode}${"; filler\n".repeat(5000)}`;
  const data = makeZip([{ name: "Metadata/plate_1.gcode", data: largePlate }]);
  const parsed = await parsePrintFile(
    { name: "senza-slice.gcode.3mf", data },
    { maxPlateGcodeBytes: 1024 }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.estimatedSeconds, null);
  assert.deepEqual(parsed.filaments, []);
  assert.ok(parsed.warnings.some((warning) => warning.code === "GCODE_ENTRY_TOO_LARGE"));
  assert.ok(parsed.warnings.some((warning) => warning.code === "MISSING_TIME"));
});

function readAppJs() {
  return readFileSync(new URL("../app/print-calculator/app.js", import.meta.url), "utf8");
}

test("static app.js tariff presets reset currentQuoteId", () => {
  const app = readAppJs();
  for (const id of ["tariffItaly", "tariffArera"]) {
    const index = app.indexOf(id);
    assert.notEqual(index, -1, `${id} non trovato in app.js`);
    const segment = app.slice(index, index + 2500);
    assert.match(segment, /currentQuoteId\s*=\s*null/, `${id} deve azzerare currentQuoteId`);
  }
  for (const id of ["completionPct", "actualGrams", "resultStatus"]) {
    assert.match(app, new RegExp(id), `${id} non trovato in app.js`);
  }
});

test("static app.js save is wrapped in try/catch and reports resultStatus", () => {
  const app = readAppJs();
  assert.match(app, /try\s*\{[\s\S]{0,4000}?(save|localStorage\.setItem|repository\.save)/);
  assert.match(app, /catch\s*(?:\([^)]*\))?\s*\{[\s\S]{0,2500}?resultStatus/);
});

test("gcode 300-500KB with header block still keeps tail summary", () => {
  const filler = "; filler\n".repeat(40000);
  const text = [
    "; HEADER_BLOCK_START",
    "; generated by BambuStudio",
    "; HEADER_BLOCK_END",
    filler,
    "; filament used [g] = 21.5",
    "; filament_type = PLA Silk",
    "; filament_colour = #E08A4C",
    "; total estimated time: 2h 0m 0s"
  ].join("\n");
  const bytes = new TextEncoder().encode(text).byteLength;
  assert.ok(bytes > 300000 && bytes < 500000);
  const parsed = parseGcodeHeader(text);
  assert.equal(parsed.filaments[0].grams, 21.5);
  assert.equal(parsed.filaments[0].color, "#E08A4C");
  assert.equal(parsed.estimatedSeconds, 7200);
});
