---
name: impeccable
description: Strict guidelines for high visual precision, micro-interactions, pixel-perfect layouts, and flawless Tailwind CSS styling.
---

# Impeccable Visual Polish Guidelines

1. **Pixel Perfection**: Ensure precise spacing using consistent scale tokens (e.g., multiples of 4/8 in Tailwind).
2. **Micro-interactions**: Every interactive element must have explicit state transitions (hover, focus-visible, active) with smooth duration timings (e.g., `transition-all duration-200 ease-in-out`).
3. **Contrast & Accessibility**: Ensure text contrast meets WCAG AA standards. Never use ultra-faint gray text on dark/light backgrounds.
4. **No Overflow Defects**: Ensure layouts handle long content gracefully without unwanted horizontal scrollbars or line wrapping breaks.
5. **Harmonious Shadows & Borders**: Use subtle, layered box shadows and single-pixel borders (`border border-slate-200/10` or similar) rather than heavy harsh borders.