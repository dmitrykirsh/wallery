# Wallery

[![GitHub release](https://img.shields.io/github/v/release/dmitrykirsh/wallery?label=release)](https://github.com/dmitrykirsh/wallery/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/dmitrykirsh/wallery/total)](https://github.com/dmitrykirsh/wallery/releases)
[![License](https://img.shields.io/github/license/dmitrykirsh/wallery)](LICENSE)
[![Stars](https://img.shields.io/github/stars/dmitrykirsh/wallery?style=social)](https://github.com/dmitrykirsh/wallery)

Wallery is a Windows app for finding wallpapers on [Wallhaven](https://wallhaven.cc), editing them and setting a different background on each monitor.

**[Download Wallery for Windows x64](https://github.com/dmitrykirsh/wallery/releases/latest)** · Choose the `.exe` installer for a typical setup or the `.msi` package for Windows Installer.

![Wallery home with a featured winter landscape, sidebar and recommendations](screenshots/home.webp)

## Find a wallpaper

Browse Hot, Top and Latest, or search for a subject. Filter by color, aspect ratio and resolution. Choose **At least** to include larger images you can crop, or **Exactly** for a pixel-perfect match.

![Resolution picker with minimum and exact sizes in the Hot feed](screenshots/filters.webp)

Save favorites and rate suggestions to shape your recommendations. You can revisit wallpapers in your history and return to previous searches.

![Recommended wallpapers in the graphite gallery](screenshots/recommendations.webp)

## Edit and crop

Try a color preset, adjust its strength and tint shadows and highlights independently. Drag the comparison slider to see how the edit changes the original.

![The Dusk preset with a split view of the original and edited wallpaper](screenshots/editor.webp)

Select a detected monitor or enter a custom resolution. Pan and zoom to frame the image, then save the crop or apply it directly to your desktop.

![Framing a wallpaper for a second 2560 × 1440 monitor](screenshots/crop.webp)

## Design a desktop clock

Choose from nine graphic designs and ten classic styles. Customize the typeface, colors, background and size, then position the clock on any monitor. Add the date or a weather forecast, and export your design to share it.

| Clock gallery | Live preview |
| --- | --- |
| ![Gallery of nine graphic clock designs](screenshots/widget-clock.webp) | ![Orbit clock with a live preview and color controls](screenshots/widget-settings.webp) |

## Schedule a slideshow

Choose a source, tags, resolution and interval for each monitor. Wallery can start with Windows and keep the slideshow running from the system tray when you close the window.

<p align="center"><img src="screenshots/slideshow.webp" width="520" alt="Hourly slideshow with mountain wallpapers and expanded filters"></p>

## Languages and access

Wallery is available in English, Russian, Spanish, French, German and Chinese. The screenshots above use an English demo profile and sample monitor settings.

Wallery uses the [Wallhaven API](https://wallhaven.cc/api/v1). To include NSFW results, get an API key from your [Wallhaven account settings](https://wallhaven.cc/settings/account) and enter it in Wallery's settings.

## Build from source

Install Node.js, Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/). Wallery uses Tauri 2, React, TypeScript and Tailwind CSS.

```bash
npm ci
npm test
npm run tauri dev
```

Run `npm run tauri build` to create the Windows installers.

## License

[MIT](LICENSE). Wallery is an independent client for Wallhaven's public API.
