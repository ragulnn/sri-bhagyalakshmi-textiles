import { test } from "node:test";
import assert from "node:assert/strict";
import { detectImageType, checkUpload } from "../upload.js";

const pad = (b: Buffer, n = 200) => Buffer.concat([b, Buffer.alloc(Math.max(0, n - b.length), 0x20)]);
const PNG = pad(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from("IHDR")]));
const JPG = pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]));
const GIF = pad(Buffer.from("GIF89a"));
const WEBP = pad(Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 1, 0, 0]), Buffer.from("WEBPVP8 ")]));

test("recognises real image signatures", () => {
  assert.equal(detectImageType(PNG), "png");
  assert.equal(detectImageType(JPG), "jpg");
  assert.equal(detectImageType(GIF), "gif");
  assert.equal(detectImageType(WEBP), "webp");
});

test("rejects scripts, SVG, HTML, executables, archives and truncated headers", () => {
  const bad = [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    Buffer.from("<?php system($_GET['c']); ?>"),
    Buffer.from("<!doctype html><script>alert(1)</script>"),
    Buffer.from("MZ\x90\x00\x03\x00\x00\x00"),
    Buffer.from("\x7fELF\x02\x01\x01"),
    Buffer.from("PK\x03\x04"),
    Buffer.from("#!/bin/sh\nrm -rf /"),
    Buffer.from([0x89, 0x50, 0x4e, 0x47]), // PNG magic only, far too short
    Buffer.alloc(0)
  ].map((b) => pad(b));
  for (const b of bad) assert.equal(detectImageType(b), null);
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);
});

test("a PNG header without a real IHDR chunk is refused", () => {
  const fake = pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x58, 0x58, 0x58, 0x58]));
  assert.equal(detectImageType(fake), null);
});

test("declared Content-Type must match the real file type", () => {
  assert.deepEqual(checkUpload(PNG, "image/png"), { ok: true, ext: "png" });
  assert.deepEqual(checkUpload(PNG, "image/png; charset=binary"), { ok: true, ext: "png" });
  assert.deepEqual(checkUpload(JPG, "image/jpg"), { ok: true, ext: "jpg" });
  assert.ok("error" in checkUpload(PNG, "image/jpeg"));
  assert.ok("error" in checkUpload(PNG, "application/octet-stream"));
  assert.ok("error" in checkUpload(PNG, undefined));
});

test("a real image carrying embedded script or PHP is rejected (polyglot)", () => {
  for (const tail of ["<script>alert(1)</script>", "<?php echo 1; ?>", "<html><body>", "<svg onload=alert(1)>"]) {
    const r = checkUpload(Buffer.concat([PNG, Buffer.from(tail)]), "image/png");
    assert.ok("error" in r, tail);
  }
  // Ordinary XMP metadata is not mistaken for PHP
  assert.deepEqual(checkUpload(Buffer.concat([JPG, Buffer.from('<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>')]), "image/jpeg"), { ok: true, ext: "jpg" });
});
