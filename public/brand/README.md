# LİTAN — brand assets

Lab Equipment Management Platform. Everything here is a hand-built vector path:
no font, no raster, no external reference. Drop the folder in and point at it.

## Files

| File | What it is | Use it for |
|---|---|---|
| `mark.svg` | Gear + flask + droplet, full colour, transparent interior | App icon, nav, favicon source |
| `mark-mono-navy.svg` | Same mark, one colour `#243043` | Light surfaces where you only have one ink |
| `mark-mono-white.svg` | Same mark, one colour `#FFFFFF` | Dark surfaces, photos, navy blocks |
| `mark-currentcolor.svg` | Same mark, `fill`/`stroke` = `currentColor` | Inline SVG or CSS `mask` that follows `color` |
| `wordmark.svg` | "LİTAN" letterforms, pen `İ`, orange `A` bar | Beside the mark, in running copy |
| `wordmark-mono-navy.svg` | Wordmark, one colour | Single-ink printing |
| `wordmark-mono-white.svg` | Wordmark, white | Dark backgrounds |
| `wordmark-currentcolor.svg` | Wordmark, `currentColor` | Themed UI |
| `logo-horizontal.svg` | Mark + wordmark, primary lockup | Default logo everywhere |
| `logo-horizontal-tagline.svg` | Primary lockup + tagline with rules | Marketing, headers, decks |
| `logo-horizontal-mono-white.svg` | Horizontal lockup in white, orange kept | Dark backgrounds, photos, dark README |
| `logo-horizontal-tagline-mono-white.svg` | Tagline lockup in white | Banner on a dark background |
| `logo-stacked.svg` | Mark above wordmark | Square and vertical spaces |
| `favicon.svg` | Mark with a small safe margin | `<link rel="icon">` |
| `png/` | `mark-512`, `mark-1024`, `mark-white-512`, `favicon-64`, `apple-touch-icon` (180), `logo-horizontal-1200`, `logo-horizontal-tagline-1400`, `logo-stacked-800` | Email, OG images, older platforms |
| `preview.html` | Every asset on light and dark, with snippets | Open in a browser |

## Palette

| | Hex | |
|---|---|---|
| Navy | `#243043` | Primary ink, the flask and gear |
| Orange | `#FD6D01` | The swoosh, the liquid, the `A` bar, the `İ` chevrons |
| Grey | `#565D66` | Tagline text and its rules only |

The mark uses exactly two colours. There is no third.

## Using them

**As an image** — set the height, the width follows:

```html
<img src="/brand/mark.svg" alt="LİTAN" height="32">
<img src="/brand/logo-horizontal.svg" alt="LİTAN" height="56">
```

**Current colour** — `<img>` cannot inherit `currentColor`, so use the same file as a mask:

```css
.mark {
  width: 32px; height: 33px;
  background: currentColor;
  -webkit-mask: url("/brand/mark-currentcolor.svg") center / contain no-repeat;
          mask: url("/brand/mark-currentcolor.svg") center / contain no-repeat;
}
```

**Inline** when the two colours need to be props — the mark is five paths, four `fill`
and one `stroke` (the flask).

**Favicon**

```html
<link rel="icon" href="/brand/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/brand/png/apple-touch-icon.png">
```

## Rules

- Clear space: at least the height of the flask's neck cap on all sides.
- Minimum size: mark 24 px, horizontal lockup 120 px wide, stacked 96 px wide.
- Don't recolour outside navy and orange, don't stretch, don't rotate.
- On orange or on photos use `mark-mono-white.svg`; the full-colour mark is for white
  or near-white surfaces.
- The mark's flask interior is transparent on purpose — it takes the background.

## Notes

- The wordmark is **outlined**: the six glyphs (including the pen and its chevrons) are
  plain paths, so it renders identically everywhere, with no font to install.
- The tagline in `logo-horizontal-tagline.svg` is **outlined** as well — Poppins Light 300,
  converted to paths at build time (SIL Open Font License). No text object, no font
  dependency, and the rules are positioned from the true ink width, so the lockup is
  identical in every renderer, including editors that ignore `<text>`.
- Each SVG has a snug `viewBox` — no dead margin — plus `<title>`/`<desc>` for
  accessibility. `fill="none"` sits on the root so the paths can be overridden with CSS.
