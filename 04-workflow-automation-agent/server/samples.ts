import fs from "node:fs/promises";
import path from "node:path";
import { SAMPLE_DATASETS, type SampleDatasetInfo, type SampleId } from "../shared/schema.js";

export function getSampleInfo(sampleId: SampleId): SampleDatasetInfo {
  const found = SAMPLE_DATASETS.find((s) => s.id === sampleId);
  if (!found) {
    throw new Error(`Unknown sample dataset: ${sampleId}`);
  }
  return found;
}

export function resolveSamplePath(sampleId: SampleId): string {
  const info = getSampleInfo(sampleId);
  return path.resolve(process.cwd(), "samples", info.filename);
}

export async function loadSampleBuffer(sampleId: SampleId): Promise<{
  info: SampleDatasetInfo;
  buffer: Buffer;
}> {
  const info = getSampleInfo(sampleId);
  const filePath = resolveSamplePath(sampleId);
  const buffer = await fs.readFile(filePath);
  return { info, buffer };
}
