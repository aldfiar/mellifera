package tv.mellifera.ui

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * The color tokens — THE definitions (one home beside the type scale, every
 * surface imports from here; a retheme edits this file, never a per-screen
 * copy). Every token's KDoc names its SPA origin (selector + file) where one
 * exists; the values mirror the SPA dark palette (web/src/styles/index.css
 * .dark) — since the mockup-palette return, that is the softened pastel
 * base's lifted-ink family (bg #10121d / card #171a29 / border #2a2e45),
 * NOT the plain shadcn slate the first parity pass mirrored.
 *
 * The per-mode architecture IS the home: a semantic role set per theme mode
 * ([MelliferaTokens], one instance per [ThemeMode]) and the theme-fixed
 * type-accent family ([TypeAccents]). There are no flat palette vals —
 * every themed surface reads a named role through [LocalMelliferaTokens].
 */

/** The two theme modes; [label] is the settings string. DARK is the floor —
 * absent or unknown persisted values decode to it, so a first run paints
 * today's shipped dark palette, byte-identical. */
enum class ThemeMode(val label: String) {
    DARK("Тёмная"),
    LIGHT("Светлая"),
}

/**
 * The per-mode semantic role set: every themed surface reads a named role,
 * never a mode-conditional literal. Closed set — a new role is a constructor
 * member, a deleted one a compile error at every consumer. One instance per
 * [ThemeMode]: DARK is the shipped dark palette verbatim; LIGHT mirrors the
 * SPA root block (web/src/styles/index.css `:root`) — the one value set the
 * web defines for light — with the panel/sunken split made explicit (dark's
 * coincidence collapsed four consumers onto #232739; light breaks it:
 * web card #FFFFFF vs web secondary #F1F0EE). Lineage: [surfacePanel] maps
 * to web's DIALOG family (--card/--popover), [surfaceSunken] inherits the
 * --secondary lineage.
 */
class MelliferaTokens private constructor(
    /** The window canvas — root paint and the rail panel. SPA --background
     * (styles/index.css `:root` #F6F6F4 / `.dark` #10121D). */
    val canvas: Color,
    /** Settings-panel surface. SPA --card/--popover (the DIALOG family):
     * `:root` #FFFFFF / `.dark` #232739. */
    val surfacePanel: Color,
    /** Focused rail-row fill, in-progress and player seek tracks. SPA
     * --secondary/--accent: `:root` #F1F0EE / `.dark` #232739. */
    val surfaceSunken: Color,
    /** Chips, rail edge, cards. SPA --border/--input: `:root` #E6E4E0 /
     * `.dark` #2A2E45. */
    val border: Color,
    /** Root text default (App's LocalContentColor provider). SPA
     * --foreground: `:root` #27272A / `.dark` #E6E8F2. */
    val foreground: Color,
    /** Secondary text (.clink/.cnt). SPA --muted-foreground: `:root`
     * #71717A / `.dark` #98A0B3. */
    val mutedFg: Color,
    /** Dead/Failed banner text and tint. SPA --destructive: `:root`
     * #DC2626 / `.dark` #7F1D1D. */
    val destructive: Color,
    /** Active filter chip's background. SPA .chip-active (bg-primary,
     * --primary): `:root` #27272A / `.dark` #E6E8F2 — honest per-mode DATA,
     * not derived: dark inverts fg↔canvas, light pairs ink↔white. */
    val chipActiveBg: Color,
    /** Active filter chip's text. SPA .chip-active (text --primary-
     * foreground): `:root` #FFFFFF / `.dark` #10121D. */
    val chipActiveText: Color,
    /** Selected-card name tint and the player seek fill/knob. DARK is the
     * mockup lavender (--lav #D8CEF2); LIGHT is TV-native — the web TV
     * surface has no light precedent — ruled lavender-ink #5B4E91 for its
     * contrast against the light canvas. */
    val selectionAccent: Color,
    /** The focus ring tone (tvFocusStyle). SPA --ring: `:root` #27272A /
     * `.dark` #C9CDDC. */
    val ring: Color,
) {
    /** The ONE derived role — the destructive banner's border: the mode's
     * own destructive at 40% alpha (SPA border-destructive/40; dark's
     * shipped literal 0x667F1D1D is exactly that). Alpha derivations
     * derive; value pairs (chipActiveBg/Text) are per-mode data — that is
     * the derived/data line. */
    val destructiveBorder: Color get() = destructive.copy(alpha = 0.40f)

    companion object {
        /** The shipped dark palette verbatim — first run and DARK mode. */
        val DARK = MelliferaTokens(
            canvas = Color(0xFF10121D),
            surfacePanel = Color(0xFF232739),
            surfaceSunken = Color(0xFF232739),
            border = Color(0xFF2A2E45),
            foreground = Color(0xFFE6E8F2),
            mutedFg = Color(0xFF98A0B3),
            destructive = Color(0xFF7F1D1D),
            chipActiveBg = Color(0xFFE6E8F2),
            chipActiveText = Color(0xFF10121D),
            selectionAccent = Color(0xFFD8CEF2),
            ring = Color(0xFFC9CDDC),
        )

        /** The SPA root block — LIGHT mode. */
        val LIGHT = MelliferaTokens(
            canvas = Color(0xFFF6F6F4),
            surfacePanel = Color(0xFFFFFFFF),
            surfaceSunken = Color(0xFFF1F0EE),
            border = Color(0xFFE6E4E0),
            foreground = Color(0xFF27272A),
            mutedFg = Color(0xFF71717A),
            destructive = Color(0xFFDC2626),
            chipActiveBg = Color(0xFF27272A),
            chipActiveText = Color(0xFFFFFFFF),
            selectionAccent = Color(0xFF5B4E91),
            ring = Color(0xFF27272A),
        )
    }
}

/**
 * The theme-fixed type-accent family: the module pastels (SPA .dot-*,
 * styles/index.css — the mockup :root values) and the progress green
 * (--ok). Web declares these OUTSIDE its theme blocks — both modes share
 * them — so they live beside, never inside, [MelliferaTokens]; a theme
 * mode can never retheme them.
 */
object TypeAccents {
    val serial = Color(0xFFD8CEF2)
    val tv = Color(0xFFF6D3B8)
    val image = Color(0xFFCDEBD7)
    val audio = Color(0xFFCFE4F6)

    /** The unknown-module default — the audio pastel, as today. */
    val default = audio

    /** The in-progress bar's fill (SPA --ok, .tmp/mockup-tv.html). */
    val okGreen = Color(0xFF059669)
}

/** The theme-mode token local — DARK by default, so first run paints the
 * shipped dark palette. App provides the mode's instance at the root;
 * consumers read roles, never mode branches. */
val LocalMelliferaTokens = staticCompositionLocalOf { MelliferaTokens.DARK }
