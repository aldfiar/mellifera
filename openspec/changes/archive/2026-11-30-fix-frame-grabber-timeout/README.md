# fix-frame-grabber-timeout

frame-grabber's fixed 30s grab deadline loses to heavy VR HEVC decode under concurrency; terminal no_data + flat 30d cooldown locks 231 grabs out forever
