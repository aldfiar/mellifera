package tv.mellifera.diag

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The decoder-table walk over a synthetic codec list: audio rows are
 * emitted beside the video rows, encoders never become rows, unmapped
 * codecs stay off the table, and the walk's families cover every mime the
 * caps serializer maps — so a real device's declaration can carry audio
 * tokens.
 */
class DecoderRowsTest {

    private fun caps(
        maxWidth: Int? = null,
        maxHeight: Int? = null,
        profiles: String = "",
    ) = CapsProbe(secure = false, maxWidth = maxWidth, maxHeight = maxHeight, profiles = profiles)

    private fun probe(
        vararg types: String,
        name: String = "test.decoder",
        encoder: Boolean = false,
        hardware: Boolean = true,
        capsFor: (String) -> CapsProbe = { caps() },
    ): CodecProbe = object : CodecProbe {
        override val name = name
        override val isEncoder = encoder
        override val supportedTypes = types.toList()
        override val hardware = hardware
        override fun capabilitiesFor(mime: String) = capsFor(mime)
    }

    @Test
    fun audio_rows_are_emitted_beside_video_rows() {
        val codecs = listOf(
            probe("video/hevc", name = "c2.hevc.dec", capsFor = { caps(3840, 2160, "2/1") }),
            probe("video/avc", name = "c2.avc.dec", capsFor = { caps(1920, 1080) }),
            probe("audio/mp4a-latm", "audio/mpeg", name = "omx.aac.dec"),
            probe("audio/ac3", name = "omx.ac3.dec"),
            // An encoder never becomes a row even beside a real decoder.
            probe("audio/mp4a-latm", encoder = true, name = "omx.aac.enc"),
            // A decoder the serializer does not map stays off the table.
            probe("audio/ac4", name = "omx.ac4.dec"),
        )

        val rows = decoderRows(codecs)

        assertEquals(
            listOf("video/hevc", "video/avc", "audio/mp4a-latm", "audio/mpeg", "audio/ac3"),
            rows.map { it.mime },
        )
        assertEquals("c2.hevc.dec", rows.first().name)
        assertEquals(3840, rows.first().maxWidth)
        assertEquals(2160, rows.first().maxHeight)
        assertEquals("2/1", rows.first().profiles)
        assertEquals("omx.aac.dec", rows.first { it.mime == "audio/mp4a-latm" }.name)
        rows.filter { it.mime.startsWith("audio/") }.forEach {
            assertNull(it.maxWidth)
            assertNull(it.maxHeight)
            assertNull(it.maxFps)
        }
    }

    @Test
    fun the_walk_families_cover_every_mapped_mime() {
        val audioFamilies = listOf(
            "audio/mp4a-latm", "audio/mpeg", "audio/ac3", "audio/eac3",
            "audio/flac", "audio/opus", "audio/vorbis", "audio/vnd.dts",
            "audio/vnd.dts.hd", "audio/truehd",
        )
        audioFamilies.forEach { family ->
            assertTrue(family in decoderMimes)
        }
        assertTrue("video/hevc" in decoderMimes)
        assertTrue("video/avc" in decoderMimes)
    }

    @Test
    fun hw_flag_and_missing_families_follow_the_row_law() {
        val rows = decoderRows(
            listOf(probe("audio/opus", name = "sw.opus.dec", hardware = false)),
            mimes = listOf("video/hevc", "audio/opus"),
        )

        assertEquals(1, rows.size)
        assertTrue(rows.single().mime == "audio/opus")
        assertTrue(!rows.single().hardware)

        // A family no codec declares yields nothing — the omission law.
        assertEquals(emptyList<DecoderRow>(), decoderRows(emptyList()))
    }
}
