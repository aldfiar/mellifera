package tv.mellifera.diag

import tv.mellifera.net.DebugEventRequest

/** The capability-snapshot kind of 3.2's closed debug-events vocabulary. */
const val KIND_CAPABILITY_SNAPSHOT = "capability-snapshot"

/**
 * One decoder row of the MediaCodecList table (5.11): what the box can
 * actually decode, per mime. On device the collector maps android.media's
 * codec info onto this pure row; tests provide the values.
 */
data class DecoderRow(
    val mime: String,
    val name: String,
    val hardware: Boolean,
    /** Secure (DRM) decoder variant. */
    val secure: Boolean,
    val maxWidth: Int? = null,
    val maxHeight: Int? = null,
    val maxFps: Int? = null,
    /** Compact profile/level summary (codec-specific encodings). */
    val profiles: String = "",
)

/**
 * The device facts the snapshot answers "old box?" with: identity,
 * versions, display, audio outputs, and the decoder table over the
 * [decoderMimes] families (video + audio). Pure — on device
 * [DeviceFactsCollector] builds it from Build/MediaCodecList/Display; tests
 * inject the values.
 */
data class DeviceFacts(
    val model: String,
    val androidVersion: String,
    val apiLevel: Int,
    val appVersion: String,
    val media3Version: String,
    /** e.g. "1920x1080@60" or "1280x720". */
    val display: String,
    /** Output audio paths, comma-joined; blank when unavailable. */
    val audioPaths: String,
    val decoders: List<DecoderRow>,
)

/**
 * One decoder table line — the shape CapabilitySnapshotTest pins: mime,
 * name, hw/sw, secure/insecure, max resolution@fps, profiles.
 */
fun decoderLine(row: DecoderRow): String = buildString {
    append("${row.mime} name=${row.name}")
    append(if (row.hardware) " hw" else " sw")
    append(if (row.secure) " secure" else " insecure")
    if (row.maxWidth != null && row.maxHeight != null) {
        append(" max=${row.maxWidth}x${row.maxHeight}")
        row.maxFps?.let { append("@${it}fps") }
    }
    if (row.profiles.isNotBlank()) append(" profiles=${row.profiles}")
}

/**
 * The snapshot's detail payload. Headline facts (model, versions, display)
 * ride the FIRST line deliberately: the sender truncates detail to the
 * beacon bound (256) before send, so the identity facts survive even when
 * the decoder table is cut — the full text still reaches the operator via
 * the share affordance, which composes the untruncated snapshot.
 */
fun snapshotDetail(facts: DeviceFacts): String = buildString {
    append("model=${facts.model}")
    append(" android=${facts.androidVersion}")
    append(" api=${facts.apiLevel}")
    append(" app=${facts.appVersion}")
    append(" media3=${facts.media3Version}")
    append(" display=${facts.display}")
    if (facts.audioPaths.isNotBlank()) append(" audio=${facts.audioPaths}")
    facts.decoders.forEach { row ->
        appendLine()
        append(decoderLine(row))
    }
}

/**
 * What the walk needs from one MediaCodecList entry — the seam that keeps
 * the row mapping JVM-pure (MediaCodecInfo is framework-only, so tests feed
 * synthetic [CodecProbe] lists instead of real ones).
 */
interface CodecProbe {
    val name: String
    val isEncoder: Boolean
    val supportedTypes: List<String>
    val hardware: Boolean

    /** The per-mime capability facts; called only for a declared type. */
    fun capabilitiesFor(mime: String): CapsProbe
}

/**
 * The per-mime capability facts of one [CodecProbe]. Video dimensions are
 * null on audio rows — the limits law reads hevc rows alone, so the nulls
 * never bind a declaration.
 */
data class CapsProbe(
    val secure: Boolean,
    val maxWidth: Int? = null,
    val maxHeight: Int? = null,
    val maxFps: Int? = null,
    /** Compact profile/level summary (codec-specific encodings). */
    val profiles: String = "",
)

/**
 * The mime families the decoder table walks: the video pair plus the audio
 * families [mimeCodecTokens] maps. A mime outside the list never becomes a
 * row, so this list is exactly the declaration's reach.
 */
val decoderMimes = listOf(
    "video/hevc", "video/avc",
    "audio/mp4a-latm", "audio/mpeg", "audio/ac3", "audio/eac3",
    "audio/flac", "audio/opus", "audio/vorbis", "audio/vnd.dts",
    "audio/vnd.dts.hd", "audio/truehd",
)

/**
 * The decoder rows: the first non-encoder codec per mime family, hw/sw +
 * secure flags, max supported resolution/fps where the codec exposes them,
 * and a compact profile/level summary. Unknown mimes and missing families
 * yield nothing (the omission law).
 */
fun decoderRows(
    codecs: List<CodecProbe>,
    mimes: List<String> = decoderMimes,
): List<DecoderRow> = mimes.mapNotNull { mime ->
    val probe = codecs.firstOrNull { candidate ->
        !candidate.isEncoder && candidate.supportedTypes.any { it.equals(mime, true) }
    } ?: return@mapNotNull null
    val caps = probe.capabilitiesFor(mime)
    DecoderRow(
        mime = mime,
        name = probe.name,
        hardware = probe.hardware,
        secure = caps.secure,
        maxWidth = caps.maxWidth,
        maxHeight = caps.maxHeight,
        maxFps = caps.maxFps,
        profiles = caps.profiles,
    )
}

/**
 * mime → caps codec token over the server's closed vocabulary. A mime
 * outside the map is a fact the table cannot express — omitted, never
 * guessed (the server endorses declared tokens verbatim, so under-declaring
 * is the safe direction).
 */
private val mimeCodecTokens = mapOf(
    "video/avc" to "h264",
    "video/hevc" to "hevc",
    "video/x-vnd.on2.vp8" to "vp8",
    "video/x-vnd.on2.vp9" to "vp9",
    "video/av01" to "av1",
    "audio/mp4a-latm" to "aac",
    "audio/mpeg" to "mp3",
    "audio/ac3" to "ac3",
    "audio/eac3" to "eac3",
    "audio/flac" to "flac",
    "audio/opus" to "opus",
    "audio/vorbis" to "vorbis",
    "audio/vnd.dts" to "dts",
    "audio/vnd.dts.hd" to "dts",
    "audio/truehd" to "truehd",
)

/** Emission order for codec tokens — the server vocabulary's own order —
 * so the string is stable across calls, tables, and app versions. */
private val codecTokenOrder = listOf(
    "h264", "hevc", "vp8", "vp9", "av1",
    "aac", "mp3", "ac3", "eac3", "flac", "opus", "vorbis", "dts", "truehd",
)

/**
 * The decoder facts as one caps declaration: the comma-joined token string
 * the playback verbs' caps query parameter carries (the server splits on
 * commas and parses over its closed vocabulary). Pure — snapshot in, token
 * string out; no Android framework types, JVM-testable.
 *
 * The declaration law is omission: only what the table proves is declared.
 * Containers are Media3's progressive extractors (mp4 + matroska always;
 * webm only while a vp8/vp9 decoder row backs it). Codec tokens come from
 * the rows' mimes. The limits ride the hevc rows alone and render the
 * BINDING minimum — max-width/max-height are the smallest ceilings across
 * every row that claims hevc (a 4K row beside a 1080p row honestly declares
 * 1920). Profile entries never ride the wire: the table reports numeric
 * MediaCodec constants (e.g. 2/1) that can never fold-match the server's
 * named ffprobe profile facts ("Main 10" → "main10"), so declaring them
 * would false-veto the direct lane on every profile-fact item — and the
 * limits already carry the decode ceiling honestly, so under-declaration
 * here is the safe direction. The containers alone survive a table
 * that proves no codecs (the extractors are Media3 compile-time facts, not
 * decoder-table facts); the caller sends the string only when non-empty.
 */
fun capsTokens(facts: DeviceFacts): String {
    val codecTokens = facts.decoders
        .mapNotNull { mimeCodecTokens[it.mime.lowercase()] }
        .toSet()
    val tokens = buildList {
        add("mp4")
        add("matroska")
        if (codecTokens.any { it == "vp8" || it == "vp9" }) add("webm")
        addAll(codecTokenOrder.filter { it in codecTokens })
        val hevcRows = facts.decoders.filter { mimeCodecTokens[it.mime.lowercase()] == "hevc" }
        hevcRows.mapNotNull { it.maxWidth }.minOrNull()?.let { add("max-width=$it") }
        hevcRows.mapNotNull { it.maxHeight }.minOrNull()?.let { add("max-height=$it") }
    }
    return tokens.joinToString(",")
}

/**
 * The capability-snapshot event (3.2): detail carries the whole payload and
 * the event is NOT item-scoped — item_id/mode/phase stay ABSENT (the server
 * refuses the kind with them set).
 */
fun snapshotEvent(facts: DeviceFacts): DebugEventRequest = DebugEventRequest(
    kind = KIND_CAPABILITY_SNAPSHOT,
    detail = snapshotDetail(facts),
)
