# TODO - style

- test files should be in a __test__ folder, not right next to the source files
- there's a lot of modules that are just a single function...I feel like they should either be
    1. a class
    2. combined with other functions in some sort of util bucket
- mobx stores should be called "store", both in the class and the module name
- modules exporting classes should be the name of the class, like DisplayStore.ts, not display-store.ts 
- the core/src/platform.ts shouldn't need to export tokens for anything but the databases, and even then I'm not really sure.
    - the database, and most of the other tokens in platform, get defined by the desktop package in browser-providers
    - this _seems_ odd. like, it makes sense, but also...it feels off, too.
- the databases should probably be using an orm. It looks like they're just running queries
- there's a bunch of api endpoints that aren't typed? at least they don't seem to be. It would be nice if we could provide typed clients, or use server functions, or _something_.
