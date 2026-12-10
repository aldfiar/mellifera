package tv.mellifera.diag

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The decoder facts → caps token string table: every declared codec family
 * renders, containers follow the progressive-extractor law, the limits
 * carry the hevc rows' binding minimum, unknown mimes are omitted, and the
 * serialization is stable across calls.
 */
class CapabilityTokensTest {

    private fun row(
        mime: String,
        maxWidth: Int? = null,
        maxHeight: Int? = null,
        profiles: String = "",
    ) = DecoderRow(
        mime = mime,
        name = "decoder",
        hardware = true,
        secure = false,
        maxWidth = maxWidth,
        maxHeight = maxHeight,
        profiles = profiles,
    )

    private val full = DeviceFacts(
        model = "box",
        androidVersion = "11",
        apiLevel = 30,
        appVersion = "0.1.0",
        media3Version = "1.4.1",
        display = "1920x1080@60",
        audioPaths = "",
        decoders = listOf(
            row("video/avc", 1920, 1080, "66/30"),
            row("video/hevc", 3840, 2160, "2/1,4/4"),
            row("video/hevc", 1920, 1080, "2/1"),
            row("video/x-vnd.on2.vp8", 1920, 1080),
            row("video/x-vnd.on2.vp9", 3840, 2160),
            row("video/av01", 3840, 2160),
            row("audio/mp4a-latm"),
            row("audio/mpeg"),
            row("audio/ac3"),
            row("audio/eac3"),
            row("audio/flac"),
            row("audio/opus"),
            row("audio/vorbis"),
            row("audio/vnd.dts"),
            row("audio/vnd.dts.hd"),
            row("audio/truehd"),
        ),
    )

    @Test
    fun every_declared_family_is_present() {
        assertEquals(
            "mp4,matroska,webm," +
                "h264,hevc,vp8,vp9,av1," +
                "aac,mp3,ac3,eac3,flac,opus,vorbis,dts,truehd," +
                "max-width=1920,max-height=1080," +
                "profiles=2/1,profiles=4/4",
            capsTokens(full),
        )
    }

    @Test
    fun limits_are_the_hevc_rows_binding_minimum() {
        val tokens = capsTokens(full)

        // The 4K hevc row beside the 1080p hevc row declares 1920 — the
        // smallest ceiling, not the largest screen; the avc row's 1080 max
        // never drags a token (limits ride hevc alone).
        assertTrue(tokens.contains("max-width=1920"))
        assertTrue(tokens.contains("max-height=1080"))
        assertFalse(tokens.contains("max-width=3840"))

        // Profiles come from the hevc rows' entries only, deduplicated in
        // first-seen order — the avc row's 66/30 stays off the wire.
        assertTrue(tokens.contains("profiles=2/1"))
        assertTrue(tokens.contains("profiles=4/4"))
        assertFalse(tokens.contains("profiles=66/30"))
    }

    @Test
    fun webm_requires_a_vp8_or_vp9_decoder_row() {
        val without = capsTokens(full.copy(decoders = full.decoders.filter { it.mime != "video/x-vnd.on2.vp8" && it.mime != "video/x-vnd.on2.vp9" }))
        assertEquals(
            "mp4,matroska,h264,hevc,av1,aac,mp3,ac3,eac3,flac,opus,vorbis,dts,truehd,max-width=1920,max-height=1080,profiles=2/1,profiles=4/4",
            without,
        )

        val withVp8Only = capsTokens(full.copy(decoders = full.decoders.filter { it.mime != "video/x-vnd.on2.vp9" }))
        assertTrue(withVp8Only.contains("webm"))
    }

    @Test
    fun unknown_mimes_and_bare_tables_declare_extractors_only() {
        val unproven = capsTokens(
            DeviceFacts(
                "box", "11", 30, "0.1.0", "1.4.1", "1280x720", "",
                decoders = listOf(row("video/h263", 640, 480), row("audio/adpcm")),
            ),
        )
        // The extractors still ride (Media3 progressive playback is proven
        // by the player, not the decoder table); nothing else is declared.
        assertEquals("mp4,matroska", unproven)

        assertEquals("mp4,matroska", capsTokens(full.copy(decoders = emptyList())))
    }

    @Test
    fun serialization_is_stable_across_calls() {
        assertEquals(capsTokens(full), capsTokens(full))
        assertEquals(capsTokens(full.copy(decoders = emptyList())), capsTokens(full.copy(decoders = emptyList())))
    }
}
