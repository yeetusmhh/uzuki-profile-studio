# Uzuki Profile Studio

A Windows desktop editor for profile pictures, banners, and profile previews.
It supports animated GIF inputs and PNG, GIF, and MP4 exports.

## Build

You need Windows x64, Node.js 18 or newer with npm, and the .NET Framework
C# compiler. The app also needs Microsoft Edge WebView2 Runtime to run.

From PowerShell in this folder, run:

    .\build.ps1

The script installs the locked JavaScript dependencies, downloads the pinned
WebView2 SDK from NuGet, and builds the app in dist/. Open
dist\UzukiProfileStudio.exe and keep the other files beside it.

## Project layout

- src/Studio.cs is the Windows app host.
- src/index.template.html contains the editor UI and rendering code.
- src/codecs.js handles GIF decoding and animated exports.
- assets/ contains the logo and sample images.
- scripts/prepare.mjs embeds the artwork into the built HTML.

## Export notes

PNG saves a still frame. GIF and MP4 export up to 30 seconds, or three seconds
for static inputs. GIF has a 256-color limit and a 1440 px maximum longest side.
MP4 supports up to 2160 px and requires H.264 encoding support in WebView2.
The Microsoft runtime is installed separately.

## License

The project code and Tabler logo are MIT licensed. See ASSETS.md for artwork terms and
THIRD-PARTY-NOTICES.txt for dependency notices. Confirm artwork rights before
publishing the included images.
