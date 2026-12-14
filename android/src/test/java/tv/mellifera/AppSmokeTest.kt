package tv.mellifera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test
import tv.mellifera.pairing.InMemorySessionBacking
import tv.mellifera.pairing.SessionStore
import tv.mellifera.ui.MelliferaDarkScheme
import tv.mellifera.ui.MelliferaLightScheme
import tv.mellifera.ui.MelliferaTokens
import tv.mellifera.ui.ThemeMode
import tv.mellifera.ui.UiScaleMode
import tv.mellifera.ui.schemeFor
import tv.mellifera.ui.tokensFor

/** Plain JVM smoke test — AppViewModel/AppState construct without Android. */
class AppSmokeTest {
    @Test
    fun app_state_initializes() {
        val viewModel = AppViewModel()
        val state = viewModel.state.value
        assertEquals(Screen.Pairing, state.screen)
        assertNull(state.token)
    }

    @Test
    fun ui_prefs_default_to_regular_and_auto() {
        val viewModel = AppViewModel()
        assertEquals(UiScaleMode.REGULAR, viewModel.uiPrefs.uiScale.value)
        assertNull(viewModel.uiPrefs.gridColumns.value)
        assertNull(viewModel.uiPrefs.episodeColumns.value)
        // First-run law: no stored theme floors to DARK — the first
        // frame paints the shipped dark palette byte-identical.
        assertEquals(ThemeMode.DARK, viewModel.uiPrefs.themeMode.value)
    }

    @Test
    fun ui_prefs_setter_flips_flow_and_persists_through() {
        val backing = InMemorySessionBacking()
        val viewModel = AppViewModel(store = SessionStore(backing))

        // The setter flips the flow...
        viewModel.uiPrefs.setUiScale(UiScaleMode.LARGE)
        assertEquals(UiScaleMode.LARGE, viewModel.uiPrefs.uiScale.value)
        viewModel.uiPrefs.setGridColumns(5)
        assertEquals(5, viewModel.uiPrefs.gridColumns.value)
        viewModel.uiPrefs.setEpisodeColumns(3)
        assertEquals(3, viewModel.uiPrefs.episodeColumns.value)

        // ...and persists through: a FRESH store over the same backing
        // reads the written values back (the process-restart shape).
        val restarted = SessionStore(backing)
        assertEquals(UiScaleMode.LARGE, restarted.readUiScale())
        assertEquals(5, restarted.readGridColumns())
        assertEquals(3, restarted.readEpisodeColumns())
    }

    @Test
    fun theme_flip_applies_live_and_persists_through_restart() {
        val backing = InMemorySessionBacking()
        val viewModel = AppViewModel(store = SessionStore(backing))

        // The live-apply leg: the flip moves the flow, and the
        // root provider's mapping resolves the matching token instance AND
        // scheme — tokens AND scheme flip together, no mode branch below
        // the root.
        viewModel.uiPrefs.setThemeMode(ThemeMode.LIGHT)
        assertEquals(ThemeMode.LIGHT, viewModel.uiPrefs.themeMode.value)
        assertSame(MelliferaTokens.LIGHT, tokensFor(ThemeMode.LIGHT))
        assertSame(MelliferaLightScheme, schemeFor(ThemeMode.LIGHT))
        assertEquals(MelliferaTokens.LIGHT.canvas, MelliferaLightScheme.background)
        viewModel.uiPrefs.setThemeMode(ThemeMode.DARK)
        assertEquals(ThemeMode.DARK, viewModel.uiPrefs.themeMode.value)
        assertSame(MelliferaTokens.DARK, tokensFor(ThemeMode.DARK))
        assertSame(MelliferaDarkScheme, schemeFor(ThemeMode.DARK))
        assertEquals(MelliferaTokens.DARK.canvas, MelliferaDarkScheme.background)

        // The restart leg: a fresh store over the same backing reads the
        // last persisted mode back (the process-restart shape).
        assertEquals(ThemeMode.DARK, SessionStore(backing).readThemeMode())
        viewModel.uiPrefs.setThemeMode(ThemeMode.LIGHT)
        assertEquals(ThemeMode.LIGHT, SessionStore(backing).readThemeMode())
    }
}
