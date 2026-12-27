// Mac archive/container unwrappers — pure JS, browser-portable (no fs/zlib/Buffer).
//
// Kaleidoscope schemes were distributed as classic-Mac transfer wrappers, because a
// raw resource fork doesn't survive a non-HFS filesystem or an FTP transfer. This
// module takes whatever a user drops and recovers the RAW RESOURCE FORK bytes that
// the rest of the pipeline expects (resource-fork.js → convert.js). It handles the
// toolchain-free formats:
//
//   • MacBinary I/II/III — 128-byte header, then data fork, then resource fork.
//   • AppleSingle / AppleDouble — an entry table; the resource fork is entry id 2.
//   • BinHex 4.0 (.hqx) — 6-bit ASCII + RLE90, forks length-prefixed.
//   • raw resource fork — passed through unchanged.
//
// StuffIt (.sit) is DETECTED here but decoded ELSEWHERE: loadKaleidoscopeScheme intercepts
// 'stuffit' and routes it to the munbox WASM decoder (tools/sit-wasm/). This module stays
// pure JS, so unwrapToResourceFork() still throws for .sit if called directly (i.e. bypassing
// the loader) rather than pulling WASM into the conversion core.
//
// Format references:
//   MacBinary II:  https://files.stairways.com/other/macbinaryii-standard-info.txt
//   AppleSingle/Double: RFC 1740 (the entry table + entry ids)
//   BinHex 4.0:    RFC 1741 (the 6-bit alphabet, RLE90, the fork layout)

/** @typedef {'macbinary'|'applesingle'|'appledouble'|'binhex'|'stuffit'|'compactpro'|'raw'} ContainerKind */

const u32 = (b, o) => {
  if (o < 0 || o + 4 > b.length) throw new RangeError('Container header truncated');
  return (b[o] * 0x1000000) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
};
const u16 = (b, o) => {
  if (o < 0 || o + 2 > b.length) throw new RangeError('Container header truncated');
  return (b[o] << 8) | b[o + 1];
};

/** ASCII-decode the first `n` bytes (for sniffing text headers / magic strings). */
function asciiHead(bytes, n = 128) {
  let s = '';
  const lim = Math.min(n, bytes.length);
  for (let i = 0; i < lim; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

/** Classic StuffIt (SIT! / ST46..STi4 + rLau) or StuffIt 5 signature. */
export function isStuffItHeader(bytes) {
  if (!bytes || bytes.length < 16) return false;
  const head = asciiHead(bytes, 16);
  if (head.startsWith('SIT!') || head.startsWith('StuffIt')) return true;
  return /^ST(?:46|50|60|65|in|i[234])/.test(head) && head.slice(10, 14) === 'rLau';
}

/** Single-volume Compact Pro (.cpt) header: magic 0x01, volume 0x01, valid directory offset. */
export function isCompactProHeader(bytes) {
  if (!bytes || bytes.length < 15 || bytes[0] !== 0x01 || bytes[1] !== 0x01) return false;
  if (bytes.length >= 16) {
    const dataOff = u32(bytes, 0), mapOff = u32(bytes, 4), dataLen = u32(bytes, 8), mapLen = u32(bytes, 12);
    if (dataOff >= 16 && dataOff + dataLen <= bytes.length && mapOff >= 16 && mapOff + mapLen <= bytes.length) {
      return false;
    }
  }
  const dirOffset = u32(bytes, 4);
  return dirOffset >= 8 && dirOffset <= 0x10000000 && dirOffset + 7 <= bytes.length;
}

/**
 * Identify the container format of a dropped file from its bytes. Best-effort: returns
 * 'raw' when nothing else matches (the downstream resource-fork parser then gives a
 * precise error if it isn't actually a fork).
 * @param {Uint8Array} bytes
 * @returns {ContainerKind}
 */
export function detectContainer(bytes) {
  if (!bytes || bytes.length < 15) return 'raw';

  if (bytes.length >= 16) {
    // AppleSingle (0x00051600) / AppleDouble (0x00051607): exact 4-byte magic.
    const magic = u32(bytes, 0);
    if (magic === 0x00051600) return 'applesingle';
    if (magic === 0x00051607) return 'appledouble';

    // StuffIt: classic archives ("SIT!" or "ST46".."STi4" + "rLau" at offset 10) or
    // StuffIt 5 ("StuffIt (c)1997-").
    if (isStuffItHeader(bytes)) return 'stuffit';
  }

  // BinHex 4.0: a text file whose preamble names BinHex, with a ':'-delimited stream.
  const textHead = asciiHead(bytes, 256);
  if (/\(This file must be converted with BinHex/i.test(textHead) || /BinHex 4\.0/i.test(textHead)) return 'binhex';

  // MacBinary: no magic. Heuristic per the MacBinary II spec — byte[0] (old version)
  // and byte[74] (zero) are 0, the filename length (byte[1]) is 1..63, and the
  // declared fork sizes fit the file. Also accepts data-fork-only MacBinary when the
  // data fork wraps a StuffIt or Compact Pro archive (.sit.bin / .cpt.bin).
  if (bytes.length >= 128 && bytes[0] === 0 && bytes[74] === 0 && bytes[1] >= 1 && bytes[1] <= 63) {
    const dataLen = u32(bytes, 83);
    const rsrcLen = u32(bytes, 87);
    const total = 128 + roundUp128(dataLen) + roundUp128(rsrcLen);
    if (total <= bytes.length + 128) {
      if (rsrcLen > 0) return 'macbinary';
      if (dataLen >= 15 && 128 + dataLen <= bytes.length) {
        const inner = bytes.subarray(128, 128 + dataLen);
        if (isStuffItHeader(inner) || isCompactProHeader(inner)) return 'macbinary';
      }
    }
  }

  if (isCompactProHeader(bytes)) return 'compactpro';

  return 'raw';
}

const roundUp128 = (n) => Math.ceil(n / 128) * 128;

/**
 * Recover the raw resource-fork bytes from any pure-JS container. A raw fork passes
 * through unchanged. Throws a clear error for StuffIt / Compact Pro or a malformed wrapper.
 * @param {Uint8Array} bytes
 * @param {ContainerKind} [kind] precomputed kind (else auto-detected)
 * @returns {Uint8Array} the resource fork
 */
export function unwrapToResourceFork(bytes, kind = detectContainer(bytes)) {
  switch (kind) {
    case 'raw': return bytes;
    case 'macbinary': return unwrapMacBinary(bytes);
    case 'applesingle':
    case 'appledouble': return unwrapAppleSingleDouble(bytes);
    case 'binhex': return decodeBinHex(bytes).rsrc;
    case 'stuffit':
      // Reached only if called DIRECTLY on .sit bytes — loadKaleidoscopeScheme handles .sit via
      // the munbox WASM decoder (tools/sit-wasm/) before calling here, to keep this module pure.
      throw new Error('StuffIt (.sit) must be decoded via tools/sit-wasm (loadKaleidoscopeScheme does this automatically); unwrapToResourceFork handles only .hqx / MacBinary / AppleSingle·Double / raw forks.');
    case 'compactpro':
      throw new Error('Compact Pro (.cpt) must be decoded via tools/sit-wasm (loadKaleidoscopeScheme does this automatically); unwrapToResourceFork handles only .hqx / MacBinary / AppleSingle·Double / raw forks.');
    default:
      throw new Error(`unwrapToResourceFork: unknown container kind "${kind}"`);
  }
}

/**
 * Unwrap a pure-JS transfer wrapper, or return `{ wasmBytes }` when the input (or an
 * outer BinHex / MacBinary data fork, e.g. `.sit.hqx` / `.sit.bin`) holds a StuffIt or
 * Compact Pro archive for `tools/sit-wasm`.
 * @param {Uint8Array} bytes
 * @param {ContainerKind} [kind]
 * @returns {{ fork?: Uint8Array, wasmBytes?: Uint8Array }}
 */
export function unwrapContainerOrWasmPayload(bytes, kind = detectContainer(bytes)) {
  if (kind === 'stuffit' || kind === 'compactpro') return { wasmBytes: bytes };
  if (kind === 'macbinary') {
    if (!bytes || bytes.length < 128) throw new Error('MacBinary: header truncated (< 128 bytes)');
    const dataLen = u32(bytes, 83);
    if (dataLen >= 15 && 128 + dataLen <= bytes.length) {
      const inner = bytes.subarray(128, 128 + dataLen);
      if (isStuffItHeader(inner) || isCompactProHeader(inner)) return { wasmBytes: inner };
    }
    return { fork: unwrapMacBinary(bytes) };
  }
  if (kind === 'binhex') {
    const decoded = decodeBinHex(bytes);
    if (decoded.data.length >= 15
        && (isStuffItHeader(decoded.data) || isCompactProHeader(decoded.data))) {
      return { wasmBytes: decoded.data };
    }
    if (decoded.rsrc.length === 0) throw new Error('BinHex: this file has no resource fork (data-fork only)');
    return { fork: decoded.rsrc };
  }
  return { fork: unwrapToResourceFork(bytes, kind) };
}

/** MacBinary: 128-byte header → data fork (padded to 128) → resource fork (padded). */
export function unwrapMacBinary(bytes) {
  if (!bytes || bytes.length < 128) throw new Error('MacBinary: header truncated (< 128 bytes)');
  const dataLen = u32(bytes, 83);
  const rsrcLen = u32(bytes, 87);
  const rsrcStart = 128 + roundUp128(dataLen);
  if (rsrcLen === 0) throw new Error('MacBinary: this file has no resource fork (data-fork only)');
  if (rsrcStart + rsrcLen > bytes.length) throw new Error('MacBinary: resource fork runs past end of file (truncated?)');
  return bytes.slice(rsrcStart, rsrcStart + rsrcLen);
}

/** AppleSingle/AppleDouble: entry table → resource fork is entry id 2. */
export function unwrapAppleSingleDouble(bytes) {
  // magic(4) version(4) filler(16) numEntries(2) @24, then 12-byte entries @26.
  if (!bytes || bytes.length < 26) throw new Error('AppleSingle/Double: header truncated (< 26 bytes)');
  const numEntries = u16(bytes, 24);
  if (26 + numEntries * 12 > bytes.length) throw new Error('AppleSingle/Double: entry table runs past end of file');
  for (let i = 0; i < numEntries; i++) {
    const o = 26 + i * 12;
    const id = u32(bytes, o);
    if (id === 2) { // 2 = resource fork
      const off = u32(bytes, o + 4);
      const len = u32(bytes, o + 8);
      if (off + len > bytes.length) throw new Error('AppleSingle/Double: resource-fork entry runs past end of file');
      return bytes.slice(off, off + len);
    }
  }
  throw new Error('AppleSingle/Double: no resource-fork entry (id 2) — data-fork only?');
}

// BinHex 4.0 — the 64-char 6-bit alphabet (RFC 1741), index = 6-bit value.
// Exported so a symmetric encoder (e.g. the round-trip test) can't drift from it.
export const BINHEX_ALPHABET = '!"#$%&\'()*+,-012345689@ABCDEFGHIJKLMNPQRSTUVXYZ[`abcdefhijklmpqr';
if (BINHEX_ALPHABET.length !== 64) throw new Error('BinHex alphabet must be 64 chars'); // typo guard
const BINHEX_DECODE = (() => { const m = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) m[BINHEX_ALPHABET.charCodeAt(i)] = i; return m; })();

/**
 * Decode a BinHex 4.0 (.hqx) stream → its forks. Returns the filename + data + resource
 * forks (we use the resource fork). Verifies structure, not the CRCs (a CRC mismatch
 * shouldn't block recovering bytes that decode cleanly).
 * @param {Uint8Array} bytes
 * @returns {{ name: string, data: Uint8Array, rsrc: Uint8Array }}
 */
export function decodeBinHex(bytes) {
  const text = asciiHead(bytes, bytes.length);
  // Anchor after the RFC 1741 preamble line when present so colons in mail headers
  // or trailing footers cannot corrupt the ':'-delimited payload slice.
  const preamble = /\(This file must be converted with BinHex[^\r\n]*|BinHex 4\.0[^\r\n]*/i.exec(text);
  const searchFrom = preamble ? preamble.index + preamble[0].length : 0;
  const start = text.indexOf(':', searchFrom);
  const end = start >= 0 ? text.indexOf(':', start + 1) : -1;
  if (start < 0 || end <= start) throw new Error('BinHex: no ":"-delimited data stream found');
  const payload = text.slice(start + 1, end);

  // 1) 6-bit ASCII → bytes (4 chars → 3 bytes), skipping whitespace/newlines.
  const sixbit = [];
  let acc = 0, nbits = 0;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    if (c === 0x0a || c === 0x0d || c === 0x20 || c === 0x09) continue; // CR/LF/space/tab
    const v = c < 128 ? BINHEX_DECODE[c] : -1;
    if (v < 0) throw new Error(`BinHex: invalid character 0x${c.toString(16)} in stream`);
    acc = (acc << 6) | v; nbits += 6;
    if (nbits >= 8) { nbits -= 8; sixbit.push((acc >> nbits) & 0xff); }
  }

  // 2) RLE90 expansion: 0x90 marks a run — <byte><0x90><count>. count 0 ⇒ literal 0x90.
  const out = [];
  for (let i = 0; i < sixbit.length; i++) {
    const b = sixbit[i];
    if (b === 0x90) {
      if (i + 1 >= sixbit.length) throw new Error('BinHex: truncated RLE90 escape at end of stream');
      const count = sixbit[++i];
      if (count === 0) { out.push(0x90); } // escaped literal
      else if (count === 1) { throw new Error('BinHex: invalid RLE90 repeat count 1'); }
      else {
        if (out.length === 0) throw new Error('BinHex: RLE90 repeat before any literal byte');
        const last = out[out.length - 1];
        for (let k = 1; k < count; k++) out.push(last);
      }
    } else {
      out.push(b);
    }
  }
  const buf = Uint8Array.from(out);

  // 3) Parse the header + forks.
  if (buf.length < 1) throw new Error('BinHex: empty decoded stream');
  let p = 0;
  const nameLen = buf[p++];
  if (buf.length < 22 + nameLen) throw new Error('BinHex: header truncated');
  let name = '';
  for (let i = 0; i < nameLen; i++) name += String.fromCharCode(buf[p++]);
  p++; // version byte (0x00)
  p += 4; // type
  p += 4; // creator
  p += 2; // flags
  const dataLen = u32(buf, p); p += 4;
  const rsrcLen = u32(buf, p); p += 4;
  p += 2; // header CRC
  if (p + dataLen + 2 > buf.length) throw new Error('BinHex: data fork truncated (declared longer than stream)');
  const data = buf.slice(p, p + dataLen); p += dataLen;
  p += 2; // data CRC
  if (p + rsrcLen + 2 > buf.length) throw new Error('BinHex: resource fork truncated (declared longer than stream)');
  const rsrc = buf.slice(p, p + rsrcLen); p += rsrcLen;
  return { name, data, rsrc };
}
