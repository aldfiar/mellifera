package tv.mellifera.diag

import android.content.Context
import android.media.AudioManager
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.os.Build
import androidx.media3.common.MediaLibraryInfo

/**
 * The device-side [DeviceFacts] collector (5.11) — deliberately THIN: it
 * only maps android.media/Build/Display facts onto the pure model; the
 * tested snapshot shape ([snapshotDetail]) lives in CapabilitySnapshot.kt.
 * Never invoked in JVM tests (the wiring injects it as a collector lambda).
 */
fun collectDeviceFacts(context: Context): DeviceFacts {
    val appVersion = try {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "unknown"
    } catch (_: Exception) {
        "unknown"
    }
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val audioPaths = audio?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        ?.joinToString(",") { it.productName?.toString() ?: "unknown" }
        ?: ""
    return DeviceFacts(
        model = Build.MODEL,
        androidVersion = Build.VERSION.RELEASE,
        apiLevel = Build.VERSION.SDK_INT,
        appVersion = appVersion,
        media3Version = MediaLibraryInfo.VERSION,
        display =
            "${context.resources.displayMetrics.widthPixels}x" +
                "${context.resources.displayMetrics.heightPixels}",
        audioPaths = audioPaths,
        decoders = decoderTable(),
    )
}

/**
 * The framework side of the decoder table: adapts every MediaCodecList
 * entry onto the pure [CodecProbe] seam and hands the row mapping to
 * [decoderRows] over the full [decoderMimes] family list (video + audio).
 */
private fun decoderTable(): List<DecoderRow> {
    val codecs = MediaCodecList(MediaCodecList.ALL_CODECS).codecInfos.map { it.probe() }
    return decoderRows(codecs)
}

private fun MediaCodecInfo.probe(): CodecProbe = object : CodecProbe {
    override val name = canonicalName
    override val isEncoder = this@probe.isEncoder
    override val supportedTypes = this@probe.supportedTypes.toList()
    override val hardware = isHardwareAccelerated

    override fun capabilitiesFor(mime: String): CapsProbe {
        val caps = getCapabilitiesForType(mime)
        val video = caps.videoCapabilities
        return CapsProbe(
            // No public isSecure() — the FEATURE_SecurePlayback capability
            // is the public posture of the same fact.
            secure = caps.isFeatureSupported(
                MediaCodecInfo.CodecCapabilities.FEATURE_SecurePlayback,
            ),
            maxWidth = video?.supportedWidths?.upper,
            maxHeight = video?.supportedHeights?.upper,
            maxFps = video?.supportedFrameRates?.upper,
            profiles = caps.profileLevels
                .take(PROFILE_ENTRIES_MAX)
                .joinToString(",") { "${it.profile}/${it.level}" },
        )
    }
}

private const val PROFILE_ENTRIES_MAX = 8
