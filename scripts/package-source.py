#!/usr/bin/env python3
"""Create a source-only archive, excluding generated builds and credentials."""
from pathlib import Path
import zipfile
root = Path(__file__).resolve().parent.parent
output = root.parent / 'work-route-desktop-source.zip'
include = ['src','src-tauri/src','src-tauri/icons','src-tauri/capabilities','src-tauri/desktop','tests','scripts']
files = [root / name for name in ['package.json','package-lock.json','tsconfig.json','vite.config.ts','index.html','README.md','.gitignore','VERIFICATION.md','src-tauri/Cargo.toml','src-tauri/Cargo.lock','src-tauri/build.rs','src-tauri/tauri.conf.json']]
for name in include:
    files += [p for p in (root/name).rglob('*') if p.is_file() and '__pycache__' not in p.parts]
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(set(files)):
        if p.exists(): z.write(p, 'work-route-desktop/' + str(p.relative_to(root)))
print(output)
