# Vendored: Noto Sans CJK TC glyph packs (SIL OFL 1.1)

Subset glyph packs for embedding Chinese text in PLOT PDF output
(modules/103-plot-print-page-setup-v01.js). Lazy-loaded only when a
PLOT PDF contains non-Latin text; never loaded for ordinary CAD use.

- Source: system `fonts-noto-cjk` package,
  `/usr/share/fonts/opentype/noto/NotoSansCJK-{Regular,Bold}.ttc`,
  face `NotoSansCJKtc-*` (Version 2.004). License: SIL Open Font
  License 1.1, see LICENSE-OFL.txt (copyright notices retained there).
  No Reserved Font Name is declared in the source copyright statements.
- Charset per weight: Big5 symbol area + Big5 common-use tier
  (two-byte codes A140–C67E) plus general/CJK punctuation, kana,
  bopomofo, fullwidth forms, Greek, Cyrillic — 6134 glyphs + .notdef
  actually present in the TC face. Big5 secondary tier (7652 rarer
  hanzi) and Hangul are not included; PLOT PDF falls back to the
  previous non-embedded named CID font for uncovered characters.
- Modification: subset + desubroutinized + hint-stripped with
  fontTools (tools/build-cjk-font-pack.py regenerates both packs).
  Charstrings are copied verbatim into a per-document CID-keyed CFF
  (FontFile3 / CIDFontType0C) in the browser, so each PDF embeds only
  the glyphs it uses.
- Encoding: `*.pack.gz.b64.txt` (gzip+base64 text, decoded in
  module 103) so the tree stays UTF-8-only for snapshot push
  (libredwg precedent).

Sizes (2026-12-31):
- noto-sans-cjk-tc-regular.pack.gz.b64.txt — 1,498,789 B
  (pack 1,363,704 B, gzip 1,109,491 B)
  pack sha256 55542369f9f4bc439c5d680cc98539f9c1e25993713ba1c84019b4f484c6ed30
- noto-sans-cjk-tc-bold.pack.gz.b64.txt — 1,508,880 B
  (pack 1,351,841 B, gzip 1,116,961 B)
  pack sha256 d199968464e481904073ee45bd3b1c59ea1ffc38c2b18e4d0029a4c817d6e7b0
