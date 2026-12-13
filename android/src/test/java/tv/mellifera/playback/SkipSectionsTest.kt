package tv.mellifera.playback

import androidx.compose.ui.graphics.Color
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * The skip-chip classifier's pins (lib/skipSections.ts's laws over the SAME
 * served descriptor sections): chapter or marker kind + both bounds + the
 * exact intro/credits lexicon classify; everything else is honest absence —
 * the client never fabricates a skip range. The windowed presenting lookup,
 * and the landing guard's one-shot law, pin the same shape as the SPA tests.
 * Pure JVM.
 */
class SkipSectionsTest {

    private fun section(json: String): JsonElement = Json.parseToJsonElement(json)

    @Test
    fun chapter_with_intro_title_classifies() {
        val skip = skipSectionOf(
            section("""{"kind":"chapter","start":10.0,"end":90.5,"title":"  INTRO "}"""),
        )
        assertEquals(SkipSection(SkipKind.Intro, 10.0, 90.5), skip)
    }

    @Test
    fun cyrillic_lexicon_classifies() {
        assertEquals(
            SkipKind.Intro,
            skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0,"title":"Опенинг"}"""))?.kind,
        )
        assertEquals(
            SkipKind.Credits,
            skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0,"title":"титры"}"""))?.kind,
        )
        assertEquals(
            SkipKind.Credits,
            skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0,"title":"ED"}"""))?.kind,
        )
    }

    @Test
    fun marker_kind_classifies_by_the_same_laws() {
        assertEquals(
            SkipSection(SkipKind.Intro, 100.0, 110.0),
            skipSectionOf(section("""{"kind":"marker","start":100.0,"end":110.0,"title":"intro"}""")),
        )
        // Same honest-absence laws as chapters: unknown title, missing end.
        assertNull(skipSectionOf(section("""{"kind":"marker","start":0.0,"end":5.0,"title":"Комментарии"}""")))
        assertNull(skipSectionOf(section("""{"kind":"marker","start":10.0,"title":"intro"}""")))
    }

    @Test
    fun end_less_or_degenerate_range_classifies_to_nothing() {
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":10.0,"title":"intro"}""")))
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":10.0,"end":10.0,"title":"intro"}""")))
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":10.0,"end":5.0,"title":"intro"}""")))
    }

    @Test
    fun unknown_or_absent_title_classifies_to_nothing() {
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0,"title":"Комментарии"}""")))
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0}""")))
    }

    @Test
    fun substring_titles_never_classify() {
        // "ed" inside "Wedding" would fabricate a credits chip — exact match only.
        assertNull(skipSectionOf(section("""{"kind":"chapter","start":0.0,"end":5.0,"title":"Wedding"}""")))
    }

    @Test
    fun string_bounds_are_not_numbers() {
        assertNull(
            skipSectionOf(section("""{"kind":"chapter","start":"10.0","end":5.0,"title":"intro"}""")),
        )
    }

    @Test
    fun projection_preserves_served_order_and_drops_unclassified() {
        val ranges = skipSectionsOf(
            listOf(
                section("""{"kind":"chapter","start":10.0,"end":90.0,"title":"intro"}"""),
                section("""{"kind":"marker","start":100.0,"end":110.0,"title":"intro"}"""),
                section("""{"kind":"chapter","start":800.0,"end":840.0,"title":"credits"}"""),
            ),
        )
        assertEquals(
            listOf(
                SkipSection(SkipKind.Intro, 10.0, 90.0),
                SkipSection(SkipKind.Intro, 100.0, 110.0),
                SkipSection(SkipKind.Credits, 800.0, 840.0),
            ),
            ranges,
        )
    }

    @Test
    fun containment_is_start_inclusive_end_exclusive() {
        val ranges = listOf(SkipSection(SkipKind.Credits, 800.0, 840.0))
        assertEquals(ranges[0], skipSectionAt(ranges, 800.0))
        assertEquals(ranges[0], skipSectionAt(ranges, 839.999))
        // The end boundary itself is OUTSIDE — the OK activation seeks to
        // end + beat, which must leave the range closed.
        assertNull(skipSectionAt(ranges, 840.0))
        assertNull(skipSectionAt(ranges, 799.999))
        // The skip target (end + SKIP_SEEK_PAST_SECONDS) never lands back in.
        assertNull(skipSectionAt(ranges, 840.0 + SKIP_SEEK_PAST_SECONDS))
    }

    @Test
    fun presenting_window_presents_pre_roll_and_range() {
        val ranges = listOf(SkipSection(SkipKind.Credits, 800.0, 840.0))
        // The window opens at start - PRE_ROLL_SECONDS.
        assertNull(skipSectionPresentingAt(ranges, 789.999))
        assertEquals(ranges[0], skipSectionPresentingAt(ranges, 790.0))
        assertEquals(ranges[0], skipSectionPresentingAt(ranges, 800.0))
        assertEquals(ranges[0], skipSectionPresentingAt(ranges, 839.999))
        // The end closes the window — the activation target must stay outside.
        assertNull(skipSectionPresentingAt(ranges, 840.0))
        assertNull(skipSectionPresentingAt(ranges, 841.0))
    }

    @Test
    fun overlapping_windows_answer_the_first_range_in_served_order() {
        val ranges = listOf(
            SkipSection(SkipKind.Intro, 10.0, 90.0),
            SkipSection(SkipKind.Credits, 85.0, 120.0),
        )
        // 80 sits inside r1 and inside r2's pre-roll window (opens at 75).
        assertEquals(ranges[0], skipSectionPresentingAt(ranges, 80.0))
        // Past r1's end, r2 answers.
        assertEquals(ranges[1], skipSectionPresentingAt(ranges, 92.0))
    }

    @Test
    fun guard_answers_the_target_once_inside_the_armed_range() {
        var now = 0L
        val guard = SkipLandingGuard { now }
        guard.arm(800.0, 840.0)
        now = 1_000L
        // Start-inclusive, end-exclusive — the same containment law as the range.
        assertEquals(840.0 + SKIP_SEEK_PAST_SECONDS, guard.readout(800.0)!!, 0.0)
        // One answer disarms — a second stuck readout re-seeks nothing.
        assertNull(guard.readout(806.0))
        assertNull(guard.readout(810.0))
    }

    @Test
    fun guard_cancel_kills_the_re_assert() {
        var now = 0L
        val guard = SkipLandingGuard { now }
        guard.arm(800.0, 840.0)
        now = 500L
        guard.cancel()
        assertNull(guard.readout(810.0))
    }

    @Test
    fun guard_window_expiry_answers_nothing() {
        var now = 0L
        val guard = SkipLandingGuard { now }
        guard.arm(800.0, 840.0)
        now = SKIP_REASSERT_WINDOW_MS
        assertEquals(840.5, guard.readout(810.0)!!, 0.0)
        now = 0L
        guard.arm(800.0, 840.0)
        now = SKIP_REASSERT_WINDOW_MS + 1
        assertNull(guard.readout(810.0))
    }

    @Test
    fun guard_landing_outside_the_armed_range_answers_nothing() {
        var now = 0L
        val guard = SkipLandingGuard { now }
        guard.arm(800.0, 840.0)
        now = 500L
        assertNull(guard.readout(840.0))
        assertNull(guard.readout(845.0))
        assertNull(guard.readout(799.0))
    }

    @Test
    fun intro_maps_to_the_sky_pastel() {
        // SkipChip.tsx CHIP_TONE intro: bg-sky-100/95 (#E0F2FE at 0.95 →
        // 0xF2 alpha) text-sky-900 (#0C4A6E).
        assertEquals(
            SkipTone(surface = Color(0xF2E0F2FE), text = Color(0xFF0C4A6E)),
            skipToneOf(SkipKind.Intro),
        )
    }

    @Test
    fun credits_maps_to_the_violet_pastel() {
        // SkipChip.tsx CHIP_TONE credits: bg-violet-100/95 (#EDE9FE at 0.95
        // → 0xF2 alpha) text-violet-900 (#4C1D95).
        assertEquals(
            SkipTone(surface = Color(0xF2EDE9FE), text = Color(0xFF4C1D95)),
            skipToneOf(SkipKind.Credits),
        )
    }

    @Test
    fun auto_next_maps_to_the_emerald_pastel() {
        // AutoNext.tsx:340: bg-emerald-100/95 (#D1FAE5 at 0.95 → 0xF2 alpha)
        // text-emerald-900 (#064E3B); the hairline is the text hue.
        assertEquals(
            SkipTone(surface = Color(0xF2D1FAE5), text = Color(0xFF064E3B)),
            AUTO_NEXT_TONE,
        )
        assertEquals(AUTO_NEXT_TONE.text, AUTO_NEXT_TONE.border)
    }
}
