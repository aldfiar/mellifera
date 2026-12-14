package tv.mellifera.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.tv.material3.ColorScheme
import androidx.tv.material3.LocalContentColor
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.darkColorScheme
import androidx.tv.material3.lightColorScheme
import tv.mellifera.AppViewModel
import tv.mellifera.Screen
import tv.mellifera.browse.BrowseScreen
import tv.mellifera.pairing.PairingScreen
import tv.mellifera.playback.PlayerOverlay

/**
 * The app-wide schemes: each mode's dark/light defaults with background and
 * surface pinned to that mode's web canvas — the shell, browse surface, rail
 * scrim and home rows read it; the derived on-colors keep the library
 * defaults. The player overlay is NOT part of this law — its shell stays a
 * transparent container (D7 punch-through law, controls draw their own
 * scrim) and reads nothing from these schemes.
 */
val MelliferaDarkScheme: ColorScheme = darkColorScheme(
    background = MelliferaTokens.DARK.canvas,
    surface = MelliferaTokens.DARK.canvas,
)

/** The light twin: composed from the LIGHT tokens' canvas — the mode flip
 *  swaps the whole scheme, not just the background. */
val MelliferaLightScheme: ColorScheme = lightColorScheme(
    background = MelliferaTokens.LIGHT.canvas,
    surface = MelliferaTokens.LIGHT.canvas,
)

/** The mode→tokens mapping — the ONE mode branch in the app; everything
 *  below the root reads roles. JVM-pinned by the live-apply leg. */
internal fun tokensFor(mode: ThemeMode): MelliferaTokens = when (mode) {
    ThemeMode.DARK -> MelliferaTokens.DARK
    ThemeMode.LIGHT -> MelliferaTokens.LIGHT
}

/** The mode→scheme twin of [tokensFor]. */
internal fun schemeFor(mode: ThemeMode): ColorScheme = when (mode) {
    ThemeMode.DARK -> MelliferaDarkScheme
    ThemeMode.LIGHT -> MelliferaLightScheme
}

/**
 * The when-screen shell (D1): `when (state.screen)` IS the navigation —
 * no nav library, no DI. The player is an overlay, never a screen — it
 * renders above whatever screen is showing whenever the machine is not
 * Idle (D8, 5.7).
 *
 * The scheme + the per-mode token local are pinned here, JVM-side, once
 * (D9 Visibility default law + D13 canvas parity): MainActivity's root
 * `MaterialTheme { }` keeps the library default; this wrapper applies the
 * collected [ThemeMode]'s scheme to the whole app tree and provides the
 * matching [LocalMelliferaTokens], so every screen — present and future —
 * inherits readable text defaults and named roles. The persisted mode is
 * visible on the FIRST frame: [UiPrefs.themeMode] decodes synchronously,
 * and the root canvas Box below paints from the tokens before any screen
 * composes. The XML window paint (values/colors.xml `app_canvas`) stays
 * DARK — a light-mode restart shows a one-frame dark launch canvas before
 * Compose's first frame, accepted as invisible in practice.
 *
 * The invisible-titles fix (task 8.12, ledger #15 — walk61d's pixel
 * proof + the operator's live report «episode number and title is
 * not shown»): tv-material 1.0.1's Text resolves LocalContentColor
 * whose DEFAULT is Color.Black and whose MaterialTheme NEVER
 * provides it (only tv.material3.Surface does — decompiled AAR
 * bytecode). This tree has no Surface above the texts, so every
 * default-colored Text drew black on the near-black canvas —
 * titles, labels, headers, invisible. The default is now the mode's
 * SPA foreground token ([MelliferaTokens.foreground], SPA --foreground) —
 * the web's own text color — replacing the scheme's onBackground.
 */
@Composable
fun App(viewModel: AppViewModel) {
    val state by viewModel.state.collectAsState()
    // The persisted scale/columns/theme ride the same root provider — every
    // surface re-reads them per emission (the settings overlay's LIVE
    // cycling re-tiles grids and re-themes while it is open).
    val uiScale by viewModel.uiPrefs.uiScale.collectAsState()
    val gridColumns by viewModel.uiPrefs.gridColumns.collectAsState()
    val episodeColumns by viewModel.uiPrefs.episodeColumns.collectAsState()
    val themeMode by viewModel.uiPrefs.themeMode.collectAsState()
    val tokens = tokensFor(themeMode)
    MaterialTheme(colorScheme = schemeFor(themeMode)) {
        CompositionLocalProvider(
            LocalMelliferaTokens provides tokens,
            LocalContentColor provides tokens.foreground,
            LocalUiScale provides uiScale,
            LocalGridPrefs provides GridPrefs(gridColumns, episodeColumns),
        ) {
            // The first-frame root canvas: the mode's own paint under every
            // screen and the player overlay, so frame one already carries
            // the persisted mode (no flash).
            Box(Modifier.fillMaxSize().background(tokens.canvas)) {
                when (state.screen) {
                    Screen.Pairing -> PairingScreen(viewModel.pairing)
                    Screen.Browse -> BrowseScreen(viewModel)
                }
                PlayerOverlay(viewModel.playback)
            }
        }
    }
}
