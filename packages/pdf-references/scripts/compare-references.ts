// Compares Zotero's results with our own footnote matcher's: node scripts/compare-references.ts <pdf>...
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { PdfFile } from "@feed-reader/reader-engine";
import { overlap } from "@feed-reader/reader-engine/geometry";
import { findFootnotes } from "../src/footnotes.ts";
import { isSameMark } from "../src/marks.ts";
import type { Mark, MentionKind, PdfReferences, ReferenceTarget } from "../src/references.ts";
import { readReferences } from "../src/structured-text-references.ts";
import { createNodeDocumentWorker } from "../test-support/NodeDocumentWorker.ts";

interface Found {
  kind: MentionKind;
  mark: Mark;
  /** Several when the mark is a range. */
  targets: ReferenceTarget[];
}

const LISTED = 6;
const { positionals } = parseArgs({ allowPositionals: true });

function readOwnFootnotes(pdf: Uint8Array): PdfReferences {
  const file = new PdfFile(pdf);
  const pageIndexes = Array.from({ length: file.pageCount }, (_, index) => index);
  const mentions = pageIndexes.flatMap((pageIndex) => findFootnotes(file, pageIndex));
  file.close();
  return { mentions, webLinks: [] };
}

function listMarks({ mentions }: PdfReferences): Found[] {
  return mentions.flatMap(({ kind, marks, targets }) =>
    marks.map((mark) => ({ kind, mark, targets: marks.length === 1 ? targets : [targets[mark.targetIndex]!] })),
  );
}

function isSameTarget(a: Found, b: Found): boolean {
  return a.targets.some((targetA) =>
    b.targets.some((targetB) => targetA.pageIndex === targetB.pageIndex && overlap(targetA.box, targetB.box)),
  );
}

function describe({ kind, mark, targets }: Found): string {
  const target = targets[0]!;
  return `p${mark.pageIndex + 1} ${kind} [${target.label ?? ""}] ${target.text.slice(0, 70)}`;
}

function list(title: string, found: Found[]): void {
  if (found.length === 0) return;
  console.log(`    ${title}: ${found.length}`);
  for (const one of found.slice(0, LISTED)) console.log(`      ${describe(one)}`);
}

function compare(own: Found[], zotero: Found[]): void {
  const matches = own.map((one) => zotero.filter((candidate) => isSameMark(one.mark, candidate.mark)));
  const missed = own.filter((_, index) => matches[index]!.length === 0);
  const disagreed = own.filter((one, index) => {
    const candidates = matches[index]!;
    return candidates.length > 0 && !candidates.some((candidate) => isSameTarget(one, candidate));
  });
  const extra = zotero.filter((one) => !own.some((candidate) => isSameMark(one.mark, candidate.mark)));
  list("only own", missed);
  list("own points elsewhere", disagreed);
  console.log(`    only zotero: ${extra.length}`);
}

async function timed(name: string, find: () => Promise<PdfReferences>): Promise<Found[]> {
  const started = performance.now();
  const found = listMarks(await find());
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const kinds = (["citation", "footnote", "figure"] as const).map(
    (kind) => `${found.filter((one) => one.kind === kind).length} ${kind}`,
  );
  console.log(`  ${name.padEnd(7)} ${seconds}s  ${kinds.join(", ")}`);
  return found;
}

for (const path of positionals) {
  const pdf = new Uint8Array(readFileSync(path));
  console.log(basename(path));
  const zotero = await timed("zotero", async () =>
    readReferences(await createNodeDocumentWorker().readStructuredText(pdf)),
  );
  const own = await timed("own", async () => readOwnFootnotes(pdf));
  compare(own, zotero);
}
