package tv.mellifera

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import tv.mellifera.browse.BrowseFlow
import tv.mellifera.diag.DeviceFacts
import tv.mellifera.diag.DiagTelemetry
import tv.mellifera.diag.capsTokens
import tv.mellifera.diag.snapshotEvent
import tv.mellifera.home.HomeFlow
import tv.mellifera.net.Api
import tv.mellifera.net.MelliferaApi
import tv.mellifera.net.PlayRequest
import tv.mellifera.net.ProgressRequest
import tv.mellifera.pairing.InMemorySessionBacking
import tv.mellifera.pairing.PairingFlow
import tv.mellifera.pairing.SessionStore
import tv.mellifera.playback.BeaconWorker
import tv.mellifera.playback.PlayerOrchestration
import tv.mellifera.playback.PlaybackTransport
import tv.mellifera.playback.apiInfoLoader
import tv.mellifera.playback.apiNextUpLoader
import tv.mellifera.player.PlayerController
import tv.mellifera.ui.UiPrefs

/** Top-level navigation: `when (state.screen)` IS the navigation (D1, no nav library). */
enum class Screen {
    /** First-run entry — the device pairs before anything else renders. */
    Pairing,

    /** Signed-in shell; browse and settings live under it (5.6). */
    Browse,
}

/**
 * Immutable app state skeleton (D1). The player timeline never enters it
 * (D8 — readout is read at the player leaf only).
 */
data class AppState(
    val screen: Screen = Screen.Pairing,
    val token: String? = null,
)

/**
 * The single app-wide view model (D1 minimal branch). Constructible without
 * the Android framework so the smoke test stays a plain JVM test — the
 * defaults are the JVM-safe in-memory session and a lazily-built Api; the
 * device path passes the SharedPreferences-backed store, its own scope, and
 * the Media3 controller factory. The player loop ([playback]) is lazy: the
 * machine only comes up when the player overlay composes.
 */
class AppViewModel(
    private val store: SessionStore = SessionStore(InMemorySessionBacking()),
    private val appScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
    private val apiFactory: (address: String, token: String?) -> Api = { address, token ->
        Api(address, token)
    },
    playbackControllerFactory: (() -> PlayerController)? = null,

    /**
     * The telemetry tiers' build half (5.11): on device this is
     * BuildConfig.DEBUG (equivalently FLAG_DEBUGGABLE); JVM tests inject a
     * plain bool and never construct with the Android framework.
     */
    private val debugBuild: Boolean = false,

    /** The device-side facts collector for the capability snapshot; null
     * keeps the JVM construction framework-free (snapshot never emitted). */
    private val deviceFacts: (() -> DeviceFacts)? = null,
) {
    private val _state = MutableStateFlow(AppState(token = store.readToken()))
    val state: StateFlow<AppState> = _state.asStateFlow()

    /**
     * The stored server base (5.13): the render-time seam artwork URL
     * resolution reads — the normalized address the session was paired
     * against. Null while unpaired (nothing has resolved artwork to show).
     */
    val serverAddress: String? get() = store.readServerAddress()

    /**
     * The persisted display settings as live flows — App.kt's root
     * provider collects them into LocalUiScale/LocalGridPrefs; the settings
     * overlay writes through this same object.
     */
    val uiPrefs: UiPrefs = UiPrefs(store, appScope)

    val pairing: PairingFlow = PairingFlow(
        apiFor = { address -> apiFactory(address, null).service },
        store = store,
        scope = appScope,
        onPaired = { token ->
            _state.value = _state.value.copy(screen = Screen.Browse, token = token)
            // Login (5.11): the fresh profile opens the gate and the
            // once-per-session capability snapshot rides the first answer.
            refreshProfile()
        },
    )

    /** Browse (5.6): fetch-on-navigate + the player-exit refresh law. */
    val browse: BrowseFlow = BrowseFlow(
        apiFor = { browseApi() },
        onUnauthorized = { onUnauthorized() },
    )

    /**
     * The home surface's flow (design D4, task 3.2): ONE GET /home
     * round-trip feeding the Continue/Next-up rows above the collection
     * grid — the same wire and the same 401/refresh laws as browse.
     */
    val home: HomeFlow = HomeFlow(
        apiFor = { browseApi() },
        onUnauthorized = { onUnauthorized() },
    )

    /**
     * The playback machine's ferry (5.7): the effect executor over the
     * machine's effects, the controller events ferried in as machine events,
     * the exit path firing the browse refresh. The player is an OVERLAY on
     * any screen; position/buffering never enter AppState (they ride the
     * controller's readout, [PlayerOrchestration.readout]). The beacon
     * effect rides the production [BeaconWorker] (5.8) — the worker starts
     * once in init and only touches the shared api when an event actually
     * posts (i.e. only while paired and playing).
     */
    val playback: PlayerOrchestration by lazy {
        PlayerOrchestration(
            controller = requireNotNull(playbackControllerFactory) {
                "playback needs a controller factory (the device wiring passes Media3Controller)"
            }.invoke(),
            transport = { playbackTransport() },
            caps = capsDeclaration,
            infoLoader = { apiInfoLoader(sharedApi().service) },
            nextUpLoader = { apiNextUpLoader(sharedApi().service) },
            sender = beacon,
            scope = appScope,
            onExitRefresh = { onPlayerExit() },
            onUnauthorized = { onUnauthorized() },
        )
    }

    /** The debug-events beacon worker (5.8): Channel(16), 429 cooldown,
     * INV4 strip-before-send over the current session's shared client. */
    private val beacon = BeaconWorker(
        post = { event -> sharedApi().service.debugEvent(event).code() },
        scope = appScope,
    )

    /**
     * The diag telemetry (5.11): the SEPARATE path beside the beacon — own
     * two-tier gate (debugBuild || profile.debug), own bounded sender over
     * the same /debug-events endpoint, never merged with the beacon worker.
     */
    val telemetry = DiagTelemetry(
        debugBuild = debugBuild,
        post = { event -> sharedApi().service.debugEvent(event).code() },
        scope = appScope,
    )

    /**
     * One shared client per server address + token — a fresh Retrofit per
     * fetch would build a fresh OkHttp pool on every refresh. A re-pair
     * (new address or token) keys a new entry; the old one is dropped with
     * the view model. The concrete Api is kept so playback can reach
     * resolvePlayUrl (the relative play_url law, 5.3/5.7).
     */
    private val apiMemo = ConcurrentHashMap<String, Api>()

    private fun sharedApi(): Api {
        val address = requireNotNull(store.readServerAddress()) {
            "api calls need a stored server address"
        }
        val token = _state.value.token
        return apiMemo.getOrPut("$address|$token") { apiFactory(address, token) }
    }

    private fun browseApi(): MelliferaApi = sharedApi().service

    private fun playbackTransport(): PlaybackTransport {
        val api = sharedApi()
        return object : PlaybackTransport {
            override suspend fun playback(itemId: String, caps: String?) =
                api.service.playback(itemId, caps)

            override suspend fun play(itemId: String, isRetry: Boolean, caps: String?) =
                api.service.play(itemId, PlayRequest(isRetry), caps)

            override suspend fun progress(itemId: String) = api.service.progress(itemId)
            override suspend fun putProgress(itemId: String, request: ProgressRequest) =
                api.service.putProgress(itemId, request)

            override fun resolvePlayUrl(playUrl: String) = api.resolvePlayUrl(playUrl)
        }
    }

    private var snapshotSent = false

    /**
     * The session's decoder facts, collected ONCE — the capability snapshot
     * and the playback verbs' caps declaration read the same table. Null
     * (no collector injected) keeps the JVM construction framework-free.
     */
    private val cachedFacts: DeviceFacts? by lazy { deviceFacts?.invoke() }

    /**
     * The serialized declaration the playback verbs carry as a request
     * input (the server's direct-upgrade judgment reads it; the machine
     * never sees it). Sent only when non-empty.
     */
    private val capsDeclaration: String? by lazy {
        cachedFacts?.let(::capsTokens)?.takeIf { it.isNotEmpty() }
    }

    init {
        // A stored address skips the first-run entry; a stored token skips
        // pairing entirely.
        if (_state.value.token != null) {
            _state.value = _state.value.copy(screen = Screen.Browse)
        }
        beacon.start()
    }

    /**
     * The 401-anywhere law: any authenticated API call answering 401 wipes
     * the token and returns to the pairing screen — never auto-fires
     * POST /pair (the user starts re-pairing). Playback/browse tasks route
     * their transport errors here.
     */
    fun onUnauthorized() {
        pairing.onUnauthorized()
        _state.value = _state.value.copy(screen = Screen.Pairing, token = null)
    }

    /**
     * The player-exit refresh hook (5.6): the player leaves the screen, the
     * visible browse data re-fetches so progress and resume rows are
     * current without a manual reload. The machine's EndPlayer effect fires
     * this (5.7) — suspend so the caller's coroutine drives it to
     * completion.
     */
    suspend fun onPlayerExit() {
        browse.refresh()
        // The home rows ride the same law (D4): a resume changed the
        // stored position, so the served rows re-fetch — the cards' bars
        // and position lines are current when the cursor comes back.
        home.load()
    }

    /**
     * The foreground resume hook (5.11): the gate's profile tier closes
     * immediately and /profile is REFETCHED, so an admin debug flip lands
     * within one app-switch; events emitted before the fresh answer lands
     * are dropped (a debug build stays open across the window). The home
     * rows re-fetch beside it: [HomeFlow.resumeRefetch], not
     * [HomeFlow.load] — the opening clear would blank the surface and drop
     * a stale error line before the verdict, so the stale «Не удалось
     * загрузить продолжения» line heals only when the fresh answer lands.
     */
    fun onForegroundResume() {
        telemetry.onForegroundResume()
        refreshProfile()
        // The same unpaired guard as the profile fetch: onResume fires on
        // the first launch too, and sharedApi() requires a stored address.
        if (store.readServerAddress() != null) {
            appScope.launch { home.resumeRefetch() }
        }
    }

    /** Fetches /profile and lands it on the gate; best-effort — a failure
     * leaves the gate closed until the next answer. */
    private fun refreshProfile() {
        if (store.readServerAddress() == null) return
        appScope.launch {
            val profile = runCatching { sharedApi().service.profile() }.getOrNull()
                ?: return@launch
            telemetry.onProfile(profile)
            maybeEmitSnapshot()
        }
    }

    /** The capability snapshot: ONCE per session, riding the first
     * successful profile answer. A closed gate drops it (correct: a release
     * build with the flag off must never send). */
    private fun maybeEmitSnapshot() {
        if (snapshotSent) return
        val facts = cachedFacts ?: return
        snapshotSent = true
        telemetry.emit(snapshotEvent(facts))
    }
}
