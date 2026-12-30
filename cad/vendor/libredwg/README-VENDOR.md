# Vendored: @mlightcad/libredwg-web 0.10.4 (GPL-3.0)
LibreDWG WASM DWG parser, read-only import only. Lazy-loaded via Web Worker
(modules/113-dwg-worker.js) when a .dwg file is opened; converts DWG to DXF
text for the existing DXF import core. DWG writing is not supported.
Upstream: https://github.com/mlightcad/libredwg-web (GPL-3.0)
Encoding: libredwg-web.wasm ships as wasm/libredwg-web.wasm.gz.b64.txt
(gzip+base64 text, decoded in modules/113-dwg-worker.js) so the tree is
UTF-8-only for snapshot push. Original wasm sha256 below.
sha256: 832809c95264a6258ff2896c4967b6eed330cf9c1af2b41b8f93aeb9fccb222b
