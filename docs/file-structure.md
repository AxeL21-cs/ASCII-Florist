# Project structure

Open the [root `index.html`](../index.html) to run the single-file app offline. The [`source/` folder](../source/) shows how the same editor is organized as a multi-file project.

```text
source/
├── index.html
├── css/
│   └── florist.css
└── js/
    ├── app.js
    ├── config.js
    ├── geometry.js
    ├── math.js
    ├── renderer.js
    ├── best-view.js
    └── bouquet-file.js
```

## Inside the single-file app

| Section | File in `source/` | What it does |
| --- | --- | --- |
| Page markup | [`index.html`](../source/index.html) | Defines the canvas, editing controls, and Flowers and Finishing tabs. |
| Embedded styles | [`css/florist.css`](../source/css/florist.css) | Styles the worktable and keeps the preview visible on mobile. |
| Editor and input | [`js/app.js`](../source/js/app.js) | Connects the controls to the bouquet state, handles groups and undo/redo, and updates the camera for orbit and zoom. |
| Flowers and defaults | [`js/config.js`](../source/js/config.js) | Lists the flower types, ASCII menu previews, color palettes, and default view. |
| 3D shapes | [`js/geometry.js`](../source/js/geometry.js) | Places characters in world space to make the blooms, stems, paper folds, and ribbon. |
| Math helpers | [`js/math.js`](../source/js/math.js) | Handles vector math and color mixing. |
| Canvas rendering | [`js/renderer.js`](../source/js/renderer.js) | Projects the glyphs onto Canvas, hides glyphs behind the paper, and caches glyphs for motion. Also draws the frame used by PNG export. |
| Best view | [`js/best-view.js`](../source/js/best-view.js) | Scores candidate angles based on bloom visibility, overlap, and ribbon visibility. |
| Import and download | [`js/bouquet-file.js`](../source/js/bouquet-file.js) | Validates saved JSON and provides the download helper used by JSON and PNG export. |

## Run the split version

Serve the repository over HTTP so the browser can load the JavaScript modules. With Python installed, run `python -m http.server 8000` from the repository root and open `http://localhost:8000/source/`.
