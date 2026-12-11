# Spec Delta

## ADDED Requirements

### Requirement: Restricted libraries keep scanning at System scope

The watcher and the scans it triggers run at internal System scope — no
viewer exists on that path — so a library flagged `restricted` SHALL be
watched, scanned, tombstoned, and reconciled EXACTLY like any other library:
the restricted floor never narrows internal processing, and no scan-path
code branches on the flag. The invisibility is purely a serving-side fact
(the caller's resolved viewer), and a restricted library's catalog stays
converged with its folder while every non-admin surface shows nothing.

#### Scenario: A filesystem change in a restricted library still triggers its scan

- **WHEN** a media file is created under a restricted library's root and the root goes quiet for the debounce window
- **THEN** the scan runs without any manual request and the new item is persisted and enriched — while a device token listing libraries still sees nothing of that library
