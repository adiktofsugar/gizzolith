# Other

- unit tests should use real classes, not `{ whatever } as unknown as Thing`. It should just be `new Thing({ ... })` and the `Thing` class can take in something else that's mocked, etc etc.
- on thin screens (like phones), when there is a reading percentage, the titles in a post list are scrunched up
    - to fix, it should be able to drop below the other buttons
    - in other words, the title should get a guaranteed 50%, probably more like 70% of the space
- use tanstack router for type safety (unless we can't get around running an extra process)
- links to feeds we've subscribed to can be rewritten to go to our version?
