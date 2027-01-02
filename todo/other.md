# Other

- links should show where they're going, like a browser does
- unit tests should use real classes, not `{ whatever } as unknown as Thing`. It should just be `new Thing({ ... })` and the `Thing` class can take in something else that's mocked, etc etc.
- use tanstack router for type safety (unless we can't get around running an extra process)
- links to feeds we've subscribed to can be rewritten to go to our version?
