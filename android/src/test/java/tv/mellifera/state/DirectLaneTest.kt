package tv.mellifera.state

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tv.mellifera.net.PlaybackDescriptor
import tv.mellifera.net.VoiceoverDto

/**
 * The direct lane's launch-decision table: the machine reads the SERVED
 * answer's mode/state — never the request's caps declaration, which exists
 * on the transport verbs alone and appears in no state or event here. A
 * direct answer rides the describe→play degrade to Launch with NO pack
 * poll (the player's launch then picks the non-HLS config off
 * session.mode, Media3Controller's isHls branch); hls answers follow the
 * shipped pack flow; every other answer keeps the shipped handling. The
 * reduce law's full truth table stays pinned in PlaybackReduceTest — this
 * file pins the direct lane THROUGH the untouched law.
 */
class DirectLaneTest {

    /** A served answer: mode + state as the descriptor carries them; the
     * direct floor's play_url is the ORIGINAL (state-as-persisted) URL. */
    private fun served(
        mode: String,
        state: String,
        playUrl: String = "/media/items/i1/original.mkv?token=tok",
        voiceovers: Int = 0,
    ) = PlaybackDescriptor(
        mode = mode,
        state = state,
        playUrl = playUrl,
        voiceovers = List(voiceovers) { VoiceoverDto(it, "v$it") },
    )

    /** The describe→play cascade from Idle — the transitions in order. */
    private fun cascade(d: PlaybackDescriptor, queued: Boolean): List<Transition> {
        val t1 = reduce(PlaybackState.Idle, PlaybackEvent.PlayRequested("i1"))
        val t2 = reduce(t1.state, PlaybackEvent.Described(d))
        val t3 = reduce(t2.state, PlaybackEvent.Played(queued))
        return listOf(t1, t2, t3)
    }

    private fun polls(ts: List<Transition>) =
        ts.flatMap { it.effects }.filterIsInstance<PlaybackEffect.Poll>()

    private fun launched(ts: List<Transition>): PlaySession? =
        ts.flatMap { it.effects }
            .filterIsInstance<PlaybackEffect.Launch>()
            .singleOrNull()?.session

    @Test
    fun direct_answer_launches_now_never_polls() {
        // The direct floor's served state is the persisted one — every
        // playable-ish value degrades to launch on the play answer, and the
        // pack poll never renders: zero Poll effects on the whole cascade.
        for (servedState in listOf("none", "preparing", "partial", "complete")) {
            val ts = cascade(served("direct", servedState), queued = false)
            val session = launched(ts)
            assertTrue("direct/$servedState must launch", session != null)
            assertEquals("direct", session!!.mode)
            // play_url rides VERBATIM — the floor's original URL.
            assertEquals("/media/items/i1/original.mkv?token=tok", session.url)
            assertTrue("direct/$servedState must never poll", polls(ts).isEmpty())
        }
    }

    @Test
    fun sidecar_answer_rides_the_pack_flow() {
        // The server refuses direct for sidecar items, so the client's
        // sidecar shape is an hls answer still building: the shipped pack
        // flow — the 2s poll, never launch-now.
        val ts = cascade(served("hls", "preparing", voiceovers = 2), queued = false)
        assertNull(launched(ts))
        assertEquals(listOf(POLL_FIRST_MS), polls(ts).map { it.delayMs })
    }

    @Test
    fun hls_answer_rides_the_pack_flow() {
        for (servedState in listOf("none", "preparing")) {
            val ts = cascade(served("hls", servedState), queued = false)
            assertNull("hls/$servedState must wait for the pack", launched(ts))
            assertEquals(listOf(POLL_FIRST_MS), polls(ts).map { it.delayMs })
        }
        for (servedState in listOf("partial", "complete")) {
            val ts = cascade(served("hls", servedState), queued = false)
            assertTrue("hls/$servedState is already playable", launched(ts) != null)
            assertTrue(polls(ts).isEmpty())
        }
    }

    @Test
    fun queued_answer_polls_whatever_the_mode() {
        // queued:true means a re-enqueue actually happened — the pack flow
        // rules even on a direct-mode answer; the mode alone never skips a
        // real enqueue.
        for (mode in listOf("direct", "hls")) {
            val ts = cascade(served(mode, "complete"), queued = true)
            assertNull(launched(ts))
            assertEquals(listOf(POLL_FIRST_MS), polls(ts).map { it.delayMs })
        }
    }

    @Test
    fun unsupported_answer_stays_dead() {
        // The shipped handling: honest terminal Dead, no launch, no poll —
        // whatever the served mode.
        for (mode in listOf("direct", "hls")) {
            val ts = cascade(served(mode, "unsupported"), queued = false)
            assertEquals(PlaybackState.Dead(BANNER_UNSUPPORTED), ts[1].state)
            assertNull(launched(ts))
            assertTrue(polls(ts).isEmpty())
        }
    }

    @Test
    fun declared_session_is_invisible_to_the_reduce_law() {
        // The declaration is an INPUT to the verbs: the machine consumes
        // only served answers, so a declared session's direct upgrade (an
        // unpacked HEVC mkv answered direct, state as persisted) and an
        // undeclared session's native direct answer (an mp4 always served
        // direct) drive the same transition SHAPE — describe → play →
        // launch, no poll anywhere.
        val upgrade = cascade(served("direct", "none"), queued = false)
        val native = cascade(
            served("direct", "complete", playUrl = "/media/items/i1/original.mp4"),
            queued = false,
        )

        fun shape(t: Transition) = Pair(
            t.state::class.simpleName to (t.state as? PlaybackState.Starting)?.phase,
            t.effects.map { it::class.simpleName },
        )
        assertEquals(upgrade.map(::shape), native.map(::shape))

        // And the law is a pure function of (state, event) with no
        // declared-session variant: replaying the same events is byte-equal.
        assertEquals(upgrade, cascade(served("direct", "none"), queued = false))
    }
}
