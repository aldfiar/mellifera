# Spec Delta

## MODIFIED Requirements

### Requirement: Queueable-source rule (AuthMode)
The queue SHALL treat a source as queueable iff its binding `AuthMode != "CLIENT"`. Empty/local (e.g. `tv-parser`) and `SERVER` sources SHALL be queued; `CLIENT` sources SHALL be excluded from the background queue.

#### Scenario: CLIENT source excluded
- **WHEN** derivation considers a module binding with `AuthMode: CLIENT` (e.g. a client-relayed third-party source)
- **THEN** that source is not derived into pending work
