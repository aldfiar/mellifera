# Spec Delta

## ADDED Requirements

### Requirement: Restricted libraries never render on the TV

The TV authenticates as a device principal, so the restricted floor decides
its catalog: restricted libraries SHALL NEVER appear in any TV surface — the
collections list, collection bodies, search, and the home rail render
exactly what the API serves the device principal (restricted ≡ unknown:
absent, never a locked marker, never an error state). The TV adds no
client-side visibility logic — when a library stops being served its
entries disappear from every TV surface on the next fetch, and when an
operator needs adult content the answer is the API's admin-leg rule, not a
client carve-out (the admin-browser-only consequence is the accounts
capability's settled binary-visibility decision, not this client's).

#### Scenario: A flagged library disappears from the TV's catalog

- **WHEN** an operator flags a library restricted while a paired TV holds its browsed entries, and the TV refetches the collections list and the home rail
- **THEN** the library's entries are gone from both surfaces — no locked card, no error state, no client-side carve-out needed — and unflagging restores them on the next fetch
