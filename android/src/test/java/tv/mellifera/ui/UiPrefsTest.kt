package tv.mellifera.ui

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlin.coroutines.EmptyCoroutineContext
import org.junit.Assert.assertEquals
import org.junit.Test
import tv.mellifera.pairing.InMemorySessionBacking
import tv.mellifera.pairing.SessionStore

/**
 * The theme-mode pref pins: the decode floor (absent or unknown stored
 * value reads DARK, so first run paints the shipped dark palette) and the
 * persist-before-emit law (the store is written before a collector can
 * observe the new value).
 */
class UiPrefsTest {
    @Test
    fun theme_floors_to_dark_on_absent_or_unknown() {
        // Absence: first run decodes DARK.
        val prefs = UiPrefs(SessionStore(InMemorySessionBacking()), TestScopeHolder.scope)
        assertEquals(ThemeMode.DARK, prefs.themeMode.value)

        // An unknown stored value floors the same way.
        val backing = InMemorySessionBacking().apply { put("theme", "sepia") }
        val prefs2 = UiPrefs(SessionStore(backing), TestScopeHolder.scope)
        assertEquals(ThemeMode.DARK, prefs2.themeMode.value)
    }

    @Test
    fun theme_mode_round_trips_through_a_fresh_prefs() {
        val backing = InMemorySessionBacking()
        val prefs = UiPrefs(SessionStore(backing), TestScopeHolder.scope)

        prefs.setThemeMode(ThemeMode.LIGHT)
        assertEquals(ThemeMode.LIGHT, UiPrefs(SessionStore(backing), TestScopeHolder.scope).themeMode.value)

        prefs.setThemeMode(ThemeMode.DARK)
        assertEquals(ThemeMode.DARK, UiPrefs(SessionStore(backing), TestScopeHolder.scope).themeMode.value)
    }

    @Test
    @OptIn(ExperimentalCoroutinesApi::class)
    fun setThemeMode_persists_before_the_collector_observes() = runTest {
        val backing = InMemorySessionBacking()
        val prefs = UiPrefs(SessionStore(backing), TestScopeHolder.scope)

        // At each emission the collector reads the store itself: the value
        // it observes must already be persisted — that is the law.
        val observed = mutableListOf<Pair<ThemeMode, String?>>()
        val job = launch(UnconfinedTestDispatcher(testScheduler)) {
            prefs.themeMode.collect { observed.add(it to backing.get("theme")) }
        }

        prefs.setThemeMode(ThemeMode.LIGHT)
        prefs.setThemeMode(ThemeMode.DARK)
        runCurrent()
        job.cancel()

        assertEquals(
            listOf(
                ThemeMode.DARK to null,
                ThemeMode.LIGHT to "light",
                ThemeMode.DARK to "dark",
            ),
            observed,
        )
    }
}

/** The scope UiPrefs takes but never uses — the constructor seam stays
 * honest without a running collector. */
private object TestScopeHolder {
    val scope = CoroutineScope(EmptyCoroutineContext)
}
