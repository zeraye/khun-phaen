# Khun Phaen — Escape to Freedom (ขุนแผนหนีคุก)

An interactive web implementation of the classic Thai sliding-block puzzle **Khun Phaen** (the Thai counterpart to **Klotski** and **Huarong Dao**).

**Play online:** https://zeraye.github.io/khun-phaen/

## Features

- **5 Curated Puzzles** ranging from a 15-move Beginner warmup to the iconic **81-move Khun Phaen Classic** and a 103-move Master challenge.
- **Tactile Drag, Tap & Keyboard Controls:** Drag wooden blocks smoothly along corridors (including 2-cell slides and L-turns in one gesture), tap to nudge, or play with Arrow / WASD keys.
- **Built-in Optimal BFS Solver:** Instant hints and step-by-step Auto-Solve from *any* board position using Breadth-First Search over canonicalized board states.
- **Handcrafted Wooden Aesthetic & Audio:** Teakwood-inspired UI with subtle synthesized Web Audio woodblock sound effects and local personal-best tracking.
- **Zero Dependencies:** Pure HTML, CSS, and ES Modules—ready for static hosting on GitHub Pages.

## Controls

| Action | Control |
| --- | --- |
| Move block | Drag, tap block, or select + Arrow / WASD keys |
| Undo | `Z` or `Ctrl/Cmd + Z` |
| Hint | `H` |
| Reset level | `R` |

## Local Preview

Serve the directory with any static HTTP server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.
