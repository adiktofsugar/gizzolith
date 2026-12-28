# List View

This is the main view for the feeds. It's easy, technically, but difficult to design a good ux for. This should be completely separate from the Reader view, which is basically just KOReader (or an embedded one).

I don't see any reason to have a preview of a post, so this can be a full screen page. We want to show the posts someone is most likely to want to see, and also to let them easily assign specific ones to less important labels (like "read later"). In some sense, it should be like google's inbox, where the inbox should be empty most of the time - you either quickly read the email or you snooze it for later.

We want to avoid complex rules, but simple ones should be fine. Again, taking gmail as a template, we can have a search that you can convert into a rule that auto applies labels and removes items from the inbox. This is a bit easier than solving the gmail problem because we don't have to rely on IMAP supporting it.

We can optionally build an algorithm for things you tend to read immediately, vs snooze or relabel without opening, provided we can describe how it works and let you toggle it on/off. Realistically, I don't know how this fits into the "inbox" idea without auto-assigning labels. It could have suggested labels, so it's one click to apply what the algorithm thinks you'd do, or click "no" to not do that and either record or not. Potentially we have a "no, and update" along with "no, but don't update".

So I guess this is the "inbox" view. We'll also have a blog-specific list view that shows everything.

The inbox view is basically the home page, though. It also needs to be able to have quick links to your labels. We may also want to have label suggestions, a merge labels workflow, and other things we can calculate based on what you'd done.
