## MODIFIED Requirements

### Requirement: Style token mirror law

The TV's visual token surface SHALL read NAMED semantic roles from ONE
per-mode token object: the dark mode carries the SPA dark tokens (the
shipped TV pins), the light mode carries the SPA `:root` tokens; the panel
role and the sunken role are SEPARATE roles (light panel = the SPA card
white, light sunken = the SPA secondary — never one flattened surface
value); alpha derivations (the destructive border) have ONE derivation
definition on the token object, shared by both modes; the theme-fixed
accents (the four type pastels, the default pastel, the ok green) are a
declared family OUTSIDE the mode object that no theme mode can retheme; the
selected-card name tint is the per-mode selection accent role (dark
lavender #D8CEF2; light a light-legible lavender-family value contrast-pinned
against the light canvas). Shipped dark pins: foreground #E6E8F2, muted
#98A0B3, sunken/panel #232739, destructive #7F1D1D. The mode SHALL be
operator-selectable (one settings row), persisted before emit, floored to
dark on absent or unknown store values, and applied whole-shell from the
first frame. Every color token a TV surface reads SHALL be declared in the
single token home, and every token's declaration SHALL name its SPA origin
(selector or CSS custom property) — the provenance law.

#### Scenario: Default text renders the SPA foreground

- **WHEN** any surface renders a default-styled text element
- **THEN** its color is the active mode's foreground role — dark #E6E8F2, light #27272A — never a neutral near-white and never a stale literal

#### Scenario: Secondary text renders the one shared muted token

- **WHEN** any surface renders a meta line, hint, count, or description
- **THEN** it renders the active mode's muted role — dark #98A0B3, light #71717A — and no call site derives its own muted color by opacity or gray literal

#### Scenario: Dead and failed banners carry the destructive treatment

- **WHEN** the player overlay renders the dead or failed banner
- **THEN** the banner text is the mode's destructive role (dark #7F1D1D, light #DC2626) over a destructive-tinted surface with the derived destructive border — not unstyled default text

#### Scenario: In-progress bar mirrors the SPA fill

- **WHEN** a card or row renders an in-progress bar
- **THEN** the fill is the theme-fixed ok green (#059669) over the sunken track role — dark #232739 — never the type pastel over the chip-gray track

#### Scenario: Rail-row selection is the accent fill

- **WHEN** a collections-rail row is focused or selected
- **THEN** its surface carries the sunken role fill (dark #232739, light #F1F0EE), and the accent is never a selection wash

#### Scenario: Light mode renders the SPA light values

- **WHEN** the operator selects the light theme
- **THEN** every themed surface repaints whole-shell to the light role values — canvas #F6F6F4, panel #FFFFFF, sunken #F1F0EE — and no dark literal survives the repaint

#### Scenario: Theme persists across relaunch with a dark floor

- **WHEN** the operator selects a theme and relaunches
- **THEN** the stored mode restores, and an absent or unknown store value floors to dark

#### Scenario: Theme-fixed accents never retheme

- **WHEN** either theme mode is active
- **THEN** the four type pastels, the default pastel, and the ok green read the same fixed values — the family lives outside the mode object

#### Scenario: Selected-card tint is legible in both modes

- **WHEN** a card is selected
- **THEN** its name tint is the per-mode selection accent — dark #D8CEF2, light the pinned light accent — distinguishable from plain foreground text in both modes

### Requirement: Chip idiom law

Filter, genre, and settings chips SHALL render the SPA chip idiom: a fully
rounded pill with a transparent surface and a 1px border carrying muted
text — the border and muted roles of the active mode; the active chip SHALL
invert — the mode's chip-active pairing (dark: solid #E6E8F2 surface with
#10121D text; light: the SPA primary pairing). The player's skip chips SHALL
render the SPA per-kind pastels (intro sky, credits violet) as a light pastel
surface with its dark kind text inside a rounded bordered card; the auto-next
card SHALL render the emerald pastel the same way. The skip chip SHALL hold
fully opaque for its whole in-range stay; only its exit SHALL fade — when the
playhead leaves the range its opacity animates progressively down to
transparent across a short exit window, never a one-frame snap — and no fade
SHALL run while the playhead remains inside the range.

#### Scenario: Idle chip renders the pill

- **WHEN** a folder, facet, genre, or settings chip renders unselected
- **THEN** it is a fully rounded transparent pill with the mode's thin border role and muted text

#### Scenario: Active chip inverts

- **WHEN** a chip is the active selection
- **THEN** it renders the mode's chip-active pairing — dark: solid #E6E8F2 surface with #10121D text — never a stale literal

#### Scenario: Skip chip holds fully opaque

- **WHEN** the skip chip has been visible inside a served range past four seconds
- **THEN** it remains fully opaque — no in-range fade runs while the playhead stays inside

#### Scenario: Skip chip fades progressively

- **WHEN** the playhead leaves the served range
- **THEN** the chip's opacity animates progressively down to transparent across the short exit window — never a one-frame snap, and never while the playhead remains inside the range
