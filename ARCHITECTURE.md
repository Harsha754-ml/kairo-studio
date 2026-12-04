# Architecture

React renders the editor, Zustand holds validated parameters and bounded history, and the pure artwork function generates deterministic SVG from parameters and frame time. IndexedDB persists the current project; Zod validates restored parameters. PNG is rendered from the same SVG into an independent canvas. This is an early vector-first slice, not yet the specified multi-renderer engine or registry. Future work should introduce a tool interface, renderer lifecycle and independent export service before expanding the tool collection.
