## ADDED Requirements

### Requirement: Composed artwork URLs resolve on the same server

Every artwork URL the server composes into a served document SHALL be a server-relative path under the authenticated `/api/v1` root that the SAME server answers with an image/* Content-Type when requested with the caller's credentials. This covers every composition leg alike — the art-object proxy URLs (series rows and inherited item legs) and the item thumb-variant URLs (the pinned thumb selection, the own-thumbnail floor, and the posters envelope's thumb candidate, which share one composition path) — so any client can resolve a served row's artwork against the base of the server that served the row and render it without path knowledge. A composed artwork URL SHALL NOT unroute: an unrouted artwork path falls into the SPA index fallback (200 text/html) and is a contract violation even though it answers 200.

#### Scenario: The episode thumb artwork fetches as an image

- **WHEN** an episode row composes its own-thumb artwork (the document carries the frame-grabber fact and no own usable poster) and a client resolves that URL against the same server base with its bearer token
- **THEN** the response answers 200 with an image/* Content-Type carrying the real thumb bytes — never the SPA index fallback's text/html

#### Scenario: The thumb candidate mirrors the row artwork and fetches

- **WHEN** the posters envelope lists the thumb candidate for an item whose document carries the frame-grabber fact
- **THEN** the candidate URL equals the item's served artwork (one shared composition path) and both resolve on the same server as image/*

#### Scenario: Series artwork fetches as an image

- **WHEN** a series row composes its art-object proxy artwork
- **THEN** the URL resolves on the same server with an image/* Content-Type — the art-object leg stays under the `/api/v1` root
