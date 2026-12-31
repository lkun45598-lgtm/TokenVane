fn main() {
    // tauri-build 2.8 embeds Common Controls v6 in test binaries as well.
    // A second /MANIFEST:EMBED makes MSVC reject the duplicate resource.
    tauri_build::build();
}
