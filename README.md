# Wumpress

Client-side media compression designed to shrink videos, images, and GIFs to fit under Discord upload limits.

All processing runs 100% locally in your browser using WebAssembly and HTML5 Canvas. Zero bytes are uploaded to any external server.

## Features

- **Local Hardware-Accelerated Processing**: Videos are encoded with [Mediabunny](https://mediabunny.dev) on the browser's WebCodecs encoders (usually the GPU). Files the browser can't handle (AVI, unsupported codecs, GIFs) fall back to `@ffmpeg/ffmpeg` compiled to WebAssembly, which is only downloaded when needed. Your files never leave your device.
- **Dynamic Bitrate Budgeting**: Computes exact video and audio bitrate thresholds based on duration and container muxing overhead to guarantee the target file size.
- **Video Trimming**: Pick the part of a video to keep on a timeline before compressing. Parts that already fit are copied without re-encoding when possible.
- **Batches**: Drop or paste any number of files, reorder the queue, and download everything as one zip.
- **Faststart Streaming**: Sets `-movflags +faststart` on videos so Discord plays media inline without requiring full downloads.
- **GIF Optimization**: Shrinks animated GIFs with [gifsicle](https://www.lcdf.org/gifsicle/) (lossy compression first, then resizing), checking the result against the target size. Falls back to ffmpeg palette generation when gifsicle can't reach it.
- **Canvas Image Engine**: Employs iterative quality search and downscaling to deliver lightweight WebP, JPEG, or PNG outputs.
- **Minimal Comfy UI**: Responsive dark interface styled with Discord-inspired tokens and Outfit typography.


## Tech Stack

- Next.js 16 (App Router, Webpack mode)
- Tailwind CSS v4 & PostCSS
- Mediabunny (WebCodecs) with `@mediabunny/aac-encoder` for browsers without native AAC encoding
- `@ffmpeg/ffmpeg` 0.12 as the fallback engine (Multi-threaded WebAssembly with `@ffmpeg/core-mt`)
- gifsicle (WebAssembly via `gifsicle-wasm-browser`) for GIFs
- `client-zip` for downloading several files at once
- Motion
- Google Fonts Icons (Material Symbols Rounded)
- Fonts: Outfit, Google Sans Flex, Google Sans Code

## Getting Started

### Prerequisites

Node.js 18 or newer and npm.

### Installation

1. Clone the repository:
```bash
git clone https://github.com/gamerjagdish/wumpress.git
cd wumpress
```

2. Install dependencies:
```bash
npm install
```

3. Run the development server:
```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Production Build

To compile a static production build:
```bash
npm run build
npm run start
```

## License

MIT

### Third-party

GIF compression runs [gifsicle](https://www.lcdf.org/gifsicle/) by Eddie Kohler, compiled to WebAssembly by [gifsicle-wasm-browser](https://github.com/renzhezhilu/gifsicle-wasm-browser). gifsicle is licensed under the [GNU GPL v2](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html); its source is at [github.com/kohler/gifsicle](https://github.com/kohler/gifsicle).
