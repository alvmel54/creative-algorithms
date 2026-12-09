# Film Fractal Glass

Extracts a color palette from film frames and renders it as a fractal glass surface, in a Field or a lit Light style.
Add a title card (logo, phrase, signature), animate the light along a seamless loop and export an image or MP4.

**Live demo:** https://alvmel54.github.io/creative-algorithms/film-palette-fractal/

![preview](./preview.gif)

> Unofficial speculative concept. No film frames are included: you load your own frames in the app (PNG or JPG, up to 30).

## Parameters

Defaults are read from `source/src/app/app-schema.ts` and the files in `source/src/product/`.

### Film frames and extraction
| Name | Range | Default | Effect |
|---|---|---|---|
| Frames | PNG / JPG, up to 30 | none | Frames the palette is extracted from |
| Colors to extract | 2-10, step 1 | 8 (auto-chosen when frames load) | How many palette stops are extracted |
| Area weight | 0.3-1, step 0.05 | 0.6 (auto-chosen) | Weight is area share to this power. 1 tracks a color's share of the frame; lower evens the stops out |
| Min weight | 0-0.3, step 0.01 | 0.1 (auto-chosen) | Floor relative to the heaviest stop, so small accents stay visible |

### Palette
| Name | Range | Default | Effect |
|---|---|---|---|
| Style | Field, Light | Field | Field shows the palette field. Light is a deep palette gradient lit by one curved rim of light |
| Light position | Aim (x, y, angle, spread) | angle 315, spread 40, x 0.6, y 0.35 | Where the light sits (Light style) |
| Light colors | 1-3, step 1 | 2 | How many palette colors the light uses |
| Color blend | 0-100% | 60 | Blend between light colors |
| Light edge | 0-100% | 15 | How sharply the light ends on its outer side |
| Light line | 0-100% | 0 | The thin bright line on the edge of light |
| Surface depth | 0-100% | 0 | Sinks the darks toward black and gathers the brightest light into a near-white core |
| Grain | 0-100% | 0 | Fine grain over the whole surface |
| Brightness | 0-200% | 100 | Brightness of the palette |
| Saturation | 0-200% | 100 | Saturation of the palette |

### Backdrop (fractal glass)
| Name | Range | Default | Effect |
|---|---|---|---|
| Fractal glass | On / Off | On | Lays the fractal glass over the Field or Light surface |
| Shape | Vertical, Diagonal, Radial, Concentric, Wavy | Vertical | Rib layout |
| Glare blend | Overlay, Screen, Soft Light, Add | Overlay | How the glare highlight mixes into the glass |
| Glare | 0-100% | 63 | Glare highlight strength |
| Shape angle | 0-180 degrees | 35 | Angle of the rib layout (shape angle) |
| Flow | 0-100% | 40 | How far the Wavy ribs swing (capped so the ribs stay readable) |
| Glass amount | 0-100% | 60 | How much surrounding artwork each slat refracts into itself |
| Slats | 4-160 | 53 | Number of ribs |
| Iridescence | 0-100% | 0 | Chromatic dispersion: red, green and blue refract by different amounts |
| Sharpness | 0-100% | 100 | Lens profile: a soft bulge at low values, a crisp prismatic edge at high |
| Rib edge | 0-100% | 0 | Rib edge treatment |
| Seam darkness | 0-200% | 100 | Darkness of the seams between ribs |
| Backdrop blur | 0-100% | 0 | How far out of focus the backdrop is before the ribs refract it. 0 is sharp |

### Motion
| Name | Range | Default | Effect |
|---|---|---|---|
| Speed | 0-100%, step 5 | 0 | How fast the light moves behind the glass in a seamless loop, while glass, icon and text stay put. 0 keeps the artwork still. Plays on the canvas and exports as an 8-second MP4; PNG export is the start of the loop |
| Path | Orbit, Sway, Rise, Turn, Drift, Breathe | Orbit | Shape of the light's movement. Every path starts and ends where you set it, so the loop has no seam |
| Laps | 1x, 2x, 3x, 4x | 1x | How many times the light runs its path in one 8-second loop. Whole laps keep it seamless |

### Icon
| Name | Range | Default | Effect |
|---|---|---|---|
| Icon file | PNG, SVG, WebP, JPG | none | Image used as a mask |
| Placement | x, y | 0.00, 0.00 | Position of the icon |
| Mode | Shadow, Light | Shadow | Shadow: the icon blocks the light. Light: it glows in the palette's most vivid color |
| Opacity | 0-100% | 70 | How strongly the icon shows |
| Edge softness | 0-100% | 30 | Softness of the icon's edge |
| Size | 10-300% | 55 | Icon size (above 100% it bleeds off the canvas) |

### Logo and title
| Name | Range | Default | Effect |
|---|---|---|---|
| Logo file | PNG, SVG | none | Logo shown on the title card |
| Logo color | White, Original | White | White flattens the logo to white. Original keeps its colors |
| Glass light (logo) | On / Off | On | Lets the glass light affect the logo |
| Logo size | 2-20 | 6 | Logo size |
| Layout | Bottom left, Corners, Top left, Center, Editorial | Bottom left | Where the title sits |
| Phrase | Free text | empty | The title phrase |
| Type looks | Classic, Editorial, Display, Gradient, Vitrium | Classic | Sets the title's typography in one step |
| Typeface | Newsreader, Manrope, Cinzel, Marcellus, Bebas Neue, Oswald and more | Newsreader | Title typeface |
| Weight | Light, Regular, Medium, Bold | Regular | Title weight |
| Highlight | Italic faces and typefaces | Newsreader Italic | Face used for the emphasized words |
| Alignment | Auto, Left, Center, Right | Auto | Text alignment |
| Line spacing | 80-160% | 100 | Line spacing |
| Letter spacing | -5 to 20 (hundredths of an em), step 0.5 | 0 | Letter spacing |
| Text size | 3-16, step 0.5 | 8 | Text size |
| Text width | 25-86% | 50 | Text block width |
| Divider | On / Off | Off | A thin line above the signature, from margin to margin |
| Signature | Free text | empty | Signature text |
| Signature typeface | Typeface list | Manrope | Signature typeface |
| Signature size | 30-100% | 55 | Signature size, as a share of the phrase size |
| Text color | White or a palette color | White | Color of all the text |
| Tint strength | 0-100% | 40 | How much of the palette color the text takes: low is nearly white, 100 is the color itself. No effect while Text color is White |
| Glass light (text) | 0-100% | 50 | How much the glass colors the text, from its own color at the top to the glass color behind it at the bottom. 0 is plain type |

## Run it

This folder is a static build, so any static server works. Use the live demo link above, or open `index.html` from a server rooted so the app is served at `/creative-algorithms/film-palette-fractal/` (the build uses absolute paths under that subpath).

To work on the source (Node 20+):

```bash
cd source
npm install
npm run dev
```

To rebuild for GitHub Pages:

```bash
cd source
npx vite build --base /creative-algorithms/film-palette-fractal/
```

## Source and licenses

The source is in [`source/`](./source). It was generated with Toolcraft (MIT, see `source/LICENSE.md`). Video export uses Mediabunny (MPL-2.0, see `source/NOTICE.md`).
