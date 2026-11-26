import type { ChantPiece } from '../types/chant';
import {
  CLEF_CHARS,
  accidentalChar,
  encodeLineToMeinrad,
  encodeTokenToMeinrad,
  getBFlatStaffPos,
  getFirstPitchOfLine,
  pua,
} from './meinradEngine';

// --- Minimal zero-dependency Store-ZIP builder for valid OpenXML (.docx) files ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export function createStoreZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // local signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0, true); // flags
    lv.setUint16(8, 0, true); // compression: store (0)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralStart = offset;
  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralStart, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const result = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(endRecord, cursor);
  return result;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface DocxExportOptions {
  includeLyrics?: boolean;
  embedPngPlate?: Uint8Array;
  plateWidthPx?: number;
  plateHeightPx?: number;
}

/**
 * Generates a valid Microsoft Word / LibreOffice `.docx` file containing:
 * - Liturgical title, mode, source reference, and rubric note
 * - Native Meinrad font music runs (for desktop Word/LibreOffice editing & lyric underlay)
 * - Optional embedded 300-DPI PNG plate (so Android/iOS/web viewers render crisp chant
 *   even without Meinrad.ttf installed on the operating system!)
 */
export function buildMeinradDocx(piece: ChantPiece, options: DocxExportOptions = {}): Uint8Array {
  const { includeLyrics = true, embedPngPlate, plateWidthPx = 1800, plateHeightPx = 900 } = options;
  const encoder = new TextEncoder();

  const bodyParagraphs: string[] = [];

  // Title paragraph
  bodyParagraphs.push(`
    <w:p>
      <w:pPr><w:spacing w:after="60"/></w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
          <w:b/>
          <w:sz w:val="36"/>
          <w:color w:val="1C1917"/>
        </w:rPr>
        <w:t>${escapeXml(piece.title || 'Untitled Chant')}</w:t>
      </w:r>
    </w:p>
  `);

  // Liturgical metadata line
  const metaText = [
    piece.liturgicalType,
    piece.mode ? `Mode ${piece.mode}` : '',
    piece.sourceRef,
  ]
    .filter(Boolean)
    .join('  ·  ');

  if (metaText) {
    bodyParagraphs.push(`
      <w:p>
        <w:pPr><w:spacing w:after="140"/></w:pPr>
        <w:r>
          <w:rPr>
            <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
            <w:i/>
            <w:sz w:val="20"/>
            <w:color w:val="9B2226"/>
          </w:rPr>
          <w:t>${escapeXml(metaText)}</w:t>
        </w:r>
      </w:p>
    `);
  }

  if (piece.rubricNote.trim()) {
    bodyParagraphs.push(`
      <w:p>
        <w:pPr><w:spacing w:after="160"/></w:pPr>
        <w:r>
          <w:rPr>
            <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
            <w:i/>
            <w:sz w:val="18"/>
            <w:color w:val="9B2226"/>
          </w:rPr>
          <w:t>${escapeXml(piece.rubricNote.trim())}</w:t>
        </w:r>
      </w:p>
    `);
  }

  // Optional embedded high-DPI PNG plate (universal Android/iOS compatibility)
  if (embedPngPlate && embedPngPlate.length > 0) {
    // Fit within 6.2 inches page width (1 inch = 914400 EMUs)
    const maxWidthEmu = Math.round(6.2 * 914400);
    const aspect = plateHeightPx / Math.max(1, plateWidthPx);
    const widthEmu = maxWidthEmu;
    const heightEmu = Math.round(maxWidthEmu * aspect);

    bodyParagraphs.push(`
      <w:p>
        <w:pPr><w:spacing w:after="200"/></w:pPr>
        <w:r>
          <w:drawing>
            <wp:inline distT="0" distB="0" distL="0" distR="0"
              xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
              <wp:extent cx="${widthEmu}" cy="${heightEmu}"/>
              <wp:docPr id="1" name="Chant Engraving Plate"/>
              <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                    <pic:nvPicPr>
                      <pic:cNvPr id="0" name="plate.png"/>
                      <pic:cNvPicPr/>
                    </pic:nvPicPr>
                    <pic:blipFill>
                      <a:blip r:embed="rId1"/>
                      <a:stretch><a:fillRect/></a:stretch>
                    </pic:blipFill>
                    <pic:spPr>
                      <a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm>
                      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                    </pic:spPr>
                  </pic:pic>
                </a:graphicData>
              </a:graphic>
            </wp:inline>
          </w:drawing>
        </w:r>
      </w:p>
    `);
  }

  // Native editable Saint Meinrad font runs + aligned lyric lines
  if (!embedPngPlate) {
    piece.lines.forEach((line, idx) => {
      const nextPitch =
        idx < piece.lines.length - 1 ? getFirstPitchOfLine(piece.lines[idx + 1]) : undefined;
      const musicStr = encodeLineToMeinrad(line, nextPitch);

      bodyParagraphs.push(`
        <w:p>
          <w:pPr><w:spacing w:before="120" w:after="20"/></w:pPr>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Meinrad" w:hAnsi="Meinrad" w:cs="Meinrad"/>
              <w:sz w:val="72"/>
              <w:color w:val="1C1917"/>
            </w:rPr>
            <w:t xml:space="preserve">${escapeXml(musicStr)}</w:t>
          </w:r>
        </w:p>
      `);

      if (includeLyrics) {
        const lyricLine = line.tokens
          .map((t) => t.syllable.trim())
          .filter(Boolean)
          .join('   ');
        if (lyricLine) {
          bodyParagraphs.push(`
            <w:p>
              <w:pPr><w:spacing w:before="0" w:after="160"/></w:pPr>
              <w:r>
                <w:rPr>
                  <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
                  <w:sz w:val="22"/>
                  <w:color w:val="292524"/>
                </w:rPr>
                <w:t xml:space="preserve">${escapeXml(lyricLine)}</w:t>
              </w:r>
            </w:p>
          `);
        }
      }
    });
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParagraphs.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${embedPngPlate ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${
    embedPngPlate
      ? '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/plate.png"/>'
      : ''
  }
</Relationships>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'word/document.xml', data: encoder.encode(documentXml) },
    { name: 'word/_rels/document.xml.rels', data: encoder.encode(docRelsXml) },
  ];

  if (embedPngPlate) {
    entries.push({ name: 'word/media/plate.png', data: embedPngPlate });
  }

  return createStoreZip(entries);
}

/**
 * Renders the chant piece onto an offscreen high-DPI Canvas using the loaded
 * Meinrad TTF font and serif typography, returning a PNG data URL & bytes.
 * Completely solves Android / iOS / LaTeX / Word environments lacking Meinrad.ttf.
 */
export async function renderPieceToPng(
  piece: ChantPiece,
  scale = 2
): Promise<{ dataUrl: string; bytes: Uint8Array; width: number; height: number }> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas export requires a browser environment');
  }
  await document.fonts.ready;

  const baseWidth = 960;
  const paddingX = 56;
  const paddingTop = 52;
  const lineBlockHeight = 128;
  const headerHeight = piece.rubricNote.trim() ? 116 : 86;
  const baseHeight = Math.max(280, paddingTop + headerHeight + piece.lines.length * lineBlockHeight + 44);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(baseWidth * scale);
  canvas.height = Math.round(baseHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context');

  ctx.scale(scale, scale);

  // Archival white plate background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, baseWidth, baseHeight);

  // Header metadata
  ctx.fillStyle = '#9B2226';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  const meta = [piece.liturgicalType, piece.mode ? `Mode ${piece.mode}` : '', piece.sourceRef]
    .filter(Boolean)
    .join('  ·  ');
  ctx.fillText(meta.toUpperCase(), paddingX, paddingTop);

  // Title
  ctx.fillStyle = '#1C1917';
  ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(piece.title || 'Untitled Chant', paddingX, paddingTop + 34);

  if (piece.rubricNote.trim()) {
    ctx.fillStyle = '#9B2226';
    ctx.font = 'italic 15px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(piece.rubricNote.trim(), paddingX, paddingTop + 58);
  }

  // Hairline rule under title
  const ruleY = paddingTop + headerHeight - 24;
  ctx.strokeStyle = '#E2DBD0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(paddingX, ruleY);
  ctx.lineTo(baseWidth - paddingX, ruleY);
  ctx.stroke();

  // Render each chant line with token-aligned lyric underlay
  const meinradSize = 72;
  const lyricFont = '500 19px "Cormorant Garamond", Georgia, serif';

  piece.lines.forEach((line, lineIdx) => {
    const staffY = paddingTop + headerHeight + lineIdx * lineBlockHeight + 48;
    const lyricY = staffY + 34;
    let cursorX = paddingX;

    // Draw clef + key flat
    ctx.fillStyle = '#1C1917';
    ctx.font = `${meinradSize}px "Meinrad", serif`;
    let clefPrefix = CLEF_CHARS[line.clef] + 'v';
    if (line.bFlatKey) {
      const bPos = getBFlatStaffPos(line.clef);
      if (bPos !== null) clefPrefix += accidentalChar('flat', bPos) + 'v';
    } else {
      clefPrefix += 'v';
    }
    ctx.fillText(clefPrefix, cursorX, staffY);
    cursorX += ctx.measureText(clefPrefix).width;

    // Draw each token & center its syllable directly beneath its neume width
    line.tokens.forEach((token, tokIdx) => {
      const glyphs = encodeTokenToMeinrad(token);
      ctx.font = `${meinradSize}px "Meinrad", serif`;
      ctx.fillStyle = '#1C1917';
      const glyphW = ctx.measureText(glyphs).width;

      const syl = token.syllable.trim();
      ctx.font = lyricFont;
      const sylW = syl ? ctx.measureText(syl).width : 0;

      // Ensure empty staff continuity if syllable is wider than neume
      const slotW = Math.max(glyphW, sylW > 0 ? sylW + 10 : 0);

      ctx.font = `${meinradSize}px "Meinrad", serif`;
      ctx.fillText(glyphs, cursorX, staffY);

      if (slotW > glyphW + 2) {
        const fillStart = cursorX + glyphW;
        const gap = slotW - glyphW;
        const unitW = ctx.measureText('b').width || 4;
        const count = Math.ceil(gap / unitW);
        ctx.fillText('b'.repeat(count), fillStart, staffY);
      }

      if (syl) {
        ctx.font = lyricFont;
        ctx.fillStyle = lineIdx === 0 && tokIdx === 0 && piece.dropCap ? '#9B2226' : '#292524';
        ctx.fillText(syl, cursorX, lyricY);
      }

      cursorX += slotW;
    });

    // Optional Custos at line end
    if (line.showCustos && lineIdx < piece.lines.length - 1) {
      const nextPitch = getFirstPitchOfLine(piece.lines[lineIdx + 1]);
      if (nextPitch !== undefined) {
        ctx.font = `${meinradSize}px "Meinrad", serif`;
        ctx.fillStyle = '#1C1917';
        ctx.fillText('v' + pua(0xEAA, Math.min(nextPitch, 10)), cursorX, staffY);
      }
    }
  });

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return { dataUrl, bytes, width: canvas.width, height: canvas.height };
}

/**
 * Generates a standalone vector SVG figure with Meinrad text runs and lyric underlay.
 */
export function buildPieceSvg(piece: ChantPiece): string {
  const width = 960;
  const paddingX = 52;
  const lineBlockHeight = 120;
  const height = 140 + piece.lines.length * lineBlockHeight;

  const linesXml = piece.lines
    .map((line, idx) => {
      const nextPitch =
        idx < piece.lines.length - 1 ? getFirstPitchOfLine(piece.lines[idx + 1]) : undefined;
      const music = encodeLineToMeinrad(line, nextPitch);
      const lyrics = line.tokens
        .map((t) => t.syllable.trim())
        .filter(Boolean)
        .join('   ');
      const y = 145 + idx * lineBlockHeight;
      return `
      <text x="${paddingX}" y="${y}" font-family="Meinrad, serif" font-size="52" fill="#1C1917">${escapeXml(music)}</text>
      ${
        lyrics
          ? `<text x="${paddingX + 38}" y="${y + 34}" font-family="Cormorant Garamond, Georgia, serif" font-size="18" fill="#292524">${escapeXml(lyrics)}</text>`
          : ''
      }`;
    })
    .join('\n');

  const meta = [piece.liturgicalType, piece.mode ? `Mode ${piece.mode}` : '', piece.sourceRef]
    .filter(Boolean)
    .join(' · ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <text x="${paddingX}" y="44" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="600" letter-spacing="1.2" fill="#9B2226">${escapeXml(meta.toUpperCase())}</text>
  <text x="${paddingX}" y="78" font-family="Cormorant Garamond, Georgia, serif" font-size="30" font-weight="600" fill="#1C1917">${escapeXml(piece.title || 'Untitled Chant')}</text>
  <line x1="${paddingX}" y1="96" x2="${width - paddingX}" y2="96" stroke="#E2DBD0" stroke-width="1"/>
  ${linesXml}
</svg>`;
}
