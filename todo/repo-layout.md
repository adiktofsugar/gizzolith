# Repo Layout

The way this repo is laid out is a little weird. What is the core package for? Should desktop really be the thing that's building it all?

At the moment, my internal model is something like this:
- core has the bulk of the logic, and should be exporting something like `App`, which desktop is just responsible for bootstrapping
- pdf-references and reader-engine are libraries that core either directly (by importing) or indirectly (through desktop injection) depends on
- desktop is the actual exported app

"desktop" isn't a good name, though. It makes an android app and a windows app. So it's more like "app". Should it be a package? It could also just be "app" at the repo root. I think the main downside to that would be that imports would be awkward, so I'm mostly leaning towards it remaining a workspace package.

"dev" and "package" commands should just be aliases to "desktop"'s packages.
