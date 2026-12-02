# Project structure

```text
ASCII-Florist/
├── index.html
├── README.md
└── docs/
    └── file-structure.md
```

- [`index.html`](../index.html) contains the whole app. Open it directly in a browser to use it offline.
- [`README.md`](../README.md) introduces the project and its main features.

## Inside `index.html`

- **HTML** lays out the preview, the Flowers and Finishing tabs, and the controls.
- **CSS** styles the worktable and keeps the preview visible while you edit on mobile.
- **JavaScript** stores the bouquet, handles edits, and manages undo and redo.
- **3D rendering** builds the flowers, stems, paper, and ribbon from keyboard characters. The renderer projects them onto a Canvas 2D view.
- **Save and export** reopen editable bouquets from JSON and export the current canvas view as a PNG.
