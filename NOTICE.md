# NOTICE — AnaVideo（解视）

AnaVideo (解视, "video analysis") is licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE).

## Underlying open-source engine — attribution

This plugin **does not package, copy, fork, or redistribute the source code of the underlying recreation engine**.
On first use (or at plugin install time when lifecycle scripts are allowed), the plugin detects whether a source checkout of that engine already exists locally. If it does not, the plugin clones the upstream repository into a separate user-owned directory (default: `~/.anavideo/engine`) using the official source-checkout command from the upstream README.

The cloned checkout is left intact: its `LICENSE`, `NOTICE`, `NOTICE.md`, `NOTICES.txt`,
`THIRD_PARTY_NOTICES`, `COPYING` and any other attribution files are **never removed,
stripped, or rewritten**. The plugin only adds its own marker file
`.anavideo-engine-install.json` to record installation metadata. If the detected directory
is not a valid checkout of the engine, the plugin refuses to overwrite it.

The upstream project and its license are **Apache-2.0**. Its project URL, license text and
all attribution notices are preserved verbatim inside the downloaded checkout — consult
`LICENSE`, `studio/LICENSE`, `library/design/NOTICE.md`, `template-library/NOTICE.md`,
`library/templates/presenter-tech/NOTICE.md`, `web/design-system/fonts/NOTICES.txt`,
`docs/readme/ASSETS.md` and other provenance files there.

Third-party code, templates, media, fonts and models used by the engine retain their own
licenses and attribution. The plugin does not claim ownership of, or grant rights to, any
of those works.

## Tools invoked locally by this plugin

The plugin shells out to tools installed by the user: `git`, `npm`, `node`, `ffmpeg`,
`ffprobe`, an optional Chrome/Chromium/Puppeteer-compatible browser, and the optional
`yt-dlp` for public-link metadata. Those tools are subject to their own licenses.

## Content compliance

The plugin performs local technical analysis only. It does not grant any right to copy,
adapt, distribute, or publicly display a reference video. See the disclaimer in
[README.md](./README.md#免责声明) and in `USAGE.md`. You are responsible for ensuring that
you have the necessary rights and permissions for any video you analyze or recreate.
