package tv.mellifera.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tv.mellifera.browse.DEFAULT_TYPE_ACCENT
import tv.mellifera.browse.typeAccent

/**
 * Pins the applied scheme and the per-mode token home: the dark scheme's
 * background AND surface are the web canvas — the SPA dark token
 * `--background: hsl(230.8 28.9% 8.8%)` ≈ #10121d (the mockup family's
 * lifted-ink base) — not darkColorScheme()'s ≈ #1C1B1F default, restated
 * against the token object. Also pins the token home itself: DARK
 * byte-identical to the shipped palette, LIGHT to the SPA root block (with
 * the panel/sunken split law), the destructive-border derivation in both
 * modes, the theme-fixed type-accent family, and the light
 * selection-accent contrast ruling. The light scheme's identity legs ride
 * the smoke test once the light scheme exists beside the dark twin.
 */
class AppThemeTest {
    @Test
    fun dark_scheme_composes_from_the_mode_canvas() {
        val darkCanvas = Color(0xFF10121D)
        assertEquals(darkCanvas, MelliferaDarkScheme.background)
        assertEquals(darkCanvas, MelliferaDarkScheme.surface)
        assertEquals(MelliferaTokens.DARK.canvas, MelliferaDarkScheme.background)
    }

    @Test
    fun default_on_color_is_readable_on_the_canvas() {
        // Task 8.12 (ledger #15 — the invisible-titles defect): the root
        // provider hands default-colored Text the scheme's onBackground.
        // That value must never itself be dark — tv-material's
        // ContentColor default was Color.Black (invisible on the canvas);
        // the scheme's own dark default is the library's Neutral90,
        // near-white. Pin the law, not the library's palette: readable
        // luminance, never black.
        val onBackground = MelliferaDarkScheme.onBackground
        assertTrue(onBackground != Color.Black)
        assertTrue(
            "onBackground must stay readable on the dark ink canvas",
            onBackground.luminance() > 0.5f,
        )
    }

    @Test
    fun pastel_map_pins_the_spa_dot_tokens() {
        // SPA .dot-* literals — web/src/styles/index.css; both clients
        // carry the mockup :root pastels (.tmp/mockup-tv.html). BrowseFlow's
        // type map reads the fixed family (no Color literal left in the map).
        assertEquals(Color(0xFFD8CEF2), typeAccent("serial"))
        assertEquals(Color(0xFFF6D3B8), typeAccent("tv"))
        assertEquals(Color(0xFFCDEBD7), typeAccent("image"))
        assertEquals(Color(0xFFCFE4F6), typeAccent("audio"))
        assertEquals(TypeAccents.audio, DEFAULT_TYPE_ACCENT)
        assertEquals(TypeAccents.audio, typeAccent("unknown-module"))
    }

    @Test
    fun dark_tokens_are_the_shipped_palette_byte_identical() {
        // The per-mode home's DARK instance must not drift from the shipped
        // palette — first run paints through the token local, and it must
        // equal what shipped, pinned by literals.
        val d = MelliferaTokens.DARK
        assertEquals(Color(0xFF10121D), d.canvas)
        assertEquals(Color(0xFF232739), d.surfacePanel)
        assertEquals(Color(0xFF232739), d.surfaceSunken)
        assertEquals(Color(0xFF2A2E45), d.border)
        assertEquals(Color(0xFFE6E8F2), d.foreground)
        assertEquals(Color(0xFF98A0B3), d.mutedFg)
        assertEquals(Color(0xFF7F1D1D), d.destructive)
        assertEquals(Color(0xFFE6E8F2), d.chipActiveBg)
        assertEquals(Color(0xFF10121D), d.chipActiveText)
        assertEquals(Color(0xFFD8CEF2), d.selectionAccent)
        assertEquals(Color(0xFFC9CDDC), d.ring)
    }

    @Test
    fun light_tokens_pin_the_spa_root_values_with_the_panel_sunken_split() {
        // LIGHT = the SPA root block verbatim (web/src/styles/index.css
        // `:root`) — surfacePanel is the DIALOG family (--card #FFFFFF),
        // surfaceSunken the --secondary lineage (#F1F0EE); the split is the
        // architecture's day-one payload, so it is pinned as a law, not an
        // accident of two literals.
        val l = MelliferaTokens.LIGHT
        assertEquals(Color(0xFFF6F6F4), l.canvas)
        assertEquals(Color(0xFFFFFFFF), l.surfacePanel)
        assertEquals(Color(0xFFF1F0EE), l.surfaceSunken)
        assertEquals(Color(0xFFE6E4E0), l.border)
        assertEquals(Color(0xFF27272A), l.foreground)
        assertEquals(Color(0xFF71717A), l.mutedFg)
        assertEquals(Color(0xFFDC2626), l.destructive)
        assertEquals(Color(0xFF27272A), l.chipActiveBg)
        assertEquals(Color(0xFFFFFFFF), l.chipActiveText)
        assertEquals(Color(0xFF5B4E91), l.selectionAccent)
        assertEquals(Color(0xFF27272A), l.ring)
        assertTrue(
            "the light panel must split from the sunken surface",
            l.surfacePanel != l.surfaceSunken,
        )
    }

    @Test
    fun destructive_border_derives_from_the_mode_destructive() {
        // The one alpha-derivation law: destructive at 40% alpha. Dark must
        // reproduce today's shipped literal exactly; light derives from its
        // own destructive the same way.
        assertEquals(Color(0x667F1D1D), MelliferaTokens.DARK.destructiveBorder)
        assertEquals(Color(0x66DC2626), MelliferaTokens.LIGHT.destructiveBorder)
        assertEquals(
            MelliferaTokens.LIGHT.destructive.copy(alpha = 0.40f),
            MelliferaTokens.LIGHT.destructiveBorder,
        )
    }

    @Test
    fun type_accent_family_is_theme_fixed_and_matches_today() {
        // The family lives OUTSIDE the mode object (web declares these
        // outside its theme blocks — both modes share them), so its values
        // cannot flip with the mode; pin it byte-identical to today's
        // shipped pastels + green, by literals.
        assertEquals(Color(0xFFD8CEF2), TypeAccents.serial)
        assertEquals(Color(0xFFF6D3B8), TypeAccents.tv)
        assertEquals(Color(0xFFCDEBD7), TypeAccents.image)
        assertEquals(Color(0xFFCFE4F6), TypeAccents.audio)
        assertEquals(TypeAccents.audio, TypeAccents.default)
        assertEquals(Color(0xFF059669), TypeAccents.okGreen)
    }

    @Test
    fun light_selection_accent_meets_the_contrast_ruling() {
        // The light selected-card tint is TV-native (no web precedent);
        // the ruled lavender-ink #5B4E91 must hold at least 5:1 contrast
        // against the light canvas #F6F6F4 (the ruled ratio is ~6:1).
        val ratio = contrastRatio(MelliferaTokens.LIGHT.selectionAccent, MelliferaTokens.LIGHT.canvas)
        assertTrue("selectionAccent vs light canvas: $ratio", ratio >= 5f)
    }

    /** WCAG contrast ratio — the same formula the ruling used. */
    private fun contrastRatio(a: Color, b: Color): Float {
        val la = a.luminance() + 0.05f
        val lb = b.luminance() + 0.05f
        return if (la > lb) la / lb else lb / la
    }
}
