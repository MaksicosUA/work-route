# Verification of version 1.0.0

Date: 13 November 2026. This report describes the original 1.0.0 build; later versions are covered by the commit history and the tests in the repository.

## Done

- TypeScript: `npm run build` — passed. Vite built the local HTML/CSS/JS assets.
- Filtering: `npm test` — 4 of 4 tests. Unknown conditions are sent for review; mandatory spoken English and geography/office restrictions are not hidden; a suitable remote RU position passes the screening.
- SQLite and backups: `cargo test --release --locked` — 5 of 5 tests, run again after the final changes. Checked: saving and changing a status with the database reopened, deletion, Cyrillic text and all fields, import without overwriting existing records, rejection of an invalid import without a partial change to the database, JSON backup.
- The Tauri configuration was checked against the bundled JSON schema.
- Rust formatting: `rustfmt --check` — passed.
- Native Tauri release build and `.deb`: `npm run desktop:build -- -- --locked` — passed.
- Built with Ubuntu 24.04 x86_64 libraries, glibc 2.39; Node.js 24.22.1, Rust 1.100.0.
- In an Ubuntu environment `ldd` resolved all libraries of the binary. The highest required GLIBC version is 2.39.
- `apt-get --simulate install` of the `.deb` in an Ubuntu 24.04 environment — passed, dependencies resolve.
- Checked: `.deb` contents, package name `work-route`, version 1.0.0, amd64 architecture, the menu entry name and the `work-route` executable.
- The browser preview showed the dark theme, sample cards, comparison of two options and the initial screening in the form.
- The interface sources make no requests to a cloud database, load no remote fonts and call no GPT API. SQLite is reached through local Tauri commands. Opening a source starts the system browser only on an explicit click.

## Limits of the check

The build environment had no Ubuntu graphical session / DISPLAY. Starting the Tauri window and IPC through native WebKitGTK were not checked in a GUI. The browser preview covers the interface and the screening logic; SQLite is covered by the native Rust tests. The package was not installed on the user's computer. Wayland, X11 and video driver specifics are to be confirmed by the first local run.

The package supports Ubuntu 24.04 amd64. Older Ubuntu releases and other architectures were not tested.

## Artifact

File: work-route_1.0.0_amd64.deb
Size: 2,441,736 bytes (2.33 MiB)
SHA-256: d7274fdf46be017d6299ff6096bc2d098a2acdc9f833e82bac9f456be108dff0
